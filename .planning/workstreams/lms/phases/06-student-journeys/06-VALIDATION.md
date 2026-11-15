---
phase: "06"
slug: student-journeys
status: executed
nyquist_compliant: false
wave_0_complete: false
created: "2026-11-12"
---

# Phase 6 — Validation Strategy

Workstream: lms. The original planned selections below are retained for traceability; the Execution evidence section and 06-EVIDENCE.md record observed results and outstanding host checks.

## Test Infrastructure

Existing LMS Vitest and Playwright, plus serial Node integration tests using the isolated real-Strapi/signed-OIDC runtime. New tests listed in plan task files are produced by those tasks before verification. The per-task map records planned selections, not execution results; consult Execution evidence for host observations.

## Sampling Rate

Run the task's exact automated selection after each material change. Before each plan completes run its explicit P6-23 standing selections: LMS typecheck/lint, CSRM typecheck, named journey unit/E2E files, and reached backend/package/API checks where listed. At phase close collect the union of reached checks and rerun only evidence invalidated by later changes. No watch mode, blanket backend suite, blanket CSRM E2E or blanket measured-performance run.

Historical full-suite wording is replaced by SingleAgentPrompt.md Validation scope and the 2026-11-11 amendment in docs/migration/lms/PHASES.md. Long serial integration/browser proofs are deliberate plan-boundary checks; fast unit selections provide per-edit feedback. Runtime estimates must be recorded from execution rather than invented here.

## Plan Ordering and Approval

Plans 01–09 have approval_dependencies: [] and no transitively pending dependency. Plan 10 is the single operator stop for the complete one-record batch: docs/contract-gaps/lms-student-test-detail.md. Plans 10–15 refuse to begin until Operator approval: approved with operator/date. No digest-bound batch script is created. Approval-free journeys remain executable before that stop.

Fifteen plans rather than the estimated fourteen keep the D-19 safe-renderer port and practice separate, and separate compatibility-reader preparation from coherent endpoint activation. Every plan has 2–3 tasks and fewer than fifteen unique modified files. Coherent activation and first-use wiring remain in one task when splitting would make its verification depend on later work. Waves are intentionally serial because navigation, safe-return, typed models and journey fixture files overlap; local database/build harnesses also must not race.

## Per-Task Verification Map

