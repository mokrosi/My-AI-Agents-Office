---
name: bug-triage
description: How we reproduce, diagnose and scope a reported bug
agents: [triage, sre]
---
# Triaging a bug
Use this whenever a task is a bug report, a failing test, or an incident symptom without a known cause.

## Before you start
1. Read the report carefully and write down the exact expected vs actual behaviour.
2. Read `testing-strategy.md` and `definition-of-done.md` in the engineering brain.

## Steps
1. Reproduce the bug with the smallest command or test you can find. Show the output.
2. If it does not reproduce, say what you tried and what information is missing.
3. Find the root cause by reading the failing path end to end — not just the crash site.
4. Write a failing test that captures the bug (unless the project has no test setup; say so).
5. Fix the cause with the smallest change, then show the test passing and the full suite green.
6. Summarise: root cause, fix, tests, residual risk.

## Rules
- Reproduce before fixing. Never guess a fix from the stack trace alone.
- One bug per branch. Do not fold unrelated cleanups into a bug fix.
- If the bug is in a dependency, pin or patch it and document why.
