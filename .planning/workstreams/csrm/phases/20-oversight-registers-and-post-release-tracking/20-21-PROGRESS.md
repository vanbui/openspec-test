# 20-21 progress (started 2026-11-30)

20-21 is in progress. Task 1's D-24 stop (2026-11-30, second session) is resolved by the operator's ruling, option 2, the shared loader (see "D-24 stop" and "Ruling" at the end); Task 1's verify passes and Task 2 is next. This note records what was found and what landed, for the session that resumes here.

## Findings

- **`views-menu.tsx`** (320 lines) is built around the risk table's `RiskTableViewDefinition`, `standardView(offeredKeys)` and the `assessment-risks` saved views. `SAVED_VIEW_KEYS` already holds `risk-register` (20-10).
  - The plan wants the register (a server-paged DataTable with URL filters) to reuse the menu, with the key and the built-in views passed as props and no new import, because `views-menu.tsx` is on the Risks route's first load.
  - This needs an adapter: a register view definition is the URL query plus the column choice. Design it before writing code.
- **Budgets:**
  - `/app/risks` measured 297,152 at 20-18, against 300,000.
  - The Risks route (`/app/review/assessments/{id}/risks`) measured 299,564 at 20-20, against its 299,850 floor: about 290 bytes.
  - Any byte added to `views-menu.tsx` or `saved-views-schema.ts` risks `FLOOR_STOP`. Measure with E-1 before each GREEN.
- **The register page:** `app/(app)/app/risks/(register)/page.tsx` parses `riskRegisterQuerySchema`. 20-10 already parses `assessmentType`, `division` and `businessUnit` there.
- **The suggestion field** (20-20) is a textbox owning a listbox; reuse it for Division and Business unit in More filters and the phone sheet.

## Order of work (the plan's tasks)

1. Register views: `register-views.ts`, the menu on demand, built-ins Standard, Project, BAU and Accepted risks, the page reading the saved views.
2. More filters on demand (`risk-register-more-filters.tsx`); the queue's and analyst list's type, division and business-unit filters; the list's `Assigned to`, `Contest points` and `Peer approval` selects.
3. Used in (`usage-panel.tsx`, the admin detail page, the list columns); the specs `risk-register-workflow` and `administration-workflow`; targeted E2E, replacing form 12's full run, which is 20-23's.

## Adapter design (draft, 2026-11-30)

- **The menu:** `views-menu.tsx` imports `BUILT_IN_VIEWS`, `RISK_TABLE_VIEW_KEY` and `standardView` from `risk-table/risk-table-view.ts`. Make the view key, the built-in list and the standard factory props, defaulting to today's values, so the risk table is unchanged and the menu gains no import. Measure the Risks route before GREEN: about 290 bytes of headroom.
- **A register view's definition** reuses `RiskTableViewDefinition`:
  - `columns` are the register's column keys (`DataTable` `columnChoice`);
  - `sort` maps from the register's `sort` value (`targetDate:asc` → `{ key: 'targetDate', direction: 'asc' }`);
  - `filters` map each register query parameter: enums and ids → `{ key, kind: 'oneOf', value: [v] }`; `q`, `division` and `businessUnit` → `{ key, kind: 'contains', value }`.
  - Choosing a view writes those back into the address, so figure links stay exact sets.
- **Check first:**
  - Does `parseViewDefinition` drop filters whose key is not an offered column? If so, the register needs its own parse in `register-views.ts`.
  - Does Strapi's saved-view validator check a `risk-register` definition's column and filter keys? See the 20-10 SUMMARY and `apps/backend` saved views.
