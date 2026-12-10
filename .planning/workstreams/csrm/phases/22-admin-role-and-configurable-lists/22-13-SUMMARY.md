---
phase: 22-admin-role-and-configurable-lists
plan: 13
subsystem: backend
status: complete
tags: [strapi, saved-views, shared-views, governance, change-log, advisory-lock, authorization-matrix, contract, node-test]

requires:
  - phase: 18
    provides: "saved views (csrm-saved-view), withOwnerLock's PostgreSQL advisory lock and in-process queue, the four saved-view operations"
  - phase: 22-05
    provides: "writeConfigurationChanges (the change log's one writer) and readConfigurationChangeRows"
  - phase: 22-12
    provides: "ADMIN_ONLY_OPERATIONS' Phase 22 literals, the matrix's adminOnly rows and PHASE22_CONTRACT_DELTA up to 22-12"
provides:
  - "withOwnerLocks: every touched owner's lock in ascending documentId order (ruling 20); withOwnerLock delegates to it"
  - "shared-view-governance service, controller and router: GET /v1/shared_views, PATCH /v1/shared_views/{viewId}, POST .../unshare, .../restore_sharing, .../transfer"
  - "function.saved_views.governance_api (role.admin) with .api.01 to .api.05; spec paths and seven schemas; served inventory 221 non-SCIM"
  - "the owner's share, unshare and delete of a shared view recorded through the change log's writer inside the owner's lock"
  - "readSubjectsChangeInstants in change-log.ts (a shared view's sharedAt)"
affects: [22-14, 22-20, 22-21]

actuals:
  tokens: 44500
  tasks: 3
  commits: 8

tech-stack:
  added: []
  patterns:
    - "Multi-owner lock: sorted unique owners, queue slots taken synchronously, one transaction whose first statements are the advisory locks, then the view row's forUpdate"
    - "Exact Undo: undoOf must be this Admin's own row of the matching action and the subject's newest row"

key-files:
  created:
    - apps/backend/src/api/csrm-saved-view/services/shared-view-governance.ts
    - apps/backend/src/api/csrm-saved-view/controllers/shared-view-governance.ts
    - apps/backend/src/api/csrm-saved-view/routes/shared-view-governance.ts
    - apps/backend/tests/shared-view-governance.integration.test.ts
  modified:
    - apps/backend/src/api/csrm-saved-view/services/saved-views.ts
    - apps/backend/src/api/csrm-saved-view/operations.ts
    - apps/backend/src/api/csrm-configuration-change/services/change-log.ts
    - apps/backend/src/policies/csrm-authorization.ts
    - apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json
    - docs/references/idambox-csrm-role-function-api-catalogue.json
    - docs/references/specification.json
    - docs/references/served-operations.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - apps/backend/tests/fixtures/authorization-matrix.ts
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - apps/backend/tests/lms-transport-identity.unit.test.ts
    - apps/backend/tests/saved-views-owner-lock.unit.test.ts
    - apps/backend/tests/saved-views.integration.test.ts
    - apps/backend/tests/risk-table-schema.integration.test.ts

key-decisions:
  - "A transfer row records the owner's display names and a second field ownerId with documentIds, so the transfer's Undo is bound to the exact previous owner (pending the pilot)"
  - "Unlocked read: a missing or unshared view is 404; under the locks, a changed, unshared or gone view or a stale version is 409 SHARED_VIEW_CHANGED (pending the pilot)"
  - "readSubjectsChangeInstants lives in change-log.ts, outside the plan's files, so the governance service never names the change type (pending the pilot)"
  - "The owner's rename of a shared view writes no row; only sharing changes and a shared view's deletion do (pending the pilot)"

requirements-completed: [ADMIN-07]

duration: about 115min
completed: 2026-12-07
---

# Phase 22 Plan 13: Shared view governance Summary

**The Admin now governs the analysts' shared register views through five Admin-only operations.** The Admin can list every shared view, with flags for owners who are no longer active Security Analysts. The Admin can also rename, unshare, restore sharing and transfer a view. Every act:
- runs under the touched owners' locks in ascending order (ruling 20), then the view row's lock;
- writes one change row with an exact Undo;
- is refused `SHARED_VIEW_CHANGED` when the view changed since the page loaded it;
- never touches a definition.

The owner's own share, unshare and deletion of a shared view through Phase 18's operations are now recorded too. This gives the Admin's list its `sharedAt`.

## Performance

- **Duration:** about 115 minutes (22:30 to 00:25 local time), most of it four background verify runs of about 14 minutes each
- **Started:** 2026-12-06T11:31Z
- **Completed:** 2026-12-07
- **Tasks:** 3 of 3
- **Files:** 4 created, 15 modified

## Accomplishments

