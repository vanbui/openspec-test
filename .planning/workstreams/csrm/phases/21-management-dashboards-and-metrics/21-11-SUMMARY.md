---
phase: 21-management-dashboards-and-metrics
plan: 11
subsystem: risk-trend-report
status: complete
tags: [risk-trend, residual-rating, month-end, live-point, trend-point, drill-down, report-parameters, report-export, export-vocabulary, contract-delta, before-images, route-budget, key-routes, x-68, f-w15, tdd]
requires:
  - "21-06: createRiskTrendRepository(strapi).riskTrend({ today, period, scope }) and trendPointRecords({ point, rating, ... }), TREND_RATINGS, TrendMonth, TrendPointRecord, TrendPointFigure"
  - "21-08: REPORT_PARAMETERS (both sides), cycle-times appended to REPORT_KEYS, PHASE21_REPORT_IMAGES (ReportKey, ReportResponse, the read's parameters, the export's requestBody, ReportDefinitionListResponse), reportExportAbout's per-key period, reportSkeletonShapes, analyst-insights.spec.ts' otherSections"
  - "21-09: RECORDS_REPORT_KEYS, RECORDS_SELECTOR_KEYS, parseReportRecordsRequest, readReportRecords, ReportRecordsResponse (Phase 21's own, stripped whole), recordsReportKeys, reportRecordsRequestSchema, getReportRecords"
  - "21-10: recordsPresentation, recordsRowViews, recordsPageHref, the drill-down island report-drill-down-table.tsx, the Phase 7 accessibility scan's phase21IndexReports"
  - "21-04: RiskTrendChart (panels, now, points, hrefs from the caller), KpiTile's trend slot with KpiTileDelta, metrics-format formatMonth, approved-copy/21-UI-SPEC.md"
provides:
  - "report key risk-trend, appended sixth to REPORT_KEYS, ReportKey and reportKeys; listed before cycle-times in REPORT_DEFINITIONS and report-copy.json (ruling 15)"
  - "report-query.ts: REPORT_PARAMETERS['risk-trend'] (period and scope), REPORT_DEFAULT_PERIODS (risk-trend 12, the others 6), TREND_POINT_RATINGS, TrendPointRating; ReportRequest and ReportRecordsRequest gain risk-trend; RECORDS_REPORT_KEYS ['cycle-times', 'risk-trend']"
  - "controllers/reports.ts: computeReport's risk-trend branch through createRiskTrendRepository and riskTrendReportFigures"
  - "risk-trend-repository.ts: RiskTrendReportFigures, riskTrendReportFigures(trend, period); TrendPointRecord.releasedAt"
  - "report-records.ts: the trend-point kind (completeTrendMonth refuses the current month and a month outside the period), ServedTrendPointRecord, ServedTrendPointFigure"
  - "report-tables.ts: the residual-trend table (Open released risks by residual rating) and the About sheet's Period from the served months"
  - "specification: RiskTrendReport, TrendPointRecords, TrendPointRecord; ReportKey, ReportResponse, ReportDefinitionListResponse (maxItems 6), the read's parameters (period without a default) and the export body modified under 21-08's images; the records path takes point and rating"
  - "web: report-periods.ts REPORT_DEFAULT_PERIODS, isPeriodReportKey, reportPeriodOf; report-schema.ts riskTrendReportSchema, RiskTrendReport, RiskTrendMonth, trendPointRecordSchema, TrendPointRecord, trendPointRatings, TrendPointRating; reports.getReport.riskTrend"
  - "web: report-presentation.ts riskTrendKpiTiles (with ReportKpiTile.delta), riskTrendChartProps, riskTrendNowHref, riskTrendPointHref, riskTrendDescription, reportSectionCopy.residualTrend; risk-trend-report.tsx (RiskTrendReportView, a server component)"
  - "web: report-records-presentation.ts trend-point kind (RecordsPresentation.sortDirection, RecordsRowView.links, .ratings, card.rating, card.clampTitle); the drill-down island draws linked and rated cells"
  - "KEY_ROUTES: /app/reports/risk-trend at the default 300,000 (first figure 275,250)"
