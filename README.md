# Coding Agents Office

A virtual office for a **coding AI agent team**. It links local coding-agent CLIs — Claude Code,
Codex, OpenCode, Cursor Agent and Agy (Antigravity) — to seats in an isometric 3D company headquarters, runs
tasks on your git repositories, visualizes Claude Code terminal sessions live, and keeps risky
actions — push, pull request, merge, deploy — behind an owner approval gate.

This repository is a lean TypeScript rewrite of a business-oriented agents office: business pods
(sales, marketing, finance, email/CRM connectors) are gone. The team is now five software
engineering pods with 22 seats: Engineering, Quality, Review, DevOps and Maintenance.

Specs and design records follow [OpenSpec](https://github.com/Fission-AI/OpenSpec); see
[`openspec/`](openspec/) and [`docs/openspec.md`](docs/openspec.md).

![The five office characters: Clawd for Claude Code, Forge for Codex, Nomad for OpenCode, Pointer for Cursor Agent and Orbit for Agy](docs/images/characters.png)

| Character | Coding CLI | How to spot them |
| --- | --- | --- |
| Clawd | Claude Code (`claude`) | Clay block on four stubby legs |
| Forge | Codex (`codex`) | Green, visor, antenna and ear bolts |
| Nomad | OpenCode (`opencode`) | Explorer hat, scarf and backpack |
| Pointer | Cursor Agent (`cursor-agent`) | Purple, with a mouse cursor overhead |
| Orbit | Agy (`agy`) | Round, circled by a ring and moon |

The office drives these CLIs directly, each with its own login. It needs no model API keys.

## Features

- **5 pods · 22 seats** — Tech Lead, Backend, Frontend, Fullstack, QA Lead, Unit Tests, E2E,
  Performance, Review Lead, Reviewer, Security, Accessibility, DevOps Lead, CI/CD, Release, SRE,
  Infra, Maintenance Lead, Dependencies, Refactor, Docs and Bug Triage.
- **Five linked coding CLIs** — Claude Code (`claude`), Codex (`codex`), OpenCode (`opencode`),
  Cursor Agent (`cursor-agent`) and Agy (`agy`). Each provider has its own character, colour and
  default model; availability and version are probed locally from each CLI's `--version` output.
- **Real coding runs** — each seat runs through its linked provider CLI against a configured git
  repository, in the repo itself, using the provider's JSON/stream output and the engineering
  brain (mounted via `--add-dir` for Claude Code or embedded in the combined prompt elsewhere).
- **Task orchestration** — assign a task to a pod/seat with optional provider/model overrides,
  schedule it for later, or run a **team** task: the pod lead plans, specialists execute
  sequentially, the lead synthesizes. Provider resolution is task override → seat → office
  default → provider default.
- **Approval gate** — agents edit files, run tests and commit on a feature branch. They are
  instructed never to push, open/merge pull requests or publish; Claude Code also has those tools
  excluded from its allowlist and Codex runs in a workspace-write sandbox. Only the server's
  approval action pushes the branch and opens a PR, and only after you click **Approve**.
  **Reject** leaves the remote untouched.
- **Live session tracking** — a small Claude Code hook relays terminal session events to the
  office, so external `claude` sessions and office-launched runs from every provider appear
  together with provider, model, status, current tool, prompt and tool history. Office-launched
  runs are tracked even without hooks.
- **Routines** — recurring engineering work scheduled in `routines.json` (daily, weekdays, weekly,
  hourly windows, every N minutes), validated, pauseable, runnable on demand and hot-reloaded when
  the file changes.
- **Engineering brain & skills** — markdown notes with wiki links (`brain/`) and reusable skill
  playbooks (`skills/`) bound to seats or pods, with brain overrides and prompt injection.
- **Projects UI** — add, edit or remove local git repositories (with an optional default branch)
  at runtime; saved to `office.config.local.json`.
- **Single-room 3D HQ** — React + TypeScript + Vite + three.js diorama: a company floor with city
  glazing, a video wall showing live office numbers, a glass boardroom and server room, reception,
  pantry, phone booths and five colour-coded pod carpets holding 22 dual-monitor workstations. Each provider has a distinct
  procedural character — Claude **Clawd**, Codex **Forge**, OpenCode **Nomad**, Cursor **Pointer**
  and Agy **Orbit** — with pod-colour accents and per-status animations (idle breathing and
  blinks, thinking sway with dots, working typing with monitor glow, waiting hops with an
  exclamation mark, error shakes). Orbit, zoom, reset view, hover for names, click-to-inspect, and
  keyboard-focusable seat and pod tags projected over the canvas.
- **Polished app shell** — shadcn/ui + ReUI sidebar shell (collapsible rail, hash-routed tabs and
  deep-linkable `#tasks/<id>` task links, status badges for provider/model/hooks/connection,
  approval count), ReUI alerts and badges,
  loading skeletons, reduced-motion support, skip link, announced form errors wired to fields
  with `aria-invalid`/`aria-describedby`, and a compact floor guide/inspector side
  panel. The task board supports text search and exact status filtering alongside the All, Active
  and Approvals views. Waiting-approval tasks offer one-click copy of the feature branch name, and finished
  tasks with a pull request offer copy of its link. The Providers tab shows each CLI's status,
  version and login hint, sets the office
  default provider and re-checks CLI availability on demand; the Inspector overrides a seat's
  linked provider/model.
- **Browser smoke check** — `npm run smoke` uses headless Chrome over CDP to visit every tab at
  desktop and mobile viewports, fail on page errors or horizontal overflow, and save screenshots.
- **OpenSpec integrated** — specs, archived change records, project skills and a pinned CLI.

## Architecture

```text
┌──────────────────────── Browser (React + TS + Vite + three.js) ────────────────────────┐
│ Isometric scene · Task board · Composer · Team · Providers · Live · Routines · Skills   │
│ Brain · Projects · Inspector                                                             │
└───────────────────────────────▲──────────────────────────────┬──────────────────────────┘
                                │ WebSocket: full OfficeState  │ REST /api/*
                                │ (debounced broadcasts)       │
┌───────────────────────────────┴──────────────────────────────▼──────────────────────────┐
│ server/index.ts — Node HTTP + ws, static dist/, routine scheduler, hook relay           │
│                                                                                          │
│  TaskStore (server/tasks.ts)        LiveTracker (server/live.ts)                         │
│   queue · team flow · approval       hook events + office runs → live sessions           │
│                                                                                          │
│  ProviderRunner (server/runner.ts)  config · roster · brain · skills · routines          │
│   stream-json adapters per CLI       loaders, validators, JSON persistence                │
│  server/providers.ts --version probe                                                     │
└───────────────┬───────────────────────────────┬──────────────────────────────────────────┘
                │ spawn                         │ spawn only after owner approval
                ▼                               ▼
   claude · codex · opencode ·             git push -u origin <branch> · gh pr create
   cursor-agent · agy                      cwd = project repo
   cwd = project repo
```

- **Shared types:** `shared/types.ts` is the single source of truth for both sides, and
  `shared/providers.ts` is the shared provider catalogue (ids, commands, characters, colours,
  default models and model validation).
- **Persistence:** JSON files under `data/` (`tasks.json`, `routines.json`) and
  `office.config.local.json`; all are git-ignored.
- **No database, no Electron, no Python** — just Node 22+, the installed provider CLIs and
  `git`/`gh`.

More detail: [`docs/architecture.md`](docs/architecture.md).

## Requirements

- **Node.js ≥ 22.20.0** (required by the OpenSpec CLI and Vite 7).
- **At least one linked coding-agent CLI on `PATH`**, authenticated with your own account:
  [Claude Code](https://docs.anthropic.com/en/docs/claude-code) (`claude`), Codex (`codex`),
  OpenCode (`opencode`), Cursor Agent (`cursor-agent`) and/or Agy (`agy`). The shipped roster
  assigns seats across all five; install or link the providers you want to run. Missing CLIs are
  reported as unavailable in the Providers tab without breaking startup.
- **`git`** on `PATH`; a GitHub CLI (`gh`) login is needed for automatic PR creation on approval.
- Linux or macOS (the hook installer edits `~/.claude/settings.json`).

## Quickstart

```bash
npm install
npm run check            # validate roster, brain, skills, routines, projects
npm run hooks:install    # optional: see your terminal Claude Code sessions live in the office
npm run build            # build the UI into dist/
npm start                # http://127.0.0.1:4520
```

`npm run hooks:install` updates `~/.claude/settings.json` idempotently (set `CLAUDE_CONFIG_DIR`
to use a different directory); restart your Claude Code terminals afterwards. `npm run
hooks:uninstall` removes only the office entry.

### Add your first project

Open **Projects** in the UI and add the absolute path to a local git repository (for example
`/home/you/code/my-app`). The folder must exist and contain `.git`. Changes are saved to
`office.config.local.json`, e.g.:

```json
{
  "projects": [{ "id": "my-app", "name": "My App", "path": "/home/you/code/my-app" }]
}
```

You can also put projects directly in `office.config.json`. Then open **Office**, pick the pod /
seat / project in the composer and assign a task. If your repository's default branch is not
`main` or `master` (for example `trunk` or `develop`), set it in the optional default branch
field so the office treats it as the base branch rather than a feature branch.

### Development

Run the API server and Vite separately; Vite proxies `/api` and `/ws` to port 4520:

```bash
npm run dev:server   # tsx watch server/index.ts
npm run dev          # http://127.0.0.1:5173
```

## How work flows

1. **Create a task** (`POST /api/tasks` or the composer). Choose pod, optional seat within that pod,
   project, optional provider/model override, optional team mode and optional schedule time.
   Without a seat, the pod lead runs it. The task records the resolved provider and model.
2. **Task queue** — queued tasks run one at a time. The agent gets a system prompt with its role,
   standing brief, engineering handbook excerpts, bound skills, owner rules and the hard rule:
   never push, open a PR, merge or deploy — work on a feature branch and commit locally.
3. **Run** — `ProviderRunner` spawns the resolved provider in the project directory:

   ```text
   Claude      claude -p --output-format stream-json --verbose --model <model>
                 --permission-mode acceptEdits --add-dir <brain>
                 --append-system-prompt <prompt> --allowedTools <allowlist>
   Codex       codex exec --json --skip-git-repo-check -C <cwd> -s workspace-write
                 -c approval_policy="never" [-m <model>] [--effort <effort>]
   OpenCode    opencode run --format json --auto [--model <model>] <combined prompt>
   Cursor      cursor-agent -p --output-format stream-json --trust --workspace <cwd>
                 --force [--model <model>] <combined prompt>
   Agy         agy --output-format stream-json --mode accept-edits --sandbox
                 [--model <model>] [--effort <effort>] --print=<combined prompt>
   ```

   Provider stream events become normalized task logs (`text`, `tool`, `result`, `error`),
   session ids, text output and cost when the CLI reports it. Claude's allowlist covers file
   reading/editing, local git commands, test/package managers, compilers and read-only
   `gh pr`/`gh run` inspection; it deliberately excludes `git push`, `gh pr create`,
   `gh pr merge` and publishing. Other providers receive the same operating rules in the prompt,
   Codex stays in workspace-write sandbox mode, and no provider receives a dangerous
   full-access or permission-skipping flag. A CLI that is not installed fails the task with a
   clear message.
4. **Approval gate** — after a successful run the server inspects the repo:
   - commits on a branch other than the default branch → `waiting_approval` with the branch name;
   - uncommitted changes → `waiting_approval` explaining what was left dirty (approving closes it
     without pushing);
   - no changes on the default branch → `done`.
   Default branches include `main`, `master`, `HEAD`, the project's optional `defaultBranch`, the
   remote's `origin/HEAD` target and git's `init.defaultBranch`, so a detected `trunk` or
   `develop` default branch is never offered for push even if `defaultBranch` is unset.
5. **Approve / reject** — approving a branch task runs `git push -u origin <branch>` and, when
   enabled, `gh pr create --fill --head <branch>` **from the server**, then stores the PR URL on
   the task. Approving a task whose branch is now a known default branch fails without pushing.
   Rejecting marks the task rejected and never touches the remote.
6. **Persistence** — tasks live in `data/tasks.json`, keeping the newest 100 finished tasks while
   preserving active and approval-pending tasks. Log bursts are coalesced briefly before writing
   while structural task changes write immediately. A task that was `running` when the server
   stopped is marked failed with an explanation on the next start.

### Team tasks

With `TEAM` enabled (or `"team": true`), the pod lead plans pieces, up to
`teams.max - 1` specialists run sequentially (matched from the plan by seat id or name, with
round-robin fallback), and the lead synthesizes the final output. All specialists work in the same
project working tree.

## The team — 5 pods, 22 seats

| Pod | Lead | Specialists |
| --- | --- | --- |
| Engineering | Tech Lead | Backend, Frontend, Fullstack |
| Quality | QA Lead | Unit Tests, E2E, Performance |
| Review | Review Lead | Reviewer, Security, Accessibility |
| DevOps | DevOps Lead | CI/CD, Release, SRE, Infra |
| Maintenance | Maintenance Lead | Dependencies, Refactor, Docs, Bug Triage |

The roster lives in `office.agents.json` and links seats across all five providers (Claude 5,
Codex 5, OpenCode 4, Cursor 4, Agy 4). Local customisation goes in `office.agents.local.json`
with entries `{ "id": "<seat id>", "name"?, "role"?, "does"?, "brief"?, "tools"?, "provider"?, "model"?, "effort"? }`;
`id`, `department` and `lead` cannot be changed locally so pod ownership stays valid. You can
also select a provider/model for a seat (and reasoning effort where the CLI supports it) in the
Inspector (`POST /api/agents/:id`).

## Routines

`routines.json` ships four engineering routines: flaky-test triage, open-PR review round,
dependency audit and docs drift check. Each routine has:

```json
{
  "id": "dependency-audit",
  "dept": "maintenance",
  "agent": "maintlead",
  "title": "Audit dependencies for outdated and vulnerable packages",
  "text": "Check the project's dependencies …",
  "when": { "kind": "weekly", "days": [1], "at": "09:00" },
  "needsOk": true
}
```

Schedule kinds: `daily` (`at`), `weekdays` (`at`), `weekly` (`days` + `at`), `hourly` (`every`,
`from`, `to`, optional `weekdaysOnly`) and `minutes` (`every`). Optional fields: `paused`,
`needsOk`, `team`, `model`, `projectId`, `start` (on time-based schedules).

- The scheduler checks every 10 seconds and re-reads `routines.json` when its modification time
  changes, so edits on disk land without a restart.
- The Routines tab supports Run now, Pause/Resume, Delete, creating and editing routines. The
  form covers every schedule kind (daily, weekdays, weekly on selected days, hourly window with
  interval and weekdays-only option, or every N minutes), an optional start date, a
  plain-English preview, and targeting fields for project, CLI, model and team mode. Editing
  preserves the routine id and paused state, and clearing a target field removes it.
- Run state (`lastRun`, `nextRun`, `lastTaskId`) is stored in `data/routines.json`.
- `needsOk: false` means the routine reports without a branch to approve; `true` keeps the
  approval gate for commits it produces.

## Brain, skills and owner rules

- **Brain** (`brain/`, configurable via `brain` in config) — markdown notes read by the office. The
  shipped `brain/00-Meta/` is an engineering handbook: architecture, coding standards, engineering
  handbook, review checklist, testing strategy, definition of done, security checklist, release
  process, incident runbook and logs. Notes support wiki links; broken links are reported. Notes
  and skill playbooks are rendered as markdown in the Brain and Skills tabs, wiki links jump to
  the linked note, and the open note shows outgoing and incoming links. Notes are injected into
  agent prompts (bounded excerpts) and browsable in the Brain tab.
- **Skills** (`skills/<name>/SKILL.md`) — playbooks with front matter:

  ```markdown
  ---
  name: pr-review
  description: How this team reviews pull requests
  agents: [reviewlead, reviewer, security, a11y]
  departments: [review]
  ---
  Instructions…
  ```

  A skill applies to agents listed in `agents` or every seat in a pod listed in `departments`.
  A skill of the same name under `<brain>/Agents Office/skills/<name>/SKILL.md` replaces the shipped
  one. Unknown agents/departments, missing descriptions, missing bindings and oversized files are
  reported in the Skills tab and by `npm run check`.
- **Owner rules** — markdown files in `<brain>/Agents Office/feedback/*.md` are appended to every
  agent's system prompt as owner rules.

## Live sessions

The Live tab shows activity from office runs and Claude Code terminals in real time:

- **Terminal sessions** come from the Claude Code hook (`hooks/coding-office-hook.mjs`), installed
  with `npm run hooks:install`. The hook posts raw Claude Code hook JSON to
  `POST /api/hooks/event` and always exits 0 quickly so a stopped office never blocks Claude Code.
  Hooked events: `SessionStart`, `UserPromptSubmit`, `PreToolUse`, `PostToolUse`,
  `PostToolUseFailure`, `Stop`, `StopFailure`, `Notification`, `PermissionRequest`,
  `PermissionDenied`, `SubagentStart`, `SubagentStop`, `SessionEnd`.
- **Office runs** from every provider are registered automatically with source `office`, the
  resolved provider and model, and finished when the agent process exits. They set
  `CO_OFFICE_RUN=1` so the Claude Code hook ignores their own events.
- Each session keeps status (`idle`, `working`, `waiting`, `ended`), provider, project, cwd,
  model, last prompt, current tool and the last 40 tool uses. Ended sessions ignore further
  events. The Live tab shows active sessions' running time and last update, and ended sessions'
  end time and total duration.

## Configuration

Configuration layers, lowest to highest precedence:

1. `office.config.json` (shipped defaults)
2. `office.config.local.json` (git-ignored local overrides; Projects UI writes `projects` here)
3. Environment variables: `PORT`, `CO_NAME`, `CO_PROVIDER`, `CO_MODEL`

| Key | Default | Meaning |
| --- | --- | --- |
| `name` | `Coding Agents Office` | Display name |
| `brain` | `./brain` | Brain directory, relative to repo root |
| `port` | `4520` | HTTP/WS port (bound to `127.0.0.1`) |
| `provider` | `claude` | Default provider: `claude`, `codex`, `opencode`, `cursor` or `agy` |
| `model` | `sonnet` | Default model for the selected provider. Claude accepts `sonnet`, `opus` or `fable`; other providers accept an explicit model string or empty for the CLI default |
| `projects` | `[]` | `{ id, name, path, defaultBranch? }` — git repo path relative to repo root or absolute |
| `approval.push` | `true` | Whether approval pushes the branch |
| `approval.pullRequest` | `true` | Whether approval opens a PR via `gh` |
| `teams.enabled` | `true` | Allow team tasks |
| `teams.max` | `4` | Lead + up to 3 specialists |
| `routines.enabled` | `true` | Run the routine scheduler |
| `timeoutSeconds` | `900` | Per-agent run timeout (clamped 30–7200) |

Other environment variables: `CO_BIN` (Claude CLI binary, default `claude`),
`CODING_OFFICE_URL` (hook relay target), `CLAUDE_CONFIG_DIR` (hooks installer target).
Unknown `CO_PROVIDER` values and invalid `CO_MODEL` values for the selected provider are ignored.

Provider and model can also be changed at runtime:

- **Providers tab** — set the office default provider (`POST /api/providers/default`, persisted to
  `office.config.local.json`) and re-check CLI availability on demand (`POST /api/providers/recheck`).
  The panel shows each CLI's command, availability, detected version, default model, model
  suggestions and login hint.
- **Inspector** — link a seat to another provider, optional model override and reasoning effort
  for Claude, Codex and Agy (`POST /api/agents/:id`, persisted to `office.agents.local.json`).
- **Composer** — override provider and/or model for a single task (`POST /api/tasks`). CLI
  pickers label providers not found on `PATH` as not installed and warn when the selected run
  CLI is missing.

Credentials stay in each CLI's own login/config; the office never reads, stores or prints them.
Resolution order is task override → seat override → office default → provider default.

## OpenSpec

This project uses [OpenSpec](https://github.com/Fission-AI/OpenSpec) for spec-driven development.

- `openspec/specs/` — source of truth for system behaviour, by capability.
- `openspec/changes/` — proposed changes (proposal, spec deltas, design, tasks); completed ones are
  archived under `openspec/changes/archive/` with specs merged into `openspec/specs/`.
- `openspec/config.yaml` — project constraints and rules for artifacts (coding-only scope, strict
  TypeScript, approval gate, OpenSpec-first workflow).
- `.agents/skills/` and `.claude/skills/` — OpenSpec workflow skills installed for Claude Code and
  OpenCode (`.claude/skills/*` are symlinks into `.agents/skills/`).
- `vendor/openspec/` — upstream OpenSpec source snapshot (MIT, v2.4.2) vendored **without its
  `.git` directory or remote**, kept as a local reference. The runnable CLI is the pinned
  devDependency `@fission-ai/openspec@2.4.2`, so no global install is needed:

  ```bash
  npm run specs:list                      # openspec list
  npm run specs:validate                  # openspec validate --all --strict
  npx openspec new change <kebab-name>    # start a change
  npx openspec status --change <name>
  npx openspec archive <name> --yes       # merge specs and archive
  ```

Do not edit files under `vendor/openspec/`. See [`docs/openspec.md`](docs/openspec.md) for the
workflow, and [`AGENTS.md`](AGENTS.md) for agent instructions.

## Vendored references

Reference repositories are kept as read-only source snapshots under `vendor/` with their `.git`
directories and remotes removed, so this project has a single origin and works offline:

| Path | Upstream | License | Used for |
| --- | --- | --- | --- |
| `vendor/openspec/` | [Fission-AI/OpenSpec](https://github.com/Fission-AI/OpenSpec) | MIT | OpenSpec CLI reference source (runnable CLI is the pinned devDependency) |
| `vendor/better-ui/` | [jakubkrehel/skills](https://github.com/jakubkrehel/skills) | MIT | `better-ui` design/polish rules (surfaces, icons, layout, typography, motion, accessibility) |
| `vendor/impeccable/` | [pbakaus/impeccable](https://github.com/pbakaus/impeccable) | Apache-2.0 | Impeccable craft floor, polish and audit guidance |
| `vendor/ClaudeAnimationBase/` | [JohnHeibel/ClaudeAnimationBase](https://github.com/JohnHeibel/ClaudeAnimationBase) | MIT | Clawd (Claude) character design, palette, expressions and animation principles |

Do not edit files under `vendor/`. The UI/3D polish work applies these references in our own
Three.js code: Clawd is rebuilt procedurally in Three.js (rather than using the upstream p5.js
renderer) following the character design and animation principles from `ClaudeAnimationBase`.

## Scripts

| Script | What it does |
| --- | --- |
| `npm start` | Run the office server with `tsx` (UI from `dist/`) |
| `npm run dev:server` | Run the server in watch mode |
| `npm run dev` | Run Vite on port 5173 with API/WS proxy |
| `npm run build` | Build the frontend into `dist/` |
| `npm run typecheck` | Strict TypeScript checks for client and server/test configs |
| `npm test` | Run Vitest tests |
| `npm run check` | Validate config, roster, brain, skills, routines and projects |
| `npm run smoke` | Headless Chrome smoke check of every tab at desktop/mobile viewports (server must be running; flags: `--url`, `--out`, `--chrome`, `--viewports`, `--tabs`, `--timeout-ms`, `--no-screenshots`) |
| `npm run verify` | typecheck + test + check + specs:validate + build |
| `npm run specs:validate` | `openspec validate --all --strict` |
| `npm run hooks:install` / `hooks:uninstall` | Install/remove the Claude Code hook relay |

GitHub Actions is disabled on this repository. `npm run verify` is the merge gate: run it locally
(typecheck, tests, office check, OpenSpec strict validation and production build) before opening
or merging a PR, and record the result in the PR checklist. No hosted CI workflow is used.

## Project structure

```text
server/           Node HTTP+WS server, config, roster, brain, skills, routines, runner, providers, live, tasks
shared/types.ts   Shared TypeScript domain types
shared/providers.ts  Provider catalogue, character metadata and model validation
src/              React + Vite frontend (ReUI/shadcn shell, panels, office scene)
src/components/ui/    shadcn components (base-nova / Base UI)
src/components/reui/  ReUI components (Alert, Badge, Frame)
src/office/           Room layout, procedural textures and the isometric room builder
src/components/Clawd.ts  Procedural Three.js Clawd rig (Claude)
src/components/characters.ts  Provider character selector (Clawd, Forge, Nomad, Pointer, Orbit)
hooks/            Claude Code hook relay (coding-office-hook.mjs)
scripts/          Hook installer/uninstaller and browser smoke script
brain/            Engineering handbook notes (markdown + wiki links)
skills/           Shipped skill playbooks (SKILL.md)
tests/            Vitest suites (config, roster, skills, routines, live, runner, providers, provider-runner, tasks, hooks)
openspec/         OpenSpec specs, config.yaml, changes and archive
vendor/           Read-only reference snapshots without .git: openspec, better-ui, impeccable, ClaudeAnimationBase
docs/             Architecture, OpenSpec workflow and credits/licenses docs
office.agents.json 22-seat / 5-pod roster
routines.json     Engineering routines
office.config.json Default office configuration
.github/          Issue templates and PR template (GitHub Actions disabled; verify locally)
```

## Safety notes

- The server answers only requests addressed to `127.0.0.1`/`localhost`, and refuses browser
  requests from other origins, so a website you visit cannot drive the office.
- Agent processes get a git environment whose network push URLs are dead, and Claude Code is also given a
  deny list for push, PR, merge and publish. This stops accidents; it is **not a sandbox**. Cursor
  Agent and OpenCode run with auto-approval, and any agent allowed to run `node` or `python` could
  work around it. Run the office in a container or VM for code or prompts you do not trust.
- Restart `npm start` after updating: a running server keeps the old code.

- The server binds to `127.0.0.1` by default and has no authentication; do not expose it to
  untrusted networks.
- Agent runs execute on your machine under each linked provider's CLI login with file editing
  allowed in the project directory. Use dedicated git repositories and review diffs before
  approving pushes/PRs.
- Never commit `data/`, `office.config.local.json`, `office.agents.local.json` or secrets.
  Provider credentials remain owned by each CLI (for example `~/.claude`, `~/.codex`,
  `~/.config/opencode`, Cursor and Agy login stores).
- Automatic PR creation uses your local `gh` authentication; leave `approval.pullRequest` false to
  push branches without opening PRs.

## Credits & license

MIT licensed — see [`LICENSE`](LICENSE). The complete list of every upstream source, library,
design system, tool and inspiration we use, with licenses, lives in
[`docs/credits.md`](docs/credits.md).

Highlights:

- Concept: [ajsahni/agents-office](https://github.com/ajsahni/agents-office) (MIT), rewritten for
  coding agents; visual inspiration from [W17ant/Claude-Office](https://github.com/W17ant/Claude-Office)
  (MIT) — all room geometry and textures are procedural in our own Three.js code.
- [OpenSpec](https://github.com/Fission-AI/OpenSpec) (MIT, vendored at `vendor/openspec`, CLI pinned
  as `@fission-ai/openspec`), [better-ui](https://github.com/jakubkrehel/skills) (MIT, vendored at
  `vendor/better-ui`), [Impeccable](https://github.com/pbakaus/impeccable) (Apache-2.0, vendored at
  `vendor/impeccable`), and [ClaudeAnimationBase](https://github.com/JohnHeibel/ClaudeAnimationBase)
  (MIT, vendored at `vendor/ClaudeAnimationBase`) for Clawd's design and animation principles.
- UI built with [shadcn/ui](https://ui.shadcn.com/) and [ReUI](https://reui.io/) on Base UI and
  Tailwind CSS (MIT), Lucide icons (ISC) and the Geist typeface (OFL-1.1).
- Scene and server built with [three.js](https://threejs.org/), React, Vite, TypeScript, ws, tsx and
  Vitest.
