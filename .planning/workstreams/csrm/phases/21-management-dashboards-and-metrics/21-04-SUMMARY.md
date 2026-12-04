---
phase: 21-management-dashboards-and-metrics
plan: 04
subsystem: web-primitives
status: complete
tags: [metrics-format, stage-presentation, run-outcomes, bar-chart, kpi-tile, sparkline, risk-trend, risk-matrix, copy-guard, route-bytes, tdd]
requires:
  - "21-01: X-68 to X-71 in docs/design/csrm-design-direction.md, and 21-UI-SPEC's pilot amendments approved at c3977132 (G-6)"
  - "21-02: REQUEST_STAGES, OPEN_REQUEST_STAGES, AGEING_BANDS, STAGE_PERCENTILE_MIN_SAMPLE (the web vocabularies mirror them; no import across the boundary)"
  - "apps/csrm/src/components/csrm/status-badge.tsx (PresentedStatusBadge, StatusPresentation; unchanged)"
  - "apps/csrm/src/components/csrm/bar-chart.tsx, kpi-tile.tsx, risk-rating-badge.tsx, horizontal-scroll-region.tsx, record-link.tsx, data-table-skeleton.tsx (tableHeaderMicroClassName)"
provides:
  - "features/reports/metrics-format.ts: requestStages, openRequestStages, ageBands, aiRunOutcomes (and their types RequestStage, OpenRequestStage, AgeBand, AiRunOutcome, SampleUnit); formatStatisticDays, formatWorkingDays, formatCalendarDays, formatRate, formatMonth, formatPartialMonth, formatSampleLine, formatPercentileShortfall, formatFallbackLine, formatHistoryLine, ageBandLabel"
  - "features/reports/metrics-status-presentation.ts: requestStagePresentation, aiRunOutcomePresentation, requestStageLabel, aiRunOutcomeLabel, stageHolderCaption"
  - "components/csrm/bar-chart.tsx: labelled rows below 768px for the column form; exported barChartToneFillClassNames and barChartPartialMarkClassName"
  - "components/csrm/kpi-tile.tsx: KpiTileProps.trend (ReactNode) in the reserved delta position"
  - "components/csrm/kpi-tile-trend.tsx: KpiTileDelta, KpiTileDeltaProps, KpiTileSparkline, KpiTileSparklineProps"
  - "components/csrm/risk-trend-chart.tsx: RiskTrendChart, RiskTrendChartProps, RiskTrendPanel, RiskTrendPoint, RiskTrendRating"
  - "components/csrm/risk-matrix.tsx: RiskMatrix, RiskMatrixPair, RiskMatrixProps, RiskMatrixPairProps, RiskMatrixCell, RiskMatrixLevel, RiskMatrixAxisCount, RiskMatrixBand"
  - "components/csrm/risk-rating-badge.tsx: exported riskRatingPresentations"
  - "lib/performance/approved-copy/21-UI-SPEC.md with its README row; the copy guard's phase21Contract and three guardedFiles entries"
affects: ["21-07", "21-08", "21-10", "21-11", "21-13", "21-14", "21-15", "21-16", "21-17"]
tech-stack:
  added: []
  patterns:
    - "Families outside the one status mapping in a report-only module, rendered through PresentedStatusBadge (20-UI-SPEC amendment 9's form)"
    - "A trend's icons in their own module (kpi-tile-trend.tsx) passed to KpiTile as a ReactNode slot, so no icon enters a first-load module"
    - "Stacked viewport and container variants (md:@md:) for a phone form with no client JavaScript"
    - "Pointer targets mirroring table cells: Link tabIndex={-1} prefetch={false} inside an aria-hidden overlay"
key-files:
  created:
    - apps/csrm/src/features/reports/metrics-format.ts
    - apps/csrm/src/features/reports/metrics-format.test.ts
    - apps/csrm/src/features/reports/metrics-status-presentation.ts
    - apps/csrm/src/features/reports/metrics-status-presentation.test.ts
    - apps/csrm/src/components/csrm/kpi-tile-trend.tsx
    - apps/csrm/src/components/csrm/risk-trend-chart.tsx
    - apps/csrm/src/components/csrm/risk-trend-chart.test.tsx
    - apps/csrm/src/components/csrm/risk-matrix.tsx
    - apps/csrm/src/components/csrm/risk-matrix.test.tsx
    - apps/csrm/src/lib/performance/approved-copy/21-UI-SPEC.md
  modified:
    - apps/csrm/src/components/csrm/bar-chart.tsx
    - apps/csrm/src/components/csrm/bar-chart.test.tsx
    - apps/csrm/src/components/csrm/kpi-tile.tsx
    - apps/csrm/src/components/csrm/kpi-tile.test.tsx
    - apps/csrm/src/components/csrm/risk-rating-badge.tsx
    - apps/csrm/src/lib/performance/approved-copy/README.md
    - apps/csrm/src/lib/performance/interface-copy-guard.test.ts
