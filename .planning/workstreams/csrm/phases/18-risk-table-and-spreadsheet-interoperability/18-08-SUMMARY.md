---
phase: 18-risk-table-and-spreadsheet-interoperability
plan: 08
subsystem: backend (the risk import and the risk table export as pure Strapi services; the named-sheet read; the export vocabulary) and web (the vocabulary copy and its types)
tags: [risk-import, risk-export, spreadsheets, xlsx, csv, preview-record, drift, vocabulary, tdd]
status: complete
requires: ["18-02", "18-06", "18-07"]
provides:
  - risk-import.ts (apps/backend/src/csrm/risk-table/): RISK_IMPORT_TABLES, RISK_IMPORT_SHEET_NAMES, RISK_IMPORT_VOCABULARY_KINDS, RISK_IMPORT_EXAMPLE_KEY, parseRiskImportTable, matchRiskImportHeaders, classifyRiskImport, readRiskImportFile, riskImportChanges, riskImportChangesBody, issueRiskImportPreview, riskImportPreviewForCommit, riskImportPreviewForReport, issueRiskImportResult, riskImportResultFor, assertNoRiskImportDrift, buildRiskImportTemplate, buildRiskImportErrorReport, RiskImportError
  - risk-table-export.ts (apps/backend/src/csrm/risk-table/): parseRiskTableExportBody, riskTableRowFromProjection, buildRiskTableExport, RiskTableExportBody, RiskTableExportMarkers, RiskTableProjection
  - xlsx-reader.ts readNamedSheet (built on readWorkbookSheets, the other sheets read as empty); import-file.ts readImportFile's sheetName option
  - the vocabulary's import kinds assessment-risks and assessment-mitigation-controls, view assessment-risks and table set assessment-risks.mitigation-controls (both JSON copies byte-identical); RISK_IMPORT_KINDS, RISK_IMPORT_COLUMN_KINDS, RiskImportColumnSpec, RiskImportSpec, riskImportColumns (server and web)
  - value-convert.ts ConvertSource and pilot amendment 16's record messages (ruling E-3)
affects: ["18-09", "18-13", "18-14", "18-19"]
tech-stack:
  added: []
  patterns:
    - "A risk import is Phase 19's machinery per table: the reader, header matching and converters, then 18-06's one rating rule per row, so the preview shows exactly what the commit writes"
    - "The commit body is built from the preview record, never from the client: each update's old values are its bases, so 18-07's compare-and-set guards every cell"
    - "A pure service throws RiskImportError (status, closed reason, details); the serving plan maps it"
    - "Every export column names one source in the analyst read or a marker its caller loads"
key-files:
  created:
    - apps/backend/src/csrm/risk-table/risk-import.ts
    - apps/backend/src/csrm/risk-table/risk-table-export.ts
    - apps/backend/tests/risk-import.unit.test.ts
    - apps/backend/tests/risk-table-export.unit.test.ts
  modified:
    - apps/backend/src/csrm/spreadsheets/xlsx-reader.ts
    - apps/backend/src/csrm/spreadsheets/import-file.ts
    - apps/backend/src/csrm/spreadsheets/value-convert.ts
    - apps/backend/src/csrm/exports/export-vocabulary.json
    - apps/backend/src/csrm/exports/export-vocabulary.ts
    - apps/csrm/src/features/exports/export-vocabulary.json
    - apps/csrm/src/features/exports/export-vocabulary.ts
    - apps/backend/tests/spreadsheet-reading.unit.test.ts
    - apps/backend/tests/export-vocabulary.unit.test.ts
    - apps/backend/tests/risk-value-convert.unit.test.ts
    - apps/backend/tests/fixtures/risk-table-parity.json
decisions:
  - "18-08: a risk import row carries 18-06's rule's writes (the derived rating, a dropped reason) as its changes, so the preview shows and the bulk body sends exactly what the commit writes, each with its old value as a base"
  - "18-08: readNamedSheet reads through readWorkbookSheets with every other sheet written as an empty sheet (the library refuses a workbook whose listed sheet is missing); the bounds and caps hold on the named sheet"
  - "18-08: the About sheet's View names the view, its filters, search and show in words, one per line, because Phase 19's fixed-table About writes only its heading as the View and its pipeline stays unchanged"
  - "18-08: the template's new format and blank-cell texts, Unsaved view and the About's filter lines are file copy outside an approved UI-SPEC; no surface shows them until 18-09, which needs the pilot's amendment first"
