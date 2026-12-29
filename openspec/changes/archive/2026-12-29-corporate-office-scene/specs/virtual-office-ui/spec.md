## MODIFIED Requirements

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
