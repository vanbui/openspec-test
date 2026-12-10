---
phase: 22-admin-role-and-configurable-lists
plan: 14
subsystem: backend
status: complete
tags: [strapi, manual-start, ai-data-policy, stage-history, provenance, authorization-matrix, contract, node-test]

requires:
  - phase: 22-13
    provides: "the Phase 22 contract delta, its before-image fixture and the served and human-only counts this plan raises"
  - phase: 21
    provides: "the stage history recorder and its thirteen causes"
  - phase: 13
    provides: "assertAssignedAnalyst and its refusal order (D-10)"
  - phase: 12
    provides: "the AI data policy and the assessment provenance parser"
provides:
  - "csrm/generation/manual-start.ts: manualStartAvailability, latestAiRunFor, manualQuestionnaireTitle, assertManualStartAvailable, assertManualStartAssignee, ManualStartRefusal"
  - "csrm/generation/manual-start-reasons.ts (leaf): MANUAL_START_REASONS, isManualStartReason, MANUAL_START_UNAVAILABLE_BECAUSE"
  - "POST /v1/assessment_requests/{requestId}/start_questionnaire_without_ai and POST /v1/questionnaires/{questionnaireId}/start_assessment_without_ai, human Security Analyst only"
  - "function.generation.manual_start_api with .api.01 and .api.02, granted to role.security_analyst"
  - "the started-without-ai governance kind (internal, never served) and the provenance v2 manual member"
  - "the fourteenth stage cause, manual-start; the recorder's request-row and one-row-per-sequence guard"
  - "generate assessment's and retry's 409s name QUESTIONNAIRE_NOT_SUBMITTED, REQUEST_NOT_ELIGIBLE, ASSESSMENT_STARTED or ASSESSMENT_DRAFT_IN_PROGRESS"
affects: [22-15, 22-24, 22-25]

actuals:
  tokens: 37100
  tasks: 4
  commits: 8

tech-stack:
  added: []
  patterns:
    - "A start without AI is offered only where generation is refused or unavailable, decided inside the locked transaction"
    - "Reason lists that parsers read live in leaf modules, so no AI module's import closure reaches a workflow"

key-files:
  created:
    - apps/backend/src/csrm/generation/manual-start.ts
    - apps/backend/src/csrm/generation/manual-start-reasons.ts
    - apps/backend/src/api/csrm-questionnaire/routes/manual-start.ts
    - apps/backend/src/api/csrm-questionnaire/controllers/manual-start.ts
    - apps/backend/tests/manual-start.integration.test.ts
  modified:
    - apps/backend/src/api/csrm-questionnaire/services/questionnaire-generation-workflow.ts
    - apps/backend/src/api/csrm-questionnaire/services/questionnaire-governance-log.ts
    - apps/backend/src/api/csrm-questionnaire/services/questionnaire-governance-workflow.ts
    - apps/backend/src/api/csrm-questionnaire/services/questionnaire-scope.ts
    - apps/backend/src/api/csrm-questionnaire/operations.ts
    - apps/backend/src/policies/csrm-authorization.ts
    - apps/backend/src/api/csrm-assessment/services/assessment-workflow.ts
    - apps/backend/src/api/csrm-assessment/services/assessment-draft-registry.ts
    - apps/backend/src/api/csrm-assessment/services/ai-provenance.ts
    - apps/backend/src/api/csrm-assessment/services/ai-proposal-decisions.ts
    - apps/backend/src/api/csrm-assessment/controllers/csrm-assessment.ts
    - apps/backend/src/api/csrm-analyst-insight/services/ai-assistance-repository.ts
    - apps/backend/src/csrm/stage-history/stage-causes.ts
    - apps/backend/src/csrm/stage-history/stage-recorder.ts
    - docs/references/specification.json
    - docs/references/idambox-csrm-role-function-api-catalogue.json
    - apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json
    - docs/references/served-operations.json
    - apps/csrm/src/lib/api/generated/schema.d.ts

