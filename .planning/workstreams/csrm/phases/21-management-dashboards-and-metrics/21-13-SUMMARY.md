---
phase: 21-management-dashboards-and-metrics
plan: 13
subsystem: risk-register-heat-map
status: complete
tags: [risk-register, heat-map, show-as, segmented-control, risk-matrix, position-filters, exception-filter, not-on-scale, filter-chips, loading-boundary, route-budget, key-routes, frozen-gate, p21-e6, p21-e7, d-15, d-16, d-26, f-w2, f-w14, sc2, tdd]
requires:
  - "21-12: getRiskHeatMap(query), riskHeatMapResponseSchema, the five filter values (inherentLikelihood, inherentConsequence, residualLikelihood, residualConsequence, exception) in risk-schema.ts, meta.scale on the register payload, riskRegisterPositionFilterKeys, LIST_FILTER_INVALID"
  - "21-04: RiskMatrixPair and RiskMatrixProps (components/csrm/risk-matrix.tsx), approved-copy/21-UI-SPEC.md"
  - "21-07: listFilterRefusal (lib/api/report-refusal-copy.ts, family Z)"
  - "21-14: the KEY_ROUTES and guardedFiles entries this plan appends after"
provides:
  - "risk-domain.ts: registerDisplays, RegisterDisplay, parseRegisterDisplay, positionFilterLabels, notOnScaleValue/notOnScaleLabel, exceptionFilterLabel, exceptionFilterOptions, positionFilterValueLabel, RegisterScaleLevels, positionFilterOptions(scale, axis), registerDisplayHref, registerHeatMapClearedHref, heatMapCellHref, offScaleHref, registerScopeLine, registerRiskCount"
  - "risk-heat-map.tsx (a Server Component): RiskRegisterHeatMap, RiskRegisterHeatMapSkeleton"
  - "(register)/page.tsx: display=heat-map reads getRiskHeatMap inside its own Suspense, rendered to RiskRegisterTable as the heatMap slot; 403, Z1 and retry states; meta.scale handed to the filters as pickerOptions.scale"
  - "risk-register.tsx: Show as (Table, Heat map) first in the toolbar; the heat-map display's own chip row and Clear filters; the five keys in filterKeys and clearFilters"
  - "risk-register-more-filters.tsx: Inherent and Residual likelihood and consequence, and Exception, in More filters and the phone sheet; RiskRegisterMoreFilterOptions.scale"
  - "risk-register-chips.ts: the five {Filter}: {label} chips after Decision review"
  - "segmented-control.tsx: an optional decorative icon per option"
  - "(register)/loading.tsx: a light, register-shaped skeleton from Skeleton alone (P21-E6)"
  - "KEY_ROUTES: /app/risks?display=heat-map at the default 300,000 (first figure 285,982)"
  - "21-gate-static.sh amended for P21-E7 (5ab01084); PHASE_21_GATE=5ab01084; form 17 in 21-13 and 21-15 to 21-18 reads its groups from that copy"
affects: ["21-15", "21-16", "21-17", "21-18"]
tech-stack:
  added: []
  patterns:
    - "A server-rendered display reaches a client table as a ReactNode slot, so no 'use client' module imports it and the route's client bundle does not grow with it"
    - "A route's loading.tsx draws its page's shape from Skeleton alone and never renders a client feature module, or Turbopack builds a second chunk group of that module beside the page's"
    - "A frozen-gate pin for an approved edit holds the SHA-256 of the diff's changed lines, so any other edit to the file fails"
