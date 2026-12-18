import { globSync } from "node:fs";
import { run } from "node:test";
import { spec, type TestEvent } from "node:test/reporters";

process.exitCode = await main(process.argv.slice(2));

async function main(args: string[]): Promise<number> {
  const [selection] = args;

  if (args.length > 1 || selection?.trim() === "" || selection?.startsWith("-") || selection === ":") {
    console.error("Usage: pnpm test [exact-name | prefix:]");

    return 1;
  }

  const files = globSync(["apps/*/test/**/*.test.ts", "packages/*/test/**/*.test.ts", "tools/test/**/*.test.ts"]).sort();

  if (files.length === 0) {
    console.error("No test files found. Place *.test.ts files in workspace or tools test directories.");

    return 1;
  }

  const group = selection?.endsWith(":");
  const literal = selection?.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = literal ? new RegExp(`^${literal}${group ? "" : "$"}`) : undefined;
  const { success, passed, matches, skipped } = await runTests(files, pattern);

  if (!success) {
    return 1;
  }

  if (skipped > 0) {
    console.error(`Skipped or TODO tests: ${skipped}. The selection did not run in full.`);

    return 1;
  }

  if (passed === 0 || (selection && matches === 0)) {
    console.error(selection ? `No tests matched "${selection}". Check the test name or prefix.` : "No tests ran.");

    return 1;
  }

  if (selection && !group && matches !== 1) {
    console.error(`Expected one test named "${selection}", but ${matches} passed.`);

    return 1;
  }

  return 0;
}

async function runTests(files: string[], pattern: RegExp | undefined) {
  const tests: AsyncIterable<TestEvent> = run({ files, concurrency: true, testNamePatterns: pattern });
  const reporter = spec();

  reporter.pipe(process.stdout);

  const emptyFiles = new Set<string>();
  let passed = 0;
  let matches = 0;
  let skipped = 0;
  let success = false;

  for await (const event of tests) {
    if (event.type === "test:summary") {
      const { file, counts } = event.data;

      if (file) {
        passed += counts.passed;
        skipped += counts.skipped + counts.todo;

        if (counts.tests === 0) {
          emptyFiles.add(file);
        }
      } else {
        success = event.data.success;
      }
    }

    if (isEmptyFileResult(event, emptyFiles)) {
      continue;
    }

    if (event.type === "test:pass" && event.data.details.type !== "suite" && pattern?.test(event.data.name)) {
      matches++;
    }

    reporter.write(event);
  }

  reporter.end();

  if (success && passed > 0 && emptyFiles.size > 0) {
    console.log(`Tests passed: ${passed}`);
  }

  return { success, passed, matches, skipped };
}

function isEmptyFileResult(event: TestEvent, emptyFiles: Set<string>): boolean {
  if (event.type === "test:diagnostic") {
    return emptyFiles.size > 0 && !event.data.file && event.data.level === "info";
  }

  if (event.type === "test:start" || event.type === "test:pass") {
    return event.data.file !== undefined && emptyFiles.has(event.data.file);
  }

  return false;
}
