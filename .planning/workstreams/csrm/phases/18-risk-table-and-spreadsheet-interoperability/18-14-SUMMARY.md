---
phase: 18-risk-table-and-spreadsheet-interoperability
plan: 14
subsystem: web (the risk table's finding and views: sort, filters, search and Show in the address, the X-59 views menu with saved views through the typed API layer, the X-61 chooser and resize, the grid's empty states), with Playwright's views and columns
tags: [risk-table, views, saved-views, filters, sort, search, address, column-chooser, resize, withdrawn, empty-states, parity, served-operations, budget, tdd]
status: complete
requires: ["18-02", "18-03", "18-05", "18-10", "18-11", "18-12", "18-13"]
provides:
  - "risk-table-view.ts (zod-free): applyRiskTableView, parseViewDefinition, serialiseViewDefinition, canonicalViewDefinition, riskTableRowFromRisk, BUILT_IN_VIEWS, resolveView, savedViewSummary, viewFromSearchParams, searchParamsFromView, stateFromAddress, viewModified, presentView, sortBy, toggleSort, withFilter, withoutFilters, withColumns, hideColumn, withWidth, filterChips, checklistOptions, filterKindOf; types RiskTableViewState, RiskTableViewPresentation, SavedViewSummary, ResolvedView"
  - "views-menu.tsx: ViewsMenu (X-59), on demand; column-filter-popover.tsx: ColumnHeaderMenu, ColumnFilterPopover, on demand; risk-table-header.tsx: RiskTableHeader (sort, column menu button, resize separator), static"
  - "features/saved-views: saved-views-schema.ts, saved-views-service.ts (listSavedViews, createSavedView, updateSavedView, deleteSavedView, responseParserModule), saved-views-actions.ts (four actions)"
  - "risk-curation/risk-field-labels.ts: RISK_FIELD_LABELS in a module of its own (re-exported by risk-curation-domain.ts)"
  - "DataGrid: renderHeader, sortOf (aria-sort) and applied column widths; ColumnChooser: defaultOpen"
  - "risk-table-columns.ts: the analyst's Status column (X-27's facts, under Withdrawn only)"
  - "e2e: risk-table.spec.ts views and columns (3 tests); risk-table-fixtures.ts add and fieldsFor options"
affects: ["18-15 (the address's `risk` parameter is parsed and kept for the sheet; the Risks route has 2,570 bytes left)", "18-17 (figure links open exact sets through ?filter=…&show=…)", "18-18 (the phone sheet `Filters and sort` reads the same state; the toolbar's pills are hidden below 768px)", "18-19 (the gate)"]
tech-stack:
  added: []
  patterns:
    - "The Risks page applies the address's view on the server (risk-table-view.ts is pure), so the first render shows the exact set with none of the view's code on the grid's first load; the grid loads the module on the analyst's first act and applies every later change itself"
    - "The address follows each change through window.history.replaceState (Next's router stays in step; no request, no history entry per keystroke)"
    - "A pill whose surface loads on demand fetches the code on hover or focus and mounts the surface open only on a press"
    - "Floating surfaces opened from a header are portalled into that header and anchored inside it, so they follow the grid as it scrolls"
