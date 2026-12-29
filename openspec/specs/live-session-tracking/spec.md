# live-session-tracking Specification

## Purpose

Describe how the office visualizes live Claude Code work by receiving terminal hook events and
tracking office-launched runs as live sessions with status, current tool and bounded tool history.

## Requirements

### Requirement: Hook relay and installation

The repository SHALL provide a Claude Code hook script that forwards raw hook payloads to the
office and an installer that adds or removes it from `~/.claude/settings.json` idempotently.

#### Scenario: Relaying events

- **WHEN** Claude Code invokes the installed hook for a lifecycle event
- **THEN** the hook posts the event payload as JSON to the office hooks endpoint and never blocks the Claude Code session on relay failure

#### Scenario: Idempotent install

- **WHEN** the installer is run one or more times
- **THEN** exactly one hook entry referencing this office exists per lifecycle event and existing user hooks and unrelated settings are preserved

#### Scenario: Uninstall

- **WHEN** the uninstaller is run
- **THEN** only this office's hook entries are removed, empty event lists are removed, and other hooks and settings remain untouched

### Requirement: Live session tracking

The office SHALL map hook payloads and office-managed run events into live sessions exposed in
office state and the Live tab, recording the provider and model for office-launched runs.

#### Scenario: Lifecycle mapping

- **WHEN** hook events arrive for a session
- **THEN** SessionStart records the session as idle with project and model, UserPromptSubmit marks
  it working with the prompt, PreToolUse marks it working with the current tool, PostToolUse
  records a successful tool use and clears the current tool, PostToolUseFailure records a failed
  tool use, Stop returns it to idle, Notification marks it waiting, and SessionEnd marks it ended
- **AND** payloads without a recognized event or without a session id are ignored

#### Scenario: Office-launched sessions

- **WHEN** the office launches an agent run through any provider and learns its session id
- **THEN** the session is tracked with source office, the resolved provider and model, preserving
  its original start time and updating on hook events, and is marked ended when the run finishes

#### Scenario: Ended session protection

- **WHEN** a hook event arrives for a session already marked ended
- **THEN** the session is not resumed and the event is reported as unchanged

#### Scenario: Tool history cap

- **WHEN** a session performs more than 40 tool calls
- **THEN** only the most recent 40 tool uses are retained with their name, success flag and
  timestamp

#### Scenario: Unchanged events

- **WHEN** a hook payload maps to a known session event
- **THEN** the hooks endpoint reports whether state changed so clients are only broadcast when
  needed
