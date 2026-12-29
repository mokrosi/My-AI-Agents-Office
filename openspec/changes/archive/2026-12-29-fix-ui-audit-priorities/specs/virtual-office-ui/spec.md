## MODIFIED Requirements

### Requirement: Task composer and board

The UI SHALL let the owner assign tasks and review task progress, logs and approval requests.

#### Scenario: Assigning a task

- **WHEN** the user submits a non-empty task from the composer
- **THEN** a task is created with the selected pod, optional seat, optional project, team flag and optional scheduled time
- **AND** the composer clears and reports validation errors returned by the server
- **AND** on narrow viewports form controls render at a font size of at least 16px so focusing them does not zoom the page

#### Scenario: Reviewing approvals

- **WHEN** one or more tasks are waiting for approval
- **THEN** the top bar and Tasks tab show the pending approval count and the task view offers approve and reject actions
- **AND** the approve action label reflects whether a branch exists and whether push or pull-request creation is enabled, without claiming a push that will not happen
- **AND** after approval or rejection the task detail updates with the actual result (pushed branch, nothing pushed, pull request link or failure)
- **AND** rejecting or cancelling a task asks for confirmation before changing it

#### Scenario: Task detail

- **WHEN** the user selects a task
- **THEN** the detail panel displays its status, owning agent, resolved project name, human-readable source, prompt, output, approval reason, error and run log
- **AND** when a task filter is active, the detail panel never shows a task hidden by that filter
- **AND** action errors render next to the task actions and run-log content is bounded in a scrollable region

### Requirement: Office panels

The UI SHALL provide dedicated views for the team, live sessions, routines, skills, brain notes and projects, and every view SHALL be reachable from the sidebar navigation.

#### Scenario: Team and knowledge panels

- **WHEN** the user opens the Team, Skills or Brain tab
- **THEN** the panel lists the relevant seats, playbooks or notes and allows selecting an item to read its details
- **AND** changing the selected skill or note clears the previous body, shows a loading state while the new detail is fetched, and shows an error with a retry action if the request fails
- **AND** if the selected item disappears from an updated list, the panel falls back to an available item

#### Scenario: Projects panel

- **WHEN** the user adds or removes a git project from the Projects tab
- **THEN** the server validates the folder, persists the change to the local configuration and broadcasts the updated project list
- **AND** removing a project asks for confirmation naming the project before calling the server

#### Scenario: Destructive routine and task actions

- **WHEN** the user deletes a routine, rejects a task or cancels a queued or scheduled task
- **THEN** the UI asks for confirmation naming the action and target before sending the request
- **AND** cancelling the confirmation leaves the item unchanged

#### Scenario: Live sessions panel

- **WHEN** the user opens the Live tab
- **THEN** active and recently ended Claude Code sessions are listed with source, project, status, last prompt, current tool and recent tool history
- **AND** a hint about installing terminal hooks is shown when hooks are not installed

### Requirement: Application shell and navigation

The UI SHALL present the office inside a responsive sidebar application shell with a header, consistent dark styling, accessible controls and visible system status.

#### Scenario: Navigating between views

- **WHEN** the user opens the office
- **THEN** a sidebar lists Office, Tasks, Team, Live, Routines, Skills, Brain and Projects with the current view highlighted and marked as the current page
- **AND** the Tasks item shows the pending approval count when approvals are waiting and the Live item shows the active session count when sessions are active
- **AND** the sidebar collapses to an icon rail on desktop and becomes a sheet on narrow viewports
- **AND** selecting a view updates the document title and moves focus to the main content region

#### Scenario: System status and errors

- **WHEN** the office state is loaded
- **THEN** the shell shows the office name, active model, hooks installed state and connection state (live or reconnecting)
- **AND** roster validation problems and request errors are shown as readable alerts
- **AND** a loading state is shown while the initial state is being fetched

#### Scenario: Page metadata

- **WHEN** the page is served
- **THEN** the document includes a title, description, dark colour-scheme declaration, favicon reference, web manifest and a local-only indexing directive

#### Scenario: Keyboard and motion accessibility

- **WHEN** a keyboard user tabs through the shell
- **THEN** every interactive control shows a visible focus ring with sufficient contrast against its background and a skip link can move focus to the main content
- **AND** when the user prefers reduced motion, decorative 3D animation (pulsing rings, spinning selection, character bobbing/shaking and room twinkle) and shell entrance animation stop while status colours, selection rings and text remain visible
- **AND** the 3D render loop pauses while the document is hidden and resumes when it becomes visible again
