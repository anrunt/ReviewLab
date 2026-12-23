import { chmodSync, closeSync, fchmodSync, mkdirSync, openSync, statSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { saveAdminSession } from "./admin-session.js";

const applicationId = 0x524C4142;

const schemaVersion = 3;

const gitHubAppTablesSql = `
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
    html_url TEXT NOT NULL,
    owner_id INTEGER NOT NULL,
    owner_login TEXT NOT NULL,
    owner_type TEXT NOT NULL CHECK (owner_type IN ('User', 'Organization')),
    webhook_url TEXT NOT NULL,
    private_key TEXT NOT NULL,
    webhook_secret TEXT NOT NULL,
    created_at TEXT NOT NULL
  ) STRICT;
`;

const gitHubAppSummaryRowSchema = z.object({
  app_id: z.number().int().positive(),
  slug: z.string().min(1),
  name: z.string().min(1),
  html_url: z.string().min(1),
  owner_id: z.number().int().positive(),
  owner_login: z.string().min(1),
  owner_type: z.enum(["User", "Organization"]),
  webhook_url: z.string().min(1),
  created_at: z.string().min(1),
});

const gitHubAppCredentialsRowSchema = gitHubAppSummaryRowSchema.extend({
  private_key: z.string().min(1),
  webhook_secret: z.string().min(1),
});

const consumedRegistrationRowSchema = z.discriminatedUnion("account_type", [
  z.object({
    account_type: z.literal("personal"),
    organization: z.null(),
    webhook_url: z.string().min(1),
  }),
  z.object({
    account_type: z.literal("organization"),
    organization: z.string().min(1),
    webhook_url: z.string().min(1),
  }),
]);

export type GitHubAppSummary = {
  appId: number;
  slug: string;
  name: string;
  htmlUrl: string;
  ownerId: number;
  ownerLogin: string;
  ownerType: "User" | "Organization";
  webhookUrl: string;
  createdAt: string;
};

export type GitHubAppCredentials = GitHubAppSummary & {
  privateKey: string;
  webhookSecret: string;
};

export type NewGitHubAppRegistration =
  | {
    stateDigest: string;
    sessionTokenDigest: string;
    accountType: "personal";
    organization: null;
    webhookUrl: string;
    expiresAt: number;
  }
  | {
    stateDigest: string;
    sessionTokenDigest: string;
    accountType: "organization";
    organization: string;
    webhookUrl: string;
    expiresAt: number;
  };

export type ConsumedGitHubAppRegistration =
  | {
    accountType: "personal";
    organization: null;
    webhookUrl: string;
  }
  | {
    accountType: "organization";
    organization: string;
    webhookUrl: string;
  };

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
    database = new DatabaseSync(path);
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
        ${gitHubAppTablesSql}
        PRAGMA application_id = ${applicationId};
        PRAGMA user_version = ${schemaVersion};
        COMMIT;
      `);
    } else {
      validateAndMigrateDatabase(database);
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

export function getGitHubAppSummary(database: DatabaseSync): GitHubAppSummary | undefined {
  const row = database.prepare(`
    SELECT app_id, slug, name, html_url, owner_id, owner_login, owner_type, webhook_url, created_at
    FROM github_app
    WHERE id = 1
  `).get();

  if (!row) {
    return undefined;
  }

  const parsed = gitHubAppSummaryRowSchema.parse(row);

  return {
    appId: parsed.app_id,
    slug: parsed.slug,
    name: parsed.name,
    htmlUrl: parsed.html_url,
    ownerId: parsed.owner_id,
    ownerLogin: parsed.owner_login,
    ownerType: parsed.owner_type,
    webhookUrl: parsed.webhook_url,
    createdAt: parsed.created_at,
  };
}

export function getGitHubAppCredentials(database: DatabaseSync): GitHubAppCredentials | undefined {
  const row = database.prepare(`
    SELECT app_id, slug, name, html_url, owner_id, owner_login, owner_type, webhook_url, private_key, webhook_secret, created_at
    FROM github_app
    WHERE id = 1
  `).get();

  if (!row) {
    return undefined;
  }

  const parsed = gitHubAppCredentialsRowSchema.parse(row);

  return {
    appId: parsed.app_id,
    slug: parsed.slug,
    name: parsed.name,
    htmlUrl: parsed.html_url,
    ownerId: parsed.owner_id,
    ownerLogin: parsed.owner_login,
    ownerType: parsed.owner_type,
    webhookUrl: parsed.webhook_url,
    privateKey: parsed.private_key,
    webhookSecret: parsed.webhook_secret,
    createdAt: parsed.created_at,
  };
}

export function saveGitHubAppRegistration(
  database: DatabaseSync,
  registration: NewGitHubAppRegistration,
): boolean {
  database.exec("BEGIN");

  try {
    if (hasGitHubApp(database)) {
      database.exec("ROLLBACK");

      return false;
    }

    database.prepare(`
      INSERT INTO github_app_registration (
        id,
        state_digest,
        session_token_digest,
        account_type,
        organization,
        webhook_url,
        expires_at
      ) VALUES (1, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        state_digest = excluded.state_digest,
        session_token_digest = excluded.session_token_digest,
        account_type = excluded.account_type,
        organization = excluded.organization,
        webhook_url = excluded.webhook_url,
        expires_at = excluded.expires_at
    `).run(
      registration.stateDigest,
      registration.sessionTokenDigest,
      registration.accountType,
      registration.organization,
      registration.webhookUrl,
      registration.expiresAt,
    );

    database.exec("COMMIT");

    return true;
  } catch (error) {
    if (database.isTransaction) {
      database.exec("ROLLBACK");
    }

    throw error;
  }
}

export function consumeGitHubAppRegistration(
  database: DatabaseSync,
  stateDigest: string,
  sessionTokenDigest: string,
  now: number,
): ConsumedGitHubAppRegistration | undefined {
  const row = database.prepare(`
    DELETE FROM github_app_registration
    WHERE id = 1
      AND state_digest = ?
      AND session_token_digest = ?
      AND expires_at > ?
    RETURNING account_type, organization, webhook_url
  `).get(stateDigest, sessionTokenDigest, now);

  if (!row) {
    return undefined;
  }

  const parsed = consumedRegistrationRowSchema.parse(row);

  if (parsed.account_type === "organization") {
    return {
      accountType: "organization",
      organization: parsed.organization,
      webhookUrl: parsed.webhook_url,
    };
  }

  return {
    accountType: "personal",
    organization: null,
    webhookUrl: parsed.webhook_url,
  };
}

export function saveGitHubApp(database: DatabaseSync, app: GitHubAppCredentials): boolean {
  database.exec("BEGIN");

  try {
    const result = database.prepare(`
      INSERT INTO github_app (
        id,
        app_id,
        slug,
        name,
        html_url,
        owner_id,
        owner_login,
        owner_type,
        webhook_url,
        private_key,
        webhook_secret,
        created_at
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO NOTHING
    `).run(
      app.appId,
      app.slug,
      app.name,
      app.htmlUrl,
      app.ownerId,
      app.ownerLogin,
      app.ownerType,
      app.webhookUrl,
      app.privateKey,
      app.webhookSecret,
      app.createdAt,
    );

    if (result.changes === 0) {
      database.exec("ROLLBACK");

      return false;
    }

    database.prepare("DELETE FROM github_app_registration").run();
    database.exec("COMMIT");

    return true;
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

function validateAndMigrateDatabase(database: DatabaseSync) {
  const application = database.prepare("PRAGMA application_id").get();
  const version = database.prepare("PRAGMA user_version").get()?.user_version;

  if (application?.application_id !== applicationId || (version !== 2 && version !== schemaVersion)) {
    throw new Error("Unrecognized database or unsupported schema version.");
  }

  if (database.prepare("PRAGMA quick_check").get()?.quick_check !== "ok") {
    throw new Error("Database integrity check failed.");
  }

  validateV2Tables(database);

  if (version === 2) {
    migrateV2ToV3(database);
  }

  validateV3Tables(database);
}

function validateV2Tables(database: DatabaseSync) {
  database.prepare("SELECT id, password_hash FROM administrator LIMIT 1").get();
  database.prepare("SELECT token_digest, expires_at FROM admin_session LIMIT 1").get();
}

function migrateV2ToV3(database: DatabaseSync) {
  database.exec("BEGIN");

  try {
    database.exec(`
      ${gitHubAppTablesSql}
      PRAGMA user_version = ${schemaVersion};
    `);
    database.exec("COMMIT");
  } catch (error) {
    if (database.isTransaction) {
      database.exec("ROLLBACK");
    }

    throw error;
  }
}

function validateV3Tables(database: DatabaseSync) {
  database.prepare(`
    SELECT id, state_digest, session_token_digest, account_type, organization, webhook_url, expires_at
    FROM github_app_registration
    LIMIT 1
  `).get();

  database.prepare(`
    SELECT id, app_id, slug, name, html_url, owner_id, owner_login, owner_type, webhook_url, private_key, webhook_secret, created_at
    FROM github_app
    LIMIT 1
  `).get();
}
