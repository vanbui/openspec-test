# Chunk C dispositions: 18-16 to 18-19 and 18-VALIDATION (Phase 18 revision, iteration 2)

Written 2026-11-17 in the detached worktree `wt18` (base `48fd2a42`), with code read in the main checkout at `5c5514f8` (17.2-12's latest commit). Five files revised in `$D`: `18-16-PLAN.md`, `18-17-PLAN.md`, `18-18-PLAN.md`, `18-19-PLAN.md`, `18-VALIDATION.md`. Nothing else was written in the worktree; nothing was committed, staged or run beyond read-only commands and `/bin/bash -n`.

**Checks after the edits** (scratch: `$S/phase18-check/rev/chunk-C/`):
- `check.js` (chunk B's checker adapted: forms 1 to 6, 9, 12, 14 to 16 byte for byte, `<files>` equal to `files_modified`, scope notes, the gate's order): 16, 17, 18 and 19 each **OK, 0 issues**.
- `verify plan-structure --ws csrm`: all four **valid, 0 errors, 0 warnings, 3 tasks each**.
- `/bin/bash -n` (bash 3.2.57): all 12 commands **OK** (section 2).
- 18-VALIDATION's per-task map holds exactly the 61 task ids the 19 plans hold (diffed against the plans).
- Backslash-bearing text was written with the Write and Edit tools and checked with `od -c` (single backslashes in form 4's filter, the helper-scope regex and the gate's `tr -d '\r'`).

## 1. Dispositions, finding by finding

### In every plan (16, 17, 18, 19)

- **F-B1 to F-B4 (forms 1 to 6).** Every `<automated>` opens with form 1; every command that runs Playwright, a Strapi test or the Strapi suite runs form 3 right after it and is a background run whose `<fails_when>` opens "the background run's recorded exit (the log's last line) is not `EXIT=0`"; every command ends with form 4; every command that uses the base reads it by form 5's second read. No Windows preamble, `netstat`, `! grep`, top-level `;` or literal `PHASE_18_BASE` passed to git remains (18-19's old :36 read and :185 freeze command are gone: the gate script's `freeze` group does that check).
- **F-W10 (form 16).** `check-semantic-styles.mjs` after every typecheck; 18-19's gate runs `api:check` in form 16's form.
- **F-W11 (form 9).** Each plan's header is form 9 byte for byte, then its reliance list at the code read today; "Stage 3 re-runs" and 18-16's "17.2 is not yet planned" (D-W6) are gone.
- **Hard rules.** Form 2's five bullets open each plan's hard rules, form 15's five follow, then the plan's own bullets.
- **Ruling 4.** 18-16 Task 3, 18-17 Task 3 and 18-18 Task 3 end with form 12's full run and form 14's check (list b, from 18-05 on), in the background; 18-19's gate runs form 12 and list c.
- **F-W23.** 18-17 adds its new modules to `guardedFiles` and re-copies `approved-copy/18-UI-SPEC.md` with the README row in the commit that ships the Overview title; 18-19 wires the approved copy into the guard and adds its import and export modules (below). 18-16 ships no copy; 18-18's new modules sit under `features/risk-table` (18-03's directory entry) and `components/shell` (already a guarded directory).
- **Copy.** Every string is the 18-UI-SPEC body's or its pilot amendments' (items 5, 7, 9 to 11 cited); no new words.
- **Threat ids.** New rows T-18-80 to T-18-87 (the highest in use before was T-18-77).

### 18-16 (wave 14; 11 files)

