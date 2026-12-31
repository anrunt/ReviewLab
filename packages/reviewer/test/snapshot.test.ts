import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer, type ServerResponse } from "node:http";
import fs from "node:fs";
import { chmod, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { isDeepStrictEqual } from "node:util";
import { BACKGROUND_CONTEXT } from "@earendil-works/chord/context";
import type { Message } from "@earendil-works/pi-ai";
import { fauxAssistantMessage, fauxProvider, fauxToolCall } from "@earendil-works/pi-ai/providers/faux";
import { ModelRuntime } from "@earendil-works/pi-coding-agent";
import { create } from "tar";
import { ReviewConversation } from "../src/conversation.js";
import { generateReviewId, resumeReview, runReview } from "../src/index.js";
import { getReviewPaths } from "../src/review-paths.js";
import { ReviewDoc, setReviewProgress } from "../src/review-state.js";
import { startGitHub } from "./github.js";

const headText = "needle first\nsecond\nlast needle\n";

const filePath = "changed.txt";

const stablePath = "unchanged.txt";

const headSha = "b".repeat(40);

const mergeSha = "c".repeat(40);

const baseText = "merge base text\n";

const outsideText = "synthetic outside marker\n";

const report = { summary: "Checked the synthetic snapshot.", findings: [], limitations: "" };

const readTool = "read_repo_snapshot_file";

const searchTool = "search_repo_snapshot_text";

test("snapshot:download", async (t) => {
  const scenario = await createScenario(t);
  await verifyDownload(scenario);
  t.diagnostic(`archive ref=${headSha}; files=${filePath},${stablePath}; head content unchanged; model calls=1`);
});

test("snapshot:redirect", async (t) => {
  let downloads = 0;
  let forwardedAuth = false;
  let archive: Buffer | undefined;

  const storage = createServer((request, response) => {
    downloads++;
    forwardedAuth ||= request.headers.authorization !== undefined;
    response.setHeader("Content-Type", "application/gzip");
    response.end(archive);
  });

  storage.listen(0, "127.0.0.1");
  await once(storage, "listening");
  t.after(async () => {
    storage.closeAllConnections();
    await storage[Symbol.asyncDispose]();
  });
  const address = storage.address();
  assert.ok(address && typeof address !== "string");

  const scenario = await createScenario(t, (response, bytes) => {
    archive = bytes;
    response.writeHead(302, { Location: `http://127.0.0.1:${address.port}/archive` });
    response.end();
  });

  await verifyDownload(scenario);
  assert.equal(downloads, 1);
  assert.equal(forwardedAuth, false);
  t.diagnostic("HTTP 302 followed once. Storage received no authorization header. Both files matched.");
});

for (const failure of ["connection-lost", "corrupt-archive"]) {
  test(`snapshot:${failure}`, async (t) => {
    const scenario = await createScenario(t, (response, archive) => {
      if (failure === "connection-lost") {
        response.writeHead(200, { "Content-Length": archive.length });
        response.write(archive.subarray(0, 10), () => response.destroy());
      } else {
        response.end("not a tarball");
      }
    });

    const result = await runReview(scenario.options);
    assert.equal(result.status, "failed");
    assert.equal(result.error.code, "SNAPSHOT_FAILED");
    assert.deepEqual(scenario.archiveRefs, [headSha]);
    assert.equal(scenario.faux.state.callCount, 0);
  });
}

test("snapshot:interrupted-download", async (t) => {
  const scenario = await createScenario(t);
  const controller = new AbortController();
  const remainingPath = join(scenario.snapshotPath, stablePath);
  const partialPath = join(scenario.snapshotPath, filePath);
  const abandonedPath = join(scenario.snapshotPath, "abandoned.txt");
  let notifyPending: ((release: fs.NoParamCallback) => void) | undefined;

  const pending = new Promise<fs.NoParamCallback>((resolve) => {
    notifyPending = resolve;
  });

  const open = fs.open;

  const gate = t.mock.method(fs, "open", (
    path: fs.PathLike,
    flags: fs.OpenMode,
    mode: fs.Mode | undefined,
    callback: (error: NodeJS.ErrnoException | null, fd: number) => void,
  ) => {
    if (path === remainingPath) {
      assert.ok(notifyPending);
      notifyPending((error) => callback(error, -1));

      return;
    }

    open(path, flags, mode, callback);
  });

  const first = runReview({ ...scenario.options, signal: AbortSignal.any([controller.signal, scenario.options.signal]) });
  let release: fs.NoParamCallback | undefined;

  try {
    release = await Promise.race([
      pending,
      first.then((result) => assert.fail(`Review returned before partial extraction: ${JSON.stringify(result)}`)),
    ]);

    for (;;) {
      scenario.options.signal.throwIfAborted();
      const contents = await readFile(partialPath, "utf8").catch(() => undefined);

      if (contents === headText) {
        break;
      }

      await delay(5, undefined, { signal: scenario.options.signal });
    }

    await assert.rejects(readFile(remainingPath), { code: "ENOENT" });
    await writeFile(abandonedPath, "must not survive another extraction");
  } finally {
    controller.abort();
    release?.(Object.assign(new Error("Fixture interrupted the pending write"), { code: "ABORT_ERR" }));
    gate.mock.restore();
  }

  assert.equal((await first).status, "interrupted");
  assert.equal(scenario.faux.state.callCount, 0);
  assert.deepEqual(scenario.archiveRefs, [headSha]);
  assert.deepEqual((await readdir(scenario.snapshotPath)).sort(), ["abandoned.txt", filePath]);
  let observed: ObservedSnapshot | undefined;

  scenario.faux.setResponses([async () => {
    observed = await observeSnapshot(scenario.snapshotPath);

    return submitReport();
  }]);

  const result = await resumeReview(scenario.options);

  assert.equal(
    result.status,
    "completed",
    result.status === "failed" ? `resumeReview failed with ${result.error.code}` : "resumeReview must complete",
  );
  assertSnapshot(observed);
  assert.deepEqual(scenario.archiveRefs, [headSha, headSha]);
  assert.equal(scenario.faux.state.callCount, 1);
  t.diagnostic("first unpack stopped after changed.txt, before unchanged.txt; resume removed abandoned.txt and unpacked both files from the same head SHA");
});

test("snapshot:missing", async (t) => {
  const scenario = await createScenario(t);

  const review = await ReviewConversation.create(
    scenario.options.reviewId,
    { owner: "owner", repo: "example", pullRequest: scenario.pr, files: [], mergeBaseSha: mergeSha, systemPrompt: "Check snapshot." },
    scenario.options,
    scenario.options.signal,
  );

  try {
    await review.conversation.commit(async (tx) => {
      const state = await tx.doc(ReviewDoc, review.conversation.id);

      setReviewProgress(state, { stage: "snapshot_ready", requestId: null });
    }, BACKGROUND_CONTEXT);
  } finally {
    await review.close();
  }

  const result = await resumeReview(scenario.options);

  assert.equal(result.status, "failed");
  assert.equal(result.error.code, "SNAPSHOT_FAILED");
  assert.equal(scenario.faux.state.callCount, 0);
  assert.deepEqual(scenario.archiveRefs, []);
  t.diagnostic("missing snapshot -> SNAPSHOT_FAILED; model calls=0; archive requests=0");
});

test("snapshot:read-range", async (t) => {
  const scenario = await createScenario(t);

  await inspectTools(scenario, [
    { name: "list_repo_snapshot_files", args: {}, output: filePath + "\n" + stablePath },
    { name: readTool, args: { filePath, range: { startLine: 2, endLine: 3 } }, output: "2 | second\n3 | last needle" },
    { name: readTool, args: { filePath, range: { startLine: 3, endLine: 4 } }, error: /Line 4 is outside the file, which has 3 lines/ },
  ]);

  t.diagnostic("read lines 2–3 with original numbering; line 4 correctly rejected");
});

test("snapshot:search", async (t) => {
  const scenario = await createScenario(t);
  const lockedPath = join(scenario.snapshotPath, "locked.txt");

  t.after(async () => {
    await chmod(lockedPath, 0o600).catch(() => undefined);
  });

  const matches = [
    { filePath, lineNumber: 1, line: "needle first" },
    { filePath, lineNumber: 3, line: "last needle" },
  ];

  await inspectTools(scenario, [
    { name: searchTool, args: { searchText: "needle" }, output: JSON.stringify({ matches }) },
    { name: searchTool, args: { searchText: "unmatched literal" }, output: '{"matches":[]}' },
    { name: searchTool, args: { searchText: "two\nlines" }, error: /single line/ },
    {
      name: searchTool,
      args: { searchText: "unmatched literal" },
      before: async () => {
        await writeFile(lockedPath, "needle\n");
        await chmod(lockedPath, 0o000);
      },
      error: /Permission denied/i,
    },
  ]);

  t.diagnostic("ripgrep matches at changed.txt:1 and :3, empty successful search, multiline input error, and ripgrep exit code 2 failure");
});

test("snapshot:path-validation", async (t) => {
  const scenario = await createScenario(t);
  const marker = "boundary.txt";
  const outsidePath = join(scenario.snapshotPath, "..", marker);

  await inspectTools(scenario, [
    { name: readTool, args: { filePath }, output: headText },
    { name: readTool, args: { filePath: outsidePath }, error: /must be relative/ },
    { name: readTool, args: { filePath: "../" + marker }, error: /must stay within/ },
    { name: readTool, args: { filePath: "boundary-link.txt" }, error: /must stay within/ },
  ], async () => {
    await writeFile(outsidePath, outsideText);
    await symlink(outsidePath, join(scenario.snapshotPath, "boundary-link.txt"));
  });

  t.diagnostic("ordinary relative file accessible; out-of-root absolute, parent and symlink reads return errors without fixture content");
});

test("snapshot:merge-base", async (t) => {
  const scenario = await createScenario(t);

  await inspectTools(scenario, [
    { name: "read_merge_base_file", args: { filePath }, output: baseText },
  ]);

  assert.deepEqual(scenario.contentRefs, [mergeSha]);
  assert.deepEqual(scenario.archiveRefs, [headSha]);
  t.diagnostic(`content ref=${mergeSha}; one archive ref=${headSha}; returned historical text, not the current base text`);
});

type Scenario = Awaited<ReturnType<typeof createScenario>>;

type ToolProbe = {
  name: string;
  args: Record<string, string | { startLine: number; endLine: number }>;
  before?: () => Promise<void>;
} & ({ output: string; error?: never } | { error: RegExp; output?: never });

type ObservedSnapshot = {
  entries: string[];
  files: Map<string, string>;
};

async function inspectTools(scenario: Scenario, probes: ToolProbe[], prepare?: () => Promise<void>) {
  const observed: (Message | undefined)[] = [];
  const responses: Parameters<typeof scenario.faux.setResponses>[0] = [];

  for (const [index, probe] of probes.entries()) {
    responses.push(async ({ messages }) => {
      if (index === 0) {
        await prepare?.();
      } else {
        observed.push(messages.at(-1));
      }

      await probe.before?.();

      return fauxAssistantMessage(fauxToolCall(probe.name, probe.args), { stopReason: "toolUse" });
    });
  }

  responses.push(({ messages }) => {
    observed.push(messages.at(-1));

    return submitReport();
  });
  scenario.faux.setResponses(responses);
  const result = await runReview(scenario.options);

  assert.equal(
    result.status,
    "completed",
    result.status === "failed" ? `runReview failed with ${result.error.code}` : "runReview must complete",
  );
  assert.equal(result.reviewId, scenario.options.reviewId, "runReview must return the requested review ID");
  assert.equal(result.warnings.length, 0, "runReview must complete without warnings");
  assert.ok(isDeepStrictEqual(result.report, report), "runReview must return the submitted report unchanged");
  assert.equal(scenario.faux.state.callCount, probes.length + 1, "Analysis must issue one call per probe plus report submission");
  assert.equal(observed.length, probes.length, "Analysis must record one tool result per probe");

  for (const [index, probe] of probes.entries()) {
    assertToolResult(probe, observed[index]);
  }
}

function assertToolResult(probe: ToolProbe, message: Message | undefined) {
  assert.equal(message?.role, "toolResult", `${probe.name} must produce a toolResult message`);
  assert.equal(message.toolName, probe.name, `Tool result must belong to ${probe.name}`);

  if (probe.error) {
    assert.equal(message.isError, true, `${probe.name} must fail with an error`);
    const diagnostic = JSON.stringify(message.content);

    assert.ok(probe.error.test(diagnostic), `${probe.name} error must match ${probe.error}`);
    assert.ok(!diagnostic.includes(outsideText.trim()), `${probe.name} error must not expose outside content`);

    return;
  }

  assert.equal(message.isError, false, `${probe.name} must succeed`);
  assert.ok(
    isDeepStrictEqual(message.content, [{ type: "text", text: probe.output }]),
    `${probe.name} must return the expected output`,
  );
}

async function verifyDownload(scenario: Scenario) {
  let observed: ObservedSnapshot | undefined;

  scenario.faux.setResponses([async () => {
    observed = await observeSnapshot(scenario.snapshotPath);

    return submitReport();
  }]);

  const result = await runReview(scenario.options);

  assert.equal(
    result.status,
    "completed",
    result.status === "failed" ? `runReview failed with ${result.error.code}` : "runReview must complete",
  );
  assertSnapshot(observed);
  assert.deepEqual(scenario.archiveRefs, [headSha]);
  assert.equal(scenario.faux.state.callCount, 1);
}

async function observeSnapshot(snapshotPath: string): Promise<ObservedSnapshot> {
  const dirents = await readdir(snapshotPath, { withFileTypes: true });
  const entries = dirents.map((entry) => entry.name).sort();
  const files = new Map<string, string>();

  for (const entry of dirents) {
    if (entry.isFile()) {
      files.set(entry.name, await readFile(join(snapshotPath, entry.name), "utf8"));
    }
  }

  return { entries, files };
}

function assertSnapshot(observed: ObservedSnapshot | undefined) {
  assert.ok(observed !== undefined, "Model must observe the extracted snapshot before completion");
  assert.deepEqual(observed.entries, [filePath, stablePath], "Snapshot must contain only the expected archive files");
  assert.ok(observed.files.get(filePath) === headText, `${filePath} must match the PR head snapshot text`);
  assert.ok(observed.files.get(stablePath) === "same at both refs\n", `${stablePath} must match the archive text`);
}

function submitReport() {
  return fauxAssistantMessage(fauxToolCall("submit_review_report", report), { stopReason: "toolUse" });
}

async function createScenario(t: TestContext, serveArchive?: (response: ServerResponse, archive: Buffer) => void) {
  const home = await mkdtemp(join(tmpdir(), "review-snapshot-"));
  const previousHome = process.env.HOME;

  process.env.HOME = home;
  t.after(async () => {
    if (previousHome === undefined) {
      delete process.env.HOME;
    } else {
      process.env.HOME = previousHome;
    }

    await rm(home, { recursive: true, force: true });
  });
  assert.equal(homedir(), home);
  const archiveRoot = "owner-example-commit";

  await mkdir(join(home, archiveRoot));
  await writeFile(join(home, archiveRoot, filePath), headText);
  await writeFile(join(home, archiveRoot, stablePath), "same at both refs\n");
  const archive = await create({ cwd: home, gzip: true }, [archiveRoot]).concat();
  const reviewId = generateReviewId();

  const file = { filename: filePath, sha: headSha, status: "modified", additions: 3, deletions: 1, changes: 4 };
  const diff = `diff --git a/${filePath} b/${filePath}\n--- a/${filePath}\n+++ b/${filePath}\n@@ -1 +1,3 @@\n-old\n${headText.trimEnd().split("\n").map((line) => "+" + line).join("\n")}\n`;

  const github = await startGitHub({
    files: [file], diff, mergeSha, content: { path: filePath, text: baseText },
    archive: serveArchive ? response => serveArchive(response, archive) : archive,
  });

  t.after(() => github[Symbol.asyncDispose]());
  const { pr, archiveRefs, contentRefs } = github;

  const options = {
    ...github.options, reviewId, signal: AbortSignal.timeout(30_000),
    owner: "owner", repo: "example", prNumber: 1, systemPrompt: "Check the synthetic snapshot.",
  };

  const faux = fauxProvider({ provider: "openai", models: [{ id: "gpt-6.1-sol", reasoning: true }] });
  const register = ModelRuntime.prototype.registerNativeProvider;

  t.mock.method(ModelRuntime.prototype, "registerNativeProvider", function (this: ModelRuntime) {
    register.call(this, faux.provider);
  });
  t.mock.method(ModelRuntime.prototype, "listCredentials", async () => [{ providerId: "openai", type: "oauth" }]);
  t.mock.method(ModelRuntime.prototype, "getAuth", async () => ({ source: "OAuth", auth: {} }));

  return { options, pr, archiveRefs, contentRefs, faux, snapshotPath: getReviewPaths(reviewId).snapshotPath };
}
