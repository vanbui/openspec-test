# Phase 21 — UI Review

**Audited:** 2026-12-05 (retroactive, code at `c8ca37a32`; phase base `4d34e541b`)
**Baseline:** `21-UI-SPEC.md` (approved, with pilot amendments 1–14), `docs/design/csrm-design-direction.md`, `AGENTS.md`
**Screenshots:** not captured. By instruction no dev server or Playwright was started, so this is a static code audit. Runtime evidence comes from the 21-18 gate log (`381 passed, 0 unexpected, 0 flaky`, with axe on the new surfaces at 1440 and 375).

---

## Pillar Scores

| Pillar | Score | Key Finding |
|--------|-------|-------------|
| 1. Copywriting | 3/4 | Approved strings match closely. A few unapproved fallbacks (`Not available` with no reason) and a doubled `Newest {k} only.` sample line |
| 2. Visuals | 3/4 | The matrix and trend can be read without colour, and the focal point is clear. On phones, the partial-month mark is shown but its legend is hidden |
| 3. Color | 3/4 | No hex, rgb or brand values anywhere. Matrix band tints are not marked to print as exact colour, so they drop on paper by default |
| 4. Typography | 3/4 | The sizes used are tokens and the weights are 400/500 only. Matrix axis headers use caption size instead of the micro-label role, and report cards use an undeclared `text-heading-sm` |
| 5. Spacing | 3/4 | 24px between panels, 2px matrix gap and 44px compact cells all match. Card padding is a fixed 20px where the contract asks for 16px below 640px |
| 6. Experience Design | 3/4 | Five states are covered per section, keyboard paths are correct and names follow Label in Name. Heading order breaks in the leadership ageing empty state, and the Summary strip fails as a whole |

**Overall: 18/24**

---

## Top 3 Priority Fixes

1. **Matrix band tints are dropped when printed** (WARNING, Medium). The leadership view prints for risk committees, and on paper the matrix loses its appetite shading under the browser's default "no background graphics". Fix: add `[data-slot="risk-matrix-table"] td` (or a `data-slot="risk-matrix-cell"` on the `<td>`) to the `print-color-adjust: exact` rule at `apps/csrm/app/globals.css:1293-1297`, next to `badge` and `bar-chart-mark`.
2. **Heading order breaks in the leadership `Queue ageing` empty state** (WARNING, Medium). The order is h3 section caption, then h4 `Queue ageing`, then an **h3** `No open requests`, so screen-reader heading navigation jumps back up a level inside a section. Fix: add a `headingLevel` prop to `QueueAgeing` (`apps/csrm/src/features/reports/queue-ageing.tsx:105`). Pass `h5` from `leadership-view.tsx:252` and keep `h3` for Home and Cycle times.
3. **Section card padding does not follow the phone rule** (WARNING, Medium). At 375 the leadership and report section cards keep 20px side padding, which takes 8px from the compact matrix's width. That width is already at the edge where the matrix starts to scroll (5rem plus 5 × 44px plus gaps is about 314px). Fix: change `px-5` to `px-4 sm:px-5` and `py-5` to `py-4 sm:py-5` at `apps/csrm/src/features/reports/leadership-view.tsx:168-169` and `report-section.tsx:46-47, 85`, and change `p-5` to `p-4 sm:p-5` in `kpi-tile.tsx:52`.

---

## Detailed Findings

### Pillar 1: Copywriting (3/4)

Verified as matching the contract: the index description (`reports-page-header.tsx:8`); `Leadership view` and its description (`leadership-view.tsx:314-315`); the as-at line `Computed from recorded history as at` (`report-index.tsx:25`, amendment 11); the print note (`report-index.tsx:49`, amendment 6); the `{n} now: {Rating} {Risk|Risks}, released and open` name (`risk-trend-chart.tsx:74-76`, amendment 12); the matrix cell and off-scale names (`risk-matrix.tsx:63-70`); `Over 10 working days` (`metrics-format.ts:140`, amendment 10); the §2.3 sample, fallback and history lines (`metrics-format.ts:102-128`); family Z (`lib/api/report-refusal-copy.ts:18,51`); `{n} {records} make up this figure.` and the cleared copy (`report-drill-down.tsx:133`, `report-records-presentation.ts:298`); and `Showing the top {n} of {total} …` (`report-presentation.ts:1150-1304`). No generic `Submit`/`OK` labels.

