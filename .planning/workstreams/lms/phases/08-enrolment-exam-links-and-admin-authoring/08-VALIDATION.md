---
phase: 8
slug: enrolment-exam-links-and-admin-authoring
status: planned
nyquist_compliant: true
created: 2026-11-15
---

# Phase 8 - Validation Strategy

Targeted validation only (`SingleAgentPrompt.md`, "Validation scope"; D-21 as amended 2026-11-11). Every plan lists its change set, the checks its changes reach, and why. No full suite runs in this phase unless "Validation scope" item 6 applies; the milestone close (Phase 9) runs them in full.

## Test infrastructure

| Area | Runner | Build steps kept | Selection |
|---|---|---|---|
| Backend | `node:test` | `pnpm run grading:build && node scripts/refuse-maintenance-switches.mjs && tsc --pretty false && tsc -p tests/tsconfig.json --pretty false` (from `apps/backend`) | `node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/<file>.js ...` |
| `apps/lms` unit | Vitest | none | `pnpm --dir apps/lms exec vitest related --run <changed files>` |
| `apps/lms` E2E | Playwright, both theme projects | stop hand-started dev servers first | `pnpm --dir apps/lms exec playwright test e2e/<spec>.spec.ts` |
| Contract | api:check | none | `pnpm --dir apps/csrm api:check`, `pnpm --dir apps/lms api:check` |
| CSRM performance | Playwright | quiet machine | `pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts` (phase exit) |

Typecheck and lint run in full for each package a plan changes.

## Per-plan sampling

| Plan | Requirement | Automated checks | Manual / browser |
|---|---|---|---|
| 08-01 | all | record structure check (node one-liner) | operator approval |
| 08-02 | ENR-01 | LMS unit (enrol schema, action), `e2e/enrol.spec.ts` both themes, LMS typecheck/lint | 375/1440 both themes, axe |
| 08-03 | ENR-04 | backend `lms-authoring-*.unit` (ported pure tests), backend typecheck | none |
| 08-04 | ENR-03 | `lms-exam-token.unit`, `lms-exam-links.integration` (both engines), `lms-authorization-matrix.integration`, `authorization-matrix.integration` | none |
| 08-05 | ENR-03 | `lms-exam-redemption.integration`, matrix tests, `served-operations.integration`, both api:checks | none |
| 08-06 | ENR-03 | LMS unit, `e2e/exam-link.spec.ts` both themes (fixture and real backend) | 375/1440, axe |
| 08-07 | ENR-02, ENR-04 | `lms-admin-extensions.integration` LMS on/off, admin logic unit, CSRM admin unchanged check | admin in browser, LMS on and off |
| 08-08 | ENR-04, ENR-05 | `lms-authoring-routes.integration`, `lms-docx-import.unit`, `lms-authoring-provider.unit` | admin authoring page in browser |
| 08-09 | ENR-04, ENR-05 | `lms-omr-import.unit`, `lms-omr-routes.integration`, provider unit | OMR page in browser |
| 08-10 | ENR-03, ENR-04 | `lms-assignments-admin.integration` | assignments page, send link, open link |
| 08-11 | all | phase union once at final commit; CSRM performance spec | live Keycloak approval journey |

## Wave 0

No new framework. New backend test files are created inside the plans that need them.

## Not run in full (by design)

Full backend suite, full CSRM E2E, full LMS E2E. Recorded in `08-EVIDENCE.md` and `STATE.md`.
