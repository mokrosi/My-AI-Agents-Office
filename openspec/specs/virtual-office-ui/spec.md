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

The office tab SHALL render the team inside one cohesive isometric three-dimensional office room
divided into the five engineering pods by colour-coded floor rugs, showing each seat's agent,
provider character, lead marker and current status with crisp readable labels and an automatically
fitted camera.

#### Scenario: Pods and seats

- **WHEN** the office tab is shown
- **THEN** the scene shows a single company headquarters floor with a tiled floor, cut-away back
  and left walls with floor-to-ceiling city glazing, a video wall, a glass boardroom, a glass server
  room, reception, pantry, phone booths and a standing table, and five pod carpets outlined in the
  pod colour, each carrying a pod tag
- **AND** each of the 22 seats shows a desktop workstation (dual monitors and tower) and provider-specific
  character on its pod carpet, with a gold crown for pod leads
- **AND** Claude, Codex, OpenCode, Cursor and Agy characters have distinct silhouettes and provider
  colours, with seat pod accents, rather than every seat drawing the same Clawd model
- **AND** all five pods and 22 seats are framed inside the visible scene at desktop and narrow
  widths, never covered by the inspector or composer

#### Scenario: Status visualization

- **WHEN** an agent becomes working, thinking, waiting, idle or error
- **THEN** that seat's floor ring and monitor glow reflect the status color and pulse while the
  agent is active or waiting
- **AND** the seat's provider character reacts with a distinct status pose (for example typing
  while working, looking up while thinking, hopping while waiting, shaking on error)

#### Scenario: Selecting a seat

- **WHEN** the user clicks a character, desk, seat name tag or pod tag in the scene
- **THEN** the inspector opens beside the scene for that agent (the pod tag selects the pod lead)
  showing role, pod, provider, model, status, current or last task, standing brief and tools
- **AND** the floor guide remains beside the scene when nothing is selected
- **AND** clicking empty floor space or pressing Escape while focused in the scene clears the selection

#### Scenario: Readable overlay labels

- **WHEN** the scene is rendered
- **THEN** pod tags are always visible crisp text overlays rather than scaled texture sprites, and
  seat name tags appear above the matching character on hover, keyboard focus, or selection
- **AND** every seat name tag is a keyboard-focusable button with an accessible name including the
  agent name, role, pod and status, and meets at least a 24px target height
- **AND** name tags and pod tags never overlap each other, shifting upward when shown close to
  another tag

#### Scenario: Camera controls

- **WHEN** the user drags or scrolls on the scene
- **THEN** the camera rotates or zooms around the office within safe limits
- **AND** zoom-in, zoom-out and reset-view controls adjust the camera or restore the default
  isometric angle and auto-fit framing

#### Scenario: Video wall

- **WHEN** active seats, task states or approvals change
- **THEN** the video wall shows the current office name, active seats, tasks in flight, approvals,
  failures and per-pod activity, using only real office state

### Requirement: Task composer and board

The UI SHALL let the owner assign tasks with optional provider/model overrides and review task
progress, logs and approval requests.

#### Scenario: Assigning a task

- **WHEN** the user submits a non-empty task from the composer
- **THEN** a task is created with the selected pod, optional seat, optional project, optional
  provider/model override, team flag and optional scheduled time
- **AND** the composer clears and reports validation errors returned by the server
- **AND** selecting or deselecting a seat in the office scene updates the target pod/seat without
  clearing typed task text, schedule or provider/model overrides
- **AND** submitting an empty task validates inline on submit and moves focus to the task input
- **AND** on narrow viewports form controls render at a font size of at least 16px so focusing them
  does not zoom the page

#### Scenario: Reviewing approvals

- **WHEN** one or more tasks are waiting for approval
- **THEN** the top bar and Tasks tab show the pending approval count and the task view offers
  approve and reject actions
- **AND** the approve action label reflects whether a branch exists and whether push or
  pull-request creation is enabled, without claiming a push that will not happen
- **AND** after approval or rejection the task detail updates with the actual result (pushed
  branch, nothing pushed, pull request link or failure)
- **AND** rejecting or cancelling a task asks for confirmation before changing it

#### Scenario: Task detail

