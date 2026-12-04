# Phase 17.1: Release and Close

## Change

This record amends `docs/contract-gaps/phase-04-composite-release-fact.md` ("Transitions and irreversibility", "Release-readiness contract" and "Requestor visibility and projections"); its dated amendment there summarises this record. It changes the release transition and the released predicate, not the schema: `closed` is already in `CsrmRequestStatus` and in the Strapi enumeration, and the assessment's own `closed` stays unused (D-01 item 5; G-13).

- **Release closes the request.** From this phase on, the existing release operation moves the owning request to `closed`, not `approved`. It runs from assessment `in-review` and request `under-review` with an open acceptance round in which every active risk is decided (record 2, "Decisions"). `closed` is the release state of every release from this phase on.
- **`approved` stays valid only for requests released before this flow.** No path writes request `approved` any more; v1's transition retires with no second release path (D-46).
- **The composite fact otherwise holds.** An assessment is released if and only if `assessmentStatus` is `approved`, `approvedBy` holds the releasing Security Analyst and `approvalDate` is a valid server timestamp; the triple and the owning request status are written in one transaction, and every partial combination, or a mismatch with the owning request status, fails closed and is not released. The owning request status that completes the fact is now `approved` (released before this flow) or `closed`.
- **What it reverses** (D-04): Phase 4's "`closed` is not a release state and Phase 4 defines no transition to it"; v1's release readiness per risk, which moves to submission readiness and the decision ("Readiness"); and decision 16's "Released" request label, which now covers only requests released before this flow, a request released under it reading "Closed" (17.1-UI-SPEC X-42: neutral, `LockKeyhole`, because a terminal state is neutral).

The dated amendment to `docs/contract-gaps/phase-19-exports-and-export-log.md` records the released predicate's widening in Phase 19's one place and the decision's reach into the export and the report.

## Release and Close

**The operation, in place** (D-42; Orchestrator Confirmation). `POST /api/v1/risk_assessments/{assessmentId}/release` keeps its URL, its operationId `release-risk-assessment`, its FunctionApi `function.risk_assessments.risk_assessment_details.api.08` and its `HUMAN_ANALYST_ONLY_OPERATIONS` membership, with its refusal sentence `CSRM assessment release requires a human Security Analyst.` unchanged. The FunctionApi is renamed `Release Risk Assessment and Close Request`, with a description that says it releases the assessment read-only to its participants and closes the request (D-60), in both catalogue copies.

**The body** `{ roundNumber, lastDecisionId }` (Orchestrator Confirmation; research Pitfall 26), parsed closed (400 on anything else): `roundNumber` an integer of at least 1, the acceptance round the analyst saw; `lastDecisionId` the documentId of the newest decision row of that round, which the analyst detail serves as `acceptanceRound.lastDecisionId`. Together they close the last-revision race: a decider revising while the analyst confirms can never have their newer act released unseen.

**Who.** The assigned analyst only, through Phase 13's `assertAssignedAnalyst` (409 `REQUEST_UNASSIGNED`, 403 `NOT_ASSIGNED_ANALYST`, 403 `OWN_REQUEST`), never a named risk owner or executive approver of the assessment (`ACTOR_IS_RISK_OWNER`, `ACTOR_IS_EXECUTIVE_APPROVER`; G-11). A reassignment during the round passes the act to the new assignee, whose confirmation is their own attestation (D-24).

**The confirmation** (G-4; ASSESS-25 criterion 1) says what it does: the assessment becomes read-only for everyone, the request closes, each risk takes its decision, and the next review date.

**The order, in one transaction** under the assessment's serialisation and row lock (`withAssessmentLock`), never through the editable guard, because the round is open by design:

1. `assertAssignedAnalyst`;
2. the assessment still mutable (`ASSESSMENT_NOT_MUTABLE`), its request present (`ASSESSMENT_RECORD_UNAVAILABLE`) and still `under-review` (`ASSESSMENT_CHANGED`);
3. the caller not named on a risk of the assessment (the G-11 refusal);
4. an open acceptance round, otherwise 409 `RELEASE_NOT_READY` with the `acceptanceRoundOpen` key;
5. `roundNumber` the open round, otherwise 409 `ACCEPTANCE_ROUND_CHANGED`;
6. the newest decision row of the round `lastDecisionId`, otherwise 409 `DECISION_CHANGED`;
7. release-and-close readiness re-evaluated over each active risk's valid decision, with its fingerprints re-checked against the risk as loaded in the transaction ("Readiness"), otherwise 409 `RELEASE_NOT_READY` with `details.risks: [{ riskId, riskNumber, waitingOn }]` in `ReleaseNotReadyErrorResponse`;
8. the writes: the assessment `approved` with `approvedBy` (the releasing analyst), `approvalDate` and `assessmentDate`, and the request `closed` (G-13); the acceptance round closed as `completed` with `closedBy` and `closedAt`; each active risk's JDL fields from its valid decision, each with its Phase 16 risk history event, source `decision` ("The Decision's Reach"); `nextReviewDate`; and `assessment-released` to every participant, worded at read time with the closed lead (record 2, "Notifications"); releasing reads the assigned analyst's unread `decision-recorded` for the round.

