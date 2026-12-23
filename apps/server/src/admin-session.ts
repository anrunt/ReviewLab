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

export function hasAdminSession(database: DatabaseSync, token: string | undefined): boolean {
  if (!token) {
    return false;
  }

  const session = database.prepare("SELECT 1 FROM admin_session WHERE token_digest = ? AND expires_at > ?")
    .get(digestSessionToken(token), Date.now());

  return session !== undefined;
}

export function revokeAdminSession(database: DatabaseSync, token: string) {
  database.prepare("DELETE FROM admin_session WHERE token_digest = ?").run(digestSessionToken(token));
}

function digestSessionToken(token: string) {
  return hash("sha256", token, "hex");
}
