## Why

A full review found that any website could drive the localhost server, that approval could run twice
or push commits the owner never saw, that the composer's provider choice was silently dropped, and
that the UI repeated headings and status and was hard to use on small screens.

## What Changes

- Reject foreign `Host` and `Origin` on HTTP and WebSocket requests.
- Bind approval to the reviewed commit, block concurrent approval, block agent pushes.
- Honour provider/model overrides, routine `needsOk`, the project default branch and restarts.
- Calmer warm-charcoal restyle, one title per view, simpler composer, full-screen office view,
  clearer provider characters.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `virtual-office-ui`: shell status placement, composer, full-screen scene.
- `task-orchestration`: approval binding and owner-OK behaviour.
- `provider-integrations`: request trust and agent push blocking.

## Impact

`server/`, `src/`, `shared/types.ts`, hook script and installer. No model APIs and no new
dependencies. The approval gate becomes stricter.
