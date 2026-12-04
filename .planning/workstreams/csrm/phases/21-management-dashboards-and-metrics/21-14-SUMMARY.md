---
phase: 21-management-dashboards-and-metrics
plan: 14
subsystem: ai-assistance-report
status: complete
tags: [ai-assistance, failed-ai-runs, recovery, completed-on-retry, ai-health, proposal-outcomes, edit-share, ai-runs-drill-down, filter-chips, report-parameters, report-export, export-vocabulary, contract-delta, before-images, route-budget, key-routes, g-3, f-w19, f-w20, sc4, tdd]
requires:
  - "21-06: createAiAssistanceRepository(strapi).aiAssistance({ today, period }), .aiRunRecords({ today, period, outcome, operation, provider, window, page, pageSize }), AI_RUN_ROW_COLUMNS, AiRunRow, AiRunRecordsFigure (runOutcomeOf with proposedItems, P21-E1)"
  - "21-08: REPORT_PARAMETERS (both sides), REPORT_DEFAULT_PERIODS (21-11), PHASE21_REPORT_IMAGES (ReportKey, ReportResponse, the read's parameters, the export's requestBody, ReportDefinitionListResponse), reportExportAbout's per-key period, reportSkeletonShapes, analyst-insights.spec.ts' otherSections"
  - "21-09: RECORDS_REPORT_KEYS, RECORDS_SELECTOR_KEYS, parseReportRecordsRequest, readReportRecords, ReportRecordsResponse (Phase 21's own), recordsReportKeys, reportRecordsRequestSchema, getReportRecords; the policy's per-key run read for ai-assistance (analystInsightRequiredReads)"
  - "21-10 / 21-11: recordsPresentation, recordsRowViews, recordsPageHref, the drill-down island; risk-trend appended sixth"
  - "21-04: aiRunOutcomePresentation, aiRunOutcomeLabel (metrics-status-presentation.ts), PresentedStatusBadge, BarChart, KpiTile, approved-copy/21-UI-SPEC.md"
provides:
  - "report key ai-assistance, appended seventh to REPORT_KEYS, ReportKey and reportKeys and listed last in REPORT_DEFINITIONS and report-copy.json (ruling 15)"
  - "report-query.ts: REPORT_PARAMETERS['ai-assistance'] (period, no scope), REPORT_DEFAULT_PERIODS (6), AI_RUNS_STATUS_FILTERS, AI_RUNS_OUTCOME_FILTERS (with any), the ai-runs ReportRecordsRequest; RECORDS_REPORT_KEYS ['cycle-times', 'risk-trend', 'ai-assistance']"
  - "ai-assistance-repository.ts: AiAssistanceReportFigures, aiAssistanceReportFigures(figures, period); STATUS_OUTCOMES.any (every run in the window)"
  - "controllers/reports.ts: computeReport's ai-assistance branch; report-records.ts: the ai-runs kind (aiRunWindow checks a month against today's period), servedAiRunRow field by field"
  - "report-tables.ts: failed-runs, runs-per-month, runs-by-operation-and-provider, proposal-outcomes; the About sheet's Period from the served months; vocabulary family aiRunOutcome"
  - "specification: AiAssistanceReport, AiRunRecords, AiRunRow; ReportKey, ReportResponse, ReportDefinitionListResponse (maxItems 7), the read's parameters and the export body modified under 21-08's images; the records path takes outcome, operation, provider and window"
  - "web: report-schema.ts aiAssistanceReportSchema, aiRunRowSchema, aiRunRecordsSchema, aiRunOperations, aiRunRecordOutcomes; reports.getReport.aiAssistance; reportRecordsRequestSchema's AI filters"
  - "web: report-records-presentation.ts ai-runs kind (RecordsPresentation.chips, .clearFiltersHref; RecordsRowView.outcomes; card.operation), aiRunView, AiRunView; ai-run-presentation.ts aiRunOperationLabel; the drill-down's chip row and the island's outcome badges and run card"
  - "web: report-presentation.ts aiAssistanceKpiTiles (ReportKpiTile.unit 'percent'), aiRunsHref, aiRunsPeriodDescription, aiRunsLastSevenDaysDescription, aiFailedRunsSection, aiRunsPerMonthBars, aiRunsPerMonthRows, aiRunsByOperationRows, aiProposalOutcomeRows, aiEditShareLines, aiHealthNotes; ai-assistance-report.tsx (AiAssistanceReportView, a server component); report-statistic-table.tsx (StatisticTable, moved from cycle-times-report.tsx); KpiTile valueFormat 'percent'"
  - "KEY_ROUTES: /app/reports/ai-assistance at the default 300,000 (first figure 275,304)"
