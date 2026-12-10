---
phase: 22-admin-role-and-configurable-lists
plan: 11
subsystem: backend
status: complete
tags: [strapi, change-log, role-assignment, document-middleware, admin-panel, reference-data, seed, static-guard, node-test]

requires:
  - phase: 22-02
    provides: "diffRoleAssignments, AssignmentState (role-assignments.ts); the change log vocabularies (change-entry.ts)"
  - phase: 22-04
    provides: "ADMIN_PERSONA (Avery Quinn) seeded through seedClaimedFixturePersona(…, roles) inside seedAssessmentNavigationLifecycle; admin-persona-seed.integration.test.ts"
  - phase: 22-05
    provides: "writeConfigurationChanges, the change log's one writer (refuses outside a transaction), actorLabel"
  - phase: 22-08
    provides: "referenceChangeEntries, the one reference entry builder; the administration detail read's populate"
  - phase: 22-10
    provides: "seedRequestLists in the bootstrap seed block (writes no change row)"
provides:
  - "registerRoleChangeRecording: the always-on, innermost document middleware recording every change to who holds a CSRM role (D-08)"
  - "change-source.ts: runWithChangeSource, currentChangeSource, adminPanelOperator"
  - "registerReferenceChangeRecording, REFERENCE_RECORDING_UIDS: the admin-panel recorder for the four reference types (P22-E1 item 7)"
  - "ADMINISTRATION_DETAIL_POPULATE exported from administration-repository.ts"
  - "role-change-recording-guard.unit.test.ts: the C-W3 static check (no query-layer, knex or raw SQL write to users or roles in apps/backend/src)"
affects: [22-12, 22-20, 22-25, iam, lms]

actuals:
  tokens: 16800
  tasks: 3
  commits: 7

tech-stack:
  added: []
  patterns:
    - "Document middleware that diffs the database through strapi.db.query before and after next(), inside a joined strapi.db.transaction, and writes through the one change-log writer"
    - "A process-wide AsyncLocalStorage under Symbol.for, so the served build and a test's direct import share one seed scope"

key-files:
  created:
    - apps/backend/src/csrm/configuration/change-source.ts
    - apps/backend/src/csrm/configuration/register-role-change-recording.ts
    - apps/backend/src/csrm/configuration/register-reference-change-recording.ts
    - apps/backend/tests/role-change-recording.integration.test.ts
    - apps/backend/tests/role-change-recording-guard.unit.test.ts
    - apps/backend/tests/reference-change-recording.integration.test.ts
  modified:
    - apps/backend/src/index.ts
    - apps/backend/src/api/csrm-administration/services/administration-repository.ts
    - apps/backend/tests/admin-persona-seed.integration.test.ts
    - apps/backend/tests/keycloak-provisioning.unit.test.ts
    - apps/backend/tests/lms-role-migration.integration.test.ts

key-decisions:
  - "A user create records the roles the user was created with and not the new account's status (the Admin persona's row has no accountStatus field)"
  - "The subject label is the trimmed first and last name, else the display name, else the username, else the email"
  - "The seed scope lives in a process-wide AsyncLocalStorage (Symbol.for), as grant-cache.ts holds its cache"
  - "The panel recorder reads records with 22-08's detail populate, exported rather than copied"

requirements-completed: [ADMIN-08]

duration: about 1 h 50 min
completed: 2026-12-06
---

# Phase 22 Plan 11: Role-change and admin-panel reference recording Summary

**Every change to who holds a CSRM role is now recorded where the identity records are written. The four reference types edited in the Strapi admin panel are recorded the same way, with the operator, and nothing is recorded twice.**

- `registerRoleChangeRecording` is an always-on document middleware, registered last in `register()` so it is the innermost.
  - It diffs users through `strapi.db.query` before and after each user or role write, in the write's own transaction.
  - It writes one `role-assignment` row per affected user through `writeConfigurationChanges`.
  - It counts CSRM roles only (ruling 19).
  - The origin is `identity-platform` with the admin-panel operator, otherwise `system` with source `seed` or `unattributed`.
- `registerReferenceChangeRecording` acts only on admin-panel sessions. It builds each entry with 22-08's `referenceChangeEntries` and writes it with origin `identity-platform`.

## Performance

- **Duration:** about 1 hour 50 minutes, most of it the background verifies (Task 1 twice, Task 2 twice, Task 3 once; each run takes about 15 to 30 minutes)
- **Completed:** 2026-12-06
- **Tasks:** 3 of 3
- **Files:** 11 changed (6 created)

## Accomplishments

