import { randomUUID } from "node:crypto";
import { chmod, mkdir, open, rmdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { stripVTControlCharacters } from "node:util";
import { BACKGROUND_CONTEXT, withAbortSignal, withCancel, type Context } from "@earendil-works/chord/context";
import { createModels, type Models } from "@earendil-works/pi-ai/models";
import {
  AssistantEntry,
  createRegistry,
  defineExtension,
  Harness,
  ToolResultEntry,
  type Conversation,
  type ConversationId,
  type EntryId,
  type HarnessOptions,
  type Registry,
  type Storage,
  type Submission,
  type SubmissionRecord,
} from "@earendil-works/pi-durable";
import { openNodeSqliteStorage } from "@earendil-works/pi-durable/storage/sqlite/node";
import { getConversationModelRuntime, getDataDir } from "./auth.js";
import { createReviewHooks } from "./review-hooks.js";
import { isReportRejectionCode, submitReviewReportTool } from "./review-report-tool.js";
import { ReviewDoc, type ReviewInput, type ReviewState } from "./review-state.js";
import { createMergeBaseReadTool, createSnapshotListTool, createSnapshotReadTool, createSnapshotSearchTool } from "./snapshot-tools.js";
import { getSnapshotPath } from "./snapshot.js";

const MODEL = { provider: "openai", modelId: "gpt-6.1-sol" };

const CONVERSATION_TIMEOUT_MS = 150_000;

const REPORT_REJECTION_LIMIT = 2;

class ConversationError extends Error {}

class ReportRejectionLimitError extends ConversationError {}

export class ReviewConversation {
  private constructor(
    readonly conversation: Conversation,
    readonly state: Readonly<ReviewState> & { readonly input: ReviewInput },
    private readonly resources: Awaited<ReturnType<typeof openConversationHarness>>,
    private readonly modelAccess: { current?: Models },
  ) {}

  static async create(input: ReviewInput) {
    const models = await getReviewModels();
    const resources = await openConversationHarness(models);
    const { harness, context } = resources;

    try {
      await ensureNoPendingWork(harness, context);

      const conversation = await harness.createConversation({
        ownership: { kind: "ownerless" },
        agent: { model: MODEL, thinkingLevel: "high", instructions: input.systemPrompt, tools: [] },
        init: async (tx, conversationId) => {
          const state = await tx.doc(ReviewDoc, conversationId);

          state.input = input;
        },
      }, context);

      const state = await readReviewState(conversation, harness, context);

      return new ReviewConversation(conversation, state, resources, { current: models });
    } catch (error) {
      await resources.close();

      if (error instanceof ConversationError) {
        throw error;
      }

      throw new ConversationError("Failed to prepare the conversation. Check the application data directory, permissions and available disk space.");
    }
  }

  static async open(reviewId: ConversationId) {
    const emptyModels = createModels();
    const modelAccess: { current?: Models } = {};
    const resources = await openConversationHarness(() => modelAccess.current ?? emptyModels);
    const { harness, context } = resources;

    try {
      const conversation = await harness.conversation(reviewId, context);

      if (!conversation) {
        throw new ConversationError(`Review ${reviewId} not found.`);
      }

      const state = await readReviewState(conversation, harness, context);

      return new ReviewConversation(conversation, state, resources, modelAccess);
    } catch (error) {
      await resources.close();

      if (error instanceof ConversationError) {
        throw error;
      }

      throw new ConversationError("Failed to read saved review state.");
    }
  }

  async findAnalysisSubmission() {
    const requestId = this.state.requestId;
    const { context } = this.resources;

    if (requestId === null) {
      throw new ConversationError(`Review ${this.conversation.id} has no saved request ID.`);
    }

    try {
      const submission = await this.conversation.commit(
        (tx) => tx.submissionByRequest(this.conversation.id, requestId),
        context,
      );

      if (!submission || submission.status === "unanswered") {
        await checkReportRejectionLimit(this.conversation, this.state, context);
      }

      return submission;
    } catch (error) {
      if (error instanceof ConversationError) {
        throw error;
      }

      throw new ConversationError("Failed to look up the saved analysis submission.");
    }
  }

  async readSavedAnswer(submission: SubmissionRecord) {
    const context = withAbortSignal(AbortSignal.timeout(CONVERSATION_TIMEOUT_MS), BACKGROUND_CONTEXT);

    try {
      return await readAnswer(this.conversation, this.resources.harness, submission, context);
    } catch (error) {
      if (error instanceof ConversationError) {
        throw error;
      }

      throw new ConversationError("Failed to read the saved analysis result.");
    }
  }

  async startAnalysis() {
    const analysisContext = withAbortSignal(AbortSignal.timeout(CONVERSATION_TIMEOUT_MS), BACKGROUND_CONTEXT);

    await this.prepareAnalysisRuntime(analysisContext);

    return submitConversation(this.conversation, this.resources.harness, JSON.stringify(this.state.input.files));
  }

  async retryAnalysis(previous: SubmissionRecord) {
    if (previous.type !== "input" || previous.requestId === undefined) {
      throw new ConversationError("Expected an analysis input with a saved request ID.");
    }

    const context = withAbortSignal(AbortSignal.timeout(CONVERSATION_TIMEOUT_MS), BACKGROUND_CONTEXT);

    await this.prepareAnalysisRuntime(context);

    return submitConversation(this.conversation, this.resources.harness, JSON.stringify(this.state.input.files), previous.requestId);
  }

  async waitForAnalysisSubmission(record: SubmissionRecord) {
    if (
      record.type !== "input" ||
      record.conversationId !== this.conversation.id ||
      (record.status !== "queued" && record.status !== "placed")
    ) {
      throw new ConversationError("Expected a pending analysis submission for this review.");
    }

    const controller = new AbortController();
    let timedOut = false;

    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, CONVERSATION_TIMEOUT_MS);

    const cancel = () => controller.abort();
    process.on("SIGINT", cancel);
    process.on("SIGTERM", cancel);
    const context = withAbortSignal(controller.signal, BACKGROUND_CONTEXT);

    try {
      const submission = await this.resources.harness.submission(record.id, context);

      if (!submission) {
        throw new ConversationError("The saved analysis submission was not found.");
      }

      await this.prepareAnalysisRuntime(context, this.conversation.id);

      return await waitForAnalysisResult(this.conversation, this.resources.harness, submission, context);
    } catch (error) {
      if (error instanceof ReportRejectionLimitError) {
        throw error;
      }

      if (timedOut) {
        throw new ConversationError(`Waiting for the analysis exceeded its ${CONVERSATION_TIMEOUT_MS / 1000}-second time limit.`);
      }

      if (controller.signal.aborted) {
        throw new ConversationError("Waiting for the analysis was cancelled.");
      }

      if (error instanceof ConversationError) {
        throw error;
      }

      throw new ConversationError("Failed to wait for the saved analysis submission.");
    } finally {
      clearTimeout(timeout);
      process.off("SIGINT", cancel);
      process.off("SIGTERM", cancel);
    }
  }

  close() {
    return this.resources.close();
  }

  private async prepareAnalysisRuntime(context: Context, allowedConversationId?: ConversationId) {
    const { harness, registry } = this.resources;

    try {
      await ensureNoPendingWork(harness, context, allowedConversationId);

      if (!this.modelAccess.current) {
        this.modelAccess.current = await getReviewModels();
      }

      await configureReviewTools(this.conversation, registry, this.state.input, context);
    } catch (error) {
      if (error instanceof ConversationError) {
        throw error;
      }

      throw new ConversationError("Failed to prepare the saved review for analysis. Check model login and conversation storage.");
    }
  }
}