key-files:
  created:
    - apps/csrm/src/features/risks/risk-heat-map.tsx
    - apps/csrm/src/features/risks/risk-heat-map.test.tsx
    - apps/csrm/src/features/risks/risk-register-loading-boundary.test.tsx
  modified:
    - apps/csrm/src/features/risks/risk-domain.ts
    - apps/csrm/src/features/risks/risk-domain.test.ts
    - apps/csrm/app/(app)/app/risks/(register)/page.tsx
    - apps/csrm/app/(app)/app/risks/(register)/loading.tsx
    - apps/csrm/src/features/risks/risk-register-page.test.tsx
    - apps/csrm/src/features/risks/risk-register.tsx
    - apps/csrm/src/features/risks/risk-register.test.tsx
    - apps/csrm/src/features/risks/risk-register-more-filters.tsx
    - apps/csrm/src/features/risks/risk-register-chips.ts
    - apps/csrm/src/features/risks/risk-register-chips.test.ts
    - apps/csrm/src/components/csrm/segmented-control.tsx
    - apps/csrm/src/lib/performance/interface-copy-guard.test.ts
    - apps/csrm/src/lib/performance/route-boundary-client-imports.test.ts
    - apps/csrm/e2e/performance.spec.ts
    - .planning/workstreams/csrm/phases/21-management-dashboards-and-metrics/21-gate-static.sh
    - .planning/workstreams/csrm/phases/21-management-dashboards-and-metrics/21-PLAN-CHECK.md
    - .planning/workstreams/csrm/phases/21-management-dashboards-and-metrics/21-13-PLAN.md
    - .planning/workstreams/csrm/phases/21-management-dashboards-and-metrics/21-15-PLAN.md
    - .planning/workstreams/csrm/phases/21-management-dashboards-and-metrics/21-16-PLAN.md
    - .planning/workstreams/csrm/phases/21-management-dashboards-and-metrics/21-17-PLAN.md
    - .planning/workstreams/csrm/phases/21-management-dashboards-and-metrics/21-18-PLAN.md
decisions:
  - "21-13: the scope line joins the chip values in the chip row's order (`Risks matching: Open · Released.`); the plan's example order matches no chip order (executor decision 1, confirmed by the pilot (P21-E6))."
  - "21-13: each matrix caption reads `{Inherent|Residual} risk matrix: {scope line}` (executor decision 2, confirmed by the pilot (P21-E6))."
  - "21-13: the filtered empty state replaces the matrices only when filters are set; an empty, unfiltered register keeps its zero matrices as data (executor decision 3, confirmed by the pilot (P21-E6))."
  - "21-13: the heat-map read shows 403 as the register's permission state, 400 LIST_FILTER_INVALID as listFilterRefusal with Clear filters, and anything else as `We couldn’t load the Risk register` with Try again as a link to the same address, adding no client module (executor decision 4, confirmed by the pilot (P21-E6))."
  - "21-13: in heat-map display the list read is always the register's page 1, so the table's out-of-range page correction cannot fire there (executor decision 5, confirmed by the pilot (P21-E6))."
  - "21-13: 21-12's riskRegisterPositionFilterKeys is kept instead of the plan's positionFilterKeys, and the label, href, scope-line and count helpers join risk-domain.ts (executor decision 6, confirmed by the pilot (P21-E6))."
  - "21-13: the new risk-domain.ts helpers keep no module-level values (their key lists and number format live inside the functions), so none reaches the browser (executor decision 7, confirmed by the pilot (P21-E6))."
  - "21-13: the five position and exception chips follow Decision review and precede the target dates, the address order of filterKeys (executor decision 8, confirmed by the pilot (2026-12-05))."
metrics:
  duration: 109min
  completed: 2026-12-05
  tasks: 3
  files: 24
estimate:
  tokens: 140000
  tasks: 3
actuals:
  tokens: 24000
  tasks: 3
  commits: 12
---

# Phase 21 Plan 13: The Risk Register's Heat Map, Position and Exception Filters Summary

A Security Analyst can now switch the Risk register between `Table` and `Heat map` with `Show as`, the first control in its toolbar. The switch writes `display=heat-map`, which never reaches Strapi and is never saved in a view.

**The heat-map display.**
- It keeps the search, filters, chips, `Clear filters` and Export, and drops `View:`, Columns, density and pagination.
- It shows the scope line (`Risks matching: {chips}.` or `All Risks in the register.`) and the matched total (`{n} Risks`), then the inherent and residual matrices.
- The matrices read without colour: count, band icon and band label per cell, in a native table with both headers. Each non-zero cell opens the table with the same filters plus that cell's likelihood and consequence. Each off-scale axis figure opens the same list with `not-on-scale` on that axis.
- The read sits in its own Suspense boundary with matrix skeletons. A filter set matching nothing shows `No Risks match these filters`. A refused filter shows family Z's message with `Clear filters`, and 403 keeps the register's permission state.
- The display renders on the server (`risk-heat-map.tsx`, no `'use client'`) and reaches the client table as a slot.

