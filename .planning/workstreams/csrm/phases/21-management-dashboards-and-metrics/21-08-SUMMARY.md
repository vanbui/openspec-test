---
phase: 21-management-dashboards-and-metrics
plan: 08
subsystem: cycle-times-report
status: complete
tags: [cycle-times, report-parameters, time-to-release, throughput-medians, queue-ageing, report-export, export-vocabulary, contract-delta, before-images, route-budget, client-island, tdd]
requires:
  - "21-06: createCycleTimesRepository(strapi).cycleTimes({ today, period, scope, viewerId }) and CycleTimesFigures; timeToReleaseSample(connection, { periodStart, periodEnd, scope, assessmentType? }); assessmentsInScope, releasedAssessments; 21-06 executor decision 1 (an unrecorded open request is in no stage row)"
  - "21-07: the queue's stage, ageBand and assignee=me filters (each ageing cell opens an equal queue); the requestStage and ageBand vocabulary families; PHASE21_CONTRACT_DELTA, phase21-contract-before.json with five images, PHASE21_QUEUE_IMAGES; BX-13 read through both 21 strips"
  - "21-04: metrics-format.ts (formatSampleLine, formatPercentileShortfall, formatFallbackLine, formatHistoryLine, formatStatisticDays, ageBands, ageBandLabel), metrics-status-presentation.ts (requestStageLabel), BarChart, KpiTile"
  - "collection-scope.ts: reviewQueueViewer(state) and AssessmentRequestQueryError"
provides:
  - "report key cycle-times, fifth (REPORT_KEYS, REPORT_DEFINITIONS, report-copy.json, reportKeys)"
  - "report-query.ts: REPORT_PARAMETERS (Strapi) driving parseReportRequest and so parseReportExportBody; ReportRequest gains { key: cycle-times; period; scope }"
  - "controllers/reports.ts: computeReport(request, today, viewer) with reviewQueueViewer(ctx.state) in get and export; AssessmentRequestQueryError maps to the insight 403"
  - "report-repository.ts: cycleTimesReportFigures (the served projection), CycleTimesReportFigures, ServedReportScope; assessmentThroughput's two medians read timeToReleaseSample"
  - "report-tables.ts: the cycle-times tables (time-in-each-stage, slowest-items, rounds, queue-ageing) and the About sheet's Period for every key whose REPORT_PARAMETERS entry takes a period"
  - "specification: CycleTimesReport, TimeToRelease, StageTimes, SlowestItem, RoundMeasure, AcceptanceRoundOutcomes, QueueAgeing, AgeingTable, AgeingRow; ReportKey, ReportResponse, ReportDefinitionListResponse (maxItems 5), the read's parameter and the export's body descriptions; MedianDaysToRelease and AssessmentThroughputReport descriptions"
  - "phase21-contract-before.json: seven more images (12 in all): ReportKey, ReportResponse, the report read's parameters, the export's requestBody, ReportDefinitionListResponse, MedianDaysToRelease, AssessmentThroughputReport (PHASE21_REPORT_IMAGES)"
  - "web: report-periods.ts REPORT_PARAMETERS (zod-free mirror), PeriodReportKey, ScopedReportKey; cycleTimesReportSchema and its parts (CycleTimesReport, StageTimes, SlowestItem, RoundMeasure, AgeingTable types); reports.getReport.cycleTimes; reportRequestSchema built from the table"
  - "web: report-presentation.ts cycle-times tiles, cycleTimesHistoryLine, reportPeriodStart, overTenWorkingDays, cycleTimesRecordsHref, stageTimesRows, stageTimeBars, stageTimesScaleMax, hasStageTimes, noStageTimesYet, slowestItemViews, roundMeasureRows, acceptanceOutcomeParts, queueAgeingViews (AgeingTableView, AgeingRowView, AgeingCellView); ReportEmptyCopy.title"
  - "web: cycle-times-report.tsx (CycleTimesReportView), queue-ageing.tsx (QueueAgeing, a zod-free client island), report-detail-skeleton.tsx (the report route's breadcrumb and skeletons)"
  - "KEY_ROUTES: /app/reports/cycle-times at the default 300,000"
