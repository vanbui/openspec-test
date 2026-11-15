# Phase 17 plan check, iteration 2, re-check round 1: lane D

**Lane:** D (17-15 to 17-19 and the gate)
**HEAD:** `8efb6ac8` (code at `861b3010`; the commits since change only `.planning/`). **Date:** 2026-10-26. **Mode:** read-only. No suite, build or server was run, and no `.env` file was read. Dry runs used only a throwaway clone in `$S/gate-sim`.
**Verdict:** ISSUES FOUND. **1 BLOCKER, 5 WARNINGs, 4 INFO.** Every iteration-2 finding against my plans is RESOLVED. The blocker and two of the warnings are new: the revision did not cause them, but the full read exposed them. The other three warnings are gaps in the new gate and in 17-19 Task 2's verify.

## 1. Probes (all with `--ws csrm`)

- `verify plan-structure`: 17-15 to 17-19 are valid, with 0 errors, 0 warnings and 3 tasks each. The R4 warning on 17-19 is gone.
- `frontmatter validate --schema plan`: all five are valid, with nothing missing.
- `check verify-failure-directions 17`: ok. `check verify-command-paths 17`: not_applicable.
- I re-extracted the commands with `17-extract-automated.cjs` to `$S/17-auto-RD/`. `bash -n` passes on all 15 of my lane's `<automated>` commands.
- Markers in each of the five plans:
  - `ProgramData`, `e7d0620`, `Written ahead` and `CSRM_E2E_DEVELOPMENT_API_TOKEN`: 0 each.
  - `! grep`: none in any command.
  - `grep -F` with `-i`: none in any command.
- Every Playwright verify (17-15-3, 17-16-3, 17-17-3, 17-18-3 and 17-19-1 to 17-19-3) ends with the canonical clean-tree filter, ledger line included.
- No fixed lms input and no `.css` file is in any `files_modified`. The one hit, on 17-19, is the must-have truth's text "playwright.config.ts unchanged".
- Line endings: the working tree is CRLF and the index is LF (`git ls-files --eol`).

## 2. Resolution of the iteration-2 findings

