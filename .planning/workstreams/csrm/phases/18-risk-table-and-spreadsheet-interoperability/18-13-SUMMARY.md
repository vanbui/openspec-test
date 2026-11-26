---
phase: 18-risk-table-and-spreadsheet-interoperability
plan: 13
subsystem: web (the risk table's copy, cut and paste with Excel and SharePoint, the X-55 paste preview over the web mirror of Strapi's converters, the cell menu), with Playwright's SC2 and SC3
tags: [risk-table, clipboard, excel, sharepoint, paste-preview, neutraliser, value-convert, parity, conflicts, tdd]
status: complete
requires: ["18-02", "18-08", "18-11", "18-12"]
provides:
  - "risk-table-clipboard.ts (zod-free): excelSerial, writeClipboardRange, readClipboardTable, mapPaste, headerKey; types PastePlacement, PasteMapping, PasteGridColumn, PasteGridRow"
  - "risk-value-convert.ts (zod-free): convertPastedCell, pasteColumnSpec, pasteColumnNames, controlNumbers, lookupText; types PasteLookups, ConvertedPasteCell, PasteColumnSpec"
  - "lib/spreadsheets/neutralise.ts: Phase 19's neutraliser, byte-identical to apps/backend/src/csrm/spreadsheets/neutralise.ts"
  - "paste-preview-model.ts (zod-free): pasteLookupNeeds, pasteLookups, exactMatch, buildPastePreview, applyPastePreview, pasteRefusal, pasteRowCapRefusal"
  - "paste-preview-dialog.tsx: PastePreviewDialog (X-55), loaded through next/dynamic from the on-demand clipboard module"
  - "risk-table-clipboard-ui.tsx (on demand, prefetched on the grid's first focus): onClipboardEvent (copy, cut, paste), openCellMenu (Copy, Cut, Paste, Clear, Remove new row, Confirm AI value, Keep mine, Take theirs); type ClipboardBridge"
  - "risk-table-actions.ts: resolvePasteValuesAction (Risk Types, information systems and assets, library controls; exact, case ignored)"
  - "e2e/helpers/clipboard.ts: pasteExcelRange, readCopiedFlavours, grantClipboard; risk-table-fixtures.ts: fields and withdrawDraftRisks options; specs SC2 copy and paste, SC3 invalid paste and two analysts"
  - "interface copy guard: src/lib/spreadsheets in guardedDirectories"
affects: ["18-14 (the column menu and the shortcuts dialog; the cell menu is in place for its own items)", "18-15 (Open {risk number} joins the cell menu: openCellMenu's extra group)", "18-16 and 18-19 (the Risks route has 571 bytes left: anything new on its first load must load on demand)", "18-19 (the gate)"]
tech-stack:
  added: []
  patterns:
    - "The grid's clipboard and its cell menu live in one on-demand module; the first load carries only a document-level copy/cut/paste listener, a context-menu handler and a bridge ref the table refreshes on every render"
    - "A copy event writes the clipboard synchronously when the module is loaded (prefetched on first focus), else through the asynchronous clipboard"
    - "A paste converts each placed cell with the web mirror of Strapi's converters, its kind read from riskImportColumns, after the names are resolved (people one at a time through the hardened search)"
key-files:
  created:
    - apps/csrm/src/features/risk-table/risk-table-clipboard.ts
    - apps/csrm/src/features/risk-table/risk-table-clipboard.test.ts
    - apps/csrm/src/features/risk-table/risk-value-convert.ts
    - apps/csrm/src/features/risk-table/risk-value-convert.test.ts
    - apps/csrm/src/features/risk-table/paste-preview-model.ts
    - apps/csrm/src/features/risk-table/paste-preview-dialog.tsx
    - apps/csrm/src/features/risk-table/paste-preview-dialog.test.tsx
    - apps/csrm/src/features/risk-table/risk-table-clipboard-ui.tsx
    - apps/csrm/src/lib/spreadsheets/neutralise.ts
    - apps/csrm/src/lib/spreadsheets/neutralise.test.ts
    - apps/csrm/e2e/helpers/clipboard.ts
  modified:
    - apps/csrm/src/features/risk-table/risk-table.tsx
    - apps/csrm/src/features/risk-table/risk-table-actions.ts
    - apps/csrm/src/features/risk-table/risk-table-actions.test.ts
    - apps/csrm/src/lib/performance/interface-copy-guard.test.ts
    - apps/csrm/e2e/risk-table.spec.ts
    - apps/csrm/e2e/helpers/risk-table-fixtures.ts
