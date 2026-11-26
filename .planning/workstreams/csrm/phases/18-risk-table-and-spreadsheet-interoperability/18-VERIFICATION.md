---
phase: 18-risk-table-and-spreadsheet-interoperability
verified: 2026-11-22T16:52:16Z
verified_head: 41a45c41
status: passed
score: 162/164 must-haves verified (5/5 roadmap success criteria; 153/155 plan truths, the other 2 being the browser backstops 18-12 truth 9 and 18-13 truth 8; 18-19 truth 7 proved by the final full gate at 03e7edcf; 4/4 derived contract truths)
behavior_unverified: 0
overrides_applied: 0
re_verification: false
gaps: []
deferred:
  - truth: "R11 (18-REVIEW TE-05, Info): the browser-stack refusal probes. `expectApiRefusals` (apps/csrm/e2e/helpers/journey-guards.ts, frozen through Phase 18) reaches none of Phase 18's writes"
    addressed_in: "Phase 20's plan check"
    evidence: "18-PLAN-CHECK E-11 R11; 18-REVIEW-DISPOSITION 'Carried items' 1 quotes the note from group E's return: one probe per Phase 18 write (risk_changes, the four risk_imports operations, risks/export, saved_views list, create, update and delete), as Maya and Riley, each body equal to a fabricated id's, with journey-guards.ts unfrozen in that plan. Strapi's integration suites already prove the refusals (risk-changes.integration.test.ts:215, risk-import.integration.test.ts:276, saved-views.integration.test.ts:341, with TS-05's body parity)"
  - truth: "R13 (18-REVIEW TS-13): the static-guard list computed by grep, and its widening"
    addressed_in: "Phase 20's plan check"
    evidence: "18-PLAN-CHECK E-11 R13 with E-10's process rule; 18-REVIEW-DISPOSITION 'Carried items' 2: use group S's form (every test that walks apps/backend/src through a `\"src\"`/`'src'` join, a `\"src/`/`` `src/ `` join or `../src`, plus both iam-write-discipline files by name), computed in the plan check, never named by hand"
  - truth: "Inherited from 17.2 and re-deferred by Phase 18's re-check: R14 (TE-10) the history route's populated-state budget"
    addressed_in: "Phase 20 (20-23)"
    evidence: "18-PLAN-CHECK-recheck D-4 (RC-B5); 18-CONTEXT item 14"
  - truth: "Inherited from 17.2 and re-deferred: N2, whether the list's filter bar offers `Contest points: Open`"
    addressed_in: "Phase 20 (20-18's check)"
    evidence: "18-PLAN-CHECK-recheck D-5 (RC-B6); 18-CONTEXT item 14"
  - truth: "Inherited from 17.2 and re-deferred: serving `treatmentResolveDate` on the released participant risk"
    addressed_in: "Phase 20"
    evidence: "18-PLAN-CHECK-recheck D-9 (RC-B10); 18-CONTEXT item 14"
known_limitations:
  - id: E-12
    text: "The single risk update's and the risk create's text fields keep their pre-Phase 18 checks (R2's 'a separate decision'). A riskCategory or riskSubCategory over 255 characters there remains a PostgreSQL 500, as before Phase 18. Only risk_changes (and so the paste, the table and the import) refuses it as a VALUE_TOO_LONG cell"
  - id: R-08-37
    text: "The saved-view owner's advisory lock (pg_advisory_xact_lock(hashtextextended('csrm.saved-view-owner:' || ?, 0)), saved-views.ts:101; BB-01, E-10; TE-10 0172bbea) is PostgreSQL-only and runs in no suite. The harness is SQLite. The in-process queue and SQLite's single writer are proven (saved-views.integration.test.ts:492; saved-views-owner-lock.unit.test.ts:91, :100)"
  - id: V-02
    text: "WG-08's bulk reason popover loading state is implemented but has no test (W2 deviation 4; 18-VALIDATION V-02, escalated after 3 of 3 attempts: vitest's module mock of ./risk-table-bulk never makes the loader observable). The sheet's and the paste preview's loaders, which share EditorLoading, are tested"
  - id: WG-05-bar
    text: "WG-05's bar half (the page's scroll-padding-bottom while the unsaved-changes bar is open, unsaved-changes-bar.tsx:130) has a unit proof only. The e2e geometry check (expectGridFocusNotObscured, risk-table.spec.ts, moved there by group U in cbde2676) covers the application header, the sticky header row and the Risk number column, not the bar"
pending_pilot:
  - "18-UI-REVIEW U-04 (the counts sit in the footer only; §2.1 and §2.2 put them in the toolbar too): not built. Group U recommends an amendment recording 18-14 decision 15 as the contract (no bytes); building the toolbar copy costs about 80 raw bytes, with 449 left above R14's floor"
  - "18-UI-REVIEW U-05 (the column-menu button is named by the bare header, risk-table-header.tsx:85): not built. Group U recommends approving `Column options for {header}` in an amendment (copy; first load, about 15 raw bytes; refresh the approved-copy snapshot in the same commit if the module is on the copy guard's strict list)"
  - "AR-18-05 (S-02, T-18-39): up to 2,000 sequential Strapi list reads per paste resolution, accepted only once the pilot confirms W1 decision 3; otherwise a per-call page budget"
  - "Flagged executor decisions in 18-REVIEW-DISPOSITION: B2 deviation 4 and decisions 2, 4 and 5; W1 decision 8 and deviation 1; W2 decision 9; W3 decision 6; E decision 1 (+27 bytes); F's place and +32 bytes. W1 decision 4 may want an amendment"
  - "Group U's executor decisions ($S/18-post/group-U-return.md, 'Deviations and executor decisions'): 1 (no grid-owned scroll padding, refactor 377deeb1), 3 (the specs enter the grid from the last toolbar control), 4 (U-06's reading of §4's hairline), 5 (U-12 drops the transition entirely, rollback included), 6 (U-08 text-heading-sm), 7 (U-10's gap-1 and gap-2 split), 8 (U-11 keeps p-3 and space-y-2), and its note 10 (one read-only `git stash list`, against group-common's prohibition)"
