import { BACKGROUND_CONTEXT } from "@earendil-works/chord/context";
import { RequestError } from "octokit";
import { z } from "zod";
import { OpenAILoginRequiredError } from "./auth.js";
import { ConversationError, ConversationInterruptedError, ReviewConversation } from "./conversation.js";
import { getMergeBaseSha, getPullRequest, getPullRequestFiles, MAX_FILES, ReviewInputError } from "./github.js";
import type { ReviewId } from "./review-paths.js";
import type { ReviewError, ReviewResult, ReviewWarning } from "./review-result.js";
import { ReviewDoc, type ReviewInput } from "./review-state.js";
import { downloadSnapshot, removeSnapshot } from "./snapshot.js";

export type RunReviewOptions = {
  reviewId: ReviewId;
  owner: string;
  repo: string;
  prNumber: number;
  githubToken: string;
  systemPrompt: string;
  signal: AbortSignal;
};

class SnapshotError extends Error {}

export async function runReview(options: RunReviewOptions): Promise<ReviewResult> {
  const { reviewId, githubToken, signal } = options;
  const warnings: ReviewWarning[] = [];
  let input: ReviewInput;

  try {
    signal.throwIfAborted();
    input = await prepareReviewInput(options, warnings);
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
    const cleanupWarning = await cleanupReviewSnapshot(reviewId);

    if (cleanupWarning) {
      warnings.push(cleanupWarning);
    }

    result = { status: "completed", reviewId, report, warnings };
  } catch (error) {
    if (error instanceof ConversationInterruptedError || (signal.aborted && error === signal.reason)) {
      result = { status: "interrupted", reviewId, message: "Review interrupted." };
    } else {
      result = { status: "failed", reviewId, error: getAnalysisError(error) };
    }
  }

  if (review) {
    try {
      await review.close();
    } catch {
      const message = "Could not cleanly close conversation storage.";

      if (result.status === "completed") {
        result.warnings.push({ code: "CONVERSATION_CLOSE_FAILED", message });
      } else if (result.status === "interrupted") {
        result.message += ` ${message}`;
      } else {
        result.error.message += ` ${message}`;
      }
    }
  }

  return result;
}

async function prepareReviewInput(options: RunReviewOptions, warnings: ReviewWarning[]): Promise<ReviewInput> {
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

  const filesWithoutPatch = files.filter((file) => !file.patch?.trim());
  const filesWithPatchCount = files.length - filesWithoutPatch.length;

  if (filesWithPatchCount === 0) {
    throw new ReviewInputError("No text patches are available for review. Review aborted.");
  }

  if (filesWithoutPatch.length > 0) {
    const filenames = filesWithoutPatch.map((file) => `- ${file.filename}`).join("\n");

    warnings.push({
      code: "MISSING_PATCHES",
      message: `Review input is partial: ${filesWithPatchCount} of ${files.length} files have non-empty text patches. Files without a text patch:\n${filenames}`,
    });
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

export async function prepareReviewSnapshot(review: ReviewConversation, githubToken: string, signal?: AbortSignal) {
  const { conversation, state: { input } } = review;
  let snapshotError: string | null = null;

  try {
    await downloadSnapshot(review.id, input.owner, input.repo, input.pullRequest.head.sha, githubToken, signal);
  } catch {
    signal?.throwIfAborted();
    snapshotError = "Failed to prepare the repository snapshot. Check GitHub access, connectivity, application data directory permissions and available disk space.";
  }

  try {
    await conversation.commit(async (tx) => {
      const state = await tx.doc(ReviewDoc, conversation.id);
      state.stage = snapshotError === null ? "snapshot_ready" : "preparing_snapshot";
      state.lastError = snapshotError;
    }, BACKGROUND_CONTEXT);
  } catch {
    throw new SnapshotError("Failed to save the snapshot preparation status. Keep the review data for recovery.");
  }

  if (snapshotError !== null) {
    throw new SnapshotError(snapshotError);
  }
}

export async function cleanupReviewSnapshot(reviewId: ReviewId): Promise<ReviewWarning | undefined> {
  try {
    await removeSnapshot(reviewId);
  } catch {
    return { code: "SNAPSHOT_CLEANUP_FAILED", message: "Could not remove the review snapshot." };
  }
}

function getInputError(error: unknown): ReviewError {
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

function getAnalysisError(error: unknown): ReviewError {
  if (error instanceof OpenAILoginRequiredError) {
    return { code: "OPENAI_LOGIN_REQUIRED", message: error.message };
  }

  if (error instanceof SnapshotError) {
    return { code: "SNAPSHOT_FAILED", message: error.message };
  }

  if (error instanceof ConversationError) {
    return { code: "CONVERSATION_FAILED", message: error.message };
  }

  return { code: "CONVERSATION_FAILED", message: "Failed to run review conversation." };
}
