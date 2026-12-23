import { redirect } from "@tanstack/react-router";
import { z } from "zod";

export async function loadSetupStatus() {
  const status = await loadStatus();

  if (status?.configured) {
    throw redirect({ to: status.authenticated ? "/" : "/login", replace: true });
  }

  return status;
}

export async function loadConfiguredStatus() {
  const status = await loadStatus();

  if (status && !status.configured) {
    throw redirect({ to: status.setupInProgress ? "/setup/password" : "/setup", replace: true });
  }

  return status;
}

async function loadStatus() {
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
