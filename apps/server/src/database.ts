import { randomUUID } from "node:crypto";
import { chmodSync, closeSync, fchmodSync, mkdirSync, openSync, statSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { saveAdminSession } from "./admin-session.js";

const applicationId = 0x524C4142;

const schemaVersion = 6;

const appSummaryColumns = `
  slug, name, owner_login AS ownerLogin, owner_type AS ownerType, webhook_url AS webhookUrl
`;

const appSummary = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
  ownerLogin: z.string().min(1),
  ownerType: z.enum(["User", "Organization"]),
  webhookUrl: z.url(),
});

const appCredentials = appSummary.extend({
  appId: z.number().int().positive(),
  ownerId: z.number().int().positive(),
  privateKey: z.string().min(1),
  webhookSecret: z.string().min(1),
});

export function openDatabase(dataDir: string) {
  const path = join(dataDir, "server.sqlite");
  let created: boolean;
  let database: DatabaseSync;

  try {
    mkdirSync(dataDir, { recursive: true, mode: 0o700 });

    if ((statSync(dataDir).mode & 0o077) !== 0) {
      throw new Error("The data directory must be private.");
    }

    created = prepareDatabaseFile(path);
    protectAuxiliaryFiles(path);
    database = new DatabaseSync(path, { timeout: 1000 });
  } catch (cause) {
    throw new Error("Cannot open the Review Lab database. Check DATA_DIR (0700) and file permissions.", { cause });
  }

  try {
    if (created) {
      database.exec(`
        BEGIN;
        CREATE TABLE administrator (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          password_hash TEXT NOT NULL
        ) STRICT;
        CREATE TABLE admin_session (
          token_digest TEXT PRIMARY KEY,
          expires_at INTEGER NOT NULL
        ) STRICT;
        CREATE TABLE github_app_registration (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          state_digest TEXT NOT NULL UNIQUE,
          session_token_digest TEXT NOT NULL,
          account_type TEXT NOT NULL CHECK (account_type IN ('personal', 'organization')),
          organization TEXT,
          webhook_url TEXT NOT NULL,
          expires_at INTEGER NOT NULL,
          CHECK (
            (account_type = 'personal' AND organization IS NULL)
            OR (account_type = 'organization' AND organization IS NOT NULL)
          )
        ) STRICT;
        CREATE TABLE github_app (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          app_id INTEGER NOT NULL,
          slug TEXT NOT NULL,
          name TEXT NOT NULL,
          owner_id INTEGER NOT NULL,
          owner_login TEXT NOT NULL,
          owner_type TEXT NOT NULL CHECK (owner_type IN ('User', 'Organization')),
          webhook_url TEXT NOT NULL,
          private_key TEXT NOT NULL,
          webhook_secret TEXT NOT NULL
        ) STRICT;
        CREATE TABLE github_repository (
          id INTEGER PRIMARY KEY,
          installation_id INTEGER NOT NULL,
          enabled_at INTEGER NOT NULL
        ) STRICT;
        CREATE TABLE review_job (
          id TEXT PRIMARY KEY,
          delivery_id TEXT NOT NULL UNIQUE,
          source TEXT NOT NULL CHECK (source IN ('automatic', 'manual')),
          installation_id INTEGER NOT NULL,
          repository_id INTEGER NOT NULL,
          owner TEXT NOT NULL,
          repo TEXT NOT NULL,
          pr_number INTEGER NOT NULL,
          event_head_sha TEXT NOT NULL,
          status TEXT NOT NULL,
          skip_reason TEXT,
          accepted_at INTEGER NOT NULL,
          ready_at INTEGER,
          comment_id INTEGER,
          review_id TEXT,
          publication_status TEXT
        ) STRICT;
        CREATE UNIQUE INDEX one_automatic_review_per_pr
          ON review_job (repository_id, pr_number)
          WHERE source = 'automatic';
        PRAGMA application_id = ${applicationId};
        PRAGMA user_version = ${schemaVersion};
        COMMIT;
      `);
    } else {
      validateDatabase(database);
    }

    return database;
  } catch (cause) {
    database.close();

    if (created) {
      throw new Error("Could not initialize the Review Lab database. Check available disk space.", { cause });
    }

    throw new Error("The existing Review Lab database is unreadable, damaged or has an unsupported schema.", { cause });
  }
}

export function hasAdministrator(database: DatabaseSync) {
  return database.prepare("SELECT id FROM administrator LIMIT 1").get() !== undefined;
}

export function getAdministratorPasswordHash(database: DatabaseSync) {
  const row = database.prepare("SELECT password_hash FROM administrator WHERE id = 1").get();

  return typeof row?.password_hash === "string" ? row.password_hash : undefined;
}

