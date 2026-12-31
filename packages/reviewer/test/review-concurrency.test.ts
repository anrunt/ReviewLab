import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { on, once } from "node:events";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { mock, test, type TestContext } from "node:test";
import { fauxAssistantMessage, fauxProvider, fauxToolCall } from "@earendil-works/pi-ai/providers/faux";
import { ModelRuntime } from "@earendil-works/pi-coding-agent";
import { generateReviewId, resumeReview, reviewIdSchema, runReview, type ReviewId, type ReviewReport } from "../src/index.js";
import { getReviewPaths } from "../src/review-paths.js";
import { startReviewGitHub } from "./github.js";

type Mode = "hold" | "resume" | "locked" | "cancel-analysis" | "cancel-snapshot" | "timeout";

const mode = process.argv[2];

if (mode === "hold" || mode === "resume" || mode === "locked" || mode === "cancel-analysis" || mode === "cancel-snapshot" || mode === "timeout") {
  await runWorker(mode, reviewIdSchema.parse(process.argv[3]));
} else {
  test("review:concurrent-resume", async (t) => {
    await scenario(t, async (start) => {
      const reviewId = generateReviewId();
      const owner = start("hold", reviewId);

      await owner.event("model-started");

      const contender = start("locked", reviewId);

      await contender.event("locked");
      await contender.exit();
      owner.send("release");
      await owner.event("completed");
      await owner.exit();
    });
  });

  test("review:parallel-reviews", async (t) => {
    await scenario(t, async (start) => {
      assert.equal(await observeOverlap(start, false), true);
      assert.equal(await observeOverlap(start, true), false);
      t.diagnostic("Overlap check rejects the serialized control run");
    });
  });

  test("review:lock-release", async (t) => {
    await scenario(t, async (start) => {
      const reviewId = generateReviewId();
      const owner = start("hold", reviewId);

      await owner.event("model-started");
      assert.ok(owner.child.kill("SIGKILL"));
      await owner.exit("SIGKILL");

      const successor = start("resume", reviewId);

      await successor.event("completed");
      await successor.exit();
    });
  });

  for (const [mode, expectedEvent] of [
    ["cancel-analysis", "model-started"],
    ["cancel-snapshot", "snapshot-started"],
    ["timeout", "model-started"],
  ] as const) {
    test(`review:${mode}`, async (t) => {
      await scenario(t, async (start) => {
        const reviewId = generateReviewId();
        const owner = start(mode, reviewId);

        await owner.event(expectedEvent);
        owner.send("cancel");
        await owner.event("aborted");
        await owner.event(mode === "timeout" ? "timed-out" : "interrupted");
        await owner.exit();

        const successor = start("resume", reviewId);

        await successor.event("completed");
        await successor.exit();
      });
    });
  }
}

async function scenario(t: TestContext, run: (start: (mode: Mode, reviewId: ReviewId) => ReturnType<typeof startWorker>) => Promise<void>) {
  const home = await mkdtemp(join(tmpdir(), "review-process-"));
  const workers: ReturnType<typeof startWorker>[] = [];

  try {
    await run((mode, reviewId) => {
      const worker = startWorker(t, home, mode, reviewId);

      workers.push(worker);

      return worker;
    });
  } finally {
    await Promise.all(workers.map((worker) => worker.cleanup()));
    await rm(home, { recursive: true, force: true });
  }
}

async function observeOverlap(start: (mode: Mode, reviewId: ReviewId) => ReturnType<typeof startWorker>, serial: boolean) {
  const events: string[] = [];
  const first = start("hold", generateReviewId());

  await first.event("model-started");

  if (serial) {
    first.send("release");
    await first.event("completed");
    events.push("first-completed");
  }

  const second = start("hold", generateReviewId());

  await second.event("model-started");
  events.push("second-started");

  if (!serial) {
    first.send("release");
    await first.event("completed");
    events.push("first-completed");
  }

  second.send("release");
  await second.event("completed");
  await Promise.all([first.exit(), second.exit()]);

  return events.indexOf("second-started") < events.indexOf("first-completed");
}

function startWorker(t: TestContext, home: string, mode: Mode, reviewId: ReviewId) {
  const child = fork(import.meta.filename, [mode, reviewId], {
    execArgv: ["--import", "tsx"],
    env: { HOME: home, PATH: process.env.PATH },
  });

  const closed = once(child, "close");
  const deadline = AbortSignal.timeout(20_000);
  const messages = on(child, "message", { close: ["close"], signal: deadline });
  const stop = () => child.kill("SIGKILL");

  deadline.addEventListener("abort", stop);
  t.diagnostic(`${mode} pid=${child.pid} review=${reviewId} started`);

  return {
    child,
    async event(expected: string) {
      const next = await messages.next();

      assert.ok(!next.done, `${mode} exited before ${expected}`);
      assert.deepEqual(next.value[0], { event: expected, reviewId });
      t.diagnostic(`${mode} pid=${child.pid} review=${reviewId} ${expected}`);
    },
    send(command: string) {
      t.diagnostic(`${mode} pid=${child.pid} review=${reviewId} signal=${command}`);
      child.send(command);
    },
    async exit(signal?: NodeJS.Signals) {
      const [code, actualSignal] = await closed;

      assert.ok(!deadline.aborted, `${mode} timed out before exit`);
      assert.deepEqual([code, actualSignal], signal ? [null, signal] : [0, null]);
      t.diagnostic(`${mode} pid=${child.pid} review=${reviewId} closed code=${code} signal=${actualSignal}`);
    },
    async cleanup() {
      if (child.exitCode === null && child.signalCode === null) {
        stop();
      }

      await closed;
      await messages.return?.();
      deadline.removeEventListener("abort", stop);
    },
  };
}

