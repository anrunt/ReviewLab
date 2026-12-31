import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdirSync, mkdtempDisposableSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { getConversationModelRuntime, getDataDir } from "@review-lab/reviewer/auth";
import type { Hono } from "hono";
import { z } from "zod";
import { createAdminSession, revokeAdminSession, saveAdminSession } from "../src/admin-session.js";
import { openDatabase } from "../src/database.js";
import { createApp } from "../src/app.js";
import { Setup } from "../src/setup.js";

const ORIGIN = "http://localhost:5173";

const TOKEN_ENDPOINT = "https://auth.openai.com/api/accounts/oauth/token";

const REDIRECT_URI = "http://127.0.0.1:1455/auth/callback";

const DIRECT_SCOPE = "openid profile email offline_access resource.invoke chatgpt.tokens.use.direct";

const callbackHost = await selectCallbackHost();

const CALLBACK_URL = `http://${callbackHost}:1455/auth/callback`;

const statusSchema = z.object({
  connected: z.boolean(),
  login: z.discriminatedUnion("status", [
    z.object({ status: z.literal("idle") }),
    z.object({
      status: z.literal("pending"),
      phase: z.enum(["awaiting_browser", "exchanging"]),
      authorizationUrl: z.string().optional(),
    }),
    z.object({ status: z.literal("completed") }),
    z.object({ status: z.literal("cancelled"), message: z.string() }),
    z.object({ status: z.literal("failed"), error: z.string() }),
  ]),
});

const startSchema = z.object({
  status: z.literal("pending"),
  authorizationUrl: z.string(),
});

test("openai:access-control", async (t) => {
  const harness = createOpenAIHarness(t);
  const admin = harness.issueAdminCookie();

  assert.equal((await harness.get("/api/openai/status")).status, 401);
  assert.equal((await harness.get("/api/openai/status", admin + "tampered")).status, 401);
  assert.equal((await harness.post("/api/openai/login/start", {})).status, 401);
  assert.equal((await harness.post("/api/openai/login/start", {}, admin + "tampered")).status, 401);
  assert.equal((await harness.post("/api/openai/login/cancel", {})).status, 401);

  assert.equal((await harness.post("/api/openai/login/start", {}, admin, "https://evil.invalid")).status, 403);
  assert.equal((await harness.post("/api/openai/login/cancel", {}, admin, "https://evil.invalid")).status, 403);

  const wrongType = await harness.app.request("/api/openai/login/start", {
    method: "POST",
    headers: { "Content-Type": "text/plain", Origin: ORIGIN, Cookie: admin },
    body: "{}",
  });

  assert.equal(wrongType.status, 415);

  const invalidBody = await harness.app.request("/api/openai/login/start", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: ORIGIN, Cookie: admin },
    body: "not-json",
  });

  assert.equal(invalidBody.status, 400);

  const dataDir = getDataDir();
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  writeFileSync(
    join(dataDir, "auth.json"),
    JSON.stringify({
      openai: { type: "api_key", key: "sk-test-api-key" },
      "openai-codex": {
        type: "oauth",
        access: "legacy-access",
        refresh: "legacy-refresh",
        expires: Date.now() + 3600_000,
      },
    }),
    { mode: 0o600 },
  );

  const statusResponse = await harness.get("/api/openai/status", admin);
  assert.equal(statusResponse.status, 200);
  assert.equal(statusResponse.headers.get("cache-control"), "no-store");
  assert.deepEqual(statusSchema.parse(await statusResponse.json()), {
    connected: false,
    login: { status: "idle" },
  });
});

