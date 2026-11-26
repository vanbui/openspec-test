---
phase: 08-enrolment-exam-links-and-admin-authoring
plan: "11"
subsystem: lms-phase-exit
tags: [evidence, keycloak, postgresql, performance]
requires: [08-02, 08-05, 08-06, 08-08, 08-09, 08-10]
provides: [phase-8-exit-evidence]
affects: [09]
requirements-completed: [ENR-01, ENR-02, ENR-03, ENR-04, ENR-05]
tech-stack:
  added: []
  patterns: [process-env-live-check, throwaway-postgres-gate]
key-files:
  created:
    - .planning/workstreams/lms/phases/08-enrolment-exam-links-and-admin-authoring/08-EVIDENCE.md
  modified:
    - apps/backend/tests/lms-endpoints-contract.integration.test.ts
    - apps/lms/src/lib/api/generated/schema.d.ts
key-decisions:
  - The live approval journey ran with every flag and secret in the process environment of a launch script outside the repository, not in the git-ignored env files, which the session may not read. The effect is the same and nothing had to be put back.
  - The PostgreSQL cases ran on the disposable `iam_pg_gate` service started with throwaway credentials set in the shell; its data is tmpfs.
  - Two first-sign-in findings (F1 no password setup for an approved learner; F2 first and last name not mirrored) are recorded for the operator instead of changed here, because P8-05 fixed "no backend change to the approval itself" and this is an evidence plan.
  - The LMS generated client was regenerated after the CSRM workstream's merged contract additions; the delta is CSRM-only and LMS operations are unchanged.
duration: two sessions
completed: 2026-11-17
---

# 08-11 Summary: Phase 8 exit

All four Phase 8 success criteria are true with evidence in `08-EVIDENCE.md`. This is a targeted pass, not a full gate.

## What was checked

- **2026-11-16:** phase union of 39 backend files at `094a4774` (2317/2324 pass; the one failure was a stale ledger test, fixed in `e007ca3e`, 84/84; six PostgreSQL cases skipped), and the CSRM Phase 8 performance spec on a quiet machine, 12/12 with no budget breach.
- **2026-11-17, PostgreSQL:** the eight files holding the skipped cases ran with the gate required: 143/143, 0 skipped.
- **2026-11-17, live approval journey (P8-06):** enrol, approve in admin, Keycloak account through ADR 0002, password, sign in through Keycloak with token verification on, Student pages through the birthright. Every Strapi call returned 200.
- **2026-11-17, after other workstreams' merges:** the CSRM Phase 17.x merge changed shared contract and LMS test helpers, so the LMS authorization matrix, endpoint contract ledger, transport contract and identity tests and the Keycloak provisioning unit re-ran at HEAD, with both `api:check`s and the LMS typecheck (results in `08-EVIDENCE.md`).

## Findings for the operator

- **F1:** `/enrol` promises sign-in details by email, but approval sends no password-setup email (the existing one serves only identity-source users) and the realm disallows reset-password. An approved learner cannot sign in until an administrator sets a password.
- **F2:** approval writes `displayName` only, so Keycloak asks the learner for first and last name on first sign-in.

Both are candidates for a gap-closure plan after verification.

## Not run in full

Full backend suite, full CSRM E2E and full LMS E2E (Phase 9 closes the milestone with them).