async function runWorker(mode: Mode, reviewId: ReviewId) {
  const controller = new AbortController();
  let disconnected: Promise<unknown> | undefined;

  await using github = await startReviewGitHub(homedir(), {
    repo: `example-${reviewId}`,
    title: reviewId,
    after: `${reviewId}\n`,
    serveArchive: mode === "cancel-snapshot" ? response => {
      disconnected = once(response, "close", { signal: AbortSignal.timeout(5000) });
      emit({ event: "snapshot-started", reviewId });
    } : undefined,
  });

  const report: ReviewReport = { summary: reviewId, findings: [], limitations: "" };
  const options = { reviewId, ...github.options, signal: controller.signal };
  const timeouts: AbortController[] = [];

  if (mode === "timeout") {
    const timeout = AbortSignal.timeout;

    mock.method(AbortSignal, "timeout", (milliseconds: number) => {
      if (milliseconds !== 150_000) {
        return timeout(milliseconds);
      }

      const timer = new AbortController();

      timeouts.push(timer);

      return timer.signal;
    });
  }

  process.on("message", (command) => {
    if (command !== "cancel") {
      return;
    }

    if (mode === "timeout") {
      const latest = timeouts.at(-1);

      assert.ok(latest, "Analysis timeout was not armed");
      latest.abort(new DOMException("Synthetic analysis timeout", "TimeoutError"));
    } else {
      controller.abort();
    }
  });

  const faux = mockModel(mode, reviewId, report);

  const result = mode === "resume" || mode === "locked"
    ? await resumeReview(options)
    : await runReview({ ...options, owner: "owner", repo: `example-${reviewId}`, prNumber: 1, systemPrompt: "Submit a report." });

  const { databasePath, snapshotPath } = getReviewPaths(reviewId);

  assert.ok((await stat(databasePath)).isFile());

  switch (mode) {
    case "locked":
      assert.deepEqual(github.requests, []);
      assert.equal(faux.state.callCount, 0);
      assert.equal(result.status, "failed");
      assert.match(result.error.message, /already running/);
      emit({ event: "locked", reviewId });

      break;

    case "cancel-analysis":
      assert.equal(faux.state.callCount, 1);
      assert.equal(result.status, "interrupted");
      emit({ event: "interrupted", reviewId });

      break;

    case "cancel-snapshot":
      assert.ok(disconnected);
      await disconnected;
      assert.equal(faux.state.callCount, 0);
      assert.equal(result.status, "interrupted");
      emit({ event: "aborted", reviewId });
      emit({ event: "interrupted", reviewId });

      break;

    case "timeout":
      assert.equal(faux.state.callCount, 1);
      assert.equal(result.status, "failed");
      assert.match(result.error.message, /exceeded.*time limit/);
      emit({ event: "timed-out", reviewId });

      break;

    default:
      assert.equal(faux.state.callCount, 1);
      assert.deepEqual(result, { status: "completed", reviewId, report, warnings: [] });
      await assert.rejects(stat(snapshotPath), { code: "ENOENT" });
      emit({ event: "completed", reviewId });
  }

  process.disconnect?.();
}

function mockModel(mode: Mode, reviewId: ReviewId, report: ReviewReport) {
  const faux = fauxProvider({ provider: "openai", models: [{ id: "gpt-6.1-sol", reasoning: true }] });
  const register = ModelRuntime.prototype.registerNativeProvider;

  mock.method(ModelRuntime.prototype, "registerNativeProvider", function (this: ModelRuntime) {
    register.call(this, faux.provider);
  });
  mock.method(ModelRuntime.prototype, "listCredentials", async () => [{ providerId: "openai", type: "oauth" }]);
  mock.method(ModelRuntime.prototype, "getAuth", async () => ({ source: "OAuth", auth: {} }));
  faux.setResponses([async (transcript, options) => {
    const { snapshotPath } = getReviewPaths(reviewId);

    assert.match(JSON.stringify(transcript), new RegExp(reviewId));
    assert.equal(await readFile(join(snapshotPath, "greeting.txt"), "utf8"), `${reviewId}\n`);

    if (mode === "hold" || mode === "cancel-analysis" || mode === "timeout") {
      assert.ok(options?.signal);

      const gate = abortableGate(options.signal, mode === "hold", () => emit({ event: "aborted", reviewId }));

      emit({ event: "model-started", reviewId });
      await gate;
    }

    return fauxAssistantMessage(fauxToolCall("submit_review_report", report), { stopReason: "toolUse" });
  }]);

  return faux;
}

function abortableGate(signal: AbortSignal, allowRelease: boolean, aborted: () => void) {
  return new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      process.off("message", onMessage);
      aborted();
      reject(signal.reason);
    };

    const onMessage = (command: string) => {
      if (allowRelease && command === "release") {
        signal.removeEventListener("abort", onAbort);
        process.off("message", onMessage);
        resolve();
      }
    };

    signal.addEventListener("abort", onAbort, { once: true });
    process.on("message", onMessage);
  });
}

function emit(message: { event: string; reviewId: ReviewId }) {
  assert.ok(process.send);
  process.send(message);
}
