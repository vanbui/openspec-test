---
phase: 18-risk-table-and-spreadsheet-interoperability
plan: 12
subsystem: web (the risk table's editors, the X-57 matrix picker and the served-scale derivation, rows and the bar's bulk acts, the session-kept change set and the leave warning) and, under execution ruling E-9, one Strapi fix to 18-09's export body
tags: [risk-table, cell-editors, matrix-picker, risk-scale, parity, bulk-actions, withdraw, reinstate, ai-confirm, session-storage, leave-guard, export, tdd]
status: complete
requires: ["18-02", "18-03", "18-05", "18-06", "18-09", "18-10", "18-11"]
provides:
  - "cell-editors/basic-cell-editors.tsx: TextCellEditor, LongTextCellEditor, PickListCellEditor, DateCellEditor; cell-editors/picker-cell-editors.tsx: PersonCellEditor (X-40), RecordCellEditor (X-2), ControlCellEditor"
  - "matrix-picker.tsx: MatrixPicker (X-57), loaded through next/dynamic"
  - "risk-scale-domain.ts: deriveFromServedScale, ratingReading, resolveRatingEdit, firstScaleCell (with the parity test over the shared fixture)"
  - "risk-table-domain.ts: parseTypedDate, addNewRow, duplicateRow, removeNewRow, isNewRow, selectionCells, selectedRowIds, rowsWithUnsavedChanges, unsavedSelectionLine, aiProposedCells, riskTableLeaveCopy; a new row's typed cells save as its create"
  - "risk-table-session.tsx: persistChangeSet, restoreChangeSet, RiskTableSession (on demand)"
  - "risk-table-bulk.tsx: BulkCurationPopover, runCuration, confirmAiValues (on demand); risk-table-bulk-copy.ts: curationToast, curationUndoneToast, curationRefusalMessage, confirmAiToast"
  - "unsaved-changes-bar.tsx: the selection group (BarSelection); WithdrawRiskForm's count prop (amendment 18's plural words)"
  - "SessionDraftKind risk-table-changes; the toolbar's Add row; fixture riskTableUatC and one risk_changes call; specs SC1 keyboard batch and rows and persistence"
  - "18-09 fix: parseRiskTableExportBody refuses a oneOf value outside 1 to 200 characters (E-9)"
  - "risk-table-columns.ts: the computed, read-only columns decision, contestPoints, responsesAwaitingDecision, aiValuesToConfirm and notOnScale (in the chooser, hidden by default), each with present (and Decision with tags) for 18-14's riskTableRowFromRisk and 18-17's filter={key}:present: figures; RiskTableFacts; assessment-record.ts: contestCountsByRisk, undecidedResponsesByRisk"
affects: ["18-13 (paste, the cell menu: Remove new row and Confirm AI value move there)", "18-14", "18-15 (the sheet's controls group, the figure link of Mitigation controls)", "18-17 (the Overview's local navigation, figures and readiness links through firstScaleCell; the figures open the computed columns' sets under filter={key}:present:)", "18-14 (riskTableRowFromRisk reads the computed columns' present and tags)", "18-18 (the Show filter, which makes Reinstate reachable in the grid)", "18-19 (the gate)"]
tech-stack:
  added: []
  patterns:
    - "Everything a first load does not need loads on demand: every editor, the matrix picker, the bar's reason popover with its acts, and the session restore (E-9); the grid prefetches the editors on its first focus"
    - "A new row lives in the change set (newRows) and its typed cells in edits under its key; the request builds them into its create, and the grid shows them as rows marked New"
    - "Phase 16's withdraw form serves the table for one or several risks: one keeps Phase 16's single-risk copy unchanged, several read amendment 18's plural words, and the act is offered once a reason is typed"
key-files:
  created:
    - apps/csrm/src/features/risk-table/cell-editors/basic-cell-editors.tsx
    - apps/csrm/src/features/risk-table/cell-editors/picker-cell-editors.tsx
    - apps/csrm/src/features/risk-table/cell-editors.test.tsx
    - apps/csrm/src/features/risk-table/matrix-picker.tsx
    - apps/csrm/src/features/risk-table/risk-scale-domain.ts
    - apps/csrm/src/features/risk-table/risk-scale-parity.test.ts
    - apps/csrm/src/features/risk-table/risk-table-bulk.tsx
    - apps/csrm/src/features/risk-table/risk-table-bulk-copy.ts
    - apps/csrm/src/features/risk-table/risk-table-session.tsx
    - apps/csrm/src/features/risk-table/risk-table-columns.test.ts
  modified:
    - apps/csrm/src/features/risk-table/risk-table.tsx
    - apps/csrm/src/features/risk-table/risk-table-columns.ts
    - apps/csrm/src/features/risk-table/risk-table-domain.ts
    - apps/csrm/src/features/risk-table/risk-table-domain.test.ts
    - apps/csrm/src/features/risk-table/risk-grid-cell.tsx
    - apps/csrm/src/features/risk-table/unsaved-changes-bar.tsx
    - apps/csrm/src/features/risk-table/analyst-risk-table.tsx
    - apps/csrm/src/features/risk-table/assessment-record.ts
    - apps/csrm/src/features/risk-table/risk-table-keyboard.test.tsx
    - apps/csrm/src/features/risk-table/risk-table-saving.test.tsx
    - apps/csrm/src/features/risk-curation/withdraw-risk-form.tsx
    - apps/csrm/src/features/risk-curation/withdraw-risk-form.test.tsx
    - apps/csrm/src/lib/session-drafts/session-drafts.ts
    - "apps/csrm/app/(app)/app/review/assessments/[documentId]/(record)/risks/page.tsx"
    - apps/csrm/src/lib/performance/approved-copy/18-UI-SPEC.md
    - apps/csrm/src/lib/performance/approved-copy/README.md
    - apps/csrm/e2e/risk-table.spec.ts
    - apps/csrm/e2e/helpers/risk-table-fixtures.ts
    - apps/backend/src/csrm/risk-table/risk-table-export.ts
    - apps/backend/tests/risk-table-export.unit.test.ts
