# Testing Strategy

## Pyramid
- **Unit tests** (many, fast, no network): pure logic, parsers, validators, state changes.
- **Integration tests** (some): API handlers, database layers, a module wired to real collaborators.
- **End-to-end tests** (few): critical user journeys through the real UI or API.

## Rules
- Tests are deterministic: no sleeps, no real network, no shared mutable state between tests.
- Use temp directories and injected clocks/paths for anything that touches disk or time.
- One behaviour per test. The name says the behaviour, not the function.
- Test public behaviour, not private implementation details.
- A flaky test is a bug: fix or quarantine it with a written reason, never ignore it silently.
- Performance claims come with a benchmark and before/after numbers.