affects: ["21-13", "21-15", "21-16", "21-17", "21-18"]
tech-stack:
  added: []
  patterns:
    - "A count whose list needs every status gets a closed `any` outcome on the drill-down, so the figure and its list are read by the same filter"
    - "A drill-down that declares filters carries its chips and Clear filters in its presentation, rendered as links by the server view: no client code"
    - "A run is worded once (aiRunView) for the runs list, its phone card and the report's failed-runs cards"
key-files:
  created:
    - apps/csrm/src/features/reports/ai-assistance-report.tsx
    - apps/csrm/src/features/reports/ai-assistance-report.test.tsx
    - apps/csrm/src/features/reports/ai-run-presentation.ts
    - apps/csrm/src/features/reports/report-statistic-table.tsx
  modified:
    - apps/backend/src/api/csrm-analyst-insight/services/report-definitions.ts
    - apps/backend/src/api/csrm-analyst-insight/services/report-query.ts
    - apps/backend/src/api/csrm-analyst-insight/controllers/reports.ts
    - apps/backend/src/api/csrm-analyst-insight/services/report-records.ts
    - apps/backend/src/api/csrm-analyst-insight/services/ai-assistance-repository.ts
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
    - apps/csrm/src/features/reports/cycle-times-report.tsx
    - apps/csrm/src/features/reports/test-fixtures.ts
    - apps/csrm/src/components/csrm/kpi-tile.tsx
    - apps/csrm/src/features/contract-response-parity.test.ts
    - apps/csrm/src/lib/performance/interface-copy-guard.test.ts
    - apps/csrm/e2e/performance.spec.ts
    - apps/csrm/e2e/analyst-insights.spec.ts
    - apps/csrm/e2e/accessibility.spec.ts
decisions:
  - "21-14: the runs list's outcome filter gains `any` (every run started in the window, whatever its status), so `Runs in period` and each month's `Runs` open an equal list (D-26); its chip reads `Outcome: All` (executor decision 1, pending the pilot)."
  - "21-14: AiAssistanceReport also serves failedOrInterruptedInPeriod (the {f} of the Failure rate tile's line, never summed on the web) and truncated (the health read over AI_HEALTH_RUN_CAP, shown as `Newest {n} only.`); each operation-and-provider group keeps its runs (executor decision 2, pending the pilot)."
  - "21-14: a run operation reads its stored key in sentence case (`assessment-draft` → `Assessment draft`) on the page, the runs list, the chips and the export alike; 21-UI-SPEC names no operation labels (executor decision 3, pending the pilot)."
  - "21-14: Proposal outcomes' count column is headed `Runs`, not §4.3's `Proposals`, because orchestrator amendment 1 counts runs and no figure may count proposals while its list shows runs (executor decision 4, pending the pilot)."
  - "21-14: the runs list's and cards' Started shows date and time in UTC, named `UTC` (format-instant's rule with no viewer zone in the pure presentation) (executor decision 5, pending the pilot)."
  - "21-14: a provider named by a link shows as `Provider: {name}`; `Clear filters` shows only when a filter other than the defaults applies and keeps the period (executor decision 6, pending the pilot)."
  - "21-14: KpiTile gains `valueFormat: 'percent'` so Failure rate and Edited before confirming read `4.2%`; kpi-tile.tsx is a server module, so no route grew (executor decision 7, pending the pilot)."
  - "21-14: the export's failed-runs table holds the page's newest five, Outcome `Failed · Completed on retry`, Record `{number} · {title}`, Failure 12 §2.2's text; rates export as text (`4.2%`, `Not available`) under `Failure rate` (executor decision 8, pending the pilot)."
metrics:
  duration: 160min
  completed: 2026-12-04
  tasks: 3
  files: 45
estimate:
  tokens: 200000
  tasks: 3
