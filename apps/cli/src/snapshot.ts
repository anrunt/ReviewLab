import { mkdir, rm } from "node:fs/promises";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { Octokit } from "octokit";
import { extract } from "tar";
import { getReviewPaths, type ReviewId } from "./review-paths.js";

export async function downloadSnapshot(reviewId: ReviewId, owner: string, repo: string, head_sha: string, token: string) {
  const octokit = new Octokit({
    auth: token,
    throttle: {
      onRateLimit: () => false,
      onSecondaryRateLimit: () => false,
    },
  });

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
  );

  return snapshotPath;
}

export async function removeSnapshot(reviewId: ReviewId) {
  const { snapshotPath } = getReviewPaths(reviewId);

  await rm(snapshotPath, { recursive: true, force: true });
}