| Task | Plan / wave | Requirements | Threat ref | Automated command | New files / execution |
| --- | --- | --- | --- | --- | --- |
| 06-01-1 | 01 / 1 | STU-01 | T-06-01 | `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing.spec.ts --grep discovery` | Created by owning task as needed; pending |
| 06-01-2 | 01 / 1 | STU-01 | T-06-01 | `pnpm --dir apps/lms exec vitest run src/features/access/navigation.test.ts src/lib/auth/auth.test.ts` | Created by owning task as needed; pending |
| 06-01-3 | 01 / 1 | STU-01 | T-06-01 | `pnpm --dir apps/lms exec vitest run src/features/writing/writing-service.test.ts src/features/writing/writing-schema.test.ts && LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing.spec.ts` | Created by owning task as needed; pending |
| 06-02-1 | 02 / 2 | STU-02 | T-06-02 | `pnpm --dir apps/lms exec vitest run src/features/writing/editor-state.test.ts src/features/writing/writing-actions.test.ts` | Created by owning task as needed; pending |
| 06-02-2 | 02 / 2 | STU-02 | T-06-02 | `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing.spec.ts --grep 'draft\|editor'` | Created by owning task as needed; pending |
| 06-02-3 | 02 / 2 | STU-02 | T-06-02 | `pnpm --dir apps/lms exec vitest run src/features/writing/submit-state.test.ts src/features/writing/writing-actions.test.ts && LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing-submit.spec.ts` | Created by owning task as needed; pending |
| 06-03-1 | 03 / 3 | STU-03 | T-06-03 | `pnpm --dir apps/lms exec vitest run src/features/writing/released-feedback.test.ts && LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing-release.spec.ts` | Created by owning task as needed; pending |
| 06-03-2 | 03 / 3 | STU-03 | T-06-03 | `pnpm --dir apps/backend run grading:build && pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs && pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-writing-student.integration.test.js && LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 pnpm --dir apps/lms exec playwright test e2e/student-real-backend.spec.ts --grep writing && LMS_E2E_AUTH_MODE=oidc pnpm --dir apps/lms exec playwright test e2e/auth.spec.ts --grep 'handoff, safe browser session' && LMS_E2E_AUTH_MODE=development LMS_E2E_SHELL_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/shell.spec.ts --grep 'profile identity, allowlisted destinations'` | Created by owning task as needed; pending |
| 06-04-1 | 04 / 4 | STU-04, STU-06, STU-09 | T-06-04 | `pnpm --dir packages/math-markdown build && pnpm --dir packages/math-markdown lint && pnpm --dir packages/math-markdown test` | Created by owning task as needed; pending |
| 06-04-2 | 04 / 4 | STU-04, STU-06, STU-09 | T-06-04 | `pnpm --dir apps/lms exec vitest run src/features/content/safe-math.test.tsx src/features/writing/writing-service.test.ts && LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing.spec.ts --grep 'math\|discovery'` | Created by owning task as needed; pending |
| 06-05-1 | 05 / 5 | STU-06 | T-06-05 | `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/practice.spec.ts --grep 'owned due question'` | Created by owning task as needed; pending |
| 06-05-2 | 05 / 5 | STU-06 | T-06-05 | `pnpm --dir apps/lms exec vitest run src/features/practice/practice-state.test.ts src/features/practice/practice-service.test.ts && LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/practice.spec.ts --grep 'record answer\|retry'` | Created by owning task as needed; pending |
| 06-05-3 | 05 / 5 | STU-06 | T-06-05 | `pnpm --dir apps/lms exec vitest run src/features/access/navigation.test.ts src/lib/auth/auth.test.ts && LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/practice.spec.ts` | Created by owning task as needed; pending |
| 06-06-1 | 06 / 6 | STU-07 | T-06-06 | `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/progress.spec.ts --grep 'own history'` | Created by owning task as needed; pending |
| 06-06-2 | 06 / 6 | STU-07 | T-06-06 | `pnpm --dir apps/lms exec vitest run src/features/progress/progress-model.test.ts src/features/progress/progress-service.test.ts` | Created by owning task as needed; pending |
| 06-06-3 | 06 / 6 | STU-07 | T-06-06 | `pnpm --dir apps/lms exec vitest run src/features/access/navigation.test.ts src/lib/auth/auth.test.ts && LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/progress.spec.ts` | Created by owning task as needed; pending |
| 06-07-1 | 07 / 7 | STU-09 | T-06-07 | `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/announcements.spec.ts --grep targeted` | Created by owning task as needed; pending |
| 06-07-2 | 07 / 7 | STU-09 | T-06-07 | `pnpm --dir apps/lms exec vitest run src/features/announcements/announcement-service.test.ts src/features/classes/classes-service.test.ts src/lib/auth/auth.test.ts` | Created by owning task as needed; pending |
| 06-07-3 | 07 / 7 | STU-09 | T-06-07 | `pnpm --dir apps/lms exec vitest run src/features/media/private-file-service.test.ts && LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/announcements.spec.ts` | Created by owning task as needed; pending |
| 06-08-1 | 08 / 8 | STU-08, STU-01, STU-06, STU-09 | T-06-08 | `pnpm --dir apps/lms exec vitest run src/features/media/private-file-service.test.ts && LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/private-media.spec.ts --grep private` | Created by owning task as needed; pending |
| 06-08-2 | 08 / 8 | STU-08, STU-01, STU-06, STU-09 | T-06-08 | `pnpm --dir apps/lms exec vitest run src/features/media/private-file-service.test.ts src/lib/security/csp.test.ts` | Created by owning task as needed; pending |
| 06-08-3 | 08 / 8 | STU-08, STU-01, STU-06, STU-09 | T-06-08 | `pnpm --dir apps/lms exec vitest run src/features/media/private-file-service.test.ts && LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/private-media.spec.ts && LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 pnpm --dir apps/lms exec playwright test e2e/private-media.spec.ts --grep 'real media\|25 MiB' && LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing.spec.ts e2e/practice.spec.ts e2e/announcements.spec.ts --grep 'private image'` | Created by owning task as needed; pending |
| 06-09-1 | 09 / 9 | STU-08 | T-06-09 | `pnpm --dir apps/lms exec vitest run src/features/media/playback-service.test.ts && LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/video-playback.spec.ts --grep recording` | Created by owning task as needed; pending |
| 06-09-2 | 09 / 9 | STU-08 | T-06-09 | `pnpm --dir apps/lms exec vitest run src/features/media/playback-service.test.ts src/features/classes/classes-service.test.ts && LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/video-playback.spec.ts --grep homework` | Created by owning task as needed; pending |
| 06-09-3 | 09 / 9 | STU-08 | T-06-09 | `pnpm --dir apps/lms exec vitest run src/lib/auth/auth.test.ts && LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/video-playback.spec.ts e2e/private-media.spec.ts && LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 pnpm --dir apps/lms exec playwright test e2e/student-real-backend.spec.ts --grep media` | Created by owning task as needed; pending |
| 06-10-1 | 10 / 10 | STU-04 | T-06-10 | `node --test scripts/lms/check-phase4-contract.test.mjs && node scripts/lms/check-phase4-contract.mjs --contract` | Created by owning task as needed; pending |
| 06-10-2 | 10 / 10 | STU-04 | T-06-10 | `pnpm --dir apps/backend run grading:build && pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs && pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-writing-student.integration.test.js .tmp/tests-dist/tests/authorization-matrix.integration.test.js && LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/scope-isolation.spec.ts --grep 'another application'` | Created by owning task as needed; pending |
| 06-11-1 | 11 / 11 | STU-04, STU-05 | T-06-11 | `pnpm --dir apps/backend run grading:build && pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs && pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-test-detail.integration.test.js` | Created by owning task as needed; pending |
| 06-11-2 | 11 / 11 | STU-04, STU-05 | T-06-11 | `pnpm --dir apps/backend run grading:build && pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs && pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-test-detail.integration.test.js && node scripts/lms/check-phase4-contract.mjs --contract` | Created by owning task as needed; pending |
| 06-11-3 | 11 / 11 | STU-04, STU-05 | T-06-11 | `pnpm --dir apps/lms api:generate && pnpm --dir apps/lms api:check && pnpm --dir apps/csrm api:check && pnpm --dir apps/backend run grading:build && pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs && pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-test-detail.integration.test.js .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js .tmp/tests-dist/tests/authorization-matrix.integration.test.js .tmp/tests-dist/tests/served-operations.integration.test.js .tmp/tests-dist/tests/contract-catalogue.integration.test.js .tmp/tests-dist/tests/lms-endpoints-attempt-submit.integration.test.js && LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 pnpm --dir apps/lms exec playwright test e2e/student-real-backend.spec.ts --grep 'test detail'` | Created by owning task as needed; pending |
| 06-12-1 | 12 / 12 | STU-04 | T-06-12 | `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/online-test-player.spec.ts --grep 'read-only intro\|cold'` | Created by owning task as needed; pending |
| 06-12-2 | 12 / 12 | STU-04 | T-06-12 | `pnpm --dir apps/lms exec vitest run src/features/tests/test-service.test.ts && LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 pnpm --dir apps/lms exec playwright test e2e/student-real-backend.spec.ts --grep 'test start\|test detail' && LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/online-test-player.spec.ts --grep 'start\|resume'` | Created by owning task as needed; pending |
| 06-12-3 | 12 / 12 | STU-04 | T-06-12 | `pnpm --dir apps/lms exec vitest run src/features/access/navigation.test.ts src/lib/auth/auth.test.ts && LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/online-test-player.spec.ts --grep 'entry\|cold\|start'` | Created by owning task as needed; pending |
| 06-13-1 | 13 / 13 | STU-04 | T-06-13 | `pnpm --dir apps/lms exec vitest run src/features/tests/answer-snapshot.test.ts && LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/online-test-player.spec.ts --grep 'selection\|save resume'` | Created by owning task as needed; pending |
| 06-13-2 | 13 / 13 | STU-04 | T-06-13 | `pnpm --dir apps/lms exec vitest run src/features/tests/autosave-queue.test.ts src/features/tests/answer-snapshot.test.ts && LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/online-test-player.spec.ts --grep 'autosave\|retry\|two tabs'` | Created by owning task as needed; pending |
| 06-13-3 | 13 / 13 | STU-04 | T-06-13 | `pnpm --dir apps/lms exec vitest run src/features/tests/timer.test.ts src/features/tests/autosave-queue.test.ts && LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/online-test-player.spec.ts` | Created by owning task as needed; pending |
| 06-14-1 | 14 / 14 | STU-04, STU-05, STU-06 | T-06-14 | `pnpm --dir apps/lms exec vitest run src/features/tests/submit-state.test.ts src/features/tests/autosave-queue.test.ts && LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/online-test-player.spec.ts --grep 'submit\|expiry\|ambiguous'` | Created by owning task as needed; pending |
| 06-14-2 | 14 / 14 | STU-04, STU-05, STU-06 | T-06-14 | `pnpm --dir apps/lms exec vitest run src/features/tests/result-service.test.ts src/features/tests/submit-state.test.ts` | Created by owning task as needed; pending |
| 06-14-3 | 14 / 14 | STU-04, STU-05, STU-06 | T-06-14 | `pnpm --dir apps/backend run grading:build && pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs && pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-attempt-submit.integration.test.js .tmp/tests-dist/tests/lms-endpoints-attempt-freeze.integration.test.js && pnpm --dir apps/lms exec vitest run src/lib/auth/auth.test.ts src/features/tests/result-service.test.ts && LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 pnpm --dir apps/lms exec playwright test e2e/student-real-backend.spec.ts --grep 'test result' && LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/online-test-result.spec.ts` | Created by owning task as needed; pending |
| 06-15-1 | 15 / 15 | STU-01, STU-02, STU-03, STU-04, STU-05, STU-06, STU-07, STU-08, STU-09 | T-06-15 | `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/student-journey.spec.ts && LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 pnpm --dir apps/lms exec playwright test e2e/student-real-backend.spec.ts` | Created by owning task as needed; pending |
| 06-15-2 | 15 / 15 | STU-01, STU-02, STU-03, STU-04, STU-05, STU-06, STU-07, STU-08, STU-09 | T-06-15 | `pnpm --dir apps/lms exec vitest run src/lib/testing/student-accessibility.test.ts && LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/student-accessibility.spec.ts` | Created by owning task as needed; pending |
| 06-15-3 | 15 / 15 | STU-01, STU-02, STU-03, STU-04, STU-05, STU-06, STU-07, STU-08, STU-09 | T-06-15 | `git diff --check && pnpm --dir apps/lms typecheck && pnpm --dir apps/lms lint && pnpm --dir apps/csrm typecheck && pnpm --dir apps/lms api:check && pnpm --dir apps/csrm api:check` | Created by owning task as needed; pending |

