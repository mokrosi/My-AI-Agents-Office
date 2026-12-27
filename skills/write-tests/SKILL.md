---
name: write-tests
description: How we add or repair automated tests for a change
agents: [qalead, unittest, e2e]
departments: [quality]
---
# Writing tests
Use this whenever a task asks for tests, coverage of new behaviour, or repairing a flaky or broken test.

## Before you write
1. Read `testing-strategy.md` in the engineering brain.
2. Find the project's existing test runner, conventions and closest existing test file.
3. Decide the lowest level that can prove the behaviour: unit → integration → end-to-end.

## Steps
1. List the behaviours to cover in one line each; pick the important and risky ones.
2. Write tests using the project's existing helpers and fixtures.
3. Run only the new tests first, then the whole suite, typecheck and lint.
4. If you found a bug while testing, report it or fix it on the same branch only when the task allows.

## Rules
- Tests are deterministic: no sleeps, no real network, no shared state.
- Test public behaviour, not private internals.
- Never delete or skip a failing test to make the suite green without an explicit note.
- Do not chase coverage percentages; cover behaviour that matters.
