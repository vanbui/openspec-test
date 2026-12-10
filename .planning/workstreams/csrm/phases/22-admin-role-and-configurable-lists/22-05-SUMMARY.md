---
phase: 22-admin-role-and-configurable-lists
plan: 05
subsystem: backend
status: complete
tags: [strapi, configuration, settings, change-log, admin, authorization, contract, node-test]

requires:
  - phase: 22-02
    provides: "configuration-settings.ts (parseSettingValue, defaultSettingValue, settingFieldChanges) and change-entry.ts (vocabularies, buildChangesEnvelope, readChangeRow, CHANGE_ROW_PROBLEMS)"
  - phase: 22-03
    provides: "the csrm-configuration-setting and csrm-configuration-change content types (actorLabel required, actor nullable)"
  - phase: 22-04
    provides: "role.admin, the Admin persona, requireAdminScope and ADMIN_ONLY_OPERATIONS"
provides:
  - "configuration-store.ts: the per-process committed store (storedSetting, storedSettingValue, replaceStoredSetting, resetConfigurationStore)"
  - "change-log.ts: writeConfigurationChanges, the change log's one writer (transaction guard, vocabulary check, actorLabel snapshot), and readConfigurationChangeRows"
  - "the configuration settings service: CONFIGURATION_SETTING_LABELS, settingSnapshot, aiPolicySource, loadConfigurationStore, listConfigurationSettings, readConfigurationSetting, updateConfigurationSetting"
  - "GET /api/v1/configuration_settings, GET and PUT /api/v1/configuration_settings/{settingKey}, Admin only"
  - "function.configuration.settings_api and its three FunctionApis; the three literals in ADMIN_ONLY_OPERATIONS; the matrix family configuration"
affects: [22-06, 22-07, 22-10, 22-11, 22-12, 22-20, 22-25]

actuals:
  tokens: 44200
  tasks: 3
  commits: 8

tech-stack:
  added: []
  patterns:
    - "A committed in-memory store swapped only from the transaction's onCommit, loaded once at boot"
    - "One guarded writer per append-only log, pinned by a static guard over apps/backend/src"

key-files:
  created:
    - apps/backend/src/csrm/configuration/configuration-store.ts
    - apps/backend/src/api/csrm-configuration-change/services/change-log.ts
    - apps/backend/src/api/csrm-configuration-setting/operations.ts
    - apps/backend/src/api/csrm-configuration-setting/routes/configuration-settings.ts
    - apps/backend/src/api/csrm-configuration-setting/controllers/configuration-settings.ts
    - apps/backend/src/api/csrm-configuration-setting/services/configuration-settings.ts
    - apps/backend/tests/configuration-store.integration.test.ts
    - apps/backend/tests/configuration-change-writer.unit.test.ts
  modified:
    - apps/backend/src/index.ts
    - apps/backend/src/policies/csrm-authorization.ts
    - apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json
    - docs/references/idambox-csrm-role-function-api-catalogue.json
    - docs/references/specification.json
    - docs/references/served-operations.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - apps/backend/tests/fixtures/authorization-matrix.ts
    - apps/backend/tests/lms-transport-identity.unit.test.ts
    - apps/backend/tests/configuration-schema.integration.test.ts

key-decisions:
  - "Recent changes are selected by subject (setting, key), not by area, so a corrupt-area row is still served in place (pending the pilot)"
  - "A first create that meets another's key is 409 CONFIGURATION_CHANGED with the current read, mapped from Strapi's unique validator and from any physical unique-index code"
  - "Strapi 5.51 builds no physical index for the schema's unique key, so on PostgreSQL two truly concurrent first creates can both land; the fix is a pilot decision (decision 18)"

requirements-completed: [ADMIN-07]

duration: 75min
completed: 2026-12-06
---

# Phase 22 Plan 05: Configuration settings and the change log's one writer Summary

**The Admin now reads and changes the five configuration settings through three Admin-only Strapi operations. Each change carries the version read and a reason, writes the setting row and its change row in one transaction through the change log's one guarded writer, and reaches the in-memory store only after the commit.**

