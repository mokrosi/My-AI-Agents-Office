# Tasks

## 1. Tokens, contrast and readable typography

- [x] 1.1 Raise `--input` control border to ≥3:1 contrast and use full-strength focus rings with offset on inputs, textareas, selects, buttons and checkboxes
- [x] 1.2 Remove global `user-select: none` on interactive elements, cap `.markdown` at 72ch, raise page `h1` above panel headings and remove permanent `will-change` on stage labels
- [x] 1.3 Keep form controls at 16px on mobile and shrink at `sm+` (Composer datetime/textarea, `.select-field`, routine time, project path)
- [x] 1.4 Raise app-level micro-label sizes below 12px to `text-xs`; add `overscroll-contain` to scrollable lists/sidebar and cap textarea/log growth

## 2. Reduced motion and render loop

- [x] 2.1 Freeze decorative Three.js time (room, Clawd, rings, selection spin) when `prefers-reduced-motion` is active instead of slowing it
- [x] 2.2 Pause the animation loop when `document.hidden` and resume on visibility change; replace global reduced-motion transition kill with targeted animation/transition rules

## 3. Destructive confirmations

- [x] 3.1 Add a reusable Base UI `ConfirmDialog` component
- [x] 3.2 Confirm before rejecting/cancelling tasks, deleting routines and removing projects

## 4. Truthful task and async panel states

- [x] 4.1 Make approval labels/status truthful for no-branch and push-disabled outcomes; resolve project names and humanise task source; keep selection within the active filter; render action errors beside actions
- [x] 4.2 Add ticking relative timestamps hook
- [x] 4.3 Clear stale Skills/Brain detail content on selection change, show loading, offer Retry after errors and reconcile selections when lists update

## 5. Shell accessibility, forms and metadata

- [x] 5.1 Mark active navigation with `aria-current`, update `document.title` per tab and focus main content on deliberate navigation
- [x] 5.2 Add routine form `aria-expanded`/`aria-controls`, `maxLength={90}` and linked error description
- [x] 5.3 Add description, `color-scheme`, `noindex`, SVG favicon and web manifest to `index.html`/`public`

## 6. Verification

- [x] 6.1 Run `npm run verify` (typecheck, tests, office check, OpenSpec validation, build) and fix any failures
- [x] 6.2 Update docs if behaviour/UI notes affect them; archive the OpenSpec change after verification
