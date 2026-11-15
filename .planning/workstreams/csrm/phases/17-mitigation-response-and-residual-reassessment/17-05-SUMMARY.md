---
phase: 17-mitigation-response-and-residual-reassessment
plan: 05
subsystem: risk-owner-nomination
tags: [risk-owner, nomination, separation-of-duties, eligible-person, risk-history, openapi, contract-digest, catalogue, tdd]
status: complete

requires:
  - phase: 17-mitigation-response-and-residual-reassessment
    provides: "17-01's approved records (phase-17-participant-read.md \"Separation of Duties\", positions (2) and (10); phase-17-response-rounds.md; the Phase 16 history amendment) and PHASE_17_BASE"
  - phase: 17-mitigation-response-and-residual-reassessment
    provides: "17-02's harness identity riskOwner (identities.riskOwner / users.riskOwner)"
  - phase: 17-mitigation-response-and-residual-reassessment
    provides: "17-03's reasons OWNER_NOT_ELIGIBLE and OWNER_IS_ASSIGNED_ANALYST, PHASE17_CONTRACT_DELTA and phase17-contract-before.json"
  - phase: 17-mitigation-response-and-residual-reassessment
    provides: "17-04's hardened people search (findEligiblePeopleByName beside isEligiblePerson)"
  - phase: 16-risk-curation
    provides: "withMutableAssessmentMutation, updateRiskWithinMutation, recordRiskHistory, the curation batch shape"
  - phase: 13-request-assignment
    provides: "withRequestLock and the request's assignedAnalyst"
provides:
  - "risk-owner-nomination.ts: NOMINATION_BATCH_MAX (200), parseRiskOwnerNomination, nominateRiskOwners, assertEligiblePersonOwner, assertEligibleRiskOwner, requestAssignedAnalyst, RiskOwnerPair, RiskOwnerNominationResult"
  - "PUT /api/v1/risk_assessments/{assessmentId}/risk_owners on idambox-keycloak; controller handler nominateRiskOwners; CSRM_RESPONSE_OPERATIONS.nominateRiskOwners"
  - "RISK_HISTORY_SOURCES analyst, ai-run, nomination, response; RiskHistoryEntry.batchId and the writer's rule; HistorySource kind nomination"
  - "one eligibility rule on riskOwner, treatmentOwner and controlOwner (iam's registered-service 400 first, then 409 OWNER_NOT_ELIGIBLE), riskOwner never the assigned analyst (409 OWNER_IS_ASSIGNED_ANALYST), the request lock on a risk create or update naming riskOwner"
  - "HUMAN_ANALYST_ONLY_OPERATIONS literal and the sentence 'CSRM risk owner nomination requires a human Security Analyst.'"
  - "function.risk_owners.nomination_api (.api.01) granted both ways to role.security_analyst only; design note 15"
  - "spec path, RiskOwnerNominationRequest/Result/Response, RiskHistoryEvent.sourceKind widened; the fixture's RiskHistoryEvent before-image; the served inventory row; the matrix row, mirror and count 42"
  - "web: RISK_HISTORY_SOURCES and RiskHistorySource in risk-curation-domain.ts; riskHistoryEventSchema takes the four sources"
affects: [17-06, 17-08, 17-09, 17-13, 17-14, 17.1]

actuals:
  tokens: 35950  # chars/4 over the realised diff 1b9e4b5a..06eeab10 (143,809 bytes of git diff, 26 files)
  tasks: 3
  commits: 6  # three RED, three GREEN; this summary and the STATE commit follow

tech-stack:
  added: []
  patterns:
    - "A batch that reads the request's assignee takes Phase 13's request lock, then the assessment serialisation (Strapi's nested transaction reuses the outer one)"
    - "One owner eligibility rule shared by every person relation, each path keeping its own registered-service 400 and message first"
    - "A history source with its own required fact (nomination: batchId UUID; response: proposalItem), enforced by the only writer"