## Performance

- **Duration:** about 75 minutes, most of it four background verify runs (about 13 minutes each)
- **Completed:** 2026-12-06
- **Tasks:** 3 of 3
- **Files:** 8 created, 11 modified

## Accomplishments

- **Reads.** `GET /api/v1/configuration_settings` lists the five keys in `CONFIGURATION_SETTING_KEYS` order. `GET .../{settingKey}` adds the latest five changes. A key with no row reads its code default at version 0, and nothing is written at boot. The AI data policy's read alone carries `source` (`setting`, `deployment` or `none`).
- **The write.** `PUT .../{settingKey}` takes the closed body `{ value, expectedVersion, reason }`. Every problem is listed in `details.problems` (400 `CONFIGURATION_INVALID`). A stale version is 409 `CONFIGURATION_CHANGED` with the current read in `details.current`. An unchanged value is 200 and writes nothing. Otherwise the write runs under the row's lock and creates the row at version 1 or raises it by one. Its change row carries the changed leaves and the `actorLabel` snapshot, and `onCommit` replaces the store.
- **The change log (P22-E1 item 2).** `writeConfigurationChanges`:
  - refuses outside `strapi.db.inTransaction()`;
  - checks every entry against 22-02's vocabularies before writing;
  - writes `actorLabel` (display name, else username; the operator's name; `Seed data` or `Unattributed`).

  The read passes each row through `readChangeRow`. An unreadable row is served in its place as `{ id, createdAt, unreadable: true, problems }` and logged once, never dropped.
- **Boot.** `await loadConfigurationStore(strapi);` sits between the administration-boot return and the password setup dispatcher. A row that does not parse stops the boot with `CONFIGURATION_INVALID: {key}`, and the store is replaced only when every row reads.
- **Authorization.** The routes use the `idambox-keycloak` strategy, `global::csrm-app-enabled` and `requireAdminScope`. The three literals are in `ADMIN_ONLY_OPERATIONS`. Every non-Admin caller is 403 before a key or a body is read, the service identity included. The controller also requires `administrationAccess === "manage"`.

## Task Commits

1. **Task 1 (tracer): a reasoned peer review change and the Admin-only operations**: `47c521c49` (test, RED), `9f33114b9` (feat, GREEN), `d09837544` (test, fix for verify run 1)
2. **Task 2: every key, stale versions, invalid values and reasons**: `a7c6f6e85` (test, RED), `968b03acd` (feat, GREEN)
3. **Task 3: the one guarded writer, the swap after commit, the race, the boot stop, no core route**: `a757e3099` (test, RED), `29f90a046` (feat, GREEN)

The REDs failed as planned:
- **Task 1:** the store module was missing, and `PHASE22_SETTINGS_KEYS` failed.
- **Task 2:** three tests failed: `details.current`, `details.problems` and `SOURCE_NONE`.
- **Task 3:** four tests failed: the outside-transaction guard, the vocabulary rollback, the unique-key race (400 `This attribute must be unique` instead of 409), and the static guard. The guard caught the service naming `CONFIGURATION_CHANGE_UID` beside its setting `create(`/`update(`.

## Verification

Each verify ran byte for byte under bash from a file, in the background, on the committed tree. Both listener probes found nothing on 1337 or 3000 before every run.

| Verify | Recorded exit | Targeted files | Form 6b static guards | Log |
| --- | --- | --- | --- | --- |
| Task 1, run 1 | `EXIT=1` | 484 tests: 483 passed, 1 failed (22-03's "no route serves the four new types") | not reached | `exec05/verify-t1-run1.log` |
| Task 1, run 2 | `EXIT=0` | 484 tests: 484 passed, 0 failed | 2,052 tests: 2,040 passed, 0 failed, 12 skipped | `exec05/verify-t1.log` |
| Task 2 | `EXIT=0` | 24 tests: 24 passed, 0 failed (the three configuration files) | 2,052 tests: 2,040 passed, 0 failed, 12 skipped | `exec05/verify-t2.log` |
| Task 3 | `EXIT=0` | 378 tests: 378 passed, 0 failed (seven files: store, writer guard, settings, contract, served, matrix, lms) | 2,054 tests: 2,042 passed, 0 failed, 12 skipped; form 17 (22)'s `lms-fixed-inputs` and `e2e-helpers` groups passed | `exec05/verify-t3.log` |

**Counts.**
- In Task 1's commit `9f33114b9`, lms's non-SCIM served count went from 197 to 200; only that line changed in `lms-transport-identity.unit.test.ts`.
- lms's settings count stays 133, and the human-analyst-only literal stays 66.
- The served inventory went from 218 to 221 operations. It adds exactly the three configuration rows, each with `idambox-keycloak`, the router file, its FunctionApi, `role.admin` and the Admin scope.
- Bearer stays 129, because the three are excluded through `phase22Operations`. Both digests and the closed deltas are unmoved.

**`PHASE22_CONTRACT_DELTA` additions.**
- **Paths:** `/v1/configuration_settings` and `/v1/configuration_settings/{settingKey}`.
- **17 schemas:**
  - `ConfigurationSettingKey`;
  - the five value envelopes and `ConfigurationSettingValue`;
  - `ConfigurationPerson` and `ConfigurationSetting`;
  - `ConfigurationChange`, `ConfigurationChangeUnreadable` and `ConfigurationChangeItem`;
  - `ConfigurationSettingDetail` and `ConfigurationSettingUpdateRequest`;
  - `ConfigurationSettingListResponse` and `ConfigurationSettingDetailResponse`;
  - `ConfigurationProblem`.
- **Function and FunctionApis:** `function.configuration.settings_api`, with `.api.01` to `.api.03`.
- **`AssessmentWorkflowErrorResponse.error.details`** gains `problems` (maxItems 100) and `current`, which 22-03's whole image covers.

**Matrix rows.** Family `configuration`, three rows. Each uses `adminOnly(status)` with no-token 401. Every caller but the Admin must not see `schemaVersion`, `peerApproval` or `years`. `configurationPersistence` snapshots both tables.
- **The list** (200) is issued.
- **The read of `review-policy`** (200) is issued. Its variant, `no-such-setting`, is 404 for the Admin and 403 for everyone else.
- **The PUT** is issued without spending the shared fixture. It sends `record-retention` its default (`{ schemaVersion: 1, years: 7 }`) at version 0, which the unchanged-value path answers 200 while writing nothing. Its variant names version 5, which the Admin's handler answers 409.

## Deviations from Plan

1. **[Rule 3 - Blocking] 22-03's route probe.** `configuration-schema.integration.test.ts`'s "no route serves the four new types" failed in verify-t1 run 1 with `API_ROUTER_MOUNTED_csrm-configuration-setting`. The plan mounts this plan's routes in that folder, so the test now expects exactly the three configuration routes for `csrm-configuration-setting` and none for the other three types. This is commit `d09837544`, fix attempt 1 of 3, and run 2 passed.
2. **Additive exports.**
   - `readConfigurationChangeRows` in `change-log.ts`. The recent-changes read moved beside the writer so that only `change-log.ts` names the change type.
   - `AiPolicySource`, `RECENT_CHANGES_LIMIT`, `CONFIGURATION_PROBLEMS_MAX` and the message constants.
3. **The core-route probe accepts 404 or 405**, as 22-03's probe does. The plan says 404, but Koa answers 405 where another type's method set covers the path shape.
4. **Recent changes are not filtered by area**. See decision 1.

**Tracer gate.** Auto mode is off (`workflow.auto_advance` false). After the Task 1 tracer, the executor continued to Task 2 without returning a checkpoint because the caller asked for the whole plan, the plan is autonomous, and the tracer's verify recorded `EXIT=0`.

## Executor decisions pending the pilot's confirmation

1. Recent changes are selected by subject (type `setting`, ref the key), not by area, so a row with a corrupt area is still served in place as unreadable.
2. Bob's HTTP refusal is Strapi's generic policy body. The policy sentences are proven by running the route's policy directly, with mis-grants, as in 22-04's decision 4.
3. The `system` origin's `actorLabel` is `Seed data` or `Unattributed`.
4. `details.problems` is capped at 100, the specification's maxItems.
5. A missing, blank or non-string reason is `required`. Over 500 characters after trimming is `too-long`. The rule is `parseReasonText`.
6. A missing or null `value` is `{ path: "value", code: "required" }`, and the parser is not run. When the value is not an object, the parser's envelope problem at path `""` is reported at `value`.
7. A body that is not an object reads as empty: `value`, `expectedVersion` and `reason` are each `required`.
8. A missing or null `expectedVersion` is `required`. A string, fractional or negative one is `not-integer`.
9. `subjectExists` is true for setting rows.
10. The controller requires `administrationAccess === "manage"` beside the policy.
11. The static guard counts the `CONFIGURATION_CHANGE_UID` constant as naming the uid. It flags `create`/`createMany` outside `change-log.ts`, and `update`/`updateMany`/`upsert`/`delete`/`deleteMany`/`del`/`truncate` anywhere. It walks `.ts` files only (not `.d.ts`), with no allow-list, and is proven non-vacuous on samples.
12. The writer checks every entry before writing the first row: the area, subject type, action, origin and system source, a non-empty subject, a fields array, and a CSRM actor. A CSRM actor that does not resolve throws while the label is read. Each case rolls the whole change back.
13. `details.current` is read after the rollback, from the committed store and rows.
14. `aiPolicySource` reports `none` when the deployment's ceiling does not parse (`AiDataPolicyConfigurationError`). The AI path still refuses on it as before.
15. A failing change row (Pitfall 5) is an unmapped error, so it is a 500, and the setting row and store keep their values.
16. **The unique-key mapping.** The following are all mapped to 409 `CONFIGURATION_CHANGED` with the current read:
    - Strapi's `ValidationError` at path `key` ("This attribute must be unique"), which is what fires today;
    - PostgreSQL `23505`, SQLite `SQLITE_CONSTRAINT_UNIQUE` and MySQL `ER_DUP_ENTRY`, also through `cause` or `nativeError`.
17. The deterministic race test inserts the competing row inside the write's own transaction, from a document middleware on the setting's create. The rollback therefore removes it too, and the 409's `current` is the version 0 default.
18. **A finding for the pilot: there is no physical unique index on `key`.** Strapi 5.51's schema builder adds a unique index only for `column.unique` (`@strapi/database` `schema.js` `createColumn`). The schema's `unique: true` is enforced only by the document service's validator.
    - **SQLite:** the connection serializes the transactions, so the concurrent test is one 200 and one 409.
    - **PostgreSQL under READ COMMITTED:** two truly concurrent first creates of one key each lock an empty set and each pass the validator, so both could insert, leaving two rows for one key.
    - **Not changed here.** The fix needs one of:
      - a physical index, either as `column: { unique: true }` (a change to 22-03's frozen content type and generated types) or as a bootstrap index in the `ensure-lms-indexes` form;
      - or a transaction-scoped advisory lock.

## Issues Encountered

- Verify-t1 run 1 failed on 22-03's route probe (Deviation 1).
- No tree drift: no generated type was rewritten by a boot, and the tree was clean after every commit apart from the allowed items.

## Next Phase Readiness

- 22-06 can read `storedSettingValue` from `configuration-store.ts`, which imports types only.
- 22-12 can reuse `ConfigurationChange`, `ConfigurationChangeItem` and `readConfigurationChangeRows`.
- Every later change-row write must go through `writeConfigurationChanges` inside its own transaction.

## Self-Check: PASSED

- All eight created files exist.
- Commits `47c521c49`, `9f33114b9`, `d09837544`, `a7c6f6e85`, `968b03acd`, `a757e3099` and `29f90a046` are in `git log`.
- Verify-t1 (run 2), verify-t2 and verify-t3 each recorded `EXIT=0` as the log's last line.
