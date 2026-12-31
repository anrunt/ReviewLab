import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { z } from "zod";
import { createAdminSession, saveAdminSession } from "../src/admin-session.js";
import { createApp } from "../src/app.js";
import { openDatabase } from "../src/database.js";
import { Setup } from "../src/setup.js";
import { dataDirectory } from "./auth.js";
import { first, installation, origin, second, signedWebhook, startGitHub } from "./github.js";

test("github-installation:owner-and-paginated-repositories", async (t) => {
  const server = await start(t, "Organization");
  const { github } = server;
  const foreign = { ...github.installation, id: 99, target_id: 456, account: { id: 456 } };
  github.installations = [foreign];
  const redirect = await server.get("/api/github-app/installed?installation_id=99");
  assert.equal(redirect.status, 303);
  assert.equal(redirect.headers.get("location"), "/");
  assert.equal((await server.status()).status, "needs_installation");

  github.installations.push(github.installation);
  github.repositories = [second, first, { id: 3, full_name: "other/private", owner: { id: 456 } }];
  assert.deepEqual(await server.status(), {
    status: "installed",
    settingsUrl: "https://github.com/organizations/octo/settings/installations/42",
    repositories: ["octo/one", "octo/two"],
  });
  assert.equal(server.enabledAt(3), undefined);
});

test("github-installation:access-periods-survive-restart-and-repeated-deliveries", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const server = await start(t, "User");
  const { github } = server;
  const initial = Date.now();
  assert.equal(await server.webhook("created"), 204);
  assert.equal(server.enabledAt(1), initial);
  assert.equal((await server.status()).settingsUrl, "https://github.com/settings/installations/42");

  t.mock.timers.tick(1000);
  github.repositories.push(second);
  assert.equal(await server.webhook("added"), 204);
  const added = Date.now();
  t.mock.timers.tick(1000);
  assert.equal(await server.webhook("added"), 204);
  server.restart();
  assert.deepEqual((await server.status()).repositories, ["octo/one", "octo/two"]);
  assert.equal(server.enabledAt(1), initial);
  assert.equal(server.enabledAt(2), added);

  github.repositories = [second];
  assert.equal(await server.webhook("removed"), 204);
  assert.equal(server.enabledAt(1), undefined);
  assert.deepEqual((await server.status()).repositories, ["octo/two"]);
  github.repositories.push(first);
  assert.equal(await server.webhook("added"), 204);
  assert.equal(server.enabledAt(1), Date.now());
  assert.equal(server.enabledAt(2), added);
});

test("github-installation:received-removal-ends-access-even-if-already-readded", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const server = await start(t, "User");
  await server.status();
  t.mock.timers.tick(1000);
  const removed = { ...installation, updated_at: new Date().toISOString() };
  t.mock.timers.tick(1000);
  assert.equal(await server.webhook("removed", removed), 204);
  const readded = Date.now();
  assert.equal(server.enabledAt(1), readded);
  t.mock.timers.tick(1000);
  assert.equal(await server.webhook("removed", removed), 204);
  assert.equal(server.enabledAt(1), readded);
});

test("github-installation:invalid-foreign-and-unrelated-events-do-not-grant-access", async (t) => {
  const server = await start(t, "User");
  assert.equal(await server.webhook("created", installation, "bad-secret"), 401);
  assert.equal(await server.webhook("created", { ...installation, app_id: 8 }), 204);
  assert.equal(await server.webhook("created", { ...installation, target_id: 456 }), 204);

  const pullRequest = {
    installation: { id: installation.id },
    repository: { ...first, name: "one", owner: { ...first.owner, login: "octo" } },
    number: 17,
    pull_request: {
      created_at: "2026-12-30T11:30:00Z",
      user: { type: "User" },
      head: { sha: "a".repeat(40), repo: first },
    },
  };

  assert.equal(await server.sendWebhook("pull_request", { ...pullRequest, action: "synchronize" }), 204);
  assert.equal(await server.sendWebhook("pull_request", { ...pullRequest, action: "opened" }), 204);
  assert.equal(await server.sendWebhook("pull_request", { action: "synchronize", installation }), 400);
  assert.equal(await server.sendWebhook("pull_request", { action: "opened", installation }), 400);
  assert.equal(server.enabledAt(1), undefined);
});

test("github-installation:failed-refresh-suspension-and-uninstall", async (t) => {
  const server = await start(t, "User");
  const { github } = server;
  await server.status();
  const initial = server.enabledAt(1);
  assert.ok(initial);
  github.repositories = [second, first];
  github.failNextPage = true;
  const response = await server.get("/api/github-app/status");
  assert.equal(response.status, 502);
  assert.doesNotMatch(await response.text(), /test-token/);
  assert.equal(server.enabledAt(1), initial);
  assert.equal(server.enabledAt(2), undefined);

  github.failNextPage = false;
  github.installation.suspended_at = new Date().toISOString();
  assert.equal(await server.webhook("suspend"), 204);
  assert.equal(server.enabledAt(1), undefined);
  assert.equal((await server.status()).status, "suspended");
  github.installation.suspended_at = null;
  assert.equal(await server.webhook("unsuspend"), 204);
  assert.ok(server.enabledAt(1));
  github.installations = [];
  assert.equal(await server.webhook("deleted"), 204);
  assert.equal(server.enabledAt(1), undefined);
  assert.equal((await server.status()).status, "needs_installation");
});

async function start(t: TestContext, ownerType: "Organization" | "User") {
  const { github, baseUrl, register } = await startGitHub(t, ownerType);
  const directory = dataDirectory();
  let database = openDatabase(directory.path);
  let app = createApp(database, origin, new Setup(directory.path), undefined, baseUrl);
  t.after(() => {
    database.close();
    directory[Symbol.dispose]();
  });
  const session = createAdminSession();
  saveAdminSession(database, session);
  register(database);

  function get(path: string) {
    return app.request(path, { headers: { Cookie: `admin_session=${session.token}` } });
  }

  async function status() {
    const response = await get("/api/github-app/status");
    assert.equal(response.status, 200);
    const body = await response.text();
    assert.doesNotMatch(body, /test-token|test-webhook-secret|PRIVATE KEY|ownerId|appId/);

    return z.object({ status: z.string(), settingsUrl: z.url().optional(), repositories: z.array(z.string()).optional() }).parse(JSON.parse(body));
  }

  function webhook(action: string, target = installation, secret?: string) {
    const event = action === "added" || action === "removed" ? "installation_repositories" : "installation";

    return sendWebhook(event, {
      action,
      installation: target,
      repositories_removed: action === "removed" ? [first] : undefined,
    }, secret);
  }

  async function sendWebhook(event: string, payload: unknown, secret?: string) {
    const response = await app.request(signedWebhook(origin, event, payload, { secret }));

    return response.status;
  }

  function enabledAt(id: number) {
    return database.prepare("SELECT enabled_at FROM github_repository WHERE id = ?").get(id)?.enabled_at;
  }

  function restart() {
    database.close();
    database = openDatabase(directory.path);
    app = createApp(database, origin, new Setup(directory.path), undefined, baseUrl);
  }

  return { github, get, status, webhook, sendWebhook, enabledAt, restart };
}