- **Role changes (D-08; ADMIN-08).**
  - Covered paths: both sides of the relation (a user's `roles` and a role's `idamboxUsers`), user create, update and delete, role create, update, delete and clone, and a role's move to another Application.
  - Writes that pass through untouched: a rename, `birthright`, the seed's description reconciliation and the `grantsGeneration` backfill.
  - The database is diffed, never the relation payload. So a full-form no-op writes nothing, and a rolled-back write leaves no row.
  - Each row records:
    - area `role-assignment`;
    - subject `user`, with the documentId and the display name;
    - action `roles-changed`, or `deleted` for a user delete (roles to `[]`, status to `deleted`);
    - the fields `roles` (sorted CSRM role names) and `accountStatus`.
- **Scope (ruling 19; P22-E1 item 3).**
  - Only roles whose Application slug is `APPLICATION_SLUGS.CSRM` count.
  - lms's Parent role (the call `assignParentRole` makes) writes nothing, for a CSRM role holder or anyone else.
  - Deleting an lms-only user writes nothing.
- **Source scope.**
  - `index.ts` runs the whole seed block, `seedCoreData` through `seedDevelopmentApiToken`, inside `runWithChangeSource("seed", …)`. Every call and its order are kept.
  - The Admin persona's seed writes exactly one row: origin `system`, source `seed`, `roles` `[]` → `["Admin"]`, and no `accountStatus` field. A reseed writes none.
  - Riley's and Morgan's seeds write none. A seed rerun that changes nothing, together with 22-10's list seed in the same scope, writes none.
- **Admin-panel reference recording (P22-E1 item 7; SC3).**
  - An admin-panel session's write to a Risk Type, Control, Information System or Information Asset writes one row per entry, in the write's transaction. Covered: create, update, retire (an `isActive` change), delete and clone.
  - The Admin's `PATCH` of a control and of a Risk Type writes exactly one row each, with origin `csrm`. The panel recorder never acts on a CSRM request.
  - A script's Document Service write is not recorded.
- **Static check (C-W3; T-22-28).** `role-change-recording-guard.unit.test.ts` reads every `.ts` file under `src` and resolves the uid constants (own, imported and cast). It finds no query-layer, knex or raw SQL write to users, roles or their link table. Its fixtures prove it fails on each kind of write.

## Task Commits

1. **Task 1 (tracer): a panel grant recorded with its operator**: `3a2da9ab5` (test, RED), `a7aa7d362` (feat, GREEN), `45e590f1e` (fix: keycloak-provisioning.unit counts the new middleware)
2. **Task 2: no-op, deletes, rollback, origins, the guard and the Admin persona's row**: `ba5404681` (test), `46a402bc3` (fix: lms-role-migration expects 22-04's Admin Role)
3. **Task 3: admin-panel reference recording**: `f5a677802` (test, RED), `01028ec6d` (feat, GREEN)

RED results:
- **Task 1:** 3 of 4 failed (the grant, the user side, the status change). The lms negative case passed, as a negative case does.
- **Task 2:** all 19 passed in RED (see deviation 1). A mutation run (scratch `t2-mutant.log`) removed the seed source, and the persona and origin tests failed (2 of 17).
- **Task 3:** 5 of 6 failed. The API-write test passed, because the operation already records once.

## Verification

| Verify | Exit | Targeted Strapi run | Form 6b guards | Form 17 |
| --- | --- | --- | --- | --- |
| Task 1 | `EXIT=0` (second run) | 56 tests: 56 passed, 0 failed | 2,065 tests: 2,053 passed, 0 failed, 12 skipped | not in this verify |
| Task 2 | `EXIT=0` (second run) | 194 tests: 190 passed, 0 failed, 4 skipped | 2,067 tests: 2,055 passed, 0 failed, 12 skipped | `lms-fixed-inputs`, `e2e-helpers` passed |
| Task 3 | `EXIT=0` | 118 tests: 118 passed, 0 failed | 2,067 tests: 2,055 passed, 0 failed, 12 skipped | `lms-fixed-inputs`, `e2e-helpers` passed |

- **First runs.**
  - Task 1's first run (`verify-t1.attempt1.log`) failed one test: `keycloak-provisioning.unit` expected three always-on middlewares. Fixed in `45e590f1e`.
  - Task 2's first run (`verify-t2.attempt1.log`) failed one test: `lms-role-migration`'s upgrade boot did not expect csrm's Admin Role, which 22-04 added. Fixed in `46a402bc3`.
- **Logs.** In the scratchpad's `worker22/exec11/`: `verify-t1.log`, `verify-t2.log` and `verify-t3.log`.
- **Not run here.** No Playwright run and no route measurement (the plan runs neither). No route is added, so lms's counts and the human-only literal do not move.
- **Environment.** Ports 1337 and 3000 were free before every Strapi run.

## Deviations from Plan