decisions:
  - "18-12: several selected risks are withdrawn or reinstated with Phase 16's form in amendment 18's plural words; its act is offered once a reason is typed, so no single-risk empty-reason sentence shows for several"
  - "18-12: a refusal of several risks reads family R where its sentence names no single risk (403, a reason too long) and 16-UI-SPEC :798's fallback otherwise; Confirm AI values' refusal reads riskDecisionRefusal for one risk and the fallback for several; its toast offers Undo (§13) with Phase 12's undo line"
  - "18-12: withdrawing is optimistic: the rows leave the grid at once and come back, with the popover and the typed reason, on a refusal; a refusal that moved the risks is a danger toast and a fresh read"
  - "18-12: the change set is kept under the person's draft owner key and the assessment; the restore keeps edits, new rows and controls only, drops rows no longer served (announced once), and applies only when nothing was typed before it loaded"
  - "18-12: Remove new row sits in the cell line while the active cell is on a new row, until the cell menu (18-13, 18-14); a new row counts as one change; Duplicate copies the columns' fields and both override reasons"
  - "18-12: E-9's 18-09 fix also refuses an empty oneOf value (the contract's minLength 1), as 18-10's saved-view write does"
  - "18-12 (computed columns): the five carry the export vocabulary's keys and headers, aiValuesToConfirm headed AI proposed (amendment 17); each says present for 18-17's filter={key}:present:, Decision tags its state; Not on the scale names only off-scale values; a column whose facts were not read is not offered"
metrics:
  duration: 76min (2026-11-21T04:19:58Z to 04:50Z, Tasks 1 to 3; the pilot's E-9; 05:07:47Z to 05:31Z, Task 4, the 18-09 fix and this SUMMARY), then 22min for the computed columns (05:34Z to 05:56Z, the worker's send-back)
  completed: 2026-11-21
actuals:
  tokens: 69940
  tasks: 4
  commits: 16
---

# Phase 18 Plan 12: Every cell's editor, ratings on the matrix, rows and bulk acts, and no lost input Summary

**A Security Analyst edits every field of a risk in the grid with the editor its field needs (pick lists, the X-40 person picker, the X-2 record and control pickers, a three-format date input, a growing long-text editor and the X-57 5 × 5 matrix on the served scale, with a parity-tested web derivation); sets ten risks' treatment owner, date and status by keyboard in 40 key presses and one save (SC1); adds, duplicates and removes rows; withdraws and reinstates selected risks with one reason and Undo through Phase 16's batch operation and confirms their AI-proposed values through Phase 12's; and loses nothing typed, because the change set is kept for the tab, restored on mount and guarded by `Leave this assessment?`. Under E-9, 18-09's export body now refuses a `oneOf` value over 200 characters with the same 400 as every other invalid body. The column chooser offers the computed `Decision`, `Contest points`, `Responses awaiting a decision`, `AI proposed` and `Not on the scale` columns, hidden by default, each saying which rows it holds so 18-17's figures open exact sets.**

## Commits (branch `csrm`)