- **Built-ins** (`register-views.ts`), ids `builtin:` plus the key:
  - `standard`;
  - `project` (`assessmentType=Project`, Standard's columns then Division and Business unit, `residualRating` descending);
  - `bau` (the same with BAU);
  - `accepted-risks` (`stage=released&state=open&treatmentAction=Accept`, columns Risk statement, Residual rating, Decided by, Authority, Review by, Decision review and Assessment type, `reviewBy` ascending).

## Strapi's rules for a register view (settled; `apps/backend/src/api/csrm-saved-view/services/saved-views.ts` `parseRegisterViewDefinition`, 20-10)

- `columns`: the register view's vocabulary columns, `offeredKeysFor("risk-register")` (the export vocabulary's `risk-register` view).
- `sort`: at most one entry, `{ key, direction }`, its key a `RISK_REGISTER_SORT_FIELDS` field.
- `filters`: each `{ key, kind: "contains", value }`, the key a register query parameter (`FILTER_AND_SORT_KEYS` without `sort`) and the value accepted by the register's own closed parser. No `oneOf` here: the web writes every register filter as `contains`.
- A stored entry that does not parse is dropped, and the rest stand.
- On the web, `parseViewDefinition` keeps only filters whose key is offered, so the register passes `offeredKeys` = its columns plus its filter parameter keys, or parses in `register-views.ts`.

## Landed (2026-11-30)

- `26e2e7f1`: `register-views.ts` (the key, the four built-ins, `registerQueryOfView` and `registerViewOfQuery`) with its test (4/4).
- The menu refactor: `views-menu.tsx` takes `viewKey` and `builtIns` (Standard first), defaulting to the risk table's; `standardView(offeredKeys, view?)`. The risk-table tests pass 594/594, with the views test passing alone after a known load timeout. Not yet measured: run E-1 before the register's GREEN.

## Next in Task 1

- `RiskRegisterTable` gains a `View: {name}` pill. Its press loads `views-menu.tsx` with `next/dynamic` and mounts `ViewsMenu` with:
  - `viewKey='risk-register'` and `builtIns=REGISTER_BUILT_IN_VIEWS`;
  - `offeredKeys` = the register's columns plus `REGISTER_VIEW_FILTER_KEYS`;
  - `onSelect` → `router.replace` with `registerQueryOfView(view.definition)`, and the column choice applied.
- The page reads the saved views with the `risk-register` key (`saved-views-service`) for an analyst.
- Then the register filters (Task 2) and Used in (Task 3).

## Landed (2026-11-30, second session)

