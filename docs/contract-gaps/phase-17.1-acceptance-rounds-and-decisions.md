# Phase 17.1: Acceptance Rounds and Risk Decisions

## Gap

G-13 and G-14 move the decision on each risk to the first line: the risk owner decides, within the authority the risk appetite gives them, and an executive approver approves or decides where the rating needs one (decision 8). ISO/IEC 27001:2022 6.1.3 f asks for the risk owners' approval of the treatment plan and their acceptance of the residual risks, and the second and third lines need to show who accepted what, under which authority, when and on what content. The frozen CSRM JDL holds the decided values but none of that evidence.

- **The values without the decision.** `CsrmRisk.treatmentAction` (`CsrmTreatmentAction`: `Accept`, `Treat`), `treatmentPlan`, `treatmentOwner`, `treatmentResolveDate`, `treatmentStatus`, `isExempted` and `exemptionReviewDate` hold what was decided. Nothing records who decided, in which part, under what authority, when, on what content, or a revision and void history (G-14: "nothing is overwritten"; G-15).
- **No name for the executive approver.** The JDL has no relation for the person a High or Critical risk needs beside or instead of its owner (decision 8; root `CONTEXT.md`, "Executive approver").
- **No acceptance stage.** Phase 17's round entity holds response rounds only, and nothing locks the analyst's editing while people decide (G-13).