export function createAdministrator(
  database: DatabaseSync,
  passwordHash: string,
  session: { digest: string; expiresAt: number },
): boolean {
  database.exec("BEGIN");

  try {
    const result = database.prepare(`
      INSERT INTO administrator (id, password_hash) VALUES (1, ?)
      ON CONFLICT(id) DO NOTHING
    `).run(passwordHash);

    if (result.changes === 0) {
      database.exec("ROLLBACK");

      return false;
    }

    saveAdminSession(database, session);

    database.exec("COMMIT");

    return true;
  } catch (error) {
    if (database.isTransaction) {
      database.exec("ROLLBACK");
    }

    throw error;
  }
}

export function hasGitHubApp(database: DatabaseSync): boolean {
  return database.prepare("SELECT id FROM github_app WHERE id = 1").get() !== undefined;
}

export function getGitHubAppSummary(database: DatabaseSync) {
  const row = database.prepare(`SELECT ${appSummaryColumns} FROM github_app WHERE id = 1`).get();

  return row && appSummary.parse(row);
}

export function getGitHubAppCredentials(database: DatabaseSync) {
  const row = database.prepare(`
    SELECT app_id AS appId, owner_id AS ownerId, ${appSummaryColumns}, private_key AS privateKey, webhook_secret AS webhookSecret
    FROM github_app WHERE id = 1
  `).get();

  return row && appCredentials.parse(row);
}

export function saveGitHubAppRegistration(database: DatabaseSync, registration: {
  stateDigest: string;
  sessionTokenDigest: string;
  organization: string | null;
  webhookUrl: string;
  expiresAt: number;
}) {
  const result = database.prepare(`
    INSERT OR REPLACE INTO github_app_registration
      (id, state_digest, session_token_digest, account_type, organization, webhook_url, expires_at)
    SELECT 1, ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM github_app)
  `).run(
    registration.stateDigest,
    registration.sessionTokenDigest,
    registration.organization ? "organization" : "personal",
    registration.organization,
    registration.webhookUrl,
    registration.expiresAt,
  );

  return result.changes === 1;
}

export function consumeGitHubAppRegistration(database: DatabaseSync, stateDigest: string, sessionTokenDigest: string) {
  const row = database.prepare(`
    DELETE FROM github_app_registration
    WHERE id = 1 AND state_digest = ? AND session_token_digest = ? AND expires_at > ?
    RETURNING organization, webhook_url AS webhookUrl
  `).get(stateDigest, sessionTokenDigest, Date.now());

  return row && z.object({ organization: z.string().nullable(), webhookUrl: z.url() }).parse(row);
}

export function saveGitHubApp(database: DatabaseSync, app: z.infer<typeof appCredentials>) {
  const result = database.prepare(`
    INSERT INTO github_app (
      id, app_id, slug, name, owner_id, owner_login, owner_type, webhook_url, private_key, webhook_secret
    ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO NOTHING
  `).run(
    app.appId, app.slug, app.name, app.ownerId, app.ownerLogin, app.ownerType,
    app.webhookUrl, app.privateKey, app.webhookSecret,
  );

  return result.changes === 1;
}

export function isRepositoryEnabledForPullRequest(
  database: DatabaseSync,
  repositoryId: number,
  installationId: number,
  createdAt: number,
): boolean {
  const row = database.prepare(`
    SELECT 1 FROM github_repository
    WHERE id = ? AND installation_id = ? AND enabled_at <= ?
  `).get(repositoryId, installationId, createdAt);

  return row !== undefined;
}

export function createAutomaticReviewJob(database: DatabaseSync, job: {
  deliveryId: string;
  installationId: number;
  repositoryId: number;
  owner: string;
  repo: string;
  prNumber: number;
  eventHeadSha: string;
}): string | null {
  const id = randomUUID();

  const result = database.prepare(`
    INSERT INTO review_job (
      id, delivery_id, source, installation_id, repository_id, owner, repo,
      pr_number, event_head_sha, status, accepted_at
    ) VALUES (?, ?, 'automatic', ?, ?, ?, ?, ?, ?, 'pending_verification', ?)
    ON CONFLICT(delivery_id) DO NOTHING
    ON CONFLICT(repository_id, pr_number) WHERE source = 'automatic' DO NOTHING
  `).run(
    id, job.deliveryId, job.installationId, job.repositoryId, job.owner, job.repo,
    job.prNumber, job.eventHeadSha, Date.now(),
  );

  return result.changes === 1 ? id : null;
}

