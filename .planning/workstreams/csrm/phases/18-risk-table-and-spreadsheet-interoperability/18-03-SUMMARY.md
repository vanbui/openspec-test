---
phase: 18-risk-table-and-spreadsheet-interoperability
plan: 03
subsystem: web-risk-grid-and-review-lists
status: complete
tags: [risk-table, data-grid, tanstack-table, apg-grid, keymap, change-set, undo, column-chooser, loading-boundaries, scroll-margin, tdd]
requires:
  - "18-01's approved direction (X-53 to X-61) and PHASE_18_BASE"
  - "TanStack Table 9.2.4 (installed): cellSelectionFeature and the column pinning, sizing, resizing, ordering and visibility features"
  - "17.2-12's server skeleton module assessment-list-skeleton.tsx (ruling 22's form)"
  - "19-06's ColumnChoice, ExportButton and ListExportButton"
provides:
  - "components/csrm/data-grid.tsx: DataGrid, dataGridFeatures, DataGridColumn, DataGridCellState, DataGridApi"
  - "components/csrm/data-table.tsx: the columnChoice prop (the chooser through next/dynamic), the regions' scroll margin; exports useDataTableDensity, DataTableDensityToggle, DataTableSkeleton, DataTableMobileCards"
  - "components/csrm/column-chooser.tsx: ColumnChooser; column-choice-storage.ts: COLUMN_CHOICE_LISTS, readStoredColumnChoice, writeStoredColumnChoice, resolveColumnChoice, applyColumnChoice, storedExportColumns"
  - "features/risk-table: risk-table-domain.ts (gridKeyAction, applyCellEdits, fillSelection, clearCells, pushUndo, undoChange, redoChange, announcement), risk-table-columns.ts (DEFAULT_COLUMN_KEYS, riskTableColumns), risk-table.tsx (RiskTable), risk-grid-cell.tsx, cell-editors/basic-cell-editors.tsx (TextCellEditor)"
  - "the review lists' server skeletons: AssessmentRequestListHeader, AssignedRequestListHeader, AssessmentRequestListSkeleton (assessment-list-skeleton.tsx), QuestionnaireReviewListSkeleton"
  - "route-boundary-client-imports.test.ts: PHASE18_SERVER_BOUNDARIES and its case"
affects: ["18-04", "18-05", "18-11", "18-12", "18-13", "18-14", "18-17", "18-18", "18-19"]
tech-stack:
  added: []
  patterns:
    - "The DataTable's grid mode in its own module with its own TanStack feature set, reusing the DataTable's exported pieces, so list routes never load the grid's features"
    - "A capability loaded only when asked for: a module-level next/dynamic loader rendered only when the prop is passed"
    - "A loading boundary renders a server skeleton in plain table markup, held to no client module by PHASE18_SERVER_BOUNDARIES"
key-files:
  created:
    - apps/csrm/src/components/csrm/data-grid.tsx
    - apps/csrm/src/components/csrm/column-chooser.tsx
    - apps/csrm/src/components/csrm/column-choice-storage.ts
    - apps/csrm/src/features/risk-table/risk-table-domain.ts
    - apps/csrm/src/features/risk-table/risk-table-domain.test.ts
    - apps/csrm/src/features/risk-table/risk-table-columns.ts
    - apps/csrm/src/features/risk-table/risk-table.tsx
    - apps/csrm/src/features/risk-table/risk-grid-cell.tsx
    - apps/csrm/src/features/risk-table/cell-editors/basic-cell-editors.tsx
    - apps/csrm/src/features/risk-table/risk-table-keyboard.test.tsx
    - apps/csrm/src/features/questionnaires/questionnaire-review-list-skeleton.tsx
    - apps/csrm/src/features/questionnaires/questionnaire-review-list.test.tsx
  modified:
    - apps/csrm/src/components/csrm/data-table.tsx
    - apps/csrm/src/components/csrm/data-table.test.tsx
    - apps/csrm/src/components/csrm/export/column-choice.tsx
    - apps/csrm/src/components/csrm/export/export-button.tsx
    - apps/csrm/src/components/csrm/export/export-button.test.tsx
    - apps/csrm/src/features/exports/list-export-button.tsx
    - apps/csrm/src/features/assessments/assessment-list.tsx
    - apps/csrm/src/features/assessments/assessment-list.test.tsx
    - apps/csrm/src/features/assessments/assessment-list-skeleton.tsx
    - apps/csrm/src/features/questionnaires/questionnaire-review-list.tsx
    - apps/csrm/app/(app)/app/review/requests/loading.tsx
    - apps/csrm/app/(app)/app/review/requests/page.tsx
    - apps/csrm/app/(app)/app/review/assigned/loading.tsx
    - apps/csrm/app/(app)/app/review/assigned/page.tsx
    - apps/csrm/app/(app)/app/review/questionnaires/loading.tsx
    - apps/csrm/app/(app)/app/review/questionnaires/page.tsx
    - apps/csrm/app/(app)/app/review/assessments/page.tsx
    - apps/csrm/src/lib/performance/route-boundary-client-imports.test.ts
    - apps/csrm/src/lib/performance/interface-copy-guard.test.ts