test("openai:login-and-restart", async (t) => {
  const harness = createOpenAIHarness(t);
  const admin = harness.issueAdminCookie();
  const tokenCalls: URLSearchParams[] = [];

  harness.mockTokenEndpoint((body) => {
    tokenCalls.push(body);
    const grantType = body.get("grant_type");

    if (grantType === "authorization_code") {
      return Response.json({
        access_token: "access-token-initial",
        refresh_token: "refresh-token-initial",
        id_token: "id-token-initial",
        expires_in: 60,
        scope: DIRECT_SCOPE,
      });
    }

    if (grantType === "refresh_token") {
      assert.equal(body.get("refresh_token"), "refresh-token-initial");
      assert.equal(body.get("client_id"), "issued-client-1");

      return Response.json({
        access_token: "access-token-refreshed",
        refresh_token: "refresh-token-rotated",
        expires_in: 3600,
        scope: DIRECT_SCOPE,
      });
    }

    throw new Error(`Unexpected grant_type: ${grantType}`);
  });

  const initial = await harness.getStatus(admin);
  assert.deepEqual(initial, { connected: false, login: { status: "idle" } });

  const started = await harness.startLogin(admin);
  const authUrl = new URL(started.authorizationUrl);
  assert.equal(authUrl.origin + authUrl.pathname, "https://auth.openai.com/api/accounts/authorize");
  assert.equal(authUrl.searchParams.get("client_id"), "dynamic_agent_client");
  assert.equal(authUrl.searchParams.get("agent_name_hint"), "ReviewLab");
  assert.equal(authUrl.searchParams.get("redirect_uri"), REDIRECT_URI);
  assert.equal(authUrl.searchParams.get("code_challenge_method"), "S256");
  assert.match(authUrl.searchParams.get("ext_agent_host_id") ?? "", /^urn:uuid:[0-9a-f-]{36}$/);

  const expectedState = authUrl.searchParams.get("state");
  assert.ok(expectedState);

  const wrongState = await fetch(`${CALLBACK_URL}?code=bad-code&state=wrong-state&client_id=issued-client-1`);
  assert.equal(wrongState.status, 400);
  assert.equal(tokenCalls.length, 0);

  const pendingStatus = await harness.getStatus(admin);
  assert.equal(pendingStatus.connected, false);
  assert.equal(pendingStatus.login.status, "pending");

  const validCallback = await fetch(
    `${CALLBACK_URL}?code=auth-code-1&state=${encodeURIComponent(expectedState)}&client_id=issued-client-1`,
  );

  assert.equal(validCallback.status, 200);

  const completed = await waitForStatus(
    () => harness.getStatus(admin),
    status => status.login.status === "completed",
  );

  assert.equal(completed.connected, true);
  assert.equal(tokenCalls.length, 1);
  assert.equal(tokenCalls[0]?.get("grant_type"), "authorization_code");
  assert.equal(tokenCalls[0]?.get("code"), "auth-code-1");
  assert.equal(tokenCalls[0]?.get("client_id"), "issued-client-1");
  assert.equal(tokenCalls[0]?.get("redirect_uri"), REDIRECT_URI);
  assert.ok(tokenCalls[0]?.get("code_verifier"));

  const authFilePath = join(getDataDir(), "auth.json");
  assert.equal(statSync(authFilePath).mode & 0o777, 0o600);

  const restarted = harness.restart();
  const afterRestart = await restarted.getStatus(admin);
  assert.deepEqual(afterRestart, { connected: true, login: { status: "idle" } });

  const runtime = await getConversationModelRuntime(AbortSignal.timeout(10_000));
  const resolved = await runtime.getAuth("openai", { signal: AbortSignal.timeout(10_000) });
  assert.equal(resolved?.source, "OAuth");
  assert.equal(resolved?.auth.apiKey, "access-token-refreshed");
  assert.equal(tokenCalls.length, 2);

  const storedAfterRefresh = JSON.parse(readFileSync(authFilePath, "utf8")) as {
    openai: { type: string; access: string; refresh: string; clientId: string };
  };

  assert.equal(storedAfterRefresh.openai.type, "oauth");
  assert.equal(storedAfterRefresh.openai.access, "access-token-refreshed");
  assert.equal(storedAfterRefresh.openai.refresh, "refresh-token-rotated");
  assert.equal(storedAfterRefresh.openai.clientId, "issued-client-1");
});

