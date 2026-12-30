import type { DatabaseSync } from "node:sqlite";
import { type App, RequestError } from "octokit";
import { z } from "zod";
import { finishPullRequestVerification, isRepositoryEnabledForPullRequest } from "./database.js";

const pullRequestSchema = z.object({
  number: z.int().positive(),
  base: z.object({ repo: z.object({ id: z.int().positive() }) }),
  state: z.enum(["open", "closed"]),
  draft: z.boolean(),
  merged: z.boolean(),
});

export async function verifyPullRequest(database: DatabaseSync, github: App, job: {
  id: string;
  installationId: number;
  repositoryId: number;
  owner: string;
  repo: string;
  prNumber: number;
  createdAt: number;
}) {
  let pr: z.infer<typeof pullRequestSchema>;

  try {
    const client = await github.getInstallationOctokit(job.installationId);

    const response = await client.rest.pulls.get({
      owner: job.owner,
      repo: job.repo,
      pull_number: job.prNumber,
    });

    pr = pullRequestSchema.parse(response.data);
  } catch (error) {
    const reason = error instanceof RequestError && error.response
      ? `HTTP ${error.status}`
      : error instanceof z.ZodError ? "invalid response" : "request failed";

    if (shouldKeepPending(error)) {
      console.warn(`Pull request verification pending for job ${job.id} (${reason}).`);

      return;
    }

    console.error(`Pull request verification failed for job ${job.id} (${reason}).`);
    finishPullRequestVerification(database, job.id, { status: "failed" });

    return;
  }

  if (pr.base.repo.id !== job.repositoryId || pr.number !== job.prNumber) {
    console.error(`Unexpected pull request returned for job ${job.id}.`);
    finishPullRequestVerification(database, job.id, { status: "failed" });

    return;
  }

  if (!isRepositoryEnabledForPullRequest(database, job.repositoryId, job.installationId, job.createdAt)) {
    finishPullRequestVerification(database, job.id, { status: "skipped", skipReason: "access_revoked" });
  } else if (pr.merged) {
    finishPullRequestVerification(database, job.id, { status: "skipped", skipReason: "pr_merged" });
  } else if (pr.state === "closed") {
    finishPullRequestVerification(database, job.id, { status: "skipped", skipReason: "pr_closed" });
  } else if (pr.draft) {
    finishPullRequestVerification(database, job.id, { status: "waiting_for_ready" });
  } else {
    finishPullRequestVerification(database, job.id, { status: "queued" });
  }
}

function shouldKeepPending(error: unknown) {
  if (!(error instanceof RequestError)) {
    return error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
  }

  if (!error.response || error.status >= 500 || [404, 408, 429].includes(error.status)) {
    return true;
  }

  const headers = error.response.headers;

  return error.status === 403 && (
    headers["x-ratelimit-remaining"] === "0"
    || headers["retry-after"] !== undefined
    || error.message.toLowerCase().includes("rate limit")
  );
}