key-files:
  created:
    - apps/backend/src/api/csrm-assessment/services/risk-owner-nomination.ts
    - apps/backend/tests/risk-owner-nomination.integration.test.ts
  modified:
    - apps/backend/src/api/csrm-assessment/routes/csrm-assessment.ts
    - apps/backend/src/api/csrm-assessment/controllers/csrm-assessment.ts
    - apps/backend/src/api/csrm-assessment/operations.ts
    - apps/backend/src/api/csrm-risk/services/risk-workflow.ts
    - apps/backend/src/api/csrm-control-implementation/services/control-implementation-workflow.ts
    - apps/backend/src/csrm/risk-history-changes.ts
    - apps/backend/src/api/csrm-risk-history-event/services/risk-history.ts
    - apps/backend/src/policies/csrm-authorization.ts
    - apps/backend/tests/risk-history-changes.unit.test.ts
    - apps/backend/tests/authorization-policy.unit.test.ts
    - apps/backend/tests/iam-human-selectors.integration.test.ts
    - apps/backend/tests/lms-transport-identity.unit.test.ts
    - apps/backend/tests/fixtures/authorization-matrix.ts
    - apps/backend/tests/authorization-matrix.integration.test.ts
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - apps/backend/tests/fixtures/phase17-contract-before.json
    - docs/references/specification.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - docs/references/idambox-csrm-role-function-api-catalogue.json
    - apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json
    - docs/references/served-operations.json
    - apps/csrm/src/features/risk-curation/risk-curation-schema.ts
    - apps/csrm/src/features/risk-curation/risk-curation-domain.ts
    - apps/csrm/src/features/risk-curation/risk-curation-domain.test.ts

key-decisions:
  - "The nomination Function, its FunctionApi, the role-side grant and design note 15 landed in Task 1's GREEN commit (with their PHASE17_CONTRACT_DELTA entries), not Task 3's, so the tracer's mounted analyst call is granted"
  - "Server messages for the two new 409s: 'CSRM owner is not an eligible person.' (OWNER_NOT_ELIGIBLE) and 'CSRM risk owner cannot be the assigned Security Analyst of the request.' (OWNER_IS_ASSIGNED_ANALYST); the web maps the reasons to 17-UI-SPEC's copy"
  - "A risk create, as well as an update, refuses the assigned analyst as riskOwner and takes the request lock when it names a non-null riskOwner"
  - "The nomination's previous-owner Undo is a new batch with its own batchId, never an undo-flagged row"

requirements-completed: []  # ASSESS-21 is ticked only at the pilot's phase complete

duration: 68min
completed: 2026-11-06
---

# Phase 17 Plan 05: Risk Owner Nomination Summary

**A human Security Analyst names, or clears, the owner of 1 to 200 risks in one locked transaction (PUT /api/v1/risk_assessments/{assessmentId}/risk_owners, Undo by sending the previous owners back), every person relation now passes one eligibility rule that never admits the request's assigned analyst as risk owner, and each owner change is a `nomination` history row with its batch id.**

## Performance

- **Duration:** about 68 min (21:09 to 22:17, 2026-11-06), of which the full Strapi suite took 31.7 min
- **Tasks:** 3 of 3, each test-first
- **Files:** 26 changed (2 created), 1,262 insertions, 46 deletions

## Accomplishments

