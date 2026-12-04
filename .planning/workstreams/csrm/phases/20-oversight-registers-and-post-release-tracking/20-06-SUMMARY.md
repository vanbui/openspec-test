---
phase: 20-oversight-registers-and-post-release-tracking
plan: 06
subsystem: backend treatment acts, contract chain, reasons, web refusal copy
tags: [treatment-acts, D-08, D-10, D-11, D-12, D-13, D-19, D-21, contract-delta, form-7, form-8]
status: complete
requires:
  - 20-02 risk-people.ts (decideRiskAct), treatment-facts.ts
  - 20-03 recordRiskHistory's post-release kinds and PHASE20_CONTRACT_DELTA
  - 20-05 withReleasedRiskMutation, loadRiskPeople, seedReleasedTrackedAssessment
provides:
  - "treatment-acts.ts: takeTreatmentAct with setTreatmentProgress, addProgressNote, completeTreatment, reopenTreatment, changeTreatment, parseTreatmentActBody, projectTreatmentTracking, TreatmentActError, COMPLETION_UNDO_SECONDS"
  - "routes/risk-tracking.ts and controllers/risk-tracking.ts; CSRM_RISK_TRACKING_OPERATIONS"
  - "the 17 Phase 20 reasons in both lists and both conflict schemas; treatment-refusal-copy.ts (family Y)"
  - "function.risk_register.treatment_api (.api.01 to .api.05) and design note 19; five specification paths and ten components; lms's served count 176"
affects: [20-07, 20-08, 20-09, 20-10, 20-16, 20-17, 20-23]
key-files:
  created:
    - apps/backend/src/csrm/treatment/treatment-acts.ts
    - apps/backend/src/api/csrm-risk/routes/risk-tracking.ts
    - apps/backend/src/api/csrm-risk/controllers/risk-tracking.ts
    - apps/backend/tests/treatment-acts.integration.test.ts
    - apps/csrm/src/lib/api/treatment-refusal-copy.ts
    - apps/csrm/src/lib/api/treatment-refusal-copy.test.ts
  modified:
    - apps/backend/src/api/csrm-risk/operations.ts
    - apps/backend/src/policies/csrm-authorization.ts
    - apps/backend/src/csrm/conflict-reasons.ts
    - apps/backend/src/csrm/treatment/release-baseline.ts
    - apps/csrm/src/lib/api/conflict-reasons.ts
    - apps/csrm/src/features/risk-curation/risk-curation-schema.ts
    - docs/references/specification.json
    - docs/references/served-operations.json
    - docs/references/idambox-csrm-role-function-api-catalogue.json
    - apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - apps/backend/tests/conflict-reasons.unit.test.ts
    - apps/csrm/src/lib/api/conflict-reasons.test.ts
    - apps/backend/tests/fixtures/authorization-matrix.ts
    - apps/backend/tests/authorization-matrix.integration.test.ts
    - apps/backend/tests/lms-transport-identity.unit.test.ts
metrics:
  duration: 190min
  completed: 2026-11-29
actuals:
  tasks: 3
  commits: 3
---

# 20-06 Summary: the treatment acts

## What now exists

- **Five acts on a released risk,** each through `takeTreatmentAct`:
  - `PUT …/treatment/progress` sets Not Started or In Progress.
  - `POST …/treatment/notes` adds a note (201, a `progress-noted` row with its text in `reason`).
  - `POST …/treatment/completion` completes on an evidence statement. It records `treatmentCompletedAt`, `treatmentCompletedBy` and `treatmentEvidence`, and sets progress Complete.
  - `POST …/treatment/reopening` does two things:
    - the completer's Undo, within 120 s and with no reason, restores the progress the completion replaced;
    - otherwise a reopening with a reason returns to In Progress.

    Both clear the completion facts, which the history keeps.
  - `PATCH …/treatment` changes the resolve date, plan or treatment owner, with a reason.

  Each act decides its refusal with `decideRiskAct` before any lock, in the order 404, 403, 400, 409. It writes through `withReleasedRiskMutation`, deciding again on the facts under the risk's lock, so a change in between refuses with `TREATMENT_CHANGED` and `current`. It records its history row with its kind, actor, part, and old and new values. It re-derives the stored status, and writes it with a `status-derived` row when it changes. That row carries `treatmentStatus` and a `governingDate` field (P20-E1 F3). Writes are limited to `RELEASE_TRACKED_RISK_FIELDS`.
- **The contract chain:**
  - five paths, tagged `risk-tracking`, each `idambox-keycloak`-secured;
  - the components `TreatmentProgressRequest`, `ProgressNoteRequest`, `TreatmentCompletionRequest`, `TreatmentReopeningRequest`, `TreatmentChangeRequest`, `TreatmentTracking`, `TreatmentTrackingResponse`, `ProgressNote`, `ProgressNoteResponse` and `TreatmentConflictResponse`;
  - `RiskHistoryEvent.reason` raised to 2,000 characters, with the web parser (P20-E1 F1);
  - `function.risk_register.treatment_api` with `.api.01` to `.api.05`, granted to `role.requestor` and `role.security_analyst`, never the agent;
  - design note 19 (`Phase 20 (D-02): …`), the last note;
  - the five literals in `SERVICE_IDENTITY_REFUSED_OPERATIONS`, and in the matrix's mirror of that set;
  - the inventory regenerated.
