# CLAUDE.md

@AGENTS.md

The full project instructions for coding agents live in [`AGENTS.md`](AGENTS.md) and apply here.

Quick reminders:

- Coding-agent office only — no business departments or SaaS connectors (Engineering, Quality,
  Review, DevOps, Maintenance).
- Spec-driven: use OpenSpec (`openspec/specs/`, `openspec/changes/`). Start with the
  `.claude/skills/openspec/SKILL.md` workflow; run `npm run specs:validate` before finishing.
- Never let agents push, open/merge PRs or deploy: those tools stay out of `ALLOWED_TOOLS` in
  `server/runner.ts`; push and PR creation happen only after owner approval in the office.
- Track work with a GitHub issue, feature branch and PR that closes the issue. GitHub Actions is
  disabled on this repo: run `npm run verify` locally before merging and record the result in the
  PR checklist; do not add workflow files.
- Do not edit anything under `vendor/` (reference snapshots vendored without `.git`): `openspec`,
  `better-ui`, `impeccable`, `ClaudeAnimationBase`.
- UI/3D polish follows `vendor/better-ui` + `vendor/impeccable` guidance; Clawd animation principles
  come from `vendor/ClaudeAnimationBase` but are implemented in Three.js (not p5.js).