## Mandatory Admission and Release Proof

Writing: real Strapi raw responses and browser output prove absence before release, presence only after publish, absence after reset/revocation, foreign denial and permanent advisory-draft absence. Zero remains a valid score. Plan03 owns the new actual-backend browser composition and extends missing assertions in the existing writing integration file.

Test results: real Strapi denies own in-progress/foreign results; safe detail/start/save payloads contain no correctness/explanations/scores; only own submitted result exposes stored grading/analysis. Plan11 proves the detail addition and plan14 proves persisted-answer grading and release. A fixture-only pass cannot close either gate.

Private files: plan07 creates bounded typed byte delivery and protected images; plan08 proves actual built server-action/browser delivery at 26214400 bytes, generated in ignored local runtime. Foreign/revoked admission, safe MIME/oversize handling, cancelled render and Blob URL cleanup are mandatory.

## Responsive and Accessible Evidence

Each journey plan runs named browser selections in both compiled themes at 375×812 and 1440×900. Plan15 collects the four-cell matrix plus 320px reflow, 200% zoom, keyboard/focus/Escape, forced colours/reduced motion and non-populated states. Charts retain full tables; PDF needs accessible text/equivalent; video needs required alternatives. Missing asset alternatives are a blocked affected release, never an empty-state pass.