- **WHEN** the user selects a task or filters by All, Active or Approvals
- **THEN** the detail panel displays its status, owning agent, provider/model, resolved project
  name, human-readable source, prompt, output, approval reason, error and run log
- **AND** when a task filter is active, the detail panel never shows a task hidden by that filter
- **AND** action errors render next to the task actions and run-log content is bounded in a
  scrollable region

#### Scenario: Task search and status filter

- **WHEN** the user types in the task search box, picks an exact status (such as Failed or Waiting
  for approval) or combines either with All, Active or Approvals
- **THEN** the task list shows only tasks matching the text across title, prompt, output, error,
  branch, seat, project, id and status filters, case-insensitively
- **AND** a result count is announced and the detail panel never shows a task hidden by the active
  filters
- **AND** selecting a task outside the active filters or clearing the filters restores visibility,
  and clearing filters restores the full task list

### Requirement: Office panels

The UI SHALL provide dedicated views for the team, providers, live sessions, routines, skills,
brain notes and projects, and every view SHALL be reachable from the sidebar navigation.

#### Scenario: Team and knowledge panels

- **WHEN** the user opens the Team, Skills or Brain tab
- **THEN** the panel lists the relevant seats, playbooks or notes and allows selecting an item to
  read its details
- **AND** team cards identify each seat's provider and model
- **AND** changing the selected skill or note clears the previous body, shows a loading state in a
  polite status region while the new detail is fetched, and shows an error with a retry action if
  the request fails
- **AND** if the selected item disappears from an updated list, the panel falls back to an
  available item
- **AND** brain notes and skill playbooks render headings, lists, emphasis, inline code, code
  blocks and safe links as formatted text instead of raw markdown
- **AND** wiki links in a note navigate to the matching note when one exists, unresolved targets
  stay visible as plain chips, and the open note lists clickable outgoing and incoming links

#### Scenario: Providers panel and seat links

- **WHEN** the user opens the Providers tab
- **THEN** all five CLI providers are listed with command, availability, detected version,
  provider character/colour, default model, model suggestions and login hint
- **AND** the user can set a linked provider as the office default and the update persists and
  broadcasts
- **AND** the inspector lets the user override a seat's provider and optional model, persisted to
  the local seat override file
- **AND** when the selected provider supports reasoning effort, the inspector also offers a
  reasoning-effort selector (provider default, low, medium, high, extra high, max) persisted to the
  local seat override file, and hides it for CLIs without effort support
- **AND** CLI pickers in the composer and inspector mark providers not detected on PATH as not
  installed, and show an inline warning when the effective CLI for a task or seat is unavailable

#### Scenario: Projects panel

- **WHEN** the user adds, edits or removes a git project from the Projects tab or creates a routine from
  the Routines tab
- **THEN** the server validates the folder, branch or routine, persists the change to the local
  configuration and broadcasts the updated list
- **AND** editing a project lets the owner change its name, path and optional default branch
  inline while keeping its id stable
- **AND** submitting empty or invalid project fields (name, path, branch) or routine fields
  (title, instructions, schedule, seat, project, model) validates on submit with inline field
  errors announced in an alert region, wired through `aria-invalid`/`aria-describedby`, and focus
  moves to the first invalid control
- **AND** removing a project or deleting a routine asks for confirmation naming the item before
  calling the server
- **AND** the Projects panel accurately describes multi-provider local CLI execution and owner
  approval gating

#### Scenario: Destructive routine and task actions

- **WHEN** the user deletes a routine, rejects a task or cancels a queued or scheduled task
- **THEN** the UI asks for confirmation naming the action and target before sending the request
- **AND** cancelling the confirmation leaves the item unchanged

#### Scenario: Live sessions panel

- **WHEN** the user opens the Live tab
- **THEN** active and recently ended sessions from all providers are listed with source, provider,
  model, project, status, last prompt, current tool and recent tool history
- **AND** a hint about installing Claude Code terminal hooks is shown when hooks are not installed,
  while office-launched sessions from every provider remain visible
- **AND** each card shows how long an active session has been running and how long ago it last
  updated, or how long ago it ended and how long it lasted

### Requirement: Application shell and navigation

The UI SHALL present the office inside a responsive sidebar application shell with a header,
consistent dark styling, accessible controls and visible system status.

