# Design: Fix high-priority UI audit issues

## Tokens and focus

- Bump `--input` to a control-border color that measures at least 3:1 against both page background
  (`#0a0c12`) and surfaces (`#11141d`), e.g. `#5b657c` (3.35:1 / 3.15:1). Keep `--border` for
  non-interactive dividers so card hairlines stay quiet.
- Replace `ring-ring/50` on inputs, textareas, selects, buttons and the composer checkbox with the
  full-strength `ring-ring`, and include a 2px background-offset on filled buttons so the ring is
  visible outside the button edge.
- Share the form-control border token through shadcn `Input`, `Textarea`, `Select` and the custom
  `.select-field` so contrast is fixed in one place.

## Reduced motion and render loop

- Add a single reduced-motion path in `OfficeScene`: when the preference is active, pass static
  time (`0`) to room ambient updates, Clawd pose updates and ring/selection animation instead of
  merely slowing them; status colours, labels and selection rings remain visible.
- Pause the requestAnimationFrame loop when `document.hidden` is true and resume on visibility
  change; clean up the visibility listener on unmount.
- Replace the global `transition-duration: 0.01ms` reduced-motion kill with targeted rules: stop
  animations and the view-enter keyframe, keep brief colour feedback intact.
- Remove permanent `will-change` from pod/seat labels to avoid keeping up to 27 compositor layers
  alive at rest.

## Destructive confirmation

- Add a small reusable `ConfirmDialog` built on `@base-ui/react/alert-dialog` (consistent with the
  existing Base UI primitives and Sheet styling).
- Use it for task Reject/Cancel, routine Delete and project Remove. Confirm buttons use explicit
  verb labels; the dialog names the object and consequence. Approve remains the intentional
  approval-gate action with truthful labels based on whether the server will push/PR.

## Forms and readability

- `.select-field` uses `1rem` below `sm` and shrinks at `sm+`; Composer datetime/textarea, routine
  time input and project path input keep 16px on mobile and shrink at `sm+`.
- Remove the global `button, [role='button'], a { user-select: none }` rule so card/task/skill
  text can be selected.
- Cap `.markdown` measure at 72ch; cap Composer textarea at 40svh; cap run log height/entries and
  make the log region scrollable with `overscroll-contain`.
- Raise app-level micro-labels below 12px to `text-xs`; raise the page `h1` above panel `h2`
  headings.

## Truthful task presentation

- Map `approved` to “Approved” (not “Approved & pushed”); show outcome details from the actual run
  log/server result. The approve button label derives from whether a branch exists and whether the
  office config allows push/PR.
- Display the resolved project name and a source label map instead of raw `projectId`/`source`.
- Task detail selection is resolved from the filtered list. Action errors render next to the
  detail-pane actions. Relative times come from a shared ticking `useNow` hook.

## Async panel states

- `SkillsPanel` and `BrainPanel` reset body/error when the selection changes, show a loading state
  in the detail pane, clear stale body on failure, expose Retry that retriggers the request, and
  reconcile selection when the list changes. Both lists get `overscroll-contain`.

## Shell, navigation and metadata

- Add `aria-current="page"` to the active sidebar item, set `document.title` per active tab, and
  focus the main region after deliberate tab selection.
- Add an expandable routine form with `aria-expanded`/`aria-controls`, `maxLength={90}` and an
  error description linked to the title field.
- `index.html` gains meta description, `color-scheme` meta, `robots noindex,nofollow` (local tool),
  an SVG favicon and a web manifest under `public/`.
- Add `overscroll-contain` to scrollable panels/sidebar.

## Approval gate

No server, task-store, runner, allowlist or persistence code changes. Submit/cancel/reject still
call the existing task endpoints; the UI only predicts labels more accurately and asks for
confirmation before destructive calls. Push and PR creation remain server-side after approval.
