import { randomUUID } from "node:crypto";
import { chmod, mkdir, open, realpath, stat } from "node:fs/promises";
import { basename, join } from "node:path";
import { stripVTControlCharacters } from "node:util";
import { isChordError } from "@earendil-works/chord";
import { BACKGROUND_CONTEXT, withAbortSignal, withCancel, type Context } from "@earendil-works/chord/context";
import { processLock } from "@earendil-works/chord/node";
import { createModels, type Models } from "@earendil-works/pi-ai/models";
import {
  createRegistry,
  defineExtension,
  Harness,
  ROOT_CONVERSATION_ID,
  ToolResultEntry,
  type Conversation,
  type EntryId,
  type HarnessOptions,
  type Registry,
  type Storage,
  type Submission,
  type SubmissionRecord,
} from "@earendil-works/pi-durable";
import { openNodeSqliteStorage } from "@earendil-works/pi-durable/storage/sqlite/node";
import { getConversationModelRuntime, OpenAILoginRequiredError } from "./auth.js";
import { createReviewHooks } from "./review-hooks.js";
import { getReviewPaths, type ReviewId } from "./review-paths.js";
import { createSubmitReviewReportTool, isReportRejectionCode } from "./review-report-tool.js";
import { ReviewDoc, reviewProgressSchema, setReviewProgress, type ReviewInput, type ReviewState } from "./review-state.js";
import { ensureSnapshotAvailable, SnapshotError } from "./snapshot.js";
import type { GitHubOptions } from "./github.js";
import { createMergeBaseReadTool, createSnapshotListTool, createSnapshotReadTool, createSnapshotSearchTool } from "./snapshot-tools.js";

const MODEL = { provider: "openai", modelId: "gpt-6.1-sol" };

const CONVERSATION_TIMEOUT_MS = 150_000;

const REPORT_REJECTION_LIMIT = 2;

export class ConversationError extends Error {}

export class ConversationInterruptedError extends ConversationError {}

export class ReviewAlreadyRunningError extends ConversationError {}

export class ModelError extends ConversationError {}

export class RetryNotAllowedError extends ConversationError {}

class ReportRejectionLimitError extends ConversationError {}

type AnalysisContext = ReturnType<typeof createAnalysisContext>;

export class ReviewConversation {
  private constructor(
    readonly id: ReviewId,
    readonly conversation: Conversation,
    readonly state: Readonly<ReviewState> & { readonly input: ReviewInput },
    private readonly resources: Awaited<ReturnType<typeof openConversationHarness>>,
    private readonly modelAccess: { current?: Models },
    private readonly github: GitHubOptions,
  ) {}

  static async create(reviewId: ReviewId, input: ReviewInput, github: GitHubOptions, signal: AbortSignal) {
    const models = await getReviewModels(signal);
    const resources = await openConversationHarness(reviewId, "create", models);
    const { harness, context } = resources;

    try {
      const conversation = await harness.root(context, {
        agent: { model: MODEL, thinkingLevel: "high", instructions: input.systemPrompt, tools: [] },
        init: async (tx, conversationId) => {
          const state = await tx.doc(ReviewDoc, conversationId);

          state.input = input;
        },
      });

      const state = await readReviewState(conversation, harness, context);

      return new ReviewConversation(reviewId, conversation, state, resources, { current: models }, github);
    } catch (error) {
      await resources.close();

      if (error instanceof ConversationError) {
        throw error;
      }

      throw new ConversationError("Failed to prepare the conversation. Check the application data directory, permissions and available disk space.");
    }
  }

  static async open(reviewId: ReviewId, github: GitHubOptions) {
    const emptyModels = createModels();
    const modelAccess: { current?: Models } = {};
    const resources = await openConversationHarness(reviewId, "resume", () => modelAccess.current ?? emptyModels);
    const { harness, context } = resources;

    try {
      const conversation = await harness.conversation(ROOT_CONVERSATION_ID, context);

      if (!conversation) {
        throw new ConversationError(`Review ${reviewId} not found.`);
      }

      const state = await readReviewState(conversation, harness, context);

      return new ReviewConversation(reviewId, conversation, state, resources, modelAccess, github);
    } catch (error) {
      await resources.close();

      if (error instanceof ConversationError) {
        throw error;
      }

      throw new ConversationError("Failed to read saved review state.");
    }
  }

  get reportCorrectionExhausted() {
    return getReportRejectionLimitEntryId(this.state) !== undefined;
  }

