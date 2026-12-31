import assert from "node:assert/strict";
import { createHmac, generateKeyPairSync, type KeyObject, randomUUID, verify } from "node:crypto";
import { once } from "node:events";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { DatabaseSync } from "node:sqlite";
import type { TestContext } from "node:test";
import { saveGitHubApp } from "../src/database.js";

export type WebhookOptions = { secret?: string; delivery?: string };

type ReviewHandler = (request: IncomingMessage, response: ServerResponse) => Promise<void>;

let appKeys: { privateKey: KeyObject; publicKey: KeyObject } | undefined;

const webhookSecret = "test-webhook-secret";

export const origin = new URL("https://review.example.com");

export const installation = {
  id: 42, app_id: 7, target_id: 123, target_type: "User", account: { id: 123 }, suspended_at: null as string | null,
};

export const first = { id: 1, full_name: "octo/one", owner: { id: 123 } };

export const second = { id: 2, full_name: "octo/two", owner: { id: 123 } };

export async function startGitHub(t: TestContext, ownerType: "Organization" | "User", review?: ReviewHandler) {
  appKeys ??= generateKeyPairSync("rsa", { modulusLength: 2048 });
  const { publicKey } = appKeys;
  const privateKey = appKeys.privateKey.export({ type: "pkcs1", format: "pem" }).toString();

  const current = { ...installation, target_type: ownerType };
  const errors: unknown[] = [];

  const github = {
    installation: current, installations: [current], repositories: [first], failNextPage: false,
  };

  const api = createServer((request, response) => {
    response.setHeader("Content-Type", "application/json");
    const path = request.url;
    const authorization = request.headers.authorization;

    if (path?.startsWith("/app/") ? !validAppToken(authorization) : authorization !== "token test-token") {
      response.writeHead(401);
      response.end("{}");

      return;
    }

    if (path === "/app/installations" && request.method === "GET") {
      response.end(JSON.stringify(github.installations));
    } else if (path === "/app/installations/42/access_tokens" && request.method === "POST") {
      response.writeHead(201);
      response.end(JSON.stringify({ token: "test-token", expires_at: new Date(Date.now() + 3600000).toISOString() }));
    } else if (path?.startsWith("/installation/repositories?") && request.method === "GET") {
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
    } else if (review) {
      review(request, response).catch(error => {
        errors.push(error);
        response.destroy();
      });
    } else {
      response.writeHead(404);
      response.end("{}");
    }
  });

  api.listen(0, "127.0.0.1");
  await once(api, "listening");
  t.after(async () => {
    api.closeAllConnections();
    await api[Symbol.asyncDispose]();
    assert.deepEqual(errors, []);
  });
  const address = api.address();
  assert.ok(address && typeof address !== "string");
  const baseUrl = `http://127.0.0.1:${address.port}`;

  function register(database: DatabaseSync) {
    saveGitHubApp(database, {
      ownerType, ownerId: 123, ownerLogin: "octo", appId: 7, name: "Review Lab", slug: "review-lab",
      webhookUrl: `${origin.origin}/api/github/webhook`, webhookSecret, privateKey,
    });
  }

  function validAppToken(authorization?: string) {
    const match = /^bearer ([^.]+)\.([^.]+)\.([^.]+)$/i.exec(authorization ?? "");

    if (!match) {
      return false;
    }

    const [, header, payload, signature] = match;

    if (!header || !payload || !signature || !verify("RSA-SHA256", Buffer.from(header + "." + payload), publicKey, Buffer.from(signature, "base64url"))) {
      return false;
    }

    return Number(JSON.parse(Buffer.from(payload, "base64url").toString()).iss) === installation.app_id;
  }

  return { github, baseUrl, register };
}

export function signedWebhook(base: URL, event: string, payload: unknown, options: WebhookOptions = {}) {
  const { secret = webhookSecret, delivery = randomUUID() } = options;
  const body = JSON.stringify(payload);

  return new Request(new URL("/api/github/webhook", base), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-GitHub-Delivery": delivery,
      "X-GitHub-Event": event,
      "X-Hub-Signature-256": `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`,
    },
    body,
  });
}