- **WARNING (Low): `Not available` with no reason.** `leadership-view.tsx:205` (trend chart props null) and `risk-heat-map.tsx:49` (heat map `available: false`) show a bare `Not available`. The contract uses `Not available` only for a percentile under ten values, and always with `{k} of 10 needed`. Fix: give a reason, or use the section's compact error or empty copy (for example `reportEmptyStates.releasedOpenRisks`).
- **WARNING (Low): doubled sample wording.** When the sample is capped, `report-presentation.ts:670` produces `Of the newest {k} AI-written fields confirmed. Newest {k} only.`, which repeats the same number twice. Fix: when `truncated`, leave out the `Newest {k} only.` suffix, because the lead already says "newest", or follow §2.3 with `Across {k} …` plus the cap.
- **WARNING (Low): two wordings for one statistic on the throughput report.** The existing median tile reads `Across the {k} most recent releases with a submission date` (`report-presentation.ts:198-206`). The new 90th-percentile tile, which §4.4 says "shares §4.2's definition and lines", reads `Across {k} releases. Newest 5,000 only.` (`report-presentation.ts:222-229`). Fix: use `timeToReleaseSupportingText` for both tiles on `assessment-throughput`.
- **INFO: `No failed AI runs` is typed `first-use`** (`ai-assistance-report.tsx:44`). §4.3 calls it "Cleared". It renders the same copy, but the icon or treatment may differ from other cleared states. Fix: `kind: 'cleared'`.

### Pillar 2: Visuals (3/4)

- Focal point: the trend section is the first full-width card after the tiles (`leadership-view.tsx:319-320`), as §3.1 requires.
- Readable without colour (1.4.1): matrix cells carry the band icon and label at `@md` and up. In the compact form they carry the icon, the label as `sr-only`, and the `Bands` key of `RiskRatingBadge`s (`risk-matrix.tsx:97-103, 177-180`). Deltas use an icon and sign and are never coloured (`kpi-tile-trend.tsx:32-41`, UI-D5). This passes.
- Trend pointer targets are `aria-hidden` and `tabIndex={-1}`, with a hover tint only (`risk-trend-chart.tsx:138-151`), as UI-D4 requires.
- **WARNING (Low): the partial-month legend is hidden on phones while the mark is shown.** `risk-trend-chart.tsx:263` hides `Current month to date` below `@md`. The phone tiles still draw the last sparkline column as the partial mark (`risk-trend-chart.tsx:171-176`, `kpi-tile-trend.tsx:70-77`). The table row `{Month Year} (to date)` explains it lower down, but the tile does not. Fix: show the legend below `@md` as well (drop `hidden … @md:flex`, use `flex`).
- **INFO:** in the leadership view, the AI tiles are one column until the section reaches `@lg`, then three (`leadership-view.tsx:291`). §3.3 does not set this, but at 375 it matches the "AI tiles" ordering.

### Pillar 3: Color (3/4)

- A grep for hex, `rgb(`, `oklch(` and raw palette classes (`text-red-*`, `bg-white`, …) across every phase-21 `.tsx` found **0 hits**. Band colours come only through `bg-risk-*-subtle` and `text-risk-*` tokens (`risk-matrix.tsx:42-47`). Trend fills come from `barChartToneFillClassNames` via the rating `fg`. Ink is used only for links, the checked segment and focus (`focus-within:ring-ring`, `risk-matrix.tsx:86`). The 60/30/10 split holds: surface and page for structure, secondary text for captions and deltas, and ink reserved.
- **WARNING (Medium): matrix tints do not survive print.** `globals.css:1293-1297` sets `print-color-adjust: exact` only on `[data-slot="badge"]` and `[data-slot="bar-chart-mark"]`. Matrix `<td>` backgrounds (`risk-matrix.tsx:85`) and sparkline marks (`kpi-tile-trend.tsx:78`) are not covered, so Chromium removes them unless the user turns on background graphics. The meaning survives through the icon and label, but the UI-SPEC print-fidelity backstop ("tints … read") will fail on default settings. Fix: see Top fix 1.

### Pillar 4: Typography (3/4)

Font sizes in use across the phase files: `text-sm` 92 and `text-xs` 71, which are Tailwind's 14px and 12px, matching `--text-body` and `--text-caption`. The rest are tokens: `text-micro`/`micro-label`, `text-table`, `text-heading-md` (h2s), `text-display` (KPI value) and `text-heading-sm`. Weights: `font-medium` 65 and `font-normal` 3, with no 600 outside token headings. All figures use `tabular-nums`.

- **WARNING (Low): matrix axis headers use caption size, not the micro-label role.** `risk-matrix.tsx:72` (`text-xs font-medium text-foreground-secondary`), where the contract says "axis and table headers `--text-micro`". The trend and ageing tables do use `tableHeaderMicroClassName` and `micro-label` (`risk-trend-chart.tsx:186`, `queue-ageing.tsx:30`). The exception may be deliberate, because the row headers are long wrapping labels, but it is not recorded. Fix: use `micro-label` on the `Likelihood`/`Consequence` group headers, keep the caption size for the wrapping level labels, and record the exception in X-69.
- **WARNING (Low): `text-heading-sm` on the new h3 report cards** (`report-index.tsx:78`). The Typography table lists only body, caption, heading-md, display and heading-lg. Fix: confirm `--text-heading-sm` in §3.10 and cite it, or use `text-heading-md`'s neighbour that the contract names.
- **INFO:** the ageing `h4` captions in the leadership view (`leadership-view.tsx:239, 250`) use `text-xs font-medium`. The other section captions use `micro-label`, so the in-section h4s look different from the h3 micro-labels. Consider `micro-label` for consistency with §4.2's `Slowest items` h4 micro-labels.