metrics:
  duration: 41min (2026-11-21T01:09:01Z to 01:50Z wall-clock, to this SUMMARY)
  completed: 2026-11-21
actuals:
  tokens: 47100
  tasks: 3
  commits: 6
---

# Phase 18 Plan 08: The risk import and the current-view export, on Phase 19's machinery Summary

**A risks or mitigation-controls spreadsheet becomes a reviewed preview, a record bound to the analyst and the exact bulk body 18-07's core takes, with drift refused; and the risk table's current view is written to CSV and XLSX through Phase 19's pipeline unchanged. All of it is proven without HTTP; 18-09 serves it.**

## Commits (branch `csrm`)

| SHA | Gate | Subject |
| --- | --- | --- |
| `077578ff` | RED | test(18-08): pin reading and classifying a risks file |
| `ba34e41e` | GREEN (tracer) | feat(18-08): read a risks file into a previewed bulk change |
| `21159fad` | RED | test(18-08): pin the controls table, preview records, drift, templates and reports |
| `884dde42` | GREEN | feat(18-08): import mitigation controls, bind previews to the analyst and refuse drifted commits |
| `ca00509e` | RED | test(18-08): pin the risk table's current-view export |
| `2e6fe165` | GREEN | feat(18-08): export the risk table's current view to CSV and XLSX |

Each RED failed at compile on the missing module or exports (logs `$S/18-08-T1-red.log`, `-T2-red.log`, `-T3-red.log`).

## What was built

**Reading (F-W8).**
- `readNamedSheet(bytes, sheetName, options)` returns the rows of the sheet whose name equals `sheetName` case-insensitively, or null. It is built on `readWorkbookSheets`, with the same CFB refusal and closed reasons as `readFirstSheet`.
- `readImportFile({ …, sheetName? })`: for XLSX, the sheet named for the table when it exists, else the first sheet as before; a CSV ignores the option. The named sheet's part is resolved from the workbook (an attribute's entities decoded) and is the one held to the row, column and heap bounds (BE3-01), so a large sheet of the right name is refused even when the first sheet is small.
- The library refuses a workbook whose listed sheet part is missing (probed: `"xl/worksheets/sheet1.xml" file not found inside the .xlsx file`), so the reader's new `otherSheets: "blank"` writes every other sheet as an empty worksheet. `readFirstSheet` keeps withholding them (the default). The library still reads only the sheet the import checked.

