---
phase: 21-admin-web-portal-and-enrolment-lifecycle
plan: "08"
workstream: lms
status: complete
implemented_tasks: [1, 2, 3]
completed_tasks: [1, 2, 3]
task_1_status: complete
task_2_status: complete
task_3_status: complete
host_verification: complete
updated: 2026-12-07
---

# 21-08 execution record

Current execution is limited to Task 3, with no commits and no work on 21-09. Tasks 1–2 were previously committed and host-verified in both themes (evidence below); that proof satisfies the retirement prerequisite. Task 3 implementation is in the working tree and host acceptance remains pending. This executor cannot bind sockets or reach the network; no socket-dependent test or build has been attempted in this execution. Phase 21 remains incomplete.

Shared-backend reconciliation: local main has no backend commits absent from this checkout (`git log HEAD..main -- apps/backend` is empty). Network reconciliation is unavailable. No history rewritten. No dependency, schema, contract or production backend change is required by Task 1. Existing 21-07 host findings were read before implementation.

## Task 1 — lifecycle and password setup

Implemented and locally checked before Task 2 begins:

- Extended enrolment schemas, typed service, exact operation capabilities and server actions for place, trial, trial outcome, withdraw, re-enrol, transfer and password setup. No frontend API facade or new operation.
- Added `lifecycle.ts` for source-state eligibility, scoped class/session choices, safe password outcomes and confirmation copy. Forms use the existing reviewed-write/retry mechanism. Unknown retries retain body/requestId; stale responses require reload; self and backlog refusals retain drafts. Successor responses navigate only after server confirmation, with named predecessor/successor links.
- Lifecycle forms show class/campus/period, required family reason, withdrawal cleanup consequences, explicit trial outcomes and no automatic placement. Trial is supervised and grants no class work. Placement links remain contextual; assignment/send/completion belongs to 21-16.
- Password setup is a separate confirmation, stored recipient, no reason/recipient edit or secret output. Its response has its own strict schema. Approval delivery failure remains visible alongside the saved decision; password mail never acknowledges family contact or refreshes the decision queue.
- `page-data.ts` loads dependent class/timetable reads under their own grants. Missing grants explain a disabled dependent control; withdrawal remains usable. Class targets paginate (bounded at 2,000); incomplete legacy class references cannot poison complete choices. Trial reads use a 30-day span and a GET date selector for earlier/later trial dates; attendance requires observed scheduled-session end, otherwise cancellation remains possible.

Contract limitation: references/class DTOs expose academic-period names and IDs, without ordering metadata. Re-enrolment excludes the current period, labels the requirement for a later period and lets Strapi validate chronology; no ordering is guessed from display names. Trial dates are displayed in centre time; session IDs/times come from the approved timetable read.

Files: `schema.ts`, `service.ts`, `actions.ts`, `forms.tsx`, `view.tsx`, `model.ts`, `page-data.ts`, new `lifecycle.ts`, `lifecycle.test.tsx`, `lifecycle-actions.test.ts` under `apps/lms/src/features/admin/enrolments/`; existing `enrolments.test.tsx`; `apps/lms/src/features/access/route-registry.ts`; detail `page.tsx`.

### Task 1 local evidence

- `pnpm --dir apps/lms exec vitest run src/features/admin/enrolments/enrolments.test.tsx src/features/admin/enrolments/lifecycle.test.tsx src/features/admin/enrolments/lifecycle-actions.test.ts`: 3 files, 62 passed.
- `pnpm --dir apps/lms exec vitest run src/features/access/navigation.test.ts`: 65 passed.
- `pnpm --dir apps/lms typecheck`: passed.
- `pnpm --dir apps/lms lint`: passed, zero semantic-style violations.
- `pnpm --dir apps/lms api:check`: declarations match local specification.
- `pnpm --dir apps/csrm typecheck`: passed. CSRM runtime/unit/E2E/performance paths are not reached: only LMS portal features and their operation descriptors changed; shared transport, policy, bootstrap and measured CSRM paths are unchanged.

Initial test failures were test setup omissions (new action exports in the old mock, credentials and ResizeObserver in new tests); corrected. A Testing Library `exact` option type error was corrected to an anchored accessible-name expression. Final selections above passed. No full suite ran.

