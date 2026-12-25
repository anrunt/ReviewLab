# Interactive implementation walkthrough

Use `$explain` on the final integrated implementation, including
reviewed simplifications and committed changes. When started for a PR
thread, scope the walkthrough to that PR's diff and tickets (noting
stacked prerequisites if any).

## 1. Plan the stages

Divide the work into numbered stages by conceptual dependencies and
execution order. Present a short roadmap and teach one stage per
response.

Start with the underlying problem, unfamiliar domain concepts and
relevant architectural decisions before entering the code.

## 2. Trace the execution

Choose a realistic example with concrete values and follow it
consistently from the initial user action to the final result.

Organize each stage into numbered steps following execution order
across files, functions and system boundaries.

At each important step:

- Show the relevant code with clickable file and line references.
- Show the actual shape and example values of incoming data.
- Explain what the code does and why it is necessary.
- Trace transformations, validation, side effects and state changes.
- Show the resulting data and where it goes next.
- Explain relevant failure paths and their observable consequences.

Make intermediate state visible through example payloads, HTTP
requests and responses, database rows and variable values. Use
fictional values for credentials and secrets.

Pause at non-obvious mechanisms to explain underlying concepts and
compare plausible alternatives on the same scenario, then return to
the trace.

## 3. Interact and resume

End each stage at a natural breakpoint, preview what comes next, ask a
prediction question on the current example when useful, and wait for
the user. Answer follow-up questions before advancing.

When a stage has an open question, do not advance to the next stage
until the user answers it correctly — if an answer is incomplete or
wrong, explain where reasoning diverges and stay on the current stage,
unless the user explicitly asks to move on.

Start subsequent stages by restoring the execution context, including
the current location and relevant state. Respect explicit requests to
skip questions, advance or combine stages.

## 4. Close

Where relevant, cover persistence, migrations, restart behavior, test
and browser coverage, mocks and unverified gaps. Recap the full data
flow, key decisions and scope boundaries.
