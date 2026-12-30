# brain-and-skills Specification

## Purpose

Define the engineering brain (markdown handbook notes) and skill playbooks that agents read
before acting, including how skills are discovered, validated, bound to seats or pods and injected
into agent prompts.

## Requirements

### Requirement: Engineering brain notes

The office SHALL load markdown notes from the configured brain directory, summarize them with
titles, excerpts and wiki-style links, and expose the full text of a selected note.

#### Scenario: Loading notes

- **WHEN** the office starts
- **THEN** brain notes are indexed with stable ids, titles, plain-text excerpts stripped of
  markdown syntax and trimmed on a word boundary, and outgoing links, and note bodies are
  readable through the API without embedding full bodies in the office state

#### Scenario: Broken links

- **WHEN** a brain note links to a missing note
- **THEN** the brain summary reports the problem while keeping the remaining notes available

### Requirement: Skill discovery and validation

Skills SHALL be discovered from the shipped `skills/` directory and from the brain's
`Agents Office/skills/` directory, with a brain skill of the same name replacing the shipped one.

#### Scenario: Parsing a skill

- **WHEN** a skill folder contains `SKILL.md` with front matter
- **THEN** its name, description, agent and department bindings, source and problems are exposed in the skills list

#### Scenario: Skill problems

- **WHEN** a skill has no description, no valid binding, an unknown department, an unknown agent, a missing `SKILL.md`, or exceeds the body or side-file size limits
- **THEN** the problem is reported on the skill summary and, if no valid binding remains, the skill is not applied to any agent

### Requirement: Prompt context assembly

For every agent run the office SHALL assemble a system prompt containing the agent identity and
role, standing brief, engineering handbook excerpts, skills bound to that agent or its pod,
owner rules when present, project context and hard rules guarding the approval gate.

#### Scenario: Bound skills only

- **WHEN** an agent runs
- **THEN** only skills bound to that agent id or department are injected into its prompt

#### Scenario: Approval rules in prompt

- **WHEN** any agent run starts
- **THEN** its system prompt instructs it never to push, open a pull request, merge or deploy, and to work on a feature branch and commit locally instead

#### Scenario: Owner rules

- **WHEN** owner feedback notes exist in the brain
- **THEN** their text is included as owner rules in the system prompt
