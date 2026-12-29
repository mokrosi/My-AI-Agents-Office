# Architecture

This document explains how the Coding Agents Office is put together. Behaviour contracts live in
[`openspec/specs/`](../openspec/specs/); design rationale for the rewrite is in
[`openspec/changes/archive/`](../openspec/changes/archive/).

## Overview

The office is a single Node.js process (`tsx server/index.ts`) plus a static React/Vite bundle in
`dist/`.

- **HTTP API** — `/api/*` JSON routes (state, tasks, chat, routines, projects, brain note, skill
  body, hooks status/event, health).
- **WebSocket** — `/ws` pushes full `OfficeState` snapshots. Mutations call `broadcast()`, which is
  debounced (40ms) and serialized; a 5-second interval refreshes aging timestamps. On connect a
  client immediately receives a snapshot.
- **Static UI** — `dist/` is served for non-API GET requests, falling back to `index.html`.
- **Scheduler** — a 10-second interval ticks scheduled tasks and routines and reloads
  `routines.json` when its mtime changes.

All clients share the same view of state; there is no per-client reducer.

## Server modules

| Module | Responsibility |
| --- | --- |
| `server/index.ts` | `createOffice(root)` runtime (config, roster, skills, brain, tasks, live, routine scheduler, broadcast, clients); `startServer(root)` HTTP/WS routes and static serving |
| `server/config.ts` | `loadConfig` layering, normalization/clamping, `resolveProjectPath`, `projectIsGitRepo`, `slug`, `readJson` |
| `server/roster.ts` | Pod constants, roster loading with local overrides, `validateRoster`, `leadOf`, `deptAgents`, `findAgent` |
| `server/brain.ts` | Markdown note indexing, title/excerpt extraction, wiki-link graph, `readBrainNote` |
| `server/skills.ts` | Skill folder discovery, front-matter parsing, binding validation, brain override, `skillsContext`, `readSkillBody` |
| `server/routines.ts` | `loadRoutines`/`saveRoutines`, `validateRoutines`, `nextRun` schedule computation, `describeWhen` |
| `shared/providers.ts` | Provider catalogue (`claude`, `codex`, `opencode`, `cursor`, `agy`), character/colour metadata, provider-aware model validation and normalization |
| `server/providers.ts` | `probeProvider`/`probeProviders` availability and version checks via each CLI's `--version` |
| `server/runner.ts` | `ALLOWED_TOOLS`, provider arg builders (`claudeArgs`, `codexArgs`, `opencodeArgs`, `cursorArgs`, `agyArgs`), stream parsers, `ProviderRunner` (spawn provider CLI, git/gh approval actions) and `ClaudeRunner` compatibility subclass |
| `server/prompt.ts` | System, task, team plan, specialist and synthesis prompts |
| `server/live.ts` | `mapHookEvent` payload mapping; `LiveTracker` session store and tool-history cap |
| `server/tasks.ts` | `TaskStore`: validation, creation, queue pump, single/team runs, git inspection, approval gate, persistence, recovery |
| `server/check.ts` | Diagnostics used by `npm run check` |

### Runtime wiring

`createOffice` constructs config, roster, skills, brain, `LiveTracker`, `TaskStore`, provider
availability probes and the routine scheduler. `TaskStore` callbacks (`onChange`,
`onAgentStatus`) and hook events call the same `broadcast()`. Adding a project persists
`office.config.local.json` and broadcasts; `POST /api/providers/default` and
`POST /api/agents/:id` persist local provider/model overrides and mutate the runtime config/roster
in place before broadcasting.

### Task lifecycle

```text
scheduled ──(time reached)──► queued ──► running ──► waiting_approval ──(approve)──► approved
                                          │                │
                                          │                └──(reject)───────────► rejected
                                          ├──(no changes)─────────────────────────► done
                                          └──(error/timeout)──────────────────────► failed

queued/scheduled ──(cancel)──► cancelled
```

- Queue runs one task at a time (`TaskStore.pump`).
- Git inspection compares the current branch with the project default branch. Branch commits and
  dirty working trees require approval; clean default-branch runs finish as `done`.
- `approve` is the only path that invokes `pushAndOpenPR` (push + `gh pr create --fill`).
- `data/tasks.json` is written atomically (`.tmp` + rename); logs are capped at 600 entries.

### Team flow

1. Lead receives `buildTeamPlanPrompt` and returns numbered/bulleted plan items.
2. `splitPlanPieces` extracts pieces; specialists (non-leads of the pod, capped at
   `teams.max - 1`) are matched from the plan text, or round-robin if none match. Each specialist
   gets its piece and a specialist prompt referencing the lead's plan.
3. Lead receives all specialist output and produces the final synthesis.

### Provider resolution and execution

