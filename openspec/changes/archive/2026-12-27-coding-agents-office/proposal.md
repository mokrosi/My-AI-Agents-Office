# Proposal

## Why

The original agents office simulated a business team (sales, marketing, finance, email and
other SaaS connectors). That is the wrong shape for a development workflow: engineering teams
need an office that can launch real coding agents on real git repositories, review their work,
gate risky actions behind approval, and show live Claude Code sessions. This change replaces the
business office with a lean TypeScript virtual office for coding AI agents.

## What Changes

- **BREAKING** Remove every business department and connector (sales, marketing, finance, email,
  Gmail/Notion/Slack-style MCP tools); the roster becomes five engineering pods and 22 seats.
- Add a Node HTTP + WebSocket server (TypeScript, run with `tsx`) that serves the built React UI,
  exposes a JSON API and pushes a full office snapshot to connected clients.
- Add configurable git projects under `office.config.json` plus local overrides
  (`office.config.local.json`), including a Projects panel to add/remove repositories.
- Add coding-agent orchestration on top of the Claude Code CLI (`claude -p` with stream-json):
  single-seat tasks and a team mode (lead plans, specialists execute, lead synthesizes).
- Add an approval gate: agents work on feature branches and commit locally; pushing and opening
  pull requests happens only after the owner approves the task in the office.
- Add run scheduling with resumable persisted task state (`data/tasks.json`) and a routine
  scheduler (`routines.json`, `data/routines.json`) that re-reads routine edits.
- Add an engineering brain (`brain/` markdown notes with wiki links), reusable skills
  (`skills/<name>/SKILL.md` with brain overrides) bound to seats or pods, and prompt injection of
  role, handbook, skills and owner rules.
- Add Claude Code hook relay and installer to visualize live terminal sessions alongside
  office-launched runs.
- Replace the frontend with React + TypeScript + Vite, keeping a three.js isometric office scene
  plus tabs for tasks, team, live sessions, routines, skills, brain and projects.
- Adopt OpenSpec for spec-driven documentation (`openspec/specs/`, archived change records,
  project skills in `.agents/skills/` and `.claude/skills/`).
- Keep concepts of brain, skills, routines and teams, rewired for software engineering.

## Capabilities

### New Capabilities

- `virtual-office-ui`: the browser office — isometric 3D scene, task board, team inspector,
  live sessions, routines, skills, brain and projects views, with live WebSocket updates.
- `task-orchestration`: creating, scheduling, running and approving coding tasks on git projects,
  including single-agent and team flows and the push/pull-request approval gate.
- `routine-scheduling`: recurring engineering routines described in `routines.json`, validated,
  scheduled, paused, run on demand and hot-reloaded by the server.
- `brain-and-skills`: engineering handbook notes and skill playbooks bound to seats or pods,
  their validation, display, brain overrides and injection into agent prompts.
- `office-configuration`: layered configuration, roster validation and local overrides for the
  office, projects and agent seats.
- `live-session-tracking`: real-time tracking of Claude Code terminal sessions through hooks and
  of office-launched runs, with tool history and lifecycle states.

### Modified Capabilities

None — this is the first spec set for the rewritten repository.

## Impact

- Replaces the entire previous application (business UI, connectors, Electron/SQLite assumptions)
  with a TypeScript server in `server/`, shared types in `shared/`, React frontend in `src/`,
  hook scripts in `hooks/` and `scripts/`, tests in `tests/`.
- Adds runtime data under `data/` (git-ignored): `tasks.json` and `routines.json` state.
- Adds dependencies: `react`, `react-dom`, `three`, `ws`; dev dependencies: Vite, Vitest,
  TypeScript, tsx, `@fission-ai/openspec`.
- Vendors an upstream OpenSpec source snapshot at `vendor/openspec` with its `.git` remote
  removed, and initializes this repository's OpenSpec workspace.
- Owner approval is now required before any push or pull request; the Claude Code tool
  allowlist deliberately excludes `git push`, `gh pr create`, `gh pr merge` and publishing.
