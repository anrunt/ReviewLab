import type { DatabaseSync } from "node:sqlite";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono, type MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { every } from "hono/combine";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { defineMiddleware } from "hono/handler";
import { secureHeaders } from "hono/secure-headers";
import { z } from "zod";
import {
  adminSessionSeconds,
  createAdminSession,
  hasAdminSession,
  revokeAdminSession,
  saveLoginSession,
} from "./admin-session.js";
import { createAdministrator, getAdministratorPasswordHash, hasAdministrator } from "./database.js";
import { registerGitHubApp } from "./github-app.js";
import { LoginAttempts } from "./login-attempts.js";
import { registerOpenAI } from "./openai.js";
import { hashPassword, passwordBodyLimit, passwordValidationError } from "./password.js";
import { type Setup, setupSessionSeconds } from "./setup.js";

export function createApp(
  database: DatabaseSync,
  publicUrl: URL,
  setup: Setup,
  webRoot?: string,
  githubApiBaseUrl?: string,
) {
  const app = new Hono();
  const loginAttempts = new LoginAttempts();
  const secure = publicUrl.protocol === "https:";
  const cookieOptions = { httpOnly: true, secure, sameSite: "Lax", path: "/" } as const;

  const adminCookieOptions = { ...cookieOptions, maxAge: adminSessionSeconds };

  app.use(secureHeaders({
    strictTransportSecurity: secure && "max-age=15552000",
  }));

  app.get("/api/auth/status", (context) => {
    const configured = hasAdministrator(database);
    context.header("Cache-Control", "no-store");

    return context.json({
      configured,
      authenticated: configured && hasAdminSession(database, getCookie(context, "admin_session")),
      setupInProgress: !configured && setup.hasSession(getCookie(context, "setup_session")),
    });
  });

  const limitBody = (maxSize: number) => bodyLimit({
    maxSize,
    onError: context => context.json({ error: "Request too large." }, 413),
  });

  app.post("/api/setup/verify", requirePanelJson(publicUrl), limitBody(1024), async (context) => {
    const body = await context.req.json().catch(() => null);
    const input = z.object({ code: z.string().min(1).max(64) }).safeParse(body);

    if (!input.success) {
      return context.json({ error: "A setup code is required." }, 400);
    }

    if (hasAdministrator(database)) {
      return context.json({ error: "Setup is closed." }, 403);
    }

    const result = setup.verify(input.data.code);

    switch (result.status) {
      case "unavailable":
        return context.json({ error: "Setup code expired or already used." }, 410);
      case "limited":
        context.header("Retry-After", String(result.retryAfter));

        return context.json({ error: "Too many attempts." }, 429);
      case "incorrect":
        return context.json({ error: "Incorrect setup code." }, 400);
      case "verified":
        setCookie(context, "setup_session", result.token, {
          ...cookieOptions,
          maxAge: setupSessionSeconds,
        });

        return context.body(null, 204);
    }
  });

  app.post("/api/setup/password", requirePanelJson(publicUrl), limitBody(passwordBodyLimit), async (context) => {
    const token = getCookie(context, "setup_session");

    if (hasAdministrator(database) || !setup.hasSession(token)) {
      return context.json({ error: "A valid setup session is required." }, 403);
    }

    const body = await context.req.json().catch(() => null);
    const input = z.object({ password: z.string(), confirmPassword: z.string() }).safeParse(body);

    if (!input.success) {
      return context.json({ error: "Use at least 15 characters." }, 400);
    }

    const error = passwordValidationError(input.data.password, input.data.confirmPassword);

    if (error) {
      return context.json({ error }, 400);
    }

    const passwordHash = await hashPassword(input.data.password);
    const session = createAdminSession();

    if (!setup.hasSession(token) || !createAdministrator(database, passwordHash, session)) {
      return context.json({ error: "Setup session expired or already used." }, 403);
    }

    setup.endSession();
    deleteCookie(context, "setup_session", cookieOptions);
    setCookie(context, "admin_session", session.token, adminCookieOptions);

    return context.body(null, 204);
  });

  app.post("/api/login", requirePanelJson(publicUrl), limitBody(passwordBodyLimit), async (context) => {
    const body = await context.req.json().catch(() => null);
    const input = z.object({ password: z.string().min(1) }).safeParse(body);

    if (!input.success) {
      return context.json({ error: "A password is required." }, 400);
    }

    const passwordHash = getAdministratorPasswordHash(database);

    if (!passwordHash) {
      return context.json({ error: "Incorrect password." }, 401);
    }

    const result = await loginAttempts.verify(input.data.password, passwordHash);

    if (result.status === "limited") {
      context.header("Retry-After", String(result.retryAfter));

      return context.json({ error: "Too many attempts." }, 429);
    }

    if (result.status === "incorrect") {
      return context.json({ error: "Incorrect password." }, 401);
    }

    const session = createAdminSession();

    if (!saveLoginSession(database, session, passwordHash)) {
      return context.json({ error: "Incorrect password." }, 401);
    }

    setCookie(context, "admin_session", session.token, adminCookieOptions);

    return context.body(null, 204);
  });

  const requireAdmin = requireAdminSession(database);

  const checkBody: MiddlewareHandler = async (context, next) => {
    const body = await context.req.json().catch(() => null);

    if (!z.object({}).safeParse(body).success) {
      return context.json({ error: "Expected a JSON object." }, 400);
    }

    await next();
  };

  const requireAdminAction: typeof requireAdmin = every(requirePanelJson(publicUrl), requireAdmin, limitBody(1024), checkBody);
  const requireAdminJson: typeof requireAdmin = every(requirePanelJson(publicUrl), requireAdmin, limitBody(8 * 1024));
  const cancelOpenAI = registerOpenAI(app, database, requireAdmin, requireAdminAction, requireAdminJson);

  app.post("/api/logout", requireAdminAction, async (context) => {
    revokeAdminSession(database, context.var.adminToken);
    await cancelOpenAI(context.var.adminToken);
    deleteCookie(context, "admin_session", cookieOptions);

    return context.body(null, 204);
  });

  registerGitHubApp(app, database, publicUrl, requireAdmin, requireAdminJson, githubApiBaseUrl);

  app.all("/api/*", context => context.json({ error: "Unknown API operation." }, 404));

  if (webRoot) {
    app.get("/assets/*", serveStatic({ root: webRoot }), context => context.notFound());
    app.get("*", serveStatic({ root: webRoot, path: "index.html" }));
  }

  app.onError((_, context) => context.json({ error: "Internal server error." }, 500));

  return app;
}

function requireAdminSession(database: DatabaseSync) {
  return defineMiddleware<{ Variables: { adminToken: string } }>(async (context, next) => {
    const token = getCookie(context, "admin_session");

    if (!token || !hasAdminSession(database, token)) {
      return context.json({ error: "Sign in required." }, 401);
    }

    context.set("adminToken", token);
    await next();
  });
}

function requirePanelJson(publicUrl: URL): MiddlewareHandler {
  return async (context, next) => {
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
}
