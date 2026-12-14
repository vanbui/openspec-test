---
phase: 21-admin-web-portal-and-enrolment-lifecycle
plan: "05"
workstream: lms
status: complete
completed_tasks: [1, 2, 3]
local_tasks: [1, 2, 3]
host_verification: complete
updated: 2026-12-07
---

# 21-05 execution record

Scope: plan 21-05 only, beginning at Task 1. No commits. Plans 21-01 through 21-04 remain complete; 21-06 is not started. The session explicitly defers all live Strapi/HTTP/integration, served-inventory regeneration and PostgreSQL work to the host. Each task's local implementation/checks are recorded before moving on; host-pending evidence is never acceptance or a pass. No network or socket-binding command has been attempted.

Shared-backend reconciliation: clean starting checkout; `git log HEAD..main -- apps/backend` returned no missing changes. No merge, branch change, dependency or contract/schema change. Existing approved operations §§1–13 remain authoritative.

## Task 1 — local implementation checked; host acceptance pending

Implemented explicit `placeAdminEnrolment` through `runAdminRequest`, existing self/actor/row locks, version and digest replay, matching campus/subject-level/period and unexpired class/period, duplicate open class/learner/period refusal, incomplete trial/placement refusal, server lifecycle time, preserved waitlistedAt and atomic placement event/contact. Approval's class link now uses the same trusted membership writer after persisting its lifecycle row in the shared transaction.

New `src/lms/enrolment/membership.ts` supplies the ENROLLED-row membership-required predicate and transaction-bound membership authority. `src/lms/register.ts` installs database and relation-manager guards (including declared inverses), protecting nested connect/disconnect/set, bulk writes and deletion of historical links. There is no inverse on IdamBox User in the current schema; inverse enforcement is additionally exercised with metadata in the pure tests. Only explicit seed scopes and the guarded lifecycle writer grant authority. Existing development/UAT seeds and affected membership fixture writes now explicitly enter trusted seed scopes, loaded from the running dist instance. Negative membership assertions in the new lifecycle tests remain untrusted. The numerous fixture-only changes preserve their existing scenario intent; they do not widen request authority.

Adapted enrolment controller/routes/action projection; staged operation register and matrix include only the implemented placement delta (11 administrative operations implemented, 38 pending). The runtime inventory remains untouched at its last host-verified 10/39. No served HTTP proof is claimed.

Tests added: `lms-enrolment-membership.unit.test.ts` (single/bulk/inverse/nested guard, host/transaction scope and expiry, empty-class metadata handling, retained-membership predicate). Extended `lms-admin-lifecycle.integration.test.ts` with both self-identity comparisons for both administrators, successful other-person actions, same-id replay/digest conflict, different-administrator placement race, one relation/event, preserved waitlist evidence, wrong references/state/expired class, backlog limit and append rollback. Matrix fixtures prepare a matching waitlist/class before the real HTTP request. Existing concurrency fixtures use explicit membership authority.

Local evidence:

| Command | Result |
|---|---|
| `pnpm --dir apps/backend grading:build` | passed |
| `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` | passed |
| `pnpm --dir apps/backend exec tsc --pretty false` | passed |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | passed after correcting test types |
| `IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-enrolment-membership.unit.test.js .tmp/tests-dist/tests/lms-uat2-term.unit.test.js` | 7 passed, 0 failed, 0 skipped |
| `node --test scripts/lms/phase21-register.test.mjs scripts/lms/check-phase4-contract.test.mjs` | 143 passed, 1 failed: strict inventory proof still has placement pending; requires host regeneration. Both register tests passed. This is missing host evidence, not a complete contract pass. |
| `node scripts/lms/check-phase4-contract.mjs --register` | register loaded, inventory NOT verified; 11 implemented / 38 pending |
| `pnpm --dir apps/csrm typecheck` | passed |
| `pnpm --dir apps/lms api:generate`, `api:check`, `typecheck` | passed, no generated declaration diff |
| `git diff --check` | passed |

The reached UAT seed unit test initially failed because its pre-existing double lacked the applicant capability's transaction/consumption seam. Updated only the double to model that existing seam; the final run passes. No production guard was relaxed.