test("openai:reconnect", async (t) => {
  const harness = createOpenAIHarness(t);
  const admin = harness.issueAdminCookie();
  let exchangeCount = 0;

  harness.mockTokenEndpoint(() => {
    exchangeCount++;

    return Response.json({
      access_token: `access-token-${exchangeCount}`,
      refresh_token: `refresh-token-${exchangeCount}`,
      id_token: `id-token-${exchangeCount}`,
      expires_in: 3600,
      scope: DIRECT_SCOPE,
    });
  });

  const firstStart = await harness.startLogin(admin);
  const firstAuthUrl = new URL(firstStart.authorizationUrl);
  const firstHostId = firstAuthUrl.searchParams.get("ext_agent_host_id");
  const firstState = firstAuthUrl.searchParams.get("state") ?? "";

  const firstCallback = await fetch(
    `${CALLBACK_URL}?code=code-1&state=${encodeURIComponent(firstState)}&client_id=client-1`,
  );

  assert.equal(firstCallback.status, 200);
  await waitForStatus(() => harness.getStatus(admin), status => status.login.status === "completed");

  const cancelledReconnect = await harness.startLogin(admin);
  assert.equal(new URL(cancelledReconnect.authorizationUrl).searchParams.get("ext_agent_host_id"), firstHostId);
  assert.equal((await harness.post("/api/openai/login/cancel", {}, admin)).status, 204);

  const afterCancel = await harness.getStatus(admin);
  assert.equal(afterCancel.connected, true);
  assert.equal(afterCancel.login.status, "cancelled");

  const authFilePath = join(getDataDir(), "auth.json");
  const unchanged = JSON.parse(readFileSync(authFilePath, "utf8")) as { openai: { access: string } };
  assert.equal(unchanged.openai.access, "access-token-1");

  const secondStart = await harness.startLogin(admin);
  const secondAuthUrl = new URL(secondStart.authorizationUrl);
  assert.equal(secondAuthUrl.searchParams.get("ext_agent_host_id"), firstHostId);
  const secondState = secondAuthUrl.searchParams.get("state") ?? "";

  const secondCallback = await fetch(
    `${CALLBACK_URL}?code=code-2&state=${encodeURIComponent(secondState)}&client_id=client-2`,
  );

  assert.equal(secondCallback.status, 200);

  const reconnected = await waitForStatus(
    () => harness.getStatus(admin),
    status => status.login.status === "completed",
  );

  assert.equal(reconnected.connected, true);

  const replaced = JSON.parse(readFileSync(authFilePath, "utf8")) as {
    openai: { access: string; refresh: string; clientId: string };
  };

  assert.equal(replaced.openai.access, "access-token-2");
  assert.equal(replaced.openai.refresh, "refresh-token-2");
  assert.equal(replaced.openai.clientId, "client-2");
});

test("openai:failure-cancel-and-no-leaks", async (t) => {
  const harness = createOpenAIHarness(t);
  const admin = harness.issueAdminCookie();
  const secretTokenLeak = "sk-secret-provider-body-value";
  const secretRedirectLeak = "http://127.0.0.1:1455/auth/callback?code=secret-code&state=secret-state";

  harness.mockTokenEndpoint(() =>
    new Response(`error details ${secretTokenLeak} ${secretRedirectLeak}`, { status: 500 }),
  );

  await harness.startLogin(admin);
  assert.equal((await harness.post("/api/openai/login/cancel", {}, admin)).status, 204);
  const cancelled = await harness.getStatus(admin);
  assert.equal(cancelled.connected, false);
  assert.equal(cancelled.login.status, "cancelled");

  const deniedStart = await harness.startLogin(admin);
  const deniedState = new URL(deniedStart.authorizationUrl).searchParams.get("state") ?? "";

  const deniedResponse = await fetch(
    `${CALLBACK_URL}?error=access_denied_raw_marker&state=${encodeURIComponent(deniedState)}`,
  );

  assert.equal(deniedResponse.status, 400);
  assert.doesNotMatch(await deniedResponse.text(), /access_denied_raw_marker/);

  const afterDenial = await waitForStatus(() => harness.getStatus(admin), status => status.login.status === "failed");
  assert.equal(afterDenial.connected, false);
  assert.equal(afterDenial.login.status, "failed");
  assert.ok(!afterDenial.login.error.includes("access_denied_raw_marker"));
  assert.ok(!afterDenial.login.error.includes(deniedState));

  const failedExchangeStart = await harness.startLogin(admin);
  const failedState = new URL(failedExchangeStart.authorizationUrl).searchParams.get("state") ?? "";

  const callbackForFailure = await fetch(
    `${CALLBACK_URL}?code=code-fail&state=${encodeURIComponent(failedState)}&client_id=client-fail`,
  );

  assert.equal(callbackForFailure.status, 200);
  const callbackPage = await callbackForFailure.text();
  assert.doesNotMatch(callbackPage, /authentication (completed|successful)/i);
  assert.match(callbackPage, /return to .*check/i);

  const afterExchangeFailure = await waitForStatus(
    () => harness.getStatus(admin),
    status => status.login.status === "failed",
  );

  assert.equal(afterExchangeFailure.connected, false);
  assert.equal(afterExchangeFailure.login.status, "failed");
  assert.ok(!afterExchangeFailure.login.error.includes(secretTokenLeak));
  assert.ok(!afterExchangeFailure.login.error.includes(secretRedirectLeak));
  assert.ok(!afterExchangeFailure.login.error.includes("code-fail"));
  assert.ok(!afterExchangeFailure.login.error.includes(failedState));

  const blocker = createServer();
  blocker.listen(1455, callbackHost);
  await once(blocker, "listening");

  try {
    const busyResponse = await harness.post("/api/openai/login/start", {}, admin);
    assert.equal(busyResponse.status, 409);
    const busyPayload = z.object({ error: z.string() }).parse(await busyResponse.json());
    assert.match(busyPayload.error, /127\.0\.0\.1:1455/);
    assert.equal((await harness.getStatus(admin)).connected, false);
  } finally {
    blocker.close();
    await once(blocker, "close");
  }

  await harness.startLogin(admin);
  assert.equal((await harness.post("/api/openai/login/cancel", {}, admin)).status, 204);
});

