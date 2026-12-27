# Review Checklist

## Correctness
- Does the change do what the task asks, including edge cases and error paths?
- Are there off-by-one, null/undefined, async race or ordering mistakes?
- Are inputs validated at the boundary?

## Tests
- Is new behaviour covered by tests that would fail without the change?
- Are tests deterministic and meaningful (not just snapshotting implementation)?

## Design & readability
- Is the change as small as it can be? Is naming clear?
- Does it follow existing patterns and [[coding-standards]]?
- Is anything unrelated mixed in?

## Safety
- Secrets, auth, permissions and destructive operations checked per [[security-checklist]].
- Migrations are backwards compatible or have a rollback plan.

## Output format
- Blocking: must fix before merge. Cite file and line.
- Non-blocking: suggestions, nitpicks, follow-ups.
- Verdict: approve or request changes.
