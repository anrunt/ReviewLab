import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { BACKGROUND_CONTEXT } from "@earendil-works/chord/context";
import { fauxAssistantMessage, fauxProvider, fauxToolCall } from "@earendil-works/pi-ai/providers/faux";
import { ModelRuntime } from "@earendil-works/pi-coding-agent";
import { ToolResultEntry } from "@earendil-works/pi-durable";
import { create } from "tar";
import { ReviewConversation } from "../src/conversation.js";
import { generateReviewId, resumeReview, runReview, type ReviewReport } from "../src/index.js";
import { getReviewPaths } from "../src/review-paths.js";

const filePath = "limit.txt";

const content = "0\n";

const report: ReviewReport = {
  summary: "Zero disables processing.",
  findings: [{
    severity: "high", filePath, line: 1,
    scenario: "The worker reads a batch size of zero.",
    impact: "No queued items are processed.",
    fix: { type: "prompt", prompt: "Restore a positive batch size and check that queued items are processed." },
  }],
  limitations: "",
};

test("review:success", async (t) => {
  const home = await mkdtemp(join(tmpdir(), "review-success-"));
  const previousHome = process.env.HOME;

  t.after(async () => {
    if (previousHome === undefined) {
      delete process.env.HOME;
    } else {
      process.env.HOME = previousHome;
    }

    await rm(home, { recursive: true, force: true });
  });

  process.env.HOME = home;
  assert.equal(homedir(), home);

  const pullRequest = await mockGitHub(t, home);
  const model = mockModel(t);
  const reviewId = generateReviewId();
  const options = { reviewId, githubToken: "synthetic-github-token", signal: AbortSignal.timeout(30_000) };
  const systemPrompt = "Read the changed file and submit a report.";
  const result = await runReview({ ...options, owner: "owner", repo: "example", prNumber: 1, systemPrompt });

  assert.deepEqual(result, { status: "completed", reviewId, report, warnings: [] });
  assert.equal(model.callCount, 2);
  await assert.rejects(stat(getReviewPaths(reviewId).snapshotPath), { code: "ENOENT" });

  const saved = await ReviewConversation.open(reviewId, options.githubToken);

  try {
    assert.deepEqual(saved.state.input.pullRequest, pullRequest);
    assert.equal(saved.state.input.systemPrompt, systemPrompt);
    const entryId = saved.state.reportToolResultId;

    assert.ok(entryId !== null);
    const entry = await saved.conversation.commit((tx) => tx.entry(ToolResultEntry, entryId), BACKGROUND_CONTEXT);
    const message = entry?.model?.[0];

    assert.ok(message?.role === "toolResult");
    assert.equal(message.toolName, "submit_review_report");
    assert.equal(message.isError, false);
  } finally {
    await saved.close();
  }

  const resumed = await resumeReview(options);

  assert.deepEqual(resumed, result);
  assert.equal(model.callCount, 2);
});

async function mockGitHub(t: TestContext, home: string) {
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
  let unexpectedRequests = 0;

  t.after(() => assert.equal(unexpectedRequests, 0));
  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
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

    unexpectedRequests++;
    throw new Error("Unexpected HTTP request");
  });

  return pr;
}

function mockModel(t: TestContext) {
  const faux = fauxProvider({ provider: "openai", models: [{ id: "gpt-6.1-sol", reasoning: true }] });
  const register = ModelRuntime.prototype.registerNativeProvider;

  t.mock.method(ModelRuntime.prototype, "registerNativeProvider", function (this: ModelRuntime) {
    register.call(this, faux.provider);
  });
  t.mock.method(ModelRuntime.prototype, "listCredentials", async () => [{ providerId: "openai", type: "oauth" }]);
  t.mock.method(ModelRuntime.prototype, "getAuth", async () => ({ source: "OAuth", auth: {} }));

  faux.setResponses([
    fauxAssistantMessage(fauxToolCall("read_repo_snapshot_file", { filePath }), { stopReason: "toolUse" }),
    ({ messages }) => {
      const read = messages.at(-1);

      assert.ok(read?.role === "toolResult");
      assert.equal(read.toolName, "read_repo_snapshot_file");
      assert.equal(read.isError, false);
      assert.deepEqual(read.content, [{ type: "text", text: content }]);

      return fauxAssistantMessage(fauxToolCall("submit_review_report", report), { stopReason: "toolUse" });
    },
  ]);

  return faux.state;
}