key-decisions:
  - "The matrix rows expect the analyst's 409 MANUAL_START_NOT_AVAILABLE (seeAlso), not a 201, because the shared fixtures allow generation (pending the pilot)"
  - "The manual-start reason list moved to a leaf module after the D-21 closure guard failed (pending the pilot)"
  - "Task 3 needed no GREEN: Tasks 1 and 2 already enforced the assignee rule, so no fix commit was made (pending the pilot)"

requirements-completed: [ADMIN-07]

duration: 160min
completed: 2026-12-07
---

# Phase 22 Plan 14: Starting work without AI Summary

**The request's assigned analyst can now start a questionnaire or an assessment draft by hand, but only where generation is refused or unavailable.** That covers three cases: the AI data policy refuses, the context is too large, or the latest run failed or was interrupted.
- Every other caller and every other moment is refused with a named reason, and a refusal writes nothing.
- Each start records who started the record, when, and why. The draft start is the fourteenth stage cause.
- Generate assessment's and retry's 409s now name their reason.

## Performance

- **Duration:** about 160 minutes. Most of it was five background verify runs of about 14 minutes each.
- **Started:** 2026-12-06, about 13:00Z (first commit 2026-12-06T13:48:31Z)
- **Completed:** 2026-12-07
- **Tasks:** 4 of 4
- **Files:** 38 changed since 22-13 (5 created source and test files, 33 modified)

## Accomplishments

- **`manualStartAvailability`** decides in order:
  1. `record-exists`;
  2. `job-running`, from the registry or a running latest run;
  3. available, with the first reason that holds: the policy's code, `CONTEXT_TOO_LARGE`, then `GENERATION_FAILED` or `GENERATION_INTERRUPTED`;
  4. otherwise `generation-allowed`.

  Both workflows call it inside their locked transaction, after the assignee rule and generation's own eligibility.
- **The questionnaire start** writes an empty questionnaire titled "Security questionnaire for {requestNumber}". It carries the internal `started-without-ai` governance entry and does not change the request's stage. It returns 201 with the questionnaire summary.
- **The draft start** writes an empty draft assessment with provenance `{ schemaVersion: 2, start: { origin: "manual", by, at, reason } }`, moves the request to `risk-assessment-drafted`, and records the stage row `{drafting, manual-start}`. It returns 201 with `{ documentId, assessmentNumber, assessmentStatus: "draft" }`.
- **The provenance parser** reads the manual member. Every consumer treats a started draft as holding no AI proposals: release readiness, the Requestor's withheld fields, the AI assistance sample (`generatedDate` not null) and the proposal decisions.
- **Jane's reads** of a started record say `aiAssisted: false` and carry no generation facts.
- **Callers.** Only the assignee may start, in 13's order: OWN_REQUEST 403, REQUEST_UNASSIGNED 409, NOT_ASSIGNED_ANALYST 403. The Admin, Jane, the agent and the service identity get 403 on both starts.
- **The stage recorder** now refuses to record without the locked request row, and refuses when two rows exist at the latest sequence (LW-08).

## Task Commits

1. **Task 1 (tracer): the questionnaire start.** `024b1f8a9` (test, RED), `2254a31fb` (feat, GREEN).
2. **Task 2: the draft start, the availability conditions and the fourteenth cause.** `b9c251eea` (test, RED), `227aba6bb` (feat, GREEN), then `a54555e8f` (fix: the reason list moved to a leaf, see Deviations).
3. **Task 3: only the assignee may start.** `05d020727` (test). It passed at once, so there is no GREEN commit (decision 13).
4. **Task 4: the draft and retry refusals name their reason.** `74e6f2288` (test, RED: four failures, each on its reason assertion), `363210178` (feat, GREEN).

## Verification

Each verify is the plan's `<automated>` command, run byte for byte under bash on the committed tree, in the background. Every run started with the listener probe reporting nothing on 1337 or 3000. Logs are in the worker's `exec14/` scratch directory.

