# 21-01 Summary: closed contract, Administrator admission and enrolment read tracer

**2026-12-06: plan 21-01 complete.** Tasks 1–2 at 8834e70ca and 702cd63a9; Task 3 committed after orchestrator review and host verification (below). Approved record: `docs/contract-gaps/lms-phase-21-admin-operations.md`, sections 1–13. One Admin operation served (`lms/admin-list-enrolments`), 48 pending for their owning plans. Next: plan 21-02.

## Task 1: closed operation ledger and strict schemas

- `scripts/lms/phase21-contract.mjs`: literal 49-operation register, Function mappings, descriptors, strict DTOs/envelopes, create statuses, multipart preview, both download MIME types, no-store and closed pending/served ledger. Historical Phase 19/20 composition stays intact through an exact inverse. Complete mode refuses pending operations.
- `docs/references/specification.json` and `apps/backend/src/lms/http/schemas.ts`: approved additive contract. Only `apps/lms/src/lib/api/generated/schema.d.ts` regenerated. The existing approval service uses `lms/legacy-admin-approve-enrolment` internally and retains its original schemas; the portal owns `lms/admin-approve-enrolment`.
- `scripts/lms/check-phase4-contract.test.mjs`: closed-register mutations, strict input/refusal/version cases and historical fixtures updated to subtract Phase 20 before testing older contracts. `apps/backend/tests/lms-endpoints-contract.integration.test.ts` separates staged contract checks from complete parity.
- Roll correction alone accepts null expectedUpdatedAt, explicitly sourced from Roll.updatedAt (null initially, maximum recordedAt thereafter). Other actions require an Instant. Service cardinality and cross-field obligations are recorded in the ledger; the shared validator still does not enforce minItems/minProperties.

**Validation (targeted):**

- `node --test scripts/lms/check-phase4-contract.test.mjs`: 134 passed, zero failed/skipped.
- `node scripts/lms/check-phase4-contract.mjs --contract`: passed staged validation; 49 approved operations pending, zero newly served.
- `pnpm --dir apps/backend grading:build`: passed.
- `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs`: passed.
- `pnpm --dir apps/backend exec tsc --pretty false`: passed.
- `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false`: passed.
- `pnpm --dir apps/lms api:generate`: passed, local specification input only.
- `pnpm --dir apps/lms exec tsc --noEmit --pretty false`: passed.
- `pnpm --dir apps/csrm exec tsc --noEmit --pretty false`: passed.

## Task 2: additive catalogues and explicit Administrator branch

- Both catalogue copies gain exactly one Role, eight Functions and 49 FunctionAPIs, plus existing self dashboard/profile links. Bootstrap totals 4/30/113; historical draft totals 3/23/87. Canonical inverse digests protect both distinct histories without reusing the unrelated contract fixture.
- `apps/backend/src/bootstrap/seed-lms-data.ts` validates the closed additions before writing. Existing transactional, repeat-safe seed behavior and user Role links are preserved.
- `apps/backend/src/platform/effective-grants.ts` carries birthright evidence from its existing application-scoped Role query. `apps/backend/src/policies/lms-record-scope.ts` selects Admin only from the exact unique LMS Administrator Role, non-birthright, holding the admitted operation; it reuses private grant admission and rejects copied grants on another Role. Catalogue ids identify seed rows; runtime Roles use their unique names and scoped application.
- `apps/backend/src/lms/scope/operations.ts`, `predicates.ts`, `membership.ts` and `projection.ts`: 49 exact descriptors, eight registered Admin rules, persisted-target/preview ownership checks, no class-membership prerequisite for Admin, and no reuse of generic content/marking projectors. Raw generated CRUD stays denied. Student/Tutor/Parent self and record branches are unchanged.
- Seed, effective-grant and scope integration assertions were extended for host execution, including copied Role grants and grant revocation. Unit proofs exercise exact admission, wrong Role, birthright-only, no grant, binding changes, missing targets, preview ownership and projector refusal.

**Validation (targeted):**

