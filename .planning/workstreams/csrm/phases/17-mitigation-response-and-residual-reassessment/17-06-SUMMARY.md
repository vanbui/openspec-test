---
phase: 17-mitigation-response-and-residual-reassessment
plan: 06
subsystem: risk-owner-separation
tags: [g-11, separation-of-duties, editable-guard, request-assignment, request-notes, seeds, race, tdd]
status: complete

requires:
  - phase: 17-mitigation-response-and-residual-reassessment
    provides: "17-01's approved records (phase-17-participant-read.md \"Separation of Duties\"; the Phase 13 assignment and notes amendments) and PHASE_17_BASE"
  - phase: 17-mitigation-response-and-residual-reassessment
    provides: "17-02's harness identities; 17-03's reasons (ACTOR_IS_RISK_OWNER) and the private gate pair sharedWithParticipantsAt / sharedWithParticipantsBy"
  - phase: 17-mitigation-response-and-residual-reassessment
    provides: "17-05's nomination (PUT /api/v1/risk_assessments/{assessmentId}/risk_owners), request lock before the assessment serialisation, OWNER_IS_ASSIGNED_ANALYST"
  - phase: 16-risk-curation
    provides: "the one editable guard assertAssessmentEditable, withMutableAssessmentMutation, withAssessmentLock, assessmentReleasePopulate, isActiveRisk"
  - phase: 13-request-assignment
    provides: "isEligibleAssignee, changeRequestAssignee, listAssignableAnalysts, the note AI-input mark"
provides:
  - "assessment-workflow.ts: assertActorNotRiskOwner; assertAssessmentEditable's fixed order (blank actor 400, ASSESSMENT_NOT_MUTABLE, then 409 ACTOR_IS_RISK_OWNER), with the 17-09 and Phase 17.1 slots marked; isAssessmentEditable record-level only"
  - "request-assignment-policy.ts: isEligibleAssignee's optional namedOwnerDocumentIds set"
  - "request-assignment.ts: namedOwnerDocumentIdsOf; 409 ACTOR_IS_RISK_OWNER on every assignment action after OWN_REQUEST; a named owner 409 ASSIGNEE_NOT_ELIGIBLE and absent from assignable_analysts; 409 ASSIGNMENT_REQUIRED on unassignment once the gate is set"
  - "request-notes.ts: 409 ACTOR_IS_RISK_OWNER on note create with changesAiInputs true and on PUT …/notes/{noteId}/ai_input; meta.canMarkAiInputs false for a named owner"
  - "seeds: Jane owns and treats every risk seeded by seed-risk-register-workflow.ts and seed-analyst-insights.ts; the register spec filters by Jane Doe"
  - "tests: assessment-guard.unit.test.ts, risk-owner-rules.integration.test.ts (twelve analyst acts and the ten-run race), four assignment and notes cases, three seed cases"
affects: [17-07, 17-09, 17-10, 17-13, 17-14, 17.1]

actuals:
  tokens: 15600  # chars/4 over the realised diff 9c9e58f3..c31e7c8c (62,416 bytes of git diff, 11 files)
  tasks: 3
  commits: 6  # three RED, three GREEN; this summary and the STATE commit follow

tech-stack:
  added: []
  patterns:
    - "One owner rule in the one editable guard, after the record-level checks; the non-throwing form stays record-level so a job's lapse never depends on its initiator"
    - "The owner set is read under the request lock that every owner change takes first, so assignment and nomination serialise"
    - "A private attribute is read by populating its relation without a `fields` list (a `fields` list naming it is a ValidationError)"

key-files:
  created:
    - apps/backend/tests/assessment-guard.unit.test.ts
    - apps/backend/tests/risk-owner-rules.integration.test.ts
  modified:
    - apps/backend/src/api/csrm-assessment/services/assessment-workflow.ts
    - apps/backend/src/api/csrm-assessment-request/services/request-assignment-policy.ts
    - apps/backend/src/api/csrm-assessment-request/services/request-assignment.ts
    - apps/backend/src/api/csrm-request-note/services/request-notes.ts
    - apps/backend/src/bootstrap/seed-risk-register-workflow.ts
    - apps/backend/src/bootstrap/seed-analyst-insights.ts
    - apps/backend/tests/request-assignment.integration.test.ts
    - apps/backend/tests/risk-register-seed.integration.test.ts
    - apps/csrm/e2e/risk-register-workflow.spec.ts

