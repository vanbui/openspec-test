---
phase: 18-risk-table-and-spreadsheet-interoperability
plan: 18
subsystem: web (everyone else's table: the read-only modes and their banners, the participant grid on request, the phone card list and its filters sheet, the route skip links)
tags: [risk-table, read-only, banner, participants, next-dynamic, phones, skip-link, budget, e2e, tdd]
status: complete
requires: ["18-03", "18-04", "18-05", "18-11", "18-13", "18-14", "18-15", "18-17"]
provides:
  - "risk-table-banner.tsx: RiskTableBanner({ mode, assessmentNumber, roundHref }), rendered on the server above the table; riskTableBannerLine; READ_ONLY_SECOND_LINE"
  - "participant-risk-table.tsx: ParticipantRiskTable (on demand through next/dynamic behind Show as table), PARTICIPANT_COLUMN_KEYS"
  - "risk-card-list.tsx: RiskCardList, RiskPhoneToolbar, RiskPhoneMore and the on-demand RiskFiltersSheet and RiskAddSheet; risk-phone-surfaces.tsx (the sheet, the menu, the create form)"
  - "risk-table-save.tsx: the save path, its Undo, the save alert and family X's cell lines, on demand (runSave, SaveAlert)"
  - "capability-navigation.tsx: RouteSkipLinks, rendered first by app-shell.tsx"
  - "risk-table-view.ts: withRoundDefaults (the Decision column in the Standard view's defaults while a round is open)"
  - "e2e: risk-table.spec.ts describes `read-only and participants` and `phones`; fixtures openResponseRoundOn, nameRiskOwner, questionnaireInReview"
affects: ["18-19 (the gate; the Risks route has 1,543 bytes left; Import and Export on phones come with 18-19's header actions; the import route inherits Skip to risks)"]
tech-stack:
  added: []
  patterns:
    - "A read-only banner that needs no client code renders on the server above a client table"
    - "Act-only code (a save's outcome handling, its Undo, its refusal copy) loads on the table's first change, not on its first load"
    - "A phone-only surface loads once matchMedia says phone; the grid's own minimal cards render until then"
    - "A dynamically loaded grid takes its rows from the page's own filter, so one Show filter governs the cards and the table"
key-files:
  created:
    - apps/csrm/src/features/risk-table/risk-table-banner.tsx
    - apps/csrm/src/features/risk-table/participant-risk-table.tsx
    - apps/csrm/src/features/risk-table/participant-risk-table.test.tsx
    - apps/csrm/src/features/risk-table/risk-card-list.tsx
    - apps/csrm/src/features/risk-table/risk-card-list.test.tsx
    - apps/csrm/src/features/risk-table/risk-phone-surfaces.tsx
    - apps/csrm/src/features/risk-table/risk-table-save.tsx
    - apps/csrm/src/features/risk-table/risk-table-modes.test.tsx
    - apps/csrm/src/components/shell/route-skip-links.test.tsx
  modified:
    - apps/csrm/src/features/risk-table/risk-table.tsx
    - apps/csrm/src/features/risk-table/risk-table-view.ts
    - apps/csrm/src/components/csrm/data-grid.tsx
    - apps/csrm/src/components/shell/capability-navigation.tsx
    - apps/csrm/src/components/shell/app-shell.tsx
    - apps/csrm/src/features/assessments/released-assessment.tsx
    - apps/csrm/src/features/assessments/released-assessment.test.tsx
    - "apps/csrm/app/(app)/app/assessments/[documentId]/page.tsx"
    - "apps/csrm/app/(app)/app/review/assessments/[documentId]/(record)/risks/page.tsx"
    - apps/csrm/e2e/helpers/risk-table-fixtures.ts
    - apps/csrm/e2e/risk-table.spec.ts
key-decisions:
  - "18-18: the save path, its Undo, the save alert and family X's cell lines load on the table's first change (risk-table-save.tsx), freeing 2,495 bytes on the Risks route for this plan"
  - "18-18: the read-only banner renders on the server from riskTableMode only; the Overview keeps the round's pause line on its Risks section too"
  - "18-18: the participant grid follows the page's own Show filter and keeps columns and sort under the opaque owner key; the card's h3 takes the landing focus"
  - "18-18: the grid's caption id is risks-grid (a risk- fragment names a card); Skip to risks shows from 768px on both routes"
  - "18-18: phones load their cards, Filters and sort and More only once matchMedia says phone; Import and Export on phones come with 18-19's header actions"
metrics:
  duration: 175min
  completed: 2026-11-22
actuals:
  tokens: 26677  # chars/4 over the added lines under apps/
  tasks: 3
  commits: 10
---

# Phase 18 Plan 18: Everyone else's table Summary

**A read-only table always says why (a server-rendered banner from riskTableMode), every participant opens the read-only, copyable grid of their projection on request above their cards, phones list risks as cards with a full-screen Filters and sort and edit one risk in its sheet, and `Skip to risks` reaches the risks in one step, with the Risks route back inside its budget by moving the save path off its first load.**

## Commits (branch `csrm`)

| # | SHA | Subject | Gate |
|---|-----|---------|------|
| 1 | `3666a5b9` | refactor(18-18): load the risk table's save path on demand | refactor (E-1 room) |
| 2 | `8cd8c0bf` | test(18-18): pin the participant grid on request and the card's anchor | RED (Task 1) |
| 3 | `68296b5c` | feat(18-18): give participants a read-only, copyable risk table on request | GREEN (Task 1, tracer) |
| 4 | `68243eb4` | test(18-18): pin the read-only modes, banners and skip link | RED (Task 2) |
| 5 | `88e2b21e` | feat(18-18): explain why the table is read-only and let keyboard users skip to it | GREEN (Task 2) |
| 6 | `ceeff3cc` | test(18-18): pin the phone card list and filters sheet | RED (Task 3) |
| 7 | `d6de88d8` | feat(18-18): show risks as cards on phones and edit one risk in its sheet | GREEN (Task 3) |
| 8 | `76006fbb` | fix(18-18): keep Show on phones and close each describe's response round | fix (Task 3's run 1 as RED) |

