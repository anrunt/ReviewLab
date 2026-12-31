import type { DatabaseSync } from "node:sqlite";
import { type App, type Octokit, RequestError } from "octokit";
import { z } from "zod";
import { finishPullRequestVerification, isRepositoryEnabledForPullRequest } from "./database.js";
import { isTransientGitHubError, publishInitialComment } from "./github-comment.js";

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
  let client: Octokit;
  let pr: z.infer<typeof pullRequestSchema>;

  try {
    client = await github.getInstallationOctokit(job.installationId);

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

    if (isTransientGitHubError(error)) {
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
    const queued = finishPullRequestVerification(database, job.id, { status: "queued" });

    if (queued) {
      await publishInitialComment(database, client, job);
    }
  }
}
