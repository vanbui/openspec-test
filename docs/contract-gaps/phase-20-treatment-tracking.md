# Phase 20: Treatment Tracking After Release

Written on 2026-11-23 by plan 20-01, from `20-CONTEXT.md` D-01 to D-24 and its Orchestrator Confirmations (2026-10-01), `20-RESEARCH.md` §R5 to §R10, and the pilot's rulings on 20-PLAN-CHECK iteration 2 and on the revision (2026-11-23). Reminders, deliveries and email are in `docs/contract-gaps/phase-20-reminders-and-email.md` (record 2). Nothing here is built before the pilot's approval below (G-6).

## Gap

The frozen CSRM JDL gives `CsrmRisk` a treatment and a closure, but no life after release:

- `treatmentStatus` (`CsrmTreatmentStatus`: Not Started, In Progress, Overdue, Complete), `treatmentResolveDate`, `treatmentOwner` and `treatmentPlan` describe a treatment, and `closureDate`, `isExempted` and `exemptionReviewDate` a closure and an exception;
- nothing records who set a treatment's progress, that it was completed and on what evidence, who closed a risk and why, that a standing Accept decision or exception was reviewed, or what a released risk looked like at release once it changes.

Releasing an assessment makes its risks immutable (Phase 7 D-27), so a released treatment cannot move. `docs/contract-gaps/phase-07-derived-insights.md` names the gap twice: item 1 (post-release treatment tracking: "nothing in the application can clear" an alert on released work) and item 6 (the stored "Overdue": nothing on the server sets it, and a stored value cannot follow time). The acceptance tests that need the lifecycle are UAT-045 (registers by assessment type), UAT-046 ("control status updated as work happens"), UAT-047 (where reference data is used) and UAT-058 (an owner tracks their own risks), with PD-5's post-release tracking ask.

## Approved Compatibility Extension

### On `CsrmRisk` (D-01 item 1)

Eight optional attributes, appended after `acceptanceState`, the last attribute at `cffaa3f2` (F-W5). `closureDate` and `treatmentStatus` already exist and are not re-added.

| Attribute | Type | Meaning |
| --- | --- | --- |
| `treatmentProgress` | enumeration `Not Started`, `In Progress`, `Complete` | What a person last set (D-08). Null until first written after release. |
| `treatmentCompletedAt` | datetime | When the treatment was marked complete; cleared by a reopening. |
| `treatmentCompletedBy` | relation, manyToOne `api::idambox-user.idambox-user`, unidirectional | Who marked it complete; cleared by a reopening. |
| `treatmentEvidence` | text | The evidence statement (1 to 2,000 characters) the completion was made on; cleared by a reopening. |
| `closedBy` | relation, manyToOne `api::idambox-user.idambox-user`, unidirectional | The Security Analyst who closed the risk, beside the JDL's `closureDate`. |
| `closureReason` | text | Why it was closed (1 to 500 characters). |
| `decisionReviewDate` | date | The next review date of a standing Accept decision or exception, once a review has set it (D-17). |
| `decisionReviewOutcome` | enumeration `confirmed`, `not-confirmed` | The last review's outcome (D-17). |

The link tables are `csrm_risks_treatment_completed_by_lnk` and `csrm_risks_closed_by_lnk`. Both relations are unidirectional, so `api::idambox-user.idambox-user` gains nothing. The JDL's `treatmentStatus` becomes server-written (D-08): no person writes it after release.

The type's readers outside `apps/backend/src/api/csrm-*` are csrm seeds only (`bootstrap/reconcile-development-public-permissions.ts`, `seed-analyst-insights.ts`, `seed-assessment-workflow.ts`, `seed-risk-register-workflow.ts`). Every addition is optional and backward compatible: a risk written before Phase 20 stays valid and reads as "After Release" says.

### `CsrmTreatmentEvidence` (D-01 item 2, D-18)

One file on one released risk's treatment, in its own type because its readers are the risk's people, not a request's (Phase 14's seam).

- **UID** `api::csrm-treatment-evidence.csrm-treatment-evidence`; collection `csrm_treatment_evidence`; display name `CSRM Treatment Evidence`; singular `csrm-treatment-evidence`, plural `csrm-treatment-evidences`; `draftAndPublish: false`; core router `only: []`.

| Attribute | Type | Meaning |
| --- | --- | --- |
| `risk` | relation, manyToOne `api::csrm-risk.csrm-risk` | The released risk the file evidences. |
| `assessment` | relation, manyToOne `api::csrm-assessment.csrm-assessment` | Its assessment, for one-query reads per assessment. |
| `progressNote` | relation, manyToOne `api::csrm-risk-history-event.csrm-risk-history-event`, optional | The `progress-noted` row the file was attached to, when it came with a note. |
| `file` | single media, `allowedTypes: ["files", "images"]`, `private: true` | The stored bytes, through the private storage port. |
| `fileName` | string, 1 to 255 | As uploaded, escaped as text on display. |
| `fileType` | enumeration `pdf`, `docx`, `xlsx`, `pptx`, `csv`, `txt`, `png`, `jpeg` | Phase 14's enumeration. |
| `byteSize` | integer, 1 to 26,214,400 | Phase 14's 25 MB per file. |
| `sha256` | string, 64 lowercase hex | The download's integrity check. |
| `uploadedBy` | relation, manyToOne `api::idambox-user.idambox-user` | The uploader. |
| `uploaderPart` | enumeration `treatment-owner`, `risk-owner`, `security-analyst` | The part the uploader acted in. |
| `uploadedAt` | datetime | Server time of the upload. |
| `scanStatus` | enumeration `pending`, `clean`, `blocked` | Phase 14's scan state. |
| `scanCheckedAt` | datetime | Phase 14's. |
| `scanEngine` | string, at most 255 | Phase 14's. |
| `scanDetection` | string, at most 128 | Phase 14's. |
| `scanAttempts` | integer, default 0 | Phase 14's. |
| `removedAt` | datetime | Soft removal; cleared by a restore. |
| `removedBy` | relation, manyToOne `api::idambox-user.idambox-user` | Who removed it; cleared by a restore. |
| `eventLog` | json | Phase 14's bounded security event log. |

It holds Phase 14 D-01's file, scan, removal and event-log facts and no AI fact (no `aiTextIncluded`, `aiText` or `aiTextFacts`): evidence never reaches the AI. Every relation is unidirectional. The link tables are `csrm_treatment_evidence_risk_lnk`, `csrm_treatment_evidence_assessment_lnk`, `csrm_treatment_evidence_progress_note_lnk`, `csrm_treatment_evidence_uploaded_by_lnk` and `csrm_treatment_evidence_removed_by_lnk`; the media link is in `files_related_mph`.

### Vocabularies

- **`dueState`** gains `not-tracked` (D-09), beside `overdue`, `due-soon`, `later`, `no-target-date` and `complete-or-closed`.
- **Progress:** `Not Started`, `In Progress`, `Complete`, the JDL's title case; the web's one status mapping labels them in sentence case (X-63).
- **Decision review state:** `not-applicable`, `later`, `due-soon`, `due`, `overdue`, `not-confirmed`, `reviewer-missing`. The register filter `decisionReview` takes `due-soon` (the states `due-soon` and `due`), `overdue`, `not-confirmed` and `reviewer-missing`.
- **Parts:** `risk-owner`, `executive-approver`, `treatment-owner`, `control-owner`.
- **Acts** (`allowedActs` on the owner read): `set-progress`, `add-note`, `complete`, `undo-completion`, `reopen-treatment`, `change-resolve-date`, `change-plan`, `change-treatment-owner`, `add-evidence`, `review-decision`; the analyst acts `record-residual-review`, `close-risk`, `reopen-risk`, `record-control-delivery`. A withheld analyst act carries `withheldReason` `own-request` or `holds-part`.
- **Tracked treatment** (Orchestrator Confirmation, 2026-10-01): the rule's applicability is released ∧ `treatmentAction = Treat` ∧ not withdrawn, whether open or closed, and a closed one reads `complete-or-closed`. "Tracked" in the narrower sense (applicable and open) gates every act and every reminder.

