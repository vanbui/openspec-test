# Phase 17.2: Contest Points and Rework Rounds

## Gap

G-15 lets the first line challenge an assessment before it is accepted. A risk owner, an executive approver or the Requestor contests any part of the assessment they are asked to accept, the Security Analyst answers each point, and an owner or approver who disagrees sends the whole assessment back for rework (COLLAB-04; ASSESS-26; NOTIFY-04). The second line can then show that acceptance rests on content both lines have challenged and agreed. Nothing in the frozen CSRM JDL or in the records already approved holds that dialogue.

- **No challenge, reply or answer record.** The JDL has no persisted comment or collaboration entity (catalogue design note 6, `designNotes[5]`). Phase 13's `CsrmRequestNote` is a note on a request, by its requestor or a Security Analyst, with no target, status, outcome or raiser's acts (Phase 13 D-23); COLLAB-03 stays future and notes stay separate.
- **No returned outcome.** Phase 17's `CsrmAssessmentRound`, as Phase 17.1 amends it, closes an acceptance round only as `recalled` (the assigned analyst's recall) or `completed` (release and close). Nothing records a round closed by a participant, with who sent it back, in which part, and why.

`CsrmContestPoint` and `CsrmContestEntry` compete with no JDL entity (G-15: "their own recorded concept"). A contest point is not a note, not a decision (a disagreement with a decision is raised on its risk; 17.1 D-29) and not a field change (Phase 16's risk history keeps those, seam S-9). The returned outcome is one more value of the round's existing string `outcome`.

This record reverses, settles or reads, each named here (D-03):

- **Reverses:** it implements G-15's reversal of G-2's per-risk decline, with 17.1 D-04. A disagreement is a contest point and, for an owner or approver, a send back.
- **Settles Phase 16 D-21 and Phase 17 D-26:** participants read the acceptance history ("Comparisons and History") and comparisons built from participant projections, and never Phase 16's risk history.
- **Leaves 17.1's deferred assessment-level field history deferred:** a point's snapshot covers the contested fields only.
- **Refines Phase 16 S-7:** the before-and-after comes from 17.1's stored decision snapshots and the points' stored target snapshots, not from the risk history.
- **Readings:** Phase 16 D-08 and 17.1 D-39 are narrowed for contested targets only (D-10, "Targets and Snapshots"); G-18's list gains a reply kind (D-17); the ROADMAP's "any content they can read" is read as G-15's enumerated targets (D-04).

Decided in Phase 17.2 (17.2-CONTEXT D-01 to D-21 with its Orchestrator Confirmations; 17.2-RESEARCH §1 to §6; 17.2-PLAN-CHECK iteration 2 and the pilot's rulings of 2026-11-15) and written on 2026-11-16 by plan 17.2-01, before any code writes a contest point.

## Approved Compatibility Extension

All additions are additive. Every relation is unidirectional (no `inversedBy`), so no target schema gains an attribute. Both new types are `draftAndPublish: false` and have no core router, controller or service factory: they are reachable only through the operations below, and the inventory and the authorization matrix prove that no core route exists for either (D-01, D-20).

**New `api::csrm-contest-point.csrm-contest-point`** (`CsrmContestPoint`), collection `csrm_contest_points`, display name `CSRM Contest Point`, at `apps/backend/src/api/csrm-contest-point/content-types/csrm-contest-point/schema.json`:

| Attribute | Type | Meaning |
| --- | --- | --- |
| `assessment` | manyToOne `api::csrm-assessment.csrm-assessment` | The assessment contested; required in code. |
| `round` | manyToOne `api::csrm-assessment-round.csrm-assessment-round` | The acceptance round the point was raised in; required in code. |
| `number` | integer, required, min 1 | Per assessment from 1, `max(number) + 1` under the assessment lock, never reused. |
| `raisedBy` | manyToOne `api::idambox-user.idambox-user` | The raiser; required in code. |
| `raiserParts` | json | `{ schemaVersion: 1, parts }`, the parts the raiser held at raising, as Phase 17's `partsAtOpening`. |
| `raisedAt` | datetime, required | The server clock in the raise's transaction. |
| `targetKind` | string, required, max 32 | `assessment-field`, `risk`, `risk-field` or `control-implementation`, closed in code. |
| `targetField` | string, max 64 | The field key for `assessment-field` and `risk-field`; null for `risk` and `control-implementation`. |
| `risk` | manyToOne `api::csrm-risk.csrm-risk` | The risk, for `risk`, `risk-field` and `control-implementation`; null for `assessment-field`. |
| `controlImplementation` | manyToOne `api::csrm-control-implementation.csrm-control-implementation` | The control implementation, for `control-implementation`; nulled by the link table's cascade when it is hard-deleted ("Targets and Snapshots"). |
| `targetSnapshot` | json, required | The target as the raiser's projection showed it, envelope v1 ("Targets and Snapshots"). |
| `reason` | text, required | Why, plain text of 1 to 2,000 characters after trim. |
| `followsUp` | manyToOne `api::csrm-contest-point.csrm-contest-point` | An optional earlier point of the same assessment; a unidirectional self-relation. |
| `status` | string, required, max 32 | `open`, `answered`, `resolved` or `withdrawn`: the cached result of the one derivation ("Statuses, the Thread and Undo"). |

**New `api::csrm-contest-point.csrm-contest-entry`** (`CsrmContestEntry`), collection `csrm_contest_entries`, display name `CSRM Contest Entry`, a second type in the same API folder (13-05's `csrm-request-note-read-state` precedent), at `apps/backend/src/api/csrm-contest-point/content-types/csrm-contest-entry/schema.json`. One immutable row per act on a point:

| Attribute | Type | Meaning |
| --- | --- | --- |
| `point` | manyToOne `api::csrm-contest-point.csrm-contest-point` | The point acted on; required in code. |
| `sequence` | integer, required, min 1 | Per point from 1, `max(sequence) + 1` under the assessment lock, never reused. |
| `kind` | string, required, max 32 | `reply`, `answer`, `resolved`, `withdrawn` or `undo`, closed in code. |
| `author` | manyToOne `api::idambox-user.idambox-user` | Who acted; required in code. |
| `authorParts` | json | `{ schemaVersion: 1, parts }`, the parts the author held when acting. |
| `body` | text | The text of a `reply` (1 to 5,000 characters) or an `answer` (1 to 2,000); null on every other kind. |
| `answerOutcome` | string, max 16 | `changed` or `kept`, only on an `answer`. |
| `viaUndo` | boolean, default false | True only on the `withdrawn` entry that undoes the raise (the Orchestrator Confirmation's addition to D-01's entry list, named here for approval). |
| `postedAt` | datetime, required | The server clock in the act's transaction. |

**`viaUndo`** (17.2-RESEARCH §5; Orchestrator Confirmation). The raise's Undo is recorded as a `withdrawn` entry with `viaUndo: true`, so the thread says truthfully "Withdrawn with Undo straight after it was raised" and a deliberate quick withdrawal is never mislabelled by its timing. It is the only attribute added to D-01's entry list.

**The self-relation fallback.** If a fresh boot refuses the unidirectional self-relation `followsUp`, the approved fallback is a string `followsUpId` (max 64) holding the earlier point's documentId, as 17.1's `supersedesId`. 17.2-03 records which form the boot took, and the operations, reads and snapshot are the same either way.

**Phase 17's `api::csrm-assessment-round.csrm-assessment-round`**, as Phase 17.1 amends it, gains one optional attribute and one change:

- **`closedByParts`** (json `{ schemaVersion: 1, parts }`), the sender's parts, written only on a `returned` close.
- **The round's string `outcome`** (max 32) takes `returned` beside `closed`, `recalled` and `completed`, closed in code. A round closes `returned` only by a send back ("Sending Back and Readiness"). No attribute type changes, and there is no second round entity.
- **`outcomeReason` widens from 500 to 2,000** (17.2-PLAN-CHECK ruling 13; D-11). The send-back message, optional and at most 2,000 characters, goes in 17.1's `outcomeReason`, whose `maxLength` widens from 500 to 2,000 so the message fits (Strapi 5's Document Service validates `maxLength` on update). This is a stored change the pilot approves here, applied by 17.2-03 in the same change as `closedByParts`. Widening a bound leaves every stored round valid. **Recall's API bound of 500 does not change:** `RecallAcceptanceRoundRequest.reason` and recall's own parser (`parseAcceptanceRecall` through `parseReasonText`, `REVERT_REASON_MAX_LENGTH` 500) keep it, never the content type.

**The contest parts vocabulary** `CONTEST_PARTS`: `requestor`, `risk-owner`, `executive-approver` and `security-analyst`. A requesting analyst acts in `requestor` (19.1 D-08).

**Expected link tables** (17.2-03's PRAGMA check on a fresh boot confirms them): `csrm_contest_points_assessment_lnk`, `csrm_contest_points_round_lnk`, `csrm_contest_points_raised_by_lnk`, `csrm_contest_points_risk_lnk`, `csrm_contest_points_control_implementation_lnk` (46 characters, under Strapi's 55), `csrm_contest_points_follows_up_lnk`, `csrm_contest_entries_point_lnk` and `csrm_contest_entries_author_lnk`.

**Reversibility: one-way.** Two tables and a round vocabulary value hold the record of who challenged what and how it was answered; undoing them would lose it.

## Targets and Snapshots

**Target kinds** (D-04; G-15): exactly G-15's list, `assessment-field`, `risk` (a whole risk), `risk-field` (one field of a risk) and `control-implementation`. Not targets: the request summary, the questionnaire, notes, responses, decisions or another point.

**The field vocabulary** is derived from the one participant projection allowlist (Phase 17 D-25 as 17.1 D-47 widens it, with the recommendation, the owner and the approver), so a field the raiser cannot read can never be targeted. Labels are the served labels (17.2-RESEARCH §1).

Assessment fields (`targetKind` `assessment-field`):

| `targetField` | Served label | Covers |
| --- | --- | --- |
| `summary` | Summary | `summary` |
| `overallRating` | Overall rating | `overallRating`, `overallRiskRationale` (one target with its rationale) |
| `overallControlEffectiveness` | Overall control effectiveness | `overallControlEffectiveness` |
| `recommendationsSummary` | Recommendations | `recommendationsSummary` |
| `nextReviewDate` | Next review date | `nextReviewDate` |

Risk fields (`targetKind` `risk-field`, with `risk` set):

| `targetField` | Served label | Covers |
| --- | --- | --- |
| `issueStatement` | Issue statement | `issueStatement` |
| `riskStatement` | Risk statement | `riskStatement` |
| `riskCause` | Risk cause | `riskCause` |
| `potentialImpact` | Potential impact | `potentialImpact` |
| `informationSystemImpacted` | Information system | `informationSystemImpacted` (by name) |
| `informationAssetImpacted` | Information asset | `informationAssetImpacted` (by name) |
| `inherentRating` | Inherent rating | `inherentLikelihood`, `highestInherentConsequence`, `inherentRating`, `inherentRatingRationale` |
| `residualRating` | Residual rating | `residualLikelihood`, `highestResidualConsequence`, `residualRating`, `residualRatingRationale` |
| `riskOwner` | Risk owner | `riskOwner` (person) |
| `executiveApprover` | Executive approver | `executiveApprover` (person); offered only when the risk has one |
| `treatmentAction` | Treatment action | `treatmentAction` (the Security Analyst's recommendation) |
| `treatmentPlan` | Treatment plan | `treatmentPlan` |
| `treatmentOwner` | Treatment owner | `treatmentOwner` (person) |
| `treatmentResolveDate` | Treatment resolve date | `treatmentResolveDate` |
| `targetDate` | Target date | `targetDate` |

`Residual rating` is the served label (Orchestrator Confirmation): the web renders it where 17.2-UI-SPEC §3.1 says "Residual risk rating".

**The whole risk** (`targetKind` `risk`, `targetField` null) covers every risk-field target above and the risk's control implementations. **A control implementation** (`targetKind` `control-implementation`, with `risk` and `controlImplementation` set) covers what the participant projection discloses of it (`projectControlImplementationSummary`): the control by number and name, `controlOwner` (person), `controlStatus`, `effectivenessRating`, `evidence`, `implementationDueDate`, `implementedDate` and `reviewDate`.

**Named exclusions.**

- **`treatmentStatus`** is read by participants but is not a target (Orchestrator Confirmation): before release it is not a decision input, and only release and close writes it (17.1 D-43).
- **The assessment's record facts** (its number, status, assessment date, generated date, approval date, who reviewed and released it, `aiAssisted`, the stage, the parts and the request summary) are read by participants but are not targets: no analyst edit writes them (they are outside 17.1's review scope, `REVIEW_SCOPE_V1.assessment`), so nothing an answer could change, and G-15's list names assessment content only.
- **Everything outside the allowlist** (`comments`, `escalationDetails`, `riskCategory` and the rest) can never be targeted, because a participant never reads it.

**The allowlist check of 2026-11-16** (17.2-01 Task 1, against the executed code). `projectParticipantRisk` (`apps/backend/src/api/csrm-assessment/services/assessment-scope.ts`, with `PARTICIPANT_RISK_FACTS`) and 17.1's decision scope `DECISION_SCOPE_V1` (`apps/backend/src/csrm/decision-fingerprint.ts`, which a unit test ties to the projections) name, for a risk, exactly the covered fields above plus `treatmentStatus` (excluded) and the identifiers `documentId` and `riskNumber`; for a control implementation, exactly the eight covered fields. The executed allowlist names no field this vocabulary omits, so no target is added. One vocabulary module holds the tables and the exclusions, and a unit test asserts that the union of `covers` and the exclusions equals the participant allowlist exactly, so a projection change forces a deliberate vocabulary change.

**Refusals at raise**, after the body parses: an unknown kind or field, a `targetField` on a `risk` or `control-implementation` target, or a missing one on a field target is 400; `executiveApprover` on a risk without one is 400; a withdrawn risk, a risk masked as being prepared (Phase 17 D-26; refused defensively), a record of another assessment, a control implementation of another risk, or an unknown id is 404. The target is validated by loading the raiser's projection through the participant projector: the target must appear in it.

**The snapshot** (D-04, D-14; 17.2-RESEARCH §2). `targetSnapshot` is cut from the raiser's participant projection output, never from rows, so it never holds more than the projection disclosed. Envelope v1, read by a closed parser that fails safe as 06.8's envelopes do:

```text
{
  schemaVersion: 1,
  fieldSetVersion: 1,
  target: { kind, field, label, assessmentId, riskId, riskNumber,
            controlImplementationId, controlNumber, controlName },
  fields: [ { key, value } ],
  controlImplementations?: [ { id, controlNumber, controlName, fields: [ { key, value } ] } ]
}
```

- **Values:** text exactly as projected; dates as `YYYY-MM-DD`; ratings and enumerations as stored strings; people, systems and assets as `{ documentId, label }` (Phase 16's history convention). Values are stored whole: truncation would falsify the record. `target.label` is stored, because the snapshot keeps the labels as shown; field labels come from the vocabulary at read time.
- **Field sets.** `fieldSetVersion` names the participant field set the snapshot was cut from. `FIELD_SETS` maps each field-set version to its assessment, risk and control-implementation keys, and `FINGERPRINT_TO_FIELD_SET` maps 17.1's decision `fingerprintVersion` to a field set (v1 → v1), so one comparison reads both kinds of snapshot. The fingerprint version is never reused as the snapshot version, because it can change for a canonical-form reason with no field change. A unit test ties the current field set to the decision allowlist and to the vocabulary.
- **Omission:** a field present in a snapshot's field set but absent from the current one is omitted for participants, so a narrowed projection never re-discloses it (17.2-RESEARCH A3).

**A removed control implementation** (D-10; 17.2-RESEARCH §3). `deleteControlImplementation` hard-deletes through the Document Service inside the assessment mutation, and the link table's foreign key (`onDelete: 'CASCADE'`, enforced by SQLite's `foreign_keys = on` and natively by PostgreSQL) nulls the point's `controlImplementation`. The point, its entries and its `targetSnapshot` stay. Nothing else in CSRM hard-deletes a target: risks are withdrawn, never deleted.

**"No longer part of this assessment"** is derived at read time, never stored: a `control-implementation` point whose control-implementation link is null, or a point on a withdrawn risk. The snapshot carries the ids, so the panel, the history's links and the target filter still name the removed target. Points on removed targets show in the points panel and the history only, never as a marker, because no element is left to mark. A reinstated risk shows its points' live target again.

**The narrow exception** (D-10; Orchestrator Confirmation). A point on a risk that is later withdrawn, or on a control implementation that is later removed, stays visible to every participant and analyst who reads the assessment, with its snapshot and "No longer part of this assessment", and never with the withdrawal's reason, actor or time. Participants have already read what they contested, and hiding their own challenge would erase the record. Decisions and voids on a withdrawn risk stay hidden from participants (17.1 D-39). This narrows Phase 16 D-08 and 17.1 D-39 only for the point and its snapshot, never for the withdrawn risk's record.

## Statuses, the Thread and Undo

**Statuses** (D-05):

- `open` when raised; `answered` after an answer;
- `resolved`, set by the raiser, only from `answered`;
- `withdrawn`, set by the raiser, from `open` or `answered`;
- an `undo` entry restores the status that held before the entry it undoes.

There is no reopen. A raiser who disagrees with an answer replies and, in an open round, raises a follow-up point (`followsUp`).

**One derivation.** `status` is the cached result of one pure fold over the point's entries, written in the same transaction as each entry; tests prove the cache equals the fold (17.1 D-33's posture). Gates, readiness and lists read the cached fact. No status value is stored anywhere else: the assessment and the request gain nothing.

**The thread** is append-only. No entry is edited or deleted, by anyone. Each act on a point is one entry, numbered by `sequence`.

**Compare-and-set.** A raise and a send back carry the round number the caller saw (409 `ACCEPTANCE_ROUND_CHANGED` when it is not the open round). Every act on a point carries `expectedSequence`, the last entry sequence the caller saw (`0` for a point with no entries); any other value is 409 `CONTEST_POINT_CHANGED`. A refusal writes nothing, and the web keeps the prepared text (brief §32).

**Undo** (D-09; 17.2-RESEARCH §5). `CONTEST_UNDO_WINDOW_MS = 120_000`, compared on the server clock inside the transaction. An undo is accepted only when, all under the lock:

- the caller is the author of the point's last entry;
- that entry is `resolved` or `withdrawn` (an `undo` is never itself undoable, and an undo always undoes `sequence - 1`, so it names no entry);
- `expectedSequence` equals that entry's sequence;
- it is inside the window;
- the assessment is unreleased.

Otherwise the refusal is 409 `UNDO_NOT_AVAILABLE`. Two minutes covers X-14's five-second toast, which pauses while hovered or focused, and still corrects a slip rather than reopening a point; past it, the raiser replies or raises a follow-up point.

**The raise's Undo** (D-06) is the `withdraw` operation with `viaUndo: true`, accepted only with `expectedSequence: 0`, from the raiser, inside the window after `raisedAt` and before release; otherwise 409 `UNDO_NOT_AVAILABLE`. It writes a `withdrawn` entry with `viaUndo: true`.

**After release** every point and entry is frozen: any act is 409 `ASSESSMENT_NOT_MUTABLE` for a caller who takes part (decision 9), after the participation refusals below.

## Raising, Replies, Answers, Resolving and Withdrawing

**One refusal order: participation before mutability** (17.2-PLAN-CHECK ruling 17; 17.1's ruling 53; D-06, D-19). Every contest act refuses in one order:

1. the service identity's 403, from the policy (`SERVICE_IDENTITY_REFUSED_OPERATIONS`, or `HUMAN_ANALYST_ONLY_OPERATIONS` for the answer), and a caller without the grant's 403;
2. a caller who may not read the assessment now: 404;
3. the act's participation refusal: 403 `NOT_A_PARTICIPANT` for a human Security Analyst who takes no part in a raise, resolve, withdraw, undo or send back, and for a reply by a reader who is neither a participant nor a human Security Analyst; then a send back's 403 `SEND_BACK_NOT_PERMITTED` and a closing act's 403 `CONTEST_POINT_NOT_RAISER`; for an answer, the 403 for a caller who is not a human Security Analyst, then 403 `OWN_REQUEST`;
4. only then, under the assessment lock, 409 `ASSESSMENT_NOT_MUTABLE` and the act's state checks.

So `raiseDecision` and `replyDecision` refuse as `closingActDecision`, `undoDecision` and `sendBackDecision` do, and as 17.1's decisions do. A Security Analyst who takes no part gets 403 `NOT_A_PARTICIPANT` on a raise at every stage, after release included, so D-06's sentence holds unconditionally; only someone who may already read the released assessment learns that it is read-only, so nothing is disclosed. A malformed body is 400 and depends on no record, so it discloses nothing. 17.2-02's decision functions fix each act's full order, and the writes and the reads (`viewerContestActs`, the answer permission) call the same functions.

**Raise** (D-06; COLLAB-04 criterion 1).

- **Who:** a current participant (Phase 17 D-22 with 17.1 D-18), in any part, on anything they can read, not only their own risks. The Requestor who owns no risk may raise. An analyst who is a participant raises as a participant (Phase 17 D-37), on the analyst page as on the participant page (ruling 16).
- **When:** only while an acceptance round is open (409 `ACCEPTANCE_ROUND_NOT_OPEN`), on the round the caller saw (409 `ACCEPTANCE_ROUND_CHANGED`).
- **State checks**, in this order after mutability: the round, then the target ("Targets and Snapshots": 400 or 404), then `followsUpPointNumber` (an unknown point of the assessment is 404), then the caps (409 `CONTEST_POINT_LIMIT` with `details.limit` `per-person` or `per-round`).
- **Effect,** in one transaction under the lock: the point with its number, snapshot and status `open`; the assigned analyst's `contest-point-raised`. The web applies it at once with an Undo toast.

**Reply** (D-07; Phase 13 X-16).

- **Who:** participants, and human Security Analysts who may read the assessment. A requesting analyst replies in the `requestor` part.
- **When:** while the point is `open` or `answered` and the assessment is unreleased, whether or not a round is open (17.1 D-24). A resolved or withdrawn point's thread is read-only (409 `CONTEST_POINT_CLOSED`).
- **Form:** plain text of 1 to 5,000 characters after trim (Phase 13 D-21's bound), never rendered as HTML or Markdown; at most 100 replies per point (409 `CONTEST_POINT_LIMIT`, `details.limit` `replies`).
- **Effect:** the entry and its `contest-point-replied` notifications; the status does not change.

**Answer** (D-08; ASSESS-26 criterion 2).

- **Who:** any human Security Analyst who may act on the assessment as an analyst, as for Phase 17 D-38's response decisions (decision 10). Never the request's requestor (403 `OWN_REQUEST`; G-1) and never a named risk owner or executive approver of the assessment (409 `ACTOR_IS_RISK_OWNER` or `ACTOR_IS_EXECUTIVE_APPROVER`, after mutability, as in 17.1's order; G-11). Participants hold no grant (403). Each answer records who gave it; the assigned analyst stays accountable through resubmission.
- **`changed`**, saying what changed, needs no acceptance round open (409 `ACCEPTANCE_ROUND_OPEN`), because content is locked while one is (17.1 D-23).
- **`kept`**, with a reason, may be given at any time before release (17.1 D-24).
- **Text:** required for both, 1 to 2,000 characters after trim.
- **Answering again:** an `open` or `answered` point may be answered again; the later answer supersedes, both stay in the thread, and the raiser is told each time. A resolved or withdrawn point is 409 `CONTEST_POINT_CLOSED`.
- **Not a content edit:** an answer never withdraws "Mark reviewed" (Phase 16 D-23; 17.1 D-07). It passes only the editable guard's actor rules, not its round lock.
- **No change check:** Strapi does not check that a `changed` target differs, because the change may be elsewhere. The answer form shows the target's comparison and says when the target itself is unchanged.
- Answers are never capped, so a full thread can never block resubmission (17.2-RESEARCH Pitfall 2).

**Resolve and withdraw** (D-09; success criterion 5).

- **Who:** only the raiser. Another participant gets 403 `CONTEST_POINT_NOT_RAISER`; a Security Analyst who takes no part gets 403 `NOT_A_PARTICIPANT`.
- **When:** resolve only from `answered` (409 `CONTEST_POINT_NOT_ANSWERED` from `open`); withdraw from `open` or `answered`; either at any time before release, round open or not; 409 `CONTEST_POINT_CLOSED` on a resolved or withdrawn point. Neither is capped.
- **Effect:** the entry and the cached status; the web applies each at once with an Undo toast.

**Undo** follows "Statuses, the Thread and Undo", with the same participation refusals as resolve and withdraw.

**A raiser who stops being a participant** (G-12) cannot act: they no longer read the assessment, so every act is 404. Their points stay: an open one still needs an answer, an answered one stays answered, and both still count wherever points count.

## Sending Back and Readiness

**Who sends back** (D-11; ASSESS-26 criterion 1; success criteria 1 and 5): a current risk owner or executive approver of the assessment, while its acceptance round is open. The Requestor qualifies only by owning or approving a risk. A Requestor who does neither gets 403 `SEND_BACK_NOT_PERMITTED`; a Security Analyst who takes no part gets 403 `NOT_A_PARTICIPANT`; the service identity gets 403; anyone else gets 404. An analyst named risk owner or executive approver is a participant (D-19 does not exclude them) and sends back as one, on the analyst page too (rulings 16 and 19).

**The grounds:** at least one `open` point the sender raised in that round (409 `SEND_BACK_NEEDS_OPEN_POINT`), so every send back carries a challenge that must be answered before resubmission. A sender whose points were all answered `kept` raises a follow-up point, so the disagreement gets its own recorded answer.

**State checks**, after the participation refusals and in this order under the lock: 409 `ASSESSMENT_NOT_MUTABLE`, then 409 `ACCEPTANCE_ROUND_NOT_OPEN`, then the path's `roundNumber` the open round (409 `ACCEPTANCE_ROUND_CHANGED`), then the grounds. 17.2-02's `sendBackDecision` fixes the full order.

**The confirmation** (G-4) lists the sender's open points, says that recorded decisions stand only while their risks stay unchanged (17.1 D-38), and says that the analyst answers every point, reviews again and resubmits. It takes an optional message (`{ message?: string | null }`, at most 2,000 characters after trim) and sends the round number the sender saw in the path.

**The effect, in one transaction** under the assessment's serialisation and row lock, on the closing path shared with recall:

- **One shared closing path** (17.1 D-25; the assumption-delta decision `promote`). `closeAcceptanceRoundAndReopen` takes the outcome as a parameter and is the only writer of an early close; recall (`recalled`) and send back (`returned`) are its two callers. It does not exist today: 17.2-05 extracts it from 17.1's `recallAcceptanceRound` (`apps/backend/src/api/csrm-assessment/services/acceptance-rounds.ts`) and moves recall onto it, unchanged in behaviour. Release and close's `completed` close stays outside it (17.2-PLAN-CHECK F-W1). A static test proves no other code path writes a round's `outcome` as `recalled` or `returned`.
- **The round** closes `returned`, with `closedBy` (the sender), `closedByParts`, `closedAt` and the message in `outcomeReason` (null when none).
- **The assessment reopens** for the Security Analyst: closing the round is what reopens editing, so there is no separate write. No decision row is written: decisions stand while their risks stay unchanged, and the review stops being current by 17.1's own currency rule, because a review counts only after the latest acceptance round's close (17.1 D-09).
- **Notifications:** the reversal read of every participant's unread `acceptance-requested`, `decision-voided` and `executive-approval-requested` on the assessment, the same read recall now runs; then `assessment-returned` ("Notifications").

**Stage, lifecycle, holder and queues** (D-13; no stored value or stage is added). After a return the stage is `with-security-analyst`, and the round summary carries the returned facts. The stepper follows 17.1 D-49: the review step reopens because the review is no longer current. The holder is `analyst` after a return and whenever only points block release; the queue bucket after a return is `requires-attention`, its SQL and its oracle changed together (Phase 7 D-21 and D-30). The next actions name the points: the analyst reads "Answer {n} contest points" before "Mark the assessment reviewed" and the submit step, or "Answer {n} contest points, then release and close" when only points block release, and participants read who sent the assessment back and that the analyst is reworking it. Labels go through the one status mapping: a `contestPoint` family (`Open` warning, `Answered` info, `Resolved` and `Withdrawn` neutral, which never collides with a withdrawn risk) and the round outcome `Returned` (warning).

**Readiness** (D-12; 17.1 D-19 and D-41). One predicate, "no contest point of the assessment is open", serves both readiness projections. An answered point that was not resolved never blocks. Points of a recalled or returned round count like any other.

- **Submission readiness** gains the assessment-scope key `contestPointsAnswered` (label `Every contest point answered`), placed before `reviewCurrent`. "Mark reviewed" reads the same projection without its last two items (17.1 D-05), so it waits too, and the rework order is: answer, mark reviewed (with peer approval where needed), submit. A refusal is 409 `SUBMISSION_NOT_READY` (or `REVIEW_NOT_READY`) with the key in `details.outstanding`; the key joins `AcceptanceReadinessOutstandingItem`'s enumeration.
- **Release-and-close readiness** gains the assessment-scope key `noContestPointOpen` (label `No contest point open`).
- **Both items** carry `contestPoints: [{ number, targetLabel }]` when outstanding, each with its destination.
- **Release and close's in-transaction re-check** and `RELEASE_NOT_READY.details.contestPoints: [{ number }]` belong to record 3's refusal order (`docs/contract-gaps/phase-17.1-release-and-close.md`, "Release and Close", step 7, after step 6's `DECISION_CHANGED`), so they are written in this phase's amendment to record 3 (17.2-PLAN-CHECK F-W3).

## Comparisons and History

**One comparison** (D-14; ASSESS-26 criterion 3; success criterion 3). One server-built, pure comparison module compares a stored snapshot (a contest point's `targetSnapshot`, or a 17.1 decision snapshot normalised through `FINGERPRINT_TO_FIELD_SET`) with the participant-visible content now. It returns, per field, `unchanged`, `changed` (before and after) or `not-recorded` (in the current field set but absent from the snapshot's version), and per control implementation, matched by id, `added`, `removed` or `changed` with its fields. People are compared by `documentId` and shown with the label the snapshot recorded against today's; a decision snapshot holds ids only, so its labels are resolved by one batched lookup at read time. The web formats the typed values but never diffs. When the target is no longer part of the assessment, only the snapshot is served, with D-10's line.

- **A contest point's comparison** rides the point read: its target snapshot against the target now.
- **A voided decision's comparison** rides 17.1's rounds-and-decisions read (`listAcceptanceRounds`): each void row, and each standing act whose risk changed since it was recorded, gains its comparison of the act's stored decision snapshot with the risk now, from the one projector, so there is no second read and no second authorisation surface. Participants never get a row or comparison on a withdrawn risk (17.1 D-39).
- **The decider's view in round n+1** marks each of their risks "stands", with their round-n acts still revisable (17.1 D-35; each such act carries `standsFromRound`), or "decide again", with the comparison. The re-decision form pre-fills from the recommendation (17.1 D-34) and offers "Start from your round {n} decision".
- **The analyst's between-rounds marker** "will stand or be voided" (17.1 D-40) opens the same comparison.

**The history read** (D-15; ASSESS-26 criterion 4; success criterion 4). `GET /api/v1/risk_assessments/{assessmentId}/history` is one read of structured events in a closed kind vocabulary. The server resolves people and labels, and the web words each kind (17.2-UI-SPEC §9). Each event carries who, their part and when. 17.2-08 fixes the kind strings in one closed union:

- response rounds (Phase 17): opened, a response submitted, closed;
- acceptance rounds: opened by submission (with the analyst's message), recalled (with the reason), returned (with the sender's message) or completed by release and close;
- decisions (17.1 D-32): decided, proposed, approved, revised and voided;
- contest points: raised, replied, answered, resolved, withdrawn and undone;
- for analysts only: the review log's events (17.1) and, for each rework period, the risks changed, linked to their Phase 16 history.

**Windows, not round keys** (17.2-RESEARCH §4). The rounds of both kinds, sorted by `openedAt`, partition time, because at most one round is open per assessment. Window `i` runs from round `i`'s opening to the next round's opening, or to now, so answers given between rounds read as the end of their round's story. Participants see one group per window; analysts see each window split at its close into the round and `Between rounds {n} and {n+1}`.

**Query** (closed; any other key or value is 400): `rounds` `recent` (the default, the two newest windows) or `all`; `show` `everything` (the default), `contest-points` or `decisions-and-rounds`. The response carries `earlierWindowCount`. One response holds at most 5,000 events: it adds whole windows newest first until the next would pass the cap, always returns at least one window, never splits a window, and reports what remains in `earlierWindowCount`. Bodies come back whole, because the page prints whole.

**Readers.** Participants (Phase 17's predicate, from the gate on and through the released record, G-12) and human Security Analysts who may read the assessment. The service identity gets 403 and anyone else 404. Participants never get 17.1's review log, analyst-only facts, events on withdrawn risks (D-10's points excepted) or Phase 16's risk history. After release the history stays readable and read-only. The released export and the A4 report gain nothing (deferred). The per-actor filtering is part of the projector and tested per actor.

## What Participants and Analysts Read

**The participant projection** (D-16; Phase 17 D-25 and D-28; 17.1 D-47, D-48 and D-50), on the participant detail and the participant risk reads, gains:

- per-target contest counts by status, for each target and as a per-risk roll-up, excluding points whose target left the assessment (the markers beside content; X-48);
- the latest closed acceptance round's outcome facts: returned (by whom, in which part, when, and the message) or recalled (the reason);
- the viewer's contest acts, `viewerContestActs`: `{ raise: { allowed, reason? }, sendBack: { allowed, reason?, ownOpenPointCount } }`, each with its reason when not open, from the same `raiseDecision` and `sendBackDecision` the writes use;
- the served target vocabulary (keys, labels and covered fields) the raise form offers.

**The points list and read** serve each point's number, status, round, raiser (display name and parts), target (kind, field, label and ids), whether it is no longer part of the assessment (derived), reason, `followsUp`, snapshot comparison and thread, each entry with its author's display name, parts, kind, body, outcome, `viaUndo` and time, to the readers the history has. Participants see every point of the assessment, not only their own (the `mine` filter narrows). D-10's exception applies: a point on a withdrawn risk or a removed control implementation stays visible with its snapshot, and never with the withdrawal's reason, actor or time.

**The analyst detail** (`AnalystAssessmentDetail`) gains per-target open counts (`contestPoints`), the readiness items above, and the viewer's answer permission `viewerContestAnswer` (`{ allowed, reason? }`, with `OWN_REQUEST`, `ACTOR_IS_RISK_OWNER` or `ACTOR_IS_EXECUTIVE_APPROVER` as the reason). Then **the analyst's reads** (17.2-PLAN-CHECK rulings 15, 16 and 21; D-16, D-19; 17.1's ruling 35; X-10):

- **`viewerContestActs` on `AnalystAssessmentDetail`** (ruling 16), in the participant projection's shape: null for an analyst who takes no part. Otherwise it comes from `raiseDecision` and `sendBackDecision` over the viewer's participation facts (the parts, own risks and approved risks the detail's `viewerParticipation` already reads), so an analyst named risk owner or executive approver raises and sends back on the analyst page as any participant does: D-19 does not exclude them, and ruling 35 already gives them the participant's decision acts there. Strapi decides either way, so navigation is still not security.
- **`filters[assigned]=me` on `GET /v1/risk_assessments`** (ruling 15), closed to `me`: any other value, a repeated parameter or an operator object answers 400, as `filters[peer]` does. It reads the assessments whose request's assigned analyst is the viewer, the resolved IdamBox User, never a query value. It composes with `filters[contestPoints]=open` (the list's new closed filter, D-16), so the analyst Home's `Assessments with open contest points` equals the total of `/app/review/assessments?assigned=me&contestPoints=open` (X-10). It only narrows a list the analyst may already read, so least privilege holds, and a Requestor is refused the list as today (403). Each list item gains its open point count.
- **The list's export, `GET /v1/risk_assessments/export`** (ruling 21), gains `filters[assigned]` (closed to `me`) and `filters[contestPoints]` (closed to `open`) beside its `filters[peer]`. Today it accepts `filters[peer]` alone, so these are two parameters the export does not accept today, named here for G-6. Each is enforced in Strapi exactly as on the list: the same parser and predicate, the viewer from the resolved IdamBox User, and 400 for any other value, a repeated parameter or an operator object. An export started from a filtered list carries the same filters and holds exactly the list's rows, and its `About this export` sheet names them in the list's approved chip words, `Assigned to: Me` and `Contest points: Open`. A Requestor is refused the export as today (403).

**My risk assessments** (D-16): each item gains `openContestPointCount` (the assessment's open points) and `viewerAnsweredPointCount` (the viewer's own points answered and not yet resolved or withdrawn), and ruling 7's three optional fields, which the amendment to `phase-17-participant-read.md` fixes. Answered points never enter Home's "Needs your action", because resolving is optional.

**Never read by participants:** Phase 16's risk history, 17.1's review log, the between-rounds "will stand or be voided" flag and voids at withdrawal stay analyst-only (Phase 17 D-26; 17.1 D-39).

## Notifications

Four kinds through Phase 19.1's service (D-17, D-18; NOTIFY-04; G-18; 19.1 D-05, D-06, D-11 and D-12): a registry row, an enum value and a web parser value each, with no content-type change. Each event writes one notification per recipient, in the event's transaction, never to the actor, the service identity or an inactive user. Facts hold ids and numbers only.

| Kind | Event | Recipients and part | Facts | Destination |
| --- | --- | --- | --- | --- |
| `contest-point-raised` | A participant raises a point | The assigned analyst, `security-analyst` (none while unassigned) | `{ pointNumber, roundNumber }` | The analyst page, `#point-{k}` |
| `contest-point-answered` | An analyst answers a point, every time | The raiser, in their part | `{ pointNumber, entrySequence, answerOutcome }` | The raiser's page, `#point-{k}` |
| `contest-point-replied` | A reply is posted | The raiser (their part), the assigned analyst and every other analyst who answered the point (`security-analyst`), never the author | `{ pointNumber, entrySequence }` | `#point-{k}` on the part's page |
| `assessment-returned` | An owner or approver sends the assessment back | The assigned analyst (`security-analyst`) and every participant other than the sender, in their part | `{ roundNumber }` | `#review-and-submit` on the analyst page; `#acceptance-round` on the participant page |

`contest-point-replied` extends G-18's list under decision 18's rule (Orchestrator Confirmation; NOTIFY-04 records it): an analyst's clarifying question waits on the raiser, and a raiser's rebuttal waits on the analyst.

**Readability** is the assessment's read when the list and the count are read: Phase 17 D-22 for the participant parts and the analyst read for `security-analyst`, so a former participant's notifications leave the list at once.

**Read by acting:** an answer reads the answerer's `contest-point-raised` and `contest-point-replied` for that point, and an analyst's reply reads their own `contest-point-replied` for it; the raiser's reply, resolution or withdrawal reads their `contest-point-answered` and `contest-point-replied` for it; the next submission reads every unread `assessment-returned` on the assessment (the assigned analyst's acting read and the participants' reversal read in one call).

**Read by reversal:** a withdrawal, the raise's Undo included, reads `contest-point-raised` for that point for every `security-analyst` recipient, not only today's assignee; a send back reads every participant's unread `acceptance-requested`, `decision-voided` and `executive-approval-requested` of the assessment, on the path recall shares; round n+1's opening reads the participants' `assessment-returned` for round n.

**Point-scoped reads** follow 19.1-03's `readNoteNotificationsThrough` pattern: select the reader's unread rows of those kinds whose subject is the assessment, parse `facts` in code, and read the ids whose `pointNumber` matches. A row whose facts fail to parse stays unread, because it cannot be matched to a point.

The amendment to `phase-19.1-notifications.md` records the kinds in that record's form.

## Operations, Functions, Reasons and Bounds

**Operations** (D-02). The point operations are constants `CSRM_CONTEST_OPERATIONS` in `apps/backend/src/api/csrm-contest-point/operations.ts`, served from a new `routes/contest-points.ts`, each route naming `strategies: ["idambox-keycloak"]`; send back and the history join `CSRM_ACCEPTANCE_OPERATIONS` in `apps/backend/src/api/csrm-assessment/operations.ts`, served from `routes/csrm-assessment.ts`. All under `/api/v1` on the shared `idambox-keycloak` bearer, every body parsed closed (400 on anything else). operationIds take the specification's existing `<tag>/<verb>-…` form, under the tag `contest-points` for the point operations and `assessment-workflow` (recall's) for send back and the history:

| Operation | Method and path | operationId | Body or query | Success |
| --- | --- | --- | --- | --- |
| `raise` | `POST /risk_assessments/{assessmentId}/contest_points` | `contest-points/raise-contest-point` | `{ roundNumber, target: { kind, field?, riskId?, controlImplementationId? }, reason, followsUpPointNumber? }` | 201, the point |
| `list` | `GET /risk_assessments/{assessmentId}/contest_points` | `contest-points/list-contest-points` | `status` (`open`, `answered`, `closed`, `all`), `round`, `riskId`, `target`, `mine`, `page`, `pageSize` | 200, a page |
| `findOne` | `GET /risk_assessments/{assessmentId}/contest_points/{pointNumber}` | `contest-points/get-contest-point` | `entriesBefore`, `entriesPageSize` | 200, the point and a page of its thread |
| `reply` | `POST /risk_assessments/{assessmentId}/contest_points/{pointNumber}/replies` | `contest-points/reply-to-contest-point` | `{ body, expectedSequence }` | 201, the entry |
| `answer` | `POST /risk_assessments/{assessmentId}/contest_points/{pointNumber}/answers` | `contest-points/answer-contest-point` | `{ outcome, body, expectedSequence }` | 201, the entry |
| `resolve` | `POST /risk_assessments/{assessmentId}/contest_points/{pointNumber}/resolve` | `contest-points/resolve-contest-point` | `{ expectedSequence }` | 200, the point |
| `withdraw` | `POST /risk_assessments/{assessmentId}/contest_points/{pointNumber}/withdraw` | `contest-points/withdraw-contest-point` | `{ expectedSequence, viaUndo? }` | 200, the point |
| `undo` | `POST /risk_assessments/{assessmentId}/contest_points/{pointNumber}/undo` | `contest-points/undo-contest-point-act` | `{ expectedSequence }` | 200, the point |
| `returnAcceptanceRound` | `POST /risk_assessments/{assessmentId}/acceptance_rounds/{roundNumber}/return` | `assessment-workflow/return-acceptance-round` | `{ message?: string \| null }` | 200, the round |
| `getAssessmentHistory` | `GET /risk_assessments/{assessmentId}/history` | `assessment-workflow/get-risk-assessment-history` | `rounds` (`recent`, `all`), `show` (`everything`, `contest-points`, `decisions-and-rounds`) | 200, the windows |

The reads that change shape (D-02 item 8) keep their operations: submission and release-and-close readiness, the participant projection, the analyst detail, 17.1's rounds-and-decisions read, the lifecycle, the holder, the queue, "My risk assessments" and the analyst assessment list with its export.

**Functions** (D-20), API-only, in both catalogue copies (`docs/references/idambox-csrm-role-function-api-catalogue.json` and `apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json`, byte-identical), never granted to `role.security_analyst_agent`:

| Function | FunctionApis | Granted to | `HUMAN_ANALYST_ONLY_OPERATIONS` |
| --- | --- | --- | --- |
| `function.contest_points.read_api` | `.api.01` list, `.api.02` read one, `.api.03` reply, `.api.04` history | `role.security_analyst`, `role.requestor` | no |
| `function.contest_points.raise_api` | `.api.01` raise, `.api.02` resolve, `.api.03` withdraw, `.api.04` undo, `.api.05` send back | `role.requestor` | no |
| `function.contest_points.answer_api` | `.api.01` answer | `role.security_analyst` | yes, and in the matrix mirror |

Every literal of the first two Functions joins `SERVICE_IDENTITY_REFUSED_OPERATIONS` (19.1 D-36's human-only birthright set), because the service identity's Requestor birthright alone would admit it (G-3: automation needs no first-line challenge text). One catalogue design note, `designNotes[17]` beginning `Phase 17.2 `, names the three Functions and states that the two types have no core route. `docs/references/served-operations.json` is regenerated, and the inventory and the matrix prove the absence of core routes. No new IdamBox Role.

**The policy's refusal sentences** (new copy for the pilot's approval at this checkpoint, as 17.1's were). Without a branch of its own, a new literal falls through to `CSRM exports are refused to automation identities.` or `CSRM questionnaire governance requires a human Security Analyst.` 17.2-04 adds the branches:

- `serviceIdentityDenialMessage`, the eight point and send-back literals of the first two Functions: `CSRM contest points are refused to automation identities.`;
- `serviceIdentityDenialMessage`, the history: `CSRM assessment history is refused to automation identities.`;
- `humanAnalystDenialMessage`, the answer: `CSRM contest point answers require a human Security Analyst.`

**Separation of duties** (D-19; G-1, G-11; 17.1 D-56), each rule enforced in Strapi against the resolved IdamBox User:

| Person | Cannot |
| --- | --- |
| A Security Analyst acting as one | raise, resolve, withdraw, undo or send back (403 `NOT_A_PARTICIPANT`, unless also a participant) |
| The request's requestor, an analyst included | answer (403 `OWN_REQUEST`) |
| A named owner or approver holding the analyst role | answer (409 `ACTOR_IS_RISK_OWNER` or `ACTOR_IS_EXECUTIVE_APPROVER`) |
| A participant who did not raise the point | resolve, withdraw or undo it (403 `CONTEST_POINT_NOT_RAISER`) |
| The Requestor who owns and approves no risk | send back (403 `SEND_BACK_NOT_PERMITTED`) |
| Any participant | answer (403, no grant) |
| The service identity | any contest-point, send-back or history operation, reads included (403) |
| Anyone else | anything here (404) |

**Reasons** (D-02 item 10; 409 unless stated), appended to `apps/backend/src/csrm/conflict-reasons.ts`, the web's closed list and the `reason` enums and descriptions of `AssessmentWorkflowErrorResponse` and `QuestionnaireWorkflowErrorResponse` (17.2-03), with plan 10-06's proof:

- new: 403 `CONTEST_POINT_NOT_RAISER`, `CONTEST_POINT_CLOSED`, `CONTEST_POINT_NOT_ANSWERED`, `CONTEST_POINT_CHANGED`, `CONTEST_POINT_LIMIT` (with `details.limit` `per-person`, `per-round` or `replies`, in `ContestPointLimitErrorResponse`), 403 `SEND_BACK_NOT_PERMITTED`, `SEND_BACK_NEEDS_OPEN_POINT` and `UNDO_NOT_AVAILABLE`;
- reused: 17.1's `ACCEPTANCE_ROUND_OPEN`, `ACCEPTANCE_ROUND_NOT_OPEN`, `ACCEPTANCE_ROUND_CHANGED`, `ACTOR_IS_EXECUTIVE_APPROVER`, `SUBMISSION_NOT_READY`, `REVIEW_NOT_READY` and `RELEASE_NOT_READY` (its `details` gain `contestPoints: [{ number }]`, in the amendment to record 3); Phase 17's 403 `NOT_A_PARTICIPANT` and `ACTOR_IS_RISK_OWNER`; Phase 13's 403 `OWN_REQUEST`; Phase 16's `ASSESSMENT_NOT_MUTABLE` and `RISK_WITHDRAWN`.

`CONTEST_POINT_LIMIT` is one new closed reason with a closed detail; D-02 item 10's list is "for example", so adding it stays within D-02. The web's sentences are 17.2-UI-SPEC §12's family W.

**Bounds** (17.2-RESEARCH §6):

| Bound | Value | Refusal |
| --- | --- | --- |
| Reason and answer text | 1 to 2,000 characters after trim | 400 |
| Reply | 1 to 5,000 characters after trim | 400 |
| Send-back message | optional, at most 2,000 characters after trim, stored in the round's `outcomeReason` (widened to 2,000; ruling 13) | 400 |
| Recall reason | 1 to 500 characters after trim, unchanged (`RecallAcceptanceRoundRequest.reason`) | 400 |
| Points per person per round | 20 | 409 `CONTEST_POINT_LIMIT`, `per-person` |
| Points per round per assessment | 100 | 409 `CONTEST_POINT_LIMIT`, `per-round` |
| Replies per point | 100; answers and closing acts never capped | 409 `CONTEST_POINT_LIMIT`, `replies` |
| Points list page | 25 by default, at most 100 | 400 |
| Thread page | 20 by default, at most 50 | 400 |
| History | two windows by default, `all` on request, at most 5,000 events per read without splitting a window | 400 on an unknown value |
| Undo window | 120 seconds on the server clock (`CONTEST_UNDO_WINDOW_MS`) | 409 `UNDO_NOT_AVAILABLE` |
| Point `number` | `max + 1` per assessment under the lock, never reused | none |

**Reversibility: costly.** These are published operations, fields and reasons.

## Write Discipline

- **Points** are created only by raising. A point's `status` is the only attribute ever written after creation, and only as the cached result of the derivation, in the same transaction as the entry that changes it; the derivation is the single definition.
- **Entries** are appended only by their acts: reply, answer, resolve, withdraw (the raise's Undo included) and undo. No entry is ever updated.
- **A round closes `returned` only by a send back**, through the shared closing path; `closedByParts` is written only there, and `outcomeReason` only by recall and send back.
- **Every write** (a raise, an entry, a send back) runs in one transaction under the assessment's serialisation and row lock (17.1 D-21), so a raise and a release never interleave.
- **Nothing else is updated, and nothing is ever deleted.** No update or delete path exists for either type; a static test greps the source for writes to the two types other than `create` and the point's cached `status`. The only removal is the database's own cascade that nulls a removed control implementation's link.
- `number`, `sequence`, `raisedAt`, `postedAt`, `raiserParts`, `authorParts`, `targetSnapshot`, `status` and `closedByParts` are server-derived; clients cannot submit or override them.

## What This Extension Does Not Add

- **No edits, deletions or reopening** of points or entries.
- **No points outside acceptance rounds, by analysts acting as analysts, or private or draft points.**
- **No files on points**, and no per-person thread read state.
- **No targets in the request summary, the questionnaire, notes, decisions or responses.**
- **No AI use** (D-21): no AI path reads, raises, answers, resolves or summarises a contest point, and contest text never enters an AI context. AI is advisory (AGENTS.md) and answering is a second-line human act. Analyst-marked inclusion, as for notes, is deferred.
- **No email**, no stored status value on the assessment or the request, and no IdamBox Role.
- **No core route** for either type, no development seed of contest points, and no new persona, harness identity, realm or fixture-subject change (D-22): journeys create their own records.

## Audit Semantics and Limitation

`CsrmContestPoint` and `CsrmContestEntry` are the immutable record of the challenge dialogue: who contested what, when, in which part and round, on which content (the snapshot), and every reply, answer, resolution, withdrawal and undo with its author, parts and time. They are scoped to one assessment and follow its retention, readable through the points read and the history under the participant rule and the analyst read, never through an unscoped endpoint. The snapshot keeps what was contested after the content changes, a risk is withdrawn or a control implementation is hard-deleted; the cascade nulls only the removed control implementation's link, and the point, its entries and its snapshot stay. A returned round records who sent the assessment back, in which parts, when and why. The record does not hold field changes (Phase 16's risk history), decisions (17.1's `CsrmRiskDecision`) or assessment-level field history (deferred), and it is not a cross-aggregate audit trail.

## Migration

Additive: two new collections, one round attribute and one widened bound. Strapi's schema sync creates the tables, columns and link tables at boot, and `apps/backend/database/migrations/` stays empty (the 06.1, 06.8, 12, 13, 16, 17 and 17.1 precedent). No backfill: existing assessments have no points, and existing rounds keep their outcomes, with `closedByParts` null. Widening `outcomeReason` from 500 to 2,000 leaves every stored round valid. The proof boots a fresh test database. The operator's development database shows the new tables and column after the orchestrator's next Strapi start. The content-type freeze check then lists exactly the approved schema files, and `apps/backend/types/generated/contentTypes.d.ts` is regenerated and committed with 17.2-03's schema change only (form 10).

## Dated Amendments

Written on 2026-11-16 by plan 17.2-01 with this record, each appended to its own record as one `## Phase 17.2 amendment (DATE): {title}` section with its own `### Affected Workstreams` and its own approval line:

- **`phase-17-response-rounds.md`**, "Phase 17.2 amendment (2026-10-01): the returned outcome": the round's `returned` outcome, `closedByParts`, and the sender's message in `outcomeReason`, whose `maxLength` widens from 500 to 2,000 while recall's reason stays 1 to 500 (ruling 13).
- **`phase-17.1-acceptance-rounds-and-decisions.md`**, "Phase 17.2 amendment (2026-10-01): contest points, sending back and comparisons": the readiness predicate and the submission key, the send back on the closing path shared with recall and its reversal reads, and comparisons over stored decision snapshots; release and close's re-check is in the amendment to record 3.
- **`phase-17-participant-read.md`**, "Phase 17.2 amendment (2026-10-01): contest points and history": points, history and comparisons join the read; participants never read Phase 16's risk history; D-10's narrow exception; and ruling 7's optional `MyRiskAssessmentSummary` fields.
- **`phase-19.1-notifications.md`**, "Phase 17.2 amendment (2026-10-01): contest kinds": the four kinds, their parts, facts, destinations, and their acting, point-scoped and reversal reads.
- **`phase-17.1-release-and-close.md`**, "Phase 17.2 amendment (2026-11-15): contest points in release and close": step 7's readiness re-evaluation gains `noContestPointOpen`, and `RELEASE_NOT_READY` gains it in `details.outstanding` and `details.contestPoints: [{ number }]` (17.2-PLAN-CHECK F-W3).

The four amendments designed on 2026-10-01 keep that date in their headings; the fifth, to record 3, is dated 2026-11-15, the day it was designed.

## Affected Workstreams

`apps/backend` is shared by every workstream (`.planning/PROJECT.md`, "GSD Workstreams", "The shared backend"): `csrm` (`apps/csrm`), `lms` (`apps/lms`, in the tree since the merge `b80e3ee0`), `iam` (a platform workstream with no application: the midPoint identity engine and Strapi SCIM) and `demo` (a platform workstream; its showcase scenarios under `apps/csrm/e2e/showcase/`).

The three greps, each run on 2026-11-16 from the repository root at `a1723c6e` (the pilot's `PHASE_17_2_BASE` `cd9362e4` plus planning and record commits only, so its code equals the base's):

- **Grep A**, the shared files Phase 17.2 changes:
  - `grep -rlE "csrm-authorization|idambox-csrm-role-function-api-catalogue|served-operations|specification\.json|conflict-reasons|strapi-http-harness|notification-kinds|notification-service|contract-catalogue|lms-transport-identity|authorization-matrix|acceptance-rounds|request-lifecycle" .planning/workstreams/iam/` printed 33 files (exit status 0).
  - The same pattern over `.planning/workstreams/lms/` printed 125 files (exit status 0).
  - The same pattern over `.planning/workstreams/demo/` printed nothing (exit status 1).
- **Grep B**, Phase 17.2's own names: `grep -rlE "csrm-contest-point|csrm-contest-entry|CsrmContestPoint|CsrmContestEntry|contest_points|contest-point|closedByParts|PHASE17_2_CONTRACT_DELTA|phase17-2-contract-before|phase-17\.2-" .planning/workstreams/iam/` printed nothing (exit status 1), and the same pattern over `.planning/workstreams/lms/` and `.planning/workstreams/demo/` printed nothing (exit status 1 each).
- **The direct callers** over `apps/` outside `apps/csrm` and `apps/backend/src/api/csrm-*`: `git grep -lE "api/v1/risk_assessments/[^ ]*/(contest_points|history|acceptance_rounds/[^ ]*/return)" -- apps packages docker scripts ':!apps/csrm' ':!apps/backend/src/api/csrm-*'` printed nothing (exit status 1).

Against the planning-time results (2026-11-15, at `dd9b350b`, whose code equals `b80e3ee0`'s): iam's 33, demo's none, grep B's none and the direct callers' none are unchanged. lms's grep A rose from 122 to 125 files: the three added files are lms's own Phase 8 records `08-05-SUMMARY.md`, `08-09-SUMMARY.md` and `08-EVIDENCE.md` under `.planning/workstreams/lms/phases/08-enrolment-exam-links-and-admin-authoring/`, brought in by the operator's merge `3c544605` (lms pull requests #44 to #46) before the base. No file names a Phase 17.2 name and no other workstream calls a Phase 17.2 path, so nothing here is a stop.

Each position, for the pilot's approval:

1. **Who reads what.** `csrm` is the only workstream whose application reads the contest points, the returned round, the history read, the readiness keys or the four notification kinds, and the only caller of this record's operations. `lms` reads the shared contract through its transport tests, the catalogue digests and its generated client (positions (3) to (5)). `iam` reads the catalogue's roles and the SCIM paths, which Phase 17.2 does not change. `demo`'s showcase walks Phase 17.1's acceptance flow, which a send back never enters, so no showcase file changes.
2. **The shared files Phase 17.2 changes:** `apps/backend/src/policies/csrm-authorization.ts` (the new literals, their sets and the three refusal branches); both catalogue copies, `docs/references/idambox-csrm-role-function-api-catalogue.json` and `apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json`, byte-identical (the three Functions and design note 17); `docs/references/specification.json` (the ten operations, their schemas, the reasons, the readiness and refusal additions, the read additions and the notification kinds); `docs/references/served-operations.json` (regenerated); the harness `apps/backend/tests/helpers/strapi-http-harness.ts` (the contest UIDs, additive); the notification registry `apps/backend/src/api/csrm-notification/notification-kinds.ts` (four rows); `apps/backend/tests/authorization-matrix.integration.test.ts` (`HUMAN_ANALYST_ONLY_COUNT` from 54 to 55, each `+ insightOperations.size`, for the answer literal, 17.2-04); and `apps/backend/tests/contract-catalogue.integration.test.ts` (position (4)). Every change is additive: existing endpoints, grants, reasons and readiness keys keep their meaning, and recall keeps its behaviour on the shared closing path.
3. **lms's raises** (form 8). In `apps/backend/tests/lms-transport-identity.unit.test.ts`, the settings count rises from 131 to 133 and the non-SCIM served count from 151 to 161, with no other line changed. The settings count counts the `strategies: ["idambox-keycloak"]` literals in the 20 route files lms's 02-07 lists: 17.2-05 (send back) and 17.2-08 (the history) each add one route to `routes/csrm-assessment.ts`, one of those files, so settings rises by one each (132, then 133); 17.2-04's eight point routes sit in the new `routes/contest-points.ts`, which lms does not count, and each names the strategy, so settings does not move for them. The served count rises by 17.2-04's eight (159), 17.2-05's one (160) and 17.2-08's one (161). `apps/backend/tests/lms-transport-contract.unit.test.ts` is never edited. Each raising plan's summary records both new values for the pilot to carry to lms. At the base both pins read 131 and 151 (`:187`, `:192`), and the pilot's integration note confirmed they held after `3c544605`.
4. **The contract delta** (form 7). One closed `PHASE17_2_CONTRACT_DELTA` (`designNoteIndex: 17`, prefix `Phase 17.2 `) and its before-image `apps/backend/tests/fixtures/phase17-2-contract-before.json`, in `apps/backend/tests/contract-catalogue.integration.test.ts`, the test that holds iam's and lms's digests. 17.2-03 creates them, each later contract plan extends them in the same commit as its change, and Phase 17.2's restoration runs before the earlier deltas'. The fixture starts empty and takes only keys that exist at the base, that 17.2 modifies, and that no earlier delta restores or strips (the first is `ReleaseReadinessAssessmentRequirement`, which gains `contestPoints` in 17.2-06). From 17.2-04, Phase 17's five design-note length pins and `PHASE17_1_CATALOGUE_REMOVAL_NOTES` read through the 17.2 strip, with their expected values unchanged; those six are the only earlier-phase lines a 17.2 plan changes. `USER_BEARER_OPERATION_COUNT` stays 129 and both digests (`e8435422…`, `e35454762…`) stay byte-identical; the Phase 19.1, 17 and 17.1 deltas, their fixtures and their strips are never reopened. Keys earlier deltas strip whole need no entry: `MyRiskAssessmentSummary` and `ParticipantAssessmentDetail` (Phase 17's), `AcceptanceRound`, `AcceptanceReadinessOutstandingItem` and `ReleaseNotReadyErrorResponse` (17.1's), `NotificationKind` and `Notification` (19.1's), and `AnalystAssessmentDetail`, which `phase17-contract-before.json` restores. The analyst list's `filters[assigned]` and `filters[contestPoints]`, on `GET /v1/risk_assessments` and on its export `GET /v1/risk_assessments/export` (17.2-PLAN-CHECK rulings 15 and 21), are inline parameters on two paths `phase17-1-contract-before.json` restores whole (`/paths/~1v1~1risk_assessments` and `/paths/~1v1~1risk_assessments~1export`, both in its `specification` list), written inline as `filters[peer]` is, so they add no key to the delta and no entry to its fixture. The export's two are parameters it does not accept today (its parameters at the base: `q`, `status`, `overallRating`, `approvedFrom`, `approvedTo`, `filters[peer]`, `sort`, `format`, `columns` and `timeZone`), named here for G-6.
5. **lms's generated client.** `apps/lms/src/lib/api/generated/schema.d.ts` is generated from the whole specification, and lms's `api:check` (`apps/lms/scripts/check-api-schema.mjs`) compares it byte for byte. It is already stale at the base: lms's own read-only check, run on 2026-11-16 at `a1723c6e`, printed `LMS API declarations are stale. Run pnpm --dir apps/lms api:generate.` (exit status 1), and the file still lacks 17.1-12's `RegisterRiskDecision`, although lms regenerated it in its own `4d02b765`. Every Phase 17.2 specification change adds to that drift until lms regenerates the file in its own workstream (`.planning/PROJECT.md`: each application's typed client is regenerated by its own workstream; 17.2-PLAN-CHECK ruling 14). Phase 17.2 never edits `apps/lms`; the pilot carries the regeneration to lms.
6. **The generated Strapi types and the widened bound** (form 10; 17.2-PLAN-CHECK ruling 13). `apps/backend/types/generated/contentTypes.d.ts` is regenerated and committed with 17.2-03's schema change, and with no other plan's. Its diff adds the two types and `closedByParts` and changes one line: the round's `outcomeReason` `maxLength` from 500 to 2,000, a stored change approved here for the sender's message. Widening the bound leaves every stored round valid and moves no digest or bearer count. The served `AcceptanceRound.outcomeReason` widens with it (17.2-05; a `PHASE17_1_CONTRACT_DELTA` key stripped whole, so no before-image). Recall's API bound of 500, `RecallAcceptanceRoundRequest.reason`, does not change.

## Approval

The pilot writes the approval line; the executor never does. No schema file, catalogue entry, specification change or Strapi route change for Phase 17.2 lands before the pilot's dated approval line is written here and in each of the five Phase 17.2 amendments, to the Phase 17 records (response rounds and participant read), the Phase 17.1 records (acceptance rounds and decisions; release and close) and the Phase 19.1 record (D-01, G-6).

Status: **approved by the pilot on 2026-11-16** (G-6). What the pilot checked:
- **The JDL:** no contest, challenge or comment entity exists (catalogue design note 6), so `CsrmContestPoint` and `CsrmContestEntry` compete with no JDL name. `returned` is one more value of the round's existing string `outcome`.
- **The role and function catalogue:** three API-only Functions, with no new IdamBox Role. `read_api` goes to the analyst and the Requestor birthright, `raise_api` to the birthright, and `answer_api` to the analyst only, in `HUMAN_ANALYST_ONLY_OPERATIONS` (54 to 55). Every literal of the first two is in `SERVICE_IDENTITY_REFUSED_OPERATIONS`, and none is granted to `role.security_analyst_agent`.
- **Record-level authorisation, enforced in Strapi:** one refusal order, participation before mutability (rulings 17 and 53). Only participants raise, and only the raiser resolves, withdraws or undoes. Only a current risk owner or executive approver sends back, with an open point of their own. Answers are for human Security Analysts only, never the requestor (G-1) or a named owner or approver (G-11). A former participant reads nothing (G-12).
- **AGENTS.md:** no AI path reads, raises, answers or summarises a point, and contest text never enters an AI context (D-21). Strapi stays the boundary. No edit or delete path exists, and the write discipline is proved by a static test.
- **`17.2-CONTEXT.md` D-01 to D-21, and the pilot's rulings 1 to 21 as this record states them:**
  - 7: ruling 7's served fields;
  - 13: `outcomeReason` widened to 2,000 characters, with recall's 500-character bound kept;
  - 15: `filters[assigned]=me`, closed to `me`;
  - 16: `viewerContestActs` on the analyst detail;
  - 17: the one refusal order;
  - 21: export parity, enforced in Strapi.
- **The specification and the shared backend:**
  - ten operations on the shared `idambox-keycloak` bearer, each route naming the strategy;
  - one closed `PHASE17_2_CONTRACT_DELTA`, with `USER_BEARER_OPERATION_COUNT` 129 and both digests byte-identical;
  - lms's counts move only by form 8's disclosed raises (settings 131 to 133, served 151 to 161), and `lms-transport-contract.unit.test.ts` is never edited;
  - `apps/lms` is untouched (ruling 14);
  - `contentTypes.d.ts` changes only in 17.2-03;
  - the Affected Workstreams positions 1 to 6, with no direct caller in iam, lms or demo.
- **The executor's decisions 1 to 9 and the items it asked the pilot to confirm, confirmed:** `viaUndo`, the `treatmentStatus` exclusion, the `followsUp` fallback, the removal cascade, hiding dropped fields from participants, the bounds, X-50's "As decided", record 3's step 7 and ruling 7's fields.

## Amendment (2026-11-17): the target vocabulary on the analyst detail

The pilot decided this during execution (17.2-PLAN-CHECK ruling 31, on 17.2-12's executor decision 2) and wrote it before any code changes it. Where "What Participants and Analysts Read" says otherwise, this amendment wins.

- **The gap:**
  - "What Participants and Analysts Read" gives an analyst who takes part the participant's raise and send-back acts on the analyst page, through `viewerContestActs`, "as any participant does" (ruling 16; 17.1's ruling 35). An analyst who takes part is one named as a risk owner or executive approver.
  - The served target vocabulary that the raise form offers was listed only on `ParticipantAssessmentDetail`.
  - Without it, that analyst could contest only a whole risk or a control implementation, never the assessment's details or a field.
- **The addition:** `AnalystAssessmentDetail` gains the nullable `contestTargetVocabulary`.
  - Its schema is the participant projection's `ContestTargetVocabulary`, and the same server function builds it.
  - It is null exactly when `viewerContestActs` is null (an analyst who takes no part), so that analyst reads nothing new.
  - The raise act's checks in Strapi are unchanged: a target outside the vocabulary is refused as today, whoever sends it.
- **What does not change:**
  - every operation, parameter, refusal, Function and grant;
  - record-level authorisation;
  - the participant projection.

  No operation is added, so `USER_BEARER_OPERATION_COUNT` stays 129, and the iam- and lms-owned digests stay byte-identical. No content type changes, so `contentTypes.d.ts` doesn't change.
- **The contract delta (form 7):** `PHASE17_2_CONTRACT_DELTA`'s existing `AnalystAssessmentDetail` entry (17.2-07 Task 2) gains the property. Its before-image already exists.

### Affected Workstreams

- **`csrm`** is the only workstream whose application reads `AnalystAssessmentDetail`.
- **`iam`, `lms` and `demo`:**
  - **The grep:** run from the repository root on 2026-11-17 at `3201e942`:
    `grep -rlE 'contestTargetVocabulary|AnalystAssessmentDetail|list-contest-points'`
  - **Planning and scripts:** it printed nothing over `.planning/workstreams/lms/`, `.planning/workstreams/iam/`, `.planning/workstreams/demo/`, `docker/` and `scripts/lms/`.
  - **`apps/lms/`:** it printed only `apps/lms/src/lib/api/generated/schema.d.ts`, lms's generated client of the shared specification.
    - `grep -rnE 'risk_assessments' apps/lms/src` outside that generated file printed nothing, so no lms module calls the assessment detail.
    - `apps/lms` stays untouched (ruling 14). Regenerating its client is the operator's job, since it is already stale.
- **Backward compatibility:** csrm only. This adds one nullable property to a csrm-only response, so a reader that ignores it is unaffected.

Amendment status: **approved by the pilot on 2026-11-17** (G-6). What the pilot checked:
- **The JDL:** no new entity or term. The vocabulary is the record's own served list of contest targets (D-04).
- **Record-level authorisation, enforced in Strapi:**
  - The vocabulary is served only alongside the acts the analyst already holds as a participant.
  - The raise act still decides every target in Strapi against the resolved IdamBox User.
  - Navigation visibility is still not security.
- **AGENTS.md:** no AI path reads or raises a point (D-21). Strapi stays the boundary.
- **The shared backend:** no operation is added, the count stays 129, and the digests are unchanged. lms's pins move only by form 8's disclosed raise, if at all.

## Amendment (2026-11-18): the undo after the round moves on, contest text, and the history's first window

The pilot decided this on Phase 17.2's code review (17.2-PLAN-CHECK ruling 41: R1 to R4; `17.2-REVIEW.md` BC-01, BR-03, BC-06, BC-02, BR-06 and BR-07) before any code changes it. Where "Statuses, the Thread and Undo", "Comparisons and History" or the Bounds say otherwise, this amendment wins.

- **The undo closes once the assessment's review or round has moved on (R1).** The Undo rule's own reason is that an undo "corrects a slip rather than reopening a point". As built, inside the 120-second window an undo of a withdrawal could reopen a point after the analyst had marked the assessment reviewed, or into the next acceptance round. So an undo, and the raise's Undo, is also refused with 409 `UNDO_NOT_AVAILABLE` when either of these was recorded after the undone entry's `postedAt` (after `raisedAt`, for the raise's Undo):
  - an entry in the assessment's 17.1 review log: reviewed, peer approval asked for, or peer approval given;
  - an acceptance round opened, recalled, returned or completed.
  - **An undo of the raise's Undo** (a `withdrawn` entry with `viaUndo: true`) is always refused with 409 `UNDO_NOT_AVAILABLE`, as T-17.2-05 intends: a point the raiser took back at once stays taken back.
  - **Where the check runs:** under the same lock as the other undo checks. The served `viewerActs.undo` reads the same facts, so the web never offers an Undo the server will refuse.
- **Contest text refuses control characters (R2).** A reason, an answer, a reply and a send-back message follow Phase 13's note rule (`parseNoteBody`):
  - CR and CRLF become LF, then the text is trimmed;
  - any C0 control other than tab and LF is refused with the existing 400 and its existing copy.
  - The text is never silently changed beyond that, because it is audit text. On PostgreSQL a NUL was a 500 before this rule.
  - Bidirectional controls stay, and the web isolates them on display.
  - The Bounds table's 400 rows now include this rule.
- **The analyst's history keeps the review before the first round (R3).** The windows still start at the first round's opening, except for one case: the analyst-only review-log events recorded before the first round (the first reviewed, and peer approval asked for and given) join the first window, oldest first, before the round's opening event.
  - A four-eyes control on the first submission must show in the analyst's audit trail.
  - Participants are unaffected, because they never read the review log.
- **The between-rounds group is named by the round it follows (R4; BR-07, documented).** The history's analyst groups between two windows are worded on the web from the round they follow: `After {response|acceptance} round {n}` (17.2-UI-SPEC pilot amendment 8).
  - The served `toRoundNumber` is the from-round's number plus one. It is a sequence position, not a promise that a round of that kind and number exists or will exist.
  - "Windows, not round keys"'s `Between rounds {n} and {n+1}` is superseded by that wording.
- **What does not change:**
  - every operation, parameter, response shape, reason, Function and grant;
  - record-level authorisation;
  - the participant projection.
  
  `specification.json` is unchanged: the new refusals use reasons and 400 and 409 responses each operation already declares. `USER_BEARER_OPERATION_COUNT` stays 129, the iam- and lms-owned digests stay byte-identical, `PHASE17_2_CONTRACT_DELTA` is unchanged and no content type changes.

### Affected Workstreams

- **`csrm`** is the only workstream whose application calls the contest operations or the history read. The grep of 2026-11-17 (the amendment above) found no `iam`, `lms` or `demo` module calling `risk_assessments` or the contest operations, and nothing since adds one.
- **Backward compatibility:** a caller that sent no control characters and undid only a slip in the same review state sees no change.

Amendment status: **approved by the pilot on 2026-11-18** (G-6). What the pilot checked:
- **The JDL:** no new entity or term.
- **Record-level authorisation:** unchanged, enforced in Strapi against the resolved IdamBox User. The new refusals come after the existing participation refusals, and they are the same for every caller who passes them.
- **AGENTS.md:** AI never acts on a point. Strapi stays the boundary, and external input is validated by the shared schemas (the web mirrors R2).
- **The shared backend:** no operation, response or grant is added, and the count and digests are unchanged.

## Phase 18 amendment (2026-11-17): override reasons in the participant field set, the history's review-log kind and its between groups

Decided by the pilot's ruling 7 of 2026-11-17 (18-PLAN-CHECK iteration 2; F-B12) and the rulings on the re-check at 17.2's close of 2026-11-19 (rulings 2 and 6; RC-B2 and RC-B7), and written on 2026-11-19 by plan 18-01, before any code changes the field sets, the history's review event or the window's description. It amends "Targets and Snapshots" (the field sets), "Comparisons and History" and this record's amendment of 2026-11-18 (the between groups). The override reasons are in `docs/contract-gaps/phase-18-risk-scales-and-rating-override.md`.

- **The reasons join the rating targets' `covers`.** In `RISK_TARGET_FIELDS` (`apps/backend/src/csrm/contest-targets.ts`), the inherent rating target's `covers` gains `inherentRatingOverrideReason`, and the residual rating target's gains `residualRatingOverrideReason`, because each explains its rating and a participant who contests the rating contests its reason. No new target, label or contest act: the targets stay `Inherent rating` and `Residual rating`.
- **Field set 2, beside a frozen field set 1.** `FIELD_SETS[1]` (`snapshot-comparison.ts`) is frozen as literal lists equal to today's covered keys, and `FIELD_SETS[2]` holds the widened covers. `FINGERPRINT_TO_FIELD_SET` is `{ 1: 1, 2: 2 }`, pairing 17.1's decision scope v2 (the Phase 18 amendment to `phase-17.1-acceptance-rounds-and-decisions.md`) with field set 2. `CONTEST_FIELD_SET_VERSION` (`contest-snapshot.ts`) is 2, so a new snapshot is cut at field set 2.
- **Both versions stay computable.** The snapshot parser accepts any `fieldSetVersion` that `FIELD_SETS` holds and keeps the stored one, and a comparison reads a stored snapshot under its own field set's keys on both sides. So a stored version-1 contest point and a version-1 decision snapshot keep comparing under field set 1 (17.1 D-37), show no `Not recorded` row for a reason they never held, and a field set 2 field never reaches a field set 1 comparison. The omission rule for keys a narrowed set drops is unchanged. The unit test that ties the current field set to the decision allowlist and to the vocabulary now ties field set 2 to decision scope v2.
- **(a) The history's review event says what withdrew the review** (the re-check's ruling 2; 18-UI-SPEC pilot amendment 13). The analyst-only `review-logged` event gains the optional `reviewEditKind`, served on a `withdrawn` entry whose descriptor names a risk, closed to `REVIEW_EDIT_RISK_KINDS` (with 18-07's `table-saved` and `import-committed`; the Phase 18 amendment to `phase-17.1-review-and-peer-approval.md`). The analyst history then words a save in the risk table and an import from a spreadsheet as such, naming the first changed risk, as the review panel does. Participants never read the review log, so their history is unchanged.
- **(b) `HistoryWindowView.between`'s description states this record's amendment of 2026-11-18** (the re-check's ruling 6). A between group is named by the round it follows, and `toRoundNumber` is that round's number plus one: a sequence position, not a promise that a round of that kind and number exists or will exist. The published contract never contradicts the approved record; 18-06 rewrites the description in its contract commit, with `api:check`.
- **What does not change:** every operation, refusal, Function and grant; record-level authorisation; the participant projection's other fields.

### Affected Workstreams

- **`csrm`** is the only workstream whose application reads the contest points, their snapshots and comparisons, or the history read.
- **`iam`, `lms` and `demo`:** the three greps of 2026-11-19 are quoted in `docs/contract-gaps/phase-18-bulk-risk-changes-and-import.md`, "Affected Workstreams": grep B printed nothing over any of the three (exit status 1 each), and the direct callers printed nothing (exit status 1). This record's own grep of 2026-11-16 found no `iam`, `lms` or `demo` module calling the contest operations or the history read, and nothing since adds one.
- **Backward compatibility:** csrm only. `HistoryEventView` and `HistoryWindowView` are in `PHASE17_2_CONTRACT_DELTA`, which its strip removes whole, so no digest, count or before-image moves: `USER_BEARER_OPERATION_COUNT` stays 129, the iam- and lms-owned digests stay byte-identical, and `PHASE18_CONTRACT_DELTA` gains no key for them. Every stored point and snapshot keeps its version and reads unchanged; none is rewritten.

Phase 18 amendment status: **approved by the pilot on 2026-11-19** (G-6). The pilot checked the reasons in field set 2 with field set 1 frozen, both versions computable, `reviewEditKind`, and the `between` and `toRoundNumber` wording.

## Phase 21 amendment (2026-12-03): send back takes the request lock first and writes its stage transition

Decided in Phase 21 (21-CONTEXT D-07; 21-PLAN-CHECK iteration 2, F-B9 and rulings 9 and 21) and written on 2026-12-03 by plan 21-01, before any code changes send back. The stage history and its lock order are in `docs/contract-gaps/phase-21-stage-history.md` (record 1), "The Recorder, the Acts and the Lock Order".

- **One lock order.** Today `returnAcceptanceRound` runs in `withAssessmentLock` alone, while recall and release take the request lock, then the assessment lock. From 21-05, send back reads the assessment's request id, then runs its one `withAssessmentLock` inside `withRequestLock`, in `withAssignedAnalystAct`'s order and never through it, and refuses 409 `ASSESSMENT_CHANGED` when the locked assessment's request differs from the one it read. An assessment without its request keeps its 404 or 409 `ASSESSMENT_RECORD_UNAVAILABLE` under the assessment lock alone.
- **Send back writes its transition.** The shared close `closeAcceptanceRoundAndReopen` writes a `rework` row (cause `acceptance-round-returned`) at the round's `closedAt`, with the sending participant as `enteredBy` and the round, through `withStageRecording`, which re-takes the request row send back now holds first.
- **The published description follows.** The specification's send-back description states the request-then-assessment lock order and lists 409 `ASSESSMENT_CHANGED` (already in the reason enum), committed by 21-05 with its before-image (ruling 21).
- **Refused alternative:** skipping the recorder's lock in send back would leave an assessment-then-request order that deadlocks on PostgreSQL, invisible on SQLite.
- **What does not change:** who may send back, its reason, the contest points, their answers and their refusals, and the returned outcome. Contest points and answers never change the stage; the round measures read contest points per acceptance round and the median time to their first answer from this record's points.

### Affected Workstreams

- **`csrm`** is the only workstream whose application sends a round back or reads the stage history.
- **`iam`, `lms` and `demo`:** record 1's four greps of 2026-12-03, at `7f275b0c` (`docs/contract-gaps/phase-21-stage-history.md`, "Affected Workstreams"): grep B, Phase 21's own names, printed nothing over any of the three (exit status 1 each), the direct callers printed nothing (exit status 1), and the showcase grep printed nothing (exit status 1).
- **This amendment's reach:** one operation description in the specification, inside `PHASE21_CONTRACT_DELTA` (record 1, position (4)), with `USER_BEARER_OPERATION_COUNT` 129 and both digests unchanged; no route or reason value is added, so lms's counts do not move for it.

Phase 21 amendment status: **approved by the pilot on 2026-12-03** (G-6). Approved with records 1 and 2 of Phase 21 (`phase-21-stage-history.md`, `phase-21-ai-job-history.md`) at 21-01's checkpoint; checked against this record's own surface, the JDL, `specification.json`, the catalogue and the shared-backend rule.
