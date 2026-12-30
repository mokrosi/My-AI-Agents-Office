# provider-integrations Specification

## Purpose

The office links local coding-agent CLIs — Claude Code, Codex, OpenCode, Cursor Agent and Agy —
to office seats. This capability reports which CLIs are available, builds safe non-interactive
invocations for each provider, and normalizes their JSON/stream output into office logs, session
ids, results and errors. Credentials remain owned by each CLI, and every provider stays behind
the office approval gate for push, pull request, merge and deploy actions.

## Requirements

### Requirement: Linked coding-agent providers

The office SHALL support five local coding-agent providers — Claude Code (`claude`), Codex
(`codex`), OpenCode (`opencode`), Cursor Agent (`cursor-agent`) and Agy (`agy`) — each with a
stable id, display label, command, character identity, colour, default model and login hint.

#### Scenario: Provider catalogue

- **WHEN** the office exposes its provider list
- **THEN** all five providers are present with unique ids and provider-specific metadata
- **AND** the catalogue includes model suggestions without making them the only accepted model names

#### Scenario: Provider availability

- **WHEN** the server starts or reports state
- **THEN** each provider reports whether its CLI command is available and, when available, its
  detected version
- **AND** a missing CLI is reported as unavailable without preventing startup or other providers
- **AND** provider credentials are not read, logged or exposed by the office

#### Scenario: Re-checking provider availability

- **WHEN** the owner clicks Re-check CLIs in the Providers tab or calls the provider re-check endpoint
- **THEN** the server re-probes each CLI command with `--version`, updates the availability and
  version snapshot and broadcasts the updated state
- **AND** this can make a newly installed CLI available or a removed CLI unavailable without
  restarting the server

### Requirement: Provider-specific agent execution

When a task runs, the office SHALL invoke the resolved provider's local CLI in the project
directory using non-interactive JSON/stream output, forward the system prompt and task prompt,
and normalize the provider stream into office logs, session ids, text output, optional cost and an
ok/failed result.

#### Scenario: Claude execution

- **WHEN** the resolved provider is Claude Code
- **THEN** the office invokes `claude -p` with stream-json output, the configured model, the brain
  directory, the appended system prompt and the coding tool allowlist
- **AND** push, PR creation/merge and publishing remain absent from that allowlist

#### Scenario: Other provider execution

- **WHEN** the resolved provider is Codex, OpenCode, Cursor Agent or Agy
- **THEN** the office invokes that provider's CLI in the project directory with JSON/stream output
  and the resolved model when one is selected, passing the combined system and task prompt
- **AND** Codex runs with workspace-write sandboxing and never with danger-full-access or
  approval-bypass flags, and Agy never runs with permission-skipping flags
- **AND** text, tool activity, errors, final output and provider session ids are recorded on the
  task and live session

#### Scenario: Provider stream parsing

- **WHEN** a provider emits its JSON event stream
- **THEN** the parser extracts assistant text, tool activity, session id, result output and
  success/failure from that provider's event format
- **AND** malformed or non-JSON lines are ignored safely
- **AND** if a CLI exits successfully without an explicit result event, accumulated assistant text
  is used as the result output

#### Scenario: Missing provider CLI

- **WHEN** the resolved provider command cannot be spawned
- **THEN** the run fails with an explanatory error naming the missing CLI command
- **AND** the agent status is not left working

### Requirement: Local request trust

The server SHALL refuse HTTP and WebSocket requests whose `Host` is not a loopback name or whose
`Origin` is another site.

#### Scenario: Cross-site request

- **WHEN** a web page from another origin sends a request to the office
- **THEN** the server responds with 403 and changes nothing

### Requirement: Agent processes cannot push by default

The server SHALL give agent processes a git environment in which pushing to a network remote fails.

#### Scenario: Agent tries to push

- **WHEN** an agent process runs `git push` to a network remote
- **THEN** the push fails and the remote is unchanged
