---
phase: 18-risk-table-and-spreadsheet-interoperability
plan: 17
subsystem: web (the analyst's assessment record as two routes under one gated layout, Overview and Risks; the Overview's Risks section and readiness links into the table's cells; every link into a risk through riskSheetHref; the old addresses forwarded; the specs for the split), with the Rule 1 fixes the split found (three sheet defects, W-5's kept card, the hash landing after a handled click, Open {risk number}, the Risks section's pause line)
tags: [risk-table, overview, record-layout, local-navigation, readiness, figures, links, forwarding, hash-landing, e2e, budget, tdd]
status: complete
requires: ["18-05", "18-06", "18-12", "18-14", "18-15", "18-16"]
provides:
  - "(record)/layout.tsx: one gate, one cached read, AssessmentRecordHeader and RecordLocalNav (Overview, Risks ({n})) over both routes; the Overview at (record)/page.tsx; [documentId]/loading.tsx renders the record-neutral AssessmentRecordSkeleton"
  - "record-header-actions.tsx: RecordHeaderActionsProvider, RecordHeaderActionsOutlet, RegisterRecordHeaderActions (and RegisterRecordHeaderStatus)"
  - "risks-summary.tsx: RisksSummary, the Overview's Risks section (figures through applyRiskTableView and searchParamsFromView, the unsaved line, the empty state, Open risks, the round's pause line)"
  - "release-readiness-summary.ts: readinessHref (a risk row opens Risks at ?cell={risk number}.{column}, else its sheet); risk-curation-domain.ts: riskSheetHref and participantRiskCardHref"
  - "risk-table-arrival.ts (on demand): arrivalCell, landOnCell, changedRowIds, fragmentRisk, risksForwardHref; open-proposals-figure.tsx: the Risks toolbar's {n} open AI proposals"
  - "risk-sheet-links.test.ts: the grep test (no #risk-, riskCardHref( or #-prefixed riskCardId( outside the helpers, the card and the sheet) and the forwards' cases"
  - "e2e: the overview and readiness describe (local navigation, figures, a readiness row, the forwards, 1440 and 375); confirmRiskAiValuesInSheets"
affects: ["18-18 (the participant grid links through participantRiskCardHref; the Risks banner is the pause line's Risks home)", "18-19 (the gate; the Risks route has 176 bytes left; the Overview's figure for the pilot's tighter line)"]
tech-stack:
  added: []
  patterns:
    - "One gated server layout reads the record once (cache) and frames both routes; a route places its own header actions through a client outlet"
    - "A figure's count and its link's total come from the same applyRiskTableView over the same rows, so they cannot disagree"
    - "Arrival code (cell, changes=1, a card fragment) loads on demand only when the address names it, so the grid's first load does not grow"
    - "Every link into a risk is built by riskSheetHref, and a grep test keeps it that way"
key-files:
  created:
    - "apps/csrm/app/(app)/app/review/assessments/[documentId]/(record)/layout.tsx"
    - apps/csrm/src/features/assessments/assessment-record-header.tsx
    - apps/csrm/src/components/csrm/record-header-actions.tsx
    - apps/csrm/src/features/risk-table/risks-summary.tsx
    - apps/csrm/src/features/risk-table/risks-summary.test.tsx
    - apps/csrm/src/features/risk-table/risk-table-arrival.ts
    - apps/csrm/src/features/risk-table/risk-table-arrival.test.ts
    - apps/csrm/src/features/risk-table/open-proposals-figure.tsx
    - apps/csrm/src/features/risk-table/open-proposals-figure.test.tsx
    - apps/csrm/src/features/risk-table/risk-sheet-links.test.ts
    - apps/csrm/src/features/risk-table/risk-sheet-cards.test.tsx
    - apps/csrm/src/features/assessments/risk-card-facts.ts
  modified:
    - "apps/csrm/app/(app)/app/review/assessments/[documentId]/(record)/page.tsx (moved from [documentId]/page.tsx)"
    - "apps/csrm/app/(app)/app/review/assessments/[documentId]/(record)/risks/page.tsx"
    - "apps/csrm/app/(app)/app/review/assessments/[documentId]/loading.tsx"
    - "apps/csrm/app/(app)/app/risks/[documentId]/page.tsx"
    - "apps/csrm/app/(app)/app/review/assessments/[documentId]/history/page.tsx"
    - "apps/csrm/app/(app)/app/assessments/[documentId]/history/page.tsx"
    - apps/csrm/src/features/assessments/assessment-editor.tsx
    - apps/csrm/src/features/assessments/release-readiness-summary.ts
    - apps/csrm/src/features/risk-curation/risk-curation-domain.ts
    - apps/csrm/src/features/risk-table/risk-table.tsx
    - apps/csrm/src/features/risk-table/risk-detail-sheet.tsx
    - apps/csrm/src/components/csrm/use-hash-landing.ts
    - apps/csrm/src/components/csrm/record-local-nav.tsx
    - apps/csrm/src/features/contest-points/contest-marker.tsx
    - apps/csrm/src/features/review/review-domain.ts
    - apps/csrm/src/features/review/review-panel.tsx
    - apps/csrm/src/features/review/peer-approval.tsx
    - apps/csrm/src/features/assessment-history/history-timeline.tsx
    - apps/csrm/src/features/ai-assistance/ai-provenance-domain.ts
    - apps/csrm/src/features/risk-curation/ai-proposals-section-client.tsx
    - apps/csrm/src/features/risk-curation/use-risk-proposal-decisions.ts
    - apps/csrm/src/features/risks/risk-details.tsx
    - apps/csrm/src/features/assessments/assessment-domain.ts
    - apps/csrm/src/features/assessments/assessment-editor-skeleton.tsx
    - apps/csrm/src/features/assessments/assessment-report-model.ts
    - apps/csrm/src/features/responses/release-for-response-card.tsx
    - apps/csrm/src/features/risk-table/risk-table-skeleton.tsx
    - apps/csrm/src/features/risk-table/risk-table-view.ts
    - apps/csrm/src/lib/performance/zod-client-boundary.test.ts
    - apps/csrm/src/lib/performance/route-boundary-client-imports.test.ts
    - apps/csrm/src/lib/performance/interface-copy-guard.test.ts
    - apps/csrm/src/lib/performance/approved-copy/README.md
    - apps/csrm/e2e/risk-table.spec.ts
    - apps/csrm/e2e/performance.spec.ts
    - apps/csrm/e2e/accessibility.spec.ts
    - apps/csrm/e2e/production-hardening.spec.ts
    - apps/csrm/e2e/assessment-release-workflow.spec.ts
    - apps/csrm/e2e/review-and-acceptance.spec.ts
    - apps/csrm/e2e/risk-curation.spec.ts
    - apps/csrm/e2e/helpers/assessment-release.ts
    - apps/csrm/e2e/helpers/response-journey.ts
decisions:
  - "18-17: one gated layout reads the record once and frames Overview and Risks; the header's actions are per route through an outlet, with 17.2-14's History shown exactly once"
  - "18-17: every link into a risk opens its sheet through riskSheetHref; the participant keeps the card (participantRiskCardHref); a grep test guards it"
  - "18-17: the Overview forwards ?risks=withdrawn and ?risks=awaiting on the server after the gate, and a card fragment to the risk's sheet on the client; the Risks route opens the sheet for a card fragment with no ?risk="
  - "18-17: a prevented same-page click lands only once the router moves the URL to its fragment (2 s), so a link whose own handler prevented it lands nowhere and a Next link still lands"
  - "18-17: the Overview's Risks section opens with the open round's approved pause line, as the risk list did, until 18-18's Risks banner"
metrics:
  duration: "about 4 h of commits over four executor sessions (Task 1 committed 2026-11-21T16:32Z; Task 3 verify ended 2026-11-21T20:30Z)"
  completed: 2026-11-22
actuals:
  tokens: 159613
  tasks: 3
  commits: 8
---

# Phase 18 Plan 17: The record split, Overview and Risks Summary

**The analyst's assessment is one record with two routes, Overview and Risks, behind one gate and one cached read, one keystroke apart through the local navigation, with unsaved table changes kept between them. The Overview holds no risk card: its Risks section shows figures whose links open exactly the risks they count, and every readiness row opens Risks at the cell that needs work, or the risk's sheet. Every link into a risk now goes through `riskSheetHref`, a grep test keeps it that way, and the old addresses (`?risks=withdrawn`, `?risks=awaiting`, a `#risk-…` card fragment) still land. The full suite passes against the empty allow-list (343 passed, 0 failed, 0 flaky, 40 skipped), and every key route is within its limit (the Risks route 299,824, 176 bytes below 300,000; the Overview 412,311 against 455,000).**

## Commits (branch `csrm`)

| # | SHA | Subject | Gate |
| --- | --- | --- | --- |
| 1 | `3f1d98ea` | feat(18-17): split the analyst's assessment into Overview and Risks under one gated layout | Task 1 (tracer) |
| 2 | `389cdedf` | test(18-17): pin the Overview's Risks section, readiness links and riskSheetHref | Task 2 RED |
| 3 | `d58381b4` | feat(18-17): link readiness rows into Risks' cells and sheets, and build the Risks section's figures | Task 2 GREEN, part 1 |
| 4 | `f19cf8ac` | feat(18-17): replace the Overview's risk cards with figures that open the table | Task 2 GREEN, part 2 (with the three sheet fixes, Rule 1) |
| 5 | `b041fc78` | test(18-17): pin the Risks route's arrival links, its open AI proposals figure and the sheet's kept card on a failed re-read | Task 2 RED (part 3 and W-5) |
| 6 | `8e881b81` | feat(18-17): open Risks at a readiness row's cell or the changed rows, and show its open AI proposals figure | Task 2 GREEN, part 3 |
| 7 | `b214cffc` | fix(18-17): keep the sheet's card and its unsaved input when a re-read fails | Task 2 GREEN (W-5, Rule 1) |
| 8 | `94ab42e4` | feat(18-17): open every link to a risk in its sheet and prove the record split | Task 3 (the plan's one commit; test-first for the hash landing and the pause line, RED logs below) |

Task 3's tests were written and run failing before their code, but committed with it in the plan's one named commit: `$S/18-17-T3-hash-red.log` (the handled click landed: `expected "vi.fn()" to not be called at all, but actually been called 1 times`, 1 failed, 8 passed) and `$S/18-17-T3-pause-red.log` (the Risks section had no pause line: `Unable to find an element with the text: Editing is paused while acceptance round 1 is open…`, 1 failed, 8 passed).

## What was built

- **One record, two routes (Task 1).** `git mv` of the Overview to `(record)/page.tsx` (one page per URL; Next route groups). `(record)/layout.tsx` (server) runs `canViewerReviewAssessments()` first; a refused viewer gets `children` alone, so each page shows its own permission state before any read (D-23). Otherwise it awaits 18-05's cached `readAnalystAssessmentRecord`, which both pages and their `generateMetadata` share, so a request reads the record once; the moved page dropped its own `cache(getAnalystAssessment)`. It renders `AssessmentRecordHeader` (h1 `Risk assessment review`, the number and the live status badge) and `RecordLocalNav` (`Overview`, `Risks ({n})`, current item from `useSelectedLayoutSegment()`), and never imports the editor or the card. Header actions are per route through `record-header-actions.tsx`: the Overview places 19-12's released `Print report` and `Export {number}` with 17.2-14's `History`; otherwise the header shows `History` from the gate on, exactly once on each route. `[documentId]/loading.tsx` renders the record-neutral `AssessmentRecordSkeleton`; `RiskTableSkeleton` is the grid region alone. Titles: `{assessment number} overview | IdamBox CSRM` and `… risks | …` for a read record; the static title for a refused viewer or a failed read (amendment 7). Guards: the zod boundary's directory, `PHASE18_SERVER_BOUNDARIES` with `[documentId]/loading.tsx`, the copy guard's new files.
- **The Overview's Risks section and readiness (Task 2).** `RisksSummary` (h2 `Risks`, `#risks-summary`) in 16 §1 item 5's place: §1.2's eleven figures, each counted by `applyRiskTableView` over the rows the Risks route builds from the same read, each linked through `searchParamsFromView`, a zero or an unoffered column plain text; `KpiTile` links from 768px and a definition list of block links below; the unsaved line with `Review changes` (`/risks?changes=1`); `No risks yet` and `Open risks`. `readinessHref(row, { assessmentId, risks, scale })` replaces `releaseReadinessHref`: a risk row opens `/risks?cell={number}.{column}` through a closed map (`firstScaleCell` for `ratingsFollowScale`), else `riskSheetHref`; a `-responses` destination opens the sheet with that part; `risks`/`activeRisk` open Risks; the AI-values row opens Risks under `aiValuesToConfirm`. The Overview reads no control implementation list and no control library (D-27); the editor renders no card, no `Show`, no risk toolbar acts, and imports nothing from `./risk-card` (`risk-card-facts.ts` holds what it still needs). The Risks route gained the server-rendered `{n} open AI {proposal|proposals}` toolbar figure and the on-demand `risk-table-arrival.ts` (`?cell=` lands the cell, the caption keeps focus until the first arrow key enters it; `changes=1` narrows to the changed rows until the view changes).
- **Every link into a risk, and the old addresses (Task 3).**
  - `riskSheetHref` now builds: the provenance header's first risk destination (passed in by the page, so `ai-provenance-domain.ts` stays apart from the risk curation domain), the Risk Register's withdrawn notice (`Open {assessment number}`, built on the server page so `/app/risks/{documentId}` carries none of the domain), `Open AI changes` (with the `-rewrite` or `-residual` part) and `Added as {number}`, the review figure (`riskLinks`; a changed risk the page cannot name opens Risks), peer approval's Critical risks, the analyst history's risk links, the editor's undecided figure (through `readinessHref`), and the AI proposals' `Open {risk number}` toast action (Rule 1, below). The participant's history links stay on the card through `participantRiskCardHref` (`/app/assessments/{id}#risk-{id}`), beside `riskCardId`.
  - `risk-sheet-links.test.ts` reads every shipped `.ts` and `.tsx` under `src` and `app` (tests and `approved-copy` excluded) and fails on `#risk-`, `riskCardHref(` or a `#`-prefixed `riskCardId(` outside `risk-curation-domain.ts`, `risk-card.tsx` and `risk-detail-sheet.tsx`; it proves its patterns catch each form, and holds `riskSheetHref`'s cases, the participant helper and the forwards.
  - Forwards: the Overview page redirects `?risks=withdrawn` to `/risks?show=withdrawn` and `?risks=awaiting` to the Standard view under `decision:oneOf:awaiting-owner|awaiting-executive` (through `searchParamsFromView`), after the gate and before any read (`risksForwardHref`). The Overview's hash landing forwards a `risk-{documentId}{part}` fragment naming one of the record's risks to its `riskSheetHref` with `router.replace` (`fragmentRisk`, longest documentId wins). The Risks route loads the arrival module for a `#risk…` fragment too, and `landOnCell` opens that risk's sheet when the address keeps no `risk`; the sheet lands the part. `RiskFilter`, `RISK_FILTER_PARAM` and `chooseFilter` are gone; the acceptance panel's `{n} risks await a decision` opens Risks' awaiting view with `router.push`.
  - The contest marker's way back: `ContestMarker` takes an optional `panelPath` (default the current path); `RiskCard`'s roll-up and the sheet's field markers pass the record's Overview path, so a marker in the sheet on Risks opens the Overview's points panel with its filter before `#contest-points` (`router.push`, a new history entry); participant markers are unchanged.
  - A handled click never lands (the re-check's ruling 7): see deviation 3 for the form the fix took.

## Verifies

Each `<automated>` was extracted byte for byte with `node $S/18-17-extract.js $S <k>` into `$S/18-17-T<k>-verify.plan.sh` and copied to `-verify.sh`.

**Ruling E-5.**
- Task 1: no `segments` check (0 occurrences); copy identical to the plan; split diff `$S/18-17-T1-ruling-E5.diff` empty. No substitution.
- Task 2: no `segments` check (0 occurrences); copy identical; `$S/18-17-T2-ruling-E5.diff` empty (0 bytes). No substitution.
- Task 3: one occurrence, substituted once (`T3: 5799 bytes; E-5 occurrences 1`). An independent substitution of the plan (`old-segments.txt` → `new-segments.txt`) is byte-identical to the copy (`cmp`: same). The split diff `$S/18-17-T3-ruling-E5.diff` (1,300 bytes, `cmp`-identical to 18-16's) shows only that change:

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
| Task 1, on `3f1d98ea`, detached (`$S/18-17-T1.log`) | **EXIT=0** | Vitest 11 files 799 passed, 0 failed; typecheck and style check (0 violations); every file and grep check; targeted Playwright (`overview and readiness|performance`, desktop) 16 passed (1.5 min); clean tree | — |
| Task 1's tracer gate | — | The verify's own end-to-end run on the committed tree | — |
| Task 2, on `b214cffc`, foreground (`$S/18-17-T2.log`) | **EXIT=0** | Vitest 7 files 261 passed, 0 failed, 0 skipped (6.18 s); typecheck and style check; every grep condition; clean tree | — |
| Task 3, on `94ab42e4`, detached (`$S/18-17-T3.log`) | **EXIT=0** | Base read with E-5's two segments passed. Vitest, the 9 files: 251 passed, 0 failed (3.36 s). No `Identified Risks` in the accessibility or performance spec; `PERFORMANCE_BUDGETS` and `ROUTE_BUDGET_OVERRIDES` equal to the base's. Typecheck, the style check and lint clean. Web suite: 9,282 passed, 0 failed (317 files, 39.05 s). Full run (form 12, both projects): `E2E expected=343 unexpected=0 flaky=0 skipped=40 allowed=0 listed=0` (49.5 min). Every `ROUTE_BYTES` line within its limit (below). Clean tree. | 50.3 min (19:39:50Z to 20:30:09Z) |

**The full run's count.** 18-16's was 339/0/0/40 (379 tests). This plan's is 343/0/0/40 (383 tests): four more, all `risk-table.spec.ts`'s `overview and readiness` describe on the desktop project (Task 1's step and Task 3's three: the figures and a readiness row; the old addresses; 1440 and 375). No test was removed or skipped; the 40 skipped are the same project-scoped skips.

## Assertion counts (base `a7e05979` → now, `expect(` calls)

| File | Base | Now | Change |
| --- | --- | --- | --- |
| `e2e/risk-table.spec.ts` | 298 | 348 | +50: Task 1's step (+22) and Task 3's three tests (+28) |
| `e2e/performance.spec.ts` | 10 | 10 | the Overview's `KEY_ROUTES` title only |
| `e2e/accessibility.spec.ts` | 102 | 102 | titles, the `Risks` heading in place of `Identified Risks`, and the picker test's risk form read in the first risk's sheet |
| `e2e/production-hardening.spec.ts` | 72 | 72 | the first record's title as `/^\S+ overview \| IdamBox CSRM$/` |
| `e2e/assessment-release-workflow.spec.ts` | 128 | 134 | readiness rows into Risks' cells, followed (+4); the record number read in `main` (the route announcer names it too); each risk's AI values confirmed in its sheet (helper) |
| `e2e/review-and-acceptance.spec.ts` | 107 | 107 | the review figure's `riskSheetHref` address |
| `e2e/risk-curation.spec.ts` | 113 | 114 | the Register's `Open {assessment number}` address; `Open {risk number}` opens the Risks route at its sheet (+1) |
| `e2e/helpers/assessment-release.ts` | 33 | 36 | `confirmRiskAiValuesInSheets` |
| `e2e/helpers/response-journey.ts` | 68 | 69 | `confirmAiValues` confirms each risk in its sheet |

No assertion changed what it proves; every changed one asserts the same behaviour at the surface that now holds it.

## Suite runs

| Run | Result | Duration | Log |
| --- | --- | --- | --- |
| Task 1: Vitest 11 files (development and verify) | 799 passed, 0 failed | — | `$S/18-17-T1.log` |
| Task 1: E-1 scratch (performance + `overview and readiness`) | 16 passed | 1.6 min | `$S/18-17-E1-T1.log` |
| Task 2 RED: 7 files | 312 tests, 19 failed, 293 passed (right reasons) | about 25 s | `$S/18-17-T2-red.log` |
| Task 2 part 1: 7 files | 317 passed, 2 failed (part 2's REDs) | 19.0 s | — |
| Task 2 part 1: guards | 523 passed, 0 failed | — | — |
| Task 2 part 2: whole web suite, before the moves | 9,157 passed, 92 failed (9,249) | 38.7 s | `$S/18-17-T2b-suite1.log` |
| Task 2 part 2: sheet fixes RED | the moved cases failing before the fix | — | `$S/18-17-T2b-sheet-fixes-RED.log` |
| Task 2 part 2: 7 files | 261 passed | 6.35 s | `$S/18-17-T2b-seven.log` |
| Task 2 part 2: guards and touched files | 687 passed, 0 failed (9 files) | 9.03 s | `$S/18-17-T2b-guards.log` |
| Task 2 part 2: whole web suite | 9,248 passed, 0 failed, 0 skipped (314 files) | 38.7 s | `$S/18-17-T2b-suite2.log` |
| Task 2 part 3 RED: 4 files | 4 failed, 29 passed | about 6 s | `$S/18-17-T2c-red.log` |
| Task 2 part 3 GREEN: 4 files | 43 passed | about 6 s | `$S/18-17-T2c-green1.log` |
| Task 2 part 3: guards and the risk-table feature | 1,002 passed, 0 failed (22 files) | 9.99 s | `$S/18-17-T2c-guards.log` |
| Task 2: whole web suite, run 1 | 9,268 passed, 0 failed, **EXIT=1** (1 unhandled error: the toast flake) | 38.8 s | `$S/18-17-T2c-suite.log` |
| Task 2: whole web suite, run 2 | 9,268 passed, 0 failed, 0 skipped (316 files), EXIT=0 | 38.96 s | `$S/18-17-T2c-suite2.log` |
| Task 2: `contest-undo-toast.test.tsx` alone, three times | 3 of 3 passed each time | — | — |
| Task 2: E-1 scratch builds (`$S/18-15-E1-measure.sh`) | performance desktop 15 passed each | 1.5 min each | `$S/18-17-E1-T2{a,b,c}.log` |
| Task 3 RED: `use-hash-landing.test.tsx` | 1 failed, 8 passed | — | `$S/18-17-T3-hash-red.log` |
| Task 3: touched units and guards (18 files) | 958 passed, 1 failed (the re-pointed awaiting case, then fixed) | — | `$S/18-17-T3-units1.log` |
| Task 3: whole web suite, run 1 | 9,280 passed, 0 failed (317 files), EXIT=0 | 38.96 s | `$S/18-17-T3-suite1.log` |
| Task 3: scratch full Playwright run before the commit (E-1 included) | 315 expected, 28 unexpected, 0 flaky, 40 skipped (383) | 51.4 min | `$S/18-17-T3-scratch-full.log` |
| Task 3: whole web suite, run 2 | 9,281 passed, 0 failed, EXIT=0 | 39.10 s | `$S/18-17-T3-suite2.log` |
| Task 3: targeted scratch run (the 7 failed specs + performance, both projects; E-1) | 81 expected, 3 unexpected (the pause line), 0 flaky, 0 skipped | 20.6 min | `$S/18-17-T3-scratch-targeted.log` |
| Task 3 RED: `risks-summary.test.tsx` | 1 failed, 8 passed | — | `$S/18-17-T3-pause-red.log` |
| Task 3: whole web suite, run 3 | 9,282 passed, 0 failed (317 files), EXIT=0 | 38.94 s | `$S/18-17-T3-suite3.log` |
| Task 3 verify (above) | Vitest 9 files 251 passed; web suite 9,282 passed (317 files, 39.05 s); full run 343 passed, 0 failed, 0 flaky, 40 skipped (49.5 min); EXIT=0 | | `$S/18-17-T3.log` |

Typecheck, the style check (0 violations) and `pnpm --dir apps/csrm lint` exited 0 before every commit. No Strapi run: the plan changes no Strapi file (form 6's targeted list is empty).

## Route bytes

| Route | 18-16 final | T1 verify | T2 E-1 (a / b / c) | T3 scratch full | T3 targeted scratch | **T3 verify** | Limit |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `/app/review/assessments/{documentId}/risks` | 298,546 | 299,560 | 299,676 / 299,717 / 299,808 | 299,825 | 299,822 | **299,824** | 300,000 |
| Overview `/app/review/assessments/{documentId}` | 411,192 | 412,093 | 413,167 / 411,556 / 411,565 | 411,203 | 412,270 | **412,311** | 455,000 |
| `/app/requests/{documentId}` | 283,070 | 283,077 | 283,074 / 283,039 / 283,024 | 283,051 | 283,078 | **283,074** | 300,000 |
| `/app` (Requestor) | 234,180 | 234,181 | 234,181 / 234,196 / 234,194 | 234,196 | 234,196 | **234,195** | 300,000 |
| `/app/assessments/{documentId}` | 283,173 | 283,171 | 283,104 / 283,068 / 283,069 | 283,067 | 283,069 | **283,072** | 300,000 |
| `/app/assessments/{documentId}/history` | 241,261 | 241,263 | 241,261 / 241,277 / 241,276 | 241,287 | 241,316 | **241,316** | 300,000 |
| `/app/risks/{documentId}` | 271,054 | 271,061 | 270,987 / 270,983 / 270,979 | 275,719 | 270,977 | **270,977** | 295,000 |
| `/app/risks` | — | 295,497 (E-1) | 295,360 / 295,375 / 295,373 | 295,375 | 295,375 | 295,374 | not in form 14 |

- **No route reached its limit**, so there was no D-24 stop. The Risks route ends 176 bytes below 300,000: Task 3 added 16 bytes to it (the arrival condition for a card fragment and the sheet opener passed to it; the hash landing's wait), and removed nothing from it (`RiskFilter` and `chooseFilter` were the Overview's).
- **`/app/risks/{documentId}` rose 4,740 bytes in the first scratch run** when `risk-details.tsx` imported `riskSheetHref`, which brings the risk curation domain onto its first load. The page now builds the link on the server and passes it in (`withdrawnHref`), and the route is back at 270,977 (the targeted run). Not a stop (it stayed 19,281 below 295,000), but a cost the design does not need.
- **The Overview's figure for the pilot's tighter line (ruling 17): 412,311** against the 455,000 ceiling and the unchanged 460,000 override (42,689 below the ceiling; 393,972 at 17.2's final gate, 411,192 after 18-16).
- **UI-03's closure** (Phase 12 `deferred-items.md` :9; F-W21): at 1440 the Overview measures **3,609 px** high with **57 Tab stops**, against Phase 12's 18,376 px and 457. Measured in the verify's full run by the `overview and readiness` step (`document.documentElement.scrollHeight`, and the count of visible, enabled, non-negative-tabindex focusables outside `[inert]`/`[hidden]`/`[aria-hidden]`), logged as `UI03_OVERVIEW_1440`. The scratch run read 3,609 px and 57.
- **The 375 step (F-W19):** at 375 × 812 the figures are the definition list's block links (each count link's `::after` positioned absolute over a row at least 44 px tall), the tile strip is hidden, and `expectNoHorizontalOverflow` passes: **passed** in the verify's full run.
- Moved but not limited (`/app/requests` 277,683, `/app/questionnaires/{documentId}` 376,955, `/app/reports/risk-exposure` 271,662, `/app/admin/controls` 264,595, `/app/notifications` 245,201).

## Rulings and worker decisions carried

- **Rulings 17 and 18, D-06, D-27, D-28, F-B23, F-W19, F-W21** as the plan states them; **the re-check's ruling 7** (deviation 3); **ruling 4**: the allow-list stayed empty, and no entry was added.
- **E-1:** every GREEN was measured in a scratch build first (Task 1: `$S/18-17-E1-T1.log`; Task 2: `$S/18-17-E1-T2a.log`, `T2b`, `T2c`; Task 3: the scratch full run and the targeted run, the last on a tree that differed from the commit only by the Overview-only pause line).
- **E-5:** as recorded under Verifies.
- **Worker decision W-4, pending the pilot's confirmation:** every case that drove a per-risk card surface through the Overview moved to a render that still holds the card, keeping what it asserts; a case retired only where an existing case proves the same behaviour, and the covering case is named. Summary: `assessment-editor.test.tsx` 45 entries moved whole (46 cases) to `risk-sheet-cards.test.tsx` (the Risks route's `RiskDetailSheet` with every surface real), 11 split, 8 re-pointed on the Overview's own surface, 13 retired with a named cover (FE3-06 among them); `risk-editor.test.tsx` 7 converted in place to a sheet render, 4 retired with a cover; `analyst-assessment-route.test.tsx` 3 split, 1 re-pointed, 1 retired with a cover; `ai-inputs-changed.test.tsx` 2 fixtures completed; 7 new sheet cases for page-wide absence checks that had gone vacuous. Task 3 re-pointed two more the same way: the acceptance panel's figure (now asserts `router.push` to Risks' awaiting view) and `Open R-5` (now asserts it opens the new risk's sheet on Risks, `proposed-risk-card.test.tsx`). Each old place carries a `18-17 (W-4)` comment naming its destination or cover. **The full mapping is `18-17-W4-test-map.md` in this phase directory** (copied from `$S/18-17-T2-test-map.md`).
- **Worker decision W-5, pending the pilot's confirmation:** a failed re-read on the sheet keeps the card and its form state and raises 12-UI-SPEC :423's approved `Assessment not refreshed` warning (fixed toast id `risk-sheet-not-refreshed`, `Try again` reads again in place; dismissed on success or close); only the on-open read with nothing to keep shows the error state (`b214cffc`).

## Decisions (executor decisions, pending the pilot's confirmation)

Task 1:
1. The editor places its live status badge in the record header (`RegisterRecordHeaderStatus`), checked against the status its page was served; once the layout's own read moves past it, the header shows the layout's badge again.
2. The Overview places 19-12's released actions through `RegisterRecordHeaderActions`; the header's fallback is 17.2-14's `History` from the gate on, so `History` shows exactly once on every route (before hydration a released Overview briefly shows `History` alone; before the gate the outlet's `display: contents` wrapper is empty).
3. States after the record read show no second header (`framed`); the Risks page's permission and error states moved to `assessment-record-header.tsx` with the same copy.
4. `AssessmentRecordSkeleton` has no text: an `aria-busy` frame of bars, no record fact; the editor skeleton lost its header row.
5. The layout uses block flow (`space-y-6`) for the wide table.
6. The title test gains a `readTitle` for the Overview entry; refused and failed reads keep the static title.

Task 2:
7. From 768px a residual figure's tile names its rating as its text caption (`KpiTile` takes a string); below 768px the list shows the §3.6 badge as the term.
8. Below 768px each figure's count is its one link, named `{term} {count}` through `aria-labelledby` and stretched over its row.
9. With no risks the section shows `EmptyState` with no action of its own; `Open risks` is the state's one action.
10. The unsaved line shows only for an editable table and a known owner key.
11. A readiness row for a withdrawn risk opens its sheet under Withdrawn, never a cell; `recommendation` maps to `treatmentAction`, or to `treatmentPlan` when the action is Accept or Treat and the plan is blank.
12. `ReviewPanel`'s `readinessLinks` defaults to its own risks with no scale; in that default `ratingsFollowScale` falls back to the sheet.
13. The Overview's raise targets name controls from the served per-risk control summary (D-27); a risk's full control values are on its sheet.
14. The card inputs the editor no longer reads stay as typed props, and the page still reads the risk list and the request, so the route tests' read and failure semantics are unchanged (a cleanup for later).
15. WR-302's warning on a risk act is retired with the editor's details cases as cover: on the sheet a risk act makes the table read its rows again.
16. Split cases are named `… (split from: <old title>)` where the card half's title had to change.
17. `cell` and `changes` count as addressed, so the last view used never replaces a view a readiness or `Review changes` link opened.
18. When `?cell=` names a column the view does not show, the arrival lands on that row's Risk number; a row not shown lands nothing, silently (no approved copy).
19. The `changes=1` filter is live for the opened view (an edit made under it joins; with nothing unsaved every row shows; any view change ends it); no chip names it (no approved copy).
20. An arrival's `cell` and `changes` leave the address once the view changes; the address keeps only the open sheet's `risk`.
21. The first arrow key from the caption enters the arrival's cell through a native listener in the on-demand module; `data-grid.tsx` is unchanged.
22. The toolbar figure is a `record-link` text link, first among the toolbar's controls after the search; its route back is a client `Link` to the Overview's `#ai-proposals`.
23. W-5's warning is the sheet's own (a fixed toast id), dismissed when the sheet closes.

Task 3:
24. **A handled click lands only once the router has moved the URL to its fragment, for up to 2 s.** The plan's form (`samePageFragment` returns null when `event.defaultPrevented`) would stop every same-page landing in the product, because a Next `<Link>` (and so `RecordLink`) always prevents the default and navigates through its router (`next/dist/client/app-dir/link.js`, `linkClicked`); the first scratch run proved it (deviation 3). What the ruling asks holds: a link whose own handler prevented the default never moves the URL, so it lands nowhere.
25. The `?risks=` forwards are server redirects after the gate and before any read. A streamed redirect does not carry a fragment, so the old combined address `?risks=withdrawn#risk-{id}` (only `risk-details.tsx` built it, and it now builds `riskSheetHref`) lands on Withdrawn without opening the sheet. The fragment-only addresses Strapi still serves (`#risk-{id}`, `#risk-{id}-responses`) open the sheet.
26. `?risks=awaiting` opens the Standard view under `decision:oneOf:awaiting-owner|awaiting-executive` over the active risks; where the Risks route does not offer the `decision` column the filter is dropped by the address parser and every active risk shows.
27. A marker in the sheet opens the Overview's panel with `router.push` (a new history entry, so Back returns to Risks), and lands nothing on Risks.
28. The review figure: a changed risk opens its sheet (under Withdrawn for a withdrawn one); a changed risk the page cannot name opens Risks; the assessment details keep `#assessment-details`.
29. `Open AI changes` for a risk the section cannot name opens Risks; `Added as {number}` with no assessment id given is plain text (never reached: the section always has one).
30. The provenance header takes its risk link from the page (`riskHref`), and the Register's withdrawn notice takes its link from its page (`withdrawnHref`), so neither client module carries the risk curation domain.
31. The Overview's Risks section opens with the open round's approved pause line (`roundPauseLine`, or 17.1 §5.2's `acceptancePausedLines(n).risks` while the assessment is mutable), computed on the page from the served rounds, exactly as the risk list did, until 18-18's Risks banner (deviation 5).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1] Three sheet defects the moved cases exposed (Task 2, `f19cf8ac`)** in `risk-detail-sheet.tsx`, RED `$S/18-17-T2b-sheet-fixes-RED.log`: WR-302 (a recorded AI decision shows on the card at once), FE3-03 (Escape inside a withdraw or reinstate reason form keeps the form and the sheet open), FE3-03 (a form a refusal reopens returns focus to its opener).

**2. [Rule 1] W-5: a failed re-read on the sheet replaced the card with its error state, losing unsaved input (Task 2, `b214cffc`)**, fixed test-first with the approved 12-UI-SPEC :423 warning.

**3. [Rule 1] The hash landing after a handled click (Task 3, `94ab42e4`; the re-check's ruling 7).** Test-first (RED `$S/18-17-T3-hash-red.log`). The first form, a check after one frame that the URL had moved, broke six same-page landings in the scratch full run (`request-attachments.spec.ts` `COLLAB02_REMOVE_UNDO` and `COLLAB02_NOTE_WITH_FILES`, `request-notes.spec.ts` `COLLAB01_AI_INPUTS_CHANGED_SIGNAL`, each on both projects: focus never moved to `#files`, `#file-…` or `#note-…`), because a Next link's router moves the URL frames later. The fix waits for the move (each frame, up to 2 s); a unit case pins a router that moves the URL 120 ms later, and the existing click case's stub now moves the URL as the router does (it had prevented the default only to stop jsdom navigating). The targeted run passed all six.

**4. [Rule 1] `Open {risk number}` waited for a card the Overview no longer renders (Task 3).** The AI proposals' added-risk toast action observed the DOM for `#risk-{id}` for 10 s; since Task 2 nothing renders it on the Overview. It now opens the new risk's sheet on Risks (`router.push(riskSheetHref(…))`); `proposed-risk-card.test.tsx` and `risk-curation.spec.ts` assert it (W-4 re-pointed).

**5. [Rule 1] No line at risk level said a round pauses editing (Task 3; T2b's finding 1).** The scratch targeted run failed `response-stage.spec.ts` (`Editing is paused while round 1 is open. …`) and `risk-owner-journey.spec.ts` at both widths (`Editing is paused while acceptance round 1 is open. Recall the round to edit.`): the lines left the Overview with the risk list. 17-UI-SPEC §5.1 approves the line at the head of the risk list, whose place on the Overview is now the Risks section, so the section opens with it (decision 31), test-first (RED `$S/18-17-T3-pause-red.log`). No new copy.

**6. [Rule 3] The journeys' AI confirmation reached only the Overview's `Confirm remaining` (Task 3).** `confirmAiValues` (`response-journey.ts`) and the release spec's E1 loop pressed every `Confirm remaining` on the Overview; with the cards gone only the assessment details' remained, so the risks kept unconfirmed AI values and readiness never read ready. That failed 20 tests of the scratch full run (`contest-points.spec.ts` 11, `response-stage.spec.ts` 4, `review-and-acceptance.spec.ts` 5; and, through readiness, `risk-owner-journey.spec.ts` 2). `confirmRiskAiValuesInSheets` (`assessment-release.ts`) confirms each risk's in its sheet, as `notification-centre.spec.ts` and `risk-curation.spec.ts` already did since 18-16; both helpers are outside Task 3's file list.

**7. [Rule 1] `assessment-release-workflow.spec.ts` read the record number page-wide** (`getByText(/ASM-\d{4}-/)`), which now also matches Next's route announcer (`ASM-… overview | IdamBox CSRM`, Task 1's title): a strict-mode violation. It reads `main`, which holds the header's number.

**8. [Rule 3] Typecheck failed on a stale `apps/csrm/.next/dev/types/validator.ts` (Task 1)**, from a dev server that no longer runs, naming the old `[documentId]/page.js`. Moved aside to `$S/18-17-stale-next-dev/types/` (ignored build output; any later dev run recreates it).

**9. [Rule 3] Tests outside the task lists that the changes broke were fixed the same way** (Task 2: `risk-editor.test.tsx` 12, `analyst-assessment-route.test.tsx` 5, `ai-inputs-changed.test.tsx` 2 fixtures; Task 3: `proposed-risk-card.test.tsx`).

### Other deviations

10. `performance.spec.ts`'s title pin moved into Task 1 (Task 1's verify runs it).
11. Task 2's GREEN landed in three parts (one RED before parts 1 and 2, another before part 3 and W-5), each measured, typechecked and linted; Task 2's plan subject is on part 1.
12. Files outside the task lists, needed by the plan's text: Task 2's Risks page, `risk-table-view.ts`, the two new modules and their tests, `risk-table-views.test.tsx`, `risk-detail-sheet.test.tsx`, `risk-card-facts.ts`, `risk-sheet-cards.test.tsx`; Task 3's history pages (the history's `assessmentId`), `/app/risks/[documentId]/page.tsx` (the server-built link), `risk-detail-sheet.tsx` and `risks-summary.tsx` (and test), `use-risk-proposal-decisions.ts`, `proposed-risk-card.test.tsx`, the two e2e helpers.
13. Task 3's tests and code are one commit, as the plan names one (`feat(18-17): open every link to a risk…`); the REDs were run and logged before the code (Commits).
14. Drift: the plan's cited lines had moved (the editor's `undecidedHref`, the page's reads); code was located by identifier.

## Findings for the pilot

1. **No pause line at risk level on the Risks route until 18-18.** The Overview's Risks section now carries the round's pause line (deviation 5); the Risks route itself says nothing at risk level until 18-18's banner (18-UI-SPEC §7.1), though its grid is read-only while a round is open.
2. **The sheet's History offers no `Show in AI proposals`.** `RiskDetailSheet` passes no `proposalHref` (18-15), so FE3-07 has no home in Risks; it retired with the history sheet's own case as cover. Decide whether the sheet links back to the Overview's `#ai-proposal-…`.
3. **`RiskEditor`'s create mode is dead code** (`Discard new risk`, `onDiscard`, `draft`): nothing renders it since Task 2.
4. **The moved `.next/dev/types`** (deviation 8) sits in `$S/18-17-stale-next-dev/types/`; nothing needs it back.
5. **The toast flake:** `contest-undo-toast.test.tsx` (a sonner timer firing after jsdom's teardown, `ReferenceError: window is not defined`) made one whole web-suite run exit 1 with every test passing (Task 2's run 1). It did not recur in the five whole-suite runs after it (Task 2's run 2, Task 3's three and its verify's), so it was not fixed (the brief's test-harness fix applied only if it recurred in the verify).
6. **The showcase** (`e2e/showcase/02-assessment.spec.ts` :125, outside `playwright.config.ts`'s run) still counts the Overview's `Identified Risks` forms; it runs only under `playwright.showcase.config.ts` against a running stack.
7. **`git stash list`** was run once, read-only, during Task 3; it changed nothing. It is on the prohibited list, so it is recorded here.

## TDD Gate Compliance

Task 2: `test(18-17)` RED commits `389cdedf` and `b041fc78` precede their `feat`/`fix` GREENs. Task 3 (type `auto`, one named commit): the REDs ran and failed before the code (logs above) and are committed with it.

## Deferred Issues

None. The toast flake (finding 5) is recorded, not deferred work this plan owns.

## Known Stubs

None: every new surface reads served data.

## Threat Flags

None. No new network endpoint, auth path or schema change: the layout's gate runs before any read, the redirects run after the gate, and Strapi still authorises every read and act.

## Self-Check: PASSED

Every file in key-files exists, the eight commits are on `csrm` (`git log a7e05979..HEAD`), and Task 3's verify log ends `EXIT=0`.