affects: ["21-09", "21-10", "21-11", "21-14", "21-15", "21-16", "21-17", "21-18"]
tech-stack:
  added: []
  patterns:
    - "One parameter table per side (REPORT_PARAMETERS in report-query.ts and its zod-free web mirror) decides which report takes the period and the scope, for the read, the export and the page"
    - "A served report echoes every scope key, null where not given, because the mounted spec walk demands every published property"
    - "A route's loading boundary takes its skeletons from a module that reaches no report view, so a new client island in a view never joins the boundary's chunk group"
key-files:
  created:
    - apps/csrm/src/features/reports/cycle-times-report.tsx
    - apps/csrm/src/features/reports/cycle-times-report.test.tsx
    - apps/csrm/src/features/reports/queue-ageing.tsx
    - apps/csrm/src/features/reports/queue-ageing.test.tsx
    - apps/csrm/src/features/reports/report-detail-skeleton.tsx
    - apps/csrm/src/features/reports/test-fixtures.ts
  modified:
    - apps/backend/src/api/csrm-analyst-insight/services/report-definitions.ts
    - apps/backend/src/api/csrm-analyst-insight/services/report-query.ts
    - apps/backend/src/api/csrm-analyst-insight/controllers/reports.ts
    - apps/backend/src/api/csrm-analyst-insight/services/report-repository.ts
    - apps/backend/src/csrm/exports/report-tables.ts
    - apps/backend/src/csrm/exports/export-vocabulary.json
    - docs/references/specification.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - apps/backend/tests/fixtures/phase21-contract-before.json
    - apps/backend/tests/analyst-reports.integration.test.ts
    - apps/backend/tests/export-vocabulary.unit.test.ts
    - apps/backend/tests/exports.integration.test.ts
    - apps/csrm/src/features/exports/export-vocabulary.json
    - apps/csrm/src/features/exports/export-vocabulary.test.ts
    - apps/csrm/src/features/exports/export-actions.ts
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
    - apps/csrm/src/features/reports/report-section.tsx
    - apps/csrm/src/features/contract-response-parity.test.ts
    - apps/csrm/app/(app)/app/reports/[reportKey]/page.tsx
    - apps/csrm/app/(app)/app/reports/[reportKey]/loading.tsx
    - apps/csrm/src/lib/performance/interface-copy-guard.test.ts
    - apps/csrm/src/lib/performance/route-boundary-client-imports.test.ts
    - apps/csrm/e2e/performance.spec.ts
    - apps/csrm/e2e/analyst-insights.spec.ts
decisions:
  - "21-08: CycleTimesReport.scope serves all three keys (assessmentType, division, businessUnit), null where not given, because the mounted test's spec walk requires every published property present (executor decision 1, pending the pilot)."
  - "21-08: RoundMeasure carries truncated beside the plan's five keys, as 21-06's RoundMeasureFigure does, so a capped measure states Newest 5,000 only (§2.3) (executor decision 2, pending the pilot)."
  - "21-08: ReportDefinitionListResponse's maxItems rises to 5 (Phase 7's pin ties it to REPORT_KEYS), a fifth before-image beside the plan's four (executor decision 3, pending the pilot)."
  - "21-08: the export's Queue ageing table is the team's (the page's default), with a Not recorded row for total less the stage rows; Rounds exports the six measures without the outcome line (executor decision 4, pending the pilot)."
  - "21-08: the report route's loading boundary takes its skeletons from report-detail-skeleton.tsx, so it reaches no client feature module; two known-list entries leave route-boundary-client-imports.test.ts (executor decision 5, pending the pilot)."
  - "21-08: the median and 90th percentile tiles open the period's released Risk Assessments (approvedFrom the period's first day, computed by reportPeriodStart, to today); a statistic with no value is not a link (executor decision 6, pending the pilot)."
  - "21-08: the history line is stated once, above the sections; the Queue ageing widget takes history null on the report page (executor decision 7, pending the pilot)."
  - "21-08: Rounds' description reads 'Response and acceptance rounds in the last {p} months.', composed from approved terms; Slowest items reuses 'Stages completed in the last {p} months.' (executor decision 8, pending the pilot)."
