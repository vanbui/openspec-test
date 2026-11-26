# Chunk B dispositions: 18-03, 18-05, 18-11 to 18-15 and the 18-UI-SPEC pilot amendments (revision iteration 2, 2026-11-17)

`D` below is `wt18/.planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/`. I wrote only the seven plans and the last section of `18-UI-SPEC.md` there.

Nothing was committed, staged or built. The main checkout's `git status --short` was empty when I last checked; the 17.2-12 executor had committed its work by then. Code anchors were read in the main checkout at 17.2-12's first commits (`d4cb0a20`, `7567789c`, `474ef80c` to `36f886fa`). By then 17.2-11 was complete and 17.2-12's first step (ruling 26) had landed.

Checks run after the edits:
- `verify plan-structure --ws csrm`: all seven `valid: true`, 0 errors, 0 warnings. Task counts: 03 has 3, 05 has 5, 11 has 3, 12 has 4, 13 has 3, 14 has 3, and 15 has 4 (ruling 21).
- Front matter parses as YAML (js-yaml 4.3.2, read from the main checkout's store) in all seven.
- Every task's `<files>` union equals `files_modified` in all seven.
- No two plans in the same wave share a file, checked over all 19 plans. Waves: 2 is 03+04; the rest have one plan each.
- The form checker `rev/chunk-B/check.js` (chunk A's checker, extended) found 0 issues in all 23 `<automated>` commands. It uses `rev/chunk-B/forms.json`: chunk A's extraction plus form 14's lists a and c from `probe/forms/`. It checks:
  - form 1 opens every command;
  - form 3 follows form 1 in every Playwright or `served-operations:write` verify, and each of their `<fails_when>` opens with the `EXIT=0` clause;
  - form 4 is exact, and every command ends with it;
  - form 5's second read is exact wherever `$BASE` is used, and no `PHASE_18_BASE` literal reaches git;
  - form 12 and form 14 are exact, with `T0` right before the measured run, and the last command of each plan carries the route measurement (form 14 list a for 18-03, list b elsewhere);
  - form 16 follows every typecheck;
  - form 2's five bullets, then form 15's five bullets, are in every plan's hard rules, and form 9's header is verbatim;
  - none of `! grep`, `grep -F` with `-i`, `netstat`, `pnpm()`, "Git Bash" outside form 2, `EPERM`, "three operator items", "never staged" outside form 2, or a top-level `;`;
  - plans over 15 files have a scope note.
- `od -c` on the backslash text shows the bytes intact: form 4's `\.d\.ts` and `\?\?`; 18-05's `^(\+\+\+|---) ` and `"3\.14\.13",?$`; 18-11's `fetch\(`; 18-13's `mso-number-format:'\@'`.

## 1. Dispositions, finding by finding

### In every plan (03, 05, 11, 12, 13, 14, 15)

**F-B1, F-B2, F-B3, F-B4 (forms 1 to 6).**
- Form 1 opens all 23 commands.
- Each `## Hard rules (every Phase 18 plan)` opens with form 2's five bullets. The Git Bash preamble, `netstat`, `EPERM` and "the three operator items" are gone.
- Form 3 follows form 1 in all 16 commands that run Playwright: 03-3, 05-1 to 05-3, 11-1, 11-3, 12-1, 12-4, 13-1, 13-3, 14-1, 14-3 and 15-1 to 15-4.
- Every Playwright run, targeted or full, is form 6's background run. Each `<fails_when>` opens with the `EXIT=0` clause, and targeted runs name `--project=desktop`.
- `served-operations:write` runs only in the actions of 11 and 14. Each run is background, after form 3, with its own log ending `EXIT=0`.
- Form 4 ends every command.
- Form 5's second read is used in 03-3, 05-1, 05-3 and 15-4.

**F-W10 (form 16).**
- `check-semantic-styles.mjs` follows every typecheck.
- No plan of mine runs `api:check`: none changes the specification. 11 and 14 now say "Changes the specification? No (no contract key; the delta is unchanged)".

**F-W11 (form 9).**
- The header is verbatim in all seven, followed by a reliance list of anchors read on 2026-11-17, the outputs of earlier 18 plans, and a "Re-check at 17.2's close" sentence.
- "Written ahead." and "Stage 3 re-runs the plan check" are gone.

**Form 15.** Its five bullets follow form 2's five in all seven: the editor's budget, shared modules on measured routes, loading boundaries, no animation dependency, and lms's fixed inputs.

**F-B20 (form 14).** Every plan's last task ends with a background route measurement:
- **The full form 12 run with form 14 (ruling 4):**
  - 18-03 T3, with list a (six routes; before 18-05);
  - 18-05 T5, with list b;
  - 18-15 T4, with list b.
- **A targeted `performance.spec.ts --project=desktop` run with list b, `T0` right before it:** 18-11 T3, 18-12 T4, 18-13 T3 and 18-14 T3.
- **Extra measurements:**
  - 18-05 T2 measures the Risks route right after committing its entry (ruling 17);
  - 18-15 T1 measures the editor after the card extraction (form 15).

**F-W23 (the interface copy guard).**

| Plan | Added to the guard | Approved copy |
| --- | --- | --- |
| 18-03 | `'src/features/risk-table'` to `guardedDirectories` (:93 to :101, read recursively, so later risk-table modules are covered); `column-chooser.tsx` and `data-grid.tsx` to `guardedFiles` | — |
| 18-05 | `record-local-nav.tsx` and the Risks `page.tsx` | It ships the first Phase 18 title (amendment 7), so it checks in `approved-copy/18-UI-SPEC.md` with its README row |
| 18-11 | `src/lib/api/risk-table-refusal-copy.ts` | — |
| 18-12 | nothing: all its modules sit under `src/features/risk-table` | — |
| 18-13 | `'src/lib/spreadsheets'` | — |
| 18-14 | `'src/features/saved-views'` | — |
| 18-15 | `src/features/assessments/risk-card.tsx` (the card's copy moves out of the guarded `assessment-editor.tsx`) | — |

**Copy.** Every new string in my plans comes from the 18-UI-SPEC body or its pilot amendments. I found one invented string: 18-05's `We couldn’t load the risks`. It is now amendment item 9.

### 18-03 (wave 2; 30 files, with a scope note at :76)

**Ruling 14 (F-B17).**
- Recorded decisions "The review lists' loading boundaries" (:168) and "The guard" (:169); Task 3, first RED/GREEN pair (:271 on).
- The three boundaries take their skeletons from server modules, in 17.2 ruling 22's form:
  - `review/assigned` and `review/requests` use `assessment-list-skeleton.tsx`, 17.2-12's module, extended with the queue headers and `AssessmentRequestListSkeleton`;
  - `review/questionnaires` uses the new `questionnaire-review-list-skeleton.tsx`.
- They use `Skeleton` and plain table markup, because `components/ui/table.tsx` is a client module. `assessment-list.test.tsx` :1030's header case still holds.
- `assessment-list.tsx` re-exports the moved pieces.
- `knownBoundaryImports` loses :23, :24 and :26.
- The scan roots become `clientModuleRoots` (`src/components`, `src/features`). I read every boundary on 2026-11-17, and no boundary imports a client module from `src/components/` today, so the wider scan adds no exception.
- Test-first. The guard, the three boundaries and both skeleton modules are listed. Re-check at 17.2's close is marked.

**Ruling 12.**
- "The regions' scroll margin" (:167).
- `scroll-mt-header-h-sm md:scroll-mt-header-h-md` goes on the DataTable's desktop scroller and the DataGrid's container. These are the `--spacing-header-h-*` tokens (`semantic.css` :105 to :106) that the root's `scroll-padding-top` uses.
- `data-table.test.tsx` asserts both classes on both regions.

**F-B20.**
- "Column chooser" (:164): the chooser loads through a module-level `next/dynamic` and only when `columnChoice` is passed.
- `data-table.tsx` keeps no static import of the chooser, `Popover`, `Sheet` or `ColumnChoice`. The 03-3 command checks this, and Task 1 checks that the grid's features stay in `data-grid.tsx`.

**Ruling 20.** "Requests' assignee column" (:166), citing 18-UI-SPEC pilot amendment 6. The truth and the behaviour now say checked by default, and not offered on Assigned to me.

**F-W17.** The table-core path in `read_first` is `node_modules/.pnpm/@tanstack+table-core@9.2.4/node_modules/@tanstack/table-core/dist/features/cell-selection/cellSelectionFeature.types.d.ts` (:129, checked to exist).

**Ruling 4.** 03-3 ends with form 12 and form 14 list a.

**Other defects found and fixed:**
1. **The Export seam.** The plan said the visible columns pass "to 19-06's export slot" in the DataTable. No such slot exists: each review page renders `ListExportButton` in its header (`review/requests/page.tsx` :32, `assigned` :41, `questionnaires` :56, `assessments` :38).
   - The fix (:165): a zod-free, client-free `column-choice-storage.ts` (`COLUMN_CHOICE_LISTS`, `readStoredColumnChoice`, `writeStoredColumnChoice`).
   - `ExportButton` gains `columnChoiceKey`. On open it reads the stored choice, filtered to the view's export keys, which equal the lists' accessor keys. `ListExportButton` passes the key through, and the four pages pass it.
   - This adds 8 files. See decision 1.
2. **The storage key.** The DataTable has no user id; its `densityUserId` is a list name for these lists. The key is therefore `csrm:data-table-columns:{listKey}`, "per browser per list like density" (UI-SPEC §5.4).

### 18-05 (wave 3; 20 files, with a scope note)

**Ruling 15 (F-B18).**
- `playwright.config.ts` is gone from `files_modified`, Task 1's files and the acceptance.
- "Phase spec" (:143): desktop project only. Later phone describes set `page.setViewportSize({ width: 375, height: 812 })`, as `analyst-insights.spec.ts` :274 to :279 does.
- 05-1 proves the config unchanged since the base.

**F-B21.**
- Task 1's `<precondition>` (:185) and 05-1's region-scoped check: `knownBoundaryImports` holds no `review/assessments/[documentId]/loading.tsx`, else stop.
- Today this holds: `d4cb0a20` removed it. Re-check at 17.2's close is marked.

**F-B17.**
- "Loading" (:136): `(record)/risks/loading.tsx` uses the server `risk-table-skeleton.tsx`, with the Standard view's columns and the default density.
- The guard's server-module case gains it, and 05-1 checks both.

**Ruling 17 (F-B20, F-W15).**
- "Budget" (:142): the Risks entry and `KeyRouteEntry.resolve.suffix` (:88, appended at the resolver :209 to :219) are committed alone first, then measured in the background. A breach stops the plan for a D-24 triage. 05-2 proves `ROUTE_BUDGET_OVERRIDES` (region-scoped) names no `/risks`.
- The 1.5 × median override text is deleted. The `exception` option (:251) now excludes the budget.

**F-B22.**
- "Lag harness": a measure mode (`RISK_TABLE_LAG_MODE=measure`, Task 2 only). In it, breaches are written to each fixture's JSON with `complete: true`, and 05-2 checks the JSON, not the thresholds.
- The 1,000-risk fixture runs only with `RISK_TABLE_LAG_1000=1`, so full runs carry the 150-risk fixture, as 18-19's gate says.
- Task 5 (:279) now always runs as the threshold gate ("The threshold gate", :145): virtualise first for `virtualise`, otherwise assert.

**F-W14.**
- "The spike's record" (:144): Task 3 records `SPIKE_DECISION=pass|exception|virtualise` on its own line. An `exception` adds `SPIKE_EXCEPTION=<screen-reader|lag-150|lag-1000>: <reason>`.
- The working summary is committed before Task 5, so form 4 holds.
- 05-3 branches on the decision:
  - for `virtualise`, it runs the gate's own check: exactly the one added `"@tanstack/react-virtual": "3.14.13",` line, the lockfile adding only the two TanStack keys, and `aria-rowindex`;
  - otherwise, it proves `@tanstack/react-virtual` absent and the manifest and lockfile unchanged since the base.

**B-I6.** "Virtualisation" (:146) and Task 5's acceptance: the summary discloses the second resolution beside `3.14.10` (`pnpm-lock.yaml` :4117).

**Ruling 12.** "Phase spec": at 1024 × 768, Tab into the grid leaves the first `columnheader` below the application header (`expectFocusNotObscured`, `focus.ts` :148), plus the 1024 no-overflow check.

**F-W17.** `harness-urls.ts` is `apps/csrm/e2e/harness-urls.ts` (reliance and `read_first`), and the `resolve` extension is stated.

**Ruling 4.** 05-3 ends with form 12 and form 14 list b.

**Other defects found and fixed:**
1. **The review gate.** The route was "gated like the analyst detail" but named no review gate. It now runs `canViewerReviewAssessments()` before any read, with the static title (D-23; 10-UI-SPEC §11.1).
   - `analyst-route-gate.test.tsx` gains the route's cases.
   - The title follows 18-UI-SPEC pilot amendment 7, computed after the cached read, because `recordRouteMetadata` (:21) takes a static title.
2. **The invented error string.** `We couldn’t load the risks` was invented. It is now the shared `ErrorState` with `noun="the risks"`, recorded as amendment item 9.
3. **The screen reader.** The pass on a macOS host is VoiceOver; NVDA or Narrator remain for Windows.
4. **The skeleton's delay.** UI-SPEC §13's "after 300ms" cannot apply to a server route boundary (no timer runs there, and `globals.css` is a frozen lms input). The boundary renders at once. This is recorded as amendment item 11, for the pilot to approve.

### 18-11 (wave 9; 18 files)

**F-B20.**
- "Family X" (:126): family X goes in the new zod-free `lib/api/risk-table-refusal-copy.ts`, with its own test, importing only types from `refusal-copy.ts`.
- `refusal-copy.ts` and its test leave the plan. About ten `'use client'` modules import `refusal-copy.ts` today.
- 11-2 proves `refusal-copy.ts` holds no family X function.

**A-W8.**
- "The served inventory" (:127): a background run with its own log, "settings +0, served +0". The save row gains `risk-table-service.ts` in `webCallers`.
- 11-1 proves the non-SCIM served count equals lms's pin (read from `lms-transport-identity.unit.test.ts` :192) and that the caller is present.

**Chunk A's result shape.** "Typed layer" (:122) and "Save flow" (:125) parse `changed` and `firstChangedRiskId`.
- On `changed: false` the markers clear, with no toast, no Undo and no revalidation, and the review stays.
- The web never decides on `firstChangedRiskId`.

### 18-12 (wave 10; 15 files)

**F-B20.** Forms 14 and 15. The matrix picker lives in `features/risk-table` and loads through `next/dynamic`; 12-2 proves `risk-editor.tsx` does not name it.

**`ratingsFollowScale`.**
- "The readiness row's cell" (:118): Strapi serves the item with `risk-{documentId}` only.
- The web's `firstScaleCell(scale, risk)` maps the served values to the first offending field, as 18-02's `ratingsFollowScale` reads `stages[].offScale` and `overriddenWithoutReason`.
- 18-17's `readinessHref` uses it for `?cell=`. It is tested beside the parity test.

**Contest points.** "Columns" (:121): the column reads `contestPoints.byRisk` (`assessment-server-schema.ts` :219), and re-check at 17.2's close is marked.

### 18-13 (wave 11; 14 files)

**F-W19.**
- "The preview at 375" (:124): the preview is opened at 1440, then the window narrows to 375. The check is no page overflow (`expectNoHorizontalOverflow`, `request-collaboration.ts` :67) and stacked segments. A paste at 375 opens nothing (UI-SPEC §11).
- The preview's `Show` group (labels with counts) states `stackBelowMd` (`segmented-control.tsx` :30, :63). 13-1 checks this.

**`riskImportColumns`.** "Converter mirror" (:119) takes each pasted column's kind from `riskImportColumns`; `importColumns` stays Phase 19's. 13-1 checks the mirror reads it, and there is a key_link.

### 18-14 (wave 12; 16 files, with a scope note)

**F-W19.**
- "Widths" (:123): at 768, the views menu and a filter popover open without page overflow.
- At 375, the toolbar's views menu, header menus and filter popovers are absent (UI-SPEC §11; the phone sheet is 18-18's), the address still narrows the list, and there is no page overflow.
- `Show` states `stackBelowMd` ("Toolbar", :116).

**A-W8.** "The served inventory": settings +0, served +0. 14-1 proves all four `/saved_views` rows list `saved-views-service.ts` and that the count equals lms's pin.

### 18-15 (wave 13; ruling 21: four tasks and 21 files, with a scope note)

**F-B19.**
- New Task 1 (:184) extracts the card: "The card" (:134).
- The closures are now `activeRiskCard` (:1161 to :1384) and `withdrawnRiskCard` (:1387 to :1406), renamed and shifted since `48fd2a42` by 17.2-11 and 17.2-12.
- They move into `features/assessments/risk-card.tsx` (`RiskCard`, `WithdrawnRiskCard`), with explicit props in three groups (`record`, `riskFacts`, `on`), each listed. 16-12's `WithdrawnRiskCard` is imported as `WithdrawnRiskCardFrame`.
- The Overview renders it unchanged, and `assessment-editor.test.tsx` stays unchanged.
- Task 1's own verify proves every surface of lane B's B-B1 list renders from `RiskCard` (one case each, in today's names and order), including read-only mode with a round open (`DecisionArea`, `ResponseForm`).
- Task 2 (:218, the tracer) proves the same list inside the sheet.
- The key_link is now `RiskCard`, with a second link from the editor.
- 17.2-12's `ContestMarker`, the `Contest` control and `RaiseContestPoint` are marked "re-check at 17.2's close".

**Form 15 (the extraction's budget).**
- A hard-rule bullet: `risk-card.tsx` is the editor's one new static import and holds only moved code.
- 15-1 measures the editor (form 14, 455,000) right after the move.

**F-B20.** "Form changes" (:143): the matrix picker enters `risk-editor.tsx` only through `next/dynamic`, as the file's acceptance parts already do (:154 to :166). 15-3 checks it, and 15-4's form 14 holds the editor at 455,000.

**Rulings 8 and 9 (F-B15).**
- "History presentation" (:146): `historySourceLine` gives the four `Source:` lines of amendment items 1 to 3 on chunk A's values `table`, `import`, `analyst-agent` and `unrecognised`.
- An `unrecognised` kind keeps `Change recorded`.
- `risk-curation-domain.ts` and its test are listed (`entryBase` :708, the default at :734, `historyEntryPresentation` :743).

**Ruling 10 (BE1-01).** The `created` cases take `compare: 'values'` (the existing `values` kind, :731). Test-first.

**Override labels (amendment item 8).**
- They go in `RISK_FIELD_LABELS` (:376).
- `snapshot-comparison-rows.ts` needs no edit: its `fieldLabel` reads `RISK_FIELD_LABELS` first (:27). I recorded this rather than listing an untouched file.

**F-W17 (B-W8).**
- "The sheet's inputs" (:142) lists every input of the card and its source.
- Per assessment, and narrowed to the risk before return: `listRiskAiProposals`, `listResponseRounds`, `getMyResponse`. Per risk: `listControlImplementations`.
- `risk-table-actions.test.ts` proves no other risk's data leaves the action.

**Ruling 18.** "The address for 18-17's `riskSheetHref`" (:141). See "For chunk C".

**F-W19.** Task 2's spec: at 375, `?risk=` opens the sheet full screen with no page overflow.

**Ruling 4.** 15-4 ends with form 12 and form 14 list b.

**Other defects found and fixed:**
1. **The PATCH body.** It is flat. The plan's "`updateRisk(riskId, input, bases?)` sends `{ data, bases }`" contradicted 18-06 and `toRiskMutationBody` (:621). "Service and actions" (:144) now sends `{ ...toRiskMutationBody(input, false), bases }`, and Task 2 tests it.
2. **The release spec.** `assessment-release-workflow.spec.ts` types no scale field, only the helper does (`assessment-release.ts` :71 to :75). The spec leaves `files_modified`; it is still run in 15-3.

### The 18-UI-SPEC pilot amendments

- **Items 1 to 7** agree with chunk A's final names and with my plans, so none needed a correction:
  - `unrecognised`; `table`/`import`; the agent's value `analyst-agent`, which item 3 describes without naming;
  - `table-saved`/`import-committed` with the first changed risk;
  - item 6 matches 18-03;
  - item 7 matches 18-05's title and its approved-copy check-in.
- **The intro's source list** now reads "rulings 7, 8, 9, 11, 16 and 20, and findings F-W13, F-B17, F-B20 and F-W17".
- **Added items:**
  - item 8, the two override-reason labels: chunk A's proposal, checked against the body. The body's `Reason for the override` stays inside a stage's own form;
  - item 9, the Risks route's read error;
  - item 10, family X's module (no new words; §12's heading and "Notes carried" disagree with F-B20);
  - item 11, the Risks route's loading boundary (no new words; amends §13's `Grid` row for the route boundary).
- **The last two lines** are unchanged and still last: "The pilot writes the approval line; the executor never does." and the awaiting status line.
- **The gate's `ui-spec-amendments` group** (`18-gate-static.sh` :18) still holds: one section, and no awaiting line once the pilot writes the approval.

## 2. Commands (`rev/chunk-B/cmd-<plan>-<n>.sh`; `/bin/bash -n` under GNU bash 3.2.57)

| Command | Bytes | bash -n | Command | Bytes | bash -n |
| --- | --- | --- | --- | --- | --- |
| cmd-03-1 | 970 | OK | cmd-12-3 | 544 | OK |
| cmd-03-2 | 548 | OK | cmd-12-4 | 2,230 | OK |
| cmd-03-3 | 5,710 | OK | cmd-13-1 | 1,589 | OK |
| cmd-05-1 | 3,035 | OK | cmd-13-2 | 1,011 | OK |
| cmd-05-2 | 3,073 | OK | cmd-13-3 | 2,328 | OK |
| cmd-05-3 | 5,902 | OK | cmd-14-1 | 2,366 | OK |
| cmd-11-1 | 2,269 | OK | cmd-14-2 | 840 | OK |
| cmd-11-2 | 981 | OK | cmd-14-3 | 2,273 | OK |
| cmd-11-3 | 2,139 | OK | cmd-15-1 | 2,648 | OK |
| cmd-12-1 | 1,254 | OK | cmd-15-2 | 1,562 | OK |
| cmd-12-2 | 1,024 | OK | cmd-15-3 | 1,720 | OK |
| | | | cmd-15-4 | 5,346 | OK |

## 3. Re-check at 17.2's close (marked in the plan text)

- **18-03** (the reliance paragraph):
  - the guard's final known list: 17.2-12 removed the editor's two pairs in `d4cb0a20`; confirm 18-03's three remain and that 17.2-13 to 17.2-15 add none;
  - that `assessment-list-skeleton.tsx` is still 17.2-12's server module;
  - form 14's routes and figures (the history route's line and actor).
- **18-05:**
  - that the guard lists neither editor boundary and that `assessment-editor-skeleton.tsx` is a server module (also the Task 1 precondition);
  - that 17.2-14's `history/` route sits outside `(record)` with a server `loading.tsx`;
  - the editor's final bytes and the history route's `KEY_ROUTES` entry.
- **18-11:** `TransportError`'s served-details fields (17.2-12's `2fcf2e12` added the contest limit), `refusal-copy.ts`'s client importers, and form 14's figures.
- **18-12:** the `Contest points` column's source (`contestPoints.byRisk`, as 17.2-12 may widen it) and form 14's figures.
- **18-13 and 18-14:** form 14's figures.
- **18-15:**
  - 17.2-12's `ContestMarker` placements, the card's `Contest` control and `RaiseContestPoint`'s props;
  - any further contest or rework surface 17.2-12 to 17.2-15 add to the card;
  - the closures' final lines;
  - the editor's final bytes and form 14's figures.

