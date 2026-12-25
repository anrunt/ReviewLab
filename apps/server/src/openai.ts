import { hash, timingSafeEqual } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { CredentialSynchronizationError, getAuthStatus, getInstallationId, getModelRuntime } from "@review-lab/reviewer/auth";
import type { Hono, MiddlewareHandler } from "hono";
import { z } from "zod";
import { hasAdminSession, sessionExpiresAt } from "./admin-session.js";

const loginTimeout = 5 * 60_000;

const callbackOrigin = "http://127.0.0.1:1455";

const callbackPath = "/auth/callback";

const loginError = "OpenAI sign-in failed. Check your connection and try again.";

const busyPort = "The callback port 127.0.0.1:1455 is busy. Close other sign-in sessions and try again.";

const invalidCallbackUrl = "Paste the full http://127.0.0.1:1455/auth/callback URL from this sign-in attempt.";

const completeRequestSchema = z.object({
  callbackUrl: z.string().trim().min(1),
});

type LoginView =
  | { status: "pending"; phase: "awaiting_browser" | "exchanging"; authorizationUrl?: string }
  | { status: "completed" }
  | { status: "cancelled"; message: string }
  | { status: "failed"; error: string; code?: "port_busy" };

type AdminMiddleware = MiddlewareHandler<{ Variables: { adminToken: string } }>;

interface LoginAttempt {
  owner: string;
  controller: AbortController;
  view: LoginView;
  finished: Promise<void>;
  expectedState?: string;
  submitManual?: (callbackUrl: string) => void;
}

export function registerOpenAI(
  app: Hono,
  database: DatabaseSync,
  requireAdmin: AdminMiddleware,
  requireAdminAction: AdminMiddleware,
  requireAdminJson: AdminMiddleware,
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

  app.post("/api/openai/login/start", requireAdminAction, async context => {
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
      const failure = login.view.status === "failed" ? login.view : undefined;

      return context.json({ error: failure?.error ?? loginError }, failure?.code === "port_busy" ? 409 : 500);
    }

    return context.json({ status: "pending", authorizationUrl });
  });

  app.post("/api/openai/login/complete", requireAdminJson, async context => {
    await discardExpiredLogin();

    if (attempt?.view.status !== "pending") {
      return context.json({ error: "No OpenAI sign-in is waiting for a callback URL." }, 409);
    }

    if (attempt.owner !== context.var.adminToken) {
      return context.json({ error: "This OpenAI sign-in belongs to another session." }, 403);
    }

    if (attempt.view.phase !== "awaiting_browser" || !attempt.submitManual || !attempt.expectedState) {
      return context.json({ error: "OpenAI sign-in is already completing." }, 409);
    }

    const body = await context.req.json().catch(() => null);
    const parsed = completeRequestSchema.safeParse(body);

    if (!parsed.success) {
      return context.json({ error: invalidCallbackUrl }, 400);
    }

    const callbackUrl = validateManualCallbackUrl(parsed.data.callbackUrl, attempt.expectedState);

    if (!callbackUrl) {
      return context.json({ error: invalidCallbackUrl }, 400);
    }

    const submit = attempt.submitManual;
    attempt.submitManual = undefined;
    submit(callbackUrl);

    return context.body(null, 204);
  });

  app.post("/api/openai/login/cancel", requireAdminAction, async context => {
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

        return new Promise<string>((resolve, reject) => {
          const onAbort = () => {
            login.submitManual = undefined;
            reject(signal.reason);
          };

          login.submitManual = callbackUrl => {
            login.submitManual = undefined;
            signal.removeEventListener("abort", onAbort);
            resolve(callbackUrl);
          };

          signal.addEventListener("abort", onAbort, { once: true });
        });
      },
      notify(event) {
        if (!hasAdminSession(database, login.owner)) {
          controller.abort();

          return;
        }

        if (event.type === "auth_url") {
          const parsedUrl = URL.parse(event.url);
          const expectedState = parsedUrl?.searchParams.get("state") ?? undefined;

          if (parsedUrl?.origin !== "https://auth.openai.com" || !expectedState) {
            controller.abort("invalid_url");

            return;
          }

          login.expectedState = expectedState;
          login.view = { status: "pending", phase: "awaiting_browser", authorizationUrl: event.url };
          ready(event.url);
        } else if (event.type === "progress") {
          login.submitManual = undefined;
          login.view = { status: "pending", phase: "exchanging" };
        }
      },
    }, { agentName: "ReviewLab", getDeviceId: getInstallationId });

    login.view = { status: "completed" };
  } catch (error) {
    if (error instanceof CredentialSynchronizationError) {
      login.view = {
        status: "failed",
        error: "OpenAI credentials were saved, so the new account is now connected, but sign-in did not finish cleanly.",
      };
    } else if (controller.signal.reason === "timeout") {
      login.view = { status: "failed", error: "OpenAI sign-in timed out. Please try again." };
    } else if (controller.signal.reason instanceof DOMException) {
      login.view = { status: "cancelled", message: "OpenAI sign-in was cancelled." };
    } else if (error instanceof Error && error.message.includes("Port 1455 is in use")) {
      login.view = { status: "failed", code: "port_busy", error: busyPort };
    } else {
      login.view = { status: "failed", error: loginError };
    }
  } finally {
    login.submitManual = undefined;
    clearTimeout(timer);
  }
}

function validateManualCallbackUrl(rawUrl: string, expectedState: string) {
  const parsed = URL.parse(rawUrl);

  if (!parsed || parsed.origin !== callbackOrigin || parsed.pathname !== callbackPath) {
    return undefined;
  }

  const state = parsed.searchParams.get("state");

  if (!state || !sameSecret(state, expectedState)) {
    return undefined;
  }

  if (parsed.searchParams.has("error")) {
    return rawUrl;
  }

  const code = parsed.searchParams.get("code")?.trim();
  const clientId = parsed.searchParams.get("client_id")?.trim();

  if (!code || !clientId) {
    return undefined;
  }

  return rawUrl;
}

function sameSecret(left: string, right: string) {
  return timingSafeEqual(hash("sha256", left, "buffer"), hash("sha256", right, "buffer"));
}
