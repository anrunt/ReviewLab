import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, rm, rename, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mock, test, type TestContext } from "node:test";
import { BACKGROUND_CONTEXT } from "@earendil-works/chord/context";
import { fauxAssistantMessage, fauxProvider, fauxToolCall } from "@earendil-works/pi-ai/providers/faux";
import { ModelRuntime } from "@earendil-works/pi-coding-agent";
import { Harness, ROOT_CONVERSATION_ID, ToolResultEntry } from "@earendil-works/pi-durable";
import { create } from "tar";
import { ReviewConversation } from "../src/conversation.js";
import { generateReviewId, reviewIdSchema, resumeReview, retryReview, runReview, type ReviewId, type ReviewReport } from "../src/index.js";
import { getReviewPaths } from "../src/review-paths.js";
import { ReviewDoc } from "../src/review-state.js";

const filePath = "limit.txt";

const content = "0\n";

const report: ReviewReport = { summary: "Review complete.", findings: [], limitations: "" };

const finding: ReviewReport["findings"][number] = {
  severity: "low", filePath, line: 1, scenario: "The batch size is zero.", impact: "Processing stops.",
  fix: { type: "prompt", prompt: "Set a positive batch size." },
};

const reminder = "Submit the complete review using submit_review_report now.";

const answer = fauxAssistantMessage("Analysis finished.");

const [, , worker, scenario, operation, id] = process.argv;

if (worker === "report-worker") {
  assert.ok(scenario === "correction" || scenario === "reminder");
  assert.ok(operation === "start" || operation === "resume");
  await runWorker(scenario, operation, reviewIdSchema.parse(id));
} else {
  registerScenarios();
}