`resolveProviderModel` in `server/tasks.ts` resolves the effective provider and model for a run:
task override → seat override → office default → provider default. Team tasks resolve each seat
individually (lead and specialists) while the task records its overall provider/model for display.
Task provider/model overrides are validated at creation.

`ProviderRunner` builds each CLI's safe non-interactive invocation in the project directory:

| Provider | Invocation shape |
| --- | --- |
| Claude | `claude -p --output-format stream-json --verbose [--model] --permission-mode acceptEdits --add-dir <brain> --append-system-prompt <prompt> --allowedTools <allowlist>` (task on stdin) |
| Codex | `codex exec --json --skip-git-repo-check -C <cwd> -s workspace-write -c approval_policy="never" [-m <model>] [--effort]` (combined prompt on stdin) |
| OpenCode | `opencode run --format json --auto --title … [--model] <combined prompt>` |
| Cursor | `cursor-agent -p --output-format stream-json --trust --workspace <cwd> --force [--model] <combined prompt>` |
| Agy | `agy --output-format stream-json --mode accept-edits --sandbox [--model] [--effort] --print=<combined prompt>` |

Each provider's JSON/stream events are normalized into `ParsedStreamLine` results (`logs`,
`sessionId`, `result`). Malformed/non-JSON lines are ignored. If a CLI exits successfully without an
explicit result event, accumulated assistant text is synthesized as the result; if the CLI is
missing, the run fails with a message naming the command.

### Prompt assembly

`buildSystemPrompt` combines agent identity/role, standing brief, brain handbook excerpts, skills
matching the agent id or pod, owner rules (from `<brain>/Agents Office/feedback/*.md`), project
context, and hard rules for the approval gate. Providers without a system-prompt flag receive the
combined system + task prompt; Claude receives the system prompt via `--append-system-prompt`.
Prompts live in `server/prompt.ts`.

### Approval & permission boundary

- `claudeArgs` sets `--permission-mode acceptEdits`, `--add-dir <brain>` and `--allowedTools` from
  `ALLOWED_TOOLS`; Claude is the only provider with a per-tool allowlist.
- `ALLOWED_TOOLS` deliberately has read/edit tools, local git, test/package/build commands and
  read-only `gh pr`/`gh issue`/`gh run` introspection. It has no push, PR create/merge, or publish
  commands.
- Codex runs with `workspace-write` sandboxing and never receives danger-full-access or
  approval-bypass flags; Agy runs with `--sandbox`/`--mode accept-edits` and never receives
  permission-skipping flags; Cursor/OpenCode use their non-interactive edit modes without
  dangerous sandbox-disable flags. Every provider receives the same operating rules forbidding
  push, PR/merge, deploy and secret printing, and every run passes through the same post-run
  branch/dirty-tree approval detection.
- `pushAndOpenPR` uses `spawnSync('git', ['push', '-u', 'origin', branch])` then
  `spawnSync('gh', ['pr', 'create', '--fill', '--head', branch])`; an existing PR URL in output is
  reused. Only `TaskStore.approve` calls it.
- Office runs set `CO_OFFICE_RUN=1` in the child environment so `hooks/coding-office-hook.mjs`
  exits immediately and does not double-report office sessions.

### Live sessions

`LiveTracker.apply(payload)` maps Claude Code hooks into `LiveSession` records with provider
`claude`. Terminal sessions come through `/api/hooks/event`; office runs from any provider are
started with `trackOfficeSession(sessionId, …, model, provider)` once the stream reports a session
id and finished with `finishOfficeSession`. Ended sessions are immutable; tool history is capped at
40 entries.

### Routines

`nextRun(when, from)` computes the next local-time occurrence for daily, weekdays, weekly, hourly
window (optionally weekdays only) and interval schedules, honouring `start`. The scheduler marks
next runs lazily, fires due routines into `TaskStore.create`, records `lastRun`/`lastTaskId` in
`data/routines.json`, and reschedules after failures. External edits to `routines.json` are
detected by mtime and reloaded.

## Frontend

- **Shell** — `src/main.tsx` mounts `App`; `src/App.tsx` holds WebSocket state sync, hash-routed
  tabs (`#office`, `#tasks`, `#team`, `#providers`, `#live`, `#routines`, `#skills`, `#brain`,
  `#projects`) and selection state. The layout is a shadcn/ui `Sidebar` app shell (`SidebarProvider` → collapsible
  `Sidebar` → `SidebarInset` with sticky header and a scrollable `<main id="office-main">`) with
  ReUI `Badge`/`Alert` status surfaces, loading skeletons and a skip link.
