---
name: full-throttle
description: Plan and carry out work on a local tracker feature, stage or selection of tickets, including parallel tasks and PRs.
---

# Full Throttle

Plan in the current thread. Keep planning read-only. Defer delegation,
worktrees and PR creation until approval.

## 1. Establish scope

Follow `AGENTS.md`. Run `pnpm tracker validate` first. On failure, report
the diagnostic and stop.

Run `pnpm tracker graph <feature>` and read the spec it lists.
For a stage, identify its tickets with `pnpm tracker list <feature>`.
Read each selected ticket with `pnpm tracker show <feature> <NN>`.

Schedule only tickets under `Ready now` for immediate work. Show later
groups with their prerequisites, flag human decisions and skip completed work.
Keep outside dependencies out of scope unless the user expands it.

## 2. Plan ownership and PRs

Inspect the affected code, callers and local changes. For each parallel
group, identify shared files and API contracts. Give overlapping edits one
owner. Sequence work when one change needs another's interface.

Plan isolated T3 worktrees for parallel workers.
Include an independent simplification review in every implementation plan.
The lead owns integration, verification and tracker updates.

Default to one PR per ticket. Justify combining tickets when reviewing or
reverting them together makes sense. Name each PR's base. Stack dependent
PRs on verified predecessors and recheck them if the base changes.
`done` requires acceptance evidence and a passing integrated `pnpm check`
on the working branch. Track merge status separately.

## 3. Present one plan

For each ticket, name the owner, affected files and acceptance criteria.
Explain what will change and why. Use `$verify` to identify existing tests,
reproduction steps and expected evidence. Leave test runs for execution.
For browser-visible changes, plan to test the affected user flows in
T3 Code's built-in browser. List each flow and its expected outcome.
Show parallel groups, conflict resolutions, PR assignments and the
walkthrough plan (one T3 thread per PR when opening multiple PRs,
otherwise in the current thread).

List granted and missing permissions for edits, tracker updates, delegation,
writing tests, commits, pushes, opening PRs, launching walkthrough threads
(when needed) and merging. Writing tests and committing require explicit
user requests. Preserve prior grants.

For plan-only requests, stop here. Otherwise ask once for approval of the
proposed actions. Only after approval, follow [execution.md](execution.md)
within the agreed scope and permissions.