function registerScenarios() {
  test("review:invalid-report", async (t) => {
    const { faux, options, start } = await setup(t);
    const invalid: ReviewReport = { ...report, findings: [{ ...finding, line: 2, fix: { type: "diff", diff: "Not a patch" } }] };

    faux.setResponses([submission({ ...report, summary: "   " }), submission(invalid)]);
    const result = await start();

    assert.equal(result.status, "failed");
    assert.equal(faux.state.callCount, 2);
    const saved = await inspect(options.reviewId, options.githubToken);

    assert.equal(saved.report, null);
    assert.equal(saved.rejected.length, 2);
    assert.match(saved.rejected[0]?.map(({ message }) => message).join("\n") ?? "", /summary/i);
    assert.match(saved.rejected[1]?.map(({ message }) => message).join("\n") ?? "", /outside the file/);
    assert.match(saved.rejected[1]?.map(({ message }) => message).join("\n") ?? "", /diff|patch/i);
  });

  test("review:correction-success", async (t) => {
    const { faux, options, start } = await setup(t);

    faux.setResponses([submission({ ...report, summary: "   " }), ({ messages }) => {
      const last = messages.at(-1);

      assert.equal(last?.role, "toolResult");
      assert.equal(last.toolName, "submit_review_report");
      assert.equal(last.isError, true);
      const feedback = last.content.filter((part) => part.type === "text").map((part) => part.text).join("\n");

      assert.match(feedback, /summary: .*>=1 character/i);

      return submission(report);
    }]);
    assert.deepEqual(await start(), { status: "completed", reviewId: options.reviewId, report, warnings: [] });
    assert.equal(faux.state.callCount, 2);
    const saved = await inspect(options.reviewId, options.githubToken);

    assert.equal(saved.rejected.length, 1);
    assert.deepEqual(saved.report, report);
  });

  test("review:correction-exhausted", async (t) => {
    const { faux, options, start } = await setup(t);
    const invalid = submission({ ...report, summary: "   " });

    faux.setResponses([invalid, invalid, submission(report)]);
    const result = await start();

    assert.equal(result.status, "failed");
    assert.match(result.error.message, /rejected after one correction/);
    assert.equal((await resumeReview(options)).status, "failed");
    assert.equal((await retryReview(options)).status, "failed");
    assert.equal(faux.state.callCount, 2);
    const saved = await inspect(options.reviewId, options.githubToken);

    assert.equal(saved.rejected.length, 2);
    assert.equal(saved.report, null);
  });

  test("review:technical-failure", async (t) => {
    const { faux, options, start } = await setup(t);
    const { snapshotPath } = getReviewPaths(options.reviewId);

    faux.setResponses([async () => {
      await rename(snapshotPath, snapshotPath + "-unavailable");

      return submission({ ...report, findings: [finding] });
    }, answer]);
    const result = await start();

    assert.equal(result.status, "failed");
    assert.match(result.error.message, /Could not read the repository snapshot/);
    const saved = await inspect(options.reviewId, options.githubToken);

    assert.deepEqual(saved.codes, ["report_snapshot_unavailable"]);
    assert.deepEqual(saved.rejected, []);
    assert.equal(saved.report, null);
  });

  test("review:missing-report", async (t) => {
    const { faux, options, start } = await setup(t);

    faux.setResponses([answer, ({ messages }) => {
      assert.equal(countReminders(messages), 1);

      return answer;
    }]);
    const result = await start();

    assert.equal(result.status, "failed");
    assert.match(result.error.message, /without submitting a validated review report/);
    assert.equal(faux.state.callCount, 2);
    const saved = await inspect(options.reviewId, options.githubToken);

    assert.equal(saved.report, null);
    assert.deepEqual(saved.rejected, []);
    assert.ok(saved.reminder);
  });

  test("review:report-reminder", async (t) => {
    const { faux, options, start } = await setup(t);

    faux.setResponses([answer, ({ messages }) => {
      assert.equal(countReminders(messages), 1);

      return submission(report);
    }]);
    assert.deepEqual(await start(), { status: "completed", reviewId: options.reviewId, report, warnings: [] });
    assert.equal(faux.state.callCount, 2);
    const saved = await inspect(options.reviewId, options.githubToken);

    assert.deepEqual(saved.rejected, []);
    assert.deepEqual(saved.report, report);
  });

  test("review:mixed-tool-turn", async (t) => {
    const { faux, options, start } = await setup(t);
    const open = Harness.open;
    let activeHarness: Harness | undefined;
    let extraCalled = false;

    t.mock.method(Harness, "open", async (...args: Parameters<typeof open>) => {
      activeHarness = await open(...args);

      return activeHarness;
    });

    faux.setResponses([
      fauxAssistantMessage(
        [
          fauxToolCall("read_repo_snapshot_file", { filePath }),
          fauxToolCall("submit_review_report", report),
        ],
        { stopReason: "toolUse" },
      ),
      async ({ messages }) => {
        const results = messages.filter((message) => message.role === "toolResult");
        const read = results.find((message) => message.toolName === "read_repo_snapshot_file");
        const blocked = results.find((message) => message.toolName === "submit_review_report");

        assert.equal(results.length, 2);
        assert.equal(read?.isError, false);
        assert.deepEqual(read.content, [{ type: "text", text: content }]);
        assert.equal(blocked?.isError, true);
        const blockedText = blocked.content.filter((part) => part.type === "text").map((part) => part.text).join("\n");

        assert.match(blockedText, /only tool call in a separate turn/i);
        const mid = await activeHarness?.snapshot(ReviewDoc, ROOT_CONVERSATION_ID, BACKGROUND_CONTEXT);

        assert.ok(mid);
        assert.equal(mid.report, null);
        assert.equal(mid.reportToolResultId, null);
        assert.deepEqual(mid.rejectedReportResultIds, []);

        return submission(report);
      },
      () => {
        extraCalled = true;

        return answer;
      },
    ]);

    assert.deepEqual(await start(), { status: "completed", reviewId: options.reviewId, report, warnings: [] });
    assert.equal(faux.state.callCount, 2);
    assert.equal(extraCalled, false);
    const saved = await inspect(options.reviewId, options.githubToken);

    assert.deepEqual(saved.rejected, []);
    assert.deepEqual(saved.report, report);
  });

  test("review:correction-after-restart", async (t) => runRestart(t, "correction"));

  test("review:reminder-after-restart", async (t) => runRestart(t, "reminder"));
}

