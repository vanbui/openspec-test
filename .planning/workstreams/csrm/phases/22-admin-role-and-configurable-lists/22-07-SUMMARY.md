---
phase: 22-admin-role-and-configurable-lists
plan: 07
subsystem: backend
status: complete
tags: [strapi, acceptance-rounds, round-criteria, readiness, configuration, contract, node-test, vitest]

requires:
  - phase: 22-02
    provides: "round-criteria.ts: RoundCriteriaV1, parseRoundCriteria, buildRoundCriteria, DEFAULT_ROUND_CRITERIA, criteriaDiffer, RoundCriteriaError"
  - phase: 22-03
    provides: "the acceptance round's `criteria` json attribute"
  - phase: 22-05
    provides: "configuration-store.ts: storedSetting(key) with its version; the Admin's settings API"
  - phase: 22-06
    provides: "riskBands(), riskAppetite(), reviewPolicy() reading the store; treatmentExpected(rating, appetite)"
provides:
  - "round-criteria.ts: currentCriteria(now), criteriaFor(round), criteriaAppetite/criteriaBands/criteriaReviewPolicy, criteriaDifferFromCurrent, ROUND_CRITERIA_UNREADABLE"
  - "Required appetite (and policy, bands) arguments in decision-sequence.ts, release-mapping.ts, readiness.ts and the acceptance projector; projectRiskAuthority(stored, appetite); assertEligibleExecutiveApprover's appetite and namingAppetite"
  - "readiness.ts: follows on every requirement (READINESS_FOLLOWS, followsOf) and the risk key executiveApproverNotNeeded"
  - "Spec: AcceptanceRoundSummary.criteria and .criteriaDifferFromCurrent, RiskAuthority.treatmentExpected, the readiness follows, AcceptanceReadinessOutstandingItem's executiveApproverNotNeeded; components AcceptanceRoundCriteria and ReadinessFollows"
  - "Static guard round-criteria-guard.unit.test.ts over the five in-round modules"
affects: [22-08, 22-25, 22-26]

actuals:
  tokens: 37000
  tasks: 3
  commits: 8

tech-stack:
  added: []
  patterns:
    - "An open acceptance round evaluates under the criteria snapshot it recorded at submission, passed explicitly; nothing in-round reads the configuration in force"
    - "A static source guard over named modules, its matchers proven on fixture strings so it cannot pass vacuously"

key-files:
  created:
    - apps/backend/tests/round-criteria.integration.test.ts
    - apps/backend/tests/round-criteria-guard.unit.test.ts
  modified:
    - apps/backend/src/csrm/configuration/round-criteria.ts
    - apps/backend/src/csrm/acceptance/decision-sequence.ts
    - apps/backend/src/csrm/acceptance/readiness.ts
    - apps/backend/src/csrm/acceptance/release-mapping.ts
    - apps/backend/src/csrm/risk-scale.ts
    - apps/backend/src/api/csrm-assessment/services/acceptance-rounds.ts
    - apps/backend/src/api/csrm-assessment/services/acceptance-round-fact.ts
    - apps/backend/src/api/csrm-assessment/services/acceptance-projection.ts
    - apps/backend/src/api/csrm-assessment/services/assessment-scope.ts
    - apps/backend/src/api/csrm-assessment/services/assessment-workflow.ts
    - apps/backend/src/api/csrm-assessment/services/assessment-review.ts
    - apps/backend/src/api/csrm-assessment/services/executive-approvers.ts
    - apps/backend/src/api/csrm-assessment/services/risk-decisions.ts
    - apps/backend/src/api/csrm-risk/services/risk-register.ts
    - apps/backend/src/api/csrm-risk/services/risk-workflow.ts
    - apps/backend/src/csrm/risk-table/risk-changes.ts
    - docs/references/specification.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - apps/csrm/src/features/assessments/assessment-schema.ts
    - apps/csrm/src/features/assessments/assessment-server-schema.ts
    - apps/csrm/src/features/acceptance/decision-schema.ts
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - apps/backend/tests/fixtures/phase22-contract-before.json

key-decisions:
  - "Submit final assessment reads currentCriteria(now) once and uses it for the readiness re-check, the first states and the round's criteria"
  - "Every in-round reader takes the open round's snapshot (criteriaFor) explicitly; the getter fallbacks are removed and the appetite, policy and bands are required, checked at run time"
  - "Naming an executive approver judges the need under namingAppetite: the open round's snapshot, else the appetite in force"
  - "The treatment rule is served as RiskAuthority.treatmentExpected under the snapshot; no server-side Accept rationale rule exists to rekey (pending the pilot)"
  - "The web parsers accept the new contract fields as optional (pending the pilot)"

