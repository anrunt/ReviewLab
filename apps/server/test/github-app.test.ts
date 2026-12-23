import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempDisposableSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { Hono, type MiddlewareHandler } from "hono";
import { getCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import { z } from "zod";
import {
  createAdminSession,
  hasAdminSession,
  revokeAdminSession,
  saveAdminSession,
} from "../src/admin-session.js";
import {
  getAdministratorPasswordHash,
  getGitHubAppCredentials,
  hasAdministrator,
  openDatabase,
} from "../src/database.js";
import { registerGitHubApp } from "../src/github-app.js";

const publicOrigin = "https://review.example.com";

const fakePem = "-----BEGIN RSA PRIVATE KEY-----\nTEST-PRIVATE-KEY-MATERIAL\n-----END RSA PRIVATE KEY-----";

const fakeWebhookSecret = "whsec_super_secret_webhook_token_12345";

const fakeClientSecret = "ghs_super_secret_oauth_client_secret_67890";

const manifestPayloadSchema = z.object({
  actionUrl: z.url(),
  manifest: z.string().min(1),
});

const statusNotRegisteredSchema = z.object({
  status: z.literal("not_registered"),
  publicHttpsReady: z.boolean(),
  webhookUrl: z.string().nullable(),
});

const statusNeedsInstallationSchema = z.object({
  status: z.literal("needs_installation"),
  app: z.object({
    appId: z.number().int().positive(),
    slug: z.string().min(1),
    name: z.string().min(1),
    htmlUrl: z.url(),
    ownerId: z.number().int().positive(),
    ownerLogin: z.string().min(1),
    ownerType: z.enum(["User", "Organization"]),
    webhookUrl: z.string().min(1),
    createdAt: z.string().min(1),
  }),
});

test("github-app:manifest-and-registration-personal", async (t) => {
  const github = await startMockGitHub(t, (code) => ({
    status: 201,
    body: {
      id: 42001,
      slug: "review-lab-personal",
      name: "Review Lab",
      html_url: "https://github.com/apps/review-lab-personal",
      owner: { id: 101, login: "octocat", type: "User" },
      created_at: "2026-03-01T12:00:00Z",
      client_id: "Iv1.testclientid",
      client_secret: fakeClientSecret,
      pem: fakePem,
      webhook_secret: fakeWebhookSecret,
      requested_code: code,
    },
  }));

  const harness = createGitHubAppHarness(t, publicOrigin, github.baseUrl);
  const admin = harness.createSession();

  assert.equal((await harness.get("/api/github-app/status")).status, 401);
  assert.equal((await harness.post("/api/github-app/manifest", { accountType: "personal" })).status, 401);
  assert.equal((await harness.post("/api/github-app/manifest", { accountType: "personal" }, admin.cookie, "https://evil.invalid")).status, 403);
  assert.equal((await harness.app.request("/api/github-app/manifest", {
    method: "POST",
    headers: { Origin: publicOrigin, Cookie: admin.cookie, "Content-Type": "text/plain" },
    body: JSON.stringify({ accountType: "personal" }),
  })).status, 415);
  assert.equal((await harness.get("/api/github-app/callback?code=abc&state=xyz")).status, 401);

  const initialStatusResponse = await harness.get("/api/github-app/status", admin.cookie);
  assert.equal(initialStatusResponse.status, 200);
  assert.equal(initialStatusResponse.headers.get("cache-control"), "no-store");
  assert.deepEqual(statusNotRegisteredSchema.parse(await initialStatusResponse.json()), {
    status: "not_registered",
    publicHttpsReady: true,
    webhookUrl: "https://review.example.com/api/github/webhook",
  });

  const manifestResponse = await harness.post("/api/github-app/manifest", { accountType: "personal" }, admin.cookie);
  assert.equal(manifestResponse.status, 200);
  assert.equal(manifestResponse.headers.get("cache-control"), "no-store");
  const { actionUrl, manifest: manifestRaw } = manifestPayloadSchema.parse(await manifestResponse.json());
  const parsedActionUrl = new URL(actionUrl);
  assert.equal(parsedActionUrl.origin, "https://github.com");
  assert.equal(parsedActionUrl.pathname, "/settings/apps/new");
  const state = parsedActionUrl.searchParams.get("state");
  assert.ok(state && state.length >= 20);

  const manifest = z.object({
    name: z.string().min(1),
    url: z.string(),
    redirect_url: z.string(),
    hook_attributes: z.object({ url: z.string(), active: z.boolean() }),
    public: z.boolean(),
    default_events: z.array(z.string()),
    default_permissions: z.object({ contents: z.string(), pull_requests: z.string() }),
  }).parse(JSON.parse(manifestRaw));

  assert.equal(manifest.url, publicOrigin);
  assert.equal(manifest.redirect_url, "https://review.example.com/api/github-app/callback");
  assert.deepEqual(manifest.hook_attributes, {
    url: "https://review.example.com/api/github/webhook",
    active: true,
  });
  assert.equal(manifest.public, false);
  assert.deepEqual(manifest.default_events, ["pull_request"]);
  assert.deepEqual(manifest.default_permissions, {
    contents: "read",
    pull_requests: "write",
  });

  const callbackResponse = await harness.get(`/api/github-app/callback?code=temp-personal-code&state=${encodeURIComponent(state)}`, admin.cookie);
  assert.equal(callbackResponse.status, 303);
  assert.equal(callbackResponse.headers.get("location"), "/");
  assert.equal(callbackResponse.headers.get("cache-control"), "no-store");
  assertNoSecrets(await callbackResponse.text());
  assert.deepEqual(github.receivedCodes, ["temp-personal-code"]);

  const registeredStatusResponse = await harness.get("/api/github-app/status", admin.cookie);
  assert.equal(registeredStatusResponse.status, 200);
  const registeredStatusText = await registeredStatusResponse.text();
  assertNoSecrets(registeredStatusText);
  assert.deepEqual(statusNeedsInstallationSchema.parse(JSON.parse(registeredStatusText)), {
    status: "needs_installation",
    app: {
      appId: 42001,
      slug: "review-lab-personal",
      name: "Review Lab",
      htmlUrl: "https://github.com/apps/review-lab-personal",
      ownerId: 101,
      ownerLogin: "octocat",
      ownerType: "User",
      webhookUrl: "https://review.example.com/api/github/webhook",
      createdAt: "2026-03-01T12:00:00Z",
    },
  });

  assert.equal((await harness.post("/api/github-app/manifest", { accountType: "personal" }, admin.cookie)).status, 409);
  assert.equal((await harness.get(`/api/github-app/callback?code=temp-personal-code&state=${encodeURIComponent(state)}`, admin.cookie)).status, 409);
  assert.deepEqual(github.receivedCodes, ["temp-personal-code"]);

  const restarted = harness.restart();
  const restartedStatusResponse = await restarted.get("/api/github-app/status", admin.cookie);
  assert.equal(restartedStatusResponse.status, 200);
  const restartedStatusText = await restartedStatusResponse.text();
  assertNoSecrets(restartedStatusText);
  assert.equal(statusNeedsInstallationSchema.parse(JSON.parse(restartedStatusText)).app.appId, 42001);

  const credentials = getGitHubAppCredentials(restarted.database);
  assert.ok(credentials);
  assert.equal(credentials.appId, 42001);
  assert.equal(credentials.privateKey, fakePem);
  assert.equal(credentials.webhookSecret, fakeWebhookSecret);
  assert.equal(credentials.ownerLogin, "octocat");
  assert.equal(credentials.ownerType, "User");

  assert.equal((await restarted.post("/api/github-app/manifest", { accountType: "personal" }, admin.cookie)).status, 409);
  assert.equal((await restarted.get(`/api/github-app/callback?code=other-code&state=${encodeURIComponent(state)}`, admin.cookie)).status, 409);
  assert.deepEqual(github.receivedCodes, ["temp-personal-code"]);
});

test("github-app:manifest-and-registration-organization", async (t) => {
  const github = await startMockGitHub(t, () => ({
    status: 201,
    body: {
      id: 99002,
      slug: "review-lab-acme",
      name: "Review Lab Acme",
      html_url: "https://github.com/apps/review-lab-acme",
      owner: { id: 202, login: "acme-org", type: "Organization" },
      created_at: "2026-03-02T09:30:00Z",
      pem: fakePem,
      webhook_secret: fakeWebhookSecret,
    },
  }));

  const harness = createGitHubAppHarness(t, publicOrigin, github.baseUrl);
  const admin = harness.createSession();

  for (const invalidBody of [
    { accountType: "organization" },
    { accountType: "organization", organization: "" },
    { accountType: "organization", organization: "../settings" },
    { accountType: "organization", organization: "-acme" },
    { accountType: "organization", organization: "acme-" },
    { accountType: "organization", organization: "acme--org" },
    { accountType: "personal", organization: "acme-org" },
  ]) {
    assert.equal((await harness.post("/api/github-app/manifest", invalidBody, admin.cookie)).status, 400);
  }

  const manifestResponse = await harness.post(
    "/api/github-app/manifest",
    { accountType: "organization", organization: "Acme-Org" },
    admin.cookie,
  );

  assert.equal(manifestResponse.status, 200);
  const { actionUrl } = manifestPayloadSchema.parse(await manifestResponse.json());
  const parsedActionUrl = new URL(actionUrl);
  assert.equal(parsedActionUrl.origin, "https://github.com");
  assert.equal(parsedActionUrl.pathname, "/organizations/Acme-Org/settings/apps/new");
  const state = parsedActionUrl.searchParams.get("state");
  assert.ok(state);

  const callbackResponse = await harness.get(`/api/github-app/callback?code=org-code-1&state=${encodeURIComponent(state)}`, admin.cookie);
  assert.equal(callbackResponse.status, 303);
  assert.equal(callbackResponse.headers.get("location"), "/");

  const statusResponse = await harness.get("/api/github-app/status", admin.cookie);
  assert.equal(statusResponse.status, 200);
  const status = statusNeedsInstallationSchema.parse(await statusResponse.json());
  assert.equal(status.app.ownerType, "Organization");
  assert.equal(status.app.ownerLogin, "acme-org");
  assert.equal(status.app.appId, 99002);
});

test("github-app:requires-public-https", async (t) => {
  const github = await startMockGitHub(t, () => ({ status: 500, body: {} }));

  for (const nonPublicOrigin of [
    "http://localhost:5173",
    "http://review.example.com",
    "https://localhost:8443",
    "https://127.0.0.1:8443",
    "https://[::1]:8443",
  ]) {
    const harness = createGitHubAppHarness(t, nonPublicOrigin, github.baseUrl);
    const admin = harness.createSession();

    const statusResponse = await harness.get("/api/github-app/status", admin.cookie);
    assert.equal(statusResponse.status, 200);
    assert.deepEqual(statusNotRegisteredSchema.parse(await statusResponse.json()), {
      status: "not_registered",
      publicHttpsReady: false,
      webhookUrl: null,
    });

    const manifestResponse = await harness.post("/api/github-app/manifest", { accountType: "personal" }, admin.cookie);
    assert.equal(manifestResponse.status, 400);
  }
});

test("github-app:rejects-foreign-session-expired-and-replayed-callbacks", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });

  let responseMode: "upstream_error" | "wrong_owner" | "missing_webhook_secret" | "valid_personal" = "upstream_error";

  const github = await startMockGitHub(t, () => {
    switch (responseMode) {
      case "upstream_error":
        return {
          status: 422,
          body: { message: `Manifest error ${fakeWebhookSecret} ${fakePem}` },
        };
      case "wrong_owner":
        return {
          status: 201,
          body: {
            id: 55001,
            slug: "wrong-org-app",
            name: "Wrong Org",
            html_url: "https://github.com/apps/wrong-org-app",
            owner: { id: 303, login: "other-org", type: "Organization" },
            created_at: "2026-03-03T10:00:00Z",
            pem: fakePem,
            webhook_secret: fakeWebhookSecret,
          },
        };
      case "missing_webhook_secret":
        return {
          status: 201,
          body: {
            id: 55002,
            slug: "no-secret-app",
            name: "No Secret",
            html_url: "https://github.com/apps/no-secret-app",
            owner: { id: 304, login: "octocat", type: "User" },
            created_at: "2026-03-03T10:00:00Z",
            pem: fakePem,
            webhook_secret: null,
          },
        };
      case "valid_personal":
        return {
          status: 201,
          body: {
            id: 55003,
            slug: "valid-personal-app",
            name: "Review Lab",
            html_url: "https://github.com/apps/valid-personal-app",
            owner: { id: 305, login: "octocat", type: "User" },
            created_at: "2026-03-03T10:00:00Z",
            pem: fakePem,
            webhook_secret: fakeWebhookSecret,
          },
        };
    }
  });

  const harness = createGitHubAppHarness(t, publicOrigin, github.baseUrl);
  const firstAdmin = harness.createSession();
  const secondAdmin = harness.createSession();

  assert.equal((await harness.get("/api/github-app/callback?code=only-code", firstAdmin.cookie)).status, 400);
  assert.equal((await harness.get("/api/github-app/callback?state=only-state", firstAdmin.cookie)).status, 400);
  assert.equal((await harness.get("/api/github-app/callback?code=../bad&state=valid-state", firstAdmin.cookie)).status, 400);
  assert.equal((await harness.get("/api/github-app/callback?code=c1&state=uninitiated-state", firstAdmin.cookie)).status, 403);
  assert.equal(github.receivedCodes.length, 0);

  const firstState = await startManifest(harness, firstAdmin.cookie, { accountType: "personal" });

  assert.equal((await harness.get(`/api/github-app/callback?code=c2&state=${encodeURIComponent(firstState)}`, secondAdmin.cookie)).status, 403);
  assert.equal(github.receivedCodes.length, 0);

  revokeAdminSession(harness.database, firstAdmin.token);
  assert.equal((await harness.get(`/api/github-app/callback?code=c3&state=${encodeURIComponent(firstState)}`, firstAdmin.cookie)).status, 401);
  assert.equal(github.receivedCodes.length, 0);

  const expiringState = await startManifest(harness, secondAdmin.cookie, { accountType: "personal" });
  t.mock.timers.tick(15 * 60_000);
  assert.equal((await harness.get(`/api/github-app/callback?code=c4&state=${encodeURIComponent(expiringState)}`, secondAdmin.cookie)).status, 403);
  assert.equal(github.receivedCodes.length, 0);

  responseMode = "upstream_error";
  const failedState = await startManifest(harness, secondAdmin.cookie, { accountType: "personal" });
  const failedCallback = await harness.get(`/api/github-app/callback?code=fail-code&state=${encodeURIComponent(failedState)}`, secondAdmin.cookie);
  assert.equal(failedCallback.status, 502);
  assertNoSecrets(await failedCallback.text());
  assert.deepEqual(github.receivedCodes, ["fail-code"]);

  const replayedFailed = await harness.get(`/api/github-app/callback?code=fail-code&state=${encodeURIComponent(failedState)}`, secondAdmin.cookie);
  assert.equal(replayedFailed.status, 403);
  assert.deepEqual(github.receivedCodes, ["fail-code"]);

  responseMode = "wrong_owner";
  const orgState = await startManifest(harness, secondAdmin.cookie, { accountType: "organization", organization: "acme" });
  const wrongOwnerResponse = await harness.get(`/api/github-app/callback?code=wrong-owner-code&state=${encodeURIComponent(orgState)}`, secondAdmin.cookie);
  assert.equal(wrongOwnerResponse.status, 502);
  assertNoSecrets(await wrongOwnerResponse.text());
  assert.equal(getGitHubAppCredentials(harness.database), undefined);

  responseMode = "missing_webhook_secret";
  const incompleteState = await startManifest(harness, secondAdmin.cookie, { accountType: "personal" });
  const incompleteResponse = await harness.get(`/api/github-app/callback?code=incomplete-code&state=${encodeURIComponent(incompleteState)}`, secondAdmin.cookie);
  assert.equal(incompleteResponse.status, 502);
  assertNoSecrets(await incompleteResponse.text());
  assert.equal(getGitHubAppCredentials(harness.database), undefined);

  responseMode = "valid_personal";
  const validState = await startManifest(harness, secondAdmin.cookie, { accountType: "personal" });
  const validResponse = await harness.get(`/api/github-app/callback?code=good-code&state=${encodeURIComponent(validState)}`, secondAdmin.cookie);
  assert.equal(validResponse.status, 303);
  assert.equal(getGitHubAppCredentials(harness.database)?.appId, 55003);
});

