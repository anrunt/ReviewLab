import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { TestContext } from "node:test";
import { fauxProvider } from "@earendil-works/pi-ai/providers/faux";
import { ModelRuntime } from "@earendil-works/pi-coding-agent";

export async function saveTestOAuth(home: string, expires = Date.now() + 3_600_000) {
  const directory = join(home, ".local", "share", "reviewLab");
  const path = join(directory, "auth.json");

  const openai = {
    type: "oauth", access: "test-access", refresh: "test-refresh", expires,
    clientId: "test-client", scopes: ["chatgpt.tokens.use.direct"],
  };

  await mkdir(directory, { recursive: true, mode: 0o700 });
  await writeFile(path, JSON.stringify({ openai }), { flag: "wx", mode: 0o600 });

  return path;
}

export function useTestModel(tracker: TestContext["mock"]) {
  const faux = fauxProvider({ provider: "openai", models: [{ id: "gpt-6.1-sol", reasoning: true }] });
  const register = ModelRuntime.prototype.registerNativeProvider;

  tracker.method(ModelRuntime.prototype, "registerNativeProvider", function (this: ModelRuntime, provider: Parameters<typeof register>[0]) {
    register.call(this, { ...faux.provider, auth: provider.auth });
  });

  return faux;
}