## 4. For other chunks, and copy for the amendment

**For chunk C:**
- **18-17 `riskSheetHref` (ruling 18).**
  - The destination is `/app/review/assessments/{assessmentId}/risks?risk={risk number}`, with `&show=withdrawn` before it for a withdrawn risk.
  - A part is `#{riskCardId(documentId, part)}`: the card's existing ids, for example the `-rewrite` and `-residual` suffixes `riskCardHref` uses today.
  - 18-14's grammar parses `risk`; 18-15's sheet opens on it and lands the hash with `useHashLanding`. The helper can live beside `riskCardId` in `risk-curation-domain.ts`.
- **18-17 `readinessHref`.** A `ratingsFollowScale` row (destination `risk-{documentId}`) maps through 18-12's `firstScaleCell(scale, risk)` to `?cell={risk number}.{field key}`, falling back to `riskSheetHref` when it returns null.
- **18-17 and the extracted card.**
  - From 18-15 the Overview renders `RiskCard` through `PopulatedAssessmentEditor`. When 18-17 removes the cards, it removes `RiskCard` and `WithdrawnRiskCard` from the editor, and with them the editor's static import of `risk-card.tsx`. That should lower the editor's figure, which 18-17 records.
  - The editor's hash landing (:951 to :958) and `RISK_FILTER_PARAM` (:261) remain 18-17's to redirect.
