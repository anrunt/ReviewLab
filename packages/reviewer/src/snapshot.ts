import { access, constants, lstat, mkdir, rm } from "node:fs/promises";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { extract } from "tar";
import { createGitHubClient, type GitHubOptions } from "./github.js";
import { getReviewPaths, type ReviewId } from "./review-paths.js";

export class SnapshotError extends Error {}

export async function downloadSnapshot(reviewId: ReviewId, owner: string, repo: string, head_sha: string, github: GitHubOptions, signal: AbortSignal) {
  const octokit = createGitHubClient(github, signal);

  const { snapshotPath } = getReviewPaths(reviewId);

  const response = await octokit.rest.repos.downloadTarballArchive({
    owner,
    repo,
    ref: head_sha,
  });

  const archiveData: unknown = response.data;

  if (!(archiveData instanceof ArrayBuffer)) {
    throw new Error("GitHub returned an invalid repository archive.");
  }

  await rm(snapshotPath, { recursive: true, force: true });
  await mkdir(snapshotPath, { recursive: true, mode: 0o700 });

  await pipeline(
    Readable.from([Buffer.from(archiveData)]),
    extract({
      cwd: snapshotPath,
      strip: 1,
      strict: true,
      preserveOwner: false,
    }),
    { signal },
  );

  return snapshotPath;
}

export async function ensureSnapshotAvailable(reviewId: ReviewId) {
  const { snapshotPath } = getReviewPaths(reviewId);
  let isDirectory: boolean;

  try {
    isDirectory = (await lstat(snapshotPath)).isDirectory();
    await access(snapshotPath, constants.R_OK | constants.X_OK);
  } catch {
    throw new SnapshotError("The review snapshot is missing or inaccessible. Check the snapshot directory and its permissions.");
  }

  if (!isDirectory) {
    throw new SnapshotError("The review snapshot is not a directory.");
  }
}

export async function removeSnapshot(reviewId: ReviewId) {
  const { snapshotPath } = getReviewPaths(reviewId);

  await rm(snapshotPath, { recursive: true, force: true });
}