key-decisions:
  - "isAssessmentEditable keeps the blank-actor 400 (malformed input) and drops every rule about the actor, so Phase 16's existing unit case IS_EDITABLE_HID_A_BLANK_ACTOR stays valid unedited"
  - "The ACTOR_IS_RISK_OWNER check in the assignment comes right after OWN_REQUEST, before REQUEST_NOT_SUBMITTED and the compare-and-set; in the note paths after NOTES_CLOSED; PUT ai_input refuses a named owner even when the mark already has the asked value"
  - "The gate's ASSIGNMENT_REQUIRED carries its own server message, 'CSRM shared request must keep an assigned analyst.'; the released one keeps 'CSRM released request must keep an assigned analyst.' unchanged"
  - "The risk register reseed repairs exactly the stale seeded owner (Bob) to Jane and keeps any other owner choice, so Phase 10's 'reseed preserves analyst-owned relations' case stays valid; released rows are never repaired, only created with Jane"

requirements-completed: []  # ASSESS-21 is ticked only at the pilot's phase complete

duration: 62min
completed: 2026-11-06
---

# Phase 17 Plan 06: Risk Owner Separation Summary

**Nobody who owns a risk assesses it: a Security Analyst currently named owner of a non-withdrawn risk is refused every analyst act on that assessment (409 `ACTOR_IS_RISK_OWNER`, through the one editable guard), is never assigned the request and acts on no assignment or AI-input mark, the request keeps an assignee once shared, the reassign/nominate race lets exactly one win, and no development seed names an analyst as risk owner.**

## Performance

- **Duration:** about 62 min (11:22 to 12:24 UTC, 2026-11-06), of which Task 3's verify took 34.0 min (the full Strapi suite 32.0 min, then the targeted Playwright run)
- **Tasks:** 3 of 3, each test-first
- **Files:** 11 changed (2 created), 541 insertions, 37 deletions

## Accomplishments

- **The guard (D-18, D-45).** `assertAssessmentEditable` checks, in order: a blank actor (400, unchanged), `assertMutableAssessment` (409 `ASSESSMENT_NOT_MUTABLE`), then `assertActorNotRiskOwner`, which refuses 409 `ACTOR_IS_RISK_OWNER` when any risk passing `isActiveRisk` has `riskOwner` equal to the actor. The comment marks where 17-09 inserts the round check (after the record-level check) and where Phase 17.1 adds the acceptance-round lock and executive approver rule. `isAssessmentEditable` keeps its signature and callers and answers `isMutableAssessment` only (a blank actor still throws its 400), so a risk proposal job's lapse never depends on who started it.
- **Assignment (D-15, D-18).** `isEligibleAssignee(user, { requestorDocumentId, namedOwnerDocumentIds? })` is false for a member of the set; absent means empty, so `assertAssignedAnalyst` and the nine two-argument unit cases are unchanged. `namedOwnerDocumentIdsOf(strapi, requestDocumentId)` reads the current owners of the active risks of the request's assessment. `changeRequestAssignee` reads them inside its `withRequestLock` transaction: a named owner as actor is 409 `ACTOR_IS_RISK_OWNER` (after `OWN_REQUEST`), as target 409 `ASSIGNEE_NOT_ELIGIBLE`, and unassignment once `sharedWithParticipantsAt` is set is 409 `ASSIGNMENT_REQUIRED`. Reassignment after the gate still answers 200. `listAssignableAnalysts` filters with the same set.
- **The AI-input mark (D-18).** Note create with `changesAiInputs: true` and `setNoteAiInput` refuse a named owner 409 `ACTOR_IS_RISK_OWNER` inside their request lock, after their 403s and `NOTES_CLOSED`, before any write. The owner's note without the mark, or with `changesAiInputs: false`, posts. `listRequestNotes` answers `meta.canMarkAiInputs: false` to a named owner and true to Bob.
- **The race (research §G, Pitfall 8).** Ten runs of "reassign to the second analyst" against "nominate the second analyst" on one request, in alternating send order, applied exactly one each time. The winners alternated (assignment 5, nomination 5), and the loser was refused `OWNER_IS_ASSIGNED_ANALYST` or `ASSIGNEE_NOT_ELIGIBLE`. Before the fix, run 2 left both applied.
- **Seeds (research Pitfall 1).** Jane is risk and treatment owner of `RSK-DEV-MUTABLE-001`, `RSK-RELEASED-33SAEN` (on creation) and every `RSK-E2E-P7-*` risk. Control owners are unchanged. The Risk Register journey filters by `Jane Doe` and saves the mutable risk and its mitigation as Bob at both widths with no 409.