Task 1 host continuation (all unrun here): compiled `lms-admin-lifecycle.integration.test.js`, `lms-endpoints-concurrency.integration.test.js`, `lms-timetable-model.integration.test.js`, `lms-domain-class.integration.test.js`, `lms-domain-development-people.integration.test.js`, `lms-uat-fixtures.integration.test.js`, the affected fixture-based membership/academic/content/practice/progress/writing/attempt/timetable tests, both authorization matrices and served-operations. Run SQLite and disposable PostgreSQL genuinely concurrent/rollback scenarios. These missing runs mean Task 1 acceptance remains pending.

Checkpoint after Task 1: next local task was Task 2, supervised trial booking/outcome and administrative session read, only after saving this record. Host acceptance of Task 1 is separately pending under the session's explicit host deferral.

## Task 2 — local implementation checked; host acceptance pending

Implemented `src/lms/enrolment/trials.ts`: explicit approved WAITLIST → TRIAL booking, class-before-session locks and reread after waits, future SCHEDULED session with matching campus/subject-level/period, duplicate booking prevention, ATTENDED/NO_SHOW only after session end, CANCELLED before/after end, return to WAITLIST with retained session/outcome evidence. Replay, self checks, contact capacity and audit/contact writes share the existing lifecycle transaction. No membership, attendance, work, identity or Role write occurs. Completed/cancelled trial associations remain historical evidence when staff move the referenced session; the lifecycle association validator retains the session without forcing old references to match a new location.

Implemented dedicated Admin `GET /sessions` route/controller/read, exact existing admin-timetable descriptor and Function, required centre from/to Days with the existing 42-day range bound, optional class/campus filters and the approved `{ data: { sessions } }` envelope using Phase 19's safe Session DTO. Student/Tutor descriptors and projections are unchanged. No timetable mutation/roll route is added. Matrix rows/fixtures cover both trial actions and the Admin read; only implementation metadata advances (14 implemented / 35 pending), never the runtime inventory.

Added shared `tests/helpers/lms-admin-lifecycle-fixture.ts`, pure `lms-admin-trial.unit` and `lms-admin-sessions.unit` tests, and dual-dialect `lms-admin-trial.integration` scenarios: each outcome, self by both stored identities for both administrators and successful other-person actions, identical/different-id booking races, session cancellation/move races, stale/version behavior, no Student membership scope/attendance, backlog, and booking/outcome append rollback. Added HTTP timetable checks for both campuses, filters, malformed/bounded range, missing id, exact grant removal, both Admin actors and ordinary/cross-app/source/app-off refusals.

Local checks after the Task 2 edits:

- Source and full backend test TypeScript compiles passed. Test compilation initially caught unsupported `replaceAll`; tests now use the supported regular expression replacement.
- `IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-trial.unit.test.js .tmp/tests-dist/tests/lms-admin-sessions.unit.test.js .tmp/tests-dist/tests/lms-enrolment-membership.unit.test.js`: **7 passed, 0 failed, 0 skipped**.
- `node scripts/lms/check-phase4-contract.mjs --register`: register loaded, inventory NOT verified; **14 implemented / 35 pending**.
- `node --test scripts/lms/phase21-register.test.mjs`: **2 passed**.
- Task 1 CSRM/LMS typechecks and LMS API checks remain applicable: no web, shared schema or contract edit since those checks.

Host-pending: `lms-admin-trial.integration`, `lms-timetable-endpoints.integration`, `lms-record-scope.integration`, both authorization matrices, served-operations and disposable PostgreSQL races/rollback. The integration assertions are compiled, unexecuted evidence. The Admin sessions read is not HTTP-accepted or present in the regenerated served inventory yet. Re-run the historical trial-association checks in `lms-admin-upgrade.integration` and `lms-domain-class.integration` as part of the reached model selection.

Checkpoint after Task 2: next local task was Task 3, withdrawal and row-bound placement capability/membership cleanup. Tasks 1 and 2 still require the host evidence above.

## Task 3 — local implementation checked; host acceptance pending

Implemented explicit withdrawal of approved WAITLIST/TRIAL/PLACEMENT/ENROLLED rows with reason, version/replay, stored self/actor checks and contact capacity. Under the existing transaction it sets WITHDRAWN/closedAt, cancels an outstanding supervised booking while retaining its session, revokes exactly the associated unfinished placement capability, disconnects only membership that no other approved ENROLLED row needs, and appends the withdrawal/contact evidence. Historical class references, user status, every Role, attendance, work, attempts/results and previous events remain intact.

