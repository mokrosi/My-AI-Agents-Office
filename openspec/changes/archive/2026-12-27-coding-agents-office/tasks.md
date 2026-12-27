# Tasks

## 1. Project foundation

- [x] 1.1 Replace business repository content with the TypeScript office layout (`server/`, `src/`, `shared/`, `hooks/`, `scripts/`, `tests/`, `brain/`, `skills/`).
- [x] 1.2 Add strict TypeScript, Vite, Vitest configuration and root scripts.
- [x] 1.3 Define shared domain types in `shared/types.ts` covering roster, projects, tasks, routines, skills, brain, live sessions and office state.
- [x] 1.4 Write the 22-seat, 5-pod engineering roster, default configuration, engineering routines, brain handbook notes and five skill playbooks.

## 2. Server modules

- [x] 2.1 Implement layered config loading, project path resolution and local config persistence.
- [x] 2.2 Implement roster loading with local overrides and validation.
- [x] 2.3 Implement brain note loading, wiki-link parsing and summaries.
- [x] 2.4 Implement skill parsing, binding validation, brain overrides and prompt context selection.
- [x] 2.5 Implement routine validation, schedule computation (`nextRun`) and persistence.
- [x] 2.6 Implement the Claude Code runner with stream-json parsing, tool allowlist, office live tracking and server-side push/PR after approval.
- [x] 2.7 Implement system/task/team prompt builders injecting role, brief, handbook, skills and owner rules.
- [x] 2.8 Implement the LiveTracker hook event mapping and live session history.
- [x] 2.9 Implement the TaskStore lifecycle, scheduling, team orchestration, approval gate, persistence and reconciliation.
- [x] 2.10 Implement the HTTP + WebSocket server with snapshot broadcasting, REST endpoints, static serving and routine scheduler.
- [x] 2.11 Implement the Claude Code hook relay script and idempotent installer/uninstaller.

## 3. Frontend

- [x] 3.1 Build the React + Vite shell with WebSocket state sync and reconnection.
- [x] 3.2 Build the three.js isometric office scene with pod zones, desks, agent characters, status rings and click selection.
- [x] 3.3 Build the task composer, task board with approvals, inspector, team, live sessions, routines, skills, brain and projects panels.
- [x] 3.4 Style the dark office theme and responsive layouts.

## 4. Tests and verification

- [x] 4.1 Add Vitest tests for config, roster, skills, routines, brain, live tracking, runner/prompt, tasks and hooks installer.
- [x] 4.2 Run `npm run typecheck`, `npm test`, `npm run check` and `npm run build` successfully.
- [x] 4.3 Smoke-test the running server (`/api/health`, `/api/state`, hook event relay, task validation errors).

## 5. OpenSpec and documentation

- [x] 5.1 Initialize OpenSpec project workspace with project-scoped skills and configure `openspec/config.yaml`.
- [x] 5.2 Vendor upstream OpenSpec source at `vendor/openspec` with its `.git` directory removed and pin the CLI as a devDependency.
- [x] 5.3 Write the capability specs, proposal, design and this task list; validate and archive the change into `openspec/specs/`.
- [x] 5.4 Write `README.md`, `docs/`, `AGENTS.md` and `CLAUDE.md` for developers and coding agents, including the OpenSpec workflow.
- [x] 5.5 Add GitHub Actions CI running typecheck, tests, office check, build and OpenSpec validation.