1. **[Plan order] Task 2's GREEN had nothing left to build.**
   - Task 1's action names "Diff" and "Source scope" in full: the delete paths, the user-delete `deleted` row and `runWithChangeSource`. Task 1's GREEN built them.
   - So Task 2's tests passed when first run, and Task 2 has no `feat` commit.
   - The mutation run shows the tests fail without the seed source.
   - The delete mutations were equivalent: reading a deleted record after the write already yields nothing.
2. **[Rule 3] `tests/keycloak-provisioning.unit.test.ts`** (not in Task 1's files). Its disabled-provisioning case counts `register()`'s always-on document middlewares. The count went 3 → 4 (`45e590f1e`) and then 4 → 5 (`01028ec6d`), with the comment naming both recorders. The refused-start case still expects 3, because `register()` throws before either recorder.
3. **[Rule 3] `tests/lms-role-migration.integration.test.ts`** (lms's test; not in the plan).
   - Its release-upgrade boot failed: 22-04's catalogue seed adds csrm's Admin Role, not this plan. Task 2's verify runs that test, so the failure blocked the verify.
   - The owner map now names `Admin` (csrm, not birthright).
   - The previous-release grant comparison now reads only the Roles the previous release held.
   - 22-04's shared platform notice to lms already names the Admin role. lms may want to know that this test changed.
4. **[Rule 2] `administration-repository.ts` exports its detail populate** as `ADMINISTRATION_DETAIL_POPULATE` (renamed from the module-local `POPULATE`), so the panel recorder reads with 22-08's populate instead of a copy. The repository's behaviour is unchanged.
5. **Task 3's test expectation corrected inside the GREEN commit.** The Information System delete row also carries `internetFacing` and `externalAccessRequired` (`false` → `null`). The one builder writes these for the Admin's delete too, so the test was missing fields; the code was right.
6. **`adminPanelOperator` arrived in Task 1, not Task 3.** The role recorder read the session through it from the start. Task 3 added only the reference recorder and its registration.
7. **The persona test's header comment** still says "No change-log recorder exists yet", because the acceptance limits the file's change to the replaced assertion. The replaced block's own comment states the new rule.
8. **R-08-48** already carries its narrowed remainder in `docs/security/phase-08-residual-risks.md` (22-01's P22-E1 revision): an IdamBox User's other fields edited in the panel, and a reference write through neither CSRM's operations nor an admin-panel session (a script, a seed, a direct Document Service call). Task 3's script-write test pins it. This plan changes no record.

## Executor decisions pending the pilot's confirmation

1. **A new account's status is not recorded.** A user create records the CSRM roles the user was created with (`[]` → roles), not `accountStatus` `none` → `active`. This is the plan's Admin persona assertion: no `accountStatus` field. 22-02's pure diff keeps its `none` reading for a caller that passes no before-state, but the recorder never does.
2. **The subject label** is the trimmed first and last name, else `displayName`, else the username, else the email. The plan's chain plus `displayName`, which is required on IdamBox Users. It is bounded to 255 characters.
3. **The operator's name** is the trimmed `firstname lastname`, else the username, else the email. A session user with no usable id or name is treated as no panel session (origin `system`).
4. **The seed scope is process-wide** (an `AsyncLocalStorage` under `Symbol.for("idambox.csrm.changeSource")`), so a test that imports a seed directly shares the served build's scope. This is grant-cache.ts's precedent.
5. **A role write reads holders, not the payload.** Holders are read before and after the write. A user who did not hold the role before is read as holding everything else they hold now (only that role's membership changed). For a clone, the source role and the new role are both targets.
6. **The reference recorder also records `clone`** as a `created` row for the new record, and a delete as `deleted`. It reads with `select` set to the detail read's projected fields.
7. **SCIM, provisioning and the boot migrations** record `system` / `unattributed` (the plan's two recorded planning decisions, unchanged). No `scim` source is added.

## Known Stubs

None.

## Threat Flags

None. No route, endpoint or schema is added. Both recorders write only through the one change-log writer, inside the write's transaction.

## Next Phase Readiness

- 22-12 (role holders) can read `since` from the `role-assignment` rows. Recording starts at deployment; earlier assignments read "since before".
- Seeds and the harness's identities now write `role-assignment` rows. A test that counts all change rows must count the rows a write adds, or filter by subject (Pitfall 7).
- The full Strapi suite (22-25) runs `keycloak-provisioning.unit` with five always-on middlewares.

## Self-Check: PASSED

- All six created files exist.
- Commits `3a2da9ab5`, `a7aa7d362`, `45e590f1e`, `ba5404681`, `46a402bc3`, `f5a677802` and `01028ec6d` are in `git log`.
- `verify-t1.log`, `verify-t2.log` and `verify-t3.log` end `EXIT=0`.
