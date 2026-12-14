---
phase: 21-admin-web-portal-and-enrolment-lifecycle
plan: "02"
workstream: lms
status: host-verification-pending
completed_tasks: [1, 2, 3]
host_verification: pending
---

# 21-02 execution evidence

Scope: only plan 21-02, tasks in order. No commits, dependencies, lockfiles, identity authority, operational retirement or later plans. Approved authority: `docs/contract-gaps/lms-phase-21-admin-operations.md` §§1–13. Host-pending checks are missing evidence; this document does not claim plan or phase acceptance.

Initial tree clean at dfd3d9eaa; 2e3365638 present. Available origin/main comparison: `git rev-list --left-right --count HEAD...origin/main` → 14/0; `git log --oneline HEAD..origin/main -- apps/backend` → no missing backend changes. `git fetch origin` refused before network access: cannot write `.git/FETCH_HEAD` (Operation not permitted). No history changed.

## Task 1 — implemented and locally tested; host acceptance pending

Added exactly the §4 enrolment attributes and private assignment enrolment/purpose, with nullable lifecycle and no default. JDL extends existing entities/enums/one-way associations. Public single/family leads use a transaction-bound, one-create APPLICANT capability. Legacy approval explicitly retains a null review-needed lifecycle because it records no placement. Its existing identity/family/own-email/dedupe behavior remains in place. Document Service, database single/bulk and entity-manager relation guards refuse unmanaged lifecycle/association writes and history deletion/cloning. Shared pure invariants cover decision/lifecycle pairs, immutable acyclic predecessor, learner/destination/trial/placement consistency and MODULE-purpose exclusion. No portal mutation is served here; later service owners must use the invariants with their narrow capabilities.

Files: enrolment and assignment schemas; JDL; `lms/enrolment/{lead-write,pending,family,approve}.ts`; `lms/model/{enrolment-lifecycle,people,online-test,attempt}.ts`; `lms/register.ts`; model and administrative model tests. The model test's existing custom-file allowlist omitted the already committed tracer; it now composes the existing served-Phase-21 helper. Queue filters remain staged until Task 3, with the existing six tracer unit checks passing at this checkpoint.

Commands from repository root:

| Command | Observed result |
|---|---|
| `pnpm --dir apps/backend grading:build` | pass |
| `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` | pass |
| `pnpm --dir apps/backend exec tsc --pretty false` | final pass; initial nullability error corrected |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | final pass; initial test casts corrected |
| `pnpm --dir apps/csrm typecheck` | pass |
| `pnpm --dir apps/lms api:generate` | pass; declaration unchanged |
| `pnpm --dir apps/lms api:check` | pass |
| `pnpm --dir apps/lms typecheck` | pass |
| `node scripts/lms/check-phase4-contract.mjs --contract` | staged pass: one new served operation, 48 pending; no complete-mode claim |
| `node --test scripts/lms/check-phase4-contract.test.mjs > /private/tmp/lms-21-02-checker-task1.log 2>&1` | 142 passed, zero failed/skipped |
| `pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-name-pattern='^(?!practice retry storage\|the disposable HTTP helper)' .tmp/tests-dist/tests/lms-domain-model.unit.test.js` | filtering did not exclude boot/HTTP cases: 12 passed, two failed, one PostgreSQL skip; SQLite practice upgrade passed; stale allowlist corrected, HTTP listen EPERM remains host-pending |
| `pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-skip-pattern='practice retry storage\|disposable HTTP helper' .tmp/tests-dist/tests/lms-domain-model.unit.test.js` | corrected selection: 12 passed, zero failed; excluded cases not claimed |
| `pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-model.integration.test.js > /private/tmp/lms-21-02-model-task1.log 2>&1` | final: four passed, zero failed, one PostgreSQL skip. Actual disposable SQLite boot, trusted applicant create and unmanaged DS/database/bulk/relation refusals passed. First run: three pass, one failed assertion expecting a code in Error.message; corrected to check structured code |
| `pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-enrolments.unit.test.js` | six passed |
| `git diff --check` | pass |

One initial source/test compiler invocation overlapped; both completed before any boot. Subsequent source and test compiles were sequential. No backend edits overlapped a boot.

Host-pending Task 1 files, run separately and serially with the exact command pattern below: `lms-domain-model.unit.test` (whole file), `lms-admin-model.integration.test` (PostgreSQL), `lms-endpoints-public.integration.test`, `lms-family-enrolment.integration.test`, `lms-admin-enrolments.integration.test`. Socket-dependent checks were not represented as passes. Existing public duplicate/own-email and family-approval HTTP evidence must be refreshed on the host.

```sh
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/<file>.js
```