test("github-app:migrates-v2-database-preserving-users-and-sessions", async (t) => {
  const resources = new DisposableStack();
  t.after(() => resources.dispose());
  const directory = resources.use(mkdtempDisposableSync(join(tmpdir(), "review-lab-migrate-"))).path;
  const session = createAdminSession();
  const passwordHash = "scrypt$preserved-admin-hash";

  const v2 = new DatabaseSync(join(directory, "server.sqlite"));

  try {
    v2.exec(`
      BEGIN;
      CREATE TABLE administrator (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        password_hash TEXT NOT NULL
      ) STRICT;
      CREATE TABLE admin_session (
        token_digest TEXT PRIMARY KEY,
        expires_at INTEGER NOT NULL
      ) STRICT;
      PRAGMA application_id = 0x524C4142;
      PRAGMA user_version = 2;
      COMMIT;
    `);
    v2.prepare("INSERT INTO administrator (id, password_hash) VALUES (1, ?)").run(passwordHash);
    v2.prepare("INSERT INTO admin_session (token_digest, expires_at) VALUES (?, ?)").run(session.digest, session.expiresAt);
  } finally {
    v2.close();
  }

  const migrated = resources.use(openDatabase(directory));
  assert.equal(migrated.prepare("PRAGMA user_version").get()?.user_version, 3);
  assert.equal(hasAdministrator(migrated), true);
  assert.equal(getAdministratorPasswordHash(migrated), passwordHash);
  assert.equal(hasAdminSession(migrated, session.token), true);

  const github = await startMockGitHub(t, () => ({
    status: 201,
    body: {
      id: 77001,
      slug: "migrated-app",
      name: "Review Lab Migrated",
      html_url: "https://github.com/apps/migrated-app",
      owner: { id: 404, login: "octocat", type: "User" },
      created_at: "2026-03-04T08:00:00Z",
      pem: fakePem,
      webhook_secret: fakeWebhookSecret,
    },
  }));

  const publicUrl = new URL(publicOrigin);
  const app = buildTestApp(migrated, publicUrl, github.baseUrl);
  const cookie = `admin_session=${session.token}`;

  const manifestResponse = await app.request("/api/github-app/manifest", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: publicOrigin, Cookie: cookie },
    body: JSON.stringify({ accountType: "personal" }),
  });

  assert.equal(manifestResponse.status, 200);
  const { actionUrl } = manifestPayloadSchema.parse(await manifestResponse.json());
  const state = new URL(actionUrl).searchParams.get("state");
  assert.ok(state);

  const callbackResponse = await app.request(`/api/github-app/callback?code=migrated-code&state=${encodeURIComponent(state)}`, {
    headers: { Cookie: cookie },
  });

  assert.equal(callbackResponse.status, 303);
  assert.equal(getGitHubAppCredentials(migrated)?.appId, 77001);

  const unsupportedDir = resources.use(mkdtempDisposableSync(join(tmpdir(), "review-lab-badver-"))).path;
  const badVersion = new DatabaseSync(join(unsupportedDir, "server.sqlite"));

  try {
    badVersion.exec("PRAGMA application_id = 0x524C4142; PRAGMA user_version = 4;");
  } finally {
    badVersion.close();
  }

  assert.throws(() => openDatabase(unsupportedDir), /unsupported schema/i);
});