| Finding (merged / lane) | Status | Evidence |
| --- | --- | --- |
| X2 / D-B4, long commands | RESOLVED | The verbatim Long-commands hard rule is in every plan (17-19:125). Each plan also has its own bullet: 17-19:134 puts Tasks 1 to 3 in the background; 17-18:186 puts Task 3 there. The gate runs `pnpm --dir apps/backend test`, then `T0`, then `pnpm --dir apps/csrm test:e2e`, chained with `&&` in one command, so the Strapi suite and Playwright never overlap. This matches `phase-executor-rules.md` "Long commands" (:27-35). |
| X4 / D-B2, the journey without a config change | RESOLVED | `playwright.config.ts` is not in any Phase 17 plan’s `files_modified`. 17-19:99 and :106 give the loop over 1440x900 and 375x812, `browser.newContext({ viewport })`, `JourneyContext.viewport`, and no `primaryViewport` (the 4 hits are all prohibitions). The desktop project has no `grep` or `grepInvert` (`playwright.config.ts:201`), so both tests run there. Manually created contexts inherit the project’s `use` options, `baseURL` included (`node_modules/playwright/lib/index.js:127-131`, `runBeforeCreateBrowserContext`). Task 1’s verify needs exit 0, `(^|[^0-9])2 passed` and both titles; a skipped width yields `1 passed`, so it fails. |
| X3(b) / D-B3, base | RESOLVED | The gate reads `PHASE_17_BASE` anchored from `17-01-SUMMARY.md` and checks it with `test -n`, `cat-file -e` and `merge-base --is-ancestor`. The simulation’s bogus-base and empty-base mutations both fail. |
| B12 / D-B5, report copy | RESOLVED | 17-17:129 and Task 3’s files (:233) add `report/page.tsx`, the `cp` of the UI-SPEC, the README row and `phase17Contract`. In the guard, `phase19Approved` is a plain concatenation (`interface-copy-guard.test.ts:787`). Nothing in :700-930 limits the number of contracts. `phase19CopyModules` stays sorted and existing, and `retiredBySection10` reads only `phase19Contract`. So a third contract, and the change to `export-refusal-copy.ts` (:744, a listed module), are admitted. U7’s sentence is backticked at `17-UI-SPEC.md:555`, and the report state at :300. `admittedBy` matches sentence by sentence inside one approved string. |
| B13 / D-B6, the old-heading grep | RESOLVED | The narrowed grep (17-18:294, :301), dry-run today, prints exactly `accessibility.spec.ts:462`, `:499` and `:530`, the three lines Task 3 changes. After the change it prints nothing. |
| B14 / D-B1, the Strapi helper | RESOLVED | 17-19:104 and the key_link (:48-51) send only `x-csrm-dev-identity`. This is consistent with `keycloak-auth-strategy.ts:41-49` and `risk-curation.spec.ts:60-69`. `csrm-development-identity.ts:36-52` resolves any active seeded email, Riley’s included. |
| B15 / D-B3, the gate | RESOLVED (residual gaps: RD-W1, RD-W2) | Task 3’s `<automated>` is byte-identical to `$S/17-19-gate.sh` (`cmp` prints nothing: `GATE_CMP_OK`). The simulation passes on the simulated end of the phase and fails all 22 mutations (section 4). |
| W16 / D-W7, route budgets | RESOLVED | The route check in 17-15-3, 17-16-3, 17-17-3, 17-18-3 and the gate is byte-identical to brief 2.12 (`cmp` against the brief’s line). The routes, actors and limits are 295,000, 295,000, 300,000 and 460,000. `T0` is taken just before each run. The four `route`/`actor` pairs exist in today’s `baseline-desktop.json`, which `performance.spec.ts:390`, `:401` rewrite with `measuredAt`. |
| W23 / D-W4, the parity inventory | RESOLVED | 17-15 Task 1 lists `parser-free-modules.ts` and `contract-response-parity.test.ts`. Its vitest runs the parity test. |
| W24 / D-W5, the AI heading and U5 | RESOLVED | 17-16 Task 3’s files include `ai-proposals-section-client.tsx`, `ai-proposals-section.test.tsx` and `risk-curation-refusal-copy.ts` with its test. |
| W25 / D-W6, the copy guard | RESOLVED | 17-15 Task 1 lists `interface-copy-guard.test.ts` and runs `src/lib/performance`. |
| W26 / D-W8, helper names | RESOLVED | 17-19:86 and :114 name `createSubmittedRequest` and `createCompleteDraftRequest`. `signInAsPersona(page: Page, label: "Payroll Manager"): Promise<void>` matches 17-02:109 exactly (which quotes the label with single quotes), and 17-02 leaves `navigation.ts` unchanged (:36, :199). |
| D-W9, no new CSS | RESOLVED | The hard rule is in all five plans, and the gate’s no-new-CSS check holds (its new-CSS mutation fails). |
| M1 / D-W2, M2 / D-W1, M3 / D-W3 | RESOLVED | The preamble is canonical in all 15 commands. The ledger filter is in all 7 clean-tree checks. Each "Checked against HEAD" paragraph starts with the verbatim sentence, and 17-19:86 carries every baseline. |
| D-I1 to D-I5 | RESOLVED or carried | The style check runs after `typecheck` in every web verify. D-I2 is carried to the 17.1 check (17-19 output :256). D-I4 is in the 17-15 to 17-17 summaries. D-I5 is in 17-15:130. |
| Rev-D return 4(a), U7 in the export dialog | RESOLVED | It is in 17-17 Task 3 (:133, :233). The old sentence is asserted only in `export-refusal-copy.test.ts:32-35`, which is in the task. No e2e spec asserts it. |
| Rev-D return 4(b) and X item 3, the zod walks | RESOLVED | See section 3.6. |

## 3. The six points the launch prompt asked me to prove

1. **The gate.**
   - Order: `cmp` passes. The later part matches the executor rules (one background command; Strapi, then `T0` and Playwright).
   - Routes and limits: as brief 2.12, byte for byte.
   - Simulation: re-run, 22 of 22 mutations fail as expected.
   - My extra mutations: 6 pass the gate. Five are RD-W1 and RD-W2; the sixth is RD-I4.
