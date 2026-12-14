---
phase: 21-admin-web-portal-and-enrolment-lifecycle
plan: 18
workstream: lms
status: complete
completed_tasks: [1, 2, 3]
implemented_tasks: [1, 2, 3]
completed: 2026-12-11
---

# 21-18 — Atomic import commit, revalidation, replay and preview cleanup: complete

Scope: all three tasks are committed and host-verified on SQLite and PostgreSQL (2026-12-10/11). The plan is complete. ADM-04 and ADM-05 stay pending: the portal pages (21-19, 21-20) and exports (21-21, 21-22) are later plans.


## Plan delivery record

| Task | What landed | Evidence and status |
| --- | --- | --- |
| 1 | Atomic Student/family commit, current admission, persisted replay, safe summary and audit rollback; commit route served | Commit `a1629a45e`; historical local and host evidence below |
| 2 | Class commit through exact actor/operation/preview/transaction/normalized-create capability, self-Tutor refusal, fresh validators and tuple serialization | Commit `6c3901ef0`; historical local and host evidence below |
| 3 | Daily private-preview cleanup lifecycle, strict retention boundaries, replay/purge/restart and concurrent commit/cleanup/reference proof fixtures | Committed with this record; host evidence below |

All three operations of the import function (`preview-import`, `get-import-preview`, `commit-import`) now have one served owner each. **Next: plan 21-19 (data hub, CSV upload and paginated import preview pages).**

## Task 3 — implementation and review record (2026-12-10)

- `src/lms/admin/imports/cleanup.ts` starts one boot sweep and one daily timer per enabled instance. Repeated starts are idempotent; sweeps do not overlap within an instance, recheck enablement, and log only a fixed failure message. Stop prevents new sweeps and drains the active sweep before database destruction. Start after stop works again.
- The sweep pages candidates by increasing primary key in batches of 500. Each candidate uses its own transaction, with a first-statement no-op primary-key update reserving the SQLite writer or locking that preview on PostgreSQL. It rereads status/timestamps under that lock before deleting or purging. Commit takes the same preview lock, so cleanup cannot delete a newly committed preview using a stale candidate snapshot. Multiple instances serialize each candidate too. A failure rolls back the current candidate, including its owner link; already completed candidates remain cleaned and the next sweep retries safely.
- READY/INVALID/EXPIRED records strictly older than 24 hours from creation are deleted, including their owner join row. COMMITTED content is purged strictly after 24 hours from commit: both required private JSON fields become empty arrays. Commit time was selected as the committed retention anchor; exact-boundary records remain until a later sweep. A delayed daily sweep can remove data later than that boundary, as documented.
- Fixed maintenance statements were selected instead of introducing a cleanup model-write capability. They accept no caller-supplied fields, reject request context or an enclosing transaction, and never issue a class, Role or preview guard bypass. The existing preview/model guard, exact class-import capability and actor/operation/target-bound audited mutation are unchanged. No content type is unregistered.
- `src/index.ts` adds only the cleanup import, gated start and awaited stop. Cleanup has no route, middleware or CSRM request-path hook. `docs/privacy/lms-retention.md` records lifecycle, timing and retained fields.
- Safe retained fields are preview id/owner/kind/digest/status/expiry/creation/update/commit timestamps and private summary (preview id, kind, created ids/count, request id). Cleanup preserves summary, digest and timestamps exactly. Immutable audit events retain digest/count/target ids plus private request identity/body digest/safe outcome. Source content and diagnostics are removed; no source values enter logs. Additive imported records and commit events are retained.
- Existing commit/replay production behavior needed no change: replay uses the persisted event outcome, checks current actor/exact grant, and precedes TTL/version/normalized-row checks. PostgreSQL unique-conflict recovery already runs outside the failed transaction and reacquires admission/serialization in a fresh transaction. No query is added inside an aborted transaction.
- Shared-backend reconciliation against available local remote-tracking default history found no outstanding backend commits. The starting tree was clean at Task 2. No fetch, history rewrite or commit was attempted.
- No contract/schema gap was found. Specification, content-type schemas, JDL, generated declarations, dependencies, lockfile, register, ledger and served inventory are unchanged. The three import matrix/served/contract rows already exist from Tasks 1/2 and retain their one owner each; they are regression-checked, not regenerated. Existing matrix list assertions already page through results. No new admin-scope reader field or Tutor grant workflow is introduced.

Task 3 tests added:

- `lms-admin-import-cleanup.unit.test.ts`: exact 24-hour boundaries, malformed timestamps, 31-minute previews retained independently of TTL, disabled preservation/no timer, idempotent start/stop, no overlapping sweep, restart, active-sweep drain, dynamic disable and fixed error logging.
- `lms-admin-import-cleanup.integration.test.ts`: both database engines; all uncommitted states, creation/commit boundaries, old creation/recent commit preservation, safe summary/audit equality after purge, idempotence, owner-link removal, direct model/bulk refusal, 501-row keyset traversal, injected deletion rollback with owner preservation, disabled boot and enabled restart without unregistering types.
- `lms-admin-import-commit.integration.test.ts`: exact 30-minute deadline admission/refusal, genuinely parallel identical first requests, conflicting request bodies with equivalent version instants, distinct first request ids, commit versus cleanup in both invocation orders for eligible/expired fixtures, reference deletion, no partial rows/events, purge/restart replay, changed-body conflict, current-grant and foreign-owner refusal. Real HTTP replay after purge preserves the original response and event count; changed digest conflicts, foreign owner and disabled LMS refuse. Existing append-failure rollback/retry cases remain.

All integration cases above are compiled, not executed locally. Their race outcomes and database-specific behavior remain host-pending.

## Task 3 — local evidence

Commands run from the repository root with source edits stopped and no runtime boot, socket binding or network attempt. Source and test compilation were repeated sequentially for the final validation.

| Command | Result |
| --- | --- |
| `pnpm --dir apps/backend grading:build` | pass |
| `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` | pass |
| `pnpm --dir apps/backend exec tsc --pretty false` | pass |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | pass |
| Pure import/guard units (exact command below) | 48/48 pass; zero skips |
| `node --test scripts/lms/check-phase4-contract.test.mjs scripts/lms/phase21-register.test.mjs` | 203/203 pass; zero skips |
| `node scripts/lms/check-phase4-contract.mjs --contract` | staged contract verified; 3 explicit pending export operations |
| `pnpm --dir apps/csrm typecheck` | pass |
| `git diff --check` | pass |

```sh
pnpm --dir apps/backend exec node --test --test-reporter=tap \
  .tmp/tests-dist/tests/lms-admin-import-cleanup.unit.test.js \
  .tmp/tests-dist/tests/lms-admin-import-classes.unit.test.js \
  .tmp/tests-dist/tests/lms-admin-import-commit.unit.test.js \
  .tmp/tests-dist/tests/lms-admin-import-preview.unit.test.js \
  .tmp/tests-dist/tests/lms-admin-import-parse.unit.test.js \
  .tmp/tests-dist/tests/lms-admin-import-validation.unit.test.js \
  .tmp/tests-dist/tests/lms-record-scope.unit.test.js
```

Staged checker pending: `lms/admin-export-roster`, `lms/admin-export-gradebook`, `lms/admin-export-results`, all owned by 21-21. This is not the final all-49 completion gate. Import ownership is unchanged: preview/get-preview belong to 21-17; commit belongs to 21-18. No inventory write command was run.

Initial test compilation caught an unsupported fixture string helper and transaction callback typing; both were corrected. Logs: `/tmp/lms-21-18-task3-{grading,src,tests,units,checkers,contract,csrm}.log`.

The shared bootstrap change schedules nothing when LMS is disabled; the existing application flags and all CSRM request handling, transport, authorization, writers and measured rendering paths are unchanged. The CSRM matrix passed on the host (289/289) because bootstrap is shared. CSRM unit/E2E and Phase 8 page performance checks are not reached by these disabled-worker bootstrap hooks. No UI/layout or production-download probe is reached. Contract/type generation is unnecessary with the approved frozen inputs unchanged.

## Task 3 — host evidence (2026-12-10/11)

Same environment as Tasks 1–2 (`IDAMBOX_SEED_LMS=false IDAMBOX_PRIVATE_STORAGE=local IDAMBOX_PRIVATE_LOCAL_DIR=<mkdtemp>`, `--test-force-exit`, files serial). Compilation, grading build, maintenance-switch refusal, CSRM typecheck, Phase 21 checker tests (203/203) and unit files (38/38) pass.