test("openai:ignore-unrelated-denial", async t => {
  const harness = createOpenAIHarness(t);
  const admin = harness.issueAdminCookie();
  await harness.startLogin(admin);

  const unrelated = await fetch(`${CALLBACK_URL}?error=stale_denial&state=other-login`);
  assert.equal(unrelated.status, 400);
  assert.doesNotMatch(await unrelated.text(), /stale_denial/);
  assert.equal((await harness.getStatus(admin)).login.status, "pending");
  assert.equal((await harness.post("/api/openai/login/cancel", {}, admin)).status, 204);
});

test("openai:timeout", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const harness = createOpenAIHarness(t);
  const admin = harness.issueAdminCookie();

  await harness.startLogin(admin);
  assert.equal((await harness.getStatus(admin)).login.status, "pending");

  t.mock.timers.tick(5 * 60_000);

  const timedOut = await waitForStatus(() => harness.getStatus(admin), status => status.login.status === "failed");
  assert.equal(timedOut.connected, false);
  assert.equal(timedOut.login.status, "failed");
  assert.match(timedOut.login.error, /timed out/i);

  const retry = await harness.startLogin(admin);
  assert.ok(retry.authorizationUrl.startsWith("https://"));
  assert.equal((await harness.post("/api/openai/login/cancel", {}, admin)).status, 204);
});

