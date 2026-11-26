---
phase: 18-risk-table-and-spreadsheet-interoperability
plan: 02
subsystem: backend-pure-modules
status: complete
tags: [risk-scale, rating-override, compare-and-set, bulk-changes, filter-and-sort, saved-views, value-conversion, parity-fixture, tdd]
requires:
  - "18-01's approved records: phase-18-risk-scales-and-rating-override.md, phase-18-saved-views.md, phase-18-bulk-risk-changes-and-import.md, and the phase-19-import-tolerance amendment (G-6, bcd4564a)"
  - "12-02's risk-scale.ts (LIKELIHOODS, CONSEQUENCES, RISK_RATINGS, deriveRating, isRiskRating)"
  - "19-03's value-convert.ts (VALUE_CONVERTERS, convertCell) and its one caller csv-import.ts"
provides:
  - "risk-scale.ts: readScaleValue, resolveRatingWrite, RATING_STAGES, RATING_FIELDS, OVERRIDE_REASON_MAX_LENGTH, ratingsFollowScale"
  - "risk-table/compare-and-set.ts: DATE_FIELDS, normaliseBaseValue, compareCellBases, RiskCellConflict"
  - "risk-table/risk-changes-body.ts: parseRiskChangesBody, RiskChangesBodyError, the bounds, RISK_CELL_REASONS"
  - "risk-table/risk-table-view.ts: applyRiskTableView, parseRiskTableViewDefinition, serialiseRiskTableViewDefinition and the envelope's vocabulary and bounds"
  - "value-convert.ts: the date, likelihood, consequence, rating, person, record and controls kinds with injected lookups; the widened ConvertedCell, ImportValueColumn and ImportValueIssueCode; convertCell's two overloads"
  - "tests/fixtures/risk-table-parity.json: 13 rows, 18 views, 51 conversions, 50 derivations for the web mirrors (18-12, 18-13, 18-14)"
affects: ["18-04", "18-06", "18-07", "18-08", "18-09", "18-10", "18-12", "18-13", "18-14"]
tech-stack:
  added: []
  patterns:
    - "One pure rule module per concern beside the records, proven over a shared JSON fixture that the web mirror must reproduce (19 D-29)"
    - "A widened shared interface keeps its existing caller by a default type parameter and a narrow first overload (F-W5)"
key-files:
  created:
    - apps/backend/src/csrm/risk-table/compare-and-set.ts
    - apps/backend/src/csrm/risk-table/risk-changes-body.ts
    - apps/backend/src/csrm/risk-table/risk-table-view.ts
    - apps/backend/tests/risk-scale-derivation.unit.test.ts
    - apps/backend/tests/risk-changes-body.unit.test.ts
    - apps/backend/tests/risk-table-view.unit.test.ts
    - apps/backend/tests/risk-value-convert.unit.test.ts
    - apps/backend/tests/fixtures/risk-table-parity.json
  modified:
    - apps/backend/src/csrm/risk-scale.ts
    - apps/backend/src/csrm/spreadsheets/value-convert.ts
    - apps/backend/tests/spreadsheet-headers-values.unit.test.ts
decisions:
  - "18-02: a duplicate riskId or key, and a key outside 1 to 64 characters, is 400 RISK_CHANGES_INVALID with closed cell reasons, as the approved record's Bounds table says (the plan's text and 18-07 :248 say RISK_CHANGES_TOO_LARGE); the record wins"
  - "18-02: a bulk base may name a field the row does not change (the record's rating and reason bases beside a changed likelihood), so bases need only be writable fields, not a subset of the row's fields; the record wins over the plan's shape rule"
  - "18-02: with an input change, a resent rating equal to the stored one counts as sent only beside a new reason (record step 6), so a form that changes a likelihood and resends its unchanged rating re-derives instead of being refused"
  - "18-02: RECORD_NOT_FOUND's server messages (No record is called “{value}”. / More than one record is called “{value}”.) have no approved UI-SPEC line; no surface shows them in 18-02; pending the pilot's confirmation"
requirements-addressed: [ASSESS-15, ASSESS-16, ASSESS-18, ASSESS-19]
metrics:
  duration: 17min
  completed: 2026-11-19
  tasks: 3
  files: 11
actuals:
  tokens: 53715
  tasks: 3
  commits: 7
