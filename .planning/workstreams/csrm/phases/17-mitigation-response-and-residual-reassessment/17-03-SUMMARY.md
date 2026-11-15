---
phase: 17-mitigation-response-and-residual-reassessment
plan: 03
subsystem: response-storage-and-contract
tags: [content-types, strapi-schema, participation, conflict-reasons, openapi, contract-digest, tdd]
status: complete

requires:
  - phase: 17-mitigation-response-and-residual-reassessment
    provides: "17-01's approved records (phase-17-response-rounds.md, phase-17-participant-read.md; pilot approval 8a055920) and PHASE_17_BASE"
  - phase: 17-mitigation-response-and-residual-reassessment
    provides: "17-02's harness identity riskOwner (not needed by this plan's tests; nothing here creates a user)"
  - phase: 16-risk-curation
    provides: "isActiveRisk (apps/backend/src/csrm/active-risk.ts)"
  - phase: 19.1-in-app-notifications
    provides: "the minimal content-type folder, and PHASE19_1_CONTRACT_DELTA's pattern in the digest test"
provides:
  - "csrm_assessment_rounds, csrm_round_responses (with its draft attribute) and csrm_response_items, with their 12 link tables; the private gate pair sharedWithParticipantsAt / sharedWithParticipantsBy on CsrmAssessment (and its link table); no router, controller or service"
  - "assessment-participation.ts: PARTICIPANT_PARTS, ParticipantPart, ASSESSMENT_STAGES, AssessmentStage, ParticipationFacts, Participation, participationOf, participationFactsFrom, mayRespondOn, deriveAssessmentStage"
  - "the 19 Phase 17 reasons closing both CONFLICT_REASONS lists and both specification reason enums and descriptions; REQUEST_UNASSIGNED and NOT_ASSIGNED_ANALYST defined in conflict-reasons.ts and re-exported by request-assignment-policy.ts"
  - "spec components ReleaseForResponseRequirementKey, ReleaseForResponseNotReadyErrorResponse and ResponseIncompleteErrorResponse"
  - "the digest test's PHASE17_CONTRACT_DELTA, phase17DeltaMissing, withoutPhase17Specification, withoutPhase17Catalogue and the PHASE17_USER_BEARER_ step, with the before-image fixture apps/backend/tests/fixtures/phase17-contract-before.json"
  - "CsrmFixtureUid members for the three new types"
affects: [17-04, 17-05, 17-06, 17-07, 17-08, 17-09, 17-10, 17-11, 17-13, 17-14, 17.1]

actuals:
  tokens: 44700  # chars/4 over the realised diff 9c940432..f2fb1abb (178,959 bytes of git diff, 17 files)
  tasks: 3
  commits: 6  # three RED, three GREEN; this summary and the STATE commit follow

tech-stack:
  added: []
  patterns:
    - "A closed per-phase contract delta plus before-images copied from the phase base, removed before the iam- and lms-owned digests are hashed (second instance after Phase 19.1)"
    - "A pure participation predicate that takes the caller's released rule as an argument, so the released rule stays written once in released-assessment-read.ts"

key-files:
  created:
    - apps/backend/src/api/csrm-assessment-round/content-types/csrm-assessment-round/schema.json
    - apps/backend/src/api/csrm-round-response/content-types/csrm-round-response/schema.json
    - apps/backend/src/api/csrm-response-item/content-types/csrm-response-item/schema.json
    - apps/backend/src/api/csrm-assessment/services/assessment-participation.ts
    - apps/backend/tests/response-schema.integration.test.ts
    - apps/backend/tests/assessment-participation.unit.test.ts
    - apps/backend/tests/fixtures/phase17-contract-before.json
  modified:
    - apps/backend/src/api/csrm-assessment/content-types/csrm-assessment/schema.json
    - apps/backend/src/csrm/conflict-reasons.ts
    - apps/backend/src/api/csrm-assessment-request/services/request-assignment-policy.ts
    - apps/csrm/src/lib/api/conflict-reasons.ts
    - docs/references/specification.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - apps/backend/tests/conflict-reasons.unit.test.ts
    - apps/csrm/src/lib/api/conflict-reasons.test.ts
    - apps/backend/tests/helpers/strapi-http-harness.ts

