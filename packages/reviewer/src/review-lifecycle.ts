import { BACKGROUND_CONTEXT } from "@earendil-works/chord/context";
import { OpenAILoginRequiredError } from "./auth.js";
import { ConversationError, ConversationInterruptedError, ModelError, RetryNotAllowedError, type ReviewConversation } from "./conversation.js";
import type { GitHubOptions } from "./github.js";
import type { ReviewId } from "./review-paths.js";
import type { ReviewReport } from "./review-report.js";
import type { ReviewError, ReviewResult, ReviewWarning } from "./review-result.js";
import { ReviewDoc, reviewProgressSchema, setReviewProgress, type ReviewInput } from "./review-state.js";
import { downloadSnapshot, removeSnapshot, SnapshotError } from "./snapshot.js";

export type ReviewOptions = GitHubOptions & {
  reviewId: ReviewId;
  signal: AbortSignal;
};

export function validateReviewOptions({ reviewId, githubToken, signal }: ReviewOptions): ReviewResult | undefined {
  if (signal.aborted) {
    return { status: "interrupted", reviewId, message: "Review interrupted." };
  }

  if (!githubToken?.trim()) {
    return { status: "failed", reviewId, error: { code: "GITHUB_UNAUTHORIZED", message: "Missing GitHub token." } };
  }
}

export async function prepareReviewSnapshot(review: ReviewConversation, options: ReviewOptions) {
  const { signal } = options;
  const { conversation, state: { input } } = review;
  let snapshotError: string | null = null;

  try {
    await downloadSnapshot(review.id, input.owner, input.repo, input.pullRequest.head.sha, options, signal);
  } catch {
    signal.throwIfAborted();
    snapshotError = "Failed to prepare the repository snapshot. Check GitHub access, connectivity, application data directory permissions and available disk space.";
  }

  try {
    await conversation.commit(async (tx) => {
      const state = await tx.doc(ReviewDoc, conversation.id);
      const progress = reviewProgressSchema.safeParse(state);

      if (!progress.success || progress.data.stage !== "preparing_snapshot") {
        throw new SnapshotError("Cannot update snapshot preparation status outside preparing_snapshot.");
      }

      setReviewProgress(
        state,
        snapshotError === null
          ? { stage: "snapshot_ready", requestId: null }
          : { stage: "preparing_snapshot", requestId: null },
      );
      state.lastError = snapshotError;
    }, BACKGROUND_CONTEXT);
  } catch (error) {
    if (error instanceof SnapshotError) {
      throw error;
    }

    throw new SnapshotError("Failed to save the snapshot preparation status. Keep the review data for recovery.");
  }

  if (snapshotError !== null) {
    throw new SnapshotError(snapshotError);
  }
}

export async function completeReview(review: ReviewConversation, report: ReviewReport): Promise<ReviewResult> {
  const warnings = getReviewWarnings(review.state.input);

  try {
    await removeSnapshot(review.id);
  } catch {
    warnings.push({ code: "SNAPSHOT_CLEANUP_FAILED", message: "Could not remove the review snapshot." });
  }

  return { status: "completed", reviewId: review.id, report, warnings };
}

export function getReviewFailure({ reviewId, signal }: ReviewOptions, error: unknown): ReviewResult {
  if (error instanceof ConversationInterruptedError || (signal.aborted && error === signal.reason)) {
    return { status: "interrupted", reviewId, message: "Review interrupted." };
  }

  return { status: "failed", reviewId, error: getAnalysisError(error) };
}

export async function closeReview(review: ReviewConversation | undefined, result: ReviewResult): Promise<ReviewResult> {
  if (!review) {
    return result;
  }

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

  return result;
}

function getReviewWarnings({ files }: ReviewInput): ReviewWarning[] {
  const warnings: ReviewWarning[] = [];
  const filesWithoutPatch = files.filter((file) => !file.patch?.trim());
  const filesWithPatchCount = files.length - filesWithoutPatch.length;

  if (filesWithoutPatch.length > 0) {
    const filenames = filesWithoutPatch.map((file) => `- ${file.filename}`).join("\n");

    warnings.push({
      code: "MISSING_PATCHES",
      message: `Review input is partial: ${filesWithPatchCount} of ${files.length} files have reviewable changes. Files without a usable diff:\n${filenames}`,
    });
  }

  return warnings;
}

function getAnalysisError(error: unknown): ReviewError {
  if (error instanceof OpenAILoginRequiredError) {
    return { code: "OPENAI_LOGIN_REQUIRED", message: error.message };
  }

  if (error instanceof SnapshotError) {
    return { code: "SNAPSHOT_FAILED", message: error.message };
  }

  if (error instanceof ModelError) {
    return { code: "MODEL_ERROR", message: error.message };
  }

  if (error instanceof RetryNotAllowedError) {
    return { code: "RETRY_NOT_ALLOWED", message: error.message };
  }

  if (error instanceof ConversationError) {
    return { code: "CONVERSATION_FAILED", message: error.message };
  }

  return { code: "CONVERSATION_FAILED", message: "Failed to run review conversation." };
}
