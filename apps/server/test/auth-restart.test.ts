import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { text } from "node:stream/consumers";
import { test } from "node:test";
import { openDatabase } from "../src/database.js";
import { hashPassword } from "../src/password.js";
import { resetPassword } from "../src/reset-password.js";
import { authClient, dataDirectory, password, sessionCookie } from "./auth.js";

test("auth:restart", async () => {
  using data = dataDirectory();
  const directory = data.path;
  const oldCode = await withServer(directory, async app => app.setupCode());

  const oldSession = await withServer(directory, async app => {
    const stale = await app.post("/api/setup/verify", { code: oldCode });
    assert.equal(stale.status, 400);
    const verified = await app.post("/api/setup/verify", { code: app.setupCode() });

    return sessionCookie(verified, "setup_session");
  });

  const admin = await withServer(directory, async app => {
    assert.equal((await app.setPassword(oldSession)).status, 403);

    return app.configure();
  });

  await withServer(directory, async app => {
    assert.deepEqual(await app.status(admin), { configured: true, authenticated: true, setupInProgress: false });
    assert.equal(existsSync(join(directory, "setup-code")), false);
    assert.equal((await app.post("/api/setup/verify", { code: oldCode })).status, 403);
    assert.equal((await app.setPassword(oldSession)).status, 403);
    assert.equal((await app.post("/api/logout", {}, admin)).status, 204);
    assert.equal((await app.post("/api/login", { password })).status, 204);
  });
});

test("auth:reset-after-login", async () => {
  using data = dataDirectory();
  const replacement = "replacement administrator password";
  const hash = await hashPassword(replacement);

  await withServer(data.path, async app => {
    using database = openDatabase(data.path);
    assert.equal(resetPassword(database, hash), false);
    const first = await app.configure();
    const second = sessionCookie(await app.post("/api/login", { password }), "admin_session");
    assert.equal((await app.status(second)).authenticated, true);

    assert.equal(resetPassword(database, hash), true);
    assert.equal((await app.status(first)).authenticated, false);
    assert.equal((await app.status(second)).authenticated, false);
    assert.equal((await app.post("/api/login", { password })).status, 401);
    assert.equal((await app.post("/api/login", { password: replacement })).status, 204);
  });

  await withServer(data.path, async app => {
    assert.equal((await app.status()).configured, true);
    assert.equal(existsSync(join(data.path, "setup-code")), false);
    assert.equal((await app.post("/api/login", { password })).status, 401);
    assert.equal((await app.post("/api/login", { password: replacement })).status, 204);
  });
});

test("auth:database-recovery", async () => {
  using data = dataDirectory();
  const directory = data.path;
  await withServer(directory, app => app.configure());

  const path = join(directory, "server.sqlite");
  const backup = readFileSync(path);
  writeFileSync(path, "damaged database");

  const { child, closed } = await launchServer(directory);
  child.stdout.resume();
  const [[exitCode, signal], error] = await Promise.all([closed, text(child.stderr)]);
  assert.equal(signal, null, "Server must exit on its own when the database is damaged");
  assert.equal(exitCode, 1);
  assert.match(error, /database/i);
  assert.equal(existsSync(join(directory, "setup-code")), false);

  writeFileSync(path, backup);
  await withServer(directory, async app => {
    const login = await app.post("/api/login", { password });
    const admin = sessionCookie(login, "admin_session");
    assert.equal((await app.status(admin)).authenticated, true);
  });
});

async function withServer<T>(directory: string, run: (app: ReturnType<typeof authClient>) => Promise<T>) {
  const { child, closed, baseUrl } = await launchServer(directory);
  const stderr = text(child.stderr);
  const lines = createInterface({ input: child.stdout });

  try {
    for await (const line of lines) {
      if (line.startsWith("Review Lab: ")) {
        const app = authClient(directory, (path, init) => fetch(new URL(path, baseUrl), init));

        return await run(app);
      }
    }

    assert.fail(`Server exited before accepting requests: ${await stderr}`);
  } finally {
    child.kill("SIGKILL");
    await closed;
  }
}

async function launchServer(directory: string) {
  const host = "127.0.0.1";
  const socket = createServer().listen(0, host);
  await once(socket, "listening");
  const address = socket.address();
  assert.ok(address && typeof address !== "string");
  await socket[Symbol.asyncDispose]();

  const entry = join(import.meta.dirname, "../src/index.ts");

  const child = spawn(process.execPath, ["--import", "tsx", entry, "--vite"], {
    env: { PATH: process.env.PATH, HOME: directory, HOST: host, PORT: String(address.port), DATA_DIR: directory },
    timeout: 30_000,
    killSignal: "SIGKILL",
  });

  return { child, closed: once(child, "close"), baseUrl: `http://${host}:${address.port}` };
}
