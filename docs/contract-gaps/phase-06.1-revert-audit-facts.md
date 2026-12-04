# Phase 06.1: Revert Audit Facts

## Gap

The frozen CSRM JDL defines request submission facts but no facts that describe a
successful return from a submitted workflow state to draft. It also does not
define a separate reversal-event entity. Reusing or widening ordinary request
updates would make the reversal unauditable and would weaken server-owned
workflow fields.

## Approved Compatibility Extension

`CsrmAssessmentRequest` and `CsrmQuestionnaire` each receive the same three
optional attributes. Both aggregates are independently reversible — a request
returns to draft from `submitted`, and a questionnaire returns its answer
envelopes to draft while its request is `questionnaire-in-progress` — so each
must carry its own reversal facts rather than share one record.

| Attribute | Type | Meaning |
| --- | --- | --- |
| `revertReason` | text | The mandatory trimmed reason supplied for the latest successful reversal. |
| `revertedAt` | datetime | Server-owned time of the latest successful reversal. |
| `revertedBy` | many-to-one `IdamBoxUser` | Server-derived actor who performed the latest successful reversal. |

Each field is optional so records created before this extension remain valid.
The fields are written only by the protected reversal workflow operation, in the
same transaction as the workflow state change: for a request, alongside the
cleared submission time; for a questionnaire, alongside the answer envelopes
returned to draft.

The questionnaire keeps no status attribute. Its submitted state stays derived
from its answer envelopes, so this extension adds audit facts only and does not
introduce a competing questionnaire status field.

## Audit Semantics and Limitation

These attributes persist only the most recent reversal facts. They do not form
an immutable or complete reversal-event history. A full event-history model is
explicitly deferred pending a future domain-model decision; this phase must not
introduce a competing audit entity outside the frozen JDL.

## Phase 21 amendment (2026-12-03): returns write their stage transitions

Decided in Phase 21 (21-CONTEXT D-05 and D-07; 21-PLAN-CHECK iteration 2, ruling 9) and written on 2026-12-03 by plan 21-01, before any code calls the recorder. The stage history is in `docs/contract-gaps/phase-21-stage-history.md` (record 1). This record's attributes and their latest-only semantics are unchanged.

- **A request's return to draft writes its transition.** `revertRequestToDraft` writes a `returned-to-draft` row (cause `request-returned-to-draft`) at `revertedAt`, with the reverting actor (`revertedBy`) as `enteredBy`, through `withStageRecording` inside the revert's own `withRequestLock` transaction. A refused or rolled-back revert writes no row.
- **A questionnaire's return of its answers to draft writes its transition.** `revertQuestionnaireToDraft` moves the stage from `drafting` back to `questionnaire` (cause `answers-returned-to-draft`) at the questionnaire's `revertedAt`, with the reverting actor, under `lockQuestionnaireAndRequest`: the request row, then the questionnaire row.
- **The history keeps what these facts clear.** The revert clears `submittedDate`, and these attributes keep only the latest reversal (`phase-07-derived-insights.md`, item 2). The stage history keeps every submission and return time from deployment on: a resubmitted request writes `intake` again (`request-submitted`), and time to release runs from its first `intake` row. The history records stages, not reasons: it is not the reversal-event history "Audit Semantics and Limitation" defers, and it adds no competing audit entity.
- **A returned draft keeps its rows.** The request delete refuses 409 `REQUEST_HAS_STAGE_HISTORY` when any row exists; a never-submitted draft has none and stays deletable.
- **What does not change:** the three attributes on each aggregate, their one writer, the reversal operations, their reasons and their refusals.

### Affected Workstreams

- **`csrm`** is the only workstream whose application reverts a request or a questionnaire, or reads the stage history.
- **`iam`, `lms` and `demo`:** record 1's four greps of 2026-12-03, at `7f275b0c` (`docs/contract-gaps/phase-21-stage-history.md`, "Affected Workstreams"): grep B, Phase 21's own names, printed nothing over any of the three (exit status 1 each), the direct callers printed nothing (exit status 1), and the showcase grep printed nothing (exit status 1).
- **This amendment's reach:** no attribute, operation or reason of this record changes; the rows are record 1's `csrm_stage_transitions`, and the request delete's new reason is record 1's. lms's counts do not move for it.

Phase 21 amendment status: **approved by the pilot on 2026-12-03** (G-6). Approved with records 1 and 2 of Phase 21 (`phase-21-stage-history.md`, `phase-21-ai-job-history.md`) at 21-01's checkpoint; checked against this record's own surface, the JDL, `specification.json`, the catalogue and the shared-backend rule.
