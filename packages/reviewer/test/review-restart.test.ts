import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { mock, test, type TestContext } from "node:test";
import { fauxAssistantMessage, fauxProvider, fauxToolCall } from "@earendil-works/pi-ai/providers/faux";
import { ModelRuntime } from "@earendil-works/pi-coding-agent";
import { defineExtension, Harness, hook, ToolTask } from "@earendil-works/pi-durable";
import { create } from "tar";
import { generateReviewId, resumeReview, reviewIdSchema, runReview, type ReviewId, type ReviewReport } from "../src/index.js";
import { getReviewPaths } from "../src/review-paths.js";
import { ReviewDoc } from "../src/review-state.js";

const report: ReviewReport = { summary: "The updated greeting is correct.", findings: [], limitations: "" };

const mode = process.argv[2];

if (mode === "start" || mode === "resume") {
  await runWorker(mode, reviewIdSchema.parse(process.argv[3]));
} else {
  test("review:crash-after-report", async (t) => {
    const home = await mkdtemp(join(tmpdir(), "review-restart-"));
    const reviewId = generateReviewId();

    try {
      const first = await runProcess(t, "start", home, reviewId);
      const second = await runProcess(t, "resume", home, reviewId);

      assert.notEqual(first, second);
    } finally {
      await rm(home, { recursive: true, force: true });
      t.diagnostic("Removed scenario directory");
    }
  });
}

async function runProcess(t: TestContext, mode: "start" | "resume", home: string, reviewId: ReviewId) {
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

    if (mode === "start") {
      assert.deepEqual(message, { event: "report-saved", reviewId, report });
      t.diagnostic("submit_review_report afterTool: ReviewDoc matches, tool result pending");
      assert.ok(child.kill("SIGKILL"));
    } else {
      assert.deepEqual(message, { status: "completed", reviewId, report, warnings: [] });
      t.diagnostic("Resume completed with the same report and no warnings");
    }

    const [code, signal] = await closed;

    t.diagnostic(`${mode} pid=${child.pid} code=${code} signal=${signal}`);
    assert.ok(!deadline.aborted, `${mode} timed out before exit`);
    assert.deepEqual([code, signal], mode === "start" ? [null, "SIGKILL"] : [0, null]);

    return child.pid;
  } finally {
    deadline.removeEventListener("abort", stop);

    if (child.exitCode === null && child.signalCode === null) {
      stop();
      await closed;
    }
  }
}

async function runWorker(mode: "start" | "resume", reviewId: ReviewId) {
  assert.ok(process.send);
  assert.equal(homedir(), process.env.HOME);
  const options = { reviewId, githubToken: "synthetic-github-token", signal: new AbortController().signal };

  if (mode === "resume") {
    mock.method(globalThis, "fetch", async () => assert.fail("Unexpected HTTP request during resume"));
    const { databasePath, snapshotPath } = getReviewPaths(reviewId);

    assert.ok((await stat(databasePath)).isFile());
    assert.ok((await stat(snapshotPath)).isDirectory());
    const result = await resumeReview(options);

    await assert.rejects(stat(snapshotPath), { code: "ENOENT" });
    process.send(result);

    return;
  }

  await mockGitHub();
  mockModel();
  pauseAfterReport(reviewId);
  const result = await runReview({ ...options, owner: "owner", repo: "example", prNumber: 1, systemPrompt: "Submit a report." });

  assert.fail(`Review returned before the crash: ${result.status}`);
}

function pauseAfterReport(reviewId: ReviewId) {
  const open = Harness.open;

  mock.method(Harness, "open", (...args: Parameters<typeof open>) => {
    const { registry } = args[1];

    assert.ok("install" in registry && typeof registry.install === "function");
    registry.install(defineExtension({
      name: "pause_after_report",
      hooks: [hook(ToolTask, {
        async afterTool(call, _result, api, context) {
          if (call.name !== "submit_review_report") {
            return;
          }

          const state = await api.snapshot(ReviewDoc, api.conversationId, context);

          assert.deepEqual(state?.report, report);
          assert.equal(state.reportToolResultId, null);
          assert.ok(process.send);
          process.send({ event: "report-saved", reviewId, report: state.report });
          await once(process, "disconnect");
        },
      })],
    }));

    return open(...args);
  });
}

function mockModel() {
  const faux = fauxProvider({ provider: "openai", models: [{ id: "gpt-6.1-sol", reasoning: true }] });
  const register = ModelRuntime.prototype.registerNativeProvider;

  mock.method(ModelRuntime.prototype, "registerNativeProvider", function (this: ModelRuntime) {
    register.call(this, faux.provider);
  });
  mock.method(ModelRuntime.prototype, "listCredentials", async () => [{ providerId: "openai", type: "oauth" }]);
  mock.method(ModelRuntime.prototype, "getAuth", async () => ({ source: "OAuth", auth: {} }));
  faux.setResponses([fauxAssistantMessage(fauxToolCall("submit_review_report", report), { stopReason: "toolUse" })]);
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
      return new Response(new Uint8Array(archive), { headers: { "content-type": "application/gzip" } });
    }

    assert.fail("Unexpected HTTP request");
  });
}
