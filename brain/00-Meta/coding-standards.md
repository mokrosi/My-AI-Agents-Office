# Coding Standards

- Match the conventions already in the file and the project before inventing new ones.
- Prefer types over comments. Name things by what they mean, not how they work.
- Functions do one thing and stay short enough to read on one screen.
- No dead code, commented-out code, or TODO without an issue reference.
- Validate untrusted input at system boundaries; keep internal code trusting its types.
- Errors: fail loudly with an actionable message, never swallow exceptions silently.
- Never log secrets, tokens or personal data.
- New dependencies need a justification: what it replaces, its licence and maintenance health.
