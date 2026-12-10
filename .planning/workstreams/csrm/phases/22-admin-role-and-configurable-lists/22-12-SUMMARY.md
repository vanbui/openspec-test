---
phase: 22-admin-role-and-configurable-lists
plan: 12
subsystem: backend
status: complete
tags: [strapi, access-review, role-holders, change-log, exports, export-bounds, node-test]

requires:
  - phase: 22-02
    provides: "readChangeRow, projectChangedBy, CHANGE_ROW_PROBLEMS, ROLE_HOLDER_KEYS, roleReviewNotes"
  - phase: 22-05
    provides: "CONFIGURATION_CHANGE_UID, ConfigurationChangeItem, the change row writer"
  - phase: 22-11
    provides: "role-assignment rows written by seeds, harness identities and the admin panel"
  - phase: 19
    provides: "runListExport, the export vocabulary, sendExportFile, sendExportError, resolveExportActor, the export event log"
provides:
  - "GET /api/v1/role_holders and /export: who holds each CSRM role, CSRM roles only (ruling 19), Admin only"
  - "GET /api/v1/configuration_changes and /export: every recorded change, newest first, unreadable rows in place (P22-E1 item 2), Admin only"
  - "services/access-review.ts: listRoleHolders, listConfigurationChanges, parseRoleHoldersQuery, parseConfigurationChangesQuery, roleHoldersExportView, configurationChangesExportView"
  - "function.access_review.role_holders_api and function.access_review.change_log_api (role.admin only), each with .api.01 and .api.02"
  - "EXPORT_CONCURRENCY_PER_ACTOR (2) and EXPORT_FILE_BYTE_LIMIT (64 MiB) around both export pipelines; ExportBusyError (429, Retry-After: 5) and ExportFileTooLargeError (422)"
  - "the log-only reasons EXPORT_BUSY (info) and EXPORT_FILE_TOO_LARGE (warn)"
  - "BE1-09: the questionnaire status export counts page by page and keeps at most the cap"
affects: [22-13, 22-20]

actuals:
  tokens: 98150
  tasks: 4
  commits: 10

tech-stack:
  added: []
  patterns:
    - "One selection serves a read, its count and its export (roleHolderPopulation; changeLogWhere)"
    - "An export selects by the row's own id, so a row without a readable documentId is still written and counted"
    - "Per-person export slots taken after the parse and given back in finally; the size bound checked before the completed line"

key-files:
  created:
    - apps/backend/src/api/csrm-configuration-change/operations.ts
    - apps/backend/src/api/csrm-configuration-change/routes/access-review.ts
    - apps/backend/src/api/csrm-configuration-change/controllers/access-review.ts
    - apps/backend/src/api/csrm-configuration-change/services/access-review.ts
    - apps/backend/tests/role-holders.integration.test.ts
    - apps/backend/tests/configuration-change-log.integration.test.ts
  modified:
    - apps/backend/src/policies/csrm-authorization.ts
    - apps/backend/src/csrm/exports/export-views.ts
    - apps/backend/src/csrm/exports/export-vocabulary.json
    - apps/csrm/src/features/exports/export-vocabulary.json
    - docs/references/specification.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - docs/references/idambox-csrm-role-function-api-catalogue.json
    - apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json
    - docs/references/served-operations.json
    - apps/backend/tests/fixtures/authorization-matrix.ts
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - apps/backend/tests/lms-transport-identity.unit.test.ts
    - apps/backend/tests/configuration-schema.integration.test.ts
    - apps/backend/tests/export-vocabulary.unit.test.ts
    - apps/backend/tests/exports.integration.test.ts
    - apps/backend/src/csrm/exports/run-export.ts
    - apps/backend/src/csrm/exports/export-errors.ts
    - apps/backend/src/csrm/exports/send-export.ts
    - apps/backend/src/csrm/audit/security-event-log.ts
    - apps/backend/tests/fixtures/phase22-contract-before.json
    - apps/backend/tests/export-pipeline.unit.test.ts
    - apps/backend/tests/security-event-log.unit.test.ts
    - apps/csrm/src/features/exports/export-refusal-copy.test.ts

