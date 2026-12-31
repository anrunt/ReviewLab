import assert from "node:assert/strict";
import { createHmac, generateKeyPairSync, randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { test, type TestContext } from "node:test";
import { z } from "zod";
import { createAdminSession, saveAdminSession } from "../src/admin-session.js";
import { createApp } from "../src/app.js";
import { openDatabase, saveGitHubApp } from "../src/database.js";
import { Setup } from "../src/setup.js";
import { dataDirectory } from "./auth.js";

const privateKey = generateKeyPairSync("rsa", { modulusLength: 2048 })
  .privateKey.export({ type: "pkcs1", format: "pem" }).toString();

const webhookSecret = "test-webhook-secret";

const origin = new URL("https://review.example.com");

const installation = {
  id: 42, app_id: 7, target_id: 123, target_type: "User", account: { id: 123 }, suspended_at: null,
};

const first = { id: 1, full_name: "octo/one", owner: { id: 123 } };

const second = { id: 2, full_name: "octo/two", owner: { id: 123 } };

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
  const current: Omit<typeof installation, "suspended_at"> & { suspended_at: string | null } = {
    ...installation, target_type: ownerType,
  };

  const github = {
    installation: current, installations: [current], repositories: [first], failNextPage: false,
  };

  const api = createServer((request, response) => {
    response.setHeader("Content-Type", "application/json");
    const path = request.url;

    if (path === "/app/installations" && request.method === "GET") {
      response.end(JSON.stringify(github.installations));
    } else if (path === "/app/installations/42/access_tokens" && request.method === "POST") {
      response.writeHead(201);
      response.end(JSON.stringify({ token: "test-token", expires_at: new Date(Date.now() + 3600000).toISOString() }));
    } else if (path?.startsWith("/installation/repositories?") && request.headers.authorization === "token test-token") {
      const next = path.includes("page=2");

      if (next && github.failNextPage) {
        response.writeHead(502);
        response.end(JSON.stringify({ message: "test-token" }));

        return;
      }

      if (!next && github.repositories.length > 1) {
        response.setHeader("Link", `<${baseUrl}/installation/repositories?page=2>; rel="next"`);
      }

      const repositories = next ? github.repositories.slice(1) : github.repositories.slice(0, 1);
      response.end(JSON.stringify({ total_count: github.repositories.length, repositories }));
    } else {
      response.writeHead(404);
      response.end("{}");
    }
  });

  api.listen(0, "127.0.0.1");
  await once(api, "listening");
  t.after(() => api[Symbol.asyncDispose]());
  const address = api.address();
  assert.ok(address && typeof address !== "string");
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const directory = dataDirectory();
  let database = openDatabase(directory.path);
  let app = createApp(database, origin, new Setup(directory.path), undefined, baseUrl);
  t.after(() => {
    database.close();
    directory[Symbol.dispose]();
  });
  const session = createAdminSession();
  saveAdminSession(database, session);
  saveGitHubApp(database, {
    ownerType, ownerId: 123, ownerLogin: "octo", appId: 7, name: "Review Lab", slug: "review-lab",
    webhookUrl: `${origin.origin}/api/github/webhook`, webhookSecret, privateKey,
  });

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

  function webhook(action: string, target = installation, secret = webhookSecret) {
    const event = action === "added" || action === "removed" ? "installation_repositories" : "installation";

    return sendWebhook(event, {
      action,
      installation: target,
      repositories_removed: action === "removed" ? [first] : undefined,
    }, secret);
  }

  async function sendWebhook(event: string, payload: unknown, secret = webhookSecret) {
    const body = JSON.stringify(payload);

    const response = await app.request("/api/github/webhook", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-GitHub-Delivery": randomUUID(),
        "X-GitHub-Event": event,
        "X-Hub-Signature-256": `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`,
      },
      body,
    });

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