- **Single-room scene** — `src/components/OfficeScene.tsx` builds the three.js scene once: an
  orthographic camera auto-fitted to the room bounds, `OrbitControls`, ACES tone mapping with soft
  shadows, raycast hover/selection, zoom/reset toolbar and a DOM overlay of projected pod tags and
  seat name tags (shown on hover, keyboard focus or selection; `aria-label`s on every button).
  The room shell lives in `src/office/buildRoom.ts` (floor platform, cut-away back and left walls,
  city glazing, video wall, glass boardroom and server room, reception, pantry, phone booths,
  standing table, five pod carpets, plants, lighting). `src/office/layout.ts` defines the
  five pod zones and maps roster agents to seats; `src/office/textures.ts` draws all canvas textures
  (floor tiles, city skyline, code screens, video wall, reception sign); `board.ts` derives the
  video wall numbers from office state.
- **Characters** — `src/components/Clawd.ts` builds Claude's Clawd procedurally in Three.js from
  the design and animation principles in `vendor/ClaudeAnimationBase` (blocky clay body, four
  stubby legs, arm nubs, slit eyes, lead crown, emote bubbles, and per-status poses for idle,
  thinking, working, waiting and error, scaled down under `prefers-reduced-motion`).
  `src/components/characters.ts` selects provider-specific rigs for Codex (Forge, boxy robot with
  visor and antenna), OpenCode (Nomad, floating capsule with hover ring), Cursor (Pointer, angular
  crested bot) and Agy (Orbit, spherical drone with halo), all sharing the same status/lead/dispose
  contract and keeping a small pod-colour accent.
- **Panels** — `Composer` (task provider/model overrides), `TaskBoard` (provider/model in list and
  detail), `TeamPanel` (provider/model badges), `ProvidersPanel` (CLI availability/version, default
  provider selection), `LivePanel` (provider/model), `RoutinesPanel`, `SkillsPanel`, `BrainPanel`,
  `ProjectsPanel`, `Inspector` (seat provider/model override), and `FloorGuide`, all styled with
  Tailwind utilities, shadcn components (`src/components/ui/*`) and ReUI components
  (`src/components/reui/*`).
- **Tokens & styling** — `src/styles.css` holds the dark design tokens (`@theme inline`),
  shadcn/ReUI semantic tokens, layout and scene-overlay classes. Motion is limited to hover colour
  transitions, one view entrance and the scene animation; custom CSS never uses `transition-all`
  and honours `prefers-reduced-motion`.
- `vite.config.ts` adds the React and Tailwind plugins, the `@/` alias to `src/` and proxies `/api`
  and `/ws` to `http://127.0.0.1:4520` in dev. `components.json` registers the shadcn (`base-nova`,
  Base UI) and `@reui` registries.
- Sources and licenses for UI components, fonts, icons and reference repos are listed in
  [`docs/credits.md`](credits.md).

## Data and configuration files

| File | Tracked? | Purpose |
| --- | --- | --- |
| `office.config.json` | yes | Shipped config, default provider/model and defaults |
| `office.config.local.json` | no | Local overrides; project list written by UI/API |
| `office.agents.json` | yes | 22-seat coding roster with provider links across all five CLIs |
| `office.agents.local.json` | no | Per-seat editable overrides (including provider/model) |
| `routines.json` | yes | Routine definitions |
| `data/tasks.json` | no | Persisted tasks and logs |
| `data/routines.json` | no | Routine run state |
| `brain/` | yes | Engineering handbook notes |
| `skills/` | yes | Shipped skill playbooks |

## Vendored references

`vendor/` holds read-only reference snapshots cloned with `.git` and remotes removed:
`vendor/openspec` (MIT), `vendor/better-ui` (MIT), `vendor/impeccable` (Apache-2.0) and
`vendor/ClaudeAnimationBase` (MIT). They are not runtime dependencies of the app; their guidance
and character/animation design are applied in our own TypeScript + Three.js code. See
[`docs/credits.md`](credits.md) for the full source and license list.

## Testing strategy

- Vitest (`tests/*.test.ts`) runs in Node forks.
- Pure modules (config, roster, skills, routines, brain, live, runner parsing, prompts, hook
  installer) are unit tested directly, with temp directories for filesystem cases.
- `TaskStore` tests use a fake `Runner` and real temporary git repositories to exercise branch
  detection, approval/push/PR handoff, rejection, cancellation, failures, persistence, provider/
  model resolution and the team flow without spawning real CLIs.
- Provider tests cover the catalogue, config/roster validation, availability probing, argument
  builders, stream parsers, `ProviderRunner` execution with fake scripts, and local override API
  persistence with stub PATH binaries.
- `npm run check` validates shipped data assets end to end (configuration, roster, brain, skills,
  routines, projects, default provider/model, seat provider links and CLI availability), and
  `npm run specs:validate` checks OpenSpec specs and archived changes.
- GitHub Actions is disabled on this repository; `npm run verify` runs every check locally and is
  the required merge gate.
