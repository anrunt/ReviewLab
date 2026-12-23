import assert from "node:assert/strict";
import { existsSync, mkdtempDisposableSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { test, type TestContext } from "node:test";
import { getAuthStatus, getDataDir, getInstallationId } from "../src/auth.js";
import { generateReviewId, getReviewPaths } from "../src/review-paths.js";

test("data-dir:default", (t) => {
  t.mock.property(process, "env", {});

  const expected = join(homedir(), ".local", "share", "reviewLab");
  const reviewId = generateReviewId();

  assert.equal(getDataDir(), expected);
  assert.deepEqual(getReviewPaths(reviewId), {
    dataDir: expected,
    reviewsDir: join(expected, "reviews"),
    reviewDir: join(expected, "reviews", reviewId),
    databasePath: join(expected, "reviews", reviewId, "conversation.sqlite"),
    snapshotPath: join(expected, "reviews", reviewId, "snapshot"),
  });
});

test("data-dir:override", async (t) => {
  using sandbox = mkdtempDisposableSync(join(tmpdir(), "review-data-dir-override-"));
  isolateHome(t, sandbox.path);

  const customDir = join(sandbox.path, "data");
  process.env.DATA_DIR = `  ${customDir}  `;

  assert.equal(getDataDir(), resolve(customDir));

  const reviewId = generateReviewId();
  const paths = getReviewPaths(reviewId);
  assert.equal(paths.dataDir, resolve(customDir));
  assert.equal(paths.databasePath, join(resolve(customDir), "reviews", reviewId, "conversation.sqlite"));
  assert.equal(paths.snapshotPath, join(resolve(customDir), "reviews", reviewId, "snapshot"));

  const installationId = getInstallationId();
  const installationIdPath = join(resolve(customDir), "installation-id");
  assert.equal(readFileSync(installationIdPath, "utf8").trim(), installationId);
  assert.equal(statSync(resolve(customDir)).mode & 0o077, 0);
  assert.equal(statSync(installationIdPath).mode & 0o077, 0);
  assert.equal(existsSync(join(sandbox.path, ".local", "share", "reviewLab")), false);

  writeFileSync(
    join(resolve(customDir), "auth.json"),
    JSON.stringify({ openai: { type: "api_key", key: "synthetic-key" } }),
    { mode: 0o600 },
  );

  const status = await getAuthStatus();
  assert.equal(status.some((entry) => entry.providerId === "openai" && entry.credentialType === "api_key"), true);

  const relativeDir = relative(process.cwd(), customDir);
  process.env.DATA_DIR = relativeDir;
  assert.equal(getDataDir(), resolve(customDir));
});

test("data-dir:invalid", async (t) => {
  using fakeHome = mkdtempDisposableSync(join(tmpdir(), "review-data-dir-invalid-"));
  isolateHome(t, fakeHome.path);

  for (const invalid of ["", "   ", "\t\n"]) {
    process.env.DATA_DIR = invalid;
    assert.throws(() => getDataDir(), /Invalid DATA_DIR/);
    await assert.rejects(() => getAuthStatus(), /Failed to read authentication status/);
  }

  assert.equal(existsSync(join(fakeHome.path, ".local", "share", "reviewLab")), false);
});

function isolateHome(t: TestContext, directory: string) {
  const home = process.env.HOME;
  process.env.HOME = directory;
  t.after(() => {
    delete process.env.DATA_DIR;

    if (home === undefined) {
      delete process.env.HOME;
    } else {
      process.env.HOME = home;
    }
  });
}
