import { RequestError } from "octokit";
import { z } from "zod";
import { ReviewConversation } from "./conversation.js";
import { getMergeBaseSha, getPullRequest, getPullRequestFiles, MAX_FILES, ReviewInputError } from "./github.js";
import { closeReview, completeReview, getReviewFailure, prepareReviewSnapshot, validateReviewOptions, type ReviewOptions } from "./review-lifecycle.js";
import { ReviewPatchExecutionError } from "./review-patch.js";
import type { ReviewError, ReviewResult } from "./review-result.js";
import type { ReviewInput } from "./review-state.js";

export type RunReviewOptions = ReviewOptions & {
  owner: string;
  repo: string;
  prNumber: number;
  systemPrompt: string;
};

export async function runReview(options: RunReviewOptions): Promise<ReviewResult> {
  const invalid = validateReviewOptions(options);

  if (invalid) {
    return invalid;
  }

  const { reviewId, githubToken, signal } = options;
  let input: ReviewInput;

  try {
    input = await prepareReviewInput(options);
  } catch (error) {
    if (signal.aborted) {
      return { status: "interrupted", reviewId, message: "Review interrupted while fetching pull request data." };
    }

    return { status: "failed", reviewId, error: getInputError(error) };
  }

  let review: ReviewConversation | undefined;
  let result: ReviewResult;

  try {
    signal.throwIfAborted();
    review = await ReviewConversation.create(reviewId, input, githubToken, signal);
    signal.throwIfAborted();
    await prepareReviewSnapshot(review, githubToken, signal);
    signal.throwIfAborted();

    const report = await review.startAnalysis(signal);

    result = await completeReview(review, report);
  } catch (error) {
    result = getReviewFailure(options, error);
  }

  return closeReview(review, result);
}

async function prepareReviewInput(options: RunReviewOptions): Promise<ReviewInput> {
  const { owner, repo, prNumber, githubToken, systemPrompt, signal } = options;
  const request = { token: githubToken, owner, repo, prNumber, signal };
  const pullRequest = await getPullRequest(request);

  if (pullRequest.changed_files > MAX_FILES) {
    throw new ReviewInputError(`Pull request exceeds the file limit: ${pullRequest.changed_files} files, maximum ${MAX_FILES}. Review aborted.`);
  }

  const files = await getPullRequestFiles({ token: githubToken, owner, repo, pullRequest, signal });
  const pullRequestAfter = await getPullRequest(request);

  if (
    pullRequest.base.sha !== pullRequestAfter.base.sha ||
    pullRequest.head.sha !== pullRequestAfter.head.sha
  ) {
    throw new ReviewInputError("Pull request changed while fetching data. Run review again.");
  }

  if (files.length !== pullRequestAfter.changed_files) {
    throw new ReviewInputError(`Incomplete pull request file list: expected ${pullRequestAfter.changed_files} files, received ${files.length}. Review aborted.`);
  }

  if (!files.some((file) => file.patch?.trim())) {
    throw new ReviewInputError("No reviewable changes are available in the pull request diff. Review aborted.");
  }

  const mergeBaseSha = await getMergeBaseSha({
    token: githubToken,
    owner,
    repo,
    baseSha: pullRequest.base.sha,
    headSha: pullRequest.head.sha,
    signal,
  });

  return { owner, repo, pullRequest, mergeBaseSha, files, systemPrompt };
}

function getInputError(error: unknown): ReviewError {
  if (error instanceof ReviewPatchExecutionError) {
    return { code: "INVALID_REVIEW_INPUT", message: "Could not read the pull request diff with Git. Check that Git is installed and available on PATH." };
  }

  if (error instanceof ReviewInputError) {
    return { code: "INVALID_REVIEW_INPUT", message: error.message };
  }

  if (error instanceof z.ZodError) {
    const fields = error.issues.map((issue) => issue.path.join("."));

    return { code: "INVALID_REVIEW_INPUT", message: `Invalid data received from GitHub. Check fields: ${fields.join(", ")}.` };
  }

  if (!(error instanceof RequestError)) {
    return { code: "GITHUB_FAILED", message: "Failed to fetch pull request data." };
  }

  const headers = error.response?.headers;

  const isRateLimit = error.status === 429 || (
    error.status === 403 && (
      headers?.["x-ratelimit-remaining"] === "0" ||
      headers?.["retry-after"] !== undefined ||
      error.message.toLowerCase().includes("rate limit")
    )
  );

  if (!error.response || error.status === 0) {
    return { code: "GITHUB_FAILED", message: "Failed to connect to GitHub. Check your connection and try again." };
  }

  if (isRateLimit) {
    return { code: "GITHUB_RATE_LIMIT", message: "GitHub API rate limit exceeded. Try again later." };
  }

  if (error.status === 401) {
    return { code: "GITHUB_UNAUTHORIZED", message: "GitHub authentication failed." };
  }

  if (error.status === 403) {
    return { code: "GITHUB_FAILED", message: "GitHub denied access. Check token permissions and repository access." };
  }

  if (error.status === 404) {
    return { code: "GITHUB_FAILED", message: "Pull request or commit not found or inaccessible. Check repository access." };
  }

  if (error.status >= 500 && error.status <= 599) {
    return { code: "GITHUB_FAILED", message: "GitHub API is temporarily unavailable. Try again later." };
  }

  return { code: "GITHUB_FAILED", message: `GitHub API request failed (HTTP ${error.status}).` };
}