key-files:
  created:
    - apps/csrm/src/features/risk-table/risk-table-view.ts
    - apps/csrm/src/features/risk-table/risk-table-view.test.ts
    - apps/csrm/src/features/risk-table/views-menu.tsx
    - apps/csrm/src/features/risk-table/column-filter-popover.tsx
    - apps/csrm/src/features/risk-table/risk-table-header.tsx
    - apps/csrm/src/features/risk-table/risk-table-views.test.tsx
    - apps/csrm/src/features/saved-views/saved-views-schema.ts
    - apps/csrm/src/features/saved-views/saved-views-service.ts
    - apps/csrm/src/features/saved-views/saved-views-actions.ts
    - apps/csrm/src/features/saved-views/saved-views-actions.test.ts
    - apps/csrm/src/features/risk-curation/risk-field-labels.ts
  modified:
    - apps/csrm/src/features/risk-table/risk-table.tsx
    - apps/csrm/src/features/risk-table/analyst-risk-table.tsx
    - apps/csrm/src/features/risk-table/risk-table-columns.ts
    - apps/csrm/src/features/risk-table/risk-table-columns.test.ts
    - apps/csrm/app/(app)/app/review/assessments/[documentId]/(record)/risks/page.tsx
    - apps/csrm/src/components/csrm/data-grid.tsx
    - apps/csrm/src/components/csrm/column-chooser.tsx
    - apps/csrm/src/features/risk-curation/risk-curation-domain.ts
    - apps/csrm/src/features/parser-free-modules.ts
    - apps/csrm/src/features/contract-response-parity.test.ts
    - apps/csrm/src/lib/performance/interface-copy-guard.test.ts
    - apps/csrm/e2e/risk-table.spec.ts
    - apps/csrm/e2e/helpers/risk-table-fixtures.ts
    - docs/references/served-operations.json
decisions:
  - "18-14: the Risks page applies the address's view on the server for the first render; the grid's first load carries only the toolbar, headers and state, and the view module, column menu, filter, views menu and chooser load on demand"
  - "18-14: E-1/E-6 room came from fixing two causes on the grid's first load: the unsaved-changes bar (with Radix Tooltip) loads on the editable grid's first focus or content, and RISK_FIELD_LABELS moved out of the 48 KB curation domain, which the route had loaded whole for one label table"
  - "18-14: SAVED_VIEW_LIMIT and SAVED_VIEW_INVALID have no X4 row: Save as new view is not offered at 50 own views, and both refusals read X4's retryable row (for the pilot)"
  - "18-14: the address uses window.history.replaceState, not router.replace (no server re-read per keystroke); the last view is kept at csrm:risk-table-view:{draft owner key}, never a user id in clear"
  - "18-14: the column menu is also Alt+ArrowDown on a cell (headers sit outside the grid's one tab stop), and gains `Resize {header}`, which focuses the header's separator for the keyboard resize"
metrics:
  duration: 78min (2026-11-21T06:45:13Z to 08:03Z)
  completed: 2026-11-21
actuals:
  tokens: 40046
  tasks: 3
  commits: 5
---

# Phase 18 Plan 14: Finding and views Summary

**A Security Analyst sorts (Shift adds a numbered secondary sort), filters by each column's type, searches number, statement, cause and people, and chooses Active or Withdrawn, all in the address, so a reload or a figure link opens the exact set, applied on the server for the first render; the arrangement saves as a personal or shared view through the typed API layer, only owners change their views, a deletion has Undo, columns reorder and resize by keyboard, and every empty grid says what to do next. The Risks route stays within its 300,000 bytes (297,430), because two existing causes left its first load to make room.**

## Commits (branch `csrm`)

| SHA | Gate | Subject |
| --- | --- | --- |
| `33c24476` | GREEN (tracer, Task 1) | feat(18-14): filter, sort and search the risk table, and save views |
| `68de09ea` | RED (Task 2) | test(18-14): pin view parity, owner-only actions and column resize |
| `7d9cfab4` | GREEN (Task 2) | feat(18-14): keep view changes to their owners and size the grid's columns by keyboard |
| `42d19028` | RED (Task 3) | test(18-14): pin the Withdrawn filter, the grid's empty states and the toolbar's widths |
| `f5f89dc6` | GREEN (Task 3) | feat(18-14): show withdrawn risks only under their filter and say what to do when empty |

## What was built

