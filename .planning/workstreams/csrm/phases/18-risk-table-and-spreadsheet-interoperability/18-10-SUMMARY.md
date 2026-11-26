---
phase: 18-risk-table-and-spreadsheet-interoperability
plan: 10
subsystem: backend (the saved views' four operations, served, granted and proven over HTTP; the contract chain) and web (the regenerated client only)
tags: [saved-views, ownership, sharing, fail-safe-read, served-operations, catalogue, authorization-matrix, lms-pins, tdd]
status: complete
requires: ["18-02", "18-04", "18-08", "18-09"]
provides:
  - "csrm-saved-view/operations.ts: CSRM_SAVED_VIEW_OPERATIONS (listSavedViews, createSavedView, updateSavedView, deleteSavedView)"
  - "csrm-saved-view/routes/csrm-saved-view.ts: a standalone router of 4 routes, each naming the keycloak strategy; no core router"
  - "csrm-saved-view/controllers/csrm-saved-view.ts: list, create, update, delete"
  - "csrm-saved-view/services/saved-views.ts: listSavedViews, createSavedView, updateSavedView, deleteSavedView, savedViewSharePolicy, offeredKeysFor, isSavedViewKey, SavedViewError, SavedViewProjection, SAVED_VIEW_UID, SAVED_VIEW_NAME_MAX_LENGTH (80), SAVED_VIEWS_PER_OWNER_AND_KEY (50), SAVED_VIEW_DEFINITION_MAX_BYTES (16,384), SAVED_VIEW_VISIBILITIES, SAVED_VIEW_SHARED_LIST_MAX (1,000)"
  - "Spec paths /v1/saved_views (get, post) and /v1/saved_views/{viewId} (patch, delete); components SavedViewDefinition, SavedView, SavedViewListResponse, SavedViewResponse, SavedViewCreateRequest, SavedViewUpdateRequest"
  - "function.saved_views.manage_api (.api.01 to .api.04), API-only, role.security_analyst only, in both catalogue copies and design note 18"
  - "tests: saved-views.integration.test.ts (8); four matrix rows with a refusal variant each; the matrix family saved-views and the fixture savedViews.shared"
affects: ["18-13", "18-14", "18-19", "20 (the Risk Register's view key)", "22 (savedViewSharePolicy)"]
tech-stack:
  added: []
  patterns:
    - "A definition is stored only when 18-02's parser reads it back as itself (deep-equal to its canonical form), and read back through the same parser fail safe: one module decides both, so strict writes and fail-safe reads can never drift apart"
    - "One owner's view writes run one at a time: an in-process queue, then one transaction holding the owner's IdamBox User row lock (the assessment mutations' pattern), so the name and count checks and the write are one step"
    - "Another analyst's personal view answers exactly as an unknown id (404, same body), so personal views are never enumerable; a shared view of another's is 403 NOT_VIEW_OWNER because the caller can already read it"
key-files:
  created:
    - apps/backend/src/api/csrm-saved-view/operations.ts
    - apps/backend/src/api/csrm-saved-view/routes/csrm-saved-view.ts
    - apps/backend/src/api/csrm-saved-view/controllers/csrm-saved-view.ts
    - apps/backend/src/api/csrm-saved-view/services/saved-views.ts
    - apps/backend/tests/saved-views.integration.test.ts
  modified:
    - apps/backend/src/policies/csrm-authorization.ts
    - apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json
    - docs/references/idambox-csrm-role-function-api-catalogue.json
    - docs/references/specification.json
    - docs/references/served-operations.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - apps/backend/tests/fixtures/authorization-matrix.ts
    - apps/backend/tests/authorization-matrix.integration.test.ts
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - apps/backend/tests/lms-transport-identity.unit.test.ts
    - apps/backend/tests/risk-table-schema.integration.test.ts
decisions:
  - "18-10: the saved views' refusals use the AssessmentWorkflowErrorResponse envelope with details.reason (NOT_VIEW_OWNER, SAVED_VIEW_NAME_TAKEN, SAVED_VIEW_LIMIT, SAVED_VIEW_INVALID, all already in 18-04's closed list); a not-found, a refused share and an invalid list query carry no reason"
  - "18-10: the policy refuses automation on the four literals in its own API sentence, CSRM saved views require a human Security Analyst., in the established human-only form (as E-8 ruled for 18-07's sentence)"
  - "18-10: a definition is strict on write by deep equality with its canonical form, plus each oneOf value 1 to 200 characters (the contract's item bound, which 18-02's shared parser does not check); reads stay fail safe through the same parser"
  - "18-10: one owner's writes are serialised (in-process queue, one transaction, the owner's IdamBox User row locked FOR UPDATE), so a double save cannot pass the name or count check twice"
  - "18-10: visibility is optional on create and defaults to personal; only a change to analysts asks savedViewSharePolicy, so unsharing is always the owner's and a later policy change unshares nothing by itself (Phase 22's JML review owns that)"
  - "18-10: the list returns the caller's own views (at most 50) then at most 1,000 views other analysts share, read newest first before ordering by owner and name; SavedViewListResponse maxItems 1,050"
metrics:
  duration: 39min (2026-11-21T02:51:25Z to 03:30Z wall-clock, to this SUMMARY)
  completed: 2026-11-21
actuals:
  tokens: 112095
  tasks: 3
  commits: 6
---

# Phase 18 Plan 10: Saved views, personal by default and shared with analysts Summary

**A human Security Analyst now saves the risk table's columns, sort and filters as a named view, lists their own views and those other analysts share (each with its owner's name), and alone renames, shares, unshares, changes or deletes their own; another analyst's personal view reads 404 everywhere, another's shared view is 403 `NOT_VIEW_OWNER` to change and can be saved as a personal copy; names are unique per owner and table ignoring case, 50 views per owner and table, definitions strict on write and fail safe on read; four operations under `function.saved_views.manage_api`, `role.security_analyst` only, human-only, every caller stated in the matrix.**

