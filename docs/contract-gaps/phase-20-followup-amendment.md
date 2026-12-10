# Phase 20 follow-up amendment (open)

Written on 2026-12-02 by the Phase 20 worker, from the pilot's rulings on `20-REVIEW.md` (`.planning/workstreams/csrm/phases/20-oversight-registers-and-post-release-tracking/20-REVIEW-DISPOSITION.md`).

**Status: OPEN, placed.** Nothing here is approved or implemented. Phase 21's plan check (iteration 2, 2026-12-03) placed each item; see "Placement" below. Until an item is built, Phase 20's interim behaviour stands. There is no item 8: the pilot's ruling numbered the new item 9.

## Affected Workstreams

- **`csrm`** (`apps/csrm`) reads every operation and type below.
- **`lms`** (`apps/lms`), **`iam`** and **`demo`** read none of them. No lms source calls these operations. lms's generated mirror of the shared specification (`apps/lms/src/lib/api/generated/schema.d.ts`) carries their types and regenerates with the amendment, with no change in meaning for lms.
- The shared backend's change stays backward compatible: every item adds an optional field, a nullable field or an enum value, or changes a description. None removes or renames anything.

## Items

| # | Review finding | Interim behaviour (Phase 20) | Proposed contract change | Types and operations |
|---|---|---|---|---|
| 1 | WA-05 (option a) | The `Accepted` figures count what `treatmentAction=Accept` lists (pilot ruling 1, which reverses 20-11's decision 4). An acceptance not confirmed shows its review state on the list. | A register filter value for confirmed acceptances only, for example `decisionReview=confirmable`, with the `Accepted risks` built-in view and the Accepted figures linked to it. | `GET /v1/risks` (the register query's `decisionReview` enum); the `risk-register` saved-view filters; the risk-exposure and dashboard figures. |
| 2 | WA-07 (option a) | The High and Critical row keeps `No target date` and the target date (pilot ruling 2). | Serve the governing date, `COALESCE(treatmentResolveDate, targetDate)`, on the dashboard's High and Critical rows, as a new optional field, sorted by it. | The dashboard read's `DashboardRiskRow`. |
| 3 | BT-03 | Reopening an earlier release stored Complete with no completion facts is decided on its state alone. The web sends the fixed instant `1970-01-01T00:00:00.000Z` as `base.completedAt` when none is served (pilot ruling 4). | `base.completedAt` becomes nullable in `TreatmentReopeningRequest`. | `POST /v1/risks/{riskId}/treatment/reopening`. |
| 4 | WT-02 | The web derives the decision reviewer for display from the live residual rating, through its own copy of the appetite rule. A parity test holds it equal to the backend's rule. The server stays the authority (pilot ruling 6). | Serve `reviewerPart` and `reviewerName` on the owner read's and the register detail's decision review. | `GET /v1/my_risks/{riskId}`; `GET /v1/risks/{riskId}` (analyst detail, `decisionReview`). |
| 5 | BA-12 | The code serves suggestions from the requests the caller raised (record 1's rule; pilot ruling 8). | The catalogue's description of the suggestions FunctionApi reads "the requests the caller raised", not "may read". | `docs/references/idambox-csrm-role-function-api-catalogue.json` and its bootstrap copy (`request_field_suggestions`). |
| 6 | WT-12 | The owner page's `Risk details` shows what the owner read serves, with the Overridden note and the Decision block. | Serve the risk's category, Risk Type and mitigation controls on the owner read, so §3.1 item 6 is complete. | `GET /v1/my_risks/{riskId}` (`OwnerRiskRead`). |
| 7 | U20-01 (20-UI-REVIEW) | The decision review shows the last confirmation only (WT-13), `Last confirmed by {name} · {part} · {date}`, and no `Earlier reviews ({k})` toggle (pilot ruling of 2026-12-03). The decision review serves one history row (`lastConfirmation`). The history reads hold the `decision-reviewed` rows, but their query is closed to `page` and `pageSize`, and neither page reads them on first load, so `{k}` cannot be shown when the toggle renders. | Serve the decision's earlier reviews on the decision review, newest first: each review's outcome, reviewer, part, instant and rationale, and their count. §5's toggle and its entries then render from the page's own read. | `GET /v1/my_risks/{riskId}` (`OwnerRiskDetail.decisionReview`); `GET /v1/risks/{riskId}` (analyst detail, `RiskDetail.decisionReview`). |
| 9 | BT-05 (BE1's executor decision) | An analyst act on a withdrawn risk is refused 409 `RISK_WITHDRAWN`. The reason is in the enum, but the operations' descriptions do not list it. | Each operation that returns it says so in its description (added by the pilot's ruling of 2026-12-03, P20-E11). | `POST /v1/risks/{riskId}/close`, `/reopen`, the residual review and the control delivery (the analyst acts whose `stateRefusal` returns it, `risk-people.ts`). |
| 10 | Phase 21 G-6 (pilot, 2026-12-03) | The core request delete refuses 409 `REQUEST_HAS_ASSESSMENT` (Phase 16) and, from Phase 21, `REQUEST_HAS_STAGE_HISTORY`, documented by their reason values and the records only. | The core delete's description lists every 409 it returns, if iam's and lms's digests allow; otherwise record why it cannot and leave it to the operator. | The core delete on `/csrm-assessment-requests/{id}` in `specification.json`. |
| 11 | 21-09 executor decision 5 (pilot, P21-E5, 2026-12-04) | The report-records read's published wording says a human analyst reads "every value"; the code admits a human Security Analyst to every request except another person's draft. The code is right; the words over-state it. | The records operation's description states the exception (another person's draft is never read), in the same words the queue's and request reads use. Documentation only: no schema, grant or behaviour change. | `GET /api/v1/reports/{reportKey}/records` in `specification.json`. |
| 12 | 21-16 deviation (pilot, P21-E10, 2026-12-05) | The report operation's description still says "Only assessment-throughput takes a query parameter"; since 21-08 to 21-16 other report keys take `period` and scope parameters. | The description lists which report keys take which query parameters, matching the served behaviour. Documentation only: no schema, grant or behaviour change. | `GET /api/v1/reports/{reportKey}` in `specification.json`. |

## Rules for the amendment
- The specification, the web's generated `schema.d.ts`, `served-operations.json` and both catalogue copies change together, through `PHASE20_CONTRACT_DELTA`'s successor and its before-images.
- The bearer count 129 and iam's and lms's digests stay unchanged.
- Each item is proven test-first where it is built, and the interim code it replaces is removed in the same plan.

## Placement (Phase 21 plan check, iteration 2, 2026-12-03)

Decided by the Phase 21 worker under the pilot's delegation (21-PLAN-CHECK.md, iteration 2, ruling 17); **confirmed by the pilot on 2026-12-03** at 21-01's G-6 checkpoint, with item 10 added for Phase 22. Each built item is approved through Phase 21's own records at 21-01's G-6 checkpoint and proven test-first in its plan, and its interim code is removed in the same plan.

| Item | Placed in | Reason |
|---|---|---|
| 1 | Built in Phase 21: 21-12 (the register's `decisionReview=confirmed` value and the `Accepted risks` view), 21-15 (the dashboard's Accepted figure) and 21-16 (the risk-exposure Accepted figures; the review-state table keeps `Not confirmed` as its own row) | Those plans already change the register query and recompute the Accepted figures. Option (a) is the end state ruling 1 routed here; it supersedes P20-E8's interim. |
| 2 | Built in Phase 21: 21-15 (`DashboardRiskRow.governingDate`, sorted by it, through `treatment-due-state.ts`) | 21-15 edits exactly the dashboard read, its schema and its presentation. |
| 3 | Phase 22's fresh plan check | No Phase 21 plan touches the treatment acts. The `1970-01-01T00:00:00.000Z` sentinel keeps its test and code comment (P20-E11, BT-03). |
| 4 | Phase 22's fresh plan check | No Phase 21 plan touches the owner read or the risk detail; the web's parity test holds the interim. |
| 5 | Built in Phase 21: 21-09 (both catalogue copies) | 21-09 already edits both copies. |
| 6 | Phase 22's fresh plan check | Phase 22 builds the configurable lists that Risk Type and category read from. |
| 7 | Phase 22's fresh plan check | Owner and analyst risk detail; no Phase 21 surface. |
| 9 | Built in Phase 21: 21-09 (the four analyst acts' descriptions, with before-images) | Description text carried with 21-09's contract commit. |
| 10 | Phase 22's fresh plan check | Added by the pilot at Phase 21's G-6; Phase 21's plans never edit the core delete description (form 7). |

**A recorded deviation for the pilot:** Phase 21 never regenerates `apps/backend/tests/fixtures/phase20-contract-after.json` (BX-13). Form 7 never edits a closed delta's fixture, so 21-07 rewires BX-13's reads through `withoutPhase21Specification` and `withoutPhase21Catalogue`, and Phase 21's before-images restore the nodes it changes. This supersedes the "regenerate" note in `20-REVIEW-DISPOSITION.md`.

## Phase 22 amendment (2026-12-06): the placement of items 3, 4, 6, 7, 10, 11 and 12

Decided in Phase 22 (22-CONTEXT; 22-PLAN-CHECK iteration 2, rulings 1 to 35) and written on 2026-12-06 by plan 22-01, before any code changes it. 22-PLAN-CHECK iteration 2's rulings 11 to 14 and 32 place each item Phase 21 left to Phase 22. This record's own text above is unchanged except as this section states.

| Item | Phase 22 plan | Why |
| --- | --- | --- |
| 3 (BT-03: nullable `base.completedAt` in `TreatmentReopeningRequest`; the web's `1970-01-01T00:00:00.000Z` sentinel) | 22-06 | Its first contract-extending plan after 22-05; the sentinel and its comment go in the same plan (ruling 13). |
| 4 (WT-02: serve `reviewerPart` and `reviewerName`) and 17.1 WD-11 (the approver-needed fact) | 22-26 (wave 7, after 22-07) | Once the appetite is the Admin's, the web's copies of the rule drift from Strapi; 22-26 serves both and deletes `decisionReviewerOf`, its parity test and fixture, and the hard-coded bands (rulings 11 and 32). |
| 6 (WT-12: the owner read's `category`, `riskType { id, name, isActive }` and mitigation controls) | 22-09 (Strapi), 22-22 (web) | 22-09 builds Risk Type retirement, which the owner read's Risk Type reflects (ruling 12). |
| 7 (U20-01: the decision reviews' earlier reviews, newest first, with their count) | 22-09 (Strapi), 22-22 (web) | The same reads as item 6 (ruling 12). |
| 10 (the core delete's 409s `REQUEST_HAS_ASSESSMENT` and `REQUEST_HAS_STAGE_HISTORY` in its description) | 22-03 | Its contract commit, through `PHASE22_CONTRACT_DELTA` with before-images, so the legacy digest is unmoved; if the digest cannot be kept by the strip, item 10 is recorded and left to the operator, and the executor stops for the pilot (ruling 14). |
| 11 (the records read's exception: another person's draft is never read) | 22-03 | Documentation only, in the same contract commit (ruling 14). |
| 12 (the report read's parameters by report key) | 22-03 | Documentation only, in the same contract commit (ruling 14). |

Each item is approved through this amendment at 22-01's G-6 checkpoint and proven test-first in its plan, which removes the interim code it replaces. The UI copy for items 4, 6 and 7 is the 22-UI-SPEC's pilot amendments, items 1 to 3. The record's status stays OPEN until every item is built.

### Affected Workstreams

- **`csrm`** is the only workstream whose application calls the operations this amendment changes.
- **`iam`, `lms` and `demo`:** record 1's four greps of 2026-12-06, at `1996b77b` (`docs/contract-gaps/phase-22-admin-role-and-access-review.md`, "Affected Workstreams"): grep B, Phase 22's own names, printed nothing over any of the three (exit status 1 each); the direct callers another workstream owns name no Phase 22 path or moved write; the showcase grep printed two demo scenarios, which record 1's position (1) covers.
- **This amendment's reach:** additive and documentation-only contract changes through `PHASE22_CONTRACT_DELTA`; `USER_BEARER_OPERATION_COUNT` 129 and both digests unchanged; lms's generated client drifts until lms regenerates it.

Phase 22 amendment status: **approved by the pilot on 2026-12-06** (G-6). P22-E2 (22-PLAN-CHECK), after P22-E1's requested changes (`f79a8d906`, `97b597022`). Checked against the JDL, `specification.json` and both catalogue copies, AGENTS.md, CONTEXT.md, PROJECT.md's shared-backend rule (Affected Workstreams: csrm reads; lms counts and realm user count, iam realm re-pin after drift proof and its test exception, demo's showcase Admin persona; each notified by 22-04's notice), 22-CONTEXT and NEXT-WAVE-DECISIONS (G-3, G-20), with an independent read-only review.