- **The view module (`risk-table-view.ts`, zod-free; D-08).** Strapi's `risk-table-view.ts` line for line: `applyRiskTableView`, the fail-safe `parseViewDefinition` and the canonical serialiser, with no `localeCompare` (code-unit order after NFC and `toLowerCase()`).
  - `riskTableRowFromRisk(risk, { scale, lookups, facts })` mirrors 18-09's `riskTableRowFromProjection`: scale levels and ratings through the served scale (`OFF_SCALE_TAG` off it), people and linked records by the read's names, dates as `dd/mm/yyyy` with ISO sort keys, the computed columns' `present` markers, the Status tags and the search's people.
  - `BUILT_IN_VIEWS`: `standard`, `treatment-plan`, `ratings-review`, `owners-and-dates`, `acceptance`, with §5.2's columns and sort, `Risk number` first.
  - The address: `q`, `show`, `view`, `sort` (`key:asc,key:desc`), repeatable `filter` (`{key}:{kind}:{value}`, `oneOf` joined by `|`, `dateRange` as `{from}..{to}`, values URI-encoded; an empty `filter` names none), and `cell`, `risk` and `changes` kept as they came. `sort` and `filter` are written only where they differ from the view's own. Unknown keys, kinds, dates and directions drop (T-18-41).