requirements-completed: [ADMIN-07]

duration: about 2h
completed: 2026-12-06
---

# Phase 22 Plan 07: Forward application of configuration changes Summary

**An open acceptance round now keeps the criteria it opened under.** "Submit final assessment" records the configuration once on the round (`criteria`, with each setting's version). Every act and read of that round evaluates under it, whatever the Admin changes meanwhile:
- the decision sequence, the recorded authority and review date, and the derived state;
- both readiness projections and the release mapping's exception flag;
- the participant and analyst projections, including the review-date previews and the round summary;
- naming an executive approver.

Between rounds and after release, every reader passes the configuration in force explicitly. Readiness says which setting each item follows, and raises `No executive approver needed` for an approver the current appetite no longer needs. The round summary says which criteria versions the round follows and whether they differ from those in force now.

## Performance

- **Duration:** about 2 hours, most of it four background verify runs (about 25 to 35 minutes each)
- **Started:** 2026-12-06T09:46+11:00
- **Completed:** 2026-12-06
- **Tasks:** 3 of 3
- **Files:** 2 created and 36 modified (16 backend source, 15 backend tests and fixtures, 5 web, the specification)

## Accomplishments

- **Capture once.** `submitFinalAssessment` calls `currentCriteria(now)` at the start of its transaction. The same value feeds the readiness re-check (appetite, policy and bands), the initial `deriveAcceptanceState` and the round's `criteria`.
- **Resolver.** `criteriaFor(round)` returns the round's parsed snapshot, `DEFAULT_ROUND_CRITERIA` for a round written before Phase 22 (null), and throws on a malformed snapshot. The act then fails closed: the bare 500, one `strapi.log.error` line with the safe message `CSRM acceptance round criteria are unreadable.`, nothing written.
- **The in-round inventory, on the snapshot.** `decision-sequence.ts`, `release-mapping.ts`, `readiness.ts` and the projector take their configuration as required arguments. A missing one throws `TypeError`; it is never read from the store. The static guard pins the five modules.
- **Readiness after a change.** Every requirement serves `follows`. `executiveApproverNotNeeded` is listed while an editable assessment's risk names an approver its rating does not need under the appetite passed, and clearing the approver removes it.
- **Contract.** Added components `AcceptanceRoundCriteria` and `ReadinessFollows`. Five base nodes are modified, each imaged from `PHASE_22_BASE` and listed in `PHASE22_CONTRACT_IMAGES`.

## Call sites and the configuration each now receives

| Call site | Receives |
| --- | --- |
| `risk-decisions.ts` `recordRiskDecisions`: `decisionTermsFor` (authority, review date), `allowedActFor`, `deriveAcceptanceState` | snapshot: `criteriaAppetite(criteriaFor(open))` |
| `risk-decisions.ts` `assertAcceptanceStateMatchesRows` | snapshot of the newest acceptance round (null criteria: the defaults) |
| `acceptance-rounds.ts` `submitFinalAssessment`: readiness re-check, first states, the round's `criteria` | `currentCriteria(now)`, read once: the new round's snapshot |
| `assessment-workflow.ts` release and close: `projectReleaseReadiness`, `validDecisionOf`, `mapDecisionToRiskFields` | snapshot: `criteriaAppetite(criteriaFor(open))` |
| `acceptance-rounds.ts` `loadAcceptanceReadFacts.appetite`: the analyst's release readiness, `projectAcceptanceRoundSummary`, and through `assessment-scope.ts` `projectViewerActs` (the pending count) and `projectRiskDecisionBlock` (analyst and participant: authority, acts, previews) | snapshot while a round is open; `riskAppetite()` otherwise |
| `executive-approvers.ts` the batch; `risk-workflow.ts` create and update (3 calls); `risk-changes.ts` (1 call): `assertEligibleExecutiveApprover` | `namingAppetite`: snapshot while a round is open (defence in depth behind `ACCEPTANCE_ROUND_OPEN`); `riskAppetite()` otherwise |
| `acceptance-rounds.ts` the analyst detail's `submissionReadiness` (both forms) | current: `riskAppetite()`, `reviewPolicy()`, `riskBands()` |
| `assessment-review.ts` "Mark reviewed" readiness | current: `riskAppetite()`, `reviewPolicy()`, `riskBands()` |
| `risk-register.ts` `projectRegisterDecision`: `projectRiskAuthority` | current: `riskAppetite()` |
| `acceptance-rounds.ts` the summary's `criteriaDifferFromCurrent` | `criteriaDifferFromCurrent(snapshot, new Date())` |

These keep the current getters, as the plan directs:
- the decision review and review currency;
- the risk workflow's `needsExecutiveApprover` and the risk table;
- the reminders seed;
- the published scale's readers.

`risk-import.ts` keeps `ratingsFollowScale`'s default bands, the bands in force.

Task 1's temporary explicit `riskAppetite()` bridges were removed in Task 2. They were in `acceptance-projection.ts`, `assessment-workflow.ts` and `readiness.ts`.

## Task Commits

1. **Task 1 (tracer): the round's snapshot, decisions under it.** `9dc6a330e` (test, RED), `2baf304ae` (feat, GREEN).
2. **Task 2: every other in-round reader, the static guard.** `a2770ff11` (test, RED), `d46bdf45b` (feat, GREEN).
3. **Task 3: readiness and the contract.**
   - `650b361a0` (test, RED);
   - `cac14e916` (feat, GREEN);
   - `cb598a39a` (fix: the published-keys guard, after verify run 1).

The RED runs:
- **Task 1:** compiled with `--noEmitOnError false`; 11 passed and 5 failed as intended.
- **Task 2:** units 24 of 31 passed with the 7 new cases failing; the integration test failed only its mid-round projection case (6 of 7 passed). The other three new cases pin behaviour Task 1 already gave: mid-round bands, naming, and the review and register on the current appetite.
- **Task 3:** backend units 16 failed of 72; web 3 failed of 86; integration 3 failed of 10.

## Verification

| Verify | Recorded exit | Targeted | Form 6b static guards | Log |
| --- | --- | --- | --- | --- |
| Task 1 | `EXIT=0` | 55 tests: 55 passed, 0 failed | 2,060 tests: 2,048 passed, 0 failed, 12 skipped | exec07/verify-t1.log |
| Task 2 | `EXIT=0` | 142 tests: 142 passed, 0 failed | 2,062 tests: 2,050 passed, 0 failed, 12 skipped | exec07/verify-t2.log |
| Task 3 run 1 | `EXIT=1` | vitest 34 files, 2,035 passed; node 119 passed | 2,062 tests: 2,049 passed, 1 failed (`conflict-reasons.unit`: the published outstanding keys), 12 skipped | exec07/verify-t3-run1.log |
| Task 3 run 2 | `EXIT=0` | vitest 34 files, 2,035 passed; node 119 tests: 119 passed, 0 failed | 2,062 tests: 2,050 passed, 0 failed, 12 skipped | exec07/verify-t3.log |

Task 3's verify includes `api:check`, the web typecheck, the semantic style check, the specification keys, the contract pins, the closed deltas, and form 17's `lms-fixed-inputs` and `e2e-helpers` groups. Each run started with nothing listening on 1337 or 3000.

Before the GREEN commit, these local runs passed:
- `round-criteria`, `contract-catalogue`, `acceptance-schema` and `acceptance-reads` integration: 83 of 83;
- the other touched integration files (`response-rounds`, `risk-proposal-decisions`, `send-back`, `assessment-workflow`, `executive-approvers`, `release-and-close`, `acceptance-rounds`, `assessment-review`): 158 of 158.

## Before-image decision

None of the five nodes had been imaged by an earlier Phase 22 plan: `AcceptanceRoundSummary`, `RiskAuthority`, `ReleaseReadinessRiskRequirement`, `ReleaseReadinessAssessmentRequirement` and `AcceptanceReadinessOutstandingItem`. A one-off script (`exec07/make-images.js`) copied each base node from `PHASE_22_BASE`'s specification (`maxBuffer: 268435456`) into `phase22-contract-before.json`, with the key before it at the base. The fixture diff is 302 insertions and no deletions.

The five pointers are listed in `PHASE22_CONTRACT_IMAGES`. `PHASE22_CONTRACT_DELTA.schemas` gains `AcceptanceRoundCriteria` and `ReadinessFollows`, with a comment naming the five modifications. Phase 22's strip removes the two and restores the five whole, so the earlier deltas and the contract pins are unchanged.

## Deviations from Plan

1. **[Rule 3] Files outside the plan's list.**
   - **Source:**
     - `risk-scale.ts`: exports `riskAppetiteFrom`; `ratingsFollowScale` takes optional `bands`.
     - `acceptance-round-fact.ts`: the open round's `criteria` is read.
     - `risk-workflow.ts` and `risk-changes.ts`: callers pass `namingAppetite`.
     - `assessment-review.ts`: explicit current configuration; `executiveApproverNamed`.
   - **Tests:**
     - `release-and-close.integration` and `assessment-workflow.unit`: the appetite passed.
     - `acceptance-reads.integration` and `assessment-workflow.integration`: `treatmentExpected` in the authority.
     - `assessment-workflow.unit`, `response-rounds`, `risk-proposal-decisions` and `send-back.integration`: `follows` on each requirement literal.
     - `conflict-reasons.unit`: the published outstanding key (`cb598a39a`).
2. **[Rule 1] Task 3 verify run 1** failed one static guard, which pins `AcceptanceReadinessOutstandingItem`'s key enum. It now ends with `executiveApproverNotNeeded`.
3. **Treatment rule (D-14).** No server-side Accept rationale rule keyed on the rating exists; the rule lives in the web's `acceptance-domain.ts`, keyed on `authority.kind`. It is served as `RiskAuthority.treatmentExpected`, under the snapshot in a round and the appetite in force elsewhere. Task 2's behaviour is pinned in Task 3's integration test through the served authority: Moderate's `treatmentExpected` set true mid-round stays false for the round, and is true after resubmission. The web's switch to it belongs to the plan that renders it (22-26).
4. **Additive exports:**
   - `decisionTermsFor`, `DecisionTerms`;
   - `requireAppetite` (decision-sequence.ts);
   - `READINESS_FOLLOWS`, `ReadinessFollows`, `followsOf`;
   - `namingAppetite`;
   - `AcceptanceRoundCriteriaView`;
   - `riskAppetiteFrom`.
5. **The guard's arity table** adds `reviewDateFor` (3), `peerApprovalRequirement` (2) and `ratingsFollowScale` (2) to the plan's five rules.
6. **No `.env.example` change:** the plan adds no setting.

## Executor decisions pending the pilot's confirmation

1. An unreadable snapshot fails the act with a thrown error carrying the safe message. Strapi answers the bare 500 and logs it once; the problems never leave the server.
2. `criteriaFor` refuses a round whose `criteria` was never read (undefined), rather than reading it as a pre-Phase 22 round. `OpenAcceptanceRound.criteria` is optional, so a guard fixture built without it fails closed.
3. `assertAcceptanceStateMatchesRows` reads the newest acceptance round in any state.
4. The detail reads' `appetite` is the open round's snapshot, else the appetite in force. An unreadable snapshot makes those reads fail closed (500).
5. `namingAppetite` loads the open round in the caller's transaction. The batch reads it once for all items.
6. The treatment rule is served as `RiskAuthority.treatmentExpected` (deviation 3).
7. `executiveApproverNotNeeded`:
   - is listed only while outstanding, and only on an editable assessment;
   - is judged under the appetite the caller passes: the current one on the analyst read and "Mark reviewed", the captured one at submission;
   - is last in `SUBMISSION_RISK_KEYS` and in the published enum.
8. `follows` is served on every requirement, release-and-close's included (all null there).
9. The round's criteria and the setting a requirement follows are new components (`AcceptanceRoundCriteria`, `ReadinessFollows`), listed in `PHASE22_CONTRACT_DELTA`, not inline.
10. The summary's `criteria` and `criteriaDifferFromCurrent`:
    - `criteria` is null when no round is open, or the round recorded none;
    - for a pre-Phase 22 round, `criteriaDifferFromCurrent` compares the defaults it follows with the configuration in force;
    - both are served only while a round is open.
11. The web parsers accept `follows`, `criteria`, `criteriaDifferFromCurrent` and `treatmentExpected` as optional and refuse an unknown `follows` value. The contract requires them; requiring them in the parsers would churn about 25 typed fixtures in files outside this plan, so tightening is left to the plan that renders §6.7.
12. `ratingsFollowScale(values, bands)` defaults to the bands in force for its other caller (the import). Readiness always passes the bands.

## Known Stubs

None.

## Self-Check: PASSED

- `round-criteria.integration.test.ts`, `round-criteria-guard.unit.test.ts` and `phase22-contract-before.json` exist.
- Commits `9dc6a330e`, `2baf304ae`, `a2770ff11`, `d46bdf45b`, `650b361a0`, `cac14e916` and `cb598a39a` are in `git log`.
- `git status --short` was empty after the last task commit, and nothing listened on 1337 or 3000.