**The vocabulary (F-W5; both JSON copies byte-identical, `cmp` clean).**
- Import kind `assessment-risks`: `Risk number`, then the Risk form's writable fields with their labels, kinds per 18-02's converters, both override reasons, `executiveApprover`, and `aliases` (the UI-SPEC §2.3 short headers, 17.1's recommendation labels). Record columns carry `recordKind` (`risk-type`, `information-system`, `information-asset`). The read-only labels are the export's computed columns and the three exception fields.
- Import kind `assessment-mitigation-controls`: `Risk number` and `Control number` (both required), then the control implementation's writable fields.
- View `assessment-risks`: 45 columns, the default view's 21 visible first, then every other `RISK_DETAIL_FIELDS` field, `executiveApprover` and the seven computed columns. Dates are `date` cells, ratings and scale levels `text`, `decision` and `status` labels of `decisionState` and `riskState`.
- Table set `assessment-risks.mitigation-controls`: `Risk number`, `Control number`, `Control`, `Control status`.
- The accessor admits `RISK_IMPORT_COLUMN_KINDS`, `aliases` and `recordKind` only in the two risk kinds (anything else is refused at load, T-18-67). `importColumns(kind)` still returns Phase 19's `ImportColumnSpec` and refuses the risk kinds; `riskImportColumns(kind)` returns `RiskImportSpec` and refuses the administration kinds. `csv-import.ts` is unchanged since the base and compiles. The web accessor takes the same split as types, with `riskImportColumns`.
- 19-04's two pins moved, each with a comment naming 19 D-29 and D-23 or D-24.

**Classification (D-19, D-20, D-22, D-23).**
- Risks: the example row is skipped with the `example-row` note. A blank number creates (statement required: `Enter the risk statement.`). An unknown, withdrawn or other assessment's number is rejected with `{value} isn’t an active risk in {assessment number}.` (`RISK_NOT_ACTIVE`). Each cell converts through `convertCell` (source `import`), then each stage through `resolveRatingWrite`; its refusal is the row's issue (`Give a reason for overriding the derived rating ({derived}).`). No changed field is `unchanged`. A number twice in a file rejects every such row.
- Mitigation controls: both keys required (`Enter a value for {label}.`). An unknown risk is `RISK_NOT_ACTIVE`, an unknown control `{value} isn’t a control in the library.` An existing implementation of the control is `update` or `unchanged`, any other library control is `create`, and nothing removes one.
- Creates beyond 1,000 less the risk count refuse the preview with 409 `ASSESSMENT_RISK_LIMIT`. The controls table's bulk bounds (1,000 entries, 50 per risk) refuse it with 400 `RISK_CHANGES_TOO_LARGE`.
- `riskImportChanges(record)` returns the `ParsedRiskChanges`: updates with the changed fields and the preview's old values as `bases`, creates keyed `row-{n}`, control entries by `riskId`. `riskImportChangesBody` is its wire form, proven by a round trip through 18-07's `parseRiskChangesBody`.

**Records, drift and files (D-23).**
- The preview record is bound to the actor, the assessment and the table, with the file's digest and per row its state, targets, their `updatedAt`, its changes and its issues. It lives five minutes and is used once, at most 256 records globally and 16 per actor, assessment and table. A token for another actor, assessment or table, an unknown or expired one, or a malformed one is 409 `IMPORT_REVIEW_EXPIRED`. A different file is 409 `IMPORT_PREVIEW_CHANGED` (the pilot's G-6 decision 3) and uses nothing up. The result record mirrors 19-13's.
- `assertNoRiskImportDrift(record, current)` throws 409 `RISK_IMPORT_DRIFTED` with `details.driftedRiskNumbers` (sorted) when a row it would apply targets a risk that is gone, withdrawn or saved since the preview, or an implementation that changed, went, or (for a create) appeared.
- `buildRiskImportTemplate(table, format)`: the import labels, one example row CSRM skips, every cell a text cell (`@`, asserted against `xl/styles.xml`). XLSX names its first sheet `Risks` or `Mitigation controls` and adds `Notes`: each column's rules, 19-UI-SPEC §3.4's six rules, then (risks) the scale from `publishedRiskScale()`: each likelihood and consequence label, score and description, and the four bands. Files `risks-import-template.{csv|xlsx}` and `mitigation-controls-import-template.{csv|xlsx}`.
- `buildRiskImportErrorReport`: the header as typed (an earlier `Issues` column replaced), every rejected row verbatim through the neutraliser, and an `Issues` column of `Row {n}: …` messages, from the preview record at Review or the result record at Results. A different upload is 400 `INVALID_IMPORT_FILE`; both, neither or a malformed token, or a bad zone, is 400 `INVALID_IMPORT_ERROR_REPORT`. File `{assessment number}-{table slug}-import-issues-{local date}.{ext}`, lower-cased. No export event.

**The export (D-24; F-W8).**
- `parseRiskTableExportBody(body, { offeredKeys })`: the closed body, its sort and filters through 18-02's parser and refused rather than dropped (its canonical form must be the body's own), so an unknown key or kind is 400 (`ExportQueryError`).
- `riskTableRowFromProjection(risk, { markers })` builds 18-02's row, each column from one named source (the module comment lists them): scale cells through `readScaleValue` with `OFF_SCALE_TAG` off the scale, people and records by the caller's names, `mitigationControls` from `controlImplementations`, `decision` from `acceptanceState`, `contestPoints` from `markers.contestByRisk` (open plus answered), `responsesAwaitingDecision` from `markers.undecidedResponsesByRisk`, `aiValuesToConfirm` from `aiProvenance.outstanding`, `notOnScale` from `ratingsFollowScale`, `status` from `withdrawal`.
- `buildRiskTableExport` applies `applyRiskTableView`, then calls `runFixedTableExport` with the Risks table (the chosen columns in order) and the exported risks' Mitigation controls; CSV writes the risks only. The file is `{assessment number}-risks-{local date}`, and there is one `export.completed` line with view `assessment-risks`, the row count and the subject `{ kind: "risk-assessment", documentId }`.