decisions:
  - "18-13: the byte bound's refusal in the preview reads `Save your changes first, then paste the rest.`, the words of the approved record 3 (phase-18-bulk-risk-changes-and-import.md, Bounds) and of the plan; 18-UI-SPEC §12 X2's table has no row for it (for the pilot)"
  - "18-13: a blank pasted cell changes nothing and `#CLEAR` clears, as the import reads them; names, records and controls match exactly with case ignored, as the import does, each distinct value read once as first typed"
  - "18-13: a header row is read only when every non-empty cell of the first row names a visible column; a Risk number among them places rows by risk number, a blank number adding a new risk"
  - "18-13: the paste's text bound is the save's (65,535, 500 for override reasons), not the import spec's 10,000, because the save and X1's `Use {n} characters or fewer.` state it"
  - "18-13: a pasted rating that departs from its stage's derived rating keeps its new value in view with `Pasted as`, the `Reason for the override` field and X1's reason line until a reason of 1 to 500 characters is given"
  - "18-13: Remove new row leaves the cell line for the cell menu (18-12's hand-over), with Confirm AI value, Keep mine and Take theirs where they apply; the menu loads on demand"
metrics:
  duration: 41min (2026-11-21T06:01:36Z to 06:43Z)
  completed: 2026-11-21
actuals:
  tokens: 37210
  tasks: 3
  commits: 4
---

# Phase 18 Plan 13: Excel both ways, through a preview Summary

