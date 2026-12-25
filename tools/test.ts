import { once } from "node:events";
import { globSync } from "node:fs";
import { resolve } from "node:path";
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
  const { success, passed, matches, skipped, emptyFiles, duplicateNames, failedNames } = await runTests(files, pattern);
  let exitCode = 0;

  for (const name of failedNames) {
    console.error(`Reproduce ${name}: pnpm test ${formatShellArgument(name)}`);
  }

  if (!success) {
    exitCode = 1;
  }

  if (skipped > 0) {
    console.error(`Skipped or TODO tests: ${skipped}. The selection did not run in full.`);
    exitCode = 1;
  }

  if (selection === undefined && emptyFiles.length > 0) {
    console.error(`Test files without any tests: ${emptyFiles.join(", ")}`);
    exitCode = 1;
  }

  if (selection === undefined && duplicateNames.length > 0) {
    console.error(`Duplicate test names: ${duplicateNames.join(", ")}`);
    exitCode = 1;
  }

  if (exitCode !== 0) {
    return exitCode;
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
  delete process.env.DATA_DIR;

  const tests: AsyncIterable<TestEvent> = run({ files, concurrency: true, testNamePatterns: pattern });
  const reporter = spec();

  reporter.pipe(process.stdout);

  const fileSet = new Set(files);
  const emptyFiles = new Set<string>();
  const filesWithTests = new Set<string>();
  const failedFiles = new Set<string>();
  const testCounts = new Map<string, number>();
  const failedNames = new Set<string>();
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

        if (counts.tests === 0 && event.data.success) {
          emptyFiles.add(file);
        }
      } else {
        success = event.data.success;
      }
    }

    if (isEmptyFileResult(event, emptyFiles)) {
      continue;
    }

    if (event.type === "test:pass" || event.type === "test:fail") {
      const isFileEvent = fileSet.has(event.data.name) || event.data.name === event.data.file;

      if (isFileEvent) {
        if (event.type === "test:fail" && event.data.file) {
          failedFiles.add(resolve(event.data.file));
        }
      } else if (event.data.details.type !== "suite") {
        const { name } = event.data;

        if (event.data.file) {
          filesWithTests.add(resolve(event.data.file));
        }

        testCounts.set(name, (testCounts.get(name) ?? 0) + 1);

        if (event.type === "test:pass" && !event.data.skip && !event.data.todo && pattern?.test(name)) {
          matches++;
        }

        if (event.type === "test:fail") {
          failedNames.add(name);
        }
      }
    }

    reporter.write(event);
  }

  reporter.end();
  await once(reporter, "end");

  if (pattern && success && passed > 0 && emptyFiles.size > 0) {
    console.log(`Tests passed: ${passed}`);
  }

  const filesWithoutTests = files.filter((file) => !filesWithTests.has(resolve(file)) && !failedFiles.has(resolve(file)));

  const duplicateNames = Array.from(testCounts.entries())
    .filter(([, count]) => count > 1)
    .map(([name, count]) => `${name} (${count})`)
    .sort();

  return {
    success,
    passed,
    matches,
    skipped,
    emptyFiles: filesWithoutTests,
    duplicateNames,
    failedNames: Array.from(failedNames),
  };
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

function formatShellArgument(value: string): string {
  if (/^[A-Za-z0-9_.:/@-]+$/.test(value)) {
    return value;
  }

  return `'${value.replaceAll("'", "'\"'\"'")}'`;
}
