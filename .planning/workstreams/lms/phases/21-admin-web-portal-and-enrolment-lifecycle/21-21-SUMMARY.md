---
phase: 21-admin-web-portal-and-enrolment-lifecycle
plan: "21"
workstream: lms
status: complete
implemented_tasks: [1, 2, 3]
completed_tasks: [1, 2, 3]
acceptance: plan-accepted
next_task: "21-22 production action/stream/proxy/browser download probe on the host"
updated: 2026-12-11
key-files:
  created:
    - apps/backend/src/lms/admin/exports/select.ts
    - apps/backend/src/lms/admin/exports/projection.ts
    - apps/backend/tests/lms-admin-export-projection.unit.test.ts
    - apps/backend/tests/lms-admin-exports.integration.test.ts
    - apps/backend/src/lms/admin/exports/csv.ts
    - apps/backend/src/lms/admin/exports/xlsx.ts
    - apps/backend/src/lms/admin/exports/service.ts
    - apps/backend/tests/lms-admin-export-files.unit.test.ts
---

# 21-21 execution evidence

Tasks 1 and 2 are committed and host-verified; their dated host evidence below supersedes the earlier pending notes. Task 3 is implemented and locally verified in the final section. Production action/stream/proxy/browser evidence remains a separate 21-22 host check. No commit or phase/requirement completion is claimed by the Task 3 execution.

The following Task 1 sections retain historical execution evidence; the dated host verification supersedes their initial host-pending status.

## Changes and decisions

- `apps/backend/src/lms/admin/exports/select.ts`: internal selection seam for roster, gradebook and results. Resolves an operational class and, for results, its exact academic period before selection/counting. Current class membership is authoritative, matching the existing administrative roster and Parent reads. Pages the metadata-owned unidirectional membership join in batches of 250 without populating the complete class or adding an inverse relation. Reads work and submission/attempt fields explicitly; source records are also paged in batches of 250.
- Roster includes current members only. A unique APPROVED/ENROLLED class-and-period enrolment supplies enrolmentId/lifecycleStatus; legacy missing or ambiguous evidence leaves both blank. Year level uses the profile then the unique current enrolment. Historical enrolments cannot recreate membership.
- Gradebook emits one current learner/work row, selecting the latest submitted record ahead of drafts, then timestamp/documentId. Statuses are NOT_STARTED, DRAFT and SUBMITTED. MODULE test entities, including imported offline results, use the approved ONLINE_TEST workType; ENTRANCE assignments are outside this class-work export. This follows the Parent test selection rather than introducing a delivery-mode restriction.
- Results selects submitted records only, in the selected class/period and current membership. Whole-selection count preflight precedes output allocation. Gradebook checks learner/work cardinality and roster checks membership cardinality before projection. Every kind permits 0/1/10000 rows and refuses 10001 with 413 EXPORT_TOO_LARGE; no truncation or file production exists here. Output growth is also checked during projection.
- `projection.ts` pins the exact §8 columns and deterministic order, and closes every row to those fields. Writing publication reuses the canonical release predicate, additionally requiring SUBMITTED and a valid release instant. It exposes only published finalScore and family-safe tutorFeedback; writing maxScore remains blank, matching the Parent read's null maximum. Submitted online results use submittedAt and the existing score/100 semantics. Every unreleased row says `Not released` with blank score/maxScore/publishedAt/feedback. There are no counters, inferred totals, work bodies, answers, contact details or private draft fields in selector output. Dates normalize both millisecond and timestamptz representations to ISO instants.
- `lms-admin-export-projection.unit.test.ts`: exact columns, closed output, release predicates, unpublished numeric/text sentinels, finite scores, timestamp representations, ordering, empty output and full selector paths at 0/1/10000/10001 rows. Oversize cases assert refusal before result-source reads.
- `lms-admin-exports.integration.test.ts`: synthetic dual-dialect fixture for real membership/enrolment ambiguity, current and legacy roster, gradebook states, unpublished sentinels, submitted-only results, online publication, foreign class/period and entrance exclusion, current publication re-read, empty class and membership removal. Class names are distinct. Raw timestamp fixture values use milliseconds on SQLite and ISO instants on PostgreSQL. Refusal assertions accept either error.code or the wrapped validation message.