test("openai:session-binding-and-logout", async (t) => {
  const harness = createOpenAIHarness(t);
  const sessionOne = harness.issueAdminSession();
  const sessionTwo = harness.issueAdminSession();
  let tokenRequests = 0;

  harness.mockTokenEndpoint(() => {
    tokenRequests++;

    return Response.json({
      access_token: "access-token-session-three",
      refresh_token: "refresh-token-session-three",
      id_token: "id-token-session-three",
      expires_in: 3600,
      scope: DIRECT_SCOPE,
    });
  });

  const startedByOne = await harness.startLogin(sessionOne.cookie);
  const stateOne = new URL(startedByOne.authorizationUrl).searchParams.get("state") ?? "";

  const statusForTwo = await harness.getStatus(sessionTwo.cookie);
  assert.deepEqual(statusForTwo, { connected: false, login: { status: "idle" } });

  assert.equal((await harness.post("/api/openai/login/start", {}, sessionTwo.cookie)).status, 409);
  assert.equal((await harness.post("/api/openai/login/cancel", {}, sessionTwo.cookie)).status, 403);

  revokeAdminSession(harness.database, sessionOne.token);
  assert.equal((await harness.get("/api/openai/status", sessionOne.cookie)).status, 401);

  const staleCallback = await fetch(
    `${CALLBACK_URL}?code=stale-code&state=${encodeURIComponent(stateOne)}&client_id=stale-client`,
  );

  assert.equal(staleCallback.status, 200);

  await waitForPortFree(1455);
  assert.equal(tokenRequests, 0);
  assert.deepEqual(await harness.getStatus(sessionTwo.cookie), {
    connected: false,
    login: { status: "idle" },
  });

  await harness.startLogin(sessionTwo.cookie);
  assert.equal((await harness.post("/api/logout", {}, sessionTwo.cookie)).status, 204);
  assert.equal(await canBindPort(callbackHost, 1455), true);

  const sessionThree = harness.issueAdminSession();
  assert.deepEqual(await harness.getStatus(sessionThree.cookie), {
    connected: false,
    login: { status: "idle" },
  });

  const startedByThree = await harness.startLogin(sessionThree.cookie);
  const stateThree = new URL(startedByThree.authorizationUrl).searchParams.get("state") ?? "";

  const callbackThree = await fetch(
    `${CALLBACK_URL}?code=valid-code-3&state=${encodeURIComponent(stateThree)}&client_id=client-3`,
  );

  assert.equal(callbackThree.status, 200);

  const completed = await waitForStatus(
    () => harness.getStatus(sessionThree.cookie),
    status => status.login.status === "completed",
  );

  assert.equal(completed.connected, true);
  assert.equal(tokenRequests, 1);
});

test("openai:logout-during-exchange", async t => {
  const harness = createOpenAIHarness(t);
  const admin = harness.issueAdminCookie();
  const nextAdmin = harness.issueAdminCookie();
  let completeExchange: (() => void) | undefined;

  harness.mockTokenEndpoint(() => new Promise<Response>(resolve => {
    completeExchange = () => resolve(Response.json({
      access_token: "late-access-token",
      refresh_token: "late-refresh-token",
      id_token: "late-id-token",
      expires_in: 3600,
      scope: DIRECT_SCOPE,
    }));
  }));

  const { authorizationUrl } = await harness.startLogin(admin);
  const state = new URL(authorizationUrl).searchParams.get("state");
  assert.ok(state);

  const callback = await fetch(`${CALLBACK_URL}?code=late&state=${encodeURIComponent(state)}&client_id=client`);
  assert.equal(callback.status, 200);
  assert.ok(completeExchange);
  assert.equal((await harness.post("/api/logout", {}, admin)).status, 204);
  completeExchange();

  await waitForPortFree(1455);
  assert.deepEqual(await harness.getStatus(nextAdmin), { connected: false, login: { status: "idle" } });
});

test("openai:manual-complete", async t => {
  const harness = createOpenAIHarness(t);
  const admin = harness.issueAdminCookie();
  const tokenCalls: URLSearchParams[] = [];

  harness.mockTokenEndpoint(body => {
    tokenCalls.push(body);

    return Response.json({
      access_token: "manual-access-token",
      refresh_token: "manual-refresh-token",
      id_token: "manual-id-token",
      expires_in: 3600,
      scope: DIRECT_SCOPE,
    });
  });

  assert.equal((await harness.post("/api/openai/login/complete", { callbackUrl: REDIRECT_URI }, admin)).status, 409);

  const { authorizationUrl } = await harness.startLogin(admin);
  const expectedState = new URL(authorizationUrl).searchParams.get("state");
  assert.ok(expectedState);

  const badUrls = [
    "not-a-url",
    `https://evil.invalid/auth/callback?code=leaked-code&state=${encodeURIComponent(expectedState)}&client_id=client-1`,
    `${REDIRECT_URI}?code=leaked-code&state=wrong-secret-state&client_id=client-1`,
    `${REDIRECT_URI}?state=${encodeURIComponent(expectedState)}&client_id=client-1`,
    `${REDIRECT_URI}?code=leaked-code&state=${encodeURIComponent(expectedState)}`,
  ];

  for (const badUrl of badUrls) {
    const rejected = await harness.post("/api/openai/login/complete", { callbackUrl: badUrl }, admin);
    assert.equal(rejected.status, 400);
    const error = z.object({ error: z.string() }).parse(await rejected.json()).error;
    assert.ok(!error.includes("leaked-code"));
    assert.ok(!error.includes("wrong-secret-state"));
    assert.ok(!error.includes(expectedState));
  }

  assert.equal(tokenCalls.length, 0);
  assert.equal((await harness.getStatus(admin)).login.status, "pending");

  const validUrl = `${REDIRECT_URI}?code=manual-code-1&state=${encodeURIComponent(expectedState)}&client_id=manual-client-1`;
  const completedPost = await harness.post("/api/openai/login/complete", { callbackUrl: validUrl }, admin);
  assert.equal(completedPost.status, 204);

  const completed = await waitForStatus(
    () => harness.getStatus(admin),
    status => status.login.status === "completed",
  );

  assert.equal(completed.connected, true);
  assert.equal(tokenCalls.length, 1);
  assert.equal(tokenCalls[0]?.get("code"), "manual-code-1");
  assert.equal(tokenCalls[0]?.get("client_id"), "manual-client-1");
  assert.equal(statSync(join(getDataDir(), "auth.json")).mode & 0o777, 0o600);
  await waitForPortFree(1455);
});

