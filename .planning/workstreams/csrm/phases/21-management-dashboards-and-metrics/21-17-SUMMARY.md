---
phase: 21-management-dashboards-and-metrics
plan: 17
subsystem: analyst-reports
status: complete
tags: [reports, leadership-view, report-index, print, a4, data-report-document, label-in-name, wcag-2.5.3, risk-trend, risk-matrix, cycle-times, ai-assistance, accepted-risks-and-exceptions, route-budget, key-routes, p21-e9, p21-e10, dash-04, dash-05, tdd]
requires:
  - "21-04: RiskTrendChart, RiskMatrixPair, KpiTile, KpiTileStrip"
  - "21-08: QueueAgeing and queueAgeingViews; the cycle-times presentation"
  - "21-11: the risk-trend presentation; 21-14: the AI assistance presentation"
  - "21-16: heatMap, underAssessment and acceptedReviews with their presentation (riskMatrixRows, acceptedReviewRows, UnderAssessmentMatrixLinkRow)"
  - "report-service.ts: getReport, listReportDefinitions; globals.css's @page csrm-report, [data-report-document] and [data-print=\"hidden\"] (read only)"
provides:
  - "web: LeadershipView (leadership-view.tsx), readLeadershipReads's four getReport reads in Promise.allSettled, each section failing alone; LeadershipViewSkeleton (a server module) in (report-index)/loading.tsx"
  - "web: the Reports index's h2 Leadership view, its six sections, then h2 All reports with seven h3 cards in the served order; the index's own as-at line (Computed from recorded history as at {date}.)"
  - "web: PrintButton (print-button.tsx, zod-free client island) on the index and before Export on every report page; the print-only note (printNoteText, ReportPrintNote); data-report-document on the leadership view and the report page"
  - "web: the trend's now link named {n} now: {Rating} {Risk|Risks}, released and open (pilot amendment 12)"
  - "performance.spec.ts: /app/reports as the Security Analyst in KEY_ROUTES at 300,000"
  - "21-16 fixes after P21-E10: the Accepted tile's Released Risks with an acceptance in force (amendment 13); Rated Ineffective as the ineffective-control alerts' own count with Includes Risks under assessment"
affects: ["21-18"]
tech-stack:
  added: []
  patterns:
    - "A composed view reads each report in Promise.allSettled and renders each section from its own read or its compact error; the page error only when every read fails"
    - "Print reuses the existing hooks only: data-report-document, data-print=\"hidden\", hidden print:block, print:break-inside-avoid; no CSS file"
    - "A link whose name is longer than its text begins with the visible text, unbroken (WCAG 2.5.3)"
    - "A tile whose list is not the report's own population takes that list's own count, read beside the report"
key-files:
  created:
    - apps/csrm/src/features/reports/leadership-view.tsx
    - apps/csrm/src/features/reports/leadership-view-skeleton.tsx
    - apps/csrm/src/features/reports/leadership-view.test.tsx
    - apps/csrm/src/features/reports/print-button.tsx
    - apps/csrm/src/features/reports/print-button.test.tsx
  modified:
    - apps/csrm/e2e/performance.spec.ts
    - apps/csrm/e2e/analyst-insights.spec.ts
    - apps/csrm/e2e/exports-and-imports.spec.ts
    - apps/csrm/app/(app)/app/reports/(report-index)/page.tsx
    - apps/csrm/app/(app)/app/reports/(report-index)/loading.tsx
    - apps/csrm/app/(app)/app/reports/[reportKey]/page.tsx
    - apps/csrm/src/components/csrm/risk-trend-chart.tsx
    - apps/csrm/src/components/csrm/risk-trend-chart.test.tsx
    - apps/csrm/src/features/reports/report-index.tsx
    - apps/csrm/src/features/reports/reports-page-header.tsx
    - apps/csrm/src/features/reports/report-detail.tsx
    - apps/csrm/src/features/reports/report-presentation.ts
    - apps/csrm/src/features/reports/risk-exposure-report.tsx
    - apps/csrm/src/features/reports/reports-pages.test.tsx
    - apps/csrm/src/features/reports/report-presentation.test.ts
    - apps/csrm/src/features/reports/report-views.test.tsx
    - apps/csrm/src/features/reports/figure-link-audit.test.ts
    - apps/csrm/src/features/reports/risk-trend-report.test.tsx
    - apps/csrm/src/features/reports/ai-assistance-report.test.tsx
    - apps/csrm/src/features/reports/cycle-times-report.test.tsx
    - apps/csrm/src/lib/performance/interface-copy-guard.test.ts
    - apps/csrm/src/lib/performance/approved-copy/21-UI-SPEC.md
    - apps/csrm/src/lib/performance/approved-copy/README.md
    - apps/csrm/src/lib/testing/e2e-ui-state-route-authorization.test.tsx
    - apps/backend/tests/analyst-reports.integration.test.ts
    - .planning/workstreams/csrm/phases/21-management-dashboards-and-metrics/21-UI-SPEC.md