2. **The journey form.** Proved; see X4 above. Task 1 cannot pass with one width skipped. Task 2 can (RD-W3).
3. **The helpers.** Proved; see B14 and W26 above.
4. **17-17’s copy guard.** Proved; see B12 above. The pilot should know one thing for decision 8: RD-I1.
5. **17-18’s full read against 17-08.**
   - It agrees with 17-08 on:
     - the item and response names (`MyRiskAssessmentSummary`, `MyRiskAssessmentListResponse`, `myRiskAssessmentListResponseSchema`; 17-08:113, :145);
     - `listMyReleasedAssessments` staying released-only with `filters[stage]=released` (17-08:113, :169);
     - `stage` and `yourPart` staying hidden until 17-18 (17-08:111, :146);
     - the Strapi side’s `MY_RISK_ASSESSMENT_LABELS` (`exports.integration.test.ts:2021`, four labels today).
   - Home’s Released assessments keeps `listMyReleasedAssessments` (17-18:142, :244).
   - Quick find reads the full list, as D-28 says (`17-CONTEXT.md:163`). This is the correct reading of the locked decision.
   - The cited lines exist: `quick-find-actions.ts:143`, `released-assessment-route.test.ts:125`, `list-export-placement.test.tsx:240`, `e2e-ui-state-route-authorization.test.tsx:143`, `export-actions.ts:213-216`, and the three Strapi test files by name.
   - Defects: RD-B1 (Home’s line 2 has no data source), RD-W4 (the parity entry’s boundary modes, and an unnamed assertion) and RD-W5 (scope).
6. **The zod walks.**
   - The shape is the same in all three plans: 17-15:126-131 defines `{ body, loader, specifier }` with paths relative to `apps/csrm`, and 17-16:115-118 and 17-17:123-125 use it.
   - The checks match Phase 16’s form (`zod-client-boundary.test.ts:450-487`):
     - test files are excluded from the static-importer scan (`sourceModules` :254), so each body’s own test does not count;
     - type-only imports are ignored (`valueImports` :78-85);
     - the `loading:` check finds the body’s specifier tail for both `@/…` and `./…` specifiers.
   - Each entry matches the loader that its plan’s components create:
     - 17-15: the card and the sheet, both from `assessment-editor.tsx`;
     - 17-16: `response-items` from the editor; `decision-form` from `response-items.tsx`; the reassessment form from the editor (the risk card is in `assessment-editor.tsx`, beside `RiskRewriteSection` at :94 and :738) and from `ai-proposals-section-client.tsx`, an on-demand module in Phase 16’s walk, so its static walk is unchanged;
     - 17-17: the response form from `released-assessment.tsx` and from the editor.
   - Every task that adds an entry lists the test file and runs `src/lib/performance` or the zod file: 17-15-1, 17-15-2, 17-16-1, 17-16-3, 17-17-1 and 17-17-3.

## 4. Dry runs

| Run | Result |
| --- | --- |
| Extract 17-19 Task 3 and `cmp` it with `$S/17-19-gate.sh` | identical (`GATE_CMP_OK`) |
| `17-gate-sim.cjs` (clone in `$S/gate-sim`) | base tree FAIL as expected; simulated end PASS; `SUMMARY positive=PASS mutations=22 unexpected-passes=0`; the repository’s `git status` is clean |
| `$S/17-recheck-D-mut.cjs` (my mutations, on the same clone) | good state PASS. **PASS (gate misses):** `developmentFixtureSubject`’s provisioning guard removed; Riley’s realm password made temporary; Riley’s realm user disabled; Riley’s realm password not `riley`; the conformance alert assertion replaced by a comment naming `with others` (still 4 lines); `apps/backend/src/utils/development-identity-enabled.ts` changed |
| The route check in 4 plans and in the gate, against brief 2.12 | identical |
| 17-18’s narrowed grep today | only `accessibility.spec.ts:462`, `:499` and `:530` |

## 5. Findings

### BLOCKER