The selector is a trusted internal seam, not an authorization entry point. Task 2 must admit and recheck the explicit Admin actor and current grant in its transaction before calling it, and owns audit-before-bytes, writers and binary routes. No writer receives raw Tutor gradebook data.

## Local validation

- `pnpm --dir apps/backend run grading:build` — passed.
- `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` — passed.
- `pnpm --dir apps/backend exec tsc --pretty false` — passed with backend TypeScript 5.9.3.
- `PATH="$PWD/apps/backend/node_modules/.bin:$PATH" pnpm exec tsc -p apps/backend/tests/tsconfig.json --pretty false` — passed with backend TypeScript 5.9.3. The root has no local tsc shim: an initial unprefixed invocation resolved global 4.9.4 and failed on newer syntax. Those diagnostics are not validation evidence; the explicit project-compiler rerun supersedes them. No compiler or dependency was installed.
- `lms-admin-export-projection.unit.test.ts` — 7/7 passed, no skips, without sockets.
- `lms-release-projection.unit.test.ts` — 10/10 passed, no skips, without sockets.
- `pnpm --dir apps/csrm typecheck` — passed.
- `node scripts/lms/check-phase4-contract.mjs --contract` — staged contract check passed. Explicit pending operations remain `lms/admin-export-roster`, `lms/admin-export-gradebook`, `lms/admin-export-results`. This is not the final all-49 completion gate.

Pure test commands, from the repository root after compilation:

```sh
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-export-projection.unit.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-release-projection.unit.test.js
```

Preflight started clean. `git log --oneline HEAD..main -- apps/backend` showed no integrated-backend divergence. Fetch could not write `.git/FETCH_HEAD` in this environment, so remote freshness was not established; no history was merged or rewritten. The implementation was reconciled against the checked-out 21-19/21-20 completion and existing class, family and Tutor seams.

No shared transport, policy, bootstrap, model, writer, package or existing endpoint behavior changed. CSRM unit/E2E/performance paths, browser builds, and application API regeneration are not reached by these unmounted LMS selector modules. No full backend or application suite was run. Historical Phase 20 host debt is not relabelled as passing.

## Host-pending verification and exact commands

Not run: `lms-admin-exports.integration.test.ts`, reached Parent release read `lms-family-endpoints.integration.test.ts`, Tutor gradebook `lms-tutor-workspace.integration.test.ts`, and writing publication regression `lms-endpoints-writing-tutor.integration.test.ts`. No Strapi boot, socket-binding attempt or PostgreSQL run is claimed.

Run from the repository root, serially, with other backend boots/tests stopped. Compile after all source/test edits have stopped:

```sh
pnpm --dir apps/backend run grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
PATH="$PWD/apps/backend/node_modules/.bin:$PATH" pnpm exec tsc -p apps/backend/tests/tsconfig.json --pretty false
```

SQLite baseline (the unconfigured PostgreSQL branch will skip here; that skip is not acceptance):

```sh
export IDAMBOX_SEED_LMS=false
export IDAMBOX_PRIVATE_STORAGE=local
export IDAMBOX_PRIVATE_LOCAL_DIR="$(mktemp -d)"
pnpm --dir apps/backend exec node --test --test-force-exit --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-exports.integration.test.js
pnpm --dir apps/backend exec node --test --test-force-exit --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-family-endpoints.integration.test.js
pnpm --dir apps/backend exec node --test --test-force-exit --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-tutor-workspace.integration.test.js
pnpm --dir apps/backend exec node --test --test-force-exit --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-writing-tutor.integration.test.js
```

Required PostgreSQL gate: use the existing disposable harness and shell-only throwaway credentials. Set IAM_PG_GATE_DB, IAM_PG_GATE_USER, IAM_PG_GATE_PASSWORD and LMS_PG_GATE_DISPOSABLE_DATABASE, with the disposable database name matching IAM_PG_GATE_DB. Never use a normal database or print credentials. The `bothEngines` export fixture must pass on both engines, with no skips:

```sh
: "${IAM_PG_GATE_DB:?Set the disposable PostgreSQL database}"
: "${IAM_PG_GATE_USER:?Set the disposable PostgreSQL user}"
: "${IAM_PG_GATE_PASSWORD:?Set the disposable PostgreSQL password}"
: "${LMS_PG_GATE_DISPOSABLE_DATABASE:?Set the same disposable database name}"
test "$IAM_PG_GATE_DB" = "$LMS_PG_GATE_DISPOSABLE_DATABASE" || exit 1
export IAM_PG_GATE_DB IAM_PG_GATE_USER IAM_PG_GATE_PASSWORD LMS_PG_GATE_DISPOSABLE_DATABASE
export LMS_PG_GATE_REQUIRED=true
export IDAMBOX_SEED_LMS=false
export IDAMBOX_PRIVATE_STORAGE=local
export IDAMBOX_PRIVATE_LOCAL_DIR="$(mktemp -d)"
pnpm --dir apps/backend exec node --test --test-force-exit --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-exports.integration.test.js
pnpm --dir apps/backend exec node --test --test-force-exit --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-family-endpoints.integration.test.js
pnpm --dir apps/backend exec node --test --test-force-exit --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-tutor-workspace.integration.test.js
pnpm --dir apps/backend exec node --test --test-force-exit --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-writing-tutor.integration.test.js
```

## Task 1 host verification (2026-12-11)

- `lms-admin-export-projection.unit.test.ts` **7/7**. `lms-admin-exports.integration.test.ts` **10/10** on SQLite and the disposable PostgreSQL gate (throwaway shell credentials, `LMS_PG_GATE_REQUIRED=true`, no skips), using `IDAMBOX_SEED_LMS=false IDAMBOX_PRIVATE_STORAGE=local IDAMBOX_PRIVATE_LOCAL_DIR=<mkdtemp>` and `--test-force-exit`. Backend source and test TypeScript compile with the project compiler.
- Review fixes:
  - **Score parity with the family read:** export scores now reuse `roundedResultScore`. PostgreSQL returns decimal columns as strings, so the original numbers-only check would have exported blank, unrounded scores on PostgreSQL. The unit test pins `"8"`, `"7.6"` and `7.4`.
  - **Fixture: entrance test.** The entrance-test sentinel now has its required subject level (`LMS_REQUIRED_RELATION`).
  - **Fixture: PostgreSQL timestamps.** Raw fixture timestamps on PostgreSQL are injected as `Date` values. A zoned ISO string written raw into a timestamp-without-time-zone column loses its zone and reads back shifted by the host offset.
- No route, policy, grant or catalogue change, so no authorization matrix is reached.

## Task 1 handoff (historical)

Task 1 is complete. Task 2 was authorized separately; its evidence follows.


## Task 2 implementation (2026-12-11)

Scope is Task 2 only. Implementation is present; acceptance remains host-pending. Task 3 has not started. No commit was made.

