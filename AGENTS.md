# AGENTS.md — Coding Agents Office

Instructions for coding agents working in this repository. `CLAUDE.md` points here.

## What this repo is

A TypeScript virtual office for a coding AI agent team. The server (`server/`) runs Claude Code
CLI agents on configured git projects, enforces an owner approval gate for push/PR/merge/deploy,
tracks live Claude Code sessions via hooks, and serves a React + three.js frontend (`src/`).
Behaviour is specified with OpenSpec in `openspec/`.

## Non-negotiable invariants

- **Coding-only scope.** Never reintroduce business departments or connectors (sales, marketing,
  finance, email, CRM, Gmail/Notion-style MCP integrations). Pods are exactly: Engineering,
  Quality, Review, DevOps, Maintenance.
- **Approval gate.** Claude Code tool allowlists in `server/runner.ts` must never include
  `git push`, `gh pr create`, `gh pr merge` or publishing. Push and PR creation happen only in
  `Runner.pushAndOpenPR` after the owner approves a `waiting_approval` task.
- **TypeScript strict.** All code is TS (server ESM run via `tsx`, strict mode,
  `noUncheckedIndexedAccess`). Shared types live in `shared/types.ts`; do not duplicate them.
- **No Electron, no SQLite, no Python hooks.** Runtime data goes in git-ignored `data/` or local
  override files (`office.config.local.json`, `office.agents.local.json`). Never commit secrets or
  `node_modules`, `dist`, `data`.
- **Do not edit anything under `vendor/`.** Reference repos are upstream source snapshots with
  `.git` and remotes removed: `vendor/openspec/` (CLI is the pinned devDependency
  `@fission-ai/openspec`), `vendor/better-ui/` (better-ui skill), `vendor/impeccable/`
  (Impeccable craft/polish/audit guidance) and `vendor/ClaudeAnimationBase/` (Clawd character and
  animation principles). Never add nested `.git` directories or remotes inside `vendor/`.
- **No GitHub Actions.** The owner has disabled GitHub Actions on this repository. Do not add
  workflow files or gate merges on hosted CI; local `npm run verify` is the required merge gate.

## OpenSpec-first workflow

Specs in `openspec/specs/` are the source of truth. Do not change observable behaviour without a
spec update. Use the OpenSpec CLI (already installed locally):

```bash
npm run specs:list                          # list changes and specs
npx openspec new change <kebab-name>        # scaffold a change (proposal, specs, design, tasks)
npx openspec status --change <name> --json
npx openspec instructions <artifact> --change <name> --json
npm run specs:validate                      # openspec validate --all --strict
npx openspec archive <name> --yes           # merge spec deltas into openspec/specs/ and archive
```

The workflow skills are in `.agents/skills/` (symlinked into `.claude/skills/`):
`openspec` (start here), `openspec-explore`, `openspec-propose`, `openspec-apply-change`,
`openspec-update-change`, `openspec-sync-specs`, `openspec-archive-change`. Follow them:
propose → review → apply → verify → archive. Keep `openspec/config.yaml` rules in mind (they are
injected into every artifact workflow). When archiving, make sure every task checkbox is `[x]`.

If you change `openspec/config.yaml`, load the `openspec` skill first.

## Issue → branch → PR tracking

Every piece of work is tracked on GitHub:

1. Create or reference an issue (`gh issue create` / issue templates in `.github/ISSUE_TEMPLATE/`).
2. Branch from `main`: `feat/<slug>`, `fix/<slug>`, `docs/<slug>`, `chore/<slug>`.
3. Commit with conventional prefixes (`feat:`, `fix:`, `docs:`, `test:`, `chore:`, `refactor:`)
   and reference the issue.
4. Open a PR with `gh pr create`; the body must include `Closes #<issue>` and complete the PR
   template (spec update, approval gate unchanged, verification commands).
5. Run `npm run verify` locally (typecheck, tests, check, OpenSpec validation, build). GitHub
   Actions is disabled, so this local run is the merge gate — paste the result in the PR checklist.
6. Do not push directly to `main`; merge via PR after `npm run verify` passes and the PR checklist
   is complete.

## Commands

```bash
npm run typecheck   # tsc client + server/test projects
npm test            # vitest run
npm run check       # validate config, roster, brain, skills, routines, projects
npm run specs:validate
npm run build       # vite build → dist/
npm run verify      # local merge gate: typecheck, test, check, specs:validate, build
npm start           # server on http://127.0.0.1:4520
npm run dev:server  # server watch mode
npm run dev         # Vite dev server on 5173 (proxies /api and /ws to 4520)
npm run hooks:install / hooks:uninstall
```

Requires Node >= 22.20.0; agent runs need the `claude` CLI on PATH and `gh` for PR creation.

## Codebase map

- `shared/types.ts` — all shared domain types.
- `server/index.ts` — HTTP + WebSocket server, REST routes, static serving, routine scheduler and
  broadcast. `createOffice(root)` builds runtime; `startServer(root)` starts it.
- `server/config.ts` — layered config (`office.config.json` → `office.config.local.json` → env),
  project path resolution, `slug`.
- `server/roster.ts` — 5 pods, roster validation, local seat overrides.
- `server/brain.ts` — brain notes, wiki links, summaries.
- `server/skills.ts` — `SKILL.md` parsing, binding validation, brain overrides, prompt selection.
- `server/routines.ts` — validation, `nextRun` schedule calculation, persistence.
- `server/runner.ts` — `ALLOWED_TOOLS`, `parseStreamLine`, `claudeArgs`, `ClaudeRunner`
  (`runAgent`, `pushAndOpenPR`).
- `server/prompt.ts` — system/task/team prompt builders.
- `server/live.ts` — `mapHookEvent`, `LiveTracker`.
- `server/tasks.ts` — `TaskStore` lifecycle, queue, team flow, approval/rejection, persistence.
- `server/check.ts` — `npm run check` diagnostics (`hooksInstalled` included).
- `src/` — React app: `App.tsx` tabs, `components/OfficeScene.tsx` (three.js isometric scene),
  composer, task board, inspector, team/live/routines/skills/brain/projects panels.
- `hooks/coding-office-hook.mjs`, `scripts/install-hooks.mjs` — Claude Code hook relay and installer.
- `tests/` — Vitest suites; server modules are injected with fake runners for task tests.
- `brain/`, `skills/`, `routines.json`, `office.agents.json`, `office.config.json` — data assets.

## Conventions

- Keep modules small and dependency-light. Server is plain Node (`node:http`, `ws`, `node:fs`,
  `node:child_process`); no Express.
- Use `.ts` extensions in relative imports (`allowImportingTsExtensions`).
- State broadcasting: call `broadcast()` from `OfficeRuntime` after mutations; snapshots are
  debounced (~40ms) and are the only WebSocket message type.
- Tests must not spawn the real Claude CLI; use fake `Runner` implementations and temp git repos.
- UI: dark theme tokens in `src/styles.css`; keep the three.js scene standalone and driven by props.
- When adding a server route or module, add tests and an OpenSpec scenario.
- Docs: update `README.md` / `docs/` alongside behavioural changes.
