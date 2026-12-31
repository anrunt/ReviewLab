import assert from "node:assert/strict";
import { mkdir, mkdtempDisposable, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { fauxAssistantMessage, fauxToolCall } from "@earendil-works/pi-ai/providers/faux";
import { getGlobalDispatcher, MockAgent, setGlobalDispatcher } from "undici";
import { getAuthStatus, getDataDir } from "../src/auth.js";
import { generateReviewId, runReview } from "../src/index.js";
import { startReviewGitHub } from "./github.js";
import { saveTestOAuth, useTestModel } from "./openai.js";

test("review-auth:missing", async t => {
  const scenario = await setup(t);

  await scenario.expectLoginRequired();
  scenario.expectNoRefresh();
});

test("review-auth:saved-api-key", async t => {
  const scenario = await setup(t);
  const credentials = { openai: { type: "api_key", key: "synthetic-key" } };

  await mkdir(getDataDir(), { recursive: true, mode: 0o700 });
  await writeFile(join(getDataDir(), "auth.json"), JSON.stringify(credentials), { mode: 0o600 });
  const saved = await getAuthStatus();

  assert.ok(saved.some(entry => entry.providerId === "openai" && entry.credentialType === "api_key"));
  await scenario.expectLoginRequired();
  scenario.expectNoRefresh();
});

test("review-auth:environment-api-key", async t => {
  const scenario = await setup(t);
  process.env.OPENAI_API_KEY = "synthetic-key";

  await scenario.expectLoginRequired();
  scenario.expectNoRefresh();
});

test("review-auth:valid-oauth", async t => {
  const scenario = await setup(t);
  await saveTestOAuth(scenario.home);
  process.env.OPENAI_API_KEY = "synthetic-key";

  await scenario.expectReport("test-access");
  scenario.expectNoRefresh();
});

test("review-auth:logout-during-analysis", async t => {
  const scenario = await setup(t);
  const path = await saveTestOAuth(scenario.home);
  process.env.OPENAI_API_KEY = "synthetic-key";
  let observedToken: string | undefined;

  scenario.model.setResponses([async (_, stream) => {
    await rm(path);
    observedToken = stream?.apiKey;

    const read = fauxToolCall("read_repo_snapshot_file", { filePath: "greeting.txt" });

    return fauxAssistantMessage(read, { stopReason: "toolUse" });
  }]);

  const result = await runReview(scenario.options);

  assert.equal(observedToken, "test-access");
  assert.equal(scenario.model.state.callCount, 1);
  assert.equal(result.status, "failed");
  assert.equal(result.error.code, "MODEL_ERROR");
  scenario.expectNoRefresh();
});

test("review-auth:refresh", async t => {
  const scenario = await setup(t);
  const path = await saveTestOAuth(scenario.home, Date.now() - 1);
  process.env.OPENAI_API_KEY = "synthetic-key";

  scenario.token.reply(200, {
    access_token: "renewed-access", refresh_token: "rotated-refresh",
    expires_in: 3600, scope: "chatgpt.tokens.use.direct",
  });
  await scenario.expectReport("renewed-access");
  scenario.expectSingleRefresh();

  const saved = JSON.parse(await readFile(path, "utf8"));

  assert.equal(saved.openai.access, "renewed-access");
  assert.equal(saved.openai.refresh, "rotated-refresh");
  assert.ok(saved.openai.expires > Date.now());
});

test("review-auth:refresh-denied", async t => {
  const scenario = await setup(t);
  await saveTestOAuth(scenario.home, Date.now() - 1);
  process.env.OPENAI_API_KEY = "synthetic-key";
  scenario.token.reply(401, { error: "invalid_grant" });

  await scenario.expectLoginRequired();
  scenario.expectSingleRefresh();
});

async function setup(t: TestContext) {
  const resources = new AsyncDisposableStack();
  t.after(() => resources.disposeAsync());
  const home = resources.use(await mkdtempDisposable(join(tmpdir(), "review-auth-"))).path;

  for (const name of ["HOME", "DATA_DIR", "OPENAI_API_KEY"]) {
    const previous = process.env[name];

    resources.defer(() => {
      if (previous === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = previous;
      }
    });
  }

  process.env.HOME = home;
  delete process.env.DATA_DIR;
  delete process.env.OPENAI_API_KEY;
  assert.equal(getDataDir(), join(home, ".local", "share", "reviewLab"));

  const github = resources.use(await startReviewGitHub(home));
  const local = getGlobalDispatcher();
  const agent = new MockAgent({ enableCallHistory: true });
  const githubUrl = new URL(github.options.githubApiBaseUrl);
  agent.disableNetConnect();
  agent.enableNetConnect(githubUrl.host);
  setGlobalDispatcher(agent);

  resources.defer(async () => {
    setGlobalDispatcher(local);
    await agent.close();
  });

  const token = agent.get("https://auth.openai.com").intercept({ method: "POST", path: "/api/accounts/oauth/token" });
  const model = useTestModel(t.mock);

  const options = {
    ...github.options, reviewId: generateReviewId(), signal: AbortSignal.timeout(15_000),
    owner: "owner", repo: "example", prNumber: 1, systemPrompt: "Submit a report.",
  };

  async function expectLoginRequired() {
    const result = await runReview(options);

    assert.equal(result.status, "failed");
    assert.equal(result.error.code, "OPENAI_LOGIN_REQUIRED");
    assert.equal(model.state.callCount, 0);
    assert.deepEqual(github.archiveRefs, []);
  }

  async function expectReport(accessToken: string) {
    const report = { summary: "Review complete.", findings: [], limitations: "" };

    let observedToken: string | undefined;

    model.setResponses([(_, stream) => {
      observedToken = stream?.apiKey;

      return fauxAssistantMessage(fauxToolCall("submit_review_report", report), { stopReason: "toolUse" });
    }]);

    const result = await runReview(options);

    assert.equal(observedToken, accessToken);
    assert.equal(result.status, "completed");
    assert.deepEqual(result.report, report);
    assert.equal(model.state.callCount, 1);
  }

  function externalCalls() {
    const history = agent.getCallHistory();
    assert.ok(history);

    return history.calls().filter(call => call.origin !== githubUrl.origin);
  }

  function expectNoRefresh() {
    assert.equal(externalCalls().length, 0);
  }

  function expectSingleRefresh() {
    agent.assertNoPendingInterceptors();
    const calls = externalCalls();
    assert.equal(calls.length, 1);
    const form = new URLSearchParams(calls[0]?.body ?? "");

    assert.equal(form.get("grant_type"), "refresh_token");
    assert.equal(form.get("refresh_token"), "test-refresh");
    assert.equal(form.get("client_id"), "test-client");
  }

  return { home, token, model, options, expectLoginRequired, expectReport, expectNoRefresh, expectSingleRefresh };
}