- **18-17 and F-W13.** 18-05 creates `approved-copy/18-UI-SPEC.md` and its README row, because it ships the first record title (amendment 7). 18-17 updates that copy, re-copied if the record changed, rather than creating it, and handles `approved-copy/10-UI-SPEC.md` :692 as F-W13 says.
- **18-16 and the release helper.**
  - 18-15 changes `e2e/helpers/assessment-release.ts` to set ratings through the matrix picker. The gate's `e2e-helpers` group already allows that file.
  - `completeRiskForRelease` still targets the Overview's `Identified Risks` form. When 18-17 removes the cards it must move to the sheet: through `?risk=` or Enter on a Risk number (18-15's `detail sheet` describe shows both).
- **18-18.** 18-14 offers no views menu, header menus or filter popovers below 768px, and leaves `Filters and sort` to 18-18; the toolbar's `Show` uses `stackBelowMd`. 18-03's DataGrid takes 18-18's `renderMobileCard`.
- **18-19.**
  - X3 comes from `lib/api/risk-table-refusal-copy.ts` (`riskImportRefusal`, 18-11), not `refusal-copy.ts`.
  - The import route's `loading.tsx` can reuse 18-05's server `RiskTableSkeleton` and must join the guard's server-module case.
  - `approved-copy/18-UI-SPEC.md` already exists from 18-05, so 18-19 updates it, and adds its import modules to the guard's allow-list where they ship import copy.