| Verify | Recorded exit | Web (vitest) | Targeted Strapi | Form 6b static guards |
| --- | --- | --- | --- | --- |
| Task 1 (`verify-t1.log`) | `EXIT=0` | 16 files, 721 passed | 500 passed, 0 failed | 2,080: 2,068 passed, 0 failed, 12 skipped |
| Task 2, first run (`verify-t2.log`) | `EXIT=1` | 22 files, 1,238 passed | 599 passed, 0 failed | 2,081: 2,068 passed, **1 failed** (D-21 closure), 12 skipped |
| Task 2, after `a54555e8f` (`verify-t2b.log`) | `EXIT=0` | 22 files, 1,238 passed | 599 passed, 0 failed | 2,081: 2,069 passed, 0 failed, 12 skipped |
| Task 3 (`verify-t3.log`) | `EXIT=0` | n/a | 343 passed, 0 failed | 2,081: 2,069 passed, 0 failed, 12 skipped |
| Task 4 (`verify-t4.log`) | `EXIT=0` | 22 files, 1,238 passed | 214 passed, 0 failed | 2,082: 2,070 passed, 0 failed, 12 skipped |

- **Counts.** Non-SCIM served is 223 (the base's 197 + 26). lms settings stay at 133. The human-only literal is 68, with the history line `  // 22-14 to 68 (the two starts without AI).` beneath 22-04's line. `USER_BEARER_OPERATION_COUNT` stays at 129.
- **Contract.** `api:check` is clean and the two catalogue copies are identical (`cmp`). Form 17's `lms-fixed-inputs` and `e2e-helpers` groups passed before Task 4's GREEN commit and again inside its verify.

## Deviations from Plan

**1. [Rule 1 - Bug] The AI import closure reached the contest modules (`a54555e8f`).**
- **Found during:** Task 2's verify. `contest-rules.unit`'s D-21 guard failed (TS-02).
- **Cause:** `ai-provenance.ts` imported `isManualStartReason` from `manual-start.ts`. That module's dynamic imports reach `assessment-workflow.ts` and the contest modules.
- **Fix:** the reason list moved to a new leaf, `csrm/generation/manual-start-reasons.ts`, which `manual-start.ts` re-exports. `ai-provenance.ts` and `questionnaire-governance-log.ts` now import the leaf. The new file is outside the plan's file list.

**2. [Rule 1 - Bug] An empty questionnaire could not take its first question.** `POST /questions` returned 500, because `parseQuestionnaireDefinition` requires at least one question. `definitionOrEmpty` in `questionnaire-governance-workflow.ts` (outside the plan's files) now reads an empty list as `[]`. Releasing a questionnaire that is still empty reads QUESTIONNAIRE_HAS_NO_QUESTIONS. (Task 1)

**3. [Rule 3 - Blocking] Existing pins that the new contract moved:**
- 22-04's `PHASE22_REGRANT_ANALYST_ROLE` pin is widened. The analyst now holds the imaged Functions plus the Phase 22 Functions granted to it, which are asserted to be exactly `function.generation.manual_start_api`. (Task 1)
- The Phase 4 parity test's 409 branch reads the two inline draft 409s, and requires each to name all of its reasons. (Task 4)
- Each before-image carries its `after` key (`404`), and `PHASE22_CONTRACT_IMAGES` lists both. (Task 4)

**4. [Rule 1 - Bug] Six cascading failures in the assessment workflow suite.** Its detail key list had lacked `executiveApproverRatings` since 22-26 (`469619d02`). The key was added with a 22-26 comment. (Task 2)

**5. Files outside the plan's list:**
- `questionnaire-scope.ts` (the internal-kind filter);
- `stage-recorder.ts` (the LW-08 guard the brief names);
- the stage and provenance test files.

**6. Task 3's RED did not fail.** A mutation check made `assertManualStartAssignee` return early, and two of the 14 tests then failed. That proves the tests catch a broken rule; the source was restored with `git checkout`.

## Executor decisions pending the pilot's confirmation

1. The questionnaire's CONTEXT_TOO_LARGE is read from the registry's latest job failure, because no run exists for it. The draft reads it the same way, through `latestFailureCode`, as well as from a failed run.
2. The internal-kind filter also covers `summariseGovernanceLog` and `questionnaire-scope`'s `projectableGovernanceEvents`.
3. The 201 bodies:
   - the questionnaire start returns the existing `GeneratedQuestionnaireSummary`, with `generatedDate` and `generatedBy` null;
   - the draft start returns the new `ManualAssessmentStartResponse`, `{ documentId, assessmentNumber, assessmentStatus: "draft" }`.
4. `projectAssessmentAiProvenance` returns null for the manual envelope, and `ai-proposal-decisions` refuses a decision on it, through `aiDraftedAssessmentProvenance`.
5. The policy's denial sentences:
   - service identities: "CSRM starting work without AI is refused to automation identities.";
   - other callers: "CSRM starting work without AI requires a human Security Analyst."
6. `manual-start.ts` reads the workflows' registries and the assignee rule through dynamic imports, to avoid import cycles.
7. The matrix rows expect the analyst's 409 (`seeAlso` the Task 1 and 2 tests), not a 201, because the shared matrix fixtures allow generation.
8. The recorder's one-row-per-sequence check runs only when a latest row exists.
9. The draft start reads the analyst's submission notification, as the AI draft's persist does (act `persist-assessment-draft`).
10. An empty questionnaire accepts its first question; releasing it while empty reads QUESTIONNAIRE_HAS_NO_QUESTIONS.
11. The REGRANT pin is widened as described in deviation 3.
12. The `executiveApproverRatings` key-list fix (deviation 4).
13. Task 3 has no `fix(22-14): keep the manual start the assignee's alone` commit, because nothing needed fixing. Task 3 also added an OWN_REQUEST case to the draft start's test.
14. Retry's reasons:
    - a completed job gives ASSESSMENT_STARTED;
    - a queued or running job, or a failed one while its questionnaire has a job in flight, gives ASSESSMENT_DRAFT_IN_PROGRESS.

    The failed-and-in-flight branch cannot be reached through the registry's API (one job per questionnaire), so only the code covers it.
15. Only the retry controller changed. The generate handler in `csrm-questionnaire.ts` was read-only in the plan, so it still passes `reason` for workflow errors only. The registry's enqueue errors carry no reason.
16. Generate assessment on a request already at `risk-assessment-drafted` (for example, after a draft start) still returns 202, and its job completes with the existing assessment. This is the pre-existing idempotent path; only an assessment past its draft stage is 409 ASSESSMENT_STARTED.
17. The 409 descriptions also list the policy reasons that each operation already serves, and generate assessment's also lists AI_PROPOSALS_OPEN.

## Hand-off to 22-24 (refusal copy, RC-Y2-W1)

`apps/csrm/src/lib/api/refusal-copy.ts`'s `assessmentDraft` family already words QUESTIONNAIRE_NOT_SUBMITTED and ASSESSMENT_STARTED.
- REQUEST_NOT_ELIGIBLE and ASSESSMENT_DRAFT_IN_PROGRESS still fall back to its generic sentence.
- Its comment "Strapi serves no reason for these refusals today" is now stale.

22-UI-SPEC pilot amendment 4's table (ruling 28) words all four reasons; 22-24 owns the file and renders them. Nothing under `apps/csrm` changed here apart from `generated/schema.d.ts`.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register: the two new endpoints are T-22-36 to T-22-38a's surface.

## Self-Check: PASSED

- The five created files exist: `manual-start.ts`, `manual-start-reasons.ts`, the route, the controller and `manual-start.integration.test.ts`.
- Commits `024b1f8a9`, `2254a31fb`, `b9c251eea`, `227aba6bb`, `a54555e8f`, `05d020727`, `74e6f2288` and `363210178` are in `git log`.
