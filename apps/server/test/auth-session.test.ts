import assert from "node:assert/strict";
import { test } from "node:test";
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
