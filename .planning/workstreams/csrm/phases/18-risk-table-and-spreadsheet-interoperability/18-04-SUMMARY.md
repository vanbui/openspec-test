---
phase: 18-risk-table-and-spreadsheet-interoperability
plan: 04
subsystem: backend-schema-contract-and-analyst-read
status: complete
tags: [strapi-schema, generated-types, saved-views, rating-override, conflict-reasons, openapi, contract-delta, guard, risk-table-mode, tdd]
requires:
  - "18-01's approved records and seven amendments (G-6, bcd4564a) and PHASE_18_BASE"
  - "18-02's RISK_CELL_REASONS (risk-changes-body.ts) and RiskBaseValue (compare-and-set.ts)"
  - "17.1's one guard (assertEditableSteps and its two variants) and both round-fact loaders"
  - "17.2's PHASE17_2_CONTRACT_DELTA form, closed at note 17"
provides:
  - "csrm-risk: inherentRatingOverrideReason and residualRatingOverrideReason (text, maxLength 500)"
  - "api::csrm-saved-view.csrm-saved-view (csrm_saved_views, csrm_saved_views_owner_lnk), content-types only"
  - "apps/backend/types/generated/contentTypes.d.ts with exactly the approved change"
  - "the 12 Phase 18 reasons in both CONFLICT_REASONS lists and both specification reason enums"
  - "specification components RiskCellReason, RiskCellConflict, RiskChangesConflictErrorResponse, RiskChangesInvalidErrorResponse, RiskTableMode; AnalystAssessmentDetail.riskTableMode (required)"
  - "assessment-workflow.ts: assessmentEditability, AssessmentEditability, AssessmentEditabilityReason, AssessmentEditableSteps"
  - "assessment-scope.ts: projectRiskTableMode; the analyst detail's riskTableMode"
  - "contract test: PHASE18_CONTRACT_DELTA, phase18BeforeImages, phase18DeltaMissing, withoutPhase18Specification, withoutPhase18Catalogue, phase18Operations, PHASE18_CONTRACT_DELTA_PRESENT; fixture phase18-contract-before.json (empty)"
  - "web: riskTableMode parsed in analystAssessmentReadSchema; type RiskTableMode exported from assessment-schema.ts (type only)"
  - "harness: CsrmFixtureUid gains api::csrm-saved-view.csrm-saved-view"
affects: ["18-05", "18-06", "18-07", "18-08", "18-09", "18-10", "18-11", "18-19"]
tech-stack:
  added: []
  patterns:
    - "A guard that answers before it throws: assessmentEditability decides, assertEditableSteps throws from its answer, so a served mode can never diverge from the write's guard"
    - "A contract delta's constant and presence check land with the RED; its strips land in the same commit as the first specification change"
    - "A specification edited textually by a checked script, never re-serialised (its indentation is mixed)"
key-files:
  created:
    - apps/backend/src/api/csrm-saved-view/content-types/csrm-saved-view/schema.json
    - apps/backend/tests/risk-table-schema.integration.test.ts
    - apps/backend/tests/fixtures/phase18-contract-before.json
  modified:
    - apps/backend/src/api/csrm-risk/content-types/csrm-risk/schema.json
    - apps/backend/types/generated/contentTypes.d.ts
    - apps/backend/tests/helpers/strapi-http-harness.ts
    - apps/backend/src/csrm/conflict-reasons.ts
    - apps/backend/tests/conflict-reasons.unit.test.ts
    - apps/csrm/src/lib/api/conflict-reasons.ts
    - apps/csrm/src/lib/api/conflict-reasons.test.ts
    - apps/backend/src/api/csrm-assessment/services/assessment-workflow.ts
    - apps/backend/src/api/csrm-assessment/services/assessment-scope.ts
    - apps/backend/src/api/csrm-assessment/controllers/csrm-assessment.ts
    - docs/references/specification.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - apps/csrm/src/features/assessments/assessment-schema.ts
    - apps/csrm/src/features/assessments/assessment-server-schema.ts
    - apps/csrm/src/features/contract-response-parity.test.ts
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - apps/backend/tests/assessment-workflow.integration.test.ts
    - apps/csrm/src/test/analyst-acceptance-fixtures.ts
    - apps/csrm/src/features/assessments/assessment-service.test.ts
    - apps/csrm/src/features/assessments/released-assessment-route.test.ts
