## Context

The office is a local server that spawns coding CLIs and serves a browser UI.

## Decisions

- Trust is decided by `Host`/`Origin`; requests with no `Origin` (the hook script) stay allowed.
- Pushes are blocked through `pushInsteadOf` in the agent environment rather than by removing
  credentials, so read-only `gh` routines keep working.
- The visual identity is refined, not replaced: flat warm neutrals around the wooden office.

## Risks / Trade-offs

- None of the push blocking is a sandbox; the README says so.
