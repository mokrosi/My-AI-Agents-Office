## ADDED Requirements

### Requirement: Local request trust

The server SHALL refuse HTTP and WebSocket requests whose `Host` is not a loopback name or whose
`Origin` is another site.

#### Scenario: Cross-site request

- **WHEN** a web page from another origin sends a request to the office
- **THEN** the server responds with 403 and changes nothing

### Requirement: Agent processes cannot push by default

The server SHALL give agent processes a git environment in which pushing to a network remote fails.

#### Scenario: Agent tries to push

- **WHEN** an agent process runs `git push` to a network remote
- **THEN** the push fails and the remote is unchanged