CSRM measured request/grant/risk-table paths are unchanged in this task; no CSRM unit/browser/performance selection is reached beyond mandatory typecheck. No frontend page/token change. No full suite ran. Earlier Phase 20 PostgreSQL/HTTP/served-operation/UI debt remains debt, not a pass.

Next: Task 2 only, paired audit subject and private preview schema/indexes. Proceed through the explicitly requested local/host split; retain host acceptance pending for each task.

## Task 2 — implemented and locally tested; host acceptance pending

Paired nullable event subjects retain the trusted append-only boundary, including relation-manager actor edits. Version-2 centre events require a stored active actor, target and bounded label; half-null subject writes and corrupt stored half-null pairs are refused. Existing learner events keep their version-1 semantics. Added targetType/targetDocumentId and private reason/correlationId. Subjectless retention is documented in `docs/privacy/lms-retention.md` under the existing approval.

Added the private `LmsImportPreview`, all nine approved attributes, required actor and no CRUD routes/controllers. Generic Document Service, database, bulk and relation writes are refused until the owning import workflow supplies its narrow capability. The UID registry now has 36 domain types plus the existing infrastructure type. All types stay registered with LMS on/off.

Preserved all six historical query indexes and all integrity indexes. Added four PostgreSQL-only query indexes: decision/lifecycle queue; preview status/expiry; preview actor lookup on metadata-derived link columns; audit target/type/time. Existing catalogue-definition checks and repeat/concurrent installation remain intact. Updated the reached index integration count and the boot test's stale pre-21 catalogue totals to 4 Roles/30 Functions/113 FunctionAPIs. These are assertion reconciliations against the already committed catalogue, with no seed/grant change.

Commands from repository root:

| Command | Observed result |
|---|---|
| `pnpm --dir apps/backend grading:build` | pass |
| `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` | pass |
| `pnpm --dir apps/backend exec tsc --pretty false` | pass, source compiles sequentially |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | final pass; first test compile required the fixture's grantsGeneration field |
| `pnpm --dir apps/csrm typecheck` | pass |
| `pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-domain-people.unit.test.js` | eight passed |
| `pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-domain-indexes.unit.test.js` | five passed |
| `pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-schema-sync-probe.unit.test.js` | five passed |
| `pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-model.integration.test.js > /private/tmp/lms-21-02-model-task2.log 2>&1` | five passed, zero failed, one PostgreSQL skip; actual SQLite subjectless append, append/delete refusal, preview CRUD refusal, LMS-disabled restart/history retention |
| `pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-domain-boot.integration.test.js > /private/tmp/lms-21-02-boot-task2.log 2>&1` | 14 passed, zero failed, one PostgreSQL skip; all four LMS on/off × seeds on/off combinations, identical registered UID sets |
| `pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-skip-pattern='practice retry storage\|disposable HTTP helper' .tmp/tests-dist/tests/lms-domain-model.unit.test.js` | 12 passed; exact composed JDL/UID/schema/route checks |
| `node scripts/lms/check-phase4-contract.mjs --contract > /private/tmp/lms-21-02-contract-task2.json` | staged pass, one served Admin operation/48 pending |
| `git diff --check` | pass |

Host-pending Task 2: PostgreSQL portions of administrative model, model boot and query-index integration (including idempotence, physical index definitions and concurrent installation), plus `authorization-matrix.integration.test` for unchanged CSRM admission. Use the exact serial compiled-file command pattern above; the index file is `lms-domain-indexes.integration.test`. CSRM request/grant/risk-table measured paths remain unchanged: bootstrap touches LMS-only tables and does not change a measured navigation or API path, so no new performance selection is reached. API inputs/declarations did not change in this task; Task 1's LMS checks remain current. Full suites not run.

Next: Task 3 only, synthetic pre-21 populated upgrade and repeatable backfill, then installed queue-filter acceptance. No later plan is authorized.

## Task 3 — implemented and locally tested; host acceptance pending

Added `lms/enrolment/backfill.ts` and its unconditional boot seam after additive schema/integrity checks, before seeds/workers and server use. Read-only inspection produces counts without personal data. The applying transaction reserves SQLite's writer before reads; PostgreSQL locks candidate leads and referenced learner/class parents in stable order. It changes only lifecycleStatus, never documentIds, timestamps, identities, grants, membership, predecessor, contacts or events. Existing lifecycle rows, including closed rows, remain unchanged. Duplicate recorded open tuples stay review-needed.

Evidence rule: the old approval service/event stores no placement tuple. Neither a single current class nor several current memberships proves historical placement; both old approved fixtures therefore remain null, with access unchanged. ENROLLED can be inferred only from an already recorded complete class/period/subject tuple, validated against the destination, verified learner, existing membership and absence of competing open tuples. This supports partial-upgrade reconciliation without inventing history; it does not reconstruct class/period from membership. Null APPROVED is the approved placement-review presentation input for later web plans.