decisions:
  - "21-04: formatSampleLine joins a capped sample as `Across {k} {unit}. Newest {cap} only.` (a full stop after the sample clause) (executor decision 1, pending the pilot)."
  - "21-04: the trend table's past-month cells are named `{n} {Risk|Risks}: {Rating} at the end of {Month Year}` (from 5.1's drill-down title); current-month cells take the now link's name `{n} {Rating} {Risk|Risks} now: released and open` (executor decision 2, pending the pilot)."
  - "21-04: KpiTileDelta renders a span, not a p, so it can sit inside the trend panel's h3 as the plan's behaviour asks (executor decision 3, pending the pilot)."
  - "21-04: the compact matrix's column headers show the score visibly and keep `{label} ({score})` for assistive technology (sr-only, @md:not-sr-only); the band word in each cell does the same (executor decision 4, pending the pilot)."
  - "21-04: risk-rating-badge.tsx exports riskRatingPresentations so the matrix's band icons and words come from the badge's own map (executor decision 5, pending the pilot)."
  - "21-04: E-1 before Task 1's GREEN was measured at 9ac9b28d, before the RED commit, because a RED test importing a missing module fails next build's type check (executor decision 6, pending the pilot)."
metrics:
  duration: 95min
  completed: 2026-12-03
actuals:
  tokens: 36000
  tasks: 4
  commits: 8
---

# Phase 21 Plan 04: The Web Primitives Summary

One zod-free formatter (`metrics-format.ts`) and one report-only presentation module (`metrics-status-presentation.ts`) now say every Phase 21 stage, band, run outcome, duration, rate, month, sample and history line in the contract's words. `BarChart` draws labelled rows below 768px, `KpiTile` carries an optional trend whose delta and 32px sparkline live in `kpi-tile-trend.tsx`, `RiskTrendChart` draws X-68's small multiples with one table, and `RiskMatrix` / `RiskMatrixPair` draw X-69's native-table heat map that reads without colour. The approved 21-UI-SPEC is checked in for the copy guard. `status-badge.tsx` is unchanged, and every route stayed within its limit.

## Tasks

| Task | RED | GREEN | Verify log | EXIT | Counts |
| --- | --- | --- | --- | --- | --- |
| 1 Formatter, presentation, approved copy (tracer) | `7109a48d` | `083fd647` | `$S/T1-verify.log` | 0 | Vitest 3 files, 468 passed; typecheck, style check passed |
| 2 Bar chart phone rows, tile trend slot | `baf50007` | `21adf34e` | `$S/T2-verify.log` (background, 131 s) | 0 | Vitest 76 files, 1,767 passed; Playwright performance 19 passed (1.9 min); 12 `ROUTE_BYTES` within limits |
| 3 Trend by rating | `93268744` | `debdc5ef` | `$S/T3-verify.log` | 0 | Vitest 2 files, 451 passed |
| 4 Risk matrix | `7cef118a` | `c18469df` | `$S/T4-verify.log` (background, 169 s) | 0 | Web suite 363 files, 10,187 passed; lint; Playwright performance 19 passed (1.9 min); 12 `ROUTE_BYTES` within limits; form 17's two groups passed |

`$S` is `/private/tmp/claude-501/-Users-dylanbui-Developer-idambox/0f6c96fa-7b05-43a3-81af-1024e5340561/scratchpad/worker21/exec04`. Each verify was written byte for byte from the plan's `<automated>` (`T{n}-plan-verify.sh`) and run under bash on the committed tree. RED runs: Task 1 2 of 2 files failed to resolve their module; Task 2 4 tests failed and `kpi-tile.test.tsx` failed to resolve `./kpi-tile-trend`; Task 3 and Task 4 failed to resolve their module.

