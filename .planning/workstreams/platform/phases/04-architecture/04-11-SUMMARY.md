---
phase: 04-architecture
plan: 11
status: complete
completed: 2026-12-17
requirements: [CLEAN-05]
---

# Plan 04-11 summary: Merged CSRM flows and one name per export

**The two import flows, the two generation job views and the two approver sheets share their state, polling and validation. Their markup stays as it was, for v3.0. Every export has one name, and `pnpm unused` now fails on a second one.**

## One small difference

The draft card now follows the questionnaire card in two cases:

- When a refreshed seed of the same job changes, its 30-second check window starts again.
- It makes one last check when the window ends.

## Aliases

Eight exports had two names. Six were CSRM web names and two were in the backend:

- `TREATMENT_REPORT_DUE_WINDOW_DAYS` is now `ALERT_DUE_SOON_WINDOW_DAYS`. The register, the alerts and the report share that window.
- `disconnectWithdrawnLearner` is now `disconnectClosedLearner`. Withdrawal and transfer both use it.

## Checks

- The six screens' unit tests pass in the CSRM run (11,110).
- `pnpm unused` passes with duplicates as an error.
- The unit tests that import the two backend names: 44 pass.

The full backend, CSRM E2E and LMS E2E suites on the final commit are in `04-VALIDATION.md`.