## Execution Prerequisites

Registry metadata was unavailable during research. Plans04/08 repeat automated provenance/postinstall/compatibility checks before pinned local dependency installation; unknown metadata refuses the affected task without waiting for input or fabricating contract approval. Existing production identity/session/bridge stays unchanged. Test-only signed OIDC reaches real Strapi. Critical requested fixture modes hard-fail startup and must not silently skip.

## Multi-Source Coverage Audit

| Source | Item | Plans | Status |
| --- | --- | --- | --- |
| GOAL | Homework list/detail/draft/submit | 01–02 | Covered |
| GOAL | Released writing feedback and server gate | 03 | Covered |
| GOAL | Assigned test timer/autosave/submit/result/analysis | 10–14 | Covered, approval required |
| GOAL | Subject practice/progress/KP charts | 04–06, 14 | Covered |
| GOAL | PDF/recordings/homework videos/announcements across widths | 07–09, 15 | Covered |
| REQ | STU-01 | 01, 08, 15 | Covered |
| REQ | STU-02 | 02, 15 | Covered |
| REQ | STU-03 | 03, 15 | Covered |
| REQ | STU-04 | 04, 10, 11, 12, 13, 14, 15 | Covered |
| REQ | STU-05 | 11, 14, 15 | Covered |
| REQ | STU-06 | 04, 05, 08, 14, 15 | Covered |
| REQ | STU-07 | 06, 15 | Covered |
| REQ | STU-08 | 08, 09, 15 | Covered |
| REQ | STU-09 | 04, 07, 08, 15 | Covered |
| RESEARCH | G6-01 existing bounded bytes / actual browser proof | 07–09 | Covered |
| RESEARCH | G6-02 isolated signed OIDC, no bridge change | 03, 11–15 | Covered |
| RESEARCH | G6-03 acknowledged replacement save then submit | 13–14 | Covered |
| RESEARCH | G6-04 complete safe direct test definition | 10–12 | Covered, approved record |
| RESEARCH | G6-05 honest missing-label metadata fallback | 06 | Covered |
| RESEARCH | Safe math package and registry provenance | 04, 08 | Covered |
| RESEARCH | Current-scope/private-cache boundaries and serial harnesses | All | Covered |
| CONTEXT | P6-01 | 01 | Covered |
| CONTEXT | P6-02 | 04 | Covered |
| CONTEXT | P6-03 | 10–15 | Covered |
| CONTEXT | P6-04 | 01, 05, 06, 12 | Covered |
| CONTEXT | P6-05 | 01, 09, 12, 14 | Covered |
| CONTEXT | P6-06 | 01, 05, 13 | Covered |
| CONTEXT | P6-07 | 01, 06, 07, 09 | Covered |
| CONTEXT | P6-08 | 02 | Covered |
| CONTEXT | P6-09 | 02 | Covered |
| CONTEXT | P6-10 | 02 | Covered |
| CONTEXT | P6-11 | 03 | Covered |
| CONTEXT | P6-12 | 12 | Covered |
| CONTEXT | P6-13 | 13 | Covered |
| CONTEXT | P6-14 | 13 | Covered |
| CONTEXT | P6-15 | 14 | Covered |
| CONTEXT | P6-16 | 02, 13, 14 | Covered |
| CONTEXT | P6-17 | 05, 14 | Covered |
| CONTEXT | P6-18 | 06 | Covered |
| CONTEXT | P6-19 | 08 | Covered |
| CONTEXT | P6-20 | 09 | Covered |
| CONTEXT | P6-21 | 04, 07 | Covered |
| CONTEXT | P6-22 | 06, 08, 09, 13, 15 | Covered |
| CONTEXT | P6-23 | All | Covered |
| CONTEXT | P6-24 | All | Covered |
| CONTEXT | P6-25 | All | Covered |