Task 1 host evidence is pending: actual portal actions, four-width axe/keyboard/reduced-motion checks and real backend lifecycle/contact invariants are covered by Task 2's next implementation. User explicitly authorized preparing that host spec despite the executor's socket restriction.

## Task 2 — real-backend lifecycle/contact job

Implementation and static checks complete; host acceptance is **pending**, not passed. Nothing from Task 3 was started.

- Extended the existing `prepareAdminEnrolments(mode)` and `adminControl` seams in `apps/backend/tests/helpers/lms-journey-runtime.ts` and `apps/lms/e2e/real-backend.ts`. Default decision preparation is preserved. Lifecycle mode adds same-term second-campus/later-term destinations, waitlisted trials, enrolled/withdrawn/transferred rows, ambiguous historical approval, both self targets and a row-bound unfinished placement capability.
- Ordinary applicant creation remains transaction-bound `createApplicant`, campus only. Approval, placement, transfer, withdrawal and successor setup use real signed HTTP requests through Strapi. The retained membership is a genuinely approved later-term successor, not a membership checkbox. Test-only learner subjects are attached through `runKeycloakLinkage`; no chooser actor or production identity operation is added. Administrator/trial test credentials last one hour to cover the four-width gates.
- Reused `lifecycleFixture` storage helpers and `placementFixture` from 21-05; immediately restored its temporary provisioner and adapted placement references to the journey's actual class/subject level. Only ambiguous historical state, linked placement fixtures and session time travel use the existing raw fixture seams. Ordinary lifecycle state is never patched to simulate a successful action.
- Added `apps/lms/e2e/admin-enrolment-lifecycle.spec.ts` to real-backend `testMatch` and excluded it from protocol-only runs. Registered it on the detail route in the route inventory. No second backend harness.
- Browser spec asserts booking all three supervised outcomes, future attendance refusal, no regular class-work access during trial, explicit placement, cross-campus same-term transfer, retained linked source/successor and exactly one successor contact, later-term draft with no contact followed by explicit approval, and re-enrolment from every permitted source state. Both Administrators act through the real portal.
- Password setup drops only a committed real action response, retries the identical body/requestId and checks the safe not-configured result without acknowledging family contact. This runtime deliberately has no provider transport; real inbox delivery is not claimed. Review also added safe UI handling for the existing `PASSWORD_SETUP_UNAVAILABLE` / `PASSWORD_SETUP_THROTTLED` codes and primary lifecycle-action/destructive withdrawal styling; final feature tests cover those refinements.
- Withdrawal journeys preserve the same verified learner, existing writing and attendance, other approved membership, attempts and unrelated ENTRANCE/MODULE assignments/tokens; the linked unfinished token must refuse resolution. A private `verifyAdminLifecycle` control asserts the actual stored identity counts, exact trial/transfer/password/contact event counts/correlations, membership, channel evidence and immutable work snapshots. These assertions are authored, not runtime-verified here.
- Refusal journey covers both Admin self targets across the lifecycle/password operations, competing real withdrawal against a stale placement form with retained draft, ambiguous legacy records, an enrolment-only Role narrowed through Document Service, complete grant withdrawal, Student/Tutor/cross-app direct URLs, malformed/foreign IDs and disabled-LMS deep links. Four-width `inventoryGate` covers axe, overflow and targets in the action/recovery states; actions also use keyboard submission and reduced motion.

### Final local evidence

| Command | Result |
|---|---|
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | passed after final helper edits |
| `pnpm --dir apps/lms typecheck` | passed |
| `pnpm --dir apps/lms lint` | passed; zero semantic-style violations |
| Targeted Vitest command below | 6 files, **295 passed** |
| `pnpm --dir apps/lms api:check` | declarations match local specification |
| `pnpm --dir apps/csrm typecheck` | passed |
| Additional TypeScript check including all `e2e/**/*.ts` | passed, using ignored `.tmp/tsconfig.e2e-check.json` extending the normal strict config, with include/exclude expanded and incremental disabled |
| `node scripts/lms/check-phase4-contract.mjs --contract` | contract verified; 17 Phase 21 operations served, 32 pending (unchanged) |
| `git diff --check` | clean |

