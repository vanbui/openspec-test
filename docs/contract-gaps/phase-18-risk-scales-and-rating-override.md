# Phase 18: Risk Scales and Rating Override

## Gap

Phase 18 closes UAT-008: likelihood, consequence and rating are free text today, so two analysts can rate the same risk on different words, and nothing records that a rating was chosen against the matrix. Decision 8 (`.planning/workstreams/csrm/NEXT-WAVE-DECISIONS.md`) fixes a 5 × 5 matrix with default scales and a rating derived from it, which can be overridden only with a recorded reason. The frozen CSRM JDL cannot hold that.

Two distinct facts are missing:

1. **No closed scale on the four fields.** `CsrmRisk` stores `inherentLikelihood`, `highestInherentConsequence`, `residualLikelihood` and `highestResidualConsequence` as unconstrained strings. Phase 12's `apps/backend/src/csrm/risk-scale.ts` already holds the canonical labels and the banding, but only the AI path and the appetite read them: the analyst's create and update accept any text (`parseWritableRiskFields` checks types and enumerations only).
2. **No fact for an overridden rating.** `inherentRating` and `residualRating` are stored strings with rationales, but nothing says whether a rating is the matrix's or a person's departure from it, or why. A rating that departs from the matrix without a recorded reason is an unexplained judgement in an audit record, and the deciders of Phase 17.1 decide on it (17.1 D-47: "everything a decision rests on").

The first gap is closed by API rules on the existing string fields, with no schema change. The second needs a stored fact on the risk, because the reason must survive with the rating it explains, through release, export and decision fingerprints. A new audit content type is not added: Phase 16's risk history already records every field change, and the override reason is one more field of the risk it explains.

## Approved Compatibility Extension

`api::csrm-risk.csrm-risk` gains two optional attributes (D-01). No other attribute changes type, bound or name.

| Attribute | Type | Column | Meaning |
| --- | --- | --- | --- |
| `inherentRatingOverrideReason` | `text`, optional, `maxLength: 500` | `inherent_rating_override_reason` | Why the stored `inherentRating` departs from the rating the matrix derives from the inherent likelihood and consequence. Null when the stored rating is the derived one, or when the stage has no derived rating. |
| `residualRatingOverrideReason` | `text`, optional, `maxLength: 500` | `residual_rating_override_reason` | The same fact for `residualRating`. |