| SHA | Gate | Subject |
| --- | --- | --- |
| `74765e42` | GREEN (tracer, Task 1) | feat(18-12): set treatment owner, date and status on ten risks by keyboard in one save |
| `e09e4e4c` | RED (Task 2) | test(18-12): pin the matrix picker and the served-scale derivation |
| `20dc3278` | RED, test correction (Task 2) | test(18-12): name the consequence column by its header and wait for the typed editor |
| `f3bb7c84` | GREEN (Task 2) | feat(18-12): set ratings on the 5 × 5 matrix with an override and its reason |
| `c702ecd8` | RED (Task 3) | test(18-12): pin the record, control and long-text editors |
| `a0372356` | RED, test correction (Task 3) | test(18-12): read the treatment plan's column by its label before release |
| `e295a4f6` | GREEN (Task 3) | feat(18-12): edit records, controls and long text in the grid |
| `cc1c1c2e` | (the pilot) | docs(18): execution ruling E-9 and UI-SPEC pilot amendment 18, the bulk withdraw and reinstate copy |
| `10a527e0` | RED (Task 4) | test(18-12): pin rows, bulk actions and kept changes |
| `d1f4246a` | RED, test correction (Task 4) | test(18-12): read the several-risk form's description by its accessible description |
| `963ea11d` | RED, test correction (Task 4) | test(18-12): come back from the Overview by the browser's Back |
| `879f974b` | RED, test repair (Task 4) | test(18-12): remove the spec head that the Back correction duplicated |
| `4039c19f` | GREEN (Task 4) | feat(18-12): add, duplicate and withdraw rows, and keep unsaved changes |
| `1f694049` | RED (E-9, 18-09) | test(18-09): refuse a oneOf export filter value outside the contract's 1 to 200 characters |
| `a625923d` | GREEN (E-9, 18-09) | fix(18-09): refuse a oneOf export filter value outside the contract's 1 to 200 characters |
| `3f2c5076`, `72b8c023` | (SUMMARY, STATE) | the plan's first close, which left the computed columns a Known Stub |
| `d7aada1b` | RED (the computed columns, sent back by the worker) | test(18-12): pin the computed columns: Decision, Contest points, Responses awaiting a decision, AI proposed and Not on the scale |
| `ecc418d3` | GREEN (the computed columns) | feat(18-12): offer the computed columns Decision, Contest points, Responses awaiting a decision, AI proposed and Not on the scale |

## What was built

- **Task 1 (tracer): SC1 end to end.**
  - `PickListCellEditor` (`Command` in a `Popover`), `DateCellEditor` (`30/11/2026`, `30/1/2026` and `2026-11-30` through `parseTypedDate`, the calendar on `Alt+ArrowDown`, X-3 display) and `PersonCellEditor` (17-15's `OwnerCombobox` over 17-04's hardened search, two characters, each search logged), dispatched by column kind; every editor loads through `next/dynamic` with the 300 ms skeleton by its own timer, prefetched on the grid's first focus.
  - `createRiskTableAssessment` adds its risks in one `risk_changes` call, and `riskTableUatC` builds ten UAT-C-like risks (D-29).
  - `SC1 keyboard batch`: owner, date and status filled down ten rows with Ctrl+Enter, then Ctrl+S.
- **Task 2: the matrix and the scale.**
  - `risk-scale-domain.ts` (zod-free): `deriveFromServedScale`, `ratingReading` (derived, overridden, missing an input, off the scale with `Use {rating}`, released), `resolveRatingEdit` mirroring 18-02's `resolveRatingWrite`, and `firstScaleCell` for 18-17's readiness link. `risk-scale-parity.test.ts` reads `apps/backend/tests/fixtures/risk-table-parity.json` and matches all 50 derivation cases.
  - `MatrixPicker` (X-57): the 5 × 5 radio group from the served scale, two-dimensional arrows, the focused levels' descriptions, `Derived rating`, `Override the rating` with the required reason, `Apply rating` as one undo step; typed levels, scores and ratings convert on commit, a departing rating opens the picker with the override shown. Nothing reaches `risk-editor.tsx`.