- **F-B24.** Added `exports-and-imports.spec.ts` (:91 to :105, the `register export @journey` test), `notification-centre.spec.ts` (:622 to :625) and `helpers/response-journey.ts` (`editorRisks` :186 to `dismissSuggestions` :269; imported by the three specs) to the plan's files and tasks, each moved to `openRiskSheet`. Task 2 now holds the three mobile-matched specs; Task 3 holds response-stage, review-and-acceptance, notification-centre and contest-points.
- **Assertion counts (T-18-44).** Recorded before and after in the summary, and each task's verify now fails (`ASSERTION_COUNT_DROPPED`) if a changed file's count of `expect(`, `expectNotFoundForMaya`, `expectApiRefusals`, `expectNoOpenContestPoints`, `expectNoHorizontalOverflow` or `@journey` falls below the base's.
- **`completeRiskForRelease` and the showcase (ruling 19).** Found in the code: the frozen `showcase/02-assessment.spec.ts` imports five exports of `assessment-release.ts` (:2), and `typecheck` compiles it (`tsconfig.json` includes `**/*.ts`). So `completeRiskForRelease(page, index, treatmentAction)` keeps its signature and moves to the sheet internally (it resolves the `index`-th risk of the new `riskNumbersOf`, saves in the sheet, returns to its starting address and checks `Review and submit` there); Task 1's verify checks the five exports exist and typecheck compiles the showcase. The plan says the showcase stays frozen and its breakage is disclosed by record 3.
- **F-W12.** Truths and decisions state each spec's project: the three mobile-matched specs (`playwright.config.ts` :221 to :241) run in both projects, the mobile project only their `@journey` tests (its `grep`, :242); the rest in the desktop project; the journey and 17.2-15's loop at 1440 and 375 inside it. No `testMatch` change. Task 2's targeted run names no project for that reason.
- **The gate's `e2e-helpers` group.** Tasks 1 and 3 check that no helper outside `assessment-release.ts`, `response-journey.ts`, `risk-table-fixtures.ts` and `clipboard.ts` changed since the base; `journey-guards.ts`, `strapi-api.ts`, the showcase, `playwright.config.ts` and the pinned specs stay unchanged.
- **Vacuous negatives (new, T-18-80).** Every absence check that read Bob's card on the Overview (no `Contest`, `Send back`, `Resolve`, `Withdraw`, decision area, `Save risk`) now reads the card in the sheet, so it cannot pass on an Overview without cards after 18-17.
- **17.2's ruling 3.** Every cleanup step, `finally` withdrawal and `expectNoOpenContestPoints` call stays (and is counted).
- **17.2-15's spec and slice** are written against `17.2-15-PLAN.md` and marked re-check (section 3).
- **Link destinations.** The readiness `#risk-` assertions, the review figure and the Register's `Open` link are left to 18-17, which changes them (see 18-17).

### 18-17 (wave 15; 56 files, with a scope note)

- **Ruling 18 (F-B23).** `riskSheetHref({ assessmentId, riskNumber, riskId, part, withdrawn })` in `risk-curation-domain.ts` beside `riskCardId`, with chunk B's destination. Every producer, read today in `$M`:
  - `ai-provenance-domain.ts` :63; `risk-details.tsx` :179; `riskCardHref` in `ai-proposals-section-client.tsx` :187, :228; `review-panel.tsx` :120 through `review-domain.ts` `changedSectionsFigure` (:138 to :145);
  - **found in the code, not in the plan check:** `review/peer-approval.tsx` :110 (`#risk-…`); the readiness rows' `releaseReadinessHref` (`assessment-domain.ts` :117 to :120) through `summarizeReleaseReadiness` (both callers, `review-panel.tsx` :122 and `release-for-response-card.tsx` :73); the editor's `undecidedHref` (:1058);
  - Strapi still serves `risk-{documentId}` and `risk-{documentId}-responses` (readiness; notification hrefs at `request-lifecycle.ts` :372), so the Overview's hash landing (:951 to :958) forwards such a fragment to the sheet, and Risks does the same for a fragment without `risk`;
  - `RISK_FILTER_PARAM` (:261) and `chooseFilter` leave the editor; the Overview redirects `?risks=withdrawn` and `?risks=awaiting` (the `decision` column's two awaiting states) after the gate;
  - 17.2-12's `ContestMarker` (`contest-marker.tsx` :44) replaces the current path with `…#contest-points`; inside the sheet on Risks there is no panel, so it gains an optional `panelPath` that `RiskCard` sets to the Overview (re-check at 17.2's close).
  - `risk-sheet-links.test.ts` greps every shipped module for `#risk-`, `riskCardHref(` and a `#`-prefixed `riskCardId(` outside the helper, `risk-card.tsx` and `risk-detail-sheet.tsx`, and holds the helper's and the forward's cases.
  - The unit tests and e2e assertions that pin the old destinations are listed and changed: `ai-provenance-header.test.tsx`, `risk-details.test.tsx`, `ai-proposals-section.test.tsx`, `review-domain.test.ts`, `review-panel.test.tsx`, `assessment-domain.test.ts`, `release-readiness-summary.test.ts`, `analyst-response-stage.test.tsx`, `contest-acts.test.tsx`; `assessment-release-workflow.spec.ts` :198 to :224, `review-and-acceptance.spec.ts` :295, `risk-curation.spec.ts` :550.
