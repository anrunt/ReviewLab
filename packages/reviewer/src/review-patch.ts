import { execFile } from "node:child_process";
import { realpath } from "node:fs/promises";
import { devNull } from "node:os";
import { dirname, resolve } from "node:path";

const MAX_PATCH_LINES = 30;

export class ReviewPatchValidationError extends Error {}

export class ReviewPatchExecutionError extends Error {
  constructor(readonly phase: "snapshot" | "git") {
    super(phase === "snapshot" ? "Could not access the review snapshot." : "Could not run Git to validate the patch.");
  }
}

export async function validateReviewPatch(
  snapshotPath: string,
  filePath: string,
  diff: string,
  signal: AbortSignal | undefined,
) {
  const snapshotDirectory = await realpath(snapshotPath).catch(() => {
    signal?.throwIfAborted();
    throw new ReviewPatchExecutionError("snapshot");
  });

  const details = await runGitApply(snapshotDirectory, diff, ["--numstat", "--summary", "-z"], signal);

  if (details === null) {
    throw new ReviewPatchValidationError("Git could not read the proposed diff.");
  }

  const [statistics, summary, ...otherEntries] = details.split("\0");

  if (!statistics || summary === undefined || otherEntries.length > 0) {
    throw new ReviewPatchValidationError("Patch must change exactly one file.");
  }

  if (summary.startsWith(" rename ") || summary.startsWith(" copy ")) {
    throw new ReviewPatchValidationError("Patch must change one file without renaming or copying it.");
  }

  const match = /^(\d+)\t(\d+)\t([\s\S]+)$/.exec(statistics);

  if (!match) {
    throw new ReviewPatchValidationError("Patch must contain text changes with countable lines.");
  }

  const [, addedLines, removedLines, patchPath] = match;

  if (patchPath !== filePath) {
    throw new ReviewPatchValidationError(`Patch changes ${JSON.stringify(patchPath)}, but the finding points to ${JSON.stringify(filePath)}.`);
  }

  const changedLines = Number(addedLines) + Number(removedLines);

  if (changedLines > MAX_PATCH_LINES) {
    throw new ReviewPatchValidationError(`Patch changes ${changedLines} lines. The maximum is ${MAX_PATCH_LINES}.`);
  }

  const check = await runGitApply(snapshotDirectory, diff, ["--check"], signal);

  if (check === null) {
    throw new ReviewPatchValidationError(`Patch does not apply to ${JSON.stringify(filePath)} in the review snapshot.`);
  }
}

export async function getFilePatches(diff: string, signal: AbortSignal) {
  const patches = new Map<string, string>();

  if (!diff.trim()) {
    return patches;
  }

  const gitInput = diff.endsWith("\n") ? diff : diff + "\n";
  const statistics = await runGitApply(resolve("/"), gitInput, ["--numstat", "-z"], signal);

  if (statistics === null || !statistics.endsWith("\0")) {
    return null;
  }

  const entries = statistics.slice(0, -1).split("\0");
  const sections = diff.split(/(?<=\n)(?=diff --git )/);

  if (entries.length !== sections.length || !diff.startsWith("diff --git ")) {
    return null;
  }

  for (const [index, entry] of entries.entries()) {
    const match = /^(\d+\t\d+|-\t-)\t([\s\S]+)$/.exec(entry);

    if (!match) {
      return null;
    }

    const [, counts, filename] = match;
    const section = sections[index];

    if (counts === undefined || filename === undefined || section === undefined) {
      return null;
    }

    if (counts === "-\t-" || counts === "0\t0") {
      const metadataChange = /\n(?:old mode \d+\nnew mode |rename to |copy to )/.test(section);
      const emptyFileChange = counts === "0\t0" && /\n(?:new file|deleted file) mode /.test(section);

      if (!metadataChange && !emptyFileChange) {
        continue;
      }
    }

    patches.set(filename, (patches.get(filename) ?? "") + section);
  }

  return patches;
}

function runGitApply(cwd: string, diff: string, options: string[], signal: AbortSignal | undefined) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")));

  env.GIT_CEILING_DIRECTORIES = dirname(cwd);
  env.GIT_CONFIG_GLOBAL = devNull;
  env.GIT_CONFIG_NOSYSTEM = "1";
  env.LC_ALL = "C";

  return new Promise<string | null>((resolve, reject) => {
    let inputFailed = false;

    const child = execFile("git", ["apply", ...options, "-"], { cwd, env, signal }, (error, stdout, stderr) => {
      if (signal?.aborted) {
        reject(signal.reason);

        return;
      }

      if (error && typeof error.code === "number" && isRejectedPatch(stderr)) {
        resolve(null);

        return;
      }

      if (error || inputFailed) {
        reject(new ReviewPatchExecutionError("git"));

        return;
      }

      resolve(stdout);
    });

    child.stdin?.once("error", () => {
      inputFailed = true;
    });
    child.stdin?.end(diff);
  });
}

function isRejectedPatch(stderr: string) {
  const invalidPatchPrefixes = [
    "No valid patches in input",
    "unrecognized input",
    "corrupt patch",
    "corrupt binary patch",
    "unrecognized binary patch",
    "patch fragment without header",
    "patch with only garbage",
    "patch too large",
    "unable to find filename in patch",
    "git diff header lacks filename information",
    "git apply: bad git-diff",
    "invalid mode on line",
    "invalid path",
    "removal patch leaves file contents",
  ];

  return stderr.split(/\r?\n/).some((line) => {
    const message = /^(?:error|fatal): (.+)$/.exec(line)?.[1];

    return message !== undefined && (
      invalidPatchPrefixes.some((prefix) => message.startsWith(prefix)) ||
      /^(?:new file .+ depends on old contents|deleted file .+ still has contents)$/.test(message) ||
      /^(?:affected file .+ is|reading from .+) beyond a symbolic link$/.test(message) ||
      /: (?:patch does not apply|already exists in working directory|wrong type)$/.test(message)
    );
  });
}
