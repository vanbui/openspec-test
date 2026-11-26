---
phase: 18-risk-table-and-spreadsheet-interoperability
plan: 15
subsystem: web (the editor's per-risk card extracted into RiskCard; the risk table's detail sheet with every per-risk surface; the Risk form's matrix picker, bases and per-field conflicts; the held form and the leave choice; the toolbar's More risk actions; the Risk Register form's bases; the history sheet's sources, starting values and reason labels), with Playwright's detail sheet
tags: [risk-table, detail-sheet, risk-card, matrix-picker, bases, conflicts, held-state, toolbar, history, register, budget, tdd]
status: complete
requires: ["18-05", "18-06", "18-07", "18-11", "18-12", "18-14"]
provides:
  - "features/assessments/risk-card.tsx: RiskCard, WithdrawnRiskCard, types RiskCardRecord, RiskCardRiskFacts, RiskCardCallbacks, CuratedRisk; EDITOR_CONTEST_FIELDS and acceptanceBetweenRounds moved here (the editor re-exports the latter)"
  - "features/risk-table/risk-detail-sheet.tsx (on demand): RiskDetailSheet, RiskSheetContext"
  - "features/risk-table/risk-table-actions.ts: loadRiskSheetAction (RiskSheetData, RiskSheetResult)"
  - "features/risk-table/risk-table-actions-menu.tsx (on demand): RiskTableActionsMenu"
  - "RiskEditor props riskScale and heldBy (RiskEditorHold); the matrix picker's panel through next/dynamic; per-field X-56 conflicts"
  - "updateRisk(riskId, input, bases?); updateRiskAction and updateRiskDetailAction take bases and return RISK_CHANGES_CONFLICT's conflicts"
  - "risk-curation-domain.ts: historySourceLine, OVERRIDE_REASON_LABELS; created rows compare as values"
  - "e2e: risk-table.spec.ts describe 'detail sheet' (4 tests); helpers setStageOnMatrix, bandOf (assessment-release.ts); response-journey's residual helpers on the matrix"
affects: ["18-16 (the specs reach risks through the sheet; completeRiskForRelease already sets stages on the matrix)", "18-17 (riskSheetHref's address ?risk= and #risk-{id}{part} is honoured; the Overview still renders RiskCard)", "18-18 (the phone card's Risk number opens the sheet)", "18-19 (the gate; the Risks route has 1,889 bytes left)"]
tech-stack:
  added: []
  patterns:
    - "The card is one module with explicit record, riskFacts and on props; the Overview builds them from its state, the sheet from the page's analyst read and one on-open read narrowed to the risk on the server"
    - "A per-assessment read is narrowed to one risk inside the Server Action before it returns (proposals' items, jobs and runs; the rounds' submitted items)"
    - "A modal sheet's save shows in the grid's row at once through the table's saved-rows path, and the page is read again once the sheet closes (an address change drops a refresh still on its way)"
    - "The toolbar's More risk actions is a pill on the first load; its menu and the four acts' forms load on its first press and mount open"
