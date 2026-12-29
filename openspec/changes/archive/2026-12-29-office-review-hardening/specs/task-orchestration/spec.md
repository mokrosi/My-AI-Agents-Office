## ADDED Requirements

### Requirement: Approval applies to what was reviewed

The server SHALL approve a task at most once and only for the commit that was offered for approval.

#### Scenario: Concurrent approval

- **WHEN** an approval is in progress and a second approve or reject arrives for the task
- **THEN** the second request fails

#### Scenario: Branch moved after the request

- **WHEN** the branch has new commits since approval was requested
- **THEN** nothing is pushed and the owner is asked to review and approve again

#### Scenario: Commits on the default branch

- **WHEN** a run adds commits directly to the project's default branch
- **THEN** the task waits for the owner and the office pushes nothing

#### Scenario: Routine that needs an OK

- **WHEN** a run with `needsOk` set finishes without a feature branch
- **THEN** the task waits for the owner before it is marked done

#### Scenario: Queued work after a restart

- **WHEN** the server starts with queued tasks on disk
- **THEN** the queue starts processing them