key-decisions:
  - "participationFactsFrom(document, released) takes the caller's released rule as a second argument (the plan wrote a one-argument signature): the module stays pure, and Phase 19's released rule stays written once"
  - "mayRespondOn also requires participation.mayReadNow: nobody responds before the gate"
  - "ResponseIncompleteErrorResponse's issue riskId is string or null, null only for the response-wide nothingToAdd issue; no maxLength is invented for the draft key"
  - "Phase 13's REQUEST_UNASSIGNED and NOT_ASSIGNED_ANALYST sit last in the Phase 17 block (19 reasons), after 17-01's 17 in the record's order"

patterns-established:
  - "Every later Phase 17 contract plan extends PHASE17_CONTRACT_DELTA and the before-image fixture in the same commit as its spec change"

requirements-completed: []  # ASSESS-11, ASSESS-12 and ASSESS-22 are ticked only at the pilot's phase complete (rules: skip update_requirements)

coverage:
  - id: D1
    description: "The three approved tables, their link tables and the private gate pair exist on a fresh boot; one-transaction write and rollback; legacy reads unchanged; no core route"
    requirement: "ASSESS-11"
    verification:
      - kind: integration
        ref: "apps/backend/tests/response-schema.integration.test.ts"
        status: pass
    human_judgment: false
  - id: D2
    description: "One pure participation rule and the derived stage"
    requirement: "ASSESS-12"
    verification:
      - kind: unit
        ref: "apps/backend/tests/assessment-participation.unit.test.ts"
        status: pass
    human_judgment: false
  - id: D3
    description: "The Phase 17 closed reasons on both sides and in the contract, the two error schemas, and the digest delta keeping iam's and lms's pins"
    requirement: "ASSESS-22"
    verification:
      - kind: unit
        ref: "apps/backend/tests/conflict-reasons.unit.test.ts; apps/csrm/src/lib/api/conflict-reasons.test.ts"
        status: pass
      - kind: integration
        ref: "apps/backend/tests/contract-catalogue.integration.test.ts#IAM root SCIM contract is additive and preserves all existing operations and grants"
        status: pass
    human_judgment: false

duration: 51min
completed: 2026-11-06
---

# Phase 17 Plan 03: The Approved Schema Plan Summary

**The response storage approved in 17-01 now exists: three unidirectional, router-less types and a private, never-cleared gate pair, proven on a fresh boot. One pure module decides participation, response permission and the derived stage. All 19 Phase 17 refusal reasons are closed and published, and the digest test strips a closed Phase 17 delta, so iam's and lms's two digests and the 129 bearer count are byte-identical.**

## Performance

- **Duration:** 51 min (2026-11-06T08:14Z to 09:05Z)
- **Tasks:** 3 of 3, each test-first (RED, then GREEN)
- **Files:** 17 (7 created, 10 modified)

## Accomplishments