async function runRestart(t: TestContext, scenario: "correction" | "reminder") {
  const home = await mkdtemp(join(tmpdir(), "review-report-restart-"));
  const reviewId = generateReviewId();

  try {
    const before = await runProcess("start", scenario, home, reviewId);
    const after = await runProcess("resume", scenario, home, reviewId);

    t.diagnostic(JSON.stringify({ before, after }));
    assert.deepEqual(before, { calls: 2, rejected: scenario === "correction" ? 1 : 0, reminders: scenario === "reminder" ? 1 : 0 });
    assert.deepEqual(after, { calls: 1, rejected: scenario === "correction" ? 2 : 0, reminders: scenario === "reminder" ? 1 : 0, status: "failed" });
  } finally {
    await rm(home, { recursive: true, force: true });
  }
}

async function runProcess(operation: "start" | "resume", scenario: string, home: string, reviewId: ReviewId) {
  const child = fork(import.meta.filename, ["report-worker", scenario, operation, reviewId], {
    execArgv: ["--import", "tsx"], env: { HOME: home, PATH: process.env.PATH },
  });

  const closed = once(child, "close");
  const deadline = AbortSignal.timeout(30_000);
  const stop = () => child.kill("SIGKILL");

  deadline.addEventListener("abort", stop);

  try {
    const received = await Promise.race([once(child, "message"), closed.then(() => undefined)]);

    assert.ok(received, `${operation} exited without evidence`);

    if (operation === "start") {
      assert.ok(stop());
    }

    assert.deepEqual(await closed, operation === "start" ? [null, "SIGKILL"] : [0, null]);

    return received[0];
  } finally {
    deadline.removeEventListener("abort", stop);

    if (child.exitCode === null && child.signalCode === null) {
      stop();
      await closed;
    }
  }
}

async function runWorker(scenario: "correction" | "reminder", operation: "start" | "resume", reviewId: ReviewId) {
  const home = process.env.HOME;

  assert.ok(home);
  assert.ok(process.send);
  const send = process.send.bind(process);
  const faux = configureModel(mock);
  const options = { reviewId, githubToken: "synthetic-github-token", signal: AbortSignal.timeout(30_000) };
  const invalid = submission({ ...report, summary: "   " });
  const first = scenario === "correction" ? invalid : answer;
  let reminders = 0;

  if (operation === "start") {
    await mockGitHub(mock, home);
    faux.setResponses([first, async ({ messages }) => {
      reminders = countReminders(messages);
      const last = messages.at(-1);

      if (scenario === "correction") {
        assert.equal(last?.role, "toolResult");
        assert.ok(last.isError);
      }

      send({ calls: faux.state.callCount, rejected: scenario === "correction" ? 1 : 0, reminders });
      await once(process, "disconnect");

      return first;
    }]);
    await runReview({ ...options, owner: "owner", repo: "example", prNumber: 1, systemPrompt: "Submit a report." });
    assert.fail("Review returned before process interruption");
  }

  mock.method(globalThis, "fetch", async () => assert.fail("Unexpected HTTP request during resume"));
  const before = await inspect(reviewId, options.githubToken);

  assert.equal(before.report, null);
  assert.equal(before.rejected.length, scenario === "correction" ? 1 : 0);
  assert.equal(Boolean(before.reminder), scenario === "reminder");
  faux.setResponses([({ messages }) => {
    reminders = countReminders(messages);

    return first;
  }, submission(report)]);
  const result = await resumeReview(options);
  const after = await inspect(reviewId, options.githubToken);

  assert.equal(after.report, null);
  assert.equal(result.status, "failed");
  assert.match(result.error.message, scenario === "correction" ? /rejected after one correction/ : /without submitting a validated review report/);
  assert.equal(after.reminder, before.reminder);
  send({ calls: faux.state.callCount, rejected: after.rejected.length, reminders, status: result.status });
}