---

# Phase 18 Plan 02: The Scale, Rating, Compare-and-Set, Bulk Body, Filter-and-Sort and Converter Modules Summary

The rules every Phase 18 write path, the table, the export and the paste preview share now exist once each, in pure Strapi modules with no route, schema, catalogue or specification change. `resolveRatingWrite` derives every rating over the 5 × 5 matrix, takes an override only with a 1 to 500 character reason, and clears the override, reporting it, when an input changes. `readScaleValue` reads legacy free text on or off the scale without rewriting it. `compareCellBases` and `parseRiskChangesBody` detect stale cells per cell and bound every bulk body before any read. `applyRiskTableView` and `parseRiskTableViewDefinition` define the table's filter, sort, search and fail-safe view reading. Phase 19's converter interface gains seven kinds (dates, the three scales, people, records, controls) with injected lookups that never guess, while its caller `csv-import.ts` is unchanged and compiles. One parity fixture binds the web mirrors.

Requirements addressed: ASSESS-15, ASSESS-16, ASSESS-18 and ASSESS-19 (pure rules only). They are ticked at the pilot's `phase complete`, not here.

## The base

Read by form 5's first read from "The base" at the end of `18-PLAN-CHECK.md` in Task 3's verify, as the plan says; never derived:

PHASE_18_BASE=b33e46cbeb01503035b4131b8be6169cb908099d

The segments check passed (no merge since the base).

## Performance

- **Duration:** 17 min (2026-11-19T03:37:49Z to 03:54:58Z, the SUMMARY commit `3328d6d9`)
- **Tasks:** 3 of 3 (Task 1 a tracer)
- **Files:** 11 (3 created source modules, 2 modified; 4 new test files, 1 modified; 1 fixture)

## Accomplishments

- **`risk-scale.ts`** (D-20 to D-22): `ScaleKind`, `ScaleReading`, `readScaleValue`, `RATING_STAGES`, `RatingStage`, `RATING_FIELDS` (frozen), `OVERRIDE_REASON_MAX_LENGTH` (500), `RatingWriteResolution`, `resolveRatingWrite` and `ratingsFollowScale`. Every 12-02 and 17.1 export is kept. The module still imports only `./insights/utc-date`.
- **`risk-table/compare-and-set.ts`** (D-14): `normaliseBaseValue(value, field?)` reads as stored (text trimmed, blank as null, a relation as its `documentId`, a date field as `YYYY-MM-DD`). `compareCellBases` compares exactly the bases sent and returns every mismatch.
- **`risk-table/risk-changes-body.ts`** (D-13; research Answer 3): `RISK_CHANGES_MAX_ENTRIES` 1000, `RISK_CHANGES_MAX_CONTROLS_PER_ROW` 50, `RISK_CHANGES_MAX_CONTROLS` 1000 and `RISK_CHANGES_KEY_MAX_LENGTH` 64, all counted before any entry is read. `RISK_CELL_REASONS` holds the record's 14 cell reasons, frozen. `RiskChangesBodyError` has `status` 400, a `reason` (`RISK_CHANGES_TOO_LARGE`, `RISK_CHANGES_INVALID` or null for shape) and `cells`.
- **`risk-table/risk-table-view.ts`** (D-08, D-09): `applyRiskTableView` and its rules:
  - Active or Withdrawn, search, and the five filter kinds.
  - Multi-key sort: scale and rating cells sort by score, empties last, numbers before text.
  - Ties by risk number, then by id.
  - Folding is NFC plus `toLowerCase()`, with no collator.

  `parseRiskTableViewDefinition` reads a definition fail safe:
  - Unknown, no-longer-offered and out-of-bound entries drop, and the rest stands.
  - These read as no view: an unknown `schemaVersion`, a non-object, more than 16,384 UTF-8 bytes, a non-array `columns`, `sort` or `filters`, or no column left.

  `serialiseRiskTableViewDefinition` writes the canonical form. The envelope's bounds are exported as constants (60 columns, 3 sort keys, 30 filters, 200 characters, 50 values, widths 96 to 448).
