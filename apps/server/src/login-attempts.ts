import { verifyPassword } from "./password.js";

export class LoginAttempts {
  private failures: number[] = [];
  private pending = 0;

  async verify(password: string, passwordHash: string) {
    const now = performance.now();
    this.failures = this.failures.filter(time => now - time < 60_000);

    if (this.failures.length + this.pending >= 5) {
      const firstFailure = this.failures[0];
      const retryAfter = firstFailure === undefined ? 1 : Math.ceil((firstFailure + 60_000 - now) / 1000);

      return { status: "limited", retryAfter } as const;
    }

    this.pending++;

    try {
      if (!await verifyPassword(password, passwordHash)) {
        this.failures.push(performance.now());

        return { status: "incorrect" } as const;
      }

      return { status: "verified" } as const;
    } finally {
      this.pending--;
    }
  }
}
