---
phase: 18-risk-table-and-spreadsheet-interoperability
plan: 16
subsystem: e2e (every per-risk journey through the Risks route and the detail sheet; shared helpers openRiskSheet, riskRowsOf, riskNumbersOf, sheetRiskForm, openEditorRiskCard), with seven Rule 1 product fixes the moves found (the sheet's refresh read, the grid's stale focus request, toasts inside the open sheet, the Risks route's address through the router, a decided suggestion's state in the sheet, restored focus on a suggestion and on a card, a tall scroll region's keyboard focus) and the TE-06 seed row
tags: [risk-table, detail-sheet, e2e, journeys, helpers, focus, toasts, wcag-2.4.11, seed, budget, tdd]
status: complete
requires: ["18-15"]
provides:
  - "e2e/helpers/assessment-release.ts: openRiskSheet, riskRowsOf, riskNumbersOf, risksPathOf, assessmentIdOf, riskSheetAddress, sheetRiskForm; completeRiskForRelease through the sheet with its signature kept (the showcase's five imports unchanged)"
  - "e2e/helpers/response-journey.ts: editorRisks from the Risks route's rows, editorRiskCard scoped to the open sheet, openEditorRiskCard"
  - "Nine specs and the post-demo journey reach every analyst per-risk surface through the Risks route and its sheet; the Overview keeps the assessment-wide sections"
  - "Seed: RAR-E2E-NAV-PERF-001 (Jane's draft no spec consumes) with its static guard requestor-performance-seed.test.ts (TE-06)"
  - "components/ui/sonner.tsx: one Toaster that portals into a host the open modal names (toastHostRef)"
  - "components/csrm/data-grid.tsx: a pending focus request is dropped once a person moves focus to another control"
  - "components/csrm/horizontal-scroll-region.tsx: a keyboard-focused region starts below the sticky header"
  - "risk-curation/use-risk-withdrawal.ts: landOnRestoredCard holds the restored card's focus until the person acts"
affects: ["18-17 (removes the Overview's cards: no moved spec reads them; the readiness rows' #risk- destinations, the review figure's #risk- and the Register's Open {assessment number} are its to change with their assertions; the showcase still counts the Overview's forms)", "18-18", "18-19 (the gate; the Risks route has 1,454 bytes left)"]
tech-stack:
  added: []
  patterns:
    - "A spec reaches a risk by openRiskSheet (the row's Risk number on the Risks route, else the sheet's ?risk= address) and counts risks by riskNumbersOf; the Overview keeps assessment-wide steps"
    - "An absence check reads the card in the sheet after openRiskSheet has seen the card, so it cannot pass vacuously once the Overview has no cards"
    - "Per-risk Confirm remaining runs in each risk's sheet once its form has rendered; the assessment details' stays on the Overview"
    - "The one Toaster joins the open modal layer by portalling into the host the modal names, so a toast's Undo, Alt+T and Tab work inside the focus trap"
    - "A focus landing that a re-render or a hand-back can undo holds until the person next presses a key or the pointer"
key-files:
  created:
    - apps/csrm/src/lib/performance/requestor-performance-seed.test.ts
    - apps/csrm/src/components/csrm/data-grid.test.tsx
    - apps/csrm/src/features/risk-curation/use-risk-withdrawal.test.ts
  modified:
    - apps/backend/src/bootstrap/seed-assessment-navigation-lifecycle.ts
    - apps/backend/src/bootstrap/seed-request-details.ts
    - apps/csrm/e2e/helpers/assessment-release.ts
    - apps/csrm/e2e/helpers/response-journey.ts
    - apps/csrm/e2e/assessment-release-workflow.spec.ts
    - apps/csrm/e2e/risk-owner-journey.spec.ts
    - apps/csrm/e2e/ai-context-provenance.spec.ts
    - apps/csrm/e2e/risk-curation.spec.ts
    - apps/csrm/e2e/exports-and-imports.spec.ts
    - apps/csrm/e2e/response-stage.spec.ts
    - apps/csrm/e2e/review-and-acceptance.spec.ts
    - apps/csrm/e2e/notification-centre.spec.ts
    - apps/csrm/e2e/contest-points.spec.ts
    - apps/csrm/e2e/risk-table.spec.ts
    - apps/csrm/src/components/csrm/data-grid.tsx
    - apps/csrm/src/components/csrm/horizontal-scroll-region.tsx
    - apps/csrm/src/components/csrm/horizontal-scroll-region.test.tsx
    - apps/csrm/src/components/ui/sonner.tsx
    - apps/csrm/src/features/ai-assistance/ai-control-suggestions.tsx
    - apps/csrm/src/features/ai-assistance/ai-control-suggestions.test.tsx
    - apps/csrm/src/features/risk-curation/use-risk-withdrawal.ts
    - apps/csrm/src/features/risk-table/risk-detail-sheet.tsx
    - apps/csrm/src/features/risk-table/risk-detail-sheet.test.tsx
    - apps/csrm/src/features/risk-table/risk-table.tsx
    - apps/csrm/src/features/risk-table/risk-table-views.test.tsx
decisions:
  - "18-16: specs reach a risk through openRiskSheet and count risks with riskNumbersOf; absence checks read the card in the sheet; the Overview keeps assessment-wide sections, and link destinations stay for 18-17"
  - "18-16: the one Toaster portals into a host the open modal sheet names (W-2 defect 1 option (a)), so Undo, Alt+T and Tab work over the sheet with X-13's modal frame kept"
  - "18-16: the Risks route writes its address (X-10 view and ?risk=) through router.replace with scroll false (W-3 option (a), 16-15's rule), so an act never scrolls the page behind the sheet"
  - "18-16: a focus landing that can be undone by a re-render or a toast's hand-back (a grid's pending request, a restored suggestion, a restored card) yields only to a person's own move"
  - "18-16: a keyboard-focused scroll region taller than the space below the sticky header starts below it (WCAG 2.4.11), measured in Chrome"
metrics:
  duration: "about 255 min over five executor sessions (2026-11-21T11:14Z to 2026-11-21T16:11Z, about 297 min wall time)"
  completed: 2026-11-22
actuals:
  tokens: 46763
  tasks: 3
  commits: 27
---

# Phase 18 Plan 16: Journeys through the risk table Summary

**Every journey Phases 12 to 17.2, 19 and 19.1 built now reaches each risk through the assessment's Risks route and its detail sheet (`openRiskSheet`, `riskNumbersOf`), with every behaviour assertion kept and no assertion count below the base. Moving them found seven product defects in 18-15's sheet and its neighbours, each fixed test-first and measured under E-1. The full suite passes against the empty allow-list (339 passed, 0 failed, 0 flaky, 40 skipped), and every key route is within its limit (the Risks route 1,454 bytes below 300,000).**

## Commits (branch `csrm`)

| # | SHA | Subject | Gate |
| --- | --- | --- | --- |
| 1 | `4404f4c8` | test(18-16): give the Requestor's Home work no spec consumes | RED (TE-06) |
| 2 | `d6100edf` | test(18-16): read the Requestor draft's reconcile call past its filter | RED, test correction |
| 3 | `601b5f73` | fix(18-16): seed a Requestor draft for the Home's performance check | GREEN (TE-06) |
| 4 | `0c8c727e` | test(18-16): the detail sheet reads its risk again when the page refreshes | RED (Rule 1) |
| 5 | `87c9f6b8` | fix(18-16): read the detail sheet's risk again when the page refreshes | GREEN |
| 6 | `5a5913ba` | test(18-16): reach risks through the table in the release spec and the journey | Task 1 (tracer) |
| 7 | `645eed12` | test(18-16): a grid's focus request never takes focus from a control chosen since | RED (W-2 defect 2) |
| 8 | `2f250391` | fix(18-16): a grid's focus request never takes focus from a control chosen since | GREEN |
| 9 | `f2cd0bb2` | test(18-16): a toast's Undo works over the open detail sheet | RED (W-2 defect 1) |
| 10 | `a496f57e` | test(18-16): read the toast case's own Undo, in one tree, outside the toast region | RED, test correction |
| 11 | `8b510d3b` | fix(18-16): toasts render inside the open detail sheet, so Undo works over it | GREEN |
| 12 | `2f210df5` | test(18-16): an act in the sheet, and its Undo, keep the page behind the sheet in place | RED (W-3) |
| 13 | `5c1772e4` | test(18-16): close the place case's sheet by its own Close | RED, test correction |
| 14 | `ea6e47a5` | fix(18-16): move the Risks route's address through the router, so an act keeps the page in place | GREEN |
| 15 | `b341c0dd` | test(18-16): a suggestion decided in the sheet moves at once | RED (Rule 1) |
| 16 | `7e626603` | fix(18-16): a suggestion decided in the sheet moves at once, so focus lands on its row | GREEN |
| 17 | `99b48299` | test(18-16): reach Phase 12, 16 and 19 risk surfaces through the sheet | Task 2 |
| 18 | `47207a06` | test(18-16): Undo lands focus on the restored suggestion once it is back | RED (Rule 1) |
| 19 | `13eb9e14` | test(18-16): open the AI proposals sheet at 375 once the Overview takes the press | Task 2 spec fix |
| 20 | `36ce436d` | test(18-16): give the restored-focus cases a suggestion state the schema holds | RED, test correction |
| 21 | `ed7ba039` | fix(18-16): Undo lands focus on the restored suggestion once it is back | GREEN |
| 22 | `3b3b78c0` | test(18-16): reach response, acceptance, notification and contest risk surfaces through the sheet | Task 3 |
| 23 | `685c4153` | test(18-16): a keyboard-focused scroll region taller than the space below the header starts below it | RED (Rule 1, full run 1) |
| 24 | `7a11b2aa` | refactor(18-16): name the restored card's landing so it can be tested on its own | refactor (no behaviour change) |
| 25 | `94378cc3` | test(18-16): the restored card keeps focus when the sheet renders it again or a toast hands focus back | RED (Rule 1, full run 1) |
| 26 | `bc936a78` | fix(18-16): a keyboard-focused scroll region taller than the space below the header starts below it | GREEN |
| 27 | `e644abe1` | fix(18-16): the restored card keeps focus when the sheet renders it again or a toast hands focus back | GREEN |

## What was built

- **The helpers (Task 1).**
  - `assessment-release.ts`:
    - `openRiskSheet(page, { assessmentDocumentId, riskNumber, withdrawn })` presses the row's Risk number on the Risks route (the grid's row header from 768px, the phone card's number below), or else goes to `?risk=` (with `show=withdrawn&`). It returns the dialog named by the risk number once its card has loaded, or an already open sheet as it is.
    - `riskRowsOf` and `riskNumbersOf` read the active rows through the DOM in the table's default order. `sheetRiskForm` returns the form that saves the risk.
    - `completeRiskForRelease` keeps its signature and works in the sheet. Started from the Risks route, it returns to the Overview, where `Review and submit` lives.
    - The other four showcase imports are unchanged, and typecheck still compiles the frozen showcase.
  - `response-journey.ts`:
    - `editorRisks` reads the Risks route's rows and proves, on the first sheet, that a row's id is its card root.
    - `editorRiskCard` scopes to the card in the open sheet, and `openEditorRiskCard` opens the sheet first.
- **The specs.** The plan's nine specs and the post-demo journey:
  - **Task 1:** the release spec, and the journey's 17, 17.1 and 17.2-15 slices.
    - `recommend`, `expectNoDecisionArea` and `expectBobCannotContest` read the card in the sheet.
    - Every contest-point cleanup is kept. `JOURNEY_SLICE_BUDGETS_MS` is unchanged, and no slice exceeded it.
  - **Task 2:** the AI, curation and export specs.
    - The AI spec follows W-1 item 2: each risk is checked in its own sheet, the facts are aggregated, and the Confirm heights are asserted once.
    - `PH16_UNDO_KEEPS_PLACE` follows W-1 item 1, rewritten against the Risks route's `Show`.
  - **Task 3:** the response, acceptance, notification and contest specs.
    - Moved to the sheet: the read-only check while a round is open, Riley's response decision, each risk's completion, ratings and executive approver, SC1's and SC3's edits and their card marks, the suggestions read, the planned and interim controls, the removed control, the withdrawn risk, and CP9's rework.
    - `Confirm remaining` runs per sheet for each risk. The assessment details' stays on the Overview.
  - Participant pages, the point sheet at `#point-{k}`, the round panels and the release steps are unchanged. So are the link-destination assertions: the readiness rows' `#risk-`, the review figure's `#risk-` (:295) and the Register's `Open {assessment number}`.
- **The seed (TE-06).** `RAR-E2E-NAV-PERF-001` is a Jane draft that no spec consumes, with its static guard. It keeps the Requestor's Home work for `performance.spec.ts` whatever order the specs run in.
- **The product fixes** that the moves found, each test-first and measured under E-1:
  1. The sheet reads its risk again when the page refreshes (87c9f6b8).
  2. A grid's pending focus request yields to a control a person chose since (2f250391).
  3. The one Toaster portals into the open sheet (8b510d3b).
  4. The Risks route's address moves through the router with `scroll: false` (ea6e47a5).
  5. A suggestion decided in the sheet takes its state at once (7e626603).
  6. A restored suggestion row takes focus when it renders (ed7ba039).
  7. A keyboard-focused tall scroll region starts below the header (bc936a78), and the restored card holds its focus until the person acts (e644abe1).

## Verifies

Each `<automated>` was extracted byte for byte with `$S/18-16-make-verifies-e5.js` into `$S/18-16-T<k>-verify.plan.sh` and copied to `-verify.sh`.

**Ruling E-5.** Each task's verify carries form 5's `segments` check once, and each copy took the two-segment substitution once:
- T1: plan and copy as recorded at Task 1.
- T2: plan `749a40ebf2e7faa3`, copy `021c8780ab6ba34e`.
- T3: plan `800bae07cd8d4170`, copy `9c1be9df010e5618`.

Before each run, the scripts were re-extracted into `$S/18-16-reext`, `reext4`, `reext5` and `reext6`, and `cmp` showed each identical. The three split diffs (`$S/18-16-T{1,2,3}-ruling-E5.diff`, 1,300 bytes each) are identical and show only this change:

```
10,11c10,22
< MR="$(git rev-list --merges "$BASE"..HEAD)"
< ( for M in $MR; do ok=; PS="$(git rev-list --parents -n 1 "$M")" || exit 1; for P in ${PS#* }; do if git merge-base --is-ancestor "$BASE" "$P"
---
> PAUSE=$(grep -oE '^PHASE_18_PAUSE=[0-9a-f]+' .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-PLAN-CHECK.md | cut -d= -f2 | head -n 1)
> test -n "$PAUSE"
> git cat-file -e "$PAUSE^{commit}"
> RESUME=$(grep -oE '^PHASE_18_RESUME_BASE=[0-9a-f]+' .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-PLAN-CHECK.md | cut -d= -f2 | head -n 1)
> test -n "$RESUME"
> git cat-file -e "$RESUME^{commit}"
> git merge-base --is-ancestor "$BASE" "$PAUSE"
> test -z "$(git rev-list --merges "$BASE".."$PAUSE")"
> test "$(git rev-parse "$RESUME^1")" = "$(git rev-parse "$PAUSE")"
> test -z "$(git diff --name-only "$PAUSE" "$RESUME" -- | grep -v -E '^(\.planning/workstreams/lms/|apps/backend/src/middlewares/lms-video-upload-body\.ts$|apps/backend/tests/lms-video-upload-body\.unit\.test\.ts$)')"
> git merge-base --is-ancestor "$RESUME" HEAD
> MR="$(git rev-list --merges "$RESUME"..HEAD)"
> ( for M in $MR; do ok=; PS="$(git rev-list --parents -n 1 "$M")" || exit 1; for P in ${PS#* }; do if git merge-base --is-ancestor "$RESUME" "$P"
```

| Verify | Exit | Counts | Duration |
| --- | --- | --- | --- |
| Task 1, on `5a5913ba`, detached (`$S/18-16-T1.log`) | **EXIT=0** | Base read with E-5 passed, and no count dropped. Typecheck (with the frozen showcase) and the style check clean. Seed guard: 3 passed. `grading:build` and tsc passed. The four seed integration files: 22 passed, 0 failed, 0 skipped (79.6 s). Release spec and journey (desktop): 3 passed (5.5 min). TE-06 proof (`questionnaire-workflow` and `performance`): 16 passed (1.7 min). Clean tree. | about 9 min |
| Task 1's tracer gate | — | The verify's own end-to-end run on the committed tree served as the gate (decision 4) | — |
| Task 2 attempt 1, on `99b48299` (`$S/18-16-T2.attempt1.log`) | **EXIT=1** | 27 passed, 2 failed: Undo-of-Add focus at desktop (fixed in ed7ba039), and `openProposals` at 375 (fixed in 13eb9e14) | 7.5 min |
| Task 2 attempt 2, on `ed7ba039` (`$S/18-16-T2.log`) | **EXIT=0** | 30 passed, 0 failed, 0 skipped (15 desktop, 15 mobile `@journey`). Typecheck and style check clean. | 7.7 min |
| Task 3 attempt 1, on `3b3b78c0` (`$S/18-16-T3.attempt1.log`) | **EXIT=1** | Scope and count checks passed, and typecheck and style check clean. Full run: `E2E expected=337 unexpected=2 flaky=0 skipped=40 allowed=0 listed=0` (49.2 min). The two `NOT_ALLOWED` tests: `desktop \| accessibility.spec.ts \| focus is never obscured and text reflows`, and `mobile \| risk-curation.spec.ts \| PH16_UNDO_KEEPS_PLACE @journey` (deviations 9 and 10). The route check did not run. | about 52 min |
| Task 3 attempt 2, on `e644abe1` (`$S/18-16-T3.log`) | **EXIT=0** | Base read with E-5 passed. No `ASSERTION_COUNT_DROPPED`, no `Identified Risks`, and the helper scope, showcase, config, pinned-spec, `journey-guards` and `strapi-api` checks passed. Typecheck and style check (0 violations) clean. Full run (form 12, both projects): `E2E expected=339 unexpected=0 flaky=0 skipped=40 allowed=0 listed=0` (49.2 min). Every `ROUTE_BYTES` line is within its limit (below). Clean tree. | 49.3 min (15:21:44Z to 16:11:03Z) |

The full run's count: 18-15's was 338/0/0/40 (378 tests). This plan's is 339/0/0/40 (379 tests): one more, the place case that W-3 added to `risk-table.spec.ts` (`detail sheet` block, desktop project). No test was removed or skipped.

## Assertion counts (base `b33e46cb` → now)

| File | `expect(` | Other counted helpers |
| --- | --- | --- |
| `helpers/assessment-release.ts` | 27 → 33 | none at the base |
| `helpers/response-journey.ts` | 67 → 68 | `expectNoHorizontalOverflow` 2 → 2 |
| `assessment-release-workflow.spec.ts` | 127 → 128 | `expectNoHorizontalOverflow` 11 → 12 |
| `risk-owner-journey.spec.ts` | 217 → 217 | `expectNotFoundForMaya` 3 → 3, `expectApiRefusals` 2 → 2, `expectNoOpenContestPoints` 2 → 2, `expectNoHorizontalOverflow` 14 → 14, `@journey` 2 → 2 |
| `ai-context-provenance.spec.ts` | 83 → 87 | `@journey` 1 → 1 |
| `risk-curation.spec.ts` | 105 → 113 | `@journey` 4 → 4 |
| `exports-and-imports.spec.ts` | 150 → 151 | `@journey` 11 → 11 |
| `response-stage.spec.ts` | 51 → 51 | `expectNotFoundForMaya` 2 → 2, `expectApiRefusals` 2 → 2, `@journey` 1 → 1 |
| `review-and-acceptance.spec.ts` | 106 → 107 | `@journey` 1 → 1 |
| `notification-centre.spec.ts` | 166 → 168 | `expectNoHorizontalOverflow` 5 → 5, `@journey` 18 → 18 |
| `contest-points.spec.ts` | 97 → 99 | `expectNoOpenContestPoints` 3 → 3, `expectNoHorizontalOverflow` 9 → 9, `@journey` 2 → 2 |

Helpers with 0 → 0 are omitted. No spec names the `Identified Risks` region. `risk-table.spec.ts` gained one case; it is not in a task's count list.

## Suite runs

| Run | Result | Duration |
| --- | --- | --- |
| **Task 1** | | |
| Seed guard RED, then the corrected RED, then GREEN (`$S/18-16-T1-red.log`, `-green.log`) | RED; GREEN 3 passed | about 1 s |
| Sheet refresh RED/GREEN (`$S/18-16-sheet-red.log`, `-green.log`) | risk-table units 13 files, 365 passed | about 10 s |
| Diagnostic pre-runs 1 and 2 (`$S/18-16-T1-pre.run{1,2}.log`, not scored) | 3 failed; then 1 passed and 2 failed | — |
| E-1 with the release spec and journey (`$S/18-16-E1-sheet.log`) | performance 15 passed; 3 passed | 1.5 + 5.5 min |
| **Task 2 and its defects** | | |
| `data-grid.test.tsx` RED; `src/components` and `risk-table` GREEN | 1 failed, 1 passed; 39 files, 765 passed | 8.5 s |
| `risk-detail-sheet.test.tsx` RED, re-RED, GREEN | 3 failed, 11 passed (twice); 14 passed | about 1 s |
| Five areas after 8b510d3b | 95 files, 1,645 passed | 12.2 s |
| E-1 runs (`$S/18-16-E1-grid.log`, `-toast.log`, diagnostic) | performance 15 passed each; the diagnostics failed as expected | 1.5 min + |
| Scroll diagnostics (`$S/18-16-diag-scroll.log`, `-scroll2.log`, instrumented, not scored) | 1 failed each (expected) | about 3 min |
| Place case RED; E-1 place run (`$S/18-16-E1-place.log`); GREEN | 1 failed; performance 15 passed, then 22 passed and 1 failed (the Close locator, fixed in 5c1772e4); 1 passed | 2.4 s; 1.5 + 1.8 min; 44 s |
| vitest `risk-table` before and after the router mock fix | 5 failed, 363 passed; then 368 passed | about 10 s |
| Six areas after each Task 2 GREEN | 115 files, 2,510 passed; 108 files, 2,336 passed; 115 files, 2,513 passed | about 25 s |
| AI and curation diagnostics, runs 1 and 2 (`$S/18-16-T2-diag2.run1.log`, `-diag2.log`) | 2 passed, 2 failed, 1 did not run; then 4 passed, 1 failed | 3.7, 3.9 min |
| `risk-detail-sheet` suggestion RED/GREEN; `ai-control-suggestions` RED/GREEN | 1 failed, 14 passed / 15 passed; 1 failed, 21 passed / 22 passed | about 1 s |
| E-1 with the AI spec (`$S/18-16-E1-suggest.log`) and AI with curation (`$S/18-16-E1-restore.log`; its first launch failed its build, `.typeerror.log`, unscored) | performance 15 passed; 1 passed; then performance 15 passed and 10 passed | 1.5 + 2.2 min; 1.5 + 6.8 min |
| **Task 3** | | |
| Targeted pre-run of the four specs, desktop (`$S/18-16-T3-pre.log`) | 37 passed, 0 failed | 14.4 min |
| Geometry diagnostics on My requests (`$S/18-16-diag-a11y.run1.log`, `.run2.log`, `.log`; a throwaway spec, deleted, never committed; one launch failed to load, `.syntax.log`) | as built: Tab 9's region at top 54, height 847, under a 64px header. `scroll-margin` (top or bottom, any value) changed nothing, and `scroll-padding-bottom` made it worse. A synchronous focus correction gave top 64; `setTimeout(0)` and `requestAnimationFrame` corrections lost the race to the test's read. | about 4 min each |
| `horizontal-scroll-region.test.tsx` RED (`$S/18-16-region-red.log`) | 1 failed, 9 passed | about 1 s |
| `use-risk-withdrawal.test.ts` RED (`$S/18-16-restore-red.log`) | 2 failed, 1 passed | about 1 s |
| Both GREENs (`$S/18-16-region-restore-green.log`) | 2 files, 13 passed | about 1 s |
| Seven areas after the GREENs (`$S/18-16-units-after-fix.log`): components, risk-curation, risk-table, assessments, requests, risks, reports | 119 files, 2,628 passed, 0 failed | 25.3 s |
| E-1 before the GREENs, with both failures rerun (`$S/18-16-E1-fix.log`) | performance 15 passed (1.5 min); then accessibility `focus is never obscured` desktop, and `PH16_UNDO_KEEPS_PLACE` desktop and mobile: 3 passed (1.7 min) | about 8 min with builds |

Typecheck was clean, and the style check reported 0 violations, after every GREEN and inside every verify. No Strapi source changed after Task 1, so no Strapi suite ran after it. Task 1's targeted Strapi files are above (form 6's substitution: the four seed integration files that read the fixture).

