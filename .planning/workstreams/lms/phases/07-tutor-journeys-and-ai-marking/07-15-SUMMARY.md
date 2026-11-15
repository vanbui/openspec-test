---
phase: 07-tutor-journeys-and-ai-marking
plan: "15"
workstream: lms
status: complete
requirements: [TUT-03]
tasks_completed: 3
---

# Plan 07-15 execution summary

The explicit Tutor request `POST /v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs` now serves the approved contract (`docs/contract-gaps/lms-writing-feedback-request.md`): under one coordinated transaction it either reconciles the current intent (200) or mints one new private intent, enqueues it through the registered writing handler and links it with the single-use request-link capability (202). The boot-started worker (07-14) completes it into private drafts. TUT-03's backend path is complete; the Tutor UI is 07-16.

## Delivered

- **Contract (Task 1):** `specification.json`, `LMS_SCHEMAS` and `LMS_INPUTS` carry exactly the approved delta: the strict empty-or-`retryOfJobId` request (`oneOf`), the four-field success envelope with the five actual statuses, 200 and 202 responses, an added 409, the new projection and description, and the latest `completedAt` widened to `["string","null"]` (the record's proposed compatibility correction, approved with the record; the plan's "latest status schema unchanged" wording is reconciled here: only that one property widens, nothing narrows). Both generated clients were regenerated with their own scripts. The schema validator's `properties` type admits `undefined` for union-inferred `oneOf` literals (no behaviour change).
- **Phase 4 checker:** `scripts/lms/check-phase4-contract.mjs` composes this one approved delta, as it does for the queue and test-detail records: active only when all four surfaces agree, the record carries one attributable approval line and its exact retry/status/completedAt contract. It reports the composed schemas so compatibility readers (`contract-catalogue.integration`) need no copy. New negative proofs: unapproved, missing, drifted, partial, widened input, widened status, altered latest, projection and missing 409.
- **`feedback-intent.ts` (Task 2):** readiness first (the composed registry's writing handler is registered and eligible, the frozen configuration is valid, the runner configuration parses), else 503 before any database work. Then, in one transaction: coordinated context locks (`lockWritingFeedbackContext`), owner-first 403, release tuple or non-SUBMITTED 409, complete prerequisites (else 503), canonical input digest, the linked job locked after the submission. The record's table is implemented exactly: empty → new 202; empty with active or completed current intent → 200 if the input and config identity still match, else 409; empty with terminal → 409; `retryOfJobId` equal to the successor's private `retriedFromJobId` → 200 (also once terminal); equal to the linked cancelled/dead-letter job → new 202 with `retriedFromJobId`; anything else 409. The retry id is classified only against this submission's own link. A new job's framework `createdAt`/`updatedAt` are initialised to database time in the same transaction and the summary is re-read. Any other fault rolls back and answers a safe 503.
- **`feedback-jobs.ts`:** the request path calls the intent service and sets 202/200 through the typed `AcademicContext.status` seam (record's path reconciliation; `academic.ts` gains the optional field, the controller is unchanged). The latest read now normalises both engines' timestamps to UTC strings.
- **`feedback-handler.ts`:** exports `readWritingFeedbackConfig`, the same frozen configuration source the handler uses.

## Deviations and decisions

- **Paths:** `apps/backend/src/lms/http/academic.ts` (status seam, named by the record), `feedback-handler.ts` (config reader), `scripts/lms/check-phase4-contract.mjs` and its test (the 07-08 precedent), `tests/contract-catalogue.integration.test.ts` and `tests/helpers/lms-endpoint-runtime.ts` (recognise the approved schemas). `feedback-payload.ts` needed no change: 07-13 already defined `retriedFromJobId`. The tutor endpoint test kept its 503 expectations: its fixture homework has no writing type or settings, so 503 there is the correct missing-prerequisite answer, not the obsolete intentional one; activation evidence is the new request test.
- The integration branches of the intent table are proven through the real route in `lms-writing-feedback-request.integration.test.ts`, so the separate intent integration file the plan names was not added; `lms-writing-feedback-intent.unit.test.ts` covers timestamp normalisation and readiness refusal before database work.
- Both clients regenerated: CSRM's `api:check` compares its generated file with the specification, so the shared contract change has to be reflected there to stay clean (07-08 precedent); it only adds LMS types.

## Validation (targeted)

Host macOS, 2026-11-14; all four records approved. PostgreSQL 16 via `iam_pg_gate`, `LMS_PG_GATE_REQUIRED=true`.

| Selection | Result |
| --- | --- |
| `scripts/lms/check-phase4-contract.test.mjs`; checker `--complete` | 97/97; contract verified, 0 pending |
| `lms-writing-feedback-request.integration` (SQLite and PostgreSQL): 202 then 200 with one job; framework timestamps; worker completion and Student non-disclosure; terminal 409, explicit retry 202 with `retriedFromJobId`, replay 200 including after the successor is terminal; changed input 409; three concurrent requests → one 202 and two 200s, one job; injected failure before and after the link → 503 and zero orphan state; every denial and malformed body with zero effects; unusable configuration → 503, no job | 20/20 (both engines) after one test fix (drain the FIFO runner) |
| `lms-writing-feedback-intent.unit` | 2/2 |
| `lms-endpoints-writing-tutor.integration` | 14/14 |
| LMS `api:check`; CSRM `api:check` | clean; clean after commit (it diffs the generated file against `HEAD`) |
| CSRM `typecheck`; CSRM transport units | pass; 98/98 |
| LMS `typecheck` and `lint` | pass |
| Phase union (07-14 reached set plus 07-15), 75 files, both engines | 2667 tests: 2662 passed, 5 failed, 0 skipped, 2 h 11 min; triage below; after fixes the two affected files 55/55 |

**Phase union.** The 67-file 07-14 reached set (every test booting with LMS enabled, IAM, platform job and index-importing tests) plus the 07-15 additions (request integration, intent unit, release projection, writing feedback units, Student writing endpoints): 75 files on SQLite and PostgreSQL, against the 07-15 source tree. This run is also 07-14's reached-selection evidence. The five failures:

- `contract-catalogue.integration` (1): the compatibility reader compared the spec's LMS schemas with the raw Phase 4 ledger. Fixed through the checker's composed schemas; re-run passes.
- `lms-domain-model.unit` "practice retry storage … on PostgreSQL" (1): the test compared a raw `count(*)` with a number, and PostgreSQL returns a string. A pre-existing defect in the test that appears only on PostgreSQL (this file had not run against the gate before). Fixed in the test with `Number(...)`; re-run passes on both engines.
- `lms-endpoints-enrolment.integration` rate-limit subtests (2, plus their parent): **pre-existing, not fixed here, recorded as an open item.** The file pins no engine, so with the gate configured it boots PostgreSQL; the bucket `expiresAt` read back is shifted by the host time zone (AEDT) and no longer equals the expected UTC instant. Enrolment code is unchanged since 04-15 and the file passes 29/29 on SQLite. It may be a real defect for PostgreSQL hosts not running in UTC; owner: whichever plan next touches the enrolment rate limit.

Not run in full: the backend suite, CSRM unit and E2E suites, LMS suites. CSRM AI E2E and Phase 8 performance are not selected: no shared runner, provider or measured path changed in 07-15.
