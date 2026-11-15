---
phase: 17-mitigation-response-and-residual-reassessment
plan: 14
subsystem: residual-reassessment
tags: [ai, residual-risk, risk-proposals, supersession, decisions, contract, catalogue, authorization-matrix, lms-conformance, tdd]
status: complete

requires:
  - phase: 17-mitigation-response-and-residual-reassessment
    provides: "17-01's Phase 17 amendment to the AI run record (the operation, the fourteenth code, plannedControlsCounted); 17-03's PHASE17_CONTRACT_DELTA and before-image fixture; 17-06's owner rule and 17-09's round rule in the guard; 17-13's accepted controls (the tracer's planned control)"
  - phase: 16-risk-curation-and-ai-risk-proposals
    provides: "the risk proposal job family and registry, the envelope v1 and its unit mechanism, the run-scoped decisions, supersession and lapse, the proposals read and aiProposalsDecided"
provides:
  - "residual-reassessment.ts (pure): RESIDUAL_REASSESSMENT_RISKS_MAX, residualEligibility, buildResidualContextPart, residualReassessmentWireSchema, toResidualReassessmentProposal, RESIDUAL_REASSESSMENT_SYSTEM_INSTRUCTIONS"
  - "residual-reassessment-providers.ts: deterministicResidualReassessmentProvider (four outcomes), openAiCompatibleResidualReassessmentProvider, selectResidualReassessmentProvider"
  - "residual-reassessment in AI_RUN_OPERATIONS, AiRunOperation, both RISK_PROPOSAL_OPERATIONS lists, RISK_PROPOSAL_RUN_OPERATIONS, the read's and the decisions' lists; residual-above-inherent-dropped in RISK_PROPOSAL_ADJUSTMENT_CODES"
  - "The envelope's residual branch with run-scoped item keys (u-residual-rating-aa ...) and plannedControlsCounted on the residual rationale only"
  - "startResidualReassessment (residual:{assessmentId}), its execution, completion, supersession in both directions with rewrites, lapse and retry"
  - "POST /api/v1/risk_assessments/{assessmentId}/residual_reassessments on the shared bearer; function.risk_ai_proposals.residual_reassessment_api (.api.01 Start Residual Reassessment) granted to role.security_analyst on both sides; note 15's sentence"
affects: [17-16, 17-18, 17-19]

actuals:
  tokens: 57000  # chars/4 over the realised diff 962fc33c..f520064e (228,640 bytes of added lines, 31 files; 958 lines are the five before-images)
  tasks: 4
  commits: 7  # four RED, three GREEN (Task 3 needed none); this summary and the STATE commit follow

tech-stack:
  added: []
  patterns:
    - "Run-scoped item keys: a unit key plus the Risk's place in the run as two letters, inside the published decision target's u-[a-z-]{3,40}"
    - "One supersession helper for both directions: open units of the named operations' other completed runs whose Risk and fields intersect"
    - "The residual part enters buildAssessmentContext through Phase 16's risk proposal slot; its own allowed sets travel beside the context"

key-files:
  created:
    - apps/backend/src/csrm/ai/residual-reassessment/residual-reassessment.ts
    - apps/backend/src/csrm/ai/residual-reassessment/residual-reassessment-providers.ts
    - apps/backend/tests/residual-reassessment.integration.test.ts
    - apps/backend/tests/residual-reassessment.unit.test.ts
    - apps/backend/tests/ai-provider-residual.unit.test.ts
    - apps/backend/tests/fixtures/ai-wire/residual-reassessment-wire.json
  modified:
    - apps/backend/src/api/csrm-ai-run/services/ai-run-record.ts
    - apps/backend/src/csrm/ai/assessment-context.ts
    - apps/backend/src/csrm/ai/assessment-context-loader.ts
    - apps/backend/src/csrm/ai/risk-proposals/risk-proposal-envelope.ts
    - apps/backend/src/csrm/ai/risk-proposals/risk-proposal-workflow.ts
    - apps/backend/src/csrm/ai/risk-proposals/risk-proposals-read.ts
    - apps/backend/src/csrm/ai/risk-proposals/risk-proposal-decisions.ts
    - apps/backend/src/api/csrm-assessment/routes/risk-proposals.ts
    - apps/backend/src/api/csrm-assessment/controllers/risk-proposals.ts
    - apps/backend/src/api/csrm-assessment/operations.ts
    - apps/backend/src/policies/csrm-authorization.ts
    - docs/references/specification.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - docs/references/idambox-csrm-role-function-api-catalogue.json
    - apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json
    - docs/references/served-operations.json
    - apps/backend/tests/fixtures/authorization-matrix.ts
    - apps/csrm/src/features/ai-assistance/ai-assistance-schema.ts
    - apps/csrm/src/features/risk-curation/risk-curation-domain.ts
    - apps/csrm/src/features/risk-curation/risk-curation-schema.ts
    - apps/backend/tests/risk-proposal-envelope.unit.test.ts
    - apps/backend/tests/authorization-matrix.integration.test.ts
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - apps/backend/tests/fixtures/phase17-contract-before.json
    - apps/backend/tests/lms-transport-identity.unit.test.ts