- The reason is a current fact about the stored rating, not a log: the history records each change to it (Phase 16's change envelope, under the Phase 18 amendment to `phase-16-risk-withdrawal-and-history.md`).
- The four likelihood and consequence fields keep their string type, and the two ratings keep theirs. Their closed vocabularies are API rules (below), so no stored value has to change for this phase to deploy.

**Reversibility: one-way.** Two persisted columns holding audit facts: undoing them needs a data migration.

## Closed Scales on the Existing Fields

Every write path accepts, for the four fields, exactly the canonical labels of Phase 12's `risk-scale.ts`, and refuses anything else with 400 `SCALE_VALUE_INVALID` (D-20):

- **Likelihood** (`inherentLikelihood`, `residualLikelihood`): `Rare` (1), `Unlikely` (2), `Possible` (3), `Likely` (4), `Almost certain` (5).
- **Consequence** (`highestInherentConsequence`, `highestResidualConsequence`): `Insignificant` (1), `Minor` (2), `Moderate` (3), `Major` (4), `Severe` (5).
- **Rating** (`inherentRating`, `residualRating`): `Low`, `Moderate`, `High`, `Critical`.

The write paths are the risk create (`POST /api/v1/risk_assessments/{assessmentId}/risks`), the risk update (`PATCH /api/v1/risks/{riskId}`), the bulk change and the import commit (`phase-18-bulk-risk-changes-and-import.md`). They share one rule module and Phase 16's inner create and update functions, so no path has its own copy of the rule.

- **Exact labels only on the API.** The API never guesses: `rare`, ` Rare ` or `1` is refused. Other spellings, case and scores are converted only where a person's input is interpreted before it reaches the API, in paste (D-19) and in import (D-23), and each conversion is shown to the analyst before it applies (the paste preview's `Pasted as “{raw}”`; the import's review rows).
- **Null clears.** A null value clears a field, as today.
- **Unchanged values are not re-checked.** An incoming value equal to the stored one (after trimming, an empty string read as null) counts as not sent, so a form that resends a legacy off-scale value it did not change is never refused for it.
- **AI writes follow the same rule.** Phase 12's AI proposals already use the canonical labels; an AI value is still only a proposal until an analyst confirms it (Phase 12 D-10, D-21).

## The Recorded Rule for Existing Free Text

No stored value is rewritten (D-21). `apps/backend/database/migrations/` stays empty.

- **One reading function.** `risk-scale.ts` gains one function, `readScaleValue`, that reads a stored likelihood, consequence or rating as its canonical label when it equals one after trimming and case-folding, and otherwise as "not on the scale". Every reader uses it: the risk table, submission readiness, the exports and Phase 21's heat map. No reader has its own comparison.
- **Display.** A value not on the scale is shown verbatim with the marker `Not on the scale` (X-57); it is never hidden, corrected or replaced on screen.
- **Readiness.** An unreleased active risk whose stage holds a value not on the scale, or a stored rating that differs from the derived one with no override reason, is outstanding in 17.1's submission readiness under the per-risk key `ratingsFollowScale`, label `Ratings follow the scale`, after `residualRating` (the Phase 18 amendment to `phase-17.1-acceptance-rounds-and-decisions.md`). Its fixes are the matrix picker and `Use {rating}`. The analyst corrects it before submission; nothing corrects it for them.
- **Released risks keep their stored values** (decision 9). A released assessment is an immutable point-in-time record: its ratings are shown as recorded, off-scale or not, and never become outstanding.

## The Derived Rating and Its Override

The server writes each stage's rating; the web derives only to show the same result before saving (D-22). The one rule, `resolveRatingWrite` in `apps/backend/src/csrm/risk-scale.ts` (18-02, beside `readScaleValue` and `ratingsFollowScale`), applies per stage (inherent, residual) to the stage's four fields (likelihood, consequence, rating, override reason), in this order:

1. **Values.** An incoming likelihood or consequence that is not null and not exactly a canonical label, or an incoming rating that is not null and not a rating label, is `SCALE_VALUE_INVALID` on that field.
2. **Nothing sent, nothing written.** A write that carries none of the stage's four fields writes nothing to the stage, so legacy values stay.
3. **No derived rating without both inputs.** The effective inputs are the incoming values over the stored ones. When either is empty or not on the scale, an incoming non-null rating is refused with 400 `RATING_SCALE_VALUES_REQUIRED` (the cell reads `Set likelihood and consequence`); otherwise the write sets the stage's rating and reason to null, because there is no rating the matrix supports.
4. **Derivation.** With both inputs on the scale, the derived rating is the band of the likelihood score times the consequence score: 1 to 4 `Low`, 5 to 9 `Moderate`, 10 to 16 `High`, 20 to 25 `Critical` (no product of two scores from 1 to 5 falls between 17 and 19). The effective rating is the incoming rating when sent, else the derived one.
5. **An override needs its reason.** When the effective rating differs from the derived one, the reason must be 1 to 500 characters after trimming (Phase 16's reason rule), sent in the same write or already stored; an empty reason is refused with 400 `RATING_OVERRIDE_REASON_REQUIRED`, a longer one with `VALUE_TOO_LONG`. When the effective rating equals the derived one, the reason is written null: setting the derived rating removes the override. Clearing the reason with no rating in the same write sets the derived rating: clearing the reason removes the override.
6. **A changed input clears the override.** A write that changes the stage's likelihood or consequence drops the stored reason, because it explained the old inputs, and re-derives the rating unless the same write sends a rating and a new reason. The response reports each cleared override (`overridesCleared: [{ stage, reason }]`), the history row records the reason going to null in the same `changes` list as the input, and the save's Undo restores it. The edit carries the rating and its reason as bases, so it never clears an override its author did not see (D-14; `phase-18-bulk-risk-changes-and-import.md`).

- **Accepting an AI residual reassessment** (Phase 17 D-49) and a response item follow the same rule, through the same inner update.
- **Who reads the reason.** It shows beside its rating to analysts and participants (17.1 D-47) and in the released record's read (the Phase 18 amendment to `phase-17-participant-read.md`). D-22 also names the released record's export and its report; no Phase 18 plan adds the reasons there yet, so the Phase 18 amendment to `phase-19-exports-and-export-log.md` records it as an open item for the pilot to place. Its label in a list of changed fields is `Reason for overriding the inherent rating` or `Reason for overriding the residual rating` (18-UI-SPEC pilot amendment 8).
- **The overall rating** stays the analyst's conclusion, with Phase 16 D-15's hint. There is no assessment-level override.

**Reversibility: costly.** Stored ratings and reasons follow the rule from deployment on.

## Default Scale Descriptions

These are decision 8's default descriptions, in plain ISO 31000 language: one sentence for each likelihood level, and one short phrase for each consequence level in each of six areas. They are defaults the Admin can change in Phase 22 (17.1 D-58); until then they are fixed. Plan 18-06 copies them verbatim into `risk-scale.ts` (`RISK_SCALE_DESCRIPTIONS`), from where the matrix picker and the import template's `Notes` sheet show them. They describe the organisation's criteria; they do not set monetary thresholds, which are the organisation's to calibrate.

**Likelihood** (5 texts):

| Level | Score | Description |
| --- | --- | --- |
| Rare | 1 | May occur only in exceptional circumstances and is not expected in the next five years. |
| Unlikely | 2 | Could occur at some time but is not expected, perhaps once in three to five years. |
| Possible | 3 | Might occur at some time, perhaps once in one to three years. |
| Likely | 4 | Will probably occur in most circumstances, about once a year. |
| Almost certain | 5 | Is expected to occur in most circumstances, more than once a year, or is already occurring. |

**Consequence** (30 texts: five levels, each across six areas; the API keys are `financial`, `operational`, `regulatoryLegal`, `reputational`, `privacy` and `safety`):

- **Insignificant (1)**
  - Financial: A loss or cost absorbed within the business unit’s normal budget.
  - Operational: A brief disruption to a non-critical service, with no effect on customers or staff.
  - Regulatory and legal: A minor breach of internal policy, with no obligation to report.
  - Reputational: No external interest; the matter is noticed only inside the organisation.
  - Privacy: No personal information is exposed, or an exposure is contained before anyone sees it.
  - Safety: No injury, or an injury needing first aid only.
- **Minor (2)**
  - Financial: A loss or cost the division can absorb by reprioritising its budget.
  - Operational: Disruption to a service for up to one business day, handled through normal procedures.
  - Regulatory and legal: A breach of an obligation that must be recorded and corrected, with no action by a regulator.
  - Reputational: Limited local or social media attention that fades within days.
  - Privacy: Personal information about a few people is exposed internally, with no likely harm.
  - Safety: An injury needing medical treatment, with no time lost from work.
- **Moderate (3)**
  - Financial: A loss or cost that needs executive approval of unbudgeted funds.
  - Operational: Disruption to a critical service for up to a few days, or to several services, needing management to intervene.
  - Regulatory and legal: A reportable breach that leads to a regulator’s inquiry or a formal warning.
  - Reputational: Sustained regional media attention, or a complaint from a key stakeholder.
  - Privacy: Personal information is exposed outside the organisation, with possible harm to the people involved.
  - Safety: An injury causing time lost from work, or harm to several people needing treatment.
- **Major (4)**
  - Financial: A loss or cost that affects the organisation’s annual result or needs the board’s approval.
  - Operational: Loss of a critical service for a week or more, or failure of a key business process.
  - Regulatory and legal: An investigation or enforcement action by a regulator, significant penalties, or litigation.
  - Reputational: National media attention, the loss of key customers or partners, or a loss of public confidence.
  - Privacy: A notifiable data breach affecting many people, with likely serious harm.
  - Safety: Serious injury or permanent disability to one or more people.
- **Severe (5)**
  - Financial: A loss or cost that threatens the organisation’s financial viability.
  - Operational: Prolonged loss of critical services that threatens the organisation’s ability to operate.
  - Regulatory and legal: Loss of a licence or authority to operate, criminal prosecution, or a major class action.
  - Reputational: Sustained national or international attention and lasting damage to trust in the organisation.
  - Privacy: A large-scale breach of sensitive personal information, with serious harm to many people.
  - Safety: One or more deaths, or life-threatening injuries.

## The Published Scale

The analyst assessment detail publishes the scale in use as top-level `riskScale` (D-20, D-27), from one function in `risk-scale.ts`, `publishedRiskScale()`:

```text
{
  schemaVersion: 1,
  likelihoods:  [{ label, score, description }],                 // 5, scores 1 to 5, in score order
  consequences: [{ label, score, descriptions: {                 // 5, scores 1 to 5, in score order
                   financial, operational, regulatoryLegal,
                   reputational, privacy, safety } }],
  bands:        [{ rating, minScore, maxScore }]                 // Low 1-4, Moderate 5-9, High 10-16, Critical 20-25
}
```

- **The web derives only from it.** The risk table, the matrix picker and the readiness fixes label and derive with the served scale, never a hard-coded copy, and a parity test proves the web's derivation equals the server's over all 25 cells of the published scale.
- **Phase 22's seam** (17.1 D-58). Phase 22 replaces the source behind `publishedRiskScale()` and the rule module's scale with the Admin's configuration, so the table, the picker and the template reach a changed scale with no web change. A change of scale is Phase 22's to record; this record publishes `schemaVersion: 1` only.
- **Participants** read the stored values and reasons in their projection; they do not edit ratings and are not served `riskScale`.

## Write Discipline

- **One parser, one rule.** The two reasons are written only through the risk create, the risk update, the bulk change and the import commit, by the one closed parser (`parseWritableRiskFields` with `validateWritableRiskFields`) and the one rule (`resolveRatingWrite`), inside Phase 16's inner create and update functions. No other path writes them, and a static test proves it.
- **The AI never writes an override** (Phase 12 D-10). No AI proposal carries an override reason, and an AI-proposed rating becomes a stored rating only through an analyst's confirmation, under the same rule. Neither does the Security Analyst Agent, nor any caller without the human Security Analyst Role: the risk update and the risk create refuse its override reason, and its departing rating, with 403 (the Phase 18 code review amendment, R1).
- **Release writes no rating.** Release and close writes treatment fields from decisions (17.1 D-43), never a rating or a reason.
- **Every change is recorded.** Each change to a reason appears in that write's history row like any field (the Phase 16 amendment).

## What This Extension Does Not Add

- No stored vocabulary change: the four fields stay strings, and no stored value is rewritten.
- No schema change for likelihood or consequence, and no enumeration type on any field.
- No assessment-level override, and no override of the overall rating.
- No data migration: `apps/backend/database/migrations/` stays empty.
- No configurable scale: Phase 22 owns configuration (17.1 D-58).
- No new audit entity: the reason is a field of its risk, and its history is Phase 16's.

## Audit Semantics and Limitation

The override reason records why the stored rating departs from the matrix at the moment it was written, and by whom through the history row. It is the analyst's own text: CSRM records it and never judges it. A rating stored before this phase that differs from the matrix has no reason, because none was asked for; it is shown as recorded and is outstanding for submission until an analyst either uses the derived rating or records a reason. The history is append-only, so a reason later cleared stays readable in the history.

## Migration

Additive. Strapi's schema sync creates the two nullable columns on `csrm_risks`; `apps/backend/database/migrations/` stays empty (the 06.1, 06.8, 12, 16, 17 and 17.1 precedent). Existing risks read null reasons, and their free text reads under "The Recorded Rule for Existing Free Text". The proof boots a fresh test database. `apps/backend/types/generated/contentTypes.d.ts` is regenerated and committed with 18-04's schema change only (18-PLAN-CHECK form 10). The operator's development database shows the columns after the orchestrator's next Strapi start.

## Dated Amendments

Written on 2026-11-19 by plan 18-01 with this record, each in its own record with its own `### Affected Workstreams` and its own approval line:

- **`phase-17-participant-read.md`**, "Phase 18 amendment (2026-10-01): override reasons": both reasons join the participant projection and the released projection, beside their ratings; AI values awaiting confirmation stay out (17 D-26).
- **`phase-17.1-acceptance-rounds-and-decisions.md`**, "Phase 18 amendment (2026-10-01): bulk edits, imports and the fingerprint": decision scope v2 adds both reasons; version 1 stays computable, so the new version voids nothing on its own (17.1 D-37); `ratingsFollowScale` joins submission readiness; bulk saves and imports pass the one guard and the transition.
- **`phase-17.2-contest-points.md`**, "Phase 18 amendment (2026-11-17): override reasons in the participant field set, the history's review-log kind and its between groups": the inherent and residual rating targets' `covers` gain their stage's reason under field set 2; field set 1 is frozen and both stay computable.
- **`phase-17.1-review-and-peer-approval.md`**, "Phase 18 amendment (2026-11-17): bulk saves and imports in the review log": review scope v2 adds both reasons, and a stored review reads under either version.

`phase-18-bulk-risk-changes-and-import.md` carries the amendments to the Phase 16 and Phase 19 records.

Written on 2026-11-22 by Phase 18's post-execution pass (18-PLAN-CHECK E-11), in this record after "Approval", with its own `### Affected Workstreams` and its own status line:

- **"Phase 18 code review amendment (2026-11-22, proposed): rating overrides are a human Security Analyst's (R1)"**: the Security Analyst Agent, and any caller without the human Security Analyst Role, can't set or change a rating override or its reason on the risk update or the risk create (403).

`phase-18-bulk-risk-changes-and-import.md` carries the code review amendments R2 to R5.

## Affected Workstreams

`apps/backend` is shared by every workstream (`.planning/PROJECT.md`, "GSD Workstreams", "The shared backend"): `csrm` (`apps/csrm`), `lms` (`apps/lms`), `iam` (a platform workstream with no application: the midPoint identity engine and Strapi SCIM) and `demo` (a platform workstream; its showcase scenarios under `apps/csrm/e2e/showcase/`).

The three greps of 2026-11-19, their commands and their results are quoted in full in `phase-18-bulk-risk-changes-and-import.md`, "Affected Workstreams": grep A printed 36 files over `.planning/workstreams/iam/` and 148 over `.planning/workstreams/lms/` (exit status 0 each) and nothing over `.planning/workstreams/demo/` (exit status 1); grep B, Phase 18's own names (`RatingOverrideReason` among them), printed nothing over any of the three (exit status 1 each); the direct callers printed nothing (exit status 1).

This record's reach, by the positions record 3 states:

1. **Who reads what.** `csrm` is the only workstream whose application reads the override reasons, the published scale or the readiness key `ratingsFollowScale`. `lms` reads the shared contract through its transport tests, the catalogue digests and its generated client. `iam` reads the catalogue's roles, the SCIM paths and the `strapi::body` configuration (`apps/backend/tests/iam-scim-boundary.unit.test.ts` :70, :81); this record changes none of them, and no iam file or behaviour changes. `demo`'s `apps/csrm/e2e/showcase/02-assessment.spec.ts` reads no rating rule of this record; its breakage by 18-17 is disclosed in record 3.
2. **The shared files this record's changes reach:** `docs/references/specification.json` (the two reasons on the risk projections, `RiskScale` and the readiness key), `docs/references/served-operations.json` (regenerated; no new operation from this record), `apps/backend/src/policies/csrm-authorization.ts`, the harness `apps/backend/tests/helpers/strapi-http-harness.ts`, `apps/backend/tests/authorization-matrix.integration.test.ts`, `apps/backend/tests/contract-catalogue.integration.test.ts` and `apps/backend/tests/lms-transport-identity.unit.test.ts` are Phase 18's shared files as record 3 lists them; this record adds no operation, Function, grant or route, so it moves no lms count and no matrix pin of its own.
3. **lms's counts:** unchanged by this record (record 3, position (3)).
4. **The contract delta:** `RiskScale`, `RiskControlSummary` and the before-image of `AssessmentRiskListItem` (`apps/backend/tests/fixtures/phase18-contract-before.json`, the released projection 18-06 widens) join `PHASE18_CONTRACT_DELTA` in 18-06's contract commit; `USER_BEARER_OPERATION_COUNT` stays 129 and both digests stay byte-identical (record 3, position (4)).
5. **lms's generated client** drifts with every specification change until lms regenerates it (record 3, position (5)).
6. **The generated Strapi types:** `apps/backend/types/generated/contentTypes.d.ts` gains the two reasons on `csrm-risk` in 18-04's commit, and no attribute type changes (record 3, position (6)).

## Approval

The pilot writes the approval line; the executor never does. No schema file, catalogue entry, specification change or Strapi route change for Phase 18 lands before the pilot's dated approval of the three Phase 18 records (this one, `phase-18-saved-views.md` and `phase-18-bulk-risk-changes-and-import.md`) and the seven Phase 18 amendments, to the Phase 16, 19 (import tolerance; exports), 17, 17.1 (acceptance; review) and 17.2 records (D-01, G-6). Plan 18-02 adds pure modules only, and plan 18-03 changes the web only.

Status: **approved by the pilot on 2026-11-19** (G-6). The pilot checked the two one-way override-reason columns, the closed scales on every write path, the derive, override, clear and remove order, and riskScale v1's bands. Executor decisions 5 and 6 (no monetary thresholds; Critical published as 20–25) are confirmed. D-22's open item, the reasons in the released export and the A4 report, is placed in Phase 20 by the pilot's G-6 ruling (18-PLAN-CHECK).

## Phase 18 code review amendment (2026-11-22, proposed): rating overrides are a human Security Analyst's (R1)

Found by Phase 18's code review (`.planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-REVIEW.md`, BS-03, Warning) and approved in principle by the pilot's execution ruling E-11 (18-PLAN-CHECK, R1), which asks for this text before anything is built. It amends "Write Discipline". Its "The AI never writes an override (Phase 12 D-10)" holds for AI proposals, which never carry a reason. It does not hold for the Security Analyst Agent: the risk update and the risk create stay granted to `role.security_analyst_agent` for its other edits, and only `executiveApprover` is refused to it there (Phase 17.1 code review BA-01). So the agent can write an override reason and store a rating that departs from the matrix, a judgement deciders rely on (17.1 D-47) and AGENTS.md keeps a person's.

- **Who.** A caller the policy admits to `PATCH /api/v1/risks/{riskId}` or `POST /api/v1/risk_assessments/{assessmentId}/risks` without the human Security Analyst Role can't set or change a rating override or its reason. Today that is the Security Analyst Agent; the rule covers any non-human caller. The fact is `humanAnalyst`, which the controller computes from the resolved IdamBox User (`isHumanSecurityAnalyst`), never from the request.
- **The refusal.** 403 with the API sentence `CSRM rating overrides require a human Security Analyst.`, in the established human-only form (`CSRM executive approver naming requires a human Security Analyst.`, `CSRM risk table changes require a human Security Analyst.`). Like the executive-approver refusal, it carries no `details.reason`. Nothing is written.
- **Decided on the body, before any lock or read.** A body that carries `inherentRatingOverrideReason` or `residualRatingOverrideReason`, `null` included (as the executive-approver refusal treats its field), is refused beside `assertHumanExecutiveApproverNaming`, on both operations. On the create this is the whole rule: a create resolves against an empty risk, so a departing rating with no reason in its body is already 400 `RATING_OVERRIDE_REASON_REQUIRED`.
- **Decided by the one rule, on the update only.** The body can't decide one case: a departing rating sent with no reason, which rule 5 accepts on the strength of a reason already stored (a person's). `resolveRatingWrite` resolves it against the stored risk inside the assessment's lock. A non-human caller's write whose resolution would write a non-null override reason is refused with the same 403, after the rule's own 400s and before anything is written. That moves a person's override to another departing rating, so it is "changing a rating override". It is the one refusal of this amendment that runs after the lock and the risk read. The analyst scope is role-wide, so the order reveals nothing the caller can't already read.
- **What stays allowed** for a non-human caller: every edit that leaves no override of its own.
  - A changed likelihood or consequence that clears a stored override. Rule 6 drops the reason, re-derives the rating and reports it in `overridesCleared`.
  - Sending the derived rating. Rule 5 writes the reason null.
  - A write that carries none of a stage's four fields.
  - A stored departing rating resent unchanged, which the rule reads as not sent.
- **Unchanged.** The human Security Analyst's paths, the bulk save and the import commit (human-only by grant), and AI proposals (`ai-run` sources, confirmed by an analyst under the same rule).

The record's Write Discipline bullet then reads: "**The AI never writes an override** (Phase 12 D-10). No AI proposal carries an override reason, and an AI-proposed rating becomes a stored rating only through an analyst's confirmation, under the same rule. Neither does the Security Analyst Agent, nor any caller without the human Security Analyst Role: the risk update and the risk create refuse its override reason, and its departing rating, with 403 (the Phase 18 code review amendment, R1)."

**The specification.** Only the two operations' `403` responses change. Today each is `$ref: #/components/responses/AssessmentForbidden` ("The signed-in identity is not authorised for this operation"). Each becomes an inline response with the same schema, `AssessmentWorkflowErrorResponse`, and the description "The signed-in identity is not authorised for this operation, or (Phase 18 code review R1) a caller without the human Security Analyst Role sets or changes a rating override or its reason: CSRM rating overrides require a human Security Analyst.". These are the `patch` 403 of `/v1/risks/{riskId}` and the `post` 403 of `/v1/risk_assessments/{assessmentId}/risks`. The shared `AssessmentForbidden` response and its other users are unchanged.
- No schema, reason, operation, route, Function, FunctionAPI or grant changes, and the catalogue is unchanged.
- Both paths are restored whole by `apps/backend/tests/fixtures/phase17-1-contract-before.json`, so `PHASE18_CONTRACT_DELTA` takes no new key and no before-image. `USER_BEARER_OPERATION_COUNT` stays 129, and the iam- and lms-owned digests stay byte-identical.

**The proof, test-first, once approved**, in `apps/backend/tests/risk-scale-rules.integration.test.ts`, as `harness.identities.serviceAnalystAgent`:
- the PATCH `{ inherentRating: "Critical", inherentRatingOverrideReason: "x" }` on a derived-High risk is 403 with the sentence, and persistence is unchanged;
- the same on the create;
- a PATCH of another departing rating alone, on a risk whose override a person wrote, is 403, and persistence is unchanged;
- a PATCH that changes only the likelihood succeeds and clears the override.

### Affected Workstreams

- **`csrm`** is the only workstream whose application writes a rating override. Its web sends reasons only as the human Security Analyst (the risk table, the detail sheet and the Risk Register's form), so it never receives the new 403.
- **Other callers today.** On 2026-11-22, at `444b5dba`, from the repository root:
  - `git grep -lE "api/v1/(risks/|risk_assessments/[^ ]*/(risks|ai_proposal_decisions))" -- apps packages docker scripts ':!apps/csrm' ':!apps/backend'` printed nothing (exit status 1).
  - Inside `apps/backend`, iam's `apps/backend/tests/iam-human-selectors.integration.test.ts` calls both operations as the human analyst (`h.identities.analyst`), with person relations only and no override reason, so it is unchanged.
  - No file calls them as the Security Analyst Agent except csrm's own tests, through the harness identity `serviceAnalystAgent`.
- **`iam`, `lms` and `demo`.** On the same day, `grep -rlE "RiskImportPreviewResponse|RiskChangesInvalidErrorResponse|RiskChangesConflictErrorResponse|ASSESSMENT_RISK_LIMIT|ai_proposal_decisions|create-assessment-risk|assessment-workflow/update-risk|rating overrides? require"` printed nothing over each of `.planning/workstreams/iam/`, `.planning/workstreams/lms/` and `.planning/workstreams/demo/` (exit status 1 each). Record 3's grep B, Phase 18's own names, also printed nothing over each (exit status 1 each). `git grep -lE "risks/\{riskId\}|risk_assessments/\{assessmentId\}/(risks|ai_proposal_decisions|risk_changes|risk_imports)" -- apps/csrm/e2e/showcase` printed nothing (exit status 1).
- **lms** reads the shared contract only. Its transport counts stay 133 and 171, because no route changes. Its generated client drifts with the two descriptions until lms regenerates it (record 3, position (5)).
- **Backward compatibility:** csrm only. A human caller sees no change, no non-test agent caller exists, and the 403's schema is the one both operations already serve. No stored value is rewritten.

**Approved by the pilot on 2026-11-22 (G-6; execution ruling E-12)**, as written. The pilot checked it against the JDL (`CsrmRisk`'s ratings, reasons and relations), `specification.json` (the operations and responses named, with no operation, route, Function, FunctionAPI or grant added and `USER_BEARER_OPERATION_COUNT` at 129), the role-function catalogue (unchanged), AGENTS.md (AI stays advisory, Strapi enforces, strict schemas), the shared-backend rule (the quoted greps find only csrm callers, lms's counts stay 133 and 171, and the change is backward compatible) and 18-CONTEXT's D-04, D-14 and D-15. Build it test-first as its proof says.

## Phase 20 amendment (2026-11-23): the residual review after release

Decided by the pilot's ruling 16 (20-PLAN-CHECK iteration 2, 2026-11-23), from 20-CONTEXT D-14 and D-06, and written on 2026-11-23 by plan 20-01, before any code re-rates a released risk. The review is defined in `docs/contract-gaps/phase-20-treatment-tracking.md`, "Analyst Review, Closure and Control Delivery". It extends this record's one rating rule (D-22) to its first post-release writer.

- **The residual review writes through the one rating rule.** A Security Analyst's residual review of a released, open risk writes its residual likelihood, consequence and rating through `resolveRatingWrite({ stage: "residual", … })` and `overlayStageWrite`, the rule every pre-release writer uses, with no rule of its own:
  - likelihood and consequence on the closed scale (`SCALE_VALUE_INVALID` off it);
  - both sent together with a rating (`RATING_SCALE_VALUES_REQUIRED`);
  - the derived rating, or a departing one with an override reason (`RATING_OVERRIDE_REASON_REQUIRED` when the rating differs from the derived one without a reason);
  - a changed likelihood or consequence that clears a stored override, reported as this record defines.
- **Only a human Security Analyst records it.** The operation (`POST /api/v1/risks/{riskId}/residual_reviews`) is in the human-only `function.risk_register.post_release_api` and in `HUMAN_ANALYST_ONLY_OPERATIONS`, so the Security Analyst Agent and every non-human caller are refused by the grant, as this record's 2026-11-22 code-review amendment (R1) requires for any override.
- **The record of it:** one `residual-reviewed` history row with the old and new values, the override reason when one is written, and a required rationale (`residualRatingRationale`, 1 to 2,000 characters); a review that leaves the rating unchanged is still recorded.
- **The released record keeps its released ratings.** The released reads take the residual rating and its override reason from the risk's `release-baseline` row (D-06), so a later review never changes the released record, its export or its report.
- **What does not change:** the scales, the matrix, the default descriptions, the published scale, the inherent stage (frozen after release) and every pre-release write path, which still refuses a released risk with `ASSESSMENT_NOT_MUTABLE`.

### Affected Workstreams

- **`csrm`** is the only workstream whose application writes a rating or reads an override reason.
- **`iam`, `lms` and `demo`:** record 1's five greps of 2026-11-23, at `13f5f02f` (`docs/contract-gaps/phase-20-treatment-tracking.md`, "Affected Workstreams"): grep B, which names `residual_reviews`, printed nothing over any of the three (exit status 1 each), the direct callers printed only 3 csrm-owned files (exit status 0), and the showcase grep printed nothing (exit status 1).
- **This amendment's reach:** the review is one Phase 20 operation, record 1's (lms's served count to 185 at 20-08; the human-analyst-only count to 69). No rule, reason, scale or existing operation of this record changes.

Phase 20 amendment status: **approved by the pilot on 2026-11-23** (G-6). 20-PLAN-CHECK, the pilot's G-6 ruling at 20-01. The pilot checked it against the JDL (`CsrmRisk`, `CsrmTreatmentAction`, `CsrmTreatmentStatus`, the request and assessment lifecycle), `specification.json` (the operations, schemas and closed enumerations named, within `PHASE20_CONTRACT_DELTA` at note 19, with `USER_BEARER_OPERATION_COUNT` at 129 and both digests unchanged), the role-function catalogue (the Functions and FunctionAPI ids named, human-analyst-only 65 to 73), AGENTS.md (Strapi enforces every act and record scope, AI stays advisory, an unrelated Requestor gets the missing-record refusal), the shared-backend rule (the greps quoted, lms's settings 133 and served 171 to 195 disclosed, the shared mailer and its one caller unchanged), 20-CONTEXT (D-01 to D-28, with D-28 as amended and RC2-B1) and 20-UI-SPEC with its approved amendments.

## Phase 21 amendment (2026-12-03): the heat map and the position filters read the scale

Decided in Phase 21 (21-CONTEXT D-15 and D-16; 21-PLAN-CHECK iteration 2, F-B8, F-W2, F-W17 and ruling 14; 21-UI-SPEC X-69) and written on 2026-12-03 by plan 21-01, before any code reads a position for a count. The heat map and the filters are in `docs/contract-gaps/phase-21-stage-history.md` (record 1), "Trend and Heat Map".

- **Through the one reader.** The heat map's cells and the register's four position filters (`inherentLikelihood`, `inherentConsequence`, `residualLikelihood`, `residualConsequence`) read stored values through this record's `readScaleValue`, and their axes, scores and bands from the published scale, so Phase 22's configuration reaches them (17.1 D-58). Source reads the scale; only tests name its labels.
- **One rule for not on the scale.** A missing position and an off-scale position both count as not on the scale (X-69): one rule for the heat map's fold and for the filters' `not-on-scale` value, which in SQL is `col IS NULL OR col NOT IN (…)` over the bound scale labels.
- **Exception means the exemption.** The register's `exception` filter means the JDL exemption `isExempted` (`r.is_exempted`), recorded by the acceptance decision, never appetite's `isException(rating)` (ruling 14).
- **What does not change:** the scale, its bands, the rating rule, the override and its reason, and the off-scale note on records.

### Affected Workstreams

- **`csrm`** is the only workstream whose application reads the scale, the heat map or the register's filters.
- **`iam`, `lms` and `demo`:** record 1's four greps of 2026-12-03, at `7f275b0c` (`docs/contract-gaps/phase-21-stage-history.md`, "Affected Workstreams"): grep B, Phase 21's own names, printed nothing over any of the three (exit status 1 each), the direct callers printed nothing (exit status 1), and the showcase grep printed nothing (exit status 1).
- **This amendment's reach:** none on the scale's contract; the heat map's operation and the filters are record 1's (the heat map moves lms's non-SCIM served count to 197 and the human-analyst-only literal to 74 at 21-12).

Phase 21 amendment status: **approved by the pilot on 2026-12-03** (G-6). Approved with records 1 and 2 of Phase 21 (`phase-21-stage-history.md`, `phase-21-ai-job-history.md`) at 21-01's checkpoint; checked against this record's own surface, the JDL, `specification.json`, the catalogue and the shared-backend rule.

## Phase 22 amendment (2026-12-06): the published scale's source

Decided in Phase 22 (22-CONTEXT; 22-PLAN-CHECK iteration 2, rulings 1 to 35) and written on 2026-12-06 by plan 22-01, before any code changes it. The settings are in `docs/contract-gaps/phase-22-configuration-and-change-log.md` (record 2). This record's own text above is unchanged except as this section states.

- **The source** (this record's Phase 22 seam; D-13): `publishedRiskScale()` and the rule module's scale read the setting `risk-scale` (`bands: { lowMax, moderateMax, highMax }`, the likelihood and consequence descriptions), whose default is this record's `RISK_SCALE_DESCRIPTIONS` and decision 8's bands. The published `schemaVersion: 1` shape is unchanged.
- **Ratings follow the scale forward only:** released risks keep their stored ratings (decision 9); unreleased work lists a stored rating outside the new bands as a readiness item (`follows: "rating-bands"`), and nothing changes on its own. An acceptance round evaluates under its snapshot (record 2).
- **Fixed in this phase:** the 5 × 5 structure, the scores, the level and band labels and the six impact areas.
- **The heat map and the position filters** reach a changed scale through the one reader (Phase 21's amendment).
- **The Security Analyst Agent** (D-09): the agent's explicit grants this record names are withdrawn by 22-16 (`docs/contract-gaps/phase-22-admin-role-and-access-review.md`, "The Service Agent's Role Review"); the Requestor birthright and every refusal of the service identity stand.

### Affected Workstreams

- **`csrm`** is the only workstream whose application calls the operations this amendment changes.
- **`iam`, `lms` and `demo`:** record 1's four greps of 2026-12-06, at `1996b77b` (`docs/contract-gaps/phase-22-admin-role-and-access-review.md`, "Affected Workstreams"): grep B, Phase 22's own names, printed nothing over any of the three (exit status 1 each); the direct callers another workstream owns name no Phase 22 path or moved write; the showcase grep printed two demo scenarios, which record 1's position (1) covers.
- **This amendment's reach:** the published scale's values, through the existing read; no operation, field or reason changes.

Phase 22 amendment status: **approved by the pilot on 2026-12-06** (G-6). P22-E2 (22-PLAN-CHECK), after P22-E1's requested changes (`f79a8d906`, `97b597022`). Checked against the JDL, `specification.json` and both catalogue copies, AGENTS.md, CONTEXT.md, PROJECT.md's shared-backend rule (Affected Workstreams: csrm reads; lms counts and realm user count, iam realm re-pin after drift proof and its test exception, demo's showcase Admin persona; each notified by 22-04's notice), 22-CONTEXT and NEXT-WAVE-DECISIONS (G-3, G-20), with an independent read-only review.