## Task Commits

1. **Task 1: A named owner is refused every analyst act, through the one guard** (tracer)
   - RED `e3e68617` test(17-06): expect a named owner refused every analyst act
   - GREEN `b0d21811` feat(17-06): refuse analyst acts to a named risk owner
2. **Task 2: Assignment follows G-11**
   - RED `d95fff23` test(17-06): expect assignment to follow the risk owner rule
   - GREEN `55830289` feat(17-06): keep named owners out of assignment and keep an assignee once shared
3. **Task 3: Seeds stop naming an analyst as risk owner**
   - RED `95c573d2` test(17-06): expect seeds to follow G-11
   - GREEN `c31e7c8c` fix(17-06): name Jane, not an analyst, as the seeded risk owner

## Verification

| Run | Result | Duration |
| --- | --- | --- |
| Task 1 RED (guard unit, owner-rules file) | 4 passed, 2 failed of 6 (expected) | 14.6 s |
| Task 1 verify (`17-06-T1-verify.sh`) | exit 0: 90 passed, 0 failed, 0 skipped | 55.2 s |
| `assessment-workflow.unit.test.js` after Task 1 GREEN | 37 passed, 0 failed | under 1 s |
| Task 2 RED, first run (assignment and owner-rules files) | 23 passed, 3 failed of 26 (the race passed: see Deviations 2) | about 31 s |
| Task 2 RED, final (race in both send orders) | 22 passed, 4 failed of 26 (expected) | 31.5 s |
| Task 2 verify, first run | exit 1: 17 passed, 22 failed (Deviations 1) | 31.2 s |
| Task 2 verify (`17-06-T2-verify.sh`) | exit 0: 39 passed, 0 failed, 0 skipped | 32.0 s |
| Request notes files (integration and unit) after Task 2 GREEN | 29 passed, 0 failed | 16.8 s |
| Task 3 RED (risk-register and analyst-insights seed files) | 9 passed, 3 failed of 12 (expected; Deviations 3) | 29.1 s |
| Seed files after Task 3 GREEN | 12 passed, 0 failed, 0 skipped | 29.8 s |
| Task 3 verify (`17-06-T3-verify.sh`, on the committed tree) | exit 0 | 2,038 s |
|   **full Strapi suite** | **3,747 passed, 0 failed, 36 skipped of 3,783** | **1,922.9 s** |
|   **`risk-register-workflow.spec.ts`, both projects** | **10 passed, 0 failed, 0 skipped, 0 flaky** | **1.6 min of tests** |
|   clean-tree check | passed (one allowed ` M apps/backend/types/generated/contentTypes.d.ts`, restored after: Deviations 4) | |

- **Full suite against the baseline.** After 17-05 the suite was 3,735 passed, 0 failed and 36 skipped of 3,771 (1,902.8 s). This plan adds 12 tests: 5 in `assessment-guard.unit.test.ts`, 2 in `risk-owner-rules.integration.test.ts`, 3 in `request-assignment.integration.test.ts` and 2 in `risk-register-seed.integration.test.ts`. The skip count is unchanged and nothing that passed before fails.
- **Playwright.** `risk-register-workflow.spec.ts` is csrm's own spec, not in `phase2-visual.manifest.json`. Its 10 tests (desktop and mobile) passed. The `[WebServer] Error: The destination stream closed early.` lines in the log are Next's log of aborted streamed responses on navigation, not test failures. The full Playwright baseline (291 passed, 40 skipped at `b0a4fb9a`) was not rerun; the plan runs this spec only.
- **Route bytes:** this plan does not measure them, and no web route changed.
- **Acceptance greps.** Both `assertMutableAssessment(` lines are in `assessment-workflow.ts`, the definition `:151` and the guard's call `:189` (B-I1). `request-assignment.unit.test.ts` is byte-identical to `PHASE_17_BASE` (B-I2). `grep -nE "riskOwner: (bob|analyst)\.documentId"` over both seeds prints nothing. The spec contains `'Jane Doe', 'riskOwner'`.
- **Plan-level verification:** the guard unit test, the owner-rules, assignment and notes files, the seed tests, the full Strapi suite and the Risk Register journey at both widths pass, and the tree is clean.