`src/lms/enrolment/placement-cleanup.ts` calls the real `revokeEnrolmentPlacement` token-service implementation. It validates the current enrolment-to-assignment link, learner, PLACEMENT purpose and ENTRANCE/ONLINE test under the same assignment lock as redemption. Only its live tokens expire; submitted attempts cause no capability mutation. MODULE and unrelated ENTRANCE capabilities are not searched or revoked. The narrow `assignment-withdraw` capability writes revokedAt without putting an IdamBox id into legacy Strapi-admin revokedBy. The event owns the IdamBox actor evidence. Existing token readers/issuers keep their previous population; only cleanup requests the enrolment association. **21-15 must integrate this tested helper; no placement portal or legacy retirement is claimed.**

Added pure `lms-placement-cleanup.unit` tests that execute the real helper, token service and capability-consumption path with a transactional database double, including association refusals, unrelated-token preservation and submitted-work preservation. Extended membership unit tests execute the real withdrawal disconnect helper and prove that a second ENROLLED row prevents removal. Added dual-dialect `lms-admin-withdrawal.integration` cases for waitlist/trial/enrolled/placement cleanup, replay/digest/stale/backlog, retained second membership, history/user/Role preservation, linked synthetic assignments, submitted and unrelated/MODULE preservation, append rollback, both self comparisons for both administrators, and genuinely parallel different-administrator withdraw/place and token-redemption races. The self-service fixtures assert the actual stored Role composition (Administrator Two has Administrator, Tutor and Parent). Added a real HTTP exam-redemption case proving withdrawal closes the linked capability and leaves an unrelated link usable; the legacy CRLF test file is normalized to LF. Matrix rows/fixtures include withdrawal only. Register metadata ends at **15 implemented / 34 pending**; runtime inventory remains unchanged at its last host-verified 10/39.

Final review also added the ordinary class/work/roster refusal case to `lms-record-scope.integration`, explicit booking digest and different-administrator race assertions, and a pure historical-trial-association check. Those integration assertions are compiled only. The reached content-model unit double now retains and dispatches every matching lifecycle subscriber instead of retaining only the last subscription. The membership unit double retains its declared inverse when it also serves the actor read. Final checks pass after those double corrections; no production authority guard was relaxed.

Final local evidence:

- Source and full backend test TypeScript compiles passed after all source edits. The last subsequent edits affect only test fixtures; their full test compile is recorded at close-out below.
- Targeted backend unit command below: **43 passed, 0 failed, 0 skipped**. These are pure/double-based checks; no live Strapi was started.
- Targeted contract mutation/register checks: **143 selected tests passed**. The one strict host-inventory-dependent case is explicitly excluded; it remains failed/pending until inventory regeneration, as recorded in Task 1. The runner omits that excluded case from its totals; it is not counted as a pass.
- Final `--register`: operation register loaded, served inventory NOT verified, **15 implemented / 34 pending**.
- CSRM typecheck, LMS generated API check/typecheck, grading build and maintenance-switch check from Task 1 remain applicable (no web, contract, grading or configuration change afterwards). Final maintenance-switch and whitespace checks are recorded at close-out.

```sh
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-placement-cleanup.unit.test.js .tmp/tests-dist/tests/lms-exam-token.unit.test.js .tmp/tests-dist/tests/lms-enrolment-membership.unit.test.js .tmp/tests-dist/tests/lms-admin-trial.unit.test.js .tmp/tests-dist/tests/lms-admin-sessions.unit.test.js .tmp/tests-dist/tests/lms-uat2-term.unit.test.js .tmp/tests-dist/tests/lms-domain-content.unit.test.js .tmp/tests-dist/tests/lms-domain-writing.unit.test.js .tmp/tests-dist/tests/lms-domain-online-test.unit.test.js
node --test --test-reporter=tap --test-skip-pattern='Phase 21: closed approved register stages 49 rows and complete parity refuses pending work' scripts/lms/check-phase4-contract.test.mjs scripts/lms/phase21-register.test.mjs
node scripts/lms/check-phase4-contract.mjs --register
```

No HTTP/integration, live-Strapi or PostgreSQL test ran here. No runtime inventory, contract, generated declaration, dependency/lockfile, UI or retired surface changed. No commit was made. **All three tasks are locally implemented; all three tasks and plan acceptance remain host-pending.** Phase/plan completion totals and requirements remain unchanged. **The sole next action is orchestrator review and the host verification below; do not start 21-06.**

## Host verification recipe and scope