key-decisions:
  - "Residual item keys are run-scoped (u-residual-rating-aa, u-residual-rating-rationale-aa for the first Risk, -ab the second): one run holds up to 50 Risks while the fold and the decision target name an item by key alone; unitKey keeps the unit"
  - "More than 50 eligible Risks in a whole-assessment run fail the job with CONTEXT_TOO_LARGE (the record's bound), never a truncated run"
  - "The rationale's uncited claim is its own first 300 characters; cited non-Planned controls are named in the rationale text only (the contract carries Planned ones alone)"
  - "Task 3's behaviour landed in Task 1's GREEN as one coherent workflow change; its tests passed at RED and no Task 3 GREEN commit was needed"

requirements-completed: []

duration: 74min
completed: 2026-11-07
---

# Phase 17 Plan 14: Reassess residual risk Summary

**"Reassess residual risk" as a job in Phase 16's risk proposal family: per run, for one named risk or every eligible risk, the deterministic or hosted AI proposes residual likelihood and consequence (CSRM derives the rating, drops anything above inherent) and a rationale citing the recorded controls, Planned ones listed; nothing changes until a human analyst confirms each unit through Phase 12's decision operation.**

## Performance

- **Duration:** about 74 minutes, start 2026-11-06T22:20Z, verify ended 2026-11-06T23:34Z (UTC)
- **Tasks:** 4 of 4
- **Files:** the plan's 31, no other

## Task Commits

1. **Task 1 (tracer)** RED `02a54af5` test(17-14): expect residual risk reassessed and confirmed per unit; GREEN `9e00105d` feat(17-14): reassess residual risk from recorded controls
2. **Task 2** RED `1f6db4e5` test(17-14): expect the residual adapter's rules and the provider wire; GREEN `ffdc5506` feat(17-14): derive, cap and cite residual proposals
3. **Task 3** `e2afd132` test(17-14): expect whole-assessment runs, supersession, lapses and refusals (passed at RED; no GREEN commit, deviation 2)
4. **Task 4** RED `90793ad2` test(17-14): expect residual reassessment granted to human analysts only; GREEN `f520064e` feat(17-14): publish and grant residual reassessment

## Verification

| Check | Result |
| --- | --- |
| Task 1 RED | tsc clean; 5 of 13 failing (405 on the route; the pin; the residual branch) |
| Task 1 verify | exit 0; 50 of 50, 65.1 s; acceptance exit 0 |
| Task 2 RED | tsc refused the two missing exports; runtime 7 of 12 failing |
| Task 2 verify | exit 0; 29 of 29, 0.3 s; acceptance exit 0 (no rating on the wire) |
| Task 3 verify | exit 0; 46 of 46, 66.5 s; acceptance exit 0 |
| Task 4 RED | 6 of 245 failing (unserved row, no-token answer, provenance, human-only loop, catalogue test, delta removal) |
| Task 4 pre-commit (inventory drift, matrix, catalogue, lms identity, policy unit) | 305 of 305, 57.6 s |
| Task 4 verify, on the committed tree | exit 0: api:check clean, cmp identical, vitest 674 of 674 (30 files), typecheck and style check clean, catalogue and lms identity 47 of 47, full Strapi suite below |
| Full Strapi suite | **3,908 tests: 3,872 passed, 0 failed, 36 skipped, 2,064.9 s** (17-13: 3,846 of 3,882, 2,010.0 s; +26 are this plan's) |
| Task 4 acceptance | human-only count, web, plannedControlsCounted optional, catalogue and inventory, one BEARER_OK, five BEFORE_OK, lms counts: all exit 0 |

Both contract digests and the bearer count 129 are unchanged and nothing was re-pinned. No Playwright run and no route bytes: this plan changes only typed parsers on the web.

## The deterministic outcomes on the journey's owner risks

- The tracer's "Internet exposure" risk (Jane's, inherent Likely × Major, residual Unlikely × Minor, one accepted Planned control through 17-13): residual Rare × Minor, derived Low, and a rationale naming the planned control with `plannedControlsCounted` [{ the implementation, `P17R-CTL-nnn · Web application firewall in front of the payroll portal` }]; confirmed per unit, each of the four fields `accepted` by Bob, history `updated` from the run.
- A risk with an Existing, Effective control (residual Possible × Moderate): Unlikely × Moderate (Moderate), citing that control.
- Only Planned controls: one step lower, naming them all. Only Ineffective: the scores unchanged (no unit) and a rationale citing none, flagged uncited. Only Retired: a consequence one step above inherent, dropped as `residual-above-inherent-dropped`, its rationale kept.

