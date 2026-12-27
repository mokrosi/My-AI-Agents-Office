# Security Checklist

- No secrets, tokens, keys or credentials in code, tests, fixtures, logs or commit messages.
- All user input validated and encoded for its output context (SQL, HTML, shell, URLs).
- Parameterised queries only; no string-built SQL.
- Authn/authz checked on every protected route and object access (no IDOR).
- Dependencies: no known critical advisories introduced; prefer maintained packages.
- File uploads and path handling resist traversal; temp files are private.
- Network calls have timeouts and do not follow untrusted redirects blindly.
- Errors do not leak stack traces, file paths or internal details to untrusted users.