It then re-reads the record and confirms the release, as today's release does; when the re-read cannot confirm it, it answers 409 `RELEASE_NOT_CONFIRMED`. A forced failure after the last write leaves everything unchanged. Every refusal leaves persistence deep-equal. **Reversibility: one-way**: a closed request with an immutable released record.

**After release** the whole assessment aggregate stays immutable (Phase 4; decision 9), the decision rows included: any mutation, decision or revision is refused with 409 `ASSESSMENT_NOT_MUTABLE`. Phase 20 tracks the treatment from the released fields.

### Amendment (2026-11-15): the token of a round that holds no decision row

Code review BW-01; 17.1-PLAN-CHECK ruling 40. A recall that voids nothing (an edit to an assessment field only, G-15) opens a round in which submission writes no decision row, and every risk stands decided by its earlier act. The analyst detail then serves `acceptanceRound.lastDecisionId` as `null` (`AcceptanceRoundSummary.lastDecisionId` is already `string | null`), while the body above took only a string. So release and close was impossible, 400 for `null` and 409 `DECISION_CHANGED` for any string, although readiness read `ready`. The token keeps this record's meaning, "the newest decision row of that round", and states the empty case. Where "The body" and step 6 of the order above say otherwise, this amendment wins:

- `ReleaseAndCloseRequest.lastDecisionId` becomes `string | null` (1 to 255 characters when a string), and the key stays required: a body without it is still 400.
- `null` is accepted only when the open acceptance round holds no decision row.
- A string is compared exactly with that round's newest row.
- Any mismatch either way is 409 `DECISION_CHANGED`. The last-revision race stays closed: a decider who acts during the confirmation creates a row, so `null` then fails.
- The web sends the served value, `null` included, and the round panel's short-circuit to v1's retired sentence goes.

Affected Workstreams: the change widens one Phase 17.1 body schema in `docs/references/specification.json`. That schema is already a key of `PHASE17_1_CONTRACT_DELTA` and did not exist at `PHASE_17_1_BASE`, so it needs no before-image. It adds no path, operation, grant, reason or status. `USER_BEARER_OPERATION_COUNT` and both digests stay byte-identical, and lms's two transport tests and their counts do not move. `apps/csrm/src/lib/api/generated/schema.d.ts` is regenerated in the same commit, and the type only widens.

Amendment status: **approved by the pilot on 2026-11-15** (G-6; 17.1-PLAN-CHECK ruling 40). What the pilot checked: `ReleaseAndCloseRequest.lastDecisionId` in `docs/references/specification.json` is `["string", "null"]` with the key still required, and its description states the rule; the token keeps this record's meaning, the newest decision row of the round, so the last-revision race stays closed (a decider who acts during the confirmation creates a row, and `null` then fails with 409 `DECISION_CHANGED`); the change adds no path, operation, grant, reason or status, and leaves `USER_BEARER_OPERATION_COUNT` and both digests byte-identical; no other workstream calls the operation with this body (record 3's direct-caller grep: lms's two tests name only the release literal); AGENTS.md's non-negotiables hold, because release and close stays the assigned human analyst's confirmed act and no AI or service identity releases.

## The Released Predicate