## Verifies

Each was extracted byte for byte (`$S/18-08-make-verifies-e5.js`) into `$S/18-08-T<k>-verify.plan.sh`, copied to `-verify.sh`, and run detached on the committed tree.

| Run | Exit | Counts | Wall |
| --- | --- | --- | --- |
| Task 1 (`$S/18-08-T1.log`) | 0 | vitest 192 passed (5 files); Strapi 114 passed, 0 failed, 0 skipped; `cmp` clean; typecheck and style check clean (0 violations); `csv-import.ts` unchanged since the base | 9 s (node 1.7 s) |
| Task 1 tracer gate (`-T1-tracer-gate.log`) | 0 | vitest 192; Strapi 114 | 10 s |
| Task 2 (`-T2.log`) | 0 | Strapi 20 passed, 0 failed | 5 s |
| Task 3 (`-T3.log`) | 0 | Form 6's 18-08 list: Strapi 128 passed, 0 failed, 0 skipped (node 1.9 s); `run-export.ts`, `send-export.ts` and `csv-import.ts` unchanged since the base | 5 s |

The builds were incremental (`grading:build` and the test compile reuse their build info), so the wall times are short.

**Ruling E-5's substitution.**
- Tasks 1 and 3 carry form 5's tolerant `segments` text once each; Task 2 reads no base and carries none, so it needed no substitution (its split diff is empty).
- Each occurrence was replaced by an exact node string replace of `$S/merge3/old-segments.txt` (306 bytes) with `$S/merge3/new-segments.txt` (1,219 bytes), after a check that the new text is ruling E-5's quoted line. Task 1: plan sha256 `b80be5539ccb2b60…`, copy `3073e87da7443054…`. Task 3: plan `ef5b5d8cff13a60f…`, copy `f36f8c45d71c3b39…`.
- The split diffs (`$S/18-08-T1-ruling-E5.diff`, `-T3-`) show only that change, and Task 3's hunk is identical to Task 1's. Task 1's, verbatim:

```diff
19c19
< MR="$(git rev-list --merges "$BASE"..HEAD)"
---
> PAUSE=$(grep -oE '^PHASE_18_PAUSE=[0-9a-f]+' .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-PLAN-CHECK.md | cut -d= -f2 | head -n 1)
21c21
< ( for M in $MR; do ok=; PS="$(git rev-list --parents -n 1 "$M")" || exit 1; for P in ${PS#* }; do if git merge-base --is-ancestor "$BASE" "$P"
---
> test -n "$PAUSE"
22a23,44
> git cat-file -e "$PAUSE^{commit}"
> &&
> RESUME=$(grep -oE '^PHASE_18_RESUME_BASE=[0-9a-f]+' .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-PLAN-CHECK.md | cut -d= -f2 | head -n 1)
> &&
> test -n "$RESUME"
> &&
> git cat-file -e "$RESUME^{commit}"
> &&
> git merge-base --is-ancestor "$BASE" "$PAUSE"
> &&
> test -z "$(git rev-list --merges "$BASE".."$PAUSE")"
> &&
> test "$(git rev-parse "$RESUME^1")" = "$(git rev-parse "$PAUSE")"
> &&
> test -z "$(git diff --name-only "$PAUSE" "$RESUME" -- | grep -v -E '^(\.planning/workstreams/lms/|apps/backend/src/middlewares/lms-video-upload-body\.ts$|apps/backend/tests/lms-video-upload-body\.unit\.test\.ts$)')"
> &&
> git merge-base --is-ancestor "$RESUME" HEAD
> &&
> MR="$(git rev-list --merges "$RESUME"..HEAD)"
> &&
> ( for M in $MR; do ok=; PS="$(git rev-list --parents -n 1 "$M")" || exit 1; for P in ${PS#* }; do if git merge-base --is-ancestor "$RESUME" "$P"
> &&
```

## Suite runs

Mid-phase Strapi runs are form 6's targeted lists, `grading:build` first (`$S/18-08-targeted.sh`).

