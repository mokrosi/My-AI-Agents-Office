## ADDED Requirements

### Requirement: Full-screen office

The office scene SHALL offer a full-screen control when the browser supports full screen.

#### Scenario: Entering and leaving full screen

- **WHEN** the user activates the full-screen control on the office scene
- **THEN** the scene, its labels and its controls fill the screen
- **AND** the same control or Escape returns to the office layout

### Requirement: Stable composer and task selection

The UI SHALL keep the owner's unsent work and reviewed task stable while state updates arrive.

#### Scenario: Switching views with a draft

- **WHEN** the user types a task, visits another view and returns
- **THEN** the draft text and choices are still there

#### Scenario: A new task arrives while one is on screen

- **WHEN** a task detail is shown and another task is created
- **THEN** the detail panel and its actions keep targeting the same task

#### Scenario: Past schedule time

- **WHEN** the user submits a task with a past or incomplete start time
- **THEN** the composer shows a field error and creates no task

#### Scenario: WebGL unavailable

- **WHEN** the browser cannot create a WebGL context
- **THEN** the office view explains this and the rest of the application stays usable