decisions:
  - "18-04: the tracer's gate in a non-auto run is its verify rerun end to end (18-02 and 18-03's form), since the brief lists no tracer stop"
  - "18-04: legacy risks' null reasons are read through the Document Service; the analyst detail publishes the reasons only from 18-06 (record 3), so the test proves the detail still answers"
  - "18-04: PHASE18_CONTRACT_DELTA and phase18DeltaMissing land in the RED (6908fa2b) as its failing presence check; the strips, chains, bearer set and fixture land in e1d37940, the first commit that changes the specification, so no commit holds a Phase 18 key without its strip"
  - "18-04: RiskCellConflict's base and current take string, number, boolean or null (18-02's RiskBaseValue); riskId, newRowKey and field are 1 to 64 characters (18-02's parser bound); changedBy.displayName at most 255"
  - "18-04: the analyst detail computes the mode for identityDocumentId(ctx) ?? \"\", so an absent identity fails closed with the guard's 400 rather than reading as editable"
  - "18-04: the acceptance and response rounds in the mode test are written as round documents directly, the same stored facts the loaders and the guard read"
requirements-addressed: [ASSESS-15, ASSESS-16, ASSESS-18]
metrics:
  duration: 43min
  completed: 2026-11-19
  tasks: 3
  files: 23
actuals:
  tokens: 38665
  tasks: 3
  commits: 7
---

# Phase 18 Plan 04: The Approved Schema, the Phase 18 Reasons and Contract Delta, and the Risk Table's Mode Summary

The approved storage exists on a fresh boot. `CsrmRisk` gains `inherentRatingOverrideReason` and `residualRatingOverrideReason` (text, at most 500 characters), and `CsrmSavedView` is a new type with its own table and owner link. Legacy risks read null reasons. The regenerated `contentTypes.d.ts` shows exactly that change and is committed with it. `config/middlewares.ts` and `database/migrations/` are untouched.

Every Phase 18 refusal now has its closed code on both sides and in both specification reason enums. Each is described with its status. The specification also publishes:
- `RiskCellReason`, the parser's 14 cell reasons;
- `RiskCellConflict`;
- `RiskChangesConflictErrorResponse` (409, `details.conflicts`);
- `RiskChangesInvalidErrorResponse` (400, `details.cells`).

`PHASE18_CONTRACT_DELTA` is in place and its strip runs innermost in both chains, so `USER_BEARER_OPERATION_COUNT` 129 and both digests hold unchanged.

The analyst detail publishes `riskTableMode { editable, reason, roundNumber }`. It comes from `assessmentEditability`, which the guard and its two variants now throw from, so the table's mode is always what Strapi's guard allows for the reading analyst. The read attaches both round facts and the risks' actor facts first, so it never fails closed. The web parses the mode in server-only code only.

Requirements addressed: ASSESS-15, ASSESS-16 and ASSESS-18 (the storage, the refusals and the server-decided mode). They are ticked at the pilot's `phase complete`, not here.

## The base

Read by form 5's second read from `18-01-SUMMARY.md` in every verify; never derived:

PHASE_18_BASE=b33e46cbeb01503035b4131b8be6169cb908099d

The segments check passed in every verify (no merge since the base).

## Performance

- **Duration:** 43 min (2026-11-19T05:25:21Z to 06:08:24Z, the SUMMARY commit)
- **Tasks:** 3 of 3 (Task 1 a tracer)
- **Files:** 23 (3 created, 20 modified): the plan's 19, plus four test files the analyst detail's new required key reaches (Deviation 1).

## Accomplishments

### Task 1: the approved schema on a fresh boot (tracer)

- `csrm-risk/schema.json` gains exactly the two `text` attributes with `maxLength: 500`, after their stage's rationale. Nothing else on the type changes.
- `csrm-saved-view/schema.json` is exactly record 2's type:
  - `csrm_saved_views`, `draftAndPublish: false`;
  - `owner`, a unidirectional manyToOne to `api::idambox-user.idambox-user`;
  - `viewKey` (64), `name` (80) and `visibility` (16), all required strings;
  - `definition`, required json.
  The folder holds `content-types` only.
