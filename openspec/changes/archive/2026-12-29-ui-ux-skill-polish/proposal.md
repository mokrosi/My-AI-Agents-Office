# Proposal: Skill-guided UI/UX review and polish

## Why

A fresh UI/UX review against the vendored `better-*` skills (`better-accessibility`, `better-layout`,
`better-writing`, `better-typography`, `better-colors`, `better-ui`, `better-motion`) and
`impeccable` craft-floor / polish guidance surfaced concrete usability, accessibility, and craft
issues after recent feature additions:

- Selecting or deselecting a seat in the 3D scene remounts `Composer` because `selectedAgent` is in
  its React `key`, wiping out any task draft in progress.
- On narrow viewports, picking a tab in the mobile sidebar sheet leaves the drawer open over the
  newly selected view, and the collapsed desktop rail hides its expand control.
- `Composer`, `RoutinesPanel`, and `ProjectsPanel` disable submit buttons on empty fields instead of
  validating on submit with `aria-invalid`, `aria-describedby`, and focus management, and
  `RoutinesPanel` mixes action errors with title field validity while lacking visible field labels.
- Scene overlay tags and compact badges/controls miss WCAG 2.5.8 hit-area minimums or legible type
  floors (`0.6rem`–`0.625rem` badges), solid `Badge` variants fail text contrast (`text-white`), and
  input backgrounds reduce inner border contrast.
- Decorative glow halos, one-sided active nav stripes, inconsistent inner card radii, and outdated
  Claude-only copy in `ProjectsPanel` drift from the craft floor and multi-provider model.

## What changes

- Preserve `Composer` draft text and overrides when seat selection changes; switch `Composer` fields
  to a responsive grid and validate empty submissions inline on submit.
- Close the mobile navigation sheet on tab switch and expose an expand toggle in the collapsed
  desktop icon rail.
- Unify form field surfaces, border contrast, `aria-invalid`/`aria-describedby` validation on submit,
  16px mobile input sizing, visible labels in `RoutinesPanel`, and `Intl.DateTimeFormat` schedule
  formatting.
- Add an `Active` task filter alongside `All` and `Approvals` in `TaskBoard`, `tabular-nums` on
  numeric counts/costs/timers, skeleton loading states with stable `role="status"` regions in
  `SkillsPanel` and `BrainPanel`, and accurate multi-provider copy in `ProjectsPanel`.
- Meet 24px+ target sizing on scene tags, fix solid `Badge` contrast and legible badge type sizes,
  remove decorative glow halos and side-stripe borders, and unify nested card radii.

## Capabilities

### Modified capabilities

- `virtual-office-ui`: draft-preserving composer, submit-time form validation, mobile sheet auto-close
  and collapsed rail toggle, `Active` task filter, scene tag hit-area floor, contrast/typography
  and craft-floor refinements.

## Out of scope

- No server routes, task orchestration, approval gate, runner allowlist, or provider behaviour
  changes.
- No business departments, connectors, new dependencies, or Three.js room layout redesign.
