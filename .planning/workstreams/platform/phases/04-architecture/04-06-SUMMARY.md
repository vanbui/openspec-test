---
phase: 04-architecture
plan: 06
status: complete
completed: 2026-12-17
requirements: [ARCH-04]
---

# Plan 04-06 summary: CSRM AI jobs on the platform runner

**All five kinds of CSRM AI job run on `platform/jobs`. A job that a restart cuts off runs again once, and a job that fails on its own waits for an analyst.**

- The runner has lanes. CSRM's four AI workers claim only CSRM's AI types, so a long provider call never delays Keycloak sync or LMS feedback.
- A committed job starts at once, through a wake-up. Polling stays as the fallback.
- The three in-memory registries are gone. ADR 0014 has the decision, and R-08-36 is narrowed to what is left of it.

## What changed for people

| Before | Now |
|---|---|
| A restart lost a running job | The job runs again after its lease ends, up to 60 seconds later |
| A fifth job looked as if it was running | It shows as queued until a worker is free |
| The oldest of 500 jobs were dropped, and reading a finished job kept it | Rows stay in the database. A finished job can be read for one hour |
| A failure message with markup or line breaks was shown as it was | The generic failure message is shown |

After a restart, the AI run that was cut off stays `running` beside the second run until the stale-run sweep closes it.

## Checks

- 43 CSRM integration files: 1,105 pass, none skipped.
- `ai-jobs` and the platform job integration tests on SQLite and on PostgreSQL 16 (a disposable container): 278 of 279 pass. The one skipped, concurrent starts on PostgreSQL, now takes a lock as the workflows do and runs on both (`3bc6c481e`); `ai-jobs` passes 20 of 20.
- The full backend run after 04-01 found three proposal regression tests whose fakes had no job table. Fixed in `014f42b38`; they pass.

The full backend, CSRM E2E and LMS E2E suites on the final commit are in `04-VALIDATION.md`.