  async findAnalysisSubmission(requestId: string) {
    const { context } = this.resources;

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

  async readSavedReport(submission: SubmissionRecord) {
    const context = withAbortSignal(AbortSignal.timeout(CONVERSATION_TIMEOUT_MS), BACKGROUND_CONTEXT);

    try {
      return await readReport(this.conversation, this.resources.harness, submission, context);
    } catch (error) {
      if (error instanceof ConversationError) {
        throw error;
      }

      throw new ConversationError("Failed to read the saved analysis result.");
    }
  }

  async startAnalysis(signal: AbortSignal) {
    const analysis = createAnalysisContext(signal);
    await this.prepareAnalysisRuntime(analysis);

    return submitConversation(this.conversation, this.resources.harness, this.state.input, analysis);
  }

  async resumeInterruptedAnalysis(previous: SubmissionRecord, signal: AbortSignal) {
    if (
      previous.type !== "input" ||
      previous.conversationId !== this.conversation.id ||
      previous.requestId === undefined ||
      previous.status !== "unanswered" ||
      previous.reason !== "aborted"
    ) {
      throw new ConversationError("Expected an interrupted analysis from this review.");
    }

    const analysis = createAnalysisContext(signal);
    await this.prepareAnalysisRuntime(analysis);

    return submitConversation(this.conversation, this.resources.harness, this.state.input, analysis, previous);
  }

  async retryAnalysis(previous: SubmissionRecord, signal: AbortSignal) {
    if (
      previous.type !== "input" ||
      previous.conversationId !== this.conversation.id ||
      previous.requestId === undefined ||
      previous.status !== "unanswered" ||
      previous.reason !== "model_error"
    ) {
      throw new RetryNotAllowedError("Expected a failed model request from this review.");
    }

    const analysis = createAnalysisContext(signal);
    await this.prepareAnalysisRuntime(analysis);

    return submitConversation(this.conversation, this.resources.harness, this.state.input, analysis, previous);
  }

  async waitForAnalysisSubmission(record: SubmissionRecord, signal: AbortSignal) {
    if (
      record.type !== "input" ||
      record.conversationId !== this.conversation.id ||
      (record.status !== "queued" && record.status !== "placed")
    ) {
      throw new ConversationError("Expected a pending analysis submission for this review.");
    }

    const analysis = createAnalysisContext(signal);

    try {
      analysis.throwIfCancelled();
      const submission = await this.resources.harness.submission(record.id, analysis.context);

      if (!submission) {
        throw new ConversationError("The saved analysis submission was not found.");
      }

      await this.prepareAnalysisRuntime(analysis);

      return await waitForAnalysisResult(this.conversation, this.resources.harness, submission, analysis.context);
    } catch (error) {
      if (error instanceof ReportRejectionLimitError) {
        throw error;
      }

      if (analysis.signal.aborted) {
        await stopActiveConversation(this.conversation);
        analysis.throwIfCancelled();
      }

      if (error instanceof ConversationError || error instanceof OpenAILoginRequiredError || error instanceof SnapshotError) {
        throw error;
      }

      throw new ConversationError("Failed to wait for the saved analysis submission.");
    }
  }

  close() {
    return this.resources.close();
  }

  private async prepareAnalysisRuntime(analysis: AnalysisContext) {
    const { registry, snapshotPath } = this.resources;

    analysis.throwIfCancelled();
    await ensureSnapshotAvailable(this.id);
    analysis.throwIfCancelled();

    try {
      if (!this.modelAccess.current) {
        this.modelAccess.current = await getReviewModels(analysis.signal);
      }

      await configureReviewTools(this.conversation, registry, this.state.input, snapshotPath, this.github, analysis.context);
    } catch (error) {
      analysis.throwIfCancelled();

      if (error instanceof ConversationError || error instanceof OpenAILoginRequiredError) {
        throw error;
      }

      throw new ConversationError("Failed to prepare the saved review for analysis. Check model login and conversation storage.");
    }
  }
}

function createAnalysisContext(externalSignal: AbortSignal) {
  const timeout = AbortSignal.timeout(CONVERSATION_TIMEOUT_MS);
  const signal = AbortSignal.any([externalSignal, timeout]);
  const context = withAbortSignal(signal, BACKGROUND_CONTEXT);

  function throwIfCancelled() {
    if (!signal.aborted) {
      return;
    }

    if (timeout.aborted && signal.reason === timeout.reason) {
      throw new ConversationError(`Conversation exceeded its ${CONVERSATION_TIMEOUT_MS / 1000}-second time limit.`);
    }

    throw new ConversationInterruptedError("Conversation cancelled.");
  }

  return { context, signal, throwIfCancelled };
}

async function stopActiveConversation(conversation: Conversation) {
  const stopContext = withAbortSignal(AbortSignal.timeout(10_000), BACKGROUND_CONTEXT);

  try {
    await conversation.abort(stopContext);
  } catch {
    throw new ConversationError("Could not confirm that the conversation stopped. Storage will be closed; unfinished work may remain for explicit recovery.");
  }
}

async function getReviewModels(signal: AbortSignal) {
  const models = await getConversationModelRuntime(signal);

  if (!models.getModel(MODEL.provider, MODEL.modelId)) {
    throw new ConversationError("openai/gpt-6.1-sol is not in the installed model catalog. No alternative model will be selected.");
  }

  return models;
}

async function openConversationHarness(reviewId: ReviewId, mode: "create" | "resume", models: HarnessOptions["models"]) {
  const { dataDir, reviewsDir, reviewDir, databasePath, snapshotPath } = getReviewPaths(reviewId);
  const context = withAbortSignal(AbortSignal.timeout(CONVERSATION_TIMEOUT_MS), BACKGROUND_CONTEXT);
  const registry = createRegistry();

  const options: HarnessOptions = {
    models,
    registry,
    identity: { attribution: null, userAgent: { custom: "ReviewLab" } },
    settings: {
      stream: { timeoutMs: 60_000, maxRetries: 0, deferred: false },
      retry: { enabled: true, maxRetries: 2, baseDelayMs: 1_000, maxAgentDelayMs: 5_000 },
      compaction: { enabled: true },
      afterFailedRun: "withdraw",
    },
  };

  let releaseLock: (() => Promise<void>) | undefined;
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
    } catch {
      throw new ConversationError("Could not cleanly close conversation storage.");
    } finally {
      if (releaseLock) {
        await releaseLock();
        releaseLock = undefined;
      }
    }
  }

  try {
    if (mode === "create") {
      await mkdir(dataDir, { recursive: true, mode: 0o700 });
    }

    if (((await stat(dataDir)).mode & 0o077) !== 0) {
      throw new ConversationError("The application data directory must be private (permissions 0700). Set its permissions before running a conversation.");
    }

    if (mode === "create") {
      await mkdir(reviewsDir, { recursive: true, mode: 0o700 });
      await mkdir(reviewDir, { mode: 0o700 });
    }

    const lockKey = mode === "resume"
      ? await realpath(databasePath)
      : join(await realpath(reviewDir), basename(databasePath));

    releaseLock = await processLock(lockKey);

    const file = await open(databasePath, mode === "create" ? "wx" : "r+", 0o600);

    try {
      if (mode === "resume" && (await file.stat()).size === 0) {
        throw new ConversationError(`Review ${reviewId} not found.`);
      }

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

    return { harness, context, registry, snapshotPath, close };
  } catch (error) {
    await close();

    if (isChordError(error, "unavailable") && error.reason === "locked") {
      throw new ReviewAlreadyRunningError(`Review ${reviewId} is already running.`);
    }

    if (mode === "resume" && error instanceof Error && "code" in error && error.code === "ENOENT") {
      throw new ConversationError(`Review ${reviewId} not found.`);
    }

    if (error instanceof ConversationError) {
      throw error;
    }

    throw new ConversationError("Failed to open conversation storage. Check the application data directory, permissions and available disk space.");
  }
}