```sh
pnpm --dir apps/lms exec vitest run src/features/admin/enrolments/enrolments.test.tsx src/features/admin/enrolments/lifecycle.test.tsx src/features/admin/enrolments/lifecycle-actions.test.ts src/features/access/navigation.test.ts e2e/route-inventory.test.ts src/lib/testing/student-accessibility.test.ts
```

After the final detail-inventory clarification, `pnpm --dir apps/lms exec vitest run e2e/route-inventory.test.ts` was repeated (4 passed); the E2E-inclusive TypeScript check was repeated as well. Backend test compilation initially found an unknown JSON response and an implicit session-array type; both were corrected before the final passing compilation.

No socket-dependent backend integration/HTTP, Playwright, axe, production build or PostgreSQL command was attempted. No full suite ran. Production backend source, shared schemas/contract, catalogue, policies, transport and bootstrap are unchanged, so no CSRM runtime/unit/E2E/performance path or newly served operation is reached. Backend helper imports do not change production identity authority. CSRM's known configuration-settings unit failures are not reached. Placement assignment/send/completion web acceptance remains 21-16; withdrawal cleanup proof here is separate and host-pending.

The staged checker still leaves these 32 operations pending, with no completion claim:

```text
lms/admin-list-people
lms/admin-get-person
lms/admin-update-learner-profile
lms/admin-get-family
lms/admin-link-guardian
lms/admin-revoke-guardian
lms/admin-record-consent
lms/admin-grant-tutor
lms/admin-revoke-tutor
lms/admin-get-class
lms/admin-create-class
lms/admin-update-class
lms/admin-set-class-tutors
lms/admin-get-roster
lms/admin-generate-sessions
lms/admin-cancel-session
lms/admin-move-session
lms/admin-book-make-up
lms/admin-get-session-roll
lms/admin-correct-session-roll
lms/admin-list-placement-tests
lms/admin-list-placement-assignments
lms/admin-assign-placement
lms/admin-send-exam-link
lms/admin-revoke-placement
lms/admin-complete-placement
lms/admin-preview-import
lms/admin-get-import-preview
lms/admin-commit-import
lms/admin-export-roster
lms/admin-export-gradebook
lms/admin-export-results
```

## Earlier Tasks 1–2 host recipe (superseded by recorded host verification below)

