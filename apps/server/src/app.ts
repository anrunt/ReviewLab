import type { DatabaseSync } from "node:sqlite";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono, type MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { getCookie, setCookie } from "hono/cookie";
import { secureHeaders } from "hono/secure-headers";
import { z } from "zod";
import { hasAdministrator } from "./database.js";
import { type Setup, setupSessionSeconds } from "./setup.js";

export function createApp(database: DatabaseSync, publicUrl: URL, setup: Setup, webRoot?: string) {
  const app = new Hono();
  const secure = publicUrl.protocol === "https:";

  app.use(secureHeaders({
    strictTransportSecurity: secure && "max-age=15552000",
  }));

  app.get("/api/auth/status", (context) => {
    const configured = hasAdministrator(database);
    context.header("Cache-Control", "no-store");

    return context.json({
      configured,
      authenticated: false,
      setupInProgress: !configured && setup.hasSession(getCookie(context, "setup_session")),
    });
  });

  const limitBody = bodyLimit({
    maxSize: 1024,
    onError: context => context.json({ error: "Request too large." }, 413),
  });

  app.post("/api/setup/verify", requirePanelJson(publicUrl), limitBody, async (context) => {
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
          httpOnly: true,
          secure,
          sameSite: "Lax",
          maxAge: setupSessionSeconds,
          path: "/",
        });

        return context.body(null, 204);
    }
  });

  app.all("/api/*", context => context.json({ error: "Unknown API operation." }, 404));

  if (webRoot) {
    app.get("/assets/*", serveStatic({ root: webRoot }), context => context.notFound());
    app.get("*", serveStatic({ root: webRoot, path: "index.html" }));
  }

  app.onError((_, context) => context.json({ error: "Internal server error." }, 500));

  return app;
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
