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

Read the matching definitions and assertions. If coverage is missing,
describe the specific behavior that goes unchecked. Write a new test only
with explicit user approval for that gap.

## 2. Run tests

Use `pnpm test` from the repository root for all test runs. Do not invoke
the Node.js test runner directly or construct a regular expression.

```sh
pnpm test review:success   # One exact test name
pnpm test review:          # All scenarios with this prefix
pnpm test                  # The whole project
```

Pass one literal name, quoting it if it contains spaces. A trailing colon
selects a group across all test files. The command rejects empty selections,
ambiguous exact names, skipped tests and TODOs. If no test matches, check
the definitions, correct the selection and retry. Report any unresolved
selection error as unverified. A selection error does not reproduce a bug.

## 3. Reproduce and verify a fix

Before editing, run the affected case and confirm the failure matches the
reported symptom. Record the command, case name, expected and actual result.
If it passes or fails for another reason, investigate the discrepancy before
claiming a reproduction. After the approved fix, repeat the same command,
confirm the case passes and run related cases by name or prefix.

Use `pnpm lint` to isolate lint violations, `pnpm typecheck` for TypeScript
errors and `pnpm test` for the whole test suite. Before finishing, run
`pnpm check` on the integrated changes. It runs lint, type checking and
tests in order. Report the focused results, the full check outcome and any
failures or steps that did not run.