- **Generated types (form 10).** `pnpm --dir apps/backend exec strapi ts:generate-types` changed only `contentTypes.d.ts`, with three hunks:
  - the two `Text & SetMinMaxLength<{ maxLength: 500 }>` attributes;
  - `ApiCsrmSavedViewCsrmSavedView`;
  - its registry line.
  `components.d.ts` was unchanged. The file is committed in `40eef637`, and `git diff --quiet -- apps/backend/types/generated/` holds.
- `risk-table-schema.integration.test.ts` (5 cases) proves:
  - the fresh boot's two reason columns, the saved-view columns and link table, with no seed and no migration;
  - null reasons on a new legacy risk and on every seeded workflow risk, with the analyst detail still answering;
  - a reason holds 500 characters and refuses 501, on each stage;
  - a saved view round-trips with its owner link and JSON definition, and each required attribute and each maxLength is refused at the storage;
  - no core route serves, mounts or inventories a saved view, for any harness identity.

### Task 2: the reasons, the two error shapes and the delta

- Both `CONFLICT_REASONS` lists append the 12 reasons in 18-01's order, after 17.2's: `RISK_CHANGES_CONFLICT`, `RISK_CHANGES_INVALID`, `RISK_CHANGES_TOO_LARGE`, `ASSESSMENT_RISK_LIMIT`, `SCALE_VALUE_INVALID`, `RATING_SCALE_VALUES_REQUIRED`, `RATING_OVERRIDE_REASON_REQUIRED`, `RISK_IMPORT_DRIFTED`, `NOT_VIEW_OWNER`, `SAVED_VIEW_NAME_TAKEN`, `SAVED_VIEW_LIMIT` and `SAVED_VIEW_INVALID`. A duplicate in the bulk body stays `RISK_CHANGES_INVALID` (the record's Bounds table, as 18-02 recorded).
- The specification's two reason enums grow from 149 to 161. Each description gains one sentence naming every Phase 18 reason with its status (403 `NOT_VIEW_OWNER`; the 400s and 409s as the record's table states them). The two reasons with their own schemas name them.
- The four new components sit after `ContestPointLimitErrorResponse`, all `additionalProperties: false`:
  - `RiskCellReason` is the 14 values of 18-02's `RISK_CELL_REASONS`, and the test compares them to the module.
  - `RiskCellConflict` holds `riskId`, `field`, `base`, `current`, `changedBy` (`{ documentId, displayName } | null`) and `changedAt` (date-time or null).
  - The two error envelopes hold 1 to 5,000 items each.
  No operation references them yet; 18-07 does.
- **The delta (form 7):**
  - `PHASE18_CONTRACT_DELTA`: `paths: []`, the four schemas, `parameters: []`, `responses: []`, `functionIds: []`, `functionApiIds: []`, `roleGrants: { "role.security_analyst": [] }`, `designNoteIndex: 18` and `designNotePrefix: "Phase 18 "`.
  - `phase18BeforeImages` and `phase18DeltaMissing`, with the note-18 and `PHASE18_NOTE_18_IS_LAST` checks gated on `functionIds`.
  - `PHASE18_CONTRACT_DELTA_PRESENT`, right after 17.2's.
  - `withoutPhase18Specification` and `withoutPhase18Catalogue`, innermost in both chains.
  - The `PHASE18_USER_BEARER_*` loop, with `phase18Operations` left out of `servedHuman`.
  - The removal test, "Phase 18's delta removal strips exactly its own keys…".
  - `phase18-contract-before.json` in its empty form.
- The web conflict-reasons test checks the new error shapes with example payloads it accepts and refuses: an empty list, an unknown key, a non-scalar base, a wrong status, an unknown cell reason and a 65-character key are each refused.

### Task 3: the risk table's mode

- `assessmentEditability(input, steps = { responseRound: true, acceptanceRound: true })` answers `{ editable: true }`, or `{ editable: false, reason, roundNumber }` with the guard's first refusal in 17.1 D-23's order. The two round reasons carry the open round's `number`. Before any rule:
  - a blank actor is still the 400;
  - a missing round fact is still a plain error (W13, B3);
  - the acceptance round's fact is required on every step set.
