import assert from "node:assert/strict";
import { test } from "node:test";
import { openDatabase } from "../src/database.js";
import { LoginAttempts } from "../src/login-attempts.js";
import { hashPassword } from "../src/password.js";
import { resetPassword } from "../src/reset-password.js";
import { createTestApp, password, sessionCookie } from "./auth.js";

test("auth:session-lifecycle", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const app = createTestApp(t);
  await app.configure();

  const denied = await app.post("/api/login", { password: "incorrect" });
  assert.equal(denied.status, 401);
  assert.equal(denied.headers.has("set-cookie"), false);

  const first = sessionCookie(await app.post("/api/login", { password }), "admin_session");
  const second = sessionCookie(await app.post("/api/login", { password }), "admin_session");
  assert.equal((await app.status(first)).authenticated, true);
  assert.equal((await app.status(second)).authenticated, true);

  assert.equal((await app.post("/api/logout", {})).status, 401);
  assert.equal((await app.post("/api/logout", {}, first + "x")).status, 401);
  assert.equal((await app.post("/api/logout", {}, first, "https://other.invalid")).status, 403);
  assert.equal((await app.status(first)).authenticated, true);

  assert.equal((await app.post("/api/logout", {}, first)).status, 204);
  assert.equal((await app.status(first)).authenticated, false);
  assert.equal((await app.post("/api/logout", {}, first)).status, 401);
  assert.equal((await app.status(second)).authenticated, true);

  t.mock.timers.tick(24 * 60 * 60_000 - 1);
  assert.equal((await app.status(second)).authenticated, true);
  t.mock.timers.tick(1);
  assert.equal((await app.status(second)).authenticated, false);
  assert.equal((await app.post("/api/logout", {}, second)).status, 401);
});

test("auth:reset-during-login", async t => {
  const app = createTestApp(t);
  const admin = await app.configure();
  using database = openDatabase(app.directory);
  const hash = await hashPassword("replacement administrator password");
  const verify = LoginAttempts.prototype.verify;

  t.mock.method(LoginAttempts.prototype, "verify", async function (this: LoginAttempts, value: string, passwordHash: string) {
    const result = await verify.call(this, value, passwordHash);
    assert.equal(result.status, "verified");
    assert.equal(resetPassword(database, hash), true);

    return result;
  });

  const login = await app.post("/api/login", { password });
  assert.equal(login.status, 401);
  assert.equal(login.headers.has("set-cookie"), false);
  assert.equal((await app.status(admin)).authenticated, false);
  assert.equal(database.prepare("SELECT 1 FROM admin_session LIMIT 1").get(), undefined);
});