affects: ["21-14", "21-15", "21-16", "21-17", "21-18"]
tech-stack:
  added: []
  patterns:
    - "A report's default period lives in one table per side (REPORT_DEFAULT_PERIODS), beside REPORT_PARAMETERS, so a key can default to twelve months while the shared parser keeps one closed period vocabulary"
    - "A drill-down whose validity depends on today (a trend point's month) parses its form in the closed parser and checks its month against the same today in the records service, so both refusals are the one 400"
    - "The drill-down island renders worded cells plus optional links and rating badges, so a new kind needs no new client code"
key-files:
  created:
    - apps/csrm/src/features/reports/risk-trend-report.tsx
    - apps/csrm/src/features/reports/risk-trend-report.test.tsx
  modified:
    - apps/backend/src/api/csrm-analyst-insight/services/report-definitions.ts
    - apps/backend/src/api/csrm-analyst-insight/services/report-query.ts
    - apps/backend/src/api/csrm-analyst-insight/controllers/reports.ts
    - apps/backend/src/api/csrm-analyst-insight/services/report-records.ts
    - apps/backend/src/api/csrm-analyst-insight/services/risk-trend-repository.ts
    - apps/backend/src/csrm/exports/report-tables.ts
    - apps/backend/src/csrm/exports/export-vocabulary.json
    - docs/references/specification.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - apps/backend/tests/analyst-reports.integration.test.ts
    - apps/backend/tests/report-records.integration.test.ts
    - apps/backend/tests/report-records-query.unit.test.ts
    - apps/backend/tests/export-vocabulary.unit.test.ts
    - apps/backend/tests/exports.integration.test.ts
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - apps/csrm/src/features/exports/export-vocabulary.json
    - apps/csrm/src/features/exports/export-vocabulary.test.ts
    - apps/csrm/src/features/exports/export-actions.test.ts
    - apps/csrm/src/features/reports/report-copy.json
    - apps/csrm/src/features/reports/report-copy.ts
    - apps/csrm/src/features/reports/report-periods.ts
    - apps/csrm/src/features/reports/report-schema.ts
    - apps/csrm/src/features/reports/report-schema.test.ts
    - apps/csrm/src/features/reports/report-service.ts
    - apps/csrm/src/features/reports/report-service.test.ts
    - apps/csrm/src/features/reports/report-presentation.ts
    - apps/csrm/src/features/reports/report-detail.tsx
    - apps/csrm/src/features/reports/report-detail-skeleton.tsx
    - apps/csrm/src/features/reports/report-records-presentation.ts
    - apps/csrm/src/features/reports/report-records-presentation.test.ts
    - apps/csrm/src/features/reports/report-drill-down.tsx
    - apps/csrm/src/features/reports/report-drill-down-table.tsx
    - apps/csrm/src/features/reports/report-drill-down.test.tsx
    - apps/csrm/src/features/reports/test-fixtures.ts
    - apps/csrm/src/features/contract-response-parity.test.ts
    - apps/csrm/src/components/csrm/data-table.test.tsx
    - apps/csrm/src/lib/performance/interface-copy-guard.test.ts
    - "apps/csrm/app/(app)/app/reports/[reportKey]/page.tsx"
    - apps/csrm/e2e/performance.spec.ts
    - apps/csrm/e2e/analyst-insights.spec.ts
    - apps/csrm/e2e/accessibility.spec.ts
decisions:
  - "21-11: TrendPointRecord.released is the risk assessment's release instant (date-time), because §5.1 shows Released as a date; 21-06's row gains releasedAt for it. Its ratings (ratingThen, ratingNow, figure.rating) use the drill-down's vocabulary, not-rated for none (executor decision 1, pending the pilot)."
  - "21-11: TrendPointRecords.figure is { monthStart, rating, available, count }, count null and no row when the trend is not available (executor decision 2, pending the pilot)."
  - "21-11: each tile's value is the current month (the register's live count) and its delta the last complete month less the first, as the chart's panels state it; an unavailable trend's tiles read Not available with no link or delta (executor decision 3, pending the pilot)."
  - "21-11: the period parameter publishes no default on the read or the records path; its description names each key's (risk-trend 12, the others 6). The Phase 7 pin moves with it (executor decision 4, pending the pilot)."
  - "21-11: the drill-down island draws a cell's link (the Risk assessment) and a rating badge (Rating then, Rating now; Closed, Withdrawn and Not rated in words), the served order's direction (ascending by Risk number) and a three-line statement on the phone card (executor decision 5, pending the pilot)."
  - "21-11: the export's residual-trend table always has the Not rated column; its slug is the heading's, open-released-risks-by-residual-rating (executor decision 6, pending the pilot)."
  - "21-11: the chart's table caption opens with Released open Risks (the report's population), not the filter chips (executor decision 7, pending the pilot)."