- `assertEditableSteps` now throws `AssessmentWorkflowError(409, <the old message>, reason)` from that answer. So `assertAssessmentEditable`, `assertAssessmentEditableForRoundClose` (no response-round step) and `assertAssessmentEditableForAcceptanceRecall` (no acceptance-round step) keep their step flags and messages, and cannot diverge from the mode. `assessmentEditability` appears 4 times in the file.
- The analyst detail handler builds the guard's input before computing the mode for the reading analyst, from:
  - the document;
  - its risks (from `loadAnalystAssessmentRiskDetails`, which already populates `riskOwner` and `executiveApprover` and carries `withdrawnAt`);
  - `openResponseRound` (`loadOpenResponseRound`);
  - `openAcceptanceRound` (`loadOpenAcceptanceRound`).
  `projectAnalystAssessmentDetail` emits it through `projectRiskTableMode`, with `reason` and `roundNumber` null when editable.
- In the specification, `RiskTableMode` is closed, with `reason` one of the five codes or null and `roundNumber` an integer of at least 1 or null. It is required on `AnalystAssessmentDetail`, and the delta's `schemas` gains it in the same commit, with a positive pin of the property in the removal test.
- **Web:** `riskTableModeSchema` lives in the server-only `assessment-server-schema.ts`, inside `analystAssessmentReadSchema`. `assessment-schema.ts` gains a type only (`& { riskTableMode: RiskTableMode }`, and `export type { RiskTableMode }`). The parity test requires the field, closed, on the analyst-actor parser.
- The integration test adds 3 cases (8 in the file):
  - a pure case over every guard step set: nine states, each mode equal to each variant's outcome;
  - Bob's detail, editable;
  - released: `ASSESSMENT_NOT_MUTABLE`;
  - response round 1 open: `RESPONSE_ROUND_OPEN`, 1;
  - an acceptance round open: `ACCEPTANCE_ROUND_OPEN`, 1;
  - Bob as a risk owner: `ACTOR_IS_RISK_OWNER`, while another analyst stays editable;
  - Bob as an executive approver: `ACTOR_IS_EXECUTIVE_APPROVER`;
  - Bob owning only a withdrawn risk: editable;
  - each served mode equal to `assertAssessmentEditable`'s outcome on the stored record;
  - the spec's published `RiskTableMode`.

### Before-image decision for each contract key (form 7)

| Key | Change | Decision |
| --- | --- | --- |
| `AssessmentWorkflowErrorResponse` | reason enum and description (Task 2) | No entry: `phase17-contract-before.json` restores it whole |
| `QuestionnaireWorkflowErrorResponse` | reason enum and description (Task 2) | No entry: `phase17-contract-before.json` restores it whole |
| `AnalystAssessmentDetail` | `riskTableMode`, required (Task 3) | No entry: `phase17-contract-before.json` restores it whole; pinned positively in the removal test |
| `RiskCellReason`, `RiskCellConflict`, `RiskChangesConflictErrorResponse`, `RiskChangesInvalidErrorResponse` | new (Task 2) | In the delta's `schemas` |
| `RiskTableMode` | new (Task 3) | In the delta's `schemas` |

The fixture stays `{ "schemaVersion": 1, "specification": [], "catalogue": [] }`.

### Pinned contract and transport figures

- `USER_BEARER_OPERATION_COUNT` 129 and both digests (`e8435422…`, `e3545476…`) are byte-identical, and their assertions passed on every run.
- `PHASE19_1_CONTRACT_DELTA`, `PHASE17_CONTRACT_DELTA`, `PHASE17_1_CONTRACT_DELTA` and `PHASE17_2_CONTRACT_DELTA` are unchanged since the base, as are their three fixtures (Task 2 and Task 3 verifies).
- lms's transport counts: settings 133, non-SCIM served 161. Unchanged: 18-04 serves no route, and `served-operations.json`, `lms-transport-identity.unit.test.ts` and the catalogue are untouched. The human-analyst-only count stays 55.
- Design notes: still 18 (index 17 last); note 18 lands with 18-07's first Function.

## Task Commits

| Task | Commit | Gate | Subject |
| --- | --- | --- | --- |
| 1 | `45e85b3e` | RED | test(18-04): pin the approved schema |
| 1 | `40eef637` | GREEN (tracer) | feat(18-04): add the rating override reasons and the saved view type |
| 2 | `6908fa2b` | RED | test(18-04): require the Phase 18 refusal reasons and their delta |
| 2 | `e1d37940` | GREEN | feat(18-04): publish the Phase 18 refusal reasons and the cell conflict and error shapes |
| 3 | `71c6b7d8` | RED | test(18-04): require the risk table mode on the analyst read |
| 3 | `823c91bc` | GREEN | feat(18-04): publish whether the analyst may edit the risk table and why not |
| 3 | `0de93147` | fix | fix(18-04): type the parity case's released analyst instance as a record |