metrics:
  duration: 205min
  completed: 2026-12-04
  tasks: 4
  files: 40
estimate:
  tokens: 200000
  tasks: 4
actuals:
  tokens: 37700
  tasks: 4
  commits: 11
---

# Phase 21 Plan 08: The Cycle Times Report, One Parameter Table and One Time to Release Summary

`GET /api/v1/reports` now lists `cycle-times` fifth, and `GET /api/v1/reports/cycle-times` (period 6 or 12, Phase 20's scope) serves 21-06's `cycleTimes` for the reading Security Analyst, closed in nine new components; its export writes `Time in each stage`, `Slowest items`, `Rounds` and `Queue ageing` with a Period row. One table, `REPORT_PARAMETERS`, decides which report takes the period and the scope for Strapi's read and export and, through its zod-free mirror, the web's page, service and export action. Both throughput medians now read `timeToReleaseSample` (first intake row, else submission date), so the throughput's overall and per-type medians and the cycle-times time to release are one definition. The Cycle times page shows its three tiles, the history line, `Time in each stage` (two charts on one scale and a linked table), `Slowest items`, `Rounds` with its outcome line, and `Queue ageing`, a small zod-free client island whose `Show` switches Team and Yours without a request.

## The base

Read by form 5 (21) from `21-PLAN-CHECK.md` "### The base" in every verify (`PHASE_21_BASE=4d34e541`; never copied from a summary). Every verify's base read and first-parent segment walk passed: no merge since the base.

## What was built

### Task 1 (tracer): the key served, exported, parsed and shown, from one parameter table
- **Strapi.** `REPORT_KEYS` appends `cycle-times` with `Cycle times` and its description. `REPORT_PARAMETERS` (`risk-exposure` scope; `treatment-performance` neither; `assessment-throughput` both; `control-effectiveness` neither; `cycle-times` both) drives `parseReportRequest`, which `parseReportExportBody` calls unchanged: a key takes `period` (default 6) and the three scope keys only where its entry says so; anything else is the one 400. `computeReport(request, today, viewer)` reads `reviewQueueViewer(ctx.state)` after `assertAnalystInsightScope` in `get` and `export`; its `cycle-times` branch calls `createCycleTimesRepository(strapi).cycleTimes({ today, period, scope, viewerId: viewer.id })` and serves it through `cycleTimesReportFigures` (scope with every key; each slowest episode as `SlowestItem`). `handleError` maps `AssessmentRequestQueryError` to the insight 403.
- **Export.** `reportExportTables` gains the four tables (stage labels from the `requestStage` family; the slowest item's record is the assessment for `response`, `rework` and `acceptance`; `Ended` a date cell). `reportExportAbout` writes `Period` for every key whose entry takes a period: the throughput's released months, or `throughputMonths(today, period)`. Both vocabulary copies gain `cycle-times`, byte-identical (`cmp`).
- **Contract.** See "Contract delta and before-images".
- **Web.** `report-copy.json` (`Cycle Times Report | IdamBox CSRM`), `reportKeys`, `report-periods.ts`'s `REPORT_PARAMETERS`, `cycleTimesReportSchema` (closed at every level, the contract's own bounds), `reports.getReport.cycleTimes`, `reportRequestSchema` built per key from the table, the page's `periodOf`, scope filters and filter row, and `exportReportAction` all read the table (`SCOPED_REPORTS` and the throughput-only check are gone). Presentation adds the three tiles (`Median days to release`, `90th percentile days to release` with `{k} of 10 needed` and no link under ten, `Over 10 working days in stage` → `/app/review/requests?queue=open&ageBand=over-10`), the history line and the zeroed report; `report-detail.tsx` renders `CycleTimesReportView`. `analyst-insights.spec.ts` gains the `cycle-times` row with `otherSections` (`[]` on the other four), which the walk adds to its section count and checks as visible regions.
- **`/app/reports/cycle-times`** joined `KEY_ROUTES` and `KeyRoute` alone (`1f2c70a0`), actor Security Analyst, populated by the Summary tiles, default budget, no override; then measured.
- **The tracer gate.** Task 1's verify ran end to end on the committed tracer (`EXIT=0`) before Task 2's first file entered the tree.

### Task 2: both throughput medians from the first intake row
`assessmentThroughput`'s overall and per-type medians read `timeToReleaseSample(connection, { periodStart, periodEnd, scope, assessmentType? })` over the throughput's own window; `MedianDays` is `{ value: medianDays, sampleSize, truncated }`, the served shape unchanged. The test's three Project releases (intake row, submission only, neither) give 12.5 over 2 for the overall, the Project row and cycle-times alike (17.5 before). The two descriptions name the definition. `report-repository.ts` now imports `timeToReleaseSample` at run time from `cycle-times-repository.ts`, which imports `assessmentsInScope` and `releasedAssessments` back; both are used only at call time, so the cycle is benign (every guard passed).

### Task 3: Time in each stage, Slowest items and Rounds
`Time in each stage`: `Median` and `90th percentile` `BarChart`s on one scale (`stageTimesScaleMax`) beside a server-rendered table `Stage | Median (days) | 90th percentile (days) | Episodes`; each statistic links to `/app/reports/cycle-times/records?stage={stage}&period={p}` plus the scope, named `{d} days median in {stage}: view {k} episodes, slowest first`; a missing statistic reads `Not available` (with `{k} of 10 needed` for the percentile) and never links; `Episodes` is plain. `Slowest items`: per stage with episodes, up to five `{number} · {title}` links (the assessment for a round stage), captions `{d} days · {Round} · Ended {date}`, footer `View all {k} in {stage}`. `Rounds`: the six measures, median and percentile linking `?measure=`, `Newest 5,000 only.` under a capped sample, then `Acceptance rounds in the period: {a} · recalled {r} · returned {t}`, each non-zero figure linking `?measure=acceptance-rounds&roundOutcome=`. With no episode the three sections show `No stage times yet` with `Stage times appear once requests move between stages. Stage history is recorded from {date}.` The page keeps `Computed from current records as at {date}.` (pilot amendment 11).

### Task 4: Queue ageing for the team and the viewer
`queueAgeingViews(queueAgeing, filters)` returns `{ team, yours }` as `AgeingTableView`s with every cell's count, name and queue link (`queue=open&stage=&ageBand=`, `assignee=me` for Yours, plus the scope), and a `Not recorded` row (total less the stage rows; its link the band alone). `queue-ageing.tsx` (`'use client'`, types only from presentation, no zod or schema) draws the `Show` `SegmentedControl` (`Team` default, `Yours`), the table `Stage | 0 to 2 days | 3 to 5 days | 6 to 10 days | Over 10 working days | Not recorded | Total` (caption `Open requests by working days in their current stage`) from the widget's `@xl` size, one card per stage below it (`{band}: {n}` links joined by ` · `), and the cleared `No open requests` · `Submitted requests appear here by stage.` The Cycle times page renders it in `Queue ageing` with `showControl`.

## Contract delta and before-images (form 7 (21); ruling 4)

- `PHASE21_CONTRACT_DELTA.schemas` gains `CycleTimesReport`, `TimeToRelease`, `StageTimes`, `SlowestItem`, `RoundMeasure`, `AcceptanceRoundOutcomes`, `QueueAgeing`, `AgeingTable`, `AgeingRow`. No path, parameter, response, Function or grant.
- Seven base images, each written by `$S/write-before-images.sh` from `git show "$BASE":docs/references/specification.json` (`after` the key before it at the base), listed in `PHASE21_REPORT_IMAGES` and in `PHASE21_BEFORE_IMAGES_NOT_THIS_PLANS` after the queue's: `/components/schemas/ReportKey` (after `AlertSummaryResponse`), `/components/schemas/ReportResponse` (after `ControlEffectivenessReport`), `/paths/~1v1~1reports~1{reportKey}/get/parameters` (after `tags`; Phase 20's image restores the pre-20 list, BX-13 pins the served one), `/paths/~1v1~1reports~1{reportKey}~1export/post/requestBody` (after `parameters`), `/components/schemas/ReportDefinitionListResponse` (after `ReportDefinition`; executor decision 3), then Task 2's `/components/schemas/MedianDaysToRelease` (after `ThroughputReleased`) and `/components/schemas/AssessmentThroughputReport` (after `TreatmentPerformanceReport`; whole schema, so 21-16 adds no second image).
- Each contract change was its own commit before any Strapi run read it (`b2cb1cbe`, `ba58a335`; X6).
- **The Phase 7 line changed:** the Phase 7 report test's `reportComponents` map gains `"cycle-times": "CycleTimesReport"`, which its `satisfies Record<typeof REPORT_KEYS[number], string>` requires.
- **Positive Phase 21 pins** (a new test): the fifth key, the union's branch and mapping, the index's maxItems 5, each new component closed and fully required with its keys, the stage, band and measure enums, the read's parameter names unchanged and their descriptions naming `cycle-times`, the export's table and query descriptions, and (Task 2) both median descriptions naming the definition.
- `USER_BEARER_OPERATION_COUNT` 129 and both digests unchanged; the 19.1, 17, 17.1, 17.2, 18 and 20 delta blocks and fixtures and `phase20-contract-after.json` unchanged since the base (each verify's checks); each image equals its base node (no `BEFORE_DRIFT`, no `BEFORE_IMAGE_MISSING`).

## Verification

`$S` is this worker's scratchpad `worker21/exec08`. Each verify was extracted byte for byte from the plan's `<automated>` blocks into `$S/21-08-T<k>-verify.sh` (with a leading `cd` to the repository root; `bash -n` clean) and run detached on the committed tree; a verify passes only on its log's last line `EXIT=0`. The listener probe printed nothing in any run. Task 4's command already compares the gate with `PHASE_21_GATE`'s copy (P21-E4), so it ran unchanged.

| Run | Log | EXIT | Counts | Duration |
|---|---|---|---|---|
| E-1 before Task 1 (`c317fd51`, before RED) | `e1-t1.log` | 0 | Playwright performance 19 passed | ~2.5 min |
| Task 1 RED (web) | (console) | 1 | 8 failed, 108 passed | seconds |
| Task 1 RED (Strapi) | `T1-red.log` | 1 | tsc TS2353: `"cycle-times"` not a REPORT_KEYS key | ~1 min |
| Task 1 GREEN pre-commit | `T1-green.log` | 0 | targeted 142/142/0/0; guards 85 files, 1,996/1,984/0/12 | ~15 min |
| **Task 1 verify** | `21-08-T1.log` | **0** | web 18 files, 1,216; targeted 142/142/0/0; guards 1,996/1,984/0/12; performance 20 passed | 913 s |
| Task 2 RED | `T2-red.log` | 1 | 68/65/3/0 (overall median 17.5, not 12.5; the two contract pins) | ~3 min |
| Task 2 GREEN pre-commit | `T2-green.log` | 0 | targeted 73/73/0/0; guards 1,997/1,985/0/12 | ~15 min |
| **Task 2 verify** | `21-08-T2.log` | **0** | web 12 files, 554; targeted 73/73/0/0; guards 1,997/1,985/0/12 | 774 s |
| E-1 before Task 3 (`9e17fc5d`, before RED) | `e1-t3.log` | 0 | performance 20 passed | ~2.5 min |
| Task 3 RED | (console) | 1 | 4 failed, 6 passed | seconds |
| **Task 3 verify** | `21-08-T3.log` | **0** | web 11 files, 640; typecheck, style check, lint; performance 20 passed | 126 s |
| Task 4 RED | (console) | 1 | the module missing; the page's region missing | seconds |
| Task 4 web suite pre-commit | `T4-web.log`, `T4-web2.log` | 1, 0 | 1 failed (route-boundary guard, deviation 3), then 366 files, 10,244 passed | ~5 min each |
| Task 4 form 17 | `T4-form17.log` | 0 | `FORM17_OK` | seconds |
| **Task 4 verify** | `21-08-T4.log` | **0** | web 12 files, 648; the suite 366 files, 10,244; typecheck, style check, lint; performance 20 passed; form 17's two groups | 177 s |

**The guards moved (form 6b).** The computed list stayed at 85 files. Its tests rose from 1,993 at 21-07's end to 1,996 after Task 1 (this plan's new tests in files the list holds, such as the cycle-times vocabulary pin in `export-vocabulary.unit` and the Phase 21 report pins in `contract-catalogue.integration`) and 1,997 after Task 2. `released-read-ownership-scan.unit`, `active-risk-readers.unit` (Task 2, `report-repository.ts` still applying every rule), both `iam-write-discipline` files and `analyst-insights.unit` passed in every run. No guard source changed.

