# Phase 17.1: Review and Peer Approval

## Gap

Decision 17 (UAT-040) asks for an explicit review by the accountable Security Analyst, a record of what changed after it, and, for the most serious outcomes, a second Security Analyst's approval before the assessment goes to the people who decide on it. The frozen CSRM JDL cannot hold any of that.

- **One fact only.** `CsrmAssessment` has the relation `reviewedBy` and nothing else about a review: no time it was recorded, no withdrawal, no record of what was reviewed, and no peer approval.
- **The fact is stamped by a save, not by an act.** 06.8 D-13 (`transitionForAcceptedEdit`, behind `withMutableAssessmentMutation` in `apps/backend/src/api/csrm-assessment/services/assessment-workflow.ts`) stamps the first editor as the reviewer, keeps that reviewer through every later edit (the Phase 4 "later edits preserve the original reviewer" precedent), and regresses an edited release-ready assessment to `draft` (`releaseReady ? "draft" : "in-review"`). A reviewer of record therefore says only who edited first, and an edit after the review is visible only as the `draft` plus `reviewedBy` pairing 06.8 named as its evidence.
- **No peer approval and no policy.** Nothing records who was asked to approve, who approved or which review an approval attests, and nothing says when an approval is needed.

No existing attribute can hold these facts: `approvedBy` and `approvalDate` belong to Phase 4's composite release fact, and the assessment has no unused JSON attribute. This record is therefore a compatibility extension of the existing assessment aggregate, in the 06.1, 06.8 and Phase 13 shape: current facts the server reads, plus an append-only log beside them. It adds no entity and competes with no JDL name. It narrows or reverses, each named here (D-04): 06.8 D-04 and D-13's save-driven review and its regression (superseded by the dated amendment to `phase-06.8-questionnaire-governance-facts.md`), the Phase 4 "later edits preserve the original reviewer" precedent, and decision 17's peer approval "before release", which narrows to before submission so owners decide on peer-approved content (G-13).

## Approved Compatibility Extension

`api::csrm-assessment.csrm-assessment` gains eight optional attributes. Every relation is unidirectional (no `inversedBy`), so `api::idambox-user.idambox-user` gains nothing, as `riskOwner` and `reviewedBy` already show.

| Attribute | Type | Meaning |
| --- | --- | --- |
| `reviewedAt` | datetime | Server time of the current review, written only by "Mark reviewed". Absent means not reviewed. |
| `reviewWithdrawnAt` | datetime | Server time the current review was withdrawn, by the first content edit after it or by its Undo. |
| `reviewWithdrawnBy` | manyToOne `api::idambox-user.idambox-user` | The person whose edit (or Undo) withdrew the review. |
| `peerApprover` | manyToOne `api::idambox-user.idambox-user` | The colleague the assigned analyst asked to approve the review. |
| `peerApprovalRequestedAt` | datetime | Server time of that ask. |
| `peerApprovedBy` | manyToOne `api::idambox-user.idambox-user` | The colleague who approved. |
| `peerApprovedAt` | datetime | Server time of the approval. |
| `reviewLog` | json | Append-only, schema-versioned log of review events (below). |

The existing JDL relation `reviewedBy` keeps its name and type and is written only by "Mark reviewed".

