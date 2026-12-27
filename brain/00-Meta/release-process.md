# Release Process

1. Main is green: all required checks pass.
2. Choose the version bump following Semantic Versioning (fix → patch, feature → minor, breaking → major).
3. Update `CHANGELOG.md` under a new version heading: user-visible changes only, grouped Added / Changed / Fixed / Security.
4. Bump the version in the project's manifest(s) and commit `chore(release): vX.Y.Z`.
5. Tag: `git tag -a vX.Y.Z -m "vX.Y.Z"` and push the tag (owner-approved in the office).
6. Verify the release pipeline or publish step succeeded before announcing.
7. Rollback: revert the release commit or re-deploy the previous tag; never patch a running artefact by hand.

The release engineer prepares the branch and notes; pushing tags and deploying wait for the owner's approval.