metrics:
  duration: 175min
  completed: 2026-12-04
  tasks: 3
  files: 43
estimate:
  tokens: 190000
  tasks: 3
actuals:
  tokens: 37000
  tasks: 3
  commits: 8
---

# Phase 21 Plan 11: The Risk Trend Report, Each Month Opening Its Risks Summary

`GET /api/v1/reports/risk-trend` (period 12 by default or 6, with Phase 20's report scope) now serves 21-06's open released Risks by residual rating at the end of each complete UTC month and the current month to date from the register's live count, or `available: false` with no month when the trend exceeds its caps; `GET /api/v1/reports/risk-trend/records?point=&rating=` lists the Risks counted at a past month's end with their rating then and now, sorted by Risk number, its total the point under the same scope; the current month and a month outside the period are 400 `REPORT_RECORDS_QUERY_INVALID`. The trend exports as `Open released risks by residual rating`. The Risk trend page shows `Released open Risks`, `Critical residual` and `High residual` with their deltas since the first month, then X-68's small multiples with one table: `now` figures and the current month open `/app/risks?state=open&stage=released&residualRating={rating}` with the scope (Not rated as `residualRating=none`), past months open their Risks. Each past point's drill-down titles itself `{Rating} at the end of {Month Year}` and lists its Risks with badges, each opening its Risk and its risk assessment. `/app/reports/risk-trend` measures 275,250 bytes against 300,000.

## The base

Read by form 5 (21) from `21-PLAN-CHECK.md` "### The base" in every verify (`PHASE_21_BASE=4d34e541`; never copied from a summary). Every verify's base read and first-parent segment walk passed: no merge since the base.

## What was built

### Task 1 (tracer): the trend, a past point's Risks and the export, from Strapi through the typed layer
- **Key and order (ruling 15).** `REPORT_KEYS`, the specification's `ReportKey` and the web's `reportKeys` read the four, `cycle-times`, `risk-trend`; `REPORT_DEFINITIONS` and `report-copy.json` (the index's and `GET /api/v1/reports`' display order) read the four, `risk-trend`, `cycle-times`. Title `Risk trend`, description `Released open Risks by residual rating at the end of each month, with the Risks behind each point.`, metadata `Risk Trend Report | IdamBox CSRM`.
- **Parameters (F-B16).** `REPORT_PARAMETERS['risk-trend']` takes the period and the scope on both sides; `REPORT_DEFAULT_PERIODS` gives risk-trend `TREND_DEFAULT_PERIOD` (12) and the others 6, read by the report parser and the records parser alike; the web mirror has the same table, `isPeriodReportKey` and `reportPeriodOf`.
- **Computation.** `computeReport`'s `risk-trend` branch calls `createRiskTrendRepository(strapi).riskTrend({ today, period, scope })` and serves `riskTrendReportFigures` (`{ period, available, months }`, months empty when not available; no scope echoed).
- **Records (D-14, D-26).** `RECORDS_REPORT_KEYS` gains `risk-trend` with selectors `point` (`YYYY-MM`) and `rating` (`Critical`, `High`, `Moderate`, `Low`, `not-rated`), each once and both required; `readReportRecords` checks the point is a complete month of `throughputMonths(today, period)` (`completeTrendMonth`; otherwise the drill-down's 400), then reads 21-06's `trendPointRecords` (rating `not-rated` → `notRated`) and serves `{ kind: "trend-point", figure: { monthStart, rating, available, count }, rows }`, each row `{ riskDocumentId, riskNumber, riskStatement, assessmentDocumentId, assessmentNumber, ratingThen, ratingNow, ratingNowState, released }`.
- **Export (D-19).** Table `residual-trend`, heading `Open released risks by residual rating`, columns `Month` · `Critical` · `High` · `Moderate` · `Low` · `Not rated` · `Total`, months oldest first with `{Month Year} (to date)`; the About sheet's Period is `{p} months, {first} to {last}` from the served months (`{p} months` alone when not available). Both vocabulary copies byte-identical (`cmp`).
- **Web typed layer.** `riskTrendReportSchema` and `trendPointRecordsSchema` (closed, the contract's bounds), `reports.getReport.riskTrend` (registered with the parity guard and the parity inventory's held labels), `reportRecordsRequestSchema` taking point and rating for risk-trend only. `exportReportAction` needed no change: it reads the parameter table and refuses anything else.
- **analyst-insights.spec.ts** gains the `risk-trend` row (`tiles: 3`, `otherSections: ['Open released risks by residual rating']`: the section's table carries the trend's own caption); the Phase 7 accessibility scan's `phase21IndexReports` reads `['Risk trend', 'Cycle times']` (the brief's note from 21-10).
- **Interim (replaced in Tasks 2 and 3).** The trend's tiles were `[]`, its section `null` and its drill-down rows `[]`, so the typed layer compiled.
- **Tracer gate.** Task 1's verify ran end to end on the committed tracer (`EXIT=0`) before Task 2's first file entered the tree.

### Task 2: the Risk trend page
- `riskTrendKpiTiles`: `Released open Risks` (supporting `Released Risks only`, → `/app/risks?state=open&stage=released`), `Critical residual` and `High residual` (supporting `Released open Risks`, → the same with `residualRating`), each valued at the current month and carrying `delta` (last complete month less the first, `since {Month Year}`), drawn by `ReportDetailFrame` with `KpiTileDelta` in the tile's reserved delta position; the scope is added by `reportKpiTiles`.
- `riskTrendChartProps`: the five panels in rating order (`RiskTrendChart` shows Not rated only when above zero), `now` and current-month points → `riskTrendNowHref` (`residualRating=none` for Not rated, F-W15), past points → `riskTrendPointHref` (`/app/reports/risk-trend/records?point={YYYY-MM}&rating={rating}&period={p}` plus the scope, `not-rated` for Not rated); `null` when not available.
- `RiskTrendReportView` (server, no directive, no client island): one `ReportSection` `Open released risks by residual rating`, description `Released open Risks at each month end, last {p} months.`, holding the chart, or `Not available` with the description and no table. Zero months render panels and a table of zeros.
- The report page reads twelve months by default for the trend (`reportPeriodOf`), so the period control holds `12 months` and Export sends `period: '12'`. The page keeps `Computed from current records as at {date}.` (pilot amendment 11); `report-presentation.ts` and `report-detail.tsx` hold no `Computed from recorded history` (the verify's check).
- `risk-trend-report.tsx` joined `guardedFiles`; its copy is 21-UI-SPEC's (`approved-copy/21-UI-SPEC.md`, unchanged).
- **`/app/reports/risk-trend`** joined `KeyRoute` and `KEY_ROUTES` alone (`48ab5ac4`), actor Security Analyst, title `Risk Trend Report | IdamBox CSRM`, heading `Risk trend`, `populated` the report section's table, default budget, no override; then measured.

### Task 3: a past point's drill-down
- `recordsPresentation('risk-trend', { point, rating, ... })`: title and breadcrumb `{Rating} at the end of {Month Year}`, description `Released Risks that were open and rated {Rating} at the end of {Month Year}, with their rating now.`, noun `Risk`, columns `Risk` · `Risk statement` · `Risk assessment` · `Rating then` · `Rating now` · `Released`, `sortedColumn: 'record'` with `sortDirection: 'ascending'`, back link `/app/reports/risk-trend` with the request's period and scope (a missing period reads the trend's 12).
- `recordsRowViews`: each Risk opens `/app/risks/{documentId}`; the assessment cell links `/app/review/assessments/{documentId}`; `Rating then`/`Rating now` are badges where rated, `Not rated` in words, `Closed` (X-63) or `Withdrawn` (X-27) now in words; `Released` the date; the phone card shows the number and the rating-now badge (or its word), the statement clamped to three lines, and `Then {Rating} · Released {date}`. `recordsPageHref` keeps point and rating.
- The island (`report-drill-down-table.tsx`) draws a row's links and rating badges and the served direction; `report-drill-down.tsx` passes `sortDirection`. Its header cue reads `aria-sort="ascending"` on `Risk`.

## Contract delta and before-images (form 7 (21); F-B4)

- `PHASE21_CONTRACT_DELTA.schemas` gains `RiskTrendReport`, `TrendPointRecords`, `TrendPointRecord`. No path, parameter, response, Function or grant.
- **Before-image decisions, each of the five modified base keys:** `/components/schemas/ReportKey`, `/components/schemas/ReportResponse`, `/components/schemas/ReportDefinitionListResponse`, `/paths/~1v1~1reports~1{reportKey}/get/parameters` and `/paths/~1v1~1reports~1{reportKey}~1export/post/requestBody` were all imaged by 21-08 (`PHASE21_REPORT_IMAGES`, from `PHASE_21_BASE`); none is written here, and `phase21-contract-before.json` is unchanged. The verify proved each has exactly one image equal to its base node (no `BEFORE_IMAGE_MISSING_OR_DRIFTED`). `ReportRecordsResponse` and the records path are 21-09's own keys, stripped whole: no image.
- The contract change was its own commit (`fbd8d091`) before any Strapi run read it (X6).
- **Positive Phase 21 pins** (a new test): the sixth key, the union's last branch and mapping, the index's maxItems 6, the three components closed and fully required, the month item, the trend ratings and states, `released` a date-time, the read's parameter names unchanged, its period without a default naming both defaults, every parameter and the export body naming risk-trend, the records path's `point` pattern and `rating` enum.
- **Pins that moved:** Phase 7's report test compares `REPORT_DEFINITIONS` with `REPORT_KEYS` as sets (the plan's rule), its `reportComponents` gains `risk-trend`, and its period pin drops `default: 6` for the description naming `TREND_DEFAULT_PERIOD` and `THROUGHPUT_DEFAULT_PERIOD`; 21-08's pins read the fifth place (`slice(0, 5)`, `oneOf[4]`) and the index bound as `ReportKey.enum.length`; 21-09's records pins add `point` and `rating` and the third union member.
- `USER_BEARER_OPERATION_COUNT` 129 and both digests unchanged; the 19.1, 17, 17.1, 17.2, 18 and 20 delta blocks and fixtures and `phase20-contract-after.json` unchanged since the base; BX-13's pin of the read's parameters holds through the 21 strip (the verify's checks and the contract test).

## Verification

`$S` is this worker's scratchpad `worker21/exec11`. Each verify was extracted byte for byte from the plan's `<automated>` blocks into `$S/21-11-T<k>-verify.sh` (a leading `cd` to the repository root; `bash -n` clean) and run detached on the committed tree; a verify passes only on its log's last line `EXIT=0`. The listener probe printed nothing in any run. Task 3's command already compares the gate with `PHASE_21_GATE`'s copy (P21-E4), so it ran unchanged.

| Run | Log | EXIT | Counts | Duration |
|---|---|---|---|---|
| E-1 before Task 1 (`46cb2732`, clean) | `e1-t1.log` | 0 | Playwright performance 21 passed | ~2.5 min |
| Task 1 RED (web) | (console) | 1 | 10 failed, 446 passed | seconds |
| Task 1 RED (Strapi) | `T1-red.log` | 1 | 153/142/11/0 (index six and order, the 400s, the trend read, the delta and pins, the vocabulary, the export, the records) | ~6 min |
| Task 1 GREEN pre-commit (contract committed) | `T1-green.log` | 0 | targeted 9 files 172/172/0/0; guards 86 files 2,010/1,998/0/12 | ~15 min |
| **Task 1 verify** | `21-11-T1.log` | **0** | web 21 files, 1,278; targeted 166/166/0/0; guards 2,010/1,998/0/12 | 842 s |
| E-1 before Task 2 (`a7e91816`, clean, before RED) | `e1-t2.log` | 0 | performance 21 passed | ~2.5 min |
| Task 2 RED | (console) | 1 | 10 failed (the page's 8, the copy guard's 2) | seconds |
| Task 2 GREEN pre-commit | (console) | 0 | reports and copy guard 700; `src/lib` and `src/app` 3,657; typecheck, style 0 violations, lint | ~2 min |
| **Task 2 verify** | `21-11-T2.log` | **0** | vitest 15 files, 700; typecheck, style, lint; performance 22 passed | 132 s |
| Task 3 RED | (console) | 1 | 6 failed, 35 passed | seconds |
| Task 3 web suite pre-commit | `T3-web.log`, `T3-web2.log` | 1, 0 | 1 failed (the DataTable phone-card guard, deviation 6), then 369 files, 10,336 passed | ~5 min each |
| Task 3 form 17 pre-commit | (console) | 0 | `FORM17_OK` | seconds |
| **Task 3 verify** | `21-11-T3.log` | **0** | vitest 15 files, 707; typecheck, style, lint; the web suite 369 files, 10,336; performance 22 passed; form 17's two groups | 181 s |

**The guards moved (form 6b).** The computed list is 86 files (84 found plus both `iam-write-discipline` files), unchanged in membership. Its tests rose from 2,005 at 21-09's end to 2,010: `contract-catalogue.integration`'s new 21-11 pin test (+1), `export-vocabulary.unit`'s risk-trend table (+1), `report-records.integration`'s two trend tests (+2) and `analyst-reports.integration`'s trend test (+1). `released-read-ownership-scan.unit`, `active-risk-readers.unit` (the trend's readers unchanged: `applyActiveRisk` on Read 1), `analyst-insights.unit`, `lms-transport-identity.unit` and both `iam-write-discipline` files passed in every run. No guard source changed. `report-records-query.unit` (not a guard) was run in the pre-commit list after its conformance edit: 2 tests changed, 1 added.