## Assessment-level AI values (the brief's open item 1): settled for this path

The residual reassessment cannot leave any assessment-level field `proposed`, before or after the gate, so no participant-projection mask is needed:
- The run writes only itself: the tracer asserts the risk and the assessment deep-equal before and after the job (`residual-reassessment.integration.test.ts`, first test).
- Its units carry Risk fields only: the envelope's residual branch admits `u-residual-rating` and `u-residual-rating-rationale` alone (`parseResidualUnits` in `risk-proposal-envelope.ts`; `risk-proposal-envelope.unit.test.ts` refuses any other unit).
- A confirmed unit writes a confirmed value: `confirmChange` in `risk-proposal-decisions.ts` applies through `updateRiskWithinMutation` and marks each field `accepted` (`markFieldsConfirmedFromRun`); the second tracer test asserts all four residual fields `accepted` by Bob and no field `proposed`, and the assessment's `aiProvenance` unchanged through run and decisions.
- A Risk field can return to `proposed` only by Phase 12's field review of a confirmed value, or by Undo restoring an earlier fact; both are Risk-level (D-26's Risk mask covers them) and need the editable guard, so neither runs after the gate. The new field-review test proves the assessment's own AI values stay untouched.

## The AI proposals read (open item 2b)

Untouched: `RiskAiAction`, the read's `askReason` and `actions` are as they were. Two published texts now under-describe the new runs and sit outside this plan's delta, so I left them for the post-execution pass: `AiProposalRunDecision.description` ("a completed `risk-suggestions` or `risk-rewrite` run") and `AiRunContextRiskProposals.description` ("scope is assessment for risk-suggestions and risk for risk-rewrite"). `AiRunContextSummary.description` (widened here) states the residual branch.

## What the plan asked the summary to record

- **`served-operations.json`:** one row added (161 to 162), plus its `generatedAt`. For the pilot to pass to lms.
- **lms's counts** in `lms-transport-identity.unit.test.ts`: settings 120 to **121**, non-SCIM served 140 to **141** (base 114 and 132). Those two lines are the file's only change.
- **The spec:** one path (`risk-ai-proposals/start-residual-reassessment`, one parameter `#/components/parameters/AssessmentId`, 202 `RiskProposalJobResponse`); one schema (`ResidualReassessmentRequest`); five widened (`AiRun`, `AiRunContextSummary`, `RiskProposalJob`, `RiskAiRunFacts`, `RiskAiProposalItem`), each before-imaged from the base with its base anchor; no parameter or response component.
- **Line drift** (cited at `a3695eb9`, read at `962fc33c`): `RISK_PROPOSAL_RUN_OPERATIONS` :106 (cited :105); `riskProposalPolicyRefusal` :127 (:126); `startRiskSuggestions` :431 (:428); `startRiskRewrite` :440 (:437); the job key line :403 (:400); the read's list :40 (:39); the policy's spread :183 (:151) and sentence :297 (:246); `HUMAN_ANALYST_ONLY_COUNT` :293 (:287); the mirror :87 (:83); `RiskAiOperation` :68 (:61); `RISK_AI_ADJUSTMENT_CODES` :96 (:89); the web `operationSchema` :35 (:34); `riskAiProposalItemSchema` :155 (:153); the `AiRunContextSummary` pin :2582 (:2578-2581). The rest held.

## Worker's notes, and how each was met

