# Execute the approved plan

## 1. Delegate ready work

In the lead thread, run `pnpm tracker validate` and stop on errors.
Refresh `pnpm tracker graph <feature>`. Pick approved tickets under
`Ready now`, excluding unresolved failures. Preserve local edits and
serialize conflicting work.

Delegate approved independent work via T3's `delegate_task` with
`mode: async`, `isolation: worktree` and the planned model
(`target.options.thought_level: high`). Keep task IDs and follow T3's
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
Run `pnpm check` on the combined result. It includes `pnpm test`, so skip
a second full run. Isolate failures and recheck any corrected integration.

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

Report completed tickets, verified behavior and evidence, commits and PRs,
failures, blockers, decisions and newly available work.