- **F-B21.** `[documentId]/loading.tsx` renders `AssessmentRecordSkeleton` (record-neutral: the header's and the local navigation's frames) from `risk-table-skeleton.tsx`; `RiskTableSkeleton` becomes the grid region alone, because the layout now renders the real header and navigation above the Risks boundary (pilot amendment 11, no new words). The boundary guard's server-module case (:105) names the new import; Task 1's verify checks it.
- **F-W13.** Listed `analyst-route-gate.test.tsx`: its static-title pins (:375, :377) stay true (the gated viewer), and its import of the page by path (:112) moves. Titles per pilot amendment 7; `approved-copy/18-UI-SPEC.md` re-copied with the README row; `approved-copy/10-UI-SPEC.md` :692 left as approved. **Found in the code:** four more tests read the Overview by path (`analyst-assessment-route.test.tsx` :91, :404; `request-context-lines.test.tsx` :131; `ai-inputs-changed.test.tsx` :62, :198; `assessment-editor.test.tsx` :823, :852, :864), and the zod guard lists the Overview's directory (`zod-client-boundary.test.ts` :145) and fails on an unlisted one: all listed and moved.
- **F-W17 (B-W3).** `(record)/layout.tsx` gates before any read and shares 18-05's `readAnalystAssessmentRecord`; the moved page drops its own `cache(getAnalystAssessment)` (:55). Task 1's verify checks the gate's line comes before the read's.
- **Found in the design (decided within the rulings; see section 5):**
  - the layout must not import `'use client'` `assessment-editor.tsx` (the Risks route would carry the editor's graph), so `AssessmentRecordHeader` is its own server module; Task 1 measures (form 14) and checks the layout's imports;
  - Next keeps a layout across child routes, so `RecordLocalNav` (18-05's) takes its current item from `useSelectedLayoutSegment()`; `record-local-nav.tsx` and its test join the plan;
  - the header's actions differ per route, and 18-19's Export needs the table's view, so `record-header-actions.tsx` is a small client slot each route fills;
  - D-27 conflicts with today's released header counts (per-risk implementation lists, page :168 to :175), so the counts come from 18-06's control summary and `releasedAssessmentActions` takes the `Pick` it reads (`assessment-report-model.ts` :133, :171).
- **Ruling 17.** The editor's 455,000 line holds; Task 3 records the Overview's figure for the pilot; Task 3's verify proves `PERFORMANCE_BUDGETS` and `ROUTE_BUDGET_OVERRIDES` equal the base's.
- **F-W21.** The `overview and readiness` describe logs the Overview's height and Tab stops at 1440 and asserts no risk card there; the summary records UI-03's closure for `12-…/deferred-items.md` :9. **F-W19:** the figures at 375 with `expectNoHorizontalOverflow`.
- **17.2-14's history route** stays outside `(record)` with its own server `loading.tsx`: marked re-check.

### 18-18 (wave 16; 14 files)

- **Ruling 16 (F-B20).** `Show as table` (pilot amendment 5) loads `ParticipantRiskTable` through a module-level `next/dynamic` loader; the cards stay first; below 768px the control is absent; the choice is not remembered. Task 1 measures `/app/assessments/{documentId}` before any change (the last segment of its verify, with forms 1 and 3) and stops above 300,000 for a D-24 triage, then measures again in its verify (296,718 after 17.2-11, about 3.3 KB of headroom). The verify checks the view imports nothing of the grid statically.
- **Form 15.** `RouteSkipLinks` moves into `capability-navigation.tsx`, already one of the shell's client modules (`app-shell.tsx` :11), and `route-skip-links.tsx` is dropped, so the shell gains no client module; Task 2's verify checks it. On the participant page `Skip to risks` targets the `Identified risks` heading, since the grid is no longer the first view (section 5, item 3).
- **F-W17 (B-W4).** The grid's Risk number links to `#{riskCardId(documentId)}`; `ReleasedRisk`'s card (:299 to :307, no id today) gains that id and `tabIndex={-1}`, landed with `useHashLanding`. To keep the 3.3 KB headroom, the view writes the id's one form itself rather than importing `risk-curation-domain.ts` (not on the page today), and `released-assessment.test.tsx` asserts it equals `riskCardId`.
- **F-W21 and ruling 15.** The `phones` describe runs in the desktop project at 375 × 812, logs the sheet's form column width, and the summary records UI-02's closure for `12-…/deferred-items.md` :8.
- **17.2-11 to 17.2-13's participant page:** marked re-check.

### 18-19 (wave 17; 22 files, with a scope note)

- **Ruling 2 (F-B6).** Task 3's verify is 17.2-15 Task 3's wrapper (`17.2-15-PLAN.md` :275) adapted: form 1; form 3; form 5 (the read from `18-01-SUMMARY.md`, the tolerant segments tail); `COVERAGE.md` committed; the integrity check of `18-gate-static.sh` and of `18-playwright-allow-list.json` (present at the base, unchanged since, equal in the working tree with carriage returns removed); `bash -c` of the script; `api:check` (form 16); typecheck + style; lint; the web suite; the full Strapi suite; `T0`; form 12's full run (`risk-table-performance.spec.ts` at 150 risks among it); form 14's list c (`f14-c.sh`, byte for byte); the schema file's `update-index`; form 4. One background run; no `;` tail. Its `<fails_when>` names every `GATE_STATIC <group>` in the script's order (and its node tokens), `SEGMENT_MERGE`, form 12's tokens, `ROUTE_BYTES … HEADROOM_FAIL`, each suite and a dirty tree. The checker also verifies the wrapper's order.
- **COVERAGE.md** is committed before the gate runs, and the wrapper checks it in `HEAD`.
- **F-B17.** The import route's `loading.tsx` renders 18-05's server `RiskTableSkeleton`, named in the boundary guard's server-module case.
- **Form 14 (ruling 17).** The import route joins `KEY_ROUTES` at 300,000 in a commit of its own, then Task 1 measures (list c) and stops above it. Its `populated` locator is the `Table` radio group, so a record showing the refusal fails the measurement rather than measuring the wrong page.
- **A-W8.** The inventory regeneration says "settings +0, served +0", runs in the background with its own log, and Task 1's verify proves the non-SCIM count equals lms's pin and that the six risk-table rows name `risk-table-service.ts`.
- **F-W19.** The import flow at 375 × 812 with `expectNoHorizontalOverflow`.
- **F-W23.** `approved-copy/18-UI-SPEC.md` is re-copied with the import copy (§9, §12 X3, amendment 7's import title) and its README row. The guard reads it as `phase18Contract`, and `phase19CopyModules` gains the import page, its boundary, `risk-import-flow.tsx` and a new `risk-table-export-copy.ts`, which holds the export's title, scope sentence and unsaved note so the copy guard reads them in one module. X3 comes from `lib/api/risk-table-refusal-copy.ts`, and Task 2 checks the flow never imports `refusal-copy.ts`.
- **Found in the code:** the zod guard fails on an unlisted page directory, so the import route joins `routesWithoutClientValidation`: the flow is zod-free and reuses only `checkImportFileInBrowser` (no imports) and `import-row-status.tsx`. `list-boundary-scope.test.ts` flags a directory whose page and `loading.tsx` also hold a child route, which `(record)/risks/` becomes, so its known list gains that entry with a reason.
- **Corrected anchors:** `statusPresentation('importRow', …)` does not exist; the row states are `importRowPresentation`, `importRowLabel` and `ImportRowBadge` (`import-row-status.tsx` :23, :39, :44). The page header's Export is placed through 18-17's slot because it needs the table's view.

### 18-VALIDATION.md (F-W16)

Rewritten against the revised plans:
- **The rows.** Every row is the plan's corrected command, as its steps in order, with form 6's background note. The map holds the 61 tasks, among them 18-01 Task 3's form 11 check, 18-15's four tasks, 18-05-05 as the threshold gate, and the 413 proof in 18-07 Task 2 (with iam's test run unedited). The matrix rows sit in the first task of 07, 09 and 10.
- **Commands and runtimes.** The quick run puts `grading:build` first. The runtimes are the latest recorded (full Strapi about 52 min, full Playwright about 37 min; 17.2-PLAN-CHECK :1509 to :1515), plus the gate's estimate.
- **The baselines** are "the pilot's figures at `PHASE_18_BASE`" (form 9), to be filled at the base, with 17.2's base figures shown for reference only.
- **Sampling** follows rulings 4 and 5.
- **The screen-reader pass** is VoiceOver on macOS. The manual list also gains the approvals and the package check.
- **Wave 0** gains the contract delta and its fixture, and the grep test.
- **Status.** `nyquist_compliant: false`, with `nyquist_reason` (no command has run against the base yet), to be set at the re-check after 17.2's close.

## 2. Commands (`rev/chunk-C/cmd-<plan>-<n>.sh`; `/bin/bash -n` under GNU bash 3.2.57)

| Command | Bytes | bash -n | Command | Bytes | bash -n |
| --- | --- | --- | --- | --- | --- |
| cmd-16-1 | 3,679 | OK | cmd-18-1 | 2,580 | OK |
| cmd-16-2 | 2,812 | OK | cmd-18-2 | 1,733 | OK |
| cmd-16-3 | 6,036 | OK | cmd-18-3 | 5,074 | OK |
| cmd-17-1 | 3,743 | OK | cmd-19-1 | 3,893 | OK |
| cmd-17-2 | 1,356 | OK | cmd-19-2 | 1,495 | OK |
| cmd-17-3 | 5,693 | OK | cmd-19-3 (the gate) | 5,885 | OK |

The scratch also holds `check.js` (the adapted checker), `val-extract.js` and `val-rows.txt` (the per-task summaries VALIDATION was built from).

## 3. Re-check at 17.2's close (marked in the plan text)

- **18-16:** 17.2-15's `contest-points.spec.ts`, `expectNoOpenContestPoints` and the journey's third slice. Check their per-risk steps on the Overview (Bob's card marker in PD172-01, his rewrite in PD172-06, cases (3) and (4)), that neither is mobile-matched, and which helpers they import (item 7).
- **18-17:**
  - 17.2-12's final `ContestMarker` placements and props, and whether 17.2-13 to 17.2-15 add a link from a point to its target (it must go through `riskSheetHref`);
  - that 17.2-14's `review/assessments/[documentId]/history/` sits outside `(record)` with a server `loading.tsx`;
  - the boundary guard's final list (:105's server-module entry);
  - the editor's final bytes and form 14's figures (items 1 to 6).
- **18-18:** the participant page as 17.2-11 to 17.2-13 leave it (the `Show` options, the contest markers, the `Contest` control, anything between the heading row and the cards), and the participant route's final bytes (items 4 and 8).
- **18-19:** 17.2-15 Task 3's final wrapper and `17.2-gate-static.sh` (item 12), and form 14's figures and the history route's line (items 3 and 4).
- **18-VALIDATION:** the baselines (item 14), and `nyquist_compliant` itself.

## 4. For other chunks, and copy for the amendment

**For chunk B (or the worker; chunk B's plans are closed):**
- **18-05 and the zod guard (a defect).**
  - `zod-client-boundary.test.ts`'s first case requires every page directory under `app/(app)` to be listed. 18-05 creates `(record)/risks/page.tsx` but does not list the test, so the first web suite after it, 18-11 Task 3's `pnpm --dir apps/csrm test`, fails.
  - 18-05 Task 1 should list the test and add `['/app/review/assessments/{documentId}/risks', '(app)/app/review/assessments/[documentId]/(record)/risks']` to `routesWithoutClientValidation`.
  - 18-17 assumes that entry exists. It moves only the Overview's line (:145), and 18-19 adds the import route's.
- **18-15 and the contest markers' way back.** From 18-15 the sheet renders `RiskCard` with 17.2-12's `ContestMarker`, which navigates to `{current path}…#contest-points`. On the Risks route there is no panel, so a marker clicked in the sheet lands nowhere until 18-17 gives it `panelPath`. No 18-15 test is predicted to click one. If the pilot prefers, 18-15 can take the `panelPath` change instead; 18-17 would then drop `contest-marker.tsx` and `contest-acts.test.tsx`.
- **18-05's `RiskTableSkeleton` and `RecordLocalNav`.** 18-17 changes both files:
  - the skeleton becomes the grid region alone, beside the record-neutral `AssessmentRecordSkeleton`;
  - the navigation takes its current item from `useSelectedLayoutSegment()`.
  - 18-05 can stay as written, since these are 18-17's own edits. Note them so 18-05's own tests are not over-fitted to the header frame.

**For chunk D:**
- 18-CONTEXT (D-06's Overview and the skip link) and 18-PATTERNS, if they describe the record's layout:
  - the shared header is `assessment-record-header.tsx`, never the editor;
  - route actions go through `record-header-actions.tsx`;
  - the participant page's `Skip to risks` targets the `Identified risks` heading (ruling 16).
- 18-RESEARCH and 18-PATTERNS, wherever they name the import flow's row states: it is `import-row-status.tsx`'s `importRowPresentation`, `importRowLabel` and `ImportRowBadge`, not `statusPresentation('importRow', …)`.
- 18-CONTEXT's carried section:
  - Phase 12's UI-02 and UI-03 close by measurement in 18-18 Task 3 and 18-17 Task 3;
  - the frozen showcase's five imports from `assessment-release.ts` keep their signatures (ruling 19).

**Copy for the amendment:** none. Every string my plans use is in the 18-UI-SPEC body or pilot amendments 5, 7, 9, 10 and 11.

## 5. New decisions for the pilot

I decided each of these within the rulings and wrote it into the plans. Please confirm at the re-check.

1. **The record header's actions (18-17, 18-19).** UI-SPEC §1.1 puts the unchanged page header in the shared layout, and §2.2 and §9 put Risks' `Import` and `Export` in that header. Export needs the table's current view, which lives in the client table.
   - **(a) Recommended, and what the plans say:** a small client slot, `record-header-actions.tsx`. The layout's header renders its outlet, the Overview places 19-12's released actions, and the Risks table places `Import` and `Export`. No visible change, and a few hundred bytes of client code on both routes (measured by form 14).
   - **(b)** Put Risks' `Import` and `Export` at the end of the toolbar row. This is simpler, but it moves them out of the header, so it would need a UI-SPEC amendment.
2. **D-27 against the released header's counts (18-17).** Today the Overview reads every risk's implementation list for one figure, the released Export's control count (page :168 to :175).
   - **(a) Recommended, and what the plan says:** sum 18-06's per-risk control summary. `releasedAssessmentActions` takes the `Pick` it reads, and the report route is unchanged.
   - **(b)** Keep the per-risk reads for a released record only. This weakens D-27.
3. **The participant page's skip link (18-18).** With the grid on request (ruling 16), `Skip to risks` cannot target the grid there.
   - **(a) Recommended, and what the plan says:** target the `Identified risks` heading, made focusable, which leads to the cards and `Show as table`. The words are unchanged.
   - **(b)** No skip link on the participant page. UI-SPEC §1.3 names only the Risks route.
4. **18-17's size.** It is 56 files across 3 tasks. The route move reaches six tests and three guards, and ruling 18's producers reach nine unit tests and three specs.
   - Ruling 3 refuses a re-slice, so the plan keeps one scope note.
   - If the pilot prefers a split (for example, ruling 18's links as their own plan after 18-17), that renumbers 18-18 and 18-19 and the gate's references to them.
5. **For information:**
   - the gate wrapper also checks that `COVERAGE.md` is in `HEAD` (the brief's "committed before the gate runs");
   - the import route's `KEY_ROUTES` entry needs a seeded assessment the seeded analyst may edit (the `Table` radio group is its populated locator). If the seed holds none, the measurement fails and the executor reports it.