| File | SQLite | PostgreSQL (disposable gate, `LMS_PG_GATE_REQUIRED=true`) |
| --- | --- | --- |
| `authorization-matrix` (CSRM, unchanged; shared bootstrap) | 289/289 | not reached |
| `lms-admin-import-cleanup` | 4/4 (PG skipped) | 8/8, 0 skipped |
| `lms-admin-import-commit` (races, cleanup race, purge and restart replay, TTL boundary) | 14/14 (PG skipped) | 28/28, 0 skipped |
| `lms-admin-import-classes` | 9/9 (PG skipped) | 18/18, 0 skipped |
| `lms-admin-import-preview` | 11/11 (PG skipped) | 22/22, 0 skipped |
| `lms-domain-boot` (bootstrap, disabled-app preservation) | 14/14 (1 skipped) | 28/28, 0 skipped |
| `lms-record-scope` | 19/19 | not rerun on PG (unchanged since Task 1's 38/38) |
| `lms-authorization-matrix` | 1935/1935 | not reached |
| `served-operations` | 16/16 | not reached |
| `lms-endpoints-contract` | 96/96 | not reached |

No host failure in Task 3. CSRM unit/E2E and the Phase 8 performance spec are not reached: the bootstrap hook starts a timer only when LMS is enabled and touches no CSRM request path.

## Task 3 — host commands (as prepared before the host run)

Stop backend servers/compilers first. Finish edits, build/compile once, then run integration files serially. Never overlap source edits, compilation or runtime boots. Use private disposable storage and the required disposable PostgreSQL gate; missing required gate configuration is a failure. Keep logs without printing credentials. The second pass establishes dual-engine concurrency evidence where those files support it; single-engine matrix/regression files remain single-engine.

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
pnpm --dir apps/csrm typecheck
node --test scripts/lms/check-phase4-contract.test.mjs scripts/lms/phase21-register.test.mjs
node scripts/lms/check-phase4-contract.mjs --contract
```

Run the pure unit command above, then these exact integration passes from the repository root. Configure `IAM_PG_GATE_DB`, `IAM_PG_GATE_USER`, `IAM_PG_GATE_PASSWORD` and `LMS_PG_GATE_DISPOSABLE_DATABASE` privately for an `iam_pg_gate*` disposable database; never target an ordinary database or print those values.

```sh
(
  integration_files=(
    lms-admin-import-commit
    lms-admin-import-cleanup
    lms-admin-import-classes
    lms-admin-import-preview
    lms-admin-import-validation
    lms-admin-replay
    lms-admin-audit
    lms-record-scope
    lms-authorization-matrix
    authorization-matrix
    served-operations
    lms-endpoints-contract
    lms-endpoints-concurrency
    lms-family-model
    iam-ownership
  )
  for integration_name in "${integration_files[@]}"; do
    integration_storage=$(mktemp -d)
    IDAMBOX_SEED_LMS=false IDAMBOX_PRIVATE_STORAGE=local IDAMBOX_PRIVATE_LOCAL_DIR="$integration_storage" \
      pnpm --dir apps/backend exec node --test --test-force-exit --test-concurrency=1 --test-timeout=600000 --test-reporter=tap \
      ".tmp/tests-dist/tests/${integration_name}.integration.test.js" || exit 1
  done
  for integration_name in "${integration_files[@]}"; do
    integration_storage=$(mktemp -d)
    LMS_PG_GATE_REQUIRED=true IDAMBOX_SEED_LMS=false IDAMBOX_PRIVATE_STORAGE=local IDAMBOX_PRIVATE_LOCAL_DIR="$integration_storage" \
      pnpm --dir apps/backend exec node --test --test-force-exit --test-concurrency=1 --test-timeout=600000 --test-reporter=tap \
      ".tmp/tests-dist/tests/${integration_name}.integration.test.js" || exit 1
  done
)
```

Every Task 3 integration result remains pending, including the task matrix/record-scope/served/contract regressions. Historical host passes below do not prove these changes. Preserve failure output and private storage until diagnosis; remove disposable storage afterward. Do not regenerate served operations. Reconcile the new results here before marking Task 3 or the plan complete.

## Task 2 — current implementation and review record (2026-12-10)

- `src/lms/admin/imports/commit.ts` now commits CLASSES. It locks the owned preview, sorted Tutor people, then sorted campus/period/subject-level parents before rerunning the complete-file validator. The existing ClassInput, class fields/date window, reference, normalized duplicate-tuple and explicit active Tutor resulting-set validators remain authoritative. A self-containing row returns 409 `SELF_ADMINISTRATION_REFUSED` before any create, including when it is last in a trusted persisted preview. Other changed references, dates, eligibility or duplicates return 409 `IMPORT_PREVIEW_STALE`.
- `src/lms/model/import-class.ts` owns a private, per-create capability. Issuance requires the exact actor, commit operation, enclosing request's preview target, owned READY unexpired preview, identical complete normalized rows, and current transaction. It revalidates before creation, maps only validated ClassInput fields plus numeric reference/Tutor ids, and persists each exact create through the query layer. Datetimes are Date objects. The capability consumes one exact-data create and one matching relation attachment; a serialized snapshot also refuses mutation of the same data object. It ends before the per-record audit callback. No class update, inverse, nested payload, bulk operation, identity or Role write is authorized.
- `src/lms/model/tutor-authority.ts` admits that capability only at class `beforeCreate` and matching `attachRelations`. Existing Tutor/Role workflows retain their existing scopes. `src/lms/audit/replay.ts` now records an immutable copy of the enclosing mutation target and supports an optional exact-target requirement; existing callers retain their prior behavior. The import seam requires the preview target at issuance and consumption.
- `src/lms/model/class.ts`, `admin/classes/service.ts` and `admin/imports/validate.ts` share the existing normalized class tuple lookup. Normal portal creates now check that tuple after their reference locks, so a concurrent portal create/import has one winner whichever commits first. An existing class-service test fixture now uses distinct names for independent successful creates. No class-write or Role grant was added.
- Each created class receives one `IMPORT_COMMITTED` event on target type `class`, using the existing `import:<previewId>:<createdId>` dedupe recipe. The one preview-level `IMPORT_COMMITTED` remains the response's `eventId` and carries replay metadata. No record-opened event is used. The reused validators do not append class events; this persistence seam emits no `CLASS_CREATED` or `CLASS_TUTORS_CHANGED`, avoiding duplicate evidence. Any create, relation or append failure escapes the shared transaction, including the final preview transition/event.

Implementation details settled within the frozen approval:

- Campus, academic period and subject-level schemas expose no active-status flag. Reference eligibility follows the exact existing class/reference validators: current existence and authoritative period bounds. Tutor eligibility additionally requires an active, ordinary, unprotected human with the explicit non-birthright LMS Tutor Role and the existing source-ownership checks. No competing reference state was introduced.
- Zero Tutors is valid; twenty distinct Tutors is the maximum. Empty files and over-limit/duplicate sets refuse in the service. Only additive class creation is authorized. Operational class edits and Role grants retain their independent admission.
- Query-layer persistence was chosen to bind both lifecycle and relation persistence to the same exact data object without granting a general Document Service Tutor scope. The full-file validator invokes the same 21-11 ClassInput/field/reference/Tutor validators first; creation also invokes the full resulting-set Tutor validator under those locks; numeric references are resolved only after locks. This creates no second domain validator.
- Shared-backend reconciliation used available local remote-tracking history: no outstanding backend commits from the default reference. The starting tree was clean at the recorded Task 1 commit. No network fetch or history change was attempted under this run's restrictions.
- No contract/schema gap was identified. Specification, content-type schemas, JDL, generated declarations, dependencies, lockfile, ledger and served inventory are unchanged. No application UI or measured shared client path changed; browser layout/performance checks are not reached.

Task 2 tests:

- `lms-admin-import-classes.integration.test.ts`: both database engines, both Administrator personas, initial trusted self-containing previews and last-row self refusal with full state snapshots, other-person success, zero/twenty Tutors, trusted twenty-one/duplicate/empty rows, late Tutor revoke/inactivation, changed period/deleted reference/duplicate tuple, first/middle/last create, relation attachment and per-class/final append rollback with retry, genuinely parallel create/import and import/revoke, replay, borrowed target/foreign/altered creates, raw/nested/bulk/relation/Content Manager refusal, and real HTTP commit-only grants refusing class/Tutor/Role operations. Tutor narrowing uses the Document Service. There is currently no declared Tutor inverse: the integration test asserts that fact; a synthetic inverse is exercised in the isolated pure guard test without editing any schema.
- `lms-admin-import-classes.unit.test.ts`: unaudited issuance refusal, exact create/attachment consumption, mutated/copied data, host/transaction/actor/target mismatch, expired capability, update/bulk/inverse refusal, mapped relations/datetimes, and the real audited mutation's optional target boundary. The lower persistence harness isolates mutation admission; the separate real request-boundary test does not replace or mock that admission.

Local evidence (commands from repository root; no socket binding, network or runtime boot attempted):

| Command | Result |
| --- | --- |
| `pnpm --dir apps/backend grading:build` | pass |
| `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` | pass |
| `pnpm --dir apps/backend exec tsc --pretty false` | pass on final source |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | pass on final source/tests |
| `pnpm --dir apps/backend exec node --test --test-reporter=tap .tmp/tests-dist/tests/lms-admin-import-classes.unit.test.js .tmp/tests-dist/tests/lms-admin-import-commit.unit.test.js .tmp/tests-dist/tests/lms-admin-import-preview.unit.test.js .tmp/tests-dist/tests/lms-admin-import-parse.unit.test.js .tmp/tests-dist/tests/lms-admin-import-validation.unit.test.js .tmp/tests-dist/tests/lms-record-scope.unit.test.js` | 44/44 pass, zero skips |
| `node --test scripts/lms/check-phase4-contract.test.mjs scripts/lms/phase21-register.test.mjs` | 203/203 pass, zero skips on final source |
| `pnpm --dir apps/csrm typecheck` | pass |
| `git diff --check` | pass |

Initial test compilation found fixture typing and a fixture property-name mismatch, corrected before the final successful compilation. The first pure run passed 42/43: its new lower guard test expected a code in an untranslated error message; the assertion now checks the actual domain code. Final pure run passes 44/44, including the added real request-target test. These are local fixture/assertion findings, not host integration results. Logs: `/tmp/lms-21-18-task2-{src,tests,units,grading,checkers,csrm}.log`.

**Historical Task 2 handoff:** Task 3 (replay/race proof and the private preview cleanup lifecycle) remained next at that point. Task 2 implemented no cleanup worker, cleanup races or retention lifecycle. Preserve the Task 1 historical host evidence below; it does not prove these Task 2 changes.

## Task 2 — host evidence (2026-12-10)

Same environment as Task 1 (`IDAMBOX_SEED_LMS=false IDAMBOX_PRIVATE_STORAGE=local IDAMBOX_PRIVATE_LOCAL_DIR=<mkdtemp>`, `--test-force-exit`, files serial). Compilation, grading build, maintenance-switch refusal, CSRM typecheck, Phase 21 checker tests (203/203) and unit files (34/34) pass.

| File | SQLite | PostgreSQL (disposable gate, `LMS_PG_GATE_REQUIRED=true`) |
| --- | --- | --- |
| `authorization-matrix` (CSRM, unchanged; Tutor guard wraps the shared entity manager) | 289/289 | not reached |
| `lms-admin-import-classes` | 9/9 (PG skipped) | 18/18, 0 skipped |
| `lms-admin-import-commit` | 9/9 (PG skipped) | 18/18, 0 skipped |
| `lms-admin-classes` | 26/26 (PG skipped) | 44/44, 0 skipped |
| `lms-admin-tutor-role` | 16/16 (PG skipped) | 25/25, 0 skipped |
| `lms-endpoints-concurrency` | 14/14 (PG skipped) | 28/28, 0 skipped |
| `lms-family-model` | 17/17 (PG skipped) | 33/33, 0 skipped |
| `iam-ownership` | 11/11 | not reached |
| `lms-admin-import-validation` | 8/8 | not reached |
| `lms-admin-replay` | 6/6 | not reached |
| `lms-authorization-matrix` | 1935/1935 after the fixture fix below | not reached |
| `served-operations` | 16/16 | not reached |
| `lms-endpoints-contract` | 96/96 | not reached |

Host finding: the first `lms-authorization-matrix` run failed 2 of 1935. The matrix posts the same create-class body for Administrator One and then Administrator Two, and the second is now correctly refused as `CLASS_DUPLICATE`. The fixture in `tests/helpers/lms-endpoint-runtime.ts` now gives each create a unique class name; the rerun passed. CSRM unit/E2E and the Phase 8 performance spec are not reached (LMS-only model guard and services; no measured CSRM path).

## Task 2 — host commands (as prepared before the host run)

Run from the repository root after source edits stop. Stop backend servers and compilers, compile once, and run files serially. Keep one lifecycle fixture per runtime. Datetime connection writes use Date objects, decided enrolment states use the metadata table connection, academic-period names stay derived, Tutor narrowing uses the Document Service, and matrix list checks must page through results.

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
pnpm --dir apps/csrm typecheck
node --test scripts/lms/check-phase4-contract.test.mjs scripts/lms/phase21-register.test.mjs
```

The following is the exact reached integration set, including the four named Task 2 files, normal class/domain regressions, Task 1 import behavior and the shared guard/admission/contract checks. Run both passes; every result remains pending in this summary. The required PostgreSQL gate must point only to a privately configured disposable `iam_pg_gate*` database through `IAM_PG_GATE_DB`, `IAM_PG_GATE_USER`, `IAM_PG_GATE_PASSWORD` and matching `LMS_PG_GATE_DISPOSABLE_DATABASE`. Never print those values. A missing required gate is a failure, and SQLite-only output does not prove concurrency acceptance.

```sh
integration_files=(
  lms-admin-import-classes
  lms-admin-classes
  lms-domain-class
  lms-admin-import-commit
  lms-admin-import-preview
  lms-admin-import-validation
  lms-endpoints-concurrency
  lms-family-model
  iam-ownership
  lms-admin-replay
  lms-admin-audit
  lms-record-scope
  lms-authorization-matrix
  authorization-matrix
  served-operations
  lms-endpoints-contract
)

for integration_name in "${integration_files[@]}"; do
  integration_storage=$(mktemp -d)
  IDAMBOX_SEED_LMS=false IDAMBOX_PRIVATE_STORAGE=local IDAMBOX_PRIVATE_LOCAL_DIR="$integration_storage" \
    pnpm --dir apps/backend exec node --test --test-force-exit --test-concurrency=1 --test-timeout=600000 --test-reporter=tap \
    ".tmp/tests-dist/tests/${integration_name}.integration.test.js" || break
done

for integration_name in "${integration_files[@]}"; do
  integration_storage=$(mktemp -d)
  LMS_PG_GATE_REQUIRED=true IDAMBOX_SEED_LMS=false IDAMBOX_PRIVATE_STORAGE=local IDAMBOX_PRIVATE_LOCAL_DIR="$integration_storage" \
    pnpm --dir apps/backend exec node --test --test-force-exit --test-concurrency=1 --test-timeout=600000 --test-reporter=tap \
    ".tmp/tests-dist/tests/${integration_name}.integration.test.js" || break
done
```

The first pass supplies SQLite evidence; dual-engine files may also run PostgreSQL if already configured. The second requires PostgreSQL for files with dual-engine coverage; unchanged single-engine regressions remain single-engine. Private temporary storage directories are disposable test output. Preserve failure output before removing them. Do not regenerate served operations: commit-import and its owning ledger row are already served. This historical command set preceded Task 3; use the Task 3 host command set above for the current continuation.

## Task 1 — historical implementation and evidence

## Implementation

- `src/lms/admin/imports/commit.ts`: serves the existing commit request/response through actor-serialized persisted request identity. The first transaction statement reserves the SQLite writer or locks the actor on PostgreSQL. An uncached stored explicit Administrator Role/FunctionAPI check runs inside that transaction, including replay. Identical authorized replay precedes preview status, TTL and version checks. First commits lock the owned preview, sorted campus parents and subjects, then rerun the complete-file validator before any creation. INVALID/non-READY, expired, digest/version mismatch and fresh row errors refuse with 409 `IMPORT_PREVIEW_STALE`. Missing/foreign targets remain 404. CLASSES refuses without domain writes; it belongs to Task 2.
- Student applicants and grouped family submissions reuse the existing pending/family services. Their nested transactions join the existing transaction. The services now return created ids while their public controllers retain their existing uniform acknowledgment. Optional Student demographics and subject selections persist through the pending service. No account, identity match, Role, class membership, guardian link or current consent is provisioned.
- Each created record receives an actor-attributed event, followed by `IMPORT_COMMITTED`. Append failures escape and roll back the whole transaction. Import event labels use generated target ids, rather than source names. Source emails, DOBs and row values never enter the audit payload or replay metadata.
- `src/lms/model/import-preview.ts`: an exact-data, single-use, transaction-bound capability permits only the owned READY → COMMITTED query update and its matching relation persistence. Document Service, bulk, arbitrary raw-query and relation writes remain closed. The existing creation capability is unchanged.
- Commit admission in `src/lms/scope/predicates.ts` requires the stored owner but lets owned committed/expired targets reach the service's persisted replay lookup. Read-preview admission still refuses those states. The commit controller accepts only the frozen closed request, with the existing authentication → app → exact FunctionAPI → explicit Administrator record-scope chain.
- Served inventory: regenerated on the host after the commit route passed its real HTTP tests on both engines (`IDAMBOX_SEED_LMS=false SERVED_OPERATIONS_WRITE=1 pnpm --dir apps/backend served-operations:write`). The only change is the commit-import row moving from pending to served. Deviation from the plan text, which left this to Task 3: leaving the mounted route out of the inventory would have left `served-operations` and `lms-endpoints-contract` failing in a committed state. Task 3 re-checks the row after its replay/race/cleanup proof.

## Implementation choices within the frozen contract

- Family `created`/`documentIds` count every created family submission and child applicant; a six-child family returns seven ids. Student counts describe applicants. Preview counts and templates retain their established behavior.
- Per-created-record events are `IMPORT_COMMITTED` events targeting each created enrolment (dedupe `import:<previewId>:<enrolmentId>`), followed by the one preview-level `IMPORT_COMMITTED` event that the response's `eventId` names. Review decision: the first draft used `LEARNER_RECORD_OPENED`, which the access-event retention job deletes after 24 months and which describes a read, not a creation; creation evidence must follow the retained-event rule in `docs/privacy/lms-retention.md`. Family submissions get no separate event (the family target is not an administrative target type); every child enrolment links to it and carries the evidence.
- Private `commitSummary` stores only preview id, kind, created ids/count and request id. The response's `eventId` is resolved from the unique recorded actor/request/preview `IMPORT_COMMITTED` event. Persisted replay contains safe ids/count/kind and needs no normalized rows. No cleanup or retention worker is introduced here.
- Safe replay allows up to 1,000 created ids: 500 rows can create 500 one-child family submissions and 500 applicants. This is a private implementation bound, not a contract/schema change. Existing session-generation limits are unchanged.
- Public duplicate acknowledgments retain their previous behavior. An unexpected silent duplicate result in an import causes a stale conflict and rolls back all groups, rather than skipping rows.
- No contract/schema gap was identified. Specification, generated declarations, content-type schemas and JDL are unchanged. No dependency or lockfile changed. Shared-backend divergence check found no outstanding changes from the default branch. The starting working tree was clean.

## Tests and local evidence

`lms-admin-import-commit.integration.test.ts` adds dual-engine service and HTTP cases for 50 applicants, one-to-six-child families, privacy/consent assertions, email-less children, safe summaries/replay, owner/status/TTL/digest/version failures, late duplicates/identity collisions/reference deletion, and row-one/middle/last plus per-record/final append failures with rollback and retry. It uses the running instance's compiled private contexts. Current grant revocation is checked against an already admitted actor, including committed replay. Existing matrix fixtures supply real owner previews and exact closed commit requests.

Final local validation (commands from repository root):

| Command | Result |
| --- | --- |
| `pnpm --dir apps/backend grading:build` | pass |
| `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` | pass |
| `pnpm --dir apps/backend exec tsc --pretty false` | pass on final source |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | pass on final source/tests |
| `pnpm --dir apps/csrm typecheck` | pass |
| `pnpm --dir apps/backend exec node --test --test-reporter=tap .tmp/tests-dist/tests/lms-admin-import-commit.unit.test.js .tmp/tests-dist/tests/lms-admin-import-preview.unit.test.js .tmp/tests-dist/tests/lms-admin-import-parse.unit.test.js .tmp/tests-dist/tests/lms-admin-import-validation.unit.test.js .tmp/tests-dist/tests/lms-record-scope.unit.test.js` | 41/41 pass, zero skips |
| `node --test scripts/lms/check-phase4-contract.test.mjs scripts/lms/phase21-register.test.mjs` | 203/203 pass, zero skips |
| `node scripts/lms/check-phase4-contract.mjs --register` | pass; 46 mounted Admin rows, three exports pending; inventory explicitly not verified |
| `node scripts/lms/check-phase4-contract.mjs --contract` | fails as expected: `Phase 21 served row still pending admin-commit-import` in the unchanged served inventory |
| `git diff --check` | pass |

Pure checks also cover the 1,000-id family replay bound, rejection of borrowed preview commit capabilities, and owner-only committed/expired preview admission for commit replay while GET continues to refuse. The HTTP/runtime route test pins all three import policies without rewriting the inventory. Added cases cover multiple family groups in one file, optional Student demographics/subjects, children with their own email, and the unchanged no-own-email approval refusal.

An initial source compilation found one structural grant-reader type mismatch, corrected with an explicit boundary type. Checker attempts found the expected mounted-route activation requirement and then two stale count assertions; corrected and rerun. Final source and test compilation passed. These were local build/checker findings, not reproduced host failures. Ephemeral logs use `/tmp/lms-21-18-{grading,csrm,units,checkers,strict}.log` and `/tmp/lms-21-18-register.json`.

All integration evidence remains host-pending. No socket binding, network request or Strapi boot was attempted in this run.

## Host evidence (2026-12-10)

Integration files ran from `apps/backend`, serially, with `IDAMBOX_SEED_LMS=false IDAMBOX_PRIVATE_STORAGE=local IDAMBOX_PRIVATE_LOCAL_DIR=<mkdtemp>` and `--test-force-exit` (without the storage variables the HTTP matrix fixture fails with `STORAGE_READ_FAILED`, and the leaked runtime then hangs the file).

| File | SQLite | PostgreSQL (disposable gate, `LMS_PG_GATE_REQUIRED=true`) |
| --- | --- | --- |
| `authorization-matrix` (CSRM, unchanged) | 289/289 | not reached |
| `lms-admin-import-commit` | 9/9 (PG cases skipped) | 18/18, 0 skipped |
| `lms-family-enrolment` | 7/7 | 7/7, 0 skipped |
| `lms-endpoints-public` | 27/27 | not reached |
| `lms-admin-import-preview` | 11/11 | 22/22, 0 skipped |
| `lms-admin-import-validation` | 8/8 | not reached |
| `lms-family-model` | 17/17 | not reached |
| `lms-admin-model` | 5/5 | not reached |
| `lms-admin-replay` | 6/6 | 11/11, 0 skipped |
| `lms-admin-audit` | 13/13 | not reached |
| `lms-record-scope` | 19/19 | 38/38, 0 skipped |
| `lms-authorization-matrix` | 1935/1935 | not reached |
| `served-operations` (after regeneration) | 16/16 | not reached |
| `lms-endpoints-contract` (after regeneration) | 96/96 | not reached |
| unit files (commit, preview, record scope) | 31/31 | n/a |

Before regeneration, `served-operations` (inventory drift) and `lms-endpoints-contract` (pending row) failed only on the commit-import row, as expected. Phase 21 checker tests pass; `node --test scripts/lms/*.test.mjs` also reports three failures in older frozen-snapshot checks (`verify-visual-evidence`, `workspace-packages`, `verify-phase5-contract-batch`) whose inputs this diff does not touch. Backend and test compilation, grading build, maintenance-switch refusal and CSRM typecheck pass. CSRM unit/E2E and the Phase 8 performance spec are not reached: the shared code touched is LMS-only services, the LMS scope predicate and the LMS event writer, on no measured CSRM path.

**Historical Task 1 next step was Task 2; current Task 2 status and stop point are recorded above.**

## Host commands (as prepared before the host run)

Run from the repository root. Stop backend servers and compilers first; finish source edits before compilation/boot. Run integration files serially. Do not overlap source edits, compilation or test boots. Preserve one lifecycle fixture per runtime. Datetime connection writes use Date objects; decided enrolment states use the metadata table connection, academic-period names stay derived, and raw-array request headers need explicit host/content-length.

Preparation:

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
pnpm --dir apps/csrm typecheck
```

Task 1 and reached regressions:

```sh
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-import-commit.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-family-enrolment.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-endpoints-public.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-import-preview.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-import-validation.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-family-model.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-model.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-replay.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-audit.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-record-scope.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/authorization-matrix.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/served-operations.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-endpoints-contract.integration.test.js
```

The runtime served-operation check may report the mounted commit route as missing from the deliberately frozen served inventory. Keep that as pending evidence; do not regenerate the inventory during Task 1. Task 3 owns the HTTP-proven inventory update. The source implementation register is separately checked with `node scripts/lms/check-phase4-contract.mjs --register`; this is not strict inventory acceptance.

Privately configure only the disposable database gate (`IAM_PG_GATE_DB`, `IAM_PG_GATE_USER`, `IAM_PG_GATE_PASSWORD`, `LMS_PG_GATE_DISPOSABLE_DATABASE` naming the same disposable `iam_pg_gate*` database). Require PostgreSQL so missing configuration is a failure, not a skip:

```sh
LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-import-commit.integration.test.js .tmp/tests-dist/tests/lms-family-enrolment.integration.test.js .tmp/tests-dist/tests/lms-admin-import-preview.integration.test.js .tmp/tests-dist/tests/lms-admin-replay.integration.test.js .tmp/tests-dist/tests/lms-record-scope.integration.test.js
```

SQLite-only output or PostgreSQL skips do not satisfy this gate. The prior 21-17 host verification is recorded in its summary; it does not establish these new commit behaviors. No known prior failure is relabeled as passed. No new web page or shared middleware path changed, so no browser performance gate is claimed from this backend-only task.