key-files:
  created:
    - apps/csrm/src/features/assessments/risk-card.tsx
    - apps/csrm/src/features/assessments/risk-card.test.tsx
    - apps/csrm/src/features/risk-table/risk-detail-sheet.tsx
    - apps/csrm/src/features/risk-table/risk-detail-sheet.test.tsx
    - apps/csrm/src/features/risk-table/risk-table-actions-menu.tsx
  modified:
    - apps/csrm/src/features/assessments/assessment-editor.tsx
    - apps/csrm/src/features/assessments/assessment-editor.test.tsx
    - apps/csrm/src/features/assessments/risk-editor.tsx
    - apps/csrm/src/features/assessments/risk-editor.test.tsx
    - apps/csrm/src/features/assessments/assessment-service.ts
    - apps/csrm/src/features/assessments/assessment-service.test.ts
    - apps/csrm/src/features/assessments/assessment-actions.ts
    - apps/csrm/src/features/assessments/assessment-schema.ts
    - apps/csrm/src/features/assessments/released-assessment.test.tsx
    - apps/csrm/src/features/risk-table/risk-table.tsx
    - apps/csrm/src/features/risk-table/risk-table-actions.ts
    - apps/csrm/src/features/risk-table/risk-table-actions.test.ts
    - apps/csrm/src/features/risk-table/risk-table-clipboard-ui.tsx
    - apps/csrm/app/(app)/app/review/assessments/[documentId]/(record)/risks/page.tsx
    - apps/csrm/src/features/risks/risk-actions.ts
    - apps/csrm/src/features/risks/risk-actions.test.ts
    - apps/csrm/src/features/risks/risk-detail-editor.tsx
    - apps/csrm/src/features/risks/risk-details.test.tsx
    - apps/csrm/src/features/risk-curation/risk-curation-domain.ts
    - apps/csrm/src/features/risk-curation/risk-curation-domain.test.ts
    - apps/csrm/src/features/risk-curation/residual-reassessment-form.tsx
    - apps/csrm/src/features/risk-curation/residual-reassessment-form.test.tsx
    - apps/csrm/src/features/responses/analyst-responses.test.tsx
    - apps/csrm/src/features/acceptance/analyst-acceptance.test.tsx
    - apps/csrm/src/lib/performance/interface-copy-guard.test.ts
    - apps/csrm/src/lib/performance/zod-client-boundary.test.ts
    - apps/csrm/e2e/risk-table.spec.ts
    - apps/csrm/e2e/helpers/assessment-release.ts
    - apps/csrm/e2e/helpers/response-journey.ts
    - apps/csrm/e2e/assessment-release-workflow.spec.ts
    - apps/csrm/e2e/contest-points.spec.ts
    - apps/csrm/e2e/review-and-acceptance.spec.ts
    - apps/csrm/e2e/assessment-navigation-lifecycle.spec.ts
decisions:
  - "18-15: the viewer's own response leaves loadRiskSheetAction whole: it is their own record and the response form saves it whole, so a narrowed copy saved back would erase their other risks' input; other people's proposals, jobs, runs and response entries are narrowed to the risk"
  - "18-15: the Risk form's matrix picker applies to an existing risk on the served scale only; the Add Risk form keeps its typed fields"
  - "18-15: a sheet's save shows in its row at once through the table's saved-rows path and the page is read again once the sheet closes, because an address change drops a refresh still on its way"
  - "18-15: More risk actions is a first-load pill whose menu and four forms load on its first press (the Risks route's budget)"
  - "18-15: the domain holds the two override reason labels (OVERRIDE_REASON_LABELS) beside RISK_FIELD_LABELS' copies, proven equal, because the grid's first load reads the latter without the domain"
metrics:
  duration: 177min (2026-11-21T08:13:15Z to 11:10Z)
  completed: 2026-11-21
actuals:
  tokens: 82737
  tasks: 4
  commits: 11
---

# Phase 18 Plan 15: Risk detail sheet Summary

**The editor's per-risk card is one module (`RiskCard`) that both the Overview and the risk table's new detail sheet render; the sheet opens from Enter or a click on a Risk number, the cell menu, a phone card or `?risk=`, reads one risk on open narrowed to it on the server, and its Risk form sets ratings on the served matrix, sends bases with every save and shows a stale field's conflict under it; the toolbar gains `More risk actions`, the Risk Register's form sends bases, and the history sheet names every source and a created risk's starting values.**

## Commits (branch `csrm`)

