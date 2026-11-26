# Chunk A dispositions: 18-01, 18-02, 18-04, 18-06, 18-07, 18-08, 18-09, 18-10 (revision iteration 2, 2026-11-17)

`D` below is `wt18/.planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/`. Only the eight plan files were written there. The main checkout's `git status --short` was empty before and after. Nothing was committed, staged or built. Code anchors were read in the main checkout at `5ea089f7` (its `apps/` tree equals `48fd2a42`'s; 17.2-11 has not committed code yet).

Checks run after the edits:
- `verify plan-structure --ws csrm`: all eight are `valid: true`, with 0 errors and 0 warnings, and 3 tasks each (18-01 has 2 auto tasks and 1 checkpoint).
- Front matter parses as YAML (js-yaml), and every task's `<files>` equals `files_modified` in all eight plans.
- No two plans in the same wave share a file (checked over all 19 plans).
- A form checker (`rev/chunk-A/check.js`, using the canonical strings `rev/chunk-A/forms.json` extracted from `18-PLAN-CHECK.md`) found 0 issues in all 23 `<automated>` commands. It checked:
  - forms 1 and 3 open each command, and every `<fails_when>` of a long run opens with the `EXIT=0` clause;
  - form 4 is exact;
  - forms 5, 8, 12 and 14 are exact, each with only `NS`/`NV` substituted;
  - form 6's compile shape; form 16 after every typecheck and `api:check`;
  - none of `! grep`, `netstat`, `pnpm()` or a top-level `;`;
  - no literal `PHASE_18_BASE` reaches git;
  - form 2's five bullets and form 9's header are verbatim in every plan.
- 18-06's before-image check is byte-identical to the gate script's `before-images` node check.
- `od -c` on the edited backslash text (`strategies: \["idambox-keycloak"\]`) shows the backslashes intact.

## 1. Dispositions, finding by finding

**F-B1 (all eight).**
- Form 1 opens all 23 commands.
- Each `## Hard rules (every Phase 18 plan)` opens with form 2's five bullets, verbatim. The "Git Bash" preamble rule, `netstat` and "the three operator items" are gone.
- Form 3 follows form 1 in every command that runs a Strapi file, Playwright or `served-operations:write`. That is all of them except 18-01's two, which run no Node test.