actuals:
  tokens: 44000
  tasks: 3
  commits: 12
---

# Phase 21 Plan 14: The AI Assistance Report, Failed Runs First, Every Count Opening Its Runs Summary

`GET /api/v1/reports/ai-assistance` (period 6 by default or 12, no report scope) now serves 21-06's failed and interrupted runs of today and the six days before (count, window start, the newest five with `recovery: "completed-on-retry"` on a failed attempt whose `(operation, jobId)` later completed and none on a run with no job), the runs in the period with the failed or interrupted ones and their failure rate, runs per month, runs by operation and provider, proposal outcomes counted by run (P21-E1's `lapsed` through 21-06's repository) and the edit share. `GET /api/v1/reports/ai-assistance/records` lists the runs behind each figure by `outcome` (failed-or-interrupted by default, failed, interrupted, completed, any, and the five proposal outcomes), `operation`, `provider` and `window` (7d by default, period, or a month of the period), each total equal to its figure; a month outside the period is 400 `REPORT_RECORDS_QUERY_INVALID`. The report exports as four tables. No response, CSV or workbook holds a run's instruction, context summary, proposal or decisions (G-3), and no published schema names one. The AI assistance page shows the failed runs first as cards with `View all {n} failed runs` (or `No failed AI runs`), then Runs per month, Runs by operation and provider, Proposal outcomes and the edit share; the AI runs list shows its chips, outcome badges, failures and record links. `/app/reports/ai-assistance` measures 275,304 bytes against 300,000.

## The base

Read by form 5 (21) from `21-PLAN-CHECK.md` "### The base" in every verify (`PHASE_21_BASE=4d34e541`; never copied from a summary). Every verify's base read and first-parent segment walk passed: no merge since the base. Task 3's command already compares the gate with `PHASE_21_GATE`'s copy (P21-E4), so it ran unchanged.

## What was built

### Task 1 (tracer): failed AI runs, their list and the export, from Strapi through the typed layer
- **Key and order (ruling 15).** `REPORT_KEYS`, `ReportKey` and `reportKeys` read the four, `cycle-times`, `risk-trend`, `ai-assistance`; `REPORT_DEFINITIONS` and `report-copy.json` read the four, `risk-trend`, `cycle-times`, `ai-assistance`. Title `AI assistance`, description `AI runs by outcome, failed runs, and how analysts used what the AI proposed.`, metadata `AI Assistance Report | IdamBox CSRM`.
- **Parameters (F-B16).** `REPORT_PARAMETERS['ai-assistance'] = { period: true, scope: false }` and `REPORT_DEFAULT_PERIODS` 6, on both sides; `?assessmentType`, `?division`, `?businessUnit`, `?period=9`, a repeated period, `?outcome` or `?window` on the read are 400, and the export refuses the same through the read's parser. `exportReportAction` needed no change (it reads the table).
- **Computation.** `computeReport`'s branch calls `createAiAssistanceRepository(strapi).aiAssistance({ today, period })` and serves `aiAssistanceReportFigures` (`{ period, failedLastSevenDays, runsInPeriod, failedOrInterruptedInPeriod, failureRate, truncated, months, byOperationAndProvider, outcomes, editShare }`). The policy's per-key run read (21-09) needed nothing new; `routes/ai-runs.ts` is untouched (F-I8).
- **Records (D-22, D-26).** `RECORDS_REPORT_KEYS` gains `ai-assistance` with selectors `outcome`, `operation` (one of `AI_RUN_OPERATIONS`), `provider` (`^[a-z0-9._-]{1,64}$`) and `window` (`7d|period|YYYY-MM`), each once and closed; `readReportRecords` checks a month window against `throughputMonths(today, period)` (`aiRunWindow`) and reads 21-06's `aiRunRecords`, paginated in SQL (or in code for a proposal outcome); the pagination's total is the figure's count; each row is served field by field (`servedAiRunRow`).
- **Export (D-19).** Tables `failed-runs` (`Failed in the last 7 days`: Started · Operation · Record · Started by · Attempt · Outcome · Failure), `runs-per-month`, `runs-by-operation-and-provider`, `proposal-outcomes` (Outcome · Runs); the About sheet's Period `{p} months, {first} to {last}` from the served months; the `aiRunOutcome` family equal to `aiRunOutcomeLabel`; both copies byte-identical (`cmp`).
- **Web typed layer.** Closed schemas (`aiAssistanceReportSchema`, `aiRunRowSchema`, `aiRunRecordsSchema`) with the contract's own bounds; `reports.getReport.aiAssistance` registered with the parity guard and its held labels; `reportRecordsRequestSchema` takes the AI filters for `ai-assistance` only and no scope for it.
- **analyst-insights.spec.ts** gains the `ai-assistance` row (`tiles: 4`, `tableSections: ['Runs per month', 'Runs by operation and provider', 'Proposal outcomes']`, `otherSections: ['Failed in the last 7 days', 'Edited before confirming']`); Phase 7's accessibility scan's `phase21IndexReports` reads `['Risk trend', 'Cycle times', 'AI assistance']`.
- **Interim (replaced in Tasks 2 and 3):** tiles `[]`, section `null`, drill-down rows `[]`.
- **Tracer gate:** Task 1's verify ran end to end on the committed tracer (`EXIT=0`) before Task 2's first file entered the tree.

