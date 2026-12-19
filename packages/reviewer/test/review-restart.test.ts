import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { once } from "node:events";
import { chmod, mkdir, mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { mock, test, type TestContext } from "node:test";
import { isDeepStrictEqual } from "node:util";
import { fauxAssistantMessage, fauxProvider, fauxToolCall } from "@earendil-works/pi-ai/providers/faux";
import { getCurrentSystemMessage } from "@earendil-works/pi-ai/utils/transcript";
import { ModelRuntime } from "@earendil-works/pi-coding-agent";
import { defineExtension, Harness, hook, ToolTask } from "@earendil-works/pi-durable";
import { create } from "tar";
import { generateReviewId, resumeReview, retryReview, reviewIdSchema, runReview, type ReviewId, type ReviewReport } from "../src/index.js";
import { ReviewConversation } from "../src/conversation.js";
import { getReviewPaths } from "../src/review-paths.js";
import { ReviewDoc } from "../src/review-state.js";

const report: ReviewReport = { summary: "The updated greeting is correct.", findings: [], limitations: "" };

const originalPrompt = "Submit a report.";

type StartMode = "start" | "start-before-report";

type ResumeMode = "resume" | "continue" | "cleanup" | "resume-offline" | "preserve";

const mode = process.argv[2];

type RetryMode = "retry-error" | "retry-completed";

if (mode === "retry-error" || mode === "retry-completed") {
  await runRetryWorker(mode, reviewIdSchema.parse(process.argv[3]));
} else if (mode === "start" || mode === "start-before-report" || mode === "resume" || mode === "continue" || mode === "cleanup" || mode === "resume-offline" || mode === "preserve") {
  await runWorker(mode, reviewIdSchema.parse(process.argv[3]));
} else {
  test("review:crash-after-report", (t) => runRecovery(t, "start", "resume"));
  test("review:resume", (t) => runRecovery(t, "start-before-report", "continue"));
  test("review:cleanup-failure", (t) => runRecovery(t, "start", "cleanup"));
  test("review:resume-without-model-access", (t) => runRecovery(t, "start", "resume-offline"));
  test("review:resume-preserves-input", (t) => runRecovery(t, "start-before-report", "preserve"));
  test("review:retry-model-error", (t) => runRetry(t, "retry-error"));
  test("review:retry-completed", (t) => runRetry(t, "retry-completed"));
}

async function runRecovery(t: TestContext, start: StartMode, resume: ResumeMode) {
  const home = await mkdtemp(join(tmpdir(), "review-restart-"));
  const reviewId = generateReviewId();

  try {
    const first = await runProcess(t, start, home, reviewId);
    const second = await runProcess(t, resume, home, reviewId);

    assert.notEqual(first, second);
  } finally {
    await rm(home, { recursive: true, force: true });
    t.diagnostic("Removed scenario directory");
  }
}

async function runProcess(t: TestContext, mode: StartMode | ResumeMode | RetryMode, home: string, reviewId: ReviewId) {
  const child = fork(import.meta.filename, [mode, reviewId], {
    execArgv: ["--import", "tsx"],
    env: { HOME: home, PATH: process.env.PATH },
  });

  const closed = once(child, "close");
  const deadline = AbortSignal.timeout(30_000);
  const stop = () => child.kill("SIGKILL");

  deadline.addEventListener("abort", stop);
  t.diagnostic(`${mode} pid=${child.pid} review=${reviewId}`);

  try {
    const confirmation = await Promise.race([once(child, "message"), closed.then(() => undefined)]);

    if (!confirmation) {
      const [code, signal] = await closed;

      assert.fail(`${mode} ${deadline.aborted ? "timed out" : "exited before confirmation"} code=${code} signal=${signal}`);
    }

    const [message] = confirmation;
    assert.ok(child.pid);

    if (mode === "start" || mode === "start-before-report") {
      const saved = mode === "start";

      assert.deepEqual(message, { event: saved ? "report-saved" : "before-report", reviewId, report: saved ? report : null, calls: 1, downloads: 1 });
      t.diagnostic(saved ? "Report committed; tool result pending" : "Snapshot read; report not saved");
      assert.ok(child.kill("SIGKILL"));
    } else if (mode === "retry-error") {
      assert.deepEqual(message, { statuses: ["MODEL_ERROR", "MODEL_ERROR", "completed"], callDeltas: [1, 0, 1], downloads: 1 });
      t.diagnostic("Initial failure, resume, explicit retry: MODEL_ERROR, MODEL_ERROR, completed; model calls +1, +0, +1");
    } else if (mode === "retry-completed") {
      assert.deepEqual(message, { statuses: ["completed", "RETRY_NOT_ALLOWED", "completed"], callDeltas: [1, 0, 0], downloads: 1 });
      t.diagnostic("Initial result, rejected retry, resume: model calls +1, +0, +0");
    } else {
      const calls = mode === "continue" || mode === "preserve" ? 1 : 0;

      assert.deepEqual(message, { result: { status: "completed", reviewId, report, warnings: [] }, calls, downloads: 0 });
      t.diagnostic(`Resume completed: model calls +${calls}, snapshot downloads +0, corrections +0`);
    }

    const [code, signal] = await closed;

    t.diagnostic(`${mode} pid=${child.pid} code=${code} signal=${signal}`);
    assert.ok(!deadline.aborted, `${mode} timed out before exit`);
    assert.deepEqual([code, signal], mode.startsWith("start") ? [null, "SIGKILL"] : [0, null]);

    return child.pid;
  } finally {
    deadline.removeEventListener("abort", stop);

    if (child.exitCode === null && child.signalCode === null) {
      stop();
      await closed;
    }
  }
}

async function runWorker(mode: StartMode | ResumeMode, reviewId: ReviewId) {
  assert.ok(process.send);
  assert.equal(homedir(), process.env.HOME);
  const options = { reviewId, githubToken: "synthetic-github-token", signal: new AbortController().signal };

  if (mode !== "start" && mode !== "start-before-report") {
    const continuing = mode === "continue" || mode === "preserve";
    const counters = { downloads: 0, http: 0 };
    const model = mockModel(mode === "resume-offline" ? "unavailable" : "report");
    const { databasePath, snapshotPath } = getReviewPaths(reviewId);

    mock.method(globalThis, "fetch", async (url: string) => {
      counters.http++;

      if (new URL(url).pathname.includes("/tarball/")) {
        counters.downloads++;
      }

      if (mode !== "preserve") {
        assert.fail("Unexpected HTTP request during resume");
      }

      return Response.json({ title: "Different context", base: { sha: "c".repeat(40) }, head: { sha: "d".repeat(40) } });
    });
    assert.ok((await stat(databasePath)).isFile());
    assert.ok((await stat(snapshotPath)).isDirectory());
    const before = await readState(reviewId, options.githubToken);

    assert.equal(before.report === null, continuing);
    assert.equal(before.input.pullRequest.title, "Update greeting");
    assert.equal(before.input.pullRequest.base.sha, "a".repeat(40));
    assert.equal(before.input.pullRequest.head.sha, "b".repeat(40));
    assert.equal(before.input.mergeBaseSha, "a".repeat(40));
    assert.ok(before.input.systemPrompt === originalPrompt, "The saved input must contain the original system prompt");

    if (mode === "cleanup") {
      const blocked = join(snapshotPath, "blocked");

      await mkdir(blocked);
      await writeFile(join(blocked, "keep"), "fixture");
      await chmod(blocked, 0o500);

      try {
        const failedCleanup = await resumeReview(options);

        assert.equal(failedCleanup.status, "completed");
        assert.deepEqual(failedCleanup.report, report);
        assert.deepEqual(failedCleanup.warnings.map(({ code }) => code), ["SNAPSHOT_CLEANUP_FAILED"]);
        assert.ok(isDeepStrictEqual(await readState(reviewId, options.githubToken), before), "Failed cleanup must preserve the saved review");
      } finally {
        await chmod(blocked, 0o700);
      }
    }

    const result = await resumeReview(options);
    const after = await readState(reviewId, options.githubToken);

    assert.ok(isDeepStrictEqual(after.input, before.input), "Resume must preserve the saved review input");
    assert.deepEqual(after.report, report);
    assert.equal(after.conversationId, before.conversationId);
    assert.deepEqual(after.rejections, before.rejections);
    assert.equal(counters.http, 0);
    assert.equal(model.state.callCount, continuing ? 1 : 0);

    if (continuing) {
      assert.ok(model.usesOriginalPrompt, "Resumed analysis must use the original system prompt");
    } else {
      assert.equal(model.listCredentials.mock.callCount(), 0, "Reading a saved report must not list credentials");
      assert.equal(model.getAuth.mock.callCount(), 0, "Reading a saved report must not resolve model credentials");
    }

    await assert.rejects(stat(snapshotPath), { code: "ENOENT" });
    process.send({ result, calls: model.state.callCount, downloads: counters.downloads });

    return;
  }

  const github = await mockGitHub();
  const model = mockModel(mode === "start" ? "report" : "read");

  pauseAtTool(reviewId, mode, () => ({ calls: model.state.callCount, downloads: github.downloads }));
  const result = await runReview({ ...options, owner: "owner", repo: "example", prNumber: 1, systemPrompt: originalPrompt });

  assert.fail(`Review returned before the crash: ${result.status}`);
}

async function runRetry(t: TestContext, mode: RetryMode) {
  const home = await mkdtemp(join(tmpdir(), "review-retry-"));

  try {
    await runProcess(t, mode, home, generateReviewId());
  } finally {
    await rm(home, { recursive: true, force: true });
  }
}

async function runRetryWorker(mode: RetryMode, reviewId: ReviewId) {
  assert.ok(process.send);
  assert.equal(homedir(), process.env.HOME);
  const github = await mockGitHub();
  const model = mockModel(mode === "retry-error" ? "error" : "report");
  const options = { reviewId, githubToken: "synthetic-github-token", signal: AbortSignal.timeout(30_000) };
  const initial = await runReview({ ...options, owner: "owner", repo: "example", prNumber: 1, systemPrompt: originalPrompt });
  const firstCalls = model.state.callCount;
  const before = await readState(reviewId, options.githubToken);

  assert.ok(before.requestId);
  assert.equal(initial.reviewId, reviewId);

  if (mode === "retry-error") {
    assert.equal(initial.status, "failed");
    assert.equal(initial.error.code, "MODEL_ERROR");
    assert.equal(before.report, null);
    const resumed = await resumeReview(options);
    const resumedCalls = model.state.callCount;

    assert.equal(resumed.status, "failed");
    assert.equal(resumed.error.code, "MODEL_ERROR");
    assert.equal(resumed.reviewId, reviewId);
    assert.ok(isDeepStrictEqual(await readState(reviewId, options.githubToken), before), "Resume after a model error must preserve the saved review");
    model.allowReport();
    const retried = await retryReview(options);
    const retriedCalls = model.state.callCount;
    const after = await readState(reviewId, options.githubToken);

    assert.deepEqual(retried, { status: "completed", reviewId, report, warnings: [] });
    assert.equal(after.conversationId, before.conversationId);
    assert.ok(isDeepStrictEqual(after.input, before.input), "Retry must preserve the saved review input");
    assert.ok(after.requestId);
    assert.notEqual(after.requestId, before.requestId);
    assert.deepEqual(after.report, report);
    process.send({
      statuses: [initial.error.code, resumed.error.code, retried.status],
      callDeltas: [firstCalls, resumedCalls - firstCalls, retriedCalls - resumedCalls],
      downloads: github.downloads,
    });

    return;
  }

  assert.deepEqual(initial, { status: "completed", reviewId, report, warnings: [] });
  const retried = await retryReview(options);
  const retriedCalls = model.state.callCount;

  assert.equal(retried.status, "failed");
  assert.equal(retried.error.code, "RETRY_NOT_ALLOWED");
  assert.equal(retried.reviewId, reviewId);
  assert.ok(isDeepStrictEqual(await readState(reviewId, options.githubToken), before), "Rejected retry must preserve the saved review");
  const resumed = await resumeReview(options);

  assert.deepEqual(resumed, initial);
  assert.ok(isDeepStrictEqual(await readState(reviewId, options.githubToken), before), "Resume after a rejected retry must preserve the saved review");
  process.send({
    statuses: [initial.status, retried.error.code, resumed.status],
    callDeltas: [firstCalls, retriedCalls - firstCalls, model.state.callCount - retriedCalls],
    downloads: github.downloads,
  });
}

async function readState(reviewId: ReviewId, githubToken: string) {
  const review = await ReviewConversation.open(reviewId, githubToken);

  try {
    return {
      conversationId: review.conversation.id,
      requestId: review.state.requestId,
      input: review.state.input,
      report: review.state.report,
      rejections: review.state.rejectedReportResultIds,
    };
  } finally {
    await review.close();
  }
}

function pauseAtTool(reviewId: ReviewId, mode: StartMode, counts: () => { calls: number; downloads: number }) {
  const saved = mode === "start";
  const tool = saved ? "submit_review_report" : "read_repo_snapshot_file";
  const open = Harness.open;

  mock.method(Harness, "open", (...args: Parameters<typeof open>) => {
    const { registry } = args[1];

    assert.ok("install" in registry && typeof registry.install === "function");
    registry.install(defineExtension({
      name: "pause_after_report",
      hooks: [hook(ToolTask, {
        async afterTool(call, _result, api, context) {
          if (call.name !== tool) {
            return;
          }

          const state = await api.snapshot(ReviewDoc, api.conversationId, context);

          assert.ok(state);
          assert.deepEqual(state.report, saved ? report : null);
          assert.equal(state.reportToolResultId, null);
          assert.ok(process.send);
          process.send({ event: saved ? "report-saved" : "before-report", reviewId, report: state.report, ...counts() });
          await once(process, "disconnect");
        },
      })],
    }));

    return open(...args);
  });
}

function mockModel(mode: "report" | "read" | "unavailable" | "error") {
  const faux = fauxProvider({ provider: "openai", models: [{ id: "gpt-6.1-sol", reasoning: true }] });
  const register = ModelRuntime.prototype.registerNativeProvider;

  mock.method(ModelRuntime.prototype, "registerNativeProvider", function (this: ModelRuntime) {
    register.call(this, faux.provider);
  });

  const submitReport = () => fauxAssistantMessage(fauxToolCall("submit_review_report", report), { stopReason: "toolUse" });

  const listCredentials = mock.method(ModelRuntime.prototype, "listCredentials", async () => {
    return mode === "unavailable" ? [] : [{ providerId: "openai", type: "oauth" }];
  });

  const getAuth = mock.method(ModelRuntime.prototype, "getAuth", async () => {
    return mode === "unavailable" ? undefined : { source: "OAuth", auth: {} };
  });

  const observation = {
    state: faux.state,
    listCredentials,
    getAuth,
    usesOriginalPrompt: false,
    allowReport: () => faux.setResponses([submitReport()]),
  };

  faux.setResponses([({ messages }) => {
    const instructions = getCurrentSystemMessage(messages)?.sections?.instructions;
    observation.usesOriginalPrompt = instructions === `<instructions>\n${originalPrompt}\n</instructions>`;

    assert.notEqual(mode, "unavailable");

    if (mode === "error") {
      throw new Error("Synthetic non-retriable model failure");
    }

    if (mode === "read") {
      const call = fauxToolCall("read_repo_snapshot_file", { filePath: "greeting.txt" });

      return fauxAssistantMessage(call, { stopReason: "toolUse" });
    }

    return submitReport();
  }]);

  return observation;
}

async function mockGitHub() {
  const repo = { name: "example", owner: { login: "owner" } };
  const base = { repo, sha: "a".repeat(40) };
  const head = { repo, sha: "b".repeat(40) };

  const pr = {
    number: 1, html_url: "https://github.com/owner/example/pull/1", title: "Update greeting", body: null,
    base, head, changed_files: 1, additions: 1, deletions: 1,
  };

  const file = { filename: "greeting.txt", sha: head.sha, status: "modified", additions: 1, deletions: 1, changes: 2 };
  const diff = "diff --git a/greeting.txt b/greeting.txt\n--- a/greeting.txt\n+++ b/greeting.txt\n@@ -1 +1 @@\n-Hi\n+Hello\n";

  await mkdir(join(homedir(), "repo"));
  await writeFile(join(homedir(), "repo", file.filename), "Hello\n");
  const archive = await create({ cwd: homedir(), gzip: true }, ["repo"]).concat();
  const api = "https://api.github.com/repos/owner/example";

  const counters = { downloads: 0 };

  mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    const { origin, pathname } = new URL(url);
    const endpoint = origin + decodeURIComponent(pathname);

    assert.equal(options.method, "GET");

    if (endpoint === api + "/pulls/1") {
      if (new Headers(options.headers).get("accept") === "application/vnd.github.diff") {
        return new Response(diff, { headers: { "content-type": "application/vnd.github.diff; charset=utf-8" } });
      }

      return Response.json(pr);
    }

    if (endpoint === api + "/pulls/1/files") {
      return Response.json([file]);
    }

    if (endpoint === api + "/compare/" + base.sha + "..." + head.sha) {
      return Response.json({ merge_base_commit: { sha: base.sha } });
    }

    if (endpoint === api + "/tarball/" + head.sha) {
      counters.downloads++;

      return new Response(new Uint8Array(archive), { headers: { "content-type": "application/gzip" } });
    }

    assert.fail("Unexpected HTTP request");
  });

  return counters;
}