- `node --test scripts/lms/check-phase4-contract.test.mjs`: 139 passed, zero failed/skipped; includes both canonical catalogue history checks.
- `node scripts/lms/check-phase4-contract.mjs --contract`: staged pass, all 49 new operations still pending.
- `pnpm --dir apps/backend exec tsc --pretty false` and `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false`: passed sequentially after source edits stopped.
- `pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-record-scope.unit.test.js .tmp/tests-dist/tests/lms-grant-cache.unit.test.js`: 32 passed, zero failed/skipped. Includes unchanged 60-second cache expiry and generation/invalidation unit contract; cross-node integration remains host-pending.
- `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` and `pnpm --dir apps/csrm exec tsc --noEmit --pretty false`: passed. Grading output from Task 1 remains current; no grading source changed.

## Host verification pending

Run from the repository root after review; skipped checks are missing evidence.

```sh
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-contract.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/contract-catalogue.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/authorization-matrix.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/served-operations.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-domain-seeds.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-record-scope.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-effective-grants.integration.test.js
pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts
pnpm --dir apps/csrm exec playwright test e2e/app-shell.spec.ts e2e/navigation-and-home.spec.ts
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js
pnpm --dir apps/lms api:check
pnpm --dir apps/csrm api:check
```

Other applications' generated declarations belong to their owning workflows; review any resulting diff there. Dependency setup, only if required on the host: `pnpm install --frozen-lockfile`. No dependency or lockfile change is authorized here.

## Host verification of Tasks 1–2 (orchestrator, 2026-12-06)

Run on the host from `apps/backend` after the build steps (`grading:build`, maintenance-switch refusal, `pnpm exec tsc` for source and tests, all passed), each file alone with `--test-concurrency=1`, TAP reporter:

| Test file | Result | Attribution |
|---|---|---|
| `lms-record-scope.unit` | 27 pass, 0 fail | |
| `lms-endpoints-contract.integration` | 97 pass, 0 fail | |
| `authorization-matrix.integration` (CSRM matrix, unchanged) | 263 pass, 0 fail | Standing gate: passes |
| `contract-catalogue.integration` | 54 pass, 1 fail | Test 54 "IAM root SCIM contract is additive": pre-existing failure (Phases 17 and 19), now also listing the 49 Admin paths. Phase 21 composition support for it is Task 3 work |
| `served-operations.integration` | 11 pass, 4 fail | Tests 2, 3, 14: the 49 spec-only Admin operations have no pending reason yet and the checked-in inventory is not regenerated. Both are Task 3 work. Test 7, the IAM Function assertion: pre-existing (local `.env` seeds LMS) |
| `lms-domain-seeds.integration` | 18 pass, 2 skipped | Skips: PostgreSQL gate not configured. Not run |
| `lms-record-scope.integration` | 16 pass, 2 skipped | Skips: PostgreSQL gate not configured, including the new Administrator PostgreSQL case. Not run |
| `lms-effective-grants.integration` | 0 pass, 1 fail | `IDAMBOX_ROLE_BIRTHRIGHT_CONFLICT`, thrown when the fixture creates a second LMS birthright Role. That collides with the Student birthright the local `.env` seeds through `IDAMBOX_SEED_LMS`. It fails before the new birthright assertions run: environmental and pre-existing, the same cause as served-operations test 7. Not a pass; rerun with `IDAMBOX_SEED_LMS` unset in the shell |

Spec compatibility (orchestrator check): compared with the previous `docs/references/specification.json`, 0 existing operations and 0 existing component schemas changed. 49 Admin operations and 92 schemas were added, and path order is preserved. The large textual diff comes from the inserted blocks.

Not run yet: `pnpm --dir apps/lms api:check`, `pnpm --dir apps/csrm api:check`, CSRM `e2e/access.spec.ts`, and the CSRM Phase 8 performance spec. `effective-grants.ts` now selects one more column (`birthright`) on the shared grant query, so the performance spec must be re-run before 21-01 closes. These, and the PostgreSQL cases, stay pending with Task 3.

## Scope, decisions and clean resume point

