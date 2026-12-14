---
phase: 21-admin-web-portal-and-enrolment-lifecycle
plan: "11"
workstream: lms
status: complete
completed_tasks: ["Task 1 (host-verified 2026-12-08)", "Task 2 (host-verified 2026-12-08)", "Task 3 (host-verified 2026-12-08)"]
host_pending_tasks: ["Task 2: implementation and static checks complete; HTTP/dual-dialect acceptance pending"]
next_task: "Plan 21-12"
updated: 2026-12-08
---

# 21-11 execution summary

Task 1 is host-verified (see its host evidence below). Task 2 is implemented and statically checked; its required HTTP/dual-dialect acceptance remains host-pending. Task 3 has not started. This Task 2 run made no commits, branch changes, dependency changes, phase completion or requirement-total updates.

## Task 1 changes

- `apps/backend/src/lms/admin/classes/reads.ts`: retain 21-04's class-list and reference reads; add class-detail and read-only roster dispatch. All four reads capture the private operation admission and recheck the stored active administrator. Queries use the existing closed input schemas. Class list resolves campus/period/subject-level filters before count/page queries, with className/documentId order. Operational DTOs retain only approved fields, including Admin-only zoomLink, current membership count and closed Tutor Person DTOs. Tutor Person classification reuses the People projector and derives birthright Student standing from a learner profile. Tutor references exclude inactive/protected/source-owned people, residual source identifiers and registered source service users, and require the explicit non-birthright LMS Tutor Role.
- `apps/backend/src/api/lms-class/routes/admin.ts` and `controllers/admin.ts`: mount only the two new GET operations (`admin-get-class`, `admin-get-roster`), with authentication, application, exact FunctionAPI and record-scope policies. Existing list/reference routes remain single registrations. No class or roster write was added.
- `apps/backend/tests/lms-admin-classes.integration.test.ts`: expand the early destination-selector coverage into dual-dialect service tests and host HTTP coverage for centre filtering, second-campus isolation, stable paging/counts, closed Class/Ref/Roster schemas, explicit eligible Tutors, inactive/protected/non-LMS/no-role candidates, uniform malformed/foreign entity refusal, grant narrowing through the Document Service, both Administrator personas, disabled-LMS boot, read-only refusals and effect isolation. Two pure tests cover strict query bounds/allowlists and content/released/unreleased/answer/identity sentinel stripping.
- `apps/backend/tests/lms-authorization-matrix.integration.test.ts`: add exactly the detail and roster rows; preserve the existing final lmsLedger ordering and all early-read rows.
- `apps/backend/tests/helpers/lms-endpoint-runtime.ts`: prepare a separate operational class with campus/period/subject-level and trusted current membership for those two matrix rows. The existing development class has no campus; it remains the ordinary Student/Tutor fixture.
- `scripts/lms/phase21-contract.mjs`: mark only get-class/get-roster newly implemented. The staged register reports **28 served / 21 pending**. The three 21-11 writes remain pending; list/references retain 21-04 ownership.

Roster semantics: current class membership is authoritative, sorted by displayName/documentId and paginated before fetching the page's profile/enrolment facts. Only one matching APPROVED/ENROLLED class-and-period enrolment supplies enrolmentId/lifecycleStatus. Zero or multiple matches return null for both; historical enrolments cannot invent membership. Year level comes from the current profile, falling back to the single matching enrolment, otherwise null. Campus and period identify the selected class. Operational reads exclude classes with incomplete required references, consistently with 21-04's list and the non-null Ref contract; no campus is fabricated for legacy development classes.

No change to `scope/filters.ts` or `scope/projection.ts` was necessary: the existing admin-classes descriptors already resolve entity paths server-side, and the generic projector already refuses Admin branches. The reviewed service owns these closed operational DTOs; it never calls the Tutor gradebook/content projector.

## Local validation

Final source and test compiles were run after the source edits stopped, without overlapping backend compilers/boots. The initial compile caught accessing classId on the validator's untyped params result; the deciding lookup now uses the validated context params. Final outcomes:

| Command | Result |
| --- | --- |
| `pnpm --dir apps/backend grading:build` | Passed |
| `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` | Passed |
| `pnpm --dir apps/backend exec tsc --pretty false` | Passed |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | Passed |
| `pnpm --dir apps/csrm typecheck` | Passed |
| `node scripts/lms/check-phase4-contract.mjs --register` | Passed staged checks; 28 served, 21 explicitly pending; not complete parity |
| `git diff --check` | Passed |

