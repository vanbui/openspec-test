---
phase: 17-mitigation-response-and-residual-reassessment
plan: 13
subsystem: response-decisions
tags: [responses, decisions, undo, lapse, risk-history, contract, catalogue, authorization-matrix, lms-conformance, tdd]
status: complete

requires:
  - phase: 17-mitigation-response-and-residual-reassessment
    provides: "17-03's PHASE17_CONTRACT_DELTA and before-image; 17-05's response history source and assertEligibleRiskOwner; 17-06's owner rule in the guard; 17-09's round rule, RESPONSE_ROUND_CONTROL_OPERATIONS and responsesDecided; 17-11's items, the rounds read and ResponseItemDecisionView"
  - phase: 16-risk-curation-and-ai-risk-proposals
    provides: "the within-mutation control implementation and Risk steps, withMutableAssessmentMutation, withdrawRisks and reinstateRisks, recordRiskHistory"
provides:
  - "response-decisions.ts: RESPONSE_DECISION_BATCH_MAX (200), parseResponseDecisions, decideResponseItems, lapseUndecidedItemsForRisk, controlImplementationFingerprint, ResponseDecisionResult"
  - "HistorySource member { kind: \"response\"; proposalItem } with a closed per-kind historySourceFields"
  - "POST /api/v1/risk_assessments/{assessmentId}/response_decisions on the shared bearer (CSRM_RESPONSE_OPERATIONS.decideResponseItems), human-only in RESPONSE_ROUND_CONTROL_OPERATIONS and the matrix mirror"
  - "The rounds read's decisions: changed, controlImplementationId and controlLabel"
  - "withdrawRisks lapses undecided items inside its own mutation; Responses decided and the request lifecycle count proposals only"
  - "function.response_rounds.decide_api (.api.01 Decide Response Items) granted to role.security_analyst on both sides; note 15's sentence"
affects: [17-14, 17-15, 17-16, 17-17, 17-18, 17-19]

actuals:
  tokens: 31000  # chars/4 over the realised diff 5333b4b7..60932df9 (124,443 bytes of added lines, 22 files)
  tasks: 3
  commits: 7  # three RED, one deviation RED, three GREEN; this summary and the STATE commit follow

tech-stack:
  added: []
  patterns:
    - "One batch as one withMutableAssessmentMutation inside the request lock, every create, update and removal through the within-mutation steps"
    - "Undo by fingerprint: the SHA-256 of the implementation's writable snapshot at acceptance, compared before removal"
    - "A failure injected through a Proxy over the running Strapi's documents(), after the step under test, proving it ran inside the caller's transaction"

key-files:
  created:
    - apps/backend/src/api/csrm-assessment/services/response-decisions.ts
    - apps/backend/tests/response-decisions.integration.test.ts
  modified:
    - apps/backend/src/api/csrm-assessment/services/round-responses.ts
    - apps/backend/src/api/csrm-assessment/services/response-rounds.ts
    - apps/backend/src/api/csrm-assessment-request/services/request-lifecycle.ts
    - apps/backend/src/api/csrm-risk/services/risk-curation.ts
    - apps/backend/src/api/csrm-risk/services/risk-workflow.ts
    - apps/backend/src/api/csrm-assessment/routes/csrm-assessment.ts
    - apps/backend/src/api/csrm-assessment/controllers/csrm-assessment.ts
    - apps/backend/src/api/csrm-assessment/operations.ts
    - apps/backend/src/policies/csrm-authorization.ts
    - docs/references/specification.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - docs/references/idambox-csrm-role-function-api-catalogue.json
    - apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json
    - docs/references/served-operations.json
    - apps/backend/tests/fixtures/authorization-matrix.ts
    - apps/backend/tests/authorization-matrix.integration.test.ts
    - apps/backend/tests/authorization-policy.unit.test.ts
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - apps/backend/tests/risk-curation.integration.test.ts
    - apps/backend/tests/lms-transport-identity.unit.test.ts

key-decisions:
  - "The decide Function, its grant and note 15's sentence land with the route in Task 1 (17-09 deviation 1's precedent): the mounted proofs need Bob to hold the grant the bootstrap seeds"
  - "A comment takes no decision: it never lapses, and Responses decided and the request lifecycle count proposals only (deviation, Rule 1)"
  - "A lapsed item records the withdrawal's reason as its decisionReason and the withdrawing analyst as decidedBy, with one lapse log event"
  - "The decision log stays within 50 events: a restore that would leave no room for the next decision is RESPONSE_DECISION_UNDO_UNAVAILABLE"
  - "The reason sits on the decision ({ itemId, action, accept?, reason? }), as the plan writes it, for reject, a changed accept and an optional note on any action"
  - "controlLabel is the control's number, then ' · ' and its name (the web's separator), or the number alone"