async function startManifest(
  harness: ReturnType<typeof createGitHubAppHarness>,
  cookie: string,
  body: Record<string, string>,
) {
  const response = await harness.post("/api/github-app/manifest", body, cookie);
  assert.equal(response.status, 200);
  const { actionUrl } = manifestPayloadSchema.parse(await response.json());
  const state = new URL(actionUrl).searchParams.get("state");
  assert.ok(state);

  return state;
}

function createGitHubAppHarness(t: TestContext, origin: string, githubApiBaseUrl: string) {
  const resources = new DisposableStack();
  t.after(() => resources.dispose());
  const directory = resources.use(mkdtempDisposableSync(join(tmpdir(), "review-lab-gh-"))).path;
  const publicUrl = new URL(origin);
  let database = openDatabase(directory);
  t.after(() => database.close());

  let app = buildTestApp(database, publicUrl, githubApiBaseUrl);

  function createSession() {
    const session = createAdminSession();
    saveAdminSession(database, session);

    return { token: session.token, cookie: `admin_session=${session.token}` };
  }

  function get(path: string, cookie = "") {
    return app.request(path, { headers: cookie ? { Cookie: cookie } : undefined });
  }

  function post(path: string, body: Record<string, string | undefined>, cookie = "", requestOrigin = origin) {
    return app.request(path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: requestOrigin,
        ...(cookie ? { Cookie: cookie } : {}),
      },
      body: JSON.stringify(body),
    });
  }

  function restart() {
    database.close();
    database = openDatabase(directory);
    app = buildTestApp(database, publicUrl, githubApiBaseUrl);

    return { database, app, get, post };
  }

  return {
    get database() {
      return database;
    },
    get app() {
      return app;
    },
    createSession,
    get,
    post,
    restart,
  };
}