Run from the repository root, with no manually started backend/frontend test server or orphan Next server on port 3001. No dependency installation is required by this diff. The backend build steps below are host prerequisites for the real runtime, not results claimed above:

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
```

SQLite selection, serial, seed flag unset:

```sh
env -u IDAMBOX_SEED_LMS pnpm --dir apps/backend exec node --test --test-reporter=tap --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-successors.integration.test.js .tmp/tests-dist/tests/lms-admin-trial.integration.test.js .tmp/tests-dist/tests/lms-admin-withdrawal.integration.test.js .tmp/tests-dist/tests/lms-admin-contact.integration.test.js .tmp/tests-dist/tests/lms-admin-lifecycle.integration.test.js
```

Required reached dual-dialect lifecycle/contact proof: operator exports throwaway `IAM_PG_GATE_USER` and `IAM_PG_GATE_PASSWORD`; never point this at a normal database. Run the same lifecycle selection with PostgreSQL required (a skip is missing evidence):

```sh
export IAM_PG_GATE_DB=iam_pg_gate LMS_PG_GATE_DISPOSABLE_DATABASE=iam_pg_gate
docker compose -f docker/docker-compose.yaml --profile iam-pg-gate up -d iam_pg_gate
env -u IDAMBOX_SEED_LMS LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-reporter=tap --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-successors.integration.test.js .tmp/tests-dist/tests/lms-admin-trial.integration.test.js .tmp/tests-dist/tests/lms-admin-withdrawal.integration.test.js .tmp/tests-dist/tests/lms-admin-contact.integration.test.js .tmp/tests-dist/tests/lms-admin-lifecycle.integration.test.js
docker compose -f docker/docker-compose.yaml --profile iam-pg-gate rm -sf iam_pg_gate
```

Real Strapi portal jobs in both themes. Each spec's inventory gates run 320/375/768/1440 with axe/overflow/target checks; existing desktop/mobile projects also drive the journeys. The fixture stand-in must be **unset**:

```sh
env -u LMS_E2E_JOURNEY_FIXTURE LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=edbright pnpm --dir apps/lms exec playwright test e2e/admin-enrolment-lifecycle.spec.ts e2e/admin-enrolment-decisions.spec.ts --workers=1
env -u LMS_E2E_JOURNEY_FIXTURE LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms exec playwright test e2e/admin-enrolment-lifecycle.spec.ts e2e/admin-enrolment-decisions.spec.ts --workers=1
```

Playwright performs its isolated production build. Clear stale theme build output only if the host observes an old-route/build artifact; no routes moved in this plan. Record any failures and correct them before claiming Task 2 passed. Actual password-setup delivery to an inbox and the real-world call/in-person conversation remain operator UAT, separate from the stored evidence asserted by these tests. The production download probe belongs to 21-22 and is not reached by these JSON interactions.

## Tasks 1–2 host verification (orchestrator)

Review corrections, all in the journey harness or spec (no product change): the later academic period no longer forges its server-derived `name` (`LMS_FORGED_KEY`) and reuses an existing later term; finished trial sessions are written in the storage form of the dialect (SQLite keeps datetimes as epoch milliseconds, so ISO strings never compared as ended); the trial learner's class read asserts the actual 403 (no Student grant before placement); the review-needed label is asserted as rendered ("Lifecycle: Placement needs review"); the successor approval opens "Review approval" and expects the "Approve enrolment" dialog; the runtime LMS-disable step was removed, since enablement is read at boot (the backend matrix's disabled-LMS cases own that refusal).

- Static: backend tests `tsc`, LMS typecheck, lint (0 semantic style violations), `api:check`, Vitest (enrolments feature, route inventory, Student accessibility matrix): 5 files, 230 passed.
- Real-backend Playwright, `LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1`, journey fixture unset, `admin-enrolment-lifecycle.spec.ts` + `admin-enrolment-decisions.spec.ts` (desktop and mobile projects, four-width `inventoryGate` inside): edbright 8/8, bproton 8/8.

Not reached, with reasons: backend `src` is unchanged by Tasks 1–2 (only the journey helper), so the lifecycle, trial, withdrawal, successor and contact service files and their PostgreSQL gate (green at 21-05 and 21-06) are not re-run; no route, grant or shared path changed, so the CSRM matrix, CSRM unit, E2E and performance are not reached. Password-setup delivery to a real inbox stays operator UAT.

## Resume point and retirement gate

Tasks 1 and 2 are complete with passing real-backend evidence in both themes. Task 3 implementation and current host continuation are recorded below. Do not start 21-09 in this execution.


## Task 3 — legacy approval/password retirement

The user explicitly accepted the Tasks 1–2 host evidence above as the retirement prerequisite. Only Task 3 was executed; no commit and no 21-09 work. Shared-backend reconciliation: `git log HEAD..main --oneline -- apps/backend` is empty; network reconciliation is unavailable. Existing integrated shared-backend changes are preserved.

- Deleted the approval/password panel and both legacy admin route modules; removed panel injection, `admin::lms.enrolment.approve` advertisement and its register/bootstrap calls. Retained the session panel, timetable, family/history, ENTRANCE surfaces and MODULE authoring/import/math/platform capabilities with their existing LMS gates.
- Moved the existing password-setup lifespan validation to the LMS-enabled startup block. Removing the permission cannot silently disable configuration validation.
- Retained `approve.ts`, provisioning/identity capability, guardian approval and password services. The legacy service/schema key and numeric admin actor remain legitimately used by historical upgrade/family/identity/password service fixtures and their narrowly transaction-bound capabilities; they have no HTTP registration. Historical APPROVED display, event keys and migration-aware dedupe are unchanged. No new operation, grant, dependency, identity authority or public schema.
- Added an exact `PHASE21_RETIREMENTS` ledger in `phase21-contract.mjs` for row 47, its permission, two direct routes and three retired files. Live checks refuse restored routes/files/injection/startup/action advertisements. The inverse reconstructs only that exact historical row for prior contract checks; historical ledgers are not edited or globally exempted. Mutation checks exercise both strict and register modes.
- Removed retired row 47 from mounted consumers (`lmsLedger` and the runtime matrix before its final sort), preserving literal historical matrix evidence. The mounted contract test no longer expects old admin URLs. Served Phase 21 rows are still counted once. No new rows were pushed after sorting.
- Extended the existing shared entity-manager association guard to refuse declared inverses of protected enrolment relations, including provisionedUser and predecessor. Metadata lookup first checks registration, so `plugin::upload.file` and unknown CSRM models pass through. A pure unit test covers inverse connect/disconnect/set/null/delete, unregistered models and unrelated Role writes. Existing membership guard remains in place.
- Added host HTTP proof for content-manager operational writes and anonymous, Student and platform-superuser requests (including a stale stored approval permission), both retired URLs and their `/api` aliases, no identity/event/decision side effects, unknown-permission cleanup and retained authoring action. Added lifecycle Document Service/db/bulk/relation bypass refusals alongside existing trusted lifecycle/identity-owner positive cases. Kept old service/rollback/dedupe/password proofs and changed the obsolete resend HTTP success case to the retained password service. Removed obsolete registration/legacy HTTP success assertions rather than claiming those paths still work.
- Added an explicit retained MODULE reviewed-import/create/load/delete smoke with mathematical text in the authoring HTTP test. The real lifecycle portal spec now checks direct retired URL refusal before exercising the complete retained portal job. This is authored host proof, not an executed browser result.

`docs/references/served-operations.json` is deliberately untouched. The host **must regenerate it** using the exact command below; static contract validation does not substitute for observed mounted inventory, even if regeneration produces no JSON delta (these admin URLs were outside the public served ledger).

### Task 3 local evidence

| Command | Result |
|---|---|
| `pnpm --dir apps/backend grading:build` | passed |
| `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` | passed |
| `pnpm --dir apps/backend exec tsc --pretty false` | passed |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | passed after final test edits |
| Compiled selection below | **14 passed**, zero failed/skipped; no Strapi boot or socket |
| `node --test scripts/lms/check-phase4-contract.test.mjs scripts/lms/phase21-register.test.mjs` | 144 passed before adding the final retirement mutation case |
| `node --test scripts/lms/phase21-register.test.mjs` | final 3 passed, including new retirement mutation case |
| `node scripts/lms/check-phase4-contract.mjs --contract` | contract verified: **17 served, 32 pending**; no all-49 completion claim |
| Static `checkMatrix(repositorySnapshot())` via the checker exports | passed with exact retirement inverse |
| `pnpm --dir apps/csrm typecheck` | passed |
| `pnpm --dir apps/lms typecheck` | passed |
| `pnpm --dir apps/lms api:check` | passed, declarations match local specification |
| `pnpm --dir apps/lms exec tsc --noEmit -p .tmp/tsconfig.e2e-check.json --pretty false` | passed; existing ignored strict config includes all E2E files |
| `git diff --check` | passed |

```sh
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-ui.unit.test.js .tmp/tests-dist/tests/lms-enrolment-association.unit.test.js .tmp/tests-dist/tests/lms-enrolment-membership.unit.test.js .tmp/tests-dist/tests/lms-enrolment-password-setup.unit.test.js .tmp/tests-dist/tests/lms-admin-extensions.integration.test.js
```

The `lms-admin-extensions.integration` file uses only registration/feature doubles; its passing result is not mounted HTTP evidence. The new inverse unit initially failed because its stored-row double omitted `predecessor`; fixed the fixture. Removing an unused helper also removed a still-used `Core` type import; restored it before final test compilation. Final selections above pass.

No socket-dependent test ran. Backend/admin production build, mounted HTTP/integration tests, browser tests and PostgreSQL acceptance remain host-pending. No full suite ran. Shared `index.ts` and entity-manager guard changes reach backend boot and CSRM writes, so the CSRM matrix and Phase 8 `performance.spec.ts` are required on the host. CSRM frontend components and risk-table measured read/projection paths are unchanged; no CSRM feature Vitest or `risk-table-performance.spec.ts` selection is reached. The shared guard gets explicit unregistered-plugin unit coverage; real `plugin::upload.file` matrix acceptance remains pending.


Additional reached pure bootstrap check:

```sh
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/ai-run-boot.unit.test.js
```

Result: **1 passed, 2 failed**, reproducing the carried CSRM-owned configuration-settings bootstrap fixture issue from `.continue-here.md`: `TypeError: strapi.db.query is not a function` in `loadConfigurationStore`, before the sweep assertions. No socket is involved. No attempt was made to fix that unrelated fixture or label it a passing gate. Requested static checks above all pass; this additional existing failure remains separate debt.

### Task 3 exact pending host commands

Run from the repository root, with backend source edits and other backend compilers/boots stopped. No dependency installation. First rebuild source/admin and regenerate the observed mounted inventory (do not hand-edit the JSON):

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend build
IDAMBOX_SEED_LMS=false SERVED_OPERATIONS_WRITE=1 pnpm --dir apps/backend served-operations:write
node scripts/lms/check-phase4-contract.mjs --contract
node --test scripts/lms/check-phase4-contract.test.mjs scripts/lms/phase21-register.test.mjs
```