key-decisions:
  - "Task 4's stop was resolved by worker ruling P22-W1 (confirmed by pilot ruling P22-E3): 22-04's four whole-operation images cover four export responses, and only the other twelve are imaged"
  - "Role holders are scanned in memory, in batches of 500; one selection serves the read, the count and the export (pending the pilot)"
  - "The change log export writes When as the UTC ISO instant in a text column, so an unreadable row can read Not recorded (pending the pilot)"
  - "Area, action and source labels live in the service, not in new vocabulary label families (pending the pilot)"
  - "The questionnaire export views take optional test bounds (cap, page, a held-count observer); a view may only lower the pipeline's cap (pending the pilot)"

requirements-completed: []

duration: about 3 hours 30 minutes
completed: 2026-12-06
---

# Phase 22 Plan 12: Access review reads and exports Summary

**The Admin can now see who holds each CSRM role and every recorded change, and export both. Every export is now bounded: at most two at once per person, no file over 64 MiB, and the questionnaire status filter counts without holding the whole scope.**

- `GET /api/v1/role_holders` lists the people in the access review, CSRM roles only (ruling 19), with since when each role is held, the Keycloak link and the review notes, plus a per-role summary.
- `GET /api/v1/configuration_changes` lists every recorded change, newest first, filtered by area, subject, who changed it, day and import batch. A departed person's change reads the name recorded with it. A row that cannot be read is served in its place and counted (P22-E1 item 2).
- Both export as CSV and XLSX through Phase 19's pipeline, logged once per attempt. Only the Admin reaches any of the four operations.
- Task 4 builds Phase 19's routed export bounds (ruling 15) around both pipelines, for all 18 export operations. It also builds BE1-09.

## Performance

- **Duration:** about 3 hours 30 minutes, most of it the four background verify runs (about 25 minutes each)
- **Completed:** 2026-12-06
- **Tasks:** 4 of 4. Task 4 was stopped before its RED, then resumed under worker ruling P22-W1 (see "Stop before Task 4, and its resolution").
- **Files:** 6 created, 23 modified

## Accomplishments

- **Role holders (Task 1).** One selection (`roleHolderPopulation`) decides who is in the review. Every read, count and export uses it. It reads every identity record in batches of 500 with its roles and each role's Application. A person holding only lms's Parent or iam's Identity Provisioning is never listed, counted or exported. A mixed holder shows only the CSRM roles.
- **Held since.** `since` is the newest `role-assignment` row whose `roles` field gains the role. Otherwise `sinceBefore` is `recordingStartedAt`: the earliest `role-assignment` row, or the read's own instant when there is none.
- **Change log (Task 2).** Every filter runs in the database on the stored columns. `meta.pagination.total` counts every selected row, readable or not. `meta.unreadable` counts the page's unreadable rows, and each one is logged once per read. `subjectExists` is resolved per page, with one query per subject type; settings always exist.
- **Exports (Task 3).** The views `role-holders` (8 columns) and `change-log` (9 columns) are in both vocabulary copies (byte-identical) and in `registeredExportViews`. The change log export selects rows by their own id. So an unreadable row is written in its place (`Couldn’t be read`, the other cells `Not recorded`), and `X-CSRM-Row-Count` equals the list's total.
- **Authorization.** Each route names `idambox-keycloak`, `global::csrm-app-enabled` and `global::csrm-authorization` with `requireAdminScope: true`. Each export also names its list as `underlyingRead`. The four literals are in `ADMIN_ONLY_OPERATIONS` and in the matrix fixture's mirror. Every matrix caller is stated: the Admin gets 200, and everyone else, including the service identity, gets 403.
- **Contract.** The specification gains four paths under the `access-review` tag, the five role holder schemas and `ConfigurationChangeListResponse`. The catalogue gains two Functions held by `role.admin` alone, each with two FunctionApis, and design note 21 gains three sentences. `PHASE22_CONTRACT_DELTA` has one comment line per task. Bearer 129 and both digests were not re-pinned.
- **Export bounds (Task 4).** `run-export.ts` defines `EXPORT_CONCURRENCY_PER_ACTOR = 2` and `EXPORT_FILE_BYTE_LIMIT = 67_108_864`. Both pipelines use them.
  - **Slots.** A slot is taken once the query parses, per IdamBox User documentId, and is given back in `finally`. A third concurrent export is logged `EXPORT_BUSY` (info) and refused with `ExportBusyError` before any count or read. `sendExportError` answers it 429 with `Retry-After: 5` and no reason.
  - **Size.** `fileOf` refuses a built file over the limit with `ExportFileTooLargeError`. It now runs before the completed line, so the attempt is logged once, as `EXPORT_FILE_TOO_LARGE` (warn). The response is a reasonless 422.
  - **Web.** The web already reads both as `EXPORT_FAILED` with Try again. The new case pins that.
