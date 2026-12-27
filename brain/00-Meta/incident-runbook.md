# Incident Runbook

1. **Detect & declare** — name the incident, severity and the person leading it.
2. **Stabilise** — stop the bleeding: roll back, disable the failing feature flag, or scale out. Prefer known-good over clever.
3. **Communicate** — short status updates at a fixed cadence: impact, current action, next update time.
4. **Diagnose** — preserve logs and evidence before restarting anything.
5. **Fix & verify** — smallest safe fix, verify with a test and in the environment.
6. **Postmortem** — within two working days: timeline, impact, root cause, what went well, what didn't, and concrete follow-up tasks with owners.

Postmortems are blameless. Every follow-up gets a task on the office board.