| Run | Passed | Failed | Skipped | Duration | Note |
| --- | --- | --- | --- | --- | --- |
| Task 1 RED | – | – | – | – | compile failure on the missing exports and module |
| Task 1 GREEN pre-commit (the 18-08 list without `risk-table-export`, plus `risk-value-convert`) | 172 | 0 | 0 | 1.9 s | |
| Task 2 RED | – | – | – | – | compile failure on the missing exports |
| Task 2 GREEN pre-commit, run 1 (`risk-import.unit`) | 19 | 1 | 0 | 0.2 s | a test defect: the drift helper checked the risks record for the controls cases |
| Task 2 GREEN pre-commit, run 2 (as Task 1's) | 179 | 0 | 0 | 1.7 s | |
| Task 3 RED | – | – | – | – | compile failure on the missing module |
| Task 3 GREEN pre-commit, run 1 (`risk-table-export.unit`) | 6 | 1 | 0 | 0.2 s | the test expected the plan's dd/mm/yyyy CSV date; Phase 19 writes ISO |
| Task 3 GREEN pre-commit, run 2 (the 18-08 list plus `risk-value-convert`, `risk-table-view`, `risk-changes-body`) | 227 | 0 | 0 | 2.0 s | |
| Extra unit files (`administration`, `attachment-extraction`, `export-pipeline`, `released-assessment-export-limits`, `specification-patterns`, `spreadsheet-writers`, `spreadsheet-neutralise`, `risk-scale-derivation`) | 184 | 0 | 0 | 4.9 s | the modules this plan changed reach them |
| Web, full | 8,685 | 0 | 0 | 35.8 s | 294 files |
| E-1 measurement, before Task 1's GREEN | 15 | 0 | 0 | 1.4 min | `performance.spec.ts`, desktop, on HEAD `0d977724` plus nothing |
| E-1 measurement, after Task 1's GREEN | 15 | 0 | 0 | 1.5 min | on `ba34e41e` |

No Playwright suite and no full Strapi suite ran (ruling 5; the plan runs none).

## Route bytes

E-1 and E-6's measuring rule bound Task 1's GREEN, which changed the web vocabulary JSON and its accessor (the export dialog, the administration import and the report model read them). I measured before it and again after it; Tasks 2 and 3's GREENs touch backend modules only.

| Route | Limit | Before Task 1's GREEN | After | Left |
| --- | --- | --- | --- | --- |
| `/app/requests/{documentId}` | 300,000 | 282,550 | 282,560 | 17,440 |
| `/app/risks` | 300,000 | 294,882 | 294,884 | 5,116 |
| The Risks route | 300,000 | 277,787 | 277,789 | 22,211 |
| `/app` | 300,000 | 233,814 | 233,816 | 66,184 |
| The editor | 455,000 | 402,366 | 402,382 | 52,618 |
| `/app/assessments/{documentId}` | 300,000 | 280,886 | 280,894 | 19,106 |
| `/app/assessments/{documentId}/history` | 300,000 | 240,897 | 240,898 | 59,102 |
| `/app/risks/{documentId}` | 295,000 | 270,757 | 270,757 | 24,243 |

The vocabulary loads with the export dialog's own chunk, never on a page's first load, so no route moved by more than 16 bytes.

## The contract

No content-type, route, catalogue or specification change; no generated types regenerated. lms's transport counts are untouched (settings 133, served 162). `RISK_IMPORT_DRIFTED`, `IMPORT_PREVIEW_CHANGED`, `IMPORT_REVIEW_EXPIRED`, `ASSESSMENT_RISK_LIMIT` and `RISK_CHANGES_TOO_LARGE` are the approved record's reasons. The row issue codes this module names (`RISK_NOT_ACTIVE`, `VALUE_REQUIRED`, `DUPLICATE_CSV_KEY`, `CONTROL_NOT_FOUND`, the converters' and the rating rule's) are served by 18-09, whose specification change names them.

## Rulings carried

- **E-1 and E-6:** measured before Task 1's GREEN (and after). See "Route bytes".
- **E-3:** this is the first plan that defines a `recordKind` column (`riskType`, `informationSystemImpacted`, `informationAssetImpacted`) and surfaces `RECORD_NOT_FOUND`'s message in a preview. So it changed `value-convert.ts`'s two messages to pilot amendment 16's form, test-first (`077578ff`, then `ba34e41e`):
  - none: `No {kind} is called “{value}”.`;
  - several: `More than one {kind} is called “{value}”. Choose in the cell after pasting.` (a paste, the default) or `… Choose in the risk table after the import.` (`source: "import"`).
  - The shared parity fixture's two record cases moved, and an import case was added for 18-13's web mirror.
- **E-5:** see "Verifies".

## Decisions (executor decisions, pending the pilot's confirmation)

1. **The rule's writes are the row's changes.** A row's changes include 18-06's rule's writes (the derived rating, a dropped reason), so the preview shows, and the bulk body sends, exactly what the commit writes, each with its old value as a base. A rating cell equal to its stored value is no change, so the rule derives as it does for a form.
2. **The named sheet blanks the others.** `readNamedSheet` uses `otherSheets: "blank"` (see "Reading"). The bounds and caps hold on the named sheet; every other sheet is read as empty, so no data outside the checked sheet reaches the library.
3. **The About sheet.** Phase 19's fixed-table About writes only its `heading` as the View, and `ExportAboutExtras` takes `asAt`, `period` and `aiAssistance`, not rows. So the plan's `about: [View, Filters, Search, Show]` cannot be passed with the pipeline unchanged. The View detail holds the view's name, then each filter as its chip reads (`{column header}: {value}`), `Search: “…”` and `Status: Open` or `Status: Withdrawn`, one per line. The sort is not named (the record names the filters and search).
4. **The exception fields are not importable.** The risk import kind leaves out `isExempted`, `exemptionReviewDate` and `escalationDetails`: 17.1 D-44 does not offer them before release, and the import is refused once released. They are read-only labels, so an exported view re-imports with a note rather than a warning. `executiveApprover` is importable, and is in the view (the `Owners and dates` and `Acceptance` built-ins name it).
5. **The vocabulary's extra table set.** `tables["assessment-risks"]["mitigation-controls"]` was added, so the export's controls sheet labels live in the one vocabulary. Its four columns are what the analyst read's control summary serves.
6. **Aliases.** The UI-SPEC §2.3 short headers (`Category`, `Inherent consequence`, `Residual consequence`, `Impacted system`, `Impacted asset`, `Statement`) and 17.1's recommendation labels are aliases, and so are the released export's control headers (`Risk`, `Status`, `Effectiveness`). A copied or exported table therefore re-imports by its headers.
7. **New file copy, for the pilot's UI-SPEC amendment before 18-09 serves it** (no surface shows it until then; the precedent of 18-02's decision 1 and ruling E-3):
   - the template formats: `A date as dd/mm/yyyy, for example 30/11/2026`, `The person’s name, as CSRM shows it`, and `The {Risk Type|Information System|Information Asset}’s name, as CSRM shows it`;
   - Risk number's format, `Matched by risk number. A blank risk number creates a risk.`, and the controls key's, both reusing §9.1's approved hints;
   - the blank-cell notes `A blank risk number creates a risk.` and, for Risk statement, `Keeps the current value when a row updates an existing Risk; a row that creates a Risk isn’t imported without it.`, with the controls table's singular `Control Implementation`;
   - the Notes scale headings `Likelihood`, `Consequence`, `Rating`, `Score` and `Description`, from the approved scale record's tables, its area names, and bands as `{min} to {max}`;
   - `Unsaved view` (the plan's text) and decision 3's About lines;
   - the column label `AI proposed` for `aiValuesToConfirm` (X-11's marker name).
8. **File names are lower-cased** (`ra-2026-000001-risks-2026-11-21.xlsx`), because Phase 19's `exportFileName` refuses capitals.
9. **Matching by risk number** is case-insensitive (trim, NFC, upper case). A risk number, or a risk and control pair, twice in one file rejects every row naming it, with 19's duplicate sentence form (`This risk number appears more than once in the file.`; for controls, 19's `This control number appears more than once in the file.`).
10. **`RISK_NOT_ACTIVE`** is the closed code for X3's row reason. A create without its statement and a missing key are `VALUE_REQUIRED`, the cell reason's name.
11. **What the record keeps.** The preview record keeps each row's issue messages (Strapi's own text, at most 20 of 500 characters), so the error report rebuilds from the record. The record's JSON is held to 8 MiB, else the preview is refused with `IMPORT_WORKBOOK_TOO_LARGE` (T-18-24; a risk record also keeps each change's old and new value).
12. **`riskImportPreviewForCommit` compares the file's digest** itself, before it uses the record up. A mismatch, or any refusal, leaves the record in place. `riskImportPreviewForReport` reads one without using it up.
13. **Drift for the controls table** also checks the target risk's `updatedAt`. A control created on the risk since the preview drifts the row that would create it.
14. **The controls table's bulk bounds** are refused at the preview, not at the commit, so nothing is reviewed in vain.
15. **The scale is only in the risks template's Notes**, after 19 §3.4's six rules, so that section's order stands.
16. **`riskImportChangesBody`** is added. `saveRiskChanges` takes a raw body, which it parses closed, so 18-09 sends this wire form. A round trip proves it parses into exactly `riskImportChanges`.
17. **Signatures.**
    - `classifyRiskImport` takes `{ table, rows, headerMatch, assessment, lookups }`, without the plan's `now`, which nothing reads. `readRiskImportFile` reads, matches and classifies, and adds the format and the file digest.
    - `riskTableRowFromProjection` takes `{ markers }`, without the plan's `scale`, because `readScaleValue` carries the scale. `markers` also carries the people's and records' names.