Stop backend boots before editing or compiling. After edits finish, compile source/tests once; run selected compiled files serially, using `IDAMBOX_SEED_LMS=false`, `--test-concurrency=1 --test-timeout=600000 --test-reporter=tap`.

Regenerate inventory on the host, never manually:

```sh
IDAMBOX_SEED_LMS=false SERVED_OPERATIONS_WRITE=1 pnpm --dir apps/backend served-operations:write
node scripts/lms/check-phase4-contract.mjs --contract
node --test scripts/lms/check-phase4-contract.test.mjs scripts/lms/phase21-register.test.mjs
```

Do not run the final all-49 `--complete` gate. Other application's existing API checks belong to the host (including CSRM's regenerating API check; review any declaration diff).

PostgreSQL: use throwaway `IAM_PG_GATE_USER` / `IAM_PG_GATE_PASSWORD`, `IAM_PG_GATE_DB=iam_pg_gate`, `LMS_PG_GATE_DISPOSABLE_DATABASE=iam_pg_gate` and `LMS_PG_GATE_REQUIRED=true`. Start `docker compose -f docker/docker-compose.yaml --profile iam-pg-gate up -d iam_pg_gate`, run selected files serially, remove the disposable container afterwards. Never print credentials or use a normal database. No PostgreSQL run/skip is claimed here.

CSRM: the new entity-manager wrapper is shared infrastructure, though it protects only LMS membership fields. Conservatively rerun `apps/csrm/e2e/performance.spec.ts` on the host against the unchanged Phase 8 budget and the CSRM authorization matrix. No risk-table, page, transport, result projection or writer change is present; risk-table performance and unrelated CSRM E2E/unit suites are not selected. No browser layout/axe work is reached. No export production download probe is reached (21-22 owns it). Full backend and CSRM E2E suites remain milestone-close work.

## Exact host test selection

Run the named task gates plus the changed membership fixture/registration regressions below. This is a targeted selection, not the full backend suite. Integration/HTTP files are intentionally all host-pending. After the compiled SQLite selection, repeat the dual-dialect selections with the disposable PostgreSQL gate configured and required; inspect that each required PostgreSQL case actually runs, never count a skip.

```sh
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/authorization-matrix.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/contract-catalogue.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-contact.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-enrolments.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-lifecycle.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-trial.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-upgrade.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-withdrawal.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-domain-class.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-domain-development-people.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-endpoints-academic.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-endpoints-attempt-start.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-endpoints-attempt-submit.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-endpoints-concurrency.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-endpoints-content.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-endpoints-contract.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-endpoints-enrolment.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-endpoints-practice.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-endpoints-progress.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-endpoints-test-detail.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-endpoints-writing-student.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-exam-redemption.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-family-enrolment.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-membership.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-record-scope.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-timetable-admin.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-timetable-endpoints.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-timetable-model.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-tutor-queue-filters.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-tutor-workspace.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-uat-fixtures.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-writing-feedback-coordination.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-writing-queue.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/served-operations.integration.test.js
pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts
```

Regenerate served operations before the strict inventory/contract acceptance commands above. Run other applications' API checks through their owning workflows; review any generated diff. PostgreSQL concurrency/rollback is required for lifecycle, trial, withdrawal, timetable model, record scope, exam redemption and endpoint concurrency. Actual configured provider delivery/inbox and phone/in-person communication remain operator UAT; this plan makes no provider call or automatic-send claim.

## Explicit pending administrative operations

These remain implementation-pending in the staged register; the five implemented rows above separately await host inventory/HTTP acceptance:

- `lms/admin-reenrol-enrolment`
- `lms/admin-transfer-enrolment`
- `lms/admin-list-people`
- `lms/admin-get-person`
- `lms/admin-update-learner-profile`
- `lms/admin-get-family`
- `lms/admin-link-guardian`
- `lms/admin-revoke-guardian`
- `lms/admin-record-consent`
- `lms/admin-grant-tutor`
- `lms/admin-revoke-tutor`
- `lms/admin-get-class`
- `lms/admin-create-class`
- `lms/admin-update-class`
- `lms/admin-set-class-tutors`
- `lms/admin-get-roster`
- `lms/admin-generate-sessions`
- `lms/admin-cancel-session`
- `lms/admin-move-session`
- `lms/admin-book-make-up`
- `lms/admin-get-session-roll`
- `lms/admin-correct-session-roll`
- `lms/admin-list-placement-tests`
- `lms/admin-list-placement-assignments`
- `lms/admin-assign-placement`
- `lms/admin-send-exam-link`
- `lms/admin-revoke-placement`
- `lms/admin-complete-placement`
- `lms/admin-preview-import`
- `lms/admin-get-import-preview`
- `lms/admin-commit-import`
- `lms/admin-export-roster`
- `lms/admin-export-gradebook`
- `lms/admin-export-results`