- **Schema (Task 1, D-01, D-11).** `csrm-assessment-round`, `csrm-round-response` and `csrm-response-item` exactly as the approved record names them: `draftAndPublish: false`, every relation `manyToOne` with no `inversedBy`, and each folder holds only its `schema.json`. `csrm-assessment/schema.json` gains only `sharedWithParticipantsAt` (datetime) and `sharedWithParticipantsBy` (manyToOne `IdamBoxUser`), each `"private": true`.
- **PRAGMA-confirmed on a fresh boot** (`response-schema.integration.test.ts`, through `PRAGMA table_info`):
  - `csrm_assessment_rounds`: `id`, `document_id`, `kind`, `number`, `opened_at`, `message`, `closed_at`, `outcome`.
  - `csrm_round_responses`: `id`, `document_id`, `parts_at_opening`, `status`, `draft`, `nothing_to_add`, `saved_at`, `submitted_at`, `carried_from_round`.
  - `csrm_response_items`: `id`, `document_id`, `position`, `kind`, `proposal`, `decision`, `decided_values`, `decision_reason`, `decided_at`, `accepted_fingerprint`, `decision_log`.
  - `csrm_assessments.shared_with_participants_at`.
  - All 13 link tables the record names, each with its owner and target columns: `csrm_assessment_rounds_{assessment,opened_by,closed_by}_lnk` (`csrm_assessment_round_id`), `csrm_round_responses_{round,assessment,responder}_lnk` (`csrm_round_response_id`), `csrm_response_items_{response,round,assessment,risk,decided_by,control_implementation}_lnk` (`csrm_response_item_id`), and `csrm_assessments_shared_with_participants_by_lnk` (`csrm_assessment_id`, `idambox_user_id`). The record's names were right as written.
  - No inverse column appears on `idambox_users`, `csrm_assessments`, `csrm_risks` or `csrm_control_implementations`, and the three tables boot empty.
- **Write, rollback and legacy.**
  - A round, a `requested` response for Jane and a `comment` item on the released fixture, created in one `strapi.db.transaction`, are stored and linked, one row in each of nine link tables.
  - A transaction that throws after the three creates leaves none.
  - No existing assessment carries a gate value or a round.
  - Jane's `GET /api/v1/risk_assessments/{id}` of the released fixture answers 200 `actor: requestor` with no key outside `RequestorReleasedAssessmentDetail`, and her unreleased one is still 404.
  - The analyst's detail keeps `AnalystAssessmentDetail`'s keys. Neither read, nor the analyst's detail and list of a gated assessment, carries `sharedWithParticipants*`.
  - Neither `served-operations.json` nor the mounted router has a route under the three types' core prefixes.
- **Participation (Task 2, D-06, D-22, D-23, D-32).**
  - `participationOf` returns the parts in vocabulary order, the active Risks the viewer owns, `mayReadNow` (parts, and the gate or the legacy released Requestor) and `legacy`.
  - `mayRespondOn(participation, riskId, activeRiskIds)`: the Requestor on any active Risk, an owner on their own active Risks, and nobody before the gate.
  - `deriveAssessmentStage`: released, then released for response, then with the Security Analyst, then not shared.
  - `participationFactsFrom` returns null for a malformed document and reads `active` through `isActiveRisk`.
  - The module is zod-free and Strapi-free. Its only import is `isActiveRisk`, and its header names 17-07's SQL twin and 17.1's `executive-approver` widening.
- **Reasons and contract (Task 3, D-02, D-03 item 11).**
  - Both lists close with the 19 Phase 17 reasons in this order: `RESPONSE_ROUND_OPEN`, `RESPONSE_ROUND_NOT_OPEN`, `RELEASE_FOR_RESPONSE_NOT_READY`, `OWNER_NOT_ELIGIBLE`, `OWNER_IS_ASSIGNED_ANALYST`, `ACTOR_IS_RISK_OWNER`, `RESPONSE_ALREADY_SUBMITTED`, `CONTROL_ALREADY_ON_RISK`, `RESPONSES_UNDECIDED`, `RESPONSE_CHANGED`, `RESPONSE_INCOMPLETE`, `RESPONSE_ITEM_DECIDED`, `RESPONSE_DECISION_UNDO_UNAVAILABLE`, `RESPONSE_ROUND_LIMIT`, `RESIDUAL_REASSESSMENT_NOT_ELIGIBLE`, `NOT_A_PARTICIPANT`, `RESPONSE_NOT_PERMITTED`, `REQUEST_UNASSIGNED`, `NOT_ASSIGNED_ANALYST`.
  - Each reason is in the `reason` enum and description of `AssessmentWorkflowErrorResponse` and `QuestionnaireWorkflowErrorResponse`.
  - Phase 19's 21 reasons sit directly before them, and both sides' "Phase 19 closes the list" assertions are now Phase 17 closing assertions.
  - The web case validates sample bodies against the two new error schemas with a test-only structural reader. It refuses an unknown outstanding key, an unknown issue field, a duplicate or empty list, and an extra property.