Fixed migration D-01..D-30 are preserved: existing completed platform/auth/model phases are reused, no data/identity migration or new roles added; D-10/11 typed Strapi and RSC/actions, D-14 release, D-19 package/media boundary, D-20 curated tests, amended D-21 targeted standing gate, D-25/26 membership/roles and D-30 local uncommitted planning remain explicit. Deferred Tutor marking/admin/enrolment/retakes/offline/heartbeat/read-receipts work is excluded.

## Validation Sign-Off

- [x] All 42 tasks declare exact automated commands and failure signals.
- [x] Proposed tests are created by their owning plan before execution.
- [x] Every plan lists targeted standing checks and meaningful journey tests.
- [x] Server-side writing/result release assertions and actual byte proof are mandatory.
- [ ] Execute selected checks and record actual counts/skips.
- [ ] Validate the final execution evidence.

Execution results are recorded below and in 06-EVIDENCE.md. The test-detail record is approved by vanbui on 2026-11-12; the separate accessible-media alternatives record remains open and unapproved. No final runtime accessibility pass for 06-15 is claimed.

## Plan-Check Revision Dispositions

B1: Plan11 prepares a helper without an active contract, then activates route/descriptor/predicate/schema/grant/ledger coherently before HTTP admission proof. B2: Plan13 owns tests/[testId]/page.tsx and explicitly mounts the started/resumed player. B3: Plan01 creates its first fixture in the tracer; practice/test tracers are read-only until actions/islands and route mounts are created by their next tasks. B4: Every independently runnable backend compile selection retains grading:build and refuse-maintenance-switches before both TypeScript compiles. B5: All plans have at most fourteen unique modified files. Plan10 owns genuine exact-ledger compatibility edits; plan14 keeps the already-covered backend submit/freeze tests read-only.