- **`PHASE20_CONTRACT_DELTA`** holds the five paths, the ten schemas, the Function, its five APIs and both grants. `USER_BEARER_OPERATION_COUNT` stays 129 and both digests are unchanged. No new before-image was needed: `AssessmentWorkflowErrorResponse` and `QuestionnaireWorkflowErrorResponse` (whose enums gain the reasons) are restored whole by an earlier delta, and so is `RiskHistoryEvent` (`phase17-contract-before.json`).
- **The ten earlier-phase design-note pins** read through `withoutPhase20Catalogue`, innermost, with every value unchanged:
  - `PHASE17_1_CATALOGUE_REMOVAL_NOTES`;
  - `PHASE17_2_NOTE_17_IS_LAST`;
  - `PHASE17_2_CATALOGUE_REMOVAL_NOTES`;
  - `PHASE18_NOTE_18_IS_LAST`, in `phase18DeltaMissing` and in its test;
  - Phase 17's five design-note length pins.
- **lms's counts:** settings 133 (unchanged); non-SCIM served 171 → 176. For the pilot to carry to lms.
- **Reasons:** the 17 Phase 20 reasons close both lists, in the record's order. Each is described with its status in both conflict schemas, and both reason tests read the Phase 20 slice at the end.
- **Family Y:** `treatment-refusal-copy.ts` holds 20-UI-SPEC §15's Y1 to Y3, verbatim, with pilot amendment 3's `TREATMENT_ACT_NOT_PERMITTED`. Its fallback is the approved sentence family X repeats (`This change can’t be made in the assessment’s current state.`). Nothing on a measured route imports it yet.
- **The matrix:** five rows over the seven callers, on a new `tracking` fixture (a released Treat risk with Jane as treatment owner). Maya gets 404, the service identity 403, an unresolved identity 403 and no token 401. The treatment owner gets 403 on the change act. The allowed successes are cited from `treatment-acts.integration`.

## Commits

- `841b8ca1` feat(20-06): register the Phase 20 refusal reasons and family Y's copy
- `3ec27fcc` feat(20-06): serve the treatment acts on a released risk
- `e7d58b59` test(20-06): name the treatment acts outside the acceptance round's lock inventory

## Validation (targeted)

The change set runs from `1518e82e` to `3ec27fcc`. Every run was on the committed tree, with dev servers stopped.

- **Strapi, targeted (446 tests, 446 passed, 8.3 min):**
  - treatment-acts.integration (10 tests);
  - conflict-reasons.unit;
  - lms-transport-identity.unit and lms-transport-contract.unit;
  - authorization-policy.unit;
  - served-operations.integration;
  - contract-catalogue.integration;
  - authorization-matrix.integration;
  - release-baseline.unit and release-baseline.integration;
  - risk-curation.integration.
- **Strapi, form 6b's guard list:** 1,918 tests, 1,905 passed, 1 failed, 12 skipped, 34.9 min, at `3ec27fcc`. The failure was the acceptance round lock inventory's static test, which needs every served mutating handler named. The five `risk-tracking` handlers were added to `NOT_LOCKED_ROUTES` in `e7d58b59`. That file's rerun at `e7d58b59`: 16/16.
- **Guards moved:** `acceptance-rounds.integration`'s `NOT_LOCKED_ROUTES`, and `authorization-matrix.integration`'s refusal-set mirror and `rating_summary` row.
- **Web:** vitest on `src/features/risk-curation`, `src/lib/api` and `src/lib/performance`: 1,763 passed. The typecheck is clean and the style check reports 0 violations.
- **E-1, after GREEN, at `e7d58b59`:** the performance spec passed 16, and all 13 routes are within their limits:
  - the Risks route: 299,396 (it was 299,406 at 20-05);
  - `/app/risks/{id}`: 270,658;
  - requests: 283,053;
  - `/app`: 234,360;
  - the editor: 412,773;
  - import: 259,373;
  - the participant detail: 283,657, and its history 241,480;
  - `/app/risks`: 296,548;
  - risk-exposure: 272,518;
  - controls: 264,851;
  - notifications: 245,388.

  E-1 was not taken before GREEN as well. The before figures are 20-05's.
- **Form 17:** `FORM17_OK`.
- **Not run in full:** the Strapi suite, the web suite and Playwright.

## Deviations

1. **Two commits, not three tasks' RED and GREEN pairs.** The reasons and copy landed as one unit, and the five acts with their whole contract chain as the other, in X6's order: committed before the Strapi run. The first development run surfaced three defects, each fixed before the commit:
   - the matrix's mirror of the service-identity set lacked the five literals;
   - the baseline row was timestamped after the act;
   - the plan test read the wrong current plan.
2. **An earlier row's expectation changed.** The `rating_summary` row's `ownedRecordTotal` for `riskOwner` now reads `some`: the tracking fixture releases a request whose risks the risk-owner persona owns.
3. **The release baseline now takes the change's time** (`occurredAt: now`), so it always sorts before the change it precedes. 20-05's `ensureReleaseBaseline` gained an optional `occurredAt`.
4. **Undo restores the progress the completion replaced,** read from the completion's history row, as record 1 says. The plan's line says a reopening goes to In Progress, and it still does.

## Decisions (pending the pilot's confirmation at the phase's close)

1. **The body refusal marker.** A body refusal other than `TREATMENT_EVIDENCE_REQUIRED` is a plain 400 with no reason (the marker `BODY_INVALID` never reaches the response).
2. **The act's part** is the viewer's first acting part in `RISK_PARTS` order (risk owner before treatment owner), else `security-analyst` for a human analyst.
3. **An owner change's eligibility** is checked under the lock as `isEligiblePerson` with the source-service exclusion. A refusal there is 409 `OWNER_NOT_ELIGIBLE`.
4. **The plan bound** is the Treat decision's 2,000 characters.
5. **`TreatmentConflictResponse`** carries `current` inside `error.details`, beside the reason.