## What was built

- **Room first (E-1, E-6; as 18-14 did).** The Risks route had 176 bytes left. The save's outcome handling, its Undo, the save alert and family X's cell lines (`risk-table-save.tsx`, with `@/lib/api/risk-table-refusal-copy` behind it) now load on the table's first change, refused paste or save; the cell lines and the alert read the module once it is in. Measured in a scratch build before the commit: 299,823 → 297,328, every route within its limit, and the saving, Undo, Discard and SC3 conflict tests passed in the same build.
- **The read-only banner (§7.1; D-05).** `RiskTableBanner({ mode, assessmentNumber, roundHref })`, rendered by the Risks page on the server above the table, so it adds no client code. It reads only the server's `riskTableMode`: `ASSESSMENT_NOT_MUTABLE` → `{assessment number} is released, so its risks are read-only.`; `RESPONSE_ROUND_OPEN` → 17 §5.1's `roundPauseLine` (`CirclePause`); `ACCEPTANCE_ROUND_OPEN` → 17.1 §5.2's `acceptancePausedLines(n).risks` (`CirclePause`) and `Go to round {n}` to the Overview's `#acceptance-round`; `ACTOR_IS_RISK_OWNER` / `ACTOR_IS_EXECUTIVE_APPROVER` → 17.1 §5.4's `namedPartLine` (`LockKeyhole`); then `You can still select, copy and export the risks.` The grid's reason code never shows.
- **The read-only table.** Read-only drops `Add row` and `More risk actions` (as before); the bar now opens in a read-only mode with its selection group alone, `{k} selected` and `Clear selection` (Withdrawn keeps `Reinstate`, since the served mode is editable there); edit keys announce `These risks are read-only, so nothing changed.`; Ctrl+C copies. While a round is open the page applies `withRoundDefaults`, so the Standard view shows `Decision` and `Reset to view` keeps it.
- **The participant grid on request (pilot amendments 5 and 14; ruling 16).** From 768px `Show as table` (outline small, `Table2`, `aria-pressed`) sits at the end of the `Identified risks` heading row, after `Show`; it loads `ParticipantRiskTable` through a module-level `next/dynamic` loader (skeleton region with `aria-busy` while it loads) above the cards, which never leave; it reads `Show as cards` once shown; the choice is not remembered. The grid is `RiskTable` read-only with exactly `PARTICIPANT_COLUMN_KEYS` (the participant projection and `Decision`; never `AI proposed`), search, sort, per-column filters, the chooser, the keymap and copy; no views menu and no `Show` of its own (it takes the rows the page's `Show` gives). Each Risk number cell holds the link to the card (`participantRiskCardHref`), 17.2's roll-up `ContestMarker` with `targetRisk` and the served counts, and `Your risk`. Columns and sort are kept at `csrm:participant-risk-table:{opaque owner key}`. Focus moves to the grid's caption once loaded. `released-assessment.tsx` imports nothing of the grid statically.
- **The card's anchor (F-W17).** Each card keeps `id="risk-{documentId}"` (equal to `riskCardId`), its h3 takes `tabIndex={-1}`, and the view lands a fragment or a same-page click on the card through `useHashLanding`, focusing the h3. A grid link click lands in place, keeping the page's `?risks=` filter.
- **Phones (§11; D-26).** Below 768px the Risks route loads `risk-card-list.tsx` once `matchMedia` says phone: the cards (the Risk number with the residual rating badge, the statement clamped to three lines, `Owner: {name or Not set} · {treatment status}`, `AI values to confirm` with its count and the contest count where served, X-27's facts for a withdrawn card, `ChevronRight`; the number's hit area covers the card), then `Filters and sort` (`SlidersHorizontal`) and, for an analyst in editable mode, `More` with `Add risk`. `Filters and sort` opens a full-screen sheet (the view choice as a radio list, `Show`, sort with `Sort ascending` / `Sort descending`, every column's filter in the filter popover's words, primary `Show {n} risks`); `Add risk` opens the Risk form in create mode, full screen, with its own Save. Both load on demand again. A card opens the detail sheet full screen, where one risk saves with `Save risk`. No grid, range, fill or paste exists on phones. The views menu, the chooser, `Add row` and `More risk actions` are not offered there; `Show` stays, as 18-14 left it, and the sheet holds it too.
- **Skip links (UAT-063; form 15).** `RouteSkipLinks` lives in `capability-navigation.tsx` and `app-shell.tsx` renders it before `Skip to main content`, importing nothing new. From 768px: on the Risks route and its sub-routes `Skip to risks` → `#risks-grid` (the grid's caption, `DataGrid`'s new `captionId`); on `/app/assessments/{id}` → `#released-risks` (`Identified risks`, now `tabIndex={-1}`); elsewhere nothing.

## Verifies

E-5's `segments` substitution applies only to Task 3's verify (Tasks 1 and 2 carry no segments check; their copies are byte-identical to `.plan.sh`, `cmp`-checked). Task 3's split diff (`$S/18-18-T3-ruling-E5.diff`), verbatim:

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

| Task | Log | Exit | Notes |
|------|-----|------|-------|
| Pre-change measurement (Task 1's last segment with forms 1 and 3) | `18-18-T0-measure.log` | 0 | 15 passed; participant page 283,076 |
| 1 | `18-18-T1.log` | 0 | vitest 90; `read-only and participants` 2 passed; performance 15 passed; every ROUTE_BYTES within its limit |
| 1, tracer gate | `18-18-T1-tracer-gate.log` | 0 | the same, again end to end |
| 2 | `18-18-T2.log` | 0 | vitest 100; `read-only and participants` 6 passed |
| 3, run 1 | `18-18-T3.run1.log` | 1 | web 9,322; full run 348 passed, 3 failed (mobile), 0 flaky, 41 skipped, 59.1 min: `NOT_ALLOWED` UX07 and two risk-curation journeys; fixed in `76006fbb` |
| 3, run 2 | `18-18-T3.run2.log` | 0 | web 9,322 passed (321 files); full run `E2E expected=352 unexpected=0 flaky=0 skipped=40 allowed=0 listed=0`, 49.6 min; every ROUTE_BYTES line within its limit; clean tree |

## Assertion counts (base `ddc795e4` → now, `expect(` calls)

| File | Base | Now | Tests |
|------|------|-----|-------|
| `e2e/risk-table.spec.ts` | 358 | 417 | 26 → 35 |
| `src/features/assessments/released-assessment.test.tsx` | 376 | 391 | 83 → 87 |
| `src/features/risk-table/participant-risk-table.test.tsx` | 0 | 16 | 0 → 4 |
| `src/features/risk-table/risk-table-modes.test.tsx` | 0 | 17 | 0 → 9 |
| `src/features/risk-table/risk-card-list.test.tsx` | 0 | 17 | 0 → 4 |
| `src/components/shell/route-skip-links.test.tsx` | 0 | 8 | 0 → 4 |

## Suite runs

| Run | Result | Duration |
|-----|--------|----------|
| RED, Task 1 | 3 failed + the missing module, 83 passed | — |
| E-1 scratch, refactor (`18-18-E1-refactor.log`) | 20 passed (performance 15, saving, Undo, Discard, SC3 ×2) | 1.8 min |
| E-1 scratch, Task 1 (`18-18-E1-T1.log`) | 15 passed, 1 failed (the fixture's AI decision on a target with nothing proposed: 400; fixed in the fixture, app tree unchanged) | 1.5 min |
| Targeted `read-only and participants` (`18-18-T1-e2e-a.log`) | 2 passed | 47 s |
| Unit, Task 1 touched areas | 1,496 passed (52 files) | — |
| RED, Task 2 | 5 failed + the missing module | — |
| E-1 scratch, Task 2 (`18-18-E1-T2.log`) | 18 passed, 1 failed (the Decision header's name begins `Sort by`; spec fixed) | 1.9 min |
| Unit, Task 2 | 2,463 passed, then 552 guards after the caption rename | — |
| RED, Task 3 | the missing module | — |
| E-1 scratch, Task 3 (`18-18-E1-T3.log`) | 14 passed, 2 failed: **the Risks route at 300,218 (HEADROOM_FAIL)** and a strict-mode locator; both fixed before the commit | 1.6 min |
| E-1 scratch, Task 3 again (`18-18-E1-T3b.log`) | 17 passed, 1 failed (the questionnaire's `Edit question: …` name; spec fixed); Risks route 298,464 | 4.6 min |
| Targeted UAT-039 test (`18-18-T3-e2e-q.log`) | 1 passed | 43 s |
| Lint, then the full web suite (`18-18-T3-web.log`) | lint clean; 9,322 passed (321 files) | 39 s |
| Task 3 verify, run 1: web suite, then the full Playwright run | 9,322 passed; Playwright 348 passed, 3 failed, 0 flaky, 41 skipped (`E2E expected=348 unexpected=3 flaky=0 skipped=41`) | 59.1 min |
| Targeted check of the fix (`18-18-fix-check.log`; both projects: performance, the two 18-18 describes, the two risk-curation journeys, UX07) | 30 passed; E-1: Risks route 298,456 | 4.3 min |
| Task 3 verify, run 2: web suite | 9,322 passed (321 files) | — |
| Task 3 verify, run 2: full Playwright | 352 passed, 0 failed, 0 flaky, 40 skipped; `E2E expected=352 unexpected=0 flaky=0 skipped=40 allowed=0 listed=0` | 49.6 min |

Against 18-17's 343/0/0/40, the full run gains exactly this plan's nine desktop tests in `risk-table.spec.ts` (`read-only and participants` six, `phones` three): 352/0/0/40. The skipped 40 are unchanged. Run 1's 41 skipped include the one serial test skipped after a failure in its describe.

## Route bytes

| Route (limit) | Pre-change | Refactor (scratch) | Task 1 verify | Task 2 (scratch) | Task 3 (scratch, final fix) | Final (Task 3 verify) |
|---|---|---|---|---|---|---|
| Risks route (300,000) | 299,823 | 297,328 | 297,508 | 297,654 | 298,464 | 298,457 |
| `/app/assessments/{documentId}` (300,000) | 283,076 | 283,077 | 284,204 | 284,333 | 284,791 | 284,787 |
| Overview (455,000) | 412,319 | 412,310 | 410,716 | 410,908 | 410,365 | 410,379 |
| `/app/requests/{documentId}` (300,000) | 283,069 | 283,075 | 283,092 | 283,211 | 283,669 | 283,661 |
| `/app` (300,000) | 234,195 | 234,196 | 234,254 | 234,374 | 234,831 | 234,830 |
| `/history` (300,000) | 241,314 | 241,318 | 241,374 | 241,496 | 241,953 | 241,950 |
| `/app/risks/{documentId}` (295,000) | 270,975 | 270,976 | 271,036 | 271,156 | 271,089 | 271,093 |
| `/app/risks` (E-1) | 295,374 | 295,375 | — | 295,553 | 296,071 | — |

The participant page's `ROUTE_BYTES` line before the change read `ROUTE_BYTES /app/assessments/{documentId} as the Requestor: 283076`, and after Task 1 `284204`, within 300,000 (ruling 16). The first Task 3 scratch read the Risks route at 300,218 with the cards static: a D-24 stop, fixed in the plan (decision 18) before the commit. Every line of the final run:

```
ROUTE_BYTES /app/risks/{documentId} as the Security Analyst: 271093
ROUTE_BYTES /app/requests/{documentId} as the Requestor: 283661
ROUTE_BYTES /app as the Requestor: 234830
ROUTE_BYTES /app/review/assessments/{documentId} as the Security Analyst: 410379
ROUTE_BYTES /app/assessments/{documentId} as the Requestor: 284787
ROUTE_BYTES /app/assessments/{documentId}/history as the Requestor: 241950
ROUTE_BYTES /app/review/assessments/{documentId}/risks as the Security Analyst: 298457
```

**UI-02's closure** (`12-ai-context-suggestions-and-provenance/deferred-items.md` :8): the detail sheet's form column at 375 × 812 measures **293px** (its `form` element's width, logged by the `phones` step), against Phase 12's 229 of 360. The risk card no longer sits inside another card on a phone; the sheet holds it full screen.

## Decisions (executor decisions, pending the pilot's confirmation)

1. **Room by moving act-only code (E-1, E-6).** The save's outcome handling, Undo, save alert and family X's lines load on the first change (`risk-table-save.tsx`); the table keeps every piece of state and hands the module a context. No behaviour changed; the saving, Undo, Discard and conflict specs pass.
2. **The banner renders on the server** in the Risks page, so the route gains no client code for it, with `role="status"` and the shared `Alert`'s default variant (the shared `Alert` has no info variant, and adding one would touch a module on every route).
3. **The named analyst's line is 17.1 §5.4's `namedPartLine`**, the successor of 17 §5.2's line, which names both the risk owner and the executive approver. 17 §5.2's own sentence names only the risk owner and no longer ships anywhere.
4. **The Overview keeps the round's pause line** on its Risks section (18-17's decision 31) beside the Risks route's banner: the Overview is where the round is run, and §1.2's section is the risks' summary there.
5. **The Decision default is applied on the server** to the Standard view while a round is open (`withRoundDefaults`); `Reset to view` keeps it. Choosing Standard again from the views menu reads the built-in definition, which does not know the round. This is a small gap, recorded for the pilot.
6. **A read-only bar** opens for a range in every read-only mode, participants included, with `{k} selected` and `Clear selection` only; Withdrawn keeps `Reinstate`.
7. **The card's h3 takes `tabIndex={-1}`, not the card.** `landOn` focuses a focusable target itself, so a focusable card would take the focus. The spec asserts the h3, as `Accessibility contract` 2.4.3 asks. The card keeps 17.2-14's id.
8. **The participant grid follows the page's `Show` filter** (`All risks`, `Your risks`, `Awaiting your decision`) and has no `Show` of its own, so one filter governs cards and table. Its first view's order follows those rows until the view code loads.
9. **`ParticipantRiskTable`'s props** are `assessment`, `risks`, `controlsByRisk`, `ownRiskIds`, `contestFacts` and `memoryKey` (the plan's `viewerParts` drifts to `ownRiskIds`, which is what the view holds). The projection's columns are filtered in the on-demand module (`PARTICIPANT_COLUMN_KEYS`), so `risk-table-columns.ts`, on the Risks route's first load, is unchanged.
10. **The storage key uses the opaque draft owner key** (`csrm:participant-risk-table:{draftOwnerKey}`), as the analyst's view memory does (T-13-32), not a raw user id.
11. **Inside a grid cell the card link takes `tabIndex={-1}`** (one tab stop per grid; APG), and Enter on a Risk number follows it. The roll-up marker stays a button, as on the card.
12. **RiskTable's participant form** is one prop, `participant: { numberCell, keep }`: no views menu, no `Show`, the owner's number cell, and the definition handed to the owner instead of the address.
13. **Maya on the Risks route gets the route's permission state**, not the in-shell not-found the plan's text names. The review gate refuses her before any read (D-23; pilot amendment 7), and a real id reads exactly as a missing one (18-05's spec). On the participant page she gets the not-found (`expectNotFoundForMaya`), and Strapi's 404 (`expectApiRefusals`, stage `released-for-response`, with Riley named owner of one risk for its probes).
14. **`nameRiskOwner` takes a display name**, not an email: the fixture's people search reads display names, as `personId` does.
15. **The caption's id is `risks-grid`.** A `risk-` fragment names a risk's card: 18-17's grep test refuses `#risk-` outside the card helpers, and the sheet's forwarding reads such fragments.
16. **`Skip to risks` shows from 768px on both routes.** Below 768px the Risks route shows cards and the grid's caption is not displayed, so a link to it would land nowhere.
17. **Phones' `More` holds `Add risk`; `Import` and `Export` are not there yet.** 18-19 builds the import route and places `Import` and `Export` in the Risks header's actions, which show at every width. A phone `Import` now would open a missing route.
18. **The phone surfaces load once `matchMedia` says phone.** A static card list measured the Risks route at 300,218 (D-24). Until the module is in, and at every wider width, the grid's own minimal cards (number and statement) render, so a phone never shows an empty list.
19. **`Add risk` on a phone is the Risk form in create mode**, full screen, with its own Save (`RiskEditor` `mode="create"`, the options as the detail sheet builds them). The detail sheet has no create mode of its own. This revives the create mode that 18-17 found unused.
20. **The filters sheet's words are approved ones.** They are `View`, `Show`, `Sort`, `Sort ascending`, `Sort descending`, `Filter`, `Contains`, `From`, `To`, `Is empty` and the column headers (§5.1, §5.2, the column menu and the filter popover), with `Close`. `Show {n} risks` reads `Show 1 risk` for one (amendment 18's rule that nothing reads "1 risks").
21. **The card's line 4 reads `AI values to confirm` with its count**, and the contest count as the grid's `Contest points` column reads it, where the page serves the counts. The treatment status shows as served (`In Progress`).
22. **`Show as table` is offered where the page passes the record** (`riskTable`: the participant view of `/app/assessments/{id}`). Every participant reaches that view.

## Deviations from Plan

### Auto-fixed Issues

1. **[Rule 3 - Blocking] The Risks route had 176 bytes for this plan's work.** It was fixed by moving the act-only save path behind an import (commit 1; decision 1). E-1 measured it before the commit.
2. **[Rule 3 - Blocking] The fixture's AI decisions were refused (400)** on targets with nothing proposed. `openResponseRoundOn` now decides only targets whose `aiProvenance.outstanding` is above 0.
3. **[Rule 1 - Bug] A route at its limit (D-24).** The first Task 3 build read the Risks route at 300,218. The phone module now loads only once the width is a phone's (decision 18): 298,464.
4. **[Rule 3] `matchMedia` is missing in jsdom.** The phone loader keeps the grid's own cards when a browser has no media queries.
5. **[Rule 3] A caption id collided with 18-17's guard** (decision 15).
6. **[Rule 1 - Bug] Hiding `Show` below 768px broke risk-curation's two mobile journeys** (Task 3's run 1). 18-14 keeps `Show` on phones, so it shows again, and `Filters and sort` holds it as well (`76006fbb`).
7. **[Rule 1 - Bug] The describes left response round 1 open.** UX07 then met Jane's `My risk assessments` count at `?awaiting=me`. Both describes now close their round in `afterAll` (`closeResponseRoundOn`; `76006fbb`).

### Other deviations

- Plan text vs. tree: `Show as table` is prop-gated (`riskTable`), because the participant read carries no `documentId`, so the page passes it.
- Test corrections inside GREEN commits, none of which changes what a test proves:
  - the participant test's navigation mock gains `usePathname`, which the roll-up marker reads;
  - its rating fixture reads `Moderate`, a contract rating (`Medium` is not);
  - the card test mocks the Risk form, whose Server Actions load server-only code;
  - the card test filters by `Treatment status`, because with no served scale a rating reads `Not on the scale` (D-21);
  - the view cases pass `riskTable`;
  - the skip-link test reads `#risks-grid` and `max-md:hidden`;
  - three spec locators were fixed (the Decision header's `Sort by` name, the saved statement's card, and `Edit question: …`).
- The plan's `nameRiskOwner(request, fixture, { riskNumber, userEmail })` takes `displayName` (decision 14).

## Findings for the pilot

1. **`Reinstate` was already reachable in the grid** through 18-14's `Show` (`Withdrawn ({w})`), where the bar offers it. This plan keeps it there: in the read-only bar change, it stays because the served mode is editable under Withdrawn.
2. **The shared chunk moved about +450 bytes on every route in Task 3** (`/app` 234,374 → 234,831). That is the rehash of the shared dynamic-import and lucide chunks; every route stays well inside its limit.
3. **`ASSESSMENT_NOT_MUTABLE`** is Strapi's `isMutableAssessment` false: a release fact, or a status other than draft or in review. The banner's `is released` line is therefore true for every record that reaches it today. A future closed-without-release status would need its own line.
4. **Decision 5's gap:** picking Standard from the views menu during a round drops `Decision` until the next visit.
5. **`More risk actions` is not offered below 768px** (§11's phone toolbar names `More` with `Add risk` and `Import` only). Its assessment-wide acts (`Suggest more risks`, `Set one risk owner`, `Set one executive approver`, `Reassess residual risk for all`) are therefore not offered on the Risks toolbar at phone widths. The pilot may want them in the phone `More`.
6. **18-19 inherits:** phones' `Import` and `Export` (decision 17); `Skip to risks` on the import route (it matches `/risks/` sub-routes); the Risks route has 1,543 bytes left.

## TDD Gate Compliance

Each task has its RED `test(18-18)` commit before its GREEN `feat(18-18)` commit: Task 1 `8cd8c0bf` → `68296b5c`, Task 2 `68243eb4` → `88e2b21e`, Task 3 `ceeff3cc` → `d6de88d8`. Each RED failed when run, and its log is in `$S`.

## Deferred Issues

None.

## Known Stubs

None. The phones' `Import` and `Export` are not stubs: no control is shown, and 18-19 owns them (decision 17).

## Threat Flags

None. No new endpoint, auth path or schema. The participant grid shows only what the participant read serves (T-18-46; `PARTICIPANT_COLUMN_KEYS`, no `aiValuesToConfirm`). Maya is refused in the UI and the API (T-18-47). The participant page measured within 300,000 before and after (T-18-85).

## Self-Check: PASSED

Every created file exists, and every commit above (`3666a5b9`, `8cd8c0bf`, `68296b5c`, `68243eb4`, `88e2b21e`, `ceeff3cc`, `d6de88d8`, `76006fbb`) is in the history. Task 3 run 2 ended `EXIT=0` with a clean tree.