async function readReviewState(conversation: Conversation, harness: Harness, context: Context) {
  const state = await harness.snapshot(ReviewDoc, conversation.id, context);
  const input = state?.input;

  if (!state || !input) {
    throw new ConversationError("The review has no saved input.");
  }

  const progress = reviewProgressSchema.safeParse(state);

  if (!progress.success) {
    throw new ConversationError("The saved review state is inconsistent.");
  }

  return { ...state, ...progress.data, input };
}

async function submitConversation(
  conversation: Conversation,
  harness: Harness,
  input: ReviewInput,
  analysis: AnalysisContext,
  previous?: SubmissionRecord,
) {
  const { context } = analysis;
  analysis.throwIfCancelled();

  let submissionInProgress = false;

  try {
    const { requestId, correctingReport } = await conversation.commit(async (tx) => {
      const state = await tx.doc(ReviewDoc, conversation.id);

      if (!state.input) {
        throw new ConversationError("The review input has not been saved.");
      }

      const progress = reviewProgressSchema.safeParse(state);

      if (!progress.success) {
        throw new ConversationError("The saved review state is inconsistent.");
      }

      if (progress.data.stage === "preparing_snapshot") {
        throw new ConversationError("The repository snapshot is not ready for analysis.");
      }

      let requestId: string;

      if (previous !== undefined) {
        if (
          progress.data.stage !== "analyzing" ||
          progress.data.requestId !== previous.requestId ||
          state.report ||
          getReportRejectionLimitEntryId(state) !== undefined
        ) {
          throw new RetryNotAllowedError("The saved review no longer allows this retry.");
        }

        requestId = `review-${conversation.id}:analysis:${randomUUID()}`;
      } else if (progress.data.stage === "snapshot_ready") {
        requestId = `review-${conversation.id}:analysis:1`;
      } else {
        requestId = progress.data.requestId;
      }

      setReviewProgress(state, { stage: "analyzing", requestId });
      state.lastError = null;

      return { requestId, correctingReport: state.rejectedReportResultIds.length > 0 };
    }, context);

    const content = getAnalysisContent(input, previous, correctingReport);
    submissionInProgress = true;
    const submission = await conversation.submit({ type: "input", content, requestId }, context);
    const settled = await waitForAnalysisResult(conversation, harness, submission, context);
    submissionInProgress = false;

    return await readReport(conversation, harness, settled, context);
  } catch (error) {
    if (error instanceof ReportRejectionLimitError) {
      throw error;
    }

    if (submissionInProgress) {
      await stopActiveConversation(conversation);
    }

    analysis.throwIfCancelled();

    if (error instanceof ConversationError) {
      throw error;
    }

    throw new ConversationError("Failed to run or read the conversation. Check the application data directory, permissions and available disk space.");
  }
}