**Expected link tables** (17.1-03's PRAGMA check on a fresh boot confirms them): `csrm_assessments_review_withdrawn_by_lnk`, `csrm_assessments_peer_approver_lnk` and `csrm_assessments_peer_approved_by_lnk`.

**The `reviewLog` envelope v1**, parsed closed:

```text
{
  schemaVersion: 1,
  entries: [
    { action: "reviewed", by, at, sections: { assessment: "<fingerprint>", risks: [{ riskId, riskNumber, fingerprint }] } },
    { action: "withdrawn", by, at, edit },
    { action: "undone", by, at },
    { action: "peer-approval-requested", by, at, approverId },
    { action: "peer-approval-given", by, at }
  ]
}
```

`by` and `approverId` are IdamBox User documentIds; `at` is ISO 8601; each `fingerprint` is the review-scope fingerprint (`sha256:` plus 64 lowercase hex) from the one fingerprint module, `apps/backend/src/csrm/decision-fingerprint.ts` (record 2, "Fingerprints and Voids"). The edit descriptor `edit` names what withdrew the review: `{ target: "assessment", kind: "fields" }`, or `{ target: "risk", riskId, riskNumber, kind }` with `kind` one of `fields`, `created`, `withdrawn`, `reinstated`, `owner`, `executive-approver`, `control-added`, `control-updated`, `control-removed`, `ai-accepted` and `response-accepted`.

**Gates read the facts only, never the log.** Every authorisation, readiness and currency decision reads `reviewedBy`, `reviewedAt`, `reviewWithdrawnAt` and the four peer facts directly. The log is narrative history and the source of "changed since review"; a damaged log can never move a review, an approval or a gate (the 06.8 posture: an access-control decision must not depend on parsing a JSON array).

## Explicit Review

**Mark reviewed** (`markReviewed`, `POST /api/v1/risk_assessments/{assessmentId}/review`; D-05) is the assigned analyst's act alone, a human Security Analyst only:

- **Who.** The caller passes Phase 13's `assertAssignedAnalyst` (`apps/backend/src/api/csrm-assessment-request/services/request-assignment-policy.ts`): the request's current assignee, still eligible at the moment of use, through the human Security Analyst grant, not the request's requestor (`OWN_REQUEST`, 403), and from Phases 17 and 17.1 not a named risk owner (`ACTOR_IS_RISK_OWNER`) or executive approver (`ACTOR_IS_EXECUTIVE_APPROVER`) of the assessment. Nobody assigned is 409 `REQUEST_UNASSIGNED`; someone else assigned is 403 `NOT_ASSIGNED_ANALYST`.
- **When.** It is offered, and accepted, once every submission requirement is met except the last two (`reviewCurrent` and `peerApproval`; record 2, "Submission and Acceptance Rounds"). Otherwise it is refused with 409 `REVIEW_NOT_READY`, with `details.outstanding: [{ scope, key, riskNumber? }]` in `AcceptanceReadinessErrorResponse`. It is refused while any round is open: `RESPONSE_ROUND_OPEN` (Phase 17) or `ACCEPTANCE_ROUND_OPEN`.
- **What it writes.** In one transaction under the assessment's serialisation and row lock: `reviewedBy` (the caller), `reviewedAt` (the server clock), `reviewWithdrawnAt` and `reviewWithdrawnBy` cleared, and a `reviewed` entry carrying the review-scope fingerprints of the assessment's own fields and of each active risk with its control implementations. It is not a content edit, so it runs with no edit transition, and it changes no assessment or request status: a review is a fact about the content, not a lifecycle state.
- **Body.** None: an object carrying any key is refused (400). The response is the analyst detail's review block.

**Undo** (`undoReview`, `POST /api/v1/risk_assessments/{assessmentId}/review/undo`, body `{ reviewedAt }`; G-4) withdraws the review the toast offered, recorded as `undone` by the reviewer. It is an action, not a `DELETE`, because it carries a compare-and-set token: when `reviewedAt` is not the current review's time, or the review is already withdrawn, it is refused with 409 `REVIEW_NOT_CURRENT`, so an Undo for an old review never withdraws a newer one. It takes the same caller rules as Mark reviewed and writes `reviewWithdrawnAt`, `reviewWithdrawnBy` and the `undone` entry in one transaction.

## The Replaced Edit Transition

`transitionForAcceptedEdit` is replaced in the same place, behind the same `withMutableAssessmentMutation` and its `transition` option, so every content path keeps running it (D-06). Its signature loses `reviewedBy` and `releaseReady` and gains the review facts and the edit descriptor, which each inner mutation function supplies, so every path names what it edited.

| Pre-edit assessment | Pre-edit request | Result | Review side effect |
| --- | --- | --- | --- |
| `draft` | `risk-assessment-drafted` | assessment `in-review`, request `under-review` | as below |
| `draft` | `under-review` (a legacy D-13-regressed row) | assessment `in-review`, request unchanged | as below |
| `in-review` | `under-review` | unchanged | as below |
| any other pair | | 409 `ASSESSMENT_CHANGED` (the refused pair, today's bare 409) | none |

- **No reviewer stamp and no regression.** No row writes `reviewedBy`, and none returns an assessment to `draft`; release readiness is no input. The legacy regressed row (`draft`, `under-review`, a reviewer) moves to `in-review` on its next edit, as the second row of today's table does, so no assessment is stranded.
- **Withdrawal on the first content edit after a review.** On any accepted row, when `reviewedAt` is set and `reviewWithdrawnAt` is null, the edit withdraws the review in its own transaction: `reviewWithdrawnAt` (the server clock), `reviewWithdrawnBy` (the editor) and a `withdrawn` entry with the edit descriptor. Later edits record nothing more in the review facts. The rule is "a recorded review not yet withdrawn", not "a current review", so the transition needs neither the assignee nor the rounds, and a review already stale (after a reassignment or a recall) is still closed honestly by the first edit.
- **What withdraws** (D-07) is exactly what Phase 16 D-23 calls a content edit: assessment and risk field edits; risk create, withdrawal and reinstatement; control implementation create, update and removal; owner nomination (Phase 17 D-42); executive approver naming (record 2); accepted AI units and suggested controls; response decisions that create a control implementation or change an owner (Phase 17 D-42); and Phase 18's bulk edits and imports, which go through the same guard.
- **What does not:** rejections, dismissals, response rejections, notes, assignment changes, naming a peer approver, recall, and the participants' decisions.
- **A peer approval falls with its review.** An approval is valid only with the review it approved ("Peer Approval and the Review Policy"), so withdrawing the review withdraws the approval with no further write (G-15: "any edit withdraws 'Mark reviewed' and a Critical peer approval").

**Reversibility: costly.** Every mutation path runs the transition.

## Changed Since Review and Currency

**Changed since review** (D-08; decision 17's "show what changed"; ASSESS-14 criterion 2). The analyst detail compares the current review-scope fingerprints with the latest `reviewed` entry, which needs only that entry, never a walk of the whole log. Once the review is withdrawn it marks "Assessment details" when the assessment's own fingerprint differs, each risk by number whose fingerprint differs, each risk added since and each risk withdrawn since, and it states who withdrew the review, when and by which edit (the `withdrawn` entry's descriptor). An edit later reverted shows the withdrawal line with no differing section: honest, because the review was withdrawn. These are analyst-only working facts (Phase 17 D-26); the participant projection never carries them.

**Currency** (D-09). A review counts for submission only while it is current, a pure function of `{ reviewedAt, reviewedBy, reviewWithdrawnAt, assignee, latestAcceptanceRoundClosedAt }` derived at read time:

- `current`: `reviewedAt` set, not withdrawn, recorded by the request's current assignee (Phase 13 D-11's recommendation, settled), and recorded after the latest acceptance round closed;
- `not-reviewed`: no `reviewedAt`;
- `withdrawn`: withdrawn by an edit or its Undo;
- `reviewed-before-reassignment`: recorded by someone who is no longer the assignee (the readiness line reads, for example, "Reviewed by Bob before reassignment");
- `reviewed-before-recall`: recorded before the latest acceptance round closed ("Reviewed before round 1 was recalled"; G-15: the analyst "must mark the assessment reviewed again, with peer approval where needed, before round n+1").

A reassignment or a recall therefore writes nothing to the review. The served readiness line carries the reason, and the web never derives it.

**Legacy facts** (D-10). `reviewedBy` without `reviewedAt` is v1's save-driven stamp, not a review: an assessment under review when this phase deploys reads `not-reviewed`, and its analyst marks it reviewed explicitly. Released assessments keep their `reviewedBy` as recorded and are never re-read under these rules. The editor's 06.8 notice "Completed review withdrawn" retires with the regression.

## Peer Approval and the Review Policy

**The review policy** (D-11; decision 17) lives in one configuration point, the new pure module `apps/backend/src/csrm/review-policy.ts`: `REVIEW_POLICY_THRESHOLDS` (`critical`, `high`, `all`, `off`), `DEFAULT_REVIEW_POLICY` (`{ peerApproval: "critical" }`), the getter `reviewPolicy()` and `peerApprovalRequirement(activeRiskRatings, policy?)`, which returns `{ required, reason }` (`critical`: any active risk's residual rating is Critical, decision 17's default; `high`: any is High or Critical; `all`: always; `off`: never). It is read through the one function and never inlined. It ships its default in code with no environment variable; Phase 22 replaces the getter's body with an Admin-maintained value, and no caller changes. The server projects "peer approval required" with its reason; the web never computes it. A policy change applies from the next submission, never to an open round.

**Asking a colleague** (`setPeerApprover`, D-12). After Mark reviewed, when the policy needs it, the assigned analyst (`assertAssignedAnalyst`) asks a named colleague from the eligible-colleague read (`listPeerApprovers`). It needs a current review, writes `peerApprover` and `peerApprovalRequestedAt`, appends `peer-approval-requested` with the `approverId`, and notifies the colleague (`peer-approval-requested`, record 2, "Notifications"). Asking another colleague replaces the ask. It is reversible, so the web confirms it with an Undo toast, which sends `approverId: null`. The body `{ approverId | null, expectedApproverId | null }` is a compare-and-set in the form of Phase 13's `expectedAnalyst`: when `expectedApproverId` is not the current `peerApprover`, the ask is refused with 409 `REVIEW_NOT_CURRENT` (the stale-view refusal) and nothing is written. Asking when the policy needs no approval is refused with 409 `REVIEW_NOT_READY` with the key `peerApproval`; `PEER_APPROVAL_REQUIRED` is never returned here. The ask is bound to the review: `peerApprovalRequestedAt` must be at or after `reviewedAt`, so a fresh review means asking again, which re-sends `peer-approval-requested`; the web offers "Ask {name} again" in one step.

**Eligibility** (D-13), one pure predicate, checked when the colleague is named and again at approval. An eligible peer approver is an active IdamBox User who holds the human Security Analyst role and its grants (Phase 13's human-grant test, not a role name alone) and is not:

- the service identity (`isEligiblePerson`);
- the request's assigned analyst or the reviewer of record (decision 17: "a second Security Analyst");
- the request's requestor (G-1: `OWN_REQUEST`, 403, checked first as Phase 13 does);
- a current risk owner or named executive approver on the assessment (G-11).

The read returns exactly this set, as `ActiveUserSummary` (`documentId` and `displayName` only), searchable by `q` (1 to 100 characters after trim) and bounded at 50 people, in the shape of Phase 13's `assignable_analysts`. Naming anyone else is refused with 409 `PEER_APPROVER_NOT_ELIGIBLE`, persistence unchanged.

**Approving** (`approveAsPeer`, D-14). Only the named colleague approves; anyone else, the assignee included, whose approval would be no second pair of eyes, is refused with 403 `NOT_PEER_APPROVER` (the requestor first with 403 `OWN_REQUEST`; the pilot's ruling at this record's checkpoint: a caller who is not the named person is forbidden, as Phase 13's 403 `NOT_ASSIGNED_ANALYST` and record 2's 403 `DECISION_NOT_PERMITTED` are, and as 17.1-UI-SPEC §12 V1 states). The approval is accepted only while the review is current and the colleague still eligible (`PEER_APPROVER_NOT_ELIGIBLE` otherwise), through a confirmation that names the Critical risks and says what the approval attests (G-4: governance-significant). The body `{ reviewedAt }` binds it to the review it attests (`REVIEW_NOT_CURRENT` on a mismatch). It writes `peerApprovedBy` and `peerApprovedAt` and appends `peer-approval-given`, and it notifies the assigned analyst (`peer-approval-given`). An approval counts only for the review it approved: `peerApprovedBy` equals the named `peerApprover`, `peerApprovedAt` is after `reviewedAt`, the review is current and the approver still eligible. So a withdrawn or newer review, or another colleague asked, needs a fresh approval. There is no peer reject in this phase: a colleague who will not approve tells the assignee, who edits (withdrawing the review) or asks another colleague (deferred: peer comments). Submission without a needed, valid approval is refused with 409 `SUBMISSION_NOT_READY` (its `peerApproval` key) and, where the approval alone is missing, `PEER_APPROVAL_REQUIRED`.

**Peer approval state** (analyst detail): `not-required`, `not-asked`, `asked`, `approved`. Review state: `not-reviewed`, `current`, `withdrawn`, `reviewed-before-reassignment`, `reviewed-before-recall`.

**Separation of duties** (D-56, D-57). The request's requestor (an analyst included) can be neither its reviewer nor its peer approver and cannot mark it reviewed or approve it (`OWN_REQUEST`); the assigned analyst is never the peer approver; the reviewer of record and the named peer approver are never named as an executive approver (record 2: `EXECUTIVE_APPROVER_NOT_ELIGIBLE` with `is-reviewer` or `is-peer-approver`), and naming either as a risk owner is a content edit that withdraws the review and, with it, the approval, after which a named owner can neither review (`ACTOR_IS_RISK_OWNER`) nor approve (`PEER_APPROVER_NOT_ELIGIBLE`, checked again at approval); a named risk owner or executive approver takes no review act. A requesting analyst may still contribute edits, as G-1 and decision 10 allow: every edit withdraws the review, so an independent analyst always reviews what is submitted. The service identity takes no act in this record.

## Operations, Functions, Reasons and Bounds

**Operations** (D-03; constants in `apps/backend/src/api/csrm-assessment/operations.ts`, group `CSRM_ACCEPTANCE_OPERATIONS`, which record 2 shares). All paths are under `/api/v1`, each on the shared `idambox-keycloak` bearer:

| Operation | Method and path | operationId | Body or query | Success |
| --- | --- | --- | --- | --- |
| `markReviewed` | `POST /risk_assessments/{assessmentId}/review` | `assessment-workflow/mark-risk-assessment-reviewed` | none | 200, the review block |
| `undoReview` | `POST /risk_assessments/{assessmentId}/review/undo` | `assessment-workflow/undo-risk-assessment-review` | `{ reviewedAt }` | 200 |
| `listPeerApprovers` | `GET /risk_assessments/{assessmentId}/peer_approvers` | `assessment-workflow/get-risk-assessment-peer-approvers` | `q`, 1 to 100 after trim | `{ data: ActiveUserSummary[] }`, at most 50, by display name |
| `setPeerApprover` | `PUT /risk_assessments/{assessmentId}/peer_approver` | `assessment-workflow/set-risk-assessment-peer-approver` | `{ approverId \| null, expectedApproverId \| null }` | 200 |
| `approveAsPeer` | `POST /risk_assessments/{assessmentId}/peer_approval` | `assessment-workflow/approve-risk-assessment-as-peer` | `{ reviewedAt }` | 200 |

Every body is parsed closed (400 on an unknown key or a malformed value).

**Functions** (D-59, D-60), in both catalogue copies (`docs/references/idambox-csrm-role-function-api-catalogue.json` and `apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json`), byte-identical, granted to `role.security_analyst` only and never to `role.security_analyst_agent`:

- `function.assessment_review.review_api`: `.api.01` mark reviewed, `.api.02` undo;
- `function.assessment_review.peer_approval_api`: `.api.01` the eligible-colleague read, `.api.02` asking, `.api.03` approving.

Each of the five literals also joins `HUMAN_ANALYST_ONLY_OPERATIONS` (`apps/backend/src/policies/csrm-authorization.ts`) and the authorisation matrix's mirror. The catalogue's one Phase 17.1 design note, note 16, beginning `Phase 17.1 `, records them with record 2's Functions (17.1-05 adds it with the first Function). No new IdamBox Role.

**The policy's refusal sentence** (new copy for the pilot's approval at 17.1-01's checkpoint, as Phase 17's decision 5 was; 17.1-PLAN-CHECK new decision 15). `humanAnalystDenialMessage` gains its own branch for the five operations, because without one a new literal falls through to `CSRM questionnaire governance requires a human Security Analyst.`:

- `CSRM assessment review requires a human Security Analyst.` (17.1-05).

**Reasons these operations return** (409 unless stated): `REVIEW_NOT_READY` (with `details.outstanding: [{ scope, key, riskNumber? }]` in `AcceptanceReadinessErrorResponse`), `REVIEW_NOT_CURRENT`, `PEER_APPROVER_NOT_ELIGIBLE`, 403 `NOT_PEER_APPROVER` (the pilot's ruling, above), `ACCEPTANCE_ROUND_OPEN`, and the reused `RESPONSE_ROUND_OPEN`, `ACTOR_IS_RISK_OWNER`, `ACTOR_IS_EXECUTIVE_APPROVER`, `REQUEST_UNASSIGNED`, 403 `NOT_ASSIGNED_ANALYST` and 403 `OWN_REQUEST`. Phase 13's three reasons are already in both closed lists and both specification `reason` enums (Phase 17 published them), so this phase only returns them from new routes. Each new reason is appended to `apps/backend/src/csrm/conflict-reasons.ts`, the web's closed list and the `reason` enums and descriptions of `AssessmentWorkflowErrorResponse` and `QuestionnaireWorkflowErrorResponse`, in one plan (17.1-03), with plan 10-06's proof: the Strapi list, both specification enums, the web's closed list and `refusal-copy.ts` identical, and every code reached through the API. Their web sentences are the 17.1-UI-SPEC §12 V1 copy.

**The assessment-side reasons** (Phase 10's W-1 and Phase 16's BE2-11, carried into this phase by the pilot; 17.1-PLAN-CHECK iteration 2, decision 6; the names and sentences are new decision 15, approved by the pilot on 2026-11-08). Every 409 that the assessment save (`PATCH /api/v1/risk_assessments/{assessmentId}`), Risk create (`POST /api/v1/risk_assessments/{assessmentId}/risks`) and Risk save (`PATCH /api/v1/risks/{riskId}`) return carries a closed reason (17.1-04). That covers the shared transition and the mutation wrapper every content path runs, and the same bare message on the curation, nomination and response-decision paths takes the same reason. Five reasons are new, registered by 17.1-03 with the rest; four are this record's, and `RELEASE_NOT_CONFIRMED` is record 3's. Each sentence below is proposed copy for the pilot's approval at the checkpoint:

| Reason | Throw sites | Proposed sentence |
| --- | --- | --- |
| `ASSESSMENT_CHANGED` (409) | The assessment's state no longer takes the edit, or its request or the Risk moved since the page loaded: `transitionForAcceptedEdit`'s refused pair (`assessment-workflow.ts`, today's bare `CSRM assessment edit transition is invalid.`); the moved-request checks in `risk-curation.ts`, `risk-owner-nomination.ts` and `response-decisions.ts` (17.1-04), and in `response-rounds.ts` (:488, :603) and `round-responses.ts` (:441) on Phase 17's round paths (17.1-07, ruling 17); `risk-workflow.ts`'s `CSRM Risk ancestor changed.` | `This assessment changed. Reload and try again.` (Phase 10's sentence, now served with its reason) |
| `ASSESSMENT_RECORD_UNAVAILABLE` (409) | The stored ancestry is broken: an assessment with no request (the mutation wrapper's check in `assessment-workflow.ts`; `risk-owner-nomination.ts`; `response-decisions.ts`; and `response-rounds.ts` :312 on Phase 17's round paths, 17.1-07, ruling 17); `risk-workflow.ts`'s `CSRM Risk ancestor is invalid.` and `CSRM Risk persistence is invalid.` | `This assessment’s record can’t take changes, so your change wasn’t saved. An administrator needs to repair it.` |
| `AI_PROPOSAL_NOT_APPLICABLE` (409; BE2-11) | An AI risk proposal whose values fail the Risk's own validation: an empty statement, a malformed relation, a registered service as owner, an invalid owner label | `This AI proposal’s values can’t be applied to the risk as they are, so nothing was recorded. Change the risk yourself instead.` |
| `RISK_LIMIT_REACHED` (409; BE2-11) | Accepting the proposal would pass the assessment's risk limit (`MAX_ASSESSMENT_RISKS`) or its owner-label limit | `This assessment holds as many risks as it can, so nothing was added.` |

**BE2-11, the AI decision's validation failures.** `asDecisionError` (`apps/backend/src/csrm/ai/risk-proposals/risk-proposal-decisions.ts`) today maps every `RiskWorkflowError` 400 to `AI_PROPOSAL_STALE` ("The records this AI proposal names have changed."), so a real validation failure of proposed values reads as stale. From 17.1-04 it maps a `RiskWorkflowError` 400 to `AI_PROPOSAL_STALE` only when a record the proposal names no longer exists (`resolveRelations`'s missing relation, `risk-workflow.ts`); every other validation failure carries `AI_PROPOSAL_NOT_APPLICABLE`, and a limit carries `RISK_LIMIT_REACHED`.

**The sentences the existing reasons read on the save paths** (`refusal-copy.ts`; new copy where no approved UI-SPEC holds one, for the pilot's approval at the checkpoint). `serviceFailure` passes `assessmentEditRefusalMessage` the status and the served reason only, so no save-path sentence holds a placeholder (17.1-PLAN-CHECK new decision 18, approved):

- `ASSESSMENT_NOT_MUTABLE`: `This assessment can no longer be changed, so your change wasn’t saved. Refresh the page to see its current state.` (new copy);
- `RESPONSE_ROUND_OPEN`: `A response round is open, so the assessment can’t change until it’s closed.` (new copy);
- `ACCEPTANCE_ROUND_OPEN`: `An acceptance round is open, so the assessment can’t change until you recall it.` (new copy: 17.1-UI-SPEC §12 V6's sentence without its round number, which the save's refusal does not carry, in the form `RESPONSE_ROUND_OPEN`'s takes; new decision 18; 17.1-07 adds it, and 17.1-14's round panel keeps V6's numbered form);
- `ACTOR_IS_RISK_OWNER`: 17-UI-SPEC U1's approved sentence, `You’re a risk owner on this assessment, so another Security Analyst makes this change.`;
- `OWNER_NOT_ELIGIBLE` and `OWNER_IS_ASSIGNED_ANALYST` on the risk form: U1's sentences without the name, which the save's refusal does not carry: `That person can’t be named here. Choose someone else.` and `That person is the Security Analyst assigned to this request, so they can’t own its risks. Choose someone else.` (new copy);
- `RISK_WITHDRAWN` and `AI_RUN_RECORD_UNAVAILABLE` keep their approved sentences;
- `ACTOR_IS_EXECUTIVE_APPROVER` and `DECISION_FIELD_NOT_WRITABLE`: 17.1-UI-SPEC §12's V2 and V6 sentences, which name no value (`You’re an executive approver on this assessment, so another Security Analyst makes this change.` and `The exemption is recorded from the executive approver’s decision at release, so it can’t be set here.`), each added to `refusal-copy.ts` by the plan that first returns it on these routes (17.1-06 and 17.1-10);
- `EXECUTIVE_APPROVER_NOT_ELIGIBLE` and `EXECUTIVE_APPROVER_NOT_NEEDED`: V2's sentences, drawn only by a save that names an approver, which no web caller makes before 17.1-14 Task 3; that task words them with V2's values from its form and sheet (new decision 18).

The assessment-draft start and retry reasons, which Phase 17.1 does not touch, stay open in Phase 10's `deferred-items.md`, re-deferred there explicitly to Phase 22 or the first earlier plan that changes either operation (decision 6).

**Bounds.** `q` 1 to 100 characters after trim; at most 50 people in the eligible-colleague read; the `reviewLog` holds at most 1,000 entries, and at the cap an act that would append is refused with 409 `HISTORY_UNAVAILABLE` (Phase 10's code) with nothing written, so no review fact ever changes without its log entry (Phase 13's assignment-log rule).

## Write Discipline

- `reviewedBy` and `reviewedAt` are written only by Mark reviewed.
- `reviewWithdrawnAt` and `reviewWithdrawnBy` are written only by the replaced edit transition (the first content edit after a review) and by the Undo, and cleared only by Mark reviewed.
- `peerApprover` and `peerApprovalRequestedAt` are written only by `setPeerApprover`; `peerApprovedBy` and `peerApprovedAt` only by `approveAsPeer`.
- Each act appends its log entry in the same transaction as the facts it documents, under the assessment's serialisation and row lock, and refuses with persistence unchanged when it cannot.
- `reviewLog` is append-only: no code path removes, reorders or rewrites an entry. Reads parse it closed (unknown keys, actions and versions are invalid) and fail safe: a malformed log projects as "history unavailable" for "changed since review", and is never read by a gate.
- Clients cannot submit or override any of these facts; no core route writes them.

## What This Extension Does Not Add

- **No review status value.** `assessmentStatus` keeps its four values and gains none; a review is a fact, not a state, and Mark reviewed changes no status.
- **No peer comments and no peer reject** (deferred: peer comments).
- **No review by anyone but the current assignee**, and no second reviewer: the peer approval is a separate fact, not a second `reviewedBy`.
- **No new IdamBox Role**, no new entity, no core route, and no environment variable for the policy.
- **No change to released assessments**: their `reviewedBy` stays as recorded and they are never re-read under these rules.

## Audit Semantics and Limitation

`reviewLog` is an append-only log inside its aggregate, not a global audit store: it is scoped to one assessment and readable only through the analyst assessment detail, with no separate unscoped history endpoint, and never by a participant. It records who reviewed, what the review covered (by fingerprint, not by value), what withdrew it, the Undo, who was asked to approve and who approved. It does not store the reviewed values themselves: "changed since review" says which sections differ, not each field's before and after, which Phase 16's risk history already records for risks. A cross-aggregate audit trail remains out of scope. Rows follow the assessment record's retention.

## Migration

Additive: eight optional attributes on one content type. Strapi's schema sync creates the columns and the three link tables at boot, and `apps/backend/database/migrations/` stays empty (the 06.1, 06.8, 12, 13, 16 and 17 precedent). The proof boots a fresh test database. Existing facts are read, never rewritten:

- an unreleased assessment with `reviewedBy` and no `reviewedAt` reads `not-reviewed` (D-10), and its analyst marks it reviewed explicitly;
- a legacy D-13-regressed assessment (`draft`, `under-review`, a reviewer) moves to `in-review` on its next edit;
- released assessments keep every fact and every read.

The operator's development database shows the new columns after the orchestrator's next Strapi start. `apps/backend/types/generated/*.d.ts` are regenerated and committed with 17.1-03's schema change only (17.1-PLAN-CHECK form 10).

## Dated Amendments

Written on 2026-11-08 by plan 17.1-01 with this record, each in its own record with its own `### Affected Workstreams` and its own approval line:

- **`phase-06.8-questionnaire-governance-facts.md`**, "Phase 17.1 amendment (2026-10-01): the assessment review regression superseded": "The assessment review regression (D-13)" no longer holds; no edit regresses an assessment to `draft` or stamps a reviewer (D-04, D-06).
- **`phase-13-request-assignment.md`**, "Phase 17.1 amendment (2026-10-01): review currency and executive approvers": a review counts only when recorded by the current assignee; assignee eligibility excludes named executive approvers; the gate rule already refuses unassignment during an acceptance round (D-09, D-18, D-24).

Record 2 carries the amendments to the Phase 16, 17 (rounds and participant read) and 19.1 records, and record 3 those to the Phase 04 and 19 records.

## Affected Workstreams

`apps/backend` is shared by every workstream (`.planning/PROJECT.md`, "GSD Workstreams", "The shared backend"): `csrm` (`apps/csrm`), `iam` (a platform workstream with no application: the midPoint identity engine and Strapi SCIM), `lms` (`apps/lms`, which does not exist yet) and `demo` (a platform workstream with no application; its showcase scenarios live under `apps/csrm/e2e/showcase/`, outside CSRM's run through `apps/csrm/playwright.config.ts`'s `testIgnore`).

- **`csrm`** is the only workstream whose application reads the review and peer-approval facts or calls the five operations above.
- **`iam`** reads shared files Phase 17.1 changes (the authorisation policy, the catalogue, the specification, the conflict reasons and the harness among them) and none of Phase 17.1's names.
- **`lms`** reads and changes shared files Phase 17.1 changes and none of Phase 17.1's names; `apps/lms` does not exist yet, so `lms` calls nothing of this phase. Its two transport count pins are touched by this record's serving plan (position (2)).
- **`demo`** has no application and calls none of these operations. Its showcase `apps/csrm/e2e/showcase/02-assessment.spec.ts` walks a v1 release; record 3 states how it changes (position (4)).

The three greps, each run on 2026-11-08 from the repository root at `a4567d38` (the pilot's `PHASE_17_1_BASE` plus planning-only commits):

- **Grep A**, the shared files Phase 17.1 changes:
  - `grep -rlE "csrm-authorization|idambox-csrm-role-function-api-catalogue|served-operations|specification\.json|conflict-reasons|eligible-person|isEligiblePerson|released-assessment-read|assessment-scope|strapi-http-harness|development-fixture-subjects|idambox-realm|risk-scale|request-assignment|notification-kinds|contract-catalogue|lms-transport-identity|lms-domain-development-people|journey-seed|showcase/02-assessment" .planning/workstreams/iam/` printed 46 files (exit status 0): 4 in IAM phase 01, 17 in phase 02, 15 in phase 03, 1 in phase 04, 7 in phase 05, `milestones/v1.0-MILESTONE-AUDIT.md` and `STATE.md`.
  - The same pattern over `.planning/workstreams/lms/` printed 58 files (exit status 0): 22 in LMS phase 01, 12 in phase 02, 20 in phase 03, and `PROJECT.md`, `REQUIREMENTS.md`, `ROADMAP.md` and `STATE.md`.
  - The same pattern over `.planning/workstreams/demo/` printed 4 files (exit status 0): demo phase 02's `02-CONTEXT.md` and `02-REVIEW.md` (each matching only `idambox-realm`), phase 03's `03-REVIEW.md` and `STATE.md` (each matching only `showcase/02-assessment`).
- **Grep B**, Phase 17.1's own names: `grep -rlE "csrm-risk-decision|CsrmRiskDecision|acceptance_rounds|risk_decisions|peer_approval|executive_approvers|executiveApprover|acceptanceState|reviewWithdrawn|PHASE17_1_CONTRACT_DELTA|phase17-1-contract-before|phase-17\.1-" .planning/workstreams/iam/` printed nothing (exit status 1), and the same pattern over `.planning/workstreams/lms/` and `.planning/workstreams/demo/` printed nothing (exit status 1 each).
- **The direct callers** over `apps/` outside `apps/csrm` and `apps/backend/src/api/csrm-*`: `git grep -lE "api/v1/risk_assessments/[^ ]*/(release|review|peer_approval|peer_approvers|acceptance_rounds|risk_decisions|executive_approvers)" -- apps packages docker scripts ':!apps/csrm' ':!apps/backend/src/api/csrm-*'` printed 14 files (exit status 0). All are csrm's (the Strapi catalogue copy, `csrm-authorization.ts`, the authorisation matrix and csrm's integration and unit tests) except lms's `apps/backend/tests/keycloak-identity.integration.test.ts` (:88, :98) and `apps/backend/tests/keycloak-identity.unit.test.ts` (:209) (lms 02-07), which name only the release operation's literal `POST:/api/v1/risk_assessments/{assessmentId}/release`, kept by record 3 (D-46). None names this record's operations.

The results equal the planning-time results of 2026-11-08 at `9cf9e920`'s code (46, 58 and 4 files; nothing for grep B; 14 direct callers).

Each change this record makes to a shared file, with its backward-compatibility position (17.1-01 "Affected Workstreams"; positions numbered as there):

1. **The contract digest** (17.1-PLAN-CHECK decision 2, approved; form 7). One closed `PHASE17_1_CONTRACT_DELTA` and its before-image `apps/backend/tests/fixtures/phase17-1-contract-before.json` in `apps/backend/tests/contract-catalogue.integration.test.ts`, the test that holds iam's and lms's digests. 17.1-03 creates them; each later contract plan extends them with exactly its keys in the same commit as its change (this record's paths, `AcceptanceReadinessErrorResponse`, the two Functions, their five FunctionApis and their `role.security_analyst` grants). Phase 17.1's restoration runs before Phase 17's and 19.1's. Both digests (`e8435422…`, iam's specification digest, and `e35454762…`, lms's catalogue digest) and `USER_BEARER_OPERATION_COUNT` 129 stay byte-identical and are never re-pinned, and Phase 17's delta is never reopened. Phase 17's five design-note length pins read the catalogue without Phase 17.1's note 16 (`withoutPhase17_1Catalogue(catalogue).designNotes.length`, from 17.1-05 Task 1; new decision 16).
2. **lms's transport counts** (decision 3, approved; form 8). `apps/backend/tests/lms-transport-identity.unit.test.ts` :160 (`assert.equal(settings, 121)`) and :165 (the non-SCIM served count, `141`) are raised in each serving plan's inventory task by that plan's own additions only, with no other line changed; 17.1-05, which serves this record's five operations in `routes/csrm-assessment.ts` (one of the 20 route files the settings count reads), raises each by five, to 126 and 146. `apps/backend/tests/lms-transport-contract.unit.test.ts` is never edited. csrm's own human-only pin beside them, `HUMAN_ANALYST_ONLY_COUNT` (`apps/backend/tests/authorization-matrix.integration.test.ts` :305), moves with the five literals from `46 + insightOperations.size` to `48 + …` (17.1-05 Task 1) and `51 + …` (Task 2); it is no other workstream's input. Every `docs/references/served-operations.json` change (digest-listed in lms's contract batch, `docs/contract-gaps/lms-platform-packages-approval.md`) and every `apps/csrm/app/globals.css` edit (a token input of lms's visual manifest) is listed in its plan's summary for the pilot to pass to lms; no lms-frozen input changes (decision 5).
5. **The conflict reasons and refusal sentences** (decision 6, approved; new decision 15). This record's reasons, the four assessment-side ones among them, are appended to both closed lists and to the `reason` enums and descriptions of `AssessmentWorkflowErrorResponse` and `QuestionnaireWorkflowErrorResponse`, with the three new error schemas (`AcceptanceReadinessErrorResponse` here, `ExecutiveApproverRefusalErrorResponse` and `ReleaseNotReadyErrorResponse` in records 2 and 3) and 17.1-08's `RiskDecisionRefusalErrorResponse` (new decision 23). Added enum values only, each returned by a path this phase adds or changes; grep B shows iam and lms reference none of them. `humanAnalystDenialMessage`'s new branch changes no existing operation's decision or sentence.
6. **The harness**, additive: 17.1-03's `executive-approver` identity (`identities.executiveApprover`, `users.executiveApprover`) and `setReviewFactsFixture` (which records a current review, with `reviewWithdrawnAt` and `reviewWithdrawnBy` null) in `apps/backend/tests/helpers/strapi-http-harness.ts`; no existing helper signature changes.

## Approval

The pilot writes the approval line; the executor never does. No schema file, catalogue entry, specification change or Strapi route change for Phase 17.1 lands before the pilot's dated approval line is written here, in `phase-17.1-acceptance-rounds-and-decisions.md` and `phase-17.1-release-and-close.md`, and in the Phase 17.1 amendments to the Phase 04, 06.8, 13, 16, 17 (rounds and participant read), 19 and 19.1 records (D-01, G-6). Plan 17.1-02 adds pure modules only.

Status: **approved by the pilot on 2026-11-08** (G-6). What the pilot checked: the JDL (`CsrmRequestStatus` already holds `CLOSED`, `CsrmTreatmentAction` is `Accept` and `Treat`, and no JDL entity records a decision, so `CsrmRiskDecision` competes with no JDL name); the Strapi request enumeration (`approved`, `closed`); `csrm-authorization.ts`'s release literal and `released-assessment-read.ts`'s three forms; the role-function positions (Security Analyst only for review, peer approval, executive approver naming, submit, recall, and release and close, all human-only; the decision operation and the acceptance read through the Requestor birthright, refused to the service identity; no new IdamBox Role; AI never accepts, releases or closes); AGENTS.md's non-negotiables; `17.1-CONTEXT.md`'s decisions; and each Affected Workstreams section (grep A 46, 58 and 4 files; grep B empty; 14 direct callers, of which lms's two name only the kept release literal), with every change to a shared file disclosed and backward compatible, the digests and the 129 count never re-pinned.

The pilot's rulings at this checkpoint (2026-11-08), each recorded in the record above where it changes it:
- (a) The `reviewLog` bound of 1,000 entries, with 409 `HISTORY_UNAVAILABLE` at the cap and nothing written, is approved (Phase 13's assignment-log rule; no review fact without its entry). 17.1-05, which appends the entries, implements it with a unit test at the cap, recorded in its SUMMARY as a deviation from the plan.
- (b) `NOT_PEER_APPROVER` is 403, not 409 (applied above): the UI-SPEC's V1 row stands, and `17.1-CONTEXT.md` D-14's 409 is superseded by this record. 17.1-05's tests assert 403, recorded as a deviation.
- (c) `setPeerApprover`'s refusals as recorded: a mismatched `expectedApproverId` is 409 `REVIEW_NOT_CURRENT`; an ask when the policy needs no approval is 409 `REVIEW_NOT_READY` with the `peerApproval` key.
- (d) Naming the reviewer or the peer approver as a risk owner is a content edit that withdraws the review; naming either as an executive approver is refused (`is-reviewer`, `is-peer-approver`). Approved: G-11 both ways.
- The policy sentence `CSRM assessment review requires a human Security Analyst.`, the four assessment-side reasons with their sentences (decision 15), the save-path sentences for `ASSESSMENT_NOT_MUTABLE`, `RESPONSE_ROUND_OPEN` and `ACCEPTANCE_ROUND_OPEN`, and the two name-free owner sentences (decision 18) are approved as new copy, verbatim as written above.
- The drifted names the record follows (`updateRiskWithinMutation`, `withMutableAssessmentMutation`, `withAssessmentLock`, the released predicate's three forms) are the code's; the record is right to follow the code.

## Phase 18 amendment (2026-11-17): bulk saves and imports in the review log

Decided by the pilot's ruling 11 of 2026-11-17 (18-PLAN-CHECK iteration 2; F-B14) and F-W9, and written on 2026-11-19 by plan 18-01, before any code writes these kinds. It amends "The `reviewLog` envelope v1" (the edit descriptor's kinds), "The Replaced Edit Transition" (what withdraws, which already names Phase 18's bulk edits and imports) and "Changed Since Review and Currency" (the review scope's versions). The bulk change and the import are in `docs/contract-gaps/phase-18-bulk-risk-changes-and-import.md`, "The Review Log After a Bulk Save or Import".

- **Two new edit kinds,** `table-saved` and `import-committed`, join `REVIEW_EDIT_RISK_KINDS` (`apps/backend/src/csrm/acceptance/review-currency.ts`) and the `reviewLog` envelope v1's kind list for a `withdrawn` entry's risk descriptor, beside `fields`, `created`, `withdrawn`, `reinstated`, `owner`, `executive-approver`, `control-added`, `control-updated`, `control-removed`, `ai-accepted` and `response-accepted`. An attestation log must say truthfully what withdrew the review: a save of forty risks is not "a field of one risk".
- **The descriptor names the first changed risk.** A save or an import commit that withdraws the review writes the descriptor `{ target: "risk", riskId, riskNumber, kind }` naming the first risk the act changed, in the order the bulk core applies its entries (updates, then creates, then control entries), with kind `table-saved` for a save and `import-committed` for an import commit. An act that changed nothing takes no transition and writes no entry.
- **The envelope's shape is unchanged.** Only the kind list grows: every stored entry parses as before, and the log's 1,000-entry bound and its refusal are unchanged. The specification's `AssessmentReviewState.withdrawal.edit` kind enumeration and the web's descriptor parser gain both kinds in the same plan (18-07).
- **Gates still read the facts only, never the log.** No authorisation, readiness or currency decision reads the new kinds.
- **Review scope v2** (F-W9). `REVIEW_SCOPE_V2` is `REVIEW_SCOPE_V1` with `inherentRatingOverrideReason` and `residualRatingOverrideReason` added to its risk list, because both are analyst-editable risk fields; `REVIEW_FINGERPRINT_VERSION` becomes 2, and new reviews store version-2 fingerprints.
- **A stored review reads under either version.** A `reviewed` entry's sections carry no version, and the envelope's shape stays unchanged, so "changed since review" reads a section as unchanged when it equals the current fingerprint under either version. A review taken before Phase 18 therefore never reads every risk as changed. Its limit: after a version-1 review, a change to a reason alone does not mark that risk as changed since review; the edit still withdraws the review (every content edit does), and the withdrawal line names it.

### Affected Workstreams

- **`csrm`** is the only workstream whose application reads the review facts, the review log or "changed since review".
- **`iam`, `lms` and `demo`:** the three greps of 2026-11-19 are quoted in `docs/contract-gaps/phase-18-bulk-risk-changes-and-import.md`, "Affected Workstreams": grep B printed nothing over any of the three (exit status 1 each), and the direct callers printed nothing (exit status 1).
- **Backward compatibility:** csrm only. Two added enumeration values on csrm's own read; `AssessmentReviewState` is a `PHASE17_1_CONTRACT_DELTA` key stripped whole, so it needs no before-image, and the iam- and lms-owned digests and `USER_BEARER_OPERATION_COUNT` 129 are unchanged. No stored entry is rewritten.

Phase 18 amendment status: **approved by the pilot on 2026-11-19** (G-6). The pilot checked the kinds `table-saved` and `import-committed`, with the envelope's shape unchanged, and `REVIEW_SCOPE_V2`.

## Phase 22 amendment (2026-12-06): the review policy setting

Decided in Phase 22 (22-CONTEXT; 22-PLAN-CHECK iteration 2, rulings 1 to 35) and written on 2026-12-06 by plan 22-01, before any code changes it. The settings are in `docs/contract-gaps/phase-22-configuration-and-change-log.md` (record 2). This record's own text above is unchanged except as this section states.

- **The source:** `reviewPolicy()` returns the setting `review-policy` (`peerApproval: "critical" | "high" | "all" | "off"`; default `critical`, `DEFAULT_REVIEW_POLICY`); `off` is allowed (decision 17), with its reason.
- **Read through the round's snapshot:** an acceptance round evaluates peer approval under the policy it opened under (`criteria.reviewPolicy`); "Mark reviewed" and submission readiness use the current policy, and readiness marks an item that follows it (`follows: "peer-review"`).
- **The Admin is never a peer approver:** naming the Admin is refused 409 `PEER_APPROVER_NOT_ELIGIBLE` (17.1 D-13), because the predicate needs the human analyst role (record 1).
- **The draft start and retry reasons** this record re-deferred to Phase 22 are built in 22-14 (ruling 17; record 4).

### Affected Workstreams

- **`csrm`** is the only workstream whose application calls the operations this amendment changes.
- **`iam`, `lms` and `demo`:** record 1's four greps of 2026-12-06, at `1996b77b` (`docs/contract-gaps/phase-22-admin-role-and-access-review.md`, "Affected Workstreams"): grep B, Phase 22's own names, printed nothing over any of the three (exit status 1 each); the direct callers another workstream owns name no Phase 22 path or moved write; the showcase grep printed two demo scenarios, which record 1's position (1) covers.
- **This amendment's reach:** the getter's source only; no schema, operation or reason change.

Phase 22 amendment status: **approved by the pilot on 2026-12-06** (G-6). P22-E2 (22-PLAN-CHECK), after P22-E1's requested changes (`f79a8d906`, `97b597022`). Checked against the JDL, `specification.json` and both catalogue copies, AGENTS.md, CONTEXT.md, PROJECT.md's shared-backend rule (Affected Workstreams: csrm reads; lms counts and realm user count, iam realm re-pin after drift proof and its test exception, demo's showcase Admin persona; each notified by 22-04's notice), 22-CONTEXT and NEXT-WAVE-DECISIONS (G-3, G-20), with an independent read-only review.
