import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { getAuthStatus, logout, LogoutSynchronizationError, OpenAILoginRequiredError } from './auth.js';
import { ReviewConversation } from './conversation.js';
import { login } from './login.js';
import { generateReviewId, reviewIdSchema, type ReviewId } from './review-paths.js';
import type { ReviewReport } from './review-report.js';
import type { ReviewResult, ReviewWarning } from './review-result.js';
import { cleanupReviewSnapshot, prepareReviewSnapshot, runReview } from './run-review.js';

let args: ReturnType<typeof parseArgs>;

try {
  args = parseArgs({
    allowPositionals: true,
    strict: true,
    options: {
      help: {
        type: 'boolean',
        short: 'h',
      },
    },
  });

} catch (error) {
  const message = error instanceof Error
    ? error.message
    : "Failed to parse command-line arguments.";

  console.error(`Error: ${message}`);
  console.error("Run pnpm dev --help for usage.");
  process.exit(1);
}

if (args.values.help) {
  console.log(`
      Usage: pnpm dev <command>
      Commands:
      review <PR_URL>  Start a new pull request review.
      resume <reviewId>  Resume a review by UUID or print its saved report.
      auth login      Sign in to a model provider using OAuth.
      auth status     Show saved credential status for supported providers.
      auth logout <provider>  Remove local credentials for a supported provider.

      Options:
      -h, --help      Show this help message.

      Example:
      pnpm dev review https://github.com/octocat/hello-world/pull/123

      V1 does not publish anything to GitHub.`
  );
  process.exit(0);
}

const { positionals } = args;

if (positionals[0] === "auth") {
  if (positionals[1] === "login" || positionals[1] === "status") {
    if (positionals.length !== 2) {
      console.error(`Usage: pnpm dev auth ${positionals[1]}`);
      process.exit(1);
    }
  } else if (positionals[1] === "logout") {
    if (positionals.length !== 3 || !positionals[2].trim()) {
      console.error("Usage: pnpm dev auth logout <provider>");
      process.exit(1);
    }
  } else {
    console.error("Usage: pnpm dev auth login | auth status | auth logout <provider>");
    process.exit(1);
  }

  try {
    if (positionals[1] === "login") {
      const result = await login();

      if (result.status === "completed") {
        console.log(`Login completed for ${result.providerId}. Credentials saved in the application data directory.`);
        console.log("Model access has not been verified yet.");
      } else if (result.status === "unchanged") {
        console.log(`Login skipped for ${result.providerId}. Saved credentials have not been changed.`);
      }
    } else if (positionals[1] === "status") {
      const statuses = await getAuthStatus();

      if (statuses.length === 0) {
        console.log("No saved credentials for supported providers. Run pnpm dev auth login to sign in.");
      }

      for (const status of statuses) {
        console.log(`${status.name}: saved credentials (${status.credentialType})`);
      }

      console.log("Model access and credential validity have not been verified. Environment API keys are not included.");
    } else if (positionals[1] === "logout") {
      const providerId = positionals[2];
      const removed = await logout(providerId);

      if (removed) {
        console.log(`Local credentials removed for ${providerId}.`);
      } else {
        console.log(`No local credentials for ${providerId}. You are already logged out locally.`);
      }

      console.log("Provider-side authorization and environment API keys have not been revoked or removed.");
    }
  } catch (error) {
    const message = error instanceof Error
      ? error.message
      : "Authentication command failed.";

    console.error(`Error: ${message}`);

    if (error instanceof LogoutSynchronizationError) {
      console.error("Run pnpm dev auth status to check saved credentials.");
    }

    process.exit(1);
  }

  process.exit(0);
}

if (positionals[0] === "resume") {
  if (positionals.length !== 2) {
    console.error("Usage: pnpm dev resume <reviewId>");
    process.exit(1);
  }

  const reviewId = reviewIdSchema.safeParse(positionals[1]);

  if (!reviewId.success) {
    console.error("Review ID must be a UUID v4.");
    process.exit(1);
  }

  try {
    const githubToken = process.env.GITHUB_TOKEN;
    const review = await ReviewConversation.open(reviewId.data, githubToken);

    try {
      let report: ReviewReport;

      if (review.state.stage === "analyzing") {
        let submission = await review.findAnalysisSubmission();

        if (submission?.status === "queued" || submission?.status === "placed") {
          using cancellation = createReviewCancellation();
          submission = await review.waitForAnalysisSubmission(submission, cancellation.signal);

          if (submission.status === "unanswered") {
            throw new Error("The resumed analysis ended without an answer.");
          }
        }

        if (submission?.status === "done") {
          report = await review.readSavedReport(submission);
        } else if (submission?.status === "unanswered") {
          if (submission.reason !== "model_error") {
            throw new Error("The saved analysis ended without an answer and cannot be retried.");
          }

          using cancellation = createReviewCancellation();
          report = await review.retryAnalysis(submission, cancellation.signal);
        } else {
          using cancellation = createReviewCancellation();
          report = await review.startAnalysis(cancellation.signal);
        }
      } else {
        if (review.state.stage === "preparing_snapshot") {
          if (!githubToken || githubToken.trim().length === 0) {
            throw new Error("Missing GITHUB_TOKEN.");
          }

          await prepareReviewSnapshot(review, githubToken);
        }

        using cancellation = createReviewCancellation();
        report = await review.startAnalysis(cancellation.signal);
      }

      const warning = await cleanupReviewSnapshot(review.id);

      if (warning) {
        printReviewWarning(warning, review.id);
      }

      await writeReviewReport(report);
    } finally {
      await review.close();
    }
  } catch (error) {
    printReviewError(error, "Failed to open saved review.");
    process.exitCode = 1;
  }

  process.exit(process.exitCode ?? 0);
}