W1: Plan08 selects new CSP units and reached private-image writing/practice/announcement browser cases; plan07 supplies the shared bytes/image implementation before those consumers. W2: Plan03 explicitly checks existing OIDC auth and development-shell branches after its browser-config edit. W3: The 42-row verification map above is regenerated from the finalized revised task commands. These are historical planning dispositions; execution observations follow below.


## Execution evidence (06-15 collection, 2026-11-13)

[06-EVIDENCE.md](06-EVIDENCE.md) is the collected execution record. Its per-plan tables come from each 06-01–06-14 summary's **Orchestrator verification** section, including the final fixes/reruns; they do not use the earlier pre-verification text. The original map's pending labels describe planning-time expectations and are superseded by those observations, without checking off this document's review sign-off.

| Evidence group | Observed host result / current limitation |
| --- | --- |
| 01–04 writing discovery/draft/submit/release/safe renderer | Final selections grow from 36 to 62, 74 and 76 passes per theme; 03 actual writing 2 browser passes and 13/13 backend passes; package 50/50. |
| 05 practice | Final mixed selection 144 passes / 2 inapplicable development-chooser skips per theme; shell navigation 25 passes / 1 skip per theme. |
| 06 progress | 408 LMS unit passes; progress 30 passes per theme; shell 67 passes / 1 skip. Actual aggregate browser composition added in 15 passed on the host 2026-11-13. |
| 07 announcements | 448 unit passes; announcements 44 passes per theme; actual targeted notice browser composition added in 15 passed on the host 2026-11-13. |
| 08 private files/images | 484 unit passes; 254 fixture passes / 2 mode skips per theme; 4 actual browser passes, including exact 25 MiB action/browser byte equality, foreign denial and revocation. |
| 09 video | 534 final unit passes; 296 fixture passes / 2 mode skips per theme plus final video reruns 42/42 per theme; selected backend media/writing 18/18; 6 actual browser passes. Real provider and accessible alternatives unverified. |
| 10 compatibility readers | Checker 94/94, inactive additive operation recognized, selected backend 285/285, scope isolation 2 passes per theme. |
| 11 approved activation | Checker 95/95; full selected run had 7 failures, then affected-file fix rerun 44 passes / 3 PostgreSQL skips; actual browser 8 passes after boot fix; both application API checks passed historically. This is a union of observed runs, not a new all-green broad run. |
| 12 test introduction/start | 576 unit passes; whole fixture run 386 passes / 6 failures / 154 mode skips, then corrected player spec 40/40 per theme; actual browser 10 passes. |
| 13 player/save/timer | 619 unit passes; broad fixture run 398 passes / 30 failures / 154 mode skips, then player 76/76 per theme; actual browser 10 passes after correction. |
| 14 submit/result/analysis | 661 unit passes; fixture 458 passes / 154 mode skips per theme; backend attempt-submit/freeze 16 passes / 1 PostgreSQL skip; actual browser 10 passes / 2 failures then corrected result 2 passes. |
| 15 permitted local checks | 237 unit passes in 4 files, 0 skips; LMS typecheck/lint/API drift, E2E TypeScript and CSRM typecheck passed. See summary for final whitespace result. |
| 15 composed fixture journeys, both themes | Passed on the host 2026-11-13; see 06-EVIDENCE.md, Host results for plan 06-15 |
| 15 154 route/state/viewport cells plus 6 dialog/loading cases, each theme | Passed on the host 2026-11-13; see 06-EVIDENCE.md, Host results for plan 06-15 |
| 15 actual Strapi composition plus retained raw release/admission and byte proof | Passed on the host 2026-11-13; see 06-EVIDENCE.md, Host results for plan 06-15 |
| 15 backend test-helper compilation and selected CSRM API check | Passed on the host 2026-11-13; see 06-EVIDENCE.md, Host results for plan 06-15 |