## Route bytes (forms 14 and 15; E-1)

| Route | E-1 before T1 (`c317fd51`) | T1 verify (`1f2c70a0`) | E-1 before T3 (`9e17fc5d`) | T3 verify (`98cd8446`) = E-1 before T4 | T4 verify (`7a57fe09`) | Limit |
|---|---|---|---|---|---|---|
| `/app` (Requestor; Security Analyst) | 234,680 | 234,680 | 234,681 | 234,676 | 234,679 | 300,000 |
| `/app/requests` | 280,694 | 280,691 | 280,692 | 280,687 | 280,690 | 300,000 |
| `/app/requests/{documentId}` | 283,380 | 283,383 | 283,386 | 283,384 | 283,376 | 300,000 |
| the editor | 413,961 | 413,951 | 413,957 | 413,950 | 413,952 | 460,000 |
| the Risks route | 299,790 | 299,785 | 299,785 | 299,783 | 299,996 | 460,000 |
| `/app/risks` | 289,928 | 289,928 | 289,929 | 289,924 | 289,927 | 300,000 |
| `/app/risks/{documentId}` | 274,183 | 274,181 | 274,183 | 274,177 | 274,182 | 295,000 |
| `/app/reports/risk-exposure` | 280,293 | 280,841 (+548) | 280,844 | 282,361 (+1,517) | **275,189 (−7,172)** | 300,000 |
| `/app/assessments/{documentId}` | 284,850 | 284,846 | 284,845 | 284,846 | 284,847 | 300,000 |
| `/app/my-risks` | 278,839 | 278,839 | 278,840 | 278,835 | 278,838 | 300,000 |
| `/app/my-risks/{documentId}` | 286,311 | 286,307 | 286,311 | 286,307 | 286,310 | 300,000 |
| `/app/reports/cycle-times` | n/a | **280,841** (first figure) | 280,844 | 282,361 | **275,189** | 300,000 |

