# Proposal: Polish office UI and 3D scene

## Why

The first UI pass looked rough: a cramped top bar, floating legend and composer covering the 3D
scene, unreadable pixelated sprite labels, duplicated desk/character names, five disconnected pod
mats, generic cylinder characters, and unstyled controls. The owner asked to polish the UI, objects
and 3D scene using the vendored `better-ui` and `impeccable` guidance, and to animate the Claude
(Clawd) character from `ClaudeAnimationBase` — implemented in Three.js.

## What changes

- Rebuild the app shell around a ReUI/shadcn sidebar (collapsible to an icon rail on desktop,
  sheet on mobile) with a quiet header, status badges, alerts and a consistent dark token system.
- Restyle every panel, composer, inspector, board, card, badge and empty/error state with Tailwind
  v4 utilities, shadcn components and ReUI `Badge`/`Alert`.
- Rebuild the Three.js scene as one cohesive open-plan office room (inspired by Claude-Office):
  warm wood floor with a dark plinth, cut-away back and left walls, sunset skyline windows, door,
  sprint whiteboard, clock, poster, coffee bar, printer, server rack, fairy lights, plants, a
  central meeting nook, a sofa lounge and five pod rugs holding the 22 desks.
- Per-seat desks with monitors, drawers, keyboards, mice, mugs, notebooks and succulents; monitors
  use one procedural code texture tinted by live status; status/hover/selection rings on the floor.
- Recreate Clawd procedurally in Three.js: blocky clay body with a subtle pod tint, four stubby
  legs, arm nubs, slit eyes and mouth, lead crown and status animations (idle breathing/blink,
  thinking dots, working typing, waiting hop, error shake), honouring reduced-motion preferences.
- Crisp DOM overlay labels: pod tags pinned to each rug and seat name tags revealed on hover,
  keyboard focus or selection, with collision nudging; auto-fit orthographic camera, orbit/zoom,
  reset view, raycast picking.
- Dock the inspector/floor guide beside the scene and put the composer below the stage in normal
  flow so the room is never covered.
- Document every upstream source, library and reference with its license (`docs/credits.md`).

## Capabilities

### Modified capabilities

- `virtual-office-ui`: application shell and navigation, single-room office scene content and
  labels, camera controls, office layout (inspector beside, composer below), accessibility and
  motion behaviour.

## Out of scope

- No server-side or API behaviour changes, no new connectors/departments, no approval-gate or
  allowlist changes.
- No new runtime UI framework beyond shadcn/Tailwind + ReUI components for the shell; Three.js
  remains the 3D renderer.
