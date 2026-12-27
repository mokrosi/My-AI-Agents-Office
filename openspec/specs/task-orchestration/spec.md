# task-orchestration Specification

## Purpose

Define how coding tasks are created, scheduled, executed by Claude Code agents on git projects,
escalated for owner approval before any remote side effect, and persisted across restarts.

## Requirements

### Requirement: Task creation and validation

The office SHALL accept tasks that name a pod, an optional seat within that pod, an optional
project, an optional team flag and an optional future schedule time, and SHALL reject invalid
input with a clear error.

#### Scenario: Valid task

- **WHEN** the owner submits task text for a valid pod
- **THEN** the task is created in queued state (or scheduled state when a future time is given) with the pod lead as agent when no seat is specified
- **AND** the task defaults to the first configured project when no project is named

#### Scenario: Invalid task input

- **WHEN** the task text is empty, the pod is unknown, the seat is unknown or belongs to another pod, the project is unknown, or team mode is disabled and requested
- **THEN** the request is rejected without creating a task

#### Scenario: Scheduled task

- **WHEN** a task is created with a time in the future
- **THEN** it remains scheduled and is queued automatically when its scheduled time is reached
- **AND** a queued or scheduled task can be cancelled by the owner

### Requirement: Single-agent execution

When a queued task starts, the office SHALL run the assigned agent with the Claude Code CLI in
the resolved project directory using stream-json output, a strict tool allowlist, the brain
directory, the assembled system prompt and the project timeout.

#### Scenario: Successful run

- **WHEN** an agent finishes successfully
- **THEN** its textual output, cost, session id, tool logs and result log are recorded on the task

#### Scenario: Claude Code failure

- **WHEN** the Claude Code process exits non-zero, reports an error result, or exceeds the configured timeout
- **THEN** the task becomes failed with an explanatory error and the agent returns to idle

#### Scenario: Missing project

- **WHEN** no project is configured or the configured project folder is missing or not a git repository
- **THEN** the task fails with a message telling the owner what to configure

### Requirement: Team execution

For a team task, the office SHALL have the pod lead plan the work, run up to the configured
number of specialists sequentially, and have the lead synthesize the final result.

#### Scenario: Team plan and execution

- **WHEN** a team task is enabled for a pod
- **THEN** the lead produces a plan, specialists named in the plan run in order with their assigned pieces (falling back to round-robin specialists when the plan names none), and the lead produces a final synthesis stored as the task output

#### Scenario: Specialist failure

- **WHEN** the lead plan or all specialist work fails
- **THEN** the task fails with an error instead of reporting a final result

### Requirement: Approval gate for remote side effects

The office SHALL never allow an agent process to push commits, open or merge pull requests, or
publish packages. After a successful run that creates or modifies code, the task SHALL wait for
owner approval before any push or pull request.

#### Scenario: Feature branch created

- **WHEN** an agent commits work on a branch other than the project's default branch
- **THEN** the task enters waiting_approval with the branch name and approval reason

#### Scenario: Uncommitted changes

- **WHEN** an agent leaves uncommitted changes in the working tree
- **THEN** the task enters waiting_approval explaining the uncommitted changes and no branch is pushed

#### Scenario: Read-only task

- **WHEN** a successful agent run leaves the repository on the default branch with no changes
- **THEN** the task finishes as done without requiring approval

#### Scenario: Owner approves a branch task

- **WHEN** the owner approves a waiting task that has a feature branch and push is enabled
- **THEN** the server pushes that branch to origin and, when pull request approval is enabled, opens a pull request and stores its URL on the task
- **AND** the task becomes approved on success or failed with an error when push or PR creation fails

#### Scenario: Owner rejects a task

- **WHEN** the owner rejects a waiting task
- **THEN** the task becomes rejected and nothing is pushed to the remote

#### Scenario: Approval disabled

- **WHEN** the owner approves a branch task while push is disabled in configuration
- **THEN** the task becomes approved without pushing and records that push was disabled

### Requirement: Persistence and recovery

The office SHALL persist tasks to `data/tasks.json` and reload them on startup.

#### Scenario: Restart with interrupted task

- **WHEN** the server restarts and a persisted task was in running state
- **THEN** that task is marked failed with an error stating the office was restarted while it was running

#### Scenario: Log bounds

- **WHEN** a task accumulates many log entries
- **THEN** only the most recent 600 entries are retained
