import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { mock } from "node:test";
import { BACKGROUND_CONTEXT } from "@earendil-works/chord/context";
import { fauxAssistantMessage, fauxToolCall } from "@earendil-works/pi-ai/providers/faux";
import { ToolResultEntry } from "@earendil-works/pi-durable";
import { ReviewConversation } from "../../src/conversation.js";
import { generateReviewId, runReview, type ReviewReport } from "../../src/index.js";
import { getReviewPaths } from "../../src/review-paths.js";
import { startReviewGitHub } from "../github.js";
import { saveTestOAuth, useTestModel } from "../openai.js";

const filePath = "greeting.txt";

const content = "Hello\n";

const diffHeader = "diff --git a/greeting.txt b/greeting.txt\n--- a/greeting.txt\n+++ b/greeting.txt\n@@ -1 +1 @@\n";

const proposal = diffHeader + "-Hello\n+Hello there\n";

assert.equal(homedir(), process.env.HOME);

const home = homedir();

const emptyPath = join(home, "empty-path");

await mkdir(emptyPath);

await saveTestOAuth(home);

await using github = await startReviewGitHub(home);

const reviewId = generateReviewId();

const { snapshotPath } = getReviewPaths(reviewId);

const faux = mockModel(emptyPath, snapshotPath);

const result = await runReview({
  reviewId, ...github.options, owner: "owner", repo: "example", prNumber: 1,
  systemPrompt: "Submit the report.", signal: AbortSignal.timeout(15_000),
});

assert.equal(result.status, "failed");

assert.match(result.error.message, /Could not run Git to validate a proposed patch/);

assert.equal(faux.state.callCount, 2);

assert.equal(await readFile(join(snapshotPath, filePath), "utf8"), content);

const saved = await ReviewConversation.open(reviewId, github.options);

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
  const faux = useTestModel(mock);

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