- **Locks.** `withOwnerLocks(strapi, ownerIds, work)` sorts and de-duplicates the owners and takes each in-process queue slot synchronously. It then opens one transaction whose first statements are the `pg_advisory_xact_lock` calls, in that order (PostgreSQL only). With one owner it is exactly 18's lock, and `withOwnerLock` delegates to it. `saved-views.ts` still names no `idambox_users` and takes no row lock. The governance service locks the view row with `queryBuilder(...).forUpdate().transacting(trx)`.
- **List.** `GET /api/v1/shared_views` reads shared views in batches of 500. Pages are sorted by view key, owner display name, owner id, name and id. It takes only `ownerNeedsReplacing`, `page` and a `pageSize` of 10, 25, 50 or 100. Each item:
  - carries its owner's status, `holdsSecurityAnalyst` (a csrm-application role) and `ownerNeedsReplacing`;
  - carries `sharedAt`, the newest `shared` or `sharing-restored` row;
  - never carries a definition;
  - is never a personal view.
- **Transfer.** The transfer goes to an active human Security Analyst; otherwise it is 409 `VIEW_OWNER_NOT_ELIGIBLE` (registered source service users included). The new owner's name uniqueness (`SAVED_VIEW_NAME_TAKEN`) and 50-view limit (`SAVED_VIEW_LIMIT`) are checked under the new owner's lock. Its Undo (`undoOf`) returns the view to the exact previous owner, even an inactive one.
- **Rename** (one `renamed` row; a rename to the same name answers with `changeId` null).
- **Unshare** (the owner's personal view again) and **restore sharing** (only with this Admin's newest `unshared` row).
- **Proofs.** Every refusal leaves the views and the change log deep-equal. A test proves byte-equal definitions across every act. An owner change while the act waits at its locks is proven separately from a stale version.
- **Owner's rows.** These are written with the owner as actor, through the change log's writer, inside the owner's lock transaction:
  - created shared: visibility null to analysts (`shared`);
  - share: personal to analysts (`shared`);
  - unshare: analysts to personal (`unshared`);
  - deleting a shared view: analysts to null (`deleted`).

  A personal view's create, rename or delete writes nothing. A share whose row write throws leaves neither the change nor the row. The Admin is still 403 at 18's four operations.
- **Contract.** The specification gains five paths (`configuration/*-shared-view*` operation ids) and seven schemas. The catalogue gains `function.saved_views.governance_api`, granted to `role.admin` only, with `.api.01` to `.api.05` and design note 21's sentence; the bootstrap copy is byte-identical. The served inventory is regenerated, non-SCIM served goes from 216 to 221, and lms settings stay at 133. The matrix has five `shared_views` rows, each stating every caller, with the five literals mirrored in `SERVICE_IDENTITY_REFUSED_OPERATIONS`.

## Task Commits

