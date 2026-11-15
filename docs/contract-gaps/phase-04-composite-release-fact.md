# Phase 4 composite assessment release contract

Phase 4 implements assessment release using only the frozen
`CsrmAssessment` and `CsrmAssessmentRequest` fields. It does not add a field,
relation, entity, or content-type schema change.

## Authoritative release fact

An assessment is released if and only if all three assessment facts are true:

1. `assessmentStatus` is exactly `approved`;
2. `approvedBy` is populated with the acting Security Analyst; and
3. `approvalDate` is a valid server-generated timestamp.

The owning `CsrmAssessmentRequest.requestStatus` must be `approved` as part of
the same release transaction. The three assessment facts and the owning-request
status are one atomic workflow fact: either every write commits or none does.
All seven partial combinations of the three assessment facts, and any mismatch
with the owning request status, fail closed and are not released.

Only an explicitly authorised Security Analyst may invoke
`POST /api/v1/risk_assessments/{assessmentId}/release`. The server validates
record scope, mutable state, and readiness before writing `assessmentDate`,
`approvedBy`, `approvalDate`, `assessmentStatus=approved`, and the owning
`requestStatus=approved`. Clients cannot submit or override any of those facts.

## Transitions and irreversibility

- Release is allowed only from assessment `in-review` and owning request
  `under-review`.
- A successful release transitions the assessment to `approved` and the owning
  request to `approved` in one transaction.
- `closed` is not a release state and Phase 4 defines no transition to it.
- From the Requestor perspective, release is irreversible. Phase 4 serves no
  unrelease, reopen, submit-for-approval, or separate approval operation.
- `submit_for_approval` and `approve` remain unserved because the frozen model
  cannot represent the distinction between approval and Requestor-visible
  release. Serving either verb would create an ambiguous second release fact.

After release, the entire assessment aggregate is immutable. The server denies
assessment updates, Risk creation or updates, and every descendant
ControlImplementation create, update, or delete. UI visibility and disabled
controls are never treated as authorization.

## Release-readiness contract

The server is authoritative for readiness. One pure readiness check must require:

- assessment status is `in-review`;
- `reviewedBy` is populated;
- `summary`, `overallRating`, and `overallRiskRationale` are non-empty;
- at least one Risk exists;
- every Risk has a non-empty risk statement, inherent likelihood, highest inherent consequence,
  inherent rating, residual likelihood, highest residual consequence, residual rating,
  risk owner, treatment action, and target date;
- every Risk whose treatment action is `Treat` additionally has a non-empty
  treatment plan, treatment owner, treatment resolve date, and at least one
  ControlImplementation that references a reusable Control.

The analyst UI may project this same checklist as guidance, but it cannot make
an incomplete aggregate releasable. The assessment and Risk rating DTO
vocabulary is closed to `Low`, `Moderate`, `High`, and `Critical`. The server
accepts only those exact values; clients display them and never calculate or
infer a rating.

## Requestor visibility and projections

Before complete release, Requestors receive no assessment, Risk, mitigation,
rating-summary, or descendant projection. This includes an assessment with only
`assessmentStatus=approved`, a partially populated release triple, or a complete
triple whose owning request is not approved.

After complete release, a Requestor may read only an assessment owned through
their own `CsrmAssessmentRequest.requestor` relation. Owner scope and the full
release predicate are checked server-side for every list, summary, detail, Risk,
and ControlImplementation read. A Requestor can never read another Requestor's
record and receives a bounded read-only DTO with no mutation grant.

The Requestor dashboard uses the real owner-scoped
`GET /api/v1/my_risk_assessments/rating_summary` projection. Counts include only
complete releases and group the server-provided overall ratings using the closed
`Low|Moderate|High|Critical` vocabulary; no client-side reconstruction from
unreleased records is permitted.

Analyst owner pickers use only active users and expose the minimal directory
projection `{ documentId, displayName }`. No email, role, authorization, or
other identity fields are part of this picker contract. Relation identifiers in
mutation DTOs are resolved and authorised by the server rather than accepted as
populated objects.

## Frozen-model limitation

The current fields can express a single terminal approval/release event but
cannot separately persist review submission, approval, publication, revocation,
or a release audit history. Phase 4 therefore uses the composite fact above and
leaves the catalogue's ambiguous `submit_for_approval` and `approve` intents
unserved. A future distinction requires an explicit model and contract decision;
it must not be simulated with competing entities or overloaded fields.

## Phase 17 amendment (2026-11-06): participants read the assessment

