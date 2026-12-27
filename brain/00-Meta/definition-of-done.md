# Definition of Done

A change is done when all of these hold:

- The requested behaviour works and matches the acceptance criteria in the task.
- Tests cover the new or changed behaviour; bug fixes include a regression test.
- The full test suite, typecheck and lint pass locally (or the reason they cannot run is stated).
- No new secrets, no disabled checks, no debug leftovers.
- Documentation that the change makes stale is updated.
- The commit(s) are on a branch in the project's git repository.
- The summary names: what changed, how it was verified, risks, and follow-ups.
