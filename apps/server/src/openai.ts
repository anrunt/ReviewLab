import { hash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { getAuthStatus, getInstallationId, getModelRuntime } from "@review-lab/reviewer/auth";
import type { Hono, MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { hasAdminSession } from "./admin-session.js";

const LOGIN_TIMEOUT_MS = 5 * 60_000;

const STATUS_READ_ERROR =
  "Could not read OpenAI connection status. Check the application data directory and file permissions.";

const PORT_IN_USE_ERROR =
  "The local sign-in callback port (127.0.0.1:1455) is already in use. Close any other OpenAI sign-in session and try again.";

const BROWSER_DENIED_ERROR =
  "OpenAI sign-in was cancelled or denied in the browser. Please try again.";

const TOKEN_EXCHANGE_ERROR =
  "OpenAI sign-in failed while exchanging authorization credentials. Please try again.";

const SYNC_ERROR =
  "OpenAI credentials were saved, but provider synchronization did not complete. Check the connection status and try again.";

const TIMEOUT_ERROR =
  "OpenAI sign-in timed out before authorization completed. Please try again.";

const CANCELLED_MESSAGE = "OpenAI sign-in was cancelled.";

const DEFAULT_LOGIN_ERROR =
  "OpenAI sign-in failed. Check your network connection, callback port availability, and application data permissions, then try again.";

type LoginInteraction = Parameters<Awaited<ReturnType<typeof getModelRuntime>>["login"]>[2];

type LoginView =
  | { status: "idle" }
  | { status: "pending"; phase: "awaiting_browser" | "exchanging"; authorizationUrl?: string }
  | { status: "completed" }
  | { status: "cancelled"; message: string }
  | { status: "failed"; error: string };

interface LoginAttempt {
  ownerToken: string;
  ownerDigest: string;
  controller: AbortController;
  settled: Promise<void>;
  status: "starting" | "pending" | "completed" | "cancelled" | "failed";
  phase: "awaiting_browser" | "exchanging";
  authorizationUrl?: string;
  error?: string;
  abortReason?: "cancelled" | "timed_out" | "session_invalidated";
}

class StartLoginError extends Error {
  constructor(readonly statusCode: 409 | 500, message: string) {
    super(message);
  }
}

export function registerOpenAI(
  app: Hono,
  database: DatabaseSync,
  _publicUrl: URL,
  requireAdmin: MiddlewareHandler<{ Variables: { adminToken: string } }>,
  requireJson: MiddlewareHandler,
) {
  let activeAttempt: LoginAttempt | undefined;
  let pendingCleanup: Promise<void> = Promise.resolve();

  const limitBody = bodyLimit({
    maxSize: 1024,
    onError: context => context.json({ error: "Request too large." }, 413),
  });

  function reconcileAttempt(): Promise<void> {
    const attempt = activeAttempt;

    if (!attempt || hasAdminSession(database, attempt.ownerToken)) {
      return pendingCleanup;
    }

    activeAttempt = undefined;

    if (attempt.status === "starting" || attempt.status === "pending") {
      attempt.abortReason = "session_invalidated";
      attempt.controller.abort();
      pendingCleanup = pendingCleanup.then(() => attempt.settled);
    }

    return pendingCleanup;
  }

  app.get("/api/openai/status", requireAdmin, async (context) => {
    context.header("Cache-Control", "no-store");
    await reconcileAttempt();

    let connected: boolean;

    try {
      connected = await isOpenAIConnected();
    } catch {
      return context.json({ error: STATUS_READ_ERROR }, 500);
    }

    const callerDigest = digestToken(context.var.adminToken);
    const login = formatLoginView(activeAttempt, callerDigest);

    return context.json({ connected, login });
  });

  app.post("/api/openai/login/start", requireJson, requireAdmin, limitBody, async (context) => {
    const body = await context.req.json().catch(() => null);

    if (!z.object({}).safeParse(body).success) {
      return context.json({ error: "Expected a JSON object." }, 400);
    }

    const invalidated = reconcileAttempt();
    const callerToken = context.var.adminToken;
    const callerDigest = digestToken(callerToken);

    if (activeAttempt && (activeAttempt.status === "starting" || activeAttempt.status === "pending")) {
      const error = activeAttempt.ownerDigest === callerDigest
        ? "An OpenAI sign-in is already in progress. Cancel it before starting a new one."
        : "Another OpenAI sign-in is already in progress.";

      return context.json({ error }, 409);
    }

    let resolveReady!: (authorizationUrl: string) => void;
    let rejectReady!: (failure: StartLoginError) => void;
    let readySettled = false;

    const ready = new Promise<string>((resolve, reject) => {
      resolveReady = (url) => {
        if (!readySettled) {
          readySettled = true;
          resolve(url);
        }
      };

      rejectReady = (failure) => {
        if (!readySettled) {
          readySettled = true;
          reject(failure);
        }
      };
    });

    let resolveSettled!: () => void;

    const settled = new Promise<void>((resolve) => {
      resolveSettled = resolve;
    });

    const controller = new AbortController();

    const attempt: LoginAttempt = {
      ownerToken: callerToken,
      ownerDigest: callerDigest,
      controller,
      settled,
      status: "starting",
      phase: "awaiting_browser",
    };

    activeAttempt = attempt;

    void runOpenAILogin(
      attempt,
      database,
      invalidated,
      resolveReady,
      rejectReady,
      resolveSettled,
      () => {
        if (activeAttempt === attempt) {
          activeAttempt = undefined;
        }
      },
    );

    try {
      const authorizationUrl = await ready;

      return context.json({ status: "pending", authorizationUrl }, 200);
    } catch (error) {
      if (error instanceof StartLoginError) {
        return context.json({ error: error.message }, error.statusCode);
      }

      return context.json({ error: DEFAULT_LOGIN_ERROR }, 500);
    }
  });

  app.post("/api/openai/login/cancel", requireJson, requireAdmin, limitBody, async (context) => {
    const body = await context.req.json().catch(() => null);

    if (!z.object({}).safeParse(body).success) {
      return context.json({ error: "Expected a JSON object." }, 400);
    }

    await reconcileAttempt();

    const attempt = activeAttempt;

    if (!attempt || (attempt.status !== "starting" && attempt.status !== "pending")) {
      return context.body(null, 204);
    }

    if (attempt.ownerDigest !== digestToken(context.var.adminToken)) {
      return context.json({ error: "This OpenAI sign-in belongs to another session." }, 403);
    }

    attempt.abortReason = "cancelled";
    attempt.controller.abort();
    await attempt.settled;

    return context.body(null, 204);
  });
}

async function runOpenAILogin(
  attempt: LoginAttempt,
  database: DatabaseSync,
  previousCleanup: Promise<void>,
  resolveReady: (authorizationUrl: string) => void,
  rejectReady: (failure: StartLoginError) => void,
  resolveSettled: () => void,
  clearActiveAttempt: () => void,
) {
  let timeout: ReturnType<typeof setTimeout> | undefined;

  try {
    await previousCleanup;

    if (attempt.controller.signal.aborted) {
      throw new Error("Login aborted before starting.");
    }

    if (!hasAdminSession(database, attempt.ownerToken)) {
      attempt.abortReason = "session_invalidated";
      attempt.controller.abort();
      throw new Error("Admin session invalidated.");
    }

    timeout = setTimeout(() => {
      if (attempt.status === "starting" || attempt.status === "pending") {
        attempt.abortReason = "timed_out";
        attempt.controller.abort();
      }
    }, LOGIN_TIMEOUT_MS);
    timeout.unref();

    const runtime = await getModelRuntime(attempt.controller.signal);

    const interaction: LoginInteraction = {
      signal: attempt.controller.signal,
      prompt(prompt) {
        if (prompt.type !== "manual_code") {
          return Promise.reject(new Error("Unsupported interactive login prompt."));
        }

        return waitForPromptAbort(attempt.controller.signal, prompt.signal);
      },
      notify(event) {
        if (event.type === "auth_url") {
          if (!hasAdminSession(database, attempt.ownerToken)) {
            attempt.abortReason = "session_invalidated";
            attempt.controller.abort();

            return;
          }

          if (!isHttpsUrl(event.url)) {
            attempt.controller.abort();

            return;
          }

          attempt.authorizationUrl = event.url;
          attempt.status = "pending";
          attempt.phase = "awaiting_browser";
          resolveReady(event.url);
        } else if (event.type === "progress") {
          if (!hasAdminSession(database, attempt.ownerToken)) {
            attempt.abortReason = "session_invalidated";
            attempt.controller.abort();

            return;
          }

          attempt.phase = "exchanging";
          attempt.authorizationUrl = undefined;
        }
      },
    };

    await runtime.login("openai", "oauth", interaction, {
      agentName: "ReviewLab",
      getDeviceId: getInstallationId,
    });

    if (!hasAdminSession(database, attempt.ownerToken)) {
      clearActiveAttempt();
      rejectReady(new StartLoginError(409, DEFAULT_LOGIN_ERROR));

      return;
    }

    attempt.status = "completed";
    attempt.authorizationUrl = undefined;
    attempt.error = undefined;
    rejectReady(new StartLoginError(500, DEFAULT_LOGIN_ERROR));
  } catch (error) {
    if (attempt.abortReason === "session_invalidated") {
      clearActiveAttempt();
      rejectReady(new StartLoginError(409, DEFAULT_LOGIN_ERROR));

      return;
    }

    if (attempt.abortReason === "cancelled") {
      attempt.status = "cancelled";
      attempt.authorizationUrl = undefined;
      attempt.error = undefined;
      rejectReady(new StartLoginError(409, CANCELLED_MESSAGE));

      return;
    }

    if (attempt.abortReason === "timed_out") {
      attempt.status = "failed";
      attempt.authorizationUrl = undefined;
      attempt.error = TIMEOUT_ERROR;
      rejectReady(new StartLoginError(500, TIMEOUT_ERROR));

      return;
    }

    const mapped = mapLoginError(error);
    attempt.status = "failed";
    attempt.authorizationUrl = undefined;
    attempt.error = mapped.message;
    rejectReady(mapped);
  } finally {
    if (timeout) {
      clearTimeout(timeout);
    }

    resolveSettled();
  }
}

async function isOpenAIConnected(): Promise<boolean> {
  const credentials = await getAuthStatus();

  return credentials.some(
    credential => credential.providerId === "openai" && credential.credentialType === "oauth",
  );
}

function formatLoginView(attempt: LoginAttempt | undefined, callerDigest: string): LoginView {
  if (!attempt || attempt.ownerDigest !== callerDigest) {
    return { status: "idle" };
  }

  switch (attempt.status) {
    case "starting":
      return { status: "pending", phase: "awaiting_browser" };
    case "pending":
      if (attempt.phase === "awaiting_browser" && attempt.authorizationUrl) {
        return {
          status: "pending",
          phase: "awaiting_browser",
          authorizationUrl: attempt.authorizationUrl,
        };
      }

      return { status: "pending", phase: attempt.phase };
    case "completed":
      return { status: "completed" };
    case "cancelled":
      return { status: "cancelled", message: CANCELLED_MESSAGE };
    case "failed":
      return { status: "failed", error: attempt.error ?? DEFAULT_LOGIN_ERROR };
  }
}

function waitForPromptAbort(controllerSignal: AbortSignal, promptSignal?: AbortSignal): Promise<string> {
  const signal = promptSignal ? AbortSignal.any([controllerSignal, promptSignal]) : controllerSignal;

  return new Promise<string>((_, reject) => {
    if (signal.aborted) {
      reject(new Error("Login cancelled."));

      return;
    }

    signal.addEventListener("abort", () => reject(new Error("Login cancelled.")), { once: true });
  });
}

function mapLoginError(error: unknown): StartLoginError {
  if (isPortInUseError(error)) {
    return new StartLoginError(409, PORT_IN_USE_ERROR);
  }

  if (error instanceof Error && error.name === "CredentialSynchronizationError") {
    return new StartLoginError(500, SYNC_ERROR);
  }

  if (error instanceof Error && error.message.startsWith("ChatGPT authorization failed:")) {
    return new StartLoginError(500, BROWSER_DENIED_ERROR);
  }

  if (
    error instanceof Error &&
    (error.message.startsWith("OpenAI OAuth token ") || error.message.startsWith("OpenAI OAuth grant "))
  ) {
    return new StartLoginError(500, TOKEN_EXCHANGE_ERROR);
  }

  return new StartLoginError(500, DEFAULT_LOGIN_ERROR);
}

function isPortInUseError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  if ("code" in error && error.code === "EADDRINUSE") {
    return true;
  }

  return error.message.includes("Port 1455 is in use");
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

function digestToken(token: string): string {
  return hash("sha256", token, "hex");
}