- New LMS adapters `apps/backend/src/lms/admin/exports/csv.ts` and `xlsx.ts` reuse the installed writer and shared neutralisation. CSV retains BOM, quoted/escaped text, CRLF and ISO instant values. LMS additionally marks leading controls/format characters even without a formula sign. Both formats enforce the existing 32,767-character written-cell bound and refuse instead of truncating; finite numbers stay typed. Selection and adapter guards refuse row 10001 before file production.
- XLSX is genuine OOXML with exactly one fixed Roster/Gradebook/Results sheet. Row 1 is the explicit UTC header note, row 2 contains the exact fixed column labels, and data starts at row 3 in the selector's order. The two header rows are frozen. This preserves the column labels/order and makes a zero-data workbook contain only its note and column header. Instants use typed dates with milliseconds and a visible UTC format. No formulas, macros, hidden columns or external links are supplied to the writer.
- `exports/service.ts` admits the exact explicit Administrator operation, validates the closed body, serializes request identity using the existing persisted request transaction, freshly rechecks the exact Role-bound grant and locks the class before selection. It never accepts Tutor rows. First generation and DATA_EXPORTED append are in the same transaction; only after its commit does the controller assign binary headers/body. An append failure rejects with no downloadable file bytes. The approved event has safe format/count plus the required target label and private request recipe/digest; no file, learner snapshot or marks enter it. No LEARNER_RECORD_OPENED event is created.
- `audit/replay.ts` adds an optional transaction-bound replay reconstruction callback after digest comparison. Existing callers retain their behavior. Exports reselect and serialize current safe data there, after fresh admission, without adding an event. Changed-body identities conflict before reconstruction; publication/grant changes never replay stored file bytes.
- Three POST routes are mounted in the existing class admin router/controller with app-enabled → exact FunctionAPI → explicit Admin record scope. Safe server-generated attachment names, exact MIME, length and no-store are assigned only on success.
- The implementation ledger in `scripts/lms/phase21-contract.mjs` now includes those three mounted routes. **`docs/references/served-operations.json` is deliberately unchanged.** No HTTP proof has run here. The register can describe installed routes without verifying inventory; the inventory-enforcing checker must fail until the host refreshes the three rows after proof.
- New `lms-admin-export-files.unit.test.ts` exercises real installed-reader round-trips, all fixed sheets/headers, UTC instants across day boundaries with milliseconds, numbers, literals, controls, BOM, quotes/newlines, empty/10000/10001 rows, exact cell bounds and all XML/package parts for forbidden metadata. Export integration coverage now exercises both engines, file projection sentinels, concurrent identical requests, release changes, grant revocation, digest conflicts, rollback and retry after append failure, both Administrators and real HTTP bytes/headers/audit ordering.
- Matrix fixtures assign fresh requestIds per export request. The binary response assertion reads bytes without attempting JSON parsing. The LMS matrix also removes the exact Export Function and asserts all three routes refuse for both Administrators. The pure checker tests preserve strict inventory enforcement while separately testing the mounted register. Endpoint contract expectations now recognize that all 49 registered operations are mounted; this is not a claim that Phase 21, retirement or host acceptance is complete.

CSRM CSV/XLSX writer and neutraliser sources, package manifests and lockfile are unchanged byte-for-byte in this diff. A direct Buffer comparison of all three shared writer/neutraliser sources, the backend manifest and lockfile against their HEAD contents also passed. No dependency was added. No shared web transport, frontend code, policy, bootstrap, grant catalogue or model changed. CSRM browser/performance paths are not reached by these LMS-only modules or the optional LMS request-replay callback. CSRM authorization matrix remains mandatory on the host because routes were added. Task 3 owns later typed web transport; no browser download/proxy proof is claimed.

Preflight was clean. `git log --oneline HEAD..main -- apps/backend` showed no checked-out integrated-backend divergence. No fetch/network operation was attempted under this execution's restrictions, so remote freshness is not established. Prior host evidence for Task 1 and unrelated historical Phase 20 debt remain as recorded; missing evidence is not relabelled as passing.

### Task 2 local validation

- `pnpm --dir apps/backend run grading:build` — passed.
- `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` — passed.
- `pnpm --dir apps/backend exec tsc --pretty false` — passed using the project compiler; final source compilation completed before final test compilation.
- `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` — passed using the project compiler.
- `pnpm --dir apps/csrm typecheck` — passed.
- Pure checker regressions: `node --test scripts/lms/check-phase4-contract.test.mjs` — **188/188**; `node --test scripts/lms/phase21-register.test.mjs` — **16/16**; zero skips. Updated stale 46-mounted/3-pending expectations and retained pending-work refusal using a synthetic unmounted export snapshot. Exact export policy mutations still refuse. An initial 203/204 run exposed one remaining stale count; it was corrected, then both files passed independently.
- `git diff --check` — passed. `git diff --numstat -- apps/backend/src/csrm/spreadsheets pnpm-lock.yaml apps/backend/package.json` — empty; existing CSRM defaults/package/lockfile have no changes.
- Selected backend unit files ran serially against compiled output: **155/155**, zero skips: new files 6, projection 7, release projection 10, neutralise 6, headers/values 19, reading 69, pipeline 38.
- `node scripts/lms/check-phase4-contract.mjs --register` — passed route/schema/policy register validation, with 49 mounted Phase 21 operations and no unmounted operations. The output explicitly says served inventory is not verified.
- `node scripts/lms/check-phase4-contract.mjs --contract` — **failed / host-pending**, exact diagnostic `Phase 21 served row still pending admin-export-roster`. Expected inventory debt: the three export rows remain specOnly until host HTTP proof. This is not a contract acceptance pass. Do not run or claim the final `--complete` gate here.