decisions:
  - "18-03: the grid's caption and accessible name read `Risks` (an approved heading); amendment 4's focus target until 18-05 mounts the grid on its route"
  - "18-03: column headers come from RISK_FIELD_LABELS and the editor's 17.1 §2.6 recommendation labels (UI-SPEC §2.3's rule), not §2.3's shorthand list (`Risk Type`, `Category`, `Inherent consequence`, `Impacted system`)"
  - "18-03: the pick-list columns open the single-line text editor until 18-12 and 18-13 bring the pick lists; nothing is saved before then, and Strapi validates every write (18-07)"
  - "18-03: undo steps are named `the edit of {column} for {risk number}`, `the fill of {column}` and `the clear of {k} {cell|cells}`, in §3.3's form"
  - "18-03: a list's column ids map to its view's export keys in column-choice-storage.ts, because the plan's premise that they are equal has drifted for nine columns"
  - "18-03: 19-06's ColumnChoice gains optional props for the chooser (fixed keys, reset label and action, modified, row actions, one column) rather than being forked; the Export passes none"
  - "18-03: readDensity and the density write are guarded, since a throwing storage crashed every DataTable (Rule 2)"
requirements-addressed: [ASSESS-15, ASSESS-16, ASSESS-17]
metrics:
  duration: 83min
  completed: 2026-11-19
  tasks: 3
  files: 31
actuals:
  tokens: 39611
  tasks: 3
  commits: 8
---

# Phase 18 Plan 03: The Risk Grid, the Column Chooser and the Review Lists' Boundaries Summary

The risk table's grid exists, as the DataTable's grid mode on TanStack Table 9.2.4, with no new dependency. A Security Analyst can move through risks by keyboard and select ranges, rows, columns or everything. They can edit text cells, fill a column with Ctrl+Enter, clear with Delete, and undo and redo by named steps, all in memory. The grid has `role="grid"`, one roving tab stop, a frozen Risk number row header, the X-53 cell line and unsaved-change marker, and §2.5's announcements with written plurals. The grid's TanStack features live in `data-grid.tsx` only.

The Requests, Assigned to me, Questionnaires and Risk assessments lists gain `Columns` beside the density toggle. The choice is remembered per browser per list, and each list's Export opens with the stored visible columns. The chooser loads only through `next/dynamic` and only when a list passes `columnChoice`.

The three review-list loading boundaries now render server skeletons. The guard's `PHASE18_SERVER_BOUNDARIES` holds them to no client module at all. Both data regions carry the header-height scroll margin. The full Playwright suite passed against the empty allow-list, with every route within its limit.

