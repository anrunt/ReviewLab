import {
  GenerationTask,
  hook,
  ToolResultEntry,
  UserEntry,
  type Conversation,
  type ConversationId,
  type EntryId,
  type TaskId,
  type Tx,
} from "@earendil-works/pi-durable";
import { getReportTechnicalErrorMessage, isReportRejectionCode, SUBMIT_REVIEW_REPORT_TOOL_NAME } from "./review-report-tool.js";
import { ReviewDoc } from "./review-state.js";

const REPORT_REMINDER = `Submit the complete review using ${SUBMIT_REVIEW_REPORT_TOOL_NAME} now.`;

export function createReviewHooks(conversation: Conversation) {
  return [hook(GenerationTask, {
    async afterTools(_assistantEntryId, resultEntryIds, _api, context) {
      await conversation.commit(async (tx) => {
        for (const entryId of resultEntryIds.toSorted((left, right) => left - right)) {
          const entry = await tx.entry(ToolResultEntry, entryId);
          const result = entry?.model?.[0];

          if (result?.role === "toolResult" && result.toolName === SUBMIT_REVIEW_REPORT_TOOL_NAME) {
            const state = await tx.doc(ReviewDoc, conversation.id);

            if (state.reportToolResultId === null || entryId > state.reportToolResultId) {
              state.reportToolResultId = entryId;
            }

            if (result.isError) {
              const diagnostics = entry?.data?.diagnostics ?? [];
              const rejected = diagnostics.some(({ code }) => isReportRejectionCode(code));

              if (rejected && !state.rejectedReportResultIds.includes(entryId)) {
                state.rejectedReportResultIds.push(entryId);
              }

              for (const { code } of diagnostics) {
                const message = getReportTechnicalErrorMessage(code);

                if (message !== undefined) {
                  state.lastError = message;
                  break;
                }
              }
            }
          }
        }
      }, context);
    },
    async onYield(_answer, api, context) {
      const shouldRemind = await conversation.commit(async (tx) => {
        const state = await tx.doc(ReviewDoc, conversation.id);

        if (!state.input || state.report || state.reportToolResultId !== null) {
          return false;
        }

        const reminderTaskId = state.reportReminderTaskId;

        if (reminderTaskId === api.taskId) {
          return true;
        }

        if (reminderTaskId !== null && await hasSavedReportReminder(tx, conversation.id, reminderTaskId)) {
          return false;
        }

        state.reportReminderTaskId = api.taskId;

        return true;
      }, context);

      if (shouldRemind) {
        return { continue: REPORT_REMINDER };
      }
    },
  })];
}

async function hasSavedReportReminder(tx: Tx, conversationId: ConversationId, taskId: TaskId) {
  const task = await tx.task(taskId);
  const outcome = task?.state.outcome;

  if (outcome?.status !== "completed") {
    return false;
  }

  const result = outcome.result;

  if (!result || typeof result !== "object" || !("entryId" in result) || typeof result.entryId !== "number") {
    return false;
  }

  const answerEntryId = result.entryId as EntryId;

  const page = await tx.scanEntries({
    conversationId,
    minEntryId: answerEntryId,
    order: "ascending",
  }, 2);

  const [answer, reminder] = page.items;
  const message = reminder?.model?.[0];

  return (
    answer?.id === answerEntryId &&
    reminder !== undefined &&
    reminder.byTaskId === taskId &&
    UserEntry.is(reminder) &&
    message?.role === "user" &&
    message.content === REPORT_REMINDER
  );
}