- **First render on the server.** The Risks page reads the saved views (18-10), parses the address, resolves the view (a missing saved view opens Standard and shows X4's `That view is no longer available. Showing Standard.`), applies it over every risk the read serves, and passes the order, chips, name and `Modified` to the grid. The grid's first load carries none of the view's code.
- **The toolbar (§2.2).** `Search risks` (36px, `Search` icon, debounced 150ms), `Show` (`Active ({n})`, `Withdrawn ({w})`, a `SegmentedControl` with `stackBelowMd`), `View: {name}` with `Modified`, `Columns`, `Add row` (editable only), density. Chips read `{column header}: {value}` (X-3 dates, `Not on the scale`, `Is empty`), each with `Remove {header} filter` and `Clear filters` (the DataTable's approved forms).
- **Headers (§5.1, X-61).** `Sort by {header}` with reserved-space chevrons and the secondary sort's number; the column menu's button (named by its header; `Alt+ArrowDown` on a cell opens the same menu): `Sort ascending`, `Sort descending`, `Add to sort`, `Filter`, `Hide column`, `Resize {header}`. `Filter` opens the popover by type: `Contains`, a checklist (pick lists in contract order, scale values by score with `Not on the scale` last, people and records by name, `Decision` by its states), `From` and `To`, and `Is empty` for every column. Changes apply at once.
- **Resize.** Each header's end edge is `role="separator"` named `Resize {header}`: ArrowLeft and ArrowRight ±16px, Shift ±64px, clamped to 96–448px; Enter or a double-click fits the content; a pointer drags. Widths live in the view's `columns[].width`, and the grid applies them.
- **The views menu (X-59; `ViewsMenu`, on demand).**
  - Groups: `Built-in`, `Your views` (`Share2` after shared ones), and `Shared by analysts` with each owner's name.
  - Actions: `Update view` (own and modified), `Save as new view` (`BookmarkPlus`), `Reset view` (modified), and for the owner only `Rename view`, `Share with analysts` or `Stop sharing`, and `Delete view`. A shared view of someone else's offers `Save as new view` only.
  - `Save as new view` and `Rename view` open the 480px dialog: `View name` (unique among the owner's views, case ignored, X4's `You already have a view called “{name}”.`), `Share with analysts` (off), `Save view`.
  - `Delete view` applies at once, with `Deleted view “{name}”.` and `Undo`, which saves the view again with the same name, visibility and definition.
  - The last view used is kept per person in the browser and reopened when the address names none, with a fallback to Standard.
- **The chooser (X-61).** The 18-03 `ColumnChooser` with `Reset to view`, `Move {header} up` and `Move {header} down`, and the handle; `Risk number` stays first and fixed.
- **Withdrawn (§7.3; 16 D-08).** The page now serves every risk to the grid. Withdrawn rows appear only under `Withdrawn`, where the grid is read-only and shows the `Status` column after `Risk number` (`Reason: “{reason}” · Withdrawn by {name} · {date}`, X-27's words). The bar's `Reinstate` is the only act; Withdraw, Duplicate and Confirm AI values are not offered there.
- **Empty states (§13).** `No risks yet` · `Add a row, paste from Excel or import a file.` with `Add row` (none when read-only); `No risks match these filters` with `Clear filters`, which clears the filters and the search; `No withdrawn risks`.
- **Phones.** Below 768px the views menu, the chooser, the header menus and the filter popovers are not offered (§11; 18-18 adds `Filters and sort`). `Search risks` and `Show` stay, and the address still narrows the card list.
- **Saved views feature (18-10's operations).** The schema (zod, server-side), the service (`server-only`, the generated client's literal `/v1/saved_views` paths, `responseParserModule` registered in `contract-response-parity.test.ts`), and four Server Actions registered in `parser-free-modules.ts`. Each returns the data, or the status, closed reason and X4 sentence (decision 3).

## Verifies

Every `<automated>` was extracted byte for byte with `$S/18-14-make-verifies-e5.js` into `$S/18-14-T<k>-verify.plan.sh` and copied to `$S/18-14-T<k>-verify.sh`.

**Ruling E-5:** none of the three verifies carries form 5's `segments` check, so no substitution was made. The extractor printed `segments check absent (no substitution)` for T1 (sha256 `05cc7ba02fedc637`), T2 (`09adb845d33d3a1f`) and T3 (`1162f5f098014276`). Each copy's hash equals its plan extraction's, and the split diffs `$S/18-14-T1-ruling-E5.diff`, `$S/18-14-T2-ruling-E5.diff` and `$S/18-14-T3-ruling-E5.diff` are 0 bytes.

| Verify | Exit | Counts | Duration |
| --- | --- | --- | --- |
| `served-operations:write`, Task 1's action, detached (`$S/18-14-T1-served.log`) | **EXIT=0** | 14 passed, 1 skipped | 19.1 s |
| Task 1, on `33c24476`, detached (`$S/18-14-T1.log`) | **EXIT=0** | parity and operation chain 2 files, 310 passed; typecheck and style check (0 violations) clean; no `localeCompare`; `SERVED_NON_SCIM 171 PIN 171 SAVED_VIEW_ROWS 4 CALLED 4`; `risk-table.spec.ts -g "views and columns"` 1 passed; clean tree | spec 46.0 s |
| Task 1's tracer gate, the same verify again (`$S/18-14-T1-tracer-gate.log`) | **EXIT=0** | 310 passed; the same served line; 1 passed | 45.9 s |
| Task 2, on `7d9cfab4` (`$S/18-14-T2.log`) | **EXIT=0** | 4 files, 413 passed; the guard reads `'src/features/saved-views'`; the parity test reads `risk-table-parity.json`; clean tree | about 10 s |
| Task 3, on `f5f89dc6`, detached (`$S/18-14-T3.log`) | **EXIT=0** | typecheck, style check and lint clean; web 307 files, 9,129 passed, 0 failed; the spec holds its width checks; `risk-table.spec.ts` (desktop) 17 passed; `performance.spec.ts` (desktop) 15 passed; every `ROUTE_BYTES` within its limit; clean tree | web 38.8 s, spec 1.4 min, performance 1.5 min |

`ROUTE_BYTES` from Task 3's verify (form 14, the Risks route at 300,000):

```
ROUTE_BYTES /app/risks/{documentId} as the Security Analyst: 271421
ROUTE_BYTES /app/requests/{documentId} as the Requestor: 283172
ROUTE_BYTES /app as the Requestor: 234358
ROUTE_BYTES /app/review/assessments/{documentId} as the Security Analyst: 403639
ROUTE_BYTES /app/assessments/{documentId} as the Requestor: 281597
ROUTE_BYTES /app/assessments/{documentId}/history as the Requestor: 241440
ROUTE_BYTES /app/review/assessments/{documentId}/risks as the Security Analyst: 297430
```

## The served inventory (form 8; A-W8)

`served-operations:write` ran detached after form 3's probe, before Task 1's commit, its log ending `EXIT=0`. The diff is exactly the four saved-view rows (`saved-views/list-saved-views`, `create-saved-view`, `update-saved-view` and `delete-saved-view`), each gaining `"webCallers": ["src/features/saved-views/saved-views-service.ts"]`, plus `generatedAt`.
- Settings +0, served +0: lms's non-SCIM count reads 171 against its pin of 171.
- No specification key, catalogue entry, contract delta, lms or matrix pin changed.

## Suite runs

| Run | Passed | Failed | Skipped | Duration | Note |
| --- | --- | --- | --- | --- | --- |
| Regression before Task 1's commit: `src/features/risk-table`, `src/components/csrm`, `src/features/risk-curation`, the parity and chain tests, `src/lib/performance` | 1,780 | 1 | 0 | about 40 s | The one failure was the operation chain, until the inventory's regeneration |
| E-1 scratch 1 (`$S/18-14-E1-T1-scratch1.typeerror.log`) | 0 | 0 | 0 | — | EXIT=1: the e2e build's type check refused the new spec (fixture rows typed too narrowly). My own two scratch `next build` directories under `apps/csrm/.tmp` were removed. |
| E-1 scratch 2 (`$S/18-14-E1-T1-scratch2.log`) | 15 | 1 | 0 | 1.8 min | Every route within its limit (Risks 294,060). The tracer found only two risks: the fixture tops an assessment up rather than adding (fixed with `add`) |
| Tracer scratch 3 and 4 | 0 | 1 each | 0 | 15 s, 3.0 min | 3: Standard orders by risk number in code units (the spec now compares unsorted steps as sets). 4: the column menu was named by its invisible anchor |
| E-1 scratch 5 (`…scratch5.typeerror.log`) | — | — | — | — | EXIT=1: the e2e build's type check refused the then-untracked component test |
| E-1 scratch 6, 7 and 8 | 15 | 1 each | 0 | 4.5 min each | Routes within their limits (Risks 294,063, 294,111, 294,120). The menu opened outside the viewport: `AnchorPoint` dropped Radix's `asChild` props and ref |
| Tracer scratch 9 (`$S/18-14-T1-scratch9.log`) | 0 | 1 | 0 | 3.0 min | Filter, sort, search, address and reload passed; the views menu lost a press made while its code loaded |
| E-1 scratch 10, before Task 1's commit (`$S/18-14-E1-T1-scratch10.log`) | 16 | 0 | 0 | 1.5 min | EXIT=0. Every route within its limit (Risks 294,154) |
| Task 2 RED, against Task 1's `risk-table.tsx` (`$S/18-14-T2-red.log`) | 409 | 4 | 0 | about 25 s | The four views-menu cases: a hover swapped the pill mid-press |
| E-1 before Task 2's GREEN (`$S/18-14-E1-T2-measure.log`) | 16 | 0 | 0 | 1.6 min | EXIT=0 (Risks 294,117) |
| Task 3 RED (`$S/18-14-T3-red.log`) | 9 | 5 | 0 | about 12 s | The five new cases |
| Task 3 GREEN before its commit (`$S/18-14-T3-green-pre.log`), then the feature and component suites | 14; 6,062 | 0; 1 | 0 | about 1 min | The one failure was 18-12's pin of the last five columns; updated (deviation 3) |
| E-1 before Task 3's GREEN (`$S/18-14-E1-T3-measure1.log`) | 18 | 0 | 0 | 1.6 min | EXIT=0. Every route within its limit (Risks 297,431). `views and columns`: 3 passed |

No Strapi file changed, so no Strapi suite ran.

## Route bytes

E-1 and E-6 measured every form 14 route, with `/app/risks`, in a scratch Playwright build of the working tree before each GREEN commit.

| Route | Limit | Before (`b641d7c8`) | Before Task 1's GREEN | Before Task 2's GREEN | Before Task 3's GREEN | Final (`f5f89dc6`) | Left |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `/app/requests/{documentId}` | 300,000 | 282,838 | 283,178 | 283,171 | 283,187 | 283,172 | 16,828 |
| `/app/risks` | 300,000 | 295,263 | 295,556 | 295,554 | 295,558 | (not in form 14's list) | 4,442 |
| Risks route | 300,000 | 299,429 | 294,154 | 294,117 | 297,431 | 297,430 | **2,570** |
| `/app` (Requestor) | 300,000 | 234,090 | 234,359 | 234,357 | 234,361 | 234,358 | 65,642 |
| Editor | 455,000 | 402,334 | 403,637 | 403,652 | 403,657 | 403,639 | 51,361 |
| `/app/assessments/{documentId}` | 300,000 | 281,327 | 281,597 | 281,598 | 281,594 | 281,597 | 18,403 |
| `/app/assessments/{documentId}/history` | 300,000 | 241,172 | 241,441 | 241,437 | 241,440 | 241,440 | 58,560 |
| `/app/risks/{documentId}` | 295,000 | 271,154 | 271,424 | 271,422 | 271,427 | 271,421 | 23,579 |

- **How it fits.** The Risks route had 571 bytes left. Two causes on the grid's existing first load were fixed first (E-1/E-6's "find and fix the cause"); a manifest gzip comparison of two scratch builds measured them at −9,181 bytes:
  - `unsaved-changes-bar.tsx`, with Radix Tooltip, which only it used on this route, now loads through `next/dynamic` once the editable grid first takes focus or has content. It still slides in on the first change. A read-only grid never loads it.
  - `RISK_FIELD_LABELS` moved to `risk-curation/risk-field-labels.ts`. `risk-table-columns.ts` had loaded the whole 48 KB curation domain (Phase 16's history and toast copy) for that one table. `risk-curation-domain.ts` re-exports it, so its other callers are unchanged.
- **What the first load gained:**
  - the toolbar (the `Show` control brings Radix's radio group, +3.3 KB);
  - the header's buttons and separator;
  - the view state and the server's presentation.
  
  Everything else loads on demand: the view module, the column menu and filter, the views menu with its dialog and actions, and the chooser.
- `/app`, the requests route and the others moved by +250 to +350 bytes, all within their limits. This is the shared chunk's rehash.
- **For the pilot:** the Risks route has 2,570 bytes left for 18-15 to 18-19.

## The contract, the inventory and the guard

- **Unchanged:** the contract, specification, catalogue, content types, vocabulary and every Strapi file. No path containing `keycloak` changed.
- **The inventory:** as above.
- **The guard:** the interface copy guard gains `'src/features/saved-views'` with `Phase 18 (18-UI-SPEC; plan 18-14): every shipped module of saved views.`, and it passes. The new `features/risk-table` modules are read through 18-03's entry, `risk-curation/risk-field-labels.ts` through 16-14's.

## Rulings carried

- **E-1 and E-6:** measured before each GREEN (above). New first-load code was paid for by fixing existing causes, and the rest loads on demand.
- **E-5:** no verify carries the check (above).
- **Copy:** every string is 18-UI-SPEC's: §2.2, §2.5's column menu, §5.1 to §5.3, §7.3, §11 and §13, and §12 X4. Shared approved forms are reused:
  - the DataTable's `Sort by {header}` and `Remove {header} filter` (`data-table.tsx`);
  - the states' `No {noun} match these filters` and `Clear filters`, and the cleared `No {noun}` (`states.tsx`);
  - X-27's `Reason: “{reason}”` and `Withdrawn by {name}` (`withdrawn-risk-card.tsx`);
  - the export's chip wording (`risk-table-export.ts` `filterInWords`, pilot amendment 17's `{column header}: {value}`) with X-3 dates;
  - `savedViewRefusal` (18-11's X4);
  - the dialog's existing `Close`.

  No new words (decisions 3, 8 and 9).

## Decisions (executor decisions, pending the pilot's confirmation)

1. **First render on the server.** The page applies the address's view with the same pure module, so figure and readiness links (X-10) open the exact set with no flash, and the grid's first load carries no view code. The grid applies every later change itself, after loading the module on the analyst's first act.
2. **The budget's two fixes** (above). The bar loads with the editable grid's first focus, or with content such as a restored change set. The measured route is read-only, so the bar's bytes leave its measurement entirely; an editable grid fetches them on first focus.
3. **`SAVED_VIEW_LIMIT` and `SAVED_VIEW_INVALID` have no X4 row** (18-11 left them to this plan). Rather than new words:
   - `Save as new view` is not offered at 50 own views (the actions show "only where they apply"), so the limit is met only in a race;
   - the web writes Strapi's own canonical definition, so `SAVED_VIEW_INVALID` is a defect.

   Both read X4's retryable `We couldn’t save the view. Try again.`. **For the pilot:** confirm, or approve an X4 row for the limit (for example a sentence asking to delete a view first); its one site is `failure` in `saved-views-actions.ts`.
4. **`window.history.replaceState`, not `router.replace`.** Next 16's router stays in step with native history (`node_modules/next/dist/docs/01-app/01-getting-started/04-linking-and-navigating.md`, "Native History API"). It makes no server request, so the page's reads do not rerun on each keystroke, and it adds no history entry.
5. **The address writes `sort` and `filter` only where they differ from the view's own**, and an empty `filter=` names none, so a view's filters can be cleared in a link. Columns and widths are not in the address: they belong to the view, and `Modified` says they differ.
6. **The last view** is kept at `csrm:risk-table-view:{draft owner key}`, the opaque per-person key of session drafts (T-13-32), never a user id in clear, inside try and catch. It is not applied when the address names any view parameter.
7. **The column menu by keyboard.** The headers' buttons sit outside the grid's one tab stop (`tabIndex=-1`; the APG walk still finds exactly one `tabindex=0`). `Alt+ArrowDown` on any cell opens its column's menu, and the menu adds `Resize {header}` (the separator's approved name), which focuses the separator for the arrow keys.
8. **The column menu's button is named by its header** (`aria-haspopup="menu"`), and the menu by its header too. No new words.
9. **`Share2` after a shared view is decorative** (`aria-hidden`): no approved name exists. `Stop sharing` says it in words.
10. **Unsaved new rows always show at the end** whatever the filters, and the view reads stored values, never unsaved edits, so a row being edited does not jump or vanish. Strapi's export reads stored values too.
11. **The built-in views keep `executiveApprover`** in `Owners and dates` and `Acceptance`, as §5.2 lists. The analyst read the grid uses does not serve it yet, so it drops as an unoffered key would, and Strapi's export of those views includes it. `Acceptance` is always offered; §5.2's "joins the default columns while a round is open" is not built (see Known Stubs).
12. **The Status cell** reads `Reason: “{reason}” · Withdrawn by {name} · {date}`, X-27's card lines with an X-3 date in place of its date and time, because a dense cell holds the day. The status is shown and filterable only under `Withdrawn`, and the chooser does not offer it.
13. **Filters apply at once**, with no Apply button (the chooser's "changes apply live" rule), and one filter per column: `Is empty` replaces the column's other filter.
14. **`Clear filters` in the filtered empty state also clears the search**, so the state always recovers.
15. **The toolbar's counts stay in the footer** (`{n} {risk|risks}`, `{k} selected`), not duplicated in the toolbar row, so the grid's existing assertions and live outputs are unchanged.
16. **Floating surfaces open from their header,** portalled into it so they follow horizontal scrolling. The views and chooser pills fetch their code on hover or focus, and mount open only on a press.

## Deviations from Plan

### Auto-fixed Issues

1. **[Rule 1 - Bug] `AnchorPoint` dropped Radix's `asChild` props and ref, so the column menu opened off-screen.**
   - Found during: the tracer's scratch runs.
   - Fix: the span takes the trigger's props and ref.
   - Files: `column-filter-popover.tsx`. Commit: `33c24476` (before the commit).
2. **[Rule 1 - Bug] A press on the `View` pill was lost when the hover-fetched menu replaced the pill mid-press.**
   - Found during: Task 2's RED, after showing in tracer scratch 9.
   - Fix: hover and focus only fetch; a press mounts the surface open.
   - Files: `risk-table.tsx`. Commit: `7d9cfab4`.
3. **[Rule 3 - Blocking] 18-12's `risk-table-columns.test.ts` pinned the five computed columns as the last offered.**
   - Fix: the analyst's Status column now follows them, and the test pins both.
   - Commit: `f5f89dc6`.

### Other deviations

1. **Files outside `files_modified`:**
   - `risk-table-header.tsx` (the static header);
   - `risk-curation/risk-field-labels.ts` and `risk-curation-domain.ts` (the budget fix);
   - `analyst-risk-table.tsx` (the view's rows read the same names and facts);
   - `data-grid.tsx` (`renderHeader`, `sortOf`, widths);
   - `column-chooser.tsx` (`defaultOpen`);
   - `risk-table-columns.ts` and `.test.ts` (the Status column);
   - `e2e/helpers/risk-table-fixtures.ts` (the `add` and `fieldsFor` options).
2. **Task 1 built most of Task 2's GREEN.** The menu's owner rules, Undo of a deletion, the chooser with `Reset to view` and the resize all landed in the tracer, because the tracer's end-to-end slice needed the views menu. Task 2's RED failed only on the four cases Task 1 did not satisfy, as the plan allows. It ran against Task 1's committed `risk-table.tsx`, with the GREEN change set aside in `$S`.
3. **Task 3's RED ran in Vitest only** (5 failing cases). The spec's Withdrawn and widths cases were added in the RED commit and first ran in the scratch measurement before the GREEN (3 passed), and then in Task 3's verify.
4. **`ColumnFilterPopover` takes `columnKey`,** and `ViewsMenu` takes `onViewsChange`, `current`, `definition`, `offeredKeys` and `defaultOpen` and does its own writes. The plan's `onUpdate`, `onSaveAs`, `onRename`, `onShare` and `onDelete` callbacks are inside the menu, so the grid's first load holds none of their code.

## TDD Gate Compliance

- Task 1 is the tracer (`feat`).
- Task 2: RED `68de09ea` (`test(...)`) precedes GREEN `7d9cfab4` (`feat(...)`).
- Task 3: RED `42d19028` precedes GREEN `f5f89dc6`.

## Deferred Issues

None.

## Known Stubs

- `Acceptance` is a built-in view and is always offered. §5.2/§7.1's "joins the default columns while a round is open" is not built: the default view is unchanged while a round is open. Its owner is 18-18, with the mode banner (§7.1).
- The `Executive approver` column is not offered by the grid, so `Owners and dates` and `Acceptance` show without it (decision 11).
- **The windows ledger refused both appends** (`gsd-tools windows append --ws csrm`): `Ledger counts disagree with entries: frontmatter open/waived/fixed/total=7/0/3/10 but entries yield 7/0/4/11.` That mismatch predates this plan, so I did not edit the ledger. The two stubs are recorded here only.

## Threat Flags

None beyond the plan's register.
- **T-18-40:** the list comes only from Strapi's scoped read; the web never lists another's personal view.
- **T-18-41:** the address and stored definitions parse fail safe, and a view only orders and narrows the rows the read returned.

## Self-Check: PASSED

- FOUND: risk-table-view.ts, views-menu.tsx, column-filter-popover.tsx, risk-table-header.tsx, saved-views-actions.ts, saved-views-service.ts, saved-views-schema.ts and risk-field-labels.ts.
- FOUND: commits 33c24476, 68de09ea, 7d9cfab4, 42d19028 and f5f89dc6.
