import { stat } from "node:fs/promises";
import { defineTool, type ToolExecutionResult } from "@earendil-works/pi-durable";
import { z } from "zod";
import { ReviewPatchValidationError, validateReviewPatch } from "./review-patch.js";
import { reviewReportSchema, type ReviewReport } from "./review-report.js";
import { ReviewDoc } from "./review-state.js";
import { readSnapshotFile, SnapshotFilePathError } from "./snapshot-tools.js";
import { getSnapshotPath } from "./snapshot.js";

const REPORT_VALIDATION_FAILED = "report_validation_failed";

export const submitReviewReportTool = defineTool({
  name: "submit_review_report",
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
    const snapshotPath = getSnapshotPath(api.conversationId);
    const errors = await validateReportFindings(report, snapshotPath, context.abortSignal);

    if (errors.length > 0) {
      return rejectReport(errors);
    }

    await api.commit(async (tx) => {
      const state = await tx.doc(ReviewDoc, api.conversationId);

      state.report = report;
    }, context);

    return {
      output: [{ type: "text", text: "Review report structure, locations and proposed diffs validated." }],
    };
  },
});

export function isReportRejectionCode(code: string | undefined) {
  return code === "invalid_arguments" || code === REPORT_VALIDATION_FAILED;
}

async function validateReportFindings(report: ReviewReport, snapshotPath: string, signal: AbortSignal | undefined) {
  const errors: string[] = [];

  for (const [index, { filePath, line, fix }] of report.findings.entries()) {
    signal?.throwIfAborted();

    const finding = `Finding ${index + 1} (${JSON.stringify(filePath)})`;

    let content: string;

    try {
      content = await readSnapshotFile(snapshotPath, filePath);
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

      throw new Error(`Could not read ${JSON.stringify(filePath)} from the review snapshot.`, { cause: error });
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
