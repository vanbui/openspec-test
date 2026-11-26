# Chunk D dispositions: integrity across the 19 plans, and 18-CONTEXT, 18-RESEARCH and 18-PATTERNS (revision iteration 2, 2026-11-17)

`D` below is `wt18/.planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/`.

**What I wrote there:**
- the three files I own: `18-CONTEXT.md`, `18-RESEARCH.md` and `18-PATTERNS.md`;
- integrity fixes in three plans, `18-05-PLAN.md`, `18-11-PLAN.md` and `18-15-PLAN.md`. Each is listed under section 1 with its before and after.

**What I did not touch:** the UI-SPEC, VALIDATION, `18-PLAN-CHECK.md`, the lane reports, the gate script and the allow-list.

**Nothing was committed, staged or built.** The main checkout's `git status --short` was empty when I last checked. The 17.2-12 executor had committed its summary by then, and HEAD was `194f3a4e`. Every code anchor below was read there today.

**Scratch** (`$S/phase18-check/rev/chunk-D/`):
- `check.js`: chunks A, B and C's form checks merged over all 19 plans, plus the sweep's cross-plan checks;
- `where.js`: line lookups;
- `copy.js`: the copy spot-check;
- `goals.js`: the objective comparison;
- `check-final.log`;
- the 58 extracted commands `cmd-<plan>-<n>.sh`;
- `zod-dry/`: a dry run of the new zod-guard check on copies of the guard, read-only.

## 1. Dispositions

### 1.1 18-CONTEXT (brief §1; chunk A, B and C "For chunk D")

**The Orchestrator Confirmation of `'1mb'` (:540).**
- Annotated as superseded by ruling 6 (:541 on): there is no pin, and `config/middlewares.ts` stays unchanged.
- Read today:
  - iam's test is titled "…without changing CSRM limits" (`iam-scim-boundary.unit.test.ts` :70) and deep-equals the body config (:81);
  - koa-body 6.0.1 defaults `jsonLimit` to `'1mb'` (`lib/types.js` :31);
  - `bytes` 3.1.2 reads `mb: 1 << 20` (:31);
  - `raw-body` 2.5.3 refuses only `length > limit` (:162).
- The default's bound is therefore 1,048,576 bytes, and its proof sits in 18-07 Task 2 (1,048,577 is refused; 1,000,000 and 1,048,576 parse).
- The note records chunk A's decision 1, which awaits the pilot's confirmation.