decisions:
  - "21-17: decisions 1 to 11 and deviations 1 to 6 confirmed by the pilot (P21-E10)."
  - "21-17: decisions 12 to 23 below, each an executor decision, pending the pilot's confirmation."
metrics:
  duration: 180min
  completed: 2026-12-05
  tasks: 3
  files: 31
estimate:
  tokens: 160000
  tasks: 3
actuals:
  tokens: 25200
  tasks: 3
  commits: 15
---

# Phase 21 Plan 17: The Leadership View on the Reports Index Summary

The Reports index leads with D-19's leadership view. A risk committee reads, on one page, the summary tiles, open released Risks by residual rating over 12 months, the risk matrix with the under-assessment row after it, time to release and stage times with team ageing, accepted risks and exceptions by review state, and AI assistance health. Each section reads its own report in `Promise.allSettled`, takes its links from the report pages' builders, and fails alone. `All reports` follows with the seven cards in the served order. `Print` sits on the index and before `Export` on every report page, and prints on A4 through the existing hooks with a closing note. After the pilot's P21-E10, the trend's `now` link is named from its visible text (WCAG 2.5.3), and 21-16's Accepted copy and Rated Ineffective figure are fixed. The full Playwright run passes against the empty allow-list. `/app/reports` measures 267,175 of 300,000.

## The base

Read by form 5 (21) from `21-PLAN-CHECK.md` in every verify (`PHASE_21_BASE=4d34e541`). Each verify's base read and first-parent segment walk passed: no merge since the base. Form 17 read `PHASE_21_GATE` (`028aa800`) from its single line and passed in Task 3's runs.

## What was built

### Task 1 (tracer): the leadership view leads Reports
- `872594aa7` adds `{ route: '/app/reports', actor: 'Security Analyst', … }` to `KEY_ROUTES` at the default budget, alone, before it is measured.
- `LeadershipView` (Server Component) renders from `readLeadershipReports(servedKeys)`: `getReport('risk-trend', { period: 12 })`, `getReport('risk-exposure')`, `getReport('cycle-times', { period: 12 })` and `getReport('ai-assistance', { period: 12 })` in `Promise.allSettled`, only for the served reports.
- Sections in UI-D9's order: a visually hidden `Summary` (four tiles, `Reviews overdue` opening the Accepted risks view with `decisionReview=overdue`); the trend; the risk matrix with `Under assessment` {n} after the matrices; `Time to release and stage times` (two tiles, the stage table, `QueueAgeing` without its control, the history line); `Accepted risks and exceptions`; `AI assistance`. Footers read `Open the {report title} report` with the period.
- `ReportIndex` gains h2 `All reports` with h3 cards in the served order; each card's link keeps its report title as its exact name. The index builds its own as-at line, `Computed from recorded history as at {date}.` (amendment 11); `asAtLabel` is unchanged for the report pages.
- `(report-index)/loading.tsx` renders `ReportsPageHeader`, `LeadershipViewSkeleton` (a server module importing no client module) and the catalogue skeleton with `Loading reports`. The route boundary guard gained no exception.
- `analyst-insights.spec.ts`'s index test reads `Leadership view`, `All reports` and the served card order.

### Task 2: Print on the index and every report page
- `PrintButton` (`'use client'`, zod-free): an outline `Print` with `Printer` calling `window.print()`.
- The index header passes `<PrintButton />` only after the capability check and only when a leadership figure was read. Each report page's actions read the period control, then `[Print, Export]`, Export last in the markup.
- The print-only note, `Printed from CSRM on {instant} ({zone}). Figures count the records the printing Security Analyst can read, as at {date}.`, is `hidden print:block text-xs`, shared by the index and the report page.
- `data-report-document` sits on the leadership view and on `ReportDetailLayout`'s root; the catalogue, the header actions and the period-free footer links carry `data-print="hidden"`; chevrons hide in print. `globals.css` is unchanged and no CSS file was added.

