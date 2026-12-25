import type { DatabaseSync } from "node:sqlite";
import { App, Octokit } from "octokit";
import { z } from "zod";
import { endRepositoryAccess, type getGitHubAppCredentials, saveEnabledRepositories } from "./database.js";

type Credentials = NonNullable<ReturnType<typeof getGitHubAppCredentials>>;

const repositorySchema = z.object({
  id: z.int().positive(),
  full_name: z.string().min(1),
  owner: z.object({ id: z.int().positive() }),
});

export function createInstallationSync(database: DatabaseSync, apiBaseUrl: string) {
  let pending = Promise.resolve();

  return (credentials: Credentials, removal?: { installationId: number; repositoryIds: number[]; removedAt: number }) => {
    const result = pending.then(() => {
      if (removal) {
        endRepositoryAccess(database, removal.installationId, removal.repositoryIds, removal.removedAt);
      }

      return syncInstallation(database, credentials, apiBaseUrl);
    });

    pending = result.then(() => {}, () => {});

    return result;
  };
}

async function syncInstallation(database: DatabaseSync, credentials: Credentials, apiBaseUrl: string) {
  const enabledAt = Date.now();

  const github = new App({
    appId: credentials.appId,
    privateKey: credentials.privateKey,
    Octokit: Octokit.defaults(gitHubOptions(apiBaseUrl)),
  });

  const installations = await github.octokit.paginate("GET /app/installations");

  const installation = installations.find(item =>
    item.app_id === credentials.appId
    && item.target_id === credentials.ownerId
    && item.target_type === credentials.ownerType
    && item.account?.id === credentials.ownerId,
  );

  if (!installation) {
    saveEnabledRepositories(database, null, [], enabledAt);

    return { status: "needs_installation" as const };
  }

  const id = installation.id;

  const settingsUrl = credentials.ownerType === "Organization"
    ? `https://github.com/organizations/${encodeURIComponent(credentials.ownerLogin)}/settings/installations/${id}`
    : `https://github.com/settings/installations/${id}`;

  if (installation.suspended_at) {
    saveEnabledRepositories(database, null, [], enabledAt);

    return { status: "suspended" as const, settingsUrl };
  }

  const client = await github.getInstallationOctokit(id);
  const data = await client.paginate("GET /installation/repositories", { per_page: 100 });
  const repositories = z.array(repositorySchema).parse(data).filter(repo => repo.owner.id === credentials.ownerId);
  saveEnabledRepositories(database, id, repositories.map(repo => repo.id), enabledAt);

  return {
    status: "installed" as const,
    settingsUrl,
    repositories: repositories.map(repo => repo.full_name).sort(),
  };
}

export function gitHubOptions(baseUrl: string) {
  return {
    baseUrl,
    request: { signal: AbortSignal.timeout(9_000) },
    retry: { enabled: false },
    throttle: {
      enabled: false,
      onRateLimit: () => false,
      onSecondaryRateLimit: () => false,
    },
    log: {
      debug() {},
      info() {},
      warn() {},
      error() {},
    },
  };
}