## Analyst Mutation Paths Through the Guard

Every path that changes an existing assessment, its risks or their control implementations calls `assertAssessmentEditable` with the actor, inside the assessment lock that loads `assessmentReleasePopulate` (which populates `risks.riskOwner` and selects `withdrawnAt`):

| Path | Entry | Guard reached through |
| --- | --- | --- |
| Assessment fields | `updateAssessment` (`assessment-workflow.ts:658`) | `withMutableAssessmentMutation` (`:624`) |
| Risk create and update | `risk-workflow.ts:353`, `:386` | `withOwnerRequestLock` then `withMutableAssessmentMutation` |
| Owner nomination | `nominateRiskOwners` (`risk-owner-nomination.ts:203`) | `withRequestLock` then `withMutableAssessmentMutation`, and its own `assertAssessmentEditable` |
| Control implementation create, update, delete | `control-implementation-workflow.ts:357`, `:381`, `:428` | `withMutableAssessmentMutation` |
| Withdrawal and reinstatement | `risk-curation.ts:171`, `:214` | `withMutableAssessmentMutation` |
| AI proposal decisions (risk proposal decisions inside) | `ai-proposal-decisions.ts:193` | `withMutableAssessmentMutation` |
| Risk suggestions and rewrite enqueue, and retry | `risk-proposal-workflow.ts` `startRiskProposalJob`, `retryRiskProposalJob` | `withAssessmentLock` then `assertEditable` (`:192`) |
| v1 release | `releaseAssessment` (`assessment-workflow.ts:694`) | `withAssessmentLock` then `assertAssessmentEditable` (`:705`) |

The record-level form `isAssessmentEditable` answers the job's execution (`risk-proposal-workflow.ts:263`), its completion (`:352`) and the proposals read (`risk-proposals-read.ts:386`). The AI assessment draft creates a new assessment whose drafted risks have no owner, so it needs no owner rule. No path mutates outside the guard, and none was rerouted.

## Identifiers and Lines That Differed From the Plan

- `isEligibleAssignee` is at `request-assignment-policy.ts:44` (cited `:43`). `assertAssignedAnalyst` starts at `:137`, and its `isEligibleAssignee` call is at `:148`, which is the plan's `:148`. The unit file's nine two-argument cases are at `:58-66` (cited `:56-66`).
- Every other cited line matched `9c9e58f3` before the edits. After them, the guard's `assertMutableAssessment(` call moved from `:174` to `:189`, and `releaseAssessment` from `:677` to `:694`.
- The note create answers 200, not the plan's 201. The mounted case asserts 200, the controller's status since Phase 13.
- The plan's behaviour lists eleven analyst acts. The mounted case covers twelve (withdrawal and reinstatement separately), each with persistence deep-equal.

## Deviations from Plan