**The new filters.** More filters and the phone sheet offer Inherent and Residual likelihood and consequence and Exception.
- A position filter's options are `All`, the served scale's labels (from the register's `meta.scale`, lowest score first) and `Not on the scale`.
- Exception offers `All` and `With an exception`.
- Each filter's chip reads `{Filter}: {label}`, and `Clear filters` clears all five.

**Route sizes.** The register's loading boundary is now a light, register-shaped skeleton (P21-E6). `/app/risks` measures 286,009 bytes and `/app/risks?display=heat-map` 286,009 bytes, against 300,000 each.

## The base

Every verify read the base from `21-PLAN-CHECK.md` "### The base" (`PHASE_21_BASE=4d34e541`, form 5 (21)), and every first-parent segment walk passed.
- **Before P21-E7:** form 17 compared the working gate with `PHASE_21_GATE`'s copy (P21-E4) and extracted its groups from the base's copy.
- **After P21-E7:** `PHASE_21_GATE=5ab01084`. Task 3's regenerated verify extracts both groups from that copy.

## What was built

### Task 1 (tracer): the heat map of the register's filters
- `risk-domain.ts`: the display value, the position and exception vocabulary, `positionFilterOptions` from the served scale, and the cell, off-scale, display and cleared hrefs. It also gains `registerScopeLine` and `registerRiskCount`. No scale label is spelled in a source module.
- `risk-heat-map.tsx`: `RiskRegisterHeatMap` (scope line, total, `Not available`, the filtered empty state, `RiskMatrixPair`) and `RiskRegisterHeatMapSkeleton` (two 5 × 5 inset grids at cell size).
- `(register)/page.tsx`: `parseRegisterDisplay`, the Suspense-wrapped `RiskRegisterHeatMapRead` (`getRiskHeatMap` with the register's query and no page, page size or display), and its 403, Z1 and retry states. The rendered display goes to `RiskRegisterTable` as the `heatMap` slot.
- `risk-register.tsx`: `display` and `heatMap` props, and `filterKeys` gains 21-12's five keys (deviation 1).

### Task 2: Show as
- `risk-register.tsx`: `SegmentedControl` labelled `Show as` (Table with `Table2`, Heat map with `Grid3x3`) first in the toolbar. Choosing it navigates to the same query on page 1, with or without `display=heat-map`.
- In heat-map display the View pill and the DataTable are not drawn. The register draws its own chip row (a `Remove {label} filter` button per chip, then `Clear filters`) above the slot. `data-table.tsx` is unchanged.
- `clearFilters` clears the five new keys.
- `segmented-control.tsx`: options take an optional decorative `icon`.
- `(register)/loading.tsx`: the light register-shaped skeleton (P21-E6, deviation 4).

### Task 3: position and exception filters, and the heat map's route budget
- `risk-register-more-filters.tsx`: `PositionFilter` (four selects) and `Exception`, after Decision review, in More filters and the phone sheet. `RiskRegisterMoreFilterOptions.scale` carries the served scale, and the page passes `meta.scale` to it.
- `risk-register-chips.ts`: the five chips after Decision review.
- `guardedFiles` gains `risk-register-more-filters.tsx` and `risk-domain.ts`.
- `performance.spec.ts`: `/app/risks?display=heat-map` in `KeyRoute` and `KEY_ROUTES`, committed alone (`f2ee6f61`).

## The pilot's rulings during this plan

- **P21-E6** (`3627b073`): Task 2's D-24 stop at `/app/risks`. As planned, Task 2 measured 305,980 against 300,000, because the loading boundary rendered the register table and every byte of the register batch shipped twice. The pilot ruled that the boundary becomes a light, register-shaped skeleton.
- **P21-E7** (`85803c3c`): Task 3's pinned-spec conflict. The operator's `1d089d26d` (through PR #73) added three lines to `design-system-conformance.spec.ts`, which failed form 17's `lms-fixed-inputs` and the gate's `pinned-specs` on every tree. The pilot ruled that the gate is amended to pin that hunk by its changed-lines hash, and `PHASE_21_GATE` moves to the amending commit.
  - The gate was amended in `5ab01084`. Both groups were proven both ways: they pass at the amended tree. In a throwaway `--shared` clone they fail with one more line in the spec and with the spec back at the base, and `pinned-specs` fails on a changed `risk-owner-journey.spec.ts`. `/bin/bash -n` passes.
  - The plan text followed in `a6c8739e`. `PHASE_21_GATE=5ab01084`, still the only matching line. Form 17 in 21-13 and 21-15 to 21-18 reads its groups from that copy, and 21-18's gate prose names the script as `PHASE_21_GATE`'s copy. All 18 `<automated>` blocks of those five plans pass `/bin/bash -n`, and the new form 17 printed `FORM17_OK`.

## Verification

`$S` is the worker's scratchpad `worker21/exec13`. Each verify was extracted byte for byte from the plan's `<automated>` blocks (`$S/extract.js`) into `$S/21-13-T<k>-verify.sh`. Task 3's was regenerated after P21-E7. Each was run under `/bin/bash` from the repository root on the committed tree, and passes only when its log's last line is `EXIT=0`. The listener probe printed nothing in any run.

| Run | Log | EXIT | Counts | Duration |
|---|---|---|---|---|
| E-1 before Task 1 | `e1-pre-t1.log` | 0 | performance 23 passed | ~2.5 min |
| Task 1 RED | (console) | 1 | the heat-map, domain and page tests failed as intended | seconds |
| E-1 with Task 1 GREEN | `e1-t1-green.log` | 0 | 23 passed; `/app/risks` 298,862 | ~2.5 min |
| **Task 1 verify** | `21-13-T1.log` | **0** | vitest risks+performance 19 files, 956; typecheck, style, lint; performance 23 passed; `/app/risks` 298,857 | ~4 min |
| Task 2 RED (`efc67470`) | (console) | 1 | 4 Show-as tests failed as intended | seconds |
| E-1 with Task 2 GREEN as planned | `e1-t2-green.log` | 1 | 22 passed, 1 failed: `/app/risks` 305,980 (the D-24 stop; P21-E6) | ~2.5 min |
| E-1 with the prototype light boundary | `e1-proto-light-loading.log` | 0 | 23 passed; `/app/risks` 284,949 | ~2.5 min |
| Boundary change pre-commit (`555b1363`) | (console) | 0 | vitest risks+performance+page boundaries 992, 988 passed (4 = Task 2 RED, as intended); typecheck, lint with the style check; the base's `boundaries` group `BOUNDARIES_GROUP_PASSED` | ~2 min |
| E-1 with the real skeleton and Task 2 GREEN | `e1-t2-green-skeleton.log` | 0 | 23 passed; `/app/risks` 284,952 | ~2.5 min |
| **Task 2 verify** (`f8a7e934`) | `21-13-T2.log` | **0** | vitest 20 files, 964; typecheck, style, lint; performance 23 passed; `/app/risks` 284,953 | ~4 min |
| Task 3 RED (`3bc221eb`) | (console) | 1 | 5 failed (chips 1, register 4), 514 passed; copy guard passed | seconds |
| E-1 before Task 3 GREEN | `e1-t3-pre.log` | 0 | 23 passed; `/app/risks` 284,955 | ~2.5 min |
| Task 3 GREEN pre-commit | `e1-t3-green.log` | 0 | risks+performance 971; typecheck, style, lint; web suite 372 files, 10,428; E-1 23 passed, `/app/risks` 285,980 | ~5 min |
| Form 17, base copy (before the `KEY_ROUTES` commit) | (console) | 1 | `GATE_STATIC lms-fixed-inputs` (the P21-E7 stop) | seconds |
| E-1 with the `KEY_ROUTES` entry | `e1-t3-keyroute.log` | 0 | 24 passed; `/app/risks` and heat map 285,982 | ~2.5 min |
| Form 17, `PHASE_21_GATE` copy (before `f2ee6f61`) | (console) | 0 | `FORM17_OK` | seconds |
| Task 3 verify, attempt 1 (`f2ee6f61`) | `21-13-T3-attempt1.log` | 1 | vitest 20 files, 971; typecheck, style, lint; web suite 372 files, 10,428; then the chips check (`residualLikelihood`) failed (deviation 6) | ~3 min |
| E-1 with the chips fix | `e1-t3-fix.log` | 0 | 24 passed; `/app/risks` and heat map 286,009 | ~2.5 min |
| **Task 3 verify** (`02617a8e`) | `21-13-T3.log` | **0** | vitest 20 files, 971; typecheck, style, lint; web suite 372 files, 10,428 passed; the static checks; the `KEY_ROUTES` commit holds only `performance.spec.ts`; full run 375 passed, 40 skipped (53.0 min); every route within its limit; form 17 from `PHASE_21_GATE`'s copy; tree clean | 3,248 s |

**The full run (form 12).** The allow-list `21-playwright-allow-list.json` is empty, and the run printed `E2E expected=375 unexpected=0 flaky=0 skipped=40 allowed=0 listed=0`.

## Route bytes (forms 14 and 15; E-1; F-B23)

| Route | Before 21-13 (21-14's T3 verify) | T1 verify (`ed52e3b0`) | T2 verify (`f8a7e934`, the light boundary) | E-1 with T3 GREEN | T3 verify (`02617a8e`, full run) | Limit |
|---|---|---|---|---|---|---|
| `/app` (Requestor; Security Analyst) | 234,700 | 234,701 | 234,704 | 234,702 | 234,703 | 300,000 |
| `/app/requests` | 272,455 | 272,456 | 280,720 | 280,718 | 280,719 | 300,000 |
| `/app/requests/{documentId}` | 283,402 | 283,406 | 283,406 | 283,408 | 283,408 | 300,000 |
| `/app/review/assessments/{documentId}` | 414,056 | 414,056 | 414,076 | 414,075 | 414,079 | 460,000 |
| `/app/review/assessments/{documentId}/risks` | 300,007 | 300,026 | 300,318 | 300,320 | 300,319 | 460,000 |
| `/app/risks` | **298,742** | **298,857** | **284,953** | **285,980** | **286,009** | 300,000 |
| `/app/risks/{documentId}` | 274,205 | 274,205 | 274,208 | 274,204 | 274,205 | 295,000 |
| `/app/reports/risk-exposure` | 275,304 | 275,306 | 275,389 | 275,383 | 275,389 | 300,000 |
| `/app/assessments/{documentId}` | 284,875 | 284,876 | 284,919 | 284,920 | 284,920 | 300,000 |
| `/app/my-risks` | 278,859 | 278,860 | 279,419 | 279,415 | 279,418 | 300,000 |
| `/app/my-risks/{documentId}` | 286,448 | 286,452 | 286,219 | 286,220 | 286,216 | 300,000 |
| `/app/reports/cycle-times` | 275,304 | 275,306 | 275,389 | 275,383 | 275,389 | 300,000 |
| `/app/reports/{reportKey}/records` | 269,059 | 269,060 | 269,056 | 269,054 | 269,055 | 300,000 |
| `/app/reports/risk-trend` | 275,304 | 275,306 | 275,389 | 275,383 | 275,389 | 300,000 |
| `/app/reports/ai-assistance` | 275,304 | 275,306 | 275,389 | 275,383 | 275,389 | 300,000 |
| `/app/risks?display=heat-map` | n/a | n/a | n/a | n/a | **286,009** | 300,000 |

No route was over its limit and there was no `HEADROOM_FAIL`. No budget or override changed, and no override was written.

- **`/app/risks`, as planned:** Task 2's GREEN measured 305,980 (`e1-t2-green.log`, the D-24 stop). The light boundary took it to 284,952, with Show as already in.
- **`/app/risks`, Task 3:** the filters added about 1 KB (285,980), and the chips fix moved it 29 bytes (286,009). The heat-map display measures the same 286,009, because it renders on the server.
- **`/app/requests`:** rose 8,263 (272,456 to 280,720) with the light boundary. This is exactly the amount it fell by at 21-10 Task 1, so the shared-chunk regrouping reversed. It is within 300,000.
- **`/app/my-risks`:** moved +559 the same way. It is within its limit.

**Form 17.** At the P21-E7 stop, the groups taken from the base's copy failed (`GATE_STATIC lms-fixed-inputs`). From `PHASE_21_GATE`'s copy (`5ab01084`), they passed before the route commit and in Task 3's verify.

## Deviations from Plan

1. **[Rule 1] The register's client address dropped 21-12's five filters** (Task 1, `ed52e3b0`). `filterKeys` lacked the four positions and `exception`, so a sort, page or filter change on a list opened from a cell lost the cell's position. Confirmed by the pilot (P21-E6).
2. **[Test fix] A Task 1 RED test asserted the wrong thing** (`ed52e3b0`). "keeps the table display" expected a populated table on an empty register mock. It now asserts the table display's own empty state and no heat map. Confirmed by the pilot (P21-E6).
3. **Task 2 took work from Task 3** (`f8a7e934`). `clearFilters`' five keys moved into Task 2, because the heat-map display's `Clear filters` is wrong without them. `SegmentedControl` gained an optional decorative `icon`, the only way to draw `Table2` and `Grid3x3`. Confirmed by the pilot (P21-E6).
4. **[P21-E6] The plan's file list widened** (`555b1363`): `(register)/loading.tsx`, its new test `risk-register-loading-boundary.test.tsx`, and `route-boundary-client-imports.test.ts`.
   - The boundary draws the register's shape from `Skeleton` alone: a toolbar row, a filter row, cards below `md`, and from `md` a table frame with 25 rows of 8 columns. The rows are plain markup, because `components/ui/table` is a client module.
   - It is a busy status named `Loading Risk Register`, the name the other register skeletons use. It imports only `app-shell`, `ui/skeleton` and `page-headings`.
   - The boundary test lost two lines and gained none:
     - the boundary's `knownBoundaryImports` entry;
     - the WD-07 walk test's `expect(reached).toContain('src/features/risks/risk-register-loading.tsx')`, which the fixed boundary can no longer reach. This is a second removed line beyond "the entry". Its two-hop `file-store.tsx` assertion and entry stay, because the boundary keeps `PageHeader`.
   - The base's `boundaries` gate group passed before the commit.
   - `/app/risks` fell from 305,980 (Task 2 as planned) to 284,952.
5. **[Rule 3] `(register)/page.tsx` changed in Task 3** (`78b62c3c`). Task 3's `<files>` omits it, though the plan's `files_modified` lists it. It hands `meta.scale` to the filters as `pickerOptions.scale`. `risk-register-filters.tsx` is unchanged, because its options type is an alias.
6. **[Rule 1] The chips' module did not name `residualLikelihood`** (`02617a8e`). Task 3's GREEN built the four position chips with a loop over `riskRegisterPositionFilterKeys`. The verify greps for the literal key, so attempt 1 ended at that check after vitest, typecheck, style, lint and the web suite had passed. The four chips are now written out one line each, as every other chip is, with no behaviour change. E-1 was measured before the fix commit.
7. **[P21-E7] The frozen gate and five plans' form 17 changed outside 21-13's file list** (`5ab01084`, `a6c8739e`), as the pilot ordered. See "The pilot's rulings".

## Executor decisions

Decisions 1 to 7 are confirmed by the pilot (P21-E6); decision 8 is confirmed by the pilot (2026-12-05).
1. The scope line joins the chip values in the chip row's order: `Risks matching: Open · Released.`.
2. Each matrix caption reads `{Inherent|Residual} risk matrix: {scope line}`.
3. The filtered empty state (with `Clear filters` to `/app/risks?display=heat-map`) replaces the matrices only when filters are set. An empty, unfiltered register keeps its zero matrices as data.
4. Heat-map read errors:
   - 403 shows `RiskRegisterAccessDenied`.
   - 400 `LIST_FILTER_INVALID` shows `listFilterRefusal` with `Clear filters`.
   - Anything else shows `We couldn’t load the Risk register` with `Try again` as a link to the same address, adding no client module.
5. In heat-map display the list read is always page 1.
6. Names: 21-12's `riskRegisterPositionFilterKeys` is kept, and the helpers join `risk-domain.ts`.
7. The new `risk-domain.ts` helpers keep no module-level values.
8. **(confirmed by the pilot, 2026-12-05)** The five chips follow Decision review and precede the target dates, the address order of `filterKeys`. The select labels are spelled in `risk-register-more-filters.tsx`, as the verify requires. Their options come from `positionFilterOptions` and `exceptionFilterOptions`.

## For later plans

- **21-15 to 21-18:** form 17 now reads `PHASE_21_GATE` (`5ab01084`) and extracts `lms-fixed-inputs` and `e2e-helpers` from that copy. Regenerate verifies from the edited plan text. `design-system-conformance.spec.ts` must keep exactly `1d089d26d`'s hunk: any other edit, or reverting it, fails both groups.
- **Routes:** `/app/risks` 286,009 and `/app/risks?display=heat-map` 286,009, both of 300,000. `/app/requests` is 280,719 (+8,263 since the light boundary: the 21-10 regrouping reversed).
- **The register's loading:** a route `loading.tsx` must not render a client feature module (see the `PHASE21_SERVER_BOUNDARIES` rule). The page's own `<Suspense>` fallback still renders `RiskRegisterLoading`.
- **21-17 (leadership view):** `RiskMatrixPair` with `heatMapCellHref` and `offScaleHref` link a matrix to the register's equal list.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register.
- **T-21-30:** the page's capability check runs before any read, and a Requestor keeps the shipped permission state; Strapi refuses the heat-map read with 403 (21-12).
- **T-21-31:** the typed layer sends only the register's keys. The page test asserts the heat-map call's query has no `display`, page or page size.
- **T-21-C8:** the display renders on the server and reaches the client as a slot. E-1 ran before every GREEN, and `/app/risks?display=heat-map` is a `KEY_ROUTES` entry at 300,000 with no override.
- **T-21-SC:** no package was added.

## Commits

| Commit | Kind | Subject |
|---|---|---|
| `18451bff` | RED | test(21-13): expect the register's heat map of its filters |
| `ed52e3b0` | GREEN (tracer) | feat(21-13): show the filtered register as a likelihood and consequence heat map |
| `efc67470` | RED | test(21-13): expect the Show as control and the heat-map toolbar |
| `c0917b7b` | docs (worker) | docs(21-13): record the D-24 stop at Task 2 (the register's route limit) in STATE |
| `3627b073` | ruling (pilot) | docs(21): P21-E6, the pilot rules on 21-13's route-limit stop (a light register loading skeleton) |
| `555b1363` | perf (P21-E6) | perf(21-13): give the register's loading boundary a light skeleton (P21-E6) |
| `f8a7e934` | GREEN | feat(21-13): switch the register between table and heat map |
| `3bc221eb` | RED | test(21-13): expect position and exception filters |
| `78b62c3c` | GREEN | feat(21-13): filter the register by position and exception |
| `85803c3c` | ruling (pilot) | docs(21): P21-E7, the pilot rules on the operator's design-system-conformance fix against the frozen gate |
| `5ab01084` | gate (P21-E7) | test(21): amend the frozen gate for the operator's design-system-conformance fix (P21-E7) |
| `a6c8739e` | plan text (P21-E7) | docs(21): read form 17's groups from the amended gate copy (P21-E7) |
| `f2ee6f61` | route | test(21-13): measure the register's heat-map display |
| `02617a8e` | fix | fix(21-13): name each position chip in the register's chip list |
| (this file) | docs | docs(21-13): complete the register heat-map plan |

## TDD Gate Compliance

Each task has a `test(21-13)` RED commit that failed for its stated reason, followed by its GREEN commit (`ed52e3b0`, `f8a7e934`, `78b62c3c`), whose verify then passed. Task 3 also has one fix commit after a failed verify attempt. No refactor commit was needed.

## Self-Check: PASSED

Every created file exists; the eleven code, gate and plan-text commits above exist on `csrm`; the verify logs `21-13-T1.log`, `21-13-T2.log` and `21-13-T3.log` end with `EXIT=0`; the tree was clean after each commit and for each verify run.