Decided in Phase 17 (17-CONTEXT D-04, D-22, D-23 and D-25 to D-29; G-12) and written on 2026-11-06 by plan 17-01, before any code widens the read. It amends "Requestor visibility and projections". It is not a change to the release fact: the composite release fact, its transitions, the released aggregate's immutability and the release-readiness contract stand, except that release readiness gains `noResponseRoundOpen` and `responsesDecided` (`docs/contract-gaps/phase-17-response-rounds.md`). The rule itself is `docs/contract-gaps/phase-17-participant-read.md`.

- **From the gate on, participants read.** Once an assessment carries its gate pair (`sharedWithParticipantsAt`, `sharedWithParticipantsBy`), it is read through the participant predicate rather than the request's `requestor` relation alone: its request's Requestor and the current owners of its non-withdrawn Risks read the participant projection (`ParticipantAssessmentDetail`) at every stage, before release included. "Before complete release, Requestors receive no assessment, Risk, mitigation, rating-summary, or descendant projection" therefore no longer holds for a gated assessment (D-04: ASSESS-05's release-only visibility is reversed for participants).
- **The legacy rule keeps v1's read.** An assessment with no gate fact is read whole only by its Requestor, and only after complete release, with this section's partial-release rules unchanged: an assessment with only `assessmentStatus=approved`, a partially populated release triple, or a complete triple whose owning request is not approved projects nothing (D-23).
- **Everyone else gets 404.** A Requestor can still never read another Requestor's record: an unrelated Requestor, a nominated owner before the gate and a former owner get the missing-record refusal on every list, summary, detail, Risk and ControlImplementation read, and the server checks the predicate on each (D-24).
- **The rating summary** (`GET /api/v1/my_risk_assessments/rating_summary`) reads the same participant predicate with the released half only, so its counts still include only complete releases and still group the closed `Low|Moderate|High|Critical` vocabulary (D-28).
- **Owner pickers.** The minimal directory projection `{ documentId, displayName }` is unchanged, and the search behind it is hardened for every caller: eligible people only, two characters at least, at most 20 results ("The People Search" in the participant-read record).
- **No mutation grant.** Participants still receive a bounded, read-only projection with no mutation grant: they propose through their own responses, and only a Security Analyst writes a Risk or a ControlImplementation (D-04's narrowing).

### Affected Workstreams

- **`csrm`** is the only workstream whose application reads the assessment, its Risks, its control implementations, "My risk assessments" or the rating summary.
- **`iam`** and **`lms`**: on 2026-11-06, the participant-read record's grep A, run from the repository root, printed 42 files over `.planning/workstreams/iam/` and 51 over `.planning/workstreams/lms/` (exit status 0 each); its grep B, Phase 17's names, printed nothing over either directory (exit status 1 each); and its direct-callers grep printed 4 files (exit status 0), of which only iam's `apps/backend/tests/iam-human-selectors.integration.test.ts` is another workstream's, and it calls the people search, not these reads (`docs/contract-gaps/phase-17-participant-read.md`, "Affected Workstreams").
- **Backward compatibility (position (3)):** `RequestorReleasedAssessmentDetail` leaves the specification for `ParticipantAssessmentDetail`. iam and lms read the specification but never that schema, and its before-image is restored in the digest test's `PHASE17_CONTRACT_DELTA`, so their digests are unchanged. `AssessmentRiskListItem` stays the one Risk list item both actors read. A legacy assessment's Requestor keeps today's read, with the control implementations' evidence, implemented date and review date kept (Orchestrator Confirmation).

Phase 17 amendment status: **approved by the pilot on 2026-11-06** (G-6). What the pilot checked: the composite release fact, its transitions and the released aggregate's immutability stand; a legacy assessment keeps v1's read and partial-release rules; participants read only from the gate; and no mutation grant is added.

## Phase 17.1 amendment (2026-10-01): release and close

Decided in Phase 17.1 (17.1-CONTEXT D-41 to D-46 and D-60; G-13; the Orchestrator Confirmations) and written on 2026-11-08 by plan 17.1-01, before any code changes the release. It amends "Authoritative release fact", "Transitions and irreversibility", "Release-readiness contract" and "Requestor visibility and projections" as `docs/contract-gaps/phase-17.1-release-and-close.md` changes them; that record holds the rule. It is not a schema change: `closed` is already in `CsrmRequestStatus`, and the assessment's own `closed` stays unused.

- **Authoritative release fact.** The three assessment facts are unchanged. The owning request status that completes the fact is `closed` for every release from Phase 17.1 on, and `approved` only for requests released before it. The triple and the request status are still written in one transaction, and every partial combination, or a request status other than `approved` or `closed`, still fails closed.
- **Transitions and irreversibility.**
  - Release, now "release and close" (`POST /api/v1/risk_assessments/{assessmentId}/release`, same URL, operationId, FunctionApi `function.risk_assessments.risk_assessment_details.api.08` and `HUMAN_ANALYST_ONLY_OPERATIONS` membership), is allowed only from assessment `in-review` and request `under-review` with an open acceptance round in which every active risk has a valid decision, by the request's assigned analyst only (`assertAssignedAnalyst`).
  - Its body is `{ roundNumber, lastDecisionId }`, a compare-and-set on the round and its newest decision row (409 `ACCEPTANCE_ROUND_CHANGED`, `DECISION_CHANGED`).
  - A successful release transitions the assessment to `approved` and the owning request to `closed` in one transaction, which also closes the acceptance round as `completed`, writes each risk's decision into its JDL fields and sets `nextReviewDate`.
  - "`closed` is not a release state and Phase 4 defines no transition to it" no longer holds: `closed` is the release state from Phase 17.1 on. No path writes request `approved` any more.
  - Release stays irreversible: no unrelease, reopen or separate close step. `submit_for_approval` and `approve` stay unserved, now because "Submit final assessment" (`POST /api/v1/risk_assessments/{assessmentId}/acceptance_rounds`) and release and close carry those meanings; their `served-operations.json` reasons name both (D-46).
  - The released aggregate stays immutable, the decision rows included.
- **Release-readiness contract.** The server stays authoritative. The per-Risk treatment action, target date and, for Treat, treatment plan, treatment owner, resolve date and mitigation control move to the analyst's recommendation in submission readiness and to the risk owner's decision; `reviewedBy` populated becomes a current explicit review with any peer approval it needs, also in submission readiness. Release-and-close readiness requires the assigned analyst, an open acceptance round (`acceptanceRoundOpen`) and a valid decision on every active risk (`decision`, with `waitingOn`), refused with 409 `RELEASE_NOT_READY` and `details.risks` in `ReleaseNotReadyErrorResponse`; Phase 17's `noResponseRoundOpen` and `responsesDecided` stay in it. The closed rating vocabulary is unchanged. The analyst's risk update refuses `isExempted` and `exemptionReviewDate` on an unreleased risk (`DECISION_FIELD_NOT_WRITABLE`); only release and close writes them.
- **Requestor visibility and projections.** "After complete release" means an owning request in `approved` or `closed`, decided in Phase 19's one place (`released-assessment-read.ts`), so every released read, the rating summary, the export and the report read a closed request exactly as a legacy `approved` one. Executive approvers join the participants who read it (the Phase 17.1 amendment to `phase-17-participant-read.md`). The owner picker's minimal projection is unchanged.
- **Frozen-model limitation.** The separate review, peer approval and per-risk decision facts this section said the model could not hold are now explicit, approved extensions (`phase-17.1-review-and-peer-approval.md`, `phase-17.1-acceptance-rounds-and-decisions.md`), not simulated with overloaded fields.

### Affected Workstreams

- **`csrm`** is the only workstream whose application calls release or reads the released routes.
- **`iam`, `lms` and `demo`**: on 2026-11-08, the release record's grep A printed 46 files over `.planning/workstreams/iam/`, 58 over `.planning/workstreams/lms/` and 4 over `.planning/workstreams/demo/` (exit status 0 each); its grep B printed nothing over any of them (exit status 1 each); and its direct-callers grep printed 14 files (exit status 0), of which only lms's `apps/backend/tests/keycloak-identity.integration.test.ts` and `apps/backend/tests/keycloak-identity.unit.test.ts` are another workstream's, and they name only the release literal as a human-only operation, which keeps its URL and membership (`docs/contract-gaps/phase-17.1-release-and-close.md`, "Affected Workstreams"). On the same day, `grep -rlE "phase-04-composite-release-fact|releaseReadiness|ReleaseReadinessRiskRequirement|release-risk-assessment"` printed nothing over each of the three directories (exit status 1 each). demo's `apps/csrm/e2e/showcase/02-assessment.spec.ts` walks a v1 release and is updated by 17.1-18 (the release record's position (4)).
- **Backward compatibility:** the release URL, Function and membership are kept; its body and readiness change for csrm's own caller in the same plan (17.1-10). A request released before this phase keeps `approved` and every read.

Phase 17.1 amendment status: **approved by the pilot on 2026-11-08** (G-6). The pilot checked that the three assessment facts are unchanged, that `closed` completes the fact from Phase 17.1 on with `approved` kept for earlier releases, that the release keeps its URL, Function and human-only membership (lms's two tests unedited), and that release stays irreversible.
