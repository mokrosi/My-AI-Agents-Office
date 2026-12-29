# Proposal: Fix high-priority UI audit issues

## Why

A full skill-by-skill UI review (`better-interface`, `baseline-ui`, `impeccable`, `mobile-native`,
`fixing-accessibility`, motion and layout audits) found high-severity issues in the current
frontend: failing control/focus contrast, WebGL motion that ignores reduced-motion preferences,
irreversible actions without confirmation, mobile inputs that trigger iOS zoom, misleading
approval copy, and stale Skills/Brain detail content with no retry. These are usability and
accessibility defects in observable UI behaviour.

## What changes

- Raise control-border and focus-ring contrast to WCAG 1.5/1.4.11 levels and keep focus indicators
  readable against filled buttons.
- Make `prefers-reduced-motion` freeze decorative Three.js motion, stop perpetual label/ring
  animation, and pause the render loop when the document is hidden. Remove the global transition
  kill so focus/hover feedback remains.
- Require confirmation before destructive actions: rejecting/cancelling a task, deleting a routine
  and removing a project.
- Keep form controls at 16px on mobile to prevent iOS focus zoom; remove global `user-select: none`
  on reading content; cap long-form measure and textarea/log growth.
- Make approval actions and status copy truthful for no-branch and push-disabled outcomes.
- Show human-readable task source/project names instead of raw enum/ID values, keep task selection
  within the active filter, and show action errors next to the action buttons.
- Clear stale Skill/Brain content on selection change, show loading state and offer retry after an
  error.
- Add tab `aria-current`, per-tab document title/focus handling, basic page metadata (description,
  color-scheme, noindex, favicon/manifest) and scroll containment.
- Tick relative timestamps while the UI is idle.

## Capabilities

### Modified capabilities

- `virtual-office-ui`: shell accessibility and metadata, reduced-motion scene behaviour, truthful
  task/approval presentation, destructive-action confirmation, async panel loading/error states,
  mobile form sizing and readable typography.

## Out of scope

- No server API, persistence, approval-gate, runner allowlist or task-state changes; approval rules
  remain identical, only UI presentation becomes accurate.
- No business departments, connectors, new frameworks or Three.js scene redesign.
- No change to ReUI component visual identity beyond accessibility contrast/focus fixes.