function countReminders(messages: { role: string; content: string | readonly object[] }[]) {
  return messages.filter((message) => message.role === "user" && message.content === reminder).length;
}

function submission(value: ReviewReport) {
  return fauxAssistantMessage(fauxToolCall("submit_review_report", value), { stopReason: "toolUse" });
}

async function setup(t: TestContext) {
  const home = await mkdtemp(join(tmpdir(), "review-report-"));

  const previousHome = process.env.HOME;

  process.env.HOME = home;
  t.after(async () => {
    if (previousHome === undefined) {
      delete process.env.HOME;
    } else {
      process.env.HOME = previousHome;
    }

    await rm(home, { recursive: true, force: true });
  });
  await mockGitHub(t.mock, home);
  const faux = configureModel(t.mock);
  const options = { reviewId: generateReviewId(), githubToken: "synthetic-github-token", signal: AbortSignal.timeout(30_000) };
  const start = () => runReview({ ...options, owner: "owner", repo: "example", prNumber: 1, systemPrompt: "Submit a report." });

  return { faux, options, start };
}

function configureModel(tracker: TestContext["mock"]) {
  const faux = fauxProvider({ provider: "openai", models: [{ id: "gpt-6.1-sol", reasoning: true }] });
  const register = ModelRuntime.prototype.registerNativeProvider;

  tracker.method(ModelRuntime.prototype, "registerNativeProvider", function (this: ModelRuntime) {
    register.call(this, faux.provider);
  });
  tracker.method(ModelRuntime.prototype, "listCredentials", async () => [{ providerId: "openai", type: "oauth" }]);
  tracker.method(ModelRuntime.prototype, "getAuth", async () => ({ source: "OAuth", auth: {} }));

  return faux;
}

async function inspect(reviewId: ReviewId, githubToken: string) {
  const saved = await ReviewConversation.open(reviewId, githubToken);

  try {
    const { state, conversation } = saved;

    const rejected = await conversation.commit(async (tx) => {
      const entries = await Promise.all(state.rejectedReportResultIds.map((id) => tx.entry(ToolResultEntry, id)));

      return entries.map((entry) => entry?.data?.diagnostics ?? []);
    }, BACKGROUND_CONTEXT);

    const id = state.reportToolResultId;
    const last = id === null ? undefined : await conversation.commit((tx) => tx.entry(ToolResultEntry, id), BACKGROUND_CONTEXT);

    return { report: state.report, rejected, reminder: state.reportReminderTaskId, codes: last?.data?.diagnostics.map(({ code }) => code) };
  } finally {
    await saved.close();
  }
}

async function mockGitHub(tracker: TestContext["mock"], home: string) {
  const repo = { name: "example", owner: { login: "owner" } };
  const base = { repo, sha: "a".repeat(40) };
  const head = { repo, sha: "b".repeat(40) };

  const pr = {
    number: 1, html_url: "https://github.com/owner/example/pull/1", title: "Change batch size", body: null,
    base, head, changed_files: 1, additions: 1, deletions: 1,
  };

  const file = { filename: filePath, sha: "c".repeat(40), status: "modified", additions: 1, deletions: 1, changes: 2 };
  const diff = `diff --git a/${filePath} b/${filePath}\n--- a/${filePath}\n+++ b/${filePath}\n@@ -1 +1 @@\n-1\n+${content}`;

  await mkdir(join(home, "repo"));
  await writeFile(join(home, "repo", filePath), content);
  const archive = await create({ cwd: home, gzip: true }, ["repo"]).concat();
  const api = "https://api.github.com/repos/owner/example";

  tracker.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    const { origin, pathname } = new URL(url);
    const endpoint = origin + decodeURIComponent(pathname);

    if (options.method === "GET") {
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
        return new Response(new Uint8Array(archive), { headers: { "content-type": "application/gzip" } });
      }
    }

    assert.fail("Unexpected HTTP request");
  });

  return pr;
}
