---
phase: 04
slug: lms-endpoints-and-the-openapi-contract
status: planned
nyquist_compliant: true
wave_0_complete: false
created: 2026-11-06
---

## R4 prerequisite wiring revision — 2026-11-06

04-02 task1 now implements and directly tests every new module/playback/materialise branch rule, retry submit predicate and policy projector before descriptors reference them. Task2 adds named contract/validators; task3 activates catalogue43/resource union/descriptors and all existing count checks atomically. Exact scope files and policies/lms-record-scope.ts are initial-batch paths. No production route opens in04-02. Module rule/filter/projector support therefore exists before04-03 task2 positive HTTP proof;04-03 task3 expands deep coverage only. Public/admin operations never borrow grant rules. Task count remains3 and the full backend suite remains once per plan; final gate ownership is unchanged.

Exact new rules: student-modules/tutor-modules (module-row lmsClass filters),student-module/tutor-module (moduleId),student-class-recording/tutor-class-recording (recordingId, exact UID),student-homework-video/tutor-homework-video (videoId, exact UID),materialize-owned-attempt (Student-only body.attemptId),own-submittable-submission/own-submittable-attempt (dedicated retry-aware submit). Policy projections map module/class-recording/homework-video to their existing explicit constructors; materialise uses question-set. Catalogue activation's six exact files are a bounded atomic transition so count/registry checks never require a later task.

Canonical04-02 validation task map:1 targeted scope/projection proof retaining current38 descriptors;2 script contract/deletion tests;3 scope/seed/boot/projection proof after atomic43-descriptor adoption. Every test invocation remains future execution work.

## Review revision 2026-11-06

R1: Exact amendments are inventoried in04-02 boot/seed/scope count43;04-03 model/boot/reference custom-route assertions before route introduction;04-11 model JDL composition for requestKey;04-13 frozen UID/schema set of30 historical domain types plus one private infrastructure type. Accepted Phase3 records/controls and unrelated checks remain unchanged. Amendment-aware tests reject extra path/UID/JDL deltas, generic CRUD and missing policies. The analogous reference integration empty-route assertion is included.

R2:04-11 has explicit route/controller/service/test retry ownership after storage;04-13 body/projection task lists its controller. R3:04-16 task2 runs node --test scripts/lms/check-phase4-contract.test.mjs after final mutation fixtures change. Seventeen plans and once-per-plan backend schedule remain unchanged; added tasks have targeted checks only.

Task map amendments:04-02 adds task3 boot catalogue proof;04-03 adds task1 amendment-aware tests/runtime, former tasks become2/3;04-11 task2 storage/JDL andtask3 HTTP retry;04-13 task1 registry/schema then public/body tasks2/3. Canonical targeted commands are in revised PLAN files. Execution remains pending.

# Phase 04 validation strategy

Planning defines future verification; no test was executed in this session. Full authoritative decisions are04-CONTEXT.md; exact operation outcomes are04-OPERATION-DISPOSITIONS.md. This document follows the user's explicit scheduling refinement of P4-21, preserving every required check.

## Test infrastructure and cadence