Socket-free test commands:

```sh
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap --test-name-pattern='administrative class reads reject|operational class projection strips' .tmp/tests-dist/tests/lms-admin-classes.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap --test-name-pattern='matrix is exactly' .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js
```

Results: **2/2 pure tests passed**, and **1/1 ledger parity test passed**. These commands select only non-booting tests; neither proves HTTP, Strapi service execution or PostgreSQL behavior.

```sh
node scripts/lms/check-phase4-contract.mjs --contract
node --test --test-reporter=tap scripts/lms/check-phase4-contract.test.mjs
```

Strict contract check **fails pending host inventory regeneration**: `Phase 21 served row still pending admin-get-class`. Checker tests: **141 passed / 1 failed / 142 total**; the sole failure is the live closed-register parity test encountering that same stale inventory. The initial default-reporter run had the same outcome. Mutation tests passing do not make the strict inventory gate a pass. `docs/references/served-operations.json` is deliberately unchanged: its authoritative writer boots Strapi and must run on the host. No all-49 `--complete` gate was run.

## Host continuation and required evidence

No socket-dependent integration test, HTTP test, Strapi boot, PostgreSQL test or browser test was run in this executor. All are missing evidence where selected below. Nothing in this summary claims they passed.

Shared-backend reconciliation: the checkout was initially clean; `git log HEAD..main -- apps/backend` was empty, matching the operator's statement that no backend changes were missing. No merge or history rewrite was needed. Prior accepted 21-04/21-06/21-09/21-10 host evidence remains historical evidence, not validation of this diff. Prior Phase 20 PostgreSQL/materialisation failures and the 21-09 IAM unit timing failure were not reproduced by this socket-free run and are not reclassified as passes.

