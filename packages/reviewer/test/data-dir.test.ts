import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempDisposableSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { test, type TestContext } from "node:test";
import { getAuthStatus, getDataDir, getInstallationId } from "../src/auth.js";
import { generateReviewId, getReviewPaths } from "../src/review-paths.js";

test("data-dir:default", (t) => {
  const home = mkdtempDisposableSync(join(tmpdir(), "review-data-dir-home-"));
  t.after(() => home[Symbol.dispose]());
  restoreEnv(t, ["HOME", "DATA_DIR"]);

  process.env.HOME = home.path;
  delete process.env.DATA_DIR;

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
  const sandbox = mkdtempDisposableSync(join(tmpdir(), "review-data-dir-override-"));
  t.after(() => sandbox[Symbol.dispose]());
  restoreEnv(t, ["HOME", "DATA_DIR"]);

  const fakeHome = join(sandbox.path, "home");
  const customDir = join(sandbox.path, "data");
  mkdirSync(fakeHome, { mode: 0o700 });

  process.env.HOME = fakeHome;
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
  assert.equal(existsSync(join(fakeHome, ".local", "share", "reviewLab")), false);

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
  const fakeHome = mkdtempDisposableSync(join(tmpdir(), "review-data-dir-invalid-"));
  t.after(() => fakeHome[Symbol.dispose]());
  restoreEnv(t, ["HOME", "DATA_DIR"]);

  process.env.HOME = fakeHome.path;

  for (const invalid of ["", "   ", "\t\n"]) {
    process.env.DATA_DIR = invalid;
    assert.throws(() => getDataDir(), /Invalid DATA_DIR/);
    await assert.rejects(() => getAuthStatus(), /Failed to read authentication status/);
  }

  assert.equal(existsSync(join(fakeHome.path, ".local", "share", "reviewLab")), false);
});

function restoreEnv(t: TestContext, keys: readonly string[]) {
  const saved = new Map(keys.map((key) => [key, process.env[key]]));

  t.after(() => {
    for (const [key, value] of saved) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  });
}