- **The batch (D-17).** `nominateRiskOwners` takes Phase 13's request lock, then the assessment serialisation and the one editable guard (`withMutableAssessmentMutation`, with `assertAssessmentEditable` restated for the actor), and checks every pair before it writes: a risk of another assessment or none is 404 for the whole batch, a withdrawn risk 409 `RISK_WITHDRAWN`, and each owner passes `assertEligibleRiskOwner`. A pair already at its target is `unchanged`; the rest go through Phase 16's `updateRiskWithinMutation` with `source: { kind: "nomination", batchId }` (one `randomUUID()` per call), so each writes one `updated` row whose `riskOwner` change carries display names. The accepted-edit transition runs only when something applied. The body is closed (`{ owners: [{ riskId, ownerId }] }`, 1 to 200 unique pairs, ids 1 to 255 characters) and refused with 400 `CSRM risk owner nomination is invalid.`.
- **One eligibility rule (D-16, D-20; decision 7).** `assertEligiblePersonOwner`: iam's registered-service refusal first (400 with the path's message), a missing user the same 400, then `isEligiblePerson` (409 `OWNER_NOT_ELIGIBLE`). `assertEligibleRiskOwner` adds 409 `OWNER_IS_ASSIGNED_ANALYST`. `risk-workflow.ts` applies it to `riskOwner` and `treatmentOwner`, and `control-implementation-workflow.ts` to `controlOwner`. Each path keeps its own `isRegisteredSourceServiceUser` check first, unchanged. No `accountStatus`-only check is left.
- **History sources (D-19).** `RISK_HISTORY_SOURCES` gains `nomination` and `response`. The writer requires a UUID `batchId` on `nomination` and a `proposalItem` on `response`, keeps `ai-run`'s optional item, and refuses `batchId` and `proposalItem` everywhere else. The published `RiskHistoryEvent.sourceKind` and the web parser take all four sources, and the existing copy reads them (`Risk changed`, `Mitigation control added`).
- **Human only (D-64; decision 5).** The literal is in `HUMAN_ANALYST_ONLY_OPERATIONS` with its own sentence, and its Function is granted on both catalogue sides to `role.security_analyst` only. Jane, the risk owner, the service identity and the role-less agent are refused 403 by grant, proven in the matrix.

## Task Commits

1. **Task 1: Nominate end to end** (tracer)
   - RED `eeb4623f` test(17-05): expect one-step risk owner nomination with history
   - GREEN `9d8b9e3a` feat(17-05): nominate risk owners in one step
2. **Task 2: One eligibility rule for every person relation**
   - RED `1080c912` test(17-05): expect every person relation to refuse ineligible people and the assigned analyst
   - GREEN `52c0c8c1` feat(17-05): one eligibility rule for risk, treatment and control owners
3. **Task 3: Publish, grant and prove**
   - RED `2554a244` test(17-05): expect the nomination operation granted to human analysts only
   - GREEN `06eeab10` feat(17-05): publish and grant risk owner nomination

## Verification

| Run | Result | Duration |
| --- | --- | --- |
| Task 1 RED (history unit, policy unit, nomination file) | 47 passed, 8 failed, 0 skipped of 55 (expected) | 15.7 s |
| Task 1 verify (`17-05-T1-verify.sh`) | exit 0: 94 passed, 0 failed, 0 skipped | 33.4 s |
| contract-catalogue file after Task 1 GREEN (intermediate check) | 34 passed, 0 failed | 14.2 s |
| Task 2 RED (nomination and iam files) | 11 passed, 4 failed of 15 (expected) | 33.8 s |
| Task 2 verify (`17-05-T2-verify.sh`, iam scope check included) | exit 0: 80 passed, 0 failed, 0 skipped | 70.7 s |
| Task 3 RED web (`risk-curation-domain.test.ts`) | 36 passed, 1 failed of 37 (expected) | under 1 s |
| Task 3 RED backend (matrix and catalogue files) | 226 passed, 7 failed of 233 (expected) | 39.3 s |
| `served-operations:write` (with `SERVED_OPERATIONS_WRITE=1`) | 12 passed, 1 skipped (the write marker) of 13 | 15.6 s |
| Inventory drift check (rerun without the write flag) | 13 passed, 0 failed, 0 skipped | 15.4 s |
| Task 3 verify (`17-05-T3-verify.sh`, on the committed tree) | exit 0 | about 33 min |
|   fixture check, `api:check`, `cmp` | clean | |
|   web chain, parity and risk-curation vitest | 14 files, 454 passed | |
|   `typecheck` and `check-semantic-styles` | clean, 0 violations | |
|   matrix, catalogue and lms files | 241 passed, 0 failed, 0 skipped | 39.6 s |
|   **full Strapi suite** | **3,735 passed, 0 failed, 36 skipped of 3,771** | **1,902.8 s** |

