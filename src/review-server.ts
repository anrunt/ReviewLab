import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, stat } from "node:fs/promises";
import { createConnection, createServer, type Server, type Socket } from "node:net";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";
import { getDataDir } from "./auth.js";
import { openReviewHarness } from "./conversation.js";
import { reviewReportSchema, type ReviewReport } from "./review-report.js";
import { prepareReviewInput, runReview } from "./review.js";

const STARTUP_TIMEOUT_MS = 5_000;

const requestSchema = z.strictObject({ type: z.literal("review"), url: z.string() });

const responseSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("stderr"), message: z.string() }),
  z.strictObject({ type: z.literal("report"), report: reviewReportSchema }),
  z.strictObject({ type: z.literal("exit"), code: z.literal([0, 1]) }),
]);

type ReviewEvent = Exclude<z.infer<typeof responseSchema>, { type: "exit" }>;

export async function requestReview(url: string, cliEntry: string, receive: (event: ReviewEvent) => Promise<void>) {
  const address = await getServerAddress();
  const socket = await connectOrStart(address, cliEntry);
  const lines = createInterface({ input: socket, crlfDelay: Infinity });

  const cancel = () => {
    if (socket.writable) {
      socket.write("cancel\n");
    }
  };

  socket.on("error", () => socket.destroy());
  socket.once("close", () => lines.close());
  lines.on("error", () => lines.close());
  process.on("SIGINT", cancel);
  process.on("SIGTERM", cancel);

  try {
    socket.write(`${JSON.stringify({ type: "review", url })}\n`);

    for await (const line of lines) {
      const event = decodeResponse(line);

      if (event.type === "exit") {
        return event.code;
      }

      await receive(event);
    }

    throw new Error("Review server disconnected before it reported the result.");
  } finally {
    process.off("SIGINT", cancel);
    process.off("SIGTERM", cancel);
    lines.close();
    socket.destroy();
  }
}

export async function serveReview() {
  const address = await getServerAddress();
  const server = createServer();

  try {
    const socket = await acceptReviewConnection(server, address);
    const controller = new AbortController();
    const lines = createInterface({ input: socket, crlfDelay: Infinity });

    const writeDiagnostic = (message: string) => sendEvent(socket, { type: "stderr", message });

    socket.on("error", () => socket.destroy());
    socket.once("close", () => lines.close());
    lines.on("error", () => lines.close());
    lines.on("line", (line) => {
      if (line === "cancel") {
        controller.abort();
      }
    });
    socket.setTimeout(STARTUP_TIMEOUT_MS, () => socket.destroy());

    let resources: Awaited<ReturnType<typeof openReviewHarness>> | undefined;
    let report: ReviewReport | undefined;
    let code: 0 | 1 = 1;

    try {
      const line = await new Promise<string | undefined>((resolve) => {
        lines.once("line", resolve);
        lines.once("close", () => resolve(undefined));
      });

      socket.setTimeout(0);

      if (line === undefined) {
        return;
      }

      const { url } = decodeRequest(line);
      const prepared = await prepareReviewInput(url, writeDiagnostic);

      if (!prepared) {
        return;
      }

      if (controller.signal.aborted) {
        throw new Error("Conversation cancelled.");
      }

      resources = await openReviewHarness();
      report = await runReview(prepared, resources, writeDiagnostic, controller.signal);
      code = 0;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to run review conversation.";
      writeDiagnostic(`Error: ${message}`);
    } finally {
      if (resources) {
        try {
          await resources.close();
        } catch (error) {
          const message = error instanceof Error ? error.message : "Failed to close the prepared conversation.";
          writeDiagnostic(`Error: ${message}`);
          code = 1;
        }
      }

      if (report) {
        sendEvent(socket, { type: "report", report });
      }

      lines.close();

      if (!socket.destroyed) {
        socket.end(`${JSON.stringify({ type: "exit", code })}\n`);
      }
    }
  } finally {
    if (server.listening) {
      server.close();
    }
  }
}

function acceptReviewConnection(server: Server, address: string) {
  return new Promise<Socket>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("No client connected to the review server.")), STARTUP_TIMEOUT_MS);

    server.once("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    server.once("connection", (connection) => {
      clearTimeout(timeout);
      server.on("connection", (other) => {
        other.on("error", () => other.destroy());
        sendEvent(other, { type: "stderr", message: "Error: The review server is already handling a request." });
        other.end(`${JSON.stringify({ type: "exit", code: 1 })}\n`);
      });
      resolve(connection);
    });
    server.listen(address);
  });
}

async function getServerAddress() {
  const directory = getDataDir();
  await mkdir(directory, { recursive: true, mode: 0o700 });

  if (((await stat(directory)).mode & 0o077) !== 0) {
    throw new Error("The application data directory must be private (permissions 0700) before starting the review server.");
  }

  return join(directory, "review.sock");
}

async function connectOrStart(address: string, cliEntry: string) {
  const existing = await connect(address);

  if (existing) {
    return existing;
  }

  const child = spawn(process.execPath, [...process.execArgv, cliEntry, "review-server"], {
    detached: true,
    stdio: "ignore",
  });

  await once(child, "spawn");
  child.unref();

  const deadline = Date.now() + STARTUP_TIMEOUT_MS;

  while (Date.now() < deadline) {
    const socket = await connect(address);

    if (socket) {
      return socket;
    }

    await delay(50);
  }

  throw new Error("The review server did not start listening. Check the application data directory and try again.");
}

async function connect(address: string) {
  const socket = createConnection(address);

  try {
    await once(socket, "connect");

    return socket;
  } catch (error) {
    if (error instanceof Error && "code" in error && (error.code === "ENOENT" || error.code === "ECONNREFUSED")) {
      return undefined;
    }

    throw new Error("Could not connect to the review server.");
  }
}

function sendEvent(socket: Socket, event: ReviewEvent) {
  if (!socket.destroyed) {
    socket.write(`${JSON.stringify(event)}\n`);
  }
}

function decodeRequest(line: string) {
  try {
    return requestSchema.parse(JSON.parse(line));
  } catch {
    throw new Error("Invalid request to the review server.");
  }
}

function decodeResponse(line: string) {
  try {
    return responseSchema.parse(JSON.parse(line));
  } catch {
    throw new Error("The review server sent an invalid response.");
  }
}