## Route bytes (forms 14 and 15; E-1; F-B23)

E-1 before Task 3 is Task 2's verify measurement on its committed GREEN: the Task 3 RED test changes the fixtures' types and imports a fixture the page would refuse, which `next build`'s type check reads (21-04 decision 6); the code under measurement is the same.

| Route | E-1 before T1 (`46cb2732`) | E-1 before T2 (`a7e91816`) | T2 verify (`48ab5ac4`) = E-1 before T3 | T3 verify (`5c1ef2de`) | Limit |
|---|---|---|---|---|---|
| `/app` (Requestor; Security Analyst) | 234,681 | 234,682 | 234,679 | 234,680 | 300,000 |
| `/app/requests` | 272,427 | 272,437 | 272,434 | 272,435 | 300,000 |
| `/app/requests/{documentId}` | 283,390 | 283,379 | 283,384 | 283,386 | 300,000 |
| the editor | 413,970 | 413,970 | 413,967 | 413,965 | 460,000 |
| the Risks route | 299,995 | 299,999 | 299,995 | 299,998 | 460,000 |
| `/app/risks` | 298,479 | 298,486 | 298,482 | 298,484 | 300,000 |
| `/app/risks/{documentId}` | 274,179 | 274,187 | 274,180 | 274,184 | 295,000 |
| `/app/reports/risk-exposure` | 275,141 | 275,194 (+53) | 275,250 (+56) | 275,247 | 300,000 |
| `/app/assessments/{documentId}` | 284,848 | 284,859 | 284,853 | 284,851 | 300,000 |
| `/app/my-risks` | 278,840 | 278,841 | 278,838 | 278,839 | 300,000 |
| `/app/my-risks/{documentId}` | 286,313 | 286,314 | 286,311 | 286,308 | 300,000 |
| `/app/reports/cycle-times` | 275,141 | 275,194 | 275,250 | 275,247 | 300,000 |
| `/app/reports/{reportKey}/records` | 262,697 | 262,698 | 262,695 | **263,850 (+1,155)** | 300,000 |
| `/app/reports/risk-trend` | n/a | n/a | **275,250** (first figure) | 275,247 | 300,000 |