- **Task 1.** `metrics-format.ts` holds the four frozen vocabularies and the formatters (Intl en-AU at UTC; `Sept 2026`, `September 2026`, `October 2026 (to date)`; the history line's date `1 Oct 2026`). `metrics-status-presentation.ts` holds §1's eight stages and three run outcomes as frozen `Readonly<Record<…, StatusPresentation>>` with their `lucide-react` icons, imports only the type from `status-badge.tsx`, and its test renders every value through `PresentedStatusBadge` and proves the F-I5 separation from the participation family `stage`. `approved-copy/21-UI-SPEC.md` is byte-identical to the phase record (`c3977132`), the README has its row and paragraph, and the guard reads it as `phase21Contract` into `phase19Approved`, with one case proving Phase 21's words are admitted.
- **Task 2.** The column form's rows read `md:@md:hidden` and its columns `hidden md:@md:flex` (Tailwind 4.3.3 compiles the stacked variant to `@media (width >= 48rem) { @container (width >= 28rem) … }`, checked with its `compile`). The two existing column tests now expect the stacked classes. `KpiTileProps.trend` renders in the reserved delta position; with a trend, the trend and the supporting line share the frame's third row, so a strip's three-row subgrid still aligns, and without one the markup is as before. `kpi-tile.tsx` imports no new icon. `kpi-tile-trend.tsx` is in `guardedFiles`.
- **Task 3.** `RiskTrendChart` orders panels Critical to Low and adds `Not rated` only when a point is above zero; one shared maximum; each panel's h3 holds the badge, the `{n} now` RecordLink and the delta (last complete month minus the first); the plot is `BarChart`'s column form with an aria-hidden overlay of `Link tabIndex={-1} prefetch={false}` targets; one `Current month to date` legend per chart; below `@md` a `KpiTileStrip` of link tiles with the delta and sparkline; one table inside `HorizontalScrollRegion` with a sticky `Month` column, linked non-zero cells and a plain `Total`. In `guardedFiles`.
- **Task 4.** `RiskMatrix` is a native `<table>` with a visible caption, two colgroups, `Likelihood` (`rowSpan` 2, `scope="col"`) and `Consequence` (`scope="colgroup"`, `colSpan` 5), axes from the props sorted by score (likelihood highest first), cells tinted with the band's `bg-risk-*-subtle` and its icon and word in `text-risk-*`, a count link whose `after:absolute after:inset-0` covers the cell with the ring on the cell; zero is plain. Compact keys show below `@md`; the table scrolls in `HorizontalScrollRegion`; the off-scale line is a plain sum and a link per axis, absent at zero. `RiskMatrixPair` puts inherent first, `@5xl:grid-cols-2`. In `guardedFiles`.

## Route bytes (forms 14 and 15; E-1)

| Route | Base (Phase 20 gate) | E-1 before Task 1 (`9ac9b28d`) | E-1 before Task 2 (`083fd647`) | Task 2 verify (`21adf34e`) | Task 4 verify (`c18469df`) | Limit |
| --- | --- | --- | --- | --- | --- | --- |
| `/app` (Requestor and Security Analyst) | 234,657 | 234,656 | 234,654 | 234,658 (+4) | 234,657 | 300,000 |
| `/app/risks` | 289,867 | 289,866 | 289,864 | 289,868 (+4) | 289,867 | 300,000 |
| `/app/reports/risk-exposure` | 280,232 | 280,232 | 280,232 | 280,228 (−4) | 280,233 | 300,000 |
| `/app/my-risks/{documentId}` | 286,289 | 286,291 | 286,284 | 286,293 (+9) | 286,286 | 300,000 |
| `/app/requests/{documentId}` | 283,359 | 283,357 | 283,367 | 283,363 (−4) | 283,369 | 300,000 |
| The Risks route | 299,735 | 299,734 | 299,729 | 299,733 (+4) | 299,732 | 460,000 |
| the editor | 415,195 | 415,197 | 415,194 | 415,230 (+36) | 415,243 | 460,000 |
| `/app/requests` | 279,849 | 279,848 | 279,846 | 279,850 | 279,849 | 300,000 |
| `/app/risks/{documentId}` | 274,160 | 274,161 | 274,158 | 274,162 | 274,160 | 295,000 |
| `/app/assessments/{documentId}` | 284,808 | 284,804 | 284,803 | 284,810 | 284,805 | 300,000 |
| `/app/my-risks` | 278,796 | 278,795 | 278,793 | 278,797 | 278,796 | 300,000 |

Task 1's GREEN moved nothing (its modules are imported by no route). Task 2's deltas against E-1 are within ±9 bytes on the six named routes (build-to-build variation of the same size is visible between the two E-1 runs, which differ by up to 10 bytes on `/app/requests/{documentId}` with no shared module changed); the editor moved +36 then +13, both far inside its limit. No `HEADROOM_FAIL`, no override or budget changed. Every `ROUTE_BYTES` line of the Task 4 verify:

```
ROUTE_BYTES /app as the Requestor: 234657
ROUTE_BYTES /app as the Security Analyst: 234657
ROUTE_BYTES /app/requests as the Requestor: 279849
ROUTE_BYTES /app/requests/{documentId} as the Requestor: 283369
ROUTE_BYTES /app/review/assessments/{documentId} as the Security Analyst: 415243
ROUTE_BYTES /app/review/assessments/{documentId}/risks as the Security Analyst: 299732
ROUTE_BYTES /app/risks as the Security Analyst: 289867
ROUTE_BYTES /app/risks/{documentId} as the Security Analyst: 274160
ROUTE_BYTES /app/reports/risk-exposure as the Security Analyst: 280233
ROUTE_BYTES /app/assessments/{documentId} as the Requestor: 284805
ROUTE_BYTES /app/my-risks as the Secondary Requestor: 278796
ROUTE_BYTES /app/my-risks/{documentId} as the Secondary Requestor: 286286
```

E-1 logs: `$S/e1a.log` and `$S/e1b.log` (each 19 passed, 1.9 min, `EXIT=0`). Form 17: `$S/T4-pre.log` (`FORM17_OK` before the last code commit) and the Task 4 verify.

## Deviations from Plan

1. **[Rule 1 - Test] Two RED fixtures corrected in GREEN.** Task 3's RED expected no mark for a partial column, but a partial point above zero is drawn as the dashed outline; the expectation now lists the partial mark (`debdc5ef`). Task 4's RED put the linked count at Likely × Major, which the fixture's own band rule makes Critical, while naming it High; the fixture now uses Possible × Major (`c18469df`). Neither change weakens an assertion.
2. **[Rule 1 - Markup] `KpiTileDelta` renders a `span`** (`debdc5ef`; `kpi-tile-trend.tsx` is outside Task 3's file list): a `p` inside the panel's h3 is invalid HTML. The tile cases still pass unchanged.
3. **[Rule 3 - Blocking] `risk-rating-badge.tsx` exports `riskRatingPresentations`** (`c18469df`; outside Task 4's list) so the cells' band icon and word come from the badge's own map rather than a copy. One keyword; no route moved.
4. **`bar-chart.tsx` exports its tone and partial classes** (`barChartToneFillClassNames`, `barChartPartialMarkClassName`) for the sparkline and the trend's legend, so no class list is duplicated. No new import entered `bar-chart.tsx`.
5. **E-1 timing.** Before Task 1's GREEN the measurement ran at `9ac9b28d`, before the RED commit, because `next build` type-checks test files and a RED test importing a missing module would fail the build. Before Task 2's GREEN it ran on the committed Task 1 tree (`083fd647`), before Task 2's RED, for the same reason. Each measures the tree the GREEN changes.
6. **Test file name.** `metrics-status-presentation.test.ts` stays `.ts` as planned, so it renders the badges with `createElement` rather than JSX.
7. **The copy guard gains one case** (`admits Phase 21’s approved words through 21-UI-SPEC`) beyond the plan's reads.

## Executor decisions pending the pilot

1. `formatSampleLine` joins a capped sample as `Across {k} {unit}. Newest {cap} only.`
2. Trend table cell names: past months `{n} {Risk|Risks}: {Rating} at the end of {Month Year}`; the current month the now link's `{n} {Rating} {Risk|Risks} now: released and open`. The plot's micro-labels are the month alone (`Sept`).
3. `KpiTileDelta` is a span (deviation 2).
4. The compact matrix's column headers show the score and keep `{label} ({score})` for assistive technology; each cell's band word is visually hidden below `@md` and stays for assistive technology. The `Bands` key orders Low to Critical and uses the labelled `RiskRatingBadge`.
5. `Not rated` in the trend uses plain text in the h3 and the tile caption (no badge exists for it). The trend's table caption is visually hidden (the section's h3 names it), as `ReportTable`'s is; the matrix's caption is visible, since it names the side.
6. `RiskTrendChart`'s delta is shown only when a complete month exists; with one partial month alone, the panel shows none.

## For later plans

- Import the stage and outcome words only from `features/reports/metrics-status-presentation.ts` (`requestStageLabel`, `aiRunOutcomeLabel`, `stageHolderCaption`), never through `status-badge.tsx`.
- `RiskTrendChart` expects every panel's `points` aligned by month, oldest first, with the last point `partial` when the current month is included; the table's months come from the first shown panel. Hrefs and counts are the caller's (21-11 builds them).
- `RiskMatrix` looks cells up by the likelihood and consequence labels the props' axes carry; a missing cell renders `0` on the surface colour. `offScale.total` is drawn as given (21-02's fold counts a risk once).
- `KpiTile`'s `trend` is any node; pass `KpiTileDelta` and `KpiTileSparkline` from `kpi-tile-trend.tsx`, which keeps the three arrows off first-load routes.
- A plan that changes 21-UI-SPEC refreshes `approved-copy/21-UI-SPEC.md` in the same commit (README paragraph).

## Known Stubs

None. The trend chart, the matrix, the trend module and the presentation module are tested primitives that no route imports yet; 21-07 onward wire them.

## Self-Check: PASSED

All created files exist; commits `7109a48d`, `083fd647`, `baf50007`, `21adf34e`, `93268744`, `debdc5ef`, `7cef118a` and `c18469df` are on `csrm`; every verify log ends `EXIT=0`.