- **18-VALIDATION.** The per-task commands changed:
  - 18-03 T3 now runs form 12 and form 14 list a;
  - 18-05 T1 is a targeted desktop run with the boundary precondition and the config freeze;
  - 18-05 T2 is measure mode, both fixtures, plus form 14 list b;
  - 18-05 T5 always runs, as the threshold gate plus form 12;
  - the last tasks of 18-11 to 18-14 run targeted `performance.spec.ts` plus form 14 list b;
  - 18-15 now has four tasks, with T1 measuring the editor and T4 running form 12;
  - the manual check is VoiceOver on macOS;
  - 18-05-05 is now "the threshold gate", not "only when virtualise".
- **The gate (read only; consistent, nothing to change).**
  - `dependencies` reads the same `SPIKE_DECISION=` line 18-05 writes;
  - `boundaries` checks 18-03's three, as planned;
  - `e2e-helpers` allows `assessment-release.ts`, `risk-table-fixtures.ts` and `clipboard.ts`, which my plans change or create;
  - `lms-fixed-inputs` holds `playwright.config.ts`, which 18-05 no longer edits;
  - `new-css`: none of my plans adds a CSS file.

**For chunk D:**
- 18-RESEARCH and 18-PATTERNS anchors:
  - the card closure is `activeRiskCard` (:1161) at `7567789c`, not `riskCard` (:1195);
  - `RISK_FIELD_LABELS` is at :376;
  - `updateRisk` (:621) sends a flat body.