test("openai:manual-access-and-denial", async t => {
  const harness = createOpenAIHarness(t);
  const sessionOne = harness.issueAdminSession();
  const sessionTwo = harness.issueAdminSession();

  assert.equal((await harness.post("/api/openai/login/complete", { callbackUrl: REDIRECT_URI })).status, 401);
  assert.equal(
    (await harness.post("/api/openai/login/complete", { callbackUrl: REDIRECT_URI }, sessionOne.cookie, "https://evil.invalid")).status,
    403,
  );

  const wrongType = await harness.app.request("/api/openai/login/complete", {
    method: "POST",
    headers: { "Content-Type": "text/plain", Origin: ORIGIN, Cookie: sessionOne.cookie },
    body: JSON.stringify({ callbackUrl: REDIRECT_URI }),
  });

  assert.equal(wrongType.status, 415);

  const { authorizationUrl } = await harness.startLogin(sessionOne.cookie);
  const expectedState = new URL(authorizationUrl).searchParams.get("state");
  assert.ok(expectedState);

  const validLikeUrl = `${REDIRECT_URI}?code=code-1&state=${encodeURIComponent(expectedState)}&client_id=client-1`;
  assert.equal((await harness.post("/api/openai/login/complete", { callbackUrl: validLikeUrl }, sessionTwo.cookie)).status, 403);

  const deniedUrl = `${REDIRECT_URI}?error=manual_raw_error_marker&state=${encodeURIComponent(expectedState)}`;
  assert.equal((await harness.post("/api/openai/login/complete", { callbackUrl: deniedUrl }, sessionOne.cookie)).status, 204);

  const failed = await waitForStatus(
    () => harness.getStatus(sessionOne.cookie),
    status => status.login.status === "failed",
  );

  assert.equal(failed.connected, false);
  assert.equal(failed.login.status, "failed");
  assert.ok(!failed.login.error.includes("manual_raw_error_marker"));
  assert.ok(!failed.login.error.includes(expectedState));
  await waitForPortFree(1455);
});