async function getReviewModels() {
  const models = await getConversationModelRuntime();

  if (!models.getModel(MODEL.provider, MODEL.modelId)) {
    throw new ConversationError("openai/gpt-6.1-sol is not in the installed model catalog. No alternative model will be selected.");
  }

  return models;
}

async function openConversationHarness(models: HarnessOptions["models"]) {
  const dataDir = getDataDir();
  const databasePath = join(dataDir, "conversations.sqlite");
  const lockPath = join(dataDir, "conversations.lock");
  const context = withAbortSignal(AbortSignal.timeout(CONVERSATION_TIMEOUT_MS), BACKGROUND_CONTEXT);
  const registry = createRegistry();

  const options: HarnessOptions = {
    models,
    registry,
    identity: { attribution: null, userAgent: { custom: "ReviewLab" } },
    settings: {
      stream: { timeoutMs: 60_000, maxRetries: 0, deferred: false },
      retry: { enabled: true, maxRetries: 1, baseDelayMs: 1_000, maxAgentDelayMs: 5_000 },
      compaction: { enabled: true },
      afterFailedRun: "withdraw",
    },
  };

  let ownsLock = false;
  let storage: Storage | undefined;
  let harness: Harness | undefined;

  async function close() {
    try {
      if (harness) {
        await harness.close(BACKGROUND_CONTEXT);
        harness = undefined;
        storage = undefined;
      } else if (storage) {
        await storage.close(BACKGROUND_CONTEXT);
        storage = undefined;
      }

      if (ownsLock) {
        await rmdir(lockPath);
        ownsLock = false;
      }
    } catch {
      throw new ConversationError("Could not cleanly close conversation storage or release its lock. Confirm no process is using the database before removing conversations.lock.");
    }
  }

  try {
    await mkdir(dataDir, { recursive: true, mode: 0o700 });

    if (((await stat(dataDir)).mode & 0o077) !== 0) {
      throw new ConversationError("The application data directory must be private (permissions 0700). Set its permissions before running a conversation.");
    }

    try {
      await mkdir(lockPath, { mode: 0o700 });
      ownsLock = true;
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "EEXIST") {
        throw new ConversationError("Conversation storage is locked. Stop the other conversation process first. After a crash, remove conversations.lock from the application data directory only after confirming no process is using it.");
      }

      throw error;
    }

    const file = await open(databasePath, "a", 0o600);

    try {
      await file.chmod(0o600);
    } finally {
      await file.close();
    }

    for (const suffix of ["-wal", "-shm"]) {
      try {
        await chmod(`${databasePath}${suffix}`, 0o600);
      } catch (error) {
        if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) {
          throw error;
        }
      }
    }

    storage = await openNodeSqliteStorage(databasePath);
    harness = await Harness.open(storage, options, context);

    return { harness, context, registry, close };
  } catch (error) {
    await close();

    if (error instanceof ConversationError) {
      throw error;
    }

    throw new ConversationError("Failed to open conversation storage. Check the application data directory, permissions and available disk space.");
  }
}

