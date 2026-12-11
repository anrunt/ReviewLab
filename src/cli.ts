import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import type { ConversationId } from '@earendil-works/pi-durable';
import { getAuthStatus, login, logout } from './auth.js';
import { ReviewConversation } from './conversation.js';
import type { ReviewReport } from './review-report.js';
import { requestReview, serveReview } from './review-server.js';
import { cleanReviewSnapshot, prepareReviewSnapshot } from './review.js';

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
      review <PR_URL>  Fetch a GitHub pull request snapshot.
      resume <reviewId>  Continue a review that has not started analysis.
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
    process.exit(1);
  }

  process.exit(0);
}

if (positionals[0] === "resume") {
  if (positionals.length !== 2) {
    console.error("Usage: pnpm dev resume <reviewId>");
    process.exit(1);
  }

  const rawReviewId = positionals[1];
  const reviewId = Number(rawReviewId);

  if (!/^[0-9]+$/.test(rawReviewId) || !Number.isSafeInteger(reviewId) || reviewId <= 0) {
    console.error("Review ID must be a positive safe integer.");
    process.exit(1);
  }

  try {
    const review = await ReviewConversation.open(reviewId as ConversationId);

    try {
      let report: ReviewReport;

      if (review.state.stage === "analyzing") {
        let submission = await review.findAnalysisSubmission();

        if (submission?.status === "queued" || submission?.status === "placed") {
          const settled = await review.waitForAnalysisSubmission(submission);

          if (settled.status === "unanswered") {
            throw new Error("The resumed analysis ended without an answer.");
          }

          submission = settled;
        }

        if (submission?.status === "done") {
          report = await review.readSavedReport(submission);
        } else if (submission?.status === "unanswered") {
          if (submission.reason !== "model_error") {
            throw new Error("The saved analysis ended without an answer and cannot be retried.");
          }

          report = await review.retryAnalysis(submission);
        } else {
          report = await review.startAnalysis();
        }
      } else {
        if (review.state.stage === "preparing_snapshot") {
          const githubToken = process.env.GITHUB_TOKEN;

          if (!githubToken || githubToken.trim().length === 0) {
            throw new Error("Missing GITHUB_TOKEN.");
          }

          await prepareReviewSnapshot(review, githubToken);
        }

        report = await review.startAnalysis();
      }

      await finishReview(review.conversation.id, report);
    } finally {
      await review.close();
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to open saved review.";

    console.error(`Error: ${message}`);
    process.exitCode = 1;
  }

  process.exit(process.exitCode ?? 0);
}

if (positionals[0] === "review-server" && positionals.length === 1) {
  try {
    await serveReview();
  } catch {
    process.exitCode = 1;
  }
} else if (positionals[0] === "review") {
  if (positionals.length !== 2) {
    console.error("Usage: pnpm dev review <PR_URL>");
    process.exit(1);
  }

  try {
    process.exitCode = await requestReview(positionals[1], fileURLToPath(import.meta.url), async (event) => {
      if (event.type === "stderr") {
        console.error(event.message);
      } else {
        await writeReviewReport(event.report);
      }
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to contact the review server.";
    console.error(`Error: ${message}`);
    process.exitCode = 1;
  }
} else {
  console.error("Unknown or missing command. Run pnpm dev --help for usage.");
  process.exitCode = 1;
}

async function finishReview(reviewId: ConversationId, report: ReviewReport) {
  await cleanReviewSnapshot(reviewId, (message) => console.error(message));
  await writeReviewReport(report);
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
