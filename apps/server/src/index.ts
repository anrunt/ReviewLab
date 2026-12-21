import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { readConfig } from "./config.js";
import { openDatabase } from "./database.js";

try {
  startServer();
} catch (error) {
  console.error(error instanceof Error ? error.message : "Could not start Review Lab.");
  process.exitCode = 1;
}

function startServer() {
  const { HOST, PORT, DATA_DIR } = readConfig();
  const database = openDatabase(DATA_DIR);
  const app = createApp(database);

  const server = serve({ fetch: app.fetch, hostname: HOST, port: PORT }, () => {
    console.log(`Review Lab API listening on ${HOST} port ${PORT}.`);
  });

  server.on("error", () => {
    console.error("Could not start the Review Lab API. Check HOST and PORT.");
    database.close();
    process.exitCode = 1;
  });

  server.on("close", () => database.close());
}