function getAnalysisContent(input: ReviewInput, previous: SubmissionRecord | undefined, correctingReport: boolean) {
  if (previous?.status === "unanswered" && previous.reason === "aborted" && previous.entry !== undefined) {
    if (correctingReport) {
      return "Continue the interrupted correction. Use the validation errors above and submit the complete corrected report.";
    }

    return "Continue the interrupted pull request review from the existing conversation and submit the complete report.";
  }

  return JSON.stringify({
    pullRequest: {
      title: input.pullRequest.title,
      description: input.pullRequest.body,
    },
    files: input.files,
  });
}

async function readReport(
  conversation: Conversation,
  harness: Harness,
  record: SubmissionRecord,
  context: Context,
) {
  if (record.type !== "input" || record.conversationId !== conversation.id) {
    throw new ConversationError("Expected an analysis input from this review.");
  }

  if (record.status === "unanswered") {
    if (record.reason === "model_error") {
      throw new ModelError("OpenAI did not complete the request. Check OAuth login, model access, quota and connectivity.");
    }

    if (record.reason === "no_model") {
      throw new ConversationError("The configured model is unavailable.");
    }

    throw new ConversationError("The input was saved but ended without an answer.");
  }

  if (record.status !== "done") {
    throw new ConversationError("The saved submission does not contain a completed answer.");
  }

  const state = await harness.snapshot(ReviewDoc, conversation.id, context);
  await checkReportRejectionLimit(conversation, state, context);

  if (!state?.report) {
    throw new ConversationError(state?.lastError ?? "The model finished without submitting a validated review report.");
  }

  return state.report;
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
  const diagnostic = entry?.data?.diagnostics.findLast(({ code }) => isReportRejectionCode(code));
  const diagnosticMessage = diagnostic?.message.split("\n\nReceived arguments:\n", 1)[0];
  const detail = diagnosticMessage === undefined ? undefined : stripVTControlCharacters(diagnosticMessage).trim();

  const message = "The review report was rejected after one correction.";

  return new ReportRejectionLimitError(detail ? `${message}\n${detail}` : message);
}

async function configureReviewTools(
  conversation: Conversation,
  registry: Registry,
  input: ReviewInput,
  snapshotPath: string,
  github: GitHubOptions,
  context: Context,
) {
  const tools = [
    createSnapshotReadTool(snapshotPath),
    createSnapshotListTool(snapshotPath),
    createSnapshotSearchTool(snapshotPath),
    createMergeBaseReadTool(input, github),
    createSubmitReviewReportTool(snapshotPath),
  ];

  registry.install(defineExtension({
    name: "repo_snapshot",
    tools,
    hooks: createReviewHooks(conversation),
  }));

  await conversation.configure({ tools }, context);
}