- **Task 3: the record, control and long-text editors.** `RecordCellEditor` (X-2, for Risk Type, system and asset), `ControlCellEditor` (adds a planned control as `{riskId | newRowKey, controlId, fields: { controlStatus: 'Planned' }}`, never removes one), `LongTextCellEditor` (grows to ten lines, then scrolls; `Shift+Enter` breaks lines); `Needed to submit` before release.
- **Task 4: rows, bulk acts and no lost input.**
  - **Rows (§3.7).** The toolbar's `Add row` (`Plus`) adds an empty row marked `New`, active on its statement. `Duplicate` copies one row's fields, never its number, controls or AI provenance. `Remove new row` discards an unsaved new row. A new row's typed cells save as its create in the same batch; nothing deletes a risk.
  - **The selection group (§3.2)** in the bar while rows are selected: `{k} selected`, `Withdraw {k} {risk|risks}` (`Archive`), `Reinstate {k} {risk|risks}` (`ArchiveRestore`), `Confirm AI values ({a})` (`Check`), `Duplicate` (`CopyPlus`, one row) and `Clear selection`. With an unsaved change on a selected row, Withdraw is replaced by `Save or discard the changes to {risk numbers} first.`.
  - **Withdraw and reinstate** take X-27's reason in a popover anchored to the bar (Phase 16's `WithdrawRiskForm`, in amendment 18's plural words for two or more), apply at once through 16-11's actions with no confirmation, and toast with Undo in amendment 18's words, including the partial and all-already forms.
  - **Confirm AI values** sends one Phase 12 decision per risk in one request, then `{a} AI {value|values} confirmed.` with Undo. It is offered only when the page's proposals read was served (so never under OWN_REQUEST, G-1) and counts only `proposed` cells with no unsaved edit.
  - **Kept changes (§1.1, §3.1).** `SessionDraftKind` gains `risk-table-changes`; the change set is written on every change under the person's draft owner key and the assessment, restored on mount with entries for rows no longer served dropped and announced once (amendment 18), and every storage access sits in `try`. While it holds changes, leaving the record asks in 10 §6.3's dialog (`Leave this assessment?`, `You have {n} unsaved {change|changes} to risks. If you leave now, they’ll be lost.`, `Leave assessment`, `Keep editing`); the record's local navigation does not ask.
  - **On demand (E-9).** The popover and its acts (`risk-table-bulk.tsx`, `risk-table-bulk-copy.ts`) and the restore (`risk-table-session.tsx`) load through `next/dynamic` and `import()`.
  - **The Risks route** reads the proposals (for `mayConfirm` and each risk's open AI changes, a failed read offering no Confirm and counting none) and the session's draft owner key, on the server.
- **The computed columns (the plan's "Columns" decision, built after the first close on the worker's send-back).** `risk-table-columns.ts` offers, after every field and in the export vocabulary's order, five read-only `computed` columns that the chooser lists and the default view hides (none is in `DEFAULT_COLUMN_KEYS`), with no due marker (G-16):
  - `decision`, `Decision`: 17.1 §1's state (`Awaiting risk owner`, `Awaiting executive approver`, `Decided`), or X-47's `Will be decided again` when the served outlook says the decision will not stand; it tags the row with its `acceptanceState`, as the export does, so 18-17's `?risks=awaiting` forwards to `decision:oneOf:awaiting-owner|awaiting-executive`;
  - `contestPoints`, `Contest points`: 17.2 §2's marker counts (`2 open · 1 answered`, `contestMarkerText`) from `contestPoints.byRisk`, matched by `riskId`, present while any point is open or answered (the export's count);
  - `responsesAwaitingDecision`, `Responses awaiting a decision`: the risk's undecided items of submitted responses (17's facts), counted on the server by `undecidedResponsesByRisk` as Strapi's `loadUndecidedResponseCountsByRisk` does (no comment, no decided or lapsed item), from `listResponseRounds` once a round has opened;
  - `aiValuesToConfirm`, `AI proposed` (amendment 17's column label): `aiProvenance.outstanding`, analysts only;
  - `notOnScale`, `Not on the scale`: the headers of the row's stored likelihoods, consequences and ratings that are off the served scale, as an English list (`Inherent likelihood and Residual rating`).

  Each column carries `present(row)` (and `Decision` `tags(row)`), the facts 18-02's `present` and `oneOf` filters read, so 18-14's `riskTableRowFromRisk` builds the cells and 18-17's `filter=aiValuesToConfirm:present:`, `filter=notOnScale:present:` and `filter=contestPoints:present:` open exact sets. The Risks route passes the facts (`RiskTableFacts`) through `AnalystRiskTable`, which builds the columns with the scale in use. The saved-view and export contract already name all five keys (18-01, 18-08 to 18-10), so nothing in the contract, catalogue or vocabulary changed.
- **E-9's 18-09 fix.** `parseRiskTableExportBody` refuses a `oneOf` value outside 1 to 200 characters with `ExportQueryError` (400). No contract, specification, catalogue, content type or route changed.

## Verifies

Each `<automated>` was extracted byte for byte (`$S/18-12-make-verifies-e5.js`) into `$S/18-12-T<k>-verify.plan.sh`, copied to `-verify.sh`, and run on the committed tree; Tasks 1 and 4 detached. Task 4's was extracted again before its run and is byte-identical to the first extraction.

| Run | Exit | Counts | Duration |
| --- | --- | --- | --- |
| Task 1 verify | 0 | typecheck and style check clean; the fixture calls `risk_changes`; Playwright `SC1` 1 passed, 0 failed; clean tree | Playwright 44.7 s |
| Task 1 tracer gate rerun (auto mode off, as 18-02 to 18-11 did) | 0 | the same: 1 passed | 44.7 s |
| Task 2 verify | 0 | Vitest 89 passed, 0 failed (2 files); no scale label in `risk-scale-domain.ts` or `matrix-picker.tsx`; the parity test reads the backend fixture; `risk-editor.tsx` does not name the picker; clean tree | about 4 s |
| Task 3 verify | 0 | Vitest 25 passed, 0 failed (`cell-editors`, `risk-table-keyboard`); clean tree | about 5 s |
| Task 4 verify again on the final tree (`$S/18-12-cols-T4.log`, detached, on `ecc418d3`; re-extracted, byte-identical, sha256 `ddb3c60be5d449b5`) | 0 | typecheck, style check (0 violations) and lint clean; web 300 files, 8,938 passed, 0 failed, 0 skipped; no risk delete named; `risk-table.spec.ts` desktop 10 passed, 0 failed; `performance.spec.ts` desktop 15 passed, 0 failed; every `ROUTE_BYTES` within its limit; clean tree | web 37.4 s, spec 1.2 min, performance 1.5 min |
| Task 4 verify (`$S/18-12-T4.log`, on `4039c19f`) | 0 | typecheck, style check (0 violations) and lint clean; web 299 files, 8,929 passed, 0 failed; no risk delete named; `risk-table.spec.ts` desktop 10 passed, 0 failed; `performance.spec.ts` desktop 15 passed, 0 failed; every `ROUTE_BYTES` within its limit; clean tree | web 37.4 s, spec 1.2 min, performance 1.5 min |

**SC1's measured key count: 40** (`SC1_KEY_PRESSES 40`; the bound is 80, a chord counting once), exactly one `next-action` request during the save, the toast `Saved 30 changes to 10 risks.`, and the values held after a reload.

**Ruling E-5's substitution: none needed.** No verify of this plan reads the base or carries form 5's `segments` text (`segments check absent (no substitution)` for all four). Each copy is byte-identical to its plan extraction: T1 sha256 `ec9d53b0be021c10`, T2 `a54740aebcd7c7e2`, T3 `7205cd6b9263a9ac`, T4 `ddb3c60be5d449b5`. The split diffs `$S/18-12-T{1,2,3,4}-ruling-E5.diff` and the final tree's `$S/18-12-cols-T4-ruling-E5.diff` (split on ` && `) are empty, verbatim:

```diff
```

## Suite runs

| Run | Passed | Failed | Skipped | Duration | Note |
| --- | --- | --- | --- | --- | --- |
| E-1 measurement before Task 1 (`559b18fb`) | 15 | 0 | 0 | 1.5 min | `performance.spec.ts`, desktop |
| E-1 before Task 2 (`74765e42`) | 15 | 0 | 0 | 1.4 min | |
| E-1 before Task 3 (`c702ecd8`, the bundle of `f3bb7c84`) | 15 | 0 | 0 | 1.5 min | |
| E-1 on Tasks 1 to 3's final tree (`e295a4f6`) | 15 | 0 | 0 | 1.5 min | also Task 4's "before": `cc1c1c2e` changes no app file |
| Task 1 pre-commit: `risk-table`, `performance` and guards | 93 and 505 | 0 | 0 | about 21 s | |
| Task 2 RED | 0 | 2 files | 0 | 0.5 s | the modules missing, as planned |
| Task 2 GREEN pre-commit, first run, then `risk-table` with guards and `components/csrm` | 86, then 89 and 1,087 | 3, then 0 | 0 | about 25 s | test lookups, fixed in `20dc3278` |
| Task 3 RED | 21 | 4 | 0 | about 6 s | 4 failed as planned; 3 new cases already passed |
| Task 3 GREEN pre-commit: `risk-table`, guards, `components/csrm` | 1,094 | 0 | 0 | about 25 s | |
| Web, full, on `e295a4f6` | 8,899 | 0 | 0 | 37.7 s | 299 files |
| Task 4 RED (`risk-table-domain.test.ts`, `withdraw-risk-form.test.tsx`) | 26 | 3, and the domain file | 0 | about 6 s | as planned: the session, bulk-copy modules and plural form missing |
| Task 4 GREEN pre-commit: `risk-table`, `risk-curation`, `lib/performance`, `lib/session-drafts` | 982 | 1 | 0 | 8.0 s | a test anchoring its pattern to the whole form, fixed in `d1f4246a` |
| E-1 scratch measurement with Task 4's GREEN in the tree, runs 1 and 2 | — | — | — | — | not scored: Next's build type check refused `963ea11d`'s unparseable spec before any test ran (deviation 3) |
| E-1 scratch measurement with Task 4's GREEN in the tree, run 3 (`$S/18-12-E1-T4-measure.log`, on `879f974b` plus the GREEN) | 15 | 0 | 0 | 1.5 min | |
| E-9 RED: `risk-table-export.unit.test.ts` | 7 | 1 | 0 | 0.2 s | as planned |
| Computed columns RED: `risk-table-columns.test.ts` | 1 | 8 | 0 | about 1 s | as planned: the columns and the facts helpers missing; the G-16 case passes vacuously with no computed column |
| Computed columns GREEN pre-commit: `risk-table`, `lib/performance` (the copy guard), `risk-curation`, `contest-points`, `lib/session-drafts` | 1,167 | 0 | 0 | 8.2 s | 35 files; typecheck, style check and lint clean |
| E-1 scratch measurement with the computed columns' GREEN in the tree (`$S/18-12-cols-E1-measure.log`, on `d7aada1b` plus the GREEN) | 15 | 0 | 0 | 1.5 min | `performance.spec.ts`, desktop |
| E-9: form 6's 18-09 list plus the unit file (`$S/18-12-e9-targeted.log`, on `a625923d`, `grading:build` first) | 339 | 0 | 0 | 123.4 s | `risk-table-export.unit`, `risk-import`, `risk-table-export`, `served-operations`, `authorization-matrix`, `contract-catalogue` integration, `lms-transport-identity` and `lms-transport-contract` units |

No full Strapi suite ran (ruling 5): the E-9 fix's change set is one parser function and its unit test, so form 6's 18-09 list with the unit file covers it.

## Route bytes

E-1 and E-6's rule bound every GREEN: each was measured before (on the tree before it) and Task 4's again in a scratch build with its GREEN in the working tree, before its commit (E-9).

| Route | Limit | Before T1 | Before T2 | Before T3 | Tasks 1 to 3 final, Task 4 before (`e295a4f6`) | Task 4 scratch | Task 4 verify (`4039c19f`) | Computed columns scratch | Final (`ecc418d3`) | Left |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/app/requests/{documentId}` | 300,000 | 282,659 | 282,670 | 282,684 | 282,682 | 282,849 | 282,839 | 282,844 | 282,841 | 17,159 |
| `/app/risks` | 300,000 | 294,972 | 295,007 | 295,101 | 295,100 | 295,268 | 295,268 | 295,266 | 295,264 | 4,736 |
| The Risks route (`/app/review/assessments/{documentId}/risks`) | 300,000 | 289,294 | 290,419 | 293,214 | 293,930 | 297,299 | 297,300 | 298,639 | 298,636 | 1,364 |
| `/app` (Requestor) | 300,000 | 233,904 | 233,917 | 233,926 | 233,925 | 234,093 | 234,093 | 234,091 | 234,089 | 65,911 |
| The editor | 455,000 | 402,480 | 402,486 | 402,584 | 402,864 | 402,279 | 402,277 | 402,268 | 402,257 | 52,743 |
| `/app/assessments/{documentId}` | 300,000 | 280,994 | 280,998 | 281,094 | 281,098 | 281,229 | 281,226 | 281,223 | 281,220 | 18,780 |
| `/app/assessments/{documentId}/history` | 300,000 | 240,985 | 240,998 | 241,008 | 241,005 | 241,175 | 241,176 | 241,172 | 241,173 | 58,827 |
| `/app/risks/{documentId}` | 295,000 | 270,842 | 270,861 | 270,910 | 270,992 | 271,157 | 271,160 | 271,157 | 271,155 | 23,845 |

- **The Risks route** grew by 8,006 bytes: Task 1 +1,125 (the editor loaders, the date and person conversions, the people search's reference), Task 2 +2,795 (the static rating rules and their readings), Task 3 +716 (the control helpers and three search references), and Task 4 +3,370 (the selection group and its icons, rows, the leave guard's words and the loaders). The editors, the matrix picker, the popover with its acts and the restore all load on demand.
- **Every other route** moved by about 168 bytes in Task 4: two new on-demand chunks in the shared runtime's chunk map. The editor fell by 585 bytes (chunking).
- **The computed columns** added 1,336 bytes to the Risks route (297,300 to 298,636): the five columns' display and `present` functions, the decision labels and `contestMarkerText`. Their facts are counted on the server, so the grid's first load carries only the figures. Every other route moved by 20 bytes or fewer (chunking).
- **For the pilot:** the Risks route has 1,364 bytes left for 18-13 to 18-19, and `/app/risks` 4,736. Whatever 18-13 onward adds to the grid's first load must load on demand.

## The contract, the inventory and the guard

- No specification key, catalogue entry, served-operations row, lms or matrix pin, or contract delta changed. The Strapi change is one function's check and its unit test. No `.d.ts` under `apps/backend/types/generated/` changed, and no path containing `keycloak`.
- **The interface copy guard (amendment 7):** the new modules sit under `src/features/risk-table/` and the plural form in `src/features/risk-curation/withdraw-risk-form.tsx`, both of which the guard already reads. Its checked-in `approved-copy/18-UI-SPEC.md` is refreshed verbatim from the phase record (`cmp` identical; it now holds amendment 18), and its README names the refresh.

## Rulings carried

- **E-1 and E-6:** measured before every GREEN, and Task 4's in a scratch build first. See "Route bytes".
- **E-5:** no verify carries the check, the final tree's Task 4 rerun included (`segments check absent (no substitution)`). See "Verifies".
- **E-9:** Task 4's copy is amendment 18's, byte for byte, with one selected risk reading Phase 16's single-risk copy unchanged; the popover and the restore load on demand; the export bound is fixed test-first as its own RED and GREEN, with form 6's targeted list.
- **Copy sources:** every user-facing string is from 18-UI-SPEC (§1.1, §2, §3.2, §3.7, §4, orchestrator amendment 3, pilot amendments 7, 16 and 18) or an earlier approved contract: Phase 16 §6.1 and §6.2's form, toasts, `Restored from earlier in this session.` and family R; Phase 12's `Confirmation undone.`, `Confirmations undone.` and `Couldn’t undo`; 16-UI-SPEC :798's fallback; Phase 10 and 14's leave dialog's pending label `Leaving page…`; and the 10 §13.1 record-picker template.

## Decisions (executor decisions, pending the pilot's confirmation)

Tasks 1 to 3's decisions 1 to 13 were confirmed by E-9. Task 4's and the fix's:

14. **The plural form's empty reason.** For two or more risks the submit is disabled until a reason is typed, as ConfirmDialog's reasoned acts are, so the single-risk sentence `Give a reason for withdrawing this risk.` never shows for several. A reason over 500 characters keeps the shared, plural-neutral sentence.
15. **Refusals of several risks.** Family R's sentence where it names no single risk (the 403, a reason too long); otherwise 16-UI-SPEC :798's fallback, a network failure included. For one risk, family R and R1's retry line unchanged. A refusal that leaves nothing to reopen on (404, `RISK_WITHDRAWN`, `RISK_NOT_WITHDRAWN`) is a danger toast and a fresh read, as 16 §6.1 does.
16. **Confirm AI values.** Its refusal reads `riskDecisionRefusal` with the risk's number when one risk is decided, else the fallback. Its toast offers Undo (§13's Undo row lists AI confirmation), restoring through the same operation with Phase 12's undo line. It counts only `proposed` cells with no unsaved edit, and is offered only when the proposals read was served and editable.
17. **Optimistic withdrawal.** The rows leave the grid at once and the active cell moves to the row that takes the first one's place; a refusal brings them back and reopens the popover with the typed reason and the line.
18. **Where a reason for several risks is kept.** Under the assessment's id in Phase 16's `risk-withdraw-reason` and `risk-reinstate-reason` kinds; one risk keeps Phase 16's per-risk key.
19. **The popover only.** No bottom sheet below 768px: there the grid shows cards and nothing can be selected (§11).
20. **`Remove new row`** is an outline pill in the cell line while the active cell is on an unsaved new row, until the cell menu arrives (18-13, 18-14).
21. **Undo step names:** `the new row`, `the duplicate of {risk number}`, `the removal of the new row`, inside UI-SPEC :298's naming rule.
22. **Counting:** a new row is one change in `{n} unsaved changes`, however many of its cells are typed, as the save toast counts a created risk.
23. **Duplicate** copies the columns' text fields and both override reasons; never the number, controls, AI provenance or decision fields.
24. **`{risk numbers}`** joins with `Intl.ListFormat` (`RSK-0001, RSK-0002 and RSK-0003`).
25. **The restore** keeps edits, new rows and controls only (marks and rebased bases are read again at the next save), and applies only when nothing was typed before it loaded.
26. **The bar** opens for the selection group as well as for changes; the changes group and the review line show only while changes exist.
27. **The leave dialog's pending label** reuses the approved `Leaving page…`.
28. **E-9's fix** also refuses an empty `oneOf` value (the contract's `minLength` 1), matching 18-10's saved-view write.

The computed columns' decisions (built on the worker's send-back), each pending the pilot's confirmation:

29. **`aiValuesToConfirm` is headed `AI proposed`**, amendment 17's approved column label (X-11's marker name), which the export already uses, so the grid's header, its filter chip and the export's About sheet read alike. `AI values to confirm` stays the Overview figure's label (§1.2).
30. **Keys and headers are the export vocabulary's** (`export-vocabulary.json`'s `assessment-risks` view), pinned by the test reading that file by relative path, so a saved view's columns export unchanged.
31. **What each column counts follows the export's sources:** `Contest points` is present while a point is open or answered (open plus answered, as the export counts), and reads the marker's `{o} open · {a} answered`; `Responses awaiting a decision` counts as `loadUndecidedResponseCountsByRisk` does; `AI proposed` is `aiProvenance.outstanding`. A zero is an empty cell (`Not set`, §2.4's empty state), as the export writes an empty cell, so `isEmpty` agrees in both.
32. **`Not on the scale` names only stored values off the served scale** (D-21), as the plan says. A rating overridden without a reason is on the scale; the readiness row's cell (`firstScaleCell`) names it, and the save refuses it. **For the pilot:** 18-09's export writes `notOnScale` from `ratingsFollowScale(risk).follows`, which is also false for a rating overridden without a reason, so an exported `notOnScale:present:` view can hold rows the grid's does not. Aligning one to the other is a one-line change in either, outside this plan; I changed neither.
33. **A column whose facts were not read is not offered:** `Responses awaiting a decision` when the rounds read fails (before any round opens it reads none, without a read), `Contest points` without the contest counts, and `Not on the scale` without the scale. A saved view naming one drops it silently (§5.2), rather than read as none.
34. **`Decision` prefers X-47's `Will be decided again`** over the stored state when the served outlook says the decision will not stand (`decisionOutlookLine`'s rule), and tags the row only with `acceptanceState`, as the export does. It stays hidden by default; §7.1's "while a round is open the `Decision` column is in the default columns" belongs with the round banners (18-14's views and 18-18).
35. **The decision labels are written in `risk-table-columns.ts`**, three of status-badge's `decisionState` labels, because importing `status-badge.tsx` would bring its whole icon map into the grid's first load.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] A RED correction committed an unparseable spec**
- **Found during:** Task 4, the E-1 scratch measurement.
- **Issue:** `963ea11d`'s scripted edit used `String.replace` with a replacement holding `` $` ``, which inserts the text before the match, so the spec's first 515 lines were written again inside the kept-changes case. The web typecheck does not read `e2e/`, so it passed; Next's build type check (`tsconfig.e2e.json`) refused it, and the first two scratch measurements stopped before any test ran.
- **Fix:** `879f974b` rebuilds the spec from `d1f4246a` with only the Back correction, applied by split and join; `tsc -p tsconfig.e2e.json` is clean. Both unscored logs are kept as `$S/18-12-E1-T4-measure.run{1,2}-spec-syntax.log`.
- **Files modified:** `apps/csrm/e2e/risk-table.spec.ts`.

### Other deviations

0. **The computed columns were built after the plan's first close** (the worker's send-back), as their own RED `d7aada1b` and GREEN `ecc418d3`. Files outside `files_modified`: the new `risk-table-columns.test.ts`, `assessment-record.ts` (the server-side facts), `analyst-risk-table.tsx` and the Risks route's `page.tsx` (the facts and the rounds read). The plan's Task 2 and Task 3 verifies don't read these files; Task 4's was run again on the final tree.