async function ensureNoPendingWork(harness: Harness, context: Context, allowedConversationId?: ConversationId) {
  const pending = await harness.inspect(context);
  const hasPendingTasks = pending.tasks.some(({ record }) => record.conversationId !== allowedConversationId);
  const hasPendingSubmissions = pending.submissions.some((submission) => submission.conversationId !== allowedConversationId);

  if (hasPendingTasks || hasPendingSubmissions) {
    if (allowedConversationId !== undefined) {
      throw new ConversationError("Cannot resume this analysis while the database contains unfinished work for another review.");
    }

    throw new ConversationError("The database contains unfinished work. It will not be resumed automatically and no new request will be submitted. Keep the database for explicit recovery.");
  }
}

async function readReviewState(conversation: Conversation, harness: Harness, context: Context) {
  const state = await harness.snapshot(ReviewDoc, conversation.id, context);

  const input = state?.input;

  if (!state || !input) {
    throw new ConversationError(`Review ${conversation.id} has no saved review input.`);
  }

  return { ...state, input };
}

async function submitConversation(conversation: Conversation, harness: Harness, content: string, previousRequestId?: string) {
  if (!content.trim()) {
    throw new ConversationError("Conversation input must not be empty.");
  }

  const controller = new AbortController();
  let timedOut = false;
  let submissionInProgress = false;

  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, CONVERSATION_TIMEOUT_MS);

  const cancel = () => controller.abort();
  process.on("SIGINT", cancel);
  process.on("SIGTERM", cancel);
  const context = withAbortSignal(controller.signal, BACKGROUND_CONTEXT);

  try {
    const requestId = await conversation.commit(async (tx) => {
      const state = await tx.doc(ReviewDoc, conversation.id);

      if (!state.input) {
        throw new ConversationError("The review input has not been saved.");
      }

      if (state.stage !== "snapshot_ready" && state.stage !== "analyzing") {
        throw new ConversationError("The repository snapshot is not ready for analysis.");
      }

      if (previousRequestId !== undefined) {
        if (state.stage !== "analyzing") {
          throw new ConversationError("The review must be in the analyzing stage to retry analysis.");
        }

        state.requestId = `review-${conversation.id}:analysis:${randomUUID()}`;
      } else if (state.requestId === null) {
        state.requestId = `review-${conversation.id}:analysis:1`;
      }

      state.stage = "analyzing";
      state.lastError = null;

      return state.requestId;
    }, context);

    submissionInProgress = true;
    const submission = await conversation.submit({ type: "input", content, requestId }, context);
    const settled = await waitForAnalysisResult(conversation, harness, submission, context);
    submissionInProgress = false;

    if (settled.status === "unanswered") {
      if (settled.reason === "model_error" || settled.reason === "no_model") {
        throw new ConversationError("OpenAI did not complete the request. Check OAuth login, model access, quota and connectivity. No model or API-key fallback was used.");
      }

      throw new ConversationError("The input was saved but ended without an answer.");
    }

    const text = await readAnswer(conversation, harness, settled, context);

    return { text };
  } catch (error) {
    if (error instanceof ReportRejectionLimitError) {
      throw error;
    }

    if (submissionInProgress) {
      try {
        await conversation.abort(withAbortSignal(AbortSignal.timeout(10_000), BACKGROUND_CONTEXT));
      } catch {
        throw new ConversationError("Could not confirm that the conversation stopped. Storage will be closed; unfinished work may remain for explicit recovery.");
      }
    }

    if (controller.signal.aborted) {
      throw new ConversationError(timedOut ? "Conversation exceeded its 150-second time limit." : "Conversation cancelled.");
    }

    if (error instanceof ConversationError) {
      throw error;
    }

    throw new ConversationError("Failed to run or read the conversation. Check the application data directory, permissions and available disk space.");
  } finally {
    clearTimeout(timeout);
    process.off("SIGINT", cancel);
    process.off("SIGTERM", cancel);
  }
}