**One place** (D-45; Phase 19's D-14, as Phase 17 widened it to participants). The released half of Phase 19's record-read check, `apps/backend/src/api/csrm-assessment/services/released-assessment-read.ts`, accepts an owning request in `approved` or `closed`: `RELEASED_ASSESSMENT_FILTERS`' request clause becomes `$in: ["approved", "closed"]`, its SQL twin (`RELEASED_ASSESSMENT_SQL`, read through `whereAssessmentReleased`) and the in-memory guard `isReleasedAssessment` change in the same commit (research Pitfall 15), and `findReadableAssessment` and `findReadableReleasedAssessment` follow. The released detail, its Risks and control implementations, "My risk assessments" and its rating summary, the released-assessment export and the A4 report all follow with no change of their own (G-13; ASSESS-25 criterion 3).

**The reader inventory** (research "The released predicate: reader inventory", checked against HEAD on 2026-11-08):

| Reader | Today | Change |
| --- | --- | --- |
| `RELEASED_ASSESSMENT_FILTERS`, `RELEASED_ASSESSMENT_SQL` and `isReleasedAssessment` (`released-assessment-read.ts`) | request `approved` | `approved` or `closed`, together |
| `assessmentIsOpenable` (`apps/backend/src/api/csrm-assessment-request/services/relationship-scope.ts`) | request `approved` | through the predicate |
| The request lifecycle (`request-lifecycle.ts`) | `closed` reads the terminal "Assessment released" | `closed` reads the terminal step `closed` ("Closed"); a request released before this flow keeps `assessment-released` |
| `RELEASED_REQUEST_STATUSES`, `selectReviewQueueBucket`'s released bucket, the request status summary, `report-math.ts` | already `approved` and `closed` | none |
| Insights, the Risk Register, recent activity and the queue SQL's `assessmentReleased` | key on the assessment's own release triple | none |
| The web's released parsers (`releasedAssessmentSummarySchema`, `releasedAssessmentDetailSchema`) | check the assessment's status only | none |
| Phase 19.1's readability for assessment kinds, Phase 19's export and report, Phase 11's Home figures and quick find, Phase 13's notes and Phase 14's attachments (read-only on `closed`) | through the predicate or their own `closed` rule | each proven by a test |

The research named `releasedAssessmentQuery` and `isReleasedAssessmentForOwner` in `assessment-scope.ts`; Phase 19 gathered both into `released-assessment-read.ts`, so they no longer exist and the module's three forms above are their successors. One integration test walks a closed request through every released route (detail, Risks, control implementations, `my_risk_assessments` and its rating summary, the export, the report, the relationships, the lifecycle and the notification list) and asserts each reads exactly as for a legacy `approved` request. A request released before this flow still reads "Released" (decision 16; SC5).

## Readiness

**v1's per-risk release requirements move** (D-04, D-19, D-20, D-41). Phase 4's release readiness required, per Risk, a treatment action and a target date and, for Treat, a treatment plan, treatment owner, resolve date and a mitigation control. From this phase those move to the analyst's recommendation in submission readiness (record 2) and to the owner's decision; `reviewedBy` populated is replaced by a current review with any peer approval it needs, also in submission readiness. Phase 4's assessment fields (summary, overall rating, overall rationale, at least one Risk, each Risk's statement and ratings and owner) are submission requirements.

**Release-and-close readiness** (D-41) is its own projection in the published readiness shape, served on the analyst detail as `releaseReadiness` (the name kept, so the operation-to-readiness pairing stays obvious beside the new `submissionReadiness`): the caller the assigned analyst; assessment scope `acceptanceRoundOpen`; risk scope `decision` per active risk ("Valid decision"), with an optional `waitingOn` string array of display names added to `ReleaseReadinessRiskRequirement`. Phase 17's `noResponseRoundOpen` and `responsesDecided` stay in it (17.1-10). Phase 17.2 adds "no contest point open". A valid decision is record 2's single definition: every act of the risk's required sequence standing, not superseded and not voided, its fingerprint equal to the risk's current fingerprint under its version, and the approval naming the owner's standing decision.

**The interim review rule** (17.1-04 to 17.1-10). Between 17.1-04, which replaces the edit transition, and 17.1-10, which replaces v1 release, v1 release readiness's review check (`validateReleaseReadiness`) reads the explicit review: `reviewedAt` set, `reviewWithdrawnAt` null and `reviewedBy` set, with its key and label unchanged, so no release passes on a save-driven stamp. 17.1-10 then replaces it with release and close.

## The Decision's Reach

**The release-time field mapping** (D-43). Before release the risk's treatment fields hold the analyst's recommendation and the decision lives in its rows, which keeps the first line's decision and the second line's content apart while rounds repeat. At release each active risk's fields take its valid decision:

- **Accept:** `treatmentAction` `Accept`, `treatmentPlan` the acceptance rationale (Phase 12 D-11's convention), and `treatmentOwner`, `treatmentResolveDate` and `treatmentStatus` cleared, because an accepted risk has no treatment (G-16);
- **Treat:** `treatmentAction` `Treat`, and `treatmentPlan`, `treatmentOwner` and `treatmentResolveDate` from the decision, with `treatmentStatus` `Not Started` (G-14);
- **Critical, either choice:** `isExempted` true and `exemptionReviewDate` the decision's review date at UTC midnight (`utcDateToInstant(reviewDate)`, read everywhere by its UTC calendar date); otherwise `isExempted` false and `exemptionReviewDate` cleared.

Each change is recorded in Phase 16's risk history with the new source `decision` (the Phase 16 amendment), one event per risk, so the analyst's recommendation stays on the record. The assumption-delta invariant (17.1-10's test): every released risk's JDL treatment fields equal its valid decision.

**`nextReviewDate`** (G-13; D-36). The assessment's `nextReviewDate` (a date) at release is the earlier of the analyst's date, when set, and the earliest completing act's review date over the active risks, compared as `YYYY-MM-DD`.

**The exception fields are the executive's** (D-44). `isExempted` and `exemptionReviewDate` record the executive's exception, so from this phase the analyst's risk update and risk create refuse them on a risk of an unreleased assessment with 409 `DECISION_FIELD_NOT_WRITABLE`, the editor no longer offers them, and only release and close writes them (Phase 20 decides their maintenance after release). `treatmentAction`, `treatmentPlan`, `treatmentOwner`, `treatmentResolveDate` and `treatmentStatus` stay writable as the recommendation. The web reads 17.1-UI-SPEC §12 V6's sentence: `The exemption is recorded from the executive approver’s decision at release, so it can’t be set here.`

**The released record** (D-51, D-52) shows, for each risk, who decided, their part, the authority, the choice, the rationale, the plan, treatment owner and resolve date for Treat, the exception for Critical, and the review date, from the decision rows; the analyst's released view also shows who reviewed and who peer-approved. Because release writes the decision into the JDL fields, Phase 11 D-41's "accepted" predicate (released, open, `treatmentAction` Accept) means a valid Accept decision for every risk released under this flow, with no join; risks released before it keep D-41's rule.

## What This Change Does Not Add

- **No unrelease or reopen**: release and close is irreversible (Phase 4; decision 9).
- **No separate close step**: one operation releases and closes.
- **No use of the assessment's own `closed`**: it stays unused (G-13).
- **No served `submit_for_approval` or `approve`.** The catalogue's reserved `.api.06` `submit_for_approval` ("Transitions the assessment from draft to in-review status.") and `.api.07` `approve` stay unserved, because serving either name would put a second meaning on a word the product reserves (root `CONTEXT.md`, "Submit final assessment": avoid "Submit for approval"). Their `docs/references/served-operations.json` reasons change to name "Submit final assessment" (`POST:/api/v1/risk_assessments/{assessmentId}/acceptance_rounds`) and release and close (`POST:/api/v1/risk_assessments/{assessmentId}/release`) (D-46).
- **No new content type, attribute or enumeration value.**

## Migration

No schema change and no data migration. Requests released before this phase keep `approved` and every read, through the widened predicate; their assessments keep their v1 treatment fields and show no decision block (17.1-UI-SPEC §8, §9). An unreleased assessment under review when this phase deploys has no acceptance round, so its next release goes through submission, decisions and release and close. `apps/backend/database/migrations/` stays empty.

## Affected Workstreams

`apps/backend` is shared by every workstream (`.planning/PROJECT.md`, "GSD Workstreams", "The shared backend"): `csrm` (`apps/csrm`), `iam` (no application), `lms` (`apps/lms`, which does not exist yet) and `demo` (no application; its showcase scenarios under `apps/csrm/e2e/showcase/`, kept out of CSRM's run by `apps/csrm/playwright.config.ts`'s `testIgnore`).

- **`csrm`** is the only workstream whose application calls release and close or reads the released predicate's routes.
- **`iam`** reads shared files this record changes (the catalogue, the specification, `served-operations.json`, `released-assessment-read.ts`) and none of Phase 17.1's names.
- **`lms`** names the release literal in two tests (below), which this record keeps, and reads `served-operations.json`, whose two reserved reasons change.
- **`demo`** drives `apps/csrm/e2e/showcase/02-assessment.spec.ts` against a running stack; it walks a v1 release (position (4)).

The three greps, each run on 2026-11-08 from the repository root at `a4567d38` (the pilot's `PHASE_17_1_BASE` plus planning-only commits):

- **Grep A**, the shared files Phase 17.1 changes:
  - `grep -rlE "csrm-authorization|idambox-csrm-role-function-api-catalogue|served-operations|specification\.json|conflict-reasons|eligible-person|isEligiblePerson|released-assessment-read|assessment-scope|strapi-http-harness|development-fixture-subjects|idambox-realm|risk-scale|request-assignment|notification-kinds|contract-catalogue|lms-transport-identity|lms-domain-development-people|journey-seed|showcase/02-assessment" .planning/workstreams/iam/` printed 46 files (exit status 0).
  - The same pattern over `.planning/workstreams/lms/` printed 58 files (exit status 0).
  - The same pattern over `.planning/workstreams/demo/` printed 4 files (exit status 0): phase 02's `02-CONTEXT.md` and `02-REVIEW.md` (each matching only `idambox-realm`), phase 03's `03-REVIEW.md` and `STATE.md` (each matching only `showcase/02-assessment`).
- **Grep B**, Phase 17.1's own names: `grep -rlE "csrm-risk-decision|CsrmRiskDecision|acceptance_rounds|risk_decisions|peer_approval|executive_approvers|executiveApprover|acceptanceState|reviewWithdrawn|PHASE17_1_CONTRACT_DELTA|phase17-1-contract-before|phase-17\.1-" .planning/workstreams/iam/` printed nothing (exit status 1), and the same pattern over `.planning/workstreams/lms/` and `.planning/workstreams/demo/` printed nothing (exit status 1 each).
- **The direct callers** over `apps/` outside `apps/csrm` and `apps/backend/src/api/csrm-*`: `git grep -lE "api/v1/risk_assessments/[^ ]*/(release|review|peer_approval|peer_approvers|acceptance_rounds|risk_decisions|executive_approvers)" -- apps packages docker scripts ':!apps/csrm' ':!apps/backend/src/api/csrm-*'` printed 14 files (exit status 0), all csrm's except lms's `apps/backend/tests/keycloak-identity.integration.test.ts` (:88, :98) and `apps/backend/tests/keycloak-identity.unit.test.ts` (:209) (lms 02-07). Both name only the release operation's literal `POST:/api/v1/risk_assessments/{assessmentId}/release` as a human-only operation; it keeps its URL, Function and `HUMAN_ANALYST_ONLY_OPERATIONS` membership (D-46), so both keep their outcomes unedited.

The results equal the planning-time results of 2026-11-08 at `9cf9e920`'s code (46, 58 and 4 files; nothing for grep B; 14 direct callers).

Each change this record makes to a shared file, with its backward-compatibility position (17.1-01 "Affected Workstreams"):

1. **The contract digest** (decision 2, approved; form 7). The release operation's request body, `ReleaseNotReadyErrorResponse`, the `waitingOn` field of `ReleaseReadinessRiskRequirement` and `.api.08`'s new name and description are 17.1-10's keys: the additions in `PHASE17_1_CONTRACT_DELTA`, and the modified existing keys (the readiness schema and `.api.08`) as before-images in `apps/backend/tests/fixtures/phase17-1-contract-before.json`, script-copied from the base, in `apps/backend/tests/contract-catalogue.integration.test.ts`. Phase 17.1's restoration runs before Phase 17's and 19.1's, so iam's specification digest (`e8435422…`), lms's catalogue digest (`e35454762…`) and `USER_BEARER_OPERATION_COUNT` 129 stay byte-identical and are never re-pinned. No served operation is added, so lms's transport counts (`apps/backend/tests/lms-transport-identity.unit.test.ts` :160, :165) do not move for this record; the `docs/references/served-operations.json` change (the two reserved reasons) is listed in 17.1-10's summary for the pilot to pass to lms.
4. **Demo's showcase** (decision 10, reversed by the amendment of 2026-11-08). 17.1-18 updates `apps/csrm/e2e/showcase/02-assessment.spec.ts` to Phase 17.1's flow (Bob nominates Jane as owner of every risk and submits the assessment for acceptance; Jane accepts each risk; Bob releases and closes) with the CSRM helpers 17.1 builds, keeping it compiling under the web typecheck, and demo re-runs it. No other showcase file changes. From 17.1-04 to 17.1-18 the spec walks a v1 release that cannot pass (17.1-04's interim review rule, then 17.1-10's release and close: today it calls `completeRiskForRelease` at :130 and clicks `Release assessment` at :156), and `completeRiskForRelease` keeps its exported signature throughout. The pilot carries the affected steps to the operator for demo.
5. **The conflict reasons and refusal sentences** (decision 6, approved; new decision 15). Every 409 release and close returns names a closed reason (W-1's release share, carried from Phase 10; 17.1-10), each reached through the API with persistence deep-equal and proven by plan 10-06's method. Added enum values only, appended to both closed lists and to the `reason` enums of `AssessmentWorkflowErrorResponse` and `QuestionnaireWorkflowErrorResponse`, with `ReleaseNotReadyErrorResponse`; grep B shows iam and lms reference none of them. The web's sentences, from `refusal-copy.ts`:

| Reason | Cause | Sentence |
| --- | --- | --- |
| `RELEASE_NOT_READY` | No open round, or a risk without a valid decision | 17.1-UI-SPEC V5: `Not every risk has a valid decision yet: {risk number} waits on {names}{; …}. Refresh the page to see the latest.` |
| `ACCEPTANCE_ROUND_CHANGED`, `DECISION_CHANGED` | A stale `roundNumber` or `lastDecisionId` | V5: `A decision changed since this page loaded. Refresh the page and check it before releasing.` |
| `ASSESSMENT_CHANGED` | The request is no longer under review (today's bare 409) | Record 1's: `This assessment changed. Reload and try again.` |
| `ASSESSMENT_RECORD_UNAVAILABLE` | The assessment has lost its request | Record 1's: `This assessment’s record can’t take changes, so your change wasn’t saved. An administrator needs to repair it.` |
| `ASSESSMENT_NOT_MUTABLE` | Already released | Phase 10's locked-assessment sentence (10-UI-SPEC; already approved copy), which 17.1-10 wires for the release route: the pilot's ruling at this record's checkpoint, because record 1's save-path sentence says "your change wasn't saved", which does not fit a release. No new copy. |
| `RELEASE_NOT_CONFIRMED` (new) | The re-read after release and close cannot confirm it (today's bare 409) | Proposed, new copy for the pilot's approval: `We couldn’t confirm the release and close. Refresh the page to see where the request stands.` |
| `REQUEST_UNASSIGNED`, 403 `NOT_ASSIGNED_ANALYST`, 403 `OWN_REQUEST` | Phase 13's caller rules | V3's and V1's copy with `release and close` |

`RELEASE_NOT_CONFIRMED` is the one new release reason and its sentence the one new release copy; the v1 release branch's "This assessment changed or is not ready for release. Reload and try again." retires with v1 release.

## Approval

The pilot writes the approval line; the executor never does. No schema file, catalogue entry, specification change or Strapi route change for Phase 17.1 lands before the pilot's dated approval line is written here, in `phase-17.1-review-and-peer-approval.md` and `phase-17.1-acceptance-rounds-and-decisions.md`, and in the Phase 17.1 amendments to the Phase 04, 06.8, 13, 16, 17 (rounds and participant read), 19 and 19.1 records (D-01, G-6).

Status: **approved by the pilot on 2026-11-08** (G-6). What the pilot checked: the JDL (`CsrmRequestStatus` already holds `CLOSED`, `CsrmTreatmentAction` is `Accept` and `Treat`, and no JDL entity records a decision, so `CsrmRiskDecision` competes with no JDL name); the Strapi request enumeration (`approved`, `closed`); `csrm-authorization.ts`'s release literal and `released-assessment-read.ts`'s three forms; the role-function positions (Security Analyst only for review, peer approval, executive approver naming, submit, recall, and release and close, all human-only; the decision operation and the acceptance read through the Requestor birthright, refused to the service identity; no new IdamBox Role; AI never accepts, releases or closes); AGENTS.md's non-negotiables; `17.1-CONTEXT.md`'s decisions; and each Affected Workstreams section (grep A 46, 58 and 4 files; grep B empty; 14 direct callers, of which lms's two name only the kept release literal), with every change to a shared file disclosed and backward compatible, the digests and the 129 count never re-pinned.

The pilot's rulings at this checkpoint (2026-11-08):
- (g) On the release route, `ASSESSMENT_NOT_MUTABLE` reads Phase 10's locked-assessment sentence, not record 1's save-path sentence (applied in the table above); 17.1-10 wires it and records the choice.
- (h) The release order's `ASSESSMENT_CHANGED` and `ASSESSMENT_RECORD_UNAVAILABLE` steps are approved.
- The body `{ roundNumber, lastDecisionId }` as a compare-and-set, and `RELEASE_NOT_CONFIRMED`'s sentence `We couldn't confirm the release and close. Refresh the page to see where the request stands.` (with the typographic apostrophe as written above), are approved as new copy.
- (i) The Phase 19 amendment's nine Risks-sheet columns, aligned with 17.1-12 and 17.1-UI-SPEC §9, are approved.
- Position (4): demo's showcase 02 is updated by 17.1-18 and carried to the operator for demo, as decision 10's reversal says.

## Phase 17.2 amendment (2026-11-15): contest points in release and close

Decided in Phase 17.2 (17.2-CONTEXT D-12; 17.2-PLAN-CHECK F-W3, accepted with its fix on 2026-11-15) and written on 2026-11-16 by plan 17.2-01, before any code changes release and close. This record owns release and close's numbered refusal order ("Release and Close"), so release's contest re-check is written here, not in the Phase 17.2 amendment to `docs/contract-gaps/phase-17.1-acceptance-rounds-and-decisions.md`. The contest points are in `docs/contract-gaps/phase-17.2-contest-points.md`. Where "Release and Close" step 7 and "Readiness" say otherwise, this amendment wins:

- **Step 7 gains `noContestPointOpen`.** Step 7's release-and-close readiness re-evaluation, in the same transaction and after step 6's `DECISION_CHANGED`, also requires that no contest point of the assessment is open, read under the assessment lock. An answered point that was not resolved never blocks, and points of a recalled or returned round count like any other. "Readiness"'s sentence "Phase 17.2 adds 'no contest point open'" is this key: the assessment-scope requirement `noContestPointOpen` (label `No contest point open`), which carries `contestPoints: [{ number, targetLabel }]` when outstanding on the analyst detail's `releaseReadiness`.
- **The refusal.** 409 `RELEASE_NOT_READY` gains `noContestPointOpen` in `details.outstanding`, whose `maxItems` rises from 3 to 4, and `details.contestPoints: [{ number }]`, each open point by number, beside `details.risks` in `ReleaseNotReadyErrorResponse`. Open points and risks without a valid decision are reported together in one refusal. The web's sentence is 17.2-UI-SPEC §12's W4 addition to family V.
- **Everything else stays:** steps 1 to 6 and step 8, the body `{ roundNumber, lastDecisionId }` with its amendment of 2026-11-15, the writes, the re-read and `RELEASE_NOT_CONFIRMED`. A refusal writes nothing. The analyst's next action reads "Answer {n} contest points, then release and close" when only points block release (17.2 D-13).

### Affected Workstreams

- **`csrm`** is the only workstream whose application calls release and close or reads its readiness.
- **`iam`, `lms` and `demo`**: on 2026-11-16, the contest-point record's grep A printed 33 files over `.planning/workstreams/iam/`, 125 over `.planning/workstreams/lms/` (exit status 0 each) and nothing over `.planning/workstreams/demo/` (exit status 1); its grep B printed nothing over any of them (exit status 1 each); and its direct-callers grep printed nothing (exit status 1) (`docs/contract-gaps/phase-17.2-contest-points.md`, "Affected Workstreams"). lms's `apps/backend/tests/keycloak-identity.integration.test.ts` and `apps/backend/tests/keycloak-identity.unit.test.ts` name only the operation's literal `POST:/api/v1/risk_assessments/{assessmentId}/release` as a human-only operation, which does not change: it keeps its URL, Function and `HUMAN_ANALYST_ONLY_OPERATIONS` membership, so both keep their outcomes unedited.
- **Backward compatibility:** csrm only. One added readiness key and refusal detail; every other refusal and the success path are unchanged. `ReleaseNotReadyErrorResponse` is a `PHASE17_1_CONTRACT_DELTA` key stripped whole, so it needs no before-image. `ReleaseReadinessAssessmentRequirement`, which gains the optional `contestPoints`, exists at the base and no earlier delta restores it, so 17.2-06 adds its before-image to `apps/backend/tests/fixtures/phase17-2-contract-before.json` in the commit that changes it (form 7). The iam- and lms-owned digests and `USER_BEARER_OPERATION_COUNT` 129 are unchanged, and no operation is added, so lms's transport counts do not move for this amendment.

Phase 17.2 amendment status: **approved by the pilot on 2026-11-16** (G-6). What the pilot checked: release and close's step 7 re-check, `noContestPointOpen`, which refuses with `RELEASE_NOT_READY.details.contestPoints` after step 6's `DECISION_CHANGED`. The one-way release and its human-analyst-only literal are unchanged, and no operation is added.

## Phase 20 amendment (2026-10-01): after release and close

Decided in Phase 20 (20-CONTEXT D-03 item 9, D-04, D-14 and D-17) and written on 2026-11-23 by plan 20-01, before any code changes release and close. The tracking and reviews it hands on to are in `docs/contract-gaps/phase-20-treatment-tracking.md`, and the notification in `docs/contract-gaps/phase-20-reminders-and-email.md`.

- **Release and close gains one write: `treatment-assigned`.** In its transaction, release and close notifies each treatment owner named in a Treat decision, in the app only (part `treatment-owner`), through 19.1's service. This settles this record's deferral of a notification to a treatment owner. Nothing else in release and close changes: its readiness, its lock order, its refusals and its other writes are as this record states.
- **Tracking starts at release.** Each released, non-withdrawn risk under a Treat decision has a tracked treatment from that moment, starting from its owner's Treat decision (17.1 D-43).
- **The exception fields after release** (this record's D-44 hand-off, settled). `isExempted` and `exemptionReviewDate` on a released risk are maintained by two Phase 20 acts only: a residual review that takes a Critical risk below Critical ends the exception, clearing both in the same row; a decision review that confirms an exception moves `exemptionReviewDate` with `decisionReviewDate`. Closure ends it. A residual review that raises a risk to Critical adds no exception.
- **The decision block reads through the baseline.** The released views' decision block (D-51) and every other released read take Phase 20's changeable fields from the risk's `release-baseline` row when one exists, so the released record shows the decision as released.
- **Decision rows stay untouched.** No Phase 20 act writes, revises or voids a `CsrmRiskDecision` row after release (D-46 stands); a decision review records its outcome on the risk and in its history.

### Affected Workstreams

- **`csrm`** is the only workstream whose application calls release and close or reads its decision block.
- **`iam`, `lms` and `demo`:** record 1's five greps of 2026-11-23, at `13f5f02f` (`docs/contract-gaps/phase-20-treatment-tracking.md`, "Affected Workstreams"): grep B printed nothing over any of the three (exit status 1 each), the direct callers printed only 3 csrm-owned files (exit status 0), and the showcase grep printed nothing (exit status 1). `demo`'s showcase walks this record's release and close, and reads none of the labels Phase 20 changes; its in-app notifications gain one kind for the treatment owner, which no showcase step reads.
- **This amendment's reach:** no operation, response shape, grant or content type of release and close changes; the new kind is record 2's.

Phase 20 amendment status: **approved by the pilot on 2026-11-23** (G-6). 20-PLAN-CHECK, the pilot's G-6 ruling at 20-01. The pilot checked it against the JDL (`CsrmRisk`, `CsrmTreatmentAction`, `CsrmTreatmentStatus`, the request and assessment lifecycle), `specification.json` (the operations, schemas and closed enumerations named, within `PHASE20_CONTRACT_DELTA` at note 19, with `USER_BEARER_OPERATION_COUNT` at 129 and both digests unchanged), the role-function catalogue (the Functions and FunctionAPI ids named, human-analyst-only 65 to 73), AGENTS.md (Strapi enforces every act and record scope, AI stays advisory, an unrelated Requestor gets the missing-record refusal), the shared-backend rule (the greps quoted, lms's settings 133 and served 171 to 195 disclosed, the shared mailer and its one caller unchanged), 20-CONTEXT (D-01 to D-28, with D-28 as amended and RC2-B1) and 20-UI-SPEC with its approved amendments.

## Phase 21 amendment (2026-12-03): the released transition at approvalDate

Decided in Phase 21 (21-CONTEXT D-07 and D-11, and its Orchestrator Confirmation "Time to release ends at `approvalDate`") and written on 2026-12-03 by plan 21-01, before any code calls the recorder. The stage history is in `docs/contract-gaps/phase-21-stage-history.md` (record 1).

- **Release and close writes `released`.** `releaseAssessment` writes a `released` row (cause `released-and-closed`) at `approvalDate`, the instant the release triple records, with the releasing analyst and the completed acceptance round, inside `withAssignedAnalystAct` (the request lock, then the assessment lock).
- **Time to release ends there.** Time to release runs from the request's first `intake` row, else its `submittedDate`, to `approvalDate` (D-11), for the throughput's overall and per-type medians alike; a test asserts the `released` row's `enteredAt` equals `approvalDate`.
- **Released means `approved` or `closed`** (17.1 D-45; G-13): a closed request reads `released`, and every released population in Phase 21 uses that predicate.
- **What does not change:** release and close, its readiness, its writes after release and its refusals.

### Affected Workstreams

- **`csrm`** is the only workstream whose application releases an assessment or reads the stage history.
- **`iam`, `lms` and `demo`:** record 1's four greps of 2026-12-03, at `7f275b0c` (`docs/contract-gaps/phase-21-stage-history.md`, "Affected Workstreams"): grep B, Phase 21's own names, printed nothing over any of the three (exit status 1 each), the direct callers printed nothing (exit status 1), and the showcase grep printed nothing (exit status 1).
- **This amendment's reach:** none on the contract; the rows are record 1's. lms's counts do not move for it.

Phase 21 amendment status: **approved by the pilot on 2026-12-03** (G-6). Approved with records 1 and 2 of Phase 21 (`phase-21-stage-history.md`, `phase-21-ai-job-history.md`) at 21-01's checkpoint; checked against this record's own surface, the JDL, `specification.json`, the catalogue and the shared-backend rule.