Run the reached compiled backend selection serially, with the LMS seed flag unset (these fixtures need development references):

```sh
env -u IDAMBOX_SEED_LMS pnpm --dir apps/backend exec node --test --test-reporter=tap --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-ui.unit.test.js .tmp/tests-dist/tests/lms-admin-extensions.integration.test.js .tmp/tests-dist/tests/lms-enrolment-association.unit.test.js .tmp/tests-dist/tests/lms-enrolment-membership.unit.test.js .tmp/tests-dist/tests/lms-enrolment-password-setup.unit.test.js .tmp/tests-dist/tests/lms-endpoints-enrolment.integration.test.js .tmp/tests-dist/tests/lms-admin-lifecycle.integration.test.js .tmp/tests-dist/tests/lms-admin-model.integration.test.js .tmp/tests-dist/tests/iam-ownership.integration.test.js .tmp/tests-dist/tests/authorization-matrix.integration.test.js .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js .tmp/tests-dist/tests/served-operations.integration.test.js .tmp/tests-dist/tests/lms-endpoints-contract.integration.test.js .tmp/tests-dist/tests/lms-endpoints-approval.integration.test.js .tmp/tests-dist/tests/lms-family-enrolment.integration.test.js .tmp/tests-dist/tests/lms-admin-upgrade.integration.test.js .tmp/tests-dist/tests/lms-authoring-routes.integration.test.js .tmp/tests-dist/tests/lms-transport-identity.unit.test.js .tmp/tests-dist/tests/lms-admin-contact.integration.test.js
```

