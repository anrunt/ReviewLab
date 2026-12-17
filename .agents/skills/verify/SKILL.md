---
name: verify
description: Verify changes with node:test and pnpm. Use directly or from full-throttle to find and run tests, reproduce a reported failure, or check a fix before handoff.
---

# Verify

Work from the repository root within the scope approved under `AGENTS.md`.
Invoking `$verify` grants no permission to edit code, write tests or commit.

## 1. Find the behavior

Start with existing tests. Search by an operation involved in the behavior,
an exact name or a scenario prefix. For example, to check reopening a review,
follow `resumeReview` to the assertions about the saved result.

```sh
rg -n -g '*.test.ts' 'resumeReview'
rg -n -g '*.test.ts' -F 'review:success'
rg -n -g '*.test.ts' '(review:|snapshot:|patch:)\S'
```

Read the matching test definitions and assertions. Record the expected names
and files for this run, including every current member of a requested group.
If coverage is missing, describe the specific behavior that goes unchecked.
Write a new test only with explicit user approval for that gap.

## 2. Run and confirm the selection

Choose a file, one exact name or a prefix across the reviewer's test files.
Include any other files found in step 1 that define members of the group.

```sh
node --import tsx --test packages/reviewer/test/review-success.test.ts
node --import tsx --test --test-name-pattern='^review:success$' packages/reviewer/test/review-success.test.ts
node --import tsx --test --test-name-pattern='^review:' 'packages/reviewer/test/**/*.test.ts'
```

Compare the names of cases that actually passed or failed with the expected
names. Exclude file paths, skipped, cancelled and TODO entries. A typo such as
`^review:sucess$` can produce exit code 0 and `pass 1` with only a file path.
If the selection differs, recheck the definitions, correct the pattern or
file selection and rerun. Report any remaining gap as unverified.

## 3. Reproduce and verify a fix

Before editing, run the affected case and confirm the failure matches the
reported symptom. Record the command, case name, expected and actual result.
If it passes or fails for another reason, investigate the discrepancy before
claiming a reproduction. After the approved fix, repeat the same command,
confirm the case passes and run related cases in the file or group.

Use `pnpm lint` to isolate lint violations, `pnpm typecheck` for TypeScript
errors and `pnpm test` for the whole test suite. Before finishing, run
`pnpm check` on the integrated changes. It runs lint, type checking and
tests in order. Report the focused results, the full check outcome and any
failures or steps that did not run.
