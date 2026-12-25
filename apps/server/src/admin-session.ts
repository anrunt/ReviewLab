import { hash, randomBytes } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

export const adminSessionSeconds = 24 * 60 * 60;

export function createAdminSession() {
  const token = randomBytes(32).toString("base64url");

  return {
    token,
    digest: digestSessionToken(token),
    expiresAt: Date.now() + adminSessionSeconds * 1000,
  };
}

export function saveAdminSession(database: DatabaseSync, session: { digest: string; expiresAt: number }) {
  database.prepare("INSERT INTO admin_session (token_digest, expires_at) VALUES (?, ?)")
    .run(session.digest, session.expiresAt);
}

export function saveLoginSession(
  database: DatabaseSync,
  session: { digest: string; expiresAt: number },
  verifiedPasswordHash: string,
) {
  const result = database.prepare(`
    INSERT INTO admin_session (token_digest, expires_at)
    SELECT ?, ? FROM administrator WHERE id = 1 AND password_hash = ?
  `).run(session.digest, session.expiresAt, verifiedPasswordHash);

  return result.changes === 1;
}

export function hasAdminSession(database: DatabaseSync, token: string | undefined): boolean {
  return token !== undefined && sessionExpiresAt(database, token) > Date.now();
}

export function sessionExpiresAt(database: DatabaseSync, token: string) {
  const session = database.prepare("SELECT expires_at FROM admin_session WHERE token_digest = ?")
    .get(digestSessionToken(token));

  return typeof session?.expires_at === "number" ? session.expires_at : 0;
}

export function revokeAdminSession(database: DatabaseSync, token: string) {
  database.prepare("DELETE FROM admin_session WHERE token_digest = ?").run(digestSessionToken(token));
}

function digestSessionToken(token: string) {
  return hash("sha256", token, "hex");
}