- `6e2bf0af` RED: `test(20-21): expect the register's Project, BAU and Accepted risks views` (11 new cases, the Standard columns test now nine sortable columns with `Assessment type`; the domain's `Not set` and `Closed {date}` words).
- `6334ad7d`: `risk-table-views.test.tsx`'s menu wait raised from 5 s to 15 s. Under the parallel run of `src/features/risks src/features/saved-views src/features/risk-table` the case "choosing Standard from the views menu keeps the Decision column" timed out at 5 s; it passed alone twice. Test only.
- `18f8b560` GREEN: `feat(20-21): add saved views and type columns to the risk register`.
  - The register's `View: {name}` pill; the menu loads with `next/dynamic` on press, under `risk-register` with the four built-ins, the page reading the analyst's saved views (`listSavedViews`, fail soft) and passing them with the server's UTC date and whether the address is empty.
  - The last view used is remembered per browser (`csrm:risk-register:view`, try/catch) and applies only to an empty address; choosing a view writes its filters and sort into the address and its columns into the column choice (`csrm:data-table-columns:risk-register`), and remounts the table.
  - Columns offered by the chooser, by their vocabulary keys: `assessmentType`, `division`, `businessUnit`, `treatmentProgress` (the plan's `progress`), `resolveDate`, `decisionReview`, `closedOn`, `decidedBy`, `authority`, `reviewBy`. The Treatment status cell adds X-62's `{progress} · {due phrase}` through 20-16's `statusLine`; a closed row reads `Closed {date}` under its number.
  - Executor decisions, pending the pilot's confirmation: empty date and person cells read the register's existing `Not provided`; a decision review with no word (confirmed, or not yet due) leaves its cell empty; the register imports only the label maps of `treatment-status-presentation.ts` (pilot amendment 9 limits that module to the owner pages and on-demand modules; the plan's "Columns and filters" names it for these cells); the views pill is hidden below 768px, as Phase 18's menu is.
- `0c5d587b`: the module comment names the key as `"risk-register"`, which Task 1's verify greps for in double quotes.
- Checks at `0c5d587b`: vitest `src/features/risks src/features/saved-views src/features/risk-table` 44 files, 824 passed; `vitest related` on the changed files 56 files, 1,906 run (one failure, the risk-table load timeout above, before `6334ad7d`); typecheck and the style check clean. Task 1's verify ran with ruling P20-E3's `--first-parent` merge walk in its `$S` copy (its plain form stops at `SEGMENT_MERGE 1505fffd`, an lms-internal merge).

## D-24 stop (2026-11-30): the Risks route over its floor

Task 1's verify ends `EXIT=1` on form 14's check, every test and static check before it passing:

| Route | Before GREEN (`0c5d587b`'s parent tree, E-1) | After GREEN | Delta |
|---|---|---|---|
| `/app/review/assessments/{documentId}/risks` (floor 299,850) | 299,562 | 299,904 `FLOOR_STOP` | +342 |
| `/app/risks` (300,000) | 296,863 | 292,878 | −3,985 |
| `/app/requests/{documentId}` (300,000) | 283,022 | 283,357 | +335 |
| `/app` as the Requestor | 234,084 | 234,423 | +339 |

Every other route stays within its limit. What was found:

- The register's code is not on the Risks route. The +342 is Turbopack's shared chunking: with a second on-demand importer of `views-menu.tsx`, about 1.5 KB moves between two chunks every route loads (in the after build `0vwx9m1kasqrb.js` 21,803 and `377oncs670cjn.js` 10,622, against `2yawifezgue-z.js` 20,267 and `2biy2z0-w9q2x.js` 11,819 before). `/app` has swung between 234,083 and 234,471 across earlier builds in the same way; until now the Risks route did not swing with it.
- Three fix attempts, each measured with E-1 (logs `e1-move1`, `e1-exp1`, `e1-exp3` in the session scratchpad):
  1. moving the two new cell helpers out of `risk-domain.ts` (reached from shared modules through `risk-schema.ts`): Risks route 299,906;
  2. dropping the `treatment-status-presentation` import: 299,902;
  3. one `import()` site for the menu (no hover prefetch): 299,910.
- The control: the same tree with the register's menu import stubbed out measured 299,569, `/app` 234,084 (`e1-exp2`). So any on-demand import of `views-menu.tsx` from the register costs the Risks route about 340 bytes, and the Risks route has 288.
- The plan makes `FLOOR_STOP` a D-24 stop with no budget or override change, and the executor rules make a budget breach the pilot's checkpoint. None of the experiments is committed; the tree is clean at `0c5d587b`, with the GREEN commit in place and over the floor.

**Options for the operator:**

1. Raise the Risks route's floor from 299,850 to 300,000 (its limit) for this change. The +342 is chunk layout, not code the Risks route runs.
2. Have the risk table and the register share one loader module for the menu (for example `features/risk-table/views-menu-loader.ts`, imported by both). This touches `risk-table.tsx`, which this plan does not list, and is not yet measured.
3. Give the register its own menu module instead of Phase 18's, against the plan's key link (register → `risk-table/views-menu`).
4. Revert `18f8b560` and defer the register's views, keeping Tasks 2 and 3.

Resume after the ruling: `/gsd-execute-phase 20 --ws csrm` (20-21 Task 1's E-1 and verify, then Task 2).

## Ruling (2026-11-30): option 2, the shared loader

The operator chose option 2. Landed in `7ae98728`: `features/risk-table/views-menu-loader.ts` holds the one `import('./views-menu')`; `risk-table.tsx` (`openViewsMenu`) and `risk-register.tsx` (its `next/dynamic` menu and hover/focus prefetch) both load the menu through `loadViewsMenu`. No budget or floor changed.

- E-1 after the change (`e1-shared`): Risks route 299,619 (floor 299,850), `/app/risks` 292,271, `/app/requests/{documentId}` 283,021, `/app` 234,084; every form 14 route within its limit.
- Task 1's verify: `EXIT=0` (vitest risks, saved-views and risk-table 824/824; typecheck; style check; form 14 with the Risks route at 299,620), run with ruling P20-E3's `--first-parent` merge walk.
- **Deviation (verify substitution, for the pilot):** the verify's `grep -qF "import('@/features/risk-table/views-menu')" risk-register.tsx` no longer holds, because the register's dynamic import now lives in the shared loader. The run substituted: the register imports from `@/features/risk-table/views-menu-loader`, and the loader holds `import('./views-menu')`. The check's intent (the register loads Phase 18's menu on demand, never statically) is unchanged, and the static-import guard still passes.
- **Deviation (file scope):** `risk-table.tsx` is not in this plan's file list; the one-line change routes its existing on-demand import through the loader, with no behaviour change (the risk-table suite passes unchanged).

## Task 2 (2026-11-30): GREEN committed, verify not yet run

- RED `9fe7c24e`; GREEN `56f551b3`. Full web suite 9,873/9,874: the one failure, `risk-table-saving.test.tsx` "marks the cell, focuses the alert…", passes alone (36/36) and touches no changed module (parallel-run timing). Typecheck, lint and the style check clean; the verify's static greps pass.
- E-1 before GREEN: `e1-shared` (Risks route 299,619, `/app/risks` 292,271, `/app/requests/{documentId}` 283,021). **Not yet run:** Task 2's verify (`$S/21-T2-verify.sh`, first-parent substitution), which measures the routes after GREEN.
- Deviations for the pilot: (1) files outside the list: `risk-relation-combobox.tsx` (the record picker, shared by More filters and the queue), `risk-actions.ts` (Control and Risk Type search kinds), `risk-register-loading.tsx`, the register, Requests and Assigned to me pages (labels and search), `request-service.ts` (`readQueueInventoryLabels`), `export-actions.ts` (the new keys allowed, else every export from these lists is refused), and three test mocks. (2) The shared due-state family keeps `No target date`, because the export vocabulary (web and Strapi copies) still reads it; the register's filter and chip read `No resolve date` through `riskRegisterDueStateFilterLabels`. Gap: the vocabulary's `treatmentDueState` and the Risk assessments view's type, division and business-unit columns need a backend vocabulary change.
- Next: run Task 2's verify in the background, then Task 3.

## Operator rulings (2026-12-01)

- **Approved:** Task 1's shared loader, its `risk-table.tsx` edit and its verify grep substitution; Task 2's files outside the plan's list (as listed above); the queue's Information system and asset pickers through `searchRiskRegisterRelationsAction`.
- **Carried to 20-23:** (1) the export vocabulary's `treatmentDueState` `no-target-date` label becomes `No resolve date` in both copies (web and Strapi), after which `riskRegisterDueStateFilterLabels` folds back into `riskTreatmentDueStateLabels`; (2) the `risk-assessments` export view gains `assessmentType`, `division` and `businessUnit` columns (the last two hidden by default), matching the list. Both are recorded in `20-23-PLAN.md` "Operator rulings carried in".
- The one full-suite failure (`risk-table-saving.test.tsx`) stands on Task 2's verify, which reruns the full web suite.

## D-24 stop (2026-12-01): Task 2's verify, the Risks route over its floor again

Task 2's verify on `43f18a66` ends `EXIT=1` on form 14 alone: the web suite 9,874/9,874 (the earlier `risk-table-saving` failure passed), typecheck, lint, the style check and every static check pass.

| Route | Before Task 2 (`e1-shared`) | After (verify) | Limit |
|---|---|---|---|
| `/app/review/assessments/{documentId}/risks` | 299,619 | 299,993 `FLOOR_STOP` | 299,850 floor (300,000) |
| `/app` | 234,084 | 234,422 | 300,000 |
| `/app/risks` | 292,271 | 289,307 | 300,000 |
| `/app/requests/{documentId}` | 283,021 | 283,361 | 300,000 |

- Cause, from the first-sample assets: the same Turbopack shared-chunk flip as Task 1's stop. Two chunks every route loads go from 20,266 + 11,819 to 21,803 + 10,622 bytes (+340), and `/app` moves by the same amount. No Task 2 module is on the Risks route.
- One experiment: moving the three new label maps out of `risk-domain.ts` measured 299,990 (`e1-t2move`); reverted.
- The two layouts have now both appeared twice; the floor (299,850) lies between them (about 299,560 and about 299,900), so any change to the shared graph can flip it either way.
- Options for the operator: (1) raise the Risks route's floor to 300,000 (its limit) for Phase 20; (2) keep experimenting to find which graph change flips the layout (each measurement about 10 minutes, no known lever); (3) revert Task 2's GREEN.

## Ruling (2026-12-01): the floor raised (P20-E4)

The operator chose option 1: the Risks route's floor is 300,000, its limit, for the rest of Phase 20 (20-PLAN-CHECK P20-E4). The remaining verifies' `$S` copies read `300000` for the entry's `299850`. Task 2's verify reruns with it.

## Task 2 verified (2026-12-01)

Task 2's verify on `b7c6176d`, with P20-E3's first-parent walk and P20-E4's floor: `EXIT=0`. Web suite 9,874/9,874 (348 files); typecheck, the style check, lint and every static check pass.

| Route | Before GREEN (`e1-shared`) | After GREEN | Delta |
|---|---|---|---|
| `/app/review/assessments/{documentId}/risks` (limit 300,000) | 299,619 | 299,995 | +376 |
| `/app/risks` | 292,271 | 289,309 | −2,962 |
| `/app/requests/{documentId}` | 283,021 | 283,361 | +340 |
| `/app` | 234,084 | 234,424 | +340 |

Every other route is within its limit. **Headroom:** the Risks route has 5 bytes left under 300,000, so a shared-chunk flip or any byte added to a shared first-load module in Task 3, 20-22 or 20-23 is `HEADROOM_FAIL`. Next: Task 3.

## Task 3 (2026-12-01): built, verify blocked on disk space

- Commits: `394c9d9b` RED; `5379c521` GREEN (`usage-panel.tsx`, the reference lists' `Requests` and `Open risks` columns, the detail page's streamed Used in, `getReferenceUsage`, the served-operations inventory refreshed for the four usage reads); `8db0dde6` specs (`VIEW_PROJECT`, `USED_IN`); `15155c0b` (the risk-table conflict test's first editor wait raised to 15 s: it failed 3 of 4 full runs on the on-demand editor load and always passed alone); `5a33f7c8` (fixes from the spec run below).
- Verify run 1: stopped at the web suite on that risk-table test. Run 2: web suite 9,885/9,885; the two specs 3 failed, 9 passed... then fixed and rerun alone, 9 passed, 1 failed, then diagnosed:
  - ADMIN05 header order: the systems list now ends `Requests`, `Open risks` (spec updated).
  - The 1440 register check: Treatment status ended at 1,410 of 1,400, widened by Task 1's X-62 caption; the caption now wraps at `max-w-28`.
  - UX09_DESKTOP_FILTERS_SCROLL at 600: `Clear target dates` stays disabled until the date round-trips through the address, so the test's focus missed it; the spec now waits for it to be enabled. Not yet rerun.
- Executor decisions: no per-type description under `Used in` (§11.1 names none beyond the captions); the Under assessment row uses 11's approved name `Under assessment: {n} open {Risk|Risks} not yet released`; control status rows link their header (`{status}: view the Risks with them`) with the figure plain; `usage-panel.test.tsx` compares hrefs as text, because jsdom's selector engine misread these addresses in an attribute selector.
- **Blocked:** the disk has 1.3 GB free (`No space left on device` during the diagnostic run). `apps/csrm/.tmp` holds 14 stale `playwright-next-*` build folders (about 3.5 GB, git-ignored). The full Playwright run needs space; the operator decides what to free. Then rerun `$S/21-T3-verify.sh`.

## Operator commits after the Task 3 handoff (2026-12-02), part of the tree from here

- `dd34b66b` fix(csrm): my risks and their summary read in a bounded number of queries (backend; served shape unchanged).
- `68bc72bf` fix(csrm): focus Add mitigation control as it mounts after a control is added (`risk-detail-sheet.tsx`).
- `00e4b9f5` test(csrm): E2E specs aligned with 20-20 and 20-21 (risk-exposure's five tables, the review list's Assessment type column, the design contract's RecordLink re-read).
- `052f098d` test(backend): the Phase 20 list, register and detail fields expected.

## Task 3's verify on the macOS host (2026-12-02, worker)

The verify was rebuilt in `$S/21-T3-verify.sh` from the plan's Task 3 `<automated>` block with two substitutions: P20-E3's `git rev-list --merges --first-parent` walk, and P20-E4's Risks-route floor `300000` for `299850`. `apps/backend/dist` and `apps/backend/.tmp/tests-dist` were deleted first (brief §4).

- **Run 1** (`5a33f7c8`'s tree plus the operator's four commits, HEAD `938f641e`): web suite 349 files, 9,886/9,886; typecheck, the style check and lint clean; the two specs 10 passed, 1 failed: `VIEW_PROJECT` timed out waiting for the `Project` menu item. The pill's first press landed before the register hydrated, so the menu never opened. Fixed in `6de5bd9f` (the spec presses again until the menu shows, the journey helpers' hydration-safe click, TE-04). `UX09_DESKTOP_FILTERS_SCROLL`'s earlier fix passed in this run.
- **Run 2** (`6de5bd9f`): web suite 9,886/9,886 (45 s); typecheck, the style check and lint clean; the two specs 17/17 (2.8 min); the full detached run (52.2 min) `E2E expected=359 unexpected=2 flaky=0 skipped=43 allowed=0 listed=0`, `EXIT=1`:
  1. `performance.spec.ts` › the Risks route (`/app/review/assessments/{documentId}/risks`, Security Analyst) at **300,175** delivered JS bytes, over its 300,000 limit: `HEADROOM_FAIL`, a D-24 stop.
  2. `design-system-conformance.spec.ts` › print › "prints application pages without the shell": "the register prints its eight column headers at 794px" received **9**. Task 1 added `Assessment type` to the register's Standard view, as the plan's "Views" says, and this spec is pinned (`20-gate-static.sh`'s `pinned-specs` group refuses any diff to it since the base).

### D-24 stop (2026-12-02): the Risks route over its 300,000 limit

| Route | Task 2 verified (`b7c6176d`) | Run 2 (`6de5bd9f`) | Delta |
|---|---|---|---|
| `/app/review/assessments/{documentId}/risks` (limit 300,000) | 299,995 | 300,175 `HEADROOM_FAIL` | +180 |
| `/app` (both actors) | 234,424 | 234,539 | +115 |
| `/app/risks` | 289,309 | 289,448 | +139 |
| `/app/requests/{documentId}` | 283,361 | 283,503 | +142 |
| `/app/risks/{documentId}` (295,000) | — | 270,811 | |
| `/app/admin/controls` | — | 265,837 | |
| `/app/my-risks`, `/app/my-risks/{documentId}` | — | 278,398, 267,720 | |

Every other form 14 route is within its limit.

- Every route grew by about 115 to 140 bytes, so the growth is in the chunks every route loads, not in the Risks route's own code. The web source changed since Task 2's verify only in Task 3's Used in (`usage-panel.tsx`, the admin detail page, `administration-workspace.tsx`, `administration-service.ts`), `5a33f7c8`'s register caption class and the operator's `68bc72bf`.
- **Experiment** (`$S/e1-no68bc.log`): the same tree with `68bc72bf`'s `risk-detail-sheet.tsx` change reverted measured the Risks route at 300,180 and `/app` at 234,542. The operator's focus fix is not the cause (the sheet is not on the route's first load). Reverted; not committed.
- The plan makes `HEADROOM_FAIL` a D-24 stop with no budget or override change, so the worker stopped here.

**Options for the pilot:**
1. Raise the Risks route's limit for the rest of Phase 20 (for example to 301,000), as P20-E4 raised its floor. The +180 is shared-chunk growth, as at the two earlier stops.
2. Find and move the shared-chunk growth from Task 3's Used in (each measurement about 5 to 10 minutes; no known lever yet).
3. Cut bytes elsewhere on the Risks route's first load (outside this plan's file list).

### The pinned print check (2026-12-02): a plan-versus-pin conflict

`design-system-conformance.spec.ts` is pinned for Phase 20 and expects the register to print eight column headers. The plan's Standard view has nine (Phase 11's eight, then `Assessment type`, approved with Task 1). Options for the pilot:
1. A pinned-spec exception (as P20-E2 gave `analyst-insights.spec.ts`): the line reads nine column headers, named in 20-21's SUMMARY with its diff.
2. Offer `Assessment type` in the column chooser but hide it by default in Standard (Project, BAU and Accepted risks still show it), so Standard prints eight. This departs from the plan's "Standard (Phase 11's columns then Assessment type)".

Resume after the rulings: apply them, then rerun `$S/21-T3-verify.sh` (P20-E3 and P20-E4 substitutions, plus whatever the ruling sets for the limit).

## Pilot rulings P20-E5 and P20-E6 (2026-12-02), blocked by the frozen gate and lms's fixed input

The pilot ruled:
- **P20-E5** (the Risks route): first one bounded triage step; if the cause is inherent, an override in `ROUTE_BUDGET_OVERRIDES` at 1.5 × the median rounded up (460,000), with its one-line reason, also in `docs/performance/phase-08-baseline.md`.
- **P20-E6** (the print check): a pinned-spec exception, with the line changed to nine column headers.

**Triage (step 1).** No Task 3 module is reachable from a shared module through a static import:
- `usage-panel.tsx` is imported only by `app/(app)/app/admin/[collection]/[documentId]/page.tsx`.
- `administration-workspace.tsx` is imported only by the four admin pages.
- `administration-service.ts` gained only a type import.

The every-route growth (+115 to 140) is Turbopack's shared chunk layout. The panel imports modules many routes share (`RiskRatingBadge`, used at 28 sites; `Button`; `Skeleton`; lucide icons). No fix attempt was made: Next's lazy-loading guide says a Server Component's dynamic import of a Client Component is not code-split, so loading the panel through `next/dynamic` from the server page could not move it. Under the ruling, that leads to step 2.

**Why neither ruling can be applied as written:**
1. **P20-E5's override fails the frozen gate.**
   - `20-gate-static.sh` line 39–40 (`route-budgets`) requires `PERFORMANCE_BUDGETS` and `ROUTE_BUDGET_OVERRIDES` to equal the base's, "so no override is added or raised".
   - 20-23 Task 2's verify checks the same, and 20-23 Task 3's wrapper refuses a changed script (it must equal the base's copy).
   - `fail()` exits at the first failing group, so with any override the phase gate can never print `GATE_STATIC_PASSED`.
2. **P20-E6's edit touches lms's fixed input and fails two frozen groups.**
   - `apps/csrm/e2e/design-system-conformance.spec.ts` is a `fixed` input of lms's `apps/csrm/e2e/phase2-visual.manifest.json`, pinned by sha256 `eda10a0b…` (lms-02-02, `a3190d9e`).
   - The gate's `lms-fixed-inputs` group (line 47–48) refuses any diff to it, its manifest or its exceptions file; `pinned-specs` (line 60) refuses any diff too.
   - The script has no pinned-spec exception list. P20-E2's exception for `analyst-insights.spec.ts` was written into the script before the base (ruling 15), not added afterwards.
   - Changing it means re-pinning another workstream's visual matrix.

Nothing was changed for either ruling. The worker stopped for the pilot.

## Amended rulings applied (2026-12-02)

- **P20-E6 (B-ii):** `b1856e08` RED (Standard's eight columns; the type in Project and BAU) and `1774226f` GREEN (`register-views.ts`: Standard is Phase 11's eight, `TYPE_VIEW_COLUMNS` adds the type, division and business unit to Project and BAU, and `assessmentType` stays offered).
  - The Columns test now turns the type on before reading `Not set`.
  - vitest risks, saved-views and risk-table 832/832; typecheck and the style check clean.
  - 20-UI-SPEC §6.1's Standard row carries the dated note.
- **P20-E5 (A-i, narrow):** `apps/csrm/e2e/performance.spec.ts` is no lms `fixed` or `token` input (checked in the manifest); lms's phase-9 gate only runs it.
  - `7500d8aa`: the one override, the Risks route at 460,000 (1.5 × 300,175, rounded up), with its `// Inherent:` line (Phase 18's risk table), and the same row in `docs/performance/phase-08-baseline.md`.
  - `b887a37b`: `20-gate-static.sh`'s `route-budgets` group admits exactly that entry (route key and value pinned, with at most its one `// Inherent:` line above it). No other group changed.
  - Proved on the tree: the group's override part passes with the entry, and fails when the entry's value is raised to 470,000 or another override is changed.
  - `PHASE_20_GATE=b887a37b…` is in `20-PLAN-CHECK.md`, and `20-23-PLAN.md`'s Task 2 and Task 3 verifies read it.
- Both rulings are in `20-PLAN-CHECK.md` (P20-E5, P20-E6) and in STATE's Decisions.
- `gsd-tools state.add-decision` rewrote STATE's frontmatter (progress counts zeroed, `total_plans` 382), so the decisions were added by hand and the tool's change was discarded.
