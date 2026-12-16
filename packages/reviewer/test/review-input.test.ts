import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { ReviewConversation } from "../src/conversation.js";
import { generateReviewId } from "../src/review-paths.js";
import type { ReviewInput } from "../src/review-state.js";
import { runReview } from "../src/run-review.js";

const script = { filename: "deploy.sh", sha: null, status: "modified", additions: 0, deletions: 0, changes: 0 };

const mode = "diff --git a/deploy.sh b/deploy.sh\nold mode 100755\nnew mode 100644\n";

const binary = "diff --git a/logo.png b/logo.png\nindex 1234567..7654321 100644\nBinary files a/logo.png and b/logo.png differ\n";

const image = { ...script, filename: "logo.png", sha: "b".repeat(40) };

test("accepts multiple null file SHAs and maps raw sections by path, not list order", async (t) => {
  const other = mode.replaceAll("deploy.sh", "other script.sh");
  const files = [script, { ...script, filename: "other script.sh", patch: "" }];
  const input = await prepare(t, files, other + mode);

  assert.deepEqual(input.files, [{ ...script, patch: mode }, { ...files[1], patch: other }]);
});

test("keeps mode and content together, replacing the listFiles hunk and skipping binary content", async (t) => {
  const hunk = "@@ -1 +1 @@\n-before\n+after\n";
  const diff = mode + "index 1234567..7654321\n--- a/deploy.sh\n+++ b/deploy.sh\n" + hunk;
  const file = { ...script, sha: "a".repeat(40), additions: 1, deletions: 1, changes: 2, patch: hunk };
  const input = await prepare(t, [image, file, { ...script, filename: "missing" }], diff + binary);

  const [binaryFile, changedFile, missingPatchFile] = input.files;

  assert.ok(binaryFile && changedFile && missingPatchFile);
  assert.equal(binaryFile.patch, undefined);
  assert.equal(changedFile.patch, diff);
  assert.equal(missingPatchFile.patch, undefined);
});

test("matches a rename by the new path even when Git quotes UTF-8 bytes", async (t) => {
  const file = { ...script, filename: "café.sh", status: "renamed", previous_filename: "deploy.sh" };
  const diff = 'diff --git a/deploy.sh "b/caf\\303\\251.sh"\nsimilarity index 100%\nrename from deploy.sh\nrename to "caf\\303\\251.sh"\n';
  const input = await prepare(t, [file], diff);

  const [reviewedFile] = input.files;

  assert.ok(reviewedFile);
  assert.equal(reviewedFile.patch, diff);
});

test("rejects a binary-only PR before creating a conversation", async (t) => {
  await assert.rejects(prepare(t, [image], binary), /No reviewable changes/);
});

test("keeps a mode change even when the file content is binary", async (t) => {
  const diff = mode + "index 1234567..7654321\nBinary files a/deploy.sh and b/deploy.sh differ\n";
  const input = await prepare(t, [script], diff);

  const [reviewedFile] = input.files;

  assert.ok(reviewedFile);
  assert.equal(reviewedFile.patch, diff);
});

test("does not treat an index line alone as a reviewable change", async (t) => {
  const diff = "diff --git a/deploy.sh b/deploy.sh\nindex 1234567..7654321 100644\n";

  await assert.rejects(prepare(t, [script], diff), /No reviewable changes/);
});

test("keeps a text change without a trailing newline exactly as received", async (t) => {
  const diff = "diff --git a/deploy.sh b/deploy.sh\n--- a/deploy.sh\n+++ b/deploy.sh\n@@ -1 +1 @@\n-x\n+diff --git a/y b/y";
  const input = await prepare(t, [script], diff);

  const [reviewedFile] = input.files;

  assert.ok(reviewedFile);
  assert.equal(reviewedFile.patch, diff);
});

test("rejects an empty diff even when listFiles reports a changed path", async (t) => {
  await assert.rejects(prepare(t, [script], ""), /No reviewable changes/);
});

test("rejects a changed head after downloading the diff", async (t) => {
  await assert.rejects(prepare(t, [script], mode, "c".repeat(40)), /Pull request changed/);
});

test("still requires a valid commit SHA", async (t) => {
  await assert.rejects(prepare(t, [script], mode, null), /head.sha/);
});

test("enforces 512 KiB on the serialized input including raw patches", async (t) => {
  const diff = mode + "--- a/deploy.sh\n+++ b/deploy.sh\n@@ -1 +1 @@\n-old\n+" + '"'.repeat(270000) + "\n";

  await assert.rejects(prepare(t, [script], diff), /512 KiB/);
});

async function prepare(t: TestContext, files: unknown[], diff: string, finalHead: string | null = "b".repeat(40)) {
  const repo = { name: "example", owner: { login: "owner" } };
  const base = { repo, sha: "a".repeat(40) };

  const pr = {
    number: 1, html_url: "https://github.com/owner/example/pull/1", title: "PR", body: null,
    base, head: { repo, sha: "b".repeat(40) }, changed_files: files.length, additions: 0, deletions: 0,
  };

  let fetchedDiff = false;

  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    const path = new URL(url).pathname;

    if (path.endsWith("/files")) {
      return Response.json(files);
    }

    if (path.includes("/compare/")) {
      return Response.json({ merge_base_commit: { sha: base.sha } });
    }

    assert.ok(path.endsWith("/pulls/1"));

    if (new Headers(options.headers).get("accept") === "application/vnd.github.diff") {
      fetchedDiff = true;

      return new Response(diff, { headers: { "content-type": "application/vnd.github.diff; charset=utf-8" } });
    }

    return Response.json(fetchedDiff ? { ...pr, head: { repo, sha: finalHead } } : pr);
  });

  const controller = new AbortController();
  let captured: ReviewInput | undefined;

  t.mock.method(ReviewConversation, "create", async (_id: string, input: ReviewInput) => {
    captured = input;
    controller.abort();
    throw controller.signal.reason;
  });

  const result = await runReview({
    owner: repo.owner.login, repo: repo.name, prNumber: pr.number,
    reviewId: generateReviewId(), githubToken: "test", systemPrompt: "", signal: controller.signal,
  });

  if (result.status === "failed") {
    assert.equal(result.error.code, "INVALID_REVIEW_INPUT");

    throw new Error(result.error.message);
  }

  assert.ok(captured);

  return captured;
}
