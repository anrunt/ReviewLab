import type { DatabaseSync } from "node:sqlite";
import { getAuthStatus, getInstallationId, getModelRuntime } from "@review-lab/reviewer/auth";
import type { Hono, MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { hasAdminSession, sessionExpiresAt } from "./admin-session.js";

const loginTimeout = 5 * 60_000;

const loginError = "OpenAI sign-in failed. Check your connection and try again.";

const busyPort = "The callback port 127.0.0.1:1455 is busy. Close other sign-in sessions and try again.";

type LoginView =
  | { status: "pending"; phase: "awaiting_browser" | "exchanging"; authorizationUrl?: string }
  | { status: "completed" }
  | { status: "cancelled"; message: string }
  | { status: "failed"; error: string };

interface LoginAttempt {
  owner: string;
  controller: AbortController;
  view: LoginView;
  finished: Promise<void>;
}

export function registerOpenAI(
  app: Hono,
  database: DatabaseSync,
  requireAdmin: MiddlewareHandler<{ Variables: { adminToken: string } }>,
  requireJson: MiddlewareHandler,
) {
  let attempt: LoginAttempt | undefined;

  app.get("/api/openai/status", requireAdmin, async context => {
    context.header("Cache-Control", "no-store");
    await discardExpiredLogin();

    try {
      const credentials = await getAuthStatus();
      const connected = credentials.some(entry => entry.providerId === "openai" && entry.credentialType === "oauth");
      const login = attempt?.owner === context.var.adminToken ? attempt.view : { status: "idle" };

      return context.json({ connected, login });
    } catch {
      return context.json({ error: "Could not read OpenAI credentials. Check the data directory permissions." }, 500);
    }
  });

  const limitBody = bodyLimit({ maxSize: 1024, onError: c => c.json({ error: "Request too large." }, 413) });

  const checkBody: MiddlewareHandler = async (context, next) => {
    const body = await context.req.json().catch(() => null);

    if (!z.object({}).safeParse(body).success) {
      return context.json({ error: "Expected a JSON object." }, 400);
    }

    await next();
  };

  app.post("/api/openai/login/start", requireJson, requireAdmin, limitBody, checkBody, async context => {
    await discardExpiredLogin();

    if (attempt?.view.status === "pending") {
      return context.json({ error: "An OpenAI sign-in is already in progress." }, 409);
    }

    const owner = context.var.adminToken;
    const remaining = sessionExpiresAt(database, owner) - Date.now();

    if (remaining <= 0) {
      return context.json({ error: "Sign in required." }, 401);
    }

    const login: LoginAttempt = {
      owner,
      controller: new AbortController(),
      view: { status: "pending", phase: "awaiting_browser" },
      finished: Promise.resolve(),
    };

    attempt = login;

    const authorizationUrl = await new Promise<string | undefined>(resolve => {
      login.finished = runLogin(database, login, Math.min(remaining, loginTimeout), resolve)
        .finally(() => resolve(undefined));
    });

    if (!authorizationUrl) {
      const error = login.view.status === "failed" ? login.view.error : loginError;

      return context.json({ error }, error === busyPort ? 409 : 500);
    }

    return context.json({ status: "pending", authorizationUrl });
  });

  app.post("/api/openai/login/cancel", requireJson, requireAdmin, limitBody, checkBody, async context => {
    await discardExpiredLogin();

    if (attempt?.view.status === "pending") {
      if (attempt.owner !== context.var.adminToken) {
        return context.json({ error: "This OpenAI sign-in belongs to another session." }, 403);
      }

      attempt.controller.abort();
      await attempt.finished;
    }

    return context.body(null, 204);
  });

  return discardLogin;

  async function discardExpiredLogin() {
    if (attempt && !hasAdminSession(database, attempt.owner)) {
      await discardLogin(attempt.owner);
    }
  }

  async function discardLogin(token: string) {
    const current = attempt;

    if (current?.owner === token) {
      current.controller.abort();
      await current.finished;

      if (attempt === current) {
        attempt = undefined;
      }
    }
  }
}

async function runLogin(database: DatabaseSync, login: LoginAttempt, timeout: number, ready: (url: string) => void) {
  const { controller } = login;
  const timer = setTimeout(() => controller.abort("timeout"), timeout).unref();

  try {
    const runtime = await getModelRuntime(controller.signal);

    await runtime.login("openai", "oauth", {
      signal: controller.signal,
      async prompt(prompt) {
        if (prompt.type !== "manual_code") {
          throw new Error("Unexpected OpenAI prompt.");
        }

        const signal = prompt.signal ?? controller.signal;
        signal.throwIfAborted();

        return new Promise<string>((_, reject) => {
          signal.addEventListener("abort", () => reject(signal.reason), { once: true });
        });
      },
      notify(event) {
        if (!hasAdminSession(database, login.owner)) {
          controller.abort();

          return;
        }

        if (event.type === "auth_url") {
          if (URL.parse(event.url)?.origin !== "https://auth.openai.com") {
            controller.abort("invalid_url");

            return;
          }

          login.view = { status: "pending", phase: "awaiting_browser", authorizationUrl: event.url };
          ready(event.url);
        } else if (event.type === "progress") {
          login.view = { status: "pending", phase: "exchanging" };
        }
      },
    }, { agentName: "ReviewLab", getDeviceId: getInstallationId });

    login.view = { status: "completed" };
  } catch (error) {
    if (controller.signal.reason === "timeout") {
      login.view = { status: "failed", error: "OpenAI sign-in timed out. Please try again." };
    } else if (controller.signal.reason instanceof DOMException) {
      login.view = { status: "cancelled", message: "OpenAI sign-in was cancelled." };
    } else if (error instanceof Error && error.message.includes("Port 1455 is in use")) {
      login.view = { status: "failed", error: busyPort };
    } else {
      login.view = { status: "failed", error: loginError };
    }
  } finally {
    clearTimeout(timer);
  }
}