**RD-B1. 17-18 Task 2 (with 17-08): Home’s awaited item has no source for `Released for response {date}` or ` · Draft saved`.**
- **Plans:** 17-18 Task 2 (with 17-08, lane B).
- **Required property:** every value a task must render comes from a read the plans provide, without a contract change the plan says it does not make.
- **Evidence:**
  - 17-18:54, :157 and :264 render line 2 as `Round {n} · Released for response {date}` plus ` · Draft saved` "from the list item" (17-UI-SPEC.md:576).
  - 17-08’s `MyRiskAssessmentSummary` (17-08:113, :145) has `stage`, `parts`, `ownRiskCount`, `roundNumber` and `awaitingYourResponse`, as D-28 lists (`17-CONTEXT.md:163`). It has no response-draft flag and no released-for-response or round-open date. The item’s `approvalDate` is the release date, which is null at this stage.
  - 17-18 says it changes no specification (:96, :185).
  - So the executor must either invent a field (a contract change outside the plan) or drop the copy, and drop with it the truth at :54.
- **Minimal fix (pilot or worker choice):**
  - (a) Recommended. 17-08 adds two fields to the new closed `MyRiskAssessmentSummary`, for example `roundOpenedAt` (date-time or null) and `yourResponseDraft` (boolean). They go in by key, inside its `PHASE17_CONTRACT_DELTA` schema entry: the schema is new, so it needs no before-image.
  - (b) Alternatively, 17-18 has `requestor-home-service.ts` read them for each awaited item (at most 10) through 17-17’s `getMyResponse` and the rounds read, and drops "from the list item".

### WARNINGs

**RD-W1. 17-19 Task 3: the gate does not prove the full scope of the Keycloak exception.**
- **Plans:** 17-19 Task 3 (`17-19-gate.sh`).
- **Required property:** the gate proves the reviewed exception exactly: one fixture entry plus the comment edit, and one realm user in Jane’s shape with password `riley`, non-temporary.
- **Evidence:**
  - The scope `node -e` compares only the fixture map (a regex over `"email": "uuid"` pairs) and the added user’s key list, `id`, `username` and `email`.
  - My dry run passes these, all against the exception’s text (17-02 "Reviewed exception"; brief 2.7):
    - `developmentFixtureSubject` with its provisioning guard removed (the ADR 0002 rule in the file’s comment);
    - Riley `enabled: false`;
    - `temporary: true`;
    - a password other than `riley`.
- **Minimal fix (the worker edits `17-19-gate.sh`, re-pastes it into Task 3, and re-runs `cmp` and the simulation):**
  - Make the fixture check textual: HEAD’s file, with CRLF normalised, equals the base’s text with exactly the two edits applied (the comment phrase, and the one entry line after Bob’s).
  - Make the user check compare Riley with Jane field by field. Only `id`, `username`, `email`, `firstName` and `lastName` may differ, and `credentials` must be exactly one non-temporary password credential with the value `riley`.

**RD-W2. 17-19 Task 3: the conformance-spec check counts changed lines, not their content.**
- **Plans:** 17-19 Task 3 (with 17-10).
- **Required property:** the only fixed-input change is 17-10’s two UI-D14 renames (brief 2.9).
- **Evidence:** the gate accepts any four `+`/`-` lines that name `with the Security Analyst` or `with others`. Replacing the alert assertion with a comment that names `with others` passes it (dry run).
- **Minimal fix:** in the same gate edit, check that HEAD’s file equals the base file with exactly the two replacements applied (the region name `With the Security Analyst` to `With others`, and `requests with the Security Analyst` to `requests with others`), with CRLF normalised.

**RD-W3. 17-19 Task 2: the verify passes with a width test skipped.**
- **Plans:** 17-19 Task 2.
- **Required property:** the release tail runs and passes at both widths (brief 2.8).
- **Evidence:** the verify (17-19:191) needs exit 0 and both titles in the output. The list reporter prints a skipped test’s title too, and a skipped test exits 0, so a skip on the 375 case passes. Task 1 is safe only because its spec has exactly two tests and it needs `2 passed`.
- **Minimal fix:** after the title greps, add a check (in the canonical `test -z` form over the captured output) that no line matches the extended regex `^ *[0-9]+ (skipped|flaky|did not run)`, and update `fails_when` and 17-VALIDATION:188 to match. Optionally add the same check to Task 1.