1. Assessment-level AI values: settled above, by tests, no mask needed.
2. The read's reasons: unchanged; two contract texts reported above.
3. Task 4's GREEN was committed first; its verify then ran in the background into `17-14-T4.log`, polled to `EXIT=0`.
4. Contract chain: as above; the digests and 129 byte-identical.
5. lms's pins: 121 and 141; one inventory row.
6. No live AI: the deterministic provider and the fake server only; no `.env` read.
7. The assignment-offer gap: not touched.
8. Suite totals: above.

## Deviations from Plan

1. **[Rule 3] The Function landed with its route in Task 1** (17-09 deviation 1 and 17-13 deviation 1's precedent): Bob's mounted proof needs the grant the bootstrap seeds; its `PHASE17_CONTRACT_DELTA` catalogue keys went in the same commit.
2. **[Order] Task 3 passed at RED.** Task 1's GREEN wrote the workflow's target selection, supersession in both directions, lapse, Undo and refusals as one change to `risk-proposal-workflow.ts`; splitting it would have left Task 1's code half-wired. Two Task 3 cases first failed on my own test design (below); none on missing behaviour, so there is no Task 3 GREEN commit. Task 2's RED likewise had 5 of 12 passing (eligibility, context and the basic adapter, Task 1's).
3. **[Test] The lapse proof.** Release for response is refused while any AI job runs (17-09's `noAiJobRunning`), so a round cannot be opened through the API under a running reassessment. The test proves that refusal, then writes a round directly (jobs are process-local, R-08-36) and shows every unit lapses at completion.
4. **[Rule 1] Catalogue placement, fixed forward in `f520064e`.** Task 1 inserted the FunctionApi beside Phase 16's, which shifted the index the delta-removal test reads for the before-imaged FunctionApis. Both entries moved into the Phase 17 group after 17-13's.
5. **[Rule 2] Phase 12 field events on a residual run.** `appendAiRunDecisions` gained a residual branch (the rewrite rule widened to a run's unit Risks); without it a field review of a confirmed residual value would have rewritten the run's log without its v1 events. Proven by the field-review test.
6. **[Test] My own assertions:** the refusal test compared `getRisk`, which embeds the assessment I changed on purpose; it now compares the Risk's own residual values, provenance and `updatedAt`. One header comment was rewrapped so the plan's acceptance grep matches.

No generated Strapi types changed during any run.

## Executor decisions, pending the pilot's confirmation

1. **Run-scoped item keys** (above): `-aa` to `-bx` by the order the run first names each Risk; the published decision pattern admits them, so no contract changes. The Phase 17 amendment's prose ("keyed by its unit") under-describes multi-risk runs; `RiskAiProposalItem.description` (widened here) states the scheme.
2. **Over 50 eligible risks** fail the job with `CONTEXT_TOO_LARGE`, as the record's bound says, never truncate.
3. **Scope and the run's risk:** exactly one named risk is a `risk`-scope run with `risk` set and the job's `riskId`; any other run is `assessment`-scope with none.
4. **Targets are resolved again at execution**; a named risk that turned ineligible fails the job with `RESIDUAL_REASSESSMENT_NOT_ELIGIBLE`; a named risk of another assessment is 404 at the start.
5. **Messages** (developer-facing, 17-05's ruling): "No risk is eligible for residual reassessment: a risk needs inherent ratings and at least one mitigation control." and "Risk {number} is not eligible for residual reassessment: it is withdrawn | it has no inherent likelihood and consequence | it has no mitigation control."
6. **The uncited flag** carries the rationale's first 300 characters; non-Planned cited controls are named in the rationale only. 17-16's "Sources listing the control labels cited" can show the planned ones from `plannedControlsCounted`; listing all would need `AiSourceCitation.kind` to gain `control` (a contract change for a later plan).
7. **The context** lists submitted comments and decided proposed controls (title, status, decision, reason), never who proposed or decided; owner proposals are left out.
8. **Supersession scope:** a reassessment supersedes every open unit of earlier reassessments on its risks and rewrite units touching the four residual fields; a rewrite supersedes only reassessment units whose fields it proposes. The tracer journey shows a rewrite leaving the residual rationale open.
9. **The tracer gate:** auto mode is off, but the binding rules list the only stops, so I verified the tracer end to end and continued, as earlier plans did.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register: the new route is the planned one, on the shared bearer, human-only.

## Self-Check: PASSED

The six created files exist, and all seven task commits (`02a54af5`, `9e00105d`, `1f6db4e5`, `ffdc5506`, `e2afd132`, `90793ad2`, `f520064e`) are on the branch.