function createOpenAIHarness(t: TestContext) {
  const resources = new DisposableStack();
  const mockTokenEndpoint = restrictOpenAIFetch(t, resources);
  const directory = resources.use(mkdtempDisposableSync(join(tmpdir(), "review-lab-openai-"))).path;
  const previousHome = process.env.HOME;

  delete process.env.DATA_DIR;
  process.env.HOME = directory;
  assert.equal(homedir(), directory);

  const database = resources.use(openDatabase(directory));
  const publicUrl = new URL(ORIGIN);
  let activeCookies: string[] = [];

  function buildApp(targetDatabase: typeof database) {
    return createApp(targetDatabase, publicUrl, new Setup(directory));
  }

  let app = buildApp(database);

  t.after(async () => {
    for (const cookie of activeCookies) {
      try {
        await app.request("/api/openai/login/cancel", {
          method: "POST",
          headers: { "Content-Type": "application/json", Origin: ORIGIN, Cookie: cookie },
          body: "{}",
        });
      } catch {
        continue;
      }
    }

    activeCookies = [];

    if (previousHome === undefined) {
      delete process.env.HOME;
    } else {
      process.env.HOME = previousHome;
    }

    resources.dispose();
  });

  function issueAdminSession() {
    const session = createAdminSession();
    saveAdminSession(database, session);
    const cookie = `admin_session=${session.token}`;
    activeCookies.push(cookie);

    return { token: session.token, cookie };
  }

  function issueAdminCookie() {
    return issueAdminSession().cookie;
  }

  function createClient(targetApp: Hono) {
    function get(path: string, cookie = "") {
      return targetApp.request(path, { headers: cookie ? { Cookie: cookie } : undefined });
    }

    function post(path: string, body: Record<string, string>, cookie = "", source = ORIGIN) {
      return targetApp.request(path, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: source, Cookie: cookie },
        body: JSON.stringify(body),
      });
    }

    async function getStatus(cookie: string) {
      const response = await get("/api/openai/status", cookie);
      assert.equal(response.status, 200);

      return statusSchema.parse(await response.json());
    }

    async function startLogin(cookie: string) {
      const response = await post("/api/openai/login/start", {}, cookie);
      assert.equal(response.status, 200);

      return startSchema.parse(await response.json());
    }

    return { app: targetApp, get, post, getStatus, startLogin };
  }

  function restart() {
    const reopened = resources.use(openDatabase(directory));
    app = buildApp(reopened);

    return createClient(app);
  }

  return {
    ...createClient(app),
    database,
    issueAdminSession,
    issueAdminCookie,
    mockTokenEndpoint,
    restart,
  };
}

type TokenHandler = (body: URLSearchParams) => Response | Promise<Response>;

function restrictOpenAIFetch(t: TestContext, resources: DisposableStack) {
  const realFetch = globalThis.fetch;
  let handleToken: TokenHandler | undefined;
  let blocked = 0;

  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const request = new Request(input, init);
    const url = new URL(request.url);

    if (request.method === "GET" && url.origin + url.pathname === CALLBACK_URL) {
      return realFetch(request, { redirect: "error" });
    }

    if (request.method === "POST" && request.url === TOKEN_ENDPOINT && handleToken) {
      request.signal.throwIfAborted();

      return handleToken(new URLSearchParams(await request.text()));
    }

    blocked++;
    throw new Error("Unexpected HTTP request in OpenAI test");
  });

  resources.defer(() => assert.equal(blocked, 0, "Unexpected HTTP requests in OpenAI test"));

  return (handler: TokenHandler) => {
    handleToken = handler;
  };
}

async function waitForStatus<T>(read: () => Promise<T>, predicate: (value: T) => boolean): Promise<T> {
  const deadline = Date.now() + 5_000;

  while (Date.now() < deadline) {
    const value = await read();

    if (predicate(value)) {
      return value;
    }

    await new Promise<void>(resolve => setImmediate(resolve));
  }

  assert.fail("OpenAI status did not reach the expected state within five seconds.");
}

async function selectCallbackHost(): Promise<string> {
  delete process.env.PI_OAUTH_CALLBACK_HOST;

  for (let octet = 1; octet <= 20; octet++) {
    const host = `127.0.0.${octet}`;

    if (await canBindPort(host, 1455)) {
      if (host !== "127.0.0.1") {
        process.env.PI_OAUTH_CALLBACK_HOST = host;
      }

      return host;
    }
  }

  return "127.0.0.1";
}

function canBindPort(host: string, port: number): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    const server = createServer();
    server.once("error", () => resolve(false));
    server.listen(port, host, () => {
      server.close(() => resolve(true));
    });
  });
}

async function waitForPortFree(port: number) {
  const deadline = Date.now() + 5_000;

  while (Date.now() < deadline) {
    if (await canBindPort(callbackHost, port)) {
      return;
    }

    await new Promise<void>(resolve => setImmediate(resolve));
  }

  assert.fail(`Port ${port} was not released in time`);
}