**RD-W4. 17-18 Task 1: the new parity entry must pass the boundary modes, and one existing assertion is unnamed.**
- **Plans:** 17-18 Task 1 (with 17-08).
- **Required property:** a correct implementation passes Task 1’s vitest within its listed files.
- **Evidence:**
  - `listMyRiskAssessments` is not in `boundaryGrandfathered` (`contract-response-parity.test.ts:90-178`), so `boundary-empty` and `boundary-long` apply to it (:765-789). `listMyReleasedAssessments`, which shares the parser, is grandfathered (:129).
  - If 17-08’s `myRiskAssessmentListResponseSchema` keeps the released summary’s client-only min and max bounds, the new entry fails. The parity test file is not in 17-18’s files, and grandfathering a new label is closed (the Phase 7 rule, :180).
  - `released-assessment.test.tsx:211` asserts the page source contains `listMyReleasedAssessments`. It is in the files, but the plan does not name the change.
- **Minimal fix:**
  - State in "The full read" that the new entry passes all five modes: the schema carries only the bounds the contract declares, or the entry declares `narrowedPaths` beside it in `assessment-service.ts`.
  - Name :211’s assertion change.
  - Lane B confirms which form 17-08’s schema takes.

**RD-W5. 17-18’s scope: 32 files (a decision item).**
- **Plans:** 17-18.
- **Required property:** each plan fits one executor’s context.
- **Evidence:**
  - Task 1 holds 20 files: the page and its two boundaries, the list, the service, schema and chips, the export action and its two tests, both vocabulary copies, the Strapi export test, three page-mocking tests and the analyst list. The estimate is 165k.
  - The coupling is real: the vocabulary’s visible-header check and the Strapi labels must change in the commit that shows the columns. So a split cannot separate the list from its export columns.
  - Each edit is small and mechanical, and the plan names every line. I judge it executable as one plan, at the edge, like decision 11’s 27 files for 17-14.
- **Minimal fix:** the pilot rules on 17-18’s 32 files beside decision 11 (17-14 is now 29). If the pilot wants relief, move the analyst stage line (`assessment-list.tsx` and its test) to Task 2, which leaves Task 1 with 18 files and no extra commit.

### INFO

- **RD-I1 (17-17, decision 8).** U7 replaces the export-dialog sentence the pilot ruled on 2026-10-16 ("stop A ruling 1", `approved-copy/19-UI-SPEC.md:382`). The guard admits both sentences, and nothing retires the old one. Decision 8 should say that U7 supersedes that ruling, so the pilot rules on it knowingly.
- **RD-I2 (17-19 gate, decision 13).** The fixed-input check also requires `phase2-visual.exceptions.json` to be unchanged since the base. If the operator’s lms exception for the conformance spec’s new digest lands on `csrm` before the gate, that check fails. That case is the planned re-check with the two-segment form. Say so in decision 13.
- **RD-I3 (17-18 Task 1).** The foreground verify runs `exports.integration.test.js`, which boots Strapi. If that file and `tsc` together pass 9 minutes on this host, the executor runs the verify in the background (hard rule :186 puts it in the foreground).
- **RD-I4 (17-19 gate).** The development identity’s own gate is outside the paths that name keycloak, so the Keycloak-path check does not watch it: a change to `apps/backend/src/utils/development-identity-enabled.ts` passes. The Strapi suite’s identity tests cover it, so this is advisory.

