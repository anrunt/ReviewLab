# Implementation walkthrough

Use `$explain` to guide the user in Polish as a pair programming partner.
Give it the final files and functions changed across the approved tickets,
including reviewed simplifications and changes already committed.

## 1. Establish context

Explain what the application could do before, what was missing and what
it can do now. Sketch the end-to-end flow in ASCII when useful.

## 2. Walk through the code

Group changes by functionality. Follow a concrete example from entry point
to result, tracing data and state across functions and files.

For each important mechanism, show a focused snippet with a clickable
link to the relevant lines. Explain how it works, why it exists and the
syntax, APIs or programming concepts needed to understand it.

When a simpler approach would fail, show it with the same input.
Trace where it breaks down using actual values or an execution timeline.
Return to the implementation and explain its trade-offs.
Keep routine boilerplate brief.

## 3. Reinforce understanding

Recap the key concepts. End with one practical question about the code.
Ask the user to predict an outcome or explain a decision. Wait for their
answer before revealing the solution.

If they misunderstand a step, trace the first point where their prediction
diverges from execution. Use a simpler example if needed, then return to
the project code.
