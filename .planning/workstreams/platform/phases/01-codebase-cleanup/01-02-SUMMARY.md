---
phase: 01-codebase-cleanup
plan: 02
subsystem: lms-web
requirements-completed: []
completed: 2026-12-16
---

# Plan 01-02 summary: LMS web

**The LMS has no unused file, export, type, import or dependency left except the ui toolkit's `select.tsx`, which waits for its owner (R-7).**

## What went

- The LMS's own copy of the writing-feedback prompt and schema code, with its three test files (399 lines). Only those tests used it. The backend owns both modules, and `lms-writing-feedback-eval`, `-prompts` and `-schema` run the same 24 cases and every variant.
- The single-learner enrolment form, its state module, its schema and the service method behind it. The family form replaced it. The service tests now drive the family submission, so the body, failure and client-address checks still run. Plan 01-06 added two cases to `family.test.ts` for what the old form's state tests had checked.
- `apps/lms/eslint.config.mjs`. `lint` runs `tsc` and the style check, and ESLint is not installed.
- 28 exports and types, what they orphaned, and five unused imports and locals in tests.

`POST /api/v1/lms/enrolments` stays served: the contract and the backend keep it, and only the LMS page stopped using it.

## Deviation

The plan's order was files, then exports. The feedback files were found during the export step: tests kept them alive, so knip does not report them.

## Validation

| Check | Result |
|---|---|
| `lint`, `api:check`, E2E type check | Pass |
| Vitest, whole app | 150 files, 2,432 tests pass |
| Backend feedback tests | 173 pass |
| `apps/lms/scripts` tests | 15 pass |
| `verify-theme-builds.mjs` | Pass for both themes. The first run stopped because the tree changed while it built. |
| Playwright, enrolment fixture | 18 pass |
| Playwright, OIDC journey, EdBright, ten specs | 304 pass, 12 skipped |

Not run here: the other LMS specs, the BProton journey run and the real-backend run. The full LMS E2E run is in plan 01-08.