1. **Task 1 (tracer): list and transfer under both owners' locks**
   - `3dcb98555` (test, RED)
   - `836759b1b` (feat, GREEN)
   - `da2fc0d0d` (fix: Phase 18's route guard admits the governance router)
2. **Task 2: rename, unshare, the two Undos and stale refusals**
   - `32ee1e53a` (test, RED)
   - `cde1f39a4` (feat, GREEN)
3. **Task 3: the owner's share, unshare and delete are recorded**
   - `994e6cb21` (test, RED)
   - `4b7993344` (feat, GREEN)

How each RED failed:
- **Task 1:** at `tsc -p tests/tsconfig.json`, because `withOwnerLocks` was not yet exported. This follows 22-12 Task 4's precedent.
- **Task 2:** 9 behavioural failures (no routes, mirrors or rows). The transfer Undo test already passed, because Task 1's transfer takes `undoOf`.
- **Task 3:** 4 behavioural failures (no owner rows, no rollback).

## Verification

All logs are under `/private/tmp/claude-501/s/247669947511/scratchpad/worker22/exec13/`. Each verify ran byte for byte under bash, on the committed tree, in the background, with both dev-server probes reporting nothing listening.

| Verify | Recorded exit | Log | Web vitest | Targeted node --test | Form 6b static guards |
| --- | --- | --- | --- | --- | --- |
| Task 1, attempt 1 | `EXIT=1` | `verify-t1-attempt1.log` | 378 passed | 406 of 406 passed | 2,075: 2,062 passed, 1 failed (risk-table-schema "no core route serves a saved view"), 12 skipped |
| Task 1, attempt 2 | `EXIT=0` | `verify-t1.log` | 378 passed | 406 of 406 passed | 2,075: 2,063 passed, 0 failed, 12 skipped |
| Task 2 | `EXIT=0` | `verify-t2.log` | 378 passed | 413 of 413 passed | 2,078: 2,066 passed, 0 failed, 12 skipped |
| Task 3 | `EXIT=0` | `verify-t3.log` | (not in this verify) | 325 of 325 passed | 2,079: 2,067 passed, 0 failed, 12 skipped |

The counts:
- **Served operations:** 221 non-SCIM (base + 24), checked by Tasks 2 and 3's verifies. Task 1's verify checked 218.
- **lms settings:** 133, unchanged.
- **Form 17 groups:** `lms-fixed-inputs` and `e2e-helpers` passed inside Task 3's verify.
- **Contract:** `api:check` and the catalogue `cmp` passed in Tasks 1 and 2.

## Decisions Made

The plan's decisions were followed: ruling 20's lock order, D-20's acts, and D-12's one writer. The executor's choices where the plan was silent are listed below.

## Deviations from Plan

1. **[Rule 3 - Blocking] `readSubjectsChangeInstants` was added to `change-log.ts`**, which is outside the plan's files (Task 1). The governance service updates views, so the writer's static guard forbids it from naming `CONFIGURATION_CHANGE_UID`. The `sharedAt` read therefore sits beside the writer, as `readConfigurationChangeRows` does.
2. **[Rule 1 - Bug] Phase 18's route guard was amended** (`da2fc0d0d`, in `risk-table-schema.integration.test.ts`). Verify-t1 attempt 1 failed on "no core route serves a saved view", which pinned the csrm-saved-view API to 18's four routes. The guard still holds those four as the only routes in `csrm-saved-view.ts`. It now derives the governance routes from `CSRM_SHARED_VIEW_GOVERNANCE_OPERATIONS` and asserts them served and mounted. The test title is unchanged. Attempt 2 recorded `EXIT=0`. One fix attempt was used.
3. **[Rule 3 - Blocking] `saved-views.integration`'s TS-03 parked-lock seam was renamed** from `withOwnerLock` to `withOwnerLocks` (Task 1). The stack frame that opens the transaction is now `withOwnerLocks`.
4. **[Rule 1 - Bug] Task 2 GREEN corrected the RED's owner-race fixture.** Strapi's query engine stamps `updatedAt` on every `db.query().update`, so moving the owner also moved the version, and only the version branch was being exercised. The fixture now writes the stored `updated_at` back through knex, so only the owner moves, and the `THE_FIXTURE_MOVED_THE_VERSION` assertion holds.
5. **[Rule 1 - Bug] Task 3 GREEN rebased Task 1's tracer row count.** The leaver's create-shared now writes a `shared` row, so the test counts rows written after the transfer starts.
6. **Matrix citations.** The tests cited by `provenBy` add `const admin = h.identities.admin`, so each body names `identities.admin` literally, as the provenance check requires.
7. **Tracer gate.** Auto mode is off. After Task 1's tracer, the executor continued instead of returning a `checkpoint:human-verify`, because:
   - the caller asked for the whole plan;
   - the plan is `autonomous: true`;
   - the tracer's verify recorded `EXIT=0` on its second attempt.

## Executor decisions pending the pilot's confirmation

1. **A transfer row records two fields:** `owner` (display names) and `ownerId` (documentIds). The transfer Undo is bound to the exact previous owner by `ownerId` (T-22-33).
2. **404 versus 409:**
   - At the unlocked read, a view that is gone or not shared is 404, as the approved record says.
   - Under the locks, a view found changed, unshared or gone, or a stale `expectedUpdatedAt`, is 409 `SHARED_VIEW_CHANGED`.
   - A restore on a view that is already shared is 409.
   - An unshare of an already unshared view is 404.
3. A rename to the identical name answers 200 with `meta.changeId` null and writes no row.
4. A transfer to the current owner is 400 `SAVED_VIEW_INVALID`.
5. Body refusals use 18's `SAVED_VIEW_INVALID`. An invalid list query is 400 with no reason, as 22-12's reads do.
6. `ownerNeedsReplacing` is `!isEligibleViewOwner(owner)`, which requires an active account and the Security Analyst role on the CSRM application slug.
7. A shared view whose owner record is gone is skipped by the list and reads 404 for acts. 18's list hides it too.
8. The new `readSubjectsChangeInstants` lives in `change-log.ts` (deviation 1).
9. The risk-table-schema guard was amended (deviation 2).
10. **The owner's rows:**
    - created shared: visibility null to analysts (`shared`);
    - share: personal to analysts (`shared`);
    - unshare: analysts to personal (`unshared`);
    - deleting a shared view: analysts to null (`deleted`).

    Each is written with the owner as actor.
11. Design note 21's sentence was written in Task 1, including the clause about the owner's sharing being recorded.
12. A transfer Undo naming another person than the recorded previous owner is 409 `SHARED_VIEW_CHANGED`. The plan does not list this case.
13. The owner's rename of a shared view, and a PATCH that leaves visibility as it was, write no row. Only a sharing change or a shared view's deletion is recorded from 18's operations.
14. A view shared before sharing was recorded has no `shared` row, so its `sharedAt` reads null.
15. The Admin's restore requires the view to still be the same owner's personal view, and `undoOf` to be this Admin's newest `unshared` row. An owner's re-share in between makes the restore 409.

## Issues Encountered

- Verify-t1 attempt 1 recorded `EXIT=1` (deviation 2). It was fixed at its cause and passed on attempt 2.
- Before each commit, the three lms-transport-contract tests that compare against `git show HEAD:` failed, as expected. They passed on the committed tree.
- The tree was clean after every commit.

## Self-Check: PASSED

- The four created files exist: the governance service, controller, router and integration test.
- Commits `3dcb98555`, `836759b1b`, `da2fc0d0d`, `32ee1e53a`, `cde1f39a4`, `994e6cb21` and `4b7993344` are in `git log`.
