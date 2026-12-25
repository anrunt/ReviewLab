import assert from "node:assert/strict";
import { mkdtempDisposableSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestContext } from "node:test";
import { z } from "zod";
import { createApp } from "../src/app.js";
import { openDatabase } from "../src/database.js";
import { Setup } from "../src/setup.js";

export const password = "test administrator password";

const origin = "http://localhost:5173";

export function createTestApp(t: TestContext) {
  const resources = new DisposableStack();
  t.after(() => resources.dispose());
  const directory = resources.use(dataDirectory()).path;
  const database = resources.use(openDatabase(directory));

  const setup = new Setup(directory);
  const url = new URL(origin);
  setup.start(false, url);

  const app = createApp(database, url, setup);

  return authClient(directory, (path, init) => app.request(path, init));
}

export function dataDirectory() {
  return mkdtempDisposableSync(join(tmpdir(), "review-lab-auth-"));
}

export function authClient(directory: string, request: (path: string, init: RequestInit) => Response | Promise<Response>) {
  function post(path: string, body: Record<string, string>, cookie = "", source = origin) {
    return request(path, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: source, Cookie: cookie },
      body: JSON.stringify(body),
    });
  }

  async function status(cookie = "") {
    const response = await request("/api/auth/status", { headers: { Cookie: cookie } });
    assert.equal(response.status, 200);

    return z.object({
      configured: z.boolean(),
      authenticated: z.boolean(),
      setupInProgress: z.boolean(),
    }).parse(await response.json());
  }

  function setupCode() {
    const details = readFileSync(join(directory, "setup-code"), "utf8");
    const code = details.match(/^Setup code: (.+)$/m)?.[1];
    assert.ok(code, "Expected an active setup code");

    return code;
  }

  function setPassword(cookie: string, value = password, confirmation = value) {
    return post("/api/setup/password", { password: value, confirmPassword: confirmation }, cookie);
  }

  async function configure() {
    const verification = await post("/api/setup/verify", { code: setupCode() });
    const creation = await setPassword(sessionCookie(verification, "setup_session"));

    return sessionCookie(creation, "admin_session");
  }

  return { directory, post, status, setupCode, setPassword, configure };
}

export function sessionCookie(response: Response, name: "setup_session" | "admin_session") {
  assert.equal(response.status, 204);
  const header = response.headers.getSetCookie().find(value => value.startsWith(name + "="));
  const cookie = header?.split(";")[0];
  assert.ok(cookie && cookie !== name + "=", `Expected a non-empty ${name} cookie`);

  return cookie;
}