The initial worktree was clean. Local upstream comparison: four local commits ahead, zero behind the available remote-tracking state. Network synchronization was unavailable; no history changed. The plan was checked against the integrated backend and the existing private grant admission, catalogue histories and legacy approval seams. Source inputs were not changed or re-researched.

Earlier Phase 20 evidence records unresolved PostgreSQL/real-Strapi checks, the served-operation IAM assertion and existing Tutor UI failures. They have not been reproduced in this socket-restricted run and are not passes. No full backend, application unit or browser suite ran. No UI/page/token change is reached; browser layout, mail delivery and the later export production download probe are outside this plan. Shared catalogue/grant changes reach CSRM access and the Phase 8 performance budget; their host commands are above. The risk-table measured path is unchanged.

**Historical next action (superseded by the Task 3 continuation below):** Task 3, safe enrolment collection tracer. Tasks 1–2 host integration evidence remains pending under the requested host split. Do not start plan 21-02 or mark Phase 21 complete.

## Historical pause checkpoint (superseded)

Paused at the operator’s request after Task 2. Task 3 was started but was not near completion: its route/controller/read service, middleware, boolean-query parsing, served inventory/status and helper changes were reverted. No new Admin operation is served; all 49 remain pending. Tasks 1–2 remain uncommitted and statically verified. The clean resume point is Task 3 from its beginning. Plans 21-02 and later were never started.

On resume, Task 3 must extend the shared route helper and contract-catalogue/served-operation tests for all approved rows versus actually served rows, build both Admin actor fixtures and refusal matrix, update only the reviewed inventory delta (including common profile Role links), and supply no-store on early refusals. These discarded edits carry no verification claim. Host checks above remain pending.

**Post-rollback reconciliation:** staged checker passed with exactly 49 pending and zero new served operations; all 139 checker tests passed again. Backend source and test compilation and `git diff --check` passed. Task 3 is fully reverted, with no route, middleware or inventory delta retained.


## Task 3: safe collection tracer

Only Task 3 was executed. No later plan was started; Phase 21 and plan 21-01 remain incomplete pending their host evidence. Tasks 1–2 are preserved at 8834e70ca and 702cd63a9. No dependency, lockfile, content-type, identity authority, development persona or retirement change was made.

- Added `lms-enrolment/routes/admin.ts`, `controllers/admin.ts` and `lms/admin/enrolments/reads.ts` for the sole new served operation, GET `/api/v1/lms/admin/enrolments`. Authentication and app-enabled → exact FunctionAPI → private Administrator record-scope admission precede the read. Missing admission is a refusal, never an empty result.
- Default pagination 1/25, bounds 100000/100, strict keys/raw duplicate checks, status/campus/name filters before both count and page, and descending createdAt/documentId ordering. Campus/class/period references resolve against their exact LMS content type; unknown/wrong-type references return the same 404. The database selects only the collection projection's scalar/relation fields; responses explicitly allowlist every field and retain null legacy lifecycle/placement fields. Collection reads write no audit event.
- Schema-dependent lifecycleStatus/classId/academicPeriodId/contactPending filters explicitly refuse with 400 until 21-02. Existing references are checked before the staging refusal; unknown references still return 404. No lifecycle, class, period or contact state is inferred from historical approval, membership or events. Legacy contactPending is false because no new decision-contact workflow exists yet. The common parser accepts only exact true/false wire booleans; duplicates, arrays and other spellings remain invalid.
- Added global `lms-admin-cache` before the error handler. It sets `private, no-store` before authentication and restores it after downstream handling or throws; only the administrative URL namespace is affected. Unit evidence covers early handling, replacement, thrown errors and the unaffected academic URL. HTTP header acceptance remains host-pending.
- Added six tracer unit tests and a real-Strapi integration test covering both signed Administrators, both campuses, filtered counts/pages/ties, default/max/empty pages, strict/staged queries, unknown/wrong-type references, private sentinels, no new domain/audit rows, missing/revoked grants, copied grants, Parent-only, source credential, cross-audience, anonymous and disabled-app refusals. The existing LMS fixture helper owns synthetic actor setup through production Role, source-registration and guardian-link seams. Administrator One has no class membership; Administrator Two has Tutor and Parent standing plus a class/child link. No development chooser or seed persona was added.
- Extended the LMS matrix with the tracer and its 23 actor outcomes, two-campus and secret-sentinel assertions and no-store checks on refusals. Existing actors still cover inactive, expired, invalid-signature, no-LMS, Student/Tutor/dual and Strapi-admin credentials. The CSRM matrix remains a required host regression gate.
- Shared route helpers distinguish all 49 approved Phase 21 rows from the one served row. Contract-catalogue historical composition includes all approved additions. Served-operation tests give exactly the remaining 48 rows explicit pending reasons. The reviewed expected inventory delta is one served tracer, 48 spec-only rows, and Administrator links on the two existing self-profile rows. No other inventory section or timestamp changed. A real mounted-inventory comparison is still required on the host; this is not observed HTTP evidence.
- The checker now rejects missing pending inventory entries, falsely pending served rows and a removed tracer. Its inverse removes only the closed administrative delta and the two known self-profile Role additions, preserving older fixture comparisons.

