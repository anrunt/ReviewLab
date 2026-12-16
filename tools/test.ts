import { spawnSync } from "node:child_process";
import { globSync } from "node:fs";

const files = globSync(["apps/*/test/**/*.test.ts", "packages/*/test/**/*.test.ts", "tools/test/**/*.test.ts"]).sort();

if (files.length === 0) {
  console.error("No test files found. Place *.test.ts files in workspace or tools test directories.");

  process.exitCode = 1;
} else {
  const result = spawnSync(process.execPath, ["--import", "tsx", "--test", ...files], { stdio: "inherit" });

  if (result.error) {
    console.error(`Could not launch the test runner: ${result.error.message}`);
  }

  process.exitCode = result.status ?? 1;
}