function buildTestApp(database: DatabaseSync, publicUrl: URL, githubApiBaseUrl: string) {
  const app = new Hono();

  const requireAdmin = createMiddleware<{ Variables: { adminToken: string } }>(async (context, next) => {
    const token = getCookie(context, "admin_session");

    if (!token || !hasAdminSession(database, token)) {
      return context.json({ error: "Sign in required." }, 401);
    }

    context.set("adminToken", token);
    await next();
  });

  const requireJson: MiddlewareHandler = async (context, next) => {
    context.header("Cache-Control", "no-store");

    if (context.req.header("Origin") !== publicUrl.origin) {
      return context.json({ error: "Invalid request origin." }, 403);
    }

    const type = context.req.header("Content-Type")?.split(";", 1)[0]?.trim().toLowerCase();

    if (type !== "application/json") {
      return context.json({ error: "Expected application/json." }, 415);
    }

    await next();
  };

  registerGitHubApp(app, database, publicUrl, requireAdmin, requireJson, {
    apiBaseUrl: githubApiBaseUrl,
  });

  app.all("/api/*", context => context.json({ error: "Unknown API operation." }, 404));

  return app;
}

async function startMockGitHub(
  t: TestContext,
  respond: (code: string) => { status: number; body: Record<string, unknown> },
) {
  const receivedCodes: string[] = [];

  const server = createServer((request: IncomingMessage, response: ServerResponse) => {
    const match = request.url?.match(/^\/app-manifests\/([^/]+)\/conversions$/);

    if (request.method !== "POST" || !match?.[1]) {
      response.writeHead(404, { "Content-Type": "application/json", Connection: "close" });
      response.end(JSON.stringify({ message: "Not Found" }));

      return;
    }

    const code = decodeURIComponent(match[1]);
    receivedCodes.push(code);
    const result = respond(code);
    response.writeHead(result.status, { "Content-Type": "application/json", Connection: "close" });
    response.end(JSON.stringify(result.body));
  });

  server.listen(0, "127.0.0.1");
  await once(server, "listening");

  t.after(async () => {
    const closed = once(server, "close");
    server.close();
    server.closeAllConnections();
    await closed;
  });

  const address = server.address();
  assert.ok(address && typeof address !== "string");

  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    receivedCodes,
  };
}

function assertNoSecrets(text: string) {
  assert.equal(text.includes(fakePem), false, "Response must not contain the private key PEM");
  assert.equal(text.includes("TEST-PRIVATE-KEY-MATERIAL"), false, "Response must not contain private key material");
  assert.equal(text.includes(fakeWebhookSecret), false, "Response must not contain the webhook secret");
  assert.equal(text.includes(fakeClientSecret), false, "Response must not contain client_secret");
}