## Keys entered in PHASE17_CONTRACT_DELTA and the fixture

- `PHASE17_CONTRACT_DELTA.schemas`: `ReleaseForResponseNotReadyErrorResponse`, `ResponseIncompleteErrorResponse` and `ReleaseForResponseRequirementKey`. The lists `paths`, `parameters`, `responses`, `functionIds` and `functionApiIds` and both `roleGrants` lists are `[]`; `designNoteIndex: 15`, `designNotePrefix: "Phase 17 "`.
- `apps/backend/tests/fixtures/phase17-contract-before.json` (`schemaVersion: 1`) was written by `$S/17-03-fixture.cjs` from `git show 8a284be9…:docs/references/specification.json`, never by hand:
  - `/components/schemas/AssessmentWorkflowErrorResponse`, after `AiProposalDecisionResponse`;
  - `/components/schemas/QuestionnaireWorkflowErrorResponse`, after `AssessmentRatingSummaryResponse`;
  - `catalogue: []`.

  The verify's `BEFORE_DRIFT`, `AFTER_DRIFT` and `BEFORE_MISSING` checks pass against the base.
- **Specification diff against the base:** these three schemas added and those two modified. No path, parameter, response or security scheme changed, nor anything at the top level. Neither catalogue copy nor `served-operations.json` changed, so there is nothing to pass to lms for `docs/references/served-operations.json`, and no `globals.css` change.
- **Digest test order:** the SCIM strip, then `withoutPhase19_1Specification`, then `withoutPhase17Specification`, then the bearer loop; and `withoutPhase19_1Catalogue`, then `withoutPhase17Catalogue`. `PHASE17_CONTRACT_DELTA_PRESENT` sits right after Phase 19.1's check, and `phase17Operations` is empty today and left out of `servedHuman`. Both digests (`e8435422…`, `e35454762…`) and `USER_BEARER_OPERATION_COUNT` 129 are unchanged; nothing was re-pinned.
- **New self-test** "Phase 17's delta removal strips exactly its own keys…": the removal never mutates the parsed spec, an unlisted key survives it (so it still changes a digest), and a removed modified key is re-inserted directly after its anchor.

## Task Commits

| Task | Gate | Commit | Subject |
| --- | --- | --- | --- |
| 1 | RED | `32830e71` | test(17-03): expect the approved response tables, links and gate pair |
| 1 | GREEN | `bf362f1b` | feat(17-03): add the approved response-round types and the participant gate |
| 2 | RED | `4f529555` | test(17-03): expect one participation rule and the derived stage |
| 2 | GREEN | `dab6f390` | feat(17-03): decide participation and the stage in one pure module |
| 3 | RED | `db67b33d` | test(17-03): expect the Phase 17 refusal reasons |
| 3 | GREEN | `f2fb1abb` | feat(17-03): publish the Phase 17 refusal reasons |

## Verification

Every `<automated>` was written byte for byte to a file in `$S` (each checked byte-equal to the plan) and run with bash.

| Run | Result | Duration |
| --- | --- | --- |
| Task 1 RED (`response-schema` alone) | 1 passed, 5 failed (no tables, `Invalid key sharedWithParticipantsAt`, unknown content type); the static no-route case passes before and after | 14.1 s |
| Task 1 verify (`response-schema`, `served-operations`, `assessment-workflow`) | exit 0: 64 passed, 0 failed, 0 skipped | 52.3 s |
| Task 2 RED | tsc TS2307: the module does not exist | — |
| Task 2 verify (`assessment-participation.unit`) | exit 0: 20 passed, 0 failed, 0 skipped | 0.04 s |
| Task 3 RED | backend 41 passed, 5 failed (reasons missing, fixture ENOENT, `PHASE17_CONTRACT_DELTA_PRESENT`); web 191 passed, 25 failed | — |
| Task 3 pre-checks (uncommitted) | web 235/235; `typecheck`, style check, backend `tsc --noEmit` and tests tsc clean; `conflict-reasons`, `contract-catalogue` and `request-assignment` 59/59 | 14.7 s (node) |
| Task 3 verify, attempt 1 (uncommitted tree) | exit 1 at `api:check`, which diffs against the index (see deviation 2) | — |
| Task 3 verify, on the committed tree | exit 0: fixture checks; `api:check` clean; web `conflict-reasons.test.ts` 235/235; `typecheck`; style check; `conflict-reasons` and `contract-catalogue` 46/46; then the full Strapi suite | 1,901 s wall |
| Full Strapi suite (`pnpm --dir apps/backend test`) | **3,712 passed, 0 failed, 36 skipped of 3,748** | 1,875.5 s |