Exact unit commands, from the repository root after compilation:

```sh
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-export-files.unit.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-export-projection.unit.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-release-projection.unit.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/spreadsheet-neutralise.unit.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/spreadsheet-headers-values.unit.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/spreadsheet-reading.unit.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/export-pipeline.unit.test.js
```

### Task 2 host-pending verification and exact continuation

**Every integration file is host-pending for this diff.** No Strapi boot, HTTP request, bound socket, PostgreSQL run, authorization matrix, served inventory check or endpoint contract test was attempted here. Existing Task 1 host evidence remains valid for Task 1; it does not cover these new routes. No test skip is acceptance.

Run from the repository root, serially with all other backend boots stopped. Use the disposable database harness only; no normal database. First compile once after source/test edits stop:

```sh
pnpm --dir apps/backend run grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
pnpm --dir apps/csrm typecheck
```

SQLite and real HTTP proof first, in a shell without the PostgreSQL gate variables (the PostgreSQL branches skip in this baseline, so it is not final dual-dialect acceptance):

```sh
unset IAM_PG_GATE_DB IAM_PG_GATE_USER IAM_PG_GATE_PASSWORD LMS_PG_GATE_DISPOSABLE_DATABASE LMS_PG_GATE_REQUIRED
export IDAMBOX_SEED_LMS=false
export IDAMBOX_PRIVATE_STORAGE=local
export IDAMBOX_PRIVATE_LOCAL_DIR="$(mktemp -d)"
pnpm --dir apps/backend exec node --test --test-force-exit --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-exports.integration.test.js
```

Then run the **same export integration file** on the disposable PostgreSQL gate. Its bothEngines sections must pass both engines without skips, including concurrent identical requests and append rollback. Credentials remain shell-only and must never be printed:

```sh
: "${IAM_PG_GATE_DB:?Set the disposable PostgreSQL database}"
: "${IAM_PG_GATE_USER:?Set the disposable PostgreSQL user}"
: "${IAM_PG_GATE_PASSWORD:?Set the disposable PostgreSQL password}"
: "${LMS_PG_GATE_DISPOSABLE_DATABASE:?Set the same disposable database name}"
test "$IAM_PG_GATE_DB" = "$LMS_PG_GATE_DISPOSABLE_DATABASE" || exit 1
export IAM_PG_GATE_DB IAM_PG_GATE_USER IAM_PG_GATE_PASSWORD LMS_PG_GATE_DISPOSABLE_DATABASE
export LMS_PG_GATE_REQUIRED=true
export IDAMBOX_SEED_LMS=false
export IDAMBOX_PRIVATE_STORAGE=local
export IDAMBOX_PRIVATE_LOCAL_DIR="$(mktemp -d)"
pnpm --dir apps/backend exec node --test --test-force-exit --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-exports.integration.test.js
```

**Only after the three exports pass real HTTP proof**, refresh the inventory with this exact command:

```sh
SERVED_OPERATIONS_WRITE=1 pnpm --filter @idambox/backend served-operations:write
```

That maintenance run intentionally skips its own drift acceptance. Review `git diff -- docs/references/served-operations.json`: only the roster, gradebook and results rows may move from LMS specOnly to served, with their approved operation/grant/Role identities. Preserve all prior operations and both catalogue histories. Then run without the write switch:

```sh
pnpm --dir apps/backend exec node --test --test-force-exit --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/served-operations.integration.test.js
node scripts/lms/check-phase4-contract.mjs --contract
pnpm --dir apps/backend exec node --test --test-force-exit --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-contract.integration.test.js
```

Remaining integration files, including **both authorization matrices**, are all host-pending. Run these exact commands serially in the SQLite shell with gate variables unset, then repeat in the disposable PostgreSQL shell configured above. Keep each result/dialect explicit. The CSRM exports integration remains pending as the Task 2 regression selection, even though its shared writer is unchanged:

```sh
pnpm --dir apps/backend exec node --test --test-force-exit --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/authorization-matrix.integration.test.js
pnpm --dir apps/backend exec node --test --test-force-exit --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js
pnpm --dir apps/backend exec node --test --test-force-exit --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-record-scope.integration.test.js
pnpm --dir apps/backend exec node --test --test-force-exit --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/exports.integration.test.js
pnpm --dir apps/backend exec node --test --test-force-exit --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-replay.integration.test.js
pnpm --dir apps/backend exec node --test --test-force-exit --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-import-commit.integration.test.js
pnpm --dir apps/backend exec node --test --test-force-exit --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-family-endpoints.integration.test.js
pnpm --dir apps/backend exec node --test --test-force-exit --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-tutor-workspace.integration.test.js
pnpm --dir apps/backend exec node --test --test-force-exit --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-writing-tutor.integration.test.js
```

No OpenAPI/schema contract or web transport changed, so application API regeneration and consumer/browser builds are not reached by this Task 2 diff. Later typed transport checks belong to Task 3. The production action/browser/proxy probe remains a separate 21-22 host responsibility; it is not evidence for this task.

## Task 2 host verification (2026-12-11)

Host findings, fixed before acceptance:

- **Membership reads deadlocked SQLite.** `select.ts` read the class-membership join table with a raw connection outside the audited transaction, and SQLite's single connection timed out. Membership reads now run through `db.transaction` and `.transacting(trx)`, so they join the caller's transaction. The unit-test fake hosts gained a pass-through `transaction` and `transacting`.
- **The export fixtures used a non-operational class.** The HTTP tests and matrix fixture used seeded Class A, which has no campus, so the operational-class selector answered 404. They now use the matrix fixture's operational class `adminReadClass` (campus, subject level, period, one member), which the fixture object now exposes.
- **The LMS matrix lacked the three export rows.** Added `admin-export-roster|gradebook|results` (POST, `functionApi.admin.export*`, scope `export/create`, projection `admin-export`, Administrators 200, everyone else refused) in ledger order.
- **Cache header.** The admin cache middleware sets `private, no-store` on every admin route. The export service and both export assertions now use that value; the existing PDF route assertion is unchanged.

| Check | SQLite | PostgreSQL |
|---|---|---|
| Unit: export files / projection / release projection / spreadsheet (neutralise, headers-values, reading) / export pipeline | 6/6, 7/7, 10/10, 6/6, 19/19, 69/69, 38/38 | not applicable |
| Checker tests | 204/204 | not applicable |
| `lms-admin-exports` | 15/15 (2 PG-only skipped) | 30/30, 0 skipped |
| `served-operations` | 16/16 | 16/16 |
| `authorization-matrix` (CSRM) | 289/289 | 289/289 |
| `exports` | 61/61 | 61/61 |
| `lms-admin-import-commit` | 15/15 (2 skipped) | 30/30 |
| `lms-admin-replay` | 6/6 (1 skipped) | 11/11 |
| `lms-authorization-matrix` | 2005/2005 | 2005/2005 after the token-lifetime fix below |
| `lms-endpoints-contract` | 96/96 | 96/96 |
| `lms-endpoints-writing-tutor` | 14/14 | 14/14 |
| `lms-family-endpoints` | 9/9 | 9/9 |
| `lms-record-scope` | 19/19 (5 skipped) | 38/38 |
| `check-phase4-contract --contract` | contract verified | contract verified |