## Verification

Each `<automated>` verify was extracted byte for byte by `$S/18-04-make-verifies.js` into `$S/18-04-T<k>-verify.sh` (sha256: T1 `98c4d4f8…`, T2 `749e8bb6…`, T3 `078184c7…`). Each ran with bash from the root after `source "$S/node24.sh"`, detached (`setsid`), on the committed tree, with the listener probe empty. Task 1's precondition (form 11's two checks) was extracted the same way and exited 0 before any schema change.

| Run | Log | Exit | Tests | Pass | Fail | Skip | Duration |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Task 1 precondition (form 11) | — | **0** | — | — | — | — | <1 s |
| Task 1 RED (targeted) | `18-04-T1-red.log` | 1 | 5 | 0 | 5 | 0 | 20 s |
| Task 1 verify | `18-04-T1.log` | **0** | 5 | 5 | 0 | 0 | 25 s |
| Task 1 tracer gate (the verify rerun end to end) | `18-04-T1-tracer-gate.log` | **0** | 5 | 5 | 0 | 0 | ~25 s |
| Task 2 RED (backend targeted; web file) | `18-04-T2-red.log`, `18-04-T2-red-web.log` | 1; 1 | 61; 322 | 54; 301 | 7; 21 | 0; 0 | 20 s; — |
| Task 2 verify | `18-04-T2.log` | **0** | web 334; backend 62 | 334; 62 | 0; 0 | 0; 0 | 25 s |
| Task 3 RED (backend targeted; web parity) | `18-04-T3-red.log`, `18-04-T3-red-web.log` | 1; 1 | 8; 290 | 5; 289 | 3; 1 | 0; 0 | 19 s; — |
| Task 3 verify, run 1 | `18-04-T3.run1.log` | 2 | web 290 (passed) | — | — | — | 20 s |
| Task 3 verify, run 2 | `18-04-T3.log` | **0** | web 290; backend 81 | 290; 81 | 0; 0 | 0; 0 | 75 s (06:02:41Z to 06:03:56Z) |

- **Task 3 run 1** ended EXIT=2 at `pnpm --dir apps/csrm typecheck` (TS2339 in the parity case, Deviation 2), with every test before it passing. That was one genuine failure, fixed in `0de93147`; run 2 passed.
- **Task 3 run 2, step by step:** preamble, probe, base and segments passed; `api:check` showed no drift; parity 290 of 290; `typecheck` was clean; `check-semantic-styles.mjs` found 0 violations; `grading:build` and the tests' tsc passed. Form 6's 18-04 list (`risk-table-schema.integration`, `conflict-reasons.unit`, `participant-read.integration`, `contract-catalogue.integration`) ran 81 tests: 81 passed, 0 failed, 0 skipped, 55.3 s. `assessmentEditability` is defined and used in the file, the delta holds `RiskTableMode`, the 129 and both digests are present, the earlier deltas are unchanged, and the tree is clean.
- **Task 1's checks** (in its verify): the content-type freeze since the base lists exactly `csrm-risk/schema.json` and `csrm-saved-view/schema.json`; the generated-types diff since the base names `contentTypes.d.ts` only and nothing is left uncommitted; `config/middlewares.ts` is unchanged since the base; `database/migrations/` is empty; `csrm-saved-view` holds only `content-types`; the tree is clean.
- **Extra runs (outside the verifies, not scored):**
  - **Before Task 3's GREEN:** `grading:build` first, then form 6's 18-04 list plus the guard and analyst-shape files the change reaches (`assessment-guard.unit`, `assessment-workflow.unit`, `contest-rules.unit`, `response-rounds.unit`, `acceptance-schema.integration`, `response-schema.integration`, `assessment-workflow.integration` and `authorization-matrix.integration`).
    - The first run, without the matrix, found 6 failures in `assessment-workflow.integration`: its analyst detail key pin, and five cascades from it (Deviation 1).
    - After the fix: 463 tests, 463 passed, 0 failed, 0 skipped, 166 s (`18-04-T3-green-pre2.log`, EXIT=0).
  - **The full web suite:** 292 files, 8,631 tests, 8,631 passed, 0 failed, 0 skipped, 37 s (`18-04-T3-web-full3.log`, EXIT=0). Two earlier runs found the fixture gaps in Deviation 1.
  - **Task 2 before its GREEN:** `refusal-copy.test.ts`, `export-refusal-copy.test.ts` and `conflict-reasons.test.ts`, 721 of 721.