## Route bytes

E-1 measured every form 14 route, with `/app/risks`, in a scratch build of the working tree before each web GREEN.

| Route | Limit | T1 E-1 | Before 2f250391 | Before 8b510d3b | Before ea6e47a5 | Before 7e626603 | Before ed7ba039 | Before bc936a78/e644abe1 | Final (Task 3 verify) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/app/review/assessments/{documentId}/risks` | 300,000 | 298,110 | 298,153 | 298,279 | 298,427 | 298,430 | 298,432 | 298,550 | 298,546 |
| `/app/risks` | (not in form 14) | 295,249 | 295,246 | 295,377 | 295,380 | 295,378 | 295,378 | 295,494 | — |
| `/app/requests/{documentId}` | 300,000 | 282,941 | 282,940 | 283,071 | 283,076 | 283,070 | 283,072 | 283,072 | 283,070 |
| Editor `/app/review/assessments/{documentId}` | 455,000 | 410,693 | 410,697 | 410,823 | 410,823 | 410,827 | 410,906 | 411,190 | 411,192 |
| `/app/risks/{documentId}` | 295,000 | 270,928 | 270,923 | — | 271,059 | 271,057 | 271,056 | 271,056 | 271,054 |
| `/app` (Requestor) | 300,000 | 234,052 | 234,049 | — | — | — | — | 234,180 | 234,180 |
| `/app/assessments/{documentId}` | 300,000 | 283,043 | 283,038 | — | — | — | — | 283,171 | 283,173 |
| `/app/assessments/{documentId}/history` | 300,000 | 241,134 | 241,129 | — | — | — | — | 241,260 | 241,261 |

`ROUTE_BYTES` from the Task 3 verify (form 14 with the Risks route):

```
ROUTE_BYTES /app/risks/{documentId} as the Security Analyst: 271054
ROUTE_BYTES /app/requests/{documentId} as the Requestor: 283070
ROUTE_BYTES /app as the Requestor: 234180
ROUTE_BYTES /app/review/assessments/{documentId} as the Security Analyst: 411192
ROUTE_BYTES /app/assessments/{documentId} as the Requestor: 283173
ROUTE_BYTES /app/assessments/{documentId}/history as the Requestor: 241261
ROUTE_BYTES /app/review/assessments/{documentId}/risks as the Security Analyst: 298546
```

The last two fixes cost the Risks route 118 bytes. `horizontal-scroll-region.tsx` is on every route that lists a table, and the restored card's settle is in the on-demand sheet and the editor. The final run reads 298,546, so 1,454 bytes are left for 18-17 to 18-19.

## Rulings and worker decisions carried

- **E-1:** measured before each web GREEN (above); every route was within its limit each time. One E-1 build measured the tree with both of Task 3's last fixes before either GREEN was committed (decision 13).
- **E-5:** every verify took the substitution (above).
- **Playwright:** the allow-list stays empty. `18-gate-static.sh`, `18-playwright-allow-list.json` and `apps/csrm/playwright.config.ts` are unchanged.
- **Copy:** no user-facing string was added or changed.
- **Worker decisions, pending the pilot's confirmation:**
  - **W-1 item 1** (`PH16_UNDO_KEEPS_PLACE` on the Risks route), built. The mapping from the original:
    - `not.toHaveURL(/risks=/)` becomes `/show=/`;
    - "Active keeps focus" is read on the Risks route's `Show`;
    - the restored card's focus and its actions in view are read in the sheet's card;
    - "the page never scrolls to its top" reads the page behind the sheet, in a 400px-tall window, with a guard that the page is scrolled before the act;
    - `[data-risk-show]` not remounted becomes `[data-risk-sheet]` and the grid not remounted.
  - **W-1 item 2** (the AI spec per sheet), built.
    - `PH12_C1_TWO_RISKS_ONE_TYPE` is read from each sheet's `Risk type`.
    - The Confirm heights are collected sheet by sheet and asserted once. The `Suggested by AI` headings are summed, and `expectAccessible` and `expectUniqueLandmarks` run per sheet.
    - The AI generation header, What the AI used, Review and submit and the release stay on the Overview (UI-D15).
  - **W-2, defect 1, option (a):** the toaster joins the open sheet (8b510d3b), with X-13's modal frame kept.
  - **W-2, defect 2:** a Rule 1 fix in the grid (2f250391).
  - **W-3, option (a):** the scroll finding is a Rule 1 product fix (ea6e47a5). The page behind the sheet keeps its place.

## Decisions (executor decisions, pending the pilot's confirmation)

1. **The TE-06 row** is `RAR-E2E-NAV-PERF-001`, `Requestor Home performance check draft`: Jane's draft, criticality Moderate, a reception visitor kiosk in its details. It is fixture data under `csrmUatFixturesEnabled`, and no e2e file names it.
2. **`openRiskSheet` clicks the row's Risk number** rather than pressing Enter. The grid's focus state follows mousedown, so a scripted Enter can act on a stale tab stop; `risk-table.spec` proves Enter. A sheet already open on the risk is returned with its unsaved input.
3. **`completeRiskForRelease` started from the Risks route returns to the Overview**, where `Review and submit` lives.
4. **Task 1's tracer gate** is its own verify on the committed tree.
5. **Defect 1's mechanism:** the single Toaster portals into a host the open sheet names. The alternatives were rejected: pausing the trap needs `@radix-ui/react-focus-scope` directly, a new dependency, and stopping its listeners breaks S1's pause-on-focus. A press in `[data-sonner-toaster]` is never an outside press for the sheet.
6. **The grid drops a pending focus request** once focus moves to another control outside it. This is the general rule, not a Risks-route case.
7. **W-3's fix is 16-15's rule** applied to the Risks route: every address write goes through the router with no scroll, at the cost of one page read per change.
8. **The sheet applies a decided suggestion's state locally**, as the Overview does.
9. **`focusLastPageControl` skips a modal's focus guards** (`[data-radix-focus-guard]`): a guard is a sentinel, not a control. D8's three assertions are unchanged. If the pilot reads this as changing what D8 proves, it is the one place to look.
10. **A restored suggestion row that returns late takes focus**, unless focus has moved to another control since.
11. **The AI journey's timeout is 900,000 ms**, because every risk check opens a sheet. In the curation, AI and notification journeys, the assessment details' `Confirm remaining` stays on the Overview, and each risk's runs in its own sheet once its form has rendered.
12. **Absence checks and suggestion reads wait for the sheet's content.** Where a moved check reads the absence of `Save risk` (response-stage's round-open check) or counts suggestions (review-and-acceptance SC4, contest-points), it first proves the card loaded (`openEditorRiskCard`) or that the `Risk statement` field rendered. A count therefore cannot read an unloaded sheet.
13. **One E-1 build measured both of Task 3's last fixes** before either GREEN commit. The A-only state of `bc936a78` is at most the measured figure.
14. **The tall scroll region's correction is synchronous in its focus handler and keyboard-only (`:focus-visible`).** This was measured in Chrome: deferred corrections lose the race with the read that follows the Tab press, and CSS `scroll-margin` has no effect on this scroll. A pointer press inside a long table never moves the page.
15. **The restored card holds its focus** against re-renders and a toast's hand-back until the person next presses a key or the pointer, for at most 4 s. This follows the same rule as decisions 6 and 10. It is shared with the Overview, where it changes nothing a person does.
16. **In SC1 (review-and-acceptance), the card's `Changed since review` mark is read in the sheet after the panel's checks and the Overview's axe scan,** instead of between the panel's checks. Every assertion is kept, and the Overview is loaded afresh rather than reloaded after the sheet's save.

## Deviations from Plan

### Auto-fixed Issues

1. **[Rule 1, bug] The detail sheet never showed a completed residual reassessment or rewrite** (0c8c727e, 87c9f6b8). The sheet now reads its risk again on a page refresh. `risk-detail-sheet.tsx` is outside `files_modified`.
2. **[Rule 1, test] The TE-06 guard's regex** did not step over the filter's `$eq` object (d6100edf).
3. **[Rule 1, bug] W-2 defect 2: choosing `Show` didn't keep focus** (645eed12, 2f250391). The fix is in `data-grid.tsx` and its new test.
4. **[Rule 1, bug] W-2 defect 1: a toast's Undo couldn't be pressed, Tab-reached or announced over the modal sheet** (f2cd0bb2, a496f57e, 8b510d3b). The fix is in `sonner.tsx` and `risk-detail-sheet.tsx`. a496f57e corrects the RED's harness, which stayed RED against the old source.
5. **[Rule 1, bug] W-3: an act in the sheet scrolled the page behind it to its top** (2f210df5, 5c1772e4, ea6e47a5). The cause was the native `history.replaceState`, which Next 16.3.6 syncs as a restore. The fix is in `risk-table.tsx`, with the views test's router mock and a new `risk-table.spec.ts` case.
6. **[Rule 1, bug] A suggestion decided in the sheet didn't move at once** (b341c0dd, 7e626603).
7. **[Rule 1, bug] Undo's restored suggestion missed its focus** when a read still in flight showed it decided (47207a06, 36ce436d, ed7ba039). The fix is in `ai-control-suggestions.tsx`, shared with the Overview. 36ce436d corrects the RED, which used a state the schema doesn't hold.
8. **[Rule 1, test] Task 2 spec fixes after its commit:** at 375, `openProposals` uses `openWith` (13eb9e14). Before the commit, the curation journey's per-sheet loop learned to wait for the form, and the AI journey to skip focus guards.
9. **[Rule 1, bug] Full run 1: a keyboard-focused scroll region taller than the space below the sticky header landed with its top under the header** (WCAG 2.4.11; 685c4153, bc936a78).
   - TE-06's seed row (commit 3) gave Jane 12 requests. At 1440×900 her My requests region is 847px tall, and Chrome aligned its end edge, leaving the top at 54px under the 64px header.
   - The defect is in the product: it would meet any Requestor with that many rows.
   - The fix is in `horizontal-scroll-region.tsx`, outside `files_modified`. `accessibility.spec.ts` is not a pinned spec, and it is unchanged.
10. **[Rule 1, bug] Full run 1: on mobile, Undo's restored card lost its focus to the sheet's own frame** (`PH16_UNDO_KEEPS_PLACE`; 7a11b2aa, 94378cc3, e644abe1).
    - It is intermittent: the test passed in Task 2's verify and in E-1 runs.
    - The fix is in `use-risk-withdrawal.ts`, outside `files_modified`. 7a11b2aa only exports the landing under a name, so the RED compiles.
11. **[Rule 3] `$S/node24.sh` vanished mid-session in the fourth session** and was recreated the same way. The machine-wide default is unchanged.

### Other deviations

- **TE-06's order:** Playwright ran `performance.spec.ts` before `questionnaire-workflow.spec.ts` (file-name order). Both pass together on the new seed, and the static guard makes Jane's Home work independent of the order.
- **Drift:** the plan's line numbers are `5c5514f8`'s. Code was located by identifier: in `contest-points.spec.ts`, the `Identified Risks` reads were at :98 and :131, and in `notification-centre.spec.ts`, `draftsAndSubmitsAssessment` was at :617.
- **Outside `files_modified`:** the product files of deviations 1, 3 to 7, 9 and 10, and `risk-table.spec.ts`, all Rule 1. The e2e helpers stayed within the gate's four (Task 3's verify checks this).

## TDD Gate Compliance

Every product fix has its `test(...)` RED commit before its `fix(...)` GREEN commit: 4404f4c8 then 601b5f73; 0c8c727e then 87c9f6b8; 645eed12 then 2f250391; f2cd0bb2 then 8b510d3b; 2f210df5 then ea6e47a5; b341c0dd then 7e626603; 47207a06 then ed7ba039; 685c4153 then bc936a78; 94378cc3 then e644abe1. Each RED was run against the unfixed source and failed for its reason.

## Deferred Issues

None.

## Known Stubs

None. The plan adds no UI.

## Threat Flags

None. No new endpoint, auth path or schema. T-18-44, T-18-80 and T-18-81 are mitigated:
- the count checks pass;
- every absence check reads the loaded sheet;
- every contest-point cleanup and `expectNoOpenContestPoints` call stays, and only the gate's four helpers changed.

## Self-Check: PASSED
