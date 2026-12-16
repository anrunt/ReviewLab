import { stat } from "node:fs/promises";
import { defineTool, type ToolExecutionResult } from "@earendil-works/pi-durable";
import { z } from "zod";
import { ReviewPatchExecutionError, ReviewPatchValidationError, validateReviewPatch } from "./review-patch.js";
import { reviewReportSchema, type ReviewReport } from "./review-report.js";
import { ReviewDoc } from "./review-state.js";
import { readSnapshotFile, SnapshotFilePathError } from "./snapshot-tools.js";

const REPORT_VALIDATION_FAILED = "report_validation_failed";

const reportTechnicalMessages = {
  report_execution_failed: "A technical error prevented the review report tool from completing.",
  report_git_failed: "Could not run Git to validate a proposed patch. Check that Git is installed and available on PATH and that the review snapshot is accessible.",
  report_snapshot_unavailable: "Could not read the repository snapshot to validate the review report. Check that the snapshot exists and is readable.",
  report_storage_failed: "Could not save the validated review report. Check the application data directory permissions and available disk space.",
};

type ReportTechnicalCode = keyof typeof reportTechnicalMessages;

class ReviewSnapshotReadError extends Error {}

export const SUBMIT_REVIEW_REPORT_TOOL_NAME = "submit_review_report";

export function createSubmitReviewReportTool(snapshotPath: string) {
  return defineTool({
    name: SUBMIT_REVIEW_REPORT_TOOL_NAME,
    description: "Submit the complete review report after finishing the analysis.",
    parameters: z.toJSONSchema(reviewReportSchema, { io: "input" }),
    async execute(args, api, context) {
      const parsed = reviewReportSchema.safeParse(args);

      if (!parsed.success) {
        return rejectReport(parsed.error.issues.map(({ path, message }) => {
          const field = path.map(String).join(".");

          return field ? `${field}: ${message}` : message;
        }));
      }

      const report = parsed.data;
      let errors: string[];

      try {
        errors = await validateReportFindings(report, snapshotPath, context.abortSignal);
      } catch (error) {
        context.abortSignal?.throwIfAborted();

        if (error instanceof ReviewPatchExecutionError && error.phase === "git") {
          return failReport("report_git_failed");
        }

        if (error instanceof ReviewSnapshotReadError || error instanceof ReviewPatchExecutionError) {
          return failReport("report_snapshot_unavailable");
        }

        return failReport("report_execution_failed");
      }

      if (errors.length > 0) {
        return rejectReport(errors);
      }

      try {
        await api.commit(async (tx) => {
          const state = await tx.doc(ReviewDoc, api.conversationId);

          state.report = report;
        }, context);
      } catch {
        context.abortSignal?.throwIfAborted();

        return failReport("report_storage_failed");
      }

      return {
        output: [{ type: "text", text: "Review report structure, locations and proposed diffs validated." }],
        control: { terminate: true },
      };
    },
  });
}

export function isReportRejectionCode(code: string | undefined) {
  return code === "invalid_arguments" || code === REPORT_VALIDATION_FAILED;
}

export function getReportTechnicalErrorMessage(code: string | undefined) {
  if (code === "tool_error") {
    return reportTechnicalMessages.report_execution_failed;
  }

  if (code !== undefined && Object.hasOwn(reportTechnicalMessages, code)) {
    return reportTechnicalMessages[code as ReportTechnicalCode];
  }

  return undefined;
}

async function validateReportFindings(report: ReviewReport, snapshotPath: string, signal: AbortSignal | undefined) {
  const errors: string[] = [];

  for (const [index, { filePath, line, fix }] of report.findings.entries()) {
    signal?.throwIfAborted();

    const finding = `Finding ${index + 1} (${JSON.stringify(filePath)})`;

    let content: string;

    try {
      content = await readSnapshotFile(snapshotPath, filePath, signal);
    } catch (error) {
      if (error instanceof SnapshotFilePathError) {
        errors.push(`${finding}: ${error.message}`);

        continue;
      }

      if (error instanceof Error && "code" in error && (
        error.code === "ENOENT" || error.code === "ENOTDIR" || error.code === "ELOOP"
      )) {
        const snapshot = await stat(snapshotPath).catch(() => undefined);

        if (snapshot?.isDirectory()) {
          errors.push(`${finding}: the path does not resolve to a file in the review snapshot.`);

          continue;
        }
      }

      throw new ReviewSnapshotReadError();
    }

    const lines = content.split("\n");

    if (lines.at(-1) === "") {
      lines.pop();
    }

    if (line > lines.length) {
      errors.push(`${finding}: line ${line} is outside the file, which has ${lines.length} lines.`);
    }

    if (fix.type === "diff") {
      try {
        await validateReviewPatch(snapshotPath, filePath, fix.diff, signal);
      } catch (error) {
        if (!(error instanceof ReviewPatchValidationError)) {
          throw error;
        }

        errors.push(`${finding}: ${error.message}`);
      }
    }
  }

  return errors;
}

function rejectReport(errors: string[]): ToolExecutionResult {
  return {
    isError: true,
    diagnostics: errors.map((message) => ({
      severity: "error",
      code: REPORT_VALIDATION_FAILED,
      message,
    })),
  };
}

function failReport(code: ReportTechnicalCode): ToolExecutionResult {
  return {
    isError: true,
    diagnostics: [{ severity: "error", code, message: reportTechnicalMessages[code] }],
  };
}
