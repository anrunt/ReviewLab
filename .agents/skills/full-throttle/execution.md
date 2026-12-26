# Execute the approved plan

## 1. Delegate ready work

In the lead thread, run `pnpm tracker validate` and stop on errors.
Refresh `pnpm tracker graph <feature>`. Pick approved tickets under
`Ready now`, excluding unresolved failures. Preserve local edits and
serialize conflicting work.

Delegate approved independent work via T3's `delegate_task` with
`mode: async` and `isolation: worktree`. Keep task IDs and follow T3's
`next` instructions. Read results with `task_status` on completion
notifications. Never poll active tasks.

Isolated worktrees start at the lead's commit without local edits.
Instruct workers to confirm the planned base SHA before editing and stop
on mismatch. For uncommitted prerequisites, work sequentially in the
checkout containing them.

Each worker receives a self-contained assignment:

- Approved changes, ticket, prerequisites, base SHA, owned files, shared
  interfaces and permissions.
- Acceptance criteria, focused commands and expected evidence. Use `$verify`
  (`.agents/skills/verify/SKILL.md`) to reproduce bugs, fix in scope and
  confirm the intended cases ran.
- Return the worktree path, changed files, commands, actual results and gaps.
  Leave tracker updates and publication to the lead.

## 2. Integrate and verify

Inspect each diff, including new files, against the criteria and evidence.
Fix gaps or send corrections to the same worker via `t3_thread_send`.
Retry only with new evidence or a changed approach. If the same failure
persists without progress, record the blocker and continue independent work.

Integrate reviewed changes on the planned base. Without commit permission,
apply the reviewed file changes locally and leave them uncommitted.

### Simplification review

After integrating each group of code changes, including the lead's own,
start one fresh T3 `delegate_task` with `role: review` and `isolation: shared`.
Use the lead conversation's model to select the reviewer only.

- Astra (`gpt-6.3-astra`) → Antigravity `gemini-4-neon`
- Neon (`gemini-4-neon`) → Codex `gpt-6.3-astra`

Give the reviewer a read-only assignment.
Provide the requirements and the group's complete diff against its base,
including staged, unstaged and new files. Exclude unrelated edits. Pause
edits to the reviewed code until the reviewer finishes.

Ask what can be removed or simplified while preserving behavior, safety
and readability. Look for duplication, dead code, speculative abstractions,
workarounds, unnecessary state, complex control flow, redundant tests and
custom logic already covered by existing libraries. Request a location,
rationale and simpler alternative per finding. Accept an empty result.

Verify each suggestion against the code. Apply only justified, in-scope
simplifications. Discard unsupported findings. Leave uncertain changes
untouched and defer them to the final report. Run one review round.

### Verify the final changes

Run `pnpm check` on the combined result. It includes `pnpm test`, so skip
a second full run. Isolate failures and recheck any corrected integration.

### Browser verification

After `pnpm check` passes, the lead verifies the approved user flows in
T3 Code's built-in browser. Skip this step for changes with no visible
effect in the browser.

Reuse a local server running the integrated changes or start one with
`pnpm dev:app`. Call `preview_status` first, then `preview_open` if needed.

Actively explore unexpected user behavior beyond the happy path.
Try unusual inputs, boundary values, special characters, rapid
interactions, keyboard shortcuts, interrupted flows and unexpected
navigation sequences where relevant.

Create, modify and delete disposable test data autonomously
within the approved test environment.

Protect existing user data. Ask before irreversible changes
to real data or unapproved actions affecting external systems.

- Exercise happy paths, relevant edge cases and error states through the UI.
- Check related flows for regressions.
- For UI changes, inspect the layout at desktop and mobile widths.

Fix in-scope failures. After code changes, rerun `pnpm check` and repeat
the affected browser checks. Report expected and observed results for
each scenario. Mark unavailable checks as unverified, explain why and
keep tickets with unverified acceptance criteria open.

Close only tabs you opened and stop only servers you started for verification.

## 3. Record and repeat

After integration passes, update each verified ticket if authorized.
Check off proven criteria, append commands and results under `## Comments`
and set `Status: done` only when all criteria pass. Keep failures open
and their dependents blocked. Run `pnpm tracker validate` after edits.
Stop on errors. Perform only authorized Git and PR actions.

Refresh the graph after each group. Repeat for newly ready and independent
work in scope. Skip completed work even if tracker edits were withheld.
Stop when no approved work can progress. Resolve routine issues locally.
Escalate only unresolved decisions, scope changes or missing permissions.

Report completed tickets, verified behavior and evidence, commits, PRs,
launched walkthrough thread links, failures, blockers, decisions and newly
available work.
Summarize applied simplifications. For each unresolved suggestion, name
the reviewer model, explain the trade-off, recommend an option and ask
the user for a decision.

## 4. Walk through the implementation

Skip this step only if no code changed or the user opts out.

When separate walkthrough threads were approved (for multiple PRs or
when requested), open one new top-level T3 thread per PR via
`t3_thread_launch` (combining all tickets that share a PR into one
thread) before the final report:

- Bind each thread to its PR branch in an isolated worktree via
  `workspaceStrategy` (`existing_worktree` or `worktree`) so the user can
  inspect and edit that PR without branch conflicts.
- Attach the PR to the new thread with `link_pull_request` using its
  returned `threadId` and PR URL.
- Send a self-contained initial `message` instructing the thread to follow
  [walkthrough.md](walkthrough.md) (roadmap and stage 1 only, then wait).
  Include the PR URL, base and head branches, covered tickets, key decisions,
  simplification review outcomes, automated/browser verification results,
  mocks and verification gaps.
- Include each launched thread's verbatim `link` and PR URL in the lead's
  final report instead of running the walkthrough in the lead thread.

Otherwise (single PR in this thread, no PRs opened, or separate threads
not approved), start [walkthrough.md](walkthrough.md) directly in the
lead thread in the same response right after the final report (roadmap
and stage 1 only, then wait).