requirements-completed: []

duration: 62min
completed: 2026-11-07
---

# Phase 17 Plan 13: Response decisions Summary

**A human Security Analyst decides the participants' proposals in one batch once the round is closed: a proposed control becomes a control implementation through the existing within-mutation create (history source `response`, the item named), a proposed owner becomes the risk owner under the nomination rules, a rejection keeps a reason the participants read, Undo works only while nothing has moved on, and withdrawing a Risk lapses its undecided proposals in the withdrawal's own transaction.**

## Performance

- **Duration:** about 62 minutes (2026-11-06T21:12:43Z to 22:15Z; 2026-11-07 local)
- **Tasks:** 3 of 3, each test-first (RED then GREEN), plus one deviation RED
- **Files:** 22 changed (+1,715 −39)

## Task Commits

1. **Task 1 (tracer): Add a proposed control to the risk end to end**
   - RED `6145b916` test(17-13): expect analysts to add and reject proposed controls
   - GREEN `7434135d` feat(17-13): decide proposed controls into mitigation controls
   - Tracer feedback gate: the verify ran end to end on the GREEN content before its commit (exit 0, 52/52); expanded (the batches' precedent; no stop in the binding rules applies).
2. **Task 2: Owner proposals, Undo, the refusals and the lapse on withdrawal**
   - RED `3d1cfa5e` test(17-13): expect owner decisions, Undo, refusals and lapses
   - Deviation RED `066f92e4` test(17-13): expect the lifecycle to count proposals, never comments (deviation, Rule 1)
   - GREEN `164b89b1` feat(17-13): undo decisions safely and lapse items on withdrawal
3. **Task 3: Publish, grant and prove the decision operation**
   - RED `a366ebab` test(17-13): expect response decisions granted to human analysts only
   - GREEN `60932df9` feat(17-13): publish and grant response decisions. Committed before the full suite, and the verify ran on the committed tree (the contract-digest rule).

## Verification

| Verify | Result | Log (in the session scratchpad) |
| --- | --- | --- |
| Task 1 RED | 4 failing of 42 as intended (405 for the unmounted route; the policy literal missing) | `17-13-T1-red.log` |
| Task 1 `<automated>` | exit 0; 52 tests, 52 pass, 0 fail, 0 skipped; 31.9 s | `17-13-T1.log` |
| Task 1 acceptance | exit 0 | `17-13-T1-accept.sh` |
| Task 1 informational | `contract-catalogue.integration.test.js` 37 of 37 | `17-13-T1-extra.log` |
| Task 2 RED | 4 failing of 47 as intended (owner accept 400, restore 409, no lapse); the refusals case already passed (see deviation 4) | `17-13-T2-red.log` |
| Deviation RED | 1 failing of 1 as intended (`LIFECYCLE_COUNTS_A_COMMENT`, 3 !== 2) | `17-13-T2-dev-red.log` |
| Task 2 `<automated>` | exit 0; 62 tests, 62 pass, 0 fail, 0 skipped; 70.4 s (first run: one test's own expectation wrong, fixed in the GREEN commit, deviation 3) | `17-13-T2.log` |
| Task 2 acceptance | exit 0 | `17-13-T2-accept.sh` |
| Task 2 informational | responses, request-lifecycle unit and policy files 57 of 57 | `17-13-T2-extra.log` |
| Task 3 RED | 5 failing of 243 as intended (the row and the Function unserved and unpublished) | `17-13-T3-red.log` |
| `served-operations:write`, then the drift check | write exit 0 (12 pass, 0 fail); drift 13 pass, 0 fail | `17-13-served-write.log`, `17-13-T3-pre.log` |
| Task 3 pre-commit | matrix, catalogue, lms identity and policy files 290 of 290 | `17-13-T3-pre.log` |
| Task 3 `<automated>` (on the committed tree) | exit 0. `api:check` clean; `cmp` identical; web vitest 2 files, 236 tests, 236 pass; catalogue and lms identity files 46 pass, 0 fail; **full Strapi suite 3,882 tests, 3,846 pass, 0 fail, 36 skipped, 2,010.0 s** | `17-13-T3.log` |
| Task 3 acceptance (the plan's bearer and lms commands byte for byte) | exit 0; one `BEARER_OK` line | `17-13-T3-accept.sh`, `17-13-T3-lms-plan.sh` |

Plan-level verification: the decisions, curation, responses, rounds and owner-rules files, the policy unit file, Phase 19's ownership scan, the matrix (with `HUMAN_ANALYST_ONLY_COUNT` at `45 + insightOperations.size`), catalogue and inventory, the contract digest file with this plan's `PHASE17_CONTRACT_DELTA` keys, lms's route and inventory counts, the full Strapi suite, `api:check`, `cmp` and the web chain and parity guards all pass. Both contract digests and the bearer count 129 are unchanged: the digest test passes with them as pinned, and nothing re-pins them. No route bytes were measured: this plan changes no web code and runs no Playwright.

## What the plan asked the summary to record

- **The fingerprint's field order.** `acceptedFingerprint` is the SHA-256 (hex) of `JSON.stringify(controlImplementationWritableSnapshot(implementation))`, the implementation read back through `findControlImplementationForSnapshot`; the snapshot's fixed key order is `control`, `controlOwner`, `controlStatus`, `effectivenessRating`, `evidence`, `implementationDueDate`, `implementedDate`, `reviewDate` (relations as document ids, text or null).
- **`served-operations.json` for lms:** exactly one new row and `generatedAt` (`2026-11-06T19:17:38.291Z` → `2026-11-06T21:38:53.251Z`); 160 → 161 served rows, none removed or changed. The row: `POST /api/v1/risk_assessments/:assessmentId/response_decisions`, `catalogueUrl` `POST:/api/v1/risk_assessments/{assessmentId}/response_decisions`, `routerFile` `csrm-assessment/routes/csrm-assessment.ts`, handler `api::csrm-assessment.csrm-assessment.decideResponseItems`, `authStrategies` `["idambox-keycloak"]`, `functionApiIds` `["function.response_rounds.decide_api.api.01"]`, `roleIds` `["role.security_analyst"]`, `specOperationId` `response-rounds/decide-response-items`.
- **lms's two new counts** in `apps/backend/tests/lms-transport-identity.unit.test.ts`: `assert.equal(settings, …)` **119 → 120** (base 114) and the non-SCIM served count **139 → 140** (base 132), each up by exactly one for this plan's one route in `routes/csrm-assessment.ts`. They are the file's only changed lines since the base (the plan's acceptance command, byte for byte, exits 0).
- **What changed in the specification:** one path, `/v1/risk_assessments/{assessmentId}/response_decisions` (`post`, its one parameter `#/components/parameters/AssessmentId`, the shared bearer); five new schemas, `ResponseDecisionRequest`, `ResponseDecision`, `ResponseDecisionAccept`, `ResponseDecisionResult`, `ResponseDecisionResponse`; and 17-11's `ResponseItemDecisionView` completed (`changed`, `controlImplementationId`, `controlLabel`, all required; its description reworded). No `components.parameters` or `components.responses` key changed, and no existing path changed. `PHASE17_CONTRACT_DELTA` gains the path and the five schemas (Task 3) and `function.response_rounds.decide_api` with `.api.01` and the `role.security_analyst` grant (Task 1); `phase17-contract-before.json` is unchanged, because no key that exists at `PHASE_17_BASE` changed.
- **Identifiers and lines that differed from the plan** (measured at `5333b4b7`, the HEAD before this plan): `HistorySource` `risk-workflow.ts:183` (cited :164), `historySourceFields` :189 (:167), `updateRiskWithinMutation` :263 (:239); `withMutableAssessmentMutation` `assessment-workflow.ts:706` (:592), `assertAssessmentEditable` :234 (:170); `recordRiskHistory` `risk-history.ts:198` (:183), its `response` rule :146 (:136, which 17-05 already changed); `HUMAN_ANALYST_ONLY_OPERATIONS` `csrm-authorization.ts:176` (:147), `humanAnalystDenialMessage` :287 (:239); the matrix mirror `authorization-matrix.ts:87` (:83), `humanAnalystOnly` :370 (:331); `HUMAN_ANALYST_ONLY_COUNT` `authorization-matrix.integration.test.ts:292` (:287), `MATRIX_SERVED_ROW_COUNT` :262 (:258), the mirror drift :316 (:308-311); the policy test's request-assignment case `authorization-policy.unit.test.ts:708` (:674); `PHASE19_1_CONTRACT_DELTA` `contract-catalogue.integration.test.ts:2955` (:2951). As cited: the five within-mutation exports at :220, :272, :293, :308, :331 and `createRiskControlImplementation` :348; `withdrawRisks` :169 and `reinstateRisks` :211; `withRequestLock` :49; the `policies(...)` helper :13; lms's test :143 with its counts :160 and :165. The plan writes the accepted control's effectiveness field as `controlEffectiveness`; the content type's field is `effectivenessRating`, which the code and contract use.

## Worker's notes, and how each was met

1. **Task 3's verify ordering.** GREEN `60932df9` was committed first, then the verify ran in the background into `17-13-T3.log` with foreground polls of at most 9 minutes until `EXIT=0`.
2. **The contract chain.** Every spec and catalogue change went into `PHASE17_CONTRACT_DELTA` in the same commit (`7434135d` for the catalogue keys, `60932df9` for the path and schemas). No before-image entry, because no existing base key changed. The iam- and lms-owned digests and the bearer count 129 are byte-identical: the digest test passed unedited in its pinned values.
3. **lms's count pins.** settings 119 → 120, served 139 → 140 (above). `served-operations.json` gained one row.
4. **The assignment-offer gap and the two open items.** Untouched. `allowedAssignmentActions`, `pickUpState`, `projectAnalystReviewRequest`'s `pickUp`, the view's actions in `request-assignment.ts`, `request-summary-facts.ts` and the web offers are unchanged. No AI path was added or changed (open item 1: nothing to prove here), and neither the My operations' `status` text nor the AI proposals read's reason was touched (open item 2).
5. **Withdrawal's lapse hook.** `lapseUndecidedItemsForRisk` is called inside `withdrawRisks`' own `mutate`, for each applied Risk right after its `withdrawn` history row, and opens no mutation, lock or transaction (Task 2 acceptance). The mounted case injects a failure after the lapse (the withdrawal's AI supersede read, through a Proxy over the running Strapi's `documents()`), reads the items as `lapsed` inside the transaction, and finds the Risk active and every item unchanged after the rollback. `reinstateRisks` does nothing to items.
6. **The full Strapi suite:** 3,882 tests, 3,846 passed, 0 failed, 36 skipped, 2,010.0 s (17-12: 3,836 passed, 0 failed, 36 skipped of 3,872 in 1,981.7 s).

## Deviations from Plan

### Auto-fixed issues

**1. [Rule 3 - Blocking] The decide Function lands with its route, not in Task 3**
- **Found during:** Task 1 GREEN design (17-09 deviation 1 and 17-11's precedent).
- **Issue:** the plan adds `function.response_rounds.decide_api` in Task 3, but Task 1's mounted proof needs Bob to hold the grant, which the bootstrap seeds from the catalogue.
- **Fix:** Task 1 adds the Function with `.api.01`, the `role.security_analyst` grant on both sides and note 15's sentence to both catalogue copies (byte-identical), and the delta's `functionIds`, `functionApiIds` and `roleGrants` in `contract-catalogue.integration.test.ts`, in the same commit. Task 3 publishes the specification and the inventory.
- **Commit:** `7434135d`.

**2. [Rule 1 - Bug] A comment would await a decision forever**
- **Found during:** Task 2 design. `loadResponseDecisionFacts` (`response-rounds.ts`, Responses decided) and `loadLifecycleRoundFacts` (`request-lifecycle.ts`, "Decide {n} proposals from round {n}.") counted every undecided item of a submitted response, comments included. A comment takes no decision (D-38), so any response with a comment would keep v1 release readiness outstanding and the lifecycle step open for ever, now that decisions exist (D-41: "every item that takes a decision has one").
- **Fix:** both reads filter `kind: { $ne: "comment" }`. Test-first: the Task 2 lapse case expects Responses decided met with a comment undecided, and the deviation RED `066f92e4` expects the lifecycle to count 2 (two proposals and a comment) and then 0. `request-lifecycle.ts` and `response-rounds.ts` are outside the plan's file list (`response-rounds.ts` added by the Phase 17 post-execution review on 2026-11-07, confirmed from `git show --stat 164b89b1`).
- **Commits:** `066f92e4` (RED), `164b89b1` (GREEN).

**3. [Test] One assertion's expected shape**
- **Found during:** Task 2 verify, first run. The owner case expected the history row's relation values as `{ documentId, displayName }`; Phase 16's history writes `{ documentId, label }`. The expectation was corrected in the GREEN commit; no code changed for it. **Commit:** `164b89b1`.

**4. [Order] Parts of Task 2 built in Task 1**
- The guard and the grant landed in Task 1, so Task 2's refusals case (round open, named owner, release, Jane, the risk owner, the service identity) passed at RED, as 17-09's deviation 5 records for the same reason. The comment 400 and unknown-item 404 rules are part of Task 1's batch code; they are exercised in Task 2's Undo case, which failed at RED on its first restore.

**5. [Scope] `authorization-policy.unit.test.ts`'s case wording** — the decisions literal joins the test's rounds constant (the plan's mapping); its existing case asserts the rounds' sentence for every member, so the case itself is unchanged.

### Findings left for later (no change made)

- None new. The assignment-offer gap and the batch's two open items stay as the brief records them.

## Executor decisions, pending the pilot's confirmation

1. **The tracer gate** ran as the batches did: the verify passed end to end on the GREEN content, and expansion continued (auto mode is off, but the binding rules list the only stops).
2. **Comments never lapse, and only proposals count as undecided** (deviation 2): a comment takes no decision, so "undecided" never applies to it.
3. **A lapsed item's facts:** `decision: "lapsed"`, `decisionReason` the withdrawal's reason (trimmed, 1 to 500, else null), `decidedBy` the withdrawing analyst, `decidedAt` the withdrawal's instant, and one log event `{ schemaVersion: 1, action: "lapse", by, at, reason }`. The rounds read shows it to analysts with that reason; participants never receive it (17-11's rule).
4. **The log bound:** `decisionLog` holds at most 50 events. A restore is refused `RESPONSE_DECISION_UNDO_UNAVAILABLE` when the log already holds more than 48, so an undecided item always has room for its next decision or a lapse; a stored log that is not a list of at most 50 v1 events fails closed (a plain error, never a guess).
5. **The body:** `{ decisions: [{ itemId, action, accept?, reason? }] }` as the plan writes it (the record's prose puts `reason` inside `accept`; one place for every action is simpler and the spec publishes it). `reason` is trimmed and 1 to 500 characters (Phase 13's `parseReasonText`); required for `reject` (parse-time 400) and for an `accept` that changes a value (400 at the item); optional otherwise and kept in the log. `accept` is closed (`controlId`, `controlStatus` Existing or Planned, `ownerId` id or null, `dueDate` calendar date or null, `evidence` 1 to 2,000 or null, `effectivenessRating`); a proposed owner takes no `accept` values (400).
6. **Accepted control values:** an absent `accept` key keeps the proposal's value; `changed` lists, in the order `controlStatus`, `ownerId`, `dueDate`, `evidence`, those that differ from the proposal; `implementationDueDate` is written only for a Planned control; effectiveness defaults to `Not Assessed` and is not a "changed" value (the proposal has none). The owner passes `assertEligiblePersonOwner` before `CONTROL_ALREADY_ON_RISK` is checked.
7. **An applied repeat:** `accept` on an accepted control is unchanged when it resolves to the same stored values, else `RESPONSE_ITEM_DECIDED`; `accept` on an accepted owner, `reject` on a rejection and `restore` on an undecided item are unchanged. A lapsed item refuses every decision with `RESPONSE_ITEM_DECIDED` and a restore with `RESPONSE_DECISION_UNDO_UNAVAILABLE`.
8. **The transition rule:** `contentChanged` is true when an accept or the restore of an accept actually changed content (a control created or removed, an owner changed); accepting a proposed owner who already owns the Risk is recorded but changes no content.
9. **Restore order for a control:** the item lets go of the implementation first, then `removeControlImplementationWithinMutation` deletes it with its history row (source `response`), so no item points at a deleted record even inside the transaction. Restoring an owner goes back through `updateRiskWithinMutation`, so the previous owner must still be eligible (its refusals answer otherwise).
10. **`controlLabel`:** the library control's number, then ` · ` and its name (the web's `controlLabel` separator), or the number alone; read from `decidedValues.controlId`, so it survives a later manual removal of the implementation (whose id then reads null).

## Known Stubs

None.

## Threat Flags

None beyond the plan's threat model: the one new route is human-only on the shared bearer, inside the one guard, with its matrix row and mounted refusals (T-17-36); restore compares the fingerprint (T-17-37); every decision is on the item, in its log and in the Risk's history (T-17-38).

## Self-Check: PASSED

- Created files exist: `apps/backend/src/api/csrm-assessment/services/response-decisions.ts`, `apps/backend/tests/response-decisions.integration.test.ts`.
- Commits exist: `6145b916`, `7434135d`, `3d1cfa5e`, `066f92e4`, `164b89b1`, `a366ebab`, `60932df9`.
