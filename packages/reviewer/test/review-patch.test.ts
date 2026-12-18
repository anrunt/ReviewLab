import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { ReviewPatchValidationError, validateReviewPatch } from "../src/review-patch.js";

const content = ["opening", ...Array.from({ length: 15 }, (_, index) => `old ${index + 1}`), "closing"];

const file = "notes.txt";

const otherFile = "other.txt";

test("patch:valid", async (t) => {
  await checkSnapshot(t, (snapshot) => validateReviewPatch(snapshot, file, makePatch(file, 15), undefined));
});

test("patch:invalid", async (t) => {
  await checkSnapshot(t, async (snapshot) => {
    await assert.rejects(
      validateReviewPatch(snapshot, file, "This is not a diff.\n", undefined),
      rejectedPatch("Git could not read the proposed diff."),
    );
    await assert.rejects(
      validateReviewPatch(snapshot, file, makePatch(file, 15).replace(" opening\n", " unrelated context\n"), undefined),
      rejectedPatch(/does not apply/),
    );
  });
});

test("patch:line-limit", async (t) => {
  await checkSnapshot(t, async (snapshot) => {
    await validateReviewPatch(snapshot, file, makePatch(file, 15), undefined);
    t.diagnostic("Accepted 30 changed lines (15 additions, 15 removals); headers and 2 context lines did not count");

    await assert.rejects(
      validateReviewPatch(snapshot, file, makePatch(file, 16), undefined),
      rejectedPatch("Patch changes 31 lines. The maximum is 30."),
    );
    t.diagnostic("Rejected 31 changed lines (16 additions, 15 removals)");
  });
});

test("patch:multiple-files", async (t) => {
  await checkSnapshot(t, async (snapshot) => {
    await assert.rejects(
      validateReviewPatch(snapshot, file, makePatch(file, 15) + makePatch(otherFile, 15), undefined),
      rejectedPatch("Patch must change exactly one file."),
    );
  });
});

test("patch:wrong-file", async (t) => {
  await checkSnapshot(t, async (snapshot) => {
    await assert.rejects(
      validateReviewPatch(snapshot, file, makePatch(otherFile, 15), undefined),
      rejectedPatch('Patch changes "other.txt", but the finding points to "notes.txt".'),
    );
  });
});

test("patch:git-unavailable", async (t) => {
  const home = await mkdtemp(join(tmpdir(), "review-patch-without-git-"));

  try {
    const worker = fileURLToPath(new URL("./fixtures/patch-git-unavailable.ts", import.meta.url));

    const { stdout } = await promisify(execFile)(process.execPath, ["--import", "tsx", worker], {
      env: { HOME: home, PATH: process.env.PATH },
      timeout: 30_000,
    });

    t.diagnostic(stdout.trim());
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});

function rejectedPatch(message: string | RegExp) {
  return (error: Error) => {
    assert.ok(error instanceof ReviewPatchValidationError);

    if (typeof message === "string") {
      assert.equal(error.message, message);
    } else {
      assert.match(error.message, message);
    }

    return true;
  };
}

async function checkSnapshot(t: TestContext, check: (snapshot: string) => Promise<void>) {
  const snapshot = await mkdtemp(join(tmpdir(), "review-patch-"));
  const text = content.join("\n") + "\n";

  try {
    await writeFile(join(snapshot, file), text);
    await writeFile(join(snapshot, otherFile), text);
    const before = await readSnapshot(snapshot);

    try {
      await check(snapshot);
    } finally {
      assert.deepEqual(await readSnapshot(snapshot), before);
      t.diagnostic("Verified the snapshot's file list and contents are unchanged");
    }
  } finally {
    await rm(snapshot, { recursive: true, force: true });
  }
}

async function readSnapshot(snapshot: string) {
  const files = (await readdir(snapshot)).sort();

  return Promise.all(files.map(async (name) => [name, await readFile(join(snapshot, name))]));
}

function makePatch(path: string, additions: number) {
  return [
    `diff --git a/${path} b/${path}`,
    `--- a/${path}`,
    `+++ b/${path}`,
    `@@ -1,17 +1,${additions + 2} @@`,
    " opening",
    ...content.slice(1, -1).map((line) => `-${line}`),
    ...Array.from({ length: additions }, (_, index) => `+updated ${index + 1}`),
    " closing",
    "",
  ].join("\n");
}
