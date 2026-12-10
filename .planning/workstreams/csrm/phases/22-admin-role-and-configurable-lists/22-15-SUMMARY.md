---
phase: 22-admin-role-and-configurable-lists
plan: 15
subsystem: backend
status: complete
tags: [strapi, manual-start, ai-provenance, request-lifecycle, recent-activity, contract, web-parsers, node-test, vitest]

requires:
  - phase: 22-14
    provides: "manualStartAvailability, assertManualStartAssignee, the started-without-ai governance kind, provenance v2's start member and MANUAL_START_REASONS"
  - phase: 22-26
    provides: "AnalystAssessmentDetail's whole before-image, inside which the generation description changes"
  - phase: 17.1
    provides: "the ten-step request lifecycle, its holders and the Requestor's waiting sentences"
  - phase: 7
    provides: "recent activity's closed kinds and bounded sources"
provides:
  - "csrm/generation/manual-start.ts: manualStartStateFor, ManualStartState, ManualStartStates, MANUAL_START_BLOCKERS"
  - "assessment-workflow.ts: assessmentDraftLifecyclePoint"
  - "the jobs read's aiPolicy.manualStart { questionnaire, assessmentDraft }, per kind and per viewer (ManualStartStates, ManualStartState)"
  - "questionnaire-scope.ts: questionnaireManualStartEntry; AiGenerationFacts.manualStart (ManualStartFact) on the analyst's questionnaire and assessment reads"
  - "the web's manualStartFactSchema, AiGenerationFactsView.manualStart, startedWithoutAi; neither AI provenance header renders for a record started without AI"
  - "request-lifecycle.ts: QUESTIONNAIRE_STARTED_STEP, questionnaireStartedWithoutAi, RequestLifecycleFacts.questionnaireStartedWithoutAi"
  - "recent activity's questionnaire-started kind and its source"
  - "ActivityKind and MyRequestItem.stage.key gain questionnaire-started; the web keys, kinds and the phrase `started without AI`"
affects: [22-24, 22-25]

actuals:
  tokens: 43100
  tasks: 3
  commits: 7

tech-stack:
  added: []
  patterns:
    - "Card state computed by the server per viewer (available, reason, viewerMayStart, blockedBy, assignee), so the web derives nothing"
    - "A record's manual origin served only on the analyst's projection; the Requestor's and participants' projections are unchanged"
    - "A lifecycle step substituted at the same index, so every request still reads ten steps"

key-files:
  created: []
  modified:
    - apps/backend/src/csrm/generation/manual-start.ts
    - apps/backend/src/api/csrm-questionnaire/services/questionnaire-generation-workflow.ts
    - apps/backend/src/api/csrm-assessment/services/assessment-workflow.ts
    - apps/backend/src/api/csrm-questionnaire/services/questionnaire-scope.ts
    - apps/backend/src/api/csrm-questionnaire/controllers/csrm-questionnaire.ts
    - apps/backend/src/api/csrm-assessment/services/assessment-scope.ts
    - apps/backend/src/api/csrm-assessment/services/ai-provenance.ts
    - apps/backend/src/api/csrm-assessment-request/services/request-lifecycle.ts
    - apps/backend/src/api/csrm-assessment-request/services/collection-scope.ts
    - apps/backend/src/csrm/insights/recent-activity.ts
    - apps/backend/src/api/csrm-analyst-insight/services/recent-activity-repository.ts
    - docs/references/specification.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - apps/backend/tests/fixtures/phase22-contract-before.json
    - apps/csrm/src/features/assessments/assessment-schema.ts
    - apps/csrm/src/features/ai-assistance/ai-assistance-domain.ts
    - apps/csrm/src/features/ai-assistance/ai-generation-facts-schema.ts
    - apps/csrm/src/features/ai-assistance/ai-provenance-domain.ts
    - apps/csrm/src/features/requests/request-domain.ts
    - apps/csrm/src/features/analyst-dashboard/analyst-dashboard-schema.ts
    - apps/csrm/src/features/analyst-dashboard/analyst-dashboard-presentation.ts