On the host, rebuild/compile, then regenerate the authoritative served inventory and inspect only the two new served rows/spec-only removals (plus any writer timestamp):

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
IDAMBOX_SEED_LMS=false SERVED_OPERATIONS_WRITE=1 pnpm --dir apps/backend served-operations:write
node scripts/lms/check-phase4-contract.mjs --contract
node --test --test-reporter=tap scripts/lms/check-phase4-contract.test.mjs
```

Run the following exact compiled files serially, each with `--test-concurrency=1 --test-timeout=600000`. The first three are Task 1's named selection; the remaining files cover the reached new route/served-operation/contract surfaces and the early enrolment destination consumers:

```sh
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-classes.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/authorization-matrix.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/served-operations.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/contract-catalogue.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-endpoints-contract.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-lifecycle.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-successors.integration.test.js
```

For PostgreSQL, configure the existing disposable dual-dialect harness with throwaway `IAM_PG_GATE_USER`/`IAM_PG_GATE_PASSWORD` without printing secrets, and set matching `IAM_PG_GATE_DB` and `LMS_PG_GATE_DISPOSABLE_DATABASE` to the disposable database. Start the `iam-pg-gate` Compose profile as documented by the preceding summaries. Run serially with `LMS_PG_GATE_REQUIRED=true`:

```sh
LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-classes.integration.test.js
LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-lifecycle.integration.test.js
LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-successors.integration.test.js
```

Remove the disposable harness after collecting evidence. PostgreSQL skips are missing proof. Host review must confirm exact HTTP DTOs and refusals, no marking/content/answer leakage, eligible Tutor references, current/empty/ambiguous roster facts, stable counts/paging and no write/provider effects.

No OpenAPI schema/catalogue/grant/type contract changed; generated declarations are unchanged. There is no API-generation delta to accept in another application. The IAM writer, shared entity manager, bootstrap, policies, transport and measured CSRM request paths are unchanged. The mandatory CSRM typecheck passed; the CSRM authorization matrix is host-pending because routes were added. Additional CSRM unit/E2E/performance and risk-table-performance tests are not reached by these LMS-only read handlers. No page/UI/token/retirement/provider change was made; browser layout, configured delivery and production download probes are not reached (the export probe remains 21-22).

## Resume point

Review and host-verify Task 1, regenerate inventory, and append the actual host evidence here. **Next implementation task = Task 2: Create/edit operational class fields with immutable active references.** Task 2 has not started. Task 3, the remaining Phase 21 operations, phase verification and phase completion remain untouched. This partial summary is not evidence that plan 21-11 or Phase 21 is complete.

## Task 1 host review and evidence (2026-12-08)

Review accepted the source with no changes: list and detail share the operational-reference filter (a class missing campus, period or subject level is neither listed nor readable), the roster matches `LmsAdminRosterRow`, and Tutor references now also exclude source-owned and registered service users. Host review fixed three test defects, none in product code:

1. `lms-admin-classes` (references subtest): it created a second Role named `Tutor` under another application. Role names are unique platform-wide, so the create failed. The other application's Role is now `Other application Tutor`; the no-role and other-application candidates are still excluded.
2. `lms-admin-classes` (HTTP isolation): the "class unchanged" snapshot compared fully populated Student rows, and minting the Student refusal token sets that person's `externalSubject` between the two reads. It now compares class scalars plus sorted Student and Tutor ids.
3. `check-phase4-contract.test.mjs` "pending falsely served" mutated `admin-get-class`, which this task served; it now mutates `admin-export-results` (pending until 21-22).

Host results (SQLite, `IDAMBOX_SEED_LMS=false`, compiled `.tmp/tests-dist`, serial, TAP):

| Check | Result |
| --- | --- |
| `grading:build`, maintenance-switch refusal, source and test `tsc` | Passed |
| `lms-admin-classes.integration` | 8 passed, 0 failed, 1 PostgreSQL skip (after the fixes; first run 5 passed / 3 failed for the two fixture defects) |
| `lms-authorization-matrix.integration` | 1517 passed, 0 failed |
| `authorization-matrix.integration` (CSRM) | 289 passed, 0 failed |
| `served-operations:write` | Regenerated: exactly `admin-get-class` and `admin-get-roster` move from spec-only to served (plus `generatedAt`) |
| `check-phase4-contract.mjs --contract` | contract verified |
| `check-phase4-contract.test.mjs` | 142 passed, 0 failed |
| `served-operations.integration` | 15 passed |
| `contract-catalogue.integration` | 61 passed |
| `lms-endpoints-contract.integration` | 96 passed |
| `lms-admin-lifecycle.integration` | 10 passed, 1 PostgreSQL skip |
| `lms-admin-successors.integration` | 13 passed, 1 PostgreSQL skip |

PostgreSQL: not run for Task 1. The PostgreSQL cases of `lms-admin-classes`, `lms-admin-lifecycle` and `lms-admin-successors` are open and run with Task 2's dual-dialect selection; a skip is not a pass.

CSRM: typecheck passed; the CSRM matrix passed unchanged. No CSRM unit, E2E or performance path is reached (LMS-only read handlers; no shared policy, transport, bootstrap or writer change).

**Next: Task 2** (create/edit operational class fields with immutable active references).

## Task 2 — Create/edit operational class fields with immutable active references (2026-12-08)

Implementation and static verification are complete; required Strapi/HTTP/dual-dialect acceptance is **host-pending**. Task 1's accepted evidence above remains historical evidence, not a pass for this diff. This section supersedes the earlier Task 2 resume point. **Next task = Task 3: Assign bounded Tutor sets and close every operational relation bypass.** Task 3 has not started; host-review Task 2 before proceeding. No commit was made.

### Files and behavior

- `apps/backend/src/lms/admin/classes/service.ts` (new): exact create/update admission; closed ClassInput validation and explicit empty-update refusal; audited request replay, digest conflicts, version checks and transactional `CLASS_CREATED`/`CLASS_UPDATED`. Creates and replayed creates return the current closed Class DTO with HTTP 201. Updates retain omitted fields and advance the version monotonically. Audit summaries contain only className and reference ids, never meeting URLs, content, people snapshots or arbitrary request data. Replays lock the recorded class and stored references before digest comparison, so a changed reference to a missing record still gives replay conflict. No delivery callback or provider is invoked.
- The internal `writeOperationalClass` seam requires the private actor's exact audited mutation transaction, resolves and checks the resulting Tutor set before accepting any write, then validates the same closed ClassInput again. Nested self additions fail with 409 `SELF_ADMINISTRATION_REFUSED`; even another person's Tutor field is refused by ClassInput. Ordinary operational edits preserve existing Tutors and Students. This seam grants no Tutor, membership or identity write capability.
- `apps/backend/src/api/lms-class/routes/admin.ts` and `controllers/admin.ts`: add only POST classes and PUT class, under authentication, application-enabled, exact FunctionAPI and server record-scope policies. Controller validation rejects query/body extras. `apps/backend/src/lms/admin/classes/reads.ts` exports the existing closed population definition for reuse; existing reads are unchanged.
- `apps/backend/src/lms/model/class.ts`: field bounds and HTTPS URL validation; strict end-after-start and containment within each available academic-period date bound, compared at UTC date precision for ClassInput's date-only values. An undated period supplies no fabricated bounds. Resulting reference ids are compared through the existing effective-relations resolver. Campus/period/subject-level changes fail once an open lifecycle enrolment (WAITLIST/TRIAL/PLACEMENT/ENROLLED) or any session exists; cancelling a session does not erase this protection. Unchanged references and normal scalar edits remain permitted. The operational service translates immutable-reference refusal to 409 `CLASS_REFERENCES_IMMUTABLE`; Document Service model refusals retain the established domain validation error.
- `apps/backend/src/lms/register.ts`: register class-update serialization before deciding model reads. Operational class edits, enrolment placement/transfer and session creation share the class row lock. `apps/backend/src/lms/model/timetable.ts`: PostgreSQL session/attendance updates lock persisted and resulting parents in sorted order, including when the relation is omitted. No shared entity-manager wrapper or registration-time metadata lookup was added. The existing relation resolver in `model/effective-relations.ts` was reused unchanged.
- `apps/backend/tests/lms-admin-classes.integration.test.ts`: socket-free shape/bounds and resulting-reference tests; dual-dialect service cases for create/update DTOs, one-row/one-event replay, digest conflict, stale writes, empty updates, nested fields, date/HTTPS/text bounds, missing references, unused-reference changes, active enrolment/session immutability, scalar positive controls and audit-append rollback/retry. Guarded transaction self tests parameterize **Administrator One** and **Administrator Two (LMS Administrator + Tutor + Parent)**, exercise array/set/connect additions, assert 409 and unchanged class/relation/event state, and include valid operations preserving another eligible Tutor. Public closed-shape 400 checks are separate from these transaction self guards. These class operations have no applicant/provisioned-user target; enrolment self comparisons remain in the existing lifecycle/successor suites.
- `apps/backend/tests/lms-timetable-model.integration.test.ts`: model refusal for alternate relation shapes while a session exists, editable scalar control, and continued reference protection after cancellation.
- `apps/backend/tests/lms-endpoints-concurrency.integration.test.ts`: dual-dialect real HTTP create replay/201/digest conflict, competing edits by different Administrator actors, parallel class-reference edits versus session creation and enrolment placement, post-race immutable refusal and membership consistency.
- `apps/backend/tests/lms-authorization-matrix.integration.test.ts` and `tests/helpers/lms-endpoint-runtime.ts`: add only create/update matrix rows, HTTP 201 for admitted create actors, fresh valid operational write fixtures, and preserve ledger sort order. The early 21-04 reads are not duplicated.
- `scripts/lms/phase21-contract.mjs`: only `lms/admin-create-class` and `lms/admin-update-class` newly marked served: **30 served / 19 pending**. `set-class-tutors` remains pending. The checker mutation already uses `lms/admin-export-results` as its pending-operation example, so no mutation-test edit was needed. `docs/references/served-operations.json` is unchanged and must be regenerated by the host.

Fixture discipline: reuse platform-wide Role names through the existing persona helper; no second Tutor Role is created. Snapshot comparisons use class scalars and relation ids, not populated person rows. No new raw datetime, decided-status or grant write was introduced. The checkout was clean at entry and `git log HEAD..main -- apps/backend` was empty; no backend integration or history rewrite was necessary.

### Task 2 static checks

| Command/check | Result |
| --- | --- |
| `pnpm --dir apps/backend grading:build` | Passed |
| `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` | Passed |
| `pnpm --dir apps/backend exec tsc --pretty false` | Passed |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | Passed |
| `pnpm --dir apps/csrm typecheck` | Passed |
| `pnpm --dir apps/lms api:generate` then `api:check` then `typecheck` | Passed; generated declaration unchanged |
| `node scripts/lms/check-phase4-contract.mjs --register` | Passed register loading: 49 rows, 30 served, 19 pending; inventory not verified |
| Socket-free class tests (command below) | 4 passed; no boot/HTTP proof |
| Socket-free matrix ledger test (command below) | 1 passed; no admission/HTTP proof |
| `node scripts/lms/check-phase4-contract.mjs --contract` | Fails pending host regeneration: `Phase 21 served row still pending admin-create-class` |
| `node --test --test-reporter=tap scripts/lms/check-phase4-contract.test.mjs` | 141 passed / 1 failed / 142 total; sole failure is live inventory parity with the same stale create row |
| `git diff --check` | Passed |

Compilation was serial, with backend source edits stopped; no backend boot overlapped edits or compilers. Initial static errors (nullable Document Service return; tests targeting a library without String.replaceAll) were corrected. No socket-dependent test was attempted or passed in this executor. The pure tests were selected explicitly:

```sh
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap --test-name-pattern='administrative class reads reject|operational class projection strips|administrative class writes validate|active class reference guard' .tmp/tests-dist/tests/lms-admin-classes.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap --test-name-pattern='matrix is exactly' .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js
```

### Task 2 host-pending acceptance

Rebuild grading, run the maintenance-switch check and compile backend source/tests first, serially. Regenerate the served inventory with the authoritative host writer, inspect exactly the create/update served rows and their spec-only removals (plus generatedAt), then rerun both strict checker commands. Do not manually patch the inventory and do not run the final all-49 `--complete` gate.

```sh
IDAMBOX_SEED_LMS=false SERVED_OPERATIONS_WRITE=1 pnpm --dir apps/backend served-operations:write
node scripts/lms/check-phase4-contract.mjs --contract
node --test --test-reporter=tap scripts/lms/check-phase4-contract.test.mjs
```

Run these compiled files **serially**, each with `pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/<file>.js`:

1. `lms-admin-classes.integration.test` — includes Task 1 regression/HTTP proof and all new Task 2 service checks.
2. `lms-timetable-model.integration.test`.
3. `lms-endpoints-concurrency.integration.test` — genuinely parallel requests inside its serial file run.
4. `lms-admin-successors.integration.test`.
5. `lms-admin-lifecycle.integration.test`.
6. `lms-domain-class.integration.test`.
7. `lms-admin-tutor-role.integration.test` — trusted class detach/Role positive controls under the new class lock/model rules.
8. `lms-family-model.integration.test` — trusted membership/fixture regression.
9. `lms-authorization-matrix.integration.test`.
10. `authorization-matrix.integration.test` (CSRM).
11. `served-operations.integration.test`.
12. `contract-catalogue.integration.test`.
13. `lms-endpoints-contract.integration.test`.

Use the disposable PostgreSQL gate described above, with matching disposable database names, throwaway credentials, and `LMS_PG_GATE_REQUIRED=true`, to run files 1–8 serially on both dialects. In particular, Task 1's still-open PostgreSQL class/lifecycle/successor cases remain required. Missing configuration/skips are missing evidence. Record exact outcomes here; do not infer concurrency proof from SQLite. Collect rollback, self-refusal, exact 201/200/400/403/404/409, replay and parallel-write evidence before proceeding.

No OpenAPI/JDL/catalogue/schema/grant contract changed. The LMS generated declaration is unchanged; other applications' API checks remain host-owned. No UI change or configured provider delivery is reached. CSRM unit/E2E business paths and risk-table reads are unchanged; the CSRM matrix is required by the new routes. Conservatively retain `apps/csrm/e2e/performance.spec.ts` as a host regression check under the existing Phase 8 budget because a new globally registered Document Service middleware now returns early for non-class models. No metadata lookup or data write occurs for those models. `risk-table-performance.spec.ts`, browser layout/axe and the later export production download probe are not reached by these class JSON operations.

Task 3, its Tutor assignment route and operational bypass closure, any retirement work, phase verification and phase completion remain untouched. **Next task = Task 3**, after Task 2 host review; no commit authorized or created in this run.

## Task 2 host review and evidence (2026-12-08)

Review accepted the service, routes and immutable-reference guard, and fixed one source defect: the class model rule checked text bounds, the HTTPS link and period containment against the *effective* row (stored plus incoming values). A class holding a legacy value outside today's bounds (an `http://` meeting link, dates outside its period, equal start and end dates) would then refuse every later write to it, including enrolment lifecycle membership changes and Tutor assignment. The rule now checks only fields the write supplies; dates and period containment are checked when `startDate`, `endDate` or `academicPeriod` is supplied. The immutable-reference check still runs on every write. `lms-timetable-model` gains the positive control (a stored `http://` link does not block an unrelated edit; supplying it again is refused).

