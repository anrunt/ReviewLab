import assert from "node:assert/strict";
import { test } from "node:test";
import { createTestApp, password, sessionCookie } from "./auth.js";

test("auth:setup-access", async t => {
  const app = createTestApp(t);
  const code = app.setupCode();

  assert.equal((await app.setPassword("")).status, 403);
  const invalid = await app.post("/api/setup/verify", { code: "incorrect" });
  assert.equal(invalid.status, 400);
  assert.equal(invalid.headers.has("set-cookie"), false);

  const verified = await app.post("/api/setup/verify", { code });
  const setup = sessionCookie(verified, "setup_session");
  assert.deepEqual(await app.status(setup), { configured: false, setupInProgress: true, authenticated: false });

  const replay = await app.post("/api/setup/verify", { code });
  assert.equal(replay.status, 410);
  assert.equal(replay.headers.has("set-cookie"), false);
  assert.equal((await app.status()).setupInProgress, false);
  assert.equal((await app.setPassword("")).status, 403);

  assert.equal((await app.setPassword(setup, "short")).status, 400);
  assert.equal((await app.setPassword(setup, password, "different")).status, 400);
  const admin = sessionCookie(await app.setPassword(setup), "admin_session");
  assert.deepEqual(await app.status(admin), { configured: true, setupInProgress: false, authenticated: true });
  assert.equal((await app.setPassword(setup, "replacement password")).status, 403);
  assert.equal((await app.status()).authenticated, false);
});

test("auth:setup-expiration", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: Date.now() });
  const first = createTestApp(t);
  const expiredCode = first.setupCode();
  t.mock.timers.tick(15 * 60_000);

  const expired = await first.post("/api/setup/verify", { code: expiredCode });
  assert.equal(expired.status, 410);
  assert.equal(expired.headers.has("set-cookie"), false);
  assert.equal((await first.status()).configured, false);

  const second = createTestApp(t);
  const code = second.setupCode();
  t.mock.timers.tick(15 * 60_000 - 1);
  const setup = sessionCookie(await second.post("/api/setup/verify", { code }), "setup_session");

  t.mock.timers.tick(10 * 60_000 - 1);
  assert.equal((await second.status(setup)).setupInProgress, true);
  t.mock.timers.tick(1);
  assert.equal((await second.setPassword(setup)).status, 403);
  assert.deepEqual(await second.status(setup), { configured: false, setupInProgress: false, authenticated: false });
});

test("auth:setup-concurrency", async t => {
  const app = createTestApp(t);
  const code = app.setupCode();

  const [first, second] = await Promise.all([
    app.post("/api/setup/verify", { code }),
    app.post("/api/setup/verify", { code }),
  ]);

  const setup = sessionCookie(first.ok ? first : second, "setup_session");
  const rejected = first.ok ? second : first;
  assert.equal(rejected.status, 410);
  assert.equal(rejected.headers.has("set-cookie"), false);

  const otherPassword = "another administrator password";

  const [left, right] = await Promise.all([
    app.setPassword(setup, password),
    app.setPassword(setup, otherPassword),
  ]);

  const admin = sessionCookie(left.ok ? left : right, "admin_session");
  const conflict = left.ok ? right : left;
  assert.equal(conflict.status, 403);
  assert.equal(conflict.headers.has("set-cookie"), false);
  assert.equal((await app.post("/api/logout", {}, admin)).status, 204);

  const winner = left.ok ? password : otherPassword;
  const loser = left.ok ? otherPassword : password;
  assert.equal((await app.post("/api/login", { password: loser })).status, 401);
  const login = await app.post("/api/login", { password: winner });
  assert.equal((await app.status(sessionCookie(login, "admin_session"))).authenticated, true);
});
