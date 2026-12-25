import { chmodSync, closeSync, fchmodSync, mkdirSync, openSync, statSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { saveAdminSession } from "./admin-session.js";

const applicationId = 0x524C4142;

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
        PRAGMA application_id = ${applicationId};
        PRAGMA user_version = 2;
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
  const version = database.prepare("PRAGMA user_version").get();

  if (application?.application_id !== applicationId || version?.user_version !== 2) {
    throw new Error("Unrecognized database or unsupported schema version.");
  }

  if (database.prepare("PRAGMA quick_check").get()?.quick_check !== "ok") {
    throw new Error("Database integrity check failed.");
  }

  database.prepare("SELECT id, password_hash FROM administrator LIMIT 1").get();
  database.prepare("SELECT token_digest, expires_at FROM admin_session LIMIT 1").get();
}