1. **[Rule 1 - Bug] A private gate field in a nested `fields` list.** Task 2's first verify answered 400 `ValidationError: Invalid key sharedWithParticipantsAt` on every assignment change, because the gate is a private attribute and Strapi's query validation refuses it in `fields`. `requestAssessmentOwnership` now populates the assessment without a `fields` list (the Document Service returns private scalars unsanitised), with a comment. Fixed before the GREEN commit `55830289`.
2. **[Rule 1 - Test strength] The race at RED.** The first RED run passed the race, because the reassignment arrived first in all ten runs. The test now alternates the send order (odd runs reassignment first, even runs nomination first) and logs the winners. At RED it then failed in run 2 (both applied), as the defect requires. The change was made before the RED commit `d95fff23`.
3. **[Rule 1 - Test bug] The released-seed case's cleanup.** At RED the released-fixture case's owner assertion fired. Its cleanup was then skipped, and the `finally` restore collided on the unique request number, so the failure showed a uniqueness error. In the GREEN commit `c31e7c8c`, the cleanup moved into `finally` (it deletes whatever the case created before the canonical fixture's numbers return), and the closing snapshot compares without `updatedAt` and `publishedAt`, which the set-aside moves. The RED commit `95c573d2` holds the earlier form.
4. **[Tooling] Generated Strapi types.** Playwright's Strapi boot rewrote `apps/backend/types/generated/contentTypes.d.ts` (`components.d.ts` unchanged): 198 lines added, none removed, only 17-03's `CsrmAssessmentRound`, `CsrmRoundResponse`, `CsrmResponseItem` and the assessment's `sharedWithParticipantsAt` / `sharedWithParticipantsBy`. It was not staged and was restored with `git checkout -- apps/backend/types/generated/components.d.ts apps/backend/types/generated/contentTypes.d.ts` (the worker's decision, pending the pilot's confirmation; 19.1-02 precedent).

## Executor Decisions Pending the Pilot's Confirmation

1. `isAssessmentEditable` keeps the blank-actor 400. The plan says "no actor check". I read that as no rule about who the actor is, and kept the input validation, so Phase 16's `IS_EDITABLE_HID_A_BLANK_ACTOR` case stays valid without an edit outside this plan's files.
2. The order of the new refusals. In the assignment, `ACTOR_IS_RISK_OWNER` comes after `OWN_REQUEST` and before `REQUEST_NOT_SUBMITTED`, `ASSIGNMENT_CHANGED`, `ASSIGNEE_NOT_ELIGIBLE` and the no-op. In the two note paths it comes after `NOTES_CLOSED`. `PUT …/ai_input` refuses a named owner even when the mark already has the asked value (a named owner neither sets nor clears it).
3. The server messages: `CSRM assessment cannot be changed by an owner of one of its risks.` (the guard), `CSRM request assignment is denied to an owner of one of its risks.`, `CSRM request note AI-input mark is denied to an owner of one of its risks.` and `CSRM shared request must keep an assigned analyst.`. The released `ASSIGNMENT_REQUIRED` message is unchanged. The web maps the reasons to 17-UI-SPEC's copy.
4. The seed repair. A reseed repairs exactly the stale seeded owner (Bob) on `RSK-DEV-MUTABLE-001` to Jane and keeps any other owner, including none, so the existing "reseed preserves analyst-owned relations" case holds. The released fixture risk is created with Jane but never repaired, since released rows are immutable. `seed-analyst-insights.ts` already rewrites its rows on reconcile, so its risks become Jane's on the next boot.

## Deferred (for the pilot, to 17-10 or a later plan)

- The assignment view's `actions` (`allowedAssignmentActions`) and the review queue's `pickUpState` still offer a named owner the assignment actions, and offer "unassign" after the gate, which the server now refuses. The server enforces the rule. Making the projections agree needs the owner set and the gate at every projection, the queue's bulk read included. That is a projection and copy change, which this plan does not list and which belongs with 17-10's picker work. `meta.canMarkAiInputs` already agrees with the server.

## TDD Gate Compliance

Each task has a `test(17-06)` commit followed by its GREEN commit (`feat` or `fix`): `e3e68617` → `b0d21811`, `d95fff23` → `55830289`, `95c573d2` → `c31e7c8c`. No REFACTOR commit was needed.

## Known Stubs

None.

## Threat Flags

None. No route, operation or schema changed. The new reads are Document Service reads inside the existing request lock or the existing read path. T-17-13 (the guard and the assignment and AI-input paths, twelve mounted acts deep-equal), T-17-14 (the ten-run race) and T-17-15 (the seeds) are mitigated as planned.

## Self-Check: PASSED

- Created files exist: `apps/backend/tests/assessment-guard.unit.test.ts`, `apps/backend/tests/risk-owner-rules.integration.test.ts`.
- Commits exist: `e3e68617`, `b0d21811`, `d95fff23`, `55830289`, `95c573d2`, `c31e7c8c`.