- **BE1-09 (Task 4).** With `status`, the questionnaire export view reads its scope page by page through the list's own `findMany` (page size 100, `documentId:asc`). It filters each page with `projectQuestionnaireCollection`, counts every match exactly, and keeps at most the cap. `selectIds` orders the kept documents with the same projection. So a status export over the cap is refused, with its exact count, before more than the cap plus one page is held.
- **Specification (Task 4).** All 18 export operations gain a 429 (`Retry-After`, the operation's 422 schema). Each 422 description gains "or the built file would be larger than 64 MiB (no reason code)". The edit was made as text, in each operation's own formatting, and `api:generate` was rerun. The twelve responses not inside 22-04's images are imaged from PHASE_22_BASE and listed in `PHASE22_CONTRACT_IMAGES`. The delta carries Task 4's comment, and both digests are unmoved.
- **Counts.** Non-SCIM served went 212 to 216 (+1, +1, +2; Task 4 serves no route). lms settings stay 133.

## Task Commits

1. **Task 1 (tracer): the role holders read**: `8ef1ec4bc` (test, RED), `cbec24e42` (feat, GREEN)
2. **Task 2: the change log read**: `6d2d4afe6` (test, RED), `676ae8c1d` (feat, GREEN)
3. **Task 3: both exports and every caller**: `4259e36ff` (test, RED), `3e7ec774c` (feat, GREEN)
4. **Task 4: the export bounds and BE1-09**: `b9af97d82` (test, RED), `0a511f7e6` (feat, GREEN)

Tasks 1 to 3: each RED failed at the HTTP layer, with 404s on the unserved routes and on the matrix's unserved-row and mirror checks.

Task 4: the RED failed to compile. `tsc` named the four missing exports and the view's missing bounds argument. The web case passed at RED, because it pins existing behaviour.

## Verification

Each task's `<automated>` command was run byte for byte under bash on the committed tree, in the background. Task 4's verify reads its command from the amended plan (`a854f2464`). Before each run, nothing was listening on 1337 or 3000.

| Verify | Recorded exit | Web (vitest) | Targeted node --test | Form 6b static guards | Log |
| --- | --- | --- | --- | --- | --- |
| Task 1 | `EXIT=0` | 594 passed | 388 passed, 0 failed | 2,068 tests: 2,056 passed, 0 failed, 12 skipped | exec12/verify-t1.log |
| Task 2 | `EXIT=0` | 594 passed | 395 passed, 0 failed | 2,069 tests: 2,057 passed, 0 failed, 12 skipped | exec12/verify-t2.log |
| Task 3 | `EXIT=0` | 594 passed | 516 passed, 0 failed | 2,071 tests: 2,059 passed, 0 failed, 12 skipped | exec12/verify-t3.log |
| Task 4 (attempt 2) | `EXIT=0` | 595 passed | 274 passed, 0 failed | 2,071 tests: 2,059 passed, 0 failed, 12 skipped | exec12/verify-t4.log |

The logs are under the worker's scratch directory `exec12/`.

## Stop before Task 4, and its resolution

The plan's "Contract delta" note says: "if an earlier Phase 22 plan imaged a pointer containing one of these, the executor stops and reports it, because Task 4's check names each pointer".

22-04 imaged four whole operations in `apps/backend/tests/fixtures/phase22-contract-before.json`:
- `/paths/~1v1~1risk_types~1export/get`
- `/paths/~1v1~1controls~1export/get`
- `/paths/~1v1~1information_systems~1export/get`
- `/paths/~1v1~1information_assets~1export/get`

Each of these contains one of Task 4's sixteen pointers (`…/get/responses`). Task 4 was therefore not started; no file it names was changed for it.

Two possible resolutions for the pilot:
- **(a)** Allow a nested image. Both images hold the base node, so stripping either restores the same base.
- **(b)** Amend Task 4's check to accept these four pointers through 22-04's whole images, and image only the other twelve.

**Resolution.** The worker ruled option (b) as worker ruling P22-W1, and committed it in `a854f2464`. The pilot confirmed it in ruling P22-E3 (`2540056ad`).
- Task 4's check accepts a pointer covered by an earlier image (`p.startsWith(q+"/")`).
- Only the twelve uncovered `responses` pointers were imaged, with no nested images.
- Task 4 then ran RED and GREEN, and its verify is recorded above. The bounds and BE1-09 are built.

**Records.** The Phase 19 export record takes the bounds and BE1-09 as a dated Phase 22 amendment (ruling 4). That amendment is handed to chunk A's 22-01 record amendments; this plan does not edit the record.

## Decisions Made

The plan's routing, policy, matrix, delta and count rules were followed as written. Where the plan was silent, the executor's choices are listed below.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] The route-file inventory test learned the new router**
- **Found during:** Task 1, then Tasks 2 and 3
- **Issue:** `configuration-schema.integration` pins the routes each Phase 22 API folder serves, and `csrm-configuration-change` had none.
- **Fix:** its expected map names `accessReviewRoutes`, which grew with each serving commit to the four operations.
- **Commits:** `cbec24e42`, `676ae8c1d`, `3e7ec774c`

