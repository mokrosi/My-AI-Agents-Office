---
name: release-notes
description: How we prepare a release: version, changelog and notes
agents: [release, devopslead]
---
# Preparing a release
Use this whenever a task asks to prepare a release, bump a version, write release notes or a changelog.

## Before you start
1. Read `release-process.md` in the engineering brain.
2. Confirm the target version bump from the merged changes since the last tag (`git log v<last>..HEAD`).

## Steps
1. Verify the default branch is green.
2. Update `CHANGELOG.md` under the new version heading: Added, Changed, Fixed, Security.
3. Bump the version in the manifest(s) and lockfile.
4. Write release notes that explain user-visible changes in plain language.
5. Commit `chore(release): vX.Y.Z` on a release branch and stop for owner approval.
6. After approval, the office pushes and tags; deployment follows the release process.

## Rules
- Never include internal-only refactors in user-facing notes unless they change behaviour.
- Versions follow Semantic Versioning.
- Do not tag or deploy from the agent; the owner approves those in the office.