- 18-CONTEXT D-04's spike: the `exception` option now covers only the screen-reader pass and the lag thresholds (rulings 4 and 17; see decision 2), and 18-05 Task 5 always runs.

**Copy for the amendment:** none outstanding. I added items 8 to 11 myself (section 1, "The 18-UI-SPEC pilot amendments"). The pilot approves them with the section at the re-check.

## 5. New decisions for the pilot

I decided each of these within the rulings and wrote it into the plans. Please confirm at the re-check.

1. **18-03's Export seam.** UI-SPEC §5.4 (approved) says "Each list's Export dialog opens with the visible columns checked", but the Export is the page header's `ListExportButton`, not part of the DataTable.
   - **(a) Recommended, and what the plan says:** the stored choice lives in a small zod-free module that both the DataTable and `ExportButton` read, keyed by `COLUMN_CHOICE_LISTS`, and the four review pages pass the key. This adds 8 files, and 18-03 is now 30 files.
   - **(b)** Drop the Export default from 18-03. That is a scope reduction of an approved string, so I did not take it.
2. **The spike's `exception` scope (18-05).** Ruling 17 excludes the budget. Because every later full run asserts axe, the walk and the 150-risk lag against an allow-list that stays empty (ruling 4), an axe, walk or token failure cannot persist as an exception.
   - **(a) Recommended, and what the plan says:** an exception may name only `screen-reader`, `lag-150` or `lag-1000`. A lag exception is written into the harness's `LAG_EXCEPTIONS` with its figure and the pilot's reason, so later runs assert the rest. The spike's other failures are fixed in place.
   - **(b)** An allow-list entry for an excepted test. Refused by ruling 4.
3. **Amendment items 9 and 11** change visible behaviour (the Risks route's error heading; a route skeleton that renders at once rather than after 300ms) and await approval with the section.
4. **For information:** 18-15 names the extracted pieces `RiskCard` and `WithdrawnRiskCard`, as the brief asks, and imports 16-12's component as `WithdrawnRiskCardFrame` to avoid the clash. If the pilot prefers a distinct export name, it is a one-line rename in the plan.
