import type { Draft } from "@earendil-works/chord";
import { defineDoc, type EntryId, type TaskId } from "@earendil-works/pi-durable";
import { z } from "zod";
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

export const reviewProgressSchema = z.discriminatedUnion("stage", [
  z.object({ stage: z.literal("preparing_snapshot"), requestId: z.null() }),
  z.object({ stage: z.literal("snapshot_ready"), requestId: z.null() }),
  z.object({
    stage: z.literal("analyzing"),
    requestId: z.string().refine((requestId) => requestId.trim().length > 0),
  }),
]);

export type ReviewProgress = z.infer<typeof reviewProgressSchema>;

type ReviewStateFields = {
  input: ReviewInput | null;
  lastError: string | null;
  reportToolResultId: EntryId | null;
  reportReminderTaskId: TaskId | null;
  rejectedReportResultIds: EntryId[];
  report: ReviewReport | null;
};

export type ReviewState = ReviewStateFields & ReviewProgress;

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

export function setReviewProgress(state: Draft<ReviewState>, progress: ReviewProgress) {
  Object.assign(state, progress);
}