- **Full suite against the baseline.** After 17-04 the suite was 3,723 passed, 0 failed and 36 skipped of 3,759 (1,892.2 s). This plan adds 12 tests: 8 in `risk-owner-nomination.integration.test.ts`, 1 in `authorization-policy.unit.test.ts`, 1 in `risk-history-changes.unit.test.ts`, 1 catalogue case and 1 matrix row. The skip count is unchanged.
- **iam's selector file:** 7 passed, 0 failed, 0 skipped in Task 2's verify, and again in the full suite.
- **Route bytes:** this plan does not measure them, and no web route changed. No Playwright run.
- **Plan-level verification:** every file the plan names passed: nomination, history sources, policy, assessment workflow, risk register, curation and iam human-selector. So did the matrix (count raised to 42), the catalogue (both digests and the 129 bearer count byte-identical, never re-pinned), the inventory, lms's counts, the fixture check, `api:check`, `cmp`, the web checks and the full suite.

## Disclosed Edit to iam's Test (decision 14)

- **What changed.** One test only: "risk and treatment owner creates and updates reject services and keep persisted owners unchanged" in `apps/backend/tests/iam-human-selectors.integration.test.ts`. Its title is unchanged.
  - Inside it, a second protected human (`selector-protected-owner`, `Selector 22 Protected Owner`) is created with the Security Analyst role and `runManualProtection`, the way `before` creates `protectedId`. That person is never assigned to the request.
  - For `riskOwner`, the protected-human acceptance names that person. A new assertion shows `riskOwner: protectedId` (the request's assigned analyst since the :91 test) is answered 409 `OWNER_IS_ASSIGNED_ANALYST`, with the risk deep-equal to before.
  - `treatmentOwner` keeps `protectedId`. Every registered-service refusal is unchanged.
- **Scope check.** Task 2's verify compared the file outside that test with `PHASE_17_BASE`, carriage returns stripped, and they are equal. The diff against `PHASE_17_BASE`, +20 −1:

```diff
@@ -115,6 +115,19 @@
 test("risk and treatment owner creates and updates reject services and keep persisted owners unchanged", async () => {
   const h = await harnessPromise;
+  // CSRM Phase 17 (D-20; 17-PLAN-CHECK decision 14): protectedId is the request's assigned analyst since the assignment
+  // test, who can never own its risks, so the protected-human riskOwner acceptance names a second protected human.
+  let protectedOwnerId = "";
+  await h.withBackendFixture(async (backend) => {
+    const root = path.resolve(__dirname, "../../..");
+    const { runManualProtection } = require(path.join(root, "dist/src/iam/identity/write-context")) as typeof import("../src/iam/identity/write-context");
+    const roles = await backend.documents("api::role.role").findMany({ filters: { name: "Security Analyst" } });
+    protectedOwnerId = (await backend.documents(USER).create({ data: {
+      username: "selector-protected-owner", email: "selector-protected-owner@idambox.test", displayName: "Selector 22 Protected Owner",
+      accountStatus: "active", protected: false, roles: [roles[0]!.documentId],
+    } as never })).documentId;
+    await runManualProtection(backend, protectedOwnerId, true);
+  });
   for (const field of ["riskOwner", "treatmentOwner"]) {
@@ -122,7 +135,13 @@
     await assertOwnerRefused(await request(`/api/v1/risks/${riskId}`, "PATCH", { [field]: serviceId }), "CSRM Risk reference is invalid.");
     assert.deepEqual(await h.getRisk(riskId), before);
-    assert.equal((await request(`/api/v1/risks/${riskId}`, "PATCH", { [field]: protectedId })).status, 200);
+    if (field === "riskOwner") {
+      const assigned = await request(`/api/v1/risks/${riskId}`, "PATCH", { riskOwner: protectedId });
+      assert.equal(assigned.status, 409, await assigned.clone().text());
+      assert.equal((await assigned.json() as { error: { details: { reason: string } } }).error.details.reason, "OWNER_IS_ASSIGNED_ANALYST");
+      assert.deepEqual(await h.getRisk(riskId), before);
+    }
+    assert.equal((await request(`/api/v1/risks/${riskId}`, "PATCH", { [field]: field === "riskOwner" ? protectedOwnerId : protectedId })).status, 200);
     assert.equal((await request(`/api/v1/risks/${riskId}`, "PATCH", { [field]: ordinaryId })).status, 200);
```

The precedent is Phase 19.1's disclosed edit of lms's `lms-role-migration.integration.test.ts` (19.1-04), accepted by the pilot on 2026-10-24. This edit is for the pilot to carry to iam.

## For lms (decisions 13 and 15)

- **`apps/backend/tests/lms-transport-identity.unit.test.ts`:** only its two count assertions changed, each raised by this plan's own numbers. The route-literal count `assert.equal(settings, …)` went from 114 to **115**: one `strategies: ["idambox-keycloak"]` literal in `routes/csrm-assessment.ts`. The non-SCIM served count went from 132 to **133**: one new served operation. The acceptance script (`17-05-T3-lms-acceptance.sh`) exits 0. The diff against `PHASE_17_BASE` is −2 +2:
  - `-    assert.equal(settings, 114);` / `+    assert.equal(settings, 115);`
  - `-    assert.equal(inventory.served.length - inventory.served.filter(route => route.path.startsWith("/scim/")).length, 132);` / `+    … 133);`
- **`docs/references/served-operations.json`:**
  - one new row: `PUT /api/v1/risk_assessments/:assessmentId/risk_owners`, catalogue URL `PUT:/api/v1/risk_assessments/{assessmentId}/risk_owners`, apiName `csrm-assessment`, router `csrm-assessment/routes/csrm-assessment.ts`, handler `api::csrm-assessment.csrm-assessment.nominateRiskOwners`, authStrategies `["idambox-keycloak"]`, policy operation that URL, functionApiIds `["function.risk_owners.nomination_api.api.01"]`, roleIds `["role.security_analyst"]`, specOperationId `risk-owners/nominate-risk-owners`, no web caller yet;
  - plus `generatedAt`.
- No `globals.css` change.

## Contract Keys

- **Added, each entered in `PHASE17_CONTRACT_DELTA`:**
  - the path `/v1/risk_assessments/{assessmentId}/risk_owners`;
  - the schemas `RiskOwnerNominationRequest`, `RiskOwnerNominationResult` and `RiskOwnerNominationResponse`;
  - the Function `function.risk_owners.nomination_api` and the FunctionApi `function.risk_owners.nomination_api.api.01`;
  - the grant `role.security_analyst` → that Function;
  - design note 15, which begins `Phase 17 `.
- **No new component parameter.** The operation reuses `#/components/parameters/AssessmentId`, so `parameters` stays `[]`.
- **Modified:** `/components/schemas/RiskHistoryEvent` (its `sourceKind` enum gains `nomination` and `response`). Its before-image is in `phase17-contract-before.json` with `after: "RiskHistoryChanges"`, copied from `PHASE_17_BASE` by `17-05-before-image.js`. The digest test's fixture list names it.
- **Bearer.** The new operation's bearer is asserted by `PHASE17_USER_BEARER_put_…`, and the operation is outside `servedHuman`, so `USER_BEARER_OPERATION_COUNT` stays 129. Both iam- and lms-owned digests are unchanged.

## Test Expectations Changed from 400 to 409

None existing. No test at the base expected 400 for an inactive owner: `assessment-workflow.integration.test.ts` writes no inactive owner, and its hostile-reference cases (a Risk Type id as `riskOwner`, a malformed relation) still answer 400. So that file was left unchanged, and the new 409 cases are in `risk-owner-nomination.integration.test.ts`. A registered service keeps its 400 and message on every path.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] The catalogue grant moved from Task 3 into Task 1's GREEN commit**
- **Found during:** Task 1, while planning the GREEN step.
- **Issue:** Task 1's mounted behaviour needs Bob's PUT to answer 200. The policy admits an operation only through a seeded grant, and the plan put the Function and its role-side grant in Task 3, so the tracer could not pass end to end.
- **Fix:** `9d8b9e3a` adds the Function, its FunctionApi, `role.security_analyst.functionIds` and design note 15 to both byte-identical catalogue copies. The same commit enters `functionIds`, `functionApiIds` and `roleGrants` in `PHASE17_CONTRACT_DELTA`, so the digest rule held at that commit (the catalogue file passed, 34 of 34). Task 3 still added the spec, the inventory, the matrix, the web change and the catalogue case. Executor decision, pending the pilot's confirmation.

