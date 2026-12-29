# Proposal

## Why

The office currently runs every seat through the Claude Code CLI and draws every seat as the
same Clawd character. Owners who also use Codex, Agy (Antigravity), OpenCode or Cursor cannot put
those local CLI agents to work or tell them apart in the office. We should let each seat link to
any of the five installed coding CLIs, select a provider for a task, and give each provider its
own character while keeping the owner approval gate and coding-only scope intact.

## What Changes

- Add five first-class provider integrations backed by the local CLIs: Claude Code (`claude`),
  Codex (`codex`), OpenCode (`opencode`), Cursor (`cursor-agent`) and Agy (`agy`).
- Add provider metadata, availability/version probing, per-office defaults, per-seat provider and
  model overrides, and per-task provider/model selection.
- Add provider-specific runner argument builders and stream parsers that normalize each CLI's
  JSON stream into office logs, sessions, text output and cost when available.
- Keep the approval gate unchanged: agents may edit, test and commit on a feature branch, but
  push, pull request, merge and publish remain owner-approved office actions for every provider.
- Add distinct procedurally built 3D characters and colours for each provider, plus provider
  badges, selectors in the inspector/composer, and a Providers tab showing linked CLI status.
- Update shipped roster seats to use all five providers, and document provider setup, overrides
  and safety boundaries.

## Capabilities

### New Capabilities

- `provider-integrations`: linking local coding-agent CLIs, reporting their availability, building
  safe provider-specific invocations and parsing provider streams into office run results.

### Modified Capabilities

- `office-configuration`: provider defaults, provider-specific model validation, environment
  override and seat provider/model overrides.
- `task-orchestration`: tasks record and run with the resolved provider/model; per-task provider
  selection and provider-neutral failure/session behavior; approval gate applies to all providers.
- `virtual-office-ui`: provider characters in the 3D scene, provider badges/selectors, Providers
  panel and provider-aware task/live displays.
- `live-session-tracking`: office-launched sessions record their provider alongside model.

## Impact

- `shared/types.ts`, new `shared/providers.ts`; server config/roster/runner/tasks/live/index/check;
  React UI components for scene characters, composer, inspector, team, tasks, live and providers;
  `office.agents.json`, `office.config.json`, tests, README and architecture docs.
- No new runtime dependency and no change to the existing five pods or 22 seats.
- Local CLI login credentials stay in each CLI's own configuration; the office never stores or
  prints provider secrets.
- Out of scope: new business departments/connectors, remote hosted execution, database/Electron,
  and editing provider credentials in the office UI.