- Backend runner: installed node:test after strict source/test compilation; existing disposable database/runtime helpers. Targeted commands in each task create/run their exact named tests. New HTTP fixture is introduced in04-03; all later integration files reuse it.
- Control scripts: node --test with disposable repository fixtures. Contract-stage drift in04-02 explicitly marks not-yet-served rows pending; strict --complete in04-16/17 refuses any pending operation or missing coverage.
- Grading: workspace strict CommonJS build and curated pure node:test fixtures. New package is created04-08 and linked offline04-10; no source dependency/infrastructure copy.
- Per-task feedback uses the targeted commands verbatim in each plan. Disposable framework boots can exceed60s; their existing timeout is600000ms and no faster claim is made. Never substitute the ~100min full backend suite for a targeted task check.
- Once per plan: pnpm --dir apps/backend test, including unchanged CSRM authorization matrix. Expected17 runs ≈28h20min, plus targeted and final web checks. Preserve process identity/logs and wait for completion rather than retrying because output is quiet.
- Once in final04-17: complete standing gate (that plan's single backend run; CSRM typecheck,test,test:e2e,api:check; explicit Phase8 performance spec). Earlier plans remain contingent on it and approved contract-gap evidence.
- Final PostgreSQL proof: environment flag must reach test runner, not only an earlier compile command. Use LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test ... after compile. Existing disposable database allowlist/confirmation applies. Missing configuration fails, not skip. Remote transports are replaced; no live credential/provider call is required.

## Per-task map

| Task | Requirements | Check kind | Automated command owner | Infrastructure dependency | Expected phase status |
|---|---|---|---|---|---|
| 04-01-1 | API-01, API-02, API-03, API-04, API-05, API-06, API-07, API-08, API-09 | Targeted automated check | 04-01-PLAN.md task 1 automated command | Installed local controls/toolchain | Pending execution |
| 04-01-2 | API-01, API-02, API-03, API-04, API-05, API-06, API-07, API-08, API-09 | Targeted automated check | 04-01-PLAN.md task 2 automated command | Installed local controls/toolchain | Pending execution |
| 04-01-3 | API-01, API-02, API-03, API-04, API-05, API-06, API-07, API-08, API-09 | Operator decision | 04-01-PLAN.md task 3 automated command | Complete pending review batch; operator | Pending operator |
| 04-02-1 | API-01, API-09 | Targeted automated check | 04-02-PLAN.md task 1 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |
| 04-02-2 | API-01, API-09 | Targeted automated check | 04-02-PLAN.md task 2 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |
| 04-02-3 | API-01, API-09 | Targeted automated check | 04-02-PLAN.md task 3 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |
| 04-03-1 | API-02, API-09 | Targeted automated check | 04-03-PLAN.md task 1 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |
| 04-03-2 | API-02, API-09 | Targeted automated check | 04-03-PLAN.md task 2 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |
| 04-03-3 | API-02, API-09 | Targeted automated check | 04-03-PLAN.md task 3 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |
| 04-04-1 | API-02, API-09 | Targeted automated check | 04-04-PLAN.md task 1 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |
| 04-04-2 | API-02, API-09 | Targeted automated check | 04-04-PLAN.md task 2 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |
| 04-05-1 | API-08, API-09 | Targeted automated check | 04-05-PLAN.md task 1 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |
| 04-05-2 | API-08, API-09 | Targeted automated check | 04-05-PLAN.md task 2 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |
| 04-06-1 | API-03, API-09 | Targeted automated check | 04-06-PLAN.md task 1 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |
| 04-06-2 | API-03, API-09 | Targeted automated check | 04-06-PLAN.md task 2 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |
| 04-07-1 | API-03, API-09 | Targeted automated check | 04-07-PLAN.md task 1 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |
| 04-07-2 | API-03, API-09 | Targeted automated check | 04-07-PLAN.md task 2 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |
| 04-08-1 | API-04, API-09 | Targeted automated check | 04-08-PLAN.md task 1 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |
| 04-08-2 | API-04, API-09 | Targeted automated check | 04-08-PLAN.md task 2 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |
| 04-09-1 | API-04, API-09 | Targeted automated check | 04-09-PLAN.md task 1 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |
| 04-09-2 | API-04, API-09 | Targeted automated check | 04-09-PLAN.md task 2 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |
| 04-10-1 | API-04, API-09 | Targeted automated check | 04-10-PLAN.md task 1 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |
| 04-10-2 | API-04, API-09 | Targeted automated check | 04-10-PLAN.md task 2 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |
| 04-11-1 | API-05, API-09 | Targeted automated check | 04-11-PLAN.md task 1 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |
| 04-11-2 | API-05, API-09 | Targeted automated check | 04-11-PLAN.md task 2 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |
| 04-11-3 | API-05, API-09 | Targeted automated check | 04-11-PLAN.md task 3 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |
| 04-12-1 | API-06, API-09 | Targeted automated check | 04-12-PLAN.md task 1 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |
| 04-12-2 | API-06, API-09 | Targeted automated check | 04-12-PLAN.md task 2 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |
| 04-13-1 | API-07, API-09 | Targeted automated check | 04-13-PLAN.md task 1 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |
| 04-13-2 | API-07, API-09 | Targeted automated check | 04-13-PLAN.md task 2 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |
| 04-13-3 | API-07, API-09 | Targeted automated check | 04-13-PLAN.md task 3 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |
| 04-14-1 | API-07, API-09 | Targeted automated check | 04-14-PLAN.md task 1 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |
| 04-14-2 | API-07, API-09 | Targeted automated check | 04-14-PLAN.md task 2 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |
| 04-15-1 | API-07, API-09 | Targeted automated check | 04-15-PLAN.md task 1 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |
| 04-15-2 | API-07, API-09 | Targeted automated check | 04-15-PLAN.md task 2 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |
| 04-16-1 | API-01, API-02, API-03, API-04, API-05, API-06, API-07, API-08, API-09 | Targeted automated check | 04-16-PLAN.md task 1 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |
| 04-16-2 | API-01, API-02, API-03, API-04, API-05, API-06, API-07, API-08, API-09 | Targeted automated check | 04-16-PLAN.md task 2 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |
| 04-17-1 | API-01, API-02, API-03, API-04, API-05, API-06, API-07, API-08, API-09 | Targeted automated check | 04-17-PLAN.md task 1 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |
| 04-17-2 | API-01, API-02, API-03, API-04, API-05, API-06, API-07, API-08, API-09 | Targeted automated check | 04-17-PLAN.md task 2 automated command | Installed toolchain; disposable runtime where specified by task | Pending execution |

## Required operation and actor proof

All47 ledger entries must have explicit outcomes:43 grant operations including existing platform access,3 public content operations,1 admin operation. Run Student1/Student2,linked/unlinked Tutor,dual Tutor/CSRM Security Analyst with each app-bound client,anonymous,no-enrolment,inactive,invalid credential,app-disabled andseed-disabled. Each row asserts grant/scope/projection and mutation side effects. Public/admin/prerequisite-unavailable/nonserved capabilities are explicit dispositions; absence is not a passing assertion.

Test forged server fields and parents, scope before counts/pagination/aggregation, nested pre-submit answers and unreleased marks, owner Tutor Student projection, real upload option/passage owner chains, bytes/provider calls after authority, released edit refusal, retries/duplicates and transaction rollback/races. Both engines prove attempt uniqueness/freeze/save-submit, publish-edit-reset, materialisation/practice replay, shared budget claims and admin approval uniqueness/local rollback. Source pure grading/mastery/aggregate fixtures retain meaningful semantics.

## Mutation and drift controls

Remove or change one runtime route, grant, path parameter, bearer/public security declaration, scope descriptor, served disposition or required projection assertion and assert strict drift/coverage fails. Approval verifier tests changed records/controls/plans, missing coverage, escaping paths, partial/synthetic approval, invalid date/revision, NO_CHANGE edits and material amendments. Frozen source/contract records cannot be silently amended after approval.

## Complete standing gate: final04-17

Run from repository root, record each outcome:

1. pnpm --dir apps/backend test (04-17's one full backend run).
2. pnpm --dir apps/csrm typecheck.
3. pnpm --dir apps/csrm test.
4. pnpm --dir apps/csrm test:e2e.
5. pnpm --dir apps/csrm api:check.
6. pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts.

Require unchanged Phase8 budgets, fresh raw evidence and approved record/control/plan coverage. Orchestrator commits approved generated schema before api:check's committed comparison. Historical D1/D2/D3 are not current waivers; missing historical raw baseline cannot be invented or converted into cross-host delta. All failures block phase completion until independently dispositioned.

## Approval and environment stops

04-01 ends at complete-batch operator approval; this validation plan supplies none. Every later plan checks approved and implementation modes before mutation. Missing operator, disposable PostgreSQL confirmation, runtime/browser availability or comparable required performance evidence is recorded as blocked. No toolchain installation/network/Git mutation is authorized here. Future raw outputs and exact command/revision/duration/exit evidence belong in04-EVIDENCE.md and each plan summary; logs are execution artifacts, not planning proof.