This includes the required listed tests, content-manager/superuser refusal, the LMS matrix, historical service/replay and upgrade proofs, retained MODULE/import/math HTTP smoke and LMS-disabled authoring refusal. Any PostgreSQL skip is missing PostgreSQL evidence. For required dual-dialect guard/trusted-service/history evidence, the operator exports throwaway `IAM_PG_GATE_USER` and `IAM_PG_GATE_PASSWORD`; use only the named disposable database:

```sh
export IAM_PG_GATE_DB=iam_pg_gate LMS_PG_GATE_DISPOSABLE_DATABASE=iam_pg_gate
docker compose -f docker/docker-compose.yaml --profile iam-pg-gate up -d iam_pg_gate
env -u IDAMBOX_SEED_LMS LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-reporter=tap --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-model.integration.test.js .tmp/tests-dist/tests/lms-admin-lifecycle.integration.test.js .tmp/tests-dist/tests/lms-admin-upgrade.integration.test.js .tmp/tests-dist/tests/lms-endpoints-approval.integration.test.js .tmp/tests-dist/tests/lms-family-enrolment.integration.test.js .tmp/tests-dist/tests/lms-admin-contact.integration.test.js
docker compose -f docker/docker-compose.yaml --profile iam-pg-gate rm -sf iam_pg_gate
```

After compilation and admin rebuild, rerun the real portal jobs in both themes with the journey stand-in unset; their inventory gates cover 320/375/768/1440, axe, overflow and targets. The lifecycle spec now includes retired direct-URL refusal alongside the retained portal job:

```sh
env -u LMS_E2E_JOURNEY_FIXTURE LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=edbright pnpm --dir apps/lms exec playwright test e2e/admin-enrolment-lifecycle.spec.ts e2e/admin-enrolment-decisions.spec.ts --workers=1
env -u LMS_E2E_JOURNEY_FIXTURE LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms exec playwright test e2e/admin-enrolment-lifecycle.spec.ts e2e/admin-enrolment-decisions.spec.ts --workers=1
pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts --project=desktop --workers=1
```