## Close-out

Final full backend test compilation passed after the stored-role self-administration fixture refinements. The final source compile, 43-test pure/double-based regression run and 143 selected checker results above remain current; subsequent changes are integration fixtures and this handoff only. Final maintenance-switch refusal and `git diff --check` both passed. The approved specification, runtime served inventory, generated LMS declaration and dependency lockfile have no diff. No backend compiler, test process or runtime boot remains in flight. No commit was made.

Resume with orchestrator review and the listed host checks against this exact uncommitted change set. Do not start 21-06, mark any pending host result passed, or advance plan/phase/requirement totals before that evidence is recorded.

## Host verification and orchestrator review (2026-12-07)

The executor's record above stays as written; this section closes the host-pending items. All three tasks are accepted.

### Review fixes

1. **Shared write path (regression found on the host).** The membership guard wraps the entity manager's relation methods for every model, CSRM's included, and called `metadata.get(uid)`, which throws for a model the running instance does not register. The CSRM authorization matrix failed 285 of its cases with `Metadata for "plugin::upload.file" not found`. `registerClassMembershipGuard` now returns no fields for an unregistered model and caches the per-model field lookup, so a CSRM write costs one map lookup. The membership unit double gained `has()`.
2. **Refusal precedence.** The guard was subscribed before the generic bulk and dependants guards, so a bulk delete of a class with dependants answered `LMS_MEMBERSHIP_WRITE_FORBIDDEN` instead of the established `LMS_DEPENDANTS_EXIST` (`lms-domain-class`, 4 cases). It is now registered after the bulk guard; unmanaged single, relation-manager and nested membership writes are still refused with the membership code (`lms-admin-lifecycle` 193–196 green).
3. **Upgrade fixture.** `seedMemberships` required the membership module from the pre-21 snapshot build used by `lms-admin-upgrade`, which predates it. It now writes directly when the running build has no membership module (that build has no guard).
4. **Matrix order.** Three matrix rows (book trial, complete trial, list sessions) were pushed after the ledger sort; the sort now runs after every push.

### Inventory and contract

`IDAMBOX_SEED_LMS=false SERVED_OPERATIONS_WRITE=1 pnpm --dir apps/backend served-operations:write` regenerated `docs/references/served-operations.json`: LMS served 79 → 84, spec-only 39 → 34; exactly the five 21-05 operations moved (place, book trial, complete trial, withdraw, list sessions); nothing else was added or removed. `check-phase4-contract.mjs --contract`: contract verified. `node --test scripts/lms/check-phase4-contract.test.mjs scripts/lms/phase21-register.test.mjs`: 144/144. Register: 15 Admin operations served, 34 pending. `specification.json` unchanged; CSRM `api:check` (regenerate and diff) clean, LMS `api:check` clean; CSRM and LMS typecheck pass.

### SQLite (compiled, serial, `IDAMBOX_SEED_LMS=false`, TAP)

| File | Result |
|---|---|
| authorization-matrix (CSRM) | 289 pass, 0 fail |
| contract-catalogue | 61/61 |
| lms-authorization-matrix | 1234/1234 (after fix 4) |
| lms-endpoints-contract | 97/97 (after inventory regeneration) |
| served-operations | 15/15 (after inventory regeneration) |
| lms-admin-lifecycle / trial / withdrawal | 9 + 1 PG skip / 10 + 1 / 10 + 1 |
| lms-admin-upgrade | 2 + 1 PG skip (after fix 3) |
| lms-admin-contact, lms-admin-enrolments | 18 + 1 / 5 |
| lms-domain-class | 24 + 2 PG skips (after fix 2) |
| lms-domain-development-people | 15 + 3 |
| lms-endpoints academic / attempt-start / attempt-submit / concurrency / content / enrolment / practice / progress / test-detail / writing-student | 13 / 15 / 11 / 7 + 1 / 11 / 31 / 21 + 1 / 25 / 12 / 13 |
| lms-exam-redemption, lms-family-enrolment, lms-membership | 8 + 1 / 7 / 9 |
| lms-record-scope | 17 + 3 |
| lms-timetable admin / endpoints / model | 8 / 11 / 16 + 2 |
| lms-tutor-queue-filters, lms-tutor-workspace, lms-uat-fixtures | 6 / 8 / 4 |
| lms-writing-feedback-coordination, lms-writing-queue | 17 + 1 / 6 |