**Pre-existing PostgreSQL LMS-matrix failure, diagnosed and fixed.** On PostgreSQL, every Administrator row after `admin-generate-sessions` got `403 LMS FunctionAPI access is denied.`: 30 rows at committed HEAD `5b5895756` (1904/1935), plus the six export rows with Task 2. The cause was the test fixture, not grants. `runtime.token` in `tests/helpers/lms-endpoint-runtime.ts` minted actor tokens with a 300-second expiry once, at fixture setup. The PostgreSQL matrix runs about 10.5 minutes, so every later token expired and the identity gate failed closed (`JWTExpired` in the log). SQLite finished in 284 s, just inside the window. The fixture lifetime is now one hour; expiry refusals still pass their own `exp`. After the fix: `lms-authorization-matrix` 2005/2005 on SQLite (284 s) and 2005/2005 on PostgreSQL (635 s).

`docs/references/served-operations.json` moves exactly the three export operations from `specOnly` to `served`, with handler `api::lms-class.admin.export*`, `functionApi.admin.export*` and `role.lms_administrator`. It was rewritten before the HTTP proof passed; the later served-operations check (16/16 on both engines) and the green HTTP proof confirm the same three rows.

### Task 2 stop point (historical)

Task 2 accepted; Task 3 followed.

## Task 3 implementation and local verification (2026-12-11)

Task 3 only is complete locally. Tasks 1 and 2 were already committed and host-accepted. The working tree started clean, and `git log --oneline HEAD..main -- apps/backend` showed no checked-out shared-backend divergence. Remote freshness was not checked. No commit, stash, branch change or history rewrite was performed.

### Files and behavior

- Added `apps/lms/src/features/admin/exports/schema.ts`, `service.ts`, `stream.ts`, `service.test.ts` and `stream.test.ts`. Extended only `apps/lms/src/lib/api/server-client.test.ts` and `packages/strapi-client/src/client.test.ts`, plus this summary. The existing shared and LMS production transport sources already preserve typed stream parsing, request-local credentials, request signals and no-store; they remain unchanged.
- Closed input validation precedes transport. Each generated typed POST path sends exactly `{ data: { requestId, classId, format, academicPeriodId? } }` using `parseAs: 'stream'`, request-local credentials and `cache: 'no-store'`. The exact capability is checked for navigation consistency; the existing backend remains authoritative for authorization and record scope.
- Binary admission requires exactly 200, the MIME matching the selected format, a non-null body, private/no-store without conflicting cache directives, and the exact generated attachment name. Filename validation matches the existing backend's lowercase requestId filename while preserving the submitted requestId in the body. Arbitrary names, extra disposition parameters and encoded/raw injection are refused. Optional length must be a positive safe decimal integer.
- Callers receive safe status/metadata and a byte stream only. Typed JSON refusals map to safe statuses, including EXPORT_TOO_LARGE, conflict, expired, refused and missing. Raw response objects, exceptions, headers, upstream messages and credentials are never returned. Stream failures use fixed safe text and an errored stream; upstream exception values and cancellation reasons are not exposed.
- The wrapper checks every chunk and final byte count, refuses empty output, fails immediately on declared-length overshoot, and errors at EOF on short output. It never truncates. A midstream failure cannot become successful EOF. Abort before a request returns cancellation without transport; abort during the request or receipt interrupts it. Downstream cancellation cancels the upstream reader and aborts its request signal. Successful EOF detaches abort handling and releases the reader. Cancellation does not wait indefinitely for upstream teardown.

### Resource bound and 21-22 consumption contract

The wrapper has a zero-capacity queue, no collected chunk array, one pending upstream read per downstream pull, and a safe-integer byte counter. It rejects bytes beyond a supplied Content-Length before exposing the excess chunk. Without that header, it requires a nonempty stream and representable byte count, without inventing a public file-size refusal. The wrapper's retained data is limited to the current upstream chunk; the upstream chunk size and fetch/framework/proxy queues are outside that bound. This is not a fixed whole-file byte or process-memory limit, nor a concurrency budget. The existing backend row/cell bounds remain unchanged.