### Task 3: desk and phone layouts, then the full run
- Summary tiles two by two below `lg` and four in a row from it; AI tiles one column, then `@lg:grid-cols-3`; sections 5 and 6 in one `leadership-pair` grid (`lg:grid-cols-2`); the body capped by `max-w-container-max`. The DOM order equals §3.3's 375px reading order; the ageing table becomes cards below `@xl`; the accepted table keeps three columns.
- The first full run stopped on axe's `label-content-name-mismatch` at the trend's `now` links (the D-24 stop P21-E10 ruled on). `2f6cd6703` names the link `{n} now: {Rating} {Risk|Risks}, released and open` (pilot amendment 12), and the rerun passed.

### After P21-E10 (in this plan's session)
- **Pilot amendments 12 to 14** are recorded in 21-UI-SPEC under "Pilot amendments during execution (P21-E10, 2026-12-05)", and §2.1 carries the new name. The approved-copy snapshot was refreshed verbatim in the same commit, with its README row and the guard's note.
- **21-16's fixes**, test-first (21-16-SUMMARY "Fixes after P21-E10"): the Accepted tile reads `Released Risks with an acceptance in force` (amendment 13). Rated Ineffective is the ineffective-control alerts' own count, read from the alert summary beside the control-effectiveness report, with `Includes Risks under assessment` (the second option; no existing list counts the released-only figure exactly).

## Verification

`$S` is `worker21/exec17`. Each verify was extracted byte for byte from the plan (`bash -n` clean) and run detached on the committed tree.

| Run | Log | EXIT | Counts |
|---|---|---|---|
| E-1 before Task 1 GREEN | `e1-before-t1.log` | 0 | performance 25 passed |
| Task 1 verify as extracted (`8b8f23f2e`) | `21-17-T1.log` | **1** | (a) the index h3 order in analyst-insights, (b) a 375px overflow from the trend table's scroller, (c) the P21-E9 test. (a) and (b) fixed in `6fa11e6b7` |
| **Task 1 verify, P21-E9 form** (`6fa11e6b7`) | `21-17-T1b.log` | **0** | vitest 22 files, 934; typecheck, style, lint; `SPEC expected=17 unexpected=0 flaky=0 skipped=0`; performance 25 passed; no `HEADROOM_FAIL`; clean tree |
| **Task 2 verify** (`d3ea35fc4`) | `21-17-T2.log` | **0** | vitest 23 files, 954; typecheck, style, lint; file and print checks; `globals.css` unchanged; performance 25 passed; no `HEADROOM_FAIL`; clean tree |
| Task 3 GREEN pre-commit | (inline) | 0 | web suite 374 files, 10,518; reports and performance 23 files, 960; typecheck; style 0 violations; lint; form 17 `lms-fixed-inputs` and `e2e-helpers` |
| Task 3 verify, first run (`9a15a5cb3`) | `21-17-T3.log` | **1** | vitest 960; web suite 10,518; typecheck, style, lint; form 17 passed; `E2E expected=373 unexpected=3 flaky=0 skipped=40 allowed=0 listed=0`: the axe stop (desktop `accessibility.spec.ts:401`) and the exports journey in both projects (fixed in `898b24e3a`, 4 passed in `exports-fix.log`). Stopped before form 14 |
| 21-16 Task 4 verify, P21-E9 form, after the 21-16 fixes (`2f6cd6703`) | `21-16-T4-refix.log` | **0** | api:check; vitest 29 files, 1,550; web suite 374 files, 10,525; targeted Strapi 168/168/0/0; guards 2,029/2,017/0/12; vocabulary checks; form 17; `SPEC expected=17 unexpected=0 flaky=0 skipped=0`; performance 25 passed |
| **Task 3 verify, rerun** (`2f6cd6703`) | `21-17-T3-rerun.log` | **0** | vitest 23 files, 967; web suite 374 files, 10,525; typecheck, style, lint; `max-w-container-max` and no hard-coded colour; `globals.css` unchanged; form 17 `lms-fixed-inputs` and `e2e-helpers`; `E2E expected=376 unexpected=0 flaky=0 skipped=40 allowed=0 listed=0` (53.3 min; about 54 min for the whole verify); every `ROUTE_BYTES` within its limit; clean tree |

