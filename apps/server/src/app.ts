import type { DatabaseSync } from "node:sqlite";
import { Hono } from "hono";
import { hasAdministrator } from "./database.js";

export function createApp(database: DatabaseSync) {
  const app = new Hono();

  app.get("/api/auth/status", (context) => {
    context.header("Cache-Control", "no-store");

    return context.json({
      configured: hasAdministrator(database),
      authenticated: false,
      setupInProgress: false,
    });
  });

  app.onError((_, context) => context.json({ error: "Could not read server status." }, 500));

  return app;
}