`CsrmRiskDecision` competes with no JDL entity. The JDL keeps the decided values in `CsrmRisk`, which release and close writes from the valid decision (record 3, "The Decision's Reach"), so the decided values keep one home; the new type is the authority record G-14 requires, one immutable row per act. It is not a second risk history: field changes stay in Phase 16's risk history (its D-20, seam S-9). The other additions are facts on existing types, in the 06.8 and Phase 17 posture. This record narrows or reverses, each named here (D-04): G-2's per-risk decline (there is no decline control; G-14 reversed it, and Phase 17.2's contest point is the channel for disagreement); v1's analyst-set `treatmentAction`, which becomes the analyst's recommendation (G-14); and v1's per-risk release readiness, which moves to submission readiness and the owner's decision (record 3, "Readiness").

## Approved Compatibility Extension

All additions are additive. Every relation is unidirectional (no `inversedBy`), so no target schema gains an attribute.

**`api::csrm-risk.csrm-risk`** gains two optional attributes:

| Attribute | Type | Meaning |
| --- | --- | --- |
| `executiveApprover` | manyToOne `api::idambox-user.idambox-user` | The person named to approve (High) or decide (Critical) the risk ("Executive Approvers"). |
| `acceptanceState` | string, max 32, nullable | The risk's server-owned decision state: `awaiting-owner`, `awaiting-executive` or `decided`, closed in code; null outside the acceptance flow. |

`acceptanceState` is a string with its vocabulary enforced in code, following Phase 17's string-vocabulary precedent on the round entity (`kind` and `outcome`), so Phase 17.2 and later phases extend it without a schema change.

**Phase 17's `api::csrm-assessment-round.csrm-assessment-round`** gains one optional attribute, `outcomeReason` (text, max 500), the recall reason. Its string `kind` (required, max 32) takes `acceptance` beside `response`, and its string `outcome` (max 32) takes `recalled` and `completed` beside `closed`, in code (Phase 17.2 adds `returned`). No attribute type changes, and there is no second round entity (Phase 17 D-01 left this to Phase 17.1). The dated amendment to `phase-17-response-rounds.md` records it.

**New `api::csrm-risk-decision.csrm-risk-decision`**, collection `csrm_risk_decisions`, display name `CSRM Risk Decision`, `draftAndPublish: false`, at `apps/backend/src/api/csrm-risk-decision/content-types/csrm-risk-decision/schema.json`. It has no core router, controller or service factory: it is reachable only through the operations below, and the inventory and the matrix prove that no core route exists for it (D-02).

| Attribute | Type | Meaning |
| --- | --- | --- |
| `risk` | manyToOne `api::csrm-risk.csrm-risk` | The risk acted on; required in code. |
| `assessment` | manyToOne `api::csrm-assessment.csrm-assessment` | Its assessment; required in code. |
| `round` | manyToOne `api::csrm-assessment-round.csrm-assessment-round` | The acceptance round; null only on a `risk-withdrawn` void between rounds. |
| `actor` | manyToOne `api::idambox-user.idambox-user` | The decider; on a void, the analyst whose submission or withdrawal caused it. |
| `part` | string, max 32 | `risk-owner` or `executive-approver`; null on a void. |
| `act` | string, max 32, required | `decide`, `propose`, `approve` or `void`. |
| `choice` | enumeration `Accept`, `Treat` | The JDL `CsrmTreatmentAction` values as stored. |
| `rationale` | text | Why: required for Accept and for an executive approver's decide on Critical. |
| `comment` | text | An approval's optional comment. |
| `treatmentPlan` | text | For Treat. |
| `treatmentOwner` | manyToOne `api::idambox-user.idambox-user` | For Treat. |
| `treatmentResolveDate` | date | For Treat. |
| `reviewDate` | date | Only on the act that completes the authority. |
| `residualRating` | string, max 16 | The residual rating the act was made on. |
| `authority` | string, max 64 | `risk-owner`, `risk-owner-with-executive-approval` or `executive-exception`. |
| `fingerprint` | string, max 80 | `sha256:` plus 64 lowercase hex, the decision-scope fingerprint. |
| `fingerprintVersion` | integer | The allowlist version the fingerprint was computed under. |
| `snapshot` | json | The decision-scope content the fingerprint hashed (Phase 17.2's before-and-after reads it). |
| `revision` | integer, min 1 | 1, 2, … per actor per risk per round. |
| `supersedes` | manyToOne `api::csrm-risk-decision.csrm-risk-decision` | The row a revision replaces (unidirectional self-relation). |
| `approves` | manyToOne `api::csrm-risk-decision.csrm-risk-decision` | The owner's decision an approval approves (unidirectional self-relation). |
| `voids` | json | On a void row: an array of the voided decision documentIds, parsed closed. |
| `voidCause` | string, max 32 | `risk-changed` or `risk-withdrawn`. |
| `voidRoundNumber` | integer | With `risk-changed`: the round whose submission voided the acts. |
| `recordedAt` | datetime, required | The server clock in the act's transaction, never Strapi's managed `createdAt`. |

**The self-relation fallback** (approved with this record): if a fresh boot refuses a unidirectional self-relation, `supersedes` and `approves` become the strings `supersedesId` and `approvesId` (max 64 each), holding the referenced row's documentId, with the same meaning and the same closed reads. 17.1-03 records which form the boot took.

**Expected link tables** (17.1-03's PRAGMA check confirms): `csrm_risks_executive_approver_lnk`, `csrm_risk_decisions_risk_lnk`, `csrm_risk_decisions_assessment_lnk`, `csrm_risk_decisions_round_lnk`, `csrm_risk_decisions_actor_lnk`, `csrm_risk_decisions_treatment_owner_lnk`, `csrm_risk_decisions_supersedes_lnk` and `csrm_risk_decisions_approves_lnk` (the last two absent under the fallback).

**Reversibility: one-way.** A new table and two new risk columns holding the authority record the third line relies on; undoing them needs a data migration and loses the record of who decided.

## Executive Approvers

- **Who names, and how** (D-15). Any human Security Analyst on the request names an executive approver, through the editable guard ("The Lock") and so only while no round is open, with the hardened people search (two characters at least, Phase 17 D-52 and D-55): per risk through `executiveApprover` on the existing `PATCH /api/v1/risks/{riskId}` (and on risk create), or for many risks at once through `setExecutiveApprovers` ("Set one executive approver for every High and Critical risk"; G-14). The batch's body `{ items: [{ riskId, approverId | null }] }` mirrors Phase 17 D-17's owner batch exactly: 1 to 200 unique risks, all or nothing in one transaction, returning `{ applied, unchanged }`. Each change is a content edit (it withdraws a current review, record 1), is recorded in Phase 16's risk history as a field change with who, when and the old and new person (`executiveApprover` joins `RISK_HISTORY_FIELDS`, `RISK_HISTORY_RELATIONS_POPULATE` and `RELATION_FIELDS`, so a row records `{ documentId, label }`), and is confirmed in the web with an Undo toast, never a dialog (G-4).
- **Eligibility** (D-16). An eligible executive approver is an eligible person under Phase 17 D-16's one predicate (`isEligiblePerson`: an active IdamBox User who is not the service identity) and is not the risk's owner (G-14: "a different person from the risk owner"), the request's assigned analyst, the reviewer of record or the named peer approver (G-11). The Requestor may be named. A refusal is 409 `EXECUTIVE_APPROVER_NOT_ELIGIBLE` with `details: { riskId, eligibility }` in `ExecutiveApproverRefusalErrorResponse`, `eligibility` one of `is-risk-owner`, `is-assigned-analyst`, `is-reviewer`, `is-peer-approver`, `inactive`, `service-identity` and `not-found`. Renaming the owner to the current approver is refused the same way from the other side, with Phase 17's `OWNER_NOT_ELIGIBLE`.
- **Only where the rating needs one** (D-17). An executive approver is named only on a risk whose residual rating needs one (High or Critical under `DEFAULT_RISK_APPETITE`, read through `executiveApproverRequired`); naming one on another risk is refused with 409 `EXECUTIVE_APPROVER_NOT_NEEDED`. An edit that moves a risk's residual rating below High clears its executive approver in the same transaction, in the one inner risk update (`updateRiskWithinMutation`, `apps/backend/src/api/csrm-risk/services/risk-workflow.ts`, which every path that changes `residualRating` passes through: the editor, the register's PATCH, Phase 12's and 16's AI unit acceptance and Phase 17's residual reassessment), recorded in the rating change's own history event, and the editor says so. A risk moved to High or Critical shows `executiveApprover` as outstanding in submission readiness. Participation therefore always means a needed approver (G-12).
- **Participants, and G-11 both ways** (D-18). Named executive approvers are participants: Phase 17's one participant predicate (`assessment-participation.ts`) gains the part `executive-approver` with their risks, so they read the whole assessment from the gate on, find it in "My risk assessments" with their part, and print and export it once released through Phase 19's predicate. A named executive approver is refused every analyst act on that assessment (the guard, `ACTOR_IS_EXECUTIVE_APPROVER`), is never eligible as its assignee (Phase 13's `isEligibleAssignee` gains the condition; the Phase 13 amendment) or its peer approver (record 1), and keeps their analyst reads; the web withholds those controls and says why.

## Submission and Acceptance Rounds

**Submission readiness** (D-19) is its own server projection in the published readiness shape (`scope`, `key`, `label`, `state`, `destination`, `riskNumber`), published on the analyst detail as `submissionReadiness`, with labels from 17.1-UI-SPEC §2.1. Its keys:

- assessment scope: `assignedAnalyst`, `assessmentEditable`, `noResponseRoundOpen`, `noAcceptanceRoundOpen`, `noAiJobRunning`, `summary`, `overallRating`, `overallRiskRationale`, `risks` (at least one active risk), `aiProposalsReviewed` (Phase 12), `aiProposalsDecided` (Phase 16), `responsesDecided` (Phase 17), `reviewCurrent` (record 1's currency, with its reason in the label) and `peerApproval` (only when the review policy requires it);
- risk scope, per active risk: `riskStatement`, `inherentRating`, `residualRating`, `riskOwner` (an eligible owner, Phase 17 D-16, D-17 and D-20), `recommendation` and `executiveApprover` (only where the rating needs one).

Mark reviewed reads the same projection without `reviewCurrent` and `peerApproval` (record 1). Phase 17.2 adds "Every contest point answered".

**The recommendation** (D-20). Per active risk, submission requires `treatmentAction` with its advice text in `treatmentPlan` (for Treat, what to do; for Accept, why the risk can be retained: Phase 12 D-11's convention), and refuses a recommended Accept on a risk with a planned control implementation (the owner could not choose it). The recommended treatment owner and resolve date are optional pre-fills, because naming the business's treatment owner is the first line's decision (G-17). `targetDate` is no longer required: no decision rests on it, and G-16 moves the due state to `treatmentResolveDate`.

**Submit final assessment** (`submitFinalAssessment`, `POST /api/v1/risk_assessments/{assessmentId}/acceptance_rounds`, body `{ message?: string | null }`, 201; D-21) is the assigned analyst's act (`assertAssignedAnalyst`), human Security Analyst only, behind a confirmation (G-4) that lists who decides which risks and says that editing locks until the round is recalled or the assessment is released and closed. The optional message to the participants is plain text, at most 2,000 characters after trim, and never sent to the AI. In one transaction under the assessment's serialisation and lock it:

1. re-evaluates submission readiness and refuses with 409 `SUBMISSION_NOT_READY` and `details.outstanding: [{ scope, key, riskNumber? }]` in `AcceptanceReadinessErrorResponse` (409 `PEER_APPROVAL_REQUIRED` when the peer approval is the only key outstanding);
2. opens acceptance round n, numbered `max(number) + 1` for kind `acceptance` under the lock, refusing with 409 `ACCEPTANCE_ROUND_LIMIT` beyond 20 rounds;
3. writes Phase 17's gate fact (`sharedWithParticipantsAt`, `sharedWithParticipantsBy`) when no round ever wrote it (Phase 17 D-11; ASSESS-22 criterion 1);
4. evaluates every standing act against its risk's current decision fingerprint and voids the changed ones ("Fingerprints and Voids");
5. derives and writes every active risk's `acceptanceState`;
6. writes the notifications ("Notifications").

**Rounds** (D-22). An acceptance round is a row of Phase 17's round entity with `kind` `acceptance`, numbered from 1 per assessment and kind, never reused, recording who opened it and when, the message, who closed it and when, the outcome (`recalled`, or `completed` by release and close; Phase 17.2's `returned`) and the outcome reason. An assessment has at most one open round of either kind: submission refuses while a response round is open (`noResponseRoundOpen`), and release-for-response readiness gains `noAcceptanceRoundOpen` (the Phase 17 amendment). Rounds never close on their own. The round is the submission record (G-15's "submissions").

**Recall** (`recallAcceptanceRound`, `POST /api/v1/risk_assessments/{assessmentId}/acceptance_rounds/{roundNumber}/recall`, body `{ reason }`; D-25) is the assigned analyst's act, human only, with a reason through Phase 16's `parseReasonText` (trimmed, 1 to 500 characters), in a confirmation that says deciders can no longer act in the round and that decisions already recorded stand only while their risks stay unchanged (G-4). The form labels the field `Reason (participants will see this)`. In one transaction it closes the round as `recalled` with `outcomeReason`, `closedBy` and `closedAt`; records nothing on any decision or `acceptanceState` (the acts stand provisionally until the next submission compares them); reads every participant's unread round-scoped `acceptance-requested`, `decision-voided` and `executive-approval-requested` (19.1 D-21's reversal rule); and writes `acceptance-round-recalled`. `roundNumber` not the open round is 409 `ACCEPTANCE_ROUND_NOT_OPEN`. The assessment is editable again, and the next submission needs a fresh review (record 1, currency). Recall needs no unanswered-points rule; Phase 17.2's send-back closes a round as `returned` through the same path.

**The acceptance read** (`listAcceptanceRounds`, `GET /api/v1/risk_assessments/{assessmentId}/acceptance_rounds`) is a new sibling read, not Phase 17's rounds read generalised, so each parser stays closed. It returns `{ data: { rounds, decisions } }`, every acceptance round newest first with every decision row, projected for the viewer (an analyst through the analyst read; anyone else through Phase 17's `findReadableAssessment`, `released-assessment-read.ts`, 404 when unreadable), from the same projector the analyst and participant details use, so the two can never disagree.

## The Lock

**The guard order is fixed** (D-23; Phase 16 D-22's one guard, `assertAssessmentEditable({ assessment, actor })` in `assessment-workflow.ts`): `ASSESSMENT_NOT_MUTABLE` → `RESPONSE_ROUND_OPEN` → `ACCEPTANCE_ROUND_OPEN` → `ACTOR_IS_RISK_OWNER` → `ACTOR_IS_EXECUTIVE_APPROVER`.

**What it covers.** While an acceptance round is open, Strapi refuses with 409 `ACCEPTANCE_ROUND_OPEN`, by any route, every analyst content mutation of the assessment, its risks and their control implementations (ASSESS-24 criterion 2):

| Route family | Owner phase |
| --- | --- |
| `PATCH /api/v1/risk_assessments/{assessmentId}`; `POST /api/v1/risk_assessments/{assessmentId}/risks`; `PATCH /api/v1/risks/{riskId}` (the editor and the Risk Register); control implementation create, update and `DELETE /api/v1/control_implementations/{implementationId}` | v1 |
| Phase 12's AI decision operation and its enqueue routes | Phase 12 |
| Risk withdrawal and reinstatement; suggest and rewrite enqueue; risk proposal decisions | Phase 16 |
| The owner batch; opening a response round; response decisions; residual reassessment | Phase 17 |
| The executive approver batch and the risk update's `executiveApprover` | this phase |
| Bulk edits and imports | Phase 18 (through the same guard) |

A static test in the Phase 16 style proves every handler reaches the guard. A job reaching execution or completion during a round records its proposals as lapsed (Phase 16 D-22, D-40). **Reversibility: costly**: every mutation path reads it.

**What stays allowed** (D-24): every read; the deciders' acts; recall, and release and close, by the assigned analyst; reassignment but not unassignment (Phase 13's `ASSIGNMENT_REQUIRED`, the Phase 13 amendment); notes (the request stays `under-review`, inside Phase 13's window); Phase 17.2's contest replies and "kept" answers. A reassignment during a round leaves the round and its decisions as they are; the new assignee inherits recall and release and close, and their release confirmation is their own attestation of the content reviewed and accepted. Mark reviewed, its Undo and asking a peer are refused while any round is open (record 1).

## Authority and the Appetite

**The authority table** (D-26; decision 8), read from the appetite's one configuration point; authority goes by the residual rating whichever the choice:

| Residual rating | Who acts | Valid when | Authority | Review interval | Exception |
| --- | --- | --- | --- | --- | --- |
| Low, Moderate | the risk owner decides | the owner's decision stands | `risk-owner` | 12 months | no |
| High | the risk owner decides, then the named executive approver approves that decision | both stand, the approval naming the owner's current decision | `risk-owner-with-executive-approval` | 6 months | no |
| Critical | the risk owner proposes, then only the named executive approver decides | the executive approver's decision stands | `executive-exception` | 3 months | yes: `isExempted` and `exemptionReviewDate` at the review date (record 3) |

The rating is the one the round locks. A decision is valid exactly when its acts stand under this table and their fingerprints match the risk; the server derives it, and the web shows it.

**The configuration point** (D-58). `apps/backend/src/csrm/risk-scale.ts` (Phase 12's module, beside `acceptProposalAllowed`) gains `RiskAppetite` (per rating: `authority`, `reviewIntervalMonths`, `exception`, `executiveApproverRequired`), `DEFAULT_RISK_APPETITE` with the table above (Low and Moderate: owner, 12 months; High: owner then executive approver, 6; Critical: executive exception, 3), the getter `riskAppetite()`, and `acceptanceAuthority`, `reviewIntervalMonths`, `isException`, `executiveApproverRequired` and `reviewDateFor`, each taking the appetite as an optional last argument. `acceptProposalAllowed` stays its own rule: decision 8's AI rule is separate from the decider's authority, so widening owner authority for High never lets the AI propose Accept for High. The defaults ship in code with no environment variable; Phase 22 replaces the getter's body with an Admin-maintained value and no caller changes. The server projects each risk's authority, interval and preview review date; the web never computes them.

**An appetite change applies from the next submission, never to an open round.** Decision rows store the authority, rating and review date they were made under, so a later change never rewrites a recorded decision, and an open round's validity is judged by the authority recorded when it opened. Whether an Admin change should ever reach an open round, and how a multi-instance deployment refreshes the getter, are Phase 22's questions, recorded here as the seam.

**Review dates** (D-36). Each completing act's review date is `addUtcMonths(utcToday(now), reviewIntervalMonths(rating))`, computed once on the server in the act's transaction from the same clock reading that stamps `recordedAt`, shown in the confirmation, and never chosen by the decider in this phase (deferred: an earlier review date). UTC calendar dates follow the repository's `utc-date.ts` convention, and `addUtcMonths` clamps a missing month end to the month's last day, never rolling forward. For Critical, the same date is the exemption's review date (record 3).

## Decisions

**Accept** (D-27) retains the risk with no further treatment. It needs a rationale (plain text, required; at High and Critical the field asks why treatment is not practicable, G-14), and is offered only for a risk with no planned control implementation (`controlStatus` `Planned` on any of its implementations), because the residual rating counts planned controls: otherwise Strapi refuses it with 409 `ACCEPT_NOT_AVAILABLE`, for the owner and for the Critical executive alike.

**Treat** (D-28) commits to a treatment plan (required), a treatment owner found by name through the hardened people search (required; an eligible person; the form defaults it to the risk owner, never the server; G-17; an ineligible person is `OWNER_NOT_ELIGIBLE`), a resolve date (`treatmentResolveDate`, required, strictly after today's UTC date and no later than `addUtcMonths(today, 60)`) and an optional rationale. The treatment starts at `Not Started` when the decision reaches the risk at release. The form shows the resolve date as a date only (Phase 20 owns the due state).

**High** (D-29). The owner decides (Accept or Treat), then the named executive approver approves that exact decision ("Approve decision", optional comment of at most 500 characters, behind a confirmation). The approver cannot substitute another choice, and there is no decline: an approver who disagrees leaves it unapproved and, from Phase 17.2, raises a contest point. An owner revision supersedes the approval and asks the approver again.

**Critical** (D-30). The owner proposes, with the same form and rules as a decision; then only the named executive approver decides, as a time-limited exception, pre-filled from the proposal, as proposed or differently (Accept or Treat with every field the choice needs), with the rationale always required. Once the approver has decided, the owner's proposal is closed for the round (`DECISION_NOT_AVAILABLE`, `because: "executive-has-decided"`); the approver may revise until release. The confirmation says it records an exception reviewed within three months.

| Rating | Allowed acts, in order | `acceptanceState` after |
| --- | --- | --- |
| Low, Moderate | owner `decide` (revisable) | `decided` |
| High | owner `decide` → executive `approve` (naming the owner's standing decide); an owner revision supersedes the approval | `awaiting-executive` after the owner; `decided` after the approval; `awaiting-executive` again on revision |
| Critical | owner `propose` (revisable until the executive decides) → executive `decide` (revisable) | `awaiting-executive` after the proposal; `decided` after the executive's decision |

**Who may act, and the refusal order** (D-31). Only the named person acts: Strapi checks the caller against the risk's `riskOwner` or `executiveApprover`, never a role. The decision operation is a participant operation through the Requestor birthright, so no Security Analyst grant reaches it as such. Strapi refuses, with persistence deep-equal, in this order:

1. a reader who is not a participant and not a Security Analyst, or a batch naming a missing risk: 404 for the whole batch (Phase 17 D-24; Phase 16's batch rule);
2. the service identity, whatever it holds: 403 (`SERVICE_IDENTITY_REFUSED_OPERATIONS`);
3. a Security Analyst not named on the risk, the assigned analyst included (who can never be named): 403 `NOT_A_PARTICIPANT` where they take no part, `DECISION_NOT_PERMITTED` where they do;
4. a participant not named on that risk (the Requestor on another owner's risk, another owner): 403 `DECISION_NOT_PERMITTED`;
5. then the 409s: `ACCEPTANCE_ROUND_NOT_OPEN`, `ACCEPTANCE_ROUND_CHANGED`, `RISK_WITHDRAWN`, `DECISION_NOT_AVAILABLE`, `DECISION_CHANGED`, `ACCEPT_NOT_AVAILABLE`.

An analyst named as an owner or approver (anyone but the assignee may be) decides from their own decision panel on the analyst page through the same operation, and loses their analyst acts on that assessment.

**The decision route's 409 names its item** (17.1-PLAN-CHECK new decision 23, approved). Each per-item 409 carries `details.riskId`, the refused item's Risk documentId, beside `details.because`, in the new `RiskDecisionRefusalErrorResponse`, which takes `ExecutiveApproverRefusalErrorResponse`'s form: a closed `error.details: { reason, riskId, because? }`, `riskId` required, `reason` one of the seven per-item reasons (`ACCEPTANCE_ROUND_NOT_OPEN`, `ACCEPTANCE_ROUND_CHANGED`, `RISK_WITHDRAWN`, `DECISION_NOT_AVAILABLE`, `DECISION_CHANGED`, `ACCEPT_NOT_AVAILABLE`, `OWNER_NOT_ELIGIBLE`) and `because` one of `allowedActFor`'s five codes, present with `DECISION_NOT_AVAILABLE`. The operation's `409` is a `oneOf` of it and `AssessmentWorkflowErrorResponse`, which keeps the item-free `ASSESSMENT_NOT_MUTABLE`. The web then reads 17.1-UI-SPEC §12 V4 verbatim with the named item's risk number and prepared treatment owner, and attaches field errors to its form. It is one route's error response, so new decision 18's objection to a new schema on every content route does not arise.

**The five `because` words** (new copy for the pilot's approval at 17.1-01's checkpoint, G-6; new decision 23). They fill V4's `{served reason}` in `{risk number} can’t take this decision now: {served reason}. Refresh the page.`:

| `because` | Words |
| --- | --- |
| `owner-has-not-decided` | its risk owner hasn’t decided yet |
| `executive-has-decided` | its executive approver has already decided it |
| `owner-proposal-missing` | its risk owner hasn’t proposed a decision yet |
| `not-this-rating` | its rating doesn’t take this decision |
| `revision-limit` | it has had as many revisions as a round allows |

**The decision item**, closed per act:

| Field | `decide` (owner; executive on Critical) | `propose` (owner, Critical) | `approve` (executive, High) |
| --- | --- | --- | --- |
| `riskId`, `roundNumber`, `act` | required | required | required |
| `choice` (`Accept`, `Treat`) | required | required | forbidden |
| `rationale` | required for Accept and for an executive's decide on Critical; otherwise optional | as decide | forbidden |
| `treatmentPlan`, `treatmentOwnerId`, `treatmentResolveDate` | required for Treat; forbidden for Accept | as decide | forbidden |
| `approvesDecisionId` | forbidden | forbidden | required |
| `comment` (≤ 500) | forbidden | forbidden | optional |
| `revisesDecisionId` | required when the actor already has a standing act on the risk in this round, else forbidden | as decide | as decide |

**The immutable row** (D-32). Each act is one `CsrmRiskDecision` row: the risk, the assessment and the acceptance round; the actor and their part; the act; the choice; the rationale or comment; for Treat the plan, treatment owner and resolve date; the residual rating and the authority exercised; the review date on the completing act; the fingerprint, its version and the snapshot; the revision and the row it supersedes; for an approval, the row it approves; for a void, the rows it voids, its cause and round; `recordedAt`. A revision or a void adds a row; no row is ever updated or deleted. Rows follow the assessment record's retention. **Reversibility: one-way.**

**The cached state** (D-33). `acceptanceState` is the one server-owned current fact the gates, lists, counts and Phase 20's reminders read, never parsing the rows (the 06.8 posture). A pure function derives it from the risk's rows and is the single definition; the stored value is its cached result, written in the same transaction as the rows, and the integration tests prove they agree. Submission sets it for every active risk after the voids; each act updates it; a recall leaves it; a withdrawal clears it; release and close leaves `decided`.

**Recording** (`recordRiskDecisions`, `POST /api/v1/risk_assessments/{assessmentId}/risk_decisions`, body `{ items: [...] }`; D-34). The decider prepares each decision in a form pre-filled with the analyst's recommendation, kept for the browser session with Phase 10's navigation guard, with nothing written until they record. One or several prepared decisions are recorded together behind one confirmation that lists each risk, its choice, its authority and its review date, and for Accept says the risk is retained without further treatment (G-4). The batch is 1 to 200 items, one per risk, all or nothing in one transaction under the assessment's serialisation and lock. Every item carries the round number the decider saw (`ACCEPTANCE_ROUND_CHANGED` when it moved), and an approval carries the decision row it approves (`DECISION_CHANGED` when the owner revised meanwhile), so nothing is decided on a stale view. An item byte-equal to the actor's standing act is `unchanged`, not a new row. The result is `{ applied, unchanged }` with each risk's new state.

**Revisions** (D-35). Until release, while a round is open, a decider revises their own act through the same form and confirmation: a new row with the next revision number superseding the previous one. An owner's revision of a High decision supersedes its approval and asks the approver again; an owner cannot revise a Critical proposal once the approver has decided. At most 20 revisions per actor per risk per round (`DECISION_NOT_AVAILABLE`, `because: "revision-limit"`). The revision trail shows under each risk for every participant and analyst (G-12).

## Fingerprints and Voids

**One pure module** (D-37), `apps/backend/src/csrm/decision-fingerprint.ts`: SHA-256 over the sorted-key JSON of a frozen per-version field allowlist, `sha256:` plus lowercase hex. Canonical form: sorted keys; absent and `null` both `null`; strings as stored; relations as documentId strings; dates as `YYYY-MM-DD`; arrays sorted by a stable key.

- **Decision scope v1**: exactly the participant projection's risk and control-implementation fields (Phase 17's allowlist with the issue statement, cause, impact and both rating rationales), `riskOwner` and `executiveApprover`, the recommendation (`treatmentAction`, `treatmentPlan`, `treatmentOwner`, `treatmentResolveDate`) and each control implementation as disclosed, sorted by documentId. It excludes assessment-level fields (G-15: "A change only to assessment-level fields voids nothing"), analyst-only working fields (`comments`, `escalationDetails`, AI provenance, readiness, review facts), server-owned decision, withdrawal and exemption facts, and timestamps: a decider decides on what they can see, and a change they cannot see must not void their decision or hint that a hidden field exists (the Orchestrator Confirmation's reading of G-15).
- **Review scope v1** (record 1): every analyst-editable field of the assessment and of each risk with its control implementations.
- **Versioning.** Each row stores its fingerprint, its `fingerprintVersion` and the `snapshot` it was computed from, so current content is compared under the row's own version and Phase 17.2's before-and-after diffs the snapshot. A unit test asserts that the v1 decision allowlist equals the participant projection's allowlists, so a later projection change fails the test and forces a deliberate v2; a change of scope is a new version that never voids a decision on its own. **Reversibility: costly.**

**Voids at submission** (D-38). Voids happen when round n+1 opens, never during the analyst's rework: submission compares each standing act's fingerprint with its risk's current fingerprint; each changed risk's standing acts get one `void` row (cause `risk-changed`, `voidRoundNumber` n+1, shown as "superseded by a change in round {n+1}"), kept in the history; the risk returns to `awaiting-owner`; its deciders are told to decide again (`decision-voided`). Unchanged risks keep their acts and state. A risk added since, or reinstated, starts at `awaiting-owner`.

**Voids at withdrawal** (D-39). Withdrawing a risk (Phase 16, only possible between rounds) voids its standing acts at once (cause `risk-withdrawn`, `round` null) and clears its state; a reinstated risk is decided again (Phase 16's seam S-6). No notification is sent and participants see neither the void nor the risk (Phase 16 D-08); the analyst's view shows the void.

**Between rounds** (D-40) the analyst detail shows, per risk, whether its recorded decision will stand at resubmission or be voided ("Changed since {owner} decided in round {n}: they will decide again"), derived from the fingerprints at read time. A decider whose decision was voided sees in round n+1 that it no longer stands because the risk changed; Phase 17.2 adds each changed field's before and after from the snapshot.

## What Participants Read

The participant projection (Phase 17 D-25, `ParticipantAssessmentDetail`) gains, on the existing participant branches of the three read routes (D-47 as amended by the Orchestrator Confirmation):

- the stage `awaiting-acceptance` and the acceptance round summary (number, the analyst's message, opened and closed), and the recall reason in the recall's round history entry and on the page the `acceptance-round-recalled` notification opens;
- per active risk: the analyst's recommendation, labelled as the Security Analyst's; the executive approver's display name; the decision state; the authority its rating needs; its standing acts (who, part, choice, rationale, plan, treatment owner, resolve date, review date); and its revision and void trail (G-12: "the decisions and their history"), voids at withdrawal excepted;
- the viewer's own pending acts, with what each needs;
- the viewer's part `executive-approver` where it applies.

Everything a decision rests on is already in Phase 17's allowlist (the issue statement, cause, impact and rating rationales: the Orchestrator Confirmation), and the decision fingerprint follows the projection. Phase 12's participant disclosure gains that a Security Analyst reviewed the assessment and, where the policy needed it, a second approved it, worded per stage by the 17.1-UI-SPEC.

**Analyst-only** (Phase 17 D-26): the review facts, "changed since review", the peer approval, the between-rounds "will stand or be voided" flag, voids at withdrawal and the withdrawn risks themselves. The analyst detail (D-48) adds each risk's executive approver, the current or latest acceptance round with its `lastDecisionId`, each risk's decision state, standing acts and trail, `submissionReadiness`, `releaseReadiness` (now release-and-close readiness, record 3) and the viewer's allowed actions, derived by the server so the offered actions match what Strapi allows (UX-06 criterion 1).

## Notifications

This phase's kinds join Phase 19.1's closed registry (`apps/backend/src/api/csrm-notification/notification-kinds.ts`) through its one service, with no schema change, each written in the same transaction as its event (D-54). Part `executive-approver` joins `NOTIFICATION_PARTS`. Facts carry identifiers and numbers only. The dated amendment to `phase-19.1-notifications.md` records them.

| Kind | Event | Recipient and part | Facts | Destination | Read by acting | Read by reversal |
| --- | --- | --- | --- | --- | --- | --- |
| `acceptance-requested` | An acceptance round opens | Each participant with an act to make in it, in `requestor` or `risk-owner` (or `executive-approver` when only an approval waits) | `{ roundNumber, riskCount }` | `/app/assessments/{id}#your-decisions` | Recording one's acts in the round | Recall |
| `decision-voided` | A round opens and voids acts | Each decider whose acts were voided, in their part; it replaces `acceptance-requested` for that recipient | `{ roundNumber, voidedCount, newCount }` | `#your-decisions` | As above | Recall |
| `executive-approval-requested` | An owner's High decision or Critical proposal is recorded or revised, or a round opens with an approver's act pending | The named executive approver, `executive-approver`; subject adds the risk | `{ roundNumber, decisionId }` | `#your-decisions` | Approving or deciding | An owner revision (a new one is sent); recall |
| `decision-recorded` | A decider records one or more acts | The assigned analyst, `security-analyst` (none while unassigned), one per batch | `{ roundNumber, actCount, allDecided }` | `/app/review/assessments/{id}#acceptance-round` | Release and close | Recall |
| `acceptance-round-recalled` | The assigned analyst recalls a round | Every participant, in their part | `{ roundNumber }` | The participant page | none | none |
| `assessment-released` (Phase 19.1's kind, reused) | Release and close | Every participant, in their part | as today | unchanged | none | none |
| `peer-approval-requested` | The assigned analyst asks a colleague | The named colleague, `security-analyst` | `{ }` | `/app/review/assessments/{id}#peer-approval` | Approving | Another colleague asked; the review withdrawn |
| `peer-approval-given` | The colleague approves | The assigned analyst, `security-analyst` | `{ }` | `/app/review/assessments/{id}#review-and-submit` | none | none |

- **`assessment-released` is reused**, worded at read time with a closed lead from the request's `closed` status ("released and closed"), so earlier notifications stay readable and worded (Orchestrator Confirmation).
- **The analyst-participant destination** (17.1-PLAN-CHECK iteration 2, decision 11, approved, extending Phase 17's ruling 10): for a recipient who is a human Security Analyst, an `acceptance-requested`, `decision-voided` or `executive-approval-requested` opens `/app/review/assessments/{id}#your-decisions`, the analyst-participant panel 17.1-15 builds. It is a second exception to 19.1 D-08 and D-17, beside Phase 17's `response-requested`; 17.1-03 extends the assumption-delta test (`apps/backend/tests/notification-kinds.unit.test.ts` :633).
- **The web and the specification.** The web's closed destination parser (`apps/csrm/src/features/notifications/notifications-domain.ts`, `ASSESSMENT_PAGE`) and the specification's `Notification.destination` `pattern` widen to the four anchors `#your-decisions`, `#acceptance-round`, `#peer-approval` and `#review-and-submit` on both page prefixes, keeping `#your-response` and `#participants`. Both specification changes, with the new `NotificationKind` values, sit inside Phase 19.1's stripped `NotificationKind` and `Notification` keys, so they need no `PHASE17_1_CONTRACT_DELTA` entry.
- **Phase 19.1's rules hold** (D-55): never to the actor, a service identity or an inactive user; nothing about a record the recipient may no longer read (a former owner's or a cleared approver's notifications leave the list); worded at read time for the recipient. The two peer kinds extend G-18's list under decision 18's rule that people are told when work waits for them (Orchestrator Confirmation; NOTIFY-01 records them).

## Operations, Functions, Reasons and Bounds

**Operations** (D-03; constants in `apps/backend/src/api/csrm-assessment/operations.ts`, group `CSRM_ACCEPTANCE_OPERATIONS`, shared with record 1). All under `/api/v1` on the shared `idambox-keycloak` bearer:

| Operation | Method and path | operationId | Body | Success |
| --- | --- | --- | --- | --- |
| `setExecutiveApprovers` | `PUT /risk_assessments/{assessmentId}/executive_approvers` | `assessment-workflow/set-risk-executive-approvers` | `{ items: [{ riskId, approverId \| null }] }`, 1 to 200 unique risks | `{ applied, unchanged }` |
| `submitFinalAssessment` | `POST /risk_assessments/{assessmentId}/acceptance_rounds` | `assessment-workflow/submit-final-risk-assessment` | `{ message?: string \| null }` | 201, the round |
| `recallAcceptanceRound` | `POST /risk_assessments/{assessmentId}/acceptance_rounds/{roundNumber}/recall` | `assessment-workflow/recall-acceptance-round` | `{ reason }` | 200 |
| `listAcceptanceRounds` | `GET /risk_assessments/{assessmentId}/acceptance_rounds` | `assessment-workflow/get-acceptance-rounds` | none | `{ data: { rounds, decisions } }` |
| `recordRiskDecisions` | `POST /risk_assessments/{assessmentId}/risk_decisions` | `assessment-workflow/record-risk-decisions` | `{ items: [...] }`, 1 to 200, one per risk | `{ applied, unchanged }` |

The existing `PATCH /api/v1/risks/{riskId}` (`update-risk`) and risk create gain `executiveApprover` (`string | null`), under the same validation, with `ExecutiveApproverRefusalErrorResponse` on their 409. Every body is parsed closed.

**Functions** (D-59), in both catalogue copies, byte-identical, never granted to `role.security_analyst_agent`:

| Function | FunctionApis | Granted to | `HUMAN_ANALYST_ONLY_OPERATIONS` |
| --- | --- | --- | --- |
| `function.risk_owners.executive_approvers_api` | `.api.01` the batch | `role.security_analyst` | yes |
| `function.acceptance_rounds.manage_api` | `.api.01` submit, `.api.02` recall | `role.security_analyst` | yes, both |
| `function.acceptance_rounds.read_api` | `.api.01` the acceptance read | `role.security_analyst`, `role.requestor` | no |
| `function.risk_decisions.record_api` | `.api.01` record decisions | `role.requestor` | no |

Each human-only literal is also in the matrix mirror. The acceptance read and the decision operation join Phase 19's `SERVICE_IDENTITY_REFUSED_OPERATIONS`, so the service identity is refused 403 whatever it holds, its Requestor birthright included. Catalogue design note 16, beginning `Phase 17.1 `, records these with record 1's Functions; `PHASE17_1_CONTRACT_DELTA` names it. No new IdamBox Role (G-11 to G-14).

**The policy's refusal sentences** (new copy for the pilot's approval at 17.1-01's checkpoint, as Phase 17's decision 5 was; new decision 15). Each has its own branch, because without one a new literal falls through to `CSRM questionnaire governance requires a human Security Analyst.` or `CSRM exports are refused to automation identities.`:

- `humanAnalystDenialMessage`, executive approver naming: `CSRM executive approver naming requires a human Security Analyst.` (17.1-06);
- `humanAnalystDenialMessage`, submitting and recalling: `CSRM acceptance rounds require a human Security Analyst.` (17.1-07);
- `serviceIdentityDenialMessage`, the acceptance read and the decision operation: `CSRM risk acceptance is refused to automation identities.` (17.1-07, 17.1-08).

**Reasons** (D-03 item 11; 409 unless stated), appended to `apps/backend/src/csrm/conflict-reasons.ts`, the web's closed list and the `reason` enums and descriptions of `AssessmentWorkflowErrorResponse` and `QuestionnaireWorkflowErrorResponse` (17.1-03), with plan 10-06's proof:

- `SUBMISSION_NOT_READY` (with `details.outstanding: [{ scope, key, riskNumber? }]` in `AcceptanceReadinessErrorResponse`), `PEER_APPROVAL_REQUIRED`;
- `ACCEPTANCE_ROUND_OPEN`, `ACCEPTANCE_ROUND_NOT_OPEN`, `ACCEPTANCE_ROUND_CHANGED`, `ACCEPTANCE_ROUND_LIMIT`;
- `EXECUTIVE_APPROVER_NOT_ELIGIBLE` (with `details: { riskId, eligibility }` in `ExecutiveApproverRefusalErrorResponse`), `EXECUTIVE_APPROVER_NOT_NEEDED`, `ACTOR_IS_EXECUTIVE_APPROVER`;
- `DECISION_NOT_AVAILABLE` (with `details.because`, one of `allowedActFor`'s five codes; on the decision route with `details.riskId` in `RiskDecisionRefusalErrorResponse`), `DECISION_CHANGED`, `ACCEPT_NOT_AVAILABLE`, `DECISION_FIELD_NOT_WRITABLE` (record 3);
- 403 `DECISION_NOT_PERMITTED`.

Reused: Phase 13's `REQUEST_UNASSIGNED`, 403 `NOT_ASSIGNED_ANALYST` and 403 `OWN_REQUEST` (already published by Phase 17); Phase 16's `ASSESSMENT_NOT_MUTABLE` and `RISK_WITHDRAWN`; Phase 17's `RESPONSE_ROUND_OPEN`, `ACTOR_IS_RISK_OWNER`, `OWNER_NOT_ELIGIBLE` and 403 `NOT_A_PARTICIPANT`. The web's sentences are 17.1-UI-SPEC §12 V2 to V4 and V6, with the five `because` words above and the save-path sentences of record 1.

**Bounds.** Rationale and treatment plan 1 to 2,000 characters after trim; approval comment at most 500; recall reason 1 to 500 (`parseReasonText`); submission message at most 2,000, optional, never sent to the AI; decision and executive approver batches 1 to 200 unique risks; resolve date strictly after today's UTC date and no later than `addUtcMonths(today, 60)`; at most 20 acceptance rounds per assessment (`ACCEPTANCE_ROUND_LIMIT`); at most 20 revisions per actor per risk per round (`DECISION_NOT_AVAILABLE`, `because: "revision-limit"`).

## Write Discipline

- **Rounds** of kind `acceptance` are opened only by submit and closed only by recall (`recalled`) and release and close (`completed`, record 3), each in one transaction under the assessment's serialisation and lock; an assessment has at most one open round of either kind; `outcomeReason` is written only by recall.
- **Decision rows** are appended only by the decision operation (`decide`, `propose`, `approve`), by submission (`void`, `risk-changed`) and by withdrawal (`void`, `risk-withdrawn`). No row is ever updated or deleted, and no update or delete path exists; a static test greps the source for writes to `csrm-risk-decision` other than `create`.
- **`acceptanceState`** is written in the same transaction as the rows that change it, by the one derivation, and cleared only by withdrawal.
- **`executiveApprover`** is written only by the batch, the risk update and risk create (each through the guard), and cleared by a rating change below High in the same inner update.
- `recordedAt`, `reviewDate`, `authority`, `residualRating`, `fingerprint`, `fingerprintVersion`, `snapshot` and `revision` are server-derived; clients cannot submit or override them.

## What This Extension Does Not Add

- **No decline** of a risk, and no approver reject (G-14; Phase 17.2's contest point is the channel).
- **No contest points** (Phase 17.2).
- **No executive role**: the executive approver is a person named on the risk, reached through the Requestor birthright, never an IdamBox Role.
- **No decisions on withdrawn risks** (`RISK_WITHDRAWN`).
- **No decider-chosen review date** (deferred: an earlier review date).
- **No second round entity, no core route for `CsrmRiskDecision`, and no development seed of an assessment awaiting acceptance.**

## Audit Semantics and Limitation

`CsrmRiskDecision` is the authority record for the acceptance flow: every act with its actor, part, authority, rating, content fingerprint and snapshot, revisions and voids, readable through the acceptance read under the participant rule and through the analyst detail, never through an unscoped endpoint. It is scoped to one assessment and follows its retention. It records only acts in this flow: risks released before Phase 17.1 have no rows, and their v1 treatment fields stand as released, with no decision block (17.1-UI-SPEC §8). It does not record Admin appetite changes (Phase 22) or post-release treatment tracking (Phase 20), and it is not a cross-aggregate audit trail.

## Migration

Additive: one new collection, two risk attributes and one round attribute. Strapi's schema sync creates the table, columns and link tables at boot, and `apps/backend/database/migrations/` stays empty (the 06.1, 06.8, 12, 13, 16 and 17 precedent). The proof boots a fresh test database: existing unreleased assessments read with no acceptance round and every risk's `acceptanceState` null; existing released assessments keep their `approved` request and every read. The operator's development database shows the new table and columns after the orchestrator's next Strapi start. The content-type freeze check then lists exactly the approved schema files, and `apps/backend/types/generated/*.d.ts` are regenerated and committed with 17.1-03's schema change only (form 10).

## Dated Amendments

Written on 2026-11-08 by plan 17.1-01 with this record, each in its own record with its own `### Affected Workstreams` and its own approval line:

- **`phase-16-risk-withdrawal-and-history.md`**, "Phase 17.1 amendment (2026-10-01): executive approvers and decisions": executive approver changes as field changes; the rating-driven clearing recorded in the rating change's own event; the history source `decision`; withdrawal voids standing acts (D-15, D-17, D-39, D-43).
- **`phase-17-response-rounds.md`**, "Phase 17.1 amendment (2026-10-01): acceptance rounds": the kind, the outcomes and `outcomeReason`; at most one open round of either kind; release-for-response readiness gains `noAcceptanceRoundOpen`; the gate fact written by the first submission when no response round ran (D-21, D-22).
- **`phase-17-participant-read.md`**, "Phase 17.1 amendment (2026-10-01): executive approvers and decisions": the part `executive-approver`, the stage `awaiting-acceptance`, the decisions and their trail, the recall reason, and the decision fingerprint following the projection (D-18, D-47).
- **`phase-19.1-notifications.md`**, "Phase 17.1 amendment (2026-10-01): acceptance kinds": the seven new kinds, the part, `assessment-released` worded with the closed lead, the destinations, and the analyst-participant exception for the three decider kinds (D-54, D-55; decision 11).

## Affected Workstreams

`apps/backend` is shared by every workstream (`.planning/PROJECT.md`, "GSD Workstreams", "The shared backend"): `csrm` (`apps/csrm`), `iam` (no application: the midPoint identity engine and Strapi SCIM), `lms` (`apps/lms`, which does not exist yet) and `demo` (no application; its showcase scenarios under `apps/csrm/e2e/showcase/`, outside CSRM's run).

- **`csrm`** is the only workstream whose application reads `CsrmRiskDecision`, `executiveApprover`, `acceptanceState`, the acceptance rounds or the new notification kinds, and the only caller of this record's operations.
- **`iam`** reads shared files this record changes (the policy, the catalogue, the specification, the conflict reasons, the harness, the development fixture subjects and the realm import) and none of Phase 17.1's names. iam's `docker/midpoint/e2e/journey-seed.test.mjs` pins a digest of the realm import (position (3)).
- **`lms`** reads and changes shared files this record changes and none of Phase 17.1's names; `apps/lms` does not exist yet. Its transport counts (position (2)) and its realm count (position (3)) move.
- **`demo`** has no application and calls none of these operations; its personas (`docker/showcase/personas.json`) are unchanged, and record 3 states the showcase change.

The three greps, each run on 2026-11-08 from the repository root at `a4567d38` (the pilot's `PHASE_17_1_BASE` plus planning-only commits):

- **Grep A**, the shared files Phase 17.1 changes:
  - `grep -rlE "csrm-authorization|idambox-csrm-role-function-api-catalogue|served-operations|specification\.json|conflict-reasons|eligible-person|isEligiblePerson|released-assessment-read|assessment-scope|strapi-http-harness|development-fixture-subjects|idambox-realm|risk-scale|request-assignment|notification-kinds|contract-catalogue|lms-transport-identity|lms-domain-development-people|journey-seed|showcase/02-assessment" .planning/workstreams/iam/` printed 46 files (exit status 0): 4 in IAM phase 01, 17 in phase 02, 15 in phase 03, 1 in phase 04, 7 in phase 05, `milestones/v1.0-MILESTONE-AUDIT.md` and `STATE.md`.
  - The same pattern over `.planning/workstreams/lms/` printed 58 files (exit status 0): 22 in LMS phase 01, 12 in phase 02, 20 in phase 03, and `PROJECT.md`, `REQUIREMENTS.md`, `ROADMAP.md` and `STATE.md`.
  - The same pattern over `.planning/workstreams/demo/` printed 4 files (exit status 0): phase 02's `02-CONTEXT.md` and `02-REVIEW.md` (each matching only `idambox-realm`), phase 03's `03-REVIEW.md` and `STATE.md` (each matching only `showcase/02-assessment`).
- **Grep B**, Phase 17.1's own names: `grep -rlE "csrm-risk-decision|CsrmRiskDecision|acceptance_rounds|risk_decisions|peer_approval|executive_approvers|executiveApprover|acceptanceState|reviewWithdrawn|PHASE17_1_CONTRACT_DELTA|phase17-1-contract-before|phase-17\.1-" .planning/workstreams/iam/` printed nothing (exit status 1), and the same pattern over `.planning/workstreams/lms/` and `.planning/workstreams/demo/` printed nothing (exit status 1 each).
- **The direct callers** over `apps/` outside `apps/csrm` and `apps/backend/src/api/csrm-*`: `git grep -lE "api/v1/risk_assessments/[^ ]*/(release|review|peer_approval|peer_approvers|acceptance_rounds|risk_decisions|executive_approvers)" -- apps packages docker scripts ':!apps/csrm' ':!apps/backend/src/api/csrm-*'` printed 14 files (exit status 0), all csrm's except lms's `apps/backend/tests/keycloak-identity.integration.test.ts` and `apps/backend/tests/keycloak-identity.unit.test.ts` (lms 02-07), which name only the release operation's literal `POST:/api/v1/risk_assessments/{assessmentId}/release` (record 3, D-46). None names this record's operations.

The results equal the planning-time results of 2026-11-08 at `9cf9e920`'s code.

Each change this record makes to a shared file, with its backward-compatibility position (17.1-01 "Affected Workstreams"):

1. **The contract digest** (decision 2, approved; form 7). This record's paths, schemas (`ExecutiveApproverBatchRequest`, `ExecutiveApproverBatchResult`, `ExecutiveApproverRefusalErrorResponse`, the acceptance round and decision schemas, the decision batch and `RiskDecisionRefusalErrorResponse`), Functions, FunctionApis and grants (`role.security_analyst` for the batch, submit, recall and the read; `role.requestor` for the read and the decision operation) are keys of the one closed `PHASE17_1_CONTRACT_DELTA`, each added in the same commit as its change, in `apps/backend/tests/contract-catalogue.integration.test.ts`; existing keys this record modifies (for example `executiveApprover` on the risk mutation request and the readiness schemas) take a before-image in `apps/backend/tests/fixtures/phase17-1-contract-before.json`, script-copied from the base, unless an earlier delta already restores them. Phase 17.1's restoration runs before Phase 17's and 19.1's, so iam's specification digest (`e8435422…`), lms's catalogue digest (`e35454762…`) and `USER_BEARER_OPERATION_COUNT` 129 stay byte-identical and are never re-pinned, and Phase 17's delta is never reopened. The notification kinds and destination pattern sit inside Phase 19.1's stripped keys and need no entry.
2. **lms's transport counts** (decision 3, approved; form 8). `apps/backend/tests/lms-transport-identity.unit.test.ts` :160 (`121` at the base) and :165 (`141`) are raised by each serving plan's own additions only, no other line changed: 17.1-06 by one each (127 and 147), 17.1-07 by three each (130 and 150) and 17.1-08 by one each (131 and 151), every route in `routes/csrm-assessment.ts`, one of the 20 files lms counts. `apps/backend/tests/lms-transport-contract.unit.test.ts` is never edited. Every `docs/references/served-operations.json` change and every `apps/csrm/app/globals.css` edit is listed in its plan's summary for the pilot to pass to lms; no lms-frozen input changes. csrm's own `HUMAN_ANALYST_ONLY_COUNT` (`apps/backend/tests/authorization-matrix.integration.test.ts` :305) continues record 1's chain: 52 (17.1-06), 53 and 54 (17.1-07), each `+ insightOperations.size`.
3. **The executive approver persona** (decision 4 as amended, approved; 17.1-17; D-61). Morgan Lee, `morgan.lee@idambox.com`, username `morgan.lee`, development sign-in label `Chief Operating Officer` (a persona label that does not read as an IdamBox Role), Requestor birthright only, realm password `morgan`, seeded behind `IDAMBOX_SEED_CSRM` and the development identity:
   - exactly one entry `"morgan.lee@idambox.com": "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e04"` after Riley's in `apps/backend/src/keycloak/development-fixture-subjects.ts`, whose comment then reads "Jane, Bob, Riley and Morgan for CSRM"; `…5e04` sits in CSRM's range from `…5e01`, clear of lms's from `…5e11` and demo's from `…5e21`, which `apps/backend/tests/fixed-keycloak-ids.unit.test.ts` checks;
   - exactly one realm user `morgan.lee` directly after Riley's in `docker/keycloak/import/idambox-realm.json`, so "the fixture ids match the local realm import" still holds;
   - lms's realm count in `apps/backend/tests/lms-domain-development-people.integration.test.ts` :61 (`assert.equal(realm.users.length, 8);`) from 8 to 9 in the same commit;
   - iam's realm digest re-pinned in `docker/midpoint/e2e/journey-seed.test.mjs` (:56) in that commit, after proving Morgan is the only realm change.

   Both Keycloak paths change only under the pilot's reviewed Keycloak-path exception (17.1-17, "The Keycloak-path exception"). No flag or `.env` file changes, and Keycloak is never started. The pilot carries the recommendation that lms count only the users it owns.
5. **The conflict reasons and refusal sentences** (decision 6, approved; new decisions 15 and 23). This record's reasons are appended to both closed lists and to the `reason` enums and descriptions of `AssessmentWorkflowErrorResponse` and `QuestionnaireWorkflowErrorResponse`, with the three new error schemas (`AcceptanceReadinessErrorResponse`, `ExecutiveApproverRefusalErrorResponse` and record 3's `ReleaseNotReadyErrorResponse`) and 17.1-08's `RiskDecisionRefusalErrorResponse`. Added values only; grep B shows iam and lms reference none of them. The new policy branches, the three new `HUMAN_ANALYST_ONLY_OPERATIONS` members (the batch, submit and recall) and the two new `SERVICE_IDENTITY_REFUSED_OPERATIONS` members (the acceptance read and the decision operation) are new operations, so no existing operation's decision or sentence changes, and `loadEffectiveGrants`, `isEligiblePerson` and the registered-source-service denial are unchanged.
6. **The harness**, additive: 17.1-03's `executive-approver` identity (`executive.approver@example.test`, display `Executive Approver`, Requestor role only; `identities.executiveApprover`, `users.executiveApprover`) and `setReviewFactsFixture` in `apps/backend/tests/helpers/strapi-http-harness.ts`. No eighth matrix caller (D-68): the executive approver's grants and refusals are proven by integration tests, and the seventh caller (`riskOwner`) states its outcome on every new route.

**The notification kinds** are additive registry rows, enum values and web parser values; every existing notification reads, is worded and links as today, and the widened destination pattern still matches every existing destination. iam and lms reference no notification name (grep B).

## Approval

The pilot writes the approval line; the executor never does. No schema file, catalogue entry, specification change or Strapi route change for Phase 17.1 lands before the pilot's dated approval line is written here, in `phase-17.1-review-and-peer-approval.md` and `phase-17.1-release-and-close.md`, and in the Phase 17.1 amendments to the Phase 04, 06.8, 13, 16, 17 (rounds and participant read), 19 and 19.1 records (D-01, G-6).

Status: **approved by the pilot on 2026-11-08** (G-6). What the pilot checked: the JDL (`CsrmRequestStatus` already holds `CLOSED`, `CsrmTreatmentAction` is `Accept` and `Treat`, and no JDL entity records a decision, so `CsrmRiskDecision` competes with no JDL name); the Strapi request enumeration (`approved`, `closed`); `csrm-authorization.ts`'s release literal and `released-assessment-read.ts`'s three forms; the role-function positions (Security Analyst only for review, peer approval, executive approver naming, submit, recall, and release and close, all human-only; the decision operation and the acceptance read through the Requestor birthright, refused to the service identity; no new IdamBox Role; AI never accepts, releases or closes); AGENTS.md's non-negotiables; `17.1-CONTEXT.md`'s decisions; and each Affected Workstreams section (grep A 46, 58 and 4 files; grep B empty; 14 direct callers, of which lms's two name only the kept release literal), with every change to a shared file disclosed and backward compatible, the digests and the 129 count never re-pinned.

The pilot's rulings at this checkpoint (2026-11-08):
- The self-relation fallback (`supersedesId` and `approvesId` as strings if a fresh boot refuses a unidirectional self-relation) is approved; 17.1-03 records which form the boot took.
- The string vocabularies closed in code (`acceptanceState`; the round's `kind` and `outcome`), Phase 17's precedent, are approved.
- An appetite change applies from the next submission, never to an open round; approved, with Phase 22's seam as recorded.
- The five `because` words and `details.riskId` in `RiskDecisionRefusalErrorResponse` (decision 23) are approved as new copy, verbatim as written above; so are the three policy sentences (`CSRM executive approver naming requires a human Security Analyst.`, `CSRM acceptance rounds require a human Security Analyst.`, `CSRM risk acceptance is refused to automation identities.`).
- Decision 11's analyst-participant destination (`/app/review/assessments/{id}#your-decisions`) stands as approved.
- Positions (1) to (6) are approved as disclosed, Morgan Lee's persona under 17.1-17's reviewed Keycloak-path exception, and the lms count raises and iam's digest re-pin carried to the operator's milestone report.
- The release-and-close readiness label for the assessment-scope key `acceptanceRoundOpen` (17.1-02's open question) is confirmed as `Acceptance round open`, destination `acceptance-round`, in the voice of 17.1-UI-SPEC §2.1's served labels; no UI-SPEC change.
- "Closed" renders neutral with `LockKeyhole` (X-42), as recorded.

## Phase 17.2 amendment (2026-10-01): contest points, sending back and comparisons

Decided in Phase 17.2 (17.2-CONTEXT D-11, D-12, D-14 and D-18; G-15; ASSESS-26) and written on 2026-11-16 by plan 17.2-01, before any code writes a contest point or a returned round. It amends "Submission and Acceptance Rounds", "Fingerprints and Voids", "What Participants Read", "Write Discipline" and "What This Extension Does Not Add" ("No contest points (Phase 17.2)"). The contest points, the send back's rules and its operation are in `docs/contract-gaps/phase-17.2-contest-points.md`.

- **The readiness predicate** (17.2 D-12). One predicate, "no contest point of the assessment is open", serves submission readiness and release-and-close readiness. An answered point that was not resolved never blocks, and points of a recalled or returned round count like any other.
- **Submission readiness** gains the assessment-scope key `contestPointsAnswered` (label `Every contest point answered`), placed before `reviewCurrent`, carrying `contestPoints: [{ number, targetLabel }]` when outstanding. "Mark reviewed" reads the same projection without its last two items (17.1 D-05), so it waits too, and the rework order is: answer every point, mark reviewed (with peer approval where needed), submit. A refusal is 409 `SUBMISSION_NOT_READY` or `REVIEW_NOT_READY` with the key in `details.outstanding`; the key joins `AcceptanceReadinessOutstandingItem`'s enumeration.
- **Release and close's re-check is not restated here.** Release-and-close readiness gains `noContestPointOpen`, and its in-transaction re-check and `RELEASE_NOT_READY.details.contestPoints` sit in record 3's refusal order, in the Phase 17.2 amendment to `docs/contract-gaps/phase-17.1-release-and-close.md` (17.2-PLAN-CHECK F-W3).
- **The send back on the closing path shared with recall** (17.2 D-11; 17.1 D-25). A send back closes the open acceptance round `returned` through `closeAcceptanceRoundAndReopen`, the one inner path that also closes a recall, which 17.2-05 extracts from `recallAcceptanceRound` and moves recall onto, unchanged in behaviour. In one transaction under the assessment's serialisation and row lock: the round closes with the sender, their parts (`closedByParts`), the time and the message (`outcomeReason`); no decision row is written, so decisions stand while their risks stay unchanged (17.1 D-38); the review stops being current by this record's currency rule; and the reversal read runs. "Rounds of kind `acceptance` are closed only by recall and release and close" now reads "only by recall, send back and release and close"; a static test proves only the shared path writes `recalled` or `returned`.
- **Its reversal reads** (17.2 D-18). A send back reads every participant's unread `acceptance-requested`, `decision-voided` and `executive-approval-requested` on the assessment, the same read recall runs on the shared path (the Orchestrator Confirmation "Recall's notification reads follow Phase 17.2 D-18"); the next submission reads every unread `assessment-returned` on the assessment, and round n+1's opening reads the participants' `assessment-returned` for round n.
- **Comparisons over stored decision snapshots** (17.2 D-14). The acceptance read (`listAcceptanceRounds`) gives each void row, and each standing act whose risk changed since it was recorded, a server-built comparison of the act's stored decision snapshot with the participant-visible risk now, from the one comparison module, normalised through `FINGERPRINT_TO_FIELD_SET` (`fingerprintVersion` v1 → field set v1). Each viewer act that carries into a later round reads `standsFromRound`. The comparison rides this record's one projector, so it adds no read and no authorisation surface. Participants never get a row or comparison on a withdrawn risk (17.1 D-39). The between-rounds "will stand or be voided" marker (17.1 D-40) opens the same comparison for the analyst. Fingerprints and snapshots themselves are still never projected.

### Affected Workstreams

- **`csrm`** is the only workstream whose application reads the acceptance read, the readiness projections or the round panel these change.
- **`iam`, `lms` and `demo`**: on 2026-11-16, the contest-point record's grep A printed 33 files over `.planning/workstreams/iam/`, 125 over `.planning/workstreams/lms/` (exit status 0 each) and nothing over `.planning/workstreams/demo/` (exit status 1); its grep B printed nothing over any of them (exit status 1 each); and its direct-callers grep printed nothing (exit status 1) (`docs/contract-gaps/phase-17.2-contest-points.md`, "Affected Workstreams"). lms's `keycloak-identity` tests name only the release literal, which this amendment does not touch.
- **Backward compatibility:** csrm only. An added readiness key and optional fields on csrm's own reads, each paired with the web's closed parser in the same plan; recall keeps its behaviour on the shared path. `AcceptanceReadinessOutstandingItem`, `AcceptanceReadinessErrorResponse`, `AcceptanceRound` and the acceptance read's schemas are `PHASE17_1_CONTRACT_DELTA` keys stripped whole, so they need no before-image, and the iam- and lms-owned digests and `USER_BEARER_OPERATION_COUNT` 129 are unchanged.

Phase 17.2 amendment status: **approved by the pilot on 2026-11-16** (G-6). What the pilot checked: the shared closing path, extracted from recall with recall's behaviour unchanged, and `returned` beside `recalled` and `completed`. Decisions are never written by a send back and stand only while their risks are unchanged (17.1 D-38). The write-discipline sentence is extended to recall, send back and release and close. The digests and the 129 count are unchanged.

## Phase 18 amendment (2026-10-01): bulk edits, imports and the fingerprint

Decided in Phase 18 (18-CONTEXT D-13, D-21, D-22 and D-23; ASSESS-24's seam) on 2026-10-01, with ruling 7 of 2026-11-17 (18-PLAN-CHECK iteration 2) for the versions, and written on 2026-11-19 by plan 18-01, before any code computes a version-2 fingerprint. It amends "Submission and Acceptance Rounds" (the risk-scope keys) and "Fingerprints and Voids" (the decision scope and its versions). The bulk change and the import are in `docs/contract-gaps/phase-18-bulk-risk-changes-and-import.md`, the reasons and the scale in `docs/contract-gaps/phase-18-risk-scales-and-rating-override.md`.

- **Bulk saves and imports are content edits under the same lock.** A save from the risk table and an import commit pass the one guard once (17.1 D-23's order, so both are refused while an acceptance round is open, `ACCEPTANCE_ROUND_OPEN`) and take the accepted-edit transition once, only when the act changed something (17.1 D-06, D-07). They need no void logic of their own: voids happen at resubmission by fingerprint (D-38), and the table shows D-40's "will stand or be voided" flag from the same read.
- **Decision scope v2.** `DECISION_SCOPE_V2` is `DECISION_SCOPE_V1` with `inherentRatingOverrideReason` and `residualRatingOverrideReason` added to its risk list, because both join the participant projection (the Phase 18 amendment to `phase-17-participant-read.md`). `DECISION_FINGERPRINT_VERSION` becomes 2, and new acts store version 2.
- **Version 1 stays computable, so the version change voids nothing on its own** (17.1 D-37). `decisionSnapshot` and `decisionFingerprint` take the scope of the version asked for, and `currentDecisionFingerprintOf` computes a stored act's own version, returning "" only for a version the code does not know. A version-1 act on an unchanged risk compares equal at version 1. The unit test that ties the current decision allowlist to the participant projection now ties version 2.
- **What a version-1 act does not see.** A version-1 act was recorded before the reasons existed, so a later change to a reason alone, with the rating unchanged, does not void it; a change of the rating does, as before. A decider never decided on a reason they could not have read, so an added explanation does not supersede their decision. Acts recorded from this amendment on are version 2 and are voided by a change to either reason.
- **`ratingsFollowScale` joins submission readiness** (D-21). The per-risk key `ratingsFollowScale`, label `Ratings follow the scale`, joins `SUBMISSION_RISK_KEYS` after `residualRating`. It is outstanding for an unreleased active risk when either stage holds a likelihood, consequence or rating not on the scale, or a stored rating that differs from the derived one with no override reason. Its destination is the risk's `riskDestination(documentId)` (`risk-{id}`), as every per-risk item's. "Mark reviewed" reads the same projection without its last two items, so it waits too. The specification's `AcceptanceReadinessOutstandingItem.key` enumeration gains it. Released risks keep their stored values and never become outstanding (decision 9).

### Affected Workstreams

- **`csrm`** is the only workstream whose application reads submission readiness or the acceptance read, or computes a fingerprint.
- **`iam`, `lms` and `demo`:** the three greps of 2026-11-19 are quoted in `docs/contract-gaps/phase-18-bulk-risk-changes-and-import.md`, "Affected Workstreams": grep B printed nothing over any of the three (exit status 1 each), and the direct callers printed nothing (exit status 1). lms's `keycloak-identity` tests name only the release literal, which this amendment does not touch.
- **Backward compatibility:** csrm only. One added readiness key; `AcceptanceReadinessOutstandingItem` is a `PHASE17_1_CONTRACT_DELTA` key stripped whole, so it needs no before-image, and the iam- and lms-owned digests and `USER_BEARER_OPERATION_COUNT` 129 are unchanged. Every stored act keeps comparing under its own version, and no stored row is rewritten.

Phase 18 amendment status: **approved by the pilot on 2026-11-19** (G-6). The pilot checked bulk saves and imports under the one guard and transition, and `DECISION_SCOPE_V2` with version 1 still computable.

## Phase 20 amendment (2026-11-23): decision reviews after release

Decided by the pilot's ruling 16 (20-PLAN-CHECK iteration 2, 2026-11-23), from 20-CONTEXT D-14 and D-17, and written on 2026-11-23 by plan 20-01, before any code reviews a decision. The review is defined in `docs/contract-gaps/phase-20-treatment-tracking.md`, "Decision Reviews". Where this record's D-44 says the exception fields are maintained later, and where its review date (D-36) and appetite (D-58) are read, this amendment states how.

- **After release, the decision review renews or ends a standing Accept or a time-limited exception without a new acceptance round or decision row.** A released, open risk with a standing Accept decision, or with an exception (Critical, either choice; D-26), is reviewed on its review date: `decisionReviewDate` once set, otherwise the latest completing act's `reviewDate` (D-36), otherwise a v1 exception's `exemptionReviewDate`. The review opens seven days before that date (`REVIEW_NOT_DUE` earlier).
- **The reviewer** is whoever holds the authority the current residual rating needs, read from this record's D-58 configuration point (`riskAppetite()`): the risk owner for Low and Moderate, the executive approver for High and Critical. Never a Security Analyst (G-14): a Security Analyst, the risk owner of a High or Critical risk, or anyone else is refused with 403 `DECISION_NOT_PERMITTED`. Where nobody eligible holds the authority, the review is refused with 409 `REVIEW_AUTHORITY_MISSING`.
- **Confirming** sets `decisionReviewOutcome` to `confirmed` and `decisionReviewDate` to today plus D-58's interval for the current residual rating (`reviewIntervalMonths`: 12, 6 or 3 months). For a time-limited exception, `exemptionReviewDate` moves with it, so the exception is renewed for that interval.
- **Not confirming** sets `decisionReviewOutcome` to `not-confirmed`: the risk stops counting as accepted (Phase 11 D-41's marker, as D-52 refined it, excludes it) until a later confirmation or closure, reminders to the reviewer stop, and the assigned analyst is notified (`decision-review-not-confirmed`, in the app only).
- **The residual review may end an exception.** A Security Analyst's residual review that takes a Critical risk below Critical clears `isExempted` and `exemptionReviewDate` in its own row (D-14). This narrows D-44's exception maintenance to these two Phase 20 acts and closure.
- **The decision rows stay untouched** (D-46): each review is a `decision-reviewed` row in the risk's history, with its rationale, and the released decision block still reads as released.
- **What does not change:** acceptance rounds, their acts, the decision sequence, the fingerprint and every pre-release rule of this record.

### Affected Workstreams

- **`csrm`** is the only workstream whose application reads decisions or calls the decision review.
- **`iam`, `lms` and `demo`:** record 1's five greps of 2026-11-23, at `13f5f02f` (`docs/contract-gaps/phase-20-treatment-tracking.md`, "Affected Workstreams"): grep B, which names `decision_reviews`, printed nothing over any of the three (exit status 1 each), the direct callers printed only 3 csrm-owned files (exit status 0), and the showcase grep printed nothing (exit status 1).
- **This amendment's reach:** the review is one Phase 20 operation (`POST /api/v1/risks/{riskId}/decision_reviews`, `function.risk_register.decision_review_api`; lms's served count to 185 at 20-08) and two `CsrmRisk` columns (`decisionReviewDate`, `decisionReviewOutcome`), both record 1's. `CsrmRiskDecision` and every operation of this record are unchanged.

Phase 20 amendment status: **approved by the pilot on 2026-11-23** (G-6). 20-PLAN-CHECK, the pilot's G-6 ruling at 20-01. The pilot checked it against the JDL (`CsrmRisk`, `CsrmTreatmentAction`, `CsrmTreatmentStatus`, the request and assessment lifecycle), `specification.json` (the operations, schemas and closed enumerations named, within `PHASE20_CONTRACT_DELTA` at note 19, with `USER_BEARER_OPERATION_COUNT` at 129 and both digests unchanged), the role-function catalogue (the Functions and FunctionAPI ids named, human-analyst-only 65 to 73), AGENTS.md (Strapi enforces every act and record scope, AI stays advisory, an unrelated Requestor gets the missing-record refusal), the shared-backend rule (the greps quoted, lms's settings 133 and served 171 to 195 disclosed, the shared mailer and its one caller unchanged), 20-CONTEXT (D-01 to D-28, with D-28 as amended and RC2-B1) and 20-UI-SPEC with its approved amendments.

## Phase 21 amendment (2026-12-03): submission and recall write stage transitions

Decided in Phase 21 (21-CONTEXT D-05, D-07 and D-10; 21-PLAN-CHECK iteration 2, F-I4) and written on 2026-12-03 by plan 21-01, before any code calls the recorder. The stage history is in `docs/contract-gaps/phase-21-stage-history.md` (record 1).

- **Submit final assessment** (`submitFinalAssessment`) writes an `acceptance` row (cause `final-assessment-submitted`) at the acceptance round's `openedAt`, with the submitting analyst and the round, from `drafting` or `rework`.
- **Recall** (`recallAcceptanceRound`) writes a `rework` row (cause `acceptance-round-recalled`) at the round's `closedAt`, with the recalling analyst and the round, through the shared close `closeAcceptanceRoundAndReopen`, which takes the cause and the actor from its caller. Send back's `acceptance-round-returned` goes through the same close (the Phase 21 amendment to `phase-17.2-contest-points.md`).
- **In the act's transaction, request row first.** Both run in `withAssignedAnalystAct`: the request lock, then the assessment lock. The recorder re-takes the held request row; a refused or rolled-back act writes no row.
- **An acceptance round in which every risk is decided** stays `acceptance` until it is recalled, returned or completed: holder changes within a stage are not recorded (17.1 D-49).
- **The round measures** read this record's rounds and decisions directly: acceptance rounds per release with recalled and returned counts, and the time from a round's opening to each risk's completing decision (17.1 D-36).
- **What does not change:** the rounds, the decisions, the approvals, their operations and refusals, and decision reviews after release. Decisions and approvals never change the stage.

### Affected Workstreams

- **`csrm`** is the only workstream whose application submits, recalls or decides an acceptance round, or reads the stage history.
- **`iam`, `lms` and `demo`:** record 1's four greps of 2026-12-03, at `7f275b0c` (`docs/contract-gaps/phase-21-stage-history.md`, "Affected Workstreams"): grep B, Phase 21's own names, printed nothing over any of the three (exit status 1 each), the direct callers printed nothing (exit status 1), and the showcase grep printed nothing (exit status 1).
- **This amendment's reach:** none on the contract; the rows are record 1's. lms's counts do not move for it.

Phase 21 amendment status: **approved by the pilot on 2026-12-03** (G-6). Approved with records 1 and 2 of Phase 21 (`phase-21-stage-history.md`, `phase-21-ai-job-history.md`) at 21-01's checkpoint; checked against this record's own surface, the JDL, `specification.json`, the catalogue and the shared-backend rule.

## Phase 22 amendment (2026-12-06): the round's criteria snapshot

Decided in Phase 22 (22-CONTEXT; 22-PLAN-CHECK iteration 2, rulings 1 to 35) and written on 2026-12-06 by plan 22-01, before any code changes it. The settings and the snapshot are in `docs/contract-gaps/phase-22-configuration-and-change-log.md` (record 2), "The Round Criteria Snapshot". This record's own text above is unchanged except as this section states.

- **It answers this record's open Phase 22 question** ("Whether an Admin change should ever reach an open round"): never. Phase 17's `csrm-assessment-round` gains `criteria` (json), `RoundCriteriaV1` = `{ schemaVersion: 1, takenAt, scale: { version, bands }, appetite: { version, bands }, reviewPolicy: { version, peerApproval } }`, written once by "Submit final assessment" from the configuration read once at the start of its transaction, and read by `criteriaFor(round)` (null on a pre-Phase-22 round reads `DEFAULT_ROUND_CRITERIA`; malformed fails closed).
- **The snapshot governs every in-round act** (ruling 10), including naming an executive approver during an open round: every decision, approval, validity check and review date. The built `?? riskAppetite()` fallbacks become the snapshot's evaluator, with the in-round readers `release-mapping.ts` and `executive-approvers.ts` in the corrected inventory the guard pins (22-07). Response rounds carry none.
- **Readiness after a change:** the risk-scope key `executiveApproverNotNeeded` (label `No executive approver needed`, fixed by clearing through the executive approver batch with `approverId: null`), and `follows: "risk-appetite" | "rating-bands" | "peer-review" | null` on every readiness item.
- **The round summary** gains `criteria: { takenAt, scaleVersion, appetiteVersion, reviewPolicyVersion } | null` and `criteriaDifferFromCurrent: boolean`.
- **The decision reviewer** (follow-up item 4; WD-11; ruling 32): Strapi serves `reviewerPart` and `reviewerName` on both decision reviews and the approver-needed ratings on the analyst detail (`AnalystAssessmentDetail.executiveApproverRatings`), and the web's copies of the appetite rule and `acceptance-domain.ts`'s fixed Low and Moderate bands go (22-26). The approver copy follows the appetite (ruling 31; 22-UI-SPEC pilot amendments, item 9).
- **The appetite envelope** (ruling 7): `RiskAppetiteEntry` keeps `exception` and `executiveApproverRequired`, derived from `authority`, and gains `treatmentExpected`; no acceptance rule reads it.

### Affected Workstreams

- **`csrm`** is the only workstream whose application calls the operations this amendment changes.
- **`iam`, `lms` and `demo`:** record 1's four greps of 2026-12-06, at `1996b77b` (`docs/contract-gaps/phase-22-admin-role-and-access-review.md`, "Affected Workstreams"): grep B, Phase 22's own names, printed nothing over any of the three (exit status 1 each); the direct callers another workstream owns name no Phase 22 path or moved write; the showcase grep printed two demo scenarios, which record 1's position (1) covers.
- **This amendment's reach:** one json column on `csrm_assessment_rounds` and additive read fields; no other workstream reads acceptance rounds.

Phase 22 amendment status: **approved by the pilot on 2026-12-06** (G-6). P22-E2 (22-PLAN-CHECK), after P22-E1's requested changes (`f79a8d906`, `97b597022`). Checked against the JDL, `specification.json` and both catalogue copies, AGENTS.md, CONTEXT.md, PROJECT.md's shared-backend rule (Affected Workstreams: csrm reads; lms counts and realm user count, iam realm re-pin after drift proof and its test exception, demo's showcase Admin persona; each notified by 22-04's notice), 22-CONTEXT and NEXT-WAVE-DECISIONS (G-3, G-20), with an independent read-only review.