### Pillar 5: Spacing (3/4)

Matches the contract: `gap-6` between trend panels and matrices (`risk-trend-chart.tsx:256`, `risk-matrix.tsx:195`); `border-spacing-0.5` (2px) and `p-2` (8px) cell padding (`risk-matrix.tsx:84, 142`); `w-20`/`@md:w-32` (5rem and 8rem) row-header column, and `h-11`/`w-11` 44px compact cells (`risk-matrix.tsx:145-148`); `space-y-6` (24px) between leadership sections (`leadership-view.tsx:309`) and `space-y-8` at page level. No arbitrary px or rem values. The only `[...]` classes are `text-[length:var(--text-table-size)]` and the micro token, both tokenised.

- **WARNING (Medium): card padding is a fixed 20px.** The contract says "16px card padding below 640px, 20px above". `leadership-view.tsx:168-169` and `report-section.tsx:46-47` use `py-5 px-5` at every width, as does `kpi-tile.tsx:52` (`p-5`). The pattern is inherited from Phase 7, but this phase's contract states the phone value explicitly. At 375 the extra 8px pushes the compact matrix into horizontal scroll. Fix: see Top fix 3.
- **INFO:** the ageing cards use `p-3` (12px) (`queue-ageing.tsx:71`). That is a §3.9 step, but the contract does not name it.

### Pillar 6: Experience Design (3/4)

State coverage: each leadership section has its own failure unit, with a 403 showing the permission state and anything else the retryable compact error (`leadership-view.tsx:126-131`). There is a page-level error only when every read fails (`:303, 317`). Loading uses `LeadershipViewSkeleton` inside the `Loading reports` status (`report-index.tsx:126-143`). The heat map has matrix skeletons (`risk-heat-map.tsx:69-86`) and a filtered empty state with `Clear filters` (`:51`). The drill-down has the cleared state (`report-drill-down.tsx:117-126`) and family Z refusals. `Print` is shown only after a successful authorised read (`(report-index)/page.tsx:66`, amendment 6). Keyboard: one tab stop per matrix cell through the stretched link with a ring on the cell, zero counts are plain text (`risk-matrix.tsx:79-95`), and chart targets are outside the tab order. Label in Name holds for the trend `now` links, table cells, matrix cells, off-scale links and ageing cells: every `aria-label` begins with the visible figure. The gate log shows axe clean at 1440 and 375.

- **WARNING (Medium): heading order in the leadership ageing empty state.** `queue-ageing.tsx:105` hard-codes `headingLevel="h3"`. Under the leadership view's h3 caption and h4 `Queue ageing` (`leadership-view.tsx:250-252`), this gives h3 → h4 → h3. Axe does not flag heading order, because it is a best-practice rule and not serious or critical, so the gate did not catch it. Fix: see Top fix 2.
- **WARNING (Low): one failed read blanks all four summary tiles.** `leadership-view.tsx:185-194`: if the trend read fails but exposure succeeds, `Reviews overdue` is hidden as well, behind the compact error. §3.2 treats the summary as a single section, so this is allowed, but it hides a valid figure. Fix: render the tiles that did read and put the compact error in place of the missing ones.
- **WARNING (Low): the ageing table has no named scroll region.** `queue-ageing.tsx:108` shows a seven-column table from `@xl` (36rem) with no `HorizontalScrollRegion`. With long band headers in a narrow Home widget it may overflow its card instead of scrolling inside a named region (§1.4.10). Fix: wrap `AgeingTable` in `HorizontalScrollRegion label={tableCaption}`, as `risk-trend-chart.tsx:195` does.
- **INFO:** the `Print` button is `size="sm"` (`print-button.tsx:14`). Check that it meets the 24px minimum target and that `.page-header-actions > *` makes it full width at 375, as §3.3 asks. The stylesheet comment at `page-header.tsx:15` says it does.

---

## Registry Safety

Registry audit: 0 third-party blocks (the UI-SPEC lists only shadcn official, with no new blocks). No flags.

---

## Files Audited

- `apps/csrm/app/(app)/app/reports/(report-index)/page.tsx`, `[reportKey]/page.tsx`, `[reportKey]/records/*`, `app/globals.css` (print rules 1206–1345)
- `apps/csrm/src/components/csrm/{risk-matrix,risk-trend-chart,kpi-tile,kpi-tile-trend,segmented-control,bar-chart}.tsx`
- `apps/csrm/src/features/reports/{leadership-view,report-index,print-button,reports-page-header,queue-ageing,report-section,report-drill-down,ai-assistance-report,report-presentation,metrics-format,report-records-presentation}.ts(x)`, `apps/csrm/src/lib/api/report-refusal-copy.ts`
- `apps/csrm/src/features/risks/{risk-heat-map,risk-register}.tsx`, `apps/csrm/src/features/assessments/assessment-list.tsx` (`In stage`), `apps/csrm/src/features/requests/request-table.tsx` (Requestor caption)
- Gate evidence: `21-18-gate-2.log` (381 passed, 0 unexpected)
