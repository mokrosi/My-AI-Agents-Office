# Design: Skill-guided UI/UX review and polish

## Approach

Apply the findings from the `better-*` and `impeccable` skill audit directly within the existing
React + Tailwind v4 + Base UI / ReUI + Three.js stack without introducing new dependencies or
altering server/approval-gate boundaries.

1. **Shell and Navigation (`src/App.tsx`, `src/styles.css`)**
   - Remove `selectedAgent` from `Composer`'s React `key` so clicking seats in the 3D room updates
     the target pod/seat via props without destroying in-progress drafts.
   - Close `openMobile` in the sidebar on tab selection; show an icon expand control when the
     desktop sidebar is collapsed.
   - Replace the one-sided inset accent stripe on `.nav-item[data-active='true']` with a subtle
     full border and primary tint, and remove zero-offset glow halos on UI dots.

2. **Tokens, Contrast, and Typography (`src/styles.css`, `src/components/ui/*`, `src/components/reui/badge.tsx`)**
   - Unify `Input`, `Textarea`, and `.select-field` on the dark `rgb(12 15 23 / 0.8)` surface so
     `--input` (`#5b657c`) maintains >= 3:1 contrast against both surrounding card and field interior.
   - Fix `Badge` solid status variants (`info`, `success`, `warning`, `destructive`) to use dark ink
     instead of `text-white`, and raise `Badge` `xs`/`sm` font sizes to `0.6875rem`/`0.75rem`.
   - Add `caret-color: var(--primary)` and `text-underline-offset: 0.2em` in base styles; unify
     inner panel cards to `rounded-xl` inside `rounded-2xl` `.surface` containers.
   - Apply `tabular-nums` to counters, timestamps, and task costs.

3. **Forms, Panels, and Scene Accessibility (`Composer.tsx`, `RoutinesPanel.tsx`, `ProjectsPanel.tsx`, `TaskBoard.tsx`, `Inspector.tsx`, `SkillsPanel.tsx`, `BrainPanel.tsx`, `OfficeScene.tsx`)**
   - Convert `Composer`, `RoutinesPanel`, and `ProjectsPanel` creation blocks to semantic `<form>`
     elements that validate on submit, set `aria-invalid` and `aria-describedby`, and focus the
     first invalid field.
   - Add `Active` filter alongside `All` and `Approvals` in `TaskBoard`, format `RoutinesPanel` next
     run dates with `Intl.DateTimeFormat`, update `ProjectsPanel` copy for multi-provider CLIs,
     remove the redundant model chip in `Inspector`, and add skeleton loaders inside stable
     `role="status"` containers in `SkillsPanel` and `BrainPanel`.
   - Raise `.pod-tag` and `.seat-label` minimum height to `24px` (`1.5rem`) and support `Escape`
     to clear seat selection in `OfficeScene`.

## Approval gate & permissions

No changes to `server/runner.ts`, `ALLOWED_TOOLS`, `ProviderRunner`, `TaskStore`, or approval APIs.
All push, PR, merge, and deploy gates remain strictly owner-approved.
