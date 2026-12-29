# Design

## Provider model

A single provider catalogue lives in `shared/providers.ts` and is imported by both server and UI.
Each provider has a stable id (`claude`, `codex`, `opencode`, `cursor`, `agy`), display label,
command, character name, colour, default model, suggested models and login hint. Suggested models
are only UI suggestions; the effective model is an explicit string or empty for "CLI default".

Resolution order for a run:

1. Task override (`provider` / `model` supplied to task creation)
2. Seat override (`agent.provider` / `agent.model`)
3. Office default (`office.config.provider` / `office.config.model`)
4. Provider default model

When a provider override is selected without a model, that provider's default model is used rather
than a model string belonging to another provider. Claude keeps its legacy `sonnet`/`opus`/`fable`
validation (`sonnet` fallback). Other providers accept any trimmed model string up to 160 chars,
except bare Claude aliases for non-Claude providers, which fall back to the provider default.

The office default provider and provider/model seat overrides can be changed through authenticated
local API calls (`POST /api/providers/default`, `POST /api/agents/:id`) that persist only to
git-ignored local override files (`office.config.local.json`, `office.agents.local.json`). The
runtime config/roster is mutated in place and broadcast so the UI updates without a restart.

## CLI adapters and permission boundary

`server/runner.ts` exposes pure `providerArgs(provider, input)` and
`parseProviderStreamLine(provider, line)` helpers plus a `ProviderRunner` (with `ClaudeRunner`
kept as a compatibility subclass). `AgentRunInput` includes provider, model and optional effort.

- Claude: unchanged `claude -p --output-format stream-json --verbose --model ... --permission-mode
  acceptEdits --add-dir brain --append-system-prompt ... --allowedTools ...`; prompt on stdin.
  This remains the only provider with a per-tool allowlist.
- Codex: `codex exec --json --skip-git-repo-check -C cwd -s workspace-write -c
  approval_policy="never" [-m model] [--effort effort]`, prompt (system + task) on stdin. Never
  passes `--dangerously-bypass-approvals-and-sandbox` or `danger-full-access`; no network access
  is requested from the sandbox and the prompt forbids push/PR/merge/deploy.
- OpenCode: `opencode run --format json --auto [--model model] <system + task prompt>`, in cwd.
  `--auto` allows edits/tests without interactive permission prompts; no provider-specific deny
  list is assumed, so the prompt and post-run office branch inspection enforce the gate.
- Cursor: `cursor-agent -p --output-format stream-json --trust --workspace cwd --force
  [--model model] <system + task prompt>`. `--trust` is required for non-interactive workspace
  access; no `--yolo`/sandbox disable flag is added.
- Agy: `agy --output-format stream-json --mode accept-edits --sandbox [--model model] [--effort
  effort] --print=<system + task prompt>`. Never passes `--dangerously-skip-permissions`.

For every provider, `cwd` is the project git repository, `CO_OFFICE_RUN=1` is set in the child
environment, and prompts contain the same operating rules that forbid push/PR/merge/deploy and
secret printing. The office's approval gate is enforced after a run by inspecting the repository
branch/worktree and only `Runner.pushAndOpenPR` (called from `TaskStore.approve`) can push or
open a PR. Provider-specific session ids are forwarded to `LiveTracker`; parsers normalize text,
tool calls, errors, result text, cost when available and terminal result events. If a CLI closes
without an explicit result event, the runner synthesizes a result from accumulated assistant text
and the exit code.

## Stream parsing

Each parser defensively parses one JSON line into the existing `ParsedStreamLine` shape:

- Claude: existing `assistant` text/tool_use blocks and `result` events.
- Codex: `thread.started` session id; `item.started`/`item.completed` for `agent_message`,
  `command_execution`, `file_change` and tool-like items; `turn.completed` success result with
  accumulated agent message; `turn.failed`/`error` failure result.
- OpenCode: `text` part text, `tool_use` part tool/state input, `step_finish` cost metadata and
  `error` events; session id from `sessionID`.
- Cursor: `system/init` session id; `assistant` text/tool_use content; `tool_call` started/completed
  tool names/args; `result` success/error with result string.
- Agy: `init` conversation id; `step_update` tool activity/output and `text_delta` text; final
  `result` success/error with `response`; session id from `conversation_id`.

## Characters and UI

`src/components/characters.ts` selects a procedural Three.js rig by provider, all implementing the
same update/status/lead/dispose contract:

- Claude — Clawd (clay blocky quadruped, slit eyes, crown).
- Codex — Forge (teal boxy robot with visor, antenna and clamp arms).
- OpenCode — Nomad (blue-cyan floating capsule bot with side fins and hover ring).
- Cursor — Pointer (violet angular cursor-crested bot with floating hands).
- Agy — Orbit (magenta spherical drone with glass face and orbiting halo).

Provider colours identify the characters; a small pod-coloured accent keeps each seat tied to its
pod. Status poses remain distinct and respect `prefers-reduced-motion`. Provider metadata is shown
in Team, Inspector, Composer, Task detail, Live and the new Providers tab. The Providers tab lists
all five CLI commands, availability/version, default model and login hint, and can set the office
default provider. Inspector allows overriding provider/model for a seat; Composer allows
overriding provider/model for one task.

## Availability probing

`server/providers.ts` probes each provider command with `--version` using a short timeout and
reports `{ available, version }` cached in the runtime snapshot. Missing CLIs are reported as
unavailable without breaking startup or other providers. Credentials remain owned by each CLI;
the UI shows the CLI's login hint rather than attempting to read secrets.

## Approval gate consequences

- The only office action that pushes or opens a PR remains `TaskStore.approve` →
  `Runner.pushAndOpenPR`. No provider arg builder includes push/PR/merge/publish permission flags.
- Claude retains the strict tool allowlist; Codex runs in workspace-write sandbox with
  `approval_policy="never"` and no danger-full-access; OpenCode/Cursor/Agy use non-interactive
  edit modes without dangerous skip-permission flags. All receive the same system prompt rules and
  all results pass through the same post-run branch/dirty-tree approval detection.
- Task provider/model overrides are validated at creation and persisted in task state for
  display and execution.
