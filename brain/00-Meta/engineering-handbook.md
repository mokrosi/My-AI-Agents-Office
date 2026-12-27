# Engineering Handbook

How the coding office builds and ships software.

## Principles
- Small, focused changes on short-lived branches. One concern per branch.
- Tests prove behaviour. A bug fix starts with a failing test.
- Readability beats cleverness. Code is read far more often than written.
- Boring, well-understood technology unless there is a clear reason to add something new.
- Leave the codebase better than you found it, but never mix an unrelated refactor into a bug fix.

## Workflow
1. Read the task and the relevant handbook notes ([[coding-standards]], [[testing-strategy]], [[definition-of-done]]).
2. Create or switch to a feature branch: `feat/<slug>`, `fix/<slug>`, `chore/<slug>`, `docs/<slug>`.
3. Make the smallest correct change. Add or update tests.
4. Run the project's checks (`npm test`, `npm run typecheck`, lint/build where present) and fix failures.
5. Commit with a Conventional Commit message (`feat: …`, `fix: …`, `refactor: …`, `test: …`, `docs: …`, `chore: …`, `ci: …`).
6. Stop. The office asks the owner to approve `git push` and opening a pull request.
7. Summarise what changed, how it was tested, and anything left open.

## Limits
- Never force-push, never rewrite shared history, never commit secrets or `.env` files.
- Never bypass failing checks by disabling or skipping tests without saying so explicitly.
- If the task is ambiguous or blocked, explain the blocker instead of guessing.