human_verification:
  - test: "VoiceOver on macOS (and NVDA if available): the Risks grid in both modes (read-only: ASM-E2E-P7-RELEASED-001 + /risks; editable: any Draft + /risks), then the matrix picker and the paste preview"
    expected: "The grid's name `Risks`; column and row headers; the cell line read through aria-describedby; range, fill and change announcements; the read-only line `These risks are read-only, so nothing changed.` on an edit key. WD-17's interaction joins the same pass"
    why_human: "18-05 truth 3's screen-reader criterion, moved to the operator's UAT by execution ruling E-2 (18-VALIDATION 'Manual-Only Verifications'). The axe scans and the scripted APG walk prove the DOM, not the speech"
  - test: "Paste a 3 x 4 range from desktop Excel and from a SharePoint list into the Risks grid; copy ten rows from the grid into Excel"
    expected: "The preview converts `High` and `30/11/2026`; in Excel the ten rows land as rows and columns, `30/11/2026` arrives as a right-aligned date, and text (including `=SUM(A1)`) stays text"
    why_human: "Backstop truth 18-13 truth 8. No Excel in automation; the e2e reads the two clipboard flavours the grid writes and pastes Excel-shaped flavours"
  - test: "Type a 4,000-character risk statement into its cell editor; then select the cell"
    expected: "The editor scrolls after ten lines; the cell line wraps to three lines; a screen reader reads the full text"
    why_human: "Backstop truth 18-12 truth 9. Scroll and wrap are visual"
  - test: "With network throttled, select a row and choose `Withdraw 1 risk` from the bar"
    expected: "The reason popover shows its skeleton after 300 ms, then the form; a failed load reaches the route's error boundary (W2 decision 4)"
    why_human: "Known limitation V-02: the loading state has no test"
  - test: "At 1440 with unsaved changes (the bar open), arrow down to the grid's last visible rows and Tab out of an editor near the bottom"
    expected: "The active cell is never under the unsaved-changes bar (WCAG 2.4.11)"
    why_human: "Known limitation WG-05's bar half: unit proof only"
---

# Phase 18: Risk table and spreadsheet interoperability Verification Report

**Phase goal:** As a Security Analyst, I want an assessment's risks in a table I can edit, copy and paste like Excel or a SharePoint list, so that reviewing and updating many risks takes minutes rather than a long scroll.
**Mode:** mvp (the goal is a valid user story: `user-story.validate` form, `As a …, I want to …, so that ….`).
**Verified:** 2026-11-23 (local; 2026-11-22T16:52Z) at HEAD `41a45c41` (branch `csrm`). I read the code, the tests, the plans, the post-execution records and the logged runs. I ran `gsd-tools verify.artifacts` and `verify.key-links` over all 19 plans, the port probe (both ports free) and the web unit suite once. I ran no build, server, Strapi suite, Playwright or `perf.sh`.
**Status:** passed.
- All five success criteria hold on code and test evidence.
- No gap: no truth FAILED, no artifact missing or a stub, no key link unwired, no debt marker.
- Three plan truths are not counted: two browser backstops (kept for the operator's UAT) and 18-19 truth 7, the full gate, which last passed at `6a5b9f1f` before the post-execution pass and runs again as the final full gate (see "Final full gate", pending).
- The deferred items, the known limitations and the items pending the pilot are recorded in the frontmatter and below. None is a gap.

**Re-verification:** No. This is the first verification of Phase 18.

**Since the last code-bearing evidence.** The validation audit ran the web suite and group S's Strapi selection at `26e45dfa`. After it, HEAD adds only `77e93f57` (20 lines in `apps/backend/tests/risk-import.unit.test.ts`, V-01's test) and `41a45c41` (docs). `git diff --stat 26e45dfa..HEAD -- apps` shows that one test file and nothing else.

## User Flow Coverage (MVP)

