import { ReviewConversation } from "./conversation.js";
import {
  closeReview,
  completeReview,
  getReviewFailure,
  prepareReviewSnapshot,
  validateReviewOptions,
  type ReviewOptions,
} from "./review-lifecycle.js";
import type { ReviewResult } from "./review-result.js";

export async function resumeReview(options: ReviewOptions): Promise<ReviewResult> {
  const invalid = validateReviewOptions(options);

  if (invalid) {
    return invalid;
  }

  const { reviewId, signal } = options;
  let review: ReviewConversation | undefined;
  let result: ReviewResult;

  try {
    review = await ReviewConversation.open(reviewId, options);
    signal.throwIfAborted();

    const report = review.state.report ?? await resumeAnalysis(review, options);

    result = await completeReview(review, report);
  } catch (error) {
    result = getReviewFailure(options, error);
  }

  return closeReview(review, result);
}

async function resumeAnalysis(review: ReviewConversation, options: ReviewOptions) {
  const { signal } = options;

  if (review.state.stage === "preparing_snapshot") {
    await prepareReviewSnapshot(review, options);
  }

  if (review.state.stage !== "analyzing") {
    return review.startAnalysis(signal);
  }

  let submission = await review.findAnalysisSubmission(review.state.requestId);
  signal.throwIfAborted();

  if (!submission) {
    return review.startAnalysis(signal);
  }

  if (submission.status === "queued" || submission.status === "placed") {
    submission = await review.waitForAnalysisSubmission(submission, signal);
  }

  if (submission.status === "unanswered" && submission.reason === "aborted" && !review.state.report) {
    signal.throwIfAborted();

    return review.resumeInterruptedAnalysis(submission, signal);
  }

  return review.readSavedReport(submission);
}