1. **Tasks 1 to 3 (accepted by E-9):** two tests outside `files_modified` in Task 1; the Risks route's `page.tsx` and `analyst-risk-table.tsx`; two RED test corrections; Task 3's three already-passing cases; SC1's seeded `Jane Doe`; the fixture's one `risk_changes` call; `firstScaleCell`'s real field key `highestResidualConsequence`; E-1's timing with the RED files moved aside.
2. **Task 4's files outside `files_modified`:** `withdraw-risk-form.tsx` and its test (the plural form), the Risks route's `page.tsx` (the proposals read and the owner key), the three new on-demand modules, and the guard's approved copy and README.
3. **Task 4's three RED test corrections,** each committed before the GREEN with the assertions unchanged: `d1f4246a` (the description read as the form's description), `963ea11d` (the Overview has no local navigation until 18-17, so the way back is Back) and `879f974b` (the repair above).
4. **The acceptance line "the session storage access sits inside `try` in `risk-table-domain.ts`":** the access sits inside `try` in `risk-table-session.tsx`, because E-9 asks that the restore load on demand, and the domain module ships in the route's first load.
5. **E-1's "before" for Task 4** is the measurement on `e295a4f6`: the commits after it (`cc1c1c2e` and Task 4's REDs) change no shipped module.