async function readAnswer(
  conversation: Conversation,
  harness: Harness,
  record: SubmissionRecord,
  context: Context,
) {
  if (record.type !== "input" || record.status !== "done" || record.conversationId !== conversation.id) {
    throw new ConversationError("The saved submission does not contain a completed answer.");
  }

  const state = await harness.snapshot(ReviewDoc, conversation.id, context);
  await checkReportRejectionLimit(conversation, state, context);

  if (!state?.report) {
    throw new ConversationError("The model finished without submitting a validated review report.");
  }

  const answer = await conversation.commit(
    (tx) => tx.entry(AssistantEntry, record.answer),
    context,
  );

  const response = answer?.model?.[0];

  if (response?.role !== "assistant") {
    throw new ConversationError("The saved answer is missing or invalid.");
  }

  if (response.stopReason !== "stop") {
    throw new ConversationError("The model did not return a complete final answer.");
  }

  const text = response.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("\n")
    .trim();

  if (!text) {
    throw new ConversationError("The model completed without a text answer.");
  }

  return text;
}

async function waitForAnalysisResult(conversation: Conversation, harness: Harness, submission: Submission, context: Context) {
  const watch = await harness.watchDoc(ReviewDoc, conversation.id, context);

  if (!watch) {
    throw new ConversationError("The saved review state was not found.");
  }

  const wait = withCancel(context);

  try {
    let rejectedEntryId = getReportRejectionLimitEntryId(watch.value);

    if (rejectedEntryId === undefined) {
      const reportRejected = new Promise<EntryId>((resolve) => {
        watch.start(async (state) => {
          const entryId = getReportRejectionLimitEntryId(state);

          if (entryId !== undefined) {
            resolve(entryId);
          }
        });
      });

      const result = await Promise.race([reportRejected, submission.wait(wait.context)]);

      if (typeof result !== "number") {
        if (result.status === "unanswered") {
          const state = await harness.snapshot(ReviewDoc, conversation.id, context);
          await checkReportRejectionLimit(conversation, state, context);
        }

        return result;
      }

      rejectedEntryId = result;
    }

    wait.cancel();

    const stopContext = withAbortSignal(AbortSignal.timeout(10_000), BACKGROUND_CONTEXT);

    try {
      await conversation.abort(stopContext);
    } catch {
      throw new ReportRejectionLimitError("The review report was rejected after one correction. Could not confirm that the conversation stopped.");
    }

    throw await readReportRejectionError(conversation, rejectedEntryId, stopContext);
  } finally {
    wait.cancel();
    await watch.stop();
  }
}

async function checkReportRejectionLimit(conversation: Conversation, state: Readonly<ReviewState> | null | undefined, context: Context) {
  const entryId = getReportRejectionLimitEntryId(state);

  if (entryId !== undefined) {
    throw await readReportRejectionError(conversation, entryId, context);
  }
}

function getReportRejectionLimitEntryId(state: Readonly<ReviewState> | null | undefined) {
  const ids = state?.rejectedReportResultIds ?? [];

  return ids.length >= REPORT_REJECTION_LIMIT ? ids.at(-1) : undefined;
}

async function readReportRejectionError(conversation: Conversation, entryId: EntryId, context: Context) {
  const entry = await conversation.commit((tx) => tx.entry(ToolResultEntry, entryId), context).catch(() => undefined);

  const detail = (entry?.data?.diagnostics ?? [])
    .filter(({ code }) => isReportRejectionCode(code))
    .map(({ message }) => stripVTControlCharacters(message.split("\n\nReceived arguments:\n", 1)[0]).trim())
    .filter(Boolean)
    .join("\n");

  const message = "The review report was rejected after one correction.";

  return new ReportRejectionLimitError(detail ? `${message}\n${detail}` : message);
}

async function configureReviewTools(conversation: Conversation, registry: Registry, input: ReviewInput, context: Context) {
  const snapshotPath = getSnapshotPath(conversation.id);

  const tools = [
    createSnapshotReadTool(snapshotPath),
    createSnapshotListTool(snapshotPath),
    createSnapshotSearchTool(snapshotPath),
    createMergeBaseReadTool(input),
    submitReviewReportTool,
  ];

  registry.install(defineExtension({
    name: "repo_snapshot",
    tools,
    hooks: createReviewHooks(conversation),
  }));

  await conversation.configure({ tools }, context);
}