Deltas over the plan, from E-1 before Task 1: `/app/reports/risk-exposure` −5,104 (280,293 → 275,189); `/app/reports/cycle-times` −5,652 from its first figure (280,841 → 275,189); `/app` −1; `/app/risks` −1; the Risks route +206 (299,790 → 299,996, against 460,000; no module of this plan reaches that route, so measurement variation). The report routes grew with Task 1 (the parser's metrics-format import in the shared `report-presentation.ts`, which the client `report-filters.tsx` loads) and Task 3 (the stage labels' module), then fell below the base when the route's loading boundary stopped building a second chunk group of the report views (deviation 3). No route was over its limit, there was no `HEADROOM_FAIL`, and no budget or override changed.

**Form 17:** the two groups, extracted from the base's copy, with the gate compared to `PHASE_21_GATE`'s copy (P21-E4), passed before the last code commit and in Task 4's verify.

## Deviations from Plan

1. **[Rule 3 - Contract] A fifth before-image, `ReportDefinitionListResponse`.** The index list's `maxItems` was 4 and Phase 7's pin ties it to `REPORT_KEYS.length`, so a served fifth definition would fail the mounted spec walk. It rises to 5, imaged like the plan's four (executor decision 3).
2. **[Rule 1 - Contract shape] The served scope has every key, null where not given.** The mounted test's `assertMatchesSpec` requires every published property on an object, so an optional-key scope could never validate. The RED test's expectation and the web fixture were aligned in the GREEN commit (executor decision 1). `RoundMeasure` also keeps `truncated` (executor decision 2).
3. **[Rule 3 - Guard] The report route's loading boundary.** Task 4's first full web suite failed `route-boundary-client-imports.test.ts`: `[reportKey]/loading.tsx` reached the new client island through `report-detail.tsx` → `cycle-times-report.tsx` → `queue-ageing.tsx`, and that list only shrinks. The breadcrumb and skeletons moved to `report-detail-skeleton.tsx` (re-exported by `report-detail.tsx`), and `loading.tsx` imports them from there, so the boundary reaches no client feature module; its two older entries (`report-period-control.tsx`, `report-table.tsx`) leave the list, as the guard requires. Files outside the plan: `loading.tsx`, `report-detail-skeleton.tsx` (in `guardedFiles`), `route-boundary-client-imports.test.ts`. This is also why both report routes fell by about 7 KB.
4. **[Rule 3 - Verify text] Literal copy in `cycle-times-report.tsx`.** Task 3's verify greps the view for `Time in each stage`, `Slowest items`, `Rounds` and `No stage times yet`, so the view names its section captions and first-use heading literally (the export's tables keep `reportSectionCopy`'s identical captions, which the vocabulary parity test pins). `ReportEmptyCopy` gains an optional `title` and `report-section.tsx` passes it to `EmptyState` (a file outside the plan).
5. **[Rule 3 - Test conformance] Earlier tests name the fifth key.** `report-schema.test.ts` (the copy map's titles and descriptions, the reports map, hostile payloads) and the parity inventory's `phase7Labels` (`reports.getReport.cycleTimes`, held to the no-grandfathering rule). A shared `src/features/reports/test-fixtures.ts` holds the served payload.
6. **[Process] E-1 before Task 4 is Task 3's verify measurement** on its committed GREEN: the Task 4 RED test imports a module that does not exist yet, which `next build` refuses (21-04 decision 6). E-1 before Task 2 was not needed (no web change); E-1 before Task 3 ran fresh on the clean tree.
7. **[Process] The verify scripts begin with `cd` to the repository root**; the command after it is the plan's, byte for byte.

## Executor decisions (pending the pilot)

1. `CycleTimesReport.scope` serves `assessmentType`, `division` and `businessUnit`, each null where not given (deviation 2).
2. `RoundMeasure` carries `truncated`, so a capped measure's Sample states `Newest 5,000 only.`
3. `ReportDefinitionListResponse.maxItems` is 5, imaged (deviation 1); 21-11 and 21-14 raise it again with their keys and need no second image.
4. The export's `Queue ageing` table is the team's, with a `Not recorded` row; `Rounds` exports the six measures, not the outcome line; `Slowest items` columns are `Stage | Record | Title | Round | Days | Ended`.
5. The report route's loading boundary renders `report-detail-skeleton.tsx` (deviation 3).
6. The median and percentile tiles open the period's released Risk Assessments (`approvedFrom` the period's first day from `reportPeriodStart`, `approvedTo` today), as the throughput's median tile does; a statistic with no value is not a link.
7. The history line is stated once, above the sections; the widget's `history` is null on the report page.
8. Rounds' description is `Response and acceptance rounds in the last {p} months.` (composed from approved terms); Slowest items reuses `Stages completed in the last {p} months.`; the outcome links are named `{n} acceptance round(s) in the period|recalled|returned`, the measure links `{figure} median|90th percentile, {measure}: view {k} records`.
9. The record-link targets: a request opens `/app/review/requests/{documentId}`, a round stage's assessment `/app/review/assessments/{documentId}`.