### Task 2: the runs list
- `recordsPresentation('ai-assistance', …)`: title and breadcrumb `AI runs`, description `AI runs in your scope, newest first. Retry from the record while CSRM still holds the job.`, noun `run`, columns `Started` · `Operation` · `Record` · `Started by` · `Attempt` · `Outcome` · `Failure`, sorted `Started` descending; chips `Outcome: Failed or interrupted` and `Window: Last 7 days` by default, `Operation: …`, `Provider: …`, `Window: Last {p} months` or `Month: Sept 2026`, and `Clear filters` to the defaults with the period kept.
- `aiRunView` (in report-records-presentation.ts): the record `{number} · {title}` opening 12-10's destination (Risk, assessment, questionnaire review, request), §1's badges (`Failed`, `Interrupted`, `Completed on retry` beside a recovered failed attempt), `Failed: {safe message}` or `Interrupted by a restart`, and the card line `{started by} · Attempt {n} · {instant}`.
- The island draws the outcome badges and the run card (operation and outcome badges, the record link, the line, the failure); the server view draws the chip row as links.

### Task 3: the AI assistance page
- Tiles: `Failed in the last 7 days` (`AI runs, failed or interrupted`, → the runs list), `Runs in period` (→ `outcome=any&window=period`), `Failure rate` (`4.2%`, `{f} of {r} runs in the last {p} months. View the failed runs`, → `window=period`), `Edited before confirming` (`42.5%`, `Of the newest {k} AI-written fields confirmed`, plain).
- `AiAssistanceReportView` (server, no directive): `Failed in the last 7 days` (up to five cards, `View all {n} failed runs`, or `No failed AI runs` · `No AI run failed or was interrupted in the last 7 days.`), `Runs per month` (columns, phone rows below 768px, and a table whose `Runs` and `Failed or interrupted` open `window={YYYY-MM}`), `Runs by operation and provider` (counts open `operation`, `provider`, `outcome`, `window=period`), `Proposal outcomes` (ink bars and a table in §4.3's order, counts opening `outcome`), `Edited before confirming` (`Analysts edited {p}% of AI-written fields before confirming them.`, plain). The page keeps `Computed from current records as at {date}.` (pilot amendment 11); neither `report-presentation.ts` nor `report-detail.tsx` holds `Computed from recorded history`.
- `ai-assistance-report.tsx` joined `guardedFiles`; `/app/reports/ai-assistance` joined `KeyRoute` and `KEY_ROUTES` alone (`3e42e16a`), actor Security Analyst, title `AI Assistance Report | IdamBox CSRM`, heading `AI assistance`, `populated` the report section's table, default budget, no override; then measured.

## Contract delta and before-images (form 7 (21); F-B4)

- `PHASE21_CONTRACT_DELTA.schemas` gains `AiAssistanceReport`, `AiRunRecords`, `AiRunRow`. No path, parameter, response, Function or grant.
- **Before-image decisions:** `/components/schemas/ReportKey`, `/components/schemas/ReportResponse`, `/components/schemas/ReportDefinitionListResponse`, `/paths/~1v1~1reports~1{reportKey}/get/parameters` and `/paths/~1v1~1reports~1{reportKey}~1export/post/requestBody` were all imaged by 21-08 (`PHASE21_REPORT_IMAGES`); none is written here and `phase21-contract-before.json` is unchanged. The verify proved each has exactly one image equal to its base node. `ReportRecordsResponse` and the records path are 21-09's own keys, stripped whole.
- The contract change was its own commit (`c5bf8606`) before any Strapi run read it (X6).
- **Positive pins** (a new test): the seventh key and branch, maxItems 7, the three components closed and fully required, the operation, status, recovery and target vocabularies, the records' outcome enum, the page bound, no reachable schema naming `instruction`, `contextSummary`, `proposal(s)`, `decisions` or `requestorText`, the read's parameter names, each scope parameter's `ai-assistance refuses it`, the export body's tables and `ai-assistance takes period alone`, and the records path's four new parameters.
- **Pins that moved (values only):** Phase 7's `reportComponents` gains `ai-assistance`; 21-09's records pins add the four parameters and the fourth union member; 21-11's pins read the sixth place (`slice(0, 6)`, `oneOf[5]`), the index bound as `ReportKey.enum.length` and the records key description as containing `risk-trend`.
- `USER_BEARER_OPERATION_COUNT` 129 and both digests unchanged; the 19.1, 17, 17.1, 17.2, 18 and 20 delta blocks unchanged since the base (the verify's check); lms's settings 133 and served 197 unchanged (no route changed).

## Verification

`$S` is this worker's scratchpad `worker21/exec14`. Each verify was extracted byte for byte from the plan's `<automated>` blocks into `$S/21-14-T<k>-verify.sh` (a leading `cd` to the repository root; `bash -n` clean) and run detached on the committed tree; a verify passes only on its log's last line `EXIT=0`. The listener probe printed nothing in any run.

| Run | Log | EXIT | Counts | Duration |
|---|---|---|---|---|
| E-1 before Task 1 (`14accee0`, clean) | `e1-t1.log` | 0 | performance 22 passed | ~2.5 min |
| Task 1 RED (web) | (console) | 1 | 11 failed, 121 passed | seconds |
| Task 1 RED (Strapi), first run | `T1-red-stale.log` | 0 | 155/155: stale tests (deviation 1) | ~6 min |
| Task 1 RED (Strapi) | `T1-red.log` | 1 | tsc 2 errors (emitted); 163/148/15/0 (index seven and order, the 400s, the read, the records, the export, the vocabulary, the delta and pins) | ~6 min |
| Task 1 GREEN pre-commit | `T1-green.log` | 1 | targeted 9 files 209/208/1/0 (`report-records-query.unit`'s key pin, deviation 2) | ~5 min |
| Task 1 GREEN pre-commit, guards | `T1-guards.log` | 0 | `report-records-query.unit` 7/7; guards 86 files 2,021/2,009/0/12 | ~13 min |
| **Task 1 verify** | `21-14-T1.log` | **0** | web 22 files, 1,302; targeted 8 files 203/203/0/0; guards 2,021/2,009/0/12 | 848 s |
| E-1 before Task 2 (`537b67b6`, clean, before RED) | `e1-t2.log` | 0 | performance 22 passed | ~2.5 min |
| Task 2 RED | (console) | 1 | 7 failed, 42 passed | seconds |
| Task 2 verify, attempt 1 (`bcdb23b7`) | `21-14-T2-attempt1.log` | 1 | vitest 718, typecheck, style, lint passed; the presentation check failed (deviation 6) | ~1 min |
| **Task 2 verify** (`3d03709f`) | `21-14-T2.log` | **0** | vitest 15 files, 718; typecheck, style, lint; performance 22 passed | 130 s |
| Task 3 RED | (console) | 1 | 9 failed (the page's 7, the copy guard's 2), 457 passed | seconds |
| Task 3 web suite pre-commit | `T3-web.log` | 0 | 370 files, 10,384 passed | ~5 min |
| Task 3 form 17 pre-commit (before `3e42e16a` and `01df061c`) | (console) | 0 | `FORM17_OK` | seconds |
| Task 3 verify, attempt 1 (`3e42e16a`) | `21-14-T3-attempt1.log` | 1 | vitest 730 and the web suite 10,384 passed; the view's word check failed (deviation 7) | ~6 min |
| **Task 3 verify** (`01df061c`) | `21-14-T3.log` | **0** | vitest 16 files, 730; typecheck, style, lint; the web suite 370 files, 10,384; performance 23 passed; form 17's two groups | 186 s |

**The guards moved (form 6b).** The computed list is 86 files (84 found plus both `iam-write-discipline` files), unchanged in membership. Its tests are 2,021 (2,009 pass, 12 skipped): `contract-catalogue.integration` gains the 21-14 pin test and `export-vocabulary.unit` the ai-assistance table test. `released-read-ownership-scan.unit` (`report-tables.ts`), `analyst-insight-authorization.unit` (the per-key run read), `active-risk-readers.unit`, `iam-write-discipline` and every other guard passed in each run. No guard source changed. `report-records-query.unit` (not a guard) was run after its conformance edit (one pin changed, one test added: 7/7).

## Route bytes (forms 14 and 15; E-1; F-B23)

| Route | E-1 before T1 (`14accee0`) | E-1 before T2 (`537b67b6`) | T2 verify (`3d03709f`) = E-1 before T3 | T3 verify (`01df061c`) | Limit |
|---|---|---|---|---|---|
| `/app` (Requestor; Security Analyst) | 234,678 | 234,680 | 234,703 | 234,700 | 300,000 |
| `/app/requests` | 272,433 | 272,435 | 272,458 | 272,455 | 300,000 |
| `/app/requests/{documentId}` | 283,381 | 283,386 | 283,407 | 283,402 | 300,000 |
| the editor | 413,964 | 413,967 | 413,997 | 414,056 | 460,000 |
| the Risks route | 299,996 | 299,995 | 300,010 | 300,007 | 460,000 |
| `/app/risks` | 298,720 | 298,721 | 298,744 | 298,742 | 300,000 |
| `/app/risks/{documentId}` | 274,181 | 274,182 | 274,205 | 274,205 | 295,000 |
| `/app/reports/risk-exposure` | 275,248 | 275,265 | 275,306 | 275,304 | 300,000 |
| `/app/assessments/{documentId}` | 284,856 | 284,853 | 284,880 | 284,875 | 300,000 |
| `/app/my-risks` | 278,837 | 278,839 | 278,862 | 278,859 | 300,000 |
| `/app/my-risks/{documentId}` | 286,315 | 286,306 | 286,455 | 286,448 | 300,000 |
| `/app/reports/cycle-times` | 275,248 | 275,265 | 275,306 | 275,304 | 300,000 |
| `/app/reports/{reportKey}/records` | 263,848 | 263,850 | **269,062 (+5,212)** | 269,059 | 300,000 |
| `/app/reports/risk-trend` | 275,248 | 275,265 | 275,306 | 275,304 | 300,000 |
| `/app/reports/ai-assistance` | n/a | n/a | n/a | **275,304** (first figure) | 300,000 |

No route was over its limit, there was no `HEADROOM_FAIL`, and no budget or override changed. The records route grew 5,212 bytes in Task 2 (the island's outcome badges: `PresentedStatusBadge` and the outcome family's icons), leaving 30,941. The report routes grew 17 bytes in Task 1 (the schema in the shared report modules) and did not move in Task 3 (the view, the statistics table and KpiTile are server modules). `/app/risks` moved within build-to-build variation (298,720 → 298,742; 1,258 bytes of headroom).

**Form 17:** the two groups, extracted from the base's copy, with the gate compared to `PHASE_21_GATE`'s copy (P21-E4), passed before the route commit, before the last code commit and in Task 3's verify.

## Deviations from Plan

1. **[Process] The first Strapi RED ran stale tests.** `tests/tsconfig.json` extends `noEmitOnError: true`, so the RED tests' two type errors (the not-yet-written `aiAssistanceReportFigures` and the seventh key in Phase 7's `satisfies`) left the previous compiled tests in place: 155/155 passed (`T1-red-stale.log`). The RED was rerun with `tsc … --noEmitOnError false` (its script only), which emitted the RED tests: 163/148/15 (`T1-red.log`). No committed file changed.
2. **[Rule 3 - Test conformance] `report-records-query.unit.test.ts`** pinned `RECORDS_REPORT_KEYS` at two keys; it reads three, and a test of the AI runs' parse and refusals is added (a file outside the plan).
3. **[Rule 3 - Test placement] The export tests sit in `exports.integration.test.ts`** beside 21-08's and 21-11's (its export helpers), not in `analyst-reports.integration`: the four CSV tables and the workbook carry no seeded content, the page's figures are restated, the Period row, the refusals of a scope, `period=9` and a foreign table, and Jane, Riley and the service agent refused the read and the export.
4. **[Rule 2 - Correctness (D-26)] The outcome `any`.** `Runs in period` and each month's `Runs` count every run, and the plan's outcome list had no value listing every status, so those figures could not open an equal list. 21-06's `STATUS_OUTCOMES` gains `any` (every status in the window), the parser, the specification and the web schema take it, and its chip reads `Outcome: All` (executor decision 1).
5. **[Rule 3 - Files outside the plan]** `ai-assistance-repository.ts` (`aiAssistanceReportFigures`, `any`), `test-fixtures.ts`, `contract-response-parity.test.ts` (the held label), `accessibility.spec.ts` (the index's seventh card, the brief's 21-10 note), `report-detail-skeleton.tsx` (`reportSkeletonShapes`), `kpi-tile.tsx` (`valueFormat`, executor decision 7), `cycle-times-report.tsx` and the new `report-statistic-table.tsx` (the statistics table moved, unchanged, so both pages share it), and the new `ai-run-presentation.ts` (the operation label both presentations share). None is pinned, an lms fixed input or an e2e helper. `export-actions.ts` did not change (it reads the parameter table); only its test did.
6. **[Rule 1 - Verify] Task 2's first verify failed** its presentation check: `Interrupted by a restart` sat in the shared module and a comment named `instruction`. The run's wording moved into `report-records-presentation.ts` and the comment was reworded (`3d03709f`); the rerun passed.
7. **[Rule 1 - Verify] Task 3's first verify failed** its view check: `No failed AI runs`, `Proposal outcomes` and `Analysts edited` were worded in `report-presentation.ts`. The captions, the cleared state and the edit-share sentence moved into `ai-assistance-report.tsx`, as the Cycle times view keeps its own (`01df061c`, after the route commit, with form 17 rerun before it); the rerun passed. The cleared state is passed as a first-use copy with its title, because `ReportSection` reads a heading for a first-use state only; it renders the same empty state.
8. **[Rule 1 - Test] Task 3's RED test of a 12-month page** served the 6-month fixture, so its links read `period=6`; the mock serves the 12-month fixture (GREEN commit).
9. **[Process] The contract commit is its own** (`c5bf8606`), between RED and GREEN; the verify scripts begin with `cd` to the repository root, the command after it the plan's byte for byte.
10. **[Process] Interim stubs in Task 1** (tiles `[]`, section `null`, rows `[]`) so the typed layer compiled; each was replaced in its task's GREEN.

## Executor decisions (pending the pilot)

1. The runs list's `outcome` gains `any` (every run in the window); chip `Outcome: All` (deviation 4).
2. `AiAssistanceReport` also serves `failedOrInterruptedInPeriod` and `truncated`; each operation-and-provider group keeps `runs`; the capped health read adds `Newest {n} only.` under the period's sections.
3. Operation labels are the stored key in sentence case, on the page, the list, the chips and the export.
4. Proposal outcomes' count column is headed `Runs` (orchestrator amendment 1), not §4.3's `Proposals`.
5. Started reads date and time in UTC, named `UTC`, on the list and the cards.
6. A link's provider shows as `Provider: {name}`; `Clear filters` shows only off the defaults and keeps the period.
7. `KpiTile`'s `valueFormat: 'percent'` for the two rate tiles.
8. The export's failed-runs table is the page's newest five; Outcome `Failed · Completed on retry`; rates export as text under `Failure rate`.
9. Every AI count link carries the page's `period`; the Failure rate tile opens `window=period` (failed or interrupted), `Runs in period` opens `outcome=any&window=period`.
10. `Runs by operation and provider` always draws its table, with no rows when no run started in the period, so the page's five sections and the e2e row hold; `Edited before confirming` reads `Not available` with no sample, its description the sample line.
11. `AiRunRow.attempt` is `integer | null` with minimum 0; `providerName` a plain string; `startedBy` null shows `Not recorded`.

## For later plans

- **21-13** adds its `KEY_ROUTES` and `guardedFiles` entries after this plan's; its full Playwright run covers `/app/reports/ai-assistance` (the analyst-insights row: four tiles, three table sections, two others) and the records route's AI runs. Route bytes: report routes 275,304, the records route 269,059, `/app/risks` 298,742 (1,258 bytes of headroom).
- **21-15** (Home's row) counts with `createAiAssistanceRepository(strapi).failedRunCount({ today })` and links the runs list's defaults (`/app/reports/ai-assistance/records`, failed or interrupted in the last 7 days); `aiRunsHref({}, period)` builds the same link with a period.
- **21-17** (leadership view) reads `getReport('ai-assistance', { period: 12 })`; its three tiles can reuse `reportKpiTiles` (drop `Runs in period`), `KpiTile`'s `valueFormat: 'percent'`, and `aiRunsHref`.
- **Strapi:** a month window is checked against today in `readReportRecords` (`aiRunWindow`); `AI_RUNS_OUTCOME_FILTERS` is the drill-down's closed outcome list and equals 21-06's `AI_RUN_RECORD_OUTCOMES`.

## Known Stubs

None. Task 1's interim stubs were replaced in Tasks 2 and 3.

## Threat Flags

None beyond the plan's register.
- **T-21-32:** the served rows are 21-06's allow-list, projected field by field (`servedAiRunRow`); seeded instruction, context-summary, proposal and decisions strings on every fixture run appear in no report body, no records body (defaults, `still-proposed`, `any`), no CSV table and no workbook; no schema reachable from `AiAssistanceReport`, `AiRunRecords` or `AiRunRow` names a content property (the verify's walk and the contract pin); the web schemas are closed, so a row carrying content is a contract mismatch.
- **T-21-33:** Jane, Riley, the service agent and every other non-analyst identity are 403 on the report, its records and its export; Bob without `GET:/api/v1/ai_runs/{runId}` is refused the records (21-09's test, now 200 with the read); `routes/ai-runs.ts` unchanged since the base.
- **T-21-C6:** a scope, `period=9`, a repeated value, an unknown or mis-cased outcome or operation, an upper-case, empty or 65-character provider, `window=7days`, `2026-13`, a month outside the period or in the future, and another report's selector are each refused (read, records, export, web schema).
- **T-21-C7:** recovery only within one `(operation, jobId)` group with a later completed attempt; the null-job fixture reads no recovery in the report and its records.
- **T-21-SC:** no package added.

## Commits

| Commit | Kind | Subject |
|---|---|---|
| `64ead6ca` | RED | test(21-14): expect failed AI runs served without run content |
| `c5bf8606` | contract | docs(21-14): publish the ai-assistance report key, its AI runs records and their parameters |
| `537b67b6` | GREEN (tracer) | feat(21-14): serve failed AI runs of the last seven days and their list |
| `e54e4586` | RED | test(21-14): expect the AI runs list with outcomes and filters |
| `bcdb23b7` | GREEN | feat(21-14): list AI runs with their outcomes, recovery and filters |
| `3d03709f` | fix | fix(21-14): word an AI run in the records presentation itself |
| `610007d0` | RED | test(21-14): expect the AI assistance page |
| `56265263` | GREEN | feat(21-14): show failed AI runs and AI assistance health |
| `3e42e16a` | route | test(21-14): measure the AI assistance report's first load |
| `01df061c` | fix | fix(21-14): keep the AI assistance page's own words in its view |
| (this file) | docs | docs(21-14): complete the AI assistance report plan |

## TDD Gate Compliance

Each task has a `test(21-14)` RED commit that failed for its stated reason, followed by its GREEN commit (and, for Tasks 2 and 3, one fix commit after a failed verify), whose verify then passed. No refactor commit was needed.

## Self-Check: PASSED

Every created file exists; the ten task commits exist on `csrm`; the verify logs `21-14-T1.log`, `21-14-T2.log` and `21-14-T3.log` end with `EXIT=0`; the tree was clean after each commit and for each verify run.