- **`spreadsheets/value-convert.ts`** (D-19, D-23; 19 D-29; F-W5): `PHASE19_VALUE_KINDS`, `PHASE18_VALUE_KINDS`, `ImportValueColumn<K = Phase19ValueKind>` (with an optional `recordKind`), `ConvertedValue`, `ConvertedCell<V>`, `LookupResult`, `ConvertLookups`, the optional `ConvertContext.lookups`, six new issue codes, and `VALUE_CONVERTERS` with ten kinds, still frozen. `convertCell` has two overloads: Phase 19's narrow one and the wide one. The converters keep no date-object case.
- **`tests/fixtures/risk-table-parity.json`**, schemaVersion 1, which the web mirrors must reproduce:
  - 13 rows: withdrawn, empty, off-scale, dated, people, and a new row without a number;
  - 18 view cases;
  - 51 conversions;
  - 50 derivations: all 25 cells and 25 rule cases.
- **19-03's pin** in `spreadsheet-headers-values.unit.test.ts` now asserts the ten kinds. It is retitled, with a comment naming 19 D-29. `csv-import.ts` has no diff since the base.

## Task Commits

| Task | Commit | Gate | Subject |
| --- | --- | --- | --- |
| 1 | `773946dc` | RED | test(18-02): pin the scale reading and the rating write rules |
| 1 | `570c3b84` | RED (fixture correction, still failing: functions missing) | test(18-02): read a resent rating under rule 0 in two derivation cases |
| 1 | `ccfd6d35` | GREEN | feat(18-02): read stored scale values and resolve rating writes by one rule |
| 2 | `4a95651d` | RED | test(18-02): pin compare-and-set and the bulk change body bounds |
| 2 | `3418ef2c` | GREEN | feat(18-02): compare cell bases and bound the bulk change body |
| 3 | `a93a99e1` | RED | test(18-02): pin the filter-and-sort semantics and the new converters |
| 3 | `df4fd1d6` | GREEN | feat(18-02): define the risk table's filter and sort once and convert dates, scales, people and controls |

## Verification

Each `<automated>` verify was extracted byte for byte by `$S/18-02-make-verifies.js` into `$S/18-02-T<k>-verify.sh` (sha256: T1 `0b6dd45c…`, T2 `abcc9749…`, T3 `23e9edd9…`; each passes `/bin/bash -n`). Each ran detached (`setsid`) on the committed tree from the root after `source "$S/node24.sh"`, with its log ending `EXIT=`. The listener probe was empty before every run.