Requirements addressed: ASSESS-15, ASSESS-16 and ASSESS-17 (the grid and the lists' columns). They are ticked at the pilot's `phase complete`, not here.

## The base

Read by form 5's second read from `18-01-SUMMARY.md` in Task 3's verify; never derived:

PHASE_18_BASE=b33e46cbeb01503035b4131b8be6169cb908099d

The segments check passed (no merge since the base).

## Performance

- **Duration:** 83 min (2026-11-19T03:58:34Z to 2026-11-19T05:21:58Z, the SUMMARY commit)
- **Tasks:** 3 of 3 (Task 1 a tracer)
- **Files:** 31 (12 created, 19 modified): the plan's 30, plus `export/column-choice.tsx` (Deviation 3). `list-export-placement.test.tsx`, which Task 3's verify runs, is unchanged and passes.

## Accomplishments

- **`components/csrm/data-grid.tsx`** (client; D-04, D-17; X-53, X-60):
  - It registers `dataGridFeatures = tableFeatures({ columnFilteringFeature, rowSortingFeature, cellSelectionFeature, columnPinningFeature, columnSizingFeature, columnResizingFeature, columnOrderingFeature, columnVisibilityFeature })`.
  - `DataGrid<TRow>` sets `autoResetCellSelection: false`, controlled cell selection, controllable order, visibility and sizing, Risk number pinned at the start (TanStack 9's pinning state is `{ start, end }`), and no pagination.
  - The table is `<table role="grid" aria-rowcount aria-colcount aria-readonly aria-multiselectable>` with a focusable caption whose first arrow enters the first row (amendment 4).
  - Headers are `role="columnheader"` with `aria-sort`, and the pinned column's cells are `role="rowheader"`. Every cell has `aria-selected`, and range cells take `bg-selection`.
  - The active cell is the only `tabIndex={0}`, falling back to the first cell. A layout effect makes DOM focus follow the active cell while focus is on a cell, and on request after an editor closes.
  - The inset focus ring is `outline-ring` at −2px. The scroller is at least `20rem` tall, with a sticky header and pinned column, and the phone cards show below 768px.
  - A `DataGridApi` (move, extend, selectAll, setFocusedCell, selectRange, focusedCell, rowIds, columnIds, selectedCells, visibleRowCount, focusActiveCell) is passed to `onGridKeyDown` and to `apiRef`.
  - Keys pressed inside an editor never reach the grid's handler.
- **`components/csrm/data-table.tsx`:**
  - It exports `useDataTableDensity`, `DataTableDensityToggle`, `DataTableSkeleton` (the former `TableLoading`) and `DataTableMobileCards`. List behaviour is unchanged (`data-table.test.tsx`'s 20 earlier cases pass).
  - It never imports `data-grid.tsx`.
  - It gains `columnChoice?: { listKey; offered }`. `ColumnChooser` sits behind a module-level `dynamic(() => import('./column-chooser')…, { ssr: false })` and renders only when `columnChoice` is passed. There is no static import of the chooser, the grid, `Popover`, `Sheet` or `ColumnChoice`.
  - It gains the desktop scroller's `scroll-mt-header-h-sm md:scroll-mt-header-h-md` (ruling 12) and guarded density storage (Deviation 4).
- **`features/risk-table/risk-table-domain.ts`** (zod-free; D-12, D-16, D-17):
  - The change set: `ChangeSet`, `emptyChangeSet`, `applyCellEdits` (an edit equal to the stored value removes its entry; the first base is kept), `pendingEditOf`, `changedCellCount`, `changedRowCount`, `fillSelection`, `clearCells`.
  - Undo: `UndoStep`, `UndoStack`, `pushUndo`, `undoChange`, `redoChange`, `undoLabels`.
  - The keymap: `gridKeyAction` maps every §2.5 row in both editing states, reads `metaKey` as Ctrl, and returns `read-only` for edit, clear, cut, paste and fill keys when not editable.
  - `announcement` returns §2.5's sentences with written plurals: edit, fill, clear and skipped, range, copy, cut, undo, redo, saving, saved, attention, conflicts and read-only.
- **`features/risk-table/risk-table-columns.ts`** (zod-free; D-07):
  - `DEFAULT_COLUMN_KEYS` holds §2.3's 21 columns in order.
  - `riskTableColumns({ actor, released, lookups })` offers every readable field, with exception fields only after release (17.1 D-44).
  - Dates read as `30 Nov 2026` with no due marker (G-16). People and records read through served lookups and never show an id.
- **`features/risk-table/risk-table.tsx`** (client):
  - It owns the selection, change set, undo stack and editing cell. Every key goes through `gridKeyAction`; every edit goes through `applyCellEdits`, `fillSelection` or `clearCells`, each one undo step.
  - The cell line is an `output` (`{risk number} · {column header}`, the value, `Unsaved change. Was: {old value}.`) and the active cell's `aria-describedby`.
  - There is one polite live region, with range announcements debounced 250ms. The footer reads `{n} {risk|risks}`, `{k} selected` and `{n} unsaved {change|changes}` in `tabular-nums`.
  - The editors load through `next/dynamic`. Cells are `React.memo` (`risk-grid-cell.tsx`: a 12px `PenLine` named `Unsaved change`; `Not set`; the row header's `{k} unsaved {change|changes}`).
- **`features/risk-table/cell-editors/basic-cell-editors.tsx`:** `TextCellEditor` commits on Enter (down), Tab (across) and Ctrl+Enter (fill), and cancels on Escape. Its press never reaches the cell's selection handler (Deviation 2). It is labelled by the cell line's reference.
- **`components/csrm/column-chooser.tsx`** (X-61; F-B20):
  - `Columns` (outline small, `Columns3`) opens a popover from 768px and a full-screen sheet below it.
  - Inside is 19-06's `ColumnChoice` in display order: `{k} of {n} columns`, `Select all`, and `Reset to default` when the choice differs, order included.
  - The identifier is checked, fixed and `aria-disabled`. Every other row has `Move {header} up` and `Move {header} down` 24px icon buttons and a `GripVertical` pointer handle.
- **`components/csrm/column-choice-storage.ts`** (no `'use client'`, zod-free):
  - `COLUMN_CHOICE_LISTS`, and `readStoredColumnChoice` at `csrm:data-table-columns:{listKey}` inside `try`, bounded to 100 ids of at most 100 characters.
  - `writeStoredColumnChoice` (a throw keeps the choice in memory; null clears it).
  - `resolveColumnChoice` keeps the identifier first and shown, and filters to the offered columns. `applyColumnChoice` applies it.
  - `storedExportColumns` maps column ids to export keys (Deviation 1).
- **The review lists** (D-10; ruling 20; the re-check's ruling 11):
  - `AssessmentRequestList` passes `review-requests` (with `Assigned to` after Status, checked) or `review-assigned` (without it), and `AssessmentList` passes `review-assessments` (`Contest points` last, checked, hideable). `QuestionnaireReviewList` passes `review-questionnaires`.
  - Every offered column is checked by default, so the defaults are today's columns, and `Reset to default` restores them.
- **The Export** (18-UI-SPEC §5.4; T-18-70):
  - `ListExportButton` and `ExportButton` gain `columnChoiceKey`, and the four review pages pass `COLUMN_CHOICE_LISTS.…`.
  - On each opening, `ExportButton` reads the stored choice. It loads the view's export keys with the dialog's code, never on first load, and opens the dialog with the stored visible columns the view exports, in the stored order. Otherwise it keeps `visibleColumns` or the view's defaults.
  - No copy was added to an export module.
- **The boundaries** (ruling 14 as the re-check's ruling 1 amends it):
  - `AssessmentRequestListHeader`, `AssignedRequestListHeader` and `AssessmentRequestListSkeleton` moved into `assessment-list-skeleton.tsx`, which `assessment-list.tsx` re-exports.
  - A shared server `ServerListSkeleton` uses plain table markup with `data-slot="data-table-loading-desktop"`, ten rows, and the status names `Loading assessment requests for review` and `Loading questionnaire reviews`. `questionnaire-review-list-skeleton.tsx` uses it.
  - The three boundaries import the server modules only.
- **The guard:**
  - `knownBoundaryImports` lost `review/assigned`, `review/questionnaires` and `review/requests`.
  - Its final known list holds 15 pairs: alerts, notifications ×2, questionnaires, `requests/(my-requests)`, `review/requests/[documentId]`, `risks/(register)`, `risks/[documentId]` ×2, and WD-07's six.
  - `PHASE18_SERVER_BOUNDARIES` lists the three, and its case asserts that each exists and that `firstClientModules` finds no `'use client'` module behind it. A further case asserts each boundary's server import and that both server modules carry no `'use client'`.
  - The scan keeps its `src/features/` root. There is no `clientModuleRoots` and no `src/components/` pair.
- **The copy guard:** `guardedDirectories` gains `src/features/risk-table` (with the plan's comment), and `guardedFiles` gains `column-chooser.tsx` and `data-grid.tsx`. No internal term was found.

## Task Commits

| Task | Commit | Gate | Subject |
| --- | --- | --- | --- |
| 1 | `169e8815` | RED | test(18-03): pin one keyboard path through the risk grid |
| 1 | `735a840a` | GREEN (tracer) | feat(18-03): add the risk grid as the DataTable's grid mode with one edit path |
| 2 | `ca54d888` | RED | test(18-03): pin the grid keymap, ranges, fill, clear and undo |
| 2 | `77568834` | GREEN | feat(18-03): complete the grid keymap with ranges, fill, clear and undo |
| 3 | `5812cd04` | RED (boundaries) | test(18-03): take the review lists' loading boundaries off the guard's known exceptions |
| 3 | `7043aa5d` | GREEN (boundaries) | fix(18-03): render the review lists' loading skeletons from server modules |
| 3 | `232dd86a` | RED (chooser) | test(18-03): pin the column chooser, the review lists adopting it and the regions' scroll margin |
| 3 | `ee7d2519` | GREEN (chooser) | feat(18-03): let the review lists choose and order their columns, and their exports follow |

## Verification

Each `<automated>` verify was extracted byte for byte by `$S/18-03-make-verifies.js` into `$S/18-03-T<k>-verify.sh` (sha256: T1 `17950607…`, T2 `ca7cce30…`, T3 `4116faff…`; each passes `/bin/bash -n`). Each ran with bash from the root after `source "$S/node24.sh"`, on the committed tree. Task 3's run was detached (`setsid`) with the listener probe empty before it.

| Run | Log | Exit | Tests | Pass | Fail | Skip | Duration |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Task 1 RED (the keyboard file) | — | 1 (modules absent) | — | — | — | — | <1 s |
| Task 1 verify (keyboard + `data-table.test.tsx`) | `18-03-T1.log` | **0** | 25 | 25 | 0 | 0 | 2 s |
| Task 1 tracer gate (the same verify, rerun end to end) | `18-03-T1-tracer-gate.log` | **0** | 25 | 25 | 0 | 0 | 2 s |
| Task 2 RED (domain + keyboard) | — | 1 | 55 | 24 | 31 | 0 | — |
| Task 2 verify (domain + keyboard) | `18-03-T2.log` | **0** | 55 | 55 | 0 | 0 | 3 s |
| Task 3 RED (boundaries) | — | 1 | 73 | 67 | 6 (+1 file) | 0 | — |
| Task 3 RED (chooser) | — | 1 | 438 | 425 | 13 | 0 | — |
| Task 3 verify, detached (form 12 and form 14) | `18-03-T3.log` | **0** | see below | | | | 44.3 min (04:34:06Z to 05:18:23Z) |

**Task 3's verify, step by step (EXIT=0):**
- Preamble, the listener probe, the base read and the segments check: passed.
- The seven named web files: 497 tests, 497 passed, 0 failed, 0 skipped (2.35 s).
- `typecheck`, `check-semantic-styles.mjs` (0 violations) and `lint`: clean.
- The full web suite: 292 files, 8,600 tests, 8,600 passed, 0 failed, 0 skipped (36.8 s).
- The guard's text checks:
  - no review-list pair in `knownBoundaryImports`;
  - all three in `PHASE18_SERVER_BOUNDARIES`;
  - no `clientModuleRoots`;
  - `data-table.tsx` holds `import('./column-chooser')` and no static import of the chooser, the grid, popover, sheet or column choice.
- **Form 12, the full Playwright run** (both projects; allow-list empty): 355 tests; 315 passed, 0 failed, 0 flaky, 40 skipped, 0 did not run; 42.9 min. The comparison printed `E2E expected=315 unexpected=0 flaky=0 skipped=40 allowed=0 listed=0`, with no `NOT_ALLOWED`, `ALLOW_LIST_STALE`, `ALLOW_LIST_GREW`, `RUN_ERRORS` or `NO_TEST_PASSED`.
- **Form 14, the route check** (the list before 18-05), each measured after `T0` and within its limit:
  - `/app/risks/{documentId}` as the Security Analyst: 271,381 (limit 295,000);
  - `/app/requests/{documentId}` as the Requestor: 299,313 (limit 300,000; 687 left);
  - `/app` as the Requestor: 234,545 (300,000);
  - `/app/review/assessments/{documentId}` as the Security Analyst: 395,246 (455,000);
  - `/app/assessments/{documentId}` as the Requestor: 281,381 (300,000);
  - `/app/assessments/{documentId}/history` as the Requestor: 241,589 (300,000).
- The clean-tree filter: passed. `git status --short` was empty after the run, and the Playwright run changed no file.

**RC-W3: the requests route before each GREEN that changes `data-table.tsx`.** Each was a targeted desktop `performance.spec.ts` run, detached, after the listener probe, with the GREEN's changes in the tree. Each run: 14 passed, 1.4 min.

| Before | Log | `/app/requests/{documentId}` | Others (risks, `/app`, editor, participant, history) |
| --- | --- | --- | --- |
| Task 1 GREEN (`735a840a`) | `18-03-perf-t1.log` | 298,040 (1,960 left; +97 on the base's 297,943) | 271,332; 234,625; 394,051; 280,509; 241,669 |
| Task 3 chooser GREEN, first build | `18-03-perf-t3.log` | 299,334 (666 left) | 271,378; 234,542; 395,263; 281,393; 241,585 |
| Task 3 chooser GREEN, after the tree-shaking fix (`ee7d2519`) | `18-03-perf-t3b.log` | 299,314 (686 left) | 271,392; 234,550; 395,256; 281,385; 241,593 |

Task 2 and the boundaries GREEN do not change `data-table.tsx`, so they were not measured. No route reached its limit, so no D-24 triage was needed.

- **Extra runs (outside the verifies, not scored):** the full web suite and lint before the chooser GREEN: 292 files, 8,600 passed, 0 failed, 0 skipped, 36.4 s (`18-03-web-pre.log`, EXIT=0). Targeted affected suites after each GREEN (69 files, 2,300 passed before the chooser GREEN).
- **No Strapi run:** the plan changes no Strapi source, route, grant or contract.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Drift] The lists' column ids are not their views' export keys**
- **Found during:** Task 3 (the Export).
- **Issue:** the plan reads that "a view's export keys … are the lists' accessor keys". At HEAD that holds for 11 columns but not 9: `requestorName`→`requestor`, `requestStatus`→`status`, `daysSinceSubmission`→`ageDays` and `submittedDate`→`submittedAt` (both queues); `state`→`status` (questionnaires); `assessmentStatus`→`status`, `generatedBy`→`draftInitiatedBy` and `approvalDate`→`releasedAt` (risk assessments). Filtering stored ids to the view's keys would have silently dropped those columns from the Export.
- **Fix:** `column-choice-storage.ts` holds the per-list map. `storedExportColumns(listKey)` returns the stored visible columns as export keys, in the stored order, and `ExportButton` bounds them to `exportViewColumns(view)`'s keys. That module is loaded with the dialog's code, so the vocabulary never reaches a page's first load. `openContestPointCount` exports nothing and drops out.
- **Files:** `column-choice-storage.ts`, `export-button.tsx`. **Commit:** `ee7d2519`.

**2. [Rule 1 - Bug] A press inside the editor collapsed the range a fill needs**
- **Found during:** Task 2 GREEN.
- **Issue:** a mouse press in the editor's input bubbled to the cell's TanStack `getSelectionStartHandler`, which collapsed the selection to the edited cell. Ctrl+Enter then filled one cell, not the range.
- **Fix:** the editor stops its own `mousedown` propagation.
- **Files:** `basic-cell-editors.tsx`. **Commit:** `77568834`.

**3. [Rule 3 - Blocking] `ColumnChoice` extended, one file beyond the plan's 30**
- **Found during:** Task 3 GREEN.
- **Issue:** the plan's chooser holds "19-06's ColumnChoice checklist" with per-row Move buttons, a fixed identifier and `Reset to default`. `ColumnChoice` had no row slot, no fixed column, and a hard-coded `Reset to visible` that ignores order.
- **Fix:** optional props `fixedKeys`, `resetLabel`, `onReset`, `modified`, `rowActions` and `singleColumn` (06.6 D-02: extended, never forked). The Export's dialog passes none of them, so it renders exactly as before; `export-dialog.test.tsx` passes unchanged. `Reset to default` is passed in from `data-table.tsx`, so `column-choice.tsx`, a Phase 19 copy module, gains no literal outside 19's contract.
- **Files:** `export/column-choice.tsx`. **Commit:** `ee7d2519`.

**4. [Rule 2 - Missing correctness] A throwing storage crashed every DataTable**
- **Found during:** Task 3 GREEN (the plan's "falls back to the defaults when local storage throws").
- **Issue:** `readDensity` and the density toggle called `localStorage` unguarded, so a storage that throws (a privacy mode, a blocked origin) threw on mount and took down any list.
- **Fix:** both are inside `try`, falling back to the default density and keeping a choice in memory, like the column choice.
- **Files:** `data-table.tsx`. **Commit:** `ee7d2519`.

**5. [Rule 3 - Budget hygiene] The export-key maps were kept on every DataTable route**
- **Found during:** the RC-W3 measurement before the chooser GREEN (299,334, with 666 left).
- **Issue:** the maps were wrapped in top-level `Object.freeze` calls, which the bundler keeps as side effects.
- **Fix:** they are now plain constants. The route came back by only 20 bytes (299,314), so most of the chooser's cost on that route is the DataTable's own choice handling and loader (see the pending decisions).
- **Files:** `column-choice-storage.ts`. **Commit:** `ee7d2519`.

**6. [TDD note] Two Task 2 component cases passed at RED**
- Home/End/Ctrl jumps/Page Up and Down, and Tab, already passed at `ca54d888`. Task 1's GREEN wired the whole navigation subset that the plan assigns to Task 1's `gridKeyAction` ("navigation, edit, …"). Task 2's RED still failed as a whole: 31 cases, the domain functions absent, and the range, fill and clear cases.
- In Task 3's chooser RED, the two Export fallback cases and the "never loads" case passed, because they pin today's behaviour, which the GREEN keeps.

**7. [Fixture] The keyboard fixture's residual rating**
- The RED fixture used `Medium`, which the served scale does not hold (`Low`, `Moderate`, `High`, `Critical`); typecheck caught it. It was corrected to `Moderate` in the GREEN commit `735a840a`, a test-data fix that changes no assertion.

**Drift noted (locate by identifier):** `route-boundary-client-imports.test.ts`'s `clientFeatureImports` sits at :102 to :111 as the re-check says, not at Task 3's `<read_first>` :67 to :77. `assessment-list.tsx`'s headers sat at :801 and :805 (the re-check's figures). `apps/csrm/node_modules/@tanstack/` holds `react-table`, whose re-exports carry table-core 9.2.4's features.

## Executor decisions (pending the pilot's confirmation)

1. **The grid's caption and name read `Risks`** (an approved heading and term). It is amendment 4's focus target. 18-05, which mounts the grid on the route, may name it from the page.
2. **Column headers come from `RISK_FIELD_LABELS` and the editor's own 17.1 §2.6 labels** before release (`Recommended treatment`, `Advice to the risk owner`, `Suggested treatment owner`, `Suggested resolve date`). This follows §2.3's rule ("headers from the Risk form's labels") and the plan, not §2.3's shorthand list (`Risk Type`, `Category`, `Inherent consequence`, `Impacted system`, `Impacted asset`), which no approved surface ships.
3. **Pick-list columns open the single-line text editor for now.** The plan's own test edits Treatment status, and this plan has only that editor. Nothing is persisted before 18-12, and Strapi validates every write (18-07). 18-12 and 18-13 replace it with the pick list.
4. **Kinds with no editor yet** (person, record, date, scales, ratings, controls) open nothing on Enter or a printable key in editable mode. No new read-only words are shown. Clear and fill still reach them, as nullable fields under Strapi's validation.
5. **Undo steps are named** `the edit of {column} for {risk number}`, `the fill of {column}` and `the clear of {k} {cell|cells}`, after §3.3's two examples. Only the fill's name is pinned by the plan.
6. **`{k} selected`** in the footer counts the risks a range covers once it is more than the active cell. Row selection (the bar's) arrives with 18-12.
7. **The footer shows `{n} unsaved {change|changes}`** while any exists, until 18-12's bar takes the count.
8. **`Mitigation controls` reads `Not set`** for now. The analyst detail serves no control list yet; 18-06 and 18-12 wire it.
9. **Shift+Space and Ctrl+Space select the row or column as one range anchored at its start.** TanStack's active cell is the range's anchor, so the active cell moves to the row's first cell or the column's first row.
10. **The Columns control shows only where the density toggle shows** (from 768px, or the list's table width), since the cards below hold no columns. The chooser's sheet form is built for the grid's later phone uses.
11. **The Export dialog writes the file in the view's column order.** The stored order is passed to it, but 19's dialog orders its file by the view (unchanged). §5.4 asks only that the visible columns are checked. A file in the chooser's order would be a dialog change outside this plan.
12. **The requests route's headroom is 687 bytes** of its 300,000 after this plan. 18-03 added 1,370 to the route (297,943 to 299,313). The cost is the DataTable's column-choice handling and its chooser loader, which every DataTable carries, `columnChoice` or not. The remaining 687 bytes leave the later plans that touch `data-table.tsx` almost no headroom. The pilot may want those plans to keep `data-table.tsx` unchanged, or to move the choice handling behind the loader (a `columnChoice`-only wrapper module) before they add weight.

## Known Stubs

| File | Line | Stub | Why, and who resolves it |
| --- | --- | --- | --- |
| `apps/csrm/src/features/risk-table/risk-table-columns.ts` | `controls.display` | `Mitigation controls` always reads `Not set` | The analyst detail serves no control list yet; 18-06 or 18-12 wires it with the control picker |
| `apps/csrm/src/features/risk-table/risk-table.tsx` | `EDITORS.pickList` | Pick lists open the text editor | 18-12 and 18-13 bring the pick-list, date, person, record and matrix editors |
| `apps/csrm/src/features/risk-table/risk-table.tsx` | `stateSlots` | Error and permission slots are empty | The grid's route (18-05) owns those states (pilot amendment 9) |
| `apps/csrm/src/features/risk-table/risk-table.tsx` | `renderMobileCard` | A minimal card (number and statement) | 18-18 supplies the participant and phone card |

None blocks this plan's goal: the grid's keyboard model, change set and undo work, and no route mounts the grid before 18-05.

## Threat Flags

None. T-18-06, T-18-07, T-18-70 and T-18-71 are mitigated as the plan's register says:
- the mode comes from the caller;
- values render as React text only;
- a stored choice is read in `try`, bounded and filtered to the offered columns and the view's export keys;
- the chooser and the view's keys load on demand, and the boundaries are server skeletons.

No new network endpoint, auth path or schema.

## TDD Gate Compliance

The RED (`test(18-03)`) and GREEN (`feat`/`fix(18-03)`) commits come in order for every task: 169e8815, then 735a840a; ca54d888, then 77568834; 5812cd04, then 7043aa5d; 232dd86a, then ee7d2519. No refactor commit was needed.

## Next

18-04 (the approved schema with its generated types, the Phase 18 reasons and contract delta, and `riskTableMode` on the analyst detail).

## Self-Check: PASSED

Every created file listed above exists, and all eight task commits (169e8815, 735a840a, ca54d888, 77568834, 5812cd04, 7043aa5d, 232dd86a, ee7d2519) are on `csrm`. The base line above matches `18-01-SUMMARY.md`.