```yaml
issues:
  - {plan: "17-18 (with 17-08)", dimension: cross_plan_data_contracts, severity: blocker, required_property: "Every rendered value has a read the plans provide, without an unplanned contract change", description: "Home’s awaited item needs Released for response {date} and Draft saved from the list item (17-18:54,:157,:264; UI-SPEC:576); MyRiskAssessmentSummary (17-08:113,:145) has no draft flag or round-open date; 17-18 changes no specification", fix_hint: "17-08 adds roundOpenedAt and yourResponseDraft to the new closed schema, or 17-18 reads them per item through getMyResponse and the rounds read"}
  - {plan: "17-19", dimension: verification_derivation, severity: warning, required_property: "The gate proves the Keycloak exception’s full scope", description: "The scope check compares only the fixture map and the user’s keys, id, username and email; the dry run passes with the provisioning guard removed, Riley disabled, a temporary password, or a password other than riley", fix_hint: "Textual fixture-file compare with the two edits; Riley equals Jane apart from the named fields, with exact credentials"}
  - {plan: "17-19", dimension: verification_derivation, severity: warning, required_property: "The only fixed-input change is the two UI-D14 renames", description: "The 4-line count accepts the alert assertion replaced by a comment naming with others (dry run)", fix_hint: "HEAD file equals base with the two replacements"}
  - {plan: "17-19", dimension: verification_derivation, severity: warning, required_property: "The release tail passes at both widths", description: "Task 2 verify needs only exit 0 and both titles; the list reporter prints skipped titles", fix_hint: "Also require no skipped, flaky or did-not-run count"}
  - {plan: "17-18 (with 17-08)", dimension: task_completeness, severity: warning, required_property: "A correct implementation passes Task 1’s vitest within its files", description: "listMyRiskAssessments is not grandfathered (contract-response-parity.test.ts:90-178, :765-789), so the boundary modes apply; released-assessment.test.tsx:211 pins listMyReleasedAssessments in the page source", fix_hint: "State contract-only bounds or narrowedPaths; name the :211 change"}
  - {plan: "17-18", dimension: scope_sanity, severity: warning, required_property: "Each plan fits one executor’s context", description: "32 files, Task 1 has 20, estimate 165k; the coupling is real", fix_hint: "Pilot rules beside decision 11; optionally move the analyst stage line to Task 2"}
  - {plan: "17-17", dimension: context_compliance, severity: info, required_property: "The pilot rules knowingly on a superseded ruling", description: "U7 replaces the 2026-10-16 stop A ruling 1 sentence (approved-copy/19-UI-SPEC.md:382)", fix_hint: "Name it in decision 8"}
  - {plan: "17-19", dimension: dependency_correctness, severity: info, required_property: "The gate’s fixed-input check survives the lms exception", description: "An exceptions.json change on csrm before the gate fails the check", fix_hint: "Note it in decision 13 (two-segment re-check)"}
  - {plan: "17-18", dimension: task_completeness, severity: info, required_property: "No foreground command exceeds 9 minutes", description: "Task 1 runs exports.integration in the foreground", fix_hint: "Run it in the background if it is slow on this host"}
  - {plan: "17-19", dimension: verification_derivation, severity: info, required_property: "The development identity’s gate is watched", description: "development-identity-enabled.ts sits outside the keycloak paths", fix_hint: "Advisory"}
```

## 6. What holds

- **Shape:** all five plans keep their scope, waves (14 to 18), `depends_on`, requirements and commit subjects.
- **VALIDATION:** the rows 17-15-01 to 17-19-03 (`17-VALIDATION.md:175-189`) match each plan’s `<automated>` command and behaviour.
- **Hard rules:** they are brief 2.2’s text. The contract-digest bullet now cites `17-03-PLAN.md`’s decision rather than the brief.
- **Names Phase 17.1 cites:** `JourneyContext`, `JOURNEY_SLICE_BUDGETS_MS`, the four slices and the `submitFinalAssessment` comment are unchanged. These are new: `JourneyContext.viewport`, `signInAsPersona` and the two width titles. All are recorded for the 17.1 check.
- **The gate’s shared literals:**
  - its digest-pin and 129 lines match today’s test file;
  - the freeze list matches brief 2.4;
  - the Keycloak pair matches 17-02’s exception;
  - the six direction labels are date-agnostic;
  - the amendment loop matches brief 2.5.
- **Gate safety:**
  - a correct end of phase passes the static part;
  - the base, approval, freeze, catalogue, flag, dependency, budget, pin, fixed-input, CSS and helper mutations all fail;
  - the route check reads `measuredAt` against `T0`.