## For later plans

- **21-09 / 21-10** serve and render `/app/reports/cycle-times/records`; every link here is `?stage={stage}&period={p}`, `?measure={measure}&period={p}` or `?measure=acceptance-rounds&roundOutcome={any|recalled|returned}&period={p}`, then the scope keys (`cycleTimesRecordsHref`).
- **21-11 / 21-14** append their keys after `cycle-times` in `REPORT_KEYS`, `report-copy.json`, both `REPORT_PARAMETERS` tables, the `analyst-insights.spec.ts` rows (with `otherSections`), the vocabulary pins, `reportSkeletonShapes` (now in `report-detail-skeleton.tsx`) and `ReportDefinitionListResponse.maxItems` (already imaged); `PHASE21_REPORT_IMAGES` already holds ReportKey, ReportResponse, the parameters, the request body and the index list.
- **21-15 / 21-17** render `QueueAgeing` with `queueAgeingViews(queueAgeing, filters)` and pass `history` where the page does not state it.
- **21-16** modifies `AssessmentThroughputReport` with no second image (whole schema imaged here).
- **Route bytes:** both report routes now measure 275,189.

## Known Stubs

None. The records links point at 21-09/21-10's route, which the plan schedules before the phase gate.

## Threat Flags

None beyond the plan's register.
- **T-21-18:** Jane, Riley and the service agent get 403 on the read and the export (both test files); Riley joins the read's refusal matrix.
- **T-21-19:** `REPORT_PARAMETERS` admits exact single values only; `?stage=intake`, `?period=3`, a repeated period, an unknown type and any other key are 400 on the read and the export.
- **T-21-B5:** the viewer is `reviewQueueViewer(ctx.state).id`, never a query value; Yours equals Bob's own count.
- **T-21-B6:** the island is zod-free and small; both report routes ended below the base.
- **T-21-SC:** no package added.