| Step of the story | Expected | Evidence in the codebase | Status |
|---|---|---|---|
| The analyst opens an assessment's risks as a table | One row per risk on its own route, in the server's mode, with columns, sort, filter, search, a frozen Risk number and saved views | Route `app/(app)/app/review/assessments/[documentId]/(record)/risks/page.tsx`: the gate before any read (`:77`), one analyst read (`:79`), `notFound()` on 404 (`:80`, `:83`), the mode from Strapi's `riskTableMode` (`:144`; served by `assessment-scope.ts:1226,1264`). The grid: `data-grid.tsx:391-394` (`role="grid"`, `aria-rowcount`, `aria-colcount`), sticky header and Risk number. Built-in views `risk-table-view.ts:447-451`; saved views over `saved-views.ts` | VERIFIED |
| Edits many risks like a spreadsheet | Cell editors per field, fill, clear, undo and redo, one batch save, conflicts per cell | One bulk act: `saveRiskChanges` (`risk-changes.ts:402`), one `batchId` (`:418-419`), under the request lock and the mutable-assessment wrapper (`:422`), the transition only when something changed (`:428`), the edit named `table-saved` or `import-committed` (`:420`). Compare-and-set: `compareCellBases` (`compare-and-set.ts:76`). Bounds: `risk-changes-body.ts:19-21,141` | VERIFIED |
| Copies and pastes with Excel and SharePoint | TSV plus an Office HTML table out; a previewed, converted paste in; nothing partial without a choice | `writeClipboardRange` (`risk-table-clipboard.ts:73`) through the neutraliser (`:14`, byte-identical to Strapi's: `cmp` exits 0); pasted HTML only through `DOMParser` and `textContent` (`:146`, `:161`). The X-55 preview and its hold line (`paste-preview-dialog.tsx`; tests below) | VERIFIED (desktop Excel and SharePoint: human backstop) |
| Imports and exports spreadsheets | CSV and XLSX in by risk number (and controls by risk and control number) through the five steps; the current view out | `commitRiskImport` (controller `risk-table.ts:174`) → `risk-import-workflow.ts:336-340` → `saveRiskChanges` with `source: { kind: "import" }`; the export on Phase 19's `runFixedTableExport` (`risk-table-export.ts`); the route `risks/import` | VERIFIED |
| **Outcome:** reviewing and updating many risks takes minutes rather than a long scroll | SC1's keyboard batch within the ruled proxy; 150 risks without lag; phones get cards | SC1 e2e: 40 key presses measured against the ruled bound of 80 (UI-D21; `18-12-SUMMARY.md:144`), one save request. N1 lag at `d33d16a8`: 150 risks p75 24 ms, max 40 ms; 1,000 risks p75 96 ms, max 168 ms (`$S/18-post/U-lag1000.log`, 43 passed, `EXIT=0`). The Overview no longer holds the per-risk cards (18-17) | VERIFIED |

## Goal Achievement

### Roadmap success criteria (the contract)

| # | Success criterion | Status | Evidence |
|---|---|---|---|
| SC1 | Setting treatment owner, target date and status on ten risks takes under a minute with the keyboard, saved in one batch | VERIFIED | The ruled proxy for "under a minute" is at most 80 key presses and exactly one save request (18-UI-SPEC UI-D21, `:724`; 18-CONTEXT `:265`). `risk-table.spec.ts:455-561` counts every press (a chord once), fills each column across the ten rows with Ctrl+Enter (person picker, typed `30/11/2026`, pick list), saves with Ctrl+S, asserts one `next-action` request and `Saved 30 changes to 10 risks.`, and re-reads after a reload. Measured 40 presses. It passed in U's run at `d33d16a8` (`U-e2e-desktop.log`, 41 passed) and U's lag run (43 passed) |
| SC2 | A range copied from the table pastes into Excel as rows and columns, and a 3 × 4 Excel range pastes into the table with a preview that converts "High" and dd/mm/yyyy | VERIFIED (Excel itself is a human backstop) | Copy: `:728` reads both flavours of ten copied rows (names, `30/11/2026`, labels, no ids); `risk-table-clipboard.test.ts:27,40` pins the TSV and the `x:num="46356"` with `mso-number-format:'dd\/mm\/yyyy'`. Paste: `:773` previews a 3 × 4 range with `Pasted as “high”`, the override reason and `New risk 1`; SC3's 3 × 4 range in the browser (`:878-882`) converts `30/11/2026` and `15/12/2026` and flags `31/02/2026` with `Enter a date as dd/mm/yyyy, for example 30/11/2026.`; `paste-preview-dialog.test.tsx:88-118` asserts `Pasted as “30/11/2026”`. The parity of the web converters with Strapi's is proven over the shared fixture (18-VALIDATION row 4's mutation fails 14 cells) |
| SC3 | A paste with one invalid cell applies nothing until the analyst chooses, and two analysts editing the same risk see a conflict, not a silent overwrite | VERIFIED | `:885`: `Apply the 11 valid changes` (outline), no `Apply paste`, `Nothing is applied until you choose.`; Cancel leaves no marker. `:921`: Bob's later save of the same cell gets `1 change conflicts with newer saves` and `Yours: Rare · Theirs: Unlikely, saved by Sam …`, and a different field of the same risk saves cleanly. Server: `compareCellBases` per cell; 409 `RISK_CHANGES_CONFLICT` before any write. The review's two Criticals were silent overwrites, both fixed test-first with REDs reproducing them (BS-01 `28c8e14c`/`d6dd6f03`; WR-01 `524787c9`/`e7f181c2`) |
| SC4 | Released and Requestor views are read-only but copyable, and rows import from and export to CSV and XLSX | VERIFIED | Requestor: `:1520` signs in as the Requestor, loads `Show as table` on her page and copies (`Copied 3 rows by … columns.`, no id in the text). Released: `:1575` banner `You can still select, copy and export the risks.`, copy announced, no edit control. Maya: `:1561` not-found on the participant page, the Risks route's permission state and Strapi's 404. Import and export: `:1814` XLSX and CSV out, the workbook back in unchanged, an edited CSV with its two changes; `:1894` drift returns to `Review rows`, and a workbook's Mitigation controls sheet adds a planned control |
| SC5 | 150 risks scroll and edit without visible lag at 1440px, and phones show a card list | VERIFIED | `risk-table-performance.spec.ts` asserts 18-05 truth 4's thresholds. At `d33d16a8`: 150 risks comfortable p75 24 ms, max 40 ms, no long frame; 1,000 compact p75 96 ms, max 168 ms (`U-lag1000.log`, `mode: assert`, `complete: true`). The Risks route is 299,401 of 300,000 bytes, under R14's 299,850 floor (`U-perf-8.log:88`). Phones: `:1678` (cards, `Filters and sort`, a card's sheet saves one risk full screen), `risk-card-list.tsx` |

### Plan must-haves (19 plans, 155 truths)

**How the truths were checked.**
- I read code for every SC-bearing truth, every truth the code review, group F or group U changed, and every truth whose letter differs from the implementation.
- For the others the evidence is:
  - `gsd-tools verify.artifacts`: 66 of 66 artifacts pass;
  - the key links below (43 of 48 by the tool, and the 5 misses checked by hand);
  - test-file presence and content;
  - `18-VALIDATION.md` (validated, `nyquist_compliant: true`, every per-task row green, audited at `26e45dfa`);
  - `18-SECURITY.md` (76 of 76 closed, `threats_open: 0`);
  - the groups' RED and GREEN logs.

| Result | Count | Which |
|---|---|---|
| VERIFIED | 152 | Every truth of 18-01 to 18-18, except the two backstops below; 18-19 truths 1 to 6 and 8 |
| Backstop (needs a browser or desktop Excel) | 2 | 18-12 truth 9 (the 4,000-character editor and cell line) and 18-13 truth 8 (desktop Excel and SharePoint). Human verification 3 and 2 |
| Proved by the final full gate | 1 | 18-19 truth 7, "The phase gate passes…". It passed at `6a5b9f1f` on attempt 2 (E-10), and again on attempt 1 at `03e7edcf` (see "Final full gate") |

**18-05 truth 6, the 1,000-risk backstop, is counted as VERIFIED.** It is marked `verification: backstop`, but 18-05 Tasks 2 and 5 automate it (18-VALIDATION `:171`), and U's run asserted it at `d33d16a8` (p75 96 ms of 200, max 168 of 500, no frame over 200).

**Per plan.**

| Plan | Truths | Verified | Evidence at HEAD (selected) |
|---|---|---|---|
| 18-01 | 8 | 8 | X-53 to X-61 at `csrm-design-direction.md:373` on; the three records each carry their G-6 approval (`phase-18-risk-scales-and-rating-override.md:200`, `phase-18-saved-views.md:123`, `phase-18-bulk-risk-changes-and-import.md:245`) and the seven amendments theirs; R1 to R5's code-review amendments carry E-12's approval (`…rating-override.md:240`; `…bulk…md:279,308,342,375`) |
| 18-02 | 6 | 6 | `readScaleValue`/`scaleLabel` (`risk-scale.ts:179,197`), every downstream reader moved to it (BS-02, E-12 decision 3, B2 decision 4); `resolveRatingWrite` (`:312`) with the bands at `:122-125` (1–4, 5–9, 10–16, 20–25); `compareCellBases`; the parity fixture `apps/backend/tests/fixtures/risk-table-parity.json` |
| 18-03 | 9 | 9 | The grid on TanStack (no new dependency: no manifest or lockfile diff since `b33e46cb`); the keymap through `gridKeyAction`; `ColumnChooser` through `next/dynamic` (`data-table.tsx:48`); the three review lists pass `columnChoice` (`assessment-list.tsx:601,678,758`; `questionnaire-review-list.tsx`); U-01's `tabular-nums` (`risk-table.tsx`, `risks-summary.tsx:115`, `risk-detail-sheet.tsx:579`) |
| 18-04 | 6 | 6 | The content-type freeze since the base names exactly `csrm-risk/schema.json` and `csrm-saved-view/schema.json`, plus the committed `contentTypes.d.ts`; `apps/backend/database` and `apps/backend/config` unchanged; `riskTableMode` (`assessment-scope.ts:1226,1264`) |
| 18-05 | 9 | 9 | The route gate and reads above; `playwright.config.ts` unchanged since the base; the Risks route at the default 300,000 with no override (`performance.spec.ts:142`); `SPIKE_DECISION=pass`, Task 4 skipped, nothing installed. Truth 3's screen-reader pass is the operator's (E-2; Human verification 1) |
| 18-06 | 9 | 9 | `SCALE_VALUE_INVALID` on every write path (`risk-scale.ts:322-326`); the create and PATCH both through `applyRatingRules` → `resolveRatingWrite` (`risk-workflow.ts:275,282,365,459`); R1 refuses a non-human override before any lock or read (`:559-564,587,626`) and in the lock (`:292`); v1 scopes frozen, v2 beside them (18-SECURITY T-18-63) |
| 18-07 | 9 | 9 | The bulk core above; `RISK_HISTORY_UNRECOGNISED` (`risk-history-changes.ts:47`); the 413 proof; the matrix and counts (18-SECURITY T-18-17, T-18-64, T-18-65). Group S's selection at `26e45dfa`: 2,084 tests, 0 failed (`V-strapi.log`) |
| 18-08 | 6 | 6 | `risk-import.ts` reads through Phase 19's reader; every rating through `resolveRatingWrite` (`:342`); the export pipeline; BI-01 to BI-09 fixed test-first; V-01's new case (`77e93f57`) |
| 18-09 | 6 | 6 | Import commit through the bulk core with `source: { kind: "import" }` (`risk-import-workflow.ts:336-340`); refusals and the drift; the export in `SERVICE_IDENTITY_REFUSED_OPERATIONS` (18-SECURITY) |
| 18-10 | 6 | 6 | `savedViewSharePolicy` (`saved-views.ts:146`); the owner's lock is BB-01's advisory lock (R-08-37, known limitation); 404 parity for another analyst's personal view, 403 `NOT_VIEW_OWNER` |
| 18-11 | 9 | 9 | The save on demand (`risk-table.tsx:155-166` loads `risk-table-save`); family X in `lib/api/risk-table-refusal-copy.ts` |
| 18-12 | 10 | 9 | Truth 9 is a backstop. Truth 8's editors, matrix and surfaces load through `next/dynamic` with a skeleton; the bulk popover's loader is V-02 (known limitation; Human verification 4) |
| 18-13 | 9 | 8 | Truth 8 is a backstop. Truths 1 to 7 as SC2 and SC3 above; below 768 no paste (W3's unit case; E decision 5) |
| 18-14 | 10 | 10 | The five built-ins with `Executive approver` in `Owners and dates` and `Acceptance` (`risk-table-view.ts:447,450`; WD-02, E-10); Standard keeps `Decision` during a round (WR-02); TE-02's view clean-up |
| 18-15 | 11 | 11 | `RiskCard` and `WithdrawnRiskCard` (`features/assessments/risk-card.tsx`); the sheet keeps each field's base from the value edited (WR-01, the Critical); `Take theirs` takes theirs (WR-07); Previous, Next and Alt+Arrow ask first (WR-05) |
| 18-16 | 6 | 6 | The moved specs; `journey-guards.ts`, `strapi-api.ts`, the showcase and `playwright.config.ts` unchanged since the base (`git diff --stat b33e46cb..HEAD` over them is empty); T-18-81 closed in group U |
| 18-17 | 9 | 9 | The record layout gates before its read (`(record)/layout.tsx:24-26`); `riskSheetHref` (`risk-curation-domain.ts:326`) and `risk-sheet-links.test.ts`; the old `?risks=withdrawn#risk-{id}` opens Withdrawn on the sheet (WR-03; `risk-table.spec.ts:1108`) |
| 18-18 | 9 | 9 | `ParticipantRiskTable` through `next/dynamic` (`released-assessment.tsx:445`); `Skip to risks` from the shell's existing module (`capability-navigation.tsx:284-285`, no `route-skip-links.tsx`). Truth 6's letter says Maya gets the not-found on the Risks route too; she gets the route's permission state, which reads identically for a real and a missing id (`risk-table.spec.ts:291-318`). This is 18-18 decision 13, confirmed by E-10 and R15, and follows 18-05 truth 1 and pilot amendment 7 |
| 18-19 | 8 | 7 | `keyboard-shortcuts-dialog.tsx:60` (`sm:max-w-[480px]`); the import route at 259,378 of 300,000 (`U-perf-8.log:89`); `COVERAGE.md` committed. Truth 7 rests on the final gate |

### Derived contract truths

| # | Truth | Status | Evidence |
|---|---|---|---|
| D1 | The code-review amendments R1 to R5 (E-11, approved by E-12) are what the code does, and the contract changed only by them | VERIFIED | R1: `risk-workflow.ts:559-564`. R2: 255 and 65,535 as `VALUE_TOO_LONG` cells on `risk_changes` (B `ea2407d1`, B2 `aebc8763`, web `0ac49afe`). R3: `oldText`/`newText` served and parsed (`f0c1f600`) and shown at Review (`c41c38bc`). R4: `assertAssessmentRiskRoom` (`risk-workflow.ts:341,597`; `risk-proposal-decisions.ts:168`). R5: the first 5,000 (`9386fc77`). Since `6a5b9f1f`, only `specification.json` and the web's `schema.d.ts` changed among the contract paths (with the before-image), and nothing since `70d51df4`. No content type changed after the gate |
| D2 | E-10's product gaps are closed | VERIFIED | Standard keeps `Decision` while a round is open (WR-02, `edb2016b`; e2e `risk-table.spec.ts:1600`); `?risks=withdrawn#risk-{id}` opens the sheet (WR-03, `5074d56e`; `:1108`); the analyst's read-only `Executive approver` column (WD-02, `5ab7011e`; WR-04); `Show in AI proposals` (R9, `cb5c5e9b`); no assessment-wide AI acts on phones (R10, `de226109`); the owner lock as an advisory lock with no `idambox_users` SQL (BB-01, `a2043158`) |
| D3 | Group U's UI-review fixes hold, and T-18-81 and S-01 are closed | VERIFIED | U-01 (the BLOCKER) to U-03 and U-06 to U-12 fixed test-first, each RED on its target assertion (table below). `globals.css` and `e2e/helpers/focus.ts` have no diff since `b33e46cb`. U's static dry runs at `25fcc49b` and the validation's at `26e45dfa` print `GATE_STATIC_PASSED` |
| D4 | Phase 18 reaches no other workstream's file and adds no dependency | VERIFIED | `git diff --name-only b33e46cb..HEAD` over `apps/backend/src/iam`, `apps/lms`, `packages`, `apps/backend/config` and `apps/backend/database/migrations` is empty; no `package.json` or `pnpm-lock.yaml` changed; lms's counts stay 133 and 171; `USER_BEARER_OPERATION_COUNT` 129 (18-REVIEW-DISPOSITION; 18-SECURITY) |

**Score:** 161 of 164 must-haves: 5 of 5 SCs, 152 of 155 plan truths and 4 of 4 derived truths. Not counted: the 2 backstops and 18-19 truth 7.

## The UI review's findings as group U disposed of them

`18-UI-REVIEW.md` (16/24, at `ab7dec5a`) records the findings, and group U's return (`$S/18-post/group-U-return.md`) the dispositions. They are recorded here so the record does not rest on the scratchpad.

| ID | Finding | Disposition | Commits (RED, GREEN) |
|---|---|---|---|
| U-01 | BLOCKER: `tabular-nums` missing at four sites | Fixed | `d6d166fa`, `e3c9be50` |
| U-02 | Toolbar and footer gaps 12px | Fixed (`gap-2`) | `fdca2e28`, `f3fd6973` |
| U-03 | Density after the edit actions | Fixed (DataGrid's `toolbar` is a render function; the toggle follows `Columns`) | `9624f1ad`, `d33d16a8` |
| U-04 | Counts in the footer only | **Not built; pending the pilot** (amendment recommended) | — |
| U-05 | Column-menu button named by the header alone (`risk-table-header.tsx:85`) | **Not built; pending the pilot** (`Column options for {header}` recommended) | — |
| U-06 | `border-r` on the sticky column | Fixed | `a1f44903`, `0563b816` |
| U-07 | `PenLine` muted | Fixed (`text-foreground-secondary`) | `0eb773cb`, `071043f1` |
| U-08 | Matrix title 14px/600 | Fixed (`text-heading-sm`) | `840ec3da`, `b1fcd2e4` |
| U-09 | Overview `Risks` body 20px | Fixed (`gap-4`) | `7d45bdc4`, `8c2221a2` |
| U-10 | Six 6px gaps | Fixed (`gap-1`/`gap-2`) | `559ca912`, `365ee17a` |
| U-11 | The participant grid's skeleton | Fixed (`min-h-80`, `h-10`, `h-11`) | `6b55a8de`, `48d1b378` |
| U-12 | The pending state fades | Fixed (no transition) | `16708427`, `9dadf4b5` |

T-18-81 and S-01: `6f3bc66d` RED, `3988ab18` GREEN, `377deeb1` refactor, `cbde2676` (the geometry check moved into `risk-table.spec.ts`), `25fcc49b` docs. Deliberate breaks A and B each fail the WG-05 walk (`U-break-A2.log`, `U-break-B.log`).

## Required artifacts

`gsd-tools verify.artifacts`, all passed: 01 5/5, 02 5/5, 03 6/6, 04 4/4, 05 4/4, 06 5/5, 07 3/3, 08 2/2, 09 2/2, 10 3/3, 11 3/3, 12 3/3, 13 3/3, 14 3/3, 15 3/3, 16 2/2, 17 4/4, 18 3/3, 19 3/3 (66/66).

## Key link verification

`gsd-tools verify.key-links`: 43 of 48. I checked each of the 5 misses by hand, and all are false negatives:

| Plan | From → To | The tool's detail | Evidence | Status |
|---|---|---|---|---|
| 01 | design direction → `risk-table.tsx` | escaped pattern not found | `Editable grid (CSRM extension, 2026-10-01).` at `csrm-design-direction.md:373`; the link's pattern names the source document, and the grid implements it | WIRED |
| 03 | `data-table.tsx` → `column-chooser.tsx` | `import('./column-chooser')` not found (the quotes) | `data-table.tsx:48`: `dynamic(() => import('./column-chooser')…, { ssr: false })` | WIRED |
| 09 | controller `risk-table.ts` → `risk-changes.ts` | target not referenced | The controller calls `commitRiskImport` (`:17`, `:174`) from `risk-import-workflow.ts`, which calls `saveRiskChanges` with `source: { kind: "import" }` (`:336-340`). The controller itself imports `saveRiskChanges` for the table (`:6`, `:157`) | WIRED (through the service) |
| 11 | `risk-table.tsx` → `risk-table-refusal-copy.ts` | pattern not found | WD-05 moved the save and its outcome on demand under R14 (`d8609f76`; W1 deviation 1): `risk-table.tsx:155-166` loads `risk-table-save.tsx`, which imports the refusal copy, as do the paste, views, matrix and import modules | WIRED (on demand) |
| 13 | web `neutralise.ts` → Strapi `neutralise.ts` | pattern not found | `cmp apps/backend/src/csrm/spreadsheets/neutralise.ts apps/csrm/src/lib/spreadsheets/neutralise.ts` exits 0; `neutralise.test.ts` | WIRED |

## Data-flow trace (Level 4)

| Artifact | Data | Source | Real data | Status |
|---|---|---|---|---|
| Risks route grid | the risks, their scale, control summary, reasons and mode | `readAnalystAssessmentRecord` (one read per request, `risks/page.tsx:79`) from Strapi's analyst detail; `riskTableMode` computed by `assessmentEditability` | yes | FLOWING |
| Saved views | the viewer's own and shared views | `saved_views` list through the typed layer (`risks/page.tsx:94`) | yes | FLOWING |
| Participant grid | the participant's projection | the participant page's server read, the grid loaded through `next/dynamic` (`released-assessment.tsx:445`) | yes | FLOWING |
| The save | the change set | `saveRiskChangesAction` → `risk_changes` → `saveRiskChanges`; the outcome rebased into the grid (WD-05) | yes | FLOWING |
| Import preview and commit | the file's rows | Strapi's retained preview, bound to actor, assessment and table; commit with the preview's old values as bases | yes | FLOWING |
| Export | the current view | `risks/export` with the view's columns, filters, sort and show applied by Strapi's filter-and-sort module | yes | FLOWING |
| Overview `Risks` figures | counts per filter | the analyst read; each figure link opens Risks with the same total (`risk-table.spec.ts:1402`) | yes | FLOWING |

## Behavioural evidence

| Run | Result | Log |
|---|---|---|
| E-10's phase gate at `6a5b9f1f` (attempt 2) | web 9,379; Strapi 6,861 passed, 0 failed, 59 skipped; Playwright 357 passed, 0 failed, 0 flaky, 40 skipped; the ruled static copy `GATE_STATIC_PASSED`; `EXIT=0` | `18-19-SUMMARY.md`; 18-PLAN-CHECK E-10 |
| Review groups B, B2, S, W1, W2, W3, E and F (`444b5dba..70d51df4`) | each group's RED and GREEN per finding; Strapi selections 1,910 to 2,442 tests, 0 failed; web up to 9,519; E's final desktop 117 passed, mobile 18/18; F 41/41 three times | 18-REVIEW-DISPOSITION's table; `$S/18-post/` |
| Group U at `d33d16a8` | web 335 files, 9,526 passed, typecheck and lint 0 (845 files, 0 style violations); `risk-table.spec.ts` desktop 41 passed; the `focus.ts` users 20 desktop and 3 mobile; the lag run 43 passed | `U-web.log`, `U-e2e-desktop.log`, `U-e2e-focus-*.log`, `U-lag1000.log` |
| The validation audit at `26e45dfa` | Strapi group S's 89 files: 2,084 tests, 2,072 passed, 0 failed, 12 skipped (802 s); web 9,526; static gate `GATE_STATIC_PASSED` | `V-strapi.log`, `V-web.log`, `V-static.log` |
| **This verification, at `41a45c41`** | port probe free; `pnpm --dir apps/csrm test`: **335 files, 9,526 passed, 0 failed, `EXIT=0`** (43.3 s) | `/private/tmp/claude-501/-Users-dylanbui--claude-spares-spare-G6iYxu/9ee1be69-eea8-4a84-8bab-3e077ba49edf/scratchpad/verify-web.log` |
| Route bytes at `d33d16a8` (`U-perf-8.log`, every LIMIT `ok`) | Risks 299,401 of 299,850 (R14's floor; 300,000 budget); import 259,378; the Overview 411,653 of 455,000; participant 283,617; `/app/risks` 296,512; `/app/risks/{documentId}` 270,623 of 295,000; requests 283,207; `/app` 234,362; history 241,481 | `U-perf-8.log:82-90` |

## Probe execution

`18-gate-static.sh` is the phase's frozen static probe. It and `18-playwright-allow-list.json` have no diff since the base. Its ruled copy and the all-failures copy printed `GATE_STATIC_PASSED` at `25fcc49b` (`U-static-ruled-final.log`, `U-static-allfail-final.log`), and the validation's run at `26e45dfa` did the same (`V-static.log`). I did not run it in this pass; it runs again in the final gate.

## Requirements coverage

| Requirement | Source plans | Status | Evidence |
|---|---|---|---|
| ASSESS-15 | 01-05, 10, 14-18 | SATISFIED | (1) one row per risk with Standard's columns and the column chooser; (2) sort, per-column filters, search, the counts (in the footer: U-04 pending the pilot), saved views personal by default and shareable (18-10); (3) phone cards with the sheet and no grid editing; (4) SC5's lag and the route budget |
| ASSESS-16 | 01-04, 06, 07, 11, 12, 15 | SATISFIED | (1) editors per field type with server validation per cell; (2) markers, `Save changes` as one bulk act, Discard, undo and redo; (3) stale rows return per-cell conflicts; (4) every change in Phase 16's history with source `table` or `import` and one `batchId`, actor, time, old and new |
| ASSESS-17 | 01, 03, 05, 12, 13, 16, 18, 19 | SATISFIED (desktop Excel and SharePoint, and the screen-reader pass: human) | (1) the grid role, roving focus, the APG keymap, announcements, `Skip to risks`; (2) TSV plus Office HTML; (3) the X-55 preview with mapping and conversion, nothing partial without a choice; (4) SC4 |
| ASSESS-18 | 01, 02, 04, 06, 12 | SATISFIED | (1) the closed vocabularies on the existing string fields, `SCALE_VALUE_INVALID`, the recorded free-text rule (`ratingsFollowScale` readiness, no stored value rewritten); (2) the product banded 1–4, 5–9, 10–16, 20–25, with an override needing a 1 to 500 character reason, and R1 keeping overrides human |
| ASSESS-19 | 01, 02, 08, 09, 19 | SATISFIED | (1) CSV or XLSX by risk number, controls by risk and control number, through the five steps; (2) the current view to CSV and XLSX with the neutraliser |

No orphaned requirement: REQUIREMENTS.md maps only these five IDs to Phase 18 (`:297`), and 18-01 declares all five.

## Anti-patterns found

| File | Line | Pattern | Severity | Impact |
|---|---|---|---|---|
| Added lines in `b33e46cb..HEAD` under `apps`, `packages` and `docs` (generated files excluded) | none | `TBD`, `FIXME`, `XXX`, `TODO`, `HACK` | none | The debt-marker gate is clean |
| Added source under `apps/csrm/src`, `apps/csrm/app`, `apps/backend/src` | none | `coming soon`, `not yet implemented`, `lorem`, `console.log` | none | Clean |
| `features/risk-table`, `data-grid.tsx` | none | hex, `rgb(`, palette classes; raw `fetch(` | none | Semantic tokens and the typed layer only |
| `apps/csrm/src/components/shell/capability-navigation.tsx` | 284-285 | `Skip to risks` renders by path, so it shows where its target may be absent (W3 decision 6, WR-18) | INFO | Pending the pilot (flagged). Hidden below 768 (`max-md:hidden`) |
| `apps/csrm/src/features/risk-table/risk-detail-sheet.test.tsx` | — | `renders RiskCard with every editable surface…` failed once under load in group U's three-file run (a dynamic import's timing) | INFO | Passed in every full run, mine included. A risk for the final gate's web step only |
| `docs/contract-gaps/phase-18-*.md` | 202 etc. | The R1 to R5 headings still read `(2026-11-22, proposed)` | INFO | Each carries E-12's approval line under it. Cosmetic |

## Contract-gap records

- **The three Phase 18 records** carry their G-6 approvals of 2026-11-19, and the seven dated amendments to Phase 16, 19 (two), 17, 17.1 (two) and 17.2 records carry theirs.
- **R1** (in `phase-18-risk-scales-and-rating-override.md`) and **R2 to R5** (in `phase-18-bulk-risk-changes-and-import.md`) carry E-12's approval of 2026-11-22, and match the code (D1).
- **Since the post-execution pass:** no contract path changed after `70d51df4`. `USER_BEARER_OPERATION_COUNT` is 129, the iam- and lms-owned digests are byte-identical, and lms's counts are 133 and 171.

## AGENTS.md non-negotiables

| Rule | Holds | Evidence |
|---|---|---|
| Strapi is the boundary | Yes | Typed services and Server Actions only; no raw `fetch(` in the feature or its routes |
| Authorisation in Strapi, never in navigation | Yes | Every Phase 18 Function is granted to `role.security_analyst` only and human-only (18-SECURITY T-18-17, T-18-69); the UI reads `riskTableMode` and never infers it |
| Requestor isolation | Yes | Maya: the participant page's not-found, the Risks route's permission state that reads as a missing id's, Strapi's 404 (SC4); body parity (TS-05) |
| AI is advisory only | Yes | R1 refuses a non-human override; TS-04 proves no AI module reaches the bulk core; `Confirm AI values` is a person's act through Phase 12's decision operation |
| JDL terms hold | Yes | `CsrmSavedView` and the two override reasons on `CsrmRisk` are the approved records' terms |
| Semantic tokens only | Yes | 0 style violations over 845 files (`U-web.log`) |
| Test-first | Yes | Every fix group shows RED before GREEN, or a deliberate break for a test-only fix |
| No new dependency | Yes | No manifest or lockfile changed since the base (`SPIKE_DECISION=pass`) |

## Human verification required

These are the operator's UAT items. Each has unit or journey backstops. None is a gap.

### 1. The screen-reader pass of the grid
**Test:** With VoiceOver, the Risks grid in both modes, then the matrix picker and the paste preview (18-VALIDATION gives the steps).
**Expected:** The grid's name, headers, the cell line, range, fill and change announcements, and the read-only line are spoken. WD-17 joins this pass.
**Why human:** E-2 moved 18-05's screen-reader criterion to the UAT.

### 2. Desktop Excel and SharePoint
**Test:** Paste a 3 × 4 range from Excel and from a SharePoint list; copy ten rows into Excel.
**Expected:** `High` and `30/11/2026` convert; in Excel the rows land as rows and columns, the date as a date, text as text.
**Why human:** Backstop 18-13 truth 8.

### 3. A 4,000-character statement
**Test:** Type it in the cell editor, then select the cell.
**Expected:** The editor scrolls after ten lines, and the cell line wraps to three, read in full by a screen reader.
**Why human:** Backstop 18-12 truth 9.

### 4. The bulk popover's loading state (V-02)
**Test:** Throttle the network and choose `Withdraw 1 risk`.
**Expected:** The skeleton shows after 300 ms, then the form.
**Why human:** No test (known limitation).

### 5. The active cell and the unsaved-changes bar (WG-05's bar half)
**Test:** With the bar open, move to the grid's last visible rows.
**Expected:** The active cell is never under the bar.
**Why human:** Unit proof only (known limitation).

## Known limitations (recorded, not gaps)

- **E-12:** the single update and the create keep their pre-Phase 18 text checks, so a category over 255 characters there is still a PostgreSQL 500. The bulk save, the paste and the import refuse it as a cell.
- **R-08-37:** the saved-view owner's advisory lock is PostgreSQL-only and runs in no suite.
- **V-02:** WG-08's bulk popover loading state has no test.
- **WG-05's bar half** has a unit proof only.
- **For context:** the mobile Playwright project's `testMatch` includes neither `risk-table.spec.ts` nor `contest-points.spec.ts`. Their phone cases run in the desktop project at 375 × 812 (ruling 15).

## Deferred items

| # | Item | Addressed in | Evidence |
|---|---|---|---|
| 1 | R11 (TE-05): the e2e refusal probes of Phase 18's writes | Phase 20's plan check | E-11 R11; the disposition's carried note, quoted from group E's return |
| 2 | R13 (TS-13): the computed static-guard grep, and its widening | Phase 20's plan check | E-11 R13 and E-10's process rule; the disposition's carried note (group S's form) |
| 3 | 17.2's R14 (TE-10), the history's populated-state budget | Phase 20 (20-23) | 18-PLAN-CHECK-recheck D-4 |
| 4 | 17.2's N2, `Contest points: Open` in the filter bar | Phase 20 (20-18's check) | Re-check D-5 |
| 5 | 17.2's `treatmentResolveDate` on the released participant risk | Phase 20 | Re-check D-9 |

17.2's other carries to Phase 18's re-check were taken up by the plans: TE-06's owner is 18-16 (re-check ruling 3, `requestor-performance-seed.test.ts`), `HistoryWindowView`'s description and `toRoundNumber` by 18-06 (re-check ruling 6), `useHashLanding` after `preventDefault` by 18-17 (ruling 7), and the participant grid's roll-up marker by 18-18 (ruling 8).

## Decisions for the pilot (escalation gate)

None blocks the phase.

1. **U-04.** Confirm 18-14 decision 15 as the contract through an amendment, or ask for the toolbar's counts (about 80 raw bytes, with 449 left).
2. **U-05.** Approve `Column options for {header}` as an amendment, or keep the bare header.
3. **AR-18-05.** Confirm W1 decision 3 (ten pages of 100 per pasted value), or ask for a per-call page budget.
4. **The flagged executor decisions** (B2 deviation 4 and decisions 2, 4 and 5; W1 decision 8 and deviation 1; W2 decision 9; W3 decision 6; E decision 1; F). Two are worth a direct look:
   - **W1 decision 8:** the AI accept's 409 `ASSESSMENT_RISK_LIMIT` reads 16-UI-SPEC :834's general refusal, not X1's `An assessment holds at most 1,000 risks.`, which R4 names. If :798 was meant literally, `riskDecisionRefusal` needs one case.
   - **B2 deviation 4:** an API sentence changed without a ruling (`CSRM assessment edit transition is invalid.` for a person-naming PATCH or create on an assessment with no request).
5. **W1 decision 4** (a withdrawn risk's number reads X2's `{n} isn’t a risk in this assessment.`) may want an amendment.
6. **Group U's decisions 1, 3 to 8** and its note 10 (above).
7. **For notice:** group S's two pre-Phase 18 404 sentences for a missing risk, and W3's note that the other `More risk actions` sheets keep their earlier phases' focus handling.

## Gaps summary

**No gap.** Every success criterion and every counted plan truth holds at `41a45c41`, on the code and on tests that ran: the gate at `6a5b9f1f`, the review groups' and group U's targeted runs, the validation audit at `26e45dfa`, and my web run at HEAD (9,526 passed). The two Criticals of the code review, both silent overwrites, were fixed test-first. The UI review's one BLOCKER (U-01) is fixed, and T-18-81 with S-01 is closed, with lms's two frozen inputs back at their base content.

What remains open is outside the gap list:
- two browser backstops and three UAT checks (Human verification);
- the known limitations above;
- the five deferred items;
- the pilot's decisions;
- the final full gate.

## Final full gate

**Passed on attempt 1, `EXIT=0`,** at `03e7edcf`, in dev mode, through the ruled gate copy (`$S/18-19-T3-verify.sh` with `$S/18-gate-static.ruled.sh`, E-5), run detached from 2026-11-22T16:56:27Z to 18:50:14Z. Its log is `$S/18-post/final-gate-1.log`.

| Step | Result |
|---|---|
| Frozen gate (the ruled copy; E-5's three groups) | `GATE_STATIC_PASSED` |
| `api:check`, typecheck, the semantic style check, lint | passed |
| Web | 335 files, **9,526 passed**, 0 failed |
| Strapi, in full | **6,974 tests: 6,915 passed, 0 failed, 0 cancelled, 59 skipped** (62.8 min) |
| Playwright, both projects, allow-list empty | **399: 359 passed, 0 failed, 0 flaky, 40 skipped** (50.0 min); `allowed=0 listed=0` |
| Clean tree | only the never-stage ledger |

**ROUTE_BYTES:**
- `/app/risks/{documentId}` as the Security Analyst: 270,621 (limit 295,000)
- `/app/requests/{documentId}` as the Requestor: 283,198 (limit 300,000)
- `/app` as the Requestor: 234,359 (limit 300,000)
- `/app/review/assessments/{documentId}` as the Security Analyst: 411,645 (limit 455,000)
- `/app/assessments/{documentId}` as the Requestor: 283,615 (limit 300,000)
- `/app/assessments/{documentId}/history` as the Requestor: 241,479 (limit 300,000)
- `/app/review/assessments/{documentId}/risks` as the Security Analyst: **299,398**, which is 452 bytes above R14's 299,850 floor
- `/app/review/assessments/{documentId}/risks/import` as the Security Analyst: 259,369 (limit 300,000)

**18-19 truth 7 is now verified.** `risk-detail-sheet.test.tsx`'s load-dependent case did not recur, and neither did the Export-note e2e flake that group F fixed.

**What it rested on, as recorded before the run:**
- **18-19 truth 7, the full gate.** It last passed at `6a5b9f1f` (E-10), before the post-execution pass's 212 commits (`git log 6a5b9f1f..HEAD`). This is the one plan truth not counted in the score.
- **The full Strapi suite after B, B2 and S.** Since the gate only targeted selections have run (2,082 to 2,442 tests, the last 2,084 at `26e45dfa`). The last full run was 6,861 passed at `6a5b9f1f`. No backend source has changed since `297703f4` (B2's end) apart from tests.
- **The full Playwright run in both projects after W2 to U.** Only targeted runs have passed since the gate: E's final 117 desktop and 18 mobile, F's 41 three times, and U's 41, 20, 3 and 43. This item covers the pinned specs and every spec no group ran.
- **The frozen `18-gate-static.sh` and `api:check` at the final commit.** The dry runs passed at `25fcc49b` and `26e45dfa`.
- **The route bytes in the gate's own measurement.** U's `perf.sh` shows every route under its limit, the Risks route at 299,401 (449 above R14's floor).
- **One web test to watch:** `risk-detail-sheet.test.tsx`'s load-dependent failure seen once by group U (decision 9).

---

_Verified: 2026-11-23 (local; 2026-11-22T16:52Z), HEAD `41a45c41` (initial verification)_
_Verifier: Claude (gsd-verifier)_