**D-04 (:88).** A dated note records three things:
- the budget is never an exception (ruling 17);
- `exception` is narrowed to `screen-reader`, `lag-150` and `lag-1000` (chunk B's decision 2, awaiting confirmation), and the decision is the `SPIKE_DECISION=` line;
- Task 2 measures, and Task 5 always runs as the threshold gate (F-B22).

**D-06 (:100 to :105).** A dated note, from chunk C's request (rulings 16, 18 and 21):
- **The record's frame:**
  - `(record)/layout.tsx` gates first, then makes the one cached read;
  - the shared header is the server module `assessment-record-header.tsx`, never the editor;
  - route actions go through `record-header-actions.tsx` (chunk C's decision 1, awaiting confirmation);
  - `[documentId]/loading.tsx` becomes record-neutral (pilot amendment 11).
- **The detail sheet:** `RiskCard` and `WithdrawnRiskCard`, `riskSheetHref` with the address form, and the `?risks=` forwards.
- **The skip link:**
  - on Risks it goes to `#risk-grid`, the caption (orchestrator amendment 4);
  - on the participant page it goes to the `Identified risks` heading (ruling 16; chunk C's decision 3, awaiting confirmation);
  - it lives in `capability-navigation.tsx` (form 15).
- **The participant bullet** is read with ruling 16: the cards come first, and the grid is offered on request.

**The carried section: a new `## Carried items: owners (2026-11-17; …)` (:559 to :594).** It is in 17.2-CONTEXT's "A record only… that plan's text governs it" form. Every source anchor was re-read today (`11-18-SUMMARY.md` :213 and :340; Phase 12's `deferred-items.md` :6, :8 and :9; `12-19-SUMMARY.md` :116; Phase 16's `deferred-items.md` :41 to :43; 17.2-PLAN-CHECK :1538 to :1541; the showcase's :2).

| # | Item | Owner |
| --- | --- | --- |
| 1 | BE1-04 | 18-07 (spec, server, web parser) and 18-15 (labels; ruling 8) |
| 2 | BE1-08 | 18-01's Phase 16 amendment and 18-07 Task 3 (`analyst-agent`; ruling 9), with the label in 18-15 |
| 3 | BE1-01's display | 18-15 (ruling 10) |
| 4 | Phase 12's Tab focus scroll | 18-03 and 18-05 (ruling 12) |
| 5, 6 | Phase 12's UI-02 and UI-03 | closed by measurement in 18-18 Task 3 and 18-17 Task 3 (F-W21) |
| 7 | Phase 11's `Not provided` and D-36 exceptions | re-deferred to Phase 20 (20-10, the register's control filter), with the reason: they are cross-assessment report rows, and Phase 18's table is per assessment (ruling 13) |
| 8 | 17.2 ruling 26's three list boundaries | 18-03 (ruling 14) |
| 9 | the detail sheet's per-risk surfaces | 18-15 (ruling 21) |
| 10 | `VALUE_CONVERTERS` | 18-02 |
| 11 | the column chooser and the assignee default | 18-03 (ruling 20) |
| 12 | the showcase's frozen imports: its five imports keep their signatures (18-16), and its breakage is disclosed to demo (ruling 19) | 18-16 and record 3 |
| 13 | WL-04 | not a Phase 18 item |

The three BE items above the new section keep their original text.

### 1.2 18-RESEARCH and 18-PATTERNS (F-W22; chunk A, B and C "For chunk D")

**18-RESEARCH.** A dated note at the top (:7 to :13): "Anchors at `a61194c`; locate by identifier; the revised plans (18-PLAN-CHECK iteration 2) cite today's lines." Its corrections, read at `194f3a4e`:
- **Answer 3's pin and Open Question 3, superseded by ruling 6.** `middlewares.ts`'s body entry is still :22 to :31 with no `jsonLimit`. 18-07 holds the proof both ways.
- **A drift nobody had flagged: the web's Server Action limit.** It is now `bodySizeLimit: ATTACHMENT_ACTION_BODY_LIMIT` (`next.config.ts` :35), that is `'26mb'` (`action-body-limit.ts` :33), not `'6mb'` at :27. It is still above the JSON limit, so the conclusion stands.
- **`parseWritableRiskFields`** is at :1163, not :561 to :585.
- **The guard's HEAD shape and the wrapper's signature**, with no `appliesEdit`.
- **`riskImportColumns`, and the import row states** of `import-row-status.tsx`: `importRowPresentation`, `importRowLabel` and `ImportRowBadge` (:23, :39, :44). There is no `statusPresentation('importRow', …)`.

Inline markers:
- Answer 1's override rule is superseded by ruling 17. The rule's comment is at :70 to :74, and `ROUTE_BUDGET_OVERRIDES` at :75 to :80.
- Answer 3's facts gain today's lines, and its Recommendation is marked superseded.
- Open Question 3 is closed.
- The threat row reads "default `jsonLimit` … unpinned".
- The ASSESS-15 test-map row reads desktop project, with phone describes (ruling 15).

**18-PATTERNS.** A dated note at the top (:8 to :47), with the same sentence, read at `194f3a4e`:
- **The wrapper and the guard.** The HEAD signature is `withMutableAssessmentMutation({ strapi, assessmentDocumentId, analystDocumentId, mutate } & AssessmentMutationEdit<T>)` (:735; the type at :630). `transition` is a value or a function of the result, and `editDescriptor` is required whenever the transition can be `accepted-edit`.
  - The batch form, `loadRiskEditDescriptor` :357, and `REVIEW_EDIT_RISK_KINDS` (`review-currency.ts` :23).
  - `assertEditableSteps(input, { responseRound, acceptanceRound })` :261 behind its three wrappers :294, :303 and :314.
  - `withAssessmentLock` :701, `transitionForAcceptedEdit` :397 and `assertMutableAssessment` :173.
- **The parser and the twin lists:** `parseWritableRiskFields` :1163; `RISK_WRITABLE_FIELDS` :63, not exported; `RISK_DETAIL_FIELDS` :958; `projectAnalystRiskDetail` :1007; `projectControlImplementationSummary` :1515.
- **The risk writes:**
  - in `risk-workflow.ts`: `updateRisk` :469, `updateRiskWithinMutation` :313, `createAssessmentRisk` :440, `resolveRelations` :87, `loadAnalystAssessmentRiskDetails` :145 and `MAX_ASSESSMENT_RISKS` :128;
  - in `assessment-scope.ts`: `MAX_ASSESSMENT_RISKS` :392;
  - chunk B's note: the web `updateRisk` :621 sends the flat `toRiskMutationBody(input, false)` (:403).
- **The JSON limit (ruling 6).**
- **The grid, the chooser and family X (form 15):** `data-grid.tsx`, the `next/dynamic` chooser, `data-table.tsx` at 540 lines (features :26, `useTable` :299, density :168 and :318), no export slot, and family X in `risk-table-refusal-copy.ts`.
- **The record's routes:** `(record)`, `assessment-record-header.tsx`, `record-header-actions.tsx`, the server skeletons, and the analyst page's `cache` :57 and `listControlImplementations` :122.
- **The detail sheet:** chunk B's notes, `activeRiskCard` :1161, `withdrawnRiskCard` :1387 and `RISK_FIELD_LABELS` :376.
- **Playwright (ruling 15):** the desktop project only. `KEY_ROUTES` :96, `ROUTE_BUDGET_OVERRIDES` :75 to :80 and `resolve` :88, with no override (ruling 17).
- **The import row states and `riskImportColumns`.**

There are inline "revised" or "superseded" markers on ten rows and sections: ownership `:15`, `refusal-copy`, `data-table` (twice), `middlewares`, the routes row, `risk-table.spec.ts`, the DataTable grid mode section, the JSON limit section, Performance, the guard order and the status labels.

### 1.3 18-05 and the zod guard (brief §5; a defect chunk C found, applied as an integrity fix)

**The guard, read today** (`zod-client-boundary.test.ts`, last changed by 17.2-12 `4be0ad01`):
- `routesWithoutClientValidation` spans :129 to :156, with entries `['{route}', '{directory}']` in route order;
- the analyst's entries are at :145 and :147;
- the first case (:189 to :192) fails on any page directory neither list names, and the per-route case is at :194.

**18-05's changes:**
- `files_modified` (:17) and Task 1's `<files>` (:187) gain the test. The scope note (:88) now says 21 files, "the route joins the zod guard's route list".
- The reliance list gains the guard's shape (:114), and the re-check sentence (:121) gains the route list as 17.2-12 to 17.2-15 leave it.
- A new decision, "The zod guard" (:139), adds the entry `['/app/review/assessments/{documentId}/risks', '(app)/app/review/assessments/[documentId]/(record)/risks'],` right after the `/report` entry, in its neighbours' form.
- `read_first` (:193) gains the guard.
- The action (:201) is test-first: add the entry first, and the first case fails RED until the page exists.
- The verify (:204) gains a region-scoped check that `routesWithoutClientValidation` holds the entry, and the vitest run includes the guard.
- `fails_when` names both. A new acceptance line is at :212.

**Dry run** (copies under `chunk-D/zod-dry/`): the check passes with the entry and fails without it. `bash -n` passes, and `od -c` shows the existing backslashes intact (I added none).

**Consistency:**
- 18-17 still moves only the Overview's line (`:145`, which the insertion after :147 leaves in place).
- 18-19 still adds the import route's line. Its range ":129 to :158" is approximate and fine.
- `list-boundary-scope.test.ts` was checked too, and it needs nothing from 18-05: `review/assessments/[documentId]` is already a known entry, and `(record)/risks` has no child route until 18-19, which adds its entry.

**Recorded, not applied:**
- **18-05's `RiskTableSkeleton` and `RecordLocalNav`** (18-17 edits them): no sentence in 18-05 is false. They are 18-17's later edits.
- **18-15's contest marker and `panelPath`** (18-17 owns it): 18-15's truth (:40) said every surface keeps "its behaviour unchanged", which is false for the marker's way back inside the sheet. `contest-marker.tsx` :44 replaces the current path with `…#contest-points`, and Risks has no panel.
  - So, as the brief allows, one sentence was added to 18-15's reliance text (:118, before "Re-check at 17.2's close"). It says the marker lands on no panel inside the sheet until 18-17's `panelPath`, that everything the marker shows is unchanged, and that no 18-15 test activates one.
  - I checked the card's changes link too. `riskCardHref` gives a bare hash, which the sheet's hash landing finds, so it needs nothing.

### 1.4 Integrity sweep (brief §2), item by item

| # | Check | Result | Fixes |
| --- | --- | --- | --- |
| 1 | `verify plan-structure --ws csrm`, all 19 | 19 of 19 `valid`, 0 errors, 0 warnings. Tasks: 3 each, except 05 (5), 12 (4) and 15 (4). Against HEAD, only 18-15 changed (3 to 4) | — |
| 2 | wave, `depends_on`, `requirements`, goal against `git show HEAD:` | wave, `depends_on` and `requirements` are identical in all 19. Every objective gained ruling or finding wording (scope notes, form 14 or 12 endings, ruling-driven seams). No plan's outcome changed: 18-04 drops the pin (ruling 6), 18-15 gains the extraction (ruling 21), and 18-17 and 18-18 gain the UI-03 and UI-02 Purpose clauses (F-W21) | — |
| 3 | `<files>` against `files_modified`; YAML; same-wave overlap | every union equal; js-yaml 4.3.2 parses all 19; wave 2 (03 + 04) and wave 1 (01 + 02) share no file; the other waves hold one plan each | — |
| 4 | `files_modified` paths | every path exists at HEAD or is created by the first plan that lists it (108 new paths, each read in its plan; for example 18-03 creates `questionnaire-review-list.test.tsx` and 18-18 `route-skip-links.test.tsx`; no `route-skip-links.tsx` is listed). 18-17's `(record)/page.tsx` is a `git mv`, and no later plan lists the old path. `contest-points.spec.ts` (18-16) is 17.2-15's and is marked re-check (18-16 :97, :124) | — |
| 5 | the 58 `<automated>` commands | all extracted, and all pass `bash -n` (bash 3.2.57). Merged checker: 0 issues. It checks forms 1, 2, 3, 4 (exact, and every command ends with it), 5 (wave 1 reads the plan check, later plans the summary), 6's compile shape (`grading:build` first), 8 (07 NS=0 NV=1 twice; 09 NV=5, 6; 10 NV=10 twice), 9, 11 (18-01 Task 3; 18-04's precondition), 12 exact with `T0` right before, 14's list per plan (a for 03, b for 05, 06, 11 to 18, c for 19) and the `HEADROOM_FAIL` token, 15 and 16. It also checks the `EXIT=0` opener on every long run, the gate's order, and the absence of `PHASE_18_BASE` reaching git, `! grep`, `grep -F -i`, `netstat`, `pnpm()`, Windows paths and a top-level `;` (a quote-, group- and keyword-aware tokenizer; 18-05-3's `if … fi` branches are correct `&&` lists) | cmd-05-1 changed (1.3); it passes the checker and `bash -n` |
| 6 | form 2 and form 9 in every plan; form 15 in the web plans | verbatim in all 19. The five form 15 bullets are in 03, 05 and 11 to 19 after form 2's five. 18-04 has the editor's budget, and 18-06 the editor's budget and lms's fixed inputs | — |
| 7 | cross-plan names | see the next table. One mismatch: 18-15 (:141) wrote "`&show=withdrawn` precedes it", while 18-16 (:97, :111) and 18-17 (:78, :186, :277) write `show=withdrawn&` before `risk` (`…?show=withdrawn&risk=…`) | 18-15 :141 aligned to the later plans |
| 8 | pilot amendment citations and new copy | every citation names items 1 to 11, all of which exist; every item is cited by some plan. Two citations were missing where a plan's behaviour depends on an amendment: 18-05's Loading follows item 11 (no 300ms delay) but cited only §13; 18-11's family X module is item 10 | 18-05 :138 and 18-11 :126 now cite them |
| 9 | threat ids | 75 numbered ids are unique across the 19 plans: T-18-01 to 50, 61 to 77 and 80 to 87. `T-18-SC` appears once per plan, as the template's per-plan supply-chain row, as at HEAD and as in 17.2's plans | — |
| 10 | "re-check at 17.2's close" markers | listed in section 3 | — |

**Item 7, the names:**
- `PHASE18_CONTRACT_DELTA`: created in 18-04, extended in 06, 07, 09 and 10, with note 18 in 07. No variant spelling.
- lms `NV` 1, 6 and 10, and the matrix 56, then 60 and 61, then 65.
- The history values: `analyst-agent` in 01, 07 and 15 (01's `analyst_agent` is the role id `role.security_analyst_agent`); `unrecognised`, never `unrecognized`; `table-saved` and `import-committed`.
- The card and sheet: `RiskCard` and `WithdrawnRiskCard` (15, 16, 17; `WithdrawnRiskCardFrame` only in 15); `riskSheetHref` (15, 16, 17); `?risk=`.
- `lib/api/risk-table-refusal-copy.ts` (03, 05, 11 to 19), `RiskTableSkeleton` (05, 17, 19), `SPIKE_DECISION=` (05) and `approved-copy/18-UI-SPEC.md` (created in 05, updated in 17 and 19).
- The 413 figures (1,048,576; 1,048,577; 1,000,000) agree in 01, 04, 07 and VALIDATION.
- `riskImportColumns` (08, 13, 19).

**Item 8, the copy spot-check** (`copy.js`, over 14 plans): it found every new backtick-quoted copy-like string in the UI-SPEC, another phase's UI-SPEC, or shipped code. Two strings were not placed, and neither is user-facing:
- `No external API integration`: 18-19's COVERAGE declaration, in the form of Phases 17.1, 19 and 19.1;
- `Phase 18 (D-25): the risk table's Functions are API-only …`: 18-07's catalogue design note.

**The fixes made, before and after:**
1. **18-05: the zod guard, 9 edits** (1.3).
2. **18-15 :141:**
   - before: "`&show=withdrawn` precedes it for a withdrawn risk;"
   - after: "`show=withdrawn&` precedes `risk` for a withdrawn risk (`…/risks?show=withdrawn&risk={risk number}`);"
3. **18-05 :138:**
   - before: "(UI-SPEC §13's Grid row)."
   - after: "(UI-SPEC §13's Grid row, as 18-UI-SPEC pilot amendment 11 amends it for this boundary)."
4. **18-11 :126:**
   - before: "**Family X (`lib/api/risk-table-refusal-copy.ts`; F-B20).**"
   - after: "**Family X (`lib/api/risk-table-refusal-copy.ts`; F-B20; 18-UI-SPEC pilot amendment 10).**"
5. **18-15 :118:** one added sentence, the contest marker's way back inside the sheet until 18-17 (1.3).

After the fixes, all 19 plans pass `verify plan-structure` again (valid, 0 errors, 0 warnings) and the checker (0 issues).

## 2. Commands

All 58 `<automated>` commands are re-extracted to `chunk-D/cmd-<plan>-<n>.sh`, and each passes `/bin/bash -n` under GNU bash 3.2.57:
- 01: 1 to 2
- 02 to 11: 1 to 3 each
- 12: 1 to 4
- 13, 14: 1 to 3 each
- 15: 1 to 4
- 16 to 19: 1 to 3 each

57 are byte-identical to the chunks' copies. The one I changed is `cmd-05-1` (3,446 bytes): **OK**.

## 3. Re-check at 17.2's close: every marker in the 19 plans

Each plan's form 9 header names the re-check, at the line before its reliance list. The specific markers, by plan and line:
- **18-01** :107: the record anchors; lms's 133 and 161; the matrix's 55, 129 and the digests.
- **18-02**: none besides form 9 (:90).
- **18-03** :141: the guard's final known list; `assessment-list-skeleton.tsx`; form 14's routes and figures.
- **18-04** :113: the contract test's anchors; 17.2's delta and fixture closed at note 17.
- **18-05** :121: the guard's editor boundaries and `assessment-editor-skeleton.tsx`; the history route outside `(record)`; form 14; the editor's bytes. **New today:** the zod guard's route list.
- **18-06:**
  - :127: the snapshot files, the readiness key order and the web parser;
  - :247 (Task 2): the three contest files;
  - :282 (Task 3): the key order after 17.2-13.
- **18-07** :130: lms's 133 and 161, 55, 129, the digests and the eight pins.
- **18-08:**
  - :94: `ContestFacts.byRisk` and the markers;
  - :117: `markers.contestByRisk`.
- **18-09:**
  - :96: the contest facts and the final pins;
  - :111: the contest facts' shape.
- **18-10** :89: the final pins.
- **18-11** :108: `TransportError`'s served details; `refusal-copy.ts`'s importers; form 14.
- **18-12:**
  - :102: the `Contest points` source; form 14;
  - :121: `contestPoints.byRisk`.
- **18-13** :104: form 14.
- **18-14** :102: form 14.
- **18-15** :118: `ContestMarker` placements, the `Contest` control, `RaiseContestPoint`'s props, further contest or rework surfaces, the closures' lines, the editor's bytes and form 14.
- **18-16:**
  - :97: `contest-points.spec.ts`, `expectNoOpenContestPoints` and the journey's third slice;
  - :124: 17.2-15's spec and slice.
- **18-17:**
  - :154: the `ContestMarker` placements and a point-to-target link; the history route; the guard's list; the editor's bytes and form 14;
  - :193: later contest links through `riskSheetHref`.
- **18-18** :97: the participant page as 17.2-11 to 17.2-13 leave it, and its bytes.
- **18-19** :109: 17.2-15's final wrapper and `17.2-gate-static.sh`; form 14 and the history route's line.
- **Outside the plans:**
  - 18-CONTEXT's carried items 8 and 9 (:582, :586) say the same;
  - VALIDATION's markers are chunk C's.

## 4. For other chunks, and copy for the amendment

**For chunk C, or the worker (I may not edit VALIDATION):**
- **18-VALIDATION's 18-05-01 row** (:84) lists the vitest files `record-local-nav.test.tsx analyst-route-gate.test.tsx route-boundary-client-imports.test.ts interface-copy-guard.test.ts`. It should add `zod-client-boundary.test.ts` and "the zod guard lists the Risks route", to match 18-05 Task 1's verify.

**For the re-check lane: anchor drift outside the sweep's fix kinds, so recorded only.**
- 18-03 ("460,000 at :80") and 18-05 :115 ("`ROUTE_BUDGET_OVERRIDES` (:75 to :81; the editor's 460,000 at :80)") are each one line off.
- At both `48fd2a42` and `194f3a4e`, `ROUTE_BUDGET_OVERRIDES` spans :75 to :80, and the editor's 460,000 is at :79. 18-19 cites :79 correctly.
- Both plans say "locate by identifier", so an executor is not misled.

**Copy for the amendment:** none. My fixes cite the existing items 10 and 11 and add no words.

**Info items that need an action:**
- **F-I5:** 20-10 :132 attributes `saved-views.ts` to 18-04, but it is 18-10's. Carried to Phase 20's fresh plan check (ruling text).
- **F-I7:** UI-SPEC §6 :423 still reads `Discard` in the sheet's leave dialog, where pilot amendment 3 (:812) requires `Discard changes` for the unsaved-changes bar.
  - It is optional, body text, and no chunk owns it, so it is left for the pilot.
  - The other half, disclosing the `@tanstack/react-virtual` 3.14.10 resolution, is in 18-05's "Virtualisation" decision and its acceptance (B-I6).
- **F-I9:** the lms fixed-input drift is carried to the operator's milestone report. No plan edits a fixed input (form 15).

## 5. New decisions for the pilot

None new. The rulings decide everything I changed. I record in 18-CONTEXT that the chunks' open confirmations still await the pilot at the re-check, so that nobody reads them as decided:
- chunk A's decision 1, the 1,048,576-byte bound;
- chunk B's decision 2, the exception's scope;
- chunk C's decisions 1 and 3, the header slot and the participant skip link.

One interpretation, for the pilot's information. I read the sweep's "goal unchanged" as "outcome unchanged". Every objective's wording grew with the rulings, but no plan's outcome moved (item 2).

## 6. The closure table (F-B1 to F-B24, F-W1 to F-W23)

Lines are in `D`'s plans after the revision. "Checker" means `chunk-D/check.js` (0 issues over 58 commands).

| Id | Closed in (plan and section or task) | Evidence (the plan line you can point to) | Status |
| --- | --- | --- | --- |
| F-B1 | all 19: hard rules (form 2), every `<automated>` (form 1), form 3 in every long run | Hard rules at 01 :162, 05 :153, 17 :207 and so on; checker: form 1 opens all 58, form 3 follows it in every Strapi, served-operations or Playwright run, no `netstat`, Git Bash, `! grep` or `pnpm()` | closed |
| F-B2 | all 19: form 6 background runs; the hard rules' "Long commands" bullet | every long run's `<fails_when>` opens with the `EXIT=0` clause (for example 04 T3 :251, 07 T3 :292, 16 T3 :220); 11 and 14's `served-operations:write` runs in its own background log | closed |
| F-B3 | all 19: form 4 | checker: form 4 exact in, and ending, all 58 commands; hard rules name form 4's list | closed |
| F-B4 | 18-01 (the base copied bare), every plan (form 5) | 18-01 :181 (`PHASE_18_BASE=` copied from the plan check); wave 1 reads `18-PLAN-CHECK.md` (01 T1 :228, 02 T3 :247), later plans read `18-01-SUMMARY.md` (for example 05 T1 :204); checker: no literal reaches git; the reads fail closed until the pilot records the line | closed |
| F-B5 | 18-01 T1 to T3, 18-04 T1 precondition, 18-19 gate | 18-01 T3 :289 (form 11's two checks); 18-04 :163 (precondition, verbatim); 18-01's records get `## Affected Workstreams` before `## Approval` and 7 amendments (objective :35); the gate's `records` and `amendments` groups (18-19 T3 :241) | closed |
| F-B6 | 18-19 Task 3 | :241: the wrapper (forms 1, 3 and 5, the integrity of the script and list, `bash -c`, `api:check`, typecheck, lint, web, Strapi, form 12, list c, form 4; no `;` tail); checker order check OK | closed, re-check at 17.2's close (17.2-15's final wrapper; 19 :109) |
| F-B7 | 18-04 T2 (create), 06 T2, 07 T1 and T3, 09 T1 and T3, 10 T1 | 04 T2 :208 (`PHASE18_CONTRACT_DELTA`); 06 T2 :232 (`phase18BeforeImages`, before-image); 07 T1 :215 (`PHASE18_NOTE_18_IS_LAST`, the eight pins through the 18 strip) | closed, re-check at 17.2's close (07 :130) |
| F-B8 | 18-07 T1 and T3, 18-09 T1 and T3, 18-10 T1 and T3 (form 8) | NV=1 (07 :215, :292), 5 and 6 (09 :169, :234), 10 (10 :155, :212), NS=0 in each; `strategies: ["idambox-keycloak"]` at 07 T1 :220 | closed, re-check at 17.2's close (07 :130, 09 :96, 10 :89) |
| F-B9 | 18-07 T1, 18-09 T1 and T3, 18-10 T1 | `56 + insightOperations.size` (07 :215), 60 and 61 (09 :234), 65 (10 :155) | closed, re-check at 17.2's close |
| F-B10 | 18-04 T1 (form 10); every plan's hard rules | 04 :164 (`contentTypes.d.ts` regenerated and committed), :182 (`git update-index -q --refresh && git diff --quiet -- apps/backend/types/generated/`); checker: no "never staged" outside form 2 | closed |
| F-B11 | 02, 04, 06 to 10 (form 6's compile) | checker: every `tsc -p tests/tsconfig.json` is preceded by `grading:build` (for example 02 T1 :177) | closed |
| F-B12 | 18-06 T2 (ruling 7), 18-01's 17.2 amendment | 06 T2 :230 (`FIELD_SETS[1]` frozen), :256 (`{ 1: 1, 2: 2 }`), :250 (review scope v2) | closed, re-check at 17.2's close (06 :247) |
| F-B13 | 18-04 T1 (no pin), 18-07 T2 (the 413 proof), 18-01 record 3 `## Bounds` | 04 T1 :179 (`middlewares.ts` unchanged since the base); 07 T2 :242 (1,048,577 refused; 1,000,000 and 1,048,576 parse); 18-CONTEXT :541 (superseded) | closed (the true bound awaits the pilot's confirmation of chunk A's decision 1) |
| F-B14 | 18-07 T1; 18-06 and 18-09 | 07 T1 :219 (`transition: (r) => r.changed ? "accepted-edit" : "none"`, `editDescriptor` with `table-saved`/`import-committed`); 09 T1 :158 (`import-committed`) | closed |
| F-B15 | 18-07 T1 and T3 (spec, server, web parser); 18-15 (labels) | 07 T3 :282 (`unrecognised`, per-row parse); 15 :146 (`historySourceLine`, amendment items 1 and 2) | closed |
| F-B16 | BE1-08: 18-01 and 07 T3; BE1-01: 15; Tab scroll: 03 and 05; Phase 11: re-deferred | 01 :35 (`analyst-agent`); 07 T3 :281; 15 :146 (`compare: 'values'`); 03 T3 :290 (`scroll-mt-header-h-sm`); 05 :146 (the phase spec's focus check at 1024); 18-CONTEXT :579 (ruling 13, Phase 20) | closed |
| F-B17 | 18-03 T3 (ruling 14); 18-05 T1, 18-19 (server skeletons); the guard's scan | 03 T3 :274 (`knownBoundaryImports` loses three), `clientModuleRoots` (:169); 05 T1 :188; 19 :41 (`RiskTableSkeleton`) | closed, re-check at 17.2's close (03 :141) |
| F-B18 | 18-05 (ruling 15) | 05 T1 :204 (`git diff --quiet "$BASE" HEAD -- apps/csrm/playwright.config.ts`); not in `files_modified` | closed |
| F-B19 | 18-15 Task 1 (ruling 21) and Task 2 | 15 T1 :184 (the extraction, one case per surface); key_link `RiskCard` | closed, re-check at 17.2's close (15 :118) |
| F-B20 | forms 14 and 15 in 03, 05, 11 to 19; chooser, family X, matrix, grid, skip link | last tasks run form 14: 03 :305 (list a), 05 :296, 11 :242, 12 :260, 13 :227, 14 :227, 15 :301, 17 :310, 18 :234, 19 :241 (list c); chooser `next/dynamic` (03 T3 :300); family X (11 T2 :190); matrix (15 T3 :254; 12 T2 :197); 18-18 pre-measure at 300,000 (T1 :172) | closed, re-check at 17.2's close (figures: 03 :141, 05 :121, 11 :108 and so on) |
| F-B21 | 18-05 T1 precondition; 18-17 T1 | 05 :188 (precondition), :204 (region-scoped check); 17 T1 :256 (`AssessmentRecordSkeleton`) | closed, re-check at 17.2's close (05 :121) |
| F-B22 | 18-05 T2 (measure mode), T5 (the threshold gate) | 05 T2 :229 (`RISK_TABLE_LAG_MODE=measure`); T5 :296 | closed |
| F-B23 | 18-17 T2 and T3 (ruling 18) | 17 T2 :276 (`riskSheetHref` replaces every producer); T3 :298 (`risk-sheet-links.test.ts`); the forwards (:195) | closed, re-check at 17.2's close (17 :154, :193) |
| F-B24 | 18-16 T1 to T3 | 16 T1 :159 (`response-journey.ts`), :172 (`ASSERTION_COUNT_DROPPED`); T2 :186 (`exports-and-imports.spec.ts`); T3 :209 (`notification-centre.spec.ts`, `contest-points.spec.ts`) | closed, re-check at 17.2's close (16 :97, :124) |
| F-W1 | 04, 06 to 10 (form 6's lists) | 04 T3 :251, 06 T3 :285, 07 T3 :292, 08 T3 :235, 09 T3 :234, 10 T3 :212: named files, no full suite | closed |
| F-W2 | 03, 05, 06, 15, 16, 17, 18 (form 12, ruling 4) | full runs: 03 :305, 05 :296, 06 :285, 15 :301, 16 :220, 17 :310, 18 :234; checker: form 12 exact, `T0` right before | closed |
| F-W3 | 18-04 T3 | :242 (`assessmentEditability` over `assertEditableSteps`' steps; round facts attached, :106) | closed |
| F-W4 | 18-07 T1; 18-01's Phase 16 amendment | 07 T1 :191 (`risk-history.ts`, its test); 01 :139 (`table` takes `bulk`'s place) | closed |
| F-W5 | 18-02 (and 18-08's split) | 02 :17 (`spreadsheet-headers-values.unit.test.ts` listed), :92 (`ImportValueColumn` widening); 08 T1 :162 (`riskImportColumns`) | closed |
| F-W6 | 18-06 T3; 18-12 | 06 T3 :274 (`ratingsFollowScale` after `residualRating`); 12 :37 (`firstScaleCell`) | closed, re-check at 17.2's close (06 :282) |
| F-W7 | 07, 09, 10 | 07 :125 (`MatrixExpectation` keys; the second analyst proven by `provenBy`) | closed |
| F-W8 | 18-08 T1; 18-09 T3 | 08 T1 :152 (`readWorkbookSheets`), :107 (each column's source); 09 T3 :231 (`loadUndecidedResponseCountsByRisk`) | closed, re-check at 17.2's close (08 :94, :117) |
| F-W9 | 18-06 T2 | :250 (`REVIEW_SCOPE_V2`, `reviewFingerprintsMatching`) | closed, re-check at 17.2's close |
| F-W10 | 03 to 06, 11 to 19 (form 16) | checker: every typecheck is followed by `check-semantic-styles.mjs`; `api:check` in form 16's shape (07, 09, 10, 19) | closed |
| F-W11 | all 19 (form 9) | header lines 01 :98, 02 :90, 03 :127, 04 :103, 05 :110, 06 :118, 07 :118, 08 :87, 09 :90, 10 :84, 11 :100, 12 :93, 13 :96, 14 :94, 15 :105, 16 :80, 17 :141, 18 :89, 19 :99; no "Stage 3 re-runs" or "not yet planned" | closed |
| F-W12 | 18-16 | :30 (each spec's project stated: the mobile-matched specs in both projects, the rest desktop) | closed |
| F-W13 | 18-17 T1; 18-05 T1 (the first title) | 17 T1 :239 (`analyst-route-gate.test.tsx` listed), :244 (copy guard); approved copy re-copied; pilot amendment 7 | closed |
| F-W14 | 18-05 T3 and T5 | T3 :267 (`SPIKE_DECISION=` line), T5 :296 (branches on it; proves the package absent unless `virtualise`) | closed |
| F-W15 | 18-05 T2 (ruling 17) | T2 :221 (`ROUTE_BUDGET_OVERRIDES` names no `/risks`); the 1.5 × median text is gone; 18-RESEARCH and 18-PATTERNS marked superseded | closed |
| F-W16 | 18-VALIDATION (chunk C) | VALIDATION :7 `nyquist_compliant: false` with its reason; rows rebuilt from the plans (61 task ids). One row to update, 18-05-01's vitest list (section 4) | closed, re-check at 17.2's close (the baselines and `nyquist_compliant`) |
| F-W17 | 03, 05, 15, 17, 18 | 03 T1 :209 (the table-core path); 05 :116 (`e2e/harness-urls.ts`), :145 (`resolve.suffix`); 15 :142 (the sheet's inputs narrowed to the risk); 17 :168 ("Layout": gate before read, one cached read); 18 :115 ("The card's anchor": `riskCardId` on the released card with `useHashLanding`) | closed |
| F-W18 | 18-03 (ruling 20; pilot amendment 6) | 03 :166 ("Requests' assignee column"), T3 :285 | closed |
| F-W19 | 13, 14, 15, 17, 19 | 375 steps: 13 T1 :169, 14 T3 :209, 15 T2 :232, 17 T3 :307, 19 T1 :183; `stackBelowMd` (13 :36, 14 :40) | closed |
| F-W20 | 18-15 (ruling 21) | :82 (scope note: four tasks, 21 files, one verify each) | closed |
| F-W21 | 18-17 T3 (UI-03), 18-18 T3 (UI-02) | 17 T3 :307 (height and Tab stops at 1440); 18 T3 :231 (form column at 375); 18-CONTEXT :577, :578 | closed |
| F-W22 | 18-RESEARCH, 18-PATTERNS (this chunk) | RESEARCH :7 and PATTERNS :8 (dated note with today's signatures and lines), plus inline markers | closed |
| F-W23 | 03, 05, 11, 13, 14, 15, 17, 19 | 03 T3 :280 (`guardedDirectories`); 05 T1 :187 (`approved-copy/18-UI-SPEC.md`, README row); 11 T2 :194; 13 T2 :205; 14 T2 :199; 15 T1 :189; 17 T1 :244; 19 :134 (`phase18Contract`) | closed |

**Notes on the info items:**
- **F-I5:** carried to Phase 20's fresh plan check.
- **F-I7:** §6 :423 is optional and left for the pilot. The disclosure is in 18-05.
- **F-I9:** carried to the operator's milestone report.

All 47 findings are closed in plan text. 14 of them depend on 17.2's final code and are closed but marked "re-check at 17.2's close": F-B6, F-B7, F-B8, F-B9, F-B12, F-B17, F-B19, F-B20, F-B21, F-B23, F-B24, F-W6, F-W8 and F-W9, plus F-W16's baselines.
