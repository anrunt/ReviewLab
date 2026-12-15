import type { ReviewId } from "./review-paths.js";
import type { ReviewReport } from "./review-report.js";

export type ReviewResult =
  | { status: "completed"; reviewId: ReviewId; report: ReviewReport; warnings: ReviewWarning[] }
  | { status: "interrupted"; reviewId: ReviewId; message: string }
  | { status: "failed"; reviewId: ReviewId; error: ReviewError };

export type ReviewError = {
  code:
    | "GITHUB_RATE_LIMIT"
    | "GITHUB_UNAUTHORIZED"
    | "GITHUB_FAILED"
    | "INVALID_REVIEW_INPUT"
    | "OPENAI_LOGIN_REQUIRED"
    | "MODEL_ERROR"
    | "RETRY_NOT_ALLOWED"
    | "SNAPSHOT_FAILED"
    | "CONVERSATION_FAILED";
  message: string;
};

export type ReviewWarning = {
  code: "MISSING_PATCHES" | "SNAPSHOT_CLEANUP_FAILED" | "CONVERSATION_CLOSE_FAILED";
  message: string;
};
