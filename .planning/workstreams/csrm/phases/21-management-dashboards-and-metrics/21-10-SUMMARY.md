---
phase: 21-management-dashboards-and-metrics
plan: 10
subsystem: report-records-drill-down-web
status: complete
tags: [drill-down, x-72, report-records, family-z, stale-link, permission-state, report-access, server-skeleton, data-table, phone-cards, route-bytes, key-routes, full-run, tdd]
requires:
  - "21-09: getReportRecords(key, query), reportRecordsRequestSchema, recordsReportKeys, ReportRecords, StageEpisodeRecord, RoundMeasureRecord; REPORT_RECORDS_QUERY_INVALID on a 400"
  - "21-08: cycleTimesRecordsHref's link forms, the Rounds table's measure labels (roundMeasureLabels), roundsDescription, formatReportCount; /app/reports/cycle-times in KEY_ROUTES"
  - "21-07: lib/api/report-refusal-copy.ts (listFilterRefusal, ReportRefusal)"
  - "21-04: metrics-status-presentation.ts requestStageLabel; approved-copy/21-UI-SPEC.md"
provides:
  - "route /app/reports/[reportKey]/records (page.tsx, loading.tsx, error.tsx) for the cycle-times kinds"
  - "features/reports/report-records-presentation.ts: recordsPresentation, recordsRowViews, recordsTotal, recordsCleared, recordsPageHref, recordsRequestInput, reportHref, drillDownPageSizes, drillDownDefaultPageSize, drillDownLoadingLabel"
  - "features/reports/report-drill-down.tsx (server): ReportDrillDown, ReportDrillDownHeader, ReportDrillDownLayout, ReportDrillDownRefused"
  - "features/reports/report-drill-down-table.tsx ('use client', types-only imports): ReportDrillDownTable, the DataTable island"
  - "features/reports/report-drill-down-skeleton.tsx (server): ReportDrillDownSkeleton, ReportDrillDownBreadcrumb, drillDownPageClassName"
  - "features/reports/report-access.ts: canReadReports, reportsMetadataTitle, reportSessionCapabilities (moved from the report page)"
  - "lib/api/report-refusal-copy.ts: reportRecordsRefusal, staleLinkRefusal, StaleLinkRefusal, ReportRecordsRefusal"
  - "report-presentation.ts: roundMeasureLabel(measure)"
  - "KEY_ROUTES: '/app/reports/{reportKey}/records' (Security Analyst, default 300,000)"
  - "route-boundary guard: PHASE21_SERVER_BOUNDARIES with the records boundary and its [boundary, server, client] tuple"
affects: ["21-11", "21-14", "21-15", "21-17", "21-18"]
tech-stack:
  added: []
  patterns:
    - "A Server Component page that needs the DataTable passes only worded data (columns, row views, page links) to a small 'use client' island that imports types alone"
    - "The page's Suspense fallback and the route's loading boundary render one server skeleton; the fallback adds the real header and the figure's own column headers"
    - "Every report URL and every records URL reads one capability check (report-access.ts)"
key-files:
  created:
    - apps/csrm/app/(app)/app/reports/[reportKey]/records/page.tsx
    - apps/csrm/app/(app)/app/reports/[reportKey]/records/loading.tsx
    - apps/csrm/app/(app)/app/reports/[reportKey]/records/error.tsx
    - apps/csrm/src/features/reports/report-access.ts
    - apps/csrm/src/features/reports/report-records-presentation.ts
    - apps/csrm/src/features/reports/report-records-presentation.test.ts
    - apps/csrm/src/features/reports/report-drill-down.tsx
    - apps/csrm/src/features/reports/report-drill-down.test.tsx
    - apps/csrm/src/features/reports/report-drill-down-skeleton.tsx
    - apps/csrm/src/features/reports/report-drill-down-table.tsx
  modified:
    - apps/csrm/app/(app)/app/reports/[reportKey]/page.tsx
    - apps/csrm/src/features/reports/report-presentation.ts
    - apps/csrm/src/features/reports/reports-pages.test.tsx
    - apps/csrm/src/features/reports/test-fixtures.ts
    - apps/csrm/src/lib/api/report-refusal-copy.ts
    - apps/csrm/src/lib/api/report-refusal-copy.test.ts
    - apps/csrm/src/lib/performance/interface-copy-guard.test.ts
    - apps/csrm/src/lib/performance/route-boundary-client-imports.test.ts
    - apps/csrm/src/lib/performance/list-boundary-scope.test.ts
    - apps/csrm/src/lib/performance/zod-client-boundary.test.ts
    - apps/csrm/e2e/performance.spec.ts
    - apps/csrm/e2e/accessibility.spec.ts
