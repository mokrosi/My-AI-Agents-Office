# virtual-office-ui Specification

## Purpose

Provide a browser-based virtual office that visualizes the coding agent team in an isometric 3D
scene, exposes every office workflow through dedicated panels, and updates live as server state
changes.

## Requirements

### Requirement: Live office state stream

The browser UI SHALL fetch the current office state on load and keep it synchronized through a
WebSocket state stream, reconnecting automatically when the connection drops.

#### Scenario: Initial load

- **WHEN** the user opens the office in a browser
- **THEN** the UI renders the roster, tasks, routines, skills, brain notes, live sessions and office flags from the latest state snapshot

#### Scenario: State updates

- **WHEN** a task, routine, project, agent status or live session changes on the server
- **THEN** connected clients receive an updated office state snapshot and re-render without a manual refresh

#### Scenario: Disconnected client

- **WHEN** the WebSocket connection closes unexpectedly
- **THEN** the UI shows a reconnecting indicator and retries the connection until it succeeds

### Requirement: Isometric office scene

The office tab SHALL render the team in an isometric three-dimensional scene organized into the
five engineering pods, showing each seat's agent, lead marker and current status.

#### Scenario: Pods and seats

- **WHEN** the office tab is shown
- **THEN** each of the five pods is displayed with its seats, names and lead markers, and agents are colored by pod

#### Scenario: Status visualization

- **WHEN** an agent becomes working, thinking, waiting, idle or error
- **THEN** that seat's status ring and monitor reflect the status color and animate while the agent is active or waiting

#### Scenario: Selecting a seat

- **WHEN** the user clicks an agent in the scene
- **THEN** the inspector opens for that agent showing role, pod, status, current or last task, standing brief and tools
- **AND** clicking empty floor space clears the selection

### Requirement: Task composer and board

The UI SHALL let the owner assign tasks and review task progress, logs and approval requests.

#### Scenario: Assigning a task

- **WHEN** the user submits a non-empty task from the composer
- **THEN** a task is created with the selected pod, optional seat, optional project, team flag and optional scheduled time
- **AND** the composer clears and reports validation errors returned by the server

#### Scenario: Reviewing approvals

- **WHEN** one or more tasks are waiting for approval
- **THEN** the top bar and Tasks tab show the pending approval count and the task view offers approve and reject actions
- **AND** after approval or rejection the task detail updates with the result or pull request link

#### Scenario: Task detail

- **WHEN** the user selects a task
- **THEN** the detail panel displays its status, owning agent, project, prompt, output, approval reason, error and run log

### Requirement: Office panels

The UI SHALL provide dedicated views for the team, live sessions, routines, skills, brain notes
and projects, and every view SHALL be reachable from the top navigation tabs.

#### Scenario: Team and knowledge panels

- **WHEN** the user opens the Team, Skills or Brain tab
- **THEN** the panel lists the relevant seats, playbooks or notes and allows selecting an item to read its details

#### Scenario: Projects panel

- **WHEN** the user adds or removes a git project from the Projects tab
- **THEN** the server validates the folder, persists the change to the local configuration and broadcasts the updated project list

#### Scenario: Live sessions panel

- **WHEN** the user opens the Live tab
- **THEN** active and recently ended Claude Code sessions are listed with source, project, status, last prompt, current tool and recent tool history
- **AND** a hint about installing terminal hooks is shown when hooks are not installed