Synthetic upgrade test uses committed pre-model backend dfd3d9eaa, checks that lifecycle/preview are absent, populates old family/guardian, profile, class, Role/grant and subjectful approval data, and reviews dry counts before upgrade: APPLICANT 1, REJECTED 1, REVIEW 2. It explicitly strengthens the disposable legacy subject columns to physical NOT NULL to exercise populated SQLite rebuilding, then checks both become nullable. Snapshots preserve identities, profile/Role/Function/FunctionAPI links, class membership, family/guardian links, row/documentIds, updatedAt and event/dedupe history across disabled/enabled boot and repeat. Approval replay uses a real stored active Strapi administrator and a provisioner that throws if invoked; snapshots remain identical. A synthetic already-recorded placement tuple reconciles once, and a closed row remains closed on repeat. This is disposable upgrade proof, not production ETL.

The existing collection tracer now projects installed lifecycle/class/period/subject/contact state with an explicit safe allowlist, including real SubjectLevel.displayName and nullable period-name fallback. All four formerly staged filters operate before count and page; contactPending filters JSON array cardinality through metadata-derived SQL on each dialect and returns only ids to the query predicate. Unknown references still receive uniform 404; no new Admin operation is served. Private contact snapshots never appear in the response. HTTP filter acceptance remains host-pending even though the SQL and query/projection unit checks pass.

Additional reached seam: `ai-run-boot.unit.test.ts` isolates the new LMS migration step exactly as it already isolates other database bootstrap steps, preserving its CSRM sweep assertions. No shared request, grant-query, transport or measured performance path changed; mandatory CSRM typecheck passes and the CSRM HTTP matrix remains host-pending. No risk-table or page/style path is reached.

Commands from repository root:

| Command | Observed result |
|---|---|
| `pnpm --dir apps/backend grading:build` | pass |
| `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` | pass |
| `pnpm --dir apps/backend exec tsc --pretty false` | final pass; initial Pick/index-signature mismatch corrected |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | pass; compiled after source compilation completed |
| `pnpm --dir apps/csrm typecheck` | pass |
| `pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-enrolments.unit.test.js` | eight passed, zero failed/skipped; includes actual installed projection and before-count/page predicates, both dialect SQL forms and strict boolean/refusal/no-store checks |
| `pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-upgrade.integration.test.js > /private/tmp/lms-21-02-upgrade-task3.log 2>&1` | final: two passed, zero failed, one PostgreSQL skip. Earlier fixture attempts each had one pass/one fail/one skip: missing legacy seeded profile, then missing legacy request body; corrected fixture/profile and `{data:{}}` request, then reran the complete file |
| `pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/ai-run-boot.unit.test.js` | three passed, zero failed/skipped |
| `pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-domain-invariants.integration.test.js > /private/tmp/lms-21-02-invariants-task3.log 2>&1` | 16 passed, zero failed, one PostgreSQL skip; all 18 named integrity indexes, reference guards, assignment/attempt/profile keys, enrolment and event guards, repeat/refused boot and environment restoration |
| `pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-domain-boot.integration.test.js > /private/tmp/lms-21-02-boot-task3.log 2>&1` | 14 passed, zero failed, one PostgreSQL skip; all four flag/seed combinations on the final source |
| `node scripts/lms/check-phase4-contract.mjs --contract > /private/tmp/lms-21-02-contract-task3.json` | staged pass, one served Admin operation/48 pending |

Read-only schema review also compared the three changed existing schemas with HEAD: exact approved added attribute sets, no removed attributes, all previous definitions unchanged except removing required from both audit subject attributes, and no lifecycle default. Exact composed JDL/schema/UID assertions passed in Task 2; Task 3 changes no JDL/schema fields.

Local implementation is complete for all three tasks. The final upgrade rerun also passed with a non-empty persisted contact array: true selects one row and false selects the other three. Positive HTTP cases for lifecycle/class/period/contact counts and redaction are compiled, with their execution host-pending. PostgreSQL query-index installation remains host-pending; SQLite no-SQL behavior is covered by the passing index unit selection. No plan 21-03 or later was started.


## Final review and host continuation

All three tasks were implemented and tested locally in order, with this summary saved after each task. Host acceptance remains pending; neither plan nor phase acceptance is claimed. All backend source/test runs have exited. HEAD remains dfd3d9eaa. No commit, dependency, manifest, lockfile, generated declaration, route inventory or other application's source changed. The working tree contains only this plan's implementation, reached tests, retention policy and handoff/state evidence. `git diff --check` passes. Available remote tracking is unchanged; fetch could not write `.git/FETCH_HEAD`, so no remote synchronization occurred.