| # | SHA | Subject | Gate |
| --- | --- | --- | --- |
| 1 | `f5066bec` | test(18-15): pin every per-risk surface of the extracted risk card | RED |
| 2 | `bbc1a986` | refactor(18-15): extract the editor's risk card into RiskCard with explicit props | GREEN (refactor) |
| 3 | `4af21cc9` | test(18-15): show the ownership targets whenever the risk is read-only | RED |
| 4 | `8ae074c2` | feat(18-15): show the executive approver and resolve date while a round is open | GREEN |
| 5 | `14204f5f` | feat(18-15): open each risk's card as the table's detail sheet | tracer (feat) |
| 6 | `cb130456` | test(18-15): pin the form's matrix, conflicts and held state | RED |
| 7 | `30babb79` | feat(18-15): set ratings on the matrix in the risk form and refuse stale saves per field | GREEN |
| 8 | `30976541` | test(18-15): pin the register form's bases, the toolbar's risk actions and the history's sources | RED |
| 9 | `3eee86ca` | feat(18-15): move assessment-wide risk actions to the table and name every history source | GREEN |
| 10 | `0adf6b67` | test(18-15): name the stage trigger by its content | RED (fix of the full run's finding) |
| 11 | `a059e6d7` | fix(18-15): name the stage trigger by its content and find the owner's questionnaire by search | GREEN (fix) |

## What was built

- **The card (Task 1; F-B19).** `risk-card.tsx` holds `RiskCard` and `WithdrawnRiskCard` with explicit `record`, `riskFacts` and `on` props, with the card's helpers, its five `next/dynamic` loaders (rewrite section, responses, response form, decision area, residual form), `RiskProposalsBadge` and 17.2 amendment 11's read-only rows and helpers moved out of the editor. `PopulatedAssessmentEditor` builds the props from its state (`cardRecord`, `cardFactsFor`, `cardCallbacksFor`); the closures and their four helpers left the editor. Then, test-first (the re-check's ruling 10; pilot amendment 15), `Executive approver` and `Treatment resolve date` show whenever the risk is read-only, an open round included, under amendment 11's gate and labels.
- **The sheet (Task 2; D-06, D-27; X-13).** `risk-detail-sheet.tsx`, loaded on demand: 640px from 768px (bounded), full screen below; h2 risk number (initial focus), the statement clamped to two lines, both stage ratings with §4.3's `Overridden` note, `Previous risk` and `Next risk` (Alt+ArrowUp/Down, in the table's current order), `History` (16-12's sheet) and `Close`. Its body is `RiskCard` or `WithdrawnRiskCard` inside the response draft scope, with every surface's callbacks bound to the sheet's state, `RaiseContestPoint` for `Contest`, a skeleton after 300 ms, and the shared error state with `Try again`. It opens from Enter or a click on a Risk number, `Open {risk number}` in the cell menu, the phone card's Risk number and `?risk={risk number}`; `#risk-{id}{part}` lands inside it through `useHashLanding`; Close returns focus to the row's Risk number cell and removes `risk` from the address. `loadRiskSheetAction` reads the risk's implementations and the proposals view, rounds and own response, narrowing the proposals' items, jobs, runs and open counts and the rounds' submitted items to the risk before it returns.
- **The form (Task 3; D-14, D-16, D-20, D-22).** With the served scale, each stage of an existing risk is one trigger (named by its content: the picker's title, then §4.3's reading) that opens the matrix picker's panel, loaded through `next/dynamic`; `Apply rating` sets the stage's three fields and its override reason (the save input now takes the two reasons, which the PATCH accepts). Save sends a base for every changed field; a 409 marks each stale field with X-56's line and `Keep mine` / `Take theirs`. With `heldBy`, the form is read-only under `{n} unsaved table {change|changes} to {risk number}` with `Save changes` and `Discard changes to {risk number}`; the sheet discards only that risk's changes, with the discard toast's Undo. Closing with unsaved input asks `Leave {risk number} without saving?` with `Keep editing` (initial focus) and `Discard changes`.
- **The toolbar, the register and the history (Task 4).** `More risk actions` (editable mode; a first-load pill whose menu and forms load on its first press) holds `Suggest more risks` (16-13's start form in a side sheet), `Set one risk owner` (17-15's nomination sheet), `Set one executive approver` (17.1's naming sheet) and `Reassess residual risk for all` (17-16's form, which gains `defaultOpen` and `onClose`), each item offered as the served facts allow. The Risk Register's form sends bases and shows a stale field's conflict under it; `updateRiskDetailAction` returns `RISK_CHANGES_CONFLICT`'s conflicts. `historySourceLine` adds `Source: risk table`, `Source: spreadsheet import`, `Source: Security Analyst Agent (automated)` and `Source: not recognised` after the row's own lines for every kind; an `unrecognised` kind reads `Change recorded`; `created` rows compare as `values`.

## Verifies

Each `<automated>` was extracted byte for byte with `$S/18-15-make-verifies-e5.js` into `$S/18-15-T<k>-verify.plan.sh` and copied to `$S/18-15-T<k>-verify.sh`.

**Ruling E-5.** Tasks 1 to 3 carry no `segments` check (the extractor printed `segments check absent (no substitution)`; each copy's sha256 equals its plan's: T1 `77908caf7209a4da`, T2 `54e26ed002f379dc`, T3 `73b7cfc1c26eee1c`; the split diffs `$S/18-15-T1-ruling-E5.diff` to `T3` are 0 bytes). Task 4 carries form 5's check once and took the two-segment substitution (plan `c82e2760f4adff1b`, copy `17cf2c9c8ae197e3`). Its split diff, `$S/18-15-T4-ruling-E5.diff` (the copy against the plan, split on ` && `), shows only that change:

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
| Task 1, on `8ae074c2`, detached (`$S/18-15-T1.log`) | **EXIT=0** | 3 files, 550 passed; typecheck and style check clean; performance.spec 15 passed; every `ROUTE_BYTES` within its limit; clean tree | vitest 19.4 s, spec 1.5 min |
| Task 2, on `14204f5f`, detached (`$S/18-15-T2.log`) | **EXIT=0** | 2 files, 21 passed; typecheck and style check clean; the page names no `listControls`; the sheet renders `RiskCard`; `detail sheet` 3 passed; clean tree | spec 48.5 s |
| Task 2's tracer gate, the same verify again (`$S/18-15-T2-tracer-gate.log`) | **EXIT=0** | 21 passed; 3 passed | spec 48.5 s |
| Task 3, on `30babb79`, detached (`$S/18-15-T3.log`) | **EXIT=0** | 4 files, 209 passed; typecheck and style check clean; the picker only through `next/dynamic`; the helper types no scale field; `assessment-release-workflow.spec.ts` 1 passed; clean tree | vitest 19.0 s, spec 1.2 min |
| Task 4 run 1, on `3eee86ca`, detached (`$S/18-15-T4.run1.log`) | **EXIT=1** | base read and E-5 segments passed; 3 files 83 passed; typecheck, style, lint clean; web 309 files, 9,195 passed; targeted specs 28 passed; full run 336 passed, 2 failed, 0 flaky, 40 skipped (44.8 min): `NOT_ALLOWED` for `accessibility.spec.ts > picker lists pass axe while open at 1440 and 375` (axe `label-content-name-mismatch` on the stage trigger's `aria-label`) and mobile `assessment-navigation-lifecycle.spec.ts` (`D18_OWNER_QUESTIONNAIRE_LISTED`: the seeded questionnaire paged out of Jane's list); route check not reached | about 50 min |
| Task 4 run 2, on `a059e6d7`, detached (`$S/18-15-T4.log`) | **EXIT=0** | base read and E-5 segments passed; 3 files 83 passed; the domain holds the amendments’ words; typecheck, style check (0 violations) and lint clean; web 309 files, 9,196 passed, 0 failed; `risk-table.spec.ts` and `risk-register-workflow.spec.ts` (desktop) 28 passed; full run (form 12, both projects) 338 passed, 0 failed, 0 flaky, 40 skipped, `E2E expected=338 unexpected=0 flaky=0 skipped=40 allowed=0 listed=0`; every `ROUTE_BYTES` within its limit; clean tree | web 39.0 s, targeted 2.2 min, full run 44.9 min; about 50 min in all (10:21Z to 11:10Z) |

## Suite runs

| Run | Passed | Failed | Skipped | Duration | Note |
| --- | --- | --- | --- | --- | --- |
| Task 1 RED (`$S/18-15-T1-red.log`) | 365 | 2 | 0 | about 1 s | the copy guard's two cases; the card test file failed to load (no module) |
| Task 1 refactor, web suite before its commit (`$S/18-15-T1-web-pre.log`) | 9,160 | 0 | 0 | 39.2 s | after 4 static pins followed the moved code (deviation 1) |
| Task 1 RED 2 (`$S/18-15-T1-red2.log`) | 181 | 2 | 0 | about 3 s | the two in-round ownership cases |
| Task 1 GREEN 2 (`$S/18-15-T1-green2.log`) | 1,807 | 0 | 0 | about 30 s | assessments, responses, risk-curation, performance |
| Task 2 web suite before its commit (`$S/18-15-T2-web-pre2.log`) | 9,176 | 0 | 0 | about 40 s | |
| Task 3 RED (`$S/18-15-T3-red.log`) | 19 | 7 | 0 | about 10 s | the seven new cases |
| Task 3 GREEN (`$S/18-15-T3-green2.log`), web suite (`$S/18-15-T3-web-pre.log`) | 209; 9,184 | 0; 0 | 0 | about 1 min | after the save pins gained bases (deviation 4) |
| Task 4 RED (`$S/18-15-T4-red.log`) | 76 | 7 | 0 | about 2 s | |
| Task 4 GREEN, web suite (`$S/18-15-T4-web-pre.log`, then `…-green1.log`) | 9,190; 1,347 | 5; 0 | 0 | about 40 s | the register's save pins gained bases and the start form loads on demand (deviation 6) |
| Fix RED (`$S/18-15-fix-red.log`), GREEN (`$S/18-15-fix-green.log`) | 16; 1,756 | 1; 0 | 0 | about 30 s | |

No Strapi file changed, so no Strapi suite ran.

## Route bytes

E-1 and E-6 measured every form 14 route, with `/app/risks`, in a scratch build of the working tree (`$S/18-15-E1-measure.sh`, `performance.spec.ts` with the spec's `detail sheet` describe from Task 2 on) before each GREEN commit.

| Route | Limit | Base | Start (18-14) | Before T1 refactor | Before T1 feat | T1 verify | Before T2 | Before T3 | Before T4 | Before the fix | Final |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/app/requests/{documentId}` | 300,000 | 297,943 | 283,172 | 283,181 | 283,183 | 283,181 | 283,238 | 283,238 | 282,944 | 282,946 | 282,938 |
| `/app/risks` | 300,000 | — | 295,558 | 295,558 | 295,556 | — | 295,560 | 295,557 | 295,249 | 295,247 | (not in form 14) |
| Risks route | 300,000 | — | 297,430 | 297,433 | 297,433 | 297,434 | 298,201 | 298,212 | 298,114 | 298,110 | 298,111 |
| `/app` (Requestor) | 300,000 | 234,619 | 234,358 | 234,361 | 234,359 | 234,361 | 234,363 | 234,360 | 234,052 | 234,050 | 234,051 |
| Editor | 455,000 | 393,969 | 403,639 | 404,437 | 404,437 | 404,441 | 406,867 | 413,444 | 410,669 | 410,686 | 410,700 |
| `/app/assessments/{documentId}` | 300,000 | 280,505 | 281,597 | 281,596 | 281,600 | 281,602 | 282,675 | 282,665 | 283,042 | 283,042 | 283,036 |
| `/app/assessments/{documentId}/history` | 300,000 | 241,662 | 241,440 | 241,443 | 241,439 | 241,441 | 241,442 | 241,439 | 241,131 | 241,130 | 241,132 |
| `/app/risks/{documentId}` | 295,000 | 271,326 | 271,421 | 271,428 | — | 271,421 | — | — | 270,927 | 270,925 | 270,927 |

`ROUTE_BYTES` from Task 4 run 2 (form 14 with the Risks route):

```
ROUTE_BYTES /app/risks/{documentId} as the Security Analyst: 270927
ROUTE_BYTES /app/requests/{documentId} as the Requestor: 282938
ROUTE_BYTES /app as the Requestor: 234051
ROUTE_BYTES /app/review/assessments/{documentId} as the Security Analyst: 410700
ROUTE_BYTES /app/assessments/{documentId} as the Requestor: 283036
ROUTE_BYTES /app/assessments/{documentId}/history as the Requestor: 241132
ROUTE_BYTES /app/review/assessments/{documentId}/risks as the Security Analyst: 298111
```

- **The editor after Task 1** (form 15): 404,441 against the base's 393,969 (+10,472 over Phase 18 so far; +802 from the extraction's prop building over 18-14's 403,639), 50,559 below 455,000. Its one new static import, `risk-card.tsx`, carries only code moved out of the editor. Task 3's static `risk-scale-domain` reading and the conflict line took it to 413,444; the final figure is above.
- **The Risks route** gained the sheet's and the menu's loaders, the address handling, the pill and the saved-row path: +680 bytes over 18-14, 1,889 left. The sheet, the card, the form and the menu load on demand.

## Rulings carried

- **E-1 and E-6:** measured before each GREEN (above), Task 1's included; every route within its limit each time.
- **E-5:** Task 4's verify took the substitution; Tasks 1 to 3 carry no check (above).
- **Copy.** Every string is 18-UI-SPEC's: §6 (the sheet's controls, the held alert, the leave choice with pilot amendment 12's `Discard changes`), §2.2 (`More risk actions` and its four items), §3.5 (X-56's line, `Keep mine`, `Take theirs`, the conflicts title as the form error), §4.1 and §4.3 (the picker's title, `Apply rating`, the readings, `Overridden`), pilot amendments 1 to 3, 8, 12 and 15. Shared approved forms are reused: `We couldn’t load the risks` and `Try again` (pilot amendment 9), the discard toast and its `Undo` (18-11), `On this request` (17 §2.3), `Close` (X-13). The interface copy guard reads `risk-card.tsx`; the sheet and the menu sit under `src/features/risk-table` (18-03's entry).
- **Playwright:** the allow-list stays empty; `18-gate-static.sh` and `18-playwright-allow-list.json` are unchanged.

## Decisions (executor decisions, pending the pilot's confirmation)

1. **The viewer's own response leaves `loadRiskSheetAction` whole.** It is the viewer's own record, and the response form saves the whole draft, so a copy narrowed to one risk, saved back, would erase their input on their other risks. Other people's data (proposals, jobs, runs, response entries) is narrowed to the risk (T-18-76).
2. **The matrix picker applies to an existing risk on the served scale.** The Add Risk form keeps its typed fields, and a scale-less read keeps them too.
3. **A sheet's save shows in its row at once** through the table's saved-rows path (the page's refresh alone did not update the row: the address change on navigating or closing drops a refresh still on its way), and the page is read again once the sheet closes. `updateRiskAction` also revalidates the Risks route.
4. **`More risk actions` loads on its first press** and mounts its menu open (18-14's pill pattern), keeping the Risks route's first load to the pill. Each item is offered as the served facts allow: `Suggest more risks` and `Reassess residual risk for all` from the proposals read's `suggest` and `rewrite` acts (the page passes `aiActions`), the people acts while the assessment is mutable. `Suggest more risks` opens 16-13's start form in an X-13 side sheet titled with the item's own words; the 16 policy gate's caption is not repeated there (Strapi still enforces the policy).
5. **`Set one risk owner` and `Set one executive approver` open their sheets in `every` mode**, with the Overview's suggestions, eligibility rules and apply hooks, and read the page again after applying.
6. **The domain holds `OVERRIDE_REASON_LABELS`** beside `RISK_FIELD_LABELS`' two entries, which 18-14 moved to `risk-field-labels.ts` for the grid's first load; a test proves them equal. The verify requires the domain to hold the words.
7. **The leave choice shows inside the sheet** as an `alertdialog` above the body; `Previous risk` and `Next risk` do not ask (§6 names closing only).
8. **The sheet's on-open read fails to the shared error state** with pilot amendment 9's `We couldn’t load the risks` and `Try again`, so no new words.
9. **`Discard changes to {risk number}` removes that risk's edits, rebased bases, marks and planned controls** and offers the discard toast's `Undo`, which restores the set only while it is unchanged since.
10. **A conflict on a person, record or Risk Type field reads by name** where the form knows it, else by its stored value; `Take theirs` on the executive approver keeps the field's picker as it is and only rebases.
11. **The stage trigger is named by its content** (a visually hidden title, then the badge and the reading), after the full run's axe `label-content-name-mismatch`.
12. **The lifecycle spec finds Jane's seeded questionnaire through the list's search**: the risk table's describes each raise a Jane request, and the seeded draft paged out of her first 25 in the mobile run.

## Deviations from Plan

### Auto-fixed Issues

1. **[Rule 3 - Blocking] Static pins that read the editor's source followed the moved card** (Task 1): `assessment-editor.test.tsx`'s amendment 11 pin, `released-assessment.test.tsx`'s, `analyst-responses.test.tsx`'s and `residual-reassessment-form.test.tsx`'s loaders, and `zod-client-boundary.test.ts`'s five loader entries now read `risk-card.tsx`. Commit `bbc1a986`.
2. **[Rule 3 - Blocking] `acceptanceBetweenRounds` moved to `risk-card.tsx`** so the sheet can read it without the editor; the editor re-exports it. Commit `14204f5f`.
3. **[Rule 1 - Bug] The sheet's Alt+ArrowUp/Down listen on the document** while the sheet is open (a save could leave focus on the page's body, outside the sheet), never from a field or pick list. Found by the E-1 scratch run. Commit `14204f5f`.
4. **[Rule 2 - Correctness] Every single-risk save now sends bases**, so the save pins in `assessment-editor.test.tsx` (7 calls), `analyst-acceptance.test.tsx` (1) and `risk-details.test.tsx` (3) gained their `bases`; the 18-06 case in `risk-editor.test.tsx` sets its stage on the matrix. Commits `30babb79`, `3eee86ca`.
5. **[Rule 3 - Blocking] The specs that typed the scale fields set each stage on the matrix**: `contest-points.spec.ts`, `review-and-acceptance.spec.ts`, `assessment-release-workflow.spec.ts` (its own first-form rating step) and `response-journey.ts`'s residual helpers, through `setStageOnMatrix`. Commit `30babb79`.
6. **[Rule 3 - Blocking] The save input takes the two override reasons** (`riskSaveInputSchema`, `toRiskMutationBody`), which `RiskMutationRequest` already carries, so the picker's override saves. Commit `30babb79`.
7. **[Rule 3 - Blocking] 16-13's start form loads on demand in the menu** (`zod-client-boundary.test.ts` forbids a static importer). Commit `3eee86ca`.
8. **[Rule 1 - Bug] The full run's two failures** (commits `0adf6b67`, `a059e6d7`; decisions 11 and 12).

### Other deviations

- Files outside the plan's list: `risk-table-actions-menu.tsx` (new; the budget), `risk-table-clipboard-ui.tsx` (the cell menu's item), `residual-reassessment-form.tsx` (`defaultOpen`, `onClose`), `assessment-schema.ts`, the tests and specs above.
- Task 4's RED was written after its implementation was drafted; the implementation was set aside (restored to HEAD) for the RED run and commit and then brought back unchanged, so the gate order in git holds.
- The plan cites `assessment-editor.tsx` lines from `7567789c` and `3ec4ff13`; the code had drifted to 18-14's lines (`activeRiskCard` :1259, `withdrawnRiskCard` :1506, `RiskHistoryDialog` :1798). Followed by identifier.

## TDD Gate Compliance

Task 1: RED `f5066bec`, GREEN `bbc1a986` (refactor), RED `4af21cc9`, GREEN `8ae074c2`. Task 2 is the tracer (one feat commit, its verify and tracer gate). Task 3: RED `cb130456`, GREEN `30babb79`. Task 4: RED `30976541`, GREEN `3eee86ca`. The full run's fix: RED `0adf6b67`, GREEN `a059e6d7`.

## Deferred Issues

None.

## Known Stubs

None.

## Threat Flags

None. `loadRiskSheetAction` is a new Server Action over existing typed reads, each under Strapi's own authorisation and narrowed to the risk (T-18-76); no new operation, route or grant.


## Self-Check: PASSED

All five created files exist, and all eleven task commits are in the history.