The P21-E9 test (`a Security Analyst goes from the dashboard to an alert…`) passed in both full runs.

**Strapi.** The plan changes no Strapi source and runs no Strapi suite. The 21-16 fixes add one integration test. It ran in `B-strapi.log` with `analyst-alerts.integration`: 34 tests, 34 passed. It ran again in the 21-16 re-verify's targeted set (168/168) and guards (86 files, 2,029/2,017/0/12).

## Route bytes (forms 14 and 15; E-1; F-B23)

| Route | Before T1 GREEN | After T1 (T1b) | After T2 | After the P21-E10 fixes (21-16 re-verify) | After T3 (rerun) | Limit |
|---|---|---|---|---|---|---|
| `/app` (Requestor and Security Analyst) | 239,216 | 239,215 | 239,214 | 239,216 | 239,216 | 300,000 |
| `/app/requests` | 280,697 | 272,433 | 272,432 | 272,434 | 272,434 | 300,000 |
| `/app/requests/{documentId}` | 283,381 | 283,382 | 283,381 | 283,389 | 283,391 | 300,000 |
| `/app/review/assessments/{documentId}` | 414,061 | 414,063 | 414,058 | 414,061 | 414,052 | 460,000 |
| `/app/review/assessments/{documentId}/risks` | 300,296 | 300,303 | 300,296 | 300,298 | 300,300 | 460,000 |
| `/app/risks` and `?display=heat-map` | 285,987 | 285,982 | 285,981 | 285,983 | 285,983 | 300,000 |
| `/app/risks/{documentId}` | 274,184 | 274,183 | 274,179 | 274,185 | 274,183 | 295,000 |
| `/app/reports/risk-exposure`, `cycle-times`, `risk-trend`, `ai-assistance` | 275,947 | 275,964 | 276,141 | 276,146 | 276,150 | 300,000 |
| `/app/reports/{reportKey}/records` | 269,033 | 269,116 | 269,124 | 269,126 | 269,126 | 300,000 |
| `/app/assessments/{documentId}` | 284,893 | 284,902 | 284,895 | 284,892 | 284,901 | 300,000 |
| `/app/my-risks` | 279,396 | 279,395 | 279,394 | 279,396 | 279,396 | 300,000 |
| `/app/my-risks/{documentId}` | 286,195 | 286,198 | 286,198 | 286,196 | 286,199 | 300,000 |
| `/app/reports` (Security Analyst; new key route) | 235,472 | 267,006 | 267,173 | not in that verify's list | **267,175** | 300,000 |

- Task 3's GREEN changed only class names in a Server Component, and the first Task 3 run stopped before form 14, so its after figures come from the rerun.
- The 21-16 fixes touch `report-detail.tsx` (a shared first-load module: one type-only import and an optional prop), `report-presentation.ts` and `[reportKey]/page.tsx` (a server-side alert read). E-1 measured them in the 21-16 re-verify: the report routes went from 276,141 to 276,146.
- No route is over its limit. No budget, override or shared first-load import changed.

## Deviations from Plan

Deviations 1 to 6 are **confirmed by the pilot (P21-E10)**.