Counts overlap and must not be added. The sources in 06-EVIDENCE.md retain exact host selections, flags, failures, reruns and skips. The final host command list is in [06-15-SUMMARY.md](06-15-SUMMARY.md), under Not run here. Missing fixture modes fail critical test setup rather than skipping.

All nine STU requirement evidence results and P6-01–25 decision coverage are listed in 06-EVIDENCE.md. STU-03/04/05 and STU-08 viewing have prior actual-server evidence; the new closure's STU-01/02/06/07/09 browser compositions passed on the host on 2026-11-13.

The accessibility spec uses the host's compiled theme, both configured viewports, 320px reflow, forced colours, reduced motion, keyboard and dialogs with settled closing sheets. Coverage units independently check implemented App Router pages and every declared cell; an empty or missing route/cell cannot pass. No video or scanned PDF is counted as having an accessible alternative merely because guidance is shown. The open `docs/contract-gaps/lms-media-accessible-alternatives.md` record is referenced without editing it. `docs/contract-gaps/lms-student-test-detail.md` is approved, unchanged, and is a separate record.

No 200%/400% manual browser-zoom check ran here or is covered by the new spec; earlier per-feature CSS zoom is narrower evidence. Real provider playback remains unverified; disposable PostgreSQL was not configured on the host. No new full backend, CSRM unit/browser/performance, LMS unit/browser or package suite ran here. Host checks and review completed 2026-11-13; see 06-EVIDENCE.md.