### Task 3 verification performed

Commands ran from the repository root unless qualified. Backend runs were stopped before further source edits; no source edits overlapped a backend boot.

| Command | Result |
|---|---|
| `node --test scripts/lms/check-phase4-contract.test.mjs` | 142 passed, zero failed/skipped on the final checker snapshot |
| `node scripts/lms/check-phase4-contract.mjs --contract` | Staged pass: 49 approved rows, exactly 1 newly served, 48 pending; complete parity remains unavailable |
| `pnpm --dir apps/backend exec tsc --pretty false` | Passed after the source edits |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | Passed after the test edits |
| `pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-enrolments.unit.test.js .tmp/tests-dist/tests/lms-record-scope.unit.test.js .tmp/tests-dist/tests/lms-grant-cache.unit.test.js` | 38 passed, zero failed/skipped (6 tracer, 27 scope, 5 cache) |
| `pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-name-pattern='matrix is exactly' .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js` | 1 static ledger-parity test passed; this selection does not exercise HTTP actors |
| `pnpm --dir apps/backend grading:build` | Passed |
| `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` | Passed |
| `pnpm --dir apps/csrm typecheck` | Passed |
| `pnpm --dir apps/lms api:check` | Passed; checked-in declaration was not rewritten |
| `pnpm --dir apps/csrm exec openapi-typescript ../../docs/references/specification.json -o .tmp/phase21-api-check.d.ts`, followed by byte comparison with the owned declaration | Temporary generation succeeded; comparison failed at line 5255. CSRM declaration is stale from Tasks 1–2's additions. Its checked-in file was not changed. Owning-workflow coordination remains required |
| `git diff --check` | Passed |

Attempted `pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-enrolments.integration.test.js`: failed at socket setup with `listen EPERM: operation not permitted 127.0.0.1`, before actor fixtures or tracer assertions. This is missing HTTP evidence, not a pass.

Attempted the same command shape for `contract-catalogue.integration.test.js`: 54 assertions passed, including the previously failing IAM root SCIM additive-contract assertion with all Phase 21 additions composed. The mounted PHASE2 assertion and cleanup encountered the same listen EPERM; the lingering process was interrupted afterward (aggregate 54 pass, 2 fail, 1 cancelled). The whole file is not a pass. The earlier Phase 21 composition mismatch is fixed; host execution must still confirm the whole file.

### Remaining host work and exact stop point

Run the newly compiled `lms-admin-enrolments.integration.test.js`, full `lms-authorization-matrix.integration.test.js`, `authorization-matrix.integration.test.js`, `served-operations.integration.test.js`, `contract-catalogue.integration.test.js` and `lms-endpoints-contract.integration.test.js` serially, using the exact node command shape in the Host verification pending section. The matrix and served-operation HTTP files were not rerun after socket refusal established the same unavailable boundary. The inventory requires real mounted comparison before acceptance; refresh only if the reviewed delta agrees with mounted evidence.

