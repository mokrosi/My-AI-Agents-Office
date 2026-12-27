# Design: Polish office UI and 3D scene

## Shell

- Tailwind v4 + shadcn (base-nova, Base UI) + ReUI free components (`Badge`, `Alert`, `Frame`)
  provide the shell primitives. `SidebarProvider` / `Sidebar` (collapsible icon rail, mobile sheet)
  hold the brand, eight navigation views, per-view counts (approvals, live sessions) and footer
  status (model, hooks, seats, connection).
- `SidebarInset` holds a compact header (sidebar trigger, page title/description, pending approval
  action, model/hooks/connection badges) and the scrollable main region. Roster problems and
  page-level errors use ReUI warning/destructive `Alert`; initial loading uses skeletons.
- Tabs are hash-routed (`#office`, `#tasks`, …) so views survive reloads and can be linked.
- Tokens: dark "warm midnight studio" palette. Semantic tokens map to shadcn/ReUI theme variables
  (`--background`, `--card`, `--border`, `--primary`, sidebar tokens, status/success/warning/info
  colors). Fonts: Geist Variable (sans) and a system monospace stack. Focus-visible rings on every
  interactive element, hover styles gated by `@media (hover: hover)`, reduced-motion guard, and no
  `transition-all` in custom CSS.

## Office layout

- Office view: a grid with the 3D stage on the left and a 340px side column on desktop (`xl`), with
  the stage legend/status strip below and the composer below the grid in normal flow. The side
  column is sticky and shows the `Inspector` for the selected seat, otherwise the `FloorGuide`
  (pod list with active counts, approval alert, hint). On narrow widths the side column stacks under
  the stage. No floating element covers the canvas.
- Stage overlays: pod tags pinned just behind the back-left edge of each pod rug; seat name tags
  anchored above each Clawd and revealed only on hover, keyboard focus or selection. The selected
  label is placed last and hovered/focused labels shift upward when they would overlap a pod tag or
  the selected label. A compact stage toolbar holds zoom in/out and reset view. All overlays are DOM
  buttons positioned by projecting world anchors through the orthographic camera every frame.

## Three.js scene

- Orthographic camera at an isometric angle; auto-fit projects the room bounds (floor platform,
  walls, wall trim) into camera space and computes the frustum so the whole room stays framed at
  every viewport size. `OrbitControls` handles rotate/zoom with limits; reset restores the default
  angle and fit. Raycasting selects agents via Clawd/desk/ring meshes; clicking empty floor clears
  selection; hover sets the cursor and shows the seat's hover ring and name tag.
- Room (`src/office/buildRoom.ts`, `src/office/textures.ts`, layout in `src/office/layout.ts`):
  - floor platform with procedural honey-oak plank texture on a dark rounded plinth;
  - cut-away walls on `z = -halfD` and `x = -halfW` with top trim, baseboard/wainscot, four
    sunset-skyline windows (procedural canvas with skyline layers, sun and autumn tree crowns);
  - back wall: door with frosted panel and doormat, sprint whiteboard, wall clock, framed poster,
    coffee bar with espresso machine/mugs/plant, printer on a cabinet; left wall: server rack with
    blinking LEDs; fairy lights strung along the back wall;
  - five colour-coded pod rugs matching the department palette (engineering, quality, review,
    devops, maintenance) with the 22 seat slots defined in `POD_ZONES`;
  - lounge along the left wall (sofa with cushions, floor lamp with point light, rug), central
    meeting nook (round table, four chairs, laptops, mugs, succulent, rug), potted plants and a
    book stack around the edges.
- Seating (`src/office/layout.ts`, `OfficeScene.tsx`): lead-first ordering per pod; per seat a
  rounded wood desk (top, four legs, drawer with brass handle), monitor on a stand with shared
  procedural code texture tinted by status, keyboard, mouse, mug, notebook and an occasional desk
  succulent; Clawd stands in front of the desk facing the camera. Status ring, hover ring and
  selected ring sit just above the rug surface.
- Lighting: hemisphere + warm key directional (2048 shadow map, soft PCF shadows) + cool fill +
  window bounce, ACES tone mapping, alpha renderer over a CSS radial backdrop, and a room
  environment map for soft reflections. Reduced motion slows the scene animation.
- Disposal: the scene effect tears down controls, observers, listeners, animations, geometry,
  materials, textures, environment target and renderer.

## Clawd (Claude character)

- Implemented in `src/components/Clawd.ts` with Three.js geometry (RoundedBoxGeometry parts),
  following the design and animation principles from `vendor/ClaudeAnimationBase` (not its p5.js
  renderer): blocky clay body with a subtle pod tint, four stubby legs with a visible gap, two arm
  nubs, dark slit eyes, mouth, lead crown and an above-head emote for thinking/waiting/error.
- Per-status updates driven by `AgentRunStatus`:
  - idle: slow breathing, occasional blink, phase offset per seat;
  - working: leaning body bob, alternating typing arms, focused eyes;
  - thinking: head/body sway, eyes looking up, floating dots emote, pulsing ring;
  - waiting: soft hop with squash-and-stretch, wide eyes, exclamation emote, pulsing amber ring;
  - error: shake/wobble, squeezed eyes, red bang emote, blinking red ring.
- Lead crown uses gold metal; selected/hovered seats perk up and get a brighter ring.

## Approval gate

No server, runner, allowlist or persistence changes; the approval gate is untouched. The UI still
routes Approve/Reject through the existing task endpoints.

## Sources and attribution

All upstream sources and libraries are listed with licenses in `docs/credits.md`: vendored
references (`openspec`, `better-ui`, `impeccable`, `ClaudeAnimationBase`), shadcn/ui + ReUI + Base
UI + Tailwind + Lucide + Geist, runtime/build packages, and the Claude-Office visual inspiration
(MIT, no code/assets copied).
