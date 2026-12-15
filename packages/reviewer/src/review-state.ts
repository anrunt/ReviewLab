import { defineDoc, type EntryId, type TaskId } from "@earendil-works/pi-durable";
import type { getPullRequest, getPullRequestFiles } from "./github.js";
import type { ReviewReport } from "./review-report.js";

export type ReviewInput = {
  owner: string;
  repo: string;
  pullRequest: Awaited<ReturnType<typeof getPullRequest>>;
  mergeBaseSha: string;
  files: Awaited<ReturnType<typeof getPullRequestFiles>>;
  systemPrompt: string;
};

export type ReviewState = {
  input: ReviewInput | null;
  stage: "preparing_snapshot" | "snapshot_ready" | "analyzing";
  requestId: string | null;
  lastError: string | null;
  reportToolResultId: EntryId | null;
  reportReminderTaskId: TaskId | null;
  rejectedReportResultIds: EntryId[];
  report: ReviewReport | null;
};

export const ReviewDoc = defineDoc<ReviewState>({
  kind: "app.review",
  version: 4,
  scope: "conversation",
  history: "latest",
  fork: "initial",
  initial: () => ({
    input: null,
    stage: "preparing_snapshot",
    requestId: null,
    lastError: null,
    reportToolResultId: null,
    reportReminderTaskId: null,
    rejectedReportResultIds: [],
    report: null,
  }),
  checkpointWhen: () => false,
});
