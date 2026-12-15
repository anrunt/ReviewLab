import { RetryNotAllowedError, ReviewAlreadyRunningError, ReviewConversation } from "./conversation.js";
import { closeReview, completeReview, getReviewFailure, validateReviewOptions, type ReviewOptions } from "./review-lifecycle.js";
import type { ReviewResult } from "./review-result.js";

export async function retryReview(options: ReviewOptions): Promise<ReviewResult> {
  const invalid = validateReviewOptions(options);

  if (invalid) {
    return invalid;
  }

  const { reviewId, githubToken, signal } = options;
  let review: ReviewConversation | undefined;
  let result: ReviewResult;

  try {
    review = await ReviewConversation.open(reviewId, githubToken);
    signal.throwIfAborted();

    if (review.state.report) {
      throw new RetryNotAllowedError("This review already has a saved report.");
    }

    if (review.state.stage !== "analyzing" || !review.state.requestId) {
      throw new RetryNotAllowedError("There is no previous analysis to retry.");
    }

    if (review.reportCorrectionExhausted) {
      throw new RetryNotAllowedError("The review report was rejected after one correction.");
    }

    const submission = await review.findAnalysisSubmission();
    signal.throwIfAborted();

    if (submission?.status !== "unanswered" || submission.reason !== "model_error") {
      throw new RetryNotAllowedError("Only an analysis that ended with a model error can be retried.");
    }

    const report = await review.retryAnalysis(submission, signal);

    result = await completeReview(review, report);
  } catch (error) {
    if (error instanceof ReviewAlreadyRunningError) {
      result = { status: "failed", reviewId, error: { code: "RETRY_NOT_ALLOWED", message: error.message } };
    } else {
      result = getReviewFailure(options, error);
    }
  }

  return closeReview(review, result);
}