Nothing changes on `CsrmNotification` (19.1 D-33), `CsrmRiskDecision` (frozen after release, 17.1 D-46), `CsrmAssessment`, `CsrmAssessmentRequest` or `CsrmControlImplementation`'s schema (D-01).

## After Release: the Record and the Living Risk

**The released assessment stays immutable through every existing path (D-05).** The assessment, its rounds, decisions and contest points stay as released. Every pre-release write route keeps refusing a released assessment with 409 `ASSESSMENT_NOT_MUTABLE`: the risk update and create, Phase 18's bulk save and import, withdrawal, the control implementation create, update and removal, and the AI operations. A released risk changes only through this record's operations, each in one transaction under the risk's row lock, and only in:

- the treatment: progress, notes, evidence, completion, resolve date, plan and treatment owner;
- the residual review: residual likelihood, consequence and rating (with 18 D-22's override reason), the rationale and the control effectiveness;
- closure;
- its control implementations' delivery facts (D-16);
- the exception and decision review facts (D-14, D-17);
- the server-written status (D-08).

**Frozen after release:** the statements, cause, impact, category, classification, impacted system and asset, Risk Type, inherent ratings, the risk owner, the executive approver and the decision record. A changed statement is a new risk (decision 9).

**The baseline (D-06).** The first post-release change to a risk appends, in its own transaction and before its own row, one `release-baseline` row to Phase 16's risk history. It holds every field D-05 lets change, from one exported constant (`RELEASE_TRACKED_RISK_FIELDS`), and the delivery facts of each of the risk's control implementations, as they stood at release. Nothing writes a second baseline. The same constant is every post-release writer's allowlist, so a unit test proves writers ⊆ baseline and the baseline is complete by construction. The daily run uses the same wrapper (research Pitfall 2).

**The lock order** is BB-03's: the request row, then the assessment, then the risk, on one transaction, with 409 `ASSESSMENT_CHANGED` when the request has moved (F-W1). The request lock always comes first, as every acceptance and assignment path takes it, because 19.1's `notify` takes it for assigned-analyst recipients (research §R3; Pitfall 6).

**The released reads overlay the baseline.** They take each tracked field from the baseline when one exists, in one query per assessment, and from the live risk otherwise (unchanged since release by construction):

- the participant released view and the analyst released view, with 17.1 D-51's decision block;
- the analyst loader `loadAnalystAssessmentRiskDetails` behind the analyst detail, and Phase 18's read-only risk table on a released assessment and its export (F-B11);
- Phase 19's released export and its A4 report.

Phase 20's new columns (`treatmentProgress`, the completion, closure and review facts) are null at release, and the released projections never add them, so the overlay never has to hide them. A malformed or missing baseline reads the live value and is logged once (`parseReleaseBaseline` returns null on any deviation). Risks released before Phase 20 need no migration.

**The living reads use the live values:** the Risk Register, "My risks and treatments", the owner risk page, the alerts, the reports and their exports.

**Tracking starts at release (D-07).**

- A tracked treatment starts from its owner's Treat decision for releases under the acceptance flow (17.1 D-43), and from its released treatment fields for earlier releases.
- An accepted risk has no treatment (G-16): every treatment act is refused with 409 `TREATMENT_NOT_TRACKED`, and its decision review applies instead.
- Before release a risk has no tracked treatment: its treatment fields are the analyst's recommendation (17.1 D-20), and every treatment act is refused with 409 `RISK_NOT_RELEASED`.
- **Earlier releases:** until first written, `treatmentProgress` reads as the stored `treatmentStatus` when that is Not Started, In Progress or Complete, and as Not Started when it is Overdue or empty, because nothing recorded says work began. No stored value is rewritten.

## The Treatment Lifecycle and the One Due-State Rule

**People set progress; the server sets the status (D-08).** `treatmentProgress` holds what a person last set. The JDL's `treatmentStatus` derives from it by the one rule: Complete when progress is Complete; Overdue when the governing date has passed and the treatment is not complete; the progress otherwise. An overdue treatment therefore leaves Overdue only by completion or a recorded date change, and then shows its last progress, by construction (G-16). Someone may record In Progress while it is Overdue; it shows Overdue until the date moves or it completes.

- **Writes:** the server writes the derived value in the daily run (record 2) and in the same transaction as every treatment act, under the risk's lock, with a `status-derived` history row whenever it changes.
- **Reads:** every read (projections, filters, counts, exports, reminders) derives it by the same rule (`deriveTreatmentStatus` and its SQL mirror `applyTreatmentStatusPredicate`) instead of reading the column, so a read between runs is never stale.
- **Phase 7's untreated rule** (`critical-residual-risk-untreated`, 07 D-31) reads effective progress, never the stored Overdue.

**The one due-state rule (D-09; G-16).** `apps/backend/src/csrm/insights/treatment-due-state.ts` (`deriveTreatmentDueState` and `applyTreatmentDueStatePredicate`, the switch point of Phase 11 plans 11-15 and 11-17) changes once, in both functions together:

- **Applicability:** released ∧ `Treat` ∧ not withdrawn. Every other risk reads `not-tracked`.
- **Effective progress:** `treatmentProgress`, else D-07's reading of the stored status.
- **Governing date:** `COALESCE(treatmentResolveDate, targetDate)`, so `targetDate` is the fallback only when a tracked treatment has no resolve date. In SQL it is `COALESCE(r.treatment_resolve_date, r.target_date)`, compared with bound `YYYY-MM-DD` strings through `whereRaw`.
- **Order:** `not-tracked`; `complete-or-closed` (effective progress Complete, or the risk closed); `no-target-date`; `overdue` (the date before today); `due-soon` (on or before today plus the window); `later`.
- **Unchanged:** today is the UTC calendar date every insight rule takes explicitly (`apps/backend/src/csrm/insights/utc-date.ts`), and the due-soon window stays Phase 11 D-38's 14 days.

Every consumer follows with no rule of its own: the register's rows, filters and sorts; the analyst Home's "Treatments due"; the treatment alerts; the treatment-performance report; the owner views and Home items; the reminders; the stored status; and every export, through its list (19 D-05). A test proves the SQL predicate equals the function over fixtures covering every state (research §R5's oracle). No `targetDate` due logic is written anywhere else.

**This amends `phase-07-derived-insights.md` items 1 and 6** (its Phase 20 amendment, below): tracking after release exists, the server writes Overdue, the governing date is `treatmentResolveDate` with the `targetDate` fallback, only tracked treatments have a due state, and the untreated rule reads progress.

**It narrows Phase 11 D-43 for due states only (D-04).** Risks under assessment leave "Treatments due", the due values of the `dueState` filter and the treatment alerts, because a pre-release treatment is the analyst's recommendation (17.1 D-20, D-43), already shown without due markers (17.1 D-28; 18 D-07). Every other Phase 11 population is unchanged.

**A withdrawn risk reads `not-tracked`** by the applicability conjunct. This settles the item Phase 16's code review carried here (BE1-02, 2026-10-16): the Risk Register's `Withdrawn` view no longer serves a live due state beside a Withdrawn badge.

**Completion on evidence (D-10).** Mark complete needs an evidence statement saying what shows the treatment is done (plain text, required, 1 to 2,000 characters); files are optional. Without one it is refused with 400 `TREATMENT_EVIDENCE_REQUIRED`. It sets progress Complete and records `treatmentCompletedAt`, `treatmentCompletedBy` and `treatmentEvidence`, with a `treatment-completed` row.

- **Undo:** the completion form is its own confirmation, and its Undo, by the completer within 120 seconds of `treatmentCompletedAt`, restores the progress set before it and clears the completion facts, as a `treatment-reopened` row with `undo: true` and no reason. After the window, or by anyone else, Undo is refused with 409 `COMPLETION_UNDO_UNAVAILABLE`.
- **Reopening:** after that, reopening (back to In Progress) needs a reason (1 to 500 characters) and clears the completion facts, which the history keeps. The treatment owner, the risk owner and a Security Analyst may reopen while the risk is open. Reopening a treatment that is not complete is 409 `TREATMENT_NOT_COMPLETE`; completing one that is complete is 409 `TREATMENT_COMPLETE`.
- **Completion closes nothing:** the analyst reviews and closes.

**Progress notes (D-11).** Plain text of 1 to 2,000 characters, append-only, attributed with the author's part, never edited or deleted, never rendered as HTML or Markdown. Each note is a `progress-noted` row in Phase 16's risk history, its text in the row's `reason`, so a treatment's notes and changes read as one timeline. The treatment owner, the risk owner and Security Analysts write them while the risk is open, and a note may carry evidence files (Phase 14 D-17's posture), linked through `progressNote`.

**Date, plan and owner changes (D-12).** The risk owner and a Security Analyst change the resolve date, the plan and the treatment owner, each with a reason (1 to 500 characters, Phase 16's reason parser), recorded with the old and new values as a `treatment-changed` row.

- A new resolve date is after the rule's today and within 17.1 D-28's five-year horizon.
- A new treatment owner is an eligible person (19.1 D-07), found through the hardened person search (G-17); otherwise 409 `OWNER_NOT_ELIGIBLE`. The new owner is told (`treatment-assigned`, record 2).
- A date change re-derives the status in the same transaction, so an overdue treatment returns to its progress, and re-arms its reminders.
- The treatment owner can make none of these changes and cannot change any risk field: 403 `TREATMENT_FIELD_NOT_PERMITTED` (RISK-06 criterion 5).
- Not added: the executive approver's approval of a change on a High or Critical risk (G-16 names none; deferred).

**Every act carries the values it was made from** (18 D-14's compare-and-set): the treatment facts it read. On a mismatch it is refused with 409 `TREATMENT_CHANGED`, whose `TreatmentConflictResponse` carries the current tracking facts, so the web refreshes with the reason and keeps the input.

## The Risk's People and Who Acts

**One predicate module** answers, for a viewer and a released risk, the parts they hold now (D-13): `risk-owner` (`riskOwner`), `executive-approver` (the risk's named approver, 17.1 D-01), `treatment-owner` (`treatmentOwner`) and `control-owner` (the `controlOwner` of one of its control implementations). Parts are current: someone who stops holding one loses its reads, and their entries stay attributed.

| Act on a released risk | Treatment owner | Risk owner | Executive approver | Control owner | Security Analyst |
|---|---|---|---|---|---|
| Read the owner page, notes, evidence and post-release history | ✓ | ✓ | ✓ | ✓ | ✓ (register) |
| Set progress, add a note, complete, reopen, add evidence | ✓ | ✓ | | | ✓ |
| Change the resolve date, plan or treatment owner, with a reason | | ✓ | | | ✓ |
| Residual review, close and reopen the risk, control delivery | | | | | ✓ |
| Decision review | | Low, Moderate | High, Critical | | never (G-14) |

- **A control owner or an executive approver at a treatment act** is refused with 403 `TREATMENT_ACT_NOT_PERMITTED` (a reason this record adds; 20-UI-SPEC pilot amendment 3 words it).
- **Analyst acts** are human-only and open to any human Security Analyst (decision 10). They are refused to an analyst who raised the request (403 `OWN_REQUEST`, G-1) and to one who holds a part on that risk (409 `ACTOR_IS_RISK_OWNER`, `ACTOR_IS_EXECUTIVE_APPROVER` or `ACTOR_IS_TREATMENT_OWNER`, G-11): nobody reviews or closes their own risk as the second line. An analyst who holds a part acts in that part.
- **The service identity** is refused every Phase 20 act and read, whatever it holds (`SERVICE_IDENTITY_REFUSED_OPERATIONS`).

## Analyst Review, Closure and Control Delivery

**The residual review (D-14).** A Security Analyst re-rates a released, open risk as a recorded review:

- residual likelihood and consequence on the scale (18 D-20), written through Phase 18's one rating rule, `resolveRatingWrite({ stage: "residual", … })` with `overlayStageWrite`: the derived rating, or an override with its reason (`RATING_OVERRIDE_REASON_REQUIRED` when the rating departs without one), and `RATING_SCALE_VALUES_REQUIRED` and `SCALE_VALUE_INVALID` as Phase 18 defines them; only a human Security Analyst records an override (the 2026-11-22 code-review amendment R1 to `phase-18-risk-scales-and-rating-override.md`);
- a required rationale (`residualRatingRationale`, 1 to 2,000 characters), and optionally the control effectiveness;
- one `residual-reviewed` row with the old and new values. A review that leaves the rating unchanged is still recorded, with its rationale.

**The exception follows the rating** (17.1 D-44's hand-off, settled here). A review that takes a Critical risk below Critical ends its exception, clearing `isExempted` and `exemptionReviewDate` in the same row. A review that raises a risk to Critical adds no exception, because only an executive decision grants one (deferred). A review that moves the rating across the authority line changes who reviews a standing decision (D-17); where nobody holds the new authority, the review state is `reviewer-missing`.

**Closure (D-15).** A Security Analyst closes a released, open risk with a reason (1 to 500 characters) through the catalogued `POST /api/v1/risks/{riskId}/close`, behind a confirmation (G-4: the risk leaves the open register and its exposure). It writes `closureDate` (the rule's today), `closedBy` and `closureReason`, and one `risk-closed` row. Closure needs no completed treatment (a decommissioned system closes its risks). It ends tracking, the exception, decision reviews and every reminder for the risk, and leaves the treatment's recorded status as it was. Closing a closed risk is 409 `RISK_CLOSED`.

- **Reopening:** a Security Analyst reopens with a reason (1 to 500 characters), as a `risk-reopened` row. It clears the closure facts, which the history keeps, and tracking, decision reviews and reminders resume from the facts as they stand. Reopening an open risk is 409 `RISK_NOT_CLOSED`.
- Withdrawal stays pre-release (Phase 16), and closure post-release.

**Close Risk's corrected description** (Orchestrator Confirmation; research Open Question 2). The catalogued FunctionAPI `function.risk_register.risk_details.api.05` reads today "Closes a completed risk and records its closure date subject to validation of treatment state.", which contradicts D-15. Plan 20-08 moves it, with its name `Close Risk` and URL `POST:/api/v1/risks/{riskId}/close` kept, into the human-only `function.risk_register.post_release_api` as `.api.01`, and replaces its description in both catalogue copies with:

> Closes a released risk with a reason, recording who closed it and when; closure needs no completed treatment and ends tracking, reminders and decision reviews.

Catalogue design note 8's sentence that defers "the Risk close intent" beyond the milestone is corrected in the same commit. Both edits are contract changes under this record, and `PHASE20_CONTRACT_DELTA`'s strip reverses them.

**Control implementation delivery after release (D-16).** A Security Analyst records the delivery of a released, open risk's control implementation: `controlStatus` (Planned to Implemented or Retired; Existing to Retired), `implementedDate`, `effectivenessRating`, `evidence` and `reviewDate`. Each change is a Phase 16 `control-implementation-updated` row with the source `post-release`. Any other transition is 409 `CONTROL_DELIVERY_NOT_ALLOWED`. The control, its owner and its due date are unchanged after release, and no control implementation is added or removed. Control owners read theirs. Phase 7's `control-implementation-overdue` alert clears once its planned control is recorded implemented or its risk closes.

## Decision Reviews

A released, open risk with a standing Accept decision, or with an exception (Critical, either choice; 17.1 D-26), is reviewed on its review date (D-17; decision 8; G-14).

- **The date:** `decisionReviewDate` once set; otherwise the latest completing act's `reviewDate` (17.1 D-36: the decision row with a non-null `reviewDate`, latest `recordedAt`, then `id`); otherwise, for a v1 exception with no decision rows, the UTC date of `exemptionReviewDate`. It is read through one function and its SQL mirror (research §R7), so risks released before Phase 20 need no migration. For an exception it is the exemption review date.
- **The reviewer** is the person holding the authority the current residual rating needs, read from 17.1 D-58's configuration point (`riskAppetite()` in `apps/backend/src/csrm/risk-scale.ts`): the risk owner for Low and Moderate, the executive approver for High and Critical. The higher authority's confirmation stands for the delegation, and the owner of a High risk sees who it awaits.
- **When:** open from seven days before the date (the reminder policy's lead, read through its function), and refused earlier with 409 `REVIEW_NOT_DUE`. A review of a risk with no standing Accept or exception is 409 `REVIEW_NOT_APPLICABLE`.
- **Confirm**, with a rationale (1 to 2,000 characters), behind a confirmation (G-4: it renews an acceptance): `decisionReviewOutcome` becomes `confirmed` and `decisionReviewDate` moves to today plus the appetite's interval for the current rating (`reviewIntervalMonths`: 12, 6 or 3 months, through `addUtcMonths`). For an exception, `exemptionReviewDate` moves with it (`utcDateToInstant` of that date), so the two stay equal.
- **Do not confirm**, with a reason (1 to 2,000 characters): `decisionReviewOutcome` becomes `not-confirmed`. Reminders to the reviewer stop, the assigned analyst is told (`decision-review-not-confirmed`, record 2), and the risk no longer counts as accepted (Phase 11 D-41's marker, as 17.1 D-52 refined it, excludes it) until a later confirmation or closure. The reviewer may still confirm later: a `not-confirmed` review stays open to its reviewer without the lead's gate.
- **The record:** each review is a `decision-reviewed` row. The decision rows stay untouched (RISK-04 criterion 1).
- **Nobody to review:** where the authority the rating needs has nobody eligible (no approver named, because a residual review raised the rating; or the person inactive), the state is `reviewer-missing`, the act is refused with 409 `REVIEW_AUTHORITY_MISSING`, and the page says the Security Analyst must reassess.
- **Who may not:** any Security Analyst as such, the risk owner of a High or Critical risk, and anyone not the reviewer: 403 `DECISION_NOT_PERMITTED`. A Security Analyst confirms nothing (G-14). A Treat decision's review date drives no reminder; tracking does.

This renews or ends a standing Accept or a time-limited exception after release without a new acceptance round or decision row, which `phase-17.1-acceptance-rounds-and-decisions.md`'s Phase 20 amendment records.

## Evidence Files

`CsrmTreatmentEvidence` reuses Phase 14's pipeline unchanged through the csrm shims `apps/backend/src/csrm/files/send-stored-file.ts` and `apps/backend/src/csrm/files/storage-port.ts` (D-18): the storage port, the content checks, the allow-list and limits (25 MB per file, 20 active files per risk, the lifetime bound), the scanner and quarantine, the download's integrity check and headers, the file-transfer modules and the security event log (14 D-06 to D-15, D-20 to D-25, D-37), and the path-scoped Server Action body limit, which gains the evidence pages.

- **Upload:** the treatment owner, the risk owner and Security Analysts, while the risk is released and open; the uploader's part is recorded.
- **List and download:** the risk's people and Security Analysts. A blocked or pending file is listed without a download, as Phase 14 serves it.
- **Removal** is soft, by the uploader or a Security Analyst, with Undo (`PUT …/removal` with `{ data: { removed: true } }`); restore (`{ data: { removed: false } }`) is by the remover. Each is a history row (`evidence-removed`, `evidence-restored`).
  - **Amended 2026-12-03 (Phase 20 security audit, S1-U-3), recording an edit made in place after approval:** on 2026-12-02 the code review's fix `82dc2ba39` (finding BA-07) changed this bullet and the `setRemoval` row under "Operations, Functions, Reasons and Bounds". Both named the body `{ removed: boolean }`; both now name `{ data: { removed: boolean } }`. Why: that is the body the approved specification publishes (`TreatmentEvidenceRemovalRequest`, required and closed), and the one the controller and the authorization matrix send. The server refuses `{ removed }` alone with 400. The edit aligns the record with its own contract, and no behaviour changed. It is recorded here because the edit was made without a dated amendment.
- **After closure** evidence is read-only: an upload, removal or restore is refused with Phase 14's 409 `ATTACHMENTS_CLOSED`, so the evidence panel reuses Phase 14's copy.
- **Retention** follows the risk record: decision 2's seven years after closure, in Phase 14's one configuration point. Nothing deletes a file while its risk is open.

## History

Every post-release change is a row in Phase 16's risk history (`api::csrm-risk-history-event.csrm-risk-history-event`), written in the change's transaction (D-19), through the Phase 20 amendment to `phase-16-risk-withdrawal-and-history.md`.

- **New kinds:** `release-baseline`, `progress-set`, `progress-noted`, `treatment-completed`, `treatment-reopened`, `treatment-changed`, `status-derived`, `evidence-added`, `evidence-removed`, `evidence-restored`, `residual-reviewed`, `risk-closed`, `risk-reopened`, `decision-reviewed`. The existing `control-implementation-updated` gains the source `post-release`.
- **New sources:** `post-release` and `scheduled-run`. The actor is null exactly when the source is `scheduled-run` and a person otherwise; `recordRiskHistory` refuses both other combinations. The schema is unchanged, because 16-03's `actor` relation is not required (research §R10); `RiskHistoryEntry.actorDocumentId` becomes `string | null`. The reads label a null actor "CSRM".
- **Text:** the row's `reason` holds the note (`progress-noted`, 1 to 2,000), the reason (`treatment-reopened` unless `undo`, `treatment-changed`, `risk-closed`, `risk-reopened`; 1 to 500) and the rationale (`residual-reviewed`, `decision-reviewed`; 1 to 2,000).
- **Envelopes:** post-release rows' `changes` is 16's `{ schemaVersion: 1, fields }` plus `actorPart` (`treatment-owner`, `risk-owner`, `executive-approver`, `control-owner`, `security-analyst`). `release-baseline` uses `{ schemaVersion: 1, baseline: { risk, controlImplementations: [{ documentId, controlStatus, implementedDate, effectivenessRating, evidence, reviewDate }] } }`, relation values as `{ documentId, label }` captured at release, parsed by `parseReleaseBaseline` (null on any deviation, the 06.8 posture).
- **Status changes:** every stored-status change is its own `status-derived` row: source `post-release` with the acting person inside an act, `scheduled-run` with no actor in a run.
- **Readers:** Security Analysts read the whole history (16 D-21). The risk's people read the rows from the baseline onwards whose source is `post-release` or `scheduled-run`, with names resolved as their own read allows (19.1 D-16's rule), and never the pre-release rows (17.2 D-15 stands). No gate reads the history; the only read of a value is the released reads' baseline.
- **The contract (ruling 5):** the specification's closed `RiskHistoryEvent.kind` and `.sourceKind` enums gain the fourteen kinds and the two sources in the same commit as the backend and web lists (20-03), in Phase 18 ruling 8's form: a stored value off the contract is still served as `unrecognised`, so no audit row reads "Change recorded" and none is hidden. A `status-derived` row that neither enters nor leaves Overdue reads `Treatment status set to {label}` (20-UI-SPEC pilot amendment 4).

## Owner Views and Refusals

**"My risks and treatments" (D-20)**, for every actor, analysts included (17 D-28's rule), scoped by Strapi at `/api/v1/my_risks`:

- every released risk on which the viewer holds a part: open by default, closed under a filter, each with its parts, residual rating, progress and status, resolve date, due state and decision review state;
- from an assessment's gate on (17 D-23), the viewer's own risks before release, as risk owner or executive approver, with their stage and the acts awaiting them from 17.1's decision state, each linking to 17.1's decision view;
- closed filters for part, "needs your action" (pending decision acts, overdue and due-soon treatments the viewer owns, and reviews due), due state, status and stage, with search, sort and pagination (25 a page by default, at most 100);
- its summary (`/api/v1/my_risks/summary`) for the Requestor Home's "Needs your action" (Phase 11 D-19, D-20) and the sidebar count under My work (Phase 11 D-13, D-10); 17.1 D-50's decision items stay as they are, so nothing counts twice;
- its export (`/api/v1/my_risks/export`) through Phase 19's module, authorised by the owner list's own predicate (the Phase 19 amendment);
- a treatment or control owner who is not a participant reads only their own risks (G-12).

**The owner risk page** (`/api/v1/my_risks/{riskId}` and its history) shows the owner projection (the risk fields of 17 D-25 and 17.1 D-47, the decision block, 18 D-22's override reasons, never analyst-only facts), the tracking facts, notes, evidence and post-release history, and the acts the server allows the viewer. The web shows only those acts; controls a viewer may not use are not drawn (X-62).

**Refusals (D-21).**

- Anyone who cannot read the risk at all (an unrelated user, a former owner, anyone naming a missing risk) gets 404, the refusal a missing record gets, on every owner read, act, evidence route and history read, with persistence unchanged.
- A participant who reads the released record but holds no part on that risk gets 403 `NOT_RISK_PERSON` on the tracking routes, because a 404 would be untrue (17 D-24's and 19 D-15's reasoning; the Phase 20 amendment to `phase-17-participant-read.md`).
- The released view offers "Track this risk" only on the viewer's own risks.

**Refusal order on every Phase 20 act** (research Pitfall 7): 404 (cannot read) → 403 (grant, part, authority, G-1, G-11's `OWN_REQUEST`) → 400 (body) → 409 (state, including G-11's `ACTOR_IS_*`).

## Registers by Type and Where Reference Data Is Used

**Type, division and business unit (D-22),** joined through the request:

- the Risk Register's rows, closed filters and sort (with "Not set" for an empty type), and Phase 19's register export with no export work;
- the review queue's filter (it already shows the type), and the risk assessment lists' column and filter; Phase 18's column chooser offers division and business unit;
- the risk-exposure and assessment-throughput reports' breakdown by type and filters for type, division and business unit, and the analyst Home's exposure figures by type, each opening its filtered register (X-10); division and business unit stay filters, not breakdowns, while they are free text;
- the register's new filters for control, Risk Type, decision review state and progress, and the queue's system and asset filters.

**Suggestions (D-22).** One read, `GET /api/v1/request_field_suggestions`, returns the distinct trimmed values in use for a field (`division` or `businessUnit`), case-folded and bounded (`q` 1 to 100 characters, at most 8 values), for the request form, the filters and the column chooser (X-67). Security Analysts get every value; every other caller gets only the values on requests they raised, so no Requestor learns of another's request. Phase 22's Admin lists replace it (decision 1).

**Register views (D-23).** Phase 18's `CsrmSavedView` gains the view key `risk-register` (the Phase 20 amendment to `phase-18-saved-views.md`). A definition holds the register's columns, sort and filters, parsed by the register's own closed query parser, so a view never grants data. The built-in views, in code, are `standard`, `project`, `bau` and `accepted-risks` (released, open and Accept, with the decision's decider, authority and review date, and the review state; ASSESS-20 criterion 3, 17.1 D-52). Who may share a register view stays in Phase 18's one place (`savedViewSharePolicy`), for Phase 22.

**Used in and usage counts (D-24).** Each Information System, Information Asset, Control and Risk Type detail page shows a "Used in" panel (X-65), and each of their lists shows usage counts:

- systems and assets: the requests in the analyst's scope (never drafts, Phase 11's `queue=all`), and the risks impacting them by residual rating, released and open, with those under assessment shown separately (decision 11);
- controls: control implementations by status, and the risks holding them;
- Risk Types: the type's risks by residual rating.

Every figure opens its filtered list with an equal total (X-10); control implementation figures open the register filtered to the risks holding them, saying so (Phase 11 D-36). The usage reads are analyst reads in their Administration Functions (19 D-13's pattern), so Phase 22's re-grant moves them together.

## Operations, Functions, Reasons and Bounds

**Operations (D-03).** In `CSRM_RISK_TRACKING_OPERATIONS` (`apps/backend/src/api/csrm-risk/operations.ts`) unless stated:

| Group | Operation | Literal |
| --- | --- | --- |
| Owner reads | `listMyRisks` | `GET:/api/v1/my_risks` |
| | `myRisksSummary` | `GET:/api/v1/my_risks/summary` |
| | `exportMyRisks` | `GET:/api/v1/my_risks/export` |
| | `getMyRisk` | `GET:/api/v1/my_risks/{riskId}` |
| | `getMyRiskHistory` | `GET:/api/v1/my_risks/{riskId}/history` |
| Treatment acts | `setTreatmentProgress` | `PUT:/api/v1/risks/{riskId}/treatment/progress` |
| | `addProgressNote` | `POST:/api/v1/risks/{riskId}/treatment/notes` |
| | `completeTreatment` | `POST:/api/v1/risks/{riskId}/treatment/completion` |
| | `reopenTreatment` | `POST:/api/v1/risks/{riskId}/treatment/reopening` |
| | `changeTreatment` | `PATCH:/api/v1/risks/{riskId}/treatment` |
| Evidence (`CSRM_TREATMENT_EVIDENCE_OPERATIONS`, `apps/backend/src/api/csrm-treatment-evidence/operations.ts`) | `list` | `GET:/api/v1/risks/{riskId}/evidence` |
| | `upload` | `POST:/api/v1/risks/{riskId}/evidence` |
| | `download` | `GET:/api/v1/risks/{riskId}/evidence/{evidenceId}/content` |
| | `setRemoval` | `PUT:/api/v1/risks/{riskId}/evidence/{evidenceId}/removal` (`{ data: { removed: boolean } }`, `TreatmentEvidenceRemovalRequest`) |
| Analyst acts | `closeRisk` | `POST:/api/v1/risks/{riskId}/close` (catalogued, served from 20-08) |
| | `reopenRisk` | `POST:/api/v1/risks/{riskId}/reopen` |
| | `recordResidualReview` | `POST:/api/v1/risks/{riskId}/residual_reviews` |
| | `recordControlDelivery` | `PUT:/api/v1/risks/{riskId}/control_implementations/{controlImplementationId}/delivery` |
| Decision review | `reviewDecision` | `POST:/api/v1/risks/{riskId}/decision_reviews` |
| Suggestions and usage (`CSRM_ADMINISTRATION_OPERATIONS`) | `listRequestFieldSuggestions` | `GET:/api/v1/request_field_suggestions` |
| | `getInformationSystemUsage` | `GET:/api/v1/information_systems/{informationSystemId}/usage` |
| | `getInformationAssetUsage` | `GET:/api/v1/information_assets/{informationAssetId}/usage` |
| | `getControlUsage` | `GET:/api/v1/controls/{controlId}/usage` |
| | `getRiskTypeUsage` | `GET:/api/v1/risk_types/{riskTypeId}/usage` |

That is 24 served operations, the close among them. The registers, queue, lists, reports and dashboard gain parameters and fields on their existing operations (D-22, D-23), whose grants are unchanged. Release and close (17.1 D-42) gains one write, the `treatment-assigned` notification, and nothing else. The reminder run has no operation (record 2).

**Routes (form 8; ruling 6).** Every new route names `config: { auth: { strategies: ["idambox-keycloak"] }, policies: [...] }`. The treatment, evidence, analyst, review and owner routes go in new route files under `apps/backend/src/api/csrm-risk/routes/` and `apps/backend/src/api/csrm-treatment-evidence/routes/`, and the four usage reads and the suggestions in the new `apps/backend/src/api/csrm-administration/routes/reference-usage.ts`, so none lands in the 20 route files lms's `02-07-PLAN.md` counts.

**Functions (D-02).** In both catalogue copies, byte-identical, never granted to `role.security_analyst_agent`:

| Function | Name | Roles | FunctionAPIs |
| --- | --- | --- | --- |
| `function.risk_register.my_risks_api` | My Risks and Treatments API | `role.requestor`, `role.security_analyst` | `.api.01` to `.api.05`: the five owner reads |
| `function.risk_register.treatment_api` | Treatment Tracking API | same | `.api.01` to `.api.05`: the five treatment acts |
| `function.risk_register.treatment_evidence_api` | Treatment Evidence API | same | `.api.01` to `.api.04` |
| `function.risk_register.decision_review_api` | Decision Review API | same | `.api.01` |
| `function.risk_register.post_release_api` | Post-Release Risk Review API | `role.security_analyst` only | `.api.01` Close Risk (moved from `function.risk_register.risk_details.api.05`, name and URL kept, description corrected above), `.api.02` Reopen Risk, `.api.03` Record Residual Review, `.api.04` Record Control Delivery |
| `function.risk_assessment_requests.field_suggestions_api` | Request Field Suggestions API | `role.requestor`, `role.security_analyst` | `.api.01` |
| `function.administration.information_system_details`, `information_asset_details`, `control_details`, `risk_type_details` | (existing) | (existing) | `.api.03` each: the four usage reads |

The post-release Function's four literals and the four usage literals join `HUMAN_ANALYST_ONLY_OPERATIONS` (65 to 69 at 20-08, 73 at 20-12). Every new literal joins `SERVICE_IDENTITY_REFUSED_OPERATIONS`. No new IdamBox Role. One catalogue design note, note 19, starts `Phase 20 ` and names every Phase 20 Function: 20-06 adds it with the first Function, and later plans add theirs to it. The web gains the owner capability `my-risks:read`, anchored to the owner list (ADR 0004; 19.1 D-37's pattern), granted in development to every role; it shows navigation only and authorises nothing.

**Reasons (D-03 item 10)**, joining Phase 10's closed vocabulary in `apps/backend/src/csrm/conflict-reasons.ts`:

- new 400: `TREATMENT_EVIDENCE_REQUIRED`;
- new 403: `NOT_RISK_PERSON`, `TREATMENT_FIELD_NOT_PERMITTED`, `TREATMENT_ACT_NOT_PERMITTED`;
- new 409: `RISK_NOT_RELEASED`, `TREATMENT_NOT_TRACKED`, `RISK_CLOSED`, `RISK_NOT_CLOSED`, `TREATMENT_CHANGED` (with `TreatmentConflictResponse`), `TREATMENT_COMPLETE`, `TREATMENT_NOT_COMPLETE`, `COMPLETION_UNDO_UNAVAILABLE`, `ACTOR_IS_TREATMENT_OWNER`, `REVIEW_NOT_APPLICABLE`, `REVIEW_NOT_DUE`, `REVIEW_AUTHORITY_MISSING`, `CONTROL_DELIVERY_NOT_ALLOWED`;
- reused: `OWN_REQUEST` (13), `ASSESSMENT_NOT_MUTABLE` (16), `ASSESSMENT_CHANGED` (BB-03's moved request), `OWNER_NOT_ELIGIBLE`, `ACTOR_IS_RISK_OWNER` (17), `ACTOR_IS_EXECUTIVE_APPROVER`, `DECISION_NOT_PERMITTED` (17.1), Phase 14's file reasons (`ATTACHMENTS_CLOSED` for evidence after closure), Phase 18's `SCALE_VALUE_INVALID`, `RATING_SCALE_VALUES_REQUIRED` and `RATING_OVERRIDE_REASON_REQUIRED`.

The web words them as 20-UI-SPEC §15's family Y, in its own module `lib/api/treatment-refusal-copy.ts` (pilot amendment 2).

**Bounds.**

| Value | Bound |
| --- | --- |
| Progress note, evidence statement | 1 to 2,000 characters |
| Reasons (reopen, change, close, reopen risk) | 1 to 500 characters |
| Rationales (residual review, decision review) | 1 to 2,000 characters |
| A new resolve date | after the rule's today, within 17.1 D-28's five-year horizon |
| Completion Undo | by the completer, within 120 seconds of `treatmentCompletedAt` |
| `my_risks` pages | 25 by default, at most 100 |
| History pages | Phase 16's 25 and 100 |
| Suggestions | `q` 1 to 100 characters, at most 8 values |
| Evidence | Phase 14's 25 MB per file and 20 active files per risk |
| Decision review opening | seven days before its date (the reminder policy's lead) |

## Write Discipline

- Progress and completion are written only by the treatment acts.
- `treatmentStatus` is written only by the rule, in the run and in the acts, never from a body.
- The closure facts (`closureDate`, `closedBy`, `closureReason`) are written only by close and reopen.
- The review facts (`decisionReviewDate`, `decisionReviewOutcome`, and the exception's `exemptionReviewDate` on a confirmation) are written only by the review act; the exception's end only by the residual review and closure.
- The baseline is written once per risk, by the first post-release change.
- `csrm_treatment_evidence` is written only by its operations and Phase 14's scan pipeline.
- The history is append-only: no row is edited or deleted.
- Every post-release writer's fields are within `RELEASE_TRACKED_RISK_FIELDS`; a static test proves no other module writes them on a released risk.
- No AI path reads or writes tracking facts, notes or evidence, and none reaches an AI context. AI output never releases, closes or confirms anything.

## What This Extension Does Not Add

- A risk lifecycle status beyond the JDL's: open and closed are `closureDate`, and withdrawn is Phase 16's.
- A decision after release: decisions stay frozen, and a decision review renews or ends a standing one without a new row.
- Approval of resolve-date or plan changes by an executive approver.
- Control implementations added or removed after release.
- Reassignment of the risk owner or the executive approver after release.
- AI on evidence, notes or tracking.
- Deletion of a risk, a note, a history row or an evidence file.

## Audit Semantics and Limitation

The completion, closure and review facts on `CsrmRisk` hold the latest values only. The full sequence (every progress set, note, completion, reopening, change, status change, evidence act, review, closure and reopening, with its actor, part and reason) is in the append-only risk history, which is the audit record. The baseline records the released state once, so the released record can always be read as released. A file's bytes are retained with its risk record; its removal is soft and attributed. The stored `treatmentStatus` is a cache of the rule, kept current by the run and the acts; every read derives it, so the column never decides anything.

## Migration

None. The changes are additive: Strapi's schema sync adds the eight columns, the two link tables and `csrm_treatment_evidence` with its link tables, and `apps/backend/database/migrations/` stays empty (the 06.1 to 18 precedent). Earlier releases read as D-06, D-07 and D-17 say: no baseline means unchanged since release, progress reads from the stored status, and the review date from the decision rows. The proof boots a fresh test database. The content-type freeze check since the base lists exactly the `csrm-risk`, `csrm-treatment-evidence` and `csrm-reminder-delivery` schema files, and the generated types change only in `apps/backend/types/generated/contentTypes.d.ts`, committed by 20-03. The operator's development database shows the changes after the orchestrator's next Strapi start.

## Dated Amendments

Each is one `Phase 20 amendment (DATE): {title}` section appended to its record, with its own `### Affected Workstreams`, approved with this record:

- `phase-07-derived-insights.md` (2026-10-01): the treatment due state after release; items 1 and 6 amended.
- `phase-14-request-attachments.md` (2026-10-01): the pipeline's second holder, `CsrmTreatmentEvidence`.
- `phase-16-risk-withdrawal-and-history.md` (2026-10-01): post-release history, its kinds, sources and null actor, the baseline row, the owner read, and (ruling 5) the specification's widened enums.
- `phase-17-participant-read.md` (2026-10-01): the released reads overlay the baseline, and `NOT_RISK_PERSON`.
- `phase-17.1-release-and-close.md` (2026-10-01): `treatment-assigned` at release and close, the exception after release, the decision block through the baseline.
- `phase-17.1-acceptance-rounds-and-decisions.md` (2026-11-23, ruling 16): decision reviews after release.
- `phase-18-saved-views.md` (2026-10-01): the `risk-register` view key.
- `phase-18-risk-scales-and-rating-override.md` (2026-11-23, ruling 16): the residual review after release through the one rating rule.
- `phase-19-exports-and-export-log.md` (2026-10-01): the owner list export, the released baseline, and (ruling 11) the released export's two override-reason columns.
- `phase-19.1-notifications.md` (2026-10-01): reminders and post-release kinds, written by record 2.

## Affected Workstreams

`apps/backend` is shared by every workstream (`.planning/PROJECT.md`, "GSD Workstreams", "The shared backend"): `csrm` (`apps/csrm`), `lms` (`apps/lms`), `iam` (a platform workstream with no application: the midPoint identity engine and Strapi SCIM) and `demo` (a platform workstream; its showcase scenarios under `apps/csrm/e2e/showcase/`).

The five greps, each run on 2026-11-23 from the repository root at `13f5f02f` (the pilot's base plus the base's record commit only, so its code equals the base's):

- **Grep A**, the shared files Phase 20 changes:
  - `grep -rlE "csrm-authorization|idambox-csrm-role-function-api-catalogue|served-operations|specification\.json|strapi-http-harness|contract-catalogue|lms-transport-identity|authorization-matrix|platform/mailer|contentTypes\.d\.ts" .planning/workstreams/iam/` printed 34 files (exit status 0).
  - The same pattern over `.planning/workstreams/lms/` printed 156 files (exit status 0).
  - The same pattern over `.planning/workstreams/demo/` printed 1 file (exit status 0): `.planning/workstreams/demo/phases/01-production-images-and-base-compose/01-REVIEW.md`, demo's review of its production images, which names a shared file and no Phase 20 name.
- **Grep B**, Phase 20's own names: `grep -rlE "csrm-treatment-evidence|csrm-reminder-delivery|my_risks|treatment/progress|decision_reviews|residual_reviews|PHASE20_CONTRACT_DELTA|phase20-contract-before|phase-20-" .planning/workstreams/iam/` printed nothing (exit status 1), and the same pattern over `.planning/workstreams/lms/` and `.planning/workstreams/demo/` printed nothing (exit status 1 each).
- **The direct callers** outside `apps/csrm` and `apps/backend/src/api/csrm-*`: `git grep -lE "api/v1/(my_risks|request_field_suggestions|risks/[^ ]*/(treatment|evidence|close|reopen|residual_reviews|decision_reviews))" -- apps packages docker scripts ':!apps/csrm' ':!apps/backend/src/api/csrm-*'` printed 3 files (exit status 0), all csrm-owned: `apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json` (the bootstrap catalogue copy's Close Risk URL), `apps/backend/tests/fixtures/catalogue/pre-phase-19-catalogue.json` (a frozen catalogue fixture) and `apps/backend/tests/served-operations.integration.test.ts` (the close's unserved reason, which 20-08 deletes).
- **The mailer's owners and callers:** `git log --format='%an' -- apps/backend/src/platform/mailer | sort -u` printed `vanbui` (1 line, exit status 0), and `git grep -l "platform/mailer" -- apps/backend/src` printed 1 file, `apps/backend/src/lms/exam/token-service.ts` (exit status 0). Record 2 states their reach.
- **The showcase's reads of the labels Phase 20 changes:** `grep -rlE "Not Started|In Progress|Your own requests|No target date" apps/csrm/e2e/showcase/` printed nothing (exit status 1).

Against the planning-time results (2026-11-23, at `cffaa3f2`), grep B, the direct callers, the mailer's owners and caller and the showcase grep are unchanged. No other workstream names a Phase 20 name, no direct caller another workstream owns names a Phase 20 path, and no new mailer caller appears, so nothing here is a stop.

Each position, for the pilot's approval:

1. **Who reads what.** `csrm` is the only workstream whose application reads the tracking facts, the evidence, the reminders, the owner views, the registers by type and the usage reads, and the only caller of this record's operations. `lms` reads the shared contract through its transport tests, the catalogue digests and its generated client (positions (3) to (5)), and owns the shared mailer (record 2). `iam` reads the catalogue's roles and the SCIM paths; Phase 20 adds no role and changes no iam file or behaviour, and iam does not use the mailer (F-I13). `demo`'s showcase reads none of the labels Phase 20 changes (the showcase grep); any later hit is disclosed for demo to update in its own workstream.
2. **The shared files Phase 20 changes:** `apps/backend/src/policies/csrm-authorization.ts` (the new literals in `HUMAN_ANALYST_ONLY_OPERATIONS` and `SERVICE_IDENTITY_REFUSED_OPERATIONS`); both catalogue copies, `docs/references/idambox-csrm-role-function-api-catalogue.json` and `apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json`, byte-identical (the six Functions, the four `.api.03` usage reads, the Close Risk move and description, note 8's sentence and note 19); `docs/references/specification.json` (the 24 operations, their schemas, the reasons, the widened history enums, the new parameters and fields); `docs/references/served-operations.json` (regenerated); the harness `apps/backend/tests/helpers/strapi-http-harness.ts` (two UIDs and fixture helpers, additive); `apps/backend/tests/fixtures/authorization-matrix.ts` (rows over the existing seven `MatrixActor` values only); `apps/backend/tests/authorization-matrix.integration.test.ts` (the human-analyst-only count from 65 to 69 at 20-08 and 73 at 20-12, each with its history line); `apps/backend/tests/served-operations.integration.test.ts` (the close's unserved reason removed); `apps/backend/tests/contract-catalogue.integration.test.ts` (position (4)); and `apps/backend/tests/lms-transport-identity.unit.test.ts` (position (3)). `apps/backend/config/plugins.ts`, `apps/backend/config/middlewares.ts` and `apps/backend/src/platform/mailer/` are unchanged. Every change is additive: existing endpoints, grants, reasons and readiness keys keep their meaning.
3. **lms's raise** (form 8). In `apps/backend/tests/lms-transport-identity.unit.test.ts`, the settings count stays 133: every Phase 20 route sits in a new route file lms's 02-07 does not count, and names `strategies: ["idambox-keycloak"]`. The non-SCIM served count rises from 171 to 195 in five steps: 20-06 to 176 (the five treatment acts), 20-07 to 180 (the four evidence routes), 20-08 to 185 (the four analyst acts and the decision review), 20-09 to 190 (the five owner reads) and 20-12 to 195 (the suggestions and the four usage reads), with no other line changed. `apps/backend/tests/lms-transport-contract.unit.test.ts` is never edited. Each raising plan's summary records both new values for the pilot to carry to lms. In sum: the settings count stays 133; the non-SCIM served count from 171 to 195 is raised in these five steps only; and, in the matrix, the human-analyst-only count from 65 to 73 is raised at 20-08 (69) and 20-12 (73) only.
4. **The contract delta** (form 7). One closed `PHASE20_CONTRACT_DELTA` (`designNoteIndex: 19`, prefix `Phase 20 `) and its before-image `apps/backend/tests/fixtures/phase20-contract-before.json`, in `apps/backend/tests/contract-catalogue.integration.test.ts`, the test that holds iam's and lms's digests. 20-03 creates them with the specification's widened history enums (ruling 5), and each later contract plan extends them in the same commit as its change; Phase 20's restoration runs innermost, inside Phase 18's. The before-image holds every key that exists at the base, that Phase 20 modifies, and that no earlier delta restores, copied from the base by script. The catalogue edits the strip reverses are 20-08's Close Risk move with its description and note 8's sentence, 20-10's `SavedView.viewKey` value at its three sites, and 20-12's four `.api.03` entries. From 20-06, `PHASE18_NOTE_18_IS_LAST` and every earlier pin Phase 18 rewired read through the 20 strip with their expected values unchanged, and `PHASE20_NOTE_19_IS_LAST` is added. `USER_BEARER_OPERATION_COUNT` stays 129 and both digests (`e8435422…`, `e35454762…`) stay byte-identical; the Phase 19.1, 17, 17.1, 17.2 and 18 deltas, their fixtures and their strips are never reopened.
5. **lms's generated client.** `apps/lms/src/lib/api/generated/schema.d.ts` is generated from the whole specification; every Phase 20 specification change adds to its drift until lms regenerates it in its own workstream. Phase 20 never edits `apps/lms`; the pilot carries the regeneration to lms.
6. **The generated Strapi types** (form 10): `apps/backend/types/generated/contentTypes.d.ts` is regenerated and committed with 20-03's schema change (the eight `CsrmRisk` attributes, `CsrmTreatmentEvidence` and `CsrmReminderDelivery`), and with no other plan's. `apps/backend/types/generated/components.d.ts` does not change.

Position (7), the shared mailer, is record 2's.

## Approval

The pilot writes the approval line; the executor never does. No schema file, catalogue entry, specification change or Strapi source change for Phase 20 lands before the pilot's dated approval of both Phase 20 records (this one and `phase-20-reminders-and-email.md`) and the ten Phase 20 amendments (D-01, G-6); plan 20-02's pure modules, which change none of them, are the only Phase 20 code before it.

Status: **approved by the pilot on 2026-11-23** (G-6). 20-PLAN-CHECK, the pilot's G-6 ruling at 20-01. The pilot checked it against the JDL (`CsrmRisk`, `CsrmTreatmentAction`, `CsrmTreatmentStatus`, the request and assessment lifecycle), `specification.json` (the operations, schemas and closed enumerations named, within `PHASE20_CONTRACT_DELTA` at note 19, with `USER_BEARER_OPERATION_COUNT` at 129 and both digests unchanged), the role-function catalogue (the Functions and FunctionAPI ids named, human-analyst-only 65 to 73), AGENTS.md (Strapi enforces every act and record scope, AI stays advisory, an unrelated Requestor gets the missing-record refusal), the shared-backend rule (the greps quoted, lms's settings 133 and served 171 to 195 disclosed, the shared mailer and its one caller unchanged), 20-CONTEXT (D-01 to D-28, with D-28 as amended and RC2-B1) and 20-UI-SPEC with its approved amendments.

## Pilot amendment (2026-11-23): the history row's reason and its actor's part

Found by 20-03's executor (its findings F1 and F2) and ruled by the pilot during execution (20-PLAN-CHECK, the pilot's rulings during execution, P20-E1). Both changes stay inside the contract surface this record already covers.

- **F1, the reason's bound.**
  - Today `RiskHistoryEvent.reason` is `maxLength: 500` in `specification.json`, and the web parses it with `.max(500)` inside a strict page schema. Phase 20's progress notes and rationales run to 2,000 characters (D-11, D-14), so one longer row would fail the whole analyst history page parse.
  - `RiskHistoryEvent.reason` becomes `maxLength: 2000`, with the web parser's bound raised to match. Both land in 20-06's commit that first writes a row whose reason can exceed 500, never later.
  - `phase17-contract-before.json` already restores `RiskHistoryEvent` whole, so no new before-image is needed. `USER_BEARER_OPERATION_COUNT` stays 129, and both digests are unchanged.
- **F2, the actor's part.**
  - Rows after release store `actorPart` inside `changes`, but the closed `RiskHistoryChanges` schema doesn't publish it, so the analyst read strips it.
  - Rather than widen `RiskHistoryChanges`, which would need a new before-image, the read serves it as an optional `actorPart` on `RiskHistoryEvent`: a closed enum of `treatment-owner`, `risk-owner`, `executive-approver`, `control-owner` and `security-analyst`, or absent. The server lifts it from the stored envelope.
  - It is additive, inside `phase17-contract-before.json`'s whole-schema restore, so no new before-image is needed. 20-09 builds it test-first, with the web parser widened in the same commit.
- **Affected workstreams:** csrm only, because history is read only by csrm's web. lms's generated client drifts with the schema until lms regenerates it, and its counts are unchanged.

Pilot amendment status: **approved by the pilot on 2026-11-23** (G-6). Written and approved by the pilot in one act, as a narrowing of record 1's own surface.

## Phase 21 amendment (2026-12-03): report scope filters on the new keys, the trend's reads and the follow-up placement

Decided in Phase 21 (21-CONTEXT D-03, D-13 and D-20; 21-PLAN-CHECK iteration 2, F-B8 and ruling 17) and written on 2026-12-03 by plan 21-01, before any code reads Phase 20's facts for a Phase 21 figure. Record 1 is `docs/contract-gaps/phase-21-stage-history.md`.

- **The report scope filters on the new keys.** Phase 20's report filters (`assessmentType`, `division`, `businessUnit`) apply to `cycle-times`, `risk-trend` and the queue's stage filters, through the request join, and never to `ai-assistance`. Division and business unit stay filters until Phase 22's lists (20 D-22).
- **The trend reads this record's history read-only.** The residual-rating trend reads the `residual-reviewed`, `risk-closed` and `risk-reopened` rows, and `closureDate`, read-only: the rating as at a month end is the `to` of the latest residual review before it, otherwise the `from` of the first later one, otherwise the live value. The development fixture's write exception for the rows it creates is the Phase 21 amendment to `phase-16-risk-withdrawal-and-history.md`.
- **Report additions on this record's facts.** `treatment-performance` gains overdue and due-soon tracked treatments by treatment owner through the one due rule (`treatment-due-state.ts`; G-16); `risk-exposure` gains accepted risks and exceptions by review state, opening the register's `Accepted risks` view.
- **The follow-up placement** (ruling 17). Of `docs/contract-gaps/phase-20-followup-amendment.md`, items 1, 2, 5 and 9 are built in Phase 21 (21-12, 21-15 and 21-16 for item 1; 21-15 for item 2; 21-09 for items 5 and 9), and items 3, 4, 6 and 7 go to Phase 22's fresh plan check; there is no item 8. Item 1 (option (a), confirmed acceptances) supersedes P20-E8's interim. Record 1's "The Phase 20 Follow-up Amendment" states the placement.
- **What does not change:** the treatment lifecycle, the one due rule, decision reviews, closure, evidence, the history's kinds and its append-only rule for every other writer.

### Affected Workstreams

- **`csrm`** is the only workstream whose application reads the treatment facts, the history or the reports.
- **`iam`, `lms` and `demo`:** record 1's four greps of 2026-12-03, at `7f275b0c` (`docs/contract-gaps/phase-21-stage-history.md`, "Affected Workstreams"): grep B, Phase 21's own names, printed nothing over any of the three (exit status 1 each), the direct callers printed nothing (exit status 1), and the showcase grep printed nothing (exit status 1).
- **This amendment's reach:** the new keys' scope parameters and the follow-up items' contract changes, inside `PHASE21_CONTRACT_DELTA` (record 1, position (4)); `PHASE20_CONTRACT_DELTA` and its fixtures are never edited.

Phase 21 amendment status: **approved by the pilot on 2026-12-03** (G-6). Approved with records 1 and 2 of Phase 21 (`phase-21-stage-history.md`, `phase-21-ai-job-history.md`) at 21-01's checkpoint; checked against this record's own surface, the JDL, `specification.json`, the catalogue and the shared-backend rule.

## Phase 22 amendment (2026-12-06): usage reads, the suggestions read and the lists

Decided in Phase 22 (22-CONTEXT; 22-PLAN-CHECK iteration 2, rulings 1 to 35) and written on 2026-12-06 by plan 22-01, before any code changes it. The re-grant is in `docs/contract-gaps/phase-22-admin-role-and-access-review.md` (record 1) and the lists in `docs/contract-gaps/phase-22-lists-risk-types-and-asset-owner.md` (record 3). This record's own text above is unchanged except as this section states.

- **The usage reads** (`.api.03` on each details Function) move with the re-grant to `requireAdministrationReadScope`: the human Security Analyst and the Admin read them; they leave `HUMAN_ANALYST_ONLY_OPERATIONS`. The Admin sees usage as plain counts with no links (X-65's plain form), because the lists they open are the analysts'.
- **The suggestions read,** `GET /api/v1/request_field_suggestions` (`function.risk_assessment_requests.field_suggestions_api`), serves human analysts only, for the recorded values that are not on the lists; it is withdrawn from every other caller.
- **Divisions and business units come from the lists** (20 D-22 superseded for new values): a request create or update setting a new value must name an active entry (`DIVISION_NOT_ON_LIST`, `BUSINESS_UNIT_NOT_ON_LIST`), and an unchanged stored value is always accepted. The register's and reports' filters stay single-value, offered as active, retired, then recorded values not on the list (rulings 26 and 33), so the query contract does not change.
- **The follow-up items** this record placed with Phase 22 are placed in `phase-20-followup-amendment.md`'s Phase 22 amendment.

### Affected Workstreams

- **`csrm`** is the only workstream whose application calls the operations this amendment changes.
- **`iam`, `lms` and `demo`:** record 1's four greps of 2026-12-06, at `1996b77b` (`docs/contract-gaps/phase-22-admin-role-and-access-review.md`, "Affected Workstreams"): grep B, Phase 22's own names, printed nothing over any of the three (exit status 1 each); the direct callers another workstream owns name no Phase 22 path or moved write; the showcase grep printed two demo scenarios, which record 1's position (1) covers.
- **This amendment's reach:** the grants on existing reads and the request rule; no URL or field another workstream reads changes.

Phase 22 amendment status: **approved by the pilot on 2026-12-06** (G-6). P22-E2 (22-PLAN-CHECK), after P22-E1's requested changes (`f79a8d906`, `97b597022`). Checked against the JDL, `specification.json` and both catalogue copies, AGENTS.md, CONTEXT.md, PROJECT.md's shared-backend rule (Affected Workstreams: csrm reads; lms counts and realm user count, iam realm re-pin after drift proof and its test exception, demo's showcase Admin persona; each notified by 22-04's notice), 22-CONTEXT and NEXT-WAVE-DECISIONS (G-3, G-20), with an independent read-only review.