No route was over its limit, there was no `HEADROOM_FAIL`, and no budget or override changed. **`/app/risks` did not move** (298,479 → 298,484, build-to-build variation; no module of this plan is on it), so the brief's ~1.5 KB headroom warning stands for later plans. The report routes grew 109 bytes over the plan (the trend's schema and presentation in the shared report modules), and the records route 1,155 (the island's rating badge and its icons). Every `ROUTE_BYTES` line of the final verify:

```
ROUTE_BYTES /app as the Requestor: 234680
ROUTE_BYTES /app as the Security Analyst: 234680
ROUTE_BYTES /app/requests as the Requestor: 272435
ROUTE_BYTES /app/requests/{documentId} as the Requestor: 283386
ROUTE_BYTES /app/review/assessments/{documentId} as the Security Analyst: 413965
ROUTE_BYTES /app/review/assessments/{documentId}/risks as the Security Analyst: 299998
ROUTE_BYTES /app/risks as the Security Analyst: 298484
ROUTE_BYTES /app/risks/{documentId} as the Security Analyst: 274184
ROUTE_BYTES /app/reports/risk-exposure as the Security Analyst: 275247
ROUTE_BYTES /app/assessments/{documentId} as the Requestor: 284851
ROUTE_BYTES /app/my-risks as the Secondary Requestor: 278839
ROUTE_BYTES /app/my-risks/{documentId} as the Secondary Requestor: 286308
ROUTE_BYTES /app/reports/cycle-times as the Security Analyst: 275247
ROUTE_BYTES /app/reports/{reportKey}/records as the Security Analyst: 263850
ROUTE_BYTES /app/reports/risk-trend as the Security Analyst: 275247
```

**Form 17:** the two groups, extracted from the base's copy, with the gate compared to `PHASE_21_GATE`'s copy (P21-E4), passed before the last code commit (`FORM17_OK`) and in Task 3's verify.

## Deviations from Plan

1. **[Rule 3 - Contract pins] Earlier pins on the five modified keys move with them.** Phase 7's report test pinned the read's `period` schema with `default: 6` and the definitions in `REPORT_KEYS` order; it now pins no default with the description naming both defaults, and compares the definitions as sets (the plan's rule); 21-08's and 21-09's positive pins read their own place in the grown enum, union and parameter list. Values only; every strip and digest test unchanged.
2. **[Rule 2 - Shape] The Released date.** §5.1's `Released` column and the card's `Released {date}` need a date, which 21-06's row did not carry (`released: true`): `TrendPointRecord` gains `releasedAt` (the assessment's approval instant) and `risk-trend-repository.ts` gains `RiskTrendReportFigures`/`riskTrendReportFigures` (a file outside the plan; executor decision 1).
3. **[Rule 3 - Design] The point's month is checked in the records service**, not the parser: the parser has no today. `parseReportRecordsRequest` refuses a malformed point or rating; `readReportRecords` refuses the current month or one outside the period with the same `ReportRecordsQueryError`, so every refusal is the one 400.
4. **[Rule 3 - Default period] One table of default periods per side** (`REPORT_DEFAULT_PERIODS`), read by the report and records parsers and by the page (`reportPeriodOf` in `page.tsx`, outside the plan's files), so the trend's absent period is 12 everywhere while `REPORT_PARAMETERS` keeps its shape. The records path's period also publishes no default (21-09's own key).
5. **[Rule 2 - UI] The drill-down island draws links and badges** (`report-drill-down-table.tsx`, `report-drill-down.tsx`, outside Task 3's files): §5.1's `Risk assessment` is a `RecordLink` and `Rating then`/`Rating now` are badges, which worded cells alone could not show; the served order's cue reads ascending. A page test (`report-drill-down.test.tsx`) proves them (executor decision 5).
6. **[Rule 3 - Guard] `data-table.test.tsx`'s phone-card rows** list every card row that puts a number beside a badge; the trend card does, so the list gains `report-drill-down-table.tsx` (it already wraps, as the guard's other tests require).
7. **[Rule 1 - Test] Task 3's RED test named High `2 of 4` and Moderate `3 of 4`**; the badge reads High `3 of 4` and Moderate `2 of 4`. Corrected in the GREEN commit.
8. **[Rule 3 - Test conformance] Files outside the plan:** `report-records-query.unit.test.ts` (two keys now have drill-downs; a trend-point parse test added), `exports.integration.test.ts` (the export tests sit beside 21-08's), `report-schema.test.ts` (copy order vs key order, the sixth branch), `contract-response-parity.test.ts` (the held label), `test-fixtures.ts` (the trend fixtures), `report-detail-skeleton.tsx` (`reportSkeletonShapes`), `accessibility.spec.ts` (the index's sixth card, the brief's 21-10 note). None is pinned, an lms fixed input or an e2e helper.
9. **[Process] The contract commit is its own** (`fbd8d091`, spec and generated types; X6), between RED and GREEN, as 21-08 did; the delta's test was committed in RED.
10. **[Process] Interim stubs in Task 1** (tiles `[]`, section `null`, drill-down rows `[]`) so the typed layer compiled; each was replaced in its task's GREEN.
11. **[Process] The verify scripts begin with `cd` to the repository root**; the command after it is the plan's, byte for byte.

## Executor decisions (pending the pilot)

1. `TrendPointRecord.released` is the release instant (date-time); `ratingThen`, `ratingNow` and `figure.rating` use the drill-down's vocabulary (`not-rated`).
2. `TrendPointRecords.figure` = `{ monthStart, rating, available, count }`, `count` null and no row when the trend is not available.
3. A tile's value is the current month (the live count); its delta the last complete month less the first, as the panels' (21-04 decision 6); an unavailable trend's tiles read `Not available` with no link or delta.
4. The read's and the records path's `period` publish no default; each description names risk-trend 12 and the others 6.
5. The drill-down island's links, rating badges, ascending cue and three-line statement (deviation 5); `Not rated`, `Closed` and `Withdrawn` stay words.
6. The export's `residual-trend` table always has `Not rated`; its slug is `open-released-risks-by-residual-rating`; months use the export's long form (`September 2026`, `December 2026 (to date)`).
7. The chart's table caption opens with `Released open Risks` (the population), not the scope chips.
8. The unavailable section shows its scope line and `Not available` in `--color-text-secondary`, with no table.

## For later plans

- **21-14** appends `ai-assistance` after `risk-trend` in `REPORT_KEYS`, `ReportKey`, `reportKeys`, both `REPORT_PARAMETERS` tables and, if it takes a period, both `REPORT_DEFAULT_PERIODS`; `ReportDefinitionListResponse.maxItems` 7 (already imaged); `reportSkeletonShapes`; the vocabulary pins; `analyst-insights.spec.ts`; `phase21IndexReports`; Phase 7's `reportComponents`; 21-08's and this plan's positive pins read their place. Its records kind joins `RECORDS_SELECTOR_KEYS`, the request schema's superRefine, `recordsPresentation` and `recordsRowViews`; the island already draws links and badges.
- **21-17** (leadership view) reads the trend through `getReport('risk-trend', { period: 12 })` and draws it with `riskTrendChartProps`, `riskTrendKpiTiles` (via `reportKpiTiles`, with `delta`) and `riskTrendDescription`; the `now` and point hrefs keep the page's scope.
- **Route bytes:** `/app/risks` 298,484 (about 1.5 KB of headroom, unchanged by this plan); the report routes 275,247; the records route 263,850.
- **Strapi:** a trend point's month is checked against today in `readReportRecords`; `TREND_POINT_RATINGS` is the drill-down's rating vocabulary.

## Known Stubs

None. Task 1's interim stubs were replaced in Tasks 2 and 3.

## Threat Flags

None beyond the plan's register.
- **T-21-25:** Jane, Riley and the service agent are 403 on the report (the read's refusal matrix and `exports.integration`), its records (the records refusal matrix) and its export.
- **T-21-26:** the trend reads 21-06's predicates; the fixtures include a withdrawn Risk and one under assessment that never count, in the read and the records alike.
- **T-21-C1:** `?period=9`, a repeated period, `point`/`rating` on the read, an unknown type, an empty division, and on the records a malformed, current or out-of-period point, an unknown or lowercase rating, a lone point or rating and a cycle-times selector are each refused, in the read, the records and the export.
- **T-21-C2:** the five modified base keys keep 21-08's base images; 129 and both digests unchanged; BX-13 through the 21 strip.
- **T-21-SC:** no package added.

## Commits

| Commit | Kind | Subject |
|---|---|---|
| `badd8cff` | RED | test(21-11): expect the risk trend and its point records served |
| `fbd8d091` | contract | docs(21-11): publish the risk-trend report key, its trend-point records and their parameters |
| `a7e91816` | GREEN (tracer) | feat(21-11): serve the residual-rating trend and the risks behind each month |
| `509c6d91` | RED | test(21-11): expect the Risk trend page |
| `8b3c8fa6` | GREEN | feat(21-11): show open released risks by residual rating over time |
| `48ab5ac4` | route | test(21-11): measure the Risk trend report's first load |
| `39201569` | RED | test(21-11): expect the trend point's drill-down |
| `5c1ef2de` | GREEN | feat(21-11): open the risks behind a past trend point |
| (this file) | docs | docs(21-11): complete the risk trend report plan |

## TDD Gate Compliance

Each task has a `test(21-11)` RED commit that failed for its stated reason, followed by its GREEN commit, whose pre-commit runs and verify passed. No refactor commit was needed.

## Self-Check: PASSED

Every created file exists; the eight task commits exist on `csrm`; the verify logs `21-11-T1.log`, `21-11-T2.log` and `21-11-T3.log` end with `EXIT=0`; the tree was clean after each commit and for each verify run.
