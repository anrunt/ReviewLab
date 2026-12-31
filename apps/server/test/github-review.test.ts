import { serve } from "@hono/node-server";
import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import type { ServerResponse } from "node:http";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { json } from "node:stream/consumers";
import { test, type TestContext } from "node:test";
import { z } from "zod";
import { createApp } from "../src/app.js";
import { openDatabase } from "../src/database.js";
import { Setup } from "../src/setup.js";
import { dataDirectory } from "./auth.js";
import { first, installation, origin, signedWebhook, startGitHub, type WebhookOptions } from "./github.js";

const ready = { number: 17, base: { repo: first }, state: "open", draft: false, merged: false };

if (process.argv[2] === "serve-review") {
  const directory = z.string().parse(process.argv[3]);
  const api = z.url().parse(process.argv[4]);
  const app = createApp(openDatabase(directory), origin, new Setup(directory), undefined, api);
  const server = serve({ fetch: app.fetch, hostname: "127.0.0.1", port: 0 }, address => process.send?.(address.port));
  process.once("message", () => server.close());
} else {
  test("github-review:opened", async (t) => {
    const scenario = await start(t);
    const delivery = randomUUID();
    const event = opened();
    assert.equal(await scenario.send(event, { delivery }), 204);
    await scenario.stop();

    const job = scenario.job();
    assert.equal(scenario.comments.length, 1, "Expected one queued review comment on octo/one#17");
    const [comment] = scenario.comments;
    assert.ok(comment);
    assert.deepEqual(scenario.requests, ["GET /repos/octo/one/pulls/17", "POST /repos/octo/one/issues/17/comments"]);
    assert.match(comment.body, /queued for review/i);
    assert.ok(comment.body.includes(`<!-- review-lab:job:${job.id} -->`));
    assert.equal(job.comment_id, comment.id);
    assert.equal(job.publication_status, "published");
    assert.equal(job.status, "queued");
    assert.equal(job.delivery_id, delivery);
    assert.equal(job.source, "automatic");
    assert.equal(job.installation_id, 42);
    assert.equal(job.repository_id, 1);
    assert.equal(job.pr_number, 17);
    assert.equal(job.event_head_sha, event.pull_request.head.sha);
    assert.ok(typeof job.accepted_at === "number" && typeof job.ready_at === "number" && job.ready_at >= job.accepted_at);
    t.diagnostic(`octo/one#17: 1 job, 1 comment, marker and comment ID match, ${job.status}/${job.publication_status}`);
  });

  test("github-review:acknowledges-before-verification-and-tracks-publication", async (t) => {
    const pull = hold(t);
    const publication = hold(t);

    const scenario = await start(t, {
      pull: pull.capture,
      comment(response, save) {
        save();
        publication.capture(response);
      },
    });

    assert.equal(await scenario.send(opened()), 204);
    const pending = scenario.job();
    assert.equal(pending.status, "pending_verification");
    assert.equal(pending.ready_at, null);
    assert.equal(pending.publication_status, null);
    assert.equal(scenario.comments.length, 0);
    const get = await pull.received();
    get.end(JSON.stringify(ready));

    const post = await publication.received();
    const sending = scenario.job();
    assert.equal(sending.id, pending.id);
    assert.equal(sending.status, "queued");
    assert.equal(sending.publication_status, "sending");
    assert.equal(sending.comment_id, null);
    post.writeHead(201);
    post.end(JSON.stringify({ id: scenario.comments[0]?.id }));
    await scenario.stop();
    assert.equal(scenario.job().publication_status, "published");
  });

  test("github-review:duplicates-during-verification-and-after-restart", async (t) => {
    const pull = hold(t);
    const scenario = await start(t, { pull: pull.capture });
    const delivery = randomUUID();
    const event = opened();
    assert.equal(await scenario.send(event, { delivery }), 204);
    const get = await pull.received();
    const original = scenario.job();
    assert.equal(await scenario.send(event, { delivery }), 204);
    assert.equal(await scenario.send(event), 204);
    assert.equal(scenario.job().id, original.id);
    get.end(JSON.stringify(ready));
    await scenario.restart();
    assert.equal(scenario.job().publication_status, "published");
    assert.equal(await scenario.send(event, { delivery }), 204);
    assert.equal(await scenario.send(event), 204);
    assert.equal(await scenario.send({ ...event, number: 18 }, { delivery }), 204);
    await scenario.stop();
    assert.equal(scenario.job().id, original.id);
    assert.equal(scenario.comments.length, 1);
    assert.deepEqual(scenario.requests, ["GET /repos/octo/one/pulls/17", "POST /repos/octo/one/issues/17/comments"]);
  });

  test("github-review:another-pull-request-in-the-same-repository", async (t) => {
    const scenario = await start(t);
    const event = opened();
    assert.equal(await scenario.send(event), 204);
    assert.equal(await scenario.send({ ...event, number: 18 }), 204);
    await scenario.stop();
    const jobs = scenario.jobs();
    assert.deepEqual(jobs.map(job => job.pr_number).sort(), [17, 18]);
    assert.equal(scenario.comments.length, 2);

    for (const job of jobs) {
      const comment = scenario.comments.find(item => item.id === job.comment_id);
      assert.equal(comment?.path, `/repos/octo/one/issues/${job.pr_number}/comments`);
      assert.ok(comment?.body.includes(`<!-- review-lab:job:${job.id} -->`));
    }
  });

  test("github-review:invalid-and-ignored-deliveries", async (t) => {
    const scenario = await start(t);
    const event = opened();
    const pr = event.pull_request;
    assert.equal(await scenario.send(event, { secret: "wrong" }), 401);
    assert.equal(await scenario.send(event, { delivery: "" }), 400);
    assert.equal(await scenario.send({ ...event, number: undefined }), 400);
    assert.equal(await scenario.send({ ...event, action: "synchronize" }), 204);
    assert.equal(await scenario.send({ ...event, installation: { id: 99 } }), 204);

    for (const change of [
      { created_at: "2000-01-01T00:00:00Z" },
      { user: { type: "Bot" } },
      { head: { ...pr.head, repo: null } },
      { head: { ...pr.head, repo: { id: 2 } } },
    ]) {
      assert.equal(await scenario.send({ ...event, pull_request: { ...pr, ...change } }), 204);
    }

    assert.equal(await scenario.removeAccess(), 204);
    assert.equal(await scenario.send(event), 204);
    await scenario.stop();
    assert.deepEqual(scenario.jobs(), []);
    assert.deepEqual(scenario.requests, []);
  });

  for (const [name, change, status, reason] of [
    ["draft", { draft: true }, "waiting_for_ready", null],
    ["closed", { state: "closed" }, "skipped", "pr_closed"],
    ["merged", { state: "closed", merged: true }, "skipped", "pr_merged"],
    ["wrong-repository", { base: { repo: { id: 2 } } }, "failed", null],
    ["wrong-number", { number: 18 }, "failed", null],
  ] as const) {
    test(`github-review:${name}`, async (t) => {
      const scenario = await start(t, {
        pull(response) {
          response.end(JSON.stringify({ ...ready, ...change }));
        },
      });

      assert.equal(await scenario.send(opened()), 204);
      await scenario.stop();
      const job = scenario.job();
      assert.equal(job.status, status);
      assert.equal(job.skip_reason, reason);
      assert.equal(job.publication_status, null);
      assert.deepEqual(scenario.requests, ["GET /repos/octo/one/pulls/17"]);
    });
  }

  test("github-review:access-revoked-during-verification", async (t) => {
    const pull = hold(t);
    const scenario = await start(t, { pull: pull.capture });
    assert.equal(await scenario.send(opened()), 204);
    const get = await pull.received();
    assert.equal(await scenario.removeAccess(), 204);
    get.end(JSON.stringify(ready));
    await scenario.stop();
    const job = scenario.job();
    assert.equal(job.status, "skipped");
    assert.equal(job.skip_reason, "access_revoked");
    assert.deepEqual(scenario.requests, ["GET /repos/octo/one/pulls/17"]);
  });

  for (const [code, status] of [[503, "pending_verification"], [403, "failed"]] as const) {
    test(`github-review:verification-http-${code}`, async (t) => {
      const scenario = await start(t, {
        pull(response) {
          response.writeHead(code);
          response.end("{}");
        },
      });

      assert.equal(await scenario.send(opened()), 204);
      await scenario.stop();
      assert.equal(scenario.job().status, status);
      assert.equal(scenario.job().publication_status, null);
      assert.deepEqual(scenario.requests, ["GET /repos/octo/one/pulls/17"]);
    });
  }

  for (const limited of [false, true]) {
    test(`github-review:comment-${limited ? "rate-limited" : "forbidden"}`, async (t) => {
      const scenario = await start(t, {
        comment(response) {
          response.writeHead(403, { "x-ratelimit-remaining": limited ? "0" : "100" });
          response.end("{}");
        },
      });

      assert.equal(await scenario.send(opened()), 204);
      await scenario.stop();
      const job = scenario.job();
      assert.equal(job.status, limited ? "queued" : "failed");
      assert.equal(job.publication_status, limited ? "unconfirmed" : "failed");
      assert.equal(job.comment_id, null);
      assert.deepEqual(scenario.requests, ["GET /repos/octo/one/pulls/17", "POST /repos/octo/one/issues/17/comments"]);
    });
  }

  test("github-review:created-without-valid-comment-id", async (t) => {
    const scenario = await start(t, {
      comment(response, save) {
        save();
        response.writeHead(201);
        response.end(JSON.stringify({ id: 0 }));
      },
    });

    assert.equal(await scenario.send(opened()), 204);
    await scenario.stop();
    assert.equal(scenario.comments.length, 1);
    assert.equal(scenario.job().publication_status, "unconfirmed");
    assert.equal(scenario.job().comment_id, null);
  });

  test("github-review:lost-response-after-comment-creation", async (t) => {
    const scenario = await start(t, {
      comment(response, save) {
        save();
        response.destroy();
      },
    });

    const event = opened();
    assert.equal(await scenario.send(event), 204);
    await scenario.restart();
    assert.equal(await scenario.send(event), 204);
    await scenario.stop();
    const job = scenario.job();
    assert.equal(job.status, "queued");
    assert.equal(job.publication_status, "unconfirmed");
    assert.equal(job.comment_id, null);
    assert.equal(scenario.comments.length, 1);
    assert.ok(scenario.comments[0]?.body.includes(`<!-- review-lab:job:${job.id} -->`));
  });
}

