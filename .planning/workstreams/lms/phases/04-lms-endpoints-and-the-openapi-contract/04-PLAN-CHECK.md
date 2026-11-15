# Phase 04 plan review — passed after revision round 2

Current verdict: **VERIFICATION PASSED** on2026-11-06. All R1–R4 findings below are closed; no blockers or warnings remain. Historical findings are retained as review evidence, not current defects. Approval remains pending.

Reviewed 2026-11-06: 17 plans. Static review only; no application, database or implementation test was run. All plan structures pass. API-01..API-09 and P4-01..P4-23 have implementing tasks. Sequential dependencies are valid. Approval remains pending; the first plan stops at the operator decision and later plans check the approved batch before mutations. The requested suite schedule is preserved.

## Findings

### R1 — BLOCKER: Existing invariant tests must admit exactly the reviewed Phase 04 amendments

The required backend suite cannot pass the proposed changes with the current test surface:

- `apps/backend/tests/lms-domain-boot.integration.test.ts:50` requires every LMS route array to be empty; line63 expects 38 FunctionAPIs. Plans04-02/03 introduce 43 FunctionAPIs and routes.
- `apps/backend/tests/lms-domain-model.unit.test.ts:29` pins the exact accepted Phase03 JDL section; plan04-11 adds requestKey. Lines76–89 require frozen registered UIDs and forbid route/controller/service directories; plan04-13 adds the limiter type and earlier plans add routes.
- Neither test nor `apps/backend/src/lms/model/uids.ts` appears in any plan affected-path inventory. The latter supplies the frozen schema/type registry used by these assertions.

Required property: every mandatory existing check remains meaningful and compatible with the exact approved amendments; necessary expectation/registry updates are in the initial approval batch before mutation. One possible remediation is amendment-aware assertions in the exact responsible plans, preserving accepted historical record bytes, unrelated invariants and fail-closed route/scope checks. These files cannot be silently repaired outside the approved surface.

### R2 — BLOCKER: Task file inventories must contain every implementation mutation

The precedent control enforces both plan coverage and the task file list (`scripts/lms/verify-phase3-contract-batch.mjs:205`). Plan04-11 task2 requires practice HTTP retry creation through the first task’s route/controller/service, but its files list omits all three. Plan04-13 task2 hardens selection handlers, but omits the public-selection controller; the action also needs the limiter for behavior not assigned to its first task if implemented there.

Required property: no described task needs an undeclared file mutation, and each targeted proof can pass under that task’s approved path set. Inventory the actual files or assign all such behavior to a task that already owns them; do not weaken the control.

### R3 — WARNING: Newly changed drift mutation tests must run

Plan04-16 task2 modifies `scripts/lms/check-phase4-contract.test.mjs`, but its verify command executes only backend concurrency/matrix tests. The backend suite does not execute scripts/lms tests, and final --complete checks live drift rather than the deletion fixtures. The earlier04-02 script-test run predates these edits.

Required property: updated control mutation fixtures are executed against their final bytes before declaring them proved. A targeted invocation of that script test in04-16 is one possible solution.

## Additional checks

No deferred frontend, worker, exam-token or authoring feature was pulled into this phase. Trusted lifecycle authority, create-only provisioning, limiter shared storage, both-engine proof, nested/private-media projections and all operation/actor outcomes have executable tasks. The reserved T-04-SC cross-cutting row is exempt from the workflow’s threat identifier collision detector. Estimates85k/65k are below the100k configured budget; confidence is low and no calibrated runtime precision is claimed. Deterministic failing-direction/path probes were not supplied in this review prompt, so those probe-only dimensions make no finding.

Result: two blockers and one warning require revision. No approval or execution authorization is supplied by this review.


## Revision round 1 — 2026-11-06

R1 CLOSED: exact count amendment is04-02 task3; route/handler/directory expectations are04-03 task1, including the analogous reference integration assertion; requestKey/JDL composition is04-11 task2; bucket UID/schema registry addition is04-13 task1. These paths are explicit initial-batch inputs and historical records remain unchanged.

R2 CLOSED:04-11 task3 explicitly owns all retry route/controller/service mutations;04-13 task3 owns the selection controller. R3 CLOSED:04-16 task2 now runs the changed script mutation-test suite.

### R4 — BLOCKER: Scope prerequisites must be wired before dependent compilation and HTTP proofs

Plan04-02 task2 adds new typed resources/descriptors and immediately runs the scope unit suite. That existing suite requires every descriptor’s branch rule to exist in LMS_ENTITY_RULES or LMS_FILTER_RULES (`apps/backend/tests/lms-record-scope.unit.test.ts:122`). The affected files do not include the predicate/filter modules; module rules are assigned to04-03 task3 and new media/materialise work is later still. Tests cannot accept dangling rule names, nor may descriptors borrow a rule for an incorrect parent chain.

The record-scope policy also declares exhaustive `Record<LmsOperationDescriptor[resource], string | null>` projection mappings (`apps/backend/src/policies/lms-record-scope.ts:23`). No plan inventories this file. Extending the resource union with module/playback resources requires its matching projector mapping before strict compilation and response use.

Within04-03, task2 requires working positive module list/detail HTTP proof before task3 creates module parent-chain filters/predicates. Its task file list cannot implement that prerequisite itself.

Required property: every registered descriptor has a correct executable scope rule and policy projector mapping by the targeted compile/scope check that first consumes it; every positive HTTP proof runs after its scope prerequisites. All necessary paths must belong to the initial digest-bound approval and task inventories. One possible remediation is installing complete reviewed scope-rule and projector wiring with catalogue adoption, then using subsequent feature tasks for HTTP/projection expansion. Reordering or changing task ownership is also valid; weakening registry coverage or admitting temporary global access is not.

Round1 result: original two blockers and one warning resolved; one prerequisite-wiring blocker remains. No implementation test was run and approval is still pending.


## Revision round 2 — final independent verdict, 2026-11-06

R4 CLOSED:04-02 task1 now owns filters, predicates, explicit projection constructors, the exhaustive policy projector map and scope tests. It implements every module, recording, homework-video, materialise and retry predicate before descriptor activation. Exact route/body identifier keys and parent chains are stated. It proves these rules directly while preserving the current38-descriptor contract; task3 then activates the resource union,43 descriptors/catalogue and all three seed/scope/boot count assertions together. No route opens during04-02. Module scope prerequisites therefore precede04-03 task2’s positive HTTP proof;04-03 task3 only expands deep/race coverage. All prerequisite paths and exact rules are bound by04-01.

R1–R3 remain CLOSED under the revised ordering. The model/route assertions precede the first route creation; JDL and infrastructure-registry amendments occur at their responsible stages. Retry/selection mutations have exact task ownership. Final drift mutation fixtures execute in04-16 task2.

Rechecked all17 plan structures: valid; each has2–3 tasks. All nine API requirements and all23 context decisions are covered by implementing actions. The17-wave graph is sequential and acyclic.01 remains the complete pending-batch/operator checkpoint; later plans gate before mutation. All operation/actor, scope/projection, lifecycle, storage, provisioning, concurrency and compatibility outcomes remain assigned. Targeted checks remain per-task; backend suite runs once per plan;04-17 owns the complete standing gate and mandatory configured PostgreSQL proof. Fixed decisions and deferred scope remain intact.

Final result: **VERIFICATION PASSED — zero blockers, zero warnings.** This is a plan review only. No implementation, contract approval, application/database execution, network call or Git mutation occurred. Execution and the attributable approval checkpoint remain future work.
