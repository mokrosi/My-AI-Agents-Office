# office-configuration Specification

## Purpose

Define how the office is configured from shipped config, local overrides, environment variables
and project entries, and how the coding-agent roster is loaded, overridden and validated.

## Requirements

### Requirement: Layered office configuration

The office SHALL load configuration from `office.config.json`, override it with
`office.config.local.json`, and apply environment overrides for port, office name, default
provider and model.

#### Scenario: Defaults and normalization

- **WHEN** configuration omits fields or supplies out-of-range values
- **THEN** the server applies documented defaults and clamps port, timeout and maximum team size to
  safe ranges
- **AND** an unknown provider falls back to Claude Code and an unknown Claude model falls back to
  `sonnet`, while non-Claude providers accept an explicit model string or an empty string for the
  CLI default

#### Scenario: Local override file

- **WHEN** `office.config.local.json` exists
- **THEN** its values override the shipped config and the brain directory is resolved relative to
  the office root

#### Scenario: Environment overrides

- **WHEN** `PORT`, `CO_NAME`, `CO_PROVIDER` or `CO_MODEL` environment variables are set
- **THEN** valid values take precedence over both config files, with invalid values ignored

#### Scenario: Default provider update

- **WHEN** the owner changes the office default provider through the Providers API with a valid
  provider and optional model
- **THEN** the change is persisted to `office.config.local.json`, applied to the runtime config and
  broadcast in the office state
- **AND** invalid provider or model input is rejected without changing configuration

### Requirement: Project registration

The office SHALL manage configured git projects through the Projects API and persist changes to
`office.config.local.json`.

#### Scenario: Adding a project

- **WHEN** the owner adds a project with a name, a path that exists and is a git repository and an optional default branch
- **THEN** the project is stored with a URL-safe unique id, the trimmed default branch when given, and appears in the office state
- **AND** the Projects tab lets the owner enter that optional default branch and shows it on the project card

#### Scenario: Rejecting an invalid project

- **WHEN** a project name or path is missing, the folder does not exist, the folder is not a git repository, the derived id already exists, or the default branch contains whitespace
- **THEN** the request is rejected with a clear error and configuration is unchanged

#### Scenario: Editing a project

- **WHEN** the owner edits a project's name, path or default branch in the Projects tab or sends an update to the project API
- **THEN** the project keeps its id, validates the new path and branch, persists the changes to `office.config.local.json` and broadcasts the updated state
- **AND** clearing the default branch removes that setting

#### Scenario: Rejecting an invalid project update

- **WHEN** an update names an unknown project, supplies an empty name or path, names a missing or non-git folder, or supplies an invalid default branch
- **THEN** the update is rejected with a clear error and configuration is unchanged

#### Scenario: Removing a project

- **WHEN** the owner removes an existing project
- **THEN** it is deleted from the configuration and the updated state is broadcast

### Requirement: Engineering roster

The office SHALL ship a roster of 22 coding-agent seats across five pods (Engineering, Quality,
Review, DevOps, Maintenance), each pod having exactly one lead, assign seats across the five
supported CLI providers, and SHALL validate roster integrity and apply local overrides safely.

#### Scenario: Shipped roster is valid

- **WHEN** the office starts with the shipped roster
- **THEN** all five engineering pods exist with one lead each, unique lower-case ids and no
  business departments
- **AND** every supported provider is represented on at least one seat

#### Scenario: Local seat overrides

- **WHEN** `office.agents.local.json` overrides a seat or the owner updates a seat through the
  agent API
- **THEN** editable fields such as name, role, does, brief, tools, provider, model and effort are
  applied while id, department and lead status remain unchanged
- **AND** provider/model seat updates persist to the local override file and broadcast updated
  office state

#### Scenario: Invalid roster

- **WHEN** a pod has no seats, no lead or multiple leads, ids are duplicated or not lower-case
  slug format, a brief exceeds the length limit, a seat references an unknown department or
  provider, or a seat model is invalid for its provider
- **THEN** the problems are reported in the office state and by the check script
