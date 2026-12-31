import assert from "node:assert/strict";
import { test } from "node:test";
import { generateReviewId } from "../src/review-paths.js";
import { prepareReviewInput, runReview } from "../src/run-review.js";
import { startGitHub } from "./github.js";

const script = { filename: "deploy.sh", sha: null, status: "modified", additions: 0, deletions: 0, changes: 0 };

const mode = "diff --git a/deploy.sh b/deploy.sh\nold mode 100755\nnew mode 100644\n";

const binary = "diff --git a/logo.png b/logo.png\nindex 1234567..7654321 100644\nBinary files a/logo.png and b/logo.png differ\n";

const image = { ...script, filename: "logo.png", sha: "b".repeat(40) };

test("accepts multiple null file SHAs and maps raw sections by path, not list order", async () => {
  const other = mode.replaceAll("deploy.sh", "other script.sh");
  const files = [script, { ...script, filename: "other script.sh", patch: "" }];
  const input = await prepare(files, other + mode);

  assert.deepEqual(input.files, [{ ...script, patch: mode }, { ...files[1], patch: other }]);
});

test("keeps mode and content together, replacing the listFiles hunk and skipping binary content", async () => {
  const hunk = "@@ -1 +1 @@\n-before\n+after\n";
  const diff = mode + "index 1234567..7654321\n--- a/deploy.sh\n+++ b/deploy.sh\n" + hunk;
  const file = { ...script, sha: "a".repeat(40), additions: 1, deletions: 1, changes: 2, patch: hunk };
  const input = await prepare([image, file, { ...script, filename: "missing" }], diff + binary);

  const [binaryFile, changedFile, missingPatchFile] = input.files;

  assert.ok(binaryFile && changedFile && missingPatchFile);
  assert.equal(binaryFile.patch, undefined);
  assert.equal(changedFile.patch, diff);
  assert.equal(missingPatchFile.patch, undefined);
});

test("matches a rename by the new path even when Git quotes UTF-8 bytes", async () => {
  const file = { ...script, filename: "café.sh", status: "renamed", previous_filename: "deploy.sh" };
  const diff = 'diff --git a/deploy.sh "b/caf\\303\\251.sh"\nsimilarity index 100%\nrename from deploy.sh\nrename to "caf\\303\\251.sh"\n';
  const input = await prepare([file], diff);

  const [reviewedFile] = input.files;

  assert.ok(reviewedFile);
  assert.equal(reviewedFile.patch, diff);
});

test("rejects a binary-only PR before creating a conversation", async () => {
  await expectInvalid(/No reviewable changes/, [image], binary);
});

test("keeps a mode change even when the file content is binary", async () => {
  const diff = mode + "index 1234567..7654321\nBinary files a/deploy.sh and b/deploy.sh differ\n";
  const input = await prepare([script], diff);

  const [reviewedFile] = input.files;

  assert.ok(reviewedFile);
  assert.equal(reviewedFile.patch, diff);
});

test("does not treat an index line alone as a reviewable change", async () => {
  const diff = "diff --git a/deploy.sh b/deploy.sh\nindex 1234567..7654321 100644\n";

  await expectInvalid(/No reviewable changes/, [script], diff);
});

test("keeps a text change without a trailing newline exactly as received", async () => {
  const diff = "diff --git a/deploy.sh b/deploy.sh\n--- a/deploy.sh\n+++ b/deploy.sh\n@@ -1 +1 @@\n-x\n+diff --git a/y b/y";
  const input = await prepare([script], diff);

  const [reviewedFile] = input.files;

  assert.ok(reviewedFile);
  assert.equal(reviewedFile.patch, diff);
});

test("rejects an empty diff even when listFiles reports a changed path", async () => {
  await expectInvalid(/No reviewable changes/, [script], "");
});

test("input:changed-head", async () => {
  await expectInvalid(/Pull request changed/, [script], mode, "c".repeat(40));
});

test("still requires a valid commit SHA", async () => {
  await expectInvalid(/head\.sha/, [script], mode, null);
});

test("enforces 512 KiB on the serialized input including raw patches", async () => {
  const diff = mode + "--- a/deploy.sh\n+++ b/deploy.sh\n@@ -1 +1 @@\n-old\n+" + '"'.repeat(270000) + "\n";

  await expectInvalid(/512 KiB/, [script], diff);
});

for (const count of [101, 200]) {
  test(`input:paginate-${count}`, async (t) => {
    const files = Array.from({ length: count }, (_, i) => ({ ...script, filename: `script-${i}.sh` }));
    const last = `script-${count - 1}.sh`;
    const diff = mode.replaceAll("deploy.sh", last);
    await using github = await startGitHub({ files, diff });
    const input = await prepareReviewInput(options(github));

    assert.deepEqual(github.pages, [1, 2]);
    assert.deepEqual(input.files.map(file => file.filename), files.map(file => file.filename));
    assert.equal(input.files.at(-1)?.patch, diff);
    t.diagnostic(`Fetched ${input.files.length} files across ${github.pages.length} pages. Last patch matches ${last}.`);
  });
}

test("input:reject-201", async () => {
  await using github = await startGitHub({ files: Array(201).fill(script), diff: mode });
  const result = await runReview(options(github));

  assert.equal(result.status, "failed");
  assert.equal(result.error.code, "INVALID_REVIEW_INPUT");
  assert.match(result.error.message, /201 files, maximum 200/);
  assert.deepEqual(github.requests, ["/repos/owner/example/pulls/1"]);
});

for (const denied of ["access", "rate-limit"] as const) {
  test(`input:denied-${denied}`, async () => {
    await using github = await startGitHub({ files: [script], diff: mode, denied });
    const result = await runReview(options(github));

    assert.equal(result.status, "failed");
    assert.equal(result.error.code, denied === "access" ? "GITHUB_FAILED" : "GITHUB_RATE_LIMIT");
    assert.match(result.error.message, denied === "access" ? /denied access/ : /rate limit/i);
    assert.deepEqual(github.requests, ["/repos/owner/example/pulls/1"]);
  });
}

async function expectInvalid(message: RegExp, files: unknown[], diff: string, finalHead?: string | null) {
  await using github = await startGitHub({ files, diff, finalHead });
  const result = await runReview(options(github));

  assert.equal(result.status, "failed");
  assert.equal(result.error.code, "INVALID_REVIEW_INPUT");
  assert.match(result.error.message, message);
}

async function prepare(files: unknown[], diff: string) {
  await using github = await startGitHub({ files, diff });

  return await prepareReviewInput(options(github));
}

function options(github: Awaited<ReturnType<typeof startGitHub>>) {
  return {
    ...github.options, owner: "owner", repo: "example", prNumber: 1,
    reviewId: generateReviewId(), systemPrompt: "", signal: AbortSignal.timeout(15_000),
  };
}