decisions:
  - "21-10: the DataTable takes functions, so the Server Component view renders a small 'use client' island (report-drill-down-table.tsx) that receives only worded columns, row views and the page links; it imports types only (zod-free, proved by the zod guard) and joins guardedFiles (executor decision 1, pending the pilot)."
  - "21-10: a round measure's row serves one instant (21-09 executor decision 3), so measure lists show one date column: Closed (days measures, contest points), Released (acceptance rounds per release), Opened (an acceptance outcome's rounds), none for response rounds; Opened and Closed are never both shown (executor decision 2, pending the pilot)."
  - "21-10: measure nouns: response rounds and acceptance rounds per release count assessments; every other measure and an outcome list count rounds; an outcome list's titles are 'Acceptance rounds in the period', 'Acceptance rounds recalled', 'Acceptance rounds returned', its description and every measure's 'Response and acceptance rounds in the last {p} months.' (executor decision 3, pending the pilot)."
  - "21-10: the stale link (a parser refusal or a served 400) renders under the report's own header and breadcrumb (Reports › {report}), as ErrorState 'We couldn’t load these records' with Z1's sentence and the 'Back to {report}' link to the bare report; its document title is the report's own (executor decision 4, pending the pilot)."
  - "21-10: the served order's cue is the header's aria-sort=descending (Days, or the measure's value); the DataTable draws its visible chevron only for a sortable column, and the drill-down offers no other order, so no sort button is shown (executor decision 5, pending the pilot)."
  - "21-10: the cleared state shows when the served total is 0; a page past the last keeps the table with no rows and its pager (executor decision 6, pending the pilot)."
  - "21-10: the report route's [reportKey]/loading.tsx wraps the records route; it renders a server skeleton and the records route has its own boundary, so list-boundary-scope.test.ts records it with that reason rather than moving the report page into a route group (executor decision 7, pending the pilot)."
metrics:
  duration: 140min
  completed: 2026-12-04
  tasks: 3
  files: 22
estimate:
  tokens: 130000
  tasks: 3
actuals:
  tokens: 19300
  tasks: 3
  commits: 9
---


# Phase 21 Plan 10: The Figure Drill-Down, From a Stage's Median to Its Slowest Episodes Summary

`/app/reports/cycle-times/records` now opens the records behind every cycle-times figure: a stage's episodes slowest first (each opening its request, or its assessment for a round stage), a round measure's rows largest first, or an acceptance outcome's rounds. The page names the figure in its breadcrumb (`Reports › Cycle times › Intake: time in stage`) and header, states its population and window, offers `Back to Cycle times` with the period and scope, and says `{n} episodes make up this figure.` equal to the served total. The table has both densities, the identifier column as sticky row headers, pagination (5, 10, 25, 50 per page, links keeping the figure, period and scope) and phone cards. An empty list is the cleared state; a refused or stale link is Z1's sentence with `Back to Cycle times`; any 403 is the Reports permission state; a 404 the not-found page; anything else `We couldn’t load these records` with Try again. The report page and the records page decide the permission state through one `canReadReports` in `report-access.ts`. The route measures 262,694 bytes against 300,000.

## The base

Read by form 5 (21) from `21-PLAN-CHECK.md` "### The base" in every verify (`PHASE_21_BASE=4d34e541`; never copied from a summary). Every verify's base read and first-parent segment walk passed: no merge since the base.

## What was built