| Run | Log | Exit | Tests | Pass | Fail | Skip | node --test | Wall |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Task 1 RED (targeted: `risk-scale-derivation.unit`) | `18-02-T1-red.log` | 1 | — | — | — | — | — | 3 s |
| Task 1 verify (`risk-scale-derivation.unit`, `risk-scale.unit`) | `18-02-T1.log` | **0** | 64 | 64 | 0 | 0 | 72.8 ms | 3 s |
| Task 1 tracer gate (the same verify, rerun end to end) | `18-02-T1-tracer-gate.log` | **0** | 64 | 64 | 0 | 0 | 72.2 ms | 4 s |
| Task 2 RED (targeted: `risk-changes-body.unit`) | `18-02-T2-red.log` | 1 | — | — | — | — | — | 3 s |
| Task 2 verify (`risk-changes-body.unit`) | `18-02-T2.log` | **0** | 13 | 13 | 0 | 0 | 37.2 ms | 4 s |
| Task 3 RED (targeted: the five files) | `18-02-T3-red.log` | 1 | — | — | — | — | — | 3 s |
| Task 3 verify (the five files of form 6's 18-02 list) | `18-02-T3.log` | **0** | 174 | 174 | 0 | 0 | 190.6 ms | 4 s |

- **Why each RED failed:** at `773946dc`/`570c3b84`, tsc reported the six functions and the `RatingStage` type missing from `risk-scale.ts`. At `4a95651d`, tsc could not find `risk-table/compare-and-set` or `risk-table/risk-changes-body`. At `a93a99e1`, tsc could not find `risk-table/risk-table-view`, and the widened `value-convert.ts` types (`PHASE19_VALUE_KINDS`, `ConvertLookups`, `LookupResult`, the generic `ImportValueColumn` and `ConvertedCell`, `ConvertContext.lookups`) were missing. The moved 19-03 pin would then fail at run time on three kinds against ten.
- **Task 3's other checks all passed:**
  - the base read and the segments check;
  - `csv-import.ts` has no diff since the base;
  - no file under `docs/references`, `apps/backend/src/api`, `apps/backend/src/bootstrap`, `apps/backend/config` or `apps/csrm` changed since the base;
  - no `localeCompare` outside comments, no `instanceof Date` in the converters, and no `@strapi` import;
  - the fixture minimums: rows 13 ≥ 12, views 18 ≥ 12, conversions 51 ≥ 30, derivations 50 ≥ 35;
  - the clean-tree filter.
- **Plan-level verification:** met by Task 3's verify. The four unit files and 19-03's converter test pass, the fixture holds its minimums, no module imports `@strapi`, and `csv-import.ts` and every schema, route, catalogue and specification file are unchanged since the base.
- **Extra checks (outside the verifies, not scored):**
  - `pnpm --dir apps/backend exec tsc --pretty false` (the sources) exited 0 after each GREEN.
  - Phase 19's caller's own unit files (`administration.unit`, `export-vocabulary.unit`, `spreadsheet-reading.unit`) and `risk-scale.unit` passed against the widened converters: 110 tests, 110 passed, 0 failed, 0 skipped, 1.9 s.
- **Validation scope** (form 6; phase-executor-rules "Where you are"): targeted unit files only, `grading:build` first, exactly form 6's 18-02 list. No Strapi boot, served-operations, Playwright or full suite. This plan changes no route, grant or contract, so `served-operations`, `authorization-matrix` and `contract-catalogue` are not reached.
- **Route bytes:** none measured. The plan changes no web file and runs no Playwright.

## Deviations from Plan

### Where the approved record wins over the plan's text (the brief's G-6 rule)

**1. Duplicates and key bounds are `RISK_CHANGES_INVALID`, not `RISK_CHANGES_TOO_LARGE`**
- **Found during:** Task 2 (reading `phase-18-bulk-risk-changes-and-import.md` "Bounds").
- **Issue:** The plan's behaviour line and 18-07-PLAN :248 refuse a duplicate `riskId` with `RISK_CHANGES_TOO_LARGE`. The approved record's table says "a duplicate is 400 `RISK_CHANGES_INVALID`", and a `key` or `newRowKey` outside 1 to 64 characters is `RISK_CHANGES_INVALID` too.
- **Fix:** `RiskChangesBodyError` carries `reason: "RISK_CHANGES_INVALID"` with every such cell. The cells use closed `RISK_CELL_REASONS`, so the error fits 18-04's `RiskChangesInvalidErrorResponse` (1 to 5,000 cells):
  - a duplicate `riskId`: `{ riskId, field: "riskId", reason: "VALUE_NOT_ALLOWED" }`;
  - a duplicate key: `{ newRowKey, field: "key", reason: "VALUE_NOT_ALLOWED" }`;
  - a key over 64 characters: `VALUE_TOO_LONG`;
  - an empty key: `VALUE_REQUIRED`.

  The bounds (1,000 entries; 50 and 1,000 controls) stay `RISK_CHANGES_TOO_LARGE`. The executor of 18-07 must read its :248 the same way.
- **Files:** `risk-changes-body.ts`, `risk-changes-body.unit.test.ts`. **Commits:** `4a95651d`, `3418ef2c`.

**2. A base may name a field the row does not change**
- **Found during:** Task 2 (the record's "Per-Cell Compare-and-Set").
- **Issue:** The plan's shape rule makes "`bases` keys a subset of `fields` keys", and its behaviour refuses "a base key absent from fields". The record says a base may be sent for a field the row does not change: an edit that changes a likelihood sends the stage's rating and reason as bases, so it never clears an override its author did not see.
- **Fix:** bases need only be writable fields (`writableFields`, or `controlFields` for controls). A base outside them is the shape error. The test proves that a rating base beside a changed likelihood parses. The single-risk PATCH's stricter rule (a base key the body does not carry is 400) belongs to 18-06 and is unaffected.
- **Files:** as above. **Commits:** `4a95651d`, `3418ef2c`.

### Auto-fixed issues

**3. [Rule 1 - Bug] Two derivation cases contradicted rule 0, and step 4 lacked the record's "sends a rating and a new reason"**
- **Found during:** Task 1's GREEN pre-check (62 of 64 passed).
- **Issue:** Two cases sent a rating equal to the stored one beside an input change. Under rule (0) that rating is not carried, so one case expected a refusal that would also refuse every form that resends an unchanged rating while changing a likelihood. The other lost the analyst's explicit new override.
- **Fix:**
  - `570c3b84` (a test commit, still RED) corrected the first case to send a new differing rating (still refused). It also added the form-resend case: re-derived, reason cleared and reported.
  - `ccfd6d35` implements the record's step 6: with an input change, a resent rating counts as sent only beside a new reason.
- **Files:** `risk-table-parity.json`, `risk-scale.ts`. **Commits:** `570c3b84`, `ccfd6d35`.

**4. [Rule 2 - Correctness] `DATE_FIELDS` covers every date field a base can name**
- **Found during:** Task 2.
- **Issue:** The plan names `targetDate`, `treatmentResolveDate` and `exemptionReviewDate` (a datetime). The risk's `identifiedDate`, `closureDate` and `riskCommunicationDate`, and the control implementation's `implementationDueDate`, `implementedDate` and `reviewDate`, are writable dates too. Without them, a base sent as a datetime would conflict with its own stored date.
- **Fix:** all nine are in `DATE_FIELDS`, as Phase 16's history (`risk-history-changes.ts`) reads them.
- **Commit:** `3418ef2c`.

**Signature note (no behaviour change):** `normaliseBaseValue(value, field?)` takes the field as an optional second argument, because the date rule needs it (the plan writes `normaliseBaseValue(value)`).

**Additive exports beyond the plan's list:**
- `RISK_TABLE_VIEW_MAX_BYTES` and the other envelope bounds;
- the types `RiskTableCell`, `RiskTableFilter` and `RiskTableShow`;
- `PHASE18_VALUE_KINDS` and `Phase18ValueKind`;
- `RiskControlTarget` (a control entry's target is `{ kind: "risk", riskId }` or `{ kind: "new-row", newRowKey }`);
- `RatingWriteRefusal`, `RatingStageFields` and `RatingStageScaleState`.

**Total deviations:** two record-wins and two auto-fixes. **Impact:** the modules follow the approved records, and no scope was added.

## Executor decisions (pending the pilot's confirmation)

1. **RECORD_NOT_FOUND's messages.** No approved UI-SPEC line holds a record-lookup sentence: X2 has people and controls only. The server messages mirror X2's approved people lines: `No record is called “{value}”.` and `More than one record is called “{value}”.`
   - They are server default messages in a pure module, and no surface shows them in 18-02.
   - 18-08 and 18-09 (the import's review rows) and 18-13 (the paste mirror) must take this copy from an approved UI-SPEC line.
   - The pilot may approve, replace or route it to a UI-SPEC amendment.
2. **Which field a refusal names.** `RATING_OVERRIDE_REASON_REQUIRED` names the rating field: the cell that departs, where the analyst typed it. `VALUE_TOO_LONG` names the reason field. A non-string reason (a caller defect the closed parser stops first) is `RATING_OVERRIDE_REASON_REQUIRED` on the reason field.
3. **`overrideCleared`** reports the stored reason whenever the write changes an input, including when the same write sends a new reason, following the plan's step 4 literally. The response and Undo can then always restore it.
4. **The stored rating with a recorded reason.** When the write sends no rating and changes no input, the effective rating is the stored rating (on the scale). Recording a reason for a stored departure therefore keeps it. This follows the record's step 5 ("sent in the same write or already stored") and its Audit Semantics ("records a reason"). The plan's "else the derived" applies when an input changes, the rating is cleared or the reason is cleared.
5. **`ratingsFollowScale`.** These are not outstanding at this key, because 17.1's own readiness keys ask for the values:
   - an empty value;
   - a stage with a stored rating but no derivable pair;
   - an empty rating beside a derivable pair.

   The key flags only values off the scale, and on-scale ratings that depart from the derived one without a reason.
6. **`readScaleValue`.** A non-string stored value reads off the scale as `String(value)`, and blank text reads as empty.
7. **The view parser.**
   - A column with an out-of-bound width keeps the column without the width.
   - A definition left with no column reads as no view.
   - `columns`, `sort` and `filters` must each be arrays.
   - Columns and sort keys dedupe first-wins, and filters may repeat a key (AND).
   - The size is measured on the raw input's JSON in UTF-8 bytes (`TextEncoder`), before any parsing.

   Strict write-side refusal ("does not parse to itself") is left to 18-09 and 18-10, which compare with `serialiseRiskTableViewDefinition`.
8. **The sort.**
   - Numbers come before text in either direction, so an off-scale value follows the scale and precedes empties.
   - Empties are last in either direction.
   - Ties go by risk number, with a new row (no number) last, then by id.
   - `isEmpty` matches a null text only.
   - The search is trimmed and folded.
9. **The body parser.**
   - An absent array reads as empty, so an Undo body may carry updates only.
   - `bases` on an update, and `fields` and `bases` on a control entry, are optional.
   - The parsed control entry names its target as a tagged union.
   - A duplicate control on one risk is left to the core's `CONTROL_ALREADY_ON_RISK`.
10. **Dates.** Excel serials are whole numbers only: a fractional serial is `DATE_INVALID`, never rounded. Serial 60 (Excel's fictitious 29 February 1900) is `DATE_INVALID`, and serials 1 to 59 use Excel's own 1900 dates. Integer text in a CSV reads as a serial too, because the converter sees only the cell's text.
11. **Controls.**
    - The first unknown number is reported.
    - A number matching several controls is `CONTROL_NOT_FOUND`, never guessed.
    - Ids are deduplicated in order.
    - A cell of separators alone reads blank.
12. **Lookups.** Each lookup in `ConvertLookups` is optional. A kind converted without the one it needs throws. A `record` column without `recordKind` throws too.
13. **The tracer gate.** The workstream's config has `auto_advance` and `_auto_chain_active` false, which the GSD flow reads as an interactive tracer checkpoint. The worker's brief marks this plan autonomous and runs every task in order, and the common rules list no tracer stop. So the gate was the autonomous one: Task 1's verify rerun end to end (`EXIT=0`) before Task 2, as 17.2-14 and 17.2-15 did.
14. **The metric's duration** (17 min) runs from the plan's start (03:37:49Z) to the SUMMARY commit.

## Known Stubs

None. The modules are complete pure rules, and no data flows to a UI here.

## Threat Flags

None. The threat model's mitigations are implemented as planned:
- **T-18-03:** the closed, fail-safe view parser;
- **T-18-04:** closed converter outputs, with ambiguous people and records never guessed, and Phase 19's kinds unchanged by type and test;
- **T-18-05:** the bounds counted before any entry is read.

No endpoint, auth path, file access or schema was added.

## TDD Gate Compliance

Each task has a `test(18-02)` RED commit that failed for its stated reason (compile errors: functions or modules missing), followed by a `feat(18-02)` GREEN commit whose verify passed. No refactor commit was needed.

## For later plans

- **18-07** reads `RiskChangesBodyError.reason` and `cells` to build 400 `RISK_CHANGES_INVALID`. A duplicate is `RISK_CHANGES_INVALID` (deviation 1), and 18-07 must not pin it as `RISK_CHANGES_TOO_LARGE`.
- **18-06 and 18-07** pass `resolveRatingWrite` the stored risk as `current` and the write body as `incoming`. They merge its `write` and report `overrideCleared` per stage as `overridesCleared: [{ stage, reason }]`.
- **18-12, 18-13 and 18-14** read `apps/backend/tests/fixtures/risk-table-parity.json` and must reproduce every `views`, `conversions` and `derivations` case. Rows carry `values[key] = { text, sortKey, date?, tags?, present? }` and `people`.

## Self-Check: PASSED

- Files exist:
  - `apps/backend/src/csrm/risk-table/compare-and-set.ts`, `risk-changes-body.ts` and `risk-table-view.ts`;
  - the four new test files and the fixture;
  - the modified `risk-scale.ts`, `value-convert.ts` and `spreadsheet-headers-values.unit.test.ts`.
- All seven commits are in `git log`: `773946dc`, `570c3b84`, `ccfd6d35`, `4a95651d`, `3418ef2c`, `a93a99e1` and `df4fd1d6`.
- Every verify log's last line is `EXIT=0` (T1, the T1 tracer gate, T2, T3).