**F-B2, F-B11, F-W1 (ruling 5).**
- Every Strapi run, by file or list, and 18-06's Playwright run is the background run. Each `<fails_when>` opens "the background run's recorded exit (the log's last line) is not `EXIT=0`".
- `grading:build` comes first in all 21 test compiles.
- The old full-suite verifies became form 6's named lists:
  - 04-3: 18-04 T3
  - 06-3: 18-06 T3
  - 07-3: 18-07 T3
  - 08-3: 18-08 T3
  - 09-3: 18-09 T3
  - 10-3: 18-10 T3
- Hard-rule bullets were added: "Test runs (form 6)" in all seven code plans, and "served-operations:write" in 07, 09 and 10, in 17.2-04's form.
- Where a non-final task's own run needed files that form 6's list does not name, I added them to that task only:
  - 18-06 T2: `contest-points`, `contest-schema`, `assessment-review`, `risk-decisions` and `acceptance-rounds` integration files (they prove ruling 7's version-1 compatibility);
  - 18-07 T1: `review-currency.unit`;
  - 18-07 T2: `iam-scim-boundary.unit`, which is run but not edited (it proves ruling 6 holds for iam).

**F-B3.** Form 4 appears in every command that checks the tree (all 23).

**F-B4.**
- Wave 1 reads the base from `18-PLAN-CHECK.md` (form 5's first read): 18-01 T1, and 18-02 T3, which needs it for the `csv-import.ts`-unchanged proof. Every later plan reads it from `18-01-SUMMARY.md`.
- 18-01's derivation from `git log` (old :142) and its threat-model line are deleted.
- 18-01's Artifacts, `<output>` and `<verification>` now copy the pilot's line bare, with a B1 = B2 check in 17.2-01 :329's form.
- The old literals passed to git now use `"$BASE"` with form 5 in the same command:
  - 18-01 :177, :180, :207: Task 1's acceptance and surface check, and Task 2's acceptance;
  - 18-04 :34, :147: the truth text and Task 1's freeze check;
  - 18-08 :201: T3's `PX` check.

**F-B5 (form 11).**
- 18-01 Task 1 writes `## Affected Workstreams` before `## Approval` in each of the three records, with "The pilot writes the approval line; the executor never does." and `Status: awaiting the pilot's approval (G-6).`.
- It writes seven amendments, each with its own `### Affected Workstreams` and `Phase 18 amendment status: awaiting the pilot's approval (G-6).`. Its verify checks all of this with `test -f` first and no `! grep`.
- Task 2's context lists every point the pilot must confirm.
- Task 3 is form 11's two checks, verbatim, opened by form 1 and closed by form 4 (17.2-01's precedent). It makes no commit.
- 18-04 T1's `<precondition>` quotes form 11's two checks verbatim.
- Seven amendments (rulings 7 and 11): the two new ones are dated `2026-11-17` and are in `files_modified`:
  - `phase-17.1-review-and-peer-approval.md`: `table-saved`, `import-committed`, `REVIEW_EDIT_RISK_KINDS`, the envelope unchanged, `REVIEW_SCOPE_V2`;
  - `phase-17.2-contest-points.md`: the reasons in the rating targets' `covers`, `FIELD_SETS[2]`, `{ 1: 1, 2: 2 }`, version 2, both versions computable, 17.1 D-37.
- The Phase 16 amendment carries:
  - `table` and `import`, with `batchId` required, and the writer's rule restated for `nomination`, `table` and `import` (F-W4);
  - `analyst-agent`, written at write time (ruling 9);
  - `unrecognised` for `kind` and `sourceKind`, logged (ruling 8).

  These rulings' parts are marked "added on 2026-11-17".
- The 17.1 acceptance amendment carries `ratingsFollowScale` and `DECISION_SCOPE_V2`.
- Record 3's `## Bounds` states that no `jsonLimit` is pinned and that koa-body's 1 MiB default is the control (ruling 6). The old "pinned at `'1mb'`" is corrected, and the Orchestrator Confirmation is named as superseded.
- Each record's Affected Workstreams states positions (1) to (6), with greps A, B and the direct-callers grep and their planning-time results, which I ran read-only (36, 128, 0; 0, 0, 0; 0). They cover:
  - csrm, lms, iam and demo;
  - form 11's shared files, without `config/middlewares.ts`;
  - "the settings count stays 133" and "the non-SCIM served count from 161 to 171";
  - the delta and its fixture; 129 and both digests;
  - lms's generated client; `contentTypes.d.ts`;
  - iam: no file or behaviour change;
  - demo: `showcase/02-assessment.spec.ts` :125 stays frozen (ruling 19).
- The direction labels, glossary entries and the R-08-37 `SAVEPOINT` line are unchanged and still checked.

**F-B7 (form 7).**
- 18-04 T2 creates the delta:
  - `PHASE18_CONTRACT_DELTA` (its four schemas, `designNoteIndex: 18,`, `designNotePrefix: "Phase 18 "`), `phase18BeforeImages`, `phase18DeltaMissing`;
  - `PHASE18_CONTRACT_DELTA_PRESENT` after :4080; both strips innermost (:4174, :4231);
  - `PHASE18_USER_BEARER_…`, with `phase18Operations` out of `servedHuman` (:4191 to :4193);
  - the empty `phase18-contract-before.json`.

  18-04 T3 adds `RiskTableMode`. Each verify checks the keys, the helpers, the strip strings, 129, both digests, the earlier deltas and fixtures as at the base (awk compare), and the fixture's form.
- 18-06 T2 adds `RiskScale` and `RiskControlSummary` and `AssessmentRiskListItem`'s before-image. A one-off script `$S/18-06-before-image.js` reads `git show "$BASE":…` (today's `after` sibling is `RiskResponse`). The verify runs the gate's `PHASE18_BEFORE_DRIFT`/`PHASE18_AFTER_DRIFT` check verbatim.
- 18-07 T1 adds:
  - the path, `RiskChangesRequest`, `RiskChangesResult` and `RiskChangesResponse`;
  - the Function with `.api.01` and the grant;
  - note 18, `Phase 18 (D-25): …`, which starts with the prefix;
  - `PHASE18_NOTE_18_IS_LAST`.

  It moves the eight pins (:3396, :3600, :3607, and :3794, :3843, :3916, :3959, :4014) to read through the 18 strip with their values unchanged. The verify checks five length pins and the three other new strings.
- 18-09 T1 and T3, and 18-10 T1, extend the delta with their keys, and note 18 gains each Function.
- Every key these plans modify is restored or stripped whole by an earlier delta. I checked this against the specification with node, and each plan says it.

**F-B8 (form 8).**
- Each raise uses form 8's check exactly:
  - 18-07: `NS=0`, `NV=1` (T1 and T3);
  - 18-09: `NV=5` (T1, served to 166) and `NV=6` (T3, 167);
  - 18-10: `NV=10` (T1 and T3, 171).
- Each new route file names `strategies: ["idambox-keycloak"]`. A grep count checks it: 1 after 18-07, 5 and 6 in 18-09, 4 in 18-10.
- `lms-transport-identity.unit.test.ts` is listed in 07, 09 and 10. X6's commit-first order is in the hard rules.
- The 20 counted files come from lms's `02-07-PLAN.md` (`lms-transport-identity.unit.test.ts` :177 to :184), which I read.

**F-B9.**
- `authorization-matrix.integration.test.ts` is listed in 07, 09 and 10. The count moves 55 to 56 (07 T1), then 60 (09 T1) and 61 (09 T3), then 65 (10 T1), each with its sentence in the comment. Each verify greps the exact assertion and the sentence.
- I moved each matrix row into the task that adds its literal: 07 T1, 09 T1 and T3, 10 T1. The old plans put the rows in Task 2 or 3. The matrix test requires a row for every served human-only literal, so the old order would fail the earlier task's own verify. The later tasks now add the variants.

**F-B10 (form 10).**
- 18-04 lists `apps/backend/types/generated/contentTypes.d.ts`. Task 1 regenerates it, checks that the diff names only that file with the approved change, commits it with the schema, and proves it committed.
- The verify checks `GT` = `contentTypes.d.ts` and `git update-index -q --refresh && git diff --quiet -- apps/backend/types/generated/`.
- Every plan has a form 10 hard-rule bullet. No plan says "never staged" of the generated types outside form 2's canonical bullet. The checker confirms this.

**F-B12 (ruling 7) and F-W9: 18-06 Task 2, test-first.**
- Files: `decision-fingerprint.ts`, `snapshot-comparison.ts`, `contest-snapshot.ts`, `contest-targets.ts`, `assessment-review.ts` and their three tests.
- Decision scope v2 sits beside v1, and both are computable (`requireVersion` accepts 1 and 2; `currentDecisionFingerprintOf` returns "" only for an unknown version).
- Review scope v2: the stored `reviewed` sections carry no version (`review-currency.ts` :34; the envelope is unchanged), so "changed since review" compares through `reviewFingerprintsMatching`, which uses version 1 when that matches and otherwise version 2.
- The field sets were the found defect: `FIELD_SETS[1]` is derived from the live `coveredKeys` (`snapshot-comparison.ts` :26), and `parseContestSnapshot` refuses any version but the current one and rewrites it (`contest-snapshot.ts` :283 to :292). A naive bump would therefore break every stored version-1 point. The plan freezes `FIELD_SETS[1]` as literal lists, makes the parser keep a stored version, and compares a snapshot under its own field set.
- This sits in Task 2, not Task 3, because `contest-targets.unit.test.ts` :183 to :196 ties the vocabulary to the projection Task 2 widens.
- It is marked "re-check at 17.2's close".

**F-B13 (ruling 6).**
- 18-04 drops `config/middlewares.ts` and every pin, and proves the file unchanged since the base.
- The two-way 413 proof moved to 18-07 Task 2, where `risk_changes` exists. 18-04 says so; 18-07's truths and T2 hold it, together with iam's test run unchanged.
- The figures were corrected. See decision 1 below.

**F-B14 and ruling 11.**
- 18-07's core calls `withMutableAssessmentMutation` with `transition: (r) => r.changed ? "accepted-edit" : "none"` and `editDescriptor: (r) => loadRiskEditDescriptor(strapi, r.firstChangedRiskId, source.kind === "import" ? "import-committed" : "table-saved")` (`assessment-workflow.ts` :725 to :766; `loadRiskEditDescriptor` :357; the batch precedent is `risk-curation.ts` :186 to :188).
- `appliesEdit` is gone and is checked absent.
- The kinds go into `REVIEW_EDIT_RISK_KINDS`, the spec's `AssessmentReviewState` enum (stripped whole by 17.1) and `review-schema.ts` :22 in T1. The panel's lines go into `review-domain.ts` and `review-panel.tsx` in T3, in pilot amendment 4's words, nameless forms included, test-first.
- 18-06 now states that no `appliesEdit` exists. 18-09's import goes through the same core, and its T1 proves the `import-committed` descriptor.

**F-B15 (ruling 8): 18-07.**
- The spec's `RiskHistoryEvent.sourceKind` gains `table` and `import` (T1) and `analyst-agent` and `unrecognised` (T3); `kind` gains `unrecognised` (T3). `RiskHistoryEvent` is restored whole by `phase17-contract-before.json`, so it adds no delta key.
- `readRiskHistory` (:236 to :281) serves `unrecognised` for any off-contract stored value and logs once per read, with a count and the risk's documentId and no value or person, in the form of the existing envelope warning.
- On the web, `RISK_HISTORY_SOURCES` and `RISK_HISTORY_KINDS` gain the values (`risk-curation-domain.ts` :41, :19). `parseRiskHistoryPage` parses each row on its own (`risk-curation-schema.ts` :63 to :78), and the tests are listed.
- No `Source:` label is added; that is 18-15's.

**F-B16 (ruling 9): 18-07 T3, test-first.**
- The source is chosen at write time from the `humanAnalyst` fact (`isHumanSecurityAnalyst`, `csrm-risk.ts` :205, :228).
- `createRisk` and `updateRisk` (:463, :503) and the three control-implementation writers (:370, :398, :446) are covered. The control-implementation controller computes no such fact today, so its controller file was added.
- Curation and AI proposal decisions are human-only (`csrm-authorization.ts` :217 to :218) and keep `analyst`.

**F-W3: 18-04 T3.**
- `assessmentEditability(input, steps)` decides over `assertEditableSteps`' step set (:261), and the three wrappers (:294, :303, :314) keep their step flags.
- The analyst detail handler (`controllers/csrm-assessment.ts` :516 to :518) attaches `loadOpenResponseRound` and `loadOpenAcceptanceRound`, as `risk-proposals-read.ts` :396 to :399 does, and the risks' `riskOwner`, `executiveApprover` and `withdrawnAt`. `ASSESSMENT_DETAIL_QUERY` (:383) populates no risks.
- The loaders are listed in `read_first`.

**F-W4: 18-07.** It lists `risk-history.ts` (the writer at :148 to :150) and `risk-history-changes.unit.test.ts` (:35). One found fact: the Phase 16 record reserves `import` and `bulk` (:93, :348), not `table`, so 18-01 states that `table` takes `bulk`'s place.

**F-W5.**
- 18-02 lists `spreadsheet-headers-values.unit.test.ts` and moves the pin (:188 to :190) to ten kinds, with a comment naming 19 D-29.
- The widening is deliberate:
  - `ImportValueColumn<K = Phase19ValueKind>`;
  - `ConvertedCell<V>`;
  - two `convertCell` overloads, Phase 19's returning `string | boolean`;
  - `ImportValueIssueCode` gains six codes.

  Without this, `csv-import.ts` :147 to :148, which assigns `converted.value` to a `CsvScalar`, would fail to compile.
- The `Date` case is dropped (`import-file.ts` :54, :582 to :583; `xlsx-reader.ts` :199).
- The proof is that `csv-import.ts` has no diff since the base, the test build compiles it (`tests/tsconfig.json` includes `src/api/csrm-administration/services`), and 19-03's tests pass.
- 18-08 found the same seam in the vocabulary: `IMPORT_COLUMN_KINDS` (:60), `importColumns` (:295), and 19-04's pins at `export-vocabulary.unit.test.ts` :63 and :114, which the new import kinds and view would break. It adds the split (`riskImportColumns`), lists `export-vocabulary.ts` on both sides and the backend test, and moves both pins.

**F-W6: 18-06 T3.**
- `riskDestination(documentId)` stays (`readiness.ts` :152 to :155).
- `ratingsFollowScale` goes after `residualRating` in `SUBMISSION_RISK_KEYS` (:41). The pin at `acceptance-readiness.unit.test.ts` :78 moves, and the verify greps the order.
- The spec enum is stripped whole by 17.1, so it needs no before-image.
- The web readiness parser reads `key` as a free string (`assessment-schema.ts` :479 to :510), so the proof is a parse case in `assessment-service.test.ts`.
- Marked "re-check at 17.2's close".

**F-W7: 07, 09, 10.** Matrix rows use `MatrixExpectation`'s keys (`fixtures/authorization-matrix.ts` :32, :308 to :329). The second analyst is the user `f.users.secondAnalyst`, proven in the integration files through `provenBy`.

**F-W8.**
- 18-08 names each export column's source:
  - `contestPoints`: `ContestFacts.byRisk` from `projectContestFacts`, `assessment-scope.ts` :787 (re-check at 17.2's close);
  - `responsesAwaitingDecision`: `loadResponseDecisionFacts`'s filter (`response-rounds.ts` :267 to :282), grouped by risk;
  - `aiValuesToConfirm`: `aiProvenance.outstanding`;
  - `decision`: `acceptanceState`;
  - `notOnScale`: `ratingsFollowScale`;
  - `mitigationControls`, `status`.
- `readNamedSheet` is built on `readWorkbookSheets` (:132). One correction: `readImportFile` takes an object (:645), not `(bytes, { sheetName })`.
- 18-09 T3 loads the markers and adds `loadUndecidedResponseCountsByRisk` (`response-rounds.ts` is listed).

**F-W10.** Form 16 follows every typecheck, and every `api:check` takes form 16's shape. The checker confirms both.

**F-W11.** Form 9's header is verbatim in all eight. Each plan follows it with a reliance list of anchors read today, the outputs of earlier 18 plans, and a "Re-check at 17.2's close" sentence.

**Ruling 4 (F-W2).** 18-06 T3 ends with form 12's full run, preceded by `T0`, and form 14 with the list from 18-05 on (`probe/forms/f14-b.sh`, verbatim), in the background after the Strapi run.

**Forms 15.** 18-04 carries the editor's-budget bullet. 18-06 carries the editor's-budget and lms fixed-inputs bullets. Both route runtime parsing to the server-only `assessment-server-schema.ts`, with types only in the client-loaded `assessment-schema.ts`, per that file's note at :110 to :112.

**Other defects found and fixed while revising (not in iteration 2's list):**
1. The PATCH body is flat (`mutationBody`, `csrm-risk.ts` :82; `RiskMutationRequest`), but the old 18-06 had a breaking `{ data, bases? }` wrapper. 18-06 now adds one flat optional `bases` key, and the create refuses it with 400. Both keys are restored by `phase17-1-contract-before.json`, so no delta key is added.
2. Design note 18 must start with `Phase 18 ` (form 7's prefix). The old text "Phase 18: …" would fail `phase18DeltaMissing`.
3. `RISK_WRITABLE_FIELDS` is not exported (`assessment-workflow.ts` :63). 18-06 exports it.
4. 18-04's freeze check and the plan prose no longer rely on `jsonLimit`. The old artifact `contains: "jsonLimit: '1mb'"` is gone.

## 2. Commands (`rev/chunk-A/cmd-<plan>-<n>.sh`; `/bin/bash -n` under GNU bash 3.2.57)

| Command | bash -n | Command | bash -n |
| --- | --- | --- | --- |
| cmd-01-1 (6,814 B) | OK | cmd-07-1 (8,066 B) | OK |
| cmd-01-2 (2,176 B) | OK | cmd-07-2 (2,425 B) | OK |
| cmd-02-1 (1,892 B) | OK | cmd-07-3 (6,356 B) | OK |
| cmd-02-2 (1,673 B) | OK | cmd-08-1 (2,930 B) | OK |
| cmd-02-3 (3,137 B) | OK | cmd-08-2 (1,343 B) | OK |
| cmd-04-1 (2,819 B) | OK | cmd-08-3 (2,569 B) | OK |
| cmd-04-2 (4,393 B) | OK | cmd-09-1 (6,975 B) | OK |
| cmd-04-3 (3,608 B) | OK | cmd-09-2 (1,305 B) | OK |
| cmd-06-1 (1,959 B) | OK | cmd-09-3 (6,582 B) | OK |
| cmd-06-2 (6,337 B) | OK | cmd-10-1 (6,812 B) | OK |
| cmd-06-3 (5,742 B) | OK | cmd-10-2 (1,242 B) | OK |
| | | cmd-10-3 (4,250 B) | OK |

## 3. Re-check at 17.2's close (marked in the plan text)

- **18-01** (the reliance paragraph): the record anchors; and that lms's 133 and 161, the matrix's 55, 129 and both digests are unchanged. Where one moved, the records state the base's value.
- **18-04** (reliance): the contract test's anchors (:3425 to :4232), and that 17.2's delta and fixture are closed at note 17.
- **18-06:**
  - reliance: `snapshot-comparison.ts`, `contest-snapshot.ts`, `contest-targets.ts` and their tests; the readiness key order and the web readiness parser; form 14's routes and figures;
  - Task 2's action: the three contest files;
  - Task 3's action: the key order after 17.2-13.
- **18-07** (reliance): lms's 133 and 161, the 55, 129, the digests and the eight pins' lines and values.
- **18-08:**
  - reliance: `ContestFacts.byRisk` and 17.2-12's markers;
  - "The export columns' sources": `contestPoints`.
- **18-09:**
  - reliance: the contest facts' shape and the final pins;
  - "The export's markers".
- **18-10** (reliance): the final pins. The raise starts from the value the file holds before the task.

## 4. For other chunks, and copy for the amendment

**For chunk B:**
- **18-15** owns the `Source:` lines (amendment items 1 to 3) on top of 18-07's served values `table`, `import`, `analyst-agent` and `unrecognised`, and its per-row parse. They live in `apps/csrm/src/features/risk-curation/risk-curation-domain.ts` (`historyEntryPresentation`, its default at :734), which 18-15 does not list today. It should list that file and `risk-curation-domain.test.ts`.
- **Override-reason labels.** From 18-06, history `changes` and field set 2 comparisons carry `inherentRatingOverrideReason` and `residualRatingOverrideReason`. `RISK_FIELD_LABELS` (`risk-curation-domain.ts` :388) and `features/ai-assistance/snapshot-comparison-rows.ts` :27 fall back to the raw key, so a web plan (18-12 or 18-15) should add the two labels. See "Copy for the amendment".
- **18-12:** submission readiness serves `ratingsFollowScale` with the destination `risk-{documentId}` only, never `risks?cell=…` (F-W6). The cell link is derived on the web from the served values (`ratingsFollowScale`'s first offending field).
- **Web plans reading `riskTableMode`, `riskScale`, `controlImplementations` or the reasons:** runtime parsing lives in the server-only `assessment-server-schema.ts`, and `assessment-schema.ts` carries types only (18-04, 18-06). Client modules import the types.
- **18-11:** `RiskChangesResult` now includes `firstChangedRiskId`. A save that changes nothing returns `changed: false` and withdraws nothing.
- **18-13, 18-14, 18-19 (web import):** the risk import kinds' column specs come from the new `riskImportColumns` (a web type split in 18-08). `importColumns` keeps Phase 19's kinds.

**For chunk C:**
- **18-VALIDATION:**
  - the 413 proof is 18-07 Task 2's (`risk-changes.integration`), not 18-04's;
  - 18-06 Task 3 holds a full Playwright run (about 37 min) after form 6's list;
  - the per-task lists are as written (18-06 T2's wider integration list);
  - the matrix rows move to the first task of 07, 09 and 10.
- **18-19 and the gate (read only, consistent):**
  - `lms-count-scope` +10 matches 07 + 09 + 10 (1 + 5 + 4);
  - `owned-tests`: exactly lms's file; 18-07 T2 runs iam's test without editing it;
  - `development-identity` holds `config/middlewares.ts` unchanged, which is ruling 6 as planned;
  - `closed-deltas` greps `designNoteIndex: 18,` and `designNotePrefix: "Phase 18 "`, both as planned;
  - the `records` and `amendments` groups match 18-01's three records and seven files.
- **18-16 or 18-19:** a full Playwright run after 18-07 will meet the review panel's new withdrawn lines only when a spec saves through the table or imports. No existing spec does, so no e2e change is predicted.

**For chunk D:**
- 18-CONTEXT :534: annotate the Orchestrator Confirmation of `'1mb'` as superseded by ruling 6, and note that the default's bound is 1,048,576 bytes and its proof sits in 18-07 (see decision 1).
- 18-CONTEXT's carried section: BE1-04 and BE1-08 are owned by 18-07 (and 18-15 for labels).
- 18-RESEARCH Answer 3 and `middlewares.ts:22-31`: the same correction.
- 18-PATTERNS: `appliesEdit` does not exist. The HEAD signature is `withMutableAssessmentMutation({ strapi, assessmentDocumentId, analystDocumentId, mutate } & AssessmentMutationEdit<T>)` (`assessment-workflow.ts` :735), with `assertEditableSteps(input, { responseRound, acceptanceRound })` (:261).

**Threat ids:** chunk A used T-18-61 to T-18-69, so other chunks should avoid them. The highest before the revision was T-18-50.

**Copy for the amendment (proposed for chunk B, or the worker, to add as 18-UI-SPEC pilot amendment item 8; none of my plans cites it):**
- Item 8, the override reasons' field labels in the history sheet and in comparisons:
  - `inherentRatingOverrideReason`: `Reason for overriding the inherent rating`;
  - `residualRatingOverrideReason`: `Reason for overriding the residual rating`.

  This follows the UI-SPEC's "Reason for the override" (the editor's field label, §3 and the copy table) and the existing labels such as `Inherent rating rationale`.

## 5. New decisions for the pilot

1. **Ruling 6's figures do not match koa-body's default.**
   - **What ruling 6 says:** "a body over 1,000,000 bytes to `risk_changes` returns 413, and a body just under it parses".
   - **What the default does:** koa-body's `jsonLimit` default is `'1mb'`, which `bytes` 3.1.2 reads as `1 << 20`, that is 1,048,576 bytes. `raw-body` 2.5.3 :162 refuses only `length > limit`. So a 1,000,001-byte body parses, and a test written to ruling 6's literal figure would fail. (Read in `node_modules/.pnpm`: `koa-body@6.0.1/lib/types.js` :31, `co-body@6.2.0/lib/json.js` :37, Strapi `core/dist/middlewares/body.js` :13, which sets no limit.)
   - **(a) Recommended, and what the plans now say** (18-01 "Bounds", record 3, 18-07 T2): keep the control ruling 6 chose (the default, no pin) and prove its true bound. A body of 1,048,577 bytes is refused 413; bodies of 1,000,000 bytes (the web's bound) and 1,048,576 bytes parse. The web's 1,000,000-byte bound sits inside the backstop.
   - **(b)** Make ruling 6's literal figure hold with a per-route limit of 1,000,000 bytes on `risk_changes`. This is ruling 6's refused option (c): a second parser path.
   - **(c)** Pin 1,000,000 globally. This changes iam's assertion, which ruling 6 refuses.
   - Please confirm (a) at the re-check.
2. **For information; I decided these where the rulings already decide:**
   - the flat PATCH `bases` key (record 3's "The Single-Risk Update's Bases" holds either form);
   - the matrix rows moved into the task that adds each literal (F-B9's own rule, "in the commit that adds the literals");
   - 18-06's 28 files with a 19-file Task 2. It cannot be split without breaking the tests that tie the projection to the fingerprint and contest vocabulary, and ruling 3 refuses a re-slice.

   If the pilot prefers 18-06 split, that is a re-slice and renumbering, which ruling 21's reasoning advises against.