Host results (compiled `.tmp/tests-dist`, serial, TAP, `IDAMBOX_SEED_LMS=false`):

| Check | SQLite | PostgreSQL (disposable gate, `LMS_PG_GATE_REQUIRED=true`) |
| --- | --- | --- |
| `lms-admin-classes.integration` | 16 passed, 2 PG skips | 26 passed, 0 skipped (closes Task 1's PostgreSQL case) |
| `lms-timetable-model.integration` | 17 passed, 3 PG skips | 34 passed |
| `lms-endpoints-concurrency.integration` | 8 passed, 2 PG skips | first run 14 passed / 2 failed: the known intermittent question-set "materialise … apply mastery once" subtest (expected 1, actual 2), unrelated to classes; rerun 16 passed / 0 failed |
| `lms-admin-successors.integration` | 13 passed, 1 PG skip | 26 passed |
| `lms-admin-lifecycle.integration` | (Task 1: 10 passed) | 20 passed |
| `lms-domain-class.integration` | 24 passed, 2 PG skips | 48 passed |
| `lms-domain-model.unit` | 14 passed | |
| `lms-domain-seeds.integration` | 18 passed, 2 PG skips | |
| `lms-timetable-admin.integration` | 8 passed | |
| `lms-admin-enrolments.integration` | 5 passed | |
| `lms-authorization-matrix.integration` | 1563 passed | |
| `authorization-matrix.integration` (CSRM) | 289 passed | |

Also: source/test `tsc`, `grading:build` and the maintenance-switch refusal passed; `served-operations:write` moved exactly `admin-create-class` and `admin-update-class` from spec-only to served; `check-phase4-contract.mjs --contract` verified; checker tests 142 passed; `served-operations.integration` 15 passed.

CSRM: typecheck passed and the CSRM matrix passed unchanged. The new Document Service middleware and the widened timetable parent lock act only on LMS class, session and enrolment writes, so no CSRM unit, E2E or performance path is reached.

**Next: Task 3** (bounded Tutor sets and every operational relation bypass).

## Task 3 — Assign bounded Tutor sets and close operational relation bypasses (2026-12-08)

Implementation and static verification are complete. Strapi boot, HTTP, transactional integration and dual-dialect acceptance are **host-pending**: the restricted executor cannot bind sockets, and no socket-dependent test was attempted or passed. Tasks 1 and 2 and their host evidence above remain unchanged. No commit was made. **Next = plan 21-12**, after Task 3 host acceptance; no later plan was started.

### Files and behavior

- `apps/backend/src/lms/admin/classes/service.ts`: `setAdminClassTutors` serves the exact reasoned W request with zero to twenty distinct Tutor ids. The audited request locks the union of persisted and requested people in documentId order **before** the class, consistent with 21-09 Tutor revoke's person-before-sorted-classes order. It rereads the class and explicit Role eligibility in the transaction, refuses a changed set containing an unheld person lock with `STALE_WRITE`, and never re-resolves membership inside the transaction. Missing people/classes give 404; ineligible people give 409; malformed/duplicate/over-bound input gives 400. Self additions give 409 `SELF_ADMINISTRATION_REFUSED`; retaining an eligible existing self assignment and removing self work. Request replay, digest conflict, version checks, monotonic updatedAt and the one `CLASS_TUTORS_CHANGED` event share the existing audited transaction. The event records reason and sorted comma-separated ids (twenty 24-character ids fit the existing 500-character scalar bound), never populated people or identity details. The closed Class DTO is rebuilt after commit. Students and class operational fields are preserved.
- `apps/backend/src/lms/model/tutor-authority.ts`: extends the **existing** 21-09 shared-write guard, without a parallel guard. The exact audited assignment seam normalizes effective array/set/connect/disconnect inputs, checks newly added self before candidate eligibility, requires active, unprotected, non-source people with the explicit non-birthright LMS Tutor Role, and issues only a transaction/host/class-bound Tutor scope. The shared validator is also used by the operational class writer for attempted nested Tutor input; ClassInput stays closed. Future CLASSES imports must reuse this validator under their own exact audited import capability; no import route/capability or generic bypass was added. Raw name/birthright/application reclassification of existing LMS Roles (including Roles without explicit members) is now guarded as well as relation writes. Content-type schema registration, unrelated/unregistered-model handling, identity-owner scope, family Parent intent, seed membership scope, platform-superuser Administrator scope and trusted lifecycle Student membership are retained.
- `apps/backend/src/api/lms-class/routes/admin.ts` and `controllers/admin.ts`: add only `PUT /api/v1/lms/admin/classes/:classId/tutors` with authentication, application-enabled, exact FunctionAPI and record-scope admission, closed query/body validation and the existing no-store response discipline.
- `apps/backend/tests/lms-admin-classes.integration.test.ts`: adds socket-free zero/20/21/duplicate/open-shape contract cases; dual-dialect assignment tests for **Administrator One and combined Administrator Two (Admin+Tutor+Parent)**, transaction self guards through array/set/connect, allowed self retention/removal and assignment of another person, twenty eligible Tutors, Student preservation, missing/inactive/protected/non-Tutor/source-owned/service candidates, safe DTO/event, exact replay, stale/digest conflicts, append rollback and same-body retry, raw/Document Service/bulk/entity-manager/inverse/Role-definition refusals, concurrent exact requests and competing versions, and real assignment versus Tutor revoke followed by regrant without assignment restoration. HTTP tests cover both self personas, 401/403/400/404/409/200, exact-grant removal, query/body closure, replay, no-store and DTO validation. The separately booted disabled-LMS case also exercises this route. Fixtures reuse the platform-wide Tutor Role; class snapshots compare scalars and relation ids, never populated person rows. The HTTP fixture creates its campus explicitly because development classes have no campus.
- `apps/backend/tests/lms-admin-tutor-role.integration.test.ts`: adds a socket-free registration-time schema test for Role-definition refusal before database metadata exists and a no-op positive control. Existing identity-owner/superuser and unmanaged inverse controls are reused.
- `apps/backend/tests/lms-authorization-matrix.integration.test.ts` and `tests/helpers/lms-endpoint-runtime.ts`: add the one assignment row in ledger sort order with fresh versioned fixtures; the early 21-04 reads are not duplicated.
- `scripts/lms/phase21-contract.mjs`: **only `lms/admin-set-class-tutors` newly served**, now **31 served / 18 pending**. The checker mutation already uses pending `lms/admin-export-results`; no mutation-test edit was needed. `docs/references/served-operations.json` is unchanged for host regeneration.

The Task 2 host-review fix in `model/class.ts` is preserved: operational bounds apply only to supplied fields. No contract/schema/JDL/catalogue/grant or generated API declaration changed, no new dependency, provider send, frontend change, retirement or phase completion was introduced.

### Task 3 static checks

| Command/check | Result |
| --- | --- |
| `pnpm --dir apps/backend grading:build` | Passed |
| `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` | Passed |
| `pnpm --dir apps/backend exec tsc --pretty false` | Passed |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | Passed |
| `pnpm --dir apps/csrm typecheck` | Passed |
| `pnpm --dir apps/lms api:generate`, `api:check`, `typecheck` | Passed; generated declaration unchanged |
| Socket-free class contract/projection/reference selection | 5 passed; no HTTP/transaction proof |
| Socket-free matrix ledger selection | 1 passed; no HTTP/admission proof |
| Socket-free Tutor authority selection (including new Role-definition registration test) | 5 passed; no boot/HTTP proof |
| `node scripts/lms/check-phase4-contract.mjs --register` | Passed register load; inventory not verified |
| `node scripts/lms/check-phase4-contract.mjs --contract` | Expected stale host inventory failure: `Phase 21 served row still pending admin-set-class-tutors` |
| `node --test --test-reporter=tap scripts/lms/check-phase4-contract.test.mjs` | 141 passed / 1 failed / 142 total; sole failure is the same live inventory parity row |
| `git diff --check` | Passed |

Socket-free selections, after serial source/test compilation:

```sh
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap --test-name-pattern='bounded Tutor assignment contract|administrative class reads reject|operational class projection strips|administrative class writes validate|active class reference guard' .tmp/tests-dist/tests/lms-admin-classes.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap --test-name-pattern='matrix is exactly' .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap --test-name-pattern='Tutor contract accepts|Tutor relation guard caches|Tutor candidate exception|Role boundary keeps|Tutor Role definition guard' .tmp/tests-dist/tests/lms-admin-tutor-role.integration.test.js
```

### Task 3 host-pending acceptance

Rebuild grading, run the maintenance-switch refusal, then compile backend source/tests serially before booting. Regenerate the authoritative served inventory on the host and inspect that only set-class-tutors moves from spec-only to served (plus generatedAt). Then rerun both strict checker commands; do not run the all-49 `--complete` gate.

```sh
IDAMBOX_SEED_LMS=false SERVED_OPERATIONS_WRITE=1 pnpm --dir apps/backend served-operations:write
node scripts/lms/check-phase4-contract.mjs --contract
node --test --test-reporter=tap scripts/lms/check-phase4-contract.test.mjs
```

Run compiled files serially with `pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/<file>.js`:

1. `lms-admin-classes.integration.test` — all earlier class regressions and new assignment service/HTTP cases.
2. `lms-admin-tutor-role.integration.test` — trusted Role grants, every detach and inverse guard.
3. `lms-family-model.integration.test` — trusted family Parent and membership controls.
4. `iam-ownership.integration.test` — identity-owner provisioning controls.
5. `lms-admin-lifecycle.integration.test` and `lms-admin-successors.integration.test` — trusted lifecycle membership and successor regression.
6. `lms-domain-class.integration.test` and `lms-timetable-model.integration.test` — class/model/legacy-field controls.
7. `lms-authorization-matrix.integration.test` and `authorization-matrix.integration.test` (CSRM).
8. `served-operations.integration.test`, `contract-catalogue.integration.test` and `lms-endpoints-contract.integration.test`.

Use the disposable PostgreSQL gate already documented above, with matching disposable database names, throwaway credentials and `LMS_PG_GATE_REQUIRED=true`, for the reached dual-dialect files in items 1–6. Require actual assignment-versus-revoke, replay/competing-version, rollback, self refusal/removal/retention and trusted-context evidence; SQLite cannot prove PostgreSQL concurrency, and skips are not passes. Record exact host results here before proceeding. The existing CSRM Phase 8 performance spec remains a conservative host regression check for the shared entity-manager/Role guard; no new CSRM business or UI path is implemented. Other applications' API checks remain host-owned; no API schema or generated-client change is required by this assignment route.

**Next = plan 21-12**, after host acceptance. No later plan has started and no commit was created.

## Task 3 host review and evidence (2026-12-08)

Review accepted the source with no changes. `PUT /classes/{classId}/tutors` locks the affected people in documentId order and then the class (the same people-before-classes order as the 21-09 Tutor revoke), rechecks the stored Tutor set (a change since the pre-lock read is `STALE_WRITE`), refuses only self *additions* (`SELF_ADMINISTRATION_REFUSED`; removing or retaining a prior self assignment is allowed), and checks every resulting Tutor's eligibility from the stored rows: active, unprotected, not source-owned or a registered service user, holding the explicit LMS Tutor Role. `validateOperationalTutors` is the shared validator later import writers must reuse. The 21-09 shared-write guard now also refuses renaming an LMS Role, flipping its `birthright` or moving it to another application outside a trusted context.

Host review fixed one test expectation: the HTTP test expected 400 for a malformed class id, but admitted Administrators get a uniform 404 for malformed and foreign ids (21-04, and Task 1's reads).

| Check | SQLite | PostgreSQL (disposable gate) |
| --- | --- | --- |
| `lms-admin-classes.integration` | 25 passed / 1 failed (the expectation above), then the HTTP test 1/1 after the fix | 44 passed, 0 skipped |
| `lms-admin-tutor-role.integration` | 16 passed, 1 PG skip | 25 passed |
| `lms-family-model.integration` | 17 passed, 2 PG skips | 33 passed |
| `lms-domain-development-people.integration` | 16 passed, 3 PG skips | 29 passed |
| `iam-ownership.integration` | 11 passed | |
| `lms-domain-seeds.integration` | 18 passed, 2 PG skips | |
| `lms-admin-people.integration` | 9 passed, 1 PG skip | |
| `lms-admin-family.integration` | 23 passed, 1 PG skip | |
| `lms-authorization-matrix.integration` | 1586 passed | |
| `authorization-matrix.integration` (CSRM) | 289 passed | |

Also: source/test `tsc`, `grading:build` and the maintenance-switch refusal passed; `served-operations:write` moved exactly `admin-set-class-tutors` to served; `check-phase4-contract.mjs --contract` verified; checker tests 142 passed; `served-operations` 15, `contract-catalogue` 61 and `lms-endpoints-contract` 96 passed.

CSRM: no CSRM source, shared package or contract change; the CSRM matrix passed unchanged. The Role-definition guard acts only on Roles of the LMS application. No CSRM unit, E2E or performance path is reached. No OpenAPI change, so no client regeneration.

## Plan 21-11 outcome

All three tasks are complete and host-verified on SQLite and PostgreSQL. Served now: `admin-get-class`, `admin-get-roster`, `admin-create-class`, `admin-update-class`, `admin-set-class-tutors` (31 Phase 21 operations served, 18 pending). The success criteria hold: class and reference reads are centre-wide and paginated after filtering, with no marking or content payload; ClassInput is closed and active classes keep their campus, period and subject level; Tutor assignment takes only active explicit Tutors and never adds the actor; the roster is read-only and class membership changes only through the trusted enrolment lifecycle. No page or UI change in this plan.

**Next: plan 21-12.**