export function finishPullRequestVerification(
  database: DatabaseSync,
  jobId: string,
  result: { status: "queued" | "waiting_for_ready" | "failed" }
    | { status: "skipped"; skipReason: "pr_closed" | "pr_merged" | "access_revoked" },
) {
  const readyAt = result.status === "queued" ? Date.now() : null;
  const skipReason = result.status === "skipped" ? result.skipReason : null;

  const update = database.prepare(`
    UPDATE review_job SET status = ?, ready_at = ?, skip_reason = ?
    WHERE id = ? AND status = 'pending_verification'
  `).run(result.status, readyAt, skipReason, jobId);

  return update.changes === 1;
}

export function startCommentPublication(database: DatabaseSync, jobId: string) {
  const update = database.prepare(`
    UPDATE review_job SET publication_status = 'sending'
    WHERE id = ? AND status = 'queued' AND publication_status IS NULL AND comment_id IS NULL
  `).run(jobId);

  return update.changes === 1;
}

export function finishCommentPublication(
  database: DatabaseSync,
  jobId: string,
  result: { status: "published"; commentId: number } | { status: "unconfirmed" | "failed" },
) {
  const jobStatus = result.status === "failed" ? "failed" : "queued";
  const commentId = result.status === "published" ? result.commentId : null;

  database.prepare(`
    UPDATE review_job SET status = ?, publication_status = ?, comment_id = ?
    WHERE id = ? AND status = 'queued' AND publication_status = 'sending' AND comment_id IS NULL
  `).run(jobStatus, result.status, commentId, jobId);
}

export function endRepositoryAccess(
  database: DatabaseSync,
  installationId: number,
  repositoryIds: number[],
  removedAt: number,
) {
  database.prepare(`
    DELETE FROM github_repository
    WHERE installation_id = ? AND enabled_at < ? AND id IN (SELECT value FROM json_each(?))
  `).run(installationId, removedAt, JSON.stringify(repositoryIds));
}

export function saveEnabledRepositories(
  database: DatabaseSync,
  installationId: number | null,
  repositoryIds: number[],
  enabledAt: number,
) {
  if (installationId === null) {
    database.exec("DELETE FROM github_repository");

    return;
  }

  database.exec("BEGIN");

  try {
    database.prepare(`
      DELETE FROM github_repository
      WHERE installation_id != ? OR id NOT IN (SELECT value FROM json_each(?))
    `).run(installationId, JSON.stringify(repositoryIds));

    const insert = database.prepare(`
      INSERT INTO github_repository (id, installation_id, enabled_at) VALUES (?, ?, ?)
      ON CONFLICT(id) DO NOTHING
    `);

    for (const id of repositoryIds) {
      insert.run(id, installationId, enabledAt);
    }

    database.exec("COMMIT");
  } catch (error) {
    if (database.isTransaction) {
      database.exec("ROLLBACK");
    }

    throw error;
  }
}

function prepareDatabaseFile(path: string) {
  let file: number;
  let created: boolean;

  try {
    file = openSync(path, "wx", 0o600);
    created = true;
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "EEXIST")) {
      throw error;
    }

    file = openSync(path, "r+");
    created = false;
  }

  try {
    fchmodSync(file, 0o600);
  } finally {
    closeSync(file);
  }

  return created;
}

function protectAuxiliaryFiles(path: string) {
  for (const suffix of ["-wal", "-shm", "-journal"]) {
    try {
      chmodSync(path + suffix, 0o600);
    } catch (error) {
      if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) {
        throw error;
      }
    }
  }
}

function validateDatabase(database: DatabaseSync) {
  const application = database.prepare("PRAGMA application_id").get();
  const version = database.prepare("PRAGMA user_version").get()?.user_version;

  if (application?.application_id !== applicationId || version !== schemaVersion) {
    throw new Error("Unrecognized database or unsupported schema version.");
  }

  if (database.prepare("PRAGMA quick_check").get()?.quick_check !== "ok") {
    throw new Error("Database integrity check failed.");
  }

  database.prepare("SELECT id, password_hash FROM administrator LIMIT 1").get();
  database.prepare("SELECT token_digest, expires_at FROM admin_session LIMIT 1").get();

  database.prepare(`
    SELECT id, state_digest, session_token_digest, account_type, organization, webhook_url, expires_at
    FROM github_app_registration
    LIMIT 1
  `).get();

  database.prepare(`
    SELECT id, app_id, slug, name, owner_id, owner_login, owner_type, webhook_url, private_key, webhook_secret
    FROM github_app
    LIMIT 1
  `).get();
  database.prepare("SELECT id, installation_id, enabled_at FROM github_repository LIMIT 1").get();
  database.prepare(`
    SELECT id, delivery_id, source, installation_id, repository_id, owner, repo, pr_number,
           event_head_sha, status, skip_reason, accepted_at, ready_at, comment_id, review_id, publication_status
    FROM review_job
    LIMIT 1
  `).get();
}