#### Scenario: Navigating between views

- **WHEN** the user opens the office
- **THEN** a sidebar lists Office, Tasks, Team, Providers, Live, Routines, Skills, Brain and
  Projects with the current view highlighted and marked as the current page
- **AND** the Tasks item shows the pending approval count when approvals are waiting and the Live
  item shows the active session count when sessions are active
- **AND** the sidebar collapses to an icon rail with a keyboard/pointer expand control on desktop
  and closes automatically after selecting a view in the mobile sheet
- **AND** selecting a view updates the document title and moves focus to the main content region

#### Scenario: System status and errors

- **WHEN** the office state is loaded
- **THEN** the shell shows the office name, default provider and active model, hooks installed
  state and connection state (live or reconnecting)
- **AND** roster validation problems and request errors are shown as readable alerts
- **AND** a loading state is shown while the initial state is being fetched

#### Scenario: Page metadata

- **WHEN** the page is served
- **THEN** the document includes a title, description, dark colour-scheme declaration, favicon
  reference, web manifest and a local-only indexing directive

#### Scenario: Static asset delivery

- **WHEN** a browser or client requests the built UI, a hashed asset under `/assets/`, or sends a
  HEAD request
- **THEN** hashed assets are served with a one-year immutable cache header and content length,
  while the HTML shell, web manifest and other unhashed files are served with no-cache
- **AND** HEAD responses return the same headers as GET without a body, and the web manifest uses
  a JSON manifest content type

#### Scenario: Keyboard and motion accessibility

- **WHEN** a keyboard user tabs through the shell
- **THEN** every interactive control shows a visible focus ring with sufficient contrast against
  its background and a skip link can move focus to the main content
- **AND** when the user prefers reduced motion, decorative 3D animation (pulsing rings, spinning
  selection, character bobbing/shaking and room twinkle) and shell entrance animation stop while
  status colours, selection rings and text remain visible
- **AND** the 3D render loop pauses while the document is hidden and resumes when it becomes
  visible again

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

#### Scenario: Copy branch or pull request link

- **WHEN** a task is waiting for approval with a branch, or has a pull request link, and the user
  clicks Copy branch or Copy PR link
- **THEN** the branch name or pull request URL is copied to the clipboard
- **AND** the button briefly confirms with Copied, or reports a copy error on the task

#### Scenario: Deep-linkable task

- **WHEN** the browser opens or navigates to a `#tasks/<id>` hash
- **THEN** the Tasks tab opens with that task selected, and selecting another task updates the hash so the view can be refreshed or shared

#### Scenario: Past schedule time

- **WHEN** the user submits a task with a past or incomplete start time
- **THEN** the composer shows a field error and creates no task

#### Scenario: Duplicate quick submit

- **WHEN** the user presses Ctrl+Enter or clicks Assign twice while a task request is in flight
- **THEN** only one task is created and the second submission is ignored until the first finishes

#### Scenario: WebGL unavailable

- **WHEN** the browser cannot create a WebGL context
- **THEN** the office view explains this and the rest of the application stays usable

### Requirement: Touch and assistive technology access

The web UI SHALL remain operable by touch and assistive technology: each view SHALL expose exactly
one main landmark and a named navigation region, text SHALL meet WCAG AA contrast, and on coarse
pointers form controls and buttons outside the 3D overlay SHALL be at least 44px tall.

#### Scenario: Scrolling past the office on a phone

- **WHEN** a touch user swipes vertically with one finger over the 3D scene
- **THEN** the page scrolls, while sideways drags and two-finger gestures still move the camera

### Requirement: Browser smoke verification

The repository SHALL provide a Chrome DevTools Protocol browser smoke script for checking the
built UI without adding a browser automation dependency.

#### Scenario: Smoke check across tabs and viewports

- **WHEN** the owner runs `npm run smoke` while the office server is running
- **THEN** headless Chrome visits every tab at the listed desktop and mobile viewports and fails
  on page exceptions, console errors, a missing heading or navigation item, or horizontal overflow
- **AND** screenshots are saved to the output directory unless disabled
- **AND** the base URL, output directory, Chrome executable, viewports, tabs and timeout can be
  overridden from the command line, and the command exits non-zero on any failure