Carry forward Tasks 1–2's PostgreSQL/seed/effective-grant obligations, including the local LMS seed conflict attribution. Coordinate CSRM API regeneration/check in its owning workflow; rerun its access specs and Phase 8 performance check because Tasks 1–2 changed shared grant loading. Task 3 itself adds no measured CSRM read path or CSRM UI change; its cache middleware leaves CSRM URLs alone. The risk-table measured path remains unchanged. No browser work was reached by this backend tracer.

**Stop:** Task 3 implementation and local evidence are ready for review, uncommitted. Host acceptance is still required; do not mark 21-01 or Phase 21 complete, and do not start 21-02 or later. Once host results exist, reconcile this SUMMARY before any newly authorized plan work.

## Host verification of Task 3 (orchestrator, 2026-12-06)

Review corrections before acceptance:

- `tests/lms-admin-enrolments.integration.test.ts`: the fixture created a REJECTED enrolment through the Document Service, which the enrolment guard refuses at both write boundaries. It now creates every row PENDING, sets the shared `createdAt`, then records the decided status through the raw connection below the guards. The read under test is unchanged.
- `tests/lms-endpoints-contract.integration.test.ts`: served Phase 21 rows now join `lmsLedger`, so the legacy count excludes them and they are counted once through `adminContent` (65 legacy content operations unchanged).
- `docs/references/served-operations.json` regenerated with `served-operations:write`. The mounted inventory also lists the Administrator on `GET /api/v1/lms/me/membership`: the Role holds the whole existing Profile Function (record section 1). That was the only difference from the hand-written delta.
- `scripts/lms/phase21-contract.mjs`: the inverse strips the Administrator from all three Profile self reads (`PHASE21_SELF_URLS`), and `checkPhase21` requires the link on each.
- `apps/csrm/src/lib/api/generated/schema.d.ts` regenerated from the shared specification (Tasks 1–3 additions). A line-multiset comparison against HEAD shows no removed line: the change adds the 46 admin path entries and no-store headers only. CSRM typecheck passes.

Results (host, serial, compiled tests, `--test-reporter=tap`; `IDAMBOX_SEED_LMS=false` in the shell, because the local `.env` seeds LMS):

| Check | Result |
|---|---|
| `node --test scripts/lms/check-phase4-contract.test.mjs` | 142 passed |
| `node scripts/lms/check-phase4-contract.mjs --contract` | staged pass; 1 served, 48 pending |
| grading build, maintenance-switch refusal, backend `tsc` (src and tests) | passed |
| `lms-admin-enrolments.unit` | 6/6 |
| `lms-admin-enrolments.integration` (real Strapi HTTP: both Administrators, both campuses, filter/count/page, staged filters, foreign references, secret sentinels, no-store on refusals, denied actors) | 4/4 |
| `lms-authorization-matrix.integration` | 912/912 |
| `authorization-matrix.integration` (CSRM, unchanged) | 263/263 |
| `served-operations.integration` | 15/15 (test 7 fails only with the local LMS seed on: environmental) |
| `contract-catalogue.integration` | 55/55 |
| `lms-endpoints-contract.integration` | 97/97 |
| `lms-record-scope.integration` | 16 passed, 2 skipped (PostgreSQL cases) |
| `lms-effective-grants.integration` | 1/1 |
| `lms-domain-seeds.integration` | 18 passed, 2 skipped (PostgreSQL cases) |
| `pnpm --dir apps/lms api:check` | clean |
| `pnpm --dir apps/csrm typecheck` | passed |
| `pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts` | 25/25, no Phase 8 budget breach (shared grant query and the global `lms-admin-cache` middleware reach every request) |
| `pnpm --dir apps/csrm exec playwright test e2e/app-shell.spec.ts e2e/navigation-and-home.spec.ts` | 45/45 |

`pnpm --dir apps/csrm api:check` regenerates and diffs against Git, so it is clean once the reviewed declaration is committed (checked after commit).

Not run, carried forward: the PostgreSQL cases of record scope and seeds (the disposable dual-dialect harness; owned by the Phase 21 PostgreSQL gate with 21-02's lifecycle locks), the full backend and CSRM E2E suites (milestone close). No browser work is reached by this backend plan.