Retained admin UI smoke after `build`: verify MODULE editor/import and both math fields, platform administration and existing non-retired menus, and absence of the approval/password side panel on pending/approved enrolments. Test with LMS enabled and disabled; content authoring must remain LMS-gated. The automated `lms-authoring-routes.integration` command above owns the repeatable HTTP MODULE/import/math payload smoke. Actual inbox delivery and real-world phone/in-person conversation remain operator UAT under the existing brief, with no real provider calls authorized here. Placement web acceptance remains 21-16.

### Task 3 host verification (orchestrator)

Review corrections. Source: the inverse-relation guard Task 3 added to the shared entity manager now computes each model's inverse enrolment fields once (cached per model), since every relation write passes through it, CSRM's included. Tests (no product behaviour change): test requests in `lms-endpoint-runtime.ts` use the host `fetch` captured at module load, because an earlier test in the same process could leave the network-blocking `fetch` installed (`LMS_TEST_NETWORK_FORBIDDEN`); the unmanaged-write refusal test accepts whichever layered guard (decision, lifecycle, association, bulk write) refuses first as a domain error, and still compares the stored row unchanged; the retained password-service test no longer flips LMS enablement at runtime (the app-gated route policy owns that refusal); the retained MODULE authoring test creates its own module, since that boot seeds none.

- Rebuild: grading build, maintenance-switch refusal, backend source and tests `tsc`, `pnpm --dir apps/backend build` (admin included). Served inventory regenerated on the host: only `generatedAt` changes, since the retired routes were Strapi-admin routes outside the served list. `check-phase4-contract.mjs --contract` verified; `check-phase4-contract.test.mjs` + `phase21-register.test.mjs` 145/145.
- SQLite selection, serial, TAP, `IDAMBOX_SEED_LMS` unset: CSRM `authorization-matrix` 289/289; `lms-authorization-matrix` 1264/1264; `lms-admin-ui.unit` 3/3; `lms-admin-extensions` 3/3; `lms-enrolment-association.unit` 1/1; `lms-enrolment-membership.unit` 5/5; `lms-enrolment-password-setup.unit` 2/2; `lms-endpoints-enrolment` 32/32 (after the fetch fix); `lms-admin-lifecycle` 10 passed, 1 PostgreSQL skip; `lms-admin-model` 5 + 1 skip; `iam-ownership` 11/11; `lms-endpoints-contract` 96/96; `lms-endpoints-approval` 25 passed, 4 PostgreSQL skips; `lms-family-enrolment` 7/7; `lms-admin-upgrade` 2 + 1 skip; `lms-authoring-routes` 11/11 (retained MODULE, reviewed import and math text, LMS-disabled authoring refusal); `lms-transport-identity.unit` 9/9; `lms-admin-contact` 18 + 1 skip. `served-operations` 15/15 with `IDAMBOX_SEED_LMS=false` (its test 7 fails only when the local `.env` seeds LMS: known, environmental).
- PostgreSQL gate (disposable `iam_pg_gate`, throwaway credentials, `LMS_PG_GATE_REQUIRED=true`, container removed afterwards): admin model 6/6, admin lifecycle 20/20, upgrade 3/3, approval 50/50, family enrolment 7/7, contact 35/35, no skips.
- Real-backend Playwright after the rebuild (lifecycle spec with the retired direct-URL refusals, plus the decisions spec; desktop and mobile; four-width `inventoryGate`): edbright 8/8, bproton 8/8.
- CSRM `e2e/performance.spec.ts` (desktop): 25/25 within the Phase 8 budget, since the guard sits on the shared relation-write path.

Not run: a hand-driven Strapi admin browser smoke of the MODULE editor and math fields (the HTTP authoring test owns the repeatable payload proof, and the admin build succeeded); CSRM unit and E2E (no CSRM code or contract changed). Pre-existing and unchanged: `ai-run-boot.unit` 2 failures in CSRM's configuration-settings bootstrap. No suite ran in full.

### Next

21-08 is complete. Next: plan 21-09 via `/gsd-execute-phase 21 --ws lms`.