- **Route bytes:** no 18-04 verify measures routes. The web reason list is client-loaded and the requests route had 687 bytes left, so I ran a diagnostic targeted desktop `performance.spec.ts` on the committed tree after Task 3, detached, after the probe (`18-04-perf.log`; 14 passed, 1.5 min; tree clean after). Every route was measured after `T0` and is within its limit:
  - `/app/risks/{documentId}` as the Security Analyst: 271,372 (295,000);
  - `/app/requests/{documentId}` as the Requestor: 299,316 (300,000; 684 left, +3 on 18-03's 299,313);
  - `/app` as the Requestor: 234,539 (300,000);
  - `/app/review/assessments/{documentId}` as the Security Analyst: 395,243 (455,000);
  - `/app/assessments/{documentId}` as the Requestor: 281,375 (300,000);
  - `/app/assessments/{documentId}/history` as the Requestor: 241,581 (300,000).
- **The mid-phase Strapi rule (ruling 5):** form 6's targeted lists only. No full Strapi suite ran, and no Playwright suite ran, as the plan says.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Four test files the new required analyst key reaches**
- **Found during:** Task 3, before its GREEN commit (the wider targeted run and the full web suite).
- **Issue:** `riskTableMode` is required on the analyst detail, so four tests broke:
  - `assessment-workflow.integration`'s exact key pin of the analyst detail failed, and five later cases cascaded from it;
  - web fixtures typed or parsed as the analyst detail lacked the field: 4 typecheck errors, then 9 test failures.
- **Fix:**
  - `"riskTableMode"` joins the backend key pin, with an assertion that a draft reads editable;
  - the shared `src/test/analyst-acceptance-fixtures.ts` gains the editable mode, in the form 17.2 used for its contest facts;
  - `assessment-service.test.ts` passes it in its hand-built acceptance block;
  - `released-assessment-route.test.ts` deletes it with the other analyst-only keys when deriving a participant detail.
- **Files modified:** `apps/backend/tests/assessment-workflow.integration.test.ts`, `apps/csrm/src/test/analyst-acceptance-fixtures.ts`, `apps/csrm/src/features/assessments/assessment-service.test.ts`, `apps/csrm/src/features/assessments/released-assessment-route.test.ts`.
- **Commit:** `823c91bc`.

**2. [Rule 1 - Bug] The parity case named the wrong parser, then mistyped its instance**
- **Found during:** Task 3.
- **Issue:** the RED case also checked `getAssessment`, which parses the legacy `AssessmentDetailResponse`, not the analyst read. The analyst-actor maximal instance also needs the released facts, as the existing withdrawal case adds. My fix then narrowed `generated.data`'s type, so Task 3's verify run 1 ended EXIT=2 at typecheck (TS2339).
- **Fix:** the case reads the analyst-actor parser only, on a released instance (in `823c91bc`), and types the instance as a record (`0de93147`). Run 2: EXIT=0.
- **Files modified:** `apps/csrm/src/features/contract-response-parity.test.ts`.
- **Commits:** `823c91bc`, `0de93147`.

**3. [Rule 3 - Blocking] The earlier phases' reason-order tests shift past Phase 18's**
- **Found during:** Task 2's RED.
- **Issue:** on both sides, 17.2's tests asserted that its eight reasons close the list, and the 19, 17 and 17.1 slices counted back from the end.
- **Fix:** each slice subtracts Phase 18's 12 first, and 17.2's case now reads "directly before Phase 18's". Expected values are unchanged; this is what 17.2 did to 17.1's tests.
- **Files modified:** `apps/backend/tests/conflict-reasons.unit.test.ts`, `apps/csrm/src/lib/api/conflict-reasons.test.ts`.
- **Commit:** `6908fa2b`.

**4. [Process] Task 3's implementation was drafted before its RED test**
- **Issue:** I began editing `assessment-workflow.ts` and `assessment-scope.ts` before writing Task 3's tests.
- **Fix:** I copied both files and their diff to `$S/18-04-T3-park/` and restored them to HEAD (my own uncommitted work, no stash). Then I wrote and ran the RED (3 of 8 fail), committed it as `71c6b7d8`, and copied the files back; the restored diff was byte-identical to the parked one. The commit history is RED before GREEN.

**5. [Form 7 ordering] The delta constant lands with the RED**
- **Issue:** the plan's RED adds the delta's presence assertion, which needs the constant. Form 7 says the delta is created "in the commit that first changes the specification".
- **Fix:** the constant, `phase18DeltaMissing` and the assertion are in `6908fa2b` (RED). The strips, both innermost chains, the bearer set, `phase18BeforeImages`, the removal test and the fixture are in `e1d37940`, the first specification change. The invariant form 7 protects holds: no commit has a Phase 18 key in the specification without its strip. The gate's `closed-deltas` group reads HEAD only.

## Executor decisions (pending the pilot's confirmation)

1. **The tracer's gate.** Both auto flags read false, but the brief's stops list no tracer checkpoint. As 18-02 and 18-03 did, the gate is Task 1's verify rerun end to end (EXIT=0, 5 of 5).
2. **Legacy reasons through the Document Service.** Record 3 publishes the override reasons on the analyst read from 18-06, so Task 1 reads the stored nulls through the Document Service, and proves the analyst detail still answers for the legacy risk.
3. **The delta's first commit** is the RED, with its strips in the first specification change (Deviation 5).
4. **The new schemas' bounds:**
   - `RiskCellConflict.base` and `current` take string, number, boolean or null, 18-02's `RiskBaseValue`;
   - `riskId`, `newRowKey` and `field` are 1 to 64 characters, 18-02's parser bound;
   - `changedBy.displayName` is at most 255.
   The four components sit after `ContestPointLimitErrorResponse`, and `RiskTableMode` after them.
5. **The reason descriptions** in the specification are API text in 17.2's form (status, code, why). They are not user-facing copy: the web's refusal sentences come with each serving plan, under the approved UI-SPEC.
6. **An absent identity fails closed.** The detail computes the mode for `identityDocumentId(ctx) ?? ""`, so a request with no resolved IdamBox User gets the guard's 400, never an editable mode. Authorization makes that case unreachable today.
7. **Round fixtures.** The mode test writes the open response and acceptance rounds as round documents, the facts `loadOpenResponseRound` and `loadOpenAcceptanceRound` read. It does not drive "Submit final assessment" end to end; 17.1's own tests cover that path.
8. **`RiskTableMode` exported as a type** from the client-loaded `assessment-schema.ts`, erased at build, for 18-05's table.
9. **A wider pre-commit targeted run** beyond form 6's list, covering the guard's own tests and the analyst-detail readers including the authorization matrix, because Task 3 refactors the one guard. Ruling 5 is unchanged: no full Strapi suite ran.
10. **A diagnostic route measurement** after Task 3: all six routes are within their limits, and the requests route has 684 bytes left.

## Known Stubs

None. The four error components and `RiskTableMode` are published ahead of their operations by design (record 3, "The specification's new components (18-04 onward)"): 18-07 serves the bulk change that returns the two errors, and 18-05 presents the mode.

## Threat Flags

None. No new endpoint, auth path, grant or file access. The threat register's mitigations hold:
- **T-18-08:** the precondition, the freeze check and the committed generated types.
- **T-18-09:** `middlewares.ts` is unchanged.
- **T-18-10:** the mode is the guard's own answer, and every write still runs the guard.
- **T-18-62:** innermost strips, with the 129 and the digests unchanged.

## TDD Gate Compliance

For every task, the RED (`test(18-04)`) commit comes before its GREEN (`feat(18-04)`): `45e85b3e` then `40eef637`; `6908fa2b` then `e1d37940`; `71c6b7d8` then `823c91bc`. `0de93147` is a test-only fix after Task 3's GREEN. No refactor commit was needed.

## Next

18-05: the Risks route with the risk table, and its spike checkpoint at Task 3.

## Self-Check: PASSED

Every created file exists:
- `apps/backend/src/api/csrm-saved-view/content-types/csrm-saved-view/schema.json`;
- `apps/backend/tests/risk-table-schema.integration.test.ts`;
- `apps/backend/tests/fixtures/phase18-contract-before.json`.

All seven commits are on `csrm`: `45e85b3e`, `40eef637`, `6908fa2b`, `e1d37940`, `71c6b7d8`, `823c91bc` and `0de93147`. The base line above matches `18-01-SUMMARY.md`.