18. **A row's control summary** reads `{control number} · {title}` per control, joined by `; ` (the controls converter's separator), so a copied cell pastes back.

## Deviations from Plan

1. **[Ruling E-3] `value-convert.ts`, `risk-value-convert.unit.test.ts` and the parity fixture changed.** They are outside `files_modified`, and the ruling binds them to this plan (see "Rulings carried").
2. **[Phase 19's rule wins] CSV dates are ISO `YYYY-MM-DD`.** The plan's Task 3 behaviour says `30/11/2026` text "per 19's rules", but 19-UI-SPEC §3.1 and `csv-writer.ts` (unchanged) write ISO. The test follows Phase 19, inside `2e6fe165`.
3. **[The approved record wins] `IMPORT_PREVIEW_CHANGED` is 409,** not the plan's 400 at :110 (the pilot's G-6 decision 3).
4. **[Rule 1, a test fix] The drift test's helper** closed over the risks record, so its two controls cases checked the wrong record. It now takes its record, inside `884dde42`.
5. **[The pipeline is unchanged] The About sheet** carries the view's words in its View detail (decision 3), and the heading passed to `runFixedTableExport` is that text, not `Risks`.
6. **[Drift from the plan's anchors] Phase 19's names differ.** `firstSheetPart` became `importSheetPart` (with the name option) and `sheetPartOf`, behaviour unchanged for the reference-list imports. The plan's `IMPORT_COLUMN_KINDS` (:60), `importsOf` (:214) and `importColumns` (:295) were found by identifier, and `csv-import.ts` (:3, :128 to :141) is unchanged.

## Known Stubs

None. The commit's caller, the lookups, the analyst read's projection and the markers are 18-09's to load and serve, as the plan says.

## Threat Flags

None beyond the plan's register. T-18-23 (the error report and export cells neutralised, both asserted), T-18-24 (the named sheet held to the bounds; the record's 8 MiB bound), T-18-25 (preview `updatedAt`s, drift, and the preview's bases) and T-18-67 (the administration kinds keep three kinds by type and by the parser) are implemented. The two in-memory stores are process-local, within Phase 06's single-process boundary, as the record states.

## Self-Check: PASSED

- Created files exist: `risk-import.ts`, `risk-table-export.ts`, `risk-import.unit.test.ts`, `risk-table-export.unit.test.ts`.
- Commits `077578ff`, `ba34e41e`, `21159fad`, `884dde42`, `ca00509e` and `2e6fe165` are on `csrm`.
- The vocabulary copies are identical (`cmp`), and `csv-import.ts`, `run-export.ts` and `send-export.ts` are unchanged since the base (Task 1's and Task 3's verifies).
- `git status --short` shows only ` M .planning/workstreams/csrm/.verification-ledger.json`.