XLSX generation still buffers its workbook. The later browser Blob also buffers the complete file. No constant-memory generation, browser saving or complete delivery is claimed. The 21-22 consumer must consume through successful EOF before creating a Blob/download, discard all partial bytes on error or abort, cancel abandoned streams and preserve request identity for retry. Metadata status `available` means admitted transport, not a completed or saved file.

If the 21-22 production probe cannot serialize streams through the configured action/proxy, use the researched bounded byte-action pattern already present in the private-file and export services: the same typed POST, credentials, no-store, safe metadata, byte validation, authorization and released projection, with checked bytes returned through the action. No new endpoint, public URL or relaxed error/projection behavior is required. That fallback is not implemented here; its concrete allocation bound and failure behavior must be recorded before use, and it must reject incomplete/over-budget allocation rather than return a partial file. A row bound alone does not establish that byte budget.

### Actual local results

- `pnpm --dir apps/lms exec vitest run src/lib/api/server-client.test.ts src/lib/api/public-client.test.ts src/features/exam/exam-service.test.ts src/features/admin/exports/service.test.ts src/features/admin/exports/stream.test.ts` — **92/92**, five files, zero skips. Includes all three required LMS files and the other direct shared-client consumers. Coverage includes delayed chunks, null/empty/short/length mismatch/overshoot, absent length, midstream failure, abort before/during/after receipt, downstream cancellation, slow teardown, JSON errors, both MIME types, safe filenames and injection, no-store, exact POST body and credential forwarding.
- `pnpm --dir packages/strapi-client test` — **38/38**, zero skips; existing tests retained. Added typed stream/error parsing, delayed bytes, fresh credentials and request-signal regression coverage.
- `pnpm --dir apps/csrm exec vitest run src/lib/api/transport/server-client.test.ts src/lib/api/transport/server-client-oidc.test.ts` — **134/134**, zero skips; existing consumers unchanged.
- `pnpm --dir apps/lms typecheck` — passed after corrections. The initial run found three new typing errors (test transport return type, heterogeneous test header fixtures and unvalidated error details); all were corrected before the passing run.
- `pnpm --dir apps/lms lint` — passed, including the semantic-style check with zero violations.
- `pnpm --dir apps/lms api:check` — passed; generated declarations match the specification. No regeneration or specification/declaration edit was needed or made.
- `pnpm --dir apps/csrm exec tsc --noEmit` — passed.
- `node scripts/lms/check-phase4-contract.mjs --contract` — passed, `contract verified`. This reads the prior accepted inventory; it is not a fresh HTTP or all-49 completion claim. The final `--complete` gate was not run.
- `git diff --check` — passed.

No backend source, writer, route, policy, grant, reference document, generated declaration, dependency or lockfile changed. No backend build, database boot or matrix rerun is reached by this frontend-only implementation. Shared-client and LMS transport production sources remain byte-for-byte unchanged, so this diff does not change a measured CSRM path; CSRM browser/performance checks and the risk-table performance path are not reached. The direct shared-client consumer unit tests above passed.

### Exact stop/resume point

Task 3 local implementation and checks are complete. Stop here. The next work is **21-22**, including the actual configured production-build action serialization, proxy, browser Blob/download, interruption/retry and cancellation probe on the host. No sockets or browser checks were attempted here, and no production delivery evidence is claimed. Existing historical Phase 20 host debt is unchanged. Phase 21 and legacy retirement remain uncompleted by this task.

## Task 3 host review (2026-12-11)

Reviewed the diff and reran on the host: export and server-client Vitest 58/58 (3 files), `packages/strapi-client` 38/38, LMS typecheck, lint and api:check pass, CSRM `tsc --noEmit` passes, and CSRM `src/lib` Vitest 3703/3703. The backend's 413 `EXPORT_TOO_LARGE` code and generated filename match the client's checks exactly. No backend, contract, route, policy or grant changed, so no backend or matrix gate applies. Production stream serialization, proxying and browser download remain 21-22 host evidence.

**Plan 21-21 complete.** Next: plan 21-22 (Export portal and production streaming/download proof).
