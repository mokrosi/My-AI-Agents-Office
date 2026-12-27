# office-configuration Specification

## Purpose

Define how the office is configured from shipped config, local overrides, environment variables
and project entries, and how the coding-agent roster is loaded, overridden and validated.

## Requirements

### Requirement: Layered office configuration

The office SHALL load configuration from `office.config.json`, override it with
`office.config.local.json`, and apply environment overrides for port, office name and model.

#### Scenario: Defaults and normalization

- **WHEN** configuration omits fields or supplies out-of-range values
- **THEN** the server applies documented defaults and clamps port, timeout and maximum team size to safe ranges, falling back to a supported model for unknown model names

#### Scenario: Local override file

- **WHEN** `office.config.local.json` exists
- **THEN** its values override the shipped config and the brain directory is resolved relative to the office root

#### Scenario: Environment overrides

- **WHEN** `PORT`, `CO_NAME` or `CO_MODEL` environment variables are set
- **THEN** they take precedence over both config files

### Requirement: Project registration

The office SHALL manage configured git projects through the Projects API and persist changes to
`office.config.local.json`.

#### Scenario: Adding a project

- **WHEN** the owner adds a project with a name and a path that exists and is a git repository
- **THEN** the project is stored with a URL-safe unique id and appears in the office state

#### Scenario: Rejecting an invalid project

- **WHEN** a project name or path is missing, the folder does not exist, the folder is not a git repository, or the derived id already exists
- **THEN** the request is rejected with a clear error and configuration is unchanged

#### Scenario: Removing a project

- **WHEN** the owner removes an existing project
- **THEN** it is deleted from the configuration and the updated state is broadcast

### Requirement: Engineering roster

The office SHALL ship a roster of 22 coding-agent seats across five pods (Engineering, Quality,
Review, DevOps, Maintenance), each pod having exactly one lead, and SHALL validate roster
integrity and apply local overrides safely.

#### Scenario: Shipped roster is valid

- **WHEN** the office starts with the shipped roster
- **THEN** all five engineering pods exist with one lead each, unique lower-case ids and no business departments

#### Scenario: Local seat overrides

- **WHEN** `office.agents.local.json` overrides a seat
- **THEN** editable fields such as name, role, does, brief, tools, model and effort are applied while id, department and lead status remain unchanged

#### Scenario: Invalid roster

- **WHEN** a pod has no seats, no lead or multiple leads, ids are duplicated or not lower-case slug format, a brief exceeds the length limit, or a seat references an unknown department
- **THEN** the problems are reported in the office state and by the check script
