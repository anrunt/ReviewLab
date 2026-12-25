import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { openaiProvider } from "@earendil-works/pi-ai/providers/openai";
import { CredentialSynchronizationError, ModelRuntime } from "@earendil-works/pi-coding-agent";

export { CredentialSynchronizationError };

export const supportedProviderIds: readonly string[] = [
  "anthropic",
  "openai",
  "openai-codex",
  "github-copilot",
  "openrouter",
];

export class OpenAILoginRequiredError extends Error {}

export class LogoutSynchronizationError extends Error {}

export async function getAuthStatus() {
  try {
    const runtime = await getModelRuntime();

    const credentials = await runtime.listCredentials({
      signal: AbortSignal.timeout(10_000),
    });

    return credentials
      .filter((credential) => supportedProviderIds.includes(credential.providerId))
      .map((credential) => {
        if (credential.type !== "oauth" && credential.type !== "api_key") {
          throw new Error("Invalid saved credential type.");
        }

        return {
          providerId: credential.providerId,
          name: runtime.getProvider(credential.providerId)?.name ?? credential.providerId,
          credentialType: credential.type,
        };
      });
  } catch {
    throw new Error("Failed to read authentication status. Check the application data directory, saved credentials and file permissions.");
  }
}

export async function logout(providerId: string) {
  if (!supportedProviderIds.includes(providerId)) {
    throw new Error(`Unsupported provider. Choose one of: ${supportedProviderIds.join(", ")}.`);
  }

  try {
    const runtime = await getModelRuntime();

    const credentials = await runtime.listCredentials({
      signal: AbortSignal.timeout(10_000),
    });

    const hasSavedCredentials = credentials.some((entry) => entry.providerId === providerId);

    if (!hasSavedCredentials) {
      return false;
    }

    await runtime.logout(providerId, { signal: AbortSignal.timeout(10_000) });

    return true;
  } catch (error) {
    if (error instanceof CredentialSynchronizationError) {
      throw new LogoutSynchronizationError("Local credentials were removed, but runtime synchronization did not complete.");
    }

    throw new Error("Failed to clear local credentials. Check the application data directory, saved credentials and file permissions.");
  }
}

export async function getConversationModelRuntime(signal: AbortSignal) {
  let runtime: ModelRuntime;
  let hasOAuth: boolean;

  try {
    runtime = await getModelRuntime(signal);

    const provider = openaiProvider();

    if (!provider.auth.oauth) {
      throw new Error("OpenAI OAuth is unavailable.");
    }

    runtime.registerNativeProvider({
      ...provider,
      auth: { oauth: provider.auth.oauth },
    });

    const credentials = await runtime.listCredentials({ signal });
    hasOAuth = credentials.some((entry) => entry.providerId === "openai" && entry.type === "oauth");
  } catch {
    signal.throwIfAborted();
    throw new Error("Failed to prepare OpenAI OAuth access. Check the application data directory and permissions.");
  }

  if (!hasOAuth) {
    throw new OpenAILoginRequiredError("Conversation requires saved OpenAI ChatGPT OAuth credentials. API keys will not be used.");
  }

  try {
    const resolved = await runtime.getAuth("openai", { signal });

    if (resolved?.source !== "OAuth") {
      throw new Error("OpenAI OAuth is no longer available.");
    }
  } catch {
    signal.throwIfAborted();
    throw new OpenAILoginRequiredError("Failed to resolve or refresh OpenAI OAuth credentials. No API-key fallback was used.");
  }

  return runtime;
}

export async function getModelRuntime(signal?: AbortSignal) {
  const runtime = await ModelRuntime.create({
    authPath: join(getDataDir(), "auth.json"),
    modelsPath: null,
    refreshOnCreate: false,
    signal,
  });

  return runtime;
}

export function getInstallationId() {
  const dataDir = getDataDir();
  const idPath = join(dataDir, "installation-id");
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });

  try {
    writeFileSync(idPath, randomUUID(), { flag: "wx", mode: 0o600 });
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "EEXIST")) {
      throw error;
    }
  }

  const id = readFileSync(idPath, "utf8").trim();

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    throw new Error("Invalid installation ID.");
  }

  return id;
}

export function getDataDir() {
  const configured = process.env.DATA_DIR;

  if (configured === undefined) {
    return join(homedir(), ".local", "share", "reviewLab");
  }

  const trimmed = configured.trim();

  if (trimmed.length === 0 || trimmed.includes("\0")) {
    throw new Error("Invalid DATA_DIR. Set a non-empty directory path or unset DATA_DIR.");
  }

  return resolve(trimmed);
}
