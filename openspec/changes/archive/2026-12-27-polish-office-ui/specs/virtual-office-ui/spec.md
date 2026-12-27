## ADDED Requirements

### Requirement: Application shell and navigation

The UI SHALL present the office inside a responsive sidebar application shell with a header, consistent dark styling, accessible controls and visible system status.

#### Scenario: Navigating between views

- **WHEN** the user opens the office
- **THEN** a sidebar lists Office, Tasks, Team, Live, Routines, Skills, Brain and Projects with the current view highlighted
- **AND** the Tasks item shows the pending approval count when approvals are waiting and the Live item shows the active session count when sessions are active
- **AND** the sidebar collapses to an icon rail on desktop and becomes a sheet on narrow viewports

#### Scenario: System status and errors

- **WHEN** the office state is loaded
- **THEN** the shell shows the office name, active model, hooks installed state and connection state (live or reconnecting)
- **AND** roster validation problems and request errors are shown as readable alerts
- **AND** a loading state is shown while the initial state is being fetched

#### Scenario: Keyboard and motion accessibility

- **WHEN** a keyboard user tabs through the shell
- **THEN** every interactive control shows a visible focus ring and a skip link can move focus to the main content
- **AND** when the user prefers reduced motion, decorative 3D and shell motion is reduced or disabled while status colors and text remain visible

## MODIFIED Requirements

### Requirement: Isometric office scene

The office tab SHALL render the team inside one cohesive isometric three-dimensional office room divided into the five engineering pods by colour-coded floor rugs, showing each seat's agent, lead marker and current status with crisp readable labels and an automatically fitted camera.

#### Scenario: Pods and seats

- **WHEN** the office tab is shown
- **THEN** the scene shows a single open-plan room with one warm wood floor, cut-away back and left walls with sunset windows and props (door, whiteboard, clock, poster, coffee bar, server rack, plants, meeting nook and lounge), and five pod rugs each carrying a pod tag
- **AND** each of the 22 seats shows a desk, monitor and Clawd character on its pod rug, with a gold crown for pod leads
- **AND** all five pods and 22 seats are framed inside the visible scene at desktop and narrow widths, never covered by the inspector or composer

#### Scenario: Status visualization

- **WHEN** an agent becomes working, thinking, waiting, idle or error
- **THEN** that seat's floor ring and monitor glow reflect the status color and pulse while the agent is active or waiting
- **AND** the seat's Clawd character reacts with a distinct status pose (for example typing while working, looking up while thinking, hopping while waiting, shaking on error)

#### Scenario: Selecting a seat

- **WHEN** the user clicks a Clawd, desk, seat name tag or pod tag in the scene
- **THEN** the inspector opens beside the scene for that agent (the pod tag selects the pod lead) showing role, pod, status, current or last task, standing brief and tools
- **AND** the floor guide remains beside the scene when nothing is selected
- **AND** clicking empty floor space clears the selection

#### Scenario: Readable overlay labels

- **WHEN** the scene is rendered
- **THEN** pod tags are always visible crisp text overlays rather than scaled texture sprites, and seat name tags appear above the matching Clawd on hover, keyboard focus, or selection
- **AND** every seat name tag is a keyboard-focusable button with an accessible name including the agent name, role, pod and status
- **AND** name tags and pod tags never overlap each other, shifting upward when shown close to another tag

#### Scenario: Camera controls

- **WHEN** the user drags or scrolls on the scene
- **THEN** the camera rotates or zooms around the office within safe limits
- **AND** zoom-in, zoom-out and reset-view controls adjust the camera or restore the default isometric angle and auto-fit framing

### Requirement: Office panels

The UI SHALL provide dedicated views for the team, live sessions, routines, skills, brain notes and projects, and every view SHALL be reachable from the sidebar navigation.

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
