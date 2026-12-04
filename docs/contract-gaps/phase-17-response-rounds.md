# Phase 17: Response Rounds and Residual Reassessment

## Gap

Phase 17 lets a Security Analyst share an unreleased assessment with the people who must live with it, collect their mitigation controls in numbered rounds, decide each proposal, and have the AI reassess residual risk from the controls recorded. The frozen CSRM JDL (`docs/references/idambox-datamodel.jdl`) supports none of it.

Three facts are missing:

1. **No response stage.** `CsrmAssessmentStatus` and `CsrmRequestStatus` know a draft, a review and a release, and nothing between the analyst's draft and the release in which the business reads and answers (UAT-025; `REPORT.md` §8: "a new assessment stage in the status vocabulary and a requestor response per risk need contract-gap records").
2. **No round and no response.** Nothing records that a round was opened, by whom, who was asked, who answered, or what each person proposed. The role-function catalogue's design note 6 already says that collaboration and audit need model extensions.
3. **No participant gate.** Nothing records that an assessment has been shared with its participants, so a read cannot be opened from that moment on (`docs/contract-gaps/phase-17-participant-read.md`).

Decision 3 (`.planning/workstreams/csrm/NEXT-WAVE-DECISIONS.md`) is the domain decision behind the response rounds, and G-12 the one behind the gate. No JDL entity covers rounds, responses or their decisions, so none of the types below competes with a JDL entity. The risk history (Phase 16) and the AI run record (Phase 12) are extended by dated amendments to their own records, not by new types.

**What this phase reverses or narrows** (D-04), each also stated where it applies:

- **ASSESS-05's release-only visibility** and the 06.4 decision that the Requestor sees an assessment only after release: participants read from the first release for response (`phase-17-participant-read.md`).
- **v1's owner-only Requestor read** (`phase-04-composite-release-fact.md`, "Requestor visibility and projections"): the read comes from being named on the record (that record's Phase 17 amendment).
- **Phase 2's deferred directory contract** ("Keep sponsor lookup absent until a least-privilege sponsor-directory contract is defined"): the hardened people search is that contract (`phase-17-participant-read.md`, "The People Search"); sponsor selection stays off.
- **"Every risk and control mutation is analyst-only"** is narrowed, not reversed: first-line people author proposals, but every Risk and control implementation is still written only by a Security Analyst, by accepting a proposal (ASSESS-12 criterion 2).

## Approved Compatibility Extension

Three new content types and one attribute pair on `CsrmAssessment` (D-01). Every type is `draftAndPublish: false`, every relation is unidirectional (no `inversedBy`, so no existing type gains an inverse attribute), and no type has a Strapi core router, controller or service factory: each is reachable only through the operations in "Operations, Functions, Reasons and Bounds", which the served inventory and the authorisation matrix prove.

**`CsrmAssessmentRound`** (`api::csrm-assessment-round.csrm-assessment-round`, collection `csrm_assessment_rounds`, display `CSRM Assessment Round`): one row per round of an assessment.

| Attribute | Type | Meaning |
| --- | --- | --- |
| `assessment` | many-to-one `CsrmAssessment` | The assessment the round belongs to. |
| `kind` | string, required, max 32 | Closed vocabulary owned by the contract: `response` in this phase. Phase 17.1 may add `acceptance` by amending this record, not by a second round entity. |
| `number` | integer, required, min 1 | From 1 per assessment and kind, `max(number) + 1`, never reused. |
| `openedAt` | datetime, required | Server time the round opened. |
| `openedBy` | many-to-one `IdamBoxUser` | The assigned analyst who opened it. |
| `message` | text, max 2000 | The opener's optional plain-text message to the participants; never sent to the AI. |
| `closedAt` | datetime | Server time the round closed; null while open. |
| `closedBy` | many-to-one `IdamBoxUser` | The assigned analyst who closed it. |
| `outcome` | string, max 32 | `closed` in this phase; null while open. Phase 17.1 adds its outcomes by amendment. |

**`CsrmRoundResponse`** (`api::csrm-round-response.csrm-round-response`, collection `csrm_round_responses`, display `CSRM Round Response`): one per round and participant.

| Attribute | Type | Meaning |
| --- | --- | --- |
| `round` | many-to-one `CsrmAssessmentRound` | The round. |
| `assessment` | many-to-one `CsrmAssessment` | The assessment, for direct scoping. |
| `responder` | many-to-one `IdamBoxUser` | The participant asked. |
| `partsAtOpening` | json | `{ schemaVersion: 1, parts, ownedRiskIds }`: the responder's parts (`requestor`, `risk-owner`) and owned non-withdrawn Risks when the round opened, kept so a former participant's part is still shown. |
| `status` | string, required, max 32 | `requested`, `draft`, `submitted` or `not-submitted`. |
| `draft` | json | The draft envelope v1 below: private to its author until submitted, then frozen. |
| `nothingToAdd` | boolean, default false | The responder's explicit "Nothing to add" (D-35). |
| `savedAt` | datetime | The last save's server time; the compare-and-set token. |
| `submittedAt` | datetime | Server time of submission. |
| `carriedFromRound` | integer, optional | The earlier round whose `not-submitted` draft seeded this one (D-34). |

**`CsrmResponseItem`** (`api::csrm-response-item.csrm-response-item`, collection `csrm_response_items`, display `CSRM Response Item`): one per proposal of a submitted response.

| Attribute | Type | Meaning |
| --- | --- | --- |
| `response` | many-to-one `CsrmRoundResponse` | The submitted response. |
| `round` | many-to-one `CsrmAssessmentRound` | Its round. |
| `assessment` | many-to-one `CsrmAssessment` | Its assessment. |
| `risk` | many-to-one `CsrmRisk` | The Risk the proposal is about. |
| `position` | integer, required | Order within the response. |
| `kind` | string, required, max 32 | `proposed-control`, `proposed-owner` or `comment`. |
| `proposal` | json, required | The item envelope v1 below, written once at submission. |
| `decision` | string, max 32 | `accepted`, `rejected` or `lapsed`; null while undecided. |
| `decidedValues` | json | The `decidedValues` envelope v1 below. |
| `decisionReason` | text, max 500 | The analyst's reason, shown to the participants. |
| `decidedBy` | many-to-one `IdamBoxUser` | The deciding analyst. |
| `decidedAt` | datetime | Server time of the decision. |
| `controlImplementation` | many-to-one `CsrmControlImplementation` | The control implementation an accepted control created. |
| `acceptedFingerprint` | string, max 128 | A fingerprint of that implementation as created, so Undo knows whether it changed (D-39). |
| `decisionLog` | json | Append-only, at most 50 events `{ schemaVersion: 1, action: accept \| reject \| restore \| lapse, by, at, reason? }`. |

**The gate pair on `CsrmAssessment`** (D-11): `sharedWithParticipantsAt` (datetime, `private: true`) and `sharedWithParticipantsBy` (many-to-one `IdamBoxUser`, unidirectional, `private: true`). The first release for response writes it; Phase 17.1's first "Submit final assessment" writes it when no round ever ran (ASSESS-22 criterion 1); nothing else writes it, and nothing ever clears it: not a closed round, a recall, a return, a release or an owner change. The participant read reads it directly, never the rounds or any log (the 06.8 posture: a gate reads a dedicated, server-owned fact), and, unlike 06.8's questionnaire `releasedAt`, which a return to analyst review clears, it is never cleared. It is named for the read it opens, not for the response stage, because Phase 17.1 can open it too. These two attributes are the only change to an existing schema.

**Why a `draft` attribute** (Orchestrator Confirmation of 2026-10-01; research Open Question 2). The draft is a versioned JSON attribute on the response, rewritten whole on each save, and `CsrmResponseItem` rows are created only at submission, from the validated draft, and never edited afterwards except for their decision facts. Immutability of a submitted response is then structural rather than a rule every writer must remember, and item ids stay stable for decisions, notifications and the risk history. Draft item rows were the alternative; they would make a submitted response editable by any writer that forgot the status.

**Envelopes,** each closed and versioned, parsed fail-safe:

```text
draft v1        { schemaVersion: 1, nothingToAdd: boolean,
                  risks: [{ riskId,
                            controls: [{ key, title, description?, status: "Existing" | "Planned",
                                         ownerId?, dueDate?, evidence? }],
                            proposedOwner?: { ownerId, reason },
                            comment? }] }
                  key: client-chosen, unique per risk

item v1         proposed-control { schemaVersion: 1, key, title, description, status, ownerId, dueDate, evidence }
                proposed-owner   { schemaVersion: 1, ownerId, reason }
                comment          { schemaVersion: 1, text }

decidedValues   accepted control { schemaVersion: 1, controlId, controlStatus, ownerId, dueDate, evidence,
v1                                 effectivenessRating, changed: string[] }
                accepted owner   { schemaVersion: 1, previousOwnerId }
```

Everything a person writes is plain text, never rendered as HTML or Markdown.

**Link tables** (Strapi's naming; 17-03's PRAGMA check confirms them): `csrm_assessment_rounds_assessment_lnk`, `csrm_assessment_rounds_opened_by_lnk`, `csrm_assessment_rounds_closed_by_lnk`, `csrm_round_responses_round_lnk`, `csrm_round_responses_assessment_lnk`, `csrm_round_responses_responder_lnk`, `csrm_response_items_response_lnk`, `csrm_response_items_round_lnk`, `csrm_response_items_assessment_lnk`, `csrm_response_items_risk_lnk`, `csrm_response_items_decided_by_lnk`, `csrm_response_items_control_implementation_lnk` and `csrm_assessments_shared_with_participants_by_lnk`.

**Reversibility: one-way.** Three new tables and a gate pair holding audit facts; undoing them needs a data migration and loses the record of who was asked, who responded and what was decided.

## The Response Stage in the Published Vocabulary

**Derived, never stored (D-05).** No value is added to `CsrmAssessmentStatus` or `CsrmRequestStatus`. During the response stage the request stays `under-review` and the assessment `draft` or `in-review`, exactly as today's edit transition leaves them. The stage comes from the gate pair, the open round and the release facts, so every status-based predicate (the queues, `acceptsNotes`, the assignment rules, the release transition) is unchanged, and the assessment's own `closed` stays unused (G-13). This follows 06.8's precedent: "No value is added to any existing enumeration, because the stepper is a read-only projection rather than a stored state".

**The stage (D-06).** One closed vocabulary, published wherever an assessment is shown: the analyst detail, the participant projection, the "My risk assessments" items and the analyst's assessment list items. It is derived in this order:

1. `released` when the assessment is released (v1's release today; Phase 17.1's release and close later);
2. else `released-for-response` when a response round is open;
3. else `with-security-analyst` when `sharedWithParticipantsAt` is set;
4. else `not-shared` (analyst views only).

A legacy released assessment with no gate fact is `released`. Phase 17.1 adds `awaiting-acceptance` without restructuring. The display labels (`Released for response`, `With the Security Analyst`, `Released`, and `Not shared` for analysts) are values in the one status mapping (`statusPresentation`) and in Phase 19's label vocabulary, proven equal by its parity test.

**The lifecycle step (D-07).** 06.8 D-01's request lifecycle gains the step key `released-for-response`, label `Released for response`, at index 6, after `assessment-drafted` and before `assessment-reviewed`, and the step state gains `skipped`. The step is computed apart from the "highest milestone" rule:

| Facts | Step state | Current step |
| --- | --- | --- |
| A response round is open | `current` | `released-for-response` |
| No round open, at least one closed | `completed` | the highest milestone at or after `assessment-reviewed` (`assessment-reviewed` until it is ready), so exactly one step is current |
| No round ever opened, the current index beyond 6 | `skipped` | the unchanged rule |
| No round ever opened, the current index at or before 6 | `future` | the unchanged rule |

A `skipped` step is labelled `Not used` (17-UI-SPEC X-41), so `m` in "Step {n} of {m}" is 9 for every request and a request released before this flow reads truthfully. A request reopened for a second round moves its current step back to the response step. The next-action sentences live in `request-lifecycle.ts` (Phase 11 D-27): the Requestor reads "Respond to round {n}", linking to the participant page; the analyst reads who is still to respond, or "Close round {n} and decide the responses", and after a closed round with undecided items the decisions. The exact wording is the 17-UI-SPEC's.

**The holder (D-08).** Phase 11's holder (`requestor`, `analyst`, `none`) gains one value, `participants`, and becomes a function of the response facts:

- while a round is open: `requestor` while the Requestor's response is `requested` or `draft`; `participants` while the Requestor's response is submitted and another participant's is not; `analyst` once every response of the round is submitted;
- otherwise: today's rule.

The SQL holder fragment (an EXISTS over `csrm_round_responses` joined to the open round), `MyRequestStatusSummary.byHolder` and the `holder` filter enum change together, with the 11-10 oracle test. The holder's export label is `With other participants`, in both `export-vocabulary.json` copies (UI-D14). The Requestor Home's "With the Security Analyst" section is renamed `With others` (UI-D14; Orchestrator Confirmation), so the Requestor's Home never says "With the Security Analyst" while the work waits on a risk owner (UAT-003's lesson). Phase 17.1's acceptance rounds reuse the value. **Reversibility: costly** (a published vocabulary value).

**The review queue (D-08).** An open round with any response not submitted belongs to the `awaiting-requestor` bucket, the business's turn, whose label becomes `Awaiting the business` (UI-D15); an open round whose responses are all submitted belongs to `requires-attention`. The semantic oracle `selectReviewQueueBucket` (`collection-scope.ts`) and the SQL predicates `applyBucket` (`review-queue-repository.ts`) change together (Phase 7 D-21 and D-30).

## Rounds

**Opening, "Release for response" (D-09).** `POST /api/v1/risk_assessments/{assessmentId}/response_rounds`, body `{ message?: string }`, answering `201 { data: ResponseRound }`. Only the request's assigned analyst opens a round, through Phase 13's `assertAssignedAnalyst` (re-evaluated at use, so an assignee later named as an owner cannot open one), and only a human Security Analyst. The web asks for confirmation, naming who will read the assessment (the Requestor and each owner, by name), saying that nothing is final and that editing pauses until the round closes, and taking the optional message. The operation runs inside Phase 13's `withRequestLock(requestId)`, then the assessment serialisation, in one transaction:

1. parse (400); the record (404 outside the analyst's scope); `assertAssignedAnalyst` (409 `REQUEST_UNASSIGNED`, 403 `NOT_ASSIGNED_ANALYST`); the editable guard ("Release-for-Response Readiness and the Editable Guard");
2. release-for-response readiness (409 `RELEASE_FOR_RESPONSE_NOT_READY` with the outstanding keys); the round limit (409 `RESPONSE_ROUND_LIMIT`);
3. create the round, numbered `max(number) + 1` for the assessment and kind; one `requested` response per participant, with `partsAtOpening` and a draft seeded by carry-forward (D-34); and the gate pair, on the first round only;
4. run the `open-response-round` reversal read, which reads the participants' unread `response-requested` notifications of earlier rounds, then write this round's `response-requested` notifications through Phase 19.1's notification service (`phase-19.1-notifications.md`, its Phase 17 amendment).

**Closing, "Close round {n}" (D-12).** `POST /api/v1/risk_assessments/{assessmentId}/response_rounds/{roundNumber}/close`, body `{}`, answering `200 { data: ResponseRound }`. Only the assigned analyst closes a round, and it needs no reason. The web asks for confirmation only when a participant has not submitted, naming them, because closing ends their turn; otherwise it closes at once with a plain success toast (it cannot be undone). Under the same locks and in one transaction it records `closedAt`, `closedBy` and `outcome: closed`, and closes every unsubmitted response as `not-submitted`, keeping its draft. It reads the outstanding participants' unread `response-requested` and the assignee's unread `response-submitted` for that round. A `roundNumber` that is not the open round's is refused with 409 `RESPONSE_ROUND_NOT_OPEN`.

**At most one open round** per assessment. Rounds never close on their own: the response stage is analyst-controlled (decision 3).

**Rounds repeat (D-13).** Round n+1 opens through the same operation, readiness and confirmation, at most 20 rounds per assessment. A new round may open while items of earlier rounds are undecided; the confirmation says how many, and each stays decidable. There is no response due date in this phase.

**v1 release while a round is open (D-14).** v1's release, served until Phase 17.1 replaces it, is refused with 409 `RESPONSE_ROUND_OPEN` while a round is open, and its release readiness gains `noResponseRoundOpen` and `responsesDecided` (D-41). The released record carries its rounds and responses. A v1 release notifies the participants (D-57). Phase 17.1's submission readiness inherits both requirements; `RESPONSES_UNDECIDED` is published now and stays reserved for that readiness.

**Assignment once participants wait (D-15).** From the first release for response (the gate pair set), the request can be reassigned but not unassigned: unassignment is refused with 409 `ASSIGNMENT_REQUIRED`. A reassigned analyst inherits round control, and events for "the assigned analyst" go to the current assignee (`phase-13-request-assignment.md`, its Phase 17 amendment).

**The rounds read.** `GET /api/v1/risk_assessments/{assessmentId}/response_rounds` answers `200 { data: ResponseRoundsView }`: every round with its facts and message, the participants' response statuses, the submitted responses with their items and each item's decision and reason. Analysts and participants read it, through the record rule of `phase-17-participant-read.md` ("Refusals"); drafts are never in it.

**Post-execution note (2026-11-07). Executor decision, pending the pilot's confirmation (Phase 17 post-execution).** The rounds read serves each round's counts of the participants asked and of the responses submitted (`ResponseRoundsView`), not each participant's status; the per-participant statuses are on the analyst detail's participants (17-REVIEW BR-09).

## Responses

**One participant's answer in one round (D-31).** Opening a round creates one response per participant, `requested`. It becomes `draft` on the first save and `submitted` on submission; a round that closes first leaves it `not-submitted`.

- **Read:** `GET /api/v1/risk_assessments/{assessmentId}/my_response`, the caller's own response in the open round, or in the latest round when none is open.
- **Save:** `PUT /api/v1/risk_assessments/{assessmentId}/my_response`, body `{ expectedSavedAt, draft }`. Autosave rewrites the whole draft; `expectedSavedAt` must equal the stored `savedAt`, else 409 `RESPONSE_CHANGED` (only the author writes, so this guards two tabs, not two people). A save never fails for being incomplete (G-4: no lost input), but refuses a Risk the caller may not respond on (403 `RESPONSE_NOT_PERMITTED`), an unknown or withdrawn Risk (404 for the whole save), over-bound text (400) and an ineligible `ownerId` (409 `OWNER_NOT_ELIGIBLE`).
- **Submit:** `POST /api/v1/risk_assessments/{assessmentId}/my_response/submit`, body `{ expectedSavedAt }`. The web asks for confirmation (G-4), saying it cannot be changed in that round and who will see it. Submission checks completeness and answers 409 `RESPONSE_INCOMPLETE` with a closed issue list `{ riskId, key?, field }` in its own error schema when a control lacks a title or an owner, a planned control lacks a due date, an existing control lacks evidence, a proposed owner lacks a reason, or the draft is empty without `nothingToAdd`. A valid submission materialises the items from the draft, sets `submitted` and `submittedAt`, writes `response-submitted` to the assigned analyst, and reads the submitter's own `response-requested`.
- Saves and submission are serialised per response. A save or a submission with no round open is refused with 409 `RESPONSE_ROUND_NOT_OPEN`, and one after submitting with 409 `RESPONSE_ALREADY_SUBMITTED`. A submitted response is immutable.

**Who responds on what (D-32; ASSESS-12 criterion 3).** The Requestor on any non-withdrawn Risk of their request; a risk owner on the Risks they own; a person in both parts on the union. Every other item is refused with 403 `RESPONSE_NOT_PERMITTED` (they can read the Risk), a reader who is not a participant gets the missing-record 404, and the service identity is refused on every participant operation, whatever it holds (a response is a human act). The web offers response controls only where they are allowed.

**What a response holds, per Risk (D-33, D-35).**

- **Proposed mitigation controls:** a short title (required), an optional description, `Existing` or `Planned`, a control owner found by name (required; an eligible person, `phase-17-participant-read.md` "Separation of Duties"), a due date (required when `Planned`, from the server's UTC date to five years ahead; the future `implementationDueDate`) and an evidence statement (required when `Existing`; optional when planned). First-line people describe controls in their own words; mapping to the control library is the second line's job, so participants get no library picker.
- **A proposed different risk owner,** one per Risk per response, found by name, with a reason.
- **A comment** for the analyst.
- **"Nothing to add":** a response with no items is submitted only by choosing it explicitly, which records that the person looked; an empty draft cannot be submitted by accident.

Completeness is checked only at submission (17-UI-SPEC UI-D8; research Pitfall 7).

**Carry-forward (D-34).** When a round closes, an unsubmitted response closes `not-submitted` and stays readable to its author. When the next round opens, that person's `requested` response starts from it, filtered to the Risks they may still respond on and to eligible owners, and records `carriedFromRound`.

**Visibility (D-36).** A submitted response is visible to every participant and analyst of the assessment as soon as it is submitted, attributed (name, part, local time), under its round, with each item's decision and reason once made. A draft is visible only to its author. A former participant's submitted response stays visible to everyone else, its part prefixed `Former`.

**Analysts who take part (D-37).** An analyst who is a participant (named as an owner, or the Requestor of their own request) responds from their own response panel on the analyst page, through the same participant operations, which the Requestor birthright grants; the analyst detail carries their participation and the reason their analyst controls are withheld (`phase-17-participant-read.md`, "Separation of Duties"). A Security Analyst who is not a participant is refused every `my_response` operation with 403 `NOT_A_PARTICIPANT`.

## Decisions on Responses

**One batch operation (D-38).** `POST /api/v1/risk_assessments/{assessmentId}/response_decisions`, body `{ decisions: [...] }` (1 to 200), answering `200 { data: { applied, unchanged } }`, so "Accept all" and multi-selects are one Server Action. It runs inside the request lock, then the assessment mutation. Decisions are made once the round is closed (409 `RESPONSE_ROUND_OPEN` otherwise), on an editable assessment, by any human Security Analyst on the request who is not a named owner (409 `ACTOR_IS_RISK_OWNER`). Every item must belong to the path's assessment, else 404 for the whole batch; then each item's state and action are checked in order. Repeating an applied decision is a no-op; a conflicting decision on a decided item is 409 `RESPONSE_ITEM_DECIDED`.

- **Accept a proposed control:** `accept: { controlId, controlStatus?, ownerId?, dueDate?, evidence?, effectivenessRating?, reason? }`. The analyst chooses the library control (a control implementation requires one) and may change the proposed status, owner, due date and evidence and set the effectiveness (default `Not Assessed`). The server creates the control implementation through the existing, transaction-scoped creation path, in the same transaction, links it to the item, stores `acceptedFingerprint`, and records it in the risk history with the item as its source (`phase-16-risk-withdrawal-and-history.md`, its Phase 17 amendment). A changed proposal needs a reason, and `decidedValues.changed` records which values changed. Accepting into a library control already on the Risk is refused with 409 `CONTROL_ALREADY_ON_RISK`, and the web offers "Reject: already recorded"; accepting with no library control is 400.
- **Reject:** a reason of 1 to 500 characters is required, and it is shown to the participants.
- **A proposed owner:** accept, under the nomination rules (`phase-17-participant-read.md`, "Separation of Duties"), with `decidedValues.previousOwnerId` and the history source recorded; or reject with a reason.
- **A comment** takes no decision.

**Undo, `restore` (D-39).** It returns an accepted control to undecided by removing the control implementation it created, but only while that implementation is unchanged (its fingerprint equals `acceptedFingerprint`) and the assessment is editable; it returns an accepted owner by restoring the previous owner while the owner is unchanged; it returns a rejected item to undecided. Otherwise it is refused with 409 `RESPONSE_DECISION_UNDO_UNAVAILABLE`, and the copy names the next step. Every step appends to `decisionLog`.

**Lapse on withdrawal (D-40).** An item still undecided when its Risk is withdrawn closes `lapsed` in the withdrawal's own transaction, citing the withdrawal; a reinstatement does not reopen it, and the analyst can ask again in the next round. Lapsed items show only to analysts (UI-D23).

**"Responses decided" (D-41).** A readiness requirement, `responsesDecided`: every item of every submitted response on a non-withdrawn Risk that takes a decision has one. It joins v1 release readiness now (D-14) and Phase 17.1's submission readiness; it does not block opening a new round (D-13).

**Transitions (D-42).** Decisions that create a control implementation or change an owner are content edits and take the accepted-edit transition, once per batch; rejections and restores of a rejection change no content and take the serialisation and the guard, but not the transition (Phase 16 D-23).

## Release-for-Response Readiness and the Editable Guard

**Readiness (D-10).** Release-for-response readiness is its own server projection, in the shape of release readiness (requirement keys, labels, states and destinations), served on the analyst detail, and the open operation refuses with 409 `RELEASE_FOR_RESPONSE_NOT_READY` and the outstanding keys, in its own error schema. Its keys:

- `activeRisk`: at least one non-withdrawn Risk (Phase 16 D-13's active-risk rule);
- per non-withdrawn Risk: `riskStatement`, `inherentRating`, `residualRating` and `eligibleOwner` (an eligible person who is not the request's assigned analyst, G-11);
- `aiValuesConfirmed`, `aiProposalsDecided` and `noAiJobRunning`: no AI-proposed value awaiting review, no open AI proposal and no AI job running, so nothing the AI wrote reaches first-line people unconfirmed and no proposal lapses because the round opened;
- `noRoundOpen`, `assessmentEditable` and `requestAssigned`.

It does not require "Mark reviewed" (Phase 17.1) or the release fields: nothing is final at this stage. v1 release readiness gains `noResponseRoundOpen` and `responsesDecided`.

**The guard (D-43 to D-45).** The one guard behind `withMutableAssessmentMutation` (Phase 16 D-22's `assertAssessmentEditable`) takes the actor, and its order is fixed:

1. the assessment is not editable: 409 `ASSESSMENT_NOT_MUTABLE`;
2. a response round is open (the newest round row of the assessment with `closedAt` null, read inside the transaction): 409 `RESPONSE_ROUND_OPEN`;
3. the actor is named as owner of a non-withdrawn Risk of the assessment: 409 `ACTOR_IS_RISK_OWNER`.

While a round is open it refuses every analyst content mutation of the assessment: assessment fields, Risk create and update, owner nomination, control implementation create, update and delete, withdrawal and reinstatement, AI enqueue and every AI decision (dismissals and rejections included), response decisions and v1 release. Participants then respond to stable content, as management responds to a draft report the assessor does not change underneath them. Allowed while a round is open: every read; notes (Phase 13's window includes `under-review`); reassignment (not unassignment); closing the round; and the participants' own saves and submissions, which require an open round instead. Between rounds the assessment is editable as before, and participants read the analyst's rework as it happens, under `With the Security Analyst`, subject to the projection's masking (`phase-17-participant-read.md`, "The Participant Projection"). An AI job that reaches execution or completion after a round opened records its proposals as `lapsed` (Phase 16 D-22 and D-40). Phase 17.1 adds the acceptance-round lock and the executive approver rule to the same guard. **Reversibility: costly** (every mutation path reads it).

**Lock order.** Every Phase 17 write that reads the assignee or changes owners (open, close, nomination, decisions that accept an owner, and Phase 13's assignment, which now reads the owners) takes Phase 13's `withRequestLock(requestId)` first, then the assessment serialisation, never the reverse, and never nests the same tail.

## Residual Reassessment

**The operation (D-46).** `POST /api/v1/risk_assessments/{assessmentId}/residual_reassessments`, body `{ riskIds?, instruction? }`, answering `202 { data: RiskProposalJob }`. "Reassess residual risk" is offered per Risk and for the whole assessment (every eligible Risk in one run), on an editable assessment with no round open, to human Security Analysts only, whether or not a response round ran (analysts record controls themselves too). A Risk is eligible when it is active, has an inherent likelihood and consequence, and has at least one control implementation; an ineligible Risk shows a reason line in place of the action, never a disabled button (UI-D19). Enqueue checks, in order: parse (400); the assessment (404); the guard; the eligible Risks (none: 409 `RESIDUAL_REASSESSMENT_NOT_ELIGIBLE`); the instruction (Phase 15's 400 reasons and Requestor-text guard); the AI data policy (Phase 12's reasons); then the enqueue.

**Job and run (D-47).** A job in Phase 16's risk proposal job family, on Phase 15's generic `createProposalJobRegistry` (`apps/backend/src/csrm/ai/proposal-job-registry.ts`), job target key `residual:{assessmentId}`: single flight for the whole assessment, so per-Risk and whole-assessment runs never propose over each other. Job read and retry are Phase 16's `risk_proposal_jobs` routes and Functions, by any analyst who may read the request (Phase 13 D-18). Each provider call is a run with operation `residual-reassessment` in Phase 12's closed run vocabulary, the `risk` relation set for a single-Risk run, the instruction and the context summary (`phase-12-ai-run-record-and-provenance.md`, its Phase 17 amendment). The AI data policy is checked at enqueue and again at execution. The optional instruction is Phase 15's, 1 to 500 characters, in its own slot.

**Context (D-48).** Phase 12's context builder (with Phase 13's marked notes and Phase 14's opted-in attachment text) plus, per target Risk: its statement, cause and impact; its inherent and current residual likelihood, consequence and rating; its control implementations as short keys (`control-1` …) with control number and title, status, effectiveness, due date and evidence statement; and the submitted response comments and decided items on it. Every business-written value (evidence, responses, comments) goes in the untrusted data block (G-3), and no person's name, number or date is sent. The run is Risk-scoped: it includes the notes but never clears Phase 13's "AI inputs changed" signal.

**Proposal (D-49).** Two units per Risk on Phase 16's field-change mechanism: the residual likelihood and consequence with the derived rating, as one unit, and the residual rationale. "Per field" in ASSESS-13 means these units, because a rating derives from both scores.

- The rationale cites the control implementations it relies on; a rationale citing none is flagged `No control cited`.
- A residual score above the inherent score is dropped by the adapter and recorded as the adjustment `residual-above-inherent-dropped`, because residual risk is what remains after controls.
- The residual rating counts planned controls (G-14): the proposal is the risk left once every recorded control is in place, its rationale names the planned ones, and its rationale unit lists the planned control implementations it cited in `plannedControlsCounted`.
- Ratings are derived by `risk-scale.ts`, never by the model, and never cross the wire.

**Decisions (D-50).** Through Phase 12's decision operation (`POST /api/v1/risk_assessments/{assessmentId}/ai_proposal_decisions`) with Phase 16's run-scoped mechanics: visible `Confirm` per unit and `Confirm all`, and `Reject` (the API keeps `accept`; visible "Accept" is reserved for the risk owner); `restore` for Undo; a stale unit is never applied (`AI_PROPOSAL_STALE`); a newer reassessment, or a newer `risk-rewrite` proposing the same Risk's residual units, supersedes the older open unit at the newer run's completion; open units lapse when the assessment stops being editable. Phase 16's `aiProposalsDecided` readiness covers them, and its overall-rating hint shows when confirmed residuals move the highest rating. The default task line of a residual run with no instruction is `None: the AI reassessed residual risk from the mitigation controls` (17-PLAN-CHECK decision 16, approved by the pilot on 2026-11-06). The AI never changes the record by itself.

**The deterministic provider and the wire tests (D-51)** follow Phase 12 D-15 and D-38: on a UAT-A-like context it lowers the residual likelihood of a Risk with an existing effective control and cites it, proposes for a Risk with planned controls only and names them, leaves one rationale uncited, and proposes one score above inherent that the adapter drops. Provider tests send model-facing JSON through `fake-openai-compatible-server.ts` and inspect the captured prompt (the data block, the instruction slot, no names).

**Post-execution notes (2026-11-07). Executor decisions, pending the pilot's confirmation (Phase 17 post-execution).**

- **Staleness of a residual unit (17-REVIEW BR-01).** Beside its fields' base, a residual reassessment unit is stale once what it rested on has changed: the rating unit when its proposed residual score exceeds the Risk's current inherent score, or the Risk no longer has an inherent likelihood and consequence (D-49: residual risk is what remains after controls); the rationale unit when a control implementation it cites (`citedControls`, `plannedControlsCounted`) is no longer one of the Risk's. The AI proposals read says `stale`, and Confirm is refused with 409 `AI_PROPOSAL_STALE`.
- **Supersession over the run's targets (BR-07).** "The same Risks" (D-50; the Phase 12 record's Phase 17 amendment) are the Risks the newer run reassessed, its targets as resolved at execution, with or without a unit of their own: a reassessment whose result for a Risk is no change still supersedes an earlier reassessment's open units of that Risk, while the assessment is editable.
- **The enqueue checks (BR-09).** The residual start also refuses an analyst who raised the request with 403 `OWN_REQUEST`, and a start at the run cap with 409 `AI_PROPOSAL_RUN_LIMIT` (100 completed risk proposal runs), as the served operation's description lists them; neither is new.
- **The context's bound (BR-08).** The 1,000-item bound on the response items a residual context sends counts only the items it sends: the submitted comments and the accepted or rejected proposed controls on the target Risks.

## Operations, Functions, Reasons and Bounds

**Operations** (D-03; constants in `apps/backend/src/api/csrm-assessment/operations.ts`). `CSRM_RESPONSE_OPERATIONS`:

| Constant | Operation |
| --- | --- |
| `nominateRiskOwners` | `PUT:/api/v1/risk_assessments/{assessmentId}/risk_owners` (`phase-17-participant-read.md`) |
| `openResponseRound` | `POST:/api/v1/risk_assessments/{assessmentId}/response_rounds` |
| `closeResponseRound` | `POST:/api/v1/risk_assessments/{assessmentId}/response_rounds/{roundNumber}/close` |
| `listResponseRounds` | `GET:/api/v1/risk_assessments/{assessmentId}/response_rounds` |
| `getMyResponse` | `GET:/api/v1/risk_assessments/{assessmentId}/my_response` |
| `saveMyResponse` | `PUT:/api/v1/risk_assessments/{assessmentId}/my_response` |
| `submitMyResponse` | `POST:/api/v1/risk_assessments/{assessmentId}/my_response/submit` |
| `decideResponseItems` | `POST:/api/v1/risk_assessments/{assessmentId}/response_decisions` |

and `CSRM_ASSESSMENT_OPERATIONS.startResidualReassessment`, `POST:/api/v1/risk_assessments/{assessmentId}/residual_reassessments`. The response path is `…/my_response`, not `…/response_rounds/current/my_response` (Orchestrator Confirmation): a literal `current` would sit where `{roundNumber}` sits on the close route. Every new route registers `auth: { strategies: ["idambox-keycloak"] }`, the shared bearer, with the policies `global::csrm-app-enabled` then `global::csrm-authorization` and its `operation`, and its operation carries `security: [{ idamboxKeycloakBearer: [] }]` in `docs/references/specification.json`.

**Functions** (D-64; API-only, in both catalogue copies, byte-identical, each granted on both sides of the relation, the Function's `roleIds` and the role's `functionIds`; never to `role.security_analyst_agent` or `role.identity_provisioning`; no new IdamBox Role):

| Function | FunctionApis | Roles |
| --- | --- | --- |
| `function.risk_owners.nomination_api` | `.api.01` nominate | `role.security_analyst` |
| `function.response_rounds.manage_api` | `.api.01` open, `.api.02` close | `role.security_analyst` |
| `function.response_rounds.decide_api` | `.api.01` decide | `role.security_analyst` |
| `function.risk_ai_proposals.residual_reassessment_api` | `.api.01` start | `role.security_analyst` |
| `function.response_rounds.read_api` | `.api.01` rounds read | `role.security_analyst`, `role.requestor` |
| `function.response_rounds.my_response_api` | `.api.01` read, `.api.02` save, `.api.03` submit | `role.requestor` |

The four analyst Functions' literals are also in `HUMAN_ANALYST_ONLY_OPERATIONS` and the matrix mirror, the second refusal. One catalogue design note, index 15, its text beginning `Phase 17 `, records the Phase 17 Functions (17-05 writes it; later plans extend its text). The widened reads keep their Functions and URLs with renamed descriptions (D-65; `phase-17-participant-read.md`, "Routes").

**Refusals to automation** (keyed on sets in `apps/backend/src/policies/csrm-authorization.ts`, each sentence mapped in `apps/backend/tests/authorization-policy.unit.test.ts`; new copy for the pilot's approval, 17-PLAN-CHECK decision 5):

- the service identity on the rounds read and the three response operations, which join `SERVICE_IDENTITY_REFUSED_OPERATIONS` and a `RESPONSE_READ_OPERATIONS` set: `CSRM responses are refused to automation identities.` (a branch in `serviceIdentityDenialMessage` ahead of the export fallback);
- human-only opening and closing rounds and the response decisions: `CSRM response rounds require a human Security Analyst.` (a branch in `humanAnalystDenialMessage`);
- residual reassessment joins `RISK_AI_PROPOSAL_OPERATIONS` and keeps `CSRM risk AI proposals are limited to human Security Analysts.`;
- human-only nomination and the people search's refusal are in `phase-17-participant-read.md`.

**Derived copy for the pilot's approval** (decision 5): the Home partial failure `We couldn’t load requests with others` (Phase 11's approved "We couldn’t load {noun}" with 17-UI-SPEC §14.2's noun), and the export holder label `With other participants` (UI-D14), in both `export-vocabulary.json` copies.

**Closed reasons** (D-03 item 11; appended to Phase 10's `CONFLICT_REASONS` in `apps/backend/src/csrm/conflict-reasons.ts`, its web mirror and both specification reason enums, `AssessmentWorkflowErrorResponse` and `QuestionnaireWorkflowErrorResponse`; 409 unless stated): `RESPONSE_ROUND_OPEN`, `RESPONSE_ROUND_NOT_OPEN`, `RELEASE_FOR_RESPONSE_NOT_READY` (with the outstanding keys in its own error schema, because `AssessmentWorkflowErrorResponse.error.details` is closed), `OWNER_NOT_ELIGIBLE`, `OWNER_IS_ASSIGNED_ANALYST`, `ACTOR_IS_RISK_OWNER`, `RESPONSE_ALREADY_SUBMITTED`, `CONTROL_ALREADY_ON_RISK`, `RESPONSES_UNDECIDED`, `RESPONSE_CHANGED`, `RESPONSE_INCOMPLETE` (with the closed issue list `{ riskId, key?, field }` in its own error schema), `RESPONSE_ITEM_DECIDED`, `RESPONSE_DECISION_UNDO_UNAVAILABLE`, `RESPONSE_ROUND_LIMIT` and `RESIDUAL_REASSESSMENT_NOT_ELIGIBLE`; and 403 `NOT_A_PARTICIPANT` and `RESPONSE_NOT_PERMITTED`. Reused: Phase 16's `ASSESSMENT_NOT_MUTABLE` and `RISK_WITHDRAWN`, Phase 19's `ASSESSMENT_NOT_RELEASED`, and Phase 13's `ASSIGNMENT_REQUIRED` and `ASSIGNEE_NOT_ELIGIBLE`. Phase 13's `REQUEST_UNASSIGNED` (409) and `NOT_ASSIGNED_ANALYST` (403) are published by this phase, because release for response returns them first.

**Bounds** (research §B; each a 400 unless stated):

| Bound | Value |
| --- | --- |
| Round message | at most 2,000 characters, plain text |
| Rounds per assessment | 20 (`RESPONSE_ROUND_LIMIT`) |
| Proposed controls per Risk per response | 10 |
| Control title | 1 to 200 characters |
| Description, evidence and comment | at most 2,000 characters |
| Proposed-owner, reject and change reasons | 1 to 500 characters |
| Items per response; draft size | 500; 262,144 bytes |
| Planned due date | from the server's UTC date to five years ahead (`RESPONSE_INCOMPLETE` at submission) |
| Nomination and decision batches | 1 to 200 |
| Risks per reassessment run | 1 to 50 (`CONTEXT_TOO_LARGE` beyond) |
| Instruction | Phase 15's 1 to 500, line feeds only |
| People search | 2 to 100 characters, at most 20 results (`phase-17-participant-read.md`) |

**Reversibility: costly** (published operations, fields, filters, vocabularies and reasons).

## Write Discipline

- **Rounds** are written only by the open and close operations, in one transaction under the request lock then the assessment serialisation, at most one open per assessment.
- **Responses** are written only by their author through the save and submit operations until submitted, and are frozen after; the open and close operations write only their status, `partsAtOpening` and the carried draft.
- **Items** are created only at submission, from the validated draft, and are never edited afterwards except for their decision facts.
- **Decision facts** (`decision`, `decidedValues`, `decisionReason`, `decidedBy`, `decidedAt`, `controlImplementation`, `acceptedFingerprint`, `decisionLog`) are written only by the decision batch and by the withdrawal's lapse. `decisionLog` is append-only, at most 50 events, one per applied action.
- **The gate pair** is written once, by the first release for response (or Phase 17.1's first submission), and never cleared.
- **Every write** is in the transaction of its event, with its notification and its risk history row, so no event lacks its record.
- Every envelope is parsed closed and versioned, and fails safe in the 06.8 posture: no authorisation decision reads a response, an item or a log, and the read gate reads only the gate pair.

## What This Extension Does Not Add

- a stored status value in `CsrmAssessmentStatus` or `CsrmRequestStatus`;
- a response due date or reminders (Phase 20);
- files on responses;
- custom controls outside the control library;
- participant writes to Risks or control implementations;
- a Strapi core route, controller or service for any of the three types;
- `phase-17-notifications.md`: the notification centre is Phase 19.1's (Orchestrator Confirmation), and this phase adds only its two kinds (`phase-19.1-notifications.md`, its Phase 17 amendment).

## Audit Semantics and Limitation

The rounds, responses and items are the audit record of the response stage: who opened and closed each round and when, who was asked and in which part, who submitted what and when, and who decided each proposal, how and why. `decisionLog` records every accept, reject, restore and lapse, so an Undo leaves its trace. Owner changes and accepted controls are also recorded in the Risk's history with the item as their source. The record is scoped to its assessment and readable only through the operations above and their record rules; there is no unscoped audit endpoint. A cross-aggregate audit trail remains out of scope.

## Migration

Additive. Strapi's schema sync creates the three tables, their link tables and the gate pair's column and link table, and `apps/backend/database/migrations/` stays empty (the 06.1, 06.8, 12, 13 and 16 precedent). Existing assessments read as `not-shared` with no rounds, and existing released assessments keep their Requestor read (`phase-17-participant-read.md`, "Participants and the Gate"). The proof boots a fresh test database; the operator's development database shows the new tables after the next Strapi start. The content-type freeze check since `PHASE_17_BASE` lists exactly the four schema files: `apps/backend/src/api/csrm-assessment-round/content-types/csrm-assessment-round/schema.json`, `apps/backend/src/api/csrm-round-response/content-types/csrm-round-response/schema.json`, `apps/backend/src/api/csrm-response-item/content-types/csrm-response-item/schema.json` and `apps/backend/src/api/csrm-assessment/content-types/csrm-assessment/schema.json`.

## Dated Amendments

Written on 2026-11-06 by plan 17-01 with this record, each in its own record with its own Affected Workstreams and its own approval line:

- **`phase-16-risk-withdrawal-and-history.md`:** the history sources `nomination` (with `batchId`) and `response` (with `proposalItem`, the item's documentId), the writer's rule, the published `RiskHistoryEvent.sourceKind` values, and the lapse of undecided items in the withdrawal's transaction (D-19, D-38, D-40).
- **`phase-12-ai-run-record-and-provenance.md`:** the run operation `residual-reassessment` in `AI_RUN_OPERATIONS` and `RISK_PROPOSAL_OPERATIONS`, the fourteenth adjustment code `residual-above-inherent-dropped`, the item field `plannedControlsCounted`, and the run-scoped units and their decisions (D-47, D-49, D-50).
- **`phase-19.1-notifications.md`:** the kinds `response-requested` and `response-submitted`, the `risk-owner` part, the `actor-round` facts shape, readability, destinations and the acting and reversal reads (D-57).

The participant-read record carries the amendments to the Phase 04, 13 (assignment and notes) and 19 records.

## Affected Workstreams

`apps/backend` is shared by every workstream (`.planning/PROJECT.md`, "GSD Workstreams", "The shared backend"). On 2026-11-06 that section's workstream table lists four workstreams: `csrm` (`apps/csrm`), `iam` (a platform workstream with no application: the midPoint identity engine and Strapi SCIM), `lms` (`apps/lms`, which does not exist yet) and `demo` (a platform workstream with no application: the container images, Compose, Terraform and CI/CD for the Demo environment; added to the table on 2026-11-02 in `85a7fed6`, which `PHASE_17_BASE` holds).

- **`csrm`** is the only workstream whose application reads `CsrmAssessmentRound`, `CsrmRoundResponse`, `CsrmResponseItem` or the gate pair, and the only caller of the operations above.
- **`iam`**'s plans and records read shared files Phase 17 changes and none of Phase 17's names.
- **`lms`**'s plans and records read and change shared files Phase 17 changes and none of Phase 17's names; `apps/lms` does not exist yet, so `lms` calls nothing of this phase.
- **`demo`** has no application, so nothing of it reads the three new types or the gate pair, and `demo` calls none of Phase 17's operations. On 2026-11-06, at `0053e3e1`, grep A over its directory, `grep -rlE "csrm-authorization|idambox-csrm-role-function-api-catalogue|served-operations|specification\.json|conflict-reasons|eligible-person|isEligiblePerson|released-assessment-read|assessment-scope|strapi-http-harness|development-fixture-subjects|idambox-realm|seed-assessment-navigation-lifecycle|users\?search|/v1/users" .planning/workstreams/demo/`, printed 2 files (exit status 0): demo phase 02's `02-CONTEXT.md` and `02-REVIEW.md`, each matching only `idambox-realm` (`phase-17-participant-read.md`, position (10)); grep B, `grep -rlE "csrm-assessment-round|CsrmAssessmentRound|csrm-round-response|CsrmRoundResponse|csrm-response-item|CsrmResponseItem|sharedWithParticipants|response_rounds|my_response|risk_owners|ParticipantAssessmentDetail|assessment-participation|residual_reassessment|residual-reassessment|people\.search|findEligiblePeopleByName|PHASE17_CONTRACT_DELTA|phase-17-response-rounds|phase-17-participant-read" .planning/workstreams/demo/`, printed nothing (exit status 1). demo's showcase scenarios in `apps/csrm/e2e/showcase/` drive the CSRM web app against a running stack (`apps/csrm/playwright.showcase.config.ts`), outside CSRM's gate (`apps/csrm/playwright.config.ts`'s `testIgnore`), so CSRM's gate cannot run them. Phase 17's UI changes can change what they walk (for example 17-10's Home section `With others`, 17-15's release for response and 17-18's landing surfaces), so at the phase's end the pilot carries the affected showcase steps to the operator for demo.

The three greps, each run on 2026-11-06 from the repository root at `bae09ce5` (`PHASE_17_BASE=8a284be969f8505790bb71857417561aab00dfcd` plus planning-only commits):

- **Grep A**, the shared files Phase 17 changes:
  - `grep -rlE "csrm-authorization|idambox-csrm-role-function-api-catalogue|served-operations|specification\.json|conflict-reasons|eligible-person|isEligiblePerson|released-assessment-read|assessment-scope|strapi-http-harness|development-fixture-subjects|idambox-realm|seed-assessment-navigation-lifecycle|users\?search|/v1/users" .planning/workstreams/iam/` printed 42 files (exit status 0): 4 in IAM phase 01, 16 in phase 02, 15 in phase 03, 1 in phase 04, 5 in phase 05, and `milestones/v1.0-MILESTONE-AUDIT.md`.
  - The same pattern over `.planning/workstreams/lms/` printed 51 files (exit status 0): 20 in LMS phase 01, 9 in phase 02, 18 in phase 03, and `PROJECT.md`, `REQUIREMENTS.md`, `ROADMAP.md` and `STATE.md`.
- **Grep B**, Phase 17's own names:
  - `grep -rlE "csrm-assessment-round|CsrmAssessmentRound|csrm-round-response|CsrmRoundResponse|csrm-response-item|CsrmResponseItem|sharedWithParticipants|response_rounds|my_response|risk_owners|ParticipantAssessmentDetail|assessment-participation|residual_reassessment|residual-reassessment|people\.search|findEligiblePeopleByName|PHASE17_CONTRACT_DELTA|phase-17-response-rounds|phase-17-participant-read" .planning/workstreams/iam/` printed nothing (exit status 1).
  - The same pattern over `.planning/workstreams/lms/` printed nothing (exit status 1).
- **The direct callers** over `apps/` outside `apps/csrm` and `apps/backend/src/api/csrm-*`: `git grep -lE "api/v1/users" -- apps packages docker scripts ':!apps/csrm' ':!apps/backend/src/api/csrm-*'` printed 4 files (exit status 0): the Strapi catalogue copy `apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json`, csrm's `apps/backend/tests/assessment-workflow.integration.test.ts` and `apps/backend/tests/fixtures/authorization-matrix.ts`, and iam's `apps/backend/tests/iam-human-selectors.integration.test.ts`, the only caller another workstream owns (`phase-17-participant-read.md`, "Affected Workstreams").

The results match the planning-time results of 2026-11-06 at `a3695eb9` (42 and 51 files; nothing for grep B; 4 direct callers).

Each change this record makes to a shared file, with its backward-compatibility position (17-PLAN-CHECK lane A §2.2; positions numbered as there):

4. **The refusal sets.** The rounds read and the three response operations join `SERVICE_IDENTITY_REFUSED_OPERATIONS` with `CSRM responses are refused to automation identities.`, and opening, closing and the decisions join `HUMAN_ANALYST_ONLY_OPERATIONS`, refusing automation with `CSRM response rounds require a human Security Analyst.`; residual reassessment joins `RISK_AI_PROPOSAL_OPERATIONS`. Additive: every member is a new operation, so no existing operation's decision or message changes, and `loadEffectiveGrants`, `isEligiblePerson` and the registered-source-service denial are unchanged.
5. **The catalogue.** Each new Function is granted on both sides, never to `role.security_analyst_agent` or `role.identity_provisioning`; design note 15 is appended; the FunctionApi descriptions D-65 restates (`function.risk_assessments.risk_assessment_details_read_only.api.01` to `.api.03` and `function.risk_assessments.my_risk_assessments.api.01` and `.api.02`) keep their URLs. Additive for every Function iam and lms read, and the lms role-application invariant holds: every granted role is csrm-owned.
6. **The conflict reasons**, appended on both sides and to the `reason` enums of `AssessmentWorkflowErrorResponse` and `QuestionnaireWorkflowErrorResponse`: added enum values, each returned only by a path this phase adds or changes. iam and lms reference neither schema.
7. **The specification and the served inventory.** The new paths are additive, each on the shared `idambox-keycloak` bearer. Existing keys are modified by 17-03 (the two reason enums), 17-04 (the `/v1/users` `search` parameter and the two search FunctionApi descriptions) and the read widenings (`phase-17-participant-read.md`). `docs/references/served-operations.json` is regenerated with the dev servers stopped.
8. **The digest strategy** (17-PLAN-CHECK decision 4; approved by the pilot on 2026-11-06). One closed `PHASE17_CONTRACT_DELTA` in `apps/backend/tests/contract-catalogue.integration.test.ts`, created by 17-03 and extended by each later contract plan in the same commit as its change: additions are removed by key; modified or removed existing keys are restored from `apps/backend/tests/fixtures/phase17-contract-before.json`, copied from `PHASE_17_BASE` and restored in the base's key order; Phase 17's operations are asserted on the bearer, then left out of `servedHuman`. Both iam- and lms-owned digests (`e8435422…`, `e35454762…`) and `USER_BEARER_OPERATION_COUNT` 129 stay byte-identical and are never re-pinned, as Phase 19.1's change (1) was.
9. **The Strapi test harness** (`apps/backend/tests/helpers/strapi-http-harness.ts`): additive members (17-02, 17-03, 17-07); no existing helper signature changes, and 17-07 states `MatrixExpectation`'s new shape (the seventh caller `riskOwner`).

**lms's notes** (17-PLAN-CHECK decisions 3c and 13). Every `apps/csrm/app/globals.css` edit (a token input of lms's visual manifest) and every `docs/references/served-operations.json` change (digest-listed in lms's contract-batch record, `docs/contract-gaps/lms-platform-packages-approval.md:428`) is listed in its plan's summary for the pilot to pass to lms. 17-10 changes exactly the two UI-D14 assertions of lms's fixed input `apps/csrm/e2e/design-system-conformance.spec.ts` (:207, :209) and records the file's new digest for the pilot to carry to the operator for an lms exception.

**lms's two count pins** (17-PLAN-CHECK decision 15; approved by the pilot on 2026-11-06), a compatibility position for lms. lms's `apps/backend/tests/lms-transport-identity.unit.test.ts` (lms 02-07, the test at :143) proves its invariant (every served human route names `idambox-keycloak`; `unbound` is empty) and pins two change detectors beside it: `assert.equal(settings, …)` (:160, the count of `strategies: ["idambox-keycloak"]` literals in the 20 route files its `02-07-PLAN.md` lists, `routes/csrm-assessment.ts` and `routes/risk-proposals.ts` among them; 114 at the base) and the non-SCIM served count (:165, read from `docs/references/served-operations.json`; 132 at the base). Every Phase 17 plan that serves a new human operation (17-05, 17-09, 17-11, 17-13, 17-14) raises, in the task that regenerates the inventory, the served count by its own number of new served operations and the settings count by the number of those literals it adds to the 20 files (none for a route in a new router file, such as 17-09's `routes/response-rounds.ts`), each from the value the file holds before that plan. It changes no other line of the file, so the invariant and every other assertion stay as lms wrote them, and neither count falls below its base value (ruling 15); each plan's acceptance and the phase gate's `LMS_COUNT_SCOPE` check prove the scope, and each plan runs the file. The precedent is Phase 19.1's disclosed edit of lms's `lms-role-migration.integration.test.ts` (19.1-04), accepted by the pilot on 2026-10-24. The alternative is that lms makes the two counts generic before Phase 17 serves its first new operation, as lms did with `withoutNewFunctions` in `815f8852`. The pilot carries the edit to the operator for lms.

## Approval

The pilot writes the approval line; the executor never does. No schema file, catalogue entry, specification change or Strapi source change for Phase 17 lands before the pilot's dated approval line is written here, in `phase-17-participant-read.md` and in the Phase 17 amendments to the Phase 04, 12, 13 (assignment and notes), 16, 19 and 19.1 records (D-01, G-6).

Status: **approved by the pilot on 2026-11-06** (G-6). What the pilot checked: the three new types and the gate pair against the JDL (no competing entity, CSRM naming, unidirectional relations, no core route, controller or service), with D-01's `draft` attribute confirmed; the operations, Functions (no new IdamBox Role, never the agent or provisioning roles), closed reasons and bounds against the specification's and the catalogue's conventions; residual reassessment only through Phase 12's decision operation, so AI output stays advisory; the write discipline and the one-way reversibility; and the Affected Workstreams for csrm, iam, lms and demo (revised in `e4cd09bb`), with the digest strategy (ruling 4) and lms's two count pins (ruling 15).

## Execution amendment (2026-11-07): the residual rationale's cited controls and the decision body

Plan 17-16 found two things the record and the served contract did not settle, at `e8c2a029`. The pilot ruled on 2026-11-07 that the first is a contract gap to close before 17-16 Task 3 (option (a) of the 17-16 checkpoint). D-49 already says "The rationale cites the control implementations it relies on", and success criterion 4 says the reassessment proposes new residual values "citing the accepted controls". 17-UI-SPEC §10.2 lists the cited controls under X-12 `Sources`. A second-line reviewer must be able to trace a proposed residual rating to the controls it rests on.

**The cited controls.** The served item cannot list the controls a residual rationale cites today:
- `RiskAiProposalItem.sources` is `AiSourceCitation[]`, whose `kind` is the closed enum `request | answer | system | asset`.
- `parseUnit` in `apps/backend/src/csrm/ai/risk-proposals/risk-proposal-envelope.ts` says a residual unit "carries no context source".
- `residual-reassessment.ts` serves only the cited controls whose status is `Planned`, as `plannedControlsCounted`.

A cited control with any other status is named only in the rationale's prose. This amendment adds the list:

- **The field.** The `u-residual-rating-rationale` unit of `RiskAiProposalItem` (a residual reassessment run's rationale item, and no other item) gains an optional `citedControls`. It holds at most 100 entries of `{ controlImplementationId, label, status }`:
  - `label` is the control's number and name, as `plannedControlsCounted` labels them;
  - `status` is the control implementation's own closed vocabulary, `Existing`, `Planned`, `Implemented` or `Retired`, or null when the implementation records no status. The values come from `enum CsrmControlStatus { EXISTING PLANNED IMPLEMENTED RETIRED }` on `CsrmControlImplementation.controlStatus` in `docs/references/idambox-datamodel.jdl`, and from the content type's `controlStatus` enumeration `["Existing", "Planned", "Implemented", "Retired"]` in `apps/backend/src/api/csrm-control-implementation/content-types/csrm-control-implementation/schema.json`. Neither marks the attribute required, hence the null.
- **Resolved by the server.** Every entry is resolved and validated by the server against that Risk's own control implementations, through the short keys the run's context gave the provider (`control-1` …). It is never taken from the provider's text. A cited key that is not one of the Risk's controls is left out and counted as the existing adjustment `sources-dropped`. Entries are listed in citation order, each control once.
- **Present or absent.** The field is present when the rationale cites at least one of the Risk's controls. It is absent otherwise, and then `uncited` flags the rationale (`No control cited`), as now.
- **Unchanged.** `plannedControlsCounted` is unchanged. It stays the subset of the cited controls that the residual rating counts as in place (G-14). `uncited` keeps its meaning, and the residual rating unit (`u-residual-rating`) carries neither field.
- **The stored envelope.** The stored envelope's residual rationale unit gains `citedControls` as an optional key, admitted on that unit of that operation and nowhere else, as `plannedControlsCounted` is. So the envelope stays at `schemaVersion: 1`, and every unit stored without it, from earlier residual runs and all other runs, still parses.
- **The published text.** `RiskAiProposalItem`'s description and the new property's description state this in the specification.

**A correction for 17-13's decision 5: the decision body.**
- **What this record said.** The record's "Decisions on Responses" put the reason inside the accept values: "**Accept a proposed control:** `accept: { controlId, controlStatus?, ownerId?, dueDate?, evidence?, effectivenessRating?, reason? }`".
- **What is served.** The decision batch's served body is `{ decisions: [{ itemId, action, accept?, reason? }] }`, with `reason` on the decision, not inside `accept`. This is the published `ResponseDecision` and `ResponseDecisionAccept` in `docs/references/specification.json` (`ResponseDecisionAccept` has no `reason`). It is also the server's parser in `apps/backend/src/api/csrm-assessment/services/response-decisions.ts`: `DECISION_KEYS` holds `itemId`, `action`, `accept` and `reason`, and `ACCEPT_KEYS` does not hold `reason`. 17-13's executor decision 5 recorded the difference.
- **The rule.** `reason` is trimmed to 1 to 500 characters. It is required for `reject` and for an `accept` that changes a proposed value, optional otherwise, and kept in the decision log. The served shape governs, and the record's earlier prose is read with `reason` on the decision.

### Affected Workstreams

- **`csrm`** is the only reader of `RiskAiProposalItem`: the AI proposals read, the analyst's editor and its typed parser (`apps/csrm/src/features/risk-curation/risk-curation-schema.ts`). The decision body correction changes no served shape: it brings this record's prose to what is already served.
- **`iam`, `lms` and `demo`** never read it. On 2026-11-07 at `e8c2a029`:
  - `grep -rlE "RiskAiProposalItem|plannedControlsCounted|citedControls|ai_proposal|response_decisions|ResponseDecision"` printed nothing over each of `.planning/workstreams/iam/`, `.planning/workstreams/lms/` and `.planning/workstreams/demo/` (exit status 1 each).
  - `git grep -lE "RiskAiProposalItem|plannedControlsCounted|citedControls|residual-reassessment|response_decisions" -- apps/csrm/e2e/showcase` printed nothing (exit status 1).
  - `git grep -lE "RiskAiProposalItem|plannedControlsCounted|citedControls"` over the repository outside `apps/csrm`, `apps/backend/src/api/csrm-*`, `apps/backend/src/csrm` and `.planning/workstreams/csrm` printed only csrm's own Phase 12, 16 and 17 files: six backend tests and fixtures, the specification, and this record and the Phase 12 record. The six are `ai-provider-residual.unit.test.ts`, `contract-catalogue.integration.test.ts` (its Phase 17 section), `fixtures/ai-wire/residual-reassessment-wire.json`, `fixtures/phase17-contract-before.json`, `residual-reassessment.integration.test.ts`, `residual-reassessment.unit.test.ts` and `risk-proposal-envelope.unit.test.ts`.
- **The digests and the 129 count are unchanged.**
  - `RiskAiProposalItem` is already a modified key of `PHASE17_CONTRACT_DELTA`. 17-14 (`f520064e`) added its before-image to `apps/backend/tests/fixtures/phase17-contract-before.json`, as the entry `{ "pointer": "/components/schemas/RiskAiProposalItem", "before": { … }, "after": "RiskAiDecisionFacts" }`. Its `before` is the base shape: 19 properties, from `runId` to `canUndo`, with neither `plannedControlsCounted` nor `citedControls`.
  - `withoutPhase17Specification` in `apps/backend/tests/contract-catalogue.integration.test.ts` puts each before-image back whole at its pointer. The delta-removal test there pins the entry as `["/components/schemas/RiskAiProposalItem", "RiskAiDecisionFacts"]` (17-14's group in `PHASE17_BEFORE_IMAGES_NOT_THIS_PLANS`).
  - So the new property and the widened descriptions disappear before the iam-owned digest (`assert.equal(digest(legacy), "e8435422…", "existing contract changed")`) is computed, and that digest is unchanged. The lms-owned catalogue digest (`assert.equal(digest(preserved), "e35454762…", …)`) reads no specification schema. `assert.equal(bearerOperations.size, 129, "USER_BEARER_OPERATION_COUNT")` counts operations, and none changes.
  - No fixture entry, `PHASE17_CONTRACT_DELTA` key or pinned digest needs an edit for this amendment. 17-14's assertions on the item (`PHASE17_RESIDUAL_PLANNED_CONTROLS_OPTIONAL`, `PHASE17_RESIDUAL_PLANNED_CONTROLS_BOUND`) stay. The implementing commit adds the same two assertions for `citedControls`.
- **Nothing else changes.** No operation, Function, grant, conflict reason, content type, route or `docs/references/served-operations.json` row changes. lms's two count pins in `apps/backend/tests/lms-transport-identity.unit.test.ts` are unchanged, and nothing is carried to the operator for iam, lms or demo.

Execution amendment status: **approved by the pilot on 2026-11-07** (G-6). What the pilot checked:
- `citedControls` realises D-49 and success criterion 4. It is an optional field on the one residual rationale unit.
- Every entry is resolved by the server from the run's own short keys against the Risk's control implementations, never from the provider's text, so AI output stays advisory and its citations are verifiable.
- The stored envelope stays at `schemaVersion: 1`, and earlier units parse unchanged.
- The `PHASE17_CONTRACT_DELTA` before-image keeps the iam and lms digests and the 129 count unchanged, with no grant, content type or inventory change.
- The decision-body correction only brings the record's prose to the served `ResponseDecision`.

## Execution amendment (2026-11-07): the people a response names, the assigned analyst, the replaced owner and the round

Phase 17's post-execution pass found four facts the web needs and the served contract does not give it. The first is the pilot's batch C item (17-17's contract gap); the others are code review findings (`.planning/workstreams/csrm/phases/17-mitigation-response-and-residual-reassessment/17-REVIEW.md`). Each is additive, on a Phase 17 schema of this record, and each is separable: the pilot may approve any of them alone.

**1. The people a draft names (the pilot's batch C item).**
- **The gap.** `MyResponse` names a draft's people by `documentId` only: each control's `ownerId` and the proposed risk owner's `ownerId`. A person chosen in another session, on another device or before a reload reads Phase 10's `Name not available` until chosen again, so a participant cannot check whom their own draft names before submitting it.
- **The field.** `MyResponse` gains `people`, required: at most 500 `ActiveUserSummary` entries (`{ documentId, displayName }`, the draft's own 500-item bound). There is one entry for each distinct person the draft names who is still an eligible person (`isEligiblePerson`, `phase-17-participant-read.md` "Separation of Duties"), in the order of their first mention in the draft. It is empty when the draft names nobody.
- **Display only.** The server resolves it at each read of `my_response` and never stores it. It is not part of the draft envelope: `ResponseDraft`, `MyResponseSaveRequest` and `MyResponseSubmitRequest` do not carry it, and the closed draft parser still refuses any key it does not know.
- **A person no longer eligible** is left out, so the web reads `Name not available` for them, and the next save refuses them as it does now (409 `OWNER_NOT_ELIGIBLE`).

**2. The assigned analyst in the proposed-owner picker (findings UR-01 and WD-02).**
- **The gap.** 17-UI-SPEC §11 marks the request's assigned Security Analyst as not eligible in every owner field, with the caption `Assigned Security Analyst - can’t own a risk`. The analyst's nomination picker does this. The participant's `Proposed risk owner` picker cannot: the participant detail serves the analyst's name (`assignedAnalystName`), not their identity, and names are not unique. So the picker offers the analyst. The next save of the whole draft is then refused with 409 `OWNER_IS_ASSIGNED_ANALYST` (`round-responses.ts`, through `assertEligibleRiskOwner`). The interface offers a choice the server refuses (G-4).
- **The field.** `MyResponse` gains `assignedAnalystId`, required and nullable: the `documentId` of the request's assigned Security Analyst, or null when nobody holds the request.
- **Its use.** The web marks that person not eligible in the proposed-risk-owner picker, with §11's caption, as the nomination picker does. Control owners are unchanged, because G-11 binds risk owners only. The server's refusal is unchanged and still decides.
- **Disclosure.** None new. Participants already read the analyst's name, and the people search already serves every eligible person's `documentId`.

**3. The owner an accepted proposal replaced (finding UR-02).**
- **The gap.** §9.3's Undo of `Make {name} risk owner` confirms `Undone. {previous} owns {risk number} again.` The server records the replaced owner (`decidedValues.previousOwnerId`, "Decisions on Responses") but does not serve it. Every decision refreshes the editor, so afterwards the note's `Undo` names the new owner as the one restored.
- **The field.** `ResponseItemDecisionView` gains `previousOwner`, required and nullable (`ActiveUserSummary`). For an accepted proposed risk owner, it is the owner that acceptance replaced, resolved at read time. It is null for every other decision, when the Risk had no owner, or when that person is no longer an active user.
- **Its use.** The note's Undo names that person. When it is null, the confirmation is §9.3's `Undone. The proposal is awaiting your decision again.`
- **Disclosure.** None new. Participants read every Risk's owner, and the decision's previous owner was that Risk's owner.

**4. The round a save or a submission is for (finding BR-02).**
- **The gap.** A save or a submission names no round. It compares `expectedSavedAt` with the open round's response, and opening round n+1 creates a fresh response with `savedAt: null`, seeded from round n's draft (carry-forward). Take a page that still shows round n, for a person who never saved in round n. Its save or submission, with `expectedSavedAt: null`, passes the compare-and-set and lands in round n+1. That person never saw round n+1's message, and the submission is recorded against a round they did not answer.
- **The field.** `MyResponseSaveRequest` and `MyResponseSubmitRequest` gain an optional `roundNumber` (an integer from 1 to 20): the round the page shows.
- **The rule.** When `roundNumber` is present and is not the open round's number, the server refuses with 409 `RESPONSE_ROUND_NOT_OPEN`, as it refuses a save or a submission with no round open, before the compare-and-set. When it is absent, the operations behave as now. The web always sends it, and reads U3's existing `RESPONSE_ROUND_NOT_OPEN` sentence.

**No new copy.** Item 2's caption and item 3's two sentences are 17-UI-SPEC's (§11 and §9.3). Item 1's fallback is Phase 10's approved `Name not available`. Item 4's refusal is U3's sentence.

### Affected Workstreams

- **`csrm`** is the only reader and writer of these schemas: the participant's own response operations, the rounds read, the analyst's editor, the participant page, and the web's typed parsers and parity test (`apps/csrm/src/features/contract-response-parity.test.ts`).
- **`iam`, `lms` and `demo`** never read them. On 2026-11-07 at `5a608752`:
  - `grep -rlE "MyResponse|ResponseItemDecisionView|my_response|assignedAnalystId|previousOwner|MyResponseSaveRequest|MyResponseSubmitRequest"` printed nothing over each of `.planning/workstreams/iam/`, `.planning/workstreams/lms/` and `.planning/workstreams/demo/` (exit status 1 each).
  - `git grep -lE "MyResponse|ResponseItemDecisionView|my_response|previousOwner|assignedAnalystId" -- apps/csrm/e2e/showcase` printed nothing (exit status 1).
  - Outside `apps/csrm`, `apps/backend/src/api/csrm-*`, `apps/backend/src/csrm` and `.planning/workstreams/csrm`, `git grep -lE "MyResponse|ResponseItemDecisionView|MyResponseSaveRequest|MyResponseSubmitRequest"` printed only csrm's own Phase 17 files: the authorization policy, the contract catalogue test, this record, the served inventory and the specification.
- **The digests and the 129 count are unchanged.** `MyResponse`, `ResponseItemDecisionView`, `MyResponseSaveRequest` and `MyResponseSubmitRequest` are 17-11's keys of `PHASE17_CONTRACT_DELTA`. `withoutPhase17Specification` removes them whole before the iam-owned digest (`e8435422…`) is computed. The lms-owned catalogue digest (`e35454762…`) reads no specification schema, and `USER_BEARER_OPERATION_COUNT` 129 counts operations, none of which changes. No fixture entry, delta key or pinned digest needs an edit.
- **Nothing else changes.** No operation, Function, grant, conflict reason, content type, route or `docs/references/served-operations.json` row changes. lms's two count pins are unchanged, and nothing is carried to the operator for iam, lms or demo.

Execution amendment status: **approved by the pilot on 2026-11-07** (G-6), all four items. What the pilot checked:
- **Item 1:** `people` is display-only. It is resolved at read time, never stored, and outside the closed draft envelope.
- **Item 2:** `assignedAnalystId` discloses nothing new: participants already read the analyst's name, and the people search serves every eligible person's id. It lets the interface stop offering a choice the server refuses (G-4, G-11).
- **Item 3:** `previousOwner` is the Risk's former owner, which participants already read.
- **Item 4:** the optional `roundNumber` closes BR-02, a submission landing in a round its author never saw. It uses the existing `RESPONSE_ROUND_NOT_OPEN` refusal before the compare-and-set.
- **All four:** each is additive on 17-11's `PHASE17_CONTRACT_DELTA` keys, so the iam and lms digests and the 129 count are unchanged, with no grant, content type, reason or inventory change and no new copy.

## Phase 17.1 amendment (2026-10-01): acceptance rounds

Decided in Phase 17.1 (17.1-CONTEXT D-01 item 3, D-21, D-22 and D-25; G-13; Phase 17 D-01, which left the acceptance round to Phase 17.1) and written on 2026-11-08 by plan 17.1-01, before any code writes an acceptance round. It amends "Approved Compatibility Extension" (the round entity), "Rounds", "Release-for-Response Readiness and the Editable Guard" and "Write Discipline". The acceptance rounds themselves are in `docs/contract-gaps/phase-17.1-acceptance-rounds-and-decisions.md`.

- **The kind and the outcomes.** `CsrmAssessmentRound`'s string `kind` (required, max 32) takes `acceptance` beside `response`, and its string `outcome` (max 32) takes `recalled` and `completed` beside `closed`, closed in code (Phase 17.2 adds `returned`). An acceptance round is opened only by "Submit final assessment" and closed only by recall (`recalled`) or by release and close (`completed`). No attribute type changes, and there is no second round entity.
- **`outcomeReason`** (text, max 500, optional) is the one new attribute: the recall reason, written only by recall, through Phase 16's `parseReasonText` (1 to 500 characters after trim), and read by participants in the recall's round history entry (17.1-CONTEXT D-47 as amended).
- **Numbering per kind.** Rounds are numbered from 1 per assessment and kind, `max(number) + 1` under the assessment lock, never reused; at most 20 acceptance rounds per assessment (`ACCEPTANCE_ROUND_LIMIT`). Phase 17's response round numbering and its reads are unchanged, and Phase 17's rounds read (`GET …/response_rounds`) keeps returning response rounds only: the acceptance rounds have their own read (`GET …/acceptance_rounds`), so each closed parser stays closed.
- **At most one open round of either kind.** A response round cannot open while an acceptance round is open (`ACCEPTANCE_ROUND_OPEN`), and an acceptance round cannot open while a response round is open (submission readiness's `noResponseRoundOpen`). Release-for-response readiness gains the assessment-scope key `noAcceptanceRoundOpen`.
- **The gate fact by the first submission.** When no response round ever ran, "Submit final assessment" writes the gate pair (`sharedWithParticipantsAt`, `sharedWithParticipantsBy`) in its own transaction, as opening the first response round does (Phase 17 D-11; ASSESS-22 criterion 1), so the participants read the assessment from the first submission on. The gate pair stays never-cleared.
- **The editable guard** gains `ACCEPTANCE_ROUND_OPEN` after `RESPONSE_ROUND_OPEN`, and `ACTOR_IS_EXECUTIVE_APPROVER` after `ACTOR_IS_RISK_OWNER`. Opening a response round, response decisions and residual reassessment are refused while an acceptance round is open.
- **Phase 17's round paths take closed reasons** (17.1-PLAN-CHECK ruling 17). The four bare 409s on Phase 17's round operations (`response-rounds.ts` :312, :488, :603 and `round-responses.ts` :441, today "CSRM assessment edit transition is invalid.") carry `ASSESSMENT_RECORD_UNAVAILABLE` (an assessment with no request) or `ASSESSMENT_CHANGED` (the request moved) by their cause, from 17.1-07; both reasons are registered by 17.1-03, with the sentences in the review record.

### Affected Workstreams

- **`csrm`** is the only workstream whose application reads `CsrmAssessmentRound` or calls the round operations.
- **`iam`, `lms` and `demo`**: on 2026-11-08, the acceptance record's grep A printed 46 files over `.planning/workstreams/iam/`, 58 over `.planning/workstreams/lms/` and 4 over `.planning/workstreams/demo/` (exit status 0 each); its grep B printed nothing over any of them (exit status 1 each); and its direct-callers grep printed 14 files (exit status 0), none of which calls a round operation (`docs/contract-gaps/phase-17.1-acceptance-rounds-and-decisions.md`, "Affected Workstreams"). On the same day, `grep -rlE "csrm-assessment-round|CsrmAssessmentRound|response_rounds|noAcceptanceRoundOpen|sharedWithParticipants"` printed nothing over each of the three directories (exit status 1 each), and `git grep -lE` of the same pattern over `apps/csrm/e2e/showcase` printed nothing (exit status 1).
- **Backward compatibility:** csrm only. One optional attribute and two values of existing strings; every response round reads, closes and is listed as today, and its read's published shape is unchanged. The release-for-response readiness key `noAcceptanceRoundOpen` is a new value of the published requirement's existing `key` string, which the specification does not enumerate (`noResponseRoundOpen` does not appear in it either), so it needs no specification change. `outcomeReason` is read through the acceptance read only, whose schemas are `PHASE17_1_CONTRACT_DELTA` keys, so the iam- and lms-owned digests are unchanged.

Phase 17.1 amendment status: **approved by the pilot on 2026-11-08** (G-6). The pilot checked the one new attribute, the two new string values, the one-open-round rule, the gate fact by the first submission and ruling 17's closed reasons on Phase 17's round paths; csrm is the only reader.

## Phase 17.2 amendment (2026-10-01): the returned outcome

Decided in Phase 17.2 (17.2-CONTEXT D-01 item 3, D-11 and D-13; G-15; 17.2-PLAN-CHECK ruling 13) and written on 2026-11-16 by plan 17.2-01, before any code closes a round as returned. It amends "Approved Compatibility Extension" (the round entity), "Rounds" and "Write Discipline", as the Phase 17.1 amendment above amends them ("Phase 17.2 adds `returned`"). Contest points and the send back itself are in `docs/contract-gaps/phase-17.2-contest-points.md`.

- **The outcome `returned`.** `CsrmAssessmentRound`'s string `outcome` (max 32) takes `returned` beside `closed`, `recalled` and `completed`, closed in code. Only an acceptance round closes `returned`, and only by a send back: a current risk owner or executive approver, with an open contest point of their own in that round, sends the assessment back for rework. No attribute type changes, and there is no second round entity.
- **`closedByParts`** (json `{ schemaVersion: 1, parts }`, optional) is the one new attribute: the sender's parts, written only on a `returned` close, beside the existing `closedBy` (the sender) and `closedAt`.
- **The sender's message in `outcomeReason`.** The optional send-back message, at most 2,000 characters after trim, goes in 17.1's `outcomeReason`, whose `maxLength` widens from 500 to 2,000 so it fits (ruling 13; Strapi 5's Document Service validates `maxLength` on update). Widening the bound leaves every stored round valid. Recall's reason stays 1 to 500: `RecallAcceptanceRoundRequest.reason` and recall's parser (`parseReasonText`, `REVERT_REASON_MAX_LENGTH` 500) keep it, never the content type. `outcomeReason` is written only by recall and send back.
- **One closing path.** Recall and send back close the round through one shared path, `closeAcceptanceRoundAndReopen`, which 17.2-05 extracts from 17.1's `recallAcceptanceRound` with the outcome as a parameter; it is the only writer of `recalled` and `returned`, and a static test proves it. Release and close's `completed` close stays outside it.
- **Numbering and the one-open-round rule are unchanged.** A returned round never reopens; the next "Submit final assessment" opens round n+1 under the assessment lock, `max(number) + 1`, within 17.1's limit of 20 acceptance rounds.

### Affected Workstreams

- **`csrm`** is the only workstream whose application reads `CsrmAssessmentRound` or calls the round operations.
- **`iam`, `lms` and `demo`**: on 2026-11-16, the contest-point record's grep A printed 33 files over `.planning/workstreams/iam/`, 125 over `.planning/workstreams/lms/` (exit status 0 each) and nothing over `.planning/workstreams/demo/` (exit status 1); its grep B, which names `closedByParts`, printed nothing over any of them (exit status 1 each); and its direct-callers grep, which names the send-back path `acceptance_rounds/{roundNumber}/return`, printed nothing (exit status 1) (`docs/contract-gaps/phase-17.2-contest-points.md`, "Affected Workstreams").
- **Backward compatibility:** csrm only. One optional attribute, one value of an existing string and one widened bound; every response round and every recalled or completed acceptance round reads as today. `outcomeReason` and `outcome` are served through the acceptance read only, whose `AcceptanceRound` schema is a `PHASE17_1_CONTRACT_DELTA` key stripped whole, so the iam- and lms-owned digests and `USER_BEARER_OPERATION_COUNT` 129 are unchanged. `apps/backend/types/generated/contentTypes.d.ts` shows the attribute and the one changed `maxLength` line in 17.2-03's commit (form 10).

Phase 17.2 amendment status: **approved by the pilot on 2026-11-16** (G-6). What the pilot checked: the returned outcome on the existing string `outcome`, `closedByParts`, and `outcomeReason` widened from 500 to 2,000 characters for the send-back message, with recall's 500-character API bound kept (ruling 13). Every stored round stays valid. `contentTypes.d.ts` shows only the one changed `maxLength` line, in 17.2-03 (form 10).

## Phase 21 amendment (2026-12-03): round acts write stage transitions

Decided in Phase 21 (21-CONTEXT D-05, D-07 and D-10; the pilot's seam: stage times include the response, acceptance and rework rounds) and written on 2026-12-03 by plan 21-01, before any code calls the recorder. The stage history is in `docs/contract-gaps/phase-21-stage-history.md` (record 1).

- **Opening a response round** (`openResponseRound`) writes a `response` row (cause `response-round-opened`) at the round's `openedAt`, with the opening analyst and the opened round, from `drafting` or `rework`.
- **Closing a response round** (`closeResponseRound`) writes a `rework` row (cause `response-round-closed`) at the round's `closedAt`, with the closing analyst and the closed round.
- **In the act's transaction, request row first.** Both run under `withRequestLock`, and the recorder re-takes the held request row; a refused or rolled-back act writes no row.
- **The rounds stay the authority for rounds.** Each round-stage episode starts and ends at its round's `openedAt` and `closedAt`, which a test proves. The round measures (response rounds per assessment and the time to each response's submission) are read straight from this record's rounds and responses.
- **What does not change:** the rounds, the responses, the residual reassessment, their operations and refusals, and the rule that the stage is derived and never stored (17 D-05). Response saves and submissions never change the stage.

### Affected Workstreams

- **`csrm`** is the only workstream whose application opens or closes a round or reads the stage history.
- **`iam`, `lms` and `demo`:** record 1's four greps of 2026-12-03, at `7f275b0c` (`docs/contract-gaps/phase-21-stage-history.md`, "Affected Workstreams"): grep B, Phase 21's own names, printed nothing over any of the three (exit status 1 each), the direct callers printed nothing (exit status 1), and the showcase grep printed nothing (exit status 1).
- **This amendment's reach:** none on the contract; the rows are record 1's, linked to `csrm_assessment_rounds` through `csrm_stage_transitions_round_lnk`, and `CsrmAssessmentRound` gains no attribute.

Phase 21 amendment status: **approved by the pilot on 2026-12-03** (G-6). Approved with records 1 and 2 of Phase 21 (`phase-21-stage-history.md`, `phase-21-ai-job-history.md`) at 21-01's checkpoint; checked against this record's own surface, the JDL, `specification.json`, the catalogue and the shared-backend rule.
