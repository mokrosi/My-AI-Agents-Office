# OpenSpec in this repository

[OpenSpec](https://github.com/Fission-AI/OpenSpec) is the spec-driven development workflow for
this project: we agree on behaviour in specs before writing code, implement changes against those
specs, and archive completed changes into the source of truth.

## Layout

```text
openspec/
├── config.yaml                 # project constraints + artifact rules injected into workflows
├── specs/                      # source of truth by capability
│   ├── virtual-office-ui/
│   ├── task-orchestration/
│   ├── routine-scheduling/
│   ├── brain-and-skills/
│   ├── office-configuration/
│   └── live-session-tracking/
└── changes/
    ├── archive/                # completed changes, with date prefix
    │   └── 2026-12-27-coding-agents-office/
    │       ├── proposal.md
    │       ├── design.md
    │       ├── tasks.md
    │       └── specs/          # original spec deltas (merged into openspec/specs/)
    └── <active-change>/        # work in progress
```

- `.agents/skills/` contains the OpenSpec workflow skills (installed with `openspec init
  --tools claude,opencode --scope project --profile core`). `.claude/skills/<name>` symlinks point
  into `.agents/skills/<name>`.
- `.agents/skills/.openspec-target` records that skills target Claude Code and OpenCode.
- `vendor/openspec/` is an upstream OpenSpec source snapshot (v2.4.2) vendored into this repo with
  its `.git` directory and remote removed. It is reference material only; the CLI comes from the
  pinned devDependency `@fission-ai/openspec@2.4.2`, so `npx openspec` works offline after
  `npm install`.

## Workflow

OpenSpec changes move through: **explore** (optional) → **propose** → **apply** → **verify**
(optional) → **archive**.

1. **Propose** a change (planning artifacts only):

   ```bash
   npx openspec new change <kebab-name>
   npx openspec status --change <kebab-name>
   npx openspec instructions proposal --change <kebab-name> --json
   ```

   Write `proposal.md`, `specs/<capability>/spec.md` (delta specs using `## ADDED/MODIFIED/REMOVED
   Requirements` with `### Requirement:` and `#### Scenario:` WHEN/THEN blocks), `design.md` (when
   cross-cutting or risky) and `tasks.md` (checkbox tasks). The skills in `.agents/skills/` walk
   through each artifact with templates.

2. **Apply** the tasks. While implementing, run:

   ```bash
   npm run verify          # typecheck, tests, check, specs:validate, build
   ```

   GitHub Actions is disabled on this repository, so there is no hosted CI run: `npm run verify`
   is the merge gate and its result belongs in the PR checklist. Update task checkboxes as you
   finish them (`- [x]` — only `x` counts as complete).

3. **Validate**:

   ```bash
   npm run specs:validate  # openspec validate --all --strict
   ```

4. **Archive** when complete:

   ```bash
   npx openspec archive <kebab-name> --yes
   ```

   Archiving merges delta specs into `openspec/specs/` and moves the change to
   `openspec/changes/archive/YYYY-MM-DD-<name>/`.

Other useful commands:

```bash
npm run specs:list                              # active changes and specs
npx openspec list --specs                       # list capabilities
npx openspec show <spec-or-change> --type spec|change  # inspect something
npx openspec validate <name> --strict           # validate one item
```

## Capabilities and specs

| Capability | Covers |
| --- | --- |
| `virtual-office-ui` | React UI, live state stream, isometric 3D office, composer, task board, panels |
| `task-orchestration` | Task creation/scheduling, single & team runs, approval gate, push/PR, persistence |
| `routine-scheduling` | Routine definitions, schedule math, validation, controls, hot reload, state |
| `brain-and-skills` | Brain notes/links, skill parsing/overrides/bindings, prompt context, owner rules |
| `office-configuration` | Config layering, project registration, 22-seat roster validation and overrides |
| `live-session-tracking` | Hook relay/installer, hook event mapping, office runs, session history |

When behaviour changes, update the relevant capability's spec (via a change delta spec, not by
editing main specs directly unless syncing an existing change).

## Project rules in `openspec/config.yaml`

`openspec/config.yaml` gives every workflow these constraints:

- Software-engineering scope only; never bring back business departments or connectors.
- TypeScript strict, shared types in `shared/types.ts`.
- Approval gate: no push / PR / merge / deploy from agents; only after owner approval in office.
- No secrets, runtime data or local overrides committed.
- Specs are the source of truth; update specs before implementation.
- OpenSpec CLI is a devDependency; `vendor/openspec` is read-only.
- Non-goals: Electron, SQLite, multi-language UI, seasonal skins, SaaS connectors/MCP.

Artifact rules require testable WHEN/THEN scenarios in specs, design notes about approval and
permission boundaries, and verification tasks (typecheck, tests, check, build, specs validation).
Archive guidance asks to confirm deltas match implemented behaviour before archiving.

## Skills

| Skill (`.agents/skills/…`) | Purpose |
| --- | --- |
| `openspec` | Entry point; routes to workflow/reference skills and project config guidance |
| `openspec-explore` | Think through an idea before deciding what to build |
| `openspec-propose` | Generate proposal, specs, design and tasks in one step |
| `openspec-apply-change` | Implement tasks from a change |
| `openspec-update-change` | Revise an existing change's planning artifacts |
| `openspec-sync-specs` | Sync delta specs into main specs without archiving |
| `openspec-archive-change` | Verify and archive a completed change |

The CLI supports more workflows (`new`, `continue`, `ff`, `verify`, `bulk-archive`, `onboard`)
available via `npx openspec config profile`.

## Upstream copy

- Upstream: <https://github.com/Fission-AI/OpenSpec> (MIT, Fission AI).
- Vendored snapshot: `vendor/openspec/` at version 2.4.2, cloned without `.git` history or remote
  so the repository remains self-contained with a single remote (this repo).
- Do not edit `vendor/openspec/`; update the snapshot deliberately if ever needed and keep
  `package.json`'s `@fission-ai/openspec` pin in sync.
