---
phase: 01-codebase-cleanup
plan: 05
subsystem: packages-scripts
requirements-completed: []
completed: 2026-12-16
---

# Plan 01-05 summary: packages and root scripts

- **Packages:** every export is used except the items in the "Packages" table of `01-CANDIDATES.md`. Eight names that `web-auth` re-exported from its root are gone, and its README says what the root exports now.
- **Root scripts:** removed `verify-csrm-request-workflow.mjs` and the four phase 5 evidence files. Each refused today's tree, and nothing ran it.

## Deviations

The candidate list first marked two more for removal. Both stay, because each fails one of the four conditions:

- `verify-phase3-contract-batch.mjs`: the live phase 4 check lists it as a frozen file.
- `run-phase9-gate.mjs`: its commands still exist, and nothing else gives the backend suite its PostgreSQL gate.

## Validation

- `web-auth`: typecheck, lint and 104 tests pass. Both web apps typecheck.
- `scripts/lms` tests: 646 pass and 2 fail. Both failures were there at the baseline: `verify-visual-evidence.test` (a stale input digest) and `workspace-packages.test` (a stale expected `pnpm-workspace.yaml`). CI runs neither. The third baseline failure went with the phase 5 scripts.