## Commits

| Commit | Kind | Subject |
|---|---|---|
| `0b022565` | RED | test(21-08): expect the cycle-times report served, exported and parsed |
| `b2cb1cbe` | contract | docs(21-08): publish the cycle-times report key, its closed components and its parameters |
| `a3c46ede` | GREEN (tracer) | feat(21-08): serve, export and show the cycle-times report |
| `1f2c70a0` | route | test(21-08): measure the Cycle times report's first load |
| `16833221` | RED | test(21-08): expect both throughput medians from the first intake |
| `ba58a335` | contract | docs(21-08): name both throughput medians' one definition of time to release |
| `9e17fc5d` | GREEN | feat(21-08): read both throughput medians from the first intake row |
| `f3874e07` | RED | test(21-08): expect the Cycle times sections with linked statistics and stated limits |
| `98cd8446` | GREEN | feat(21-08): show cycle times with the slowest items and rounds |
| `6ec64d33` | RED | test(21-08): expect queue ageing for the team and the viewer |
| `7a57fe09` | GREEN | feat(21-08): show queue ageing by stage with Team and Yours |
| (this file) | docs | docs(21-08): complete the cycle-times report plan |

## TDD Gate Compliance

Each task has a `test(21-08)` RED commit that failed for its stated reason, followed by its GREEN commit, whose pre-commit runs and verify passed. No refactor commit was needed.

## Self-Check: PASSED

Every created file exists; the eleven task commits exist on `csrm`; the verify logs `21-08-T1.log` to `21-08-T4.log` end with `EXIT=0`; the tree was clean after each commit and for each verify run.