1. **[P21-E9] Task 1's verify ran in the narrowed form** (confirmed by the pilot, P21-E10): `--grep-invert` on the P21-E9 test's exact title, in the isolated analyst-insights run only (`21-17-T1-verify-narrowed.sh`). The test was not changed, and it passed in both full runs.
2. **[Rule 1] `risk-trend-chart.tsx`, outside the plan's list (`6fa11e6b7`)** (confirmed by the pilot, P21-E10). TrendTable's `HorizontalScrollRegion` lacked `overflow-x-auto`, so the table widened the page at 375px (scrollWidth 411). In the same commit, analyst-insights' index test asserts the served card order.
3. **[Rule 3] `risk-exposure-report.tsx`, outside the plan's list** (confirmed by the pilot, P21-E10): it exports `RiskMatrixBody` and `UnderAssessmentMatrixLinkRow` for the leadership view.
4. **[Rule 3] The viewer's zone is mocked in three tests outside the plan's list** (confirmed by the pilot, P21-E10): `risk-trend-report.test.tsx`, `ai-assistance-report.test.tsx` and `cycle-times-report.test.tsx` render ReportDetailContent, which reads the zone cookie for the print note.
5. **[Rule 1] `exports-and-imports.spec.ts`, outside the plan's list (`898b24e3a`)** (confirmed by the pilot, P21-E10): it expected Risk exposure's 5 export tables; 21-16 (D-20) made them 9.
6. **[Rule 3] E-1's before figures for Tasks 2 and 3 come from the previous verify** (confirmed by the pilot, P21-E10), because the RED commits change only tests (the 20-22 precedent).
7. **[P21-E10] Task 3's verify was rerun after the pilot's ruling.** The first run's three `NOT_ALLOWED` were the exports journey (both projects, fixed in `898b24e3a`) and the `now` links' Label in Name (fixed in `2f6cd6703`, pilot amendment 12). The verify script is unchanged.
8. **[P21-E10] 21-16's two fixes were made in this plan's session**, test-first, in files outside 21-17's list:
   - `report-presentation.ts`, `report-detail.tsx` and `[reportKey]/page.tsx`;
   - their tests, `figure-link-audit.test.ts` and `e2e-ui-state-route-authorization.test.tsx` (which mocks the alert summary the page now reads);
   - `apps/backend/tests/analyst-reports.integration.test.ts` (test only: the fixtures keep each Control Implementation's documentId, and the new equality test).
   Their commits carry the `21-16` scope.
9. **[P21-E10] The copy records changed with the code:** 21-UI-SPEC §2.1 and the pilot amendments 12 to 14, the approved-copy snapshot (byte-identical, `cmp`), its README row, and the guard's note ("pilot amendments 1 to 14").

## Executor decisions

Decisions 1 to 11 are **confirmed by the pilot (P21-E10)**:

1. The definitions read comes first. Only served reports are read. If the definitions read failed, all four are read and Strapi authorises each.
2. The page error shows only when the definitions read and every leadership read fail. A failed catalogue shows its own compact error.
3. When all four leadership reads fail, one compact leadership-view error replaces the sections.
4. The Summary is one failure unit: a failed trend or exposure read shows its compact error.
5. A 403 in a section shows the compact permission state.
6. The empty fixture renders the catalogue's empty state only.
7. The accepted table uses the server StatisticTable, not the client ReportTable.
8. The phrase `authorised scope` (from the approved header description) is sanctioned in the copy guard.
9. The h4 labels `Time in each stage` and `Queue ageing` sit inside the stage section.
10. The as-at date is the first successful read's `today`, in the order trend, exposure, cycle times, AI.
11. The reports-page-header description changed in Task 1 rather than Task 2.

Each of the following is an **executor decision, pending the pilot's confirmation**:

12. The index header renders inside `ReportIndexContent` after the reads, as the report page does. The Suspense fallback and `loading.tsx` carry the plain header, and `ReportsPage` stays synchronous.
13. Index Print shows only when a leadership figure was read (`today !== null`): not on refusal, on the page error, on the loading, error, permission or empty fixtures, or when nothing is served. Report Print shows only after a successful read, including the populated fixture.
14. The print note reads `Printed from CSRM on {formatInstant date-time} ({zone}). Figures count …, as at {date}.`, the zone from `readViewerTimeZone()` or `UTC` when unknown; `hidden print:block text-xs`; it lives in `report-index.tsx` (`printNoteText`, `ReportPrintNote`) and is shared with the report page.
15. On the index, `data-report-document` is on a wrapper around the header, the content and the note, and on the LeadershipView root; on the report page, on ReportDetailLayout's root. This avoids a named-page break between the header and the body.
16. Chevrons hide in print with `print:[&_.lucide-chevron-right]:hidden` on the leadership root and the report page root; the catalogue section and the leadership footers carry `data-print="hidden"`.
17. Report header actions are the period control, then a group of `[Print, Export]` (`flex-col md:flex-row`), with Export last in the markup.
18. The report filter row prints, so the scope stays on paper.
19. The AI tiles are one column on a phone and `@lg:grid-cols-3` in the section. Sections 5 and 6 sit in one `data-slot="leadership-pair"` grid (`lg:grid-cols-2`), rendered when either section is present.
20. **21-16 decision 16's fix takes the second option:** Rated Ineffective is the alert summary's `byKind['ineffective-control']`, read beside the control-effectiveness report only, since no existing list counts the released-only figure exactly and a stage on the alerts or a both-stage count in the report would be a contract change. A failed alert read leaves the tile `Not available` and plain, and the report still renders.
21. Rated Ineffective's supporting line is `Includes Risks under assessment`, 11-UI-SPEC's approved scope line without its full stop, as the report's other tile lines are written (`Released Risks only`, `Not yet released`).
22. Pilot amendments 12 to 14 sit under a new heading after the approved 1 to 11, each marked "approved by the pilot, P21-E10, 2026-12-05". The retired strings are described, not backticked, so the guard's approved set does not readmit them.
23. The trend chart's unit test now asserts that the `now` link's name begins with its visible text, so a later rename cannot reintroduce the Label in Name failure without failing a unit test first.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register.
- **T-21-39:** the capability gate runs before any read, no Print shows for a refused viewer, and Strapi refuses every report read (reports-pages tests: no read and no Print for a Requestor).
- **T-21-D4:** `globals.css` is unchanged and no CSS file was added (each verify); the skeleton is a server module, and the boundary guard gained no exception.
- The control-effectiveness page's alert-summary read uses an existing operation and grant that the analyst already reads on Home. Strapi authorises it, and a refused or failed read shows only `Not available` on that one tile.

## For later plans

- **21-18:** `/app/reports` is a key route at 267,175; the report routes are at 276,150. The full suite stands at `E2E expected=376 unexpected=0 flaky=0 skipped=40`.
- **The verifier's gap closure (P21-E9):** `analyst-insights.spec.ts`'s cycle-times walk is still order-dependent alone. It passed in both full runs.
- Any new link whose name is longer than its text must begin with the visible text (axe's `label-content-name-mismatch` now scans the index and the trend).
- A tile whose list is not the report's population reads that list's own count beside the report (Rated Ineffective ← `GET /v1/alerts/summary`).
- `PHASE_21_GATE=028aa80001ce29a34fc57546adbb46c31584deda`.

## Commits

| Commit | Kind | Subject |
|---|---|---|
| `872594aa7` | entry | test(21-17): measure the Reports index |
| `ad29a8462` | RED T1 | test(21-17): expect the leadership view at the top of Reports |
| `8b8f23f2e` | GREEN T1 (tracer) | feat(21-17): lead Reports with the leadership view |
| `6fa11e6b7` | fix (Rule 1) | fix(21-17): keep the trend table's scroller inside its region at 375px |
| `d1c225f42` | RED T2 | test(21-17): expect Print and the printed note |
| `d3ea35fc4` | GREEN T2 | feat(21-17): print the leadership view and each report on A4 |
| `be1e37aba` | RED T3 | test(21-17): expect the leadership view's layouts |
| `9a15a5cb3` | GREEN T3 | feat(21-17): lay out the leadership view for desk and phone |
| `898b24e3a` | fix (Rule 1) | fix(21-17): count Risk exposure's nine export tables in the list exports journey |
| `207c40188` | RED (21-16 fix A) | test(21-16): expect the Accepted tile to say the acceptance is in force |
| `72b4a5366` | fix (21-16 fix A) | fix(21-16): say the Accepted tile counts the acceptances in force |
| `3a7af73dd` | RED (21-16 fix B) | test(21-16): expect Rated Ineffective to equal the alert list it opens |
| `f4875ab57` | fix (21-16 fix B) | fix(21-16): count Rated Ineffective as the ineffective-control alerts it opens |
| `89f69d854` | RED (amendment 12) | test(21-17): expect the trend's now link named from its visible text |
| `2f6cd6703` | fix (amendment 12) | fix(21-17): name the trend's now link from its visible text, and record pilot amendments 12 to 14 |
| (this file's) | docs | docs(21-17): complete the leadership view plan |

The worker's STATE record of the stop (`9c45be432`) and the pilot's ruling P21-E10 (`ac4a217b8`) are not this plan's commits; the 21-15 and 21-16 SUMMARY markings are their own `docs(21-15|21-16)` commit.

## TDD Gate Compliance

Each task has a `test(21-17)` RED commit that failed for its stated reason, followed by its `feat(21-17)` GREEN. Task 1 and Task 3 each have one Rule 1 fix after GREEN. Amendment 12 has its own RED (`89f69d854`, 4 failing tests) and fix. The two 21-16 fixes each have a RED (2 and 8 failing web tests) and a fix. The Strapi equality test in `3a7af73dd` passes at RED by design: it proves the alert summary and list agree, the invariant the web fix then reads.

## Self-Check: PASSED
