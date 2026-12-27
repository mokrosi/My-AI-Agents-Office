# Design

## Context

The previous repository was a business-themed agents office with department art, MCP business
connectors and a heavy desktop stack. The rewrite targets a single developer workstation or small
team: the office server runs locally, launches Claude Code CLI processes against configured git
repositories, and serves a browser UI that visualizes both launched runs and live terminal
sessions. See `proposal.md` for motivation.

Constraints that shape the design:

- TypeScript everywhere, strict compiler settings including `noUncheckedIndexedAccess`.
- Node.js HTTP + `ws` only; no Electron, no SQLite, no Python hooks.
- Claude Code CLI is the execution engine; the server never implements its own model client.
- Approval gate: Claude Code tools are limited to reading/editing/running tests and local git
  commits on a feature branch. Push and PR creation are performed by the server after owner
  approval.
- OpenSpec specs are the behaviour contract; tests protect regressions.

## Goals / Non-Goals

**Goals:**
- One process (`tsx server/index.ts`) serving API, WebSocket state stream, hook relay and the
  built Vite frontend.
- Safe, understandable orchestration: task lifecycle persisted and resumable; approval required
  for remote side effects; clear error messages when no project exists or dirty state is found.
- Accurate prompt context from the roster, engineering brain, bound skills and owner rules.
- Live visibility of both office runs and external Claude Code terminals.
- Frictionless documentation workflow via OpenSpec.

**Non-Goals:**
- Multi-tenant hosting, authentication/authorization layers or remote execution.
- Running multiple tasks concurrently on the same project (the runner works sequentially per
  task and the store pumps queued work one at a time).
- Rebuilding Claude Code features (MCP connectors, business SaaS integrations) inside the office.

## Decisions

### Runtime and transport: Node HTTP + `ws`, Vite-built SPA
- Serve REST endpoints under `/api/*`, WebSocket at `/ws`, and static files from `dist/` with an
  index.html fallback. During development Vite proxies `/api` and `/ws`.
- Why: minimal dependencies, matches the existing tsx workflow, avoids Express/Electron weight.
- Alternative considered: Express + separate server build. Rejected as unnecessary overhead.

### State model: snapshot broadcasting over WebSocket
- Every change triggers a debounced (`40ms`) full `OfficeState` snapshot broadcast to all clients;
  a 5-second refresh pushes timestamp-aging updates. Clients also fetch `/api/state` on load.
- Why: small state keeps the client reducer trivial and avoids partial-event bugs.
- Trade-off: payload grows with task log history; acceptable for a single-user office.

### Task orchestration and approval gate
- `TaskStore` owns the task lifecycle: `scheduled → queued → running → waiting_approval → approved/rejected/done/failed/cancelled`.
- Claude Code runs with `-p --output-format stream-json --verbose --model <m> --permission-mode acceptEdits --add-dir <brain> --append-system-prompt <sys> --allowedTools <list>`.
- The allowed tool list excludes push, PR creation/merge and publishing. On completion the server
  inspects git state: a branch commit moves the task to `waiting_approval`; uncommitted changes
  are also held with an explanatory reason; a clean read-only run finishes as `done`.
- Approval runs `git push -u origin <branch>` and, when configured, `gh pr create` in the project
  repo. Rejection records a decision and never touches the remote.
- Team mode: lead plans pieces, specialists run sequentially (selected by matching ids/departments
  mentioned in the plan, with round-robin fallback), then the lead synthesizes. A single shared
  workspace means specialist edits are visible in the final state.

### Persistence: JSON files under `data/`
- Tasks are stored in `data/tasks.json`; routine run state in `data/routines.json`; local
  configuration in `office.config.local.json`. Writes are debounced where frequent.
- On startup, interrupted `running` tasks are reconciled rather than stuck. This avoids a
  database dependency for a local tool.

### Live tracking through Claude Code hooks
- A small Node hook (`hooks/coding-office-hook.mjs`) forwards raw Claude Code hook payloads to
  `POST /api/hooks/event`; `LiveTracker` maps lifecycle events to session state and keeps the
  last 40 tool uses.
- Office-launched runs are registered as `source: 'office'` and finished by the runner.
- Hook installation modifies `~/.claude/settings.json` idempotently with a marker and can be
  uninstalled cleanly, preserving existing user hooks.

### Brain and skills
- Brain notes are markdown files with a title and wiki links; links and missing targets are
  validated and summarized for the UI.
- Skills are folders with `SKILL.md` front matter; shipped skills in `skills/` can be overridden
  by brain skills under `<brain>/Agents Office/skills/`. Unknown agent bindings are reported and
  unbound skills are skipped. Prompt building selects skills bound to the acting agent or pod.

### 3D office UI
- A single three.js orthographic isometric scene with pod zones, desks, monitors, seats and
  status rings driven by `agentStatus`; React panels handle all non-spatial UI.
- Alternative considered: continuing the original art/asset pipeline. Rejected to keep the bundle
  small and avoid business-themed assets.

### OpenSpec integration
- The repo is initialized with OpenSpec (project-scoped skills in `.agents/skills/` symlinked into
  `.claude/skills/`), `openspec/config.yaml` carries project constraints, behavior lives in
  `openspec/specs/`, and this change is archived as the design record.
- The upstream OpenSpec source is vendored at `vendor/openspec` with its `.git` directory removed
  so the repo keeps a local copy without an embedded remote; the CLI itself is consumed as the
  pinned devDependency `@fission-ai/openspec@2.4.2`.

## Risks / Trade-offs

- [Unattended Claude Code agent could make unintended edits] → `acceptEdits` is limited to the
  chosen project and brain `--add-dir`; commits stay local on a branch and remote side effects
  require approval; prompts and tool allowlist forbid push/PR/deploy.
- [Dirty working tree on main causes ambiguous approval] → the runner detects uncommitted changes
  and holds the task with an approval reason; approving such a task only closes it without push.
- [Hook payload compatibility across Claude Code versions] → the hook forwards raw JSON and the
  tracker ignores unknown events; unit tests cover mapping and history caps.
- [JSON persistence is not transactional] → single-process server, debounced writes and atomic-ish
  reload; tasks are reconciled at load; data/ is git-ignored.
- [Vendored OpenSpec grows the repo] → vendored copy is source-only used as reference; CLI comes
  from npm so validation does not depend on building vendor sources.

## Migration Plan

This is a clean rewrite: old business files were removed, the new TypeScript stack added, and the
first commit contains the new OpenSpec baseline. Rollback is reverting to the previous commit
before the rewrite. No data migration is needed because the old runtime data was not carried over.
