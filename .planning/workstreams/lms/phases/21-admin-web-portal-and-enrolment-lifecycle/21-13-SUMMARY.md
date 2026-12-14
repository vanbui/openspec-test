---
phase: 21-admin-web-portal-and-enrolment-lifecycle
plan: 13
workstream: lms
status: complete
completed_tasks: [1, 2, 3]
next_task: Plan 21-14
---

# Plan 21-13 — Complete

Tasks 1, 2 and 3 are committed and host-verified on SQLite and PostgreSQL (see each task's host evidence below). **Plan 21-13 is complete. Next: plan 21-14.**

The starting working tree was clean. `git log --oneline HEAD..main -- apps/backend` returned no divergence. The integrated 21-11/21-12 class locks and reference guard were retained. Work ran inline, scoped to Task 1 and its reached standing gate.

## Implementation and files

- `apps/backend/src/lms/admin/timetable/service.ts`: authenticated IdamBox-actor generation using `runAdminRequest`, actor/request serialization, the existing class row lock, class `expectedUpdatedAt`, stored campus recheck, and transaction-bound mutation admission. Returns exact `createdIds`/`skipped`; replay returns the original persisted result before checking a stale class version, and changed request data conflicts. No synthesized `admin::user`.
- `apps/backend/src/lms/timetable/admin.ts`: shared explicit-actor `persistGeneratedSessions` seam. Both portal and legacy confirmation plan and skip duplicates under the class lock inside their transaction. Existing legacy preview/response and 15-minute minimum stay; portal duration is 1..480. The common weekly planner bounds candidates to 200 and validates pattern values. The existing location parser is shared; cancel/move/make-up semantics were not implemented or expanded here.
- `apps/backend/src/lms/audit/replay.ts`: private, allowlisted `createdIds` (at most 200 valid document ids) and nonnegative integer `skipped` replay metadata. They are session references/counts, not event ids or domain snapshots.
- `apps/backend/src/lms/timetable/centre-time.ts`: explicit Sydney DST disambiguation: earlier instant in an overlap, skipped wall time shifted forward by the spring gap. The prior offset iteration oscillated during gaps. Normal centre-day/9 am conversion stays covered.
- `apps/backend/src/api/lms-session/{controllers,routes}/admin.ts`: adds only `admin.generateSessions`, with app-enabled → exact FunctionAPI → Admin record-scope policies. Retains the single existing `admin.listSessions` route/controller and safe reader (42-day bound, campus/class filtering). The reader and ordinary timetable routes were not widened.
- `apps/backend/tests/lms-admin-timetable.integration.test.ts`: socket-free DST/bounds/contract/tracer checks; dual-dialect service coverage for class/term intersection, missing bounds, zero/200/201 candidates, duplicate skip, versions, replay/digest conflict, explicit actors, bad location/foreign targets, primary and linked append rollback, parallel requests, legacy coexistence; real HTTP admission/refusal, both Administrator personas/campuses, retained list-sessions, disabled LMS and unchanged session/audit state. Runtime modules load from the host's running dist instance. No new field immutability/workflow guard was introduced; existing reference/serialization guards stay in place. Task 2 owns the new low-level timing/status guard and its raw/bulk/relation-manager/inverse probes.
- `apps/backend/tests/lms-authorization-matrix.integration.test.ts` and `apps/backend/tests/helpers/lms-endpoint-runtime.ts`: adds only the generation matrix row and its fresh operational class/dated-term request fixture. Existing actor refusals and safe projection checks apply.
- `scripts/lms/phase21-contract.mjs`: marks only `lms/admin-generate-sessions` newly served: **32 served, 17 pending**. All five later timetable operations remain pending.
- `scripts/lms/phase21-register.test.mjs`: current counts, a still-pending export example for the historical assertion, exact generation policies/single route, later timetable rows pending.
- `scripts/lms/check-phase4-contract.test.mjs`: Phase 21 tests deliberately use register mode while the inventory awaits host regeneration. This avoids an unrelated inventory mismatch making mutation tests falsely pass. Strict inventory refusal remains covered separately. Its pending-operation mutation already uses `lms/admin-export-results`; it required no replacement.

`docs/references/served-operations.json` was not edited. No content type, OpenAPI schema, catalogue, generated declaration, dependency, lockfile, LMS page or CSRM source was changed.

## Static evidence

| Command | Result |
| --- | --- |
| `pnpm --dir apps/backend grading:build` | passed |
| `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` | passed |
| `pnpm --dir apps/backend exec tsc --pretty false` | passed |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | passed (final source/test compilation) |
| `pnpm --dir apps/csrm typecheck` | passed |
| `pnpm --dir apps/lms typecheck` | passed |
| `pnpm --dir apps/lms api:check` | passed; unchanged declarations match specification |
| `node --test scripts/lms/check-phase4-contract.test.mjs scripts/lms/phase21-register.test.mjs` | 150 passed |
| `node scripts/lms/check-phase4-contract.mjs --register` | passed: operation register loaded; served inventory **not verified**, 32 served / 17 pending |
| `git diff --check` | passed |

Socket-free commands (no integration boot is selected):

```sh
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-name-pattern='generation pure bounds|generation contract and private tracer|centre time keeps|UAT2 usual days|route handlers refuse' .tmp/tests-dist/tests/lms-admin-timetable.integration.test.js .tmp/tests-dist/tests/lms-timetable-admin.integration.test.js .tmp/tests-dist/tests/lms-timetable-endpoints.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 .tmp/tests-dist/tests/lms-admin-sessions.unit.test.js .tmp/tests-dist/tests/lms-admin-ui.unit.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-name-pattern='canonical digest input' .tmp/tests-dist/tests/lms-admin-replay.integration.test.js
```

Final results: 5, 5 and 1 passed respectively. The selected generation/legacy/centre-time checks were rerun after final compilation. Four additional socket-free schema/route-allowlist checks passed with the command below (15 selected backend pure/unit tests total). No socket-bound test was attempted or passed here. Runtime rollback, SQL locking, parallel execution, HTTP and PostgreSQL assertions remain unverified.

```sh
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-name-pattern='^every present LMS API|^the route allowlist|^only the three reviewed public|^the frozen UID' .tmp/tests-dist/tests/lms-domain-model.unit.test.js
```

## Contract/model gap for host review

The approved portal `HTTPS` input schema permits 2048 characters, but `api::lms-session.lms-session` defines `onlineLink.maxLength = 500` and the Phase 19 location parser also enforces 500. Task 1 keeps that model/parser boundary and explicitly refuses longer links before persistence (a host-pending negative test covers it). This is **not** proof that every schema-valid portal link can be persisted. No content-type widening or competing schema was invented. Resolve the approved-input/persisted-model mismatch through the existing contract/model process before claiming full contract acceptance.

## Exact host continuation

Stop other backend boots/compilers first. Refresh runtime and tests serially; no install/reseed is required by this diff:

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
```

Run the Task 1 files, then reached locking/replay/class/trial/ordinary-family timetable regressions:

```sh
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-timetable.integration.test.js .tmp/tests-dist/tests/lms-timetable-admin.integration.test.js .tmp/tests-dist/tests/lms-timetable-endpoints.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-replay.integration.test.js .tmp/tests-dist/tests/lms-admin-audit.integration.test.js .tmp/tests-dist/tests/lms-admin-classes.integration.test.js .tmp/tests-dist/tests/lms-admin-trial.integration.test.js .tmp/tests-dist/tests/lms-timetable-model.integration.test.js .tmp/tests-dist/tests/lms-endpoints-concurrency.integration.test.js .tmp/tests-dist/tests/lms-family-endpoints.integration.test.js
```

The 21-12 summary records one unexplained PostgreSQL concurrency-file hang that did not reproduce; observe and attribute any recurrence instead of reporting a pass.

The host owns inventory regeneration. Inspect its deliberate generation-only delta, then run the matrix and strict served/contract checks. The inventory writer runs the served-operations integration file and regenerates the inventory; it was not run in this executor:

```sh
SERVED_OPERATIONS_WRITE=1 pnpm --filter @idambox/backend served-operations:write
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js .tmp/tests-dist/tests/authorization-matrix.integration.test.js .tmp/tests-dist/tests/served-operations.integration.test.js .tmp/tests-dist/tests/lms-endpoints-contract.integration.test.js .tmp/tests-dist/tests/lms-domain-model.unit.test.js
node scripts/lms/check-phase4-contract.mjs --contract
```

With `IAM_PG_GATE_DB/USER/PASSWORD` and a matching `LMS_PG_GATE_DISPOSABLE_DATABASE` configured for the disposable database only, require both engines (do not accept PG skips):

```sh
LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-timetable.integration.test.js .tmp/tests-dist/tests/lms-admin-replay.integration.test.js .tmp/tests-dist/tests/lms-admin-classes.integration.test.js .tmp/tests-dist/tests/lms-admin-trial.integration.test.js .tmp/tests-dist/tests/lms-timetable-model.integration.test.js .tmp/tests-dist/tests/lms-endpoints-concurrency.integration.test.js
```

CSRM typecheck is mandatory and passed. The new route requires the CSRM authorization matrix above. No CSRM feature, transport, policy, bootstrap, identity writer or measured performance path changed: the replay utility and centre-time helper are LMS-only. CSRM unit/E2E/performance and risk-table-performance are not reached. No shared-spec/type change occurred; other applications' API checks stay in their owning workflows. Browser/axe, production builds and export download proof are not reached by this backend JSON operation; portal generation proof and legacy retirement belong to 21-14. `--complete` is not reached while 17 approved operations remain pending.

**Clean stop: Task 1 implemented and statically checked; host runtime acceptance and the link-bound contract/model gap remain pending. Next task = Task 2. No commit.**

## Task 1 host evidence (2026-12-09)

Host compile (`grading:build`, maintenance-switch refusal, `tsc`, `tsc -p tests/tsconfig.json`) passed. Then, serially:

| Run | Result |
| --- | --- |
| CSRM `authorization-matrix` (standing gate) | 289/0 |
| `lms-authorization-matrix` | 1609/0 |
| `lms-admin-timetable` SQLite | 11/0 after two test fixes (below) |
| `lms-timetable-admin`, `lms-timetable-model`, `lms-timetable-endpoints`, `lms-endpoints-concurrency` SQLite | 8/0, 17/0, 11/0, 8/0 |
| `served-operations`, `lms-endpoints-contract` after inventory regeneration | 15/0, 96/0 |
| `SERVED_OPERATIONS_WRITE=1 served-operations:write` | `docs/references/served-operations.json` regenerated; adds only the generate route |
| `check-phase4-contract.mjs --contract`; checker and register tests | contract verified, 32 served / 17 pending; 150/0 |
| PostgreSQL gate: `lms-admin-timetable`, `lms-timetable-model`, `lms-endpoints-concurrency` | 18/0, 34/0, 16/0, no skips |

Host test fixes (test-only; no source change):
- Event rows store the actor as a relation, not an `actorDocumentId` column: the fan-out assertion now populates `actor` and compares its document id.
- `assert.rejects` with a regex matches the error's string form, which omits the code: the forged-actor assertion now matches `{ code: "LMS_ADMIN_CONTEXT_REQUIRED" }`.

The 2048/500 online-link gap above stays open; Task 1 refuses links over 500 characters before persistence. Next task = Task 2.


## Task 2 — Reasoned cancel, move and make-up (2026-12-09)

Implemented only Task 2. Runtime acceptance remains **host-pending**; no socket-binding test was attempted or passed. The starting tree was clean, and `git log --oneline HEAD..main -- apps/backend` showed no integrated-backend divergence. Task 1's committed implementation and host evidence remain intact. **Next task = Task 3**, after the host runs/reviews the commands below. No commit; no Task 3 implementation; no phase completion claim.

### Files and behavior

- `apps/backend/src/lms/admin/timetable/service.ts`: three exact-operation actor-aware changes through `runAdminRequest`, persisted replay before stale/status checks, locked stored session/class reread, session `expectedUpdatedAt`, one primary action and one linked event per distinct learner/Tutor. Replay stores only the affected session reference and reconstructs the current safe Phase 19 DTO; it does not retain private snapshots. Make-up replay rechecks the created session's class. Reasons remain in Admin audit; family-visible `changeNote` stays on the session.
- `apps/backend/src/lms/timetable/admin.ts`: shared `lockedChangeSession`/`persistSessionChange` for portal and retained legacy `changeSession`. Class then session locks; status, positive duration through eight hours, location, same-class make-up and duplicate-start rules; first `originalStartsAt` persists across moves. Move/cancel advance session versions monotonically. Outstanding trials cannot be moved into the past or off their matching campus. Cancelling a meeting leaves the existing supervised booking/outcome workflow responsible for closing its trial; no attendance is invented. Legacy responses and Phase 19 event payloads stay compatible, and mutation plus legacy audit now share one transaction.
- `apps/backend/src/lms/model/timetable.ts`, `apps/backend/src/lms/register.ts`: replaces the host-global trusted set with an active async-context capability bound to host, exact transaction and session ids. The Document Service validates make-up creation, and database hooks guard protected session fields through raw `db.query().update`/`updateMany` and entity-manager `attachRelations`/`updateRelations`, including class-side and discovered session-side inverse relations. Registration reads `contentTypes[uid].attributes`, not metadata, and does not cache misses. Regular Document Service creation admits only its own initial attachments; ordinary locked Document Service updates can submit unchanged protected values. Raw protected-field and inverse set/no-op writes also refuse, because a lifecycle no-op check alone could race a trusted change. Original-time or make-up raw creates refuse. The bulk rule remains in force.
- `apps/backend/src/lms/timetable/roll.ts`: adds only the shared class/session lock before the existing Tutor roll reread. This is Task 2's race protection; no Admin recorder capability, correction route or Task 3 behavior was added.
- `apps/backend/src/bootstrap/seed-lms-uat2-term.ts`: existing trusted seed make-up creation now uses the transaction-bound session capability, as its existing cancel/move seed writes already do.
- `apps/backend/src/api/lms-session/controllers/admin.ts`, `apps/backend/src/api/lms-session/routes/admin.ts`: mounts only cancel/move/make_up, with app-enabled → exact FunctionAPI → Admin record-scope policies and closed shared-schema validation. The generator/list routes remain single-owned; roll operations stay pending.
- `apps/backend/tests/lms-admin-timetable.integration.test.ts`: adds pure bounds/link checks and dual-dialect service tests for two moves/original time, versions, replay/digest conflict, cancellation, make-up identity, duplicate start, invalid input/foreign targets, primary/linked append rollback, simultaneous moves/cancellation/exact make-up retries, trial-booking races and legacy coexistence.
- `apps/backend/tests/lms-timetable-model.integration.test.ts`: probes every protected field via Document Service, raw update, bulk update and both relation-manager entry points; adds owning and class/inverse connect/disconnect/set, original/make-up linkage, nested class creation, raw make-up/original-time creation, wrong-class make-up and capability isolation probes. Each refusal snapshots sessions, relation ids and events and asserts unchanged state. Existing model make-up fixtures use the trusted seam. A socket-free registration double additionally proves no metadata access, late schema-field discovery, raw no-op refusal, async isolation and exact transaction identity.
- `apps/backend/tests/lms-endpoints-concurrency.integration.test.ts`: dual-dialect real HTTP races each of cancel/move/make_up against the ordinary Tutor roll; checks stored session, attendance, recorder, make-up relation and exact action/roll events. An open Tutor roll necessarily uses today's Sydney day; future changes use 2099.
- `apps/backend/tests/lms-authorization-matrix.integration.test.ts`, `apps/backend/tests/helpers/lms-endpoint-runtime.ts`: only three new matrix rows, fresh operational sessions and exact writable/security descriptors. The socket-free whole-ledger assertion passes. Runtime admission/refusal coverage remains pending on the host.
- `scripts/lms/phase21-contract.mjs`, `scripts/lms/phase21-register.test.mjs`: newly served rows are exactly **admin-cancel-session**, **admin-move-session**, **admin-book-make-up** (operation ids `lms/admin-*`). Register is **35 served / 14 pending**; get-session-roll/correct-session-roll remain pending. Existing served rows are preserved.

`docs/references/served-operations.json` was not edited; the host owns regeneration. No content type, specification, generated declaration, catalogue, dependency, lockfile, frontend page or CSRM source changed. The known 2048-character portal-schema / 500-character persisted-model link gap stays open; the shared parser and model refuse links over 500 before persistence.

### Task 2 static evidence

| Command | Result |
| --- | --- |
| `pnpm --dir apps/backend grading:build` | passed |
| `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` | passed |
| `pnpm --dir apps/backend exec tsc --pretty false` | passed after source edits |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | passed after final test edits |
| `pnpm --dir apps/csrm typecheck` | passed |
| `pnpm --dir apps/lms typecheck` | passed |
| `pnpm --dir apps/lms api:check` | passed; declarations unchanged |
| `node scripts/lms/check-phase4-contract.mjs --register` | passed: register loaded, served inventory **not verified**, 35 served / 14 pending |
| `node --test scripts/lms/check-phase4-contract.test.mjs scripts/lms/phase21-register.test.mjs` | 151 passed |
| `git diff --check` | passed |

Socket-free selections (no integration boot selected):

```sh
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-name-pattern='session change contract bounds|session guard pure registration|generation pure bounds|generation contract and private tracer|centre time keeps|UAT2 usual days|route handlers refuse' .tmp/tests-dist/tests/lms-admin-timetable.integration.test.js .tmp/tests-dist/tests/lms-timetable-model.integration.test.js .tmp/tests-dist/tests/lms-timetable-admin.integration.test.js .tmp/tests-dist/tests/lms-timetable-endpoints.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-name-pattern='session change contract bounds|session guard pure registration|matrix ledger includes' .tmp/tests-dist/tests/lms-admin-timetable.integration.test.js .tmp/tests-dist/tests/lms-timetable-model.integration.test.js .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 .tmp/tests-dist/tests/lms-admin-sessions.unit.test.js .tmp/tests-dist/tests/lms-admin-ui.unit.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-name-pattern='^every present LMS API|^the route allowlist|^only the three reviewed public|^the frozen UID' .tmp/tests-dist/tests/lms-domain-model.unit.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-name-pattern='canonical digest input' .tmp/tests-dist/tests/lms-admin-replay.integration.test.js
```

Results respectively: **7, 3, 5, 4, 1 passed**; the second selection reruns two tests after final additions, so these are **18 distinct socket-free tests**, not 20. The reached seed double also passed **3/3**, bringing the distinct socket-free total to **21**:

```sh
pnpm --dir apps/backend exec node --test --test-concurrency=1 .tmp/tests-dist/tests/lms-uat2-term.unit.test.js
```

 Runtime SQL/rollback/locking, low-level Strapi mutation behavior, HTTP and PostgreSQL acceptance are unverified by these doubles/pure checks.

### Task 2 exact host continuation — pending

Stop backend servers/other compilers. Refresh the runtime and test output serially:

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
```

Run the task files and reached legacy/Tutor/family/replay/class/seed regressions, serially:

```sh
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-timetable.integration.test.js .tmp/tests-dist/tests/lms-timetable-model.integration.test.js .tmp/tests-dist/tests/lms-endpoints-concurrency.integration.test.js .tmp/tests-dist/tests/lms-admin-trial.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-timetable-admin.integration.test.js .tmp/tests-dist/tests/lms-timetable-endpoints.integration.test.js .tmp/tests-dist/tests/lms-family-endpoints.integration.test.js .tmp/tests-dist/tests/lms-admin-replay.integration.test.js .tmp/tests-dist/tests/lms-admin-audit.integration.test.js .tmp/tests-dist/tests/lms-admin-classes.integration.test.js .tmp/tests-dist/tests/lms-record-scope.integration.test.js .tmp/tests-dist/tests/lms-domain-boot.integration.test.js .tmp/tests-dist/tests/lms-domain-seeds.integration.test.js
```

Regenerate inventory on the host, inspect that it adds only the three Task 2 routes, then run the matrices and strict inventory/contract checks:

```sh
SERVED_OPERATIONS_WRITE=1 pnpm --filter @idambox/backend served-operations:write
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js .tmp/tests-dist/tests/authorization-matrix.integration.test.js .tmp/tests-dist/tests/served-operations.integration.test.js .tmp/tests-dist/tests/lms-endpoints-contract.integration.test.js .tmp/tests-dist/tests/lms-domain-model.unit.test.js
node scripts/lms/check-phase4-contract.mjs --contract
node --test scripts/lms/check-phase4-contract.test.mjs scripts/lms/phase21-register.test.mjs
```

With the existing disposable PostgreSQL gate configured (`IAM_PG_GATE_DB/USER/PASSWORD` and matching `LMS_PG_GATE_DISPOSABLE_DATABASE`), require both engines and no PG skips:

```sh
LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-timetable.integration.test.js .tmp/tests-dist/tests/lms-timetable-model.integration.test.js .tmp/tests-dist/tests/lms-endpoints-concurrency.integration.test.js .tmp/tests-dist/tests/lms-admin-trial.integration.test.js .tmp/tests-dist/tests/lms-admin-classes.integration.test.js .tmp/tests-dist/tests/lms-admin-replay.integration.test.js .tmp/tests-dist/tests/lms-domain-boot.integration.test.js .tmp/tests-dist/tests/lms-domain-seeds.integration.test.js
```

The 21-12 PostgreSQL concurrency-file hang was previously unexplained and did not reproduce; observe and attribute any recurrence. SQLite evidence alone does not satisfy concurrency acceptance.

CSRM performance is reached because registration wraps the shared entity manager, even though non-LMS writes take the no-op path. Run the existing Phase 8 budget unchanged on the host:

```sh
pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts
```

The risk-table measured path, CSRM feature/UI flows and application clients are unchanged; risk-table-performance and other CSRM feature/E2E selections are not reached. No API schema regeneration is needed; other applications' API checks stay with their owners. LMS browser/axe/portal proof and legacy retirement belong to 21-14. Production/export download proof is not reached. Do not use `--complete` while 14 operations remain pending.

**Clean stop: Task 2 implementation and static checks complete, host runtime acceptance pending. Next task = Task 3. No commit.**

## Task 2 host evidence (2026-12-09)

The first host run found two source defects, which the host fixed:
- **Managed session creates were refused.** Strapi assigns the new `documentId` after `beforeCreate`, so the create scope from `registerTimetableSerialization` never bound to the inserted row. `registerSessionChangeGuard` therefore refused every Document Service session create (139 LMS matrix failures, 15 in `lms-admin-timetable`). Fix: on `attachRelations` only, an active, unbound create scope in the same transaction binds to the row it just inserted. Raw `db.query` updates, bulk updates and `updateRelations` keep the unmanaged refusal.
- **Make-up replay target mismatch.** The make-up event targets the created make-up row, which keeps the Phase 19 meaning, but the request target named the original session, so `runAdminRequest` threw `LMS_REPLAY_TARGET_MISMATCH`. Fix: make-up requests use a null target id and add `sessionId` to the digested body, so a replay against a different session is still a digest conflict.

Test fixes:
- `lms-timetable-model`: the "another request cannot borrow a live capability" probe holds a transaction and runs a second query. That can only time out on SQLite's single connection, so the probe now runs on PostgreSQL only. The socket-free isolation test covers it on both engines.
- `lms-endpoints-concurrency`: the new roll race runtime now gets local private storage in a temp directory, because the matrix fixture stores a private PDF.

Results after the fixes (host compile passed; runs serial):

| Run | Result |
| --- | --- |
| CSRM `authorization-matrix` (standing gate) | 289/0 |
| `lms-authorization-matrix` | 1679/0 |
| `lms-admin-timetable`, `lms-timetable-model`, `lms-endpoints-concurrency` SQLite | 20/0, 32/0, 9/0 |
| `lms-admin-trial` (integration, unit), `lms-timetable-admin`, `lms-timetable-endpoints`, `lms-uat2-term.unit`, `lms-family-endpoints` | 10/0, 3/0, 8/0, 11/0, 3/0, 9/0 |
| `served-operations:write` | inventory regenerated; adds only cancel, move and make_up |
| `check-phase4-contract.mjs --contract`; checker and register tests; `served-operations`; `lms-endpoints-contract` | contract verified, 35 served / 14 pending; 151/0; 15/0; 96/0 |
| PostgreSQL gate: `lms-admin-timetable`, `lms-timetable-model`, `lms-endpoints-concurrency`, `lms-admin-trial` | 35/0, 63/0, 18/0, 20/0, no skips |

Next task = Task 3 (Admin roll recorder capability and roll isolation).


## Task 3 — Explicit Admin recorder and roll isolation (2026-12-09)

**Implementation complete; host verification pending.** Executed only Task 3, inline. Starting tree clean; `git log --oneline HEAD..main -- apps/backend` returned no shared-backend divergence. Tasks 1–2 and their host fixes are retained. No commit, no inventory regeneration, no phase completion claim. The clean resume point is the Task 3 host gate below; there is no remaining implementation task in 21-13.

### Task 3 files and behavior

- `apps/backend/src/lms/admin/timetable/roll.ts`: exact admitted get/correct operations, existing Phase 19 operational DTO and current class roster only. Correction uses `runAdminRequest`, class/session locking before the roll reread, persisted replay before stale comparison, null/maximum recordedAt roll version (never session.updatedAt), strictly monotonic recordedAt, and actor-derived recordedBy. Outside the Tutor window is allowed; cancelled sessions, empty/duplicate/non-member entries and invalid status/reason combinations refuse. Shared closed schemas enforce reason and note bounds and reject forged actor/recorder/capability fields. Both self actors receive 409 `SELF_ADMINISTRATION_REFUSED` inside the mutation transaction, before member checks or writes. Notes remain in the operational DTO; no trial roster entry is synthesized. One primary `ATTENDANCE_CORRECTED` event plus one correlated event per submitted Student uses scalar rowCount only; replay stores a session reference, with no private roll snapshot. Replays reconstruct the current safe DTO, consistent with Task 2.
- `apps/backend/src/lms/model/attendance-recorder.ts`: active async-context Admin capability bound to host, exact transaction, session, actor and submitted Students; issuance requires a genuine admitted actor and the active replay mutation. Separate internal Tutor and seed seams preserve their existing workflows. Document Service attendance writes require recorder authority and retain all membership/identity/status/reason rules. A second, owning-document scope admits only that validated Document Service row's SQL/attachments; new ids bind at initial attach, never beforeCreate. Database hooks refuse unmanaged create/createMany/update/updateMany/delete/deleteMany. Both entity-manager relation write methods and every schema-discovered inverse attendance field refuse unmanaged writes, including connect/disconnect/set/no-op writes. Deleting a referenced inverse parent or its relations also refuses, so raw session deletion cannot erase the roll association/version. Raw SQL/knex is internal infrastructure, not a supported workflow interface. Registration reads content-type schemas rather than database metadata.
- `apps/backend/src/lms/model/timetable.ts`, `apps/backend/src/lms/register.ts`: register the database guard; require recorder capability for attendance, allowing the scoped Admin exception to the class-Tutor recorder rule. The Admin exception still cannot record self or change attendance identity.
- `apps/backend/src/lms/timetable/roll.ts`: share the existing reader/projection with the Admin service; wrap the existing Tutor persistence loop in its internal recorder scope. Existing Tutor admission, class assignment, self exclusion, session lock and 30-minute/14-day window remain unchanged. Student and Parent attendance projections are unchanged and never expose notes or recordedBy.
- `apps/backend/src/api/lms-session/controllers/admin.ts`, `apps/backend/src/api/lms-session/routes/admin.ts`: only the two new roll handlers/routes; app-enabled → exact FunctionAPI → record-scope policies, admitted actor capture and strict input validation.
- `apps/backend/src/bootstrap/seed-lms-uat2-term.ts`, `apps/backend/tests/lms-timetable-model.integration.test.ts`, `apps/backend/tests/lms-family-endpoints.integration.test.ts`: direct attendance fixtures now use the explicit seed recorder seam. Model invariant probes still exercise their original validations.
- `apps/backend/tests/lms-admin-roll.integration.test.ts`: pure contract/window checks and socket-free database-guard registration/create binding/async isolation/exact transaction/expired-scope probes; dual-dialect service cases for null, monotonic and stale roll versions with unchanged session version, replay/digest conflict, both actual Role compositions' self refusal and other-member positive controls, cancelled/empty/duplicate/non-member/illegal input, forged actor/capability, primary and linked append rollback for both create and update, competing first/null saves and exact retries. Scope tests verify the exact session/student/recorder and absence of authority in another async context without querying SQLite while its transaction is held. Low-level bypass tests assert attendance, relation, session and event state unchanged after each refusal, through Document Service, raw create/update/bulk, deletes, both relation-manager paths and inverse nested/create/update/connect/disconnect/set paths. HTTP cases cover both Admins, ordinary principals, source/wrong-app/copied Role/no grant/disabled LMS, malformed/foreign ids, Tutor past-window and far-future refusal, replay and note withholding from Student/Parent responses. These runtime tests are written and compiled, **not executed here**.
- `apps/backend/tests/lms-authorization-matrix.integration.test.ts`, `apps/backend/tests/helpers/lms-endpoint-runtime.ts`: exactly two new ledger rows and fresh correction targets with current class members; the whole ledger's socket-free descriptor assertion passes.
- `scripts/lms/phase21-contract.mjs`, `scripts/lms/phase21-register.test.mjs`, `scripts/lms/check-phase4-contract.test.mjs`: newly served operation ids are exactly **lms/admin-get-session-roll** and **lms/admin-correct-session-roll** (row names **admin-get-session-roll**, **admin-correct-session-roll**). Register: **37 served / 12 pending**. The pending-inventory mutation now names the still-pending export-results operation explicitly, instead of popping a row that has just become served.

`docs/references/served-operations.json` is untouched. No content type, API specification, catalogue, generated declaration, dependency, lockfile or frontend feature changed. No legacy surface was retired. Existing schemas already describe both operations, including the null roll version and optional bounded notes; no schema/type regeneration is needed. The previous 2048/500 online-link gap is unchanged.

### Task 3 static and socket-free evidence

| Command | Result |
| --- | --- |
| `pnpm --dir apps/backend grading:build` | passed |
| `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` | passed |
| `pnpm --dir apps/backend exec tsc --pretty false` | passed |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | passed after final test additions |
| `pnpm --dir apps/csrm typecheck` | passed |
| `node scripts/lms/check-phase4-contract.mjs --register` | passed: register loaded, inventory not verified; 37 served / 12 pending |
| `node --test scripts/lms/check-phase4-contract.test.mjs scripts/lms/phase21-register.test.mjs` | passed: 151 tests |
| `git diff --check` | passed |

Socket-free selections, with no Strapi boot selected:

```sh
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-name-pattern='Admin roll pure|attendance guard pure|session guard pure|matrix ledger includes|session change contract bounds|generation pure bounds|generation contract and private tracer|centre time keeps|UAT2 usual days|route handlers refuse' .tmp/tests-dist/tests/lms-admin-roll.integration.test.js .tmp/tests-dist/tests/lms-timetable-model.integration.test.js .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js .tmp/tests-dist/tests/lms-admin-timetable.integration.test.js .tmp/tests-dist/tests/lms-timetable-admin.integration.test.js .tmp/tests-dist/tests/lms-timetable-endpoints.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 .tmp/tests-dist/tests/lms-uat2-term.unit.test.js .tmp/tests-dist/tests/lms-admin-sessions.unit.test.js .tmp/tests-dist/tests/lms-admin-ui.unit.test.js
```

Results: **10 + 8 = 18 distinct socket-free tests passed**. Reached registration regressions also passed **55/55**:

```sh
pnpm --dir apps/backend exec node --test --test-concurrency=1 .tmp/tests-dist/tests/lms-domain-writing.unit.test.js .tmp/tests-dist/tests/lms-domain-content.unit.test.js .tmp/tests-dist/tests/lms-domain-online-test.unit.test.js .tmp/tests-dist/tests/lms-domain-practice.unit.test.js .tmp/tests-dist/tests/lms-domain-indexes.unit.test.js .tmp/tests-dist/tests/lms-domain-people.unit.test.js .tmp/tests-dist/tests/lms-domain-reference.unit.test.js .tmp/tests-dist/tests/lms-domain-relations.unit.test.js .tmp/tests-dist/tests/lms-domain-attempt.unit.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-name-pattern='Admin roll pure|attendance guard pure|session guard pure|matrix ledger includes' .tmp/tests-dist/tests/lms-admin-roll.integration.test.js .tmp/tests-dist/tests/lms-timetable-model.integration.test.js .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 .tmp/tests-dist/tests/lms-domain-writing.unit.test.js .tmp/tests-dist/tests/lms-domain-content.unit.test.js .tmp/tests-dist/tests/lms-domain-online-test.unit.test.js
```

The final two commands rechecked four pure/descriptor tests and 20 registration regressions after the final guard change; they add no distinct tests. **73 distinct socket-free backend tests passed**, plus the separate 151 checker tests. The first registration-unit run found that minimal rule doubles omit entityManager; registration now handles that absence like the existing session guard, and the full reached selection passed after recompilation. These checks prove input and registration/scope behavior with doubles, not real Strapi SQL, HTTP, locking, rollback or PostgreSQL acceptance. No socket-binding test was attempted or claimed passed.

### Task 3 exact host continuation — pending

Stop backend servers and other compilers. Refresh runtime/test output serially:

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
pnpm --dir apps/csrm typecheck
```

Run the new service/HTTP/bypass tests and reached timetable/family/replay/seed regressions serially:

```sh
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-roll.integration.test.js .tmp/tests-dist/tests/lms-timetable-endpoints.integration.test.js .tmp/tests-dist/tests/lms-timetable-model.integration.test.js .tmp/tests-dist/tests/lms-record-scope.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-timetable.integration.test.js .tmp/tests-dist/tests/lms-timetable-admin.integration.test.js .tmp/tests-dist/tests/lms-endpoints-concurrency.integration.test.js .tmp/tests-dist/tests/lms-admin-trial.integration.test.js .tmp/tests-dist/tests/lms-family-endpoints.integration.test.js .tmp/tests-dist/tests/lms-admin-replay.integration.test.js .tmp/tests-dist/tests/lms-admin-audit.integration.test.js .tmp/tests-dist/tests/lms-domain-boot.integration.test.js .tmp/tests-dist/tests/lms-domain-seeds.integration.test.js .tmp/tests-dist/tests/lms-uat2-term.unit.test.js
```

Host-only inventory regeneration: inspect that the deliberate delta adds only the two roll routes and preserves prior operations. Then run both matrices and strict served/endpoint/contract checks:

```sh
SERVED_OPERATIONS_WRITE=1 pnpm --filter @idambox/backend served-operations:write
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js .tmp/tests-dist/tests/authorization-matrix.integration.test.js .tmp/tests-dist/tests/served-operations.integration.test.js .tmp/tests-dist/tests/lms-endpoints-contract.integration.test.js .tmp/tests-dist/tests/lms-domain-model.unit.test.js
node scripts/lms/check-phase4-contract.mjs --contract
node --test scripts/lms/check-phase4-contract.test.mjs scripts/lms/phase21-register.test.mjs
```

With the existing disposable PostgreSQL gate configured (`IAM_PG_GATE_DB/USER/PASSWORD` and matching `LMS_PG_GATE_DISPOSABLE_DATABASE`), require both engines and no PG skips:

```sh
LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-roll.integration.test.js .tmp/tests-dist/tests/lms-timetable-model.integration.test.js .tmp/tests-dist/tests/lms-admin-timetable.integration.test.js .tmp/tests-dist/tests/lms-endpoints-concurrency.integration.test.js .tmp/tests-dist/tests/lms-admin-trial.integration.test.js .tmp/tests-dist/tests/lms-admin-replay.integration.test.js .tmp/tests-dist/tests/lms-domain-boot.integration.test.js .tmp/tests-dist/tests/lms-domain-seeds.integration.test.js
```

Observe and attribute any recurrence of the previously unexplained PostgreSQL concurrency-file hang. SQLite-only evidence does not satisfy concurrency acceptance. The existing matrix/concurrency runtimes that create private PDF fixtures must retain local private storage under a disposable backend `.tmp` directory and remove it in finally.

CSRM matrix and typecheck are mandatory. The guard wraps the shared entity manager, so the Phase 8 performance budget is reached even though non-attendance writes take the no-op path. Run on the host:

```sh
pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts
```

CSRM UI/feature/transport/policy/identity-writer and risk-table paths are unchanged; other CSRM feature/E2E and risk-table-performance are not reached. LMS portal/browser/axe/legacy retirement belong to 21-14. Production builds/download/export proof are not reached by these backend JSON operations. Do not run the all-49 `--complete` gate while 12 approved operations remain pending.

**Clean stop: Task 3 implementation and static/socket-free checks complete. Plan 21-13 complete pending Task 3 host verification. No commit.**

## Task 3 host evidence (2026-12-09)

No source change was needed. Host test fixes:
- `lms-admin-roll`: the SQLite test made Administrator Two both a Student and a Tutor of one class, which the model refuses (`LMS_MEMBERSHIP_CONFLICT`). The HTTP test did the same. Both now enrol the two administrators as Students only; the combined persona comes from grants, not class tutorship. Setup also ran before the test's `try`, so a setup failure leaked the runtime. The next boot then failed with a duplicate content-manager action and the file hung. The `try` now opens straight after the fixture.
- `lms-admin-withdrawal` and `tests/helpers/lms-journey-runtime.ts`: their historical attendance rows were Document Service creates with no recorder scope, which the new attendance guard refuses. Both now use `withSeedAttendance`. The journey helper change is type-checked only: the real-backend Playwright journey was not run for this plan.

Results (host compile passed; runs serial):

| Run | Result |
| --- | --- |
| CSRM `authorization-matrix` (standing gate) | 289/0 |
| `lms-authorization-matrix` | 1725/0 |
| `lms-admin-roll`, `lms-admin-withdrawal` SQLite (after the fixes) | 12/0, 10/0 |
| `lms-timetable-endpoints`, `lms-timetable-model`, `lms-record-scope`, `lms-family-endpoints`, `lms-endpoints-concurrency` | 11/0, 32/0, 17/0, 9/0, 9/0 |
| `lms-admin-trial`, `lms-admin-timetable`, `lms-timetable-admin`, `lms-domain-model.unit`, `lms-uat2-term.unit` | 10/0, 20/0, 8/0, 14/0, 3/0 |
| `served-operations:write` | inventory regenerated; adds only the admin roll GET/PUT |
| `check-phase4-contract.mjs --contract`; checker and register tests; `served-operations`; `lms-endpoints-contract` | contract verified, 37 served / 12 pending; 151/0; 15/0; 96/0 |
| PostgreSQL gate: `lms-admin-roll`, `lms-timetable-model`, `lms-endpoints-concurrency`, `lms-admin-withdrawal` | 20/0, 63/0, 18/0, 20/0, no skips |

Still open from Task 1: the 2048/500 online-link contract/model gap.