**2. [Rule 2 - Missing critical] The nomination handler answers the inner Risk update's `RiskWorkflowError`**
- **Found during:** Task 2 RED. An unmapped `RiskWorkflowError` reached Strapi's error middleware, which echoed the error name.
- **Fix:** the handler maps it as the other assessment handlers do (`52c0c8c1`, in the controller file of Task 1's list).

### Drift from the Plan's Cited Lines

- `/v1/risk_assessments/{assessmentId}` carries `AssessmentId` at operation level, not path level, so the new operation does the same (`parameters: [{ $ref: "#/components/parameters/AssessmentId" }]`).
- `risk-workflow.ts` `resolveRelations` was at :70-86 and `control-implementation-workflow.ts` `resolveReferences` at :103-130.
- `HUMAN_ANALYST_ONLY_OPERATIONS` was at :147, and `humanAnalystDenialMessage` at :252.
- lms's counts were at :160 and :165, as cited.

### Tooling

- The plan's tracer gate in an interactive run asks for a human-verify checkpoint after the tracer commit. `workflow.auto_advance` is false, but the plan is `autonomous: true` and the launch brief runs through the SUMMARY. The tracer's verify was re-run end to end on the committed content (exit 0, 94 of 94), so execution continued. Executor decision, pending the pilot's confirmation.
- No boot rewrote `apps/backend/types/generated/*.d.ts`; nothing was restored.

## Executor Decisions Pending the Pilot's Confirmation

1. The catalogue grant moved into Task 1 (deviation 1).
2. **Server messages** (API messages, not UI copy; the web maps the reasons to 17-UI-SPEC §U1's copy):
   - 409 `OWNER_NOT_ELIGIBLE`: `CSRM owner is not an eligible person.`
   - 409 `OWNER_IS_ASSIGNED_ANALYST`: `CSRM risk owner cannot be the assigned Security Analyst of the request.`
3. **The Risk create path is covered too.** It refuses the assigned analyst as `riskOwner`, and any create or update naming a non-null `riskOwner` takes the request lock first (the record's "every owner write").
4. **The editable guard is called twice.** `assertAssessmentEditable` is called explicitly inside the batch's mutation, besides the call in `withMutableAssessmentMutation`, so the batch states its guard where 17-06 and 17-09 extend it. It is pure and cheap.
5. **Each path keeps its own registered-service check.** `resolveRelations` and `resolveReferences` keep their `isRegisteredSourceServiceUser` check first and unchanged. The shared rule repeats it for its other callers: one extra identity-source read per owner write.
6. **A nomination Undo is a new batch.** It gets its own `batchId`, and its history rows carry no `undo` flag (the writer allows `undo` only on curation and AI rows).
7. The tracer gate was treated as autonomous (Tooling above).

## Known Stubs

None. The nomination has no web caller yet; the web UI is a later plan's (17-08), as the plan scopes it.

## Threat Flags

None beyond the plan's register: T-17-10, T-17-11 and T-17-12 are each mitigated and proven in the mounted test, and T-17-SC holds because no package was added.

## Self-Check: PASSED

- Created files exist: `apps/backend/src/api/csrm-assessment/services/risk-owner-nomination.ts`, `apps/backend/tests/risk-owner-nomination.integration.test.ts`.
- All six commits exist: `eeb4623f`, `9d8b9e3a`, `1080c912`, `52c0c8c1`, `2554a244`, `06eeab10`.
