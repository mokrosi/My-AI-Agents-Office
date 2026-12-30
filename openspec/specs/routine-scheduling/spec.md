# routine-scheduling Specification

## Purpose

Describe how recurring engineering routines are defined, validated, scheduled and executed by the
office, including hot reloading of routine definitions and persisted run state.

## Requirements

### Requirement: Routine definitions

Routines SHALL be defined in `routines.json` with an id, pod, agent, title, task text and schedule,
plus optional team, approval, pause, model and project settings.

#### Scenario: Supported schedules

- **WHEN** a routine is scheduled daily, on weekdays, weekly on selected days, hourly within a time window (optionally weekdays only), or every N minutes
- **THEN** the scheduler computes its next run time in local time, respecting any start date

#### Scenario: Recurring execution

- **WHEN** a non-paused routine's next run time is reached while routines are enabled
- **THEN** the office creates a task from the routine, records its last run time, last task id and next run time

#### Scenario: Routines disabled or paused

- **WHEN** routines are disabled in configuration or a routine is paused
- **THEN** the scheduler does not fire that routine automatically

### Requirement: Routine validation

The server SHALL validate the full routine list before saving it and reject invalid definitions.

#### Scenario: Invalid routine definitions

- **WHEN** routines contain duplicate ids, non-kebab-case ids, missing titles, empty text, unknown departments, unknown agents, an agent outside the routine's pod, invalid times, invalid weekly days, non-positive intervals, team routines not owned by the pod lead, an unknown project, or overly long titles
- **THEN** saving is rejected with the list of validation problems

#### Scenario: Valid routine definitions

- **WHEN** a valid routine list is submitted
- **THEN** it is written to `routines.json`, the in-memory list and run state are refreshed, and the updated state is broadcast

### Requirement: Routine controls and state

The office SHALL expose controls to run, pause, resume, create, edit and delete routines, and SHALL
persist routine run state.

#### Scenario: Create or edit a routine in the UI

- **WHEN** the owner creates or edits a routine in the Routines tab
- **THEN** the form offers pod, seat, title, instructions, approval requirement, optional
  project target, optional CLI/model override, team mode, every supported schedule kind (daily,
  weekdays, weekly on selected days, hourly window with interval and optional weekdays-only, or
  every N minutes), an optional start date for time-based schedules, and a plain-English preview
  that includes the start date
- **AND** invalid schedules, start dates, project targets, team seats or model overrides are
  rejected with a clear message before saving
- **AND** editing preserves the routine's id, paused state and advanced settings such as team,
  project, provider, model and start date, and clearing a target field removes it
- **AND** routine cards display any configured project, CLI, model and team targeting

#### Scenario: Manual run

- **WHEN** the owner triggers a non-paused routine to run now
- **THEN** a routine-sourced task is created for that routine's pod, agent, title, text and settings

#### Scenario: Pause or resume

- **WHEN** the owner toggles a routine
- **THEN** its paused flag is persisted and the schedule is no longer or again eligible to fire

#### Scenario: Run state persistence

- **WHEN** routine run state changes
- **THEN** `data/routines.json` is updated with last run, next run and last task id, and entries for removed routines are pruned

#### Scenario: External edits

- **WHEN** `routines.json` is modified on disk while the server is running
- **THEN** the server reloads and validates the definitions within its periodic check and broadcasts the new routines

#### Scenario: Routine cannot create a task

- **WHEN** a scheduled routine fails validation at fire time (for example its project was removed)
- **THEN** the error is logged and the routine's next run is scheduled instead of repeatedly firing