if (positionals[0] !== "review") {
  console.error("Unknown or missing command. Run pnpm dev --help for usage.");
  process.exit(1);
}

if (positionals.length !== 2) {
  console.error("Usage: pnpm dev review <PR_URL>");
  process.exit(1);
}

const [, pr_url] = positionals;

const urlResult = z.url({ error: "Invalid URL." }).safeParse(pr_url);

if (!urlResult.success) {
  console.error(urlResult.error.issues[0]?.message ?? "Invalid URL.");
  process.exit(1);
}

const prUrl = new URL(urlResult.data);

if (prUrl.protocol !== "https:") {
  console.error("URL must use HTTPS.");
  process.exit(1);
}

if (prUrl.host !== "github.com") {
  console.error("URL must point to github.com without a non-standard port.");
  process.exit(1);
}

const pathError = "Expected a pull request URL in the format https://github.com/owner/repo/pull/number.";

const numberError = "Pull request number must be a positive safe integer.";

const prPathSchema = z.tuple([
  z.literal("", { error: pathError }),
  z.string({ error: pathError }).regex(/^[a-zA-Z0-9_-]+$/, { error: pathError }),
  z.string({ error: pathError }).regex(/^[a-zA-Z0-9_.-]+$/, { error: pathError }),
  z.literal("pull", { error: pathError }),
  z.string({ error: numberError })
    .regex(/^[0-9]+$/, { error: numberError })
    .transform((value) => Number(value))
    .refine((value) => Number.isSafeInteger(value) && value > 0, {
      error: numberError,
    }),
], { error: pathError });

const pathSegments = prUrl.pathname.split("/");

try {
  if (pathSegments[1] !== undefined) {
    pathSegments[1] = decodeURIComponent(pathSegments[1]);
  }

  if (pathSegments[2] !== undefined) {
    pathSegments[2] = decodeURIComponent(pathSegments[2]);
  }
} catch {
  console.error(pathError);
  process.exit(1);
}

const pathResult = prPathSchema.safeParse(pathSegments);

if (!pathResult.success) {
  console.error(pathResult.error.issues[0]?.message ?? pathError);
  process.exit(1);
}

const [, owner, repo, , prNumber] = pathResult.data;

const githubToken = process.env.GITHUB_TOKEN;

if (!githubToken || githubToken.trim().length === 0) {
  console.error("Missing GITHUB_TOKEN.");
  process.exit(1);
}

let systemPrompt: string;

try {
  systemPrompt = await readFile(new URL('../../../SYSTEM-PROMPT.md', import.meta.url), 'utf8');
} catch {
  console.error("Failed to read SYSTEM-PROMPT.md. Check that the file exists and is readable.");
  process.exit(1);
}

const reviewId = generateReviewId();

console.error(`Review ID: ${reviewId}`);

let result: ReviewResult;

{
  using cancellation = createReviewCancellation();

  result = await runReview({
    reviewId,
    owner,
    repo,
    prNumber,
    githubToken,
    systemPrompt,
    signal: cancellation.signal,
  });
}

switch (result.status) {
  case "completed":
    for (const warning of result.warnings) {
      printReviewWarning(warning, result.reviewId);
    }

    try {
      await writeReviewReport(result.report);
    } catch {
      console.error(`Failed to print the saved report. Run pnpm dev resume ${result.reviewId} to print it again.`);
      process.exitCode = 1;
    }

    break;

  case "interrupted":
    console.error(result.message);
    process.exitCode = 1;
    break;

  case "failed":
    console.error(`Error: ${result.error.message}`);

    if (result.error.code === "OPENAI_LOGIN_REQUIRED") {
      console.error("Run pnpm dev auth login and select OpenAI.");
    } else if (result.error.code === "GITHUB_UNAUTHORIZED") {
      console.error("Check GITHUB_TOKEN.");
    }

    process.exitCode = 1;
    break;
}

function printReviewWarning(warning: ReviewWarning, reviewId: ReviewId) {
  console.warn(`Warning: ${warning.message}`);

  if (warning.code === "SNAPSHOT_CLEANUP_FAILED") {
    console.warn(`Run pnpm dev resume ${reviewId} to retry cleanup.`);
  }
}

function printReviewError(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : fallback;
  console.error(`Error: ${message}`);

  if (error instanceof OpenAILoginRequiredError) {
    console.error("Run pnpm dev auth login and select OpenAI.");
  }
}

function createReviewCancellation() {
  const controller = new AbortController();
  const cancel = () => controller.abort();

  process.on("SIGINT", cancel);
  process.on("SIGTERM", cancel);

  return {
    signal: controller.signal,
    [Symbol.dispose]() {
      process.off("SIGINT", cancel);
      process.off("SIGTERM", cancel);
    },
  };
}

function writeReviewReport(report: ReviewReport) {
  return new Promise<void>((resolve, reject) => {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`, (error) => {
      if (error) {
        reject(error);

        return;
      }

      resolve();
    });
  });
}