## Deferred Issues

None.

## Known Stubs

- **The computed columns are built** (`d7aada1b`, `ecc418d3`; see "What was built"); they are no longer a stub. Filtering by them in the grid arrives with 18-14's view module, which reads their `present` and `tags`. Their in-cell markers (X-48's contest marker as a link to the point) are §2.4's marker work, not these columns.
- **X-11's `AI proposed` cell marker** (§2.4 "Markers in cells") is not drawn in the grid yet, so after `Confirm AI values` the marker has nothing to turn to `Confirmed`; the read refreshes and the count falls.
- **`Reinstate {k}`** is offered only for withdrawn rows the grid lists, which happens with 18-18's `Show` filter (§7.3); until then the toast's Undo brings withdrawn rows back.
- **The Overview** does not read the kept change set (18-17), so leaving from the Overview while it is kept does not ask; coming back to Risks restores it.

## Threat Flags

None. The Risks route's new proposals read is the Overview's existing read (`GET /v1/risk_assessments/{assessmentId}/ai_proposals`), authorised by Strapi; the kept change set is per tab and per person (T-18-36), and Strapi re-validates every restored entry on save.

## Self-Check: PASSED

- Created files exist: `risk-table-bulk.tsx`, `risk-table-bulk-copy.ts`, `risk-table-session.tsx`, `matrix-picker.tsx`, `risk-scale-domain.ts`, `cell-editors/basic-cell-editors.tsx`, `cell-editors/picker-cell-editors.tsx`.
- Every commit in the table is in `git log`.
- `git status --short` after the last code commit: ` M .planning/workstreams/csrm/.verification-ledger.json` only.
- The computed columns' continuation: `risk-table-columns.test.ts` exists; `d7aada1b` and `ecc418d3` are in `git log`; the Task 4 rerun's log `$S/18-12-cols-T4.log` ends `EXIT=0`; `git status --short` after `ecc418d3`: ` M .planning/workstreams/csrm/.verification-ledger.json` only.
