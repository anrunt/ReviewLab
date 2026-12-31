import type { DatabaseSync } from "node:sqlite";
import { type Octokit, RequestError } from "octokit";
import { z } from "zod";
import { finishCommentPublication, startCommentPublication } from "./database.js";

const createdCommentSchema = z.object({
  status: z.literal(201),
  data: z.object({ id: z.int().positive() }),
});

export async function publishInitialComment(database: DatabaseSync, client: Octokit, job: {
  id: string;
  owner: string;
  repo: string;
  prNumber: number;
}) {
  if (!startCommentPublication(database, job.id)) {
    return;
  }

  const body = [
    "👋 Your pull request is queued for review.",
    "I'll update this comment once the review is complete.",
    `<!-- review-lab:job:${job.id} -->`,
  ].join("\n\n");

  let commentId: number;

  try {
    const response = await client.rest.issues.createComment({
      owner: job.owner,
      repo: job.repo,
      issue_number: job.prNumber,
      body,
      request: { signal: AbortSignal.timeout(9_000) },
    });

    commentId = createdCommentSchema.parse(response).data.id;
  } catch (error) {
    if (error instanceof RequestError && error.response && !isTransientGitHubError(error)) {
      console.error(`Initial comment failed for job ${job.id} (HTTP ${error.status}).`);
      finishCommentPublication(database, job.id, { status: "failed" });

      return;
    }

    console.warn(`Initial comment unconfirmed for job ${job.id}.`);
    finishCommentPublication(database, job.id, { status: "unconfirmed" });

    return;
  }

  finishCommentPublication(database, job.id, { status: "published", commentId });
}

export function isTransientGitHubError(error: unknown) {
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