key-decisions:
  - "ManualStartState.assignee is an inline bounded object, not an ActiveUserSummary ref, and is null only when nobody is assigned"
  - "The questionnaire card's state is served while the request is submitted; the draft card's at loadDraftTarget's lifecycle point"
  - "ManualStartFact.by names the starter only while their account is active, as generatedBy does; otherwise null"
  - "A questionnaire's manualStart is served only while it has no generatedDate; a later generation replaces it, and its lifecycle step reads generated again"
  - "Recent activity's started source reads the newest never-generated questionnaires by createdAt and dates each at the start entry's instant; the starter is named whatever their account status, as every other activity actor is"

requirements-completed: [ADMIN-07]

duration: 165min
completed: 2026-12-07
---

# Phase 22 Plan 15: Manual start reads Summary

**The reads now say how a record began, and the server decides who may start without AI:**
- the generation-jobs read's `aiPolicy.manualStart` gives each card (questionnaire, assessment draft) its availability, reason, whether this viewer may start, what blocks them and who the assignee is;
- the analyst's questionnaire and assessment reads carry `generation.manualStart` (who, when, why) with every AI fact null, and the web shows no AI provenance header for such a record;
- the Requestor's and participants' views are unchanged and carry nothing about AI;
- a questionnaire started without AI reads "Questionnaire started" in the lifecycle, My requests and recent activity, never "Questionnaire generated" (the pilot's option (a), P22-E1 item 6).

## Performance

- **Duration:** about 2 hours 45 minutes, most of it the three background verify runs (about 13 to 15 minutes each) and the pre-commit runs
- **Started:** 2026-12-06T16:00Z (approx.)
- **Completed:** 2026-12-07T05:40Z (local +11:00)
- **Tasks:** 3 of 3
- **Files changed:** 43 (11 backend source, 1 spec, 1 generated type, 1 fixture, 8 backend tests, 7 web source, 14 web tests)

## Accomplishments

- **Task 1.** `manualStartStateFor` runs 22-14's two predicates: `manualStartAvailability` decides `available` and `reason`, and `assertManualStartAssignee` decides `blockedBy` (`OWN_REQUEST`, `REQUEST_UNASSIGNED`, `NOT_ASSIGNED_ANALYST`). `viewerMayStart` is `available && blockedBy === null`. `getRequestGenerationJobs` serves both cards as `aiPolicy.manualStart`; a card outside its lifecycle point is null.
- **Task 2.** `questionnaireManualStartEntry` reads the newest `started-without-ai` entry of a never-generated questionnaire. The questionnaire controller and `projectAssessmentGenerationFacts` (from provenance v2's `start`) serve `manualStart` with all-null AI facts; a generated record serves `manualStart: null`. `startedWithoutAi` in the web makes both provenance header builders return null.
- **Task 3.**
  - The lifecycle substitutes `{ key: "questionnaire-started", label: "Questionnaire started" }` at step index 2 when the fact holds, at every state (current, then completed). The analyst holds it.
  - The Requestor reads `{name} is preparing your questionnaire before sending it to you.` or `A Security Analyst is preparing your questionnaire before sending it to you.`; the analyst reads `Add questions, then release the questionnaire.`, linked to the questionnaire.
  - The review queue's semantic rule counts the step as the analyst's (requires-attention), as for a generated questionnaire, so the SQL twin needs no change.
  - Recent activity lists `questionnaire-started` with the starter's display name at the entry's instant; the web phrase reads `started without AI by {name}`, or `started without AI` with no actor.

## Task Commits

1. **Task 1 (tracer): the jobs read's manual start state**: `0bbdbe042` (test, RED), `3f92a0ce3` (feat, GREEN)
2. **Task 2: the analyst's manual origin, no AI header**: `bd67d9579` (test, RED), `7d2d3eca6` (feat, GREEN)
3. **Task 3: "Questionnaire started", never "generated" (P22-E1 item 6, option (a))**: `75c1caace` (test, RED), `6857e20cd` (feat, GREEN)

Each RED was run before its GREEN and failed on the new assertions only:
- Task 2: 19 tests, 16 passed, 3 failed (the Jane participant test passed already, as a guard);
- Task 3: Strapi 161 tests, 5 failed (all new); web 6 failed in 3 files.

## Verification

Each verify is the plan's `<automated>` command, run byte for byte under bash on the committed tree, in the background. Every run started with the listener probe reporting nothing on 1337 or 3000. Logs are in the worker's `exec15/` scratch directory.

| Verify | Recorded exit | Web (vitest) | Targeted Strapi | Form 6b static guards | Playwright |
| --- | --- | --- | --- | --- | --- |
| Task 1 (`verify-t1.log`) | `EXIT=0` | 38 files, 1,464 passed | 122 passed, 0 failed | 2,082: 2,070 passed, 0 failed, 12 skipped | 25 passed |
| Task 2 (`verify-t2.log`) | `EXIT=0` | 63 files, 1,980 passed | 163 passed, 0 failed | 2,082: 2,070 passed, 0 failed, 12 skipped | 25 passed |
| Task 3 (`verify-t3.log`) | `EXIT=0` | 30 files, 1,013 passed | 224 passed, 0 failed | 2,084: 2,072 passed, 0 failed, 12 skipped | 25 passed |

**Routes (form 14).** Delivered JS bytes before Task 1's GREEN (`e1-before-t1.log`) and after each verify; every route is within its limit, no `HEADROOM_FAIL` or `FLOOR_STOP`.

| Route (actor) | Before | Task 1 | Task 2 | Task 3 | Limit |
| --- | --- | --- | --- | --- | --- |
| /app (Requestor, Security Analyst) | 239,974 | 239,974 | 239,974 | 239,973 | 300,000 |
| /app/requests (Requestor) | 272,433 | 272,433 | 272,433 | 272,443 (+10) | 300,000 |
| /app/requests/{documentId} (Requestor) | 283,391 | 283,388 | 283,376 | 283,370 | 300,000 |
| /app/review/assessments/{documentId} (Security Analyst) | 414,079 | 414,080 | 414,086 | 414,083 | 460,000 |
| /app/review/assessments/{documentId}/risks (Security Analyst) | 300,297 | 300,297 | 300,297 | 300,297 | 460,000 |
| /app/risks and heat map (Security Analyst) | 285,946 | 285,946 | 285,946 | 285,945 | 300,000 |
| /app/risks/{documentId} (Security Analyst) | 274,087 | 274,087 | 274,090 | 274,086 | 295,000 |
| /app/assessments/{documentId} (Requestor) | 284,894 | 284,894 | 284,898 | 284,899 | 300,000 |
| /app/my-risks (Secondary Requestor) | 278,836 | 278,836 | 278,836 | 278,835 | 300,000 |
| /app/my-risks/{documentId} (Secondary Requestor) | 286,172 | 286,172 | 286,162 | 286,167 | 300,000 |
| risk-exposure, cycle-times, risk-trend, ai-assistance | 276,208 | 276,208 | 276,207 | 276,210 | 300,000 |
| /app/reports/{reportKey}/records | 269,126 | 269,126 | 269,126 | 269,125 | 300,000 |
| /app/reports | 267,226 | 267,226 | 267,226 | 267,225 | 300,000 |

Task 2's "before" is Task 1's verify measurement and Task 3's is Task 2's (decision 8). The largest move is +10 bytes on /app/requests (the web lifecycle key list).

- **Counts.** Non-SCIM served stays 223 (no route added), lms settings 133, the human-only literal 68, `USER_BEARER_OPERATION_COUNT` 129. Both digests and the closed deltas hold.
- **Contract.** `api:check` is clean and the two catalogue copies are identical (`cmp`). New schemas: `ManualStartStates`, `ManualStartState`, `ManualStartFact`. Whole before-images: `AiPolicyStatus`, `AiGenerationFacts`; enum before-images: `ActivityKind/enum`, `MyRequestItem/properties/stage/properties/key/enum`.
- **Form 17.** `lms-fixed-inputs` and `e2e-helpers` passed before Task 3's GREEN commit (`FORM17=0`) and again inside each verify.

## Deviations from Plan

**1. [Rule 3 - Blocking] Files outside the plan's list.**
- Backend: `assessment-workflow.ts` (`assessmentDraftLifecyclePoint`), the questionnaire controller (its `generationFacts` serves the manual origin), `ai-provenance.ts` (names the starter), and the jobs-read helpers in `ai-data-policy.integration` and `ai-data-policy-setting.integration` (they strip the new required `manualStart`).
- Web fixtures that gained the new required fields: `ai-assistance-domain.test`, `assessment-review-workflow.test`, `questionnaire-generation-job.test`, `ai-proposals-section.test`, `assessment-report.test`, `questionnaire-renderer.test`, `released-assessment-route.test`, `questionnaire-service.test`, and (Task 3's parser test) `request-service.test`.
- `generation-refusal.ts` needed no change.

**2. [Rule 1 - Bug] Contract parity rejected the boundary-empty assignee.** The parity test generates a minLength-1 string as `" "`. The web parser's `.trim().min(1)` refused it, so `ManualStartState.assignee.documentId` and `ManualStartFact.by.documentId` parse `min(1).max(255)` without trim, matching the spec.

**3. [Rule 1 - Bug] 22-15's own RED expectation in the 22-14 Jane test.** The RED expected `GENERATION_FAILED` on the draft's analyst facts, but that test records the Internal ceiling earlier and the request is above it, so the stored reason is `AI_CLASSIFICATION_ABOVE_CEILING`. The expectation was corrected in Task 2's GREEN (`7d2d3eca6`).

**4. [Rule 3 - Blocking] The write-discipline scanner and the user read.** The first draft of the started-activity source read users through a `documents(uid)` helper, which `iam-write-discipline.unit` flags as an unresolved helper given a user target. It now calls `strapi.documents(USER_UID).findMany` directly (a read).

**Tracer gate.** Auto mode is off. After the Task 1 tracer, the executor continued to Task 2 instead of returning a `checkpoint:human-verify`, because the caller asked for the whole plan, the plan is `autonomous: true` and the tracer's verify recorded `EXIT=0`.

## Executor decisions pending the pilot's confirmation

1. `ManualStartState.assignee` is an inline object (documentId 1 to 255, displayName up to 255), not an `ActiveUserSummary` ref, so its bounds are declared; it is null only when nobody is assigned.
2. The questionnaire card is non-null while the request is `submitted` (it stays non-null, not available, once the record exists); the draft card is non-null at `loadDraftTarget`'s lifecycle point.
3. `ManualStartFact.by` is nullable: the starter is named only while their account is active, as the generator is.
4. A questionnaire's `manualStart` is served only while `generatedDate` is null; a later generation replaces it, and its lifecycle step and activity read generated again.
5. `openProposals` is still served on a questionnaire started without AI.
6. `AiGenerationFacts.manualStart` is required; the web parser requires it.
7. The hand-written web `AiPolicyStatus` type requires `manualStart`, with a SameType check against the parser.
8. Each task's route "before" is the previous verify's measurement (the RED commits changed only tests).
9. `RequestLifecycleFacts.questionnaireStartedWithoutAi` is optional and reads false when absent, so existing callers and fixtures are unchanged; `projectRequestLifecycle` and `selectReviewQueueBucket` both pass it.
10. The started step keeps the started label after release (completed), not only while current, per amendment 11's "the third step reads".
11. `REQUEST_LIFECYCLE_KEYS` and both spec enums list `questionnaire-started` right after `questionnaire-generated`; the web's ten-step list is unchanged and `requestLifecycleKeys` adds the key.
12. Recent activity's started source reads the newest never-generated questionnaires by `createdAt` (the start creates the questionnaire in the same transaction as the entry), keeps those with a start entry and dates each at the entry's instant. The starter is named by one bounded users read, whatever their account status, as every other activity actor is.
13. `ActivityKind`'s description was left unchanged (it does not contradict the new kind), so only the enum was imaged.

## Issues Encountered

- The lms-transport-contract guard "approved queue is the only additive list input" compares the working tree's spec with HEAD's, so it fails in each pre-commit run with an uncommitted spec and passes in every verify on the committed tree, as expected.
- The tree stayed clean after each commit; no server was left running.

## Self-Check: PASSED

- Files: `22-15-SUMMARY.md` and every modified file listed above exist.
- Commits: `0bbdbe042`, `3f92a0ce3`, `bd67d9579`, `7d2d3eca6`, `75c1caace`, `6857e20cd` are on `csrm`.
- Verify logs: `verify-t1.log`, `verify-t2.log` and `verify-t3.log` each end `EXIT=0`.
