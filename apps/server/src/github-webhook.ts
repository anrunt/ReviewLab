import type { DatabaseSync } from "node:sqlite";
import type { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { getGitHubAppCredentials } from "./database.js";
import { App } from "octokit";
import type { createInstallationSync } from "./github-installation.js";

const installationEvent = z.object({
  action: z.string(),
  repositories_removed: z.array(z.object({ id: z.int().positive() })).optional(),
  installation: z.object({
    id: z.int().positive(),
    app_id: z.int().positive(),
    target_id: z.int().positive(),
    target_type: z.string(),
    updated_at: z.iso.datetime().optional(),
  }),
});

export function registerGitHubWebhook(
  app: Hono,
  database: DatabaseSync,
  syncInstallation: ReturnType<typeof createInstallationSync>,
) {
  app.post("/api/github/webhook", bodyLimit({ maxSize: 25 * 1024 * 1024 }), async (context) => {
    const credentials = getGitHubAppCredentials(database);
    const signature = context.req.header("X-Hub-Signature-256");

    if (!credentials || !signature) {
      return context.body(null, 401);
    }

    const body = await context.req.text();

    const { webhooks } = new App({
      appId: credentials.appId,
      privateKey: credentials.privateKey,
      webhooks: { secret: credentials.webhookSecret },
    });

    if (!body || !await webhooks.verify(body, signature)) {
      return context.body(null, 401);
    }

    const event = context.req.header("X-GitHub-Event");

    if (event !== "installation" && event !== "installation_repositories") {
      return context.body(null, 204);
    }

    const payload = installationEvent.safeParse(await context.req.json().catch(() => null));

    if (!payload.success) {
      return context.body(null, 400);
    }

    const { installation } = payload.data;

    if (
      installation.app_id !== credentials.appId
      || installation.target_id !== credentials.ownerId
      || installation.target_type !== credentials.ownerType
    ) {
      return context.body(null, 204);
    }

    const removed = payload.data.repositories_removed;

    const removal = event === "installation_repositories" && payload.data.action === "removed" && removed?.length && installation.updated_at
      ? {
        installationId: installation.id,
        repositoryIds: removed.map(repository => repository.id),
        removedAt: Date.parse(installation.updated_at),
      }
      : undefined;

    const result = await syncInstallation(credentials, removal).catch(() => null);

    return context.body(null, result ? 204 : 502);
  });
}
