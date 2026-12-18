import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { mock } from "node:test";
import { BACKGROUND_CONTEXT } from "@earendil-works/chord/context";
import { fauxAssistantMessage, fauxProvider, fauxToolCall } from "@earendil-works/pi-ai/providers/faux";
import { ModelRuntime } from "@earendil-works/pi-coding-agent";
import { ToolResultEntry } from "@earendil-works/pi-durable";
import { create } from "tar";
import { ReviewConversation } from "../../src/conversation.js";
import { generateReviewId, runReview, type ReviewReport } from "../../src/index.js";
import { getReviewPaths } from "../../src/review-paths.js";

const filePath = "greeting.txt";

const content = "Hello\n";

const diffHeader = "diff --git a/greeting.txt b/greeting.txt\n--- a/greeting.txt\n+++ b/greeting.txt\n@@ -1 +1 @@\n";

const proposal = diffHeader + "-Hello\n+Hello there\n";

assert.equal(homedir(), process.env.HOME);

const home = homedir();

const emptyPath = join(home, "empty-path");

await mkdir(emptyPath);

await mockGitHub(home);

const reviewId = generateReviewId();

const { snapshotPath } = getReviewPaths(reviewId);

const faux = mockModel(emptyPath, snapshotPath);

const githubToken = "synthetic-github-token";

const result = await runReview({
  reviewId, githubToken, owner: "owner", repo: "example", prNumber: 1,
  systemPrompt: "Submit the report.", signal: AbortSignal.timeout(15_000),
});

assert.equal(result.status, "failed");

assert.match(result.error.message, /Could not run Git to validate a proposed patch/);

assert.equal(faux.state.callCount, 2);

assert.equal(await readFile(join(snapshotPath, filePath), "utf8"), content);

const saved = await ReviewConversation.open(reviewId, githubToken);

try {
  assert.deepEqual(saved.state.rejectedReportResultIds, []);
  assert.equal(saved.state.report, null);
  const entryId = saved.state.reportToolResultId;

  assert.ok(entryId !== null);
  const entry = await saved.conversation.commit((tx) => tx.entry(ToolResultEntry, entryId), BACKGROUND_CONTEXT);

  assert.deepEqual(entry?.data?.diagnostics.map(({ code }) => code), ["report_git_failed"]);
} finally {
  await saved.close();
}

process.stdout.write("Isolated process: missing Git produced report_git_failed, used 0 report corrections and left the snapshot unchanged.\n");

function mockModel(emptyPath: string, snapshotPath: string) {
  const faux = fauxProvider({ provider: "openai", models: [{ id: "gpt-6.1-sol", reasoning: true }] });
  const register = ModelRuntime.prototype.registerNativeProvider;

  mock.method(ModelRuntime.prototype, "registerNativeProvider", function (this: ModelRuntime) {
    register.call(this, faux.provider);
  });
  mock.method(ModelRuntime.prototype, "listCredentials", async () => [{ providerId: "openai", type: "oauth" }]);
  mock.method(ModelRuntime.prototype, "getAuth", async () => ({ source: "OAuth", auth: {} }));

  const report: ReviewReport = {
    summary: "The greeting is too brief.", findings: [{
      severity: "low", filePath, line: 1, scenario: "The greeting is displayed.",
      impact: "The text sounds abrupt.", fix: { type: "diff", diff: proposal },
    }],
    limitations: "",
  };

  faux.setResponses([
    async () => {
      assert.equal(await readFile(join(snapshotPath, filePath), "utf8"), content);
      process.env.PATH = emptyPath;

      return fauxAssistantMessage(fauxToolCall("submit_review_report", report), { stopReason: "toolUse" });
    },
    fauxAssistantMessage("The submitted patch could not be checked.", { stopReason: "stop" }),
  ]);

  return faux;
}

async function mockGitHub(home: string) {
  const repo = { name: "example", owner: { login: "owner" } };
  const base = { repo, sha: "a".repeat(40) };
  const head = { repo, sha: "b".repeat(40) };

  const pr = {
    number: 1, html_url: "https://github.com/owner/example/pull/1", title: "Update greeting", body: null,
    base, head, changed_files: 1, additions: 1, deletions: 1,
  };

  const file = { filename: filePath, sha: head.sha, status: "modified", additions: 1, deletions: 1, changes: 2 };
  const api = "https://api.github.com/repos/owner/example";

  await mkdir(join(home, "repo"));
  await writeFile(join(home, "repo", filePath), content);
  const archive = await create({ cwd: home, gzip: true }, ["repo"]).concat();

  mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    assert.equal(options.method, "GET");
    const { origin, pathname } = new URL(url);
    const endpoint = origin + decodeURIComponent(pathname);

    if (endpoint === api + "/pulls/1") {
      if (new Headers(options.headers).get("accept") === "application/vnd.github.diff") {
        return new Response(diffHeader + "-Hi\n+Hello\n", { headers: { "content-type": "application/vnd.github.diff; charset=utf-8" } });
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