No full backend, LMS or CSRM suite ran. No CSRM browser or performance test is reached by this model-only diff: shared request/grant/transport/writer paths and the Phase 8 measured routes remain unchanged. Mandatory CSRM typecheck passed for each task. Existing 21-01 host results remain historical evidence; they do not establish 21-02 acceptance. Earlier Phase 20 PostgreSQL/HTTP/served-operation/UI debt remains attributed as recorded in 21-01 and the workstream state. No browser layout, configured mail delivery or export production-download probe is reached; the latter belongs to 21-22.

Run host checks separately, serially, after the existing build/source/test compilation steps above. Each following command is **host-pending**, not a pass:

```sh
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-domain-model.unit.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-public.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-family-enrolment.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-enrolments.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/authorization-matrix.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/served-operations.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/contract-catalogue.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-contract.integration.test.js
```

Disposable PostgreSQL credentials and confirmation must already be configured on the host per the plan; never target a normal database or print credentials. These commands require the gate, so missing configuration is a failure rather than a skipped pass:

```sh
LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-model.integration.test.js
LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-upgrade.integration.test.js
LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-domain-invariants.integration.test.js
LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-domain-boot.integration.test.js
LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-domain-indexes.integration.test.js
```

The other application's API check remains an owning-workflow host check, with its generated diff reviewed rather than silently accepted:

```sh
pnpm --dir apps/csrm api:check
```

For the local model selection, the exact shell command (without Markdown table escaping) was:

```sh
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-skip-pattern='practice retry storage|disposable HTTP helper' .tmp/tests-dist/tests/lms-domain-model.unit.test.js
```

Resume only this plan's host verification and working-tree review. Do not commit or start 21-03 without further instruction.

## Host verification (orchestrator, 2026-12-06)

Review: content-type, JDL and retention changes match the approved record (`docs/contract-gaps/lms-phase-21-admin-operations.md`, enrolment fields table, §9 event-log extension, `LmsImportPreview`, JDL additions). Schema JSON files were re-serialised one attribute per line; content is otherwise additive except the approved nullable `userId`/`userDocumentId` on `lms-event-log`. The tracer now applies lifecycle, class, period and contact filters before count and page. Review warning for 21-23: `contactPending` gathers matching ids into an `$in` list, which grows with the enrolment table; a subquery would bound it.

All runs host, serial, compiled, `--test-reporter=tap`, `IDAMBOX_SEED_LMS=false` in the shell. PostgreSQL runs used a disposable tmpfs `iam_pg_gate` container with throwaway shell credentials and `LMS_PG_GATE_REQUIRED=true`.

| Check | SQLite | PostgreSQL gate |
|---|---|---|
| grading build, maintenance-switch refusal, backend `tsc` (src, tests) | passed | |
| checker tests / `--contract` | 142 passed / staged pass | |
| `lms-domain-model.unit` | 14 passed, 1 skipped | |
| `lms-domain-people.unit` | 8/8 | |
| `lms-domain-indexes.unit` | 5/5 | |
| `lms-admin-enrolments.unit` | 8/8 | |
| `lms-admin-model.integration` | 5 passed, 1 skipped (PG) | 6/6 |
| `lms-admin-upgrade.integration` | 2 passed, 1 skipped (PG) | 3/3 |
| `lms-admin-enrolments.integration` | 5/5 | |
| `lms-endpoints-public.integration` | 27 passed, 3 skipped | |
| `lms-family-enrolment.integration` | 7/7 | |
| `lms-domain-invariants.integration` | 16 passed, 1 skipped (PG) | 29/29 |
| `lms-domain-boot.integration` | 14 passed, 1 skipped (PG) | 28/28 |
| `lms-domain-indexes.integration` | 2 passed, 1 skipped (PG) | 8/8 |
| `lms-record-scope.integration` | (21-01: 16 passed, 2 PG skipped) | 32/32 |
| `lms-domain-seeds.integration` | 18 passed, 2 skipped (PG) | 35/35 |
| `authorization-matrix.integration` (CSRM, unchanged) | 263/263 | |
| `lms-authorization-matrix.integration` | 912/912 | |
| `served-operations.integration` | 15/15 | |
| `contract-catalogue.integration` | 55/55 | |
| `lms-endpoints-contract.integration` | 97/97 | |
| `pnpm --dir apps/lms api:check`, `pnpm --dir apps/csrm api:check`, `pnpm --dir apps/csrm typecheck` | clean, clean, passed | |

The PostgreSQL runs also close 21-01's carried-forward record-scope and seed PostgreSQL cases.

CSRM performance: not re-run. The diff changes no request-path shared code: the backfill runs once at boot, after `ensureLmsDatabaseInvariants` and before the index bootstrap; event-log, enrolment and model guards are LMS-only. 21-01's run (25/25) remains the current evidence.

Not run: full backend and CSRM E2E suites (milestone close). No browser work is reached.
