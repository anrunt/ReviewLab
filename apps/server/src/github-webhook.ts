import type { DatabaseSync } from "node:sqlite";
import type { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { App, Octokit } from "octokit";
import { z } from "zod";
import { createAutomaticReviewJob, getGitHubAppCredentials, isRepositoryEnabledForPullRequest } from "./database.js";
import { type createInstallationSync, gitHubOptions } from "./github-installation.js";
import { verifyPullRequest } from "./github-pull-request.js";

const pullRequestEvent = z.object({
  action: z.string().min(1),
  installation: z.object({ id: z.int().positive() }),
  repository: z.object({
    id: z.int().positive(),
    name: z.string().min(1),
    owner: z.object({ login: z.string().min(1) }),
  }),
  number: z.int().positive(),
  pull_request: z.object({
    created_at: z.iso.datetime(),
    user: z.object({ type: z.string().min(1) }),
    head: z.object({
      sha: z.hash("sha1"),
      repo: z.object({ id: z.int().positive() }).nullable(),
    }),
  }),
});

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
  apiBaseUrl: string,
) {
  app.post("/api/github/webhook", bodyLimit({ maxSize: 25 * 1024 * 1024 }), async (context) => {
    const credentials = getGitHubAppCredentials(database);
    const signature = context.req.header("X-Hub-Signature-256");

    if (!credentials || !signature) {
      return context.body(null, 401);
    }

    const body = await context.req.text();

    const github = new App({
      appId: credentials.appId,
      privateKey: credentials.privateKey,
      webhooks: { secret: credentials.webhookSecret },
      Octokit: Octokit.defaults(gitHubOptions(apiBaseUrl)),
    });

    if (!body || !await github.webhooks.verify(body, signature)) {
      return context.body(null, 401);
    }

    const event = context.req.header("X-GitHub-Event");

    if (event === "pull_request") {
      const payload = pullRequestEvent.safeParse(await context.req.json<unknown>().catch(() => null));

      if (!payload.success) {
        return context.body(null, 400);
      }

      if (payload.data.action !== "opened") {
        return context.body(null, 204);
      }

      const deliveryId = context.req.header("X-GitHub-Delivery")?.trim();

      if (!deliveryId) {
        return context.body(null, 400);
      }

      const { repository, installation, pull_request } = payload.data;

      if (pull_request.head.repo === null) {
        return context.body(null, 204);
      }

      if (pull_request.head.repo.id !== repository.id) {
        return context.body(null, 204);
      }

      if (pull_request.user.type === "Bot") {
        return context.body(null, 204);
      }

      const createdAt = Date.parse(pull_request.created_at);

      if (!isRepositoryEnabledForPullRequest(database, repository.id, installation.id, createdAt)) {
        return context.body(null, 204);
      }

      const job = {
        deliveryId,
        installationId: installation.id,
        repositoryId: repository.id,
        owner: repository.owner.login,
        repo: repository.name,
        prNumber: payload.data.number,
        eventHeadSha: pull_request.head.sha,
      };

      const jobId = createAutomaticReviewJob(database, job);

      if (jobId !== null) {
        void verifyPullRequest(database, github, { ...job, id: jobId, createdAt }).catch(() => {
          console.error(`Could not finish pull request verification for job ${jobId}.`);
        });
      }

      return context.body(null, 204);
    }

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
