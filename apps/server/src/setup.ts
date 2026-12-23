import { hash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const codeLifetimeMs = 15 * 60_000;

export const setupSessionSeconds = 10 * 60;

const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

type Verification =
  | { status: "unavailable" | "incorrect" }
  | { status: "limited"; retryAfter: number }
  | { status: "verified"; token: string };

export class Setup {
  private readonly path: string;
  private code?: { digest: Buffer; expiresAt: number; timer: NodeJS.Timeout };
  private session?: { digest: Buffer; expiresAt: number };
  private failures: number[] = [];

  constructor(dataDir: string) {
    this.path = join(dataDir, "setup-code");
  }

  start(configured: boolean, publicUrl: URL, showSetupDetails: boolean) {
    rmSync(this.path, { force: true });

    if (configured) {
      return;
    }

    const code = generateCode();
    const expiresAt = Date.now() + codeLifetimeMs;
    const link = new URL("/setup", publicUrl);
    link.hash = `code=${code}`;
    const details = `Open ${link.href}\nSetup code: ${code}\nExpires at: ${new Date(expiresAt).toISOString()}`;

    writeFileSync(this.path, details + "\n", { mode: 0o600, flag: "wx" });

    const timer = setTimeout(() => this.removeCode(), codeLifetimeMs).unref();
    this.code = { digest: codeDigest(code), expiresAt, timer };

    if (showSetupDetails) {
      console.log(details);
    }

    console.log(`Read the setup code from ${this.path}`);
  }

  verify(code: string): Verification {
    const now = Date.now();

    if (!this.code || now >= this.code.expiresAt) {
      return { status: "unavailable" };
    }

    this.failures = this.failures.filter(time => now - time < 60_000);
    const firstFailure = this.failures[0];

    if (this.failures.length >= 3 && firstFailure !== undefined) {
      return { status: "limited", retryAfter: Math.ceil((firstFailure + 60_000 - now) / 1000) };
    }

    if (!timingSafeEqual(this.code.digest, codeDigest(code))) {
      this.failures.push(now);

      return { status: "incorrect" };
    }

    this.removeCode();

    const token = randomBytes(32).toString("base64url");
    this.session = { digest: hash("sha256", token, "buffer"), expiresAt: now + setupSessionSeconds * 1000 };

    return { status: "verified", token };
  }

  hasSession(token: string | undefined) {
    if (!token || !this.session || Date.now() >= this.session.expiresAt) {
      return false;
    }

    return timingSafeEqual(this.session.digest, hash("sha256", token, "buffer"));
  }

  endSession() {
    this.session = undefined;
  }

  private removeCode() {
    clearTimeout(this.code?.timer);
    this.code = undefined;

    try {
      rmSync(this.path, { force: true });
    } catch {
      console.error("Could not remove the invalidated setup code file. Check DATA_DIR permissions.");
    }
  }
}

function generateCode() {
  const groups = [];

  for (let group = 0; group < 4; group++) {
    let characters = "";

    for (let index = 0; index < 4; index++) {
      characters += alphabet[randomInt(alphabet.length)];
    }

    groups.push(characters);
  }

  return groups.join("-");
}

function codeDigest(code: string) {
  return hash("sha256", code.trim().replaceAll("-", "").toUpperCase(), "buffer");
}
