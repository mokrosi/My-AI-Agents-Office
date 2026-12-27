# Tasks

## 1. Shell and styling

- [x] 1.1 Configure Tailwind v4 + shadcn base-nova + ReUI registry and install free shell components (sidebar, badge, alert, frame, button, etc.)
- [x] 1.2 Rewrite `src/styles.css` with the dark token system, shadcn token mapping, focus-visible rings, hover gating, reduced-motion rules and scene/panel styles
- [x] 1.3 Rebuild `src/App.tsx` with the sidebar shell, header, alerts, office layout (stage + floor guide/inspector + composer below), hash-routed views, navigation badges and connection/hook/model status
- [x] 1.4 Add shared formatting helpers, icon set and brand mark; update all panels (Inspector, Composer, TaskBoard, Team, Live, Routines, Skills, Brain, Projects) to natural-case names, ReUI Badge/Alert and polished states
- [x] 1.5 Add `docs/credits.md` listing every upstream source, library, design system and reference with licenses, and link it from README/architecture docs

## 2. Three.js office

- [x] 2.1 Add `src/components/Clawd.ts` procedural Clawd rig (body, four legs, arms, slit eyes and mouth, lead crown, emotes, status poses, reduced motion)
- [x] 2.2 Build the single-room office (`src/office/layout.ts`, `textures.ts`, `buildRoom.ts`): wood floor platform, cut-away walls, sunset windows, door, whiteboard, clock, poster, coffee bar, printer, server rack, fairy lights, five pod rugs, meeting nook, lounge sofa, plants, lighting/shadows
- [x] 2.3 Rewrite `src/components/OfficeScene.tsx`: auto-fit isometric camera, ACES tone mapping, desks/monitors/mugs per seat, status/hover/selection rings, raycasting, zoom/reset-view controls and clean disposal
- [x] 2.4 Add DOM overlay labels: pod tags pinned to each rug and seat name tags revealed on hover, keyboard focus or selection, collision-nudged and keyboard-focusable with accessible names
- [x] 2.5 Verify with local screenshots (desktop + narrow, selected seat, other tabs) and iterate on scene composition and legibility

## 3. Specs, docs and verification

- [x] 3.1 Update OpenSpec delta for `virtual-office-ui` and archive the change after implementation
- [x] 3.2 Update README/docs for the polished UI, single-room Three.js office, Clawd, ReUI shell and credits
- [x] 3.3 Verify with local screenshots (desktop + narrow, selected seat, Tasks/Team/Live/Routines tabs) and `npm run verify`, then archive the change
