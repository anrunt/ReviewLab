import { z } from "zod";

export async function loadStatus() {
  try {
    const response = await fetch("/api/auth/status", { signal: AbortSignal.timeout(10000) });

    if (!response.ok) {
      return null;
    }

    return z.object({
      configured: z.boolean(),
      authenticated: z.boolean(),
      setupInProgress: z.boolean(),
    }).parse(await response.json());
  } catch {
    return null;
  }
}
