---
name: dependency-update
description: How we upgrade dependencies safely
agents: [deps, maintlead]
---
# Updating dependencies
Use this whenever a task asks to update, audit or fix dependencies or lockfiles.

## Before you update
1. Read `engineering-handbook.md` and `definition-of-done.md` in the engineering brain.
2. Inspect the manifest and lockfile; note the package manager (npm, pnpm, yarn, pip, cargo...).
3. Check for security advisories first (`npm audit`, `pip-audit`, `cargo audit`, or the project's equivalent).

## Steps
1. Do security fixes first, then patch and minor updates, then major updates one at a time.
2. For each major bump read the changelog and migration guide before changing code.
3. Apply the update, install, run the full test suite, typecheck, lint and build.
4. If an update breaks the build, fix the code or leave the bump out with a written reason.
5. Summarise each package: from version → to version, why, and verification result.

## Rules
- One update per commit; one logical batch per branch.
- Never hand-edit a lockfile to force resolution.
- Never add a new package just to make an old API work.
- Keep major upgrades as recommendations unless the task explicitly asks for them.