**2. [Rule 1 - Test bug] The ruling 19 iam-only holder is written through the query layer**
- **Found during:** Task 1 GREEN
- **Issue:** iam's identity write guard refuses an iam service role given through the Document Service (`IAM_IDENTITY_FORBIDDEN`).
- **Fix:** the test writes that one holder through `db.query` with the role's numeric id, as iam's provisioning leaves it.
- **Commit:** `cbec24e42`

**3. [Rule 1 - Test bug] The seed origin row is written in the seed scope**
- **Found during:** Task 2 GREEN
- **Issue:** the harness boots outside `runWithChangeSource("seed")`, so its identities write `unattributed` rows and no `seed` row exists.
- **Fix:** the scenario grants a person a role inside `runWithChangeSource("seed", …)`, as 22-11's test does, and asserts that exact row.
- **Commit:** `676ae8c1d`

**4. [Rule 3 - Blocking] The export vocabulary's view list**
- **Found during:** Task 3
- **Issue:** `export-vocabulary.unit` pins the list of views (`LIST_VIEWS`).
- **Fix:** `role-holders` and `change-log` were added to it.
- **Commit:** `3e7ec774c`

**5. [Rule 3 - Blocking] `exports.integration`'s reference-lists case was stale since 22-08**
- **Found during:** Task 3 (Task 3's verify runs `exports.integration`)
- **Issue:** 22-08 (`c84996593`, its executor decision 9) put the assets export's Owner after Name and added Risk Types' Active column. It updated `export-vocabulary.unit` (`READ_ONLY_POSITIONS`) but not this case, which failed on the committed base.
- **Fix:** the case now places Owner at index 1 for Information Assets, as the unit test does, and expects `Yes` (Active) in the Risk Types row. No source changed.
- **Commit:** `3e7ec774c`

**6. Additive exports.** These are beyond the frontmatter's list:
- `ROLE_HOLDERS_EXTRACTORS` and `CHANGE_LOG_EXTRACTORS`, which `registeredExportViews` imports;
- `parseRoleHolderFilters`, `parseChangeLogFilters`, `changeLogWhere`, `countChangeLog`, `readChangeLogSlice`, `selectRoleHolders`, `roleHolderPopulation`, `withHeldSince`, `recordingStartedAt` and `changedByText`.

**Tracer gate.** Auto mode is off. After the Task 1 tracer, the executor continued instead of returning a `checkpoint:human-verify`, because:
- the caller asked for the whole plan;
- the plan is `autonomous: true`;
- the tracer's verify recorded `EXIT=0`.

## Executor decisions pending the pilot's confirmation

1. The role holders population is scanned in memory over every identity record, in batches of 500, sorted by display name with the `en` collation, then username, then documentId.
2. The per-role summary covers the whole review, unfiltered. It counts each explicit role's holders whatever their status.
3. `Requestor only`'s description is the Requestor role's description.
4. `notes=any` keeps people with at least one note; `notes=none` keeps people with none; absent means no filter.
5. The highest page either read takes is 1,000,000.
6. A role with no recorded grant reads `sinceBefore` set to the first `role-assignment` row's instant, else the read's instant.
7. A CSRM role other than the three explicit roles and Requestor takes a person out of `Requestor only`.
8. The change log `subject` filter is trimmed, 1 to 100 characters, and case-insensitive. A literal `%` or `_` in it acts as Strapi's `$containsi` treats it.
9. `changedBy` is `identity-platform`, `system` or a token matching `^[A-Za-z0-9_-]{1,64}$`, read as a person's documentId. `batch` uses the same token rule.
10. `from` and `to` must be real calendar days from 1970 on, and `from` may not be after `to`. `to` is inclusive through 23:59:59.999 UTC.
11. `area` may repeat, and repeats are collapsed into the vocabulary's order. Every other parameter may appear once.
12. The export's `When` is the UTC ISO instant in a text column, so an unreadable row can read `Not recorded`. `Held since` uses UTC calendar days.
13. The export's area, action and source labels live in the service, not in new vocabulary label families. Area labels follow 22-UI-SPEC §10. The action labels (`Created`, `Updated`, `Roles changed`, and so on) and source labels (`Seed data`, `Unattributed`) are the executor's.
14. Before and After cells hold every field, whole, one `{field}: {value}` line each. An empty value (null, empty text or an empty list) reads `Not set`, a list is joined with `, `, and a flag reads `Yes` or `No`.
15. The role holders export writes `Requestor only` in Roles for a person with no explicit role, `Linked` or `Not linked` for the identity link, and X-79's note sentences one per line.
16. The change log export logs the subject search as `search`, the other filters under `filters`, and the sort as `createdAt:desc`.
17. **Refusal messages.** The two new errors' messages are the executor's: "Two exports by this person are already running. Try again shortly." and "This export would be larger than the 64 MiB one file may hold."
18. **When a slot is taken.** The slot is taken after the parse and the audit query, and before any count. A query refused at parse takes no slot. The busy line logs `rowCount: null` at info, and is the attempt's only line.
19. **One line for a too-large file.** The size check moved ahead of `export.completed`, so a refused file writes one refused line and never a completed one. Its `rowCount` is the list's count (list) or the data rows (fixed table).
20. **The documented 429.** `Retry-After` is documented as required, an integer of at least 1, with the description "The seconds to wait before trying again". The 429's content is the operation's 422 content, which is `AssessmentWorkflowErrorResponse` in all 18.
21. **Test seams.** There was no seam to inject a lower cap, so two were added:
    - `ListExportView` gains an optional `rowCap`. The pipeline takes the lower of it and `EXPORT_ROW_CAP`, so a view can never raise the cap.
    - Both questionnaire export views take optional `QuestionnaireExportBounds` (`rowCap`, `pageSize`, `observeHeld`). Production passes none.
22. **BE1-09 without a status.** Without `status` the count stays the database count, and the read now keeps at most the cap plus one documents, not the whole scope. So 19-RESEARCH Pitfall 8's growth race is still refused rather than cut.
23. **The integration case runs below the route.** It calls `runListExport` against the harness's Strapi with the analyst's state, a page of 5 and caps of the match count and one less, because the test bounds cannot be reached over HTTP. It compares the file with the list's submitted rows over HTTP.
24. **Per-process slots.** The slots are an in-process `Map` keyed by documentId; a person's entry is deleted when they run none. Several instances bound each one, as the R-08-36 residual records.

## Issues Encountered

`lms-transport-contract.unit` compares with `git show HEAD:`, so some of its cases fail on an uncommitted tree. Task 4's pre-commit targeted and guard runs failed only its "approved queue" case, on the new 429s. Each verify ran on the committed tree, where it passes.

Task 4's first verify run (`exec12/verify-t4-attempt1.log`) recorded `EXIT=1`, and the cause was the executor's own. Every test passed in that run: web, targeted 274 of 274, and guards 2,059 passed, 0 failed, 12 skipped. Every check after the tests also passed when rerun alone. The only failure was the final clean-tree check, because the executor had edited this SUMMARY during the run. The file was restored and the verify was rerun on the clean committed tree (attempt 2, recorded above).

## Next Phase Readiness

22-13 onward can read both access review reads and use their exports. Every export is bounded per person and by size.

## Self-Check: PASSED

- All six created files exist.
- Commits `8ef1ec4bc`, `cbec24e42`, `6d2d4afe6`, `676ae8c1d`, `4259e36ff`, `3e7ec774c`, `b9af97d82` and `0a511f7e6` are in `git log`.
