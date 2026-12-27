---
name: pr-review
description: How we review a pull request or diff before merge
agents: [reviewlead, reviewer, security, a11y]
---
# Reviewing a pull request
Use this whenever a task asks you to review a pull request, a branch or a diff.

## Before you review
1. Read the task and the PR description; restate the intended behaviour in one sentence.
2. Read `review-checklist.md` and `security-checklist.md` in the engineering brain.
3. Look at the full diff (`git diff main...HEAD` or `gh pr diff`), not only the latest commit.

## Steps
1. Check correctness against the intended behaviour, including error and edge cases.
2. Check tests: does a test fail without the change?
3. Check design and readability against `coding-standards.md`.
4. Run the security checklist; run the accessibility checklist for UI changes.
5. List findings as **Blocking** or **Non-blocking**, each with file, line and why.
6. Give a verdict: approve, or request changes with the blocking list.

## Rules
- Review the code, not the author. No style rewrites that are not in the standards.
- Every blocking finding names a concrete fix.
- Never approve with failing tests or unchecked secrets.
- Do not push or merge; the owner approves that in the office.