- **Change from the baseline** (after 17-02: 3,683 passed, 36 skipped of 3,719): +29 tests, all this plan's.
  - +6 `response-schema.integration`;
  - +20 `assessment-participation.unit`;
  - +2 `conflict-reasons.unit` (the Phase 17 closing case and the two error schemas; the Phase 19 case was rewritten, not added);
  - +1 `contract-catalogue.integration` (the delta-removal self-test).

  The skips are the same 36.
- **Web:** `conflict-reasons.test.ts` grew from 191 to 235 cases (+44: 19 recognises, 2 order, 2 descriptions, 2 error schemas, and 19 more `accept %s` from the longer list). The whole web suite was not run, because only that file and the plain list changed.
- **Acceptance:** Task 1's freeze check since `PHASE_17_BASE` prints exactly the four approved schema files (`FREEZE_OK`), and its schema checks pass. Task 3's checks pass (`T3_ACCEPT_OK`): the reasons are on both sides, no test still pins Phase 19 as the list's end, the delta helpers are present, the digests and 129 are present and unchanged, and the spec delta is exact.
- **Route bytes:** this plan changes no web route and measures none.
- **Tracer gate:** Task 1 is `type="tracer"`. Config auto mode is off, but the plan is `autonomous: true` and the binding brief's stop list is exhaustive. The gate was therefore the end-to-end re-run of its verify (exit 0, above) before the expansion tasks. Executor decision, pending the pilot's confirmation.

## Generated Strapi types