## Commits (branch `csrm`)

| SHA | Gate | Subject |
| --- | --- | --- |
| `8a785bbb` | RED | test(18-10): pin saving and listing a personal view |
| `56d02e63` | GREEN (tracer) | feat(18-10): let analysts save personal risk table views |
| `9280b907` | RED | test(18-10): pin view ownership and sharing |
| `6bb4fe2f` | GREEN | feat(18-10): share views with analysts and keep changes to their owners |
| `33842450` | RED | test(18-10): pin view validation, fail-safe reads and refusals |
| `e162f298` | GREEN | fix(18-10): validate views strictly and read them fail safe |

TDD gate compliance: each task has its `test(...)` commit before its `feat(...)`/`fix(...)` commit, and each RED run failed before its GREEN (see "Suite runs").

## What was built

- **The operations** (`csrm-saved-view/operations.ts`, `CSRM_SAVED_VIEW_OPERATIONS`): `GET:/api/v1/saved_views` (query `viewKey`, required, in `RISK_TABLE_VIEW_KEYS`), `POST:/api/v1/saved_views`, `PATCH:/api/v1/saved_views/{viewId}`, `DELETE:/api/v1/saved_views/{viewId}`. A standalone router (`routes/csrm-saved-view.ts`, 4 routes, no core router, each `config: { auth: { strategies: [...] }, policies: [csrm-app-enabled, csrm-authorization { operation }] }`) and a thin controller (`list`, `create`, `update`, `delete`) that takes the actor from `ctx.state.idamboxUser` and refuses again (403) any caller the policy did not record as a human analyst.
- **The service** (`services/saved-views.ts`), the only writer of `csrm_saved_views`:
  - `listSavedViews`: the actor's views by name (NFC, lower-case, code-unit order, as the table's module compares), then other analysts' `analysts` views by owner display name, owner id, then name. Each `{ id, viewKey, name, visibility, owner: { documentId, displayName }, mine, definition, updatedAt }`, with `definition` from `parseRiskTableViewDefinition` and the view's offered keys (`offeredKeysFor`, the export vocabulary's `assessment-risks` columns), `null` when unreadable. The owner relation is populated with `documentId` and `displayName` only.
  - `createSavedView`: a closed body (`viewKey`, `name`, `visibility`, `definition`); the name trimmed to 1 to 80; `personal` by default; `analysts` only when `savedViewSharePolicy` allows (else 403); the definition strict (below); then, under the owner lock, 409 `SAVED_VIEW_NAME_TAKEN` (case-insensitive, per owner and key) and 409 `SAVED_VIEW_LIMIT` (a 51st view); stored in its canonical serialisation; 201.
  - `updateSavedView` and `deleteSavedView`: under the owner lock, load by `documentId`. The owner proceeds; another owner's `analysts` view is 403 `NOT_VIEW_OWNER`; another owner's `personal` view or an unknown id is 404 `CSRM saved view was not found.`, the same body (proven). Then the change's closed body (`name`, `visibility`, `definition`, at least one) under the create's rules, the name check excluding the view itself. Delete answers 204.
  - `savedViewSharePolicy(actor)`: true for a human Security Analyst; its comment names Phase 22 and decision 1. It is defined once and used by create and update.
  - **Strict write:** `parseDefinitionForWrite` accepts a definition only when its canonical form is deep-equal to the raw body (`node:util` `isDeepStrictEqual`) and each `oneOf` value holds 1 to 200 characters.
- **The policy:** `SAVED_VIEW_OPERATIONS` (the four literals), spread into `HUMAN_ANALYST_ONLY_OPERATIONS`, with its own refusal sentence. The service identity and the role-less agent hold no grant, so the generic gate refuses them first.
- **Contract, catalogue, inventory:** see "The contract".
- **Tests:** `saved-views.integration.test.ts`, 8 top-level tests (2 from Task 1, 2 from Task 2, 4 from Task 3): saving and listing, the second human analyst included; owner edits; ownership and sharing with every refusal deep-equal; uniqueness and the limit (for an analyst of the test's own); strict writes (22 create cases, 6 change cases, 4 list queries); fail-safe reads of directly stored definitions; every non-analyst caller at every operation; and "a view grants no data" (the analyst's and another person's assessment reads unchanged). The matrix gains the `saved-views` family, Bob's shared view as `savedViews.shared`, and four rows with all seven callers: the list issued, the other three cited (`provenBy` names `identities.analyst`; the cited tests also use `identities.secondAnalyst`), each with a refusal variant (400, 400, 400, 404).

## Verifies

Each `<automated>` was extracted byte for byte (`$S/18-10-make-verifies-e5.js`) into `$S/18-10-T<k>-verify.plan.sh`, copied to `-verify.sh`, and run detached on the committed tree.

| Run | Exit | Counts | Duration |
| --- | --- | --- | --- |
| `served-operations:write`, Task 1 (`$S/18-10-T1-served.log`) | 0 | 15 tests: 14 passed, 0 failed, 1 skipped (the writer's own) | 17.9 s |
| Task 1 verify (`$S/18-10-T1.log`) | 0 | 315 passed, 0 failed, 0 skipped (form 6's six files, `lms-transport-contract` on the committed tree) | 101.2 s |
| Task 1 tracer gate rerun (`-T1-tracer-gate.log`) | 0 | 315 passed, 0 failed, 0 skipped | 99.9 s |
| Task 2 verify (`-T2.log`) | 0 | 4 passed, 0 failed, 0 skipped | 16.3 s |
| Task 3 verify (`-T3.log`), form 6's full 18-10 list | 0 | 321 passed, 0 failed, 0 skipped | 99.8 s |

Task 1's checks also passed inside its verify: the base read and the two-segment check, `api:check`, `cmp` of the catalogues, 4 strategy literals and no core router in the route file, `savedViewSharePolicy` named 3 times, `grading:build` and tsc, the count pin `65 + insightOperations.size` with "18-10 to 65", every delta key, the frozen pins (129 and both digests), the earlier deltas unchanged since the base, form 8 at served +10 and settings +0, and the clean tree. Task 3's verify repeated the frozen pins, the base read and form 8.

The tracer gate: auto mode is off (`workflow.auto_advance` and `_auto_chain_active` both false), so, as 18-02 to 18-09 did, I reran the tracer's verify end to end before expanding, and continued.

**Ruling E-5's substitution.**
- Tasks 1 and 3 carry form 5's tolerant `segments` text: Task 1 twice (the opening base read and the lms scope check), Task 3 once (the base read inside its lms check). Each occurrence was replaced by an exact node string replace of `$S/merge3/old-segments.txt` (306 bytes) with `$S/merge3/new-segments.txt` (1,219 bytes), after a check that the new text is ruling E-5's quoted line.
  - Task 1: plan sha256 `ed92414a5e06ec7c`, copy `b7ec6b22717e659c` (substituted x2).
  - Task 3: plan `9c151eac2d55a638`, copy `b0d15784f9166530` (substituted x1).
- Task 2 reads no base and carries none, so it needed no substitution: its split diff is empty and its copy equals its plan (`ae66db18a2aaafa6`).
- The split diffs (`$S/18-10-T1-ruling-E5.diff`, `$S/18-10-T3-ruling-E5.diff`, split on ` && `) show only that change: Task 1 at `10,11c10,22` and again at `42,43c53,65`, Task 3 at `17,18c17,29`. `cmp` proves the three hunks' text identical. The first, verbatim:

```diff
10,11c10,22
< MR="$(git rev-list --merges "$BASE"..HEAD)"
< ( for M in $MR; do ok=; PS="$(git rev-list --parents -n 1 "$M")" || exit 1; for P in ${PS#* }; do if git merge-base --is-ancestor "$BASE" "$P"
---
> PAUSE=$(grep -oE '^PHASE_18_PAUSE=[0-9a-f]+' .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-PLAN-CHECK.md | cut -d= -f2 | head -n 1)
> test -n "$PAUSE"
> git cat-file -e "$PAUSE^{commit}"
> RESUME=$(grep -oE '^PHASE_18_RESUME_BASE=[0-9a-f]+' .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-PLAN-CHECK.md | cut -d= -f2 | head -n 1)
> test -n "$RESUME"
> git cat-file -e "$RESUME^{commit}"
> git merge-base --is-ancestor "$BASE" "$PAUSE"
> test -z "$(git rev-list --merges "$BASE".."$PAUSE")"
> test "$(git rev-parse "$RESUME^1")" = "$(git rev-parse "$PAUSE")"
> test -z "$(git diff --name-only "$PAUSE" "$RESUME" -- | grep -v -E '^(\.planning/workstreams/lms/|apps/backend/src/middlewares/lms-video-upload-body\.ts$|apps/backend/tests/lms-video-upload-body\.unit\.test\.ts$)')"
> git merge-base --is-ancestor "$RESUME" HEAD
> MR="$(git rev-list --merges "$RESUME"..HEAD)"
> ( for M in $MR; do ok=; PS="$(git rev-list --parents -n 1 "$M")" || exit 1; for P in ${PS#* }; do if git merge-base --is-ancestor "$RESUME" "$P"
```

## Suite runs

Mid-phase Strapi runs are form 6's targeted lists, `grading:build` first (`$S/18-10-targeted.sh`). No full Strapi suite and no full Playwright run (ruling 5; the plan runs neither).

| Run | Passed | Failed | Skipped | Duration | Note |
| --- | --- | --- | --- | --- | --- |
| E-1 measurement, run 1 (`-E1-T1-measure.run1-interfered.log`) | 14 | 1 | 0 | 1.7 min | not scored: my edits under `apps/backend/tests/` during the run made the web server's Strapi watcher rebuild twice, and the editor sample failed mid-rebuild (deviation 2) |
| E-1 measurement before Task 1's GREEN (`-E1-T1-measure.log`) | 15 | 0 | 0 | 1.5 min | `performance.spec.ts`, desktop, on `eacf06b6`'s web tree (the RED touched backend tests only) |
| Task 1 RED (`saved-views`, `authorization-matrix`, `contract-catalogue`, `risk-table-schema`, `served-operations`) | 294 | 12 | 0 | 114.5 s | as planned |
| Task 1 GREEN pre-commit (the 18-10 list without `lms-transport-contract`, plus `risk-table-schema`) | 315 | 0 | 0 | 114.1 s | |
| Web typecheck and semantic-style check | clean | – | – | 8 s | 0 violations |
| Web, full | 8,685 | 0 | 0 | 36.1 s | 294 files, after the client's regeneration |
| Task 2 RED (`saved-views`) | 2 | 2 | 0 | 16.0 s | as planned |
| Task 2 GREEN pre-commit (`saved-views`) | 4 | 0 | 0 | 16.3 s | |
| Task 3 RED (`saved-views`, `authorization-matrix`) | 242 | 3 | 0 | 62.9 s | as planned: the strict-write cases fail; the fail-safe read, denial and no-data tests pass on Task 1's code, which already reads through 18-02's fail-safe parser |
| Task 3 GREEN pre-commit (the 18-10 list without `lms-transport-contract`, plus `risk-table-schema`) | 321 | 0 | 0 | 115.8 s | |
| Route measurement, final tree (`-E1-after.log`) | 15 | 0 | 0 | 1.5 min | on `e162f298` |

## Route bytes

E-1 and E-6's measuring rule bound Task 1's GREEN: it regenerates `apps/csrm/src/lib/api/generated/schema.d.ts`, the typed client every route's API layer imports. I measured before it and again on the final tree. Tasks 2 and 3's GREENs change one Strapi service only, which no web route imports, so no measurement was due before them.

| Route | Limit | Before Task 1's GREEN | Final (`e162f298`) | Left |
| --- | --- | --- | --- | --- |
| `/app/requests/{documentId}` | 300,000 | 282,552 | 282,557 | 17,443 |
| `/app/risks` | 300,000 | 294,882 | 294,882 | 5,118 |
| The Risks route (`/app/review/assessments/{documentId}/risks`) | 300,000 | 277,787 | 277,787 | 22,213 |
| `/app` | 300,000 | 233,814 | 233,814 | 66,186 |
| The editor | 455,000 | 402,372 | 402,370 | 52,630 |
| `/app/assessments/{documentId}` | 300,000 | 280,890 | 280,883 | 19,117 |
| `/app/assessments/{documentId}/history` | 300,000 | 240,896 | 240,897 | 59,103 |
| `/app/risks/{documentId}` | 295,000 | 270,757 | 270,755 | 24,245 |

The generated client is types only, so no route moved by more than 7 bytes (build noise).

## The contract

- **Specification.**
  - Two paths, `/v1/saved_views` (`get`, `post`) and `/v1/saved_views/{viewId}` (`patch`, `delete`), each operation with `security: [{ idamboxKeycloakBearer: [] }]`, tag `saved-views`, errors 400, 401, 403, 404, 409 as each operation can answer them, all in `AssessmentWorkflowErrorResponse`.
  - Six components: `SavedViewDefinition` (18-01's envelope: `schemaVersion` 1, columns 1 to 60 with widths 96 to 448, the export request's sort and filters), `SavedView`, `SavedViewListResponse`, `SavedViewResponse`, `SavedViewCreateRequest`, `SavedViewUpdateRequest`.
  - Inserted by text (`$S/18-10-T1-spec-edit.js`), so every existing byte stays (`git diff --patience`: 941 insertions, 0 deletions), and every earlier path and schema was checked deep-equal before writing. The client was regenerated (390 lines added), and `api:check` is clean in the verify.
- **The delta (form 7).** Task 1's RED and GREEN together extend `PHASE18_CONTRACT_DELTA` with the two paths, the six schemas, `function.saved_views.manage_api` with `.api.01` to `.api.04`, and its grant to `role.security_analyst`; the GREEN is the commit that changes the specification. Every key is new, so `phase18-contract-before.json` is unchanged. **Before-image decision: none.** `phase18Operations` keeps the four operations out of `servedHuman`, so `USER_BEARER_OPERATION_COUNT` stays 129; both digests (`e8435422…`, `e3545476…`) are byte-identical, and the Phase 19.1, 17, 17.1 and 17.2 deltas are unchanged since the base (Task 1's verify).
- **Catalogue.** `function.saved_views.manage_api` (`Manage Saved Views`, API-only, `role.security_analyst` only, source entities `CsrmSavedView` and `IdamBoxUser`) with `.api.01` list, `.api.02` create, `.api.03` update and `.api.04` delete, inserted by text into the docs copy and written byte-identical to the bootstrap copy (`cmp`). Design note 18 now names it after the three risk table Functions.
- **lms (form 8), for the pilot to carry: settings 133, non-SCIM served 171.**
  - Task 1 raised the served count from 167 (the value the file held) to 171; the settings line is unchanged.
  - Since the base, served is +10 and settings +0, the phase's final scope.
  - `lms-transport-contract.unit.test.ts` is unedited and ran only on the committed tree (X6).
- **Human-analyst-only count: 61 → 65**, with "18-10 to 65 (managing saved views)" in its comment.
- **Generated Strapi types:** not regenerated; no `.d.ts` under `apps/backend/types/generated/` changed (form 10).
- No path containing `keycloak` changed.

## Rulings carried

- **E-1 and E-6:** measured before Task 1's GREEN and on the final tree. See "Route bytes".
- **E-5:** see "Verifies".
- **UI-SPEC amendments and the interface copy guard (amendment 7).** This plan ships no web module and no served file with user-facing copy, so no module joins the guard. The handler and policy messages are API text in the established `CSRM …` form; the web plans (18-13, 18-14) map the closed reasons to the approved UI-SPEC copy.

## Decisions (executor decisions, pending the pilot's confirmation)

1. **The refusal envelope.** All refusals use `AssessmentWorkflowErrorResponse`, with `details.reason` for `NOT_VIEW_OWNER` (403), `SAVED_VIEW_NAME_TAKEN` and `SAVED_VIEW_LIMIT` (409) and `SAVED_VIEW_INVALID` (400). All four were already in 18-04's closed list. A not-found (404), a refused share (403) and an invalid list query (400) carry no reason.
2. **The API sentences.**
   - The policy's human-only refusal: "CSRM saved views require a human Security Analyst.", in the established form that E-8 confirmed for 18-07.
   - The handler's messages: "CSRM saved view was not found." (the record's), "CSRM saved view is invalid.", "CSRM saved views are changed and deleted only by their owner.", "CSRM saved view sharing is not permitted.", "CSRM saved view name is already used for this table.", "CSRM saved view limit is reached for this table.", "CSRM saved view query is invalid." and "CSRM saved view access is denied.".
   - These are API text, not UI copy.
3. **Strict on write by deep equality.** A definition is accepted only when its canonical form is deep-equal to the body. Each `oneOf` value must also be 1 to 200 characters, the contract's item bound, which 18-02's shared parser does not check.
4. **Serialised owner writes.** Create, update and delete run under the owner's lock: an in-process queue, one transaction, and the owner's `idambox-user` row locked `FOR UPDATE` (the assessment mutations' pattern). Two simultaneous saves by the same person therefore cannot both pass the name or count check. The lock is held for one short transaction.
5. **Visibility on create is optional and defaults to `personal`** ("personal by default"). Only a change to `analysts` asks `savedViewSharePolicy`: unsharing is always the owner's, and a later policy change unshares nothing by itself. Phase 22's joiner-mover-leaver review owns that, as the record says.
6. **The list's bound.** The caller's own views come first (at most 50), then at most 1,000 views other analysts share, read newest-updated first before ordering by owner and name, so a list is never an unbounded read. `SavedViewListResponse` has `maxItems` 1,050.
7. **The contract's keys are the table's 45 columns.** `SavedViewDefinition` uses the same key enum as `RiskTableExportRequest`, and `viewKey` is the closed `["assessment-risks"]`. Phase 20 widens both through its own record.
8. **The catalogue entry.** The Function's source entities are `CsrmSavedView` and `IdamBoxUser` (the owner's name is disclosed). Design note 18 appends the Function to its list of "the risk table's Functions", since saved views are the risk table's views.
9. **The matrix.** It gains the family `saved-views` and one fixture view of Bob's, shared with the analysts, so the change and delete rows name a view that exists. Each row's denials are issued; the analyst's create, change and delete are cited from the integration file.
10. **Defence in depth.** The controller refuses 403 when the policy did not record `humanAnalyst`, even though the grant already refused that caller.
11. **Ordering.** Names and owner names compare after NFC and lower-casing, by code unit, as the table's own module does; ties are broken by owner id and view id.
12. **The tracer gate.** Auto mode is off, so I reran the tracer's verify end to end and continued without a human-verify checkpoint, as 18-02 to 18-09 did.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] 18-04's "no saved-view route" pins would fail once the routes exist**
- **Found during:** Task 1 (read-first).
- **Issue:** `risk-table-schema.integration.test.ts` (18-04) asserted that no served or mounted route has `apiName` `csrm-saved-view` (`SAVED_VIEW_ROUTE_SERVED`, `SAVED_VIEW_ROUTER_MOUNTED`). This plan's four routes would break it at 18-19's full gate. The file is not in form 6's 18-10 list or the plan's `files_modified`.
- **Fix:** re-pinned in Task 1's RED to keep its purpose. No core route serves or mounts a view, as before. The inventory and the mounted router now hold exactly the four saved-view routes, from `csrm-saved-view/routes/csrm-saved-view.ts`. The test title says so. I added the file to both GREEN pre-commit runs (passed) and record the substitution here.
- **Files modified:** `apps/backend/tests/risk-table-schema.integration.test.ts`
- **Commit:** `8a785bbb`

**2. [Process] The first E-1 measurement was disturbed by my own edits**
- **Issue:** while the first measurement ran, I wrote the RED tests under `apps/backend/tests/`. The Playwright web server runs Strapi in watch mode, so it rebuilt twice mid-run, and the editor sample failed (14 of 15).
- **Fix:** the log was set aside unscored (`$S/18-10-E1-T1-measure.run1-interfered.log`). I reran with nothing under `apps/` touched: 15 of 15 passed, and those figures are recorded. No repository file changed, and the tree stayed clean.

### Other notes

- **Task 3's GREEN is strict writes only.** The read path needed no change: Task 1 already read every stored definition through 18-02's fail-safe parser, so Task 3's fail-safe read, denial and no-data tests passed in its RED. That is the plan's "the code-dependent cases fail".
- **Drift from the plan's anchors.** The count pin's line held `61 + insightOperations.size`, and lms's served pin 167, as the plan says. The matrix rows sit in their own `savedViewRows()` beside 18-09's row helpers.

## Deferred Issues

- **Out of scope, for the pilot:** 18-09's `parseRiskTableExportBody` (`csrm/risk-table/risk-table-export.ts`) does not refuse a `oneOf` filter value over 200 characters, although `RiskTableExportRequest` states `maxLength` 200. Values are bounded by the 16,384-byte definition and the 1 MiB body, so the effect is a looser contract, not a data exposure. This plan enforces the bound for saved views only and leaves 18-09's module unchanged (scope rule).

## Known Stubs

None. The service is complete. No web module calls the operations yet: 18-13 and 18-14 own the web side.

## Threat Flags

None beyond the plan's threat register:
- T-18-29: personal views are 404 everywhere and never listed, proven per operation.
- T-18-30: a non-owner's change or delete of a shared view is 403 `NOT_VIEW_OWNER`, and Save as creates the caller's own copy.
- T-18-31: 50 views per owner and key, 16,384-byte definitions and closed envelope bounds.
- T-18-69: a human-only Function, the literals and their count, the seven callers' rows, and every route naming the Keycloak strategy.
- No package was added.

## Self-Check: PASSED

- FOUND: the four `csrm-saved-view` source files and `apps/backend/tests/saved-views.integration.test.ts`.
- FOUND: commits `8a785bbb`, `56d02e63`, `9280b907`, `6bb4fe2f`, `33842450`, `e162f298`.
- The route file names the strategy 4 times; `savedViewSharePolicy` appears 3 times in the service; the generated Strapi types and `lms-transport-contract.unit.test.ts` are unchanged since `eacf06b6`; no changed path contains `keycloak`.