Skips are the PostgreSQL halves of dual-dialect files, run below. Reached unit files after the fixes: membership, content, writing, online test, placement cleanup and UAT2 seed 31/31; keycloak-provisioning green. `ai-run-boot.unit` fails 2 cases in CSRM's configuration-settings bootstrap (`strapi.db.query is not a function` in `csrm-configuration-setting/services/configuration-settings`), with no LMS frame in the stack: pre-existing from the merged CSRM work, not this plan.

### PostgreSQL gate (disposable `iam_pg_gate`, `LMS_PG_GATE_REQUIRED=true`, container removed after)

lifecycle 18/18, trial 20/20, withdrawal 20/20, upgrade 3/3, contact 35/35, timetable model 32/32, domain class 48/48, record scope 34/34, exam redemption 16/16, endpoint concurrency 14/14, development people 27/27, practice 22/22, writing feedback coordination 34/34. No skips.

### CSRM performance (Phase 8 budget unchanged)

`pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts`: 25/25 in 5.6 min, re-run because the membership guard wraps the shared entity manager. No budget breach:

| Route | Actor | JS bytes (budget) | TTFB ms (budget) | LCP ms (budget) |
|---|---|---|---|---|
| /app | Requestor | 239974 (300000) | 22 (500) | 760 (2500) |
| /app/requests | Requestor | 272444 (300000) | 17 (500) | 164 (2500) |
| /app/requests/{documentId} | Requestor | 283382 (300000) | 15 (500) | 760 (2500) |
| /app/questionnaires/{documentId} | Requestor | 378176 (500000) | 17 (500) | 740 (2500) |
| /app | Security Analyst | 239974 (300000) | 21 (500) | 468 (2500) |
| /app/review/assessments/{documentId} | Security Analyst | 414092 (460000) | 17 (500) | 444 (2500) |
| /app/review/assessments/{documentId}/risks | Security Analyst | 300302 (460000) | 25 (500) | 456 (2500) |
| /app/review/assessments/{documentId}/risks/import | Security Analyst | 259794 (300000) | 26 (500) | 476 (2500) |
| /app/assessments/{documentId} | Requestor | 284896 (300000) | 16 (500) | 756 (2500) |
| /app/assessments/{documentId}/history | Requestor | 241860 (300000) | 15 (500) | 440 (2500) |
| /app/assessments/{documentId}/history | Secondary Requestor | 241860 (300000) | 17 (500) | 744 (2500) |
| /app/risks | Security Analyst | 285946 (300000) | 24 (500) | 200 (2500) |
| /app/risks?display=heat-map | Security Analyst | 285946 (300000) | 25 (500) | 176 (2500) |
| /app/risks/{documentId} | Security Analyst | 274090 (300000) | 17 (500) | 740 (2500) |
| /app/reports | Security Analyst | 267226 (300000) | 20 (500) | 176 (2500) |
| /app/reports/risk-exposure | Security Analyst | 276209 (300000) | 20 (500) | 168 (2500) |
| /app/reports/cycle-times | Security Analyst | 276209 (300000) | 19 (500) | 160 (2500) |
| /app/reports/risk-trend | Security Analyst | 276209 (300000) | 17 (500) | 156 (2500) |
| /app/reports/ai-assistance | Security Analyst | 276209 (300000) | 20 (500) | 464 (2500) |
| /app/reports/{reportKey}/records | Security Analyst | 269126 (300000) | 22 (500) | 168 (2500) |
| /app/admin/controls | Security Analyst | 265683 (300000) | 16 (500) | 452 (2500) |
| /app/notifications | Requestor | 246976 (300000) | 14 (500) | 444 (2500) |
| /app/my-risks | Secondary Requestor | 278836 (300000) | 15 (500) | 160 (2500) |
| /app/my-risks/{documentId} | Secondary Requestor | 286170 (300000) | 12 (500) | 760 (2500) |

Not run in full: the backend suite, CSRM unit/E2E suites (only the performance spec and both matrices were reached), LMS web suites (no web change). Live provider delivery stays with operator UAT. 21-15 must consume `cleanupEnrolmentPlacement` when its placement assignment flow lands.