None of the harness boots (Task 1's verify, the full suite) rewrote `apps/backend/types/generated/*.d.ts`: `git diff --stat` on them was empty after each run, so nothing was restored. The committed generated types do not yet hold the three new types or the gate pair. They stay stale until an operator's Strapi start regenerates them, as in the 19.1-02 precedent, and are never staged.

## Deviations from Plan

### Auto-fixed and drift

1. **[Rule 3 - Blocking] `request-assignment-policy.ts` changed, a file outside `files_modified`.** The action says the two Phase 13 constants are re-exported from the backend list and that "the policy module may import them from there". The constants are now defined in `conflict-reasons.ts`, and the policy module imports and re-exports them, so each constant is defined in one place and its importers are unchanged. `request-assignment.unit.test.js` passes. Commit `f2fb1abb`.
2. **[Rule 3 - Blocking] Task 3's verify ran twice.** The first run, on the uncommitted GREEN tree, stopped at `api:check`, whose `git diff --exit-code` compares the working tree with the index. After the fast checks passed, GREEN was committed, and the verify ran in full on the committed tree (exit 0), in line with the hard rule that a contract verify runs on the committed tree. The first log is kept as `$S/17-03-T3-attempt1.log`.
3. **Drift: one closing assertion.** The backend test has one "Phase 19 closes the list" assertion, in the "21 Phase 19" case. The plan cites :225-228, which is where it was (no drift). The row-limit case only checks membership. Web: one, at :137-140 as cited.
4. **Drift: none elsewhere.** `PHASE19_1_CONTRACT_DELTA` (:2951), `phase19_1DeltaMissing` (:2970), `withoutKeys` (:2987), `withoutPhase19_1Specification` (:2992), `withoutPhase19_1Catalogue` (:3001) and the digest test (:3058, count :3110, digests :3121 and :3132) were at the cited lines before this plan's insertions. `REQUEST_UNASSIGNED` and `NOT_ASSIGNED_ANALYST` were at `request-assignment-policy.ts:111` and `:113`, and `isActiveRisk` at `active-risk.ts:20`.
5. **[Rule 2] The schema test covers more than the behaviour list:** the gated-assessment privacy case (detail and list), the mounted-router check beside the static inventory, and the no-inverse-column check.

### Executor decisions, pending the pilot's confirmation

1. **`participationFactsFrom(document, released)`.** The plan wrote one argument, with `released` computed from "the release facts". `isReleased` lives in `assessment-workflow.ts`, which imports Strapi, the AI stack and notifications. So the pure module takes the caller's released rule (today `(a) => isReadableReleasedAssessment(a, { kind: "analyst" })`) rather than restating Phase 19's rule. The rule is asked once, of a well-formed document. Callers in 17-07 onward pass it.
2. **`mayRespondOn` requires `mayReadNow`.** Nobody responds on anything before the gate, and a legacy owner cannot. A response also needs an open round, which only follows the gate, so this costs nothing and closes a second-line gap.
3. **`ResponseIncompleteErrorResponse`.** An issue is `{ riskId, key?, field }` with `riskId` required and `string | null`, null only for the response-wide `nothingToAdd` issue. The record's empty-draft rule has no Risk to name. `key` is a non-empty string with no invented maximum. `issues` has 1 to 500 items and `outstanding` 1 to 11 unique keys; both error schemas use `status` const 409 and are closed at every level.
4. **Order of Phase 13's two reasons.** `REQUEST_UNASSIGNED` and `NOT_ASSIGNED_ANALYST` sit last, after 17-01's 17 in the record's order: the record lists them after the Phase 17 set, as "published by this phase".
5. **Spec placement.** The three new components sit directly after `AssessmentWorkflowErrorResponse`. The spec is hand-formatted with mixed indentation, so it was edited as text, never re-serialised.
6. **Tracer gate:** see Verification.

## Known Stubs

None. Nothing reads or writes the new types in production code yet; their operations are 17-04 onward, by plan.

## Threat Flags

None beyond the plan's register. T-17-05 is mitigated: the freeze lists exactly the four files, no core route exists (inventory and mounted router), the gate pair is private, and the digests and 129 are unchanged. T-17-06 is mitigated: the ten participation cases, active Risks only through `isActiveRisk`, and no response before the gate.

## Next

17-04 extends `PHASE17_CONTRACT_DELTA` and the fixture with its own keys in the same commit as its spec change.

## Tooling deviations (STATE and ROADMAP)

- `roadmap.update-plan-progress 17` again inserted blank lines through ROADMAP.md (+284 −2; its real change was two lines). The file had no other uncommitted change, so it was restored with `git checkout`. The two real changes were then made by hand: `**Plans:** 3/19 plans executed (…)` and `- [x] 17-03-PLAN.md`. The committed ROADMAP diff is +2 −2.
- The gsd-tools state commands rewrote the frontmatter's `progress:` block (`completed_phases: 0`, `total_plans: 345`, `percent: 0`) and left `current_plan: 3`. Both were set back to the brief's figures (`completed_phases: 9`, `total_plans: 290`, `completed_plans: 156`, `percent: 56`) and `current_plan: 4`, matching the body's `Plan: 4 of 19`. The body's `Status: Ready to execute` was set back to `Executing Phase 17`, and `last_activity_desc` and `Last activity` now name 17-03.

## Self-Check: PASSED

- All seven created files exist (the three schema files, `assessment-participation.ts`, the two test files and the fixture).
- All six task commits (`32830e71`, `bf362f1b`, `4f529555`, `dab6f390`, `db67b33d`, `f2fb1abb`) and the SUMMARY commit `ea58f3d3` exist.
- This section was added after the SUMMARY commit and is committed with the STATE commit.