function hold(t: TestContext) {
  let pending: ServerResponse | undefined;

  function capture(response: ServerResponse) {
    pending = response;
  }

  function received() {
    return t.waitFor(() => {
      assert.ok(pending);

      return pending;
    }, { timeout: 5000 });
  }

  return { capture, received };
}

function opened() {
  return {
    action: "opened",
    installation: { id: installation.id },
    repository: { ...first, name: "one", owner: { ...first.owner, login: "octo" } },
    number: 17,
    pull_request: {
      created_at: new Date().toISOString(),
      user: { type: "User" },
      head: { sha: "a".repeat(40), repo: first },
    },
  };
}

type Comment = { id: number; body: string; path: string };

type Responses = {
  pull?: (response: ServerResponse) => void;
  comment?: (response: ServerResponse, save: () => Comment) => void;
};

async function start(t: TestContext, responses: Responses = {}) {
  const requests: string[] = [];
  const comments: Comment[] = [];

  const { github, baseUrl, register } = await startGitHub(t, "User", async (request, response) => {
    const path = request.url ?? "";
    requests.push(`${request.method} ${path}`);
    const pull = /^\/repos\/octo\/one\/pulls\/(\d+)$/.exec(path);

    if (request.method === "GET" && pull) {
      if (responses.pull) {
        responses.pull(response);

        return;
      }

      response.end(JSON.stringify({ ...ready, number: Number(pull[1]) }));
    } else if (request.method === "POST" && /^\/repos\/octo\/one\/issues\/\d+\/comments$/.test(path)) {
      const { body } = z.object({ body: z.string() }).parse(await json(request));

      function save() {
        const comment = { id: 8_261_444_743 + comments.length, body, path };
        comments.push(comment);

        return comment;
      }

      if (responses.comment) {
        responses.comment(response, save);

        return;
      }

      response.writeHead(201);
      response.end(JSON.stringify({ id: save().id }));
    } else {
      response.writeHead(404);
      response.end("{}");
    }
  });

  const directory = dataDirectory();
  const database = openDatabase(directory.path);
  register(database);
  database.close();
  const reader = new DatabaseSync(join(directory.path, "server.sqlite"), { readOnly: true, timeout: 1000 });

  t.after(() => {
    reader.close();
    directory[Symbol.dispose]();
  });

  let app = await launch(t, directory.path, baseUrl);
  const installed = await app.post(signedWebhook(app.url, "installation", { action: "created", installation }));
  assert.equal(installed, 204);

  function send(payload: unknown, options?: WebhookOptions) {
    return app.post(signedWebhook(app.url, "pull_request", payload, options));
  }

  function removeAccess() {
    github.repositories = [];

    return app.post(signedWebhook(app.url, "installation_repositories", {
      action: "removed", installation: { ...installation, updated_at: new Date().toISOString() }, repositories_removed: [first],
    }));
  }

  function jobs() {
    return reader.prepare("SELECT * FROM review_job").all();
  }

  function job() {
    const rows = jobs();
    assert.equal(rows.length, 1);
    const [row] = rows;
    assert.ok(row);

    return row;
  }

  async function restart() {
    await app.stop();
    app = await launch(t, directory.path, baseUrl);
  }

  return { removeAccess, requests, comments, send, job, jobs, restart, stop: () => app.stop() };
}

async function launch(t: TestContext, directory: string, api: string) {
  const child = fork(import.meta.filename, ["serve-review", directory, api], {
    execArgv: ["--import", "tsx"],
    env: { HOME: directory, PATH: process.env.PATH },
    timeout: 30_000,
    killSignal: "SIGKILL",
  });

  const closed = once(child, "exit");
  t.after(async () => {
    child.kill("SIGKILL");
    await closed;
  });

  const [port] = await Promise.race([once(child, "message"), closed.then(() => [null])]);
  assert.ok(typeof port === "number" && port > 0, "Review Lab did not start");
  const url = new URL(`http://127.0.0.1:${port}`);

  async function post(request: Request) {
    const response = await fetch(request, { signal: AbortSignal.timeout(5_000) });

    return response.status;
  }

  async function stop() {
    child.send("stop");
    const [code] = await closed;
    assert.equal(code, 0);
  }

  return { url, post, stop };
}
