# Architecture

The Coding Agents Office is a TypeScript project with three layers:

- **Server** (`server/*.ts`) — Node HTTP + WebSocket server on `127.0.0.1`. Owns configuration, roster, brain, skills, routines, tasks, the Claude Code runner and live session tracking. State is persisted as JSON under `data/`.
- **Shared** (`shared/types.ts`) — the types both sides use.
- **Frontend** (`src/`) — React + Vite app with a three.js isometric office (`OfficeScene.tsx`) and panels for tasks, team, approvals, routines, skills, brain, projects and live sessions.

## Execution model
- A task is assigned to a pod and a seat. The server builds a prompt from the agent's `does`/`brief`, the engineering brain and matching skills, then runs `claude -p --output-format stream-json` with `cwd` set to the project repository.
- Agents may read, edit files and run tests / git commits on a feature branch. Push and pull requests are refused to the agent (tool allowlist) and executed by the server only after the owner approves in the office.
- Routines are stored in `routines.json`; their run state lives in `data/routines.json`.
- Live terminal sessions arrive via Claude Code hooks → `POST /api/hooks/event` → `LiveTracker` → WebSocket snapshot.
