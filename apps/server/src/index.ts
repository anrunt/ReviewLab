import { serve } from "@hono/node-server";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { createApp } from "./app.js";
import { readConfig } from "./config.js";
import { hasAdministrator, openDatabase } from "./database.js";
import { Setup } from "./setup.js";

try {
  startServer();
} catch (error) {
  console.error(error instanceof Error ? error.message : "Could not start Review Lab.");
  process.exitCode = 1;
}

function startServer() {
  const useVite = process.argv.includes("--vite");
  const { HOST, PORT, DATA_DIR, PUBLIC_URL } = readConfig(useVite);
  const webRoot = resolve(import.meta.dirname, "../../web/dist");

  if (!useVite && !existsSync(join(webRoot, "index.html"))) {
    throw new Error("Missing Review Lab panel. Run pnpm build:web before pnpm start.");
  }

  const database = openDatabase(DATA_DIR);
  const setup = new Setup(DATA_DIR);
  const app = createApp(database, PUBLIC_URL, setup, useVite ? undefined : webRoot);

  const server = serve({ fetch: app.fetch, hostname: HOST, port: PORT }, () => {
    try {
      const setupDetails = setup.start(hasAdministrator(database), PUBLIC_URL);

      if (setupDetails) {
        console.log(setupDetails);
      }

      console.log(`Review Lab: ${PUBLIC_URL.origin}`);
    } catch {
      console.error("Could not initialize setup. Check the database and DATA_DIR permissions.");
      server.close();
      process.exitCode = 1;
    }
  });

  server.on("error", () => {
    console.error("Could not start the Review Lab API. Check HOST and PORT.");
    database.close();
    process.exitCode = 1;
  });

  server.on("close", () => database.close());
}