**Ranges move between the risk table and Excel or SharePoint in both directions: a copy writes tab-separated text and an Office HTML table (names, `30/11/2026` dates with `x:num` serials, labels, controls as `{number} · {title}`, text marked `\@` and neutralised by Phase 19's own module), and a paste opens the X-55 preview, placed by position, header or risk number, converted by a parity-proven mirror of Strapi's converters over `riskImportColumns`, applied only when the analyst chooses; two analysts on one risk see a conflict, never a silent overwrite.**

## Commits (branch `csrm`)

| SHA | Gate | Subject |
| --- | --- | --- |
| `88cf9198` | GREEN (tracer, Task 1) | feat(18-13): copy risks to Excel and paste Excel ranges through a preview |
| `821f4888` | RED (Task 2) | test(18-13): pin clipboard formats, mapping, conversion parity and the preview rules |
| `b052f151` | GREEN (Task 2) | fix(18-13): match Excel's clipboard and Strapi's converters exactly |
| `cc3abb05` | Task 3 (test-only) | test(18-13): prove the held paste and the two-analyst conflict in the browser |

## What was built

- **Copy (D-18; §3.6; research Answer 5).** Ctrl+C (⌘C) on a focused cell, or the cell menu's `Copy`, in every mode, with no request and no log.
  - `writeClipboardRange` writes Excel's tab-separated text (fields holding a tab, a line break or a quote are quoted, quotes doubled, CRLF after every row) and `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><body><table>…`, with `<th>` headers only when whole columns are copied.
  - Dates go as `30/11/2026`, and in HTML as `<td x:num="46356" style="mso-number-format:'dd\/mm\/yyyy'">`; `excelSerial` computes the serial from the calendar date's parts. Text cells carry `mso-number-format:'\@'`, escaped. Every text value (headers too) passes `sanitizeSpreadsheetCell` in both flavours (T-18-38).
  - Display values only: names, labels, the served ratings, controls as `{number} · {title}` joined by `; `, an unsaved new row's number left empty. `Copied {r} rows by {c} columns.` is announced.
- **Cut.** Copy, then the range's editable cells cleared as one undo step (`the cut of {n} cells`), announcing `Cut {k} cells.`; in read-only mode the read-only line, and nothing is cut.
- **Paste (D-19; §3.6, §11).** Ctrl+V on a focused cell, or the cell menu's `Paste` (`Paste (press Ctrl+V)` without clipboard permission, which only announces X2's blocked line). From 768px and in editable mode only.
  - `readClipboardTable` reads `text/plain` first, else `text/html` through `DOMParser`'s inert document and `textContent` alone; pasted HTML never reaches the page (T-18-37). Nothing tabular reads X2's `The clipboard holds no cells to paste.`
  - `mapPaste` places by position from the active cell (rows past the end become new risks), by header when the first row names visible columns (case, spaces, underscores, hyphens and width ignored, with the import's labels and aliases), or by risk number when `Risk number` is among them (unknown numbers are errors). Read-only cells are skipped and listed. One pasted value over a selection fills the selected editable cells of the active column (D-16).
- **The converter mirror (`risk-value-convert.ts`; 19 D-29).** Strapi's `convertCell` rules, codes and messages, with the served scale (D-20), and pilot amendment 16's linked-record lines (ruling E-3). Each grid column's kind comes from `riskImportColumns("assessment-risks")`, matched by field; the Mitigation controls column reads control numbers as `assessment-mitigation-controls`' `Control number` does, added as planned controls (T-18-75).
- **The preview (`PastePreviewDialog`, X-55; orchestrator amendment 3).** At 800px:
  - title `Paste {r} rows by {c} columns`;
  - the mapping line (`Matched by column headers.`, `Placed from {risk number} · {column}, by position.` or `Matched rows by risk number.`, then the skipped read-only cells and `{x} new {risk|risks} will be added for the rows past the end.`);
  - the summary `{c} {change|changes} to {r} {risk|risks}` · `{e} {cell needs|cells need} attention` (`aria-live="polite"`);
  - `Show` (`All ({c})`, `Needs attention ({e})`) as a `SegmentedControl` with `stackBelowMd` (F-W19);
  - X-24's anatomy (`Cell`, `Current`, `New`, row headers), `Pasted as “{raw}”`, each error's family X reason with `CircleAlert`, and the `Reason for the override` field in a departing rating's row (D-22);
  - `Matching names…` with a skeleton row per pending name after a 300ms timer;
  - `Apply paste` with no error; with any, `Apply the {k} valid changes` (outline) and `Cancel paste` under `Nothing is applied until you choose.`;
  - the 1,000-risk cap and the 1,000,000-byte bound refused in the dialog with no table (research Answer 3).
  - Applying is one undo step (`the paste of {n} cells`) with focus on the first changed cell; Escape and `Cancel paste` apply nothing.
- **Lookups (G-17; T-18-39).** People one name at a time through `searchActiveUsersAction` (two characters, Strapi logs each search); records and controls through `resolvePasteValuesAction`, which reads the served Risk Types, the information system and asset searches and the control library search under the analyst's existing grants, each distinct value once, exact with case ignored. Several matches are never guessed between.
- **The cell menu (§2.5).** `Shift+F10`, the context-menu key or a right-click: `Copy`, `Cut`, `Paste`, `Clear`, and where they apply `Remove new row` (moved from the cell line, 18-12's hand-over), `Confirm AI value` (Phase 12's operation through 18-12's `confirmAiValues`, G-1 kept), `Keep mine` and `Take theirs`. Its name is the cell reference `{risk number} · {column}` (X-4).
- **Budget (E-1, E-6).** All of it loads on demand: the grid's first load gains only the copy/cut/paste listener, the context-menu handler, the `cell-menu` key case and the bridge ref (+793 bytes on the Risks route). The module is prefetched on the grid's first focus, so a copy writes the clipboard in its own event.
- **Playwright.** `SC2 copy and paste` (ten rows in both flavours; UAT-057's 3 × 4 range with `Pasted as “high”`, the override reason and `New risk 1`; the preview at 375 with stacked `Show`; no preview for a paste at 375; applied, saved and persisted) and `SC3 invalid paste and two analysts` (the held paste and its 11 valid changes; Bob and Sam on one risk, `1 change conflicts with newer saves`, `saved by` Sam, `Keep mine`, then two fields saved cleanly).

## Verifies

Every `<automated>` was extracted byte for byte with `$S/18-13-make-verifies-e5.js` into `$S/18-13-T<k>-verify.plan.sh` and copied to `$S/18-13-T<k>-verify.sh`.

**Ruling E-5:** none of the three verifies carries form 5's `segments` check, so no substitution was made. The extractor printed `segments check absent (no substitution)` for T1 (sha256 `c863836ec53baa17`), T2 (`a4bb2d4aa0898caa`) and T3 (`2166d45f740fc386`); each copy is identical to its plan extraction (`cmp`), and the split diffs `$S/18-13-T1-ruling-E5.diff`, `$S/18-13-T2-ruling-E5.diff` and `$S/18-13-T3-ruling-E5.diff` are 0 bytes.

| Verify | Run | Exit | Counts | Duration |
| --- | --- | --- | --- | --- |
| Task 1, on `88cf9198`, detached (`$S/18-13-T1.log`) | 1 | **EXIT=0** | Typecheck and style check (0 violations) clean; `cmp` of the neutraliser exit 0; no `dangerouslySetInnerHTML`; `stackBelowMd` and `riskImportColumns` present; `risk-table.spec.ts -g SC2` 2 passed, 0 failed; clean tree | 47.1 s (Playwright) |
| Task 1's tracer gate, the same verify again (`$S/18-13-T1-tracer-gate.log`) | 1 | **EXIT=0** | 2 passed, 0 failed | 47.2 s |
| Task 2, on `b052f151` (`$S/18-13-T2.log`) | 1 | **EXIT=0** | 5 files, 444 passed, 0 failed; neither module imports zod; the guard reads `'src/lib/spreadsheets'`; clean tree | about 8 s |
| Task 3, on `cc3abb05`, detached (`$S/18-13-T3.log`) | 1 | **EXIT=0** | Typecheck, style check and lint clean; web 304 files, 9,046 passed, 0 failed, 0 skipped; spec assertions present; `risk-table.spec.ts` (desktop) 14 passed, 0 failed; `performance.spec.ts` (desktop) 15 passed, 0 failed; every `ROUTE_BYTES` line within its limit; clean tree | web 38.0 s, spec 1.4 min, performance 1.5 min |

`ROUTE_BYTES` lines from Task 3's verify (form 14, the Risks route at 300,000):

```
ROUTE_BYTES /app/risks/{documentId} as the Security Analyst: 271154
ROUTE_BYTES /app/requests/{documentId} as the Requestor: 282838
ROUTE_BYTES /app as the Requestor: 234090
ROUTE_BYTES /app/review/assessments/{documentId} as the Security Analyst: 402334
ROUTE_BYTES /app/assessments/{documentId} as the Requestor: 281327
ROUTE_BYTES /app/assessments/{documentId}/history as the Requestor: 241172
ROUTE_BYTES /app/review/assessments/{documentId}/risks as the Security Analyst: 299429
```

## Suite runs

| Run | Passed | Failed | Skipped | Duration | Note |
| --- | --- | --- | --- | --- | --- |
| E-1 scratch 1, before Task 1's commit: `performance.spec.ts` and `risk-table.spec.ts -g SC2` (`$S/18-13-E1-T1-scratch1.log`) | 15 | 2 | 0 | 1.8 min | EXIT=1. Every route within its limit. Both SC2 failures were the spec's own: the deterministic draft's two seeded risks. |
| SC2 scratch 2 (`$S/18-13-sc2-scratch2.log`) | 1 | 1 | 0 | 59.1 s | EXIT=1. The preview hid an override's converted value while its reason was missing (fixed before the commit). |
| E-1 scratch 3, the final Task 1 app code (`$S/18-13-E1-T1-scratch3.log`) | 16 | 1 | 0 | 1.8 min | EXIT=1 only on SC2: the grid's row order put the draft's High risks under `high`. The fixture now withdraws the draft's own risks. |
| SC2 scratch 4 (`$S/18-13-sc2-scratch4.log`) | 2 | 0 | 0 | 48.1 s | EXIT=0, before the Task 1 commit |
| Task 2 RED (`$S/18-13-T2-red.log`) | 454 | 1 | 0 | about 8 s | Failed as planned on the one case Task 1 did not satisfy (the first spelling of a repeated value). The six files include `risk-table-actions.test.ts`. |
| Task 2 GREEN before its commit (`$S/18-13-T2-green-pre.log`) | 455 | 0 | 0 | about 8 s | The same six files; typecheck clean |
| E-1 before Task 2's GREEN commit, working tree (`$S/18-13-E1-T2-measure.log`) | 15 | 0 | 0 | 1.5 min | `performance.spec.ts`, desktop. EXIT=0 |
| SC3 scratch 1 (`$S/18-13-sc3-scratch1.log`) | 1 | 1 | 0 | 1.0 min | EXIT=1: the two-analyst test typed before the on-demand editor took focus (a spec defect, fixed before the commit) |
| SC3 scratch 2 (`$S/18-13-sc3-scratch2.log`) | 2 | 0 | 0 | 49.9 s | EXIT=0 |
| Regression run before Task 1's commit: `src/features/risk-table`, `src/lib/performance`, `src/lib/api` | 1,605 | 0 (1 suite failed to load) | 0 | 7.9 s | `risk-table-actions.test.ts` could not load the new action's server-only services; mocked (deviation 3), then 7 of 7 passed |

No Strapi file changed, so no Strapi suite ran.

## Route bytes

E-1 measured every form 14 route in a scratch build before each GREEN commit (Task 1's tracer commit and Task 2's GREEN).

| Route | Limit | Before (`8bcbc812`) | Scratch before Task 1 | Scratch before Task 2's GREEN | Final (`cc3abb05`) | Left |
| --- | --- | --- | --- | --- | --- | --- |
| `/app/requests/{documentId}` | 300,000 | 282,841 | 282,843 | 282,838 | 282,838 | 17,162 |
| `/app/risks` | 300,000 | 295,264 | 295,266 | 295,259 | 295,263 (Task 3's run; not in form 14's list) | 4,737 |
| Risks route | 300,000 | 298,636 | 299,432 | 299,425 | 299,429 | **571** |
| `/app` (Requestor) | 300,000 | 234,089 | 234,093 | 234,086 | 234,090 | 65,910 |
| Editor | 455,000 | 402,257 | 402,343 | 402,349 | 402,334 | 52,666 |
| `/app/assessments/{documentId}` | 300,000 | 281,220 | 281,332 | 281,330 | 281,327 | 18,673 |
| `/app/assessments/{documentId}/history` | 300,000 | 241,173 | 241,177 | 241,166 | 241,172 | 58,828 |
| `/app/risks/{documentId}` | 295,000 | 271,155 | 271,159 | 271,152 | 271,154 | 23,846 |

- The first scratch, before the override fix, read the Risks route at 299,434.
- **For the pilot:** the Risks route has 571 bytes left for 18-14 to 18-19. Whatever those plans add to the grid's first load has to load on demand, as this plan's clipboard and menu do.

## The contract, the inventory and the guard

- No contract, specification, catalogue, content type, vocabulary or Strapi file changed, and no path containing `keycloak`. `resolvePasteValuesAction` is a web Server Action over existing typed reads, so `served-operations.json` is unchanged.
- The interface copy guard gains `'src/lib/spreadsheets'` with the comment `Phase 18 (18-UI-SPEC; plan 18-13): the web's spreadsheet modules.` The new `features/risk-table` modules are read through 18-03's entry. It passes.

## Rulings carried

- **E-1 and E-6:** measured before each GREEN, above. The new code loads on demand.
- **E-3:** the paste path shows pilot amendment 16's lines (`No {kind} is called “{value}”.` and `More than one {kind} is called “{value}”. Choose in the cell after pasting.`). Strapi's `value-convert.ts` already carries them, since 18-08 (`ba34e41e`), so no Strapi change was needed. The web mirror's parity test proves the three fixture cases.
- **E-5:** no verify carries the check (above).
- **Copy:** every string is 18-UI-SPEC's (§2.5, §3.6, §12 X1 and X2, orchestrator amendment 3, pilot amendment 16), except decision 1's sentence. Shared approved forms reused: `riskTablePasteCopy` and `riskCellReasonCopy` (`lib/api/risk-table-refusal-copy.ts`), `announcement` (`risk-table-domain.ts`), `conflictUndoLabels` and 18-12's `confirmAiValues`.

## Decisions (executor decisions, pending the pilot's confirmation)

1. **The byte bound's words.** The preview refuses a paste past the save's 1,000,000 bytes with `Save your changes first, then paste the rest.`
   - The words are the approved record 3's (`docs/contract-gaps/phase-18-bulk-risk-changes-and-import.md`, its Bounds table: "a paste, fill or import of edits refuses with `Save your changes first, then paste the rest`", approved at G-6) and the plan's ("Recorded planning decisions", Preview). 18-RESEARCH Answer 3 gives them too.
   - 18-UI-SPEC §12 X2's table has no row for this case. I read the G-6-approved record as approving the sentence and did not stop. **For the pilot:** confirm, or fold it into X2 as a pilot amendment. Its one site is `PASTE_BYTES_REFUSAL` in `paste-preview-model.ts`.
2. **A blank pasted cell changes nothing**, and `#CLEAR` clears an optional field, as the import reads them (19 D-28, D-29). Pasting a range with gaps never empties a field by accident.
3. **Matching** is exact with case ignored, as 18-09's import matches, each distinct value read once as first typed. People are matched among the hardened search's answers by display name, records by name, and controls by control number. A failed or refused lookup reads as no match, and the preview says so; the import's matching is unchanged.
4. **Header rows.** The first row is read as headers only when every non-empty cell in it names a visible column (by header, field, or the import's label or alias). Otherwise it is values. Hidden columns take nothing.
5. **By risk number,** a row whose risk number is blank adds a new risk, as the import's blank risk number creates one. In that mode the mapping line leaves out "rows past the end", which would not be true.
6. **Columns past the grid's last** are left out of the paste. There is no approved sentence for them, and the title still counts the whole range.
7. **One pasted value over a selection** fills the selected cells of the active cell's column only (§2.5's Ctrl+Enter rule, D-16), skipping read-only ones.
8. **The paste's text bound is the save's:** 65,535 characters, and 500 for an override reason. Strapi's save and X1's `Use {n} characters or fewer.` state that bound, so a pasted cell is never refused below what the save accepts. The import spec's 10,000 stays the import's.
9. **Reasons shown are family X's, by issue code:**
   - `DATE_INVALID` and `SCALE_VALUE_INVALID` read X1;
   - people read X2;
   - linked records read pilot amendment 16;
   - controls read X2;
   - an enumeration outside its list reads X1's `Choose {a noun}.`;
   - an over-long value reads `Use {n} characters or fewer.`;
   - a rating with no inputs reads `Set likelihood and consequence first.`
   The converters' own messages stay Strapi's, byte for byte, for parity.
10. **Counts:** `{c}` counts every listed row, the cells needing attention included, so `All (12)` and `Apply the 11 valid changes` for SC3's twelve cells.
11. **Override.** A rating whose stage derives another rating keeps its new value in view, with `Pasted as`, the `Reason for the override` field and X1's reason line, until a reason of 1 to 500 characters is given. A pasted override-reason column for that stage is used instead of the field.
12. **The cap** counts the served active risks, the unsaved new rows and the paste's new rows. Strapi's `ASSESSMENT_RISK_LIMIT` stays the backstop.
13. **Copy before the module loads** (the very first Ctrl+C, before the prefetch lands) waits for it, then writes through the asynchronous clipboard. A blocked clipboard announces X2's `Your browser blocked the clipboard. Use Ctrl+C or Ctrl+V.`
14. **`Paste` in the cell menu** asks the Permissions API for `clipboard-read`. Without it, the item reads `Paste (press Ctrl+V)` and announces X2's blocked line.
15. **Nothing to paste** announces X2's line and shows it in a toast, because no preview opens.
16. **Read-only mode:** copy works, cut and paste announce `These risks are read-only, so nothing changed.`, and the menu offers `Copy` only.
17. **The cell menu's name** is the cell reference `{risk number} · {column}` (X-4), so no new words. It opens at the pointer, or at the cell's lower corner for a key.
18. **Remove new row** moves from the cell line into the cell menu (18-12's hand-over; §3.7). `Keep mine` and `Take theirs` stay in the cell line too (§3.5: reachable from the menu or the line).
19. **The preview has no corner close button.** `Cancel paste` and Escape close it, so there is one way out that reads what it does.
20. **The e2e fixtures** `SC2 copy and paste` (paste) and both SC3 tests withdraw the deterministic draft's own risks through Phase 16's batch operation (`withdrawDraftRisks`), because the grid's row order is not stable and the draft's risks rate High. This is test code only.

## Deviations from Plan

### Auto-fixed Issues

1. **[Rule 1 - Bug] The preview hid an override's converted value while its reason was missing.**
   - Found during: Task 1's SC2 scratch run.
   - Fix: the row keeps its new value and `Pasted as` in view, with the reason field and its error under it.
   - Files: `paste-preview-dialog.tsx`. Commit: `88cf9198` (before the commit).
2. **[Rule 1 - Bug] A repeated value was searched with its last spelling, not its first.**
   - Found during: Task 2 RED.
   - Fix: the action and the lookup needs keep the first spelling.
   - Files: `risk-table-actions.ts`, `paste-preview-model.ts`. Commit: `b052f151`.
3. **[Rule 3 - Blocking] `risk-table-actions.test.ts` could not load.**
   - The new action's typed reads import the server-only transport.
   - Fix: the test mocks `assessment-service`, `request-service` and `administration-service`, and Task 2 adds the action's own cases.
   - Commits: `88cf9198`, `821f4888`.

### Other deviations

1. **Files outside `files_modified`:**
   - `paste-preview-model.ts` (the preview's pure model, so its rules are tested without the dialog);
   - `risk-table-clipboard-ui.tsx` (the on-demand clipboard and cell menu, which keeps the grid's first load within budget);
   - `e2e/helpers/risk-table-fixtures.ts` (its `fields` and `withdrawDraftRisks` options);
   - `risk-table-actions.test.ts` (deviation 3).
2. **`risk-table-domain.ts` is unchanged.** The cut and paste undo labels live in the on-demand module, because an export added to the domain module would ship in the grid's first load.
3. **Test corrections before their commits:**
   - The RED draft asserted no `animate-` class on the pending-names skeleton. The shared `Skeleton` uses Tailwind's core `animate-pulse`, and the rule is that the 300ms delay is a timer, so I removed the assertion before the RED commit.
   - The SC2 and SC3 drafts assumed a fixture of only their own risks and typed before the on-demand editor took focus. I fixed both in scratch runs before the commits.
4. **The RED failed on one case.** Task 1's tracer already satisfied the rest, as the plan's "the cases Task 1 did not already satisfy fail" allows.
5. **The plan's helper `pasteExcelRange(page, { text, html })`** takes an optional target locator too. `readCopiedFlavours` reads HTML with `unsanitized: ['text/html']`, so the test sees what desktop Excel receives. `grantClipboard` grants both permissions.

## TDD Gate Compliance

Task 2's RED (`821f4888`, `test(...)`) precedes its GREEN (`b052f151`, `fix(...)`, the plan's subject). Task 1 is the tracer (`feat`), and Task 3 is test-only by design.

## Deferred Issues

None.

## Known Stubs

None. `Open {risk number}` (18-15) and the column menu and shortcuts dialog (18-14) are later plans' items, not this plan's.

## Threat Flags

None beyond the plan's register. `resolvePasteValuesAction` is the plan's T-18-39 lookup:
- it is read-only, under the analyst's existing grants;
- its input is zod-bounded (four kinds, 1 to 200 values of 1 to 255 characters);
- it reads at most one bounded page per value.

Strapi re-validates every pasted cell on save.

## Self-Check: PASSED