### Task 1 (tracer): the drill-down route renders the records and opens the slowest request
- **`report-access.ts`** (server): `reportsMetadataTitle`, `reportSessionCapabilities()` and `canReadReports()`, moved unchanged from the report page, which now imports them (its Export still reads `reports:export` from the same session capabilities).
- **`report-records-presentation.ts`** (zod-free): `recordsPresentation(key, request)` returns the breadcrumb and page title, description, record noun, columns, the sorted column, `backHref` (the report with the request's period and scope) and `metadataTitle`, all from the request so the header renders before the read. Stages: `{Stage}: time in stage`, `Times in {stage} that ended in the last {p} months, slowest first.`, columns `Request` (or `Risk assessment` for `response`, `rework`, `acceptance`) · `Title` · `Round` (round stages) · `Entered` · `Left` · `Days`. Measures: the Rounds table's label (`roundMeasureLabel`, newly exported from `report-presentation.ts`), `Response and acceptance rounds in the last {p} months.`, columns per executor decision 2. `recordsRowViews` words every cell, href and phone-card line; `recordsTotal`, `recordsCleared`, `recordsPageHref`, and `recordsRequestInput` (the address's numbers as numbers, every other value left for the shared schema to refuse).
- **`report-drill-down.tsx`** (Server Component): `ReportDrillDownHeader` (breadcrumb, `PageHeader`, the `Back to {report}` outline pill with `ArrowLeft`), `ReportDrillDownLayout` (full grid width), `ReportDrillDown` (the total line, written `… make up this figure.` in the view, then the table).
- **`report-drill-down-table.tsx`** (`'use client'`, types-only imports): the DataTable island (executor decision 1): columns from the presentation, `RecordLink` in the identifier column, `router.push` to server-computed page and page-size links, `aria-sort` descending on the served order's column, no selection, export or bulk bar.
- **`report-drill-down-skeleton.tsx`** (server, no directive, no client module): `ReportDrillDownBreadcrumb` and `ReportDrillDownSkeleton`.
- **Route files**: `records/page.tsx` (capability first, then the key, then `reportRecordsRequestSchema.safeParse`, then `getReportRecords`; metadata `{title} | IdamBox CSRM` for a reader, `Reports | IdamBox CSRM` otherwise), `records/loading.tsx` (the server skeleton), `records/error.tsx` (`ErrorState noun="these records"` under `ReportsPageHeader`).
- **Guards**: the five new shipped modules in `guardedFiles`, sorted; `PHASE21_SERVER_BOUNDARIES` directly after `PHASE18_SERVER_BOUNDARIES` with `  'app/(app)/app/reports/[reportKey]/records/loading.tsx',`, and a new `it` walking it as Phase 18's does, with the six-space-indent `[boundary, server, client]` tuple and `isClientModule` false for the skeleton. No line matching `^  \['app/` was added (`knownBoundaryImports` unchanged; the verify's `comm -13` check passed).
- **`KEY_ROUTES`** (`99c95109`, alone): `route: '/app/reports/{reportKey}/records', actor: 'Security Analyst'` on one line, title `Intake: time in stage | IdamBox CSRM`, heading `Intake: time in stage`, resolved from `/app/reports`' `Cycle times` link with `suffix: '/records?stage=intake'`, populated by the records table or the `No episodes` heading, default 300,000, no override.
- **Tracer gate**: Task 1's verify ran end to end on the committed tracer (`EXIT=0`) before Task 2's first file entered the tree.

### Task 2: the cleared state, the stale link, the permission state and family Z's drill-down refusal
- `report-refusal-copy.ts` gains `StaleLinkRefusal`, `ReportRecordsRefusal`, `staleLinkRefusal(reportTitle)` and `reportRecordsRefusal(status, reason, reportTitle)`: a 400 (reason absent or `REPORT_RECORDS_QUERY_INVALID`) → `{ kind: 'blocked', state: 'stale-link', message: 'This link doesn’t match a figure any more. Go back to {report title} and choose the figure again.', action: 'Back to {report title}' }`; any 403 → `{ kind: 'blocked', state: 'permission', message: 'You don’t have access to reports' }`; anything else → `{ kind: 'retryable' }`. `listFilterRefusal` unchanged; `refusal-copy.ts` unchanged since the base (the verify's check).
- The page: a parser refusal renders `ReportDrillDownRefused` with no read; a served 400 the same; any 403 `ReportsPageHeader` and `PermissionDeniedState area="reports"` with nothing from the body (ruling 13); a 404 `notFound()`; anything else `RetryableErrorState noun="these records"` under the figure's header. The view's cleared state (`No episodes`, `The figure has changed since you opened it.`) shows when the total is 0, with no table and no total line.
- The breadcrumb takes `title: null` for a refused link (Reports › {report}, the report as the current page).

### Task 3: the skeleton, densities and phone layout, and the full run
- `ReportDrillDownSkeleton({ columns?, header? })`: the real header (the page's Suspense fallback) or its shape (the route's boundary), the total line's bar, the controls' bar, then `Loading records` (status, visually hidden) with cards below 768px and a plain-markup table from 768px whose header row names the figure's own columns when given (`components/ui/table` is a client module, so the micro-label class is written in the module).
- The identifier column is a row header (`rowHeader`, UR-13), which the DataTable pins while the table overflows; both densities come from the DataTable's existing control; the phone card (`data-slot="drill-down-card"`) reads `{number}` and `{d} days`, the title, then `{stage or round} · Left {date}`.
- The records route joined `zod-client-boundary.test.ts`'s `routesWithoutClientValidation` (it downloads no zod) and `list-boundary-scope.test.ts`'s `knownWrappingListBoundaries` (deviation 3).

## Verification

`$S` is this worker's scratchpad `worker21/exec10`. Each verify was extracted byte for byte from the plan's `<automated>` blocks into `$S/21-10-T<k>-verify.sh` (prefixed `cd` to the repository root and `&&`; `bash -n` clean) and run detached on the committed tree; a verify passes only on its log's last line `EXIT=0`. The listener probe printed nothing in any run. Task 3's command already compares the gate with `PHASE_21_GATE`'s copy (P21-E4), so it ran unchanged.

| Run | Log | EXIT | Counts | Duration |
|---|---|---|---|---|
| E-1 before Task 1 (`ed915fa1`, before RED) | `e1-t1.log` | 0 | Playwright performance 20 passed | ~2.5 min |
| Task 1 RED | (console) | 1 | 7 failed, 657 passed (both new test files unresolved; the copy guard's five files; the boundary guard) | seconds |
| Task 1 GREEN pre-commit | (console) | 0 | 15 files, 682 passed; typecheck; style check 0 violations; lint | ~1 min |
| **Task 1 verify** | `21-10-T1.log` | **0** | vitest 15 files, 682 passed; typecheck, style, lint; performance 21 passed | 127 s |
| Task 2 RED | (console) | 1 | 13 failed, 1,621 passed | seconds |
| **Task 2 verify** | `21-10-T2.log` | **0** | vitest 22 files, 1,634 passed; typecheck, style, lint; performance 21 passed | 128 s |
| Task 3 RED | (console) | 1 | 4 failed, 22 passed (the drill-down file) | seconds |
| Task 3 web suite pre-commit | `T3-web.log`, `T3-web2.log` | 1, 0 | 2 failed (the zod and list-boundary guards, deviation 3), then 368 files, 10,312 passed | ~5 min each |
| Task 3 form 17 pre-commit | (console) | 0 | `FORM17_OK` | seconds |
| Task 3 verify, first | `21-10-T3.log` | 1 | vitest 698; suite 10,312; full run `E2E expected=371 unexpected=1 flaky=0 skipped=40 allowed=0 listed=0`, `NOT_ALLOWED desktop \| accessibility.spec.ts \| has no axe violations on phase 07 analyst surfaces` (deviation 4) | 3,247 s |
| accessibility fix, targeted | `a11y.log` | 0 | 1 passed | ~1 min |
| **Task 3 verify** | `21-10-T3b.log` | **0** | vitest 15 files, 698 passed; typecheck, style, lint; the web suite 368 files, 10,312 passed; the full run (53.0 min); form 14; form 17's two groups; the clean tree | 3,238 s |

**The full run:** `E2E expected=372 unexpected=0 flaky=0 skipped=40 allowed=0 listed=0` (the allow-list empty; no `NOT_ALLOWED`, `ALLOW_LIST_*`, `RUN_ERRORS` or `NO_TEST_PASSED`).

## Route bytes (forms 14 and 15; E-1; F-B23)

E-1 before Task 2 and Task 3 is the previous task's verify measurement on its committed GREEN: each RED test imports an export that does not exist yet, which `next build`'s type check refuses (21-04 decision 6); the code under measurement is the same.

| Route | E-1 before T1 (`ed915fa1`) | T1 verify (`99c95109`) = E-1 before T2 | T2 verify (`748cca44`) = E-1 before T3 | T3 verify (`2d19632b`) | Limit |
|---|---|---|---|---|---|
| `/app` (Requestor; Security Analyst) | 234,678 | 234,680 | 234,680 | 234,678 | 300,000 |
| `/app/requests` | 280,689 | **272,426** | 272,426 | 272,424 | 300,000 |
| `/app/requests/{documentId}` | 283,387 | 283,380 | 283,380 | 283,376 | 300,000 |
| the editor | 413,952 | 413,960 | 413,965 | 413,961 | 460,000 |
| the Risks route | 299,997 | 299,996 | 299,998 | 299,995 | 460,000 |
| `/app/risks` | 289,926 | **298,478** | 298,480 | 298,477 | 300,000 |
| `/app/risks/{documentId}` | 274,182 | 274,182 | 274,181 | 274,181 | 295,000 |
| `/app/reports/risk-exposure` | 275,186 | 275,138 | 275,139 | 275,140 | 300,000 |
| `/app/assessments/{documentId}` | 284,843 | 284,853 | 284,846 | 284,850 | 300,000 |
| `/app/my-risks` | 278,837 | 278,839 | 278,839 | 278,837 | 300,000 |
| `/app/my-risks/{documentId}` | 286,308 | 286,313 | 286,317 | 286,310 | 300,000 |
| `/app/reports/cycle-times` | 275,186 | 275,138 | 275,139 | 275,140 | 300,000 |
| `/app/reports/{reportKey}/records` | n/a | **262,598** (first figure) | 262,598 | 262,694 | 300,000 |

No route was over its limit, there was no `HEADROOM_FAIL`, and no budget or override changed. **For the pilot:** with Task 1's GREEN, Turbopack regrouped a shared chunk: `/app/risks` rose 8,552 bytes (289,926 → 298,478, 1,522 under its 300,000) and `/app/requests` fell 8,263 (280,689 → 272,426). No module of this plan is on either route; the new route shares the DataTable and its neighbours with both, which moves where the build splits them. The isolated build directory is removed after each run, so the chunk-level before/after could not be compared. Later plans that touch the register or the shared list modules start with about 1.5 KB of headroom on `/app/risks`.

Every `ROUTE_BYTES` line of the final verify:

```
ROUTE_BYTES /app as the Requestor: 234678
ROUTE_BYTES /app as the Security Analyst: 234678
ROUTE_BYTES /app/requests as the Requestor: 272424
ROUTE_BYTES /app/requests/{documentId} as the Requestor: 283376
ROUTE_BYTES /app/review/assessments/{documentId} as the Security Analyst: 413961
ROUTE_BYTES /app/review/assessments/{documentId}/risks as the Security Analyst: 299995
ROUTE_BYTES /app/risks as the Security Analyst: 298477
ROUTE_BYTES /app/risks/{documentId} as the Security Analyst: 274181
ROUTE_BYTES /app/reports/risk-exposure as the Security Analyst: 275140
ROUTE_BYTES /app/assessments/{documentId} as the Requestor: 284850
ROUTE_BYTES /app/my-risks as the Secondary Requestor: 278837
ROUTE_BYTES /app/my-risks/{documentId} as the Secondary Requestor: 286310
ROUTE_BYTES /app/reports/cycle-times as the Security Analyst: 275140
ROUTE_BYTES /app/reports/{reportKey}/records as the Security Analyst: 262694
```

**Guards moved:** `guardedFiles` +5 (`report-access.ts`, `report-drill-down-skeleton.tsx`, `report-drill-down-table.tsx`, `report-drill-down.tsx`, `report-records-presentation.ts`); `PHASE21_SERVER_BOUNDARIES` (new, one entry) and its `it`; `routesWithoutClientValidation` +1; `knownWrappingListBoundaries` +1 (`reports/[reportKey]`). `knownBoundaryImports` unchanged.

**Form 17:** the two groups, extracted from the base's copy, with the gate compared to `PHASE_21_GATE`'s copy (P21-E4), passed before the last code commit (`FORM17_OK`) and in Task 3's verify.

## Deviations from Plan

1. **[Rule 3 - Blocking] A client island for the table (`report-drill-down-table.tsx`, outside the plan's files).** `DataTable` is a `'use client'` component whose cells, phone cards and page changes are functions, which a Server Component cannot pass. The view stays a Server Component; the island receives worded columns, row views and the page links, imports types only, and joins `guardedFiles` (executor decision 1). The zod guard proves the route downloads no zod.
2. **[Plan text] `recordsPresentation(key, request)` takes no `data`,** so the header renders before the read and in the Suspense fallback; the rows come from `recordsRowViews(records, presentation)`. The total line's words come from `recordsTotal`, and the view writes `make up this figure.`, which the verify greps in `report-drill-down.tsx`. The round-measure columns follow 21-09's executed row (one instant; executor decision 2), so a measure list shows `Closed` (or `Released`/`Opened`) and `Days` or `Count`, never both `Opened` and `Closed`.
3. **[Rule 3 - Guards outside the plan's files] `zod-client-boundary.test.ts` and `list-boundary-scope.test.ts`.** Every route must be classified for zod (the records route downloads none), and the report route's `[reportKey]/loading.tsx` now wraps a child route. That boundary renders `report-detail-skeleton.tsx`, a server module, and the records route has its own boundary, so the entry carries that reason (executor decision 7) rather than moving the report page into a route group, which would move files other plans and tests name.
4. **[Rule 1 - Pre-existing failure, fixed] `accessibility.spec.ts`'s report index guard expected four cards.** 21-08 lists Cycle times fifth on `/app/reports`; no full run followed 21-08 or 21-09, so this plan's first full run met it (`NOT_ALLOWED … has no axe violations on phase 07 analyst surfaces`, 4 expected, 5 received). The count now reads the four Phase 7 reports plus `phase21IndexReports` (`2d19632b`); the scans stay Phase 7's. A targeted run passed, then the full verify passed. The spec is not pinned, not an lms fixed input and not an e2e helper.
5. **[Rule 3 - Test conformance] `reports-pages.test.tsx`** pinned `can('assessment:review'` in the report page; it now finds the check in `report-access.ts` and `canReadReports()` before `isReportKey(` in the page.
6. **[Rule 1 - Test] Task 3's phone-card test** rendered `?stage=rework` over the default intake fixture; the GREEN commit gives it the rework fixture.
7. **[Process] TDD split.** The plan places the cleared state and the refusals in Task 2 and the skeleton, densities and cards in Task 3. Task 1's GREEN therefore shipped an interim page (a refused query was the not-found page; every served error was Try again; a minimal skeleton and card), each replaced in its task's GREEN. Some Task 3 assertions (the density control) passed in RED because the DataTable already had them; the task's RED failed on the skeleton's columns, the row headers and the card.
8. **[Process] The verify scripts begin with `cd` to the repository root**; the command after it is the plan's, byte for byte.

## Executor decisions (pending the pilot)

1. The DataTable island `report-drill-down-table.tsx` (deviation 1).
2. Measure lists' one date column: `Closed` (days measures, contest points), `Released` (acceptance rounds per release), `Opened` (an outcome's rounds), none for response rounds; an outcome list has no value column and no sorted column.
3. Measure nouns and titles: response rounds and acceptance rounds per release count `assessment(s)`, every other measure and an outcome list `round(s)`; outcome titles `Acceptance rounds in the period`, `Acceptance rounds recalled`, `Acceptance rounds returned`; every measure's description `Response and acceptance rounds in the last {p} months.` (21-08's `roundsDescription`).
4. The stale link renders under the report's own header (`Reports › {report}`, the report's title and description) as `ErrorState` `We couldn’t load these records` with Z1's sentence and the `Back to {report}` link to the bare report (21-07 decision 7's form); its document title is the report's.
5. The served order's cue is `aria-sort="descending"` on its column's header; no visible chevron, since the DataTable draws one only on a sortable header and the drill-down offers no other order.
6. The cleared state shows at a total of 0; a page past the last keeps the table, empty, with its pager.
7. `list-boundary-scope.test.ts` records `reports/[reportKey]` with its reason (deviation 3).
8. A stage's description lowercases the stage label (`Times in response round that ended …`), as §5.2 writes `{stage}`.

## 21-UI-SPEC Z1 row not built (ruling 13; pilot amendment 9)

`INSIGHT_SCOPE_MISSING` (`These figures count records your role can’t read. Ask an administrator to check your Security Analyst role.`) is not built: no reason reaches the web, and any 403 shows `You don’t have access to reports` (the test proves a 403 body's message and reason never show).

## For later plans

- **21-11 / 21-14** add their kinds to `recordsPresentation` (`stageWords`/`measureWords` sit beside a new branch), `recordsRowViews`, `recordsPageHref` (their selectors), and `isRecordsReportKey` follows `recordsReportKeys`. The page, the refusal, the skeleton and the island are kind-agnostic.
- **21-17**: `Print` must not show on the records page's permission state or refused link (pilot amendment 6); the page has no Print today.
- **Route bytes:** `/app/risks` has about 1.5 KB of headroom after the chunk regrouping above; the records route measures 262,694.
- **Full runs:** the full Playwright run is green at 372 passed, 40 skipped, with the empty allow-list.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register.
- **T-21-23:** the shared `canReadReports()` runs before the key and any read, in the page and its metadata; the test proves no read for a Requestor at `cycle-times` and `nonsense`.
- **T-21-24:** `reportRecordsRequestSchema.safeParse` refuses six malformed addresses before any read (the stale-link test).
- **T-21-B9:** the boundary renders the server skeleton (boundary guard); family Z outside `refusal-copy.ts`; the records route in `KEY_ROUTES` at 300,000 measured 262,694; E-1 before each GREEN.
- **T-21-SC:** no package added.

## Commits

| Commit | Kind | Subject |
|---|---|---|
| `f57a9b2d` | RED | test(21-10): expect the drill-down page for cycle-times figures |
| `ef3eebd9` | GREEN (tracer) | feat(21-10): open the episodes and rounds behind a cycle-times figure |
| `99c95109` | route | test(21-10): measure the figure drill-down's first load |
| `8e5fec1f` | RED | test(21-10): expect the drill-down's cleared, stale, permission and error states |
| `748cca44` | GREEN | feat(21-10): explain stale and refused drill-down links |
| `4ba5841b` | RED | test(21-10): expect the drill-down's skeleton, densities and phone cards |
| `e209dc72` | GREEN | feat(21-10): give the drill-down its skeleton, densities and phone cards |
| `2d19632b` | fix | fix(21-10): count the Reports index's fifth card in the Phase 7 accessibility scan |
| (this file) | docs | docs(21-10): complete the figure drill-down plan |

## TDD Gate Compliance

Each task has a `test(21-10)` RED commit that failed for its stated reason, followed by its GREEN commit, whose pre-commit runs and verify passed. No refactor commit was needed.

## Self-Check: PASSED

Every created file exists; the eight task commits exist on `csrm`; the verify logs `21-10-T1.log`, `21-10-T2.log` and `21-10-T3b.log` end with `EXIT=0`; the tree was clean after each commit and for each verify run.
