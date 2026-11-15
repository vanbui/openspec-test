---
phase: 08-enrolment-exam-links-and-admin-authoring
plan: "05"
status: complete
subsystem: lms-exam-links
tags: [lms, exam-links, contract, authorization, release-gate]
requires: [08-04]
provides: [public-exam-redemption, exam-contract-operations, exam-matrix-rows]
affects: [08-06, 08-10, 08-11]
key-files:
  created:
    - apps/backend/src/policies/lms-exam-token.ts
    - apps/backend/src/lms/exam/admission.ts
    - apps/backend/src/lms/exam/controller.ts
    - apps/backend/src/api/lms-online-test-attempt/routes/exam.ts
    - apps/backend/src/api/lms-online-test-attempt/controllers/exam.ts
    - apps/backend/tests/helpers/lms-exam-runtime.ts
    - apps/backend/tests/lms-exam-redemption.integration.test.ts
    - scripts/lms/exam-contract.mjs
  modified:
    - apps/backend/src/lms/attempts/start-save.ts
    - apps/backend/src/lms/attempts/submit-result.ts
    - apps/backend/src/lms/http/schemas.ts
    - apps/backend/src/lms/public/limiter.ts
    - apps/backend/src/policies/idambox-app-enabled.ts
    - apps/backend/tests/helpers/lms-endpoint-runtime.ts
    - apps/backend/tests/lms-authorization-matrix.integration.test.ts
    - apps/backend/tests/served-operations.integration.test.ts
    - docs/references/specification.json
    - docs/references/served-operations.json
    - apps/lms/src/lib/api/generated/schema.d.ts
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - scripts/lms/check-phase4-contract.mjs
    - scripts/lms/check-phase4-contract.test.mjs
completed: 2026-11-15
---

# 08-05 Summary: public exam routes, contract and clients

Precondition met: `docs/contract-gaps/lms-exam-link-contract.md` reads `Operator approval: approved — vanbui — 2026-11-15`.

## What landed

- **Four public exam operations** under `/api/v1/lms/exam/` (`session`, `attempt` POST/PUT, `attempt/submit`), each `auth: false` with `global::idambox-app-enabled` (lms) then `global::lms-exam-token`. The token travels only in `x-lms-exam-token`; no operation takes a test, attempt or Student id.
- **`global::lms-exam-token`** claims the public limiter (`exam-token:<sha256>` 120/min and `exam-address:<ip>` 240/min), refuses duplicate or comma-joined headers with 400, resolves the token through the 08-04 `resolveExamToken` and sets a frozen `ctx.state.lmsExamAdmission`.
- **Exam admission seam** in `start-save.ts` and `submit-result.ts`: active only when an admission is passed; it refuses any other test, replaces class membership (MODULE) and the bearer assignment lookup (ENTRANCE) with `recheckExamAdmission`, which re-reads the locked assignment and token after every lock wait. The first start sets `usedAt` and the redeemed window in the start transaction through the single-use capability; submit expires the token in the submit transaction. The bearer path is unchanged (the existing attempt suites pass).
- **Release gate (P8-10):** session, start and save use the existing Student-safe projections; submit returns only `attemptStatus` and `submittedAt`. Every 403/404 from the domain becomes the uniform `404 Exam link unavailable.`
- **Contract:** additive only (3 paths, 4 operations, 2 schemas `LmsExamSessionResponse`, `LmsExamSubmitResponse`); no existing path or schema changed. The contract checker composes the exam surface only while the record is approved (`scripts/lms/exam-contract.mjs`). Both generated clients regenerated (CSRM's delta is additive). Served-operations inventory regenerated.

## Review decisions (orchestrator)

1. **Exam submit request narrowed to the record.** The draft reused `LmsSubmitOnlineTestAttemptRequest`, which accepts optional `answers`; the record's request is `{ data: {} }`. The exam submit now references the existing `LmsStartOnlineTestAttemptRequest` (exactly `{ data: {} }`) in the spec, the backend schema snapshot and the checker, so no new schema is needed. A Student saves answers with PUT before submitting.
2. **Shared policy touch, outside the record's path list:** `idambox-app-enabled.ts` returns the uniform exam 404 for the four exam paths when LMS is off (the record requires 404 there, where the policy otherwise answers 403/404 by request shape). CSRM and other LMS paths are unchanged; the CSRM authorization matrix passes unchanged.
3. **Release-gate assertion added:** the redemption test walks every session, start, save and submit response and fails on any `isCorrect`, `correct*`, `score`, `*Score`, `percentage`, `explanation`, `feedback`, `ai*` or `tutor*` key.
4. Matrix test imports moved above the new exam block (they were declared after it).

## Verification (host)

| Check | Result |
|---|---|
| `grading:build`, `refuse-maintenance-switches`, backend `tsc`, tests `tsc` | pass |
| Targeted selection on SQLite and PostgreSQL (disposable `iam_pg_gate`, `LMS_PG_GATE_REQUIRED=true`): exam redemption, exam token unit, exam links, LMS matrix, CSRM authorization matrix (unchanged), served operations, attempt start/submit/freeze, domain attempt integration and unit | 1013 tests: 1012 pass, 1 fail, 0 skipped (see open item) |
| Re-run after review decision 1 (fresh build): exam redemption, LMS matrix, exam links, both engines | 678/678, 0 skipped |
| `served-operations.integration` with `IDAMBOX_SEED_LMS=false` | 15/15 |
| `check-phase4-contract.test.mjs`; `check-phase4-contract.mjs --contract` | 98/98; contract verified |
| `pnpm --dir apps/lms api:check`; `pnpm --dir apps/csrm api:check` (after commit) | clean |
| `pnpm --dir apps/csrm typecheck`; `pnpm --dir apps/lms typecheck` | pass |

**Open item (environmental, not this change):** `served-operations` "IAM Function belongs only to the active IAM Application…" fails when the developer's git-ignored backend `.env` enables LMS seeding: `startAuthorizationHttpHarness` pins `IDAMBOX_SEED_CSRM`/`IDAMBOX_SEED_CORE` but not `IDAMBOX_SEED_LMS`, so dotenv fills it and LMS Functions appear. Passes 15/15 with the flag off. Fix candidate: clear `IDAMBOX_SEED_LMS` (and `_UAT`) to `"false"` in the harness on the WR-306 pattern.

**Not run:** full backend suite, CSRM E2E, LMS E2E, CSRM Phase 8 performance spec (scheduled for 08-11; this plan adds routes and a branch in the shared app-enabled policy, which the spec's measured paths pass through only on the enabled fast path). The web page is 08-06.
