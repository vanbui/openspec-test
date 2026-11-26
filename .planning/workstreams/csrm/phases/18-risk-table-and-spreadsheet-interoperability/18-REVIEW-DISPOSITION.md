---
phase: 18
review: 18-REVIEW.md
review_commit: 7ca30886
rulings: E-11 and E-12 (18-PLAN-CHECK; commits 444b5dba, cef5b386)
recorded: 2026-11-23
total: 110
open: 0
fixed_in_code: 69
fixed_test_only: 24
fixed_cleanup: 6
documented: 5
left: 5
deferred: 1
not_confirmed: 0
carried_to_phase_20: 2
fixes_outside_the_review: 1
verify_post: SECURITY verified (76/76 closed after group U), VALIDATION validated (nyquist_compliant true; V-01 closed, V-02 escalated), UI-REVIEW 16/24 (U-01 to U-03 and U-06 to U-12 fixed in group U; U-04 and U-05 pending the pilot)
verification: passed, 161/164 (e0e0a175)
---

# Phase 18 code review disposition

The post-execution pass fixed Phase 18's code review (`18-REVIEW.md`, `7ca30886`): 2 Critical, 49 Warnings and 59 Info, from eight lanes. The worker re-checked 28 claims, both Criticals included, and refuted none, so no finding is "not confirmed".

The pilot approved the worker's proposal, its fix groups and R1 to R15 in ruling E-11 (`444b5dba`). Group B then wrote R1 to R5's dated contract amendments (`5099c7eb`). The pilot approved their text, and B part 1's executor decisions, in ruling E-12 (`cef5b386`).

The fixes ran in six review groups, one `gsd-executor` each and one at a time: B (in two parts, either side of the G-6 checkpoint), S, W1, W2, W3 and E. A seventh group, F, then fixed an intermittent e2e failure that is not one of the 110 (below). Each group's return is in the scratchpad (`$S/18-post/group-<ID>-return.md`).

| Group | Range | Commits | Scope |
|---|---|---|---|
| **B part 1** | `444b5dba..09e0cc46` | 33 | R1 to R5's amendments (`5099c7eb`, the range's first commit), then BS-01 (Critical), BS-02's first readers, BS-06, BS-07, BB-01 (E-10), BB-02's 255 half, BB-04, BB-05, BB-06, BB-08 and BI-01, BI-03 to BI-09. B stopped at the G-6 checkpoint with BB-03 not started |
| **G-6** | `09e0cc46..cef5b386` | 1 | The pilot's E-12 approval lines in the two records |
| **B part 2 (B2)** | `cef5b386..297703f4` | 15 | R1 to R5 built (BS-03, BB-02's long-text half, BI-02 with the web parser, TS-01, TS-06); BS-02's downstream readers (E-12 decision 3); BB-03's lock order, last |
| **S** | `297703f4..5d0c09da` | 11 | The Strapi tests: TS-02 to TS-05 and TS-07 to TS-12, each test-only and proven against a deliberate break |
| **W1** | `5d0c09da..365fcc82` | 33 | The web data layer: WD-01 to WD-16, TE-03, and the web halves of R2, R3 and R4 |
| **W2** | `365fcc82..d9016e0d` | 38 | The grid: WG-01 to WG-21 (WG-11 a copy record), WR-13's bar half |
| **W3** | `d9016e0d..b5fa838f` | 33 | Routes, the sheet and surfaces: WR-01 (Critical) to WR-22, TE-01's unit case, TE-04, TE-11 |
| **E** | `b5fa838f..70650f30` | 13 | The end-to-end tests and docs: TE-01's spec lines, TE-02, TE-06 to TE-10, and the e2e halves of WG-05, WR-02 and WR-03. TE-05 deferred (R11) |
| **F** | `70650f30..70d51df4` | 2 | The Export-note e2e flake, outside the 110 |

The ranges hold 179 commits (`git log --oneline 444b5dba..70d51df4 | wc -l`), and each group's count matches its return.

**How each group was checked.** The worker checked each group's evidence before starting the next: its commits, its RED and GREEN failures (or its deliberate-break proof for a test-only fix), its targeted suites, its route bytes where measured, and a clean tree.

**How each group validated.** Validation was targeted. Every Strapi run used the same form: the port probe, `grading:build`, the maintenance-switch guard, both `tsc` builds, then `node --test --test-concurrency=1`. Every selection included:
- `authorization-matrix`, `served-operations` and `contract-catalogue`;
- the computed static guards (R13, below);
- both `iam-write-discipline` files, by name.

| Group | Strapi | Web (`test`, `typecheck`, `lint`) | Playwright | Logs (`$S/18-post/`) |
|---|---|---|---|---|
| B part 1 | 98 files, 2,155 tests: 2,143 pass, 0 fail, 12 skipped, 919 s, `EXIT=0` | not run (no `apps/csrm` change) | not run | `B-selection-1.log`; per finding `B-<id>-red.log`, `B-<id>-green.log` |
| B2 | 124 files, 2,442 tests: 2,430 pass, 0 fail, 12 skipped, 1,151 s, `EXIT=0`; addendum 8/8. BB-03's wide run, 2,159 tests, failed 1: R4's D-21 binding, fixed in `a18c4e61` | 323 files, 9,381 passed; both `EXIT=0` | not run | `B2-selection.log`, `B2-selection-addendum.log`, `B2-bb03-wide.log`, `B2-web.log` |
| S | 89 files, 2,082 tests: 2,070 pass, 0 fail, 12 skipped, 841 s, `EXIT=0`. Breaks A, B, B2 and C each failed as intended | not run (no `apps/csrm` change) | not run | `S-selection.log`, `S-break-{A,B,B2-first,B2,C}.log` |
| W1 | 82 files, 1,910 tests: 1,898 pass, 0 fail, 12 skipped, 656 s, `EXIT=0` (for WD-08's and WD-15's Strapi pins) | 326 files, 9,431 passed; `EXIT=0` | not run (W3 ran TE-03's spec) | `W1-strapi-selection.log`, `W1-web.log`, `W1-perf-1.log` to `-15` |
| W2 | none (no backend change) | 332 files, 9,467 passed; `EXIT=0` | `risk-table.spec.ts` desktop: run 1 38 passed, 1 failed (`:1710`, the flake F later fixed); run 2 39/39. Mobile: no tests match | `W2-web.log`, `W2-e2e-desktop.log`, `W2-e2e-desktop-2.log`, `W2-perf-1.log` to `-19` |
| W3 | none | 333 files, 9,516 passed; `EXIT=0` | desktop 53/53 (`risk-table`, `risk-curation`, `contest-points`); mobile 4/4 (`risk-curation`) | `W3-web.log`, `W3-e2e-desktop.log`, `W3-e2e-mobile.log`, `W3-perf-1.log` to `-13` |
| E | none | 333 files, 9,517 passed; `EXIT=0` | final desktop 117 passed, 0 failed, 0 flaky over 13 specs (27.6 min); final mobile 18/18. TE-02 `--repeat-each=2`: 5 passed and 1 failed before, 8/8 after | `E-final-desktop.log`, `E-final-mobile.log`, `E-web.log`, `E-te02-before.log`, `E-te02-after.log`, `E-break-1.log`, `E-perf-1.log` |
| F | none | 333 files, 9,519 passed; `EXIT=0` | `risk-table.spec.ts` desktop 41/41 three times, 0 flaky | `F-web.log`, `F-e2e-{1,2,3}.log`, `F-red-unit.log`, `F-green-unit.log`, `F-perf-1.log` |

No dev server was started, stopped or killed. After every run, `git status --short` showed only the ledger. `playwright.config.ts`, the pinned specs, the showcase, `journey-guards.ts`, `strapi-api.ts` and the allow-list are unchanged (`git diff --name-only 444b5dba..70d51df4` over them is empty).

**The contract changed only by R1 to R5, all in B2.** `git diff --stat 444b5dba..70d51df4 -- docs/references apps/backend/types/generated apps/csrm/src/lib/api/generated apps/backend/tests/fixtures/phase18-contract-before.json` shows three files, all changed by `40cfb5bb`, `9386fc77`, `e0bdee41` and `f0c1f600`:
- `specification.json`;
- the web's `schema.d.ts`;
- one before-image in `phase18-contract-before.json`.

Beyond those three files:
- `served-operations.json`, the catalogue and the generated Strapi types are unchanged;
- no content type, route, Function, FunctionAPI, grant or refusal reason changed;
- `USER_BEARER_OPERATION_COUNT` is 129, the iam- and lms-owned digests are byte-identical, and lms's transport counts stay 133 and 171;
- nothing under `apps/lms`, `apps/backend/src/iam`, `packages` or `apps/backend/config` changed.

After this record come `verify:post` (SECURITY, VALIDATION and UI-REVIEW), the verifier, and the final full gate on the final commit, through the ruled gate copy, as E-11 orders.

**The pilot's rulings during the pass** (`18-PLAN-CHECK.md`):
- **E-11 (2026-11-22, `444b5dba`):** the proposal approved, with its fix groups; R1 to R5 approved in principle, to be written as dated amendments first and held at one G-6 checkpoint; R6 to R8 as pilot amendment 20 (in the same commit); R9 to R15 as recommended; the two Criticals fixed test-first, each RED reproducing the silent overwrite.
- **E-12 (2026-11-22, `cef5b386`):** R1 to R5's amendments approved as written in `5099c7eb`. B part 1's decisions confirmed:
  1. R1's one in-lock refusal;
  2. R3's web parser widened in B's serving commit;
  3. BS-02's downstream readers moved to `scaleLabel` in B part 2;
  4. BI-06's 64 MiB, BB-05's 10-page cap, BI-01's constant reads and BI-03's `CLEAR_REQUIRED`.

  It also records a known limitation for the verifier (below).

## Counts

| Disposition | Critical | Warning | Info | Total |
|---|---|---|---|---|
| Fixed in code (test-first) | 2 | 39 | 28 | 69 |
| Fixed by tests only | 0 | 10 | 14 | 24 |
| Fixed as a comment or refactor (Info) | 0 | 0 | 6 | 6 |
| Documented, no change | 0 | 0 | 5 | 5 |
| Left, with the reason (E-11) | 0 | 0 | 5 | 5 |
| Deferred to Phase 20's plan check (R11) | 0 | 0 | 1 | 1 |
| Not confirmed | 0 | 0 | 0 | 0 |
| **Open** | **0** | **0** | **0** | **0** |

Every Critical and every Warning is fixed in Phase 18.

**Where the outcome differs from the proposal.** The proposal had 74 code fixes (6 of them cleanup) and 25 test-only fixes. The final dispositions are:
- **WD-14** (proposed test-only) is fixed in code. Its parity registration's RED (`db3d5375`) showed the risk update's parser refusing payloads the contract permits, so `cd109563` names three deliberate narrowings.
- **WR-22** (proposed cleanup) is fixed in code: `aria-current="true"` on a sub-route, with a RED (`1b49c697`) and a GREEN (`88b27cf9`).
- **WR-18** (proposed fix in code) is a comment cleanup (`d9feae88`). The "no link without a target" half was not built (W3 decision 6, flagged below).
- **WG-05** stays fixed in code, but its e2e half (proposed test-only) found a real defect, fixed test-first in `6a4e53d7`.
- **WG-17**, conditional on R14's budget, was built: 604 bytes remained above the floor after every other fix.
- **WR-04** stays fixed in code. The column and its data are W1's (`5ab7011e`), and W3's part is a test (`3fe717ef`).

**R15's correction of 18-13 decision 12's words.** The paste's cap counts every stored risk, withdrawn ones included, not "the served active risks". The code was right. The SUMMARY stands, and this record corrects it.

## The Risks route's bytes through the pass

R14 set a floor of 150 bytes, so the route may not pass 299,850. No group reached it, and no budget moved.

| Point | Commit | Risks route | Above the floor | Source |
|---|---|---|---|---|
| The gate | `6a5b9f1f` | 299,207 | 643 | `18-19-SUMMARY.md` (E-10: 793 left of 300,000) |
| W1's first measurement | before `73a5ac23` | 299,220 | 630 | `W1-perf-1.log` |
| W1's end | `365fcc82` | 298,809 | 1,041 | `W1-perf-15.log` |
| W2's end | `d9016e0d` | 299,304 | 546 | `W2-perf-19.log` |
| W3's end | `b5fa838f` | 299,397 | 453 | `W3-perf-13.log` |
| E's end | `70650f30` (measured before `6a4e53d7`) | 299,424 | 426 | `E-perf-1.log` |
| F's end | `70d51df4` (measured before it) | 299,456 | 394 | `F-perf-1.log` |
| U's end (verify:post) | `25fcc49b` (code at `d33d16a8`) | **299,401** | **449** | `U-perf-8.log` |

The route ends 544 bytes under 300,000, and 249 above the gate.
- **B, B2 and S measured nothing.** B and S changed nothing under `apps/csrm`. B2's parser change runs on the server, and its client importers take types only.
- **W1's first measurement is 13 bytes above the gate,** with no client change between them that the returns name. W1 records ±10 bytes of build noise between runs. Each group measured from its own baseline.
- **What was spent on the first load:**
  - W1: WD-02's column, +32. The save's outcome moved on demand, −442 (`d8609f76`).
  - W2: about +485 for its first-load fixes, in R14's order (the deletions, then WG-05, WG-10, WG-06 and WG-07, then WG-04, WG-03, WG-01 and WG-08). This includes WG-17's +58, built last.
  - W3: WR-02, +51 (an E-10 item); WR-21 and WR-22, +48.
  - E: WG-05's scroll call, +27 (E decision 1, flagged).
  - F: the grid's anchor rule, +32 (outside the 110, flagged).
- **Every other fix** loaded on demand, on the Overview or on the participant page.
- **Other routes.** At F, the Overview is 411,654 of 455,000, `/app/risks` 296,510, and the import route 259,372. Every LIMIT line was `ok` in every run that measured. Run 3 of W3 is the exception: its scratch build refused a RED test's literal, so it measured nothing.

## The rulings, as carried out

- **R1 (BS-03).**
  - **The amendment:** `5099c7eb`, approved by E-12 (`cef5b386`).
  - **The build:** `da75cbbf` T, `40cfb5bb` F. `assertHumanRatingOverride` refuses 403 `CSRM rating overrides require a human Security Analyst.` before any lock or read, on the PATCH and the create.
  - **The in-lock case** (E-12 decision 1) is in `applyRatingRules`, and only `updateRisk` sets it.
  - **The contract:** the two operations' 403s are inline, with R1's description. Record 1's Write Discipline bullet reads as the amendment gives it (B2 deviation 1).
- **R2 (BB-02).**
  - **255 on the two category fields:** B part 1 (`ea2407d1`).
  - **65,535 on the long text and a control's `evidence`:** B2 (`aebc8763`), each a `VALUE_TOO_LONG` cell. No contract change.
  - **The web's 255** in the paste and the cell line: W1 (`0ac49afe`).
  - The single update and the create are unchanged, which is E-12's known limitation.
- **R3 (BI-02).**
  - **The backend:** B2 serves `oldText` and `newText` (`f0c1f600`), with the web's strict parser widened in the same commit (E-12 decision 2).
  - **The Review display:** W1 (`c41c38bc`).
- **R4 (TS-01).**
  - **The backend:** B2 (`e0bdee41`, and `a18c4e61` for the D-21 binding it missed).
  - **The web:** W1 (`365fcc82`) reads X1's `An assessment holds at most 1,000 risks.` for the single create. The AI accept keeps its existing fallback (W1 decision 8, flagged).
- **R5 (TS-06).** B2 (`9386fc77`): the first 5,000 in check order, and the seven descriptions. The import's drift list stays whole.
- **R6 to R8.** Pilot amendment 20, the pilot's own text, in `444b5dba`.
  - **R6:** W1's controls line (`ce1536f1`).
  - **R7:** no code. `matrix-picker.tsx`'s labels are byte-identical to it.
  - **R8:** W2's cell-line sentence (`153593c4`).
  - W1 refreshed the approved copy in `73a5ac23`.
- **R9 (WR-15).** `Show in AI proposals` in the sheet's History, on demand, with no new words (`cb5c5e9b`).
- **R10 (WR-16).** `max-md:hidden` on the loaded `More risk actions` pill, and no AI acts on phones (`de226109`).
- **R11 (TE-05).** Deferred, with no probe written. The note is carried to Phase 20's plan check (below).
- **R12 (TE-09).** A dated paragraph in record 3's Affected Workstreams naming `showcase/02-assessment.spec.ts` :138 to :151 (`864818e7`). The showcase is untouched.
- **R13 (TS-13).** Every Strapi selection computed the static-guard list by grep. It is carried to Phase 20's plan check, with the widening the groups found (below).
- **R14.** On-demand loading came first, the order was held and the floor was never reached (the table above). WG-17 was built with 604 bytes above the floor. Two first-load spends fall outside R14's letter (E decision 1, F), both flagged below.
- **R15.** The twelve reversals:
  - 18-09 decisions 2 and 3: BI-01 (`2804ebae`).
  - 18-12 decision 32: BI-05 (`655cb793`), held by WD-08's fixture (`59d21687`).
  - 18-12 decision 34 and 18-18 decision 5: WR-02 (`edb2016b`).
  - 18-13 decision 3: WD-03 (`a80dfb97`).
  - 18-13 decision 12's words: corrected above.
  - 18-14 decision 11: WD-02 and WR-04 (`5ab7011e`, `3fe717ef`).
  - 18-15 decision 7: WR-05 (`3e1e3994`).
  - 18-15 decision 10: WR-07 and WR-08 (`2a46fc35`).
  - 18-17 decision 25: WR-03 (`5074d56e`).
  - 18-18 decision 1, in part: WG-08 (`a6e6d700`).
  - 18-19 decision 12: BB-01 (`a2043158`).
  - 18-19 decision 13, in part: TS-01 (`e0bdee41`).

  Every other executor decision in 18-12 to 18-19 is confirmed. W2's WG-21 later revised one of them (W2 decision 9, flagged below).

## Carried items

### To Phase 20's plan check

1. **R11, TE-05's e2e refusal probes.** The deferral note, as `group-E-return.md` gives it:

   > **Carried from Phase 18 (R11; 18-REVIEW TE-05, Info).** The browser-stack refusal probes (`expectApiRefusals`, `apps/csrm/e2e/helpers/journey-guards.ts`, frozen through Phase 18) reach none of Phase 18's endpoints. Phase 20's plan extends `expectApiRefusals` with one probe per Phase 18 write, as Maya (a Requestor with no relation) and Riley (a participant), each asserting status and body equal to a fabricated id's:
   > - `POST /v1/risk_assessments/{id}/risk_changes`;
   > - the four `risk_imports/{table}/…` operations (preview, commit, template, error report);
   > - `GET …/risks/export`;
   > - `saved_views`: list, create, and another analyst's view id for update and delete.
   >
   > Strapi's integration suites already prove the role refusals at those routes (`risk-changes.integration.test.ts:215`, `risk-import.integration.test.ts:276`, `saved-views.integration.test.ts:341`, with group S's TS-05 body parity), so this is defence in depth. Unfreezing `journey-guards.ts` is part of that plan's scope.

2. **R13, the computed static-guard list,** with E-10's process rule. The groups computed it as follows:
   - **B part 1:** `grep -l 'readdirSync\|readFileSync' apps/backend/tests/*.test.ts`, keeping each file that reads `apps/backend/src` through a `"src"` path join or `../src`. That gave 75 files, with the two `iam-write-discipline` files added by name (they read `src` through iam's guard script), so 77.
   - **B2 (deviation 3):** that form misses files that join `"src/api"`. A wider pattern found `iam-schema-contract.unit` and `released-read-ownership-scan.unit`, run as an addendum (8/8).
   - **S:** the wider form keeps a `"src"` or `'src'` join, a `"src/` or `` `src/ `` join, or `../src`. From 84 candidates it keeps 78: B2's wide set (`$S/18-post/B2-guards-wide.txt`) plus the new `risk-table-write-scan.unit`, with the two `iam-write-discipline` files by name. The narrower `"src"`-join form alone gives 43.
   - **W1:** a bare `"src/` or `../src` grep also matches test files that only import `../src/…` (79). S's path-join rule is the meaningful one.

   **For Phase 20:** use S's form. The guard list is every test that walks `apps/backend/src`, computed in the plan check, not named by hand. S adds one more lesson: on this harness, race tests park at the lock's transaction, not at a read inside it (S decision 1).

### For the verifier, SECURITY, the UI review and the operator's report

- **E-12's known limitation.** The single update's and the create's text fields keep their pre-Phase 18 checks (R2's "a separate decision"). A category over 255 characters there remains a PostgreSQL 500, as it was before Phase 18.
- **`text-caption` outside Phase 18, for the UI review.** W2 and W3 fixed the two Phase 18 sites (WR-13). Two earlier sites still use the undefined class:
  - `acceptance/decision-form.tsx:301` (17.1);
  - `contest-points/contest-marker.tsx` (17.2).
- **WG-05's bar half has a unit proof only.** The page's `scroll-padding-bottom` while the bar is open is proven by W2's unit test. E's extended `expectActiveElementNotObscured` does not check the bar, and no e2e step covers it.
- **WG-08's bulk popover loading state is implemented but untested** (W2 deviation 4). A suspending mock of that module raised a React error under vitest.
- **The mobile Playwright project's `testMatch`** includes neither `risk-table.spec.ts` nor `contest-points.spec.ts`. Their phone cases run in the desktop project at 375 (W2, W3 and E all ran the config unchanged).
- **For SECURITY:**
  - BS-04's left reason, and T-18-15's stricter wording;
  - BS-05, a transitional known limitation;
  - BI-10, the UTF-16 bound;
  - R-08-37's PostgreSQL-only advisory lock (TE-10, `0172bbea`), which no suite runs on PostgreSQL.
- **For the operator's report:**
  - BI-11, Phase 19's `config/middlewares.ts`;
  - WD-17, the operator's UAT screen-reader check (E-2's VoiceOver pass).
- **For the pilot's notice (S, outside the group).** A missing risk has two pre-Phase 18 404 sentences: the detail GET's `CSRM Risk is not available.` and the PATCH's `CSRM Risk was not found.`. They are not an oracle. Neither was changed, because API sentences change only by ruling.
- **For the verifier (W3).** `RiskTableActionsMenu`'s other sheets (`Set one risk owner`, `Set one executive approver`, `Reassess residual risk for all`) are earlier phases' components with their own focus handling. WR-10 named only `Suggest more risks`, which is fixed.

## Executor decisions pending the pilot's confirmation

B part 1's seven decisions are confirmed by E-12. The rest follow, one line each. **[Flagged]** marks a decision that touches a ruling's letter (E-11, E-12, or the approved proposal and its amendments).

**B2**
- **[Flagged] Deviation 4:** with `withOwnerRequestLock` dropped by BB-03, a person-naming PATCH or create on an assessment with no request now reads the wrapper's API sentence, `CSRM assessment edit transition is invalid.`, not `CSRM Risk ancestor is invalid.`. It is an API sentence changed without a ruling, though no test or contract pins it.
- **[Flagged] Decision 4:** BS-02 also moved the release act's decision read in `assessment-workflow.ts` to `scaleLabel`. That is a fifth reader beyond E-12 decision 3's four, and without it release would 500 on a variant. `field-units.ts`'s AI Accept rule is left, failing closed.
- **[Flagged] Decision 5:** R3's fallback serves a documentId as `oldText` when a stored relation's read holds no name. R3's text says a person is their `displayName`. It is reachable only with a broken relation.
- **[Flagged] Decision 2:** R5's wording, approved "as written", was adapted: `its` becomes `their` for agreement, and a closing comma was added. The `risk_changes` operation's own description, not in R5's list, still says "every invalid cell".
- Decision 1: R1's in-lock check sits in `applyRatingRules`, set only by `updateRisk`.
- Decision 3: `RiskChangesError.staleRiskIds` is never served, so `RISK_IMPORT_DRIFTED` names every drifted risk.
- Decision 6: R3's two spec properties carry no description, like `old` and `new`.
- Decision 7: BB-03's held mode takes no request id. The wrapper re-checks the request under the row lock (`ASSESSMENT_CHANGED`) **on the non-held path only**: when the bulk save or the import commit passes `requestLock: "held"`, the re-check is skipped and the guard rests on the caller's own request lock and the assessment lock (security lane B's correction, `18-SECURITY.md` N7).

**S**
- Decision 1: TS-03's races park the lock's first transaction, found by name on the stack, not a read (the proposal said "the parked-read seam"). The optional PostgreSQL-gated test was not added.
- Decision 2: TS-04 forbids any Strapi write in a Phase 18 risk table module (stricter than per-UID). Its AI scope is `src/csrm/ai/**` and `src/api/csrm-ai-run/**`, and it reads every import form.
- Decision 3: TS-05 compares each refusal within its own operation, or with the analyst detail's 404 where the record's sentence is that one. The service identity joins the 403 probes, except on the PATCH, whose grant it holds.
- Decision 4: TS-10 names each site by its nearest column-0 declaration and a normalised statement fragment.
- Decision 5: TS-08's export snapshot also covers the assessment's rounds.
- Decision 6: TS-09 uses a backend wrapper, because `generateRiskNumber` is synchronous. The number-generator test stays.

**W1**
- **[Flagged] Decision 8:** R4's AI accept keeps its existing fallback, 16-UI-SPEC :834's `Your decision can’t be recorded in this assessment’s current state.`, as its other refusals do. It does not read :798's sentence, which R4 and E-11 cite. If :798 was meant literally, `riskDecisionRefusal` needs one `case 'ASSESSMENT_RISK_LIMIT'`.
- **[Flagged] Deviation 1:** R14 named `risk-table-save.tsx` as WD-05's and WD-06's home. They went to a pure sibling, `risk-table-save-outcome.ts`, which only that on-demand module imports. Same loading, different file.
- Decision 1: WD-02's column is the analyst's only. It is read-only, with no `field`, and placed as the export vocabulary places it.
- Decision 2: WD-06's `{k}` counts every created control, those on created risks included. With both lines, the risks line shows first.
- Decision 3: WD-03 reads ten pages of 100 per value, and stops early at a second exact match.
- Decision 4: WD-04 gives a withdrawn risk's number X2's `{n} isn’t a risk in this assessment.`, which is not strictly true. No approved sentence exists, and the pilot may want an amendment.
- Decision 5: WD-09's assessment-wide run kept for its items gets `adjustments: []`.
- Decision 6: under WD-13, a conflict whose stored value equals the one sent settles as saved, whoever stored it. `Try again` re-reads for every retryable refusal. When every conflict was the person's own, nothing is announced.
- Decision 7: R2's cell editor has no native `maxLength`, so the cell line reads `Use 255 characters or fewer.`.
- Decision 9: WD-16 reads §2.5's straight apostrophe as `’`.

**W2**
- **[Flagged] Decision 9:** WG-21's toast alone speaks, which revises 18-13 decision 15 ("both"), a decision R15 confirmed.
- Deviation 3 (Rule 1): WG-08 changed X1's `Try again` (`ctx.retry`) to ask the current render's save through WG-04's counter, because it could send an earlier change set.
- Decision 1: WG-03's Delete on a cell being saved reads the clear's approved skip line, which calls it read-only.
- Decision 2: WG-06's controls that can't act use `aria-disabled:opacity-50`. Focus returns to the active cell only when the focused control has gone.
- Decision 3: WG-07's footer `{n} unsaved changes` output is kept, silent, and refusals are said by `role="alert"` alone.
- Decision 4: WG-08's `next/dynamic` surfaces still reject to the route's error boundary, with X1's line reused for the save only. The sheet's and the paste preview's skeleton shapes are W2's.
- Decision 5: WG-09 holds confirmed cells for the toast's 5 s.
- Decision 6: WG-14 selects a row or column as two ranges from the active cell.
- Decision 7: WG-16's sentence is also said in the polite region. Its scope is the Risk number when no sheet is offered, the computed columns, Executive approver, and a withdrawn row's cells.
- Decision 8: WG-19 uses the toast's hidden-page pause, not `toast.dismiss()`.
- Decision 10: WG-13 refuses a 51st check silently.

**W3**
- **[Flagged] Decision 6:** WR-18's link is not hidden where `#risks-grid` is absent, though the approved proposal said "no link without a target". Hiding it would grow the Risks route's first load for an Info item outside R14's order.
- Decision 1: WR-01 records a field's edited-from value at its first move under an edit and keeps it until an accepted save.
- Decision 2: WR-08 shows a skeleton until a person or record is named, and never an id. It stays a skeleton if the read fails.
- Decision 3: WR-07's unnamed theirs is set by id until the conflict's re-read names it.
- Decision 4: WR-15 links every AI-made entry, with no check that the run is still listed.
- Decision 5: WR-17's badge replaces the caption's text, and the tile's link name reads the badge's name.
- Decision 7: WR-20's preparing line sits in the statement cell.
- Decision 8: WR-11 asks on Close, Escape or the overlay. `Keep editing` focuses the first field.

**E**
- **[Flagged] Decision 1:** WG-05's GREEN adds a JavaScript call to the first load: `focus({ preventScroll: true })`, then `scrollIntoView({ block: 'nearest', inline: 'nearest' })`, +27 bytes. R14 ruled WG-05 "by CSS", but no CSS controls Chromium's focus scrolling of a partly visible cell. It is accessibility, second in R14's order.
- Decision 2: TE-06 reads in place on Standard's Active list (`view=builtin:standard` or none, `?risk=` allowed), and otherwise opens `?view=builtin:standard`.
- Decision 3: TE-02's cleanup sends the dev identity header itself, leaving the frozen `strapi-api.ts` unwidened.
- Decision 4: WR-03's e2e case lives in the views describe, whose fixture has withdrawn risks.
- Decision 5: the phones no-paste check has no practical break. W3's unit case carries the gate.

**F**
- **[Flagged] The fix's place and bytes:** the fix sits at the `DataGrid` boundary, not in `risk-table.tsx`'s initial state, so one rule covers every trigger. It spends +32 bytes of the Risks route's first load on a state defect outside the review's 110, and outside R14's list.
- The empty selection is re-anchored to the tab stop too.

## The fix outside the review (group F)

F is an addition to the review's 110. It has no review ID, and its commits name "the Export-note e2e flake":
- **RED:** `b95f5184`;
- **GREEN:** `70d51df4`, in `apps/csrm/src/components/csrm/data-grid.tsx` (+13/−2).

`risk-table.spec.ts`'s "with an unsaved change, the Export dialog says the file holds saved risks only" failed 3 times in the pass:
- W2's run 1 (`:1710`);
- E-green-1 (`:1808`);
- E-green-2 (`:1811`).

Each time, ArrowRight never moved off row 2's Risk number.

**The root cause.** Strapi serves every risk, withdrawn ones included, sorted by risk number (`risk-workflow.ts:154`). The table's starting selection anchors on the first served row (`risk-table.tsx:501`), not the first shown row. When that row is withdrawn, the grid doesn't render it:
- TanStack's `getFocusedCell()` returns `undefined`, so Tab lands on the first shown cell;
- `stepCoordinate` returns `null` for the stale anchor, so every arrow key does nothing for as long as the page stays open.

The fixture's random risk numbers put a withdrawn risk first about 2 times in 5, which is why the failure was intermittent. The same stale anchor follows a Show change, a search or filter that drops the active row, or a hidden active column.

**The fix.** The anchor counts as the active cell only while its row is in the row model and its column is visible. Otherwise, a layout effect re-anchors the selection on the tab stop.

**The proof:**
- the unit RED failed 2 of 2;
- a local diagnostic e2e failed 3 of 3 on the old code and passed 13 of 13 with the fix;
- the full spec passed 41/41 three times;
- the web suite passed 9,519.

## verify:post and the verifier (2026-11-23)

**The security audit** (`18-SECURITY.md`, `95fedb75`, narrative `26e45dfa`). Three read-only lanes of the GSD security auditor at ASVS level 1, `block_on: high`, audited 76 entries: 74 mitigated, 2 accepted. One threat was open below `block_on` at the audit:
- **T-18-81 with S-01:** the fix pass had changed two of lms's frozen visual inputs, `apps/csrm/app/globals.css` (`cfee31ab`, W2) and `apps/csrm/e2e/helpers/focus.ts` (`feda414b`, E), against the no-lms-fixed-input rule. The ruled static gate copy failed `lms-fixed-inputs` and `e2e-helpers`.
- **The worker's disposition:** restore both files to their base content and move the behaviour into Phase 18's own files. Group U did this (`6f3bc66d`, `3988ab18`, `377deeb1`, `cbde2676`, `25fcc49b`). Both files match `6a5b9f1f`, and both static dry runs read `GATE_STATIC_PASSED`.
- **S-02** (the paste resolve's up to 2,000 reads per call since WD-03) is AR-18-05, pending the pilot's confirmation of W1 decision 3.

**The UI review** (`18-UI-REVIEW.md`, `95fedb75`) scored 16/24: 1 BLOCKER and 11 WARNINGs. Group U (`95fedb75..25fcc49b`, 25 commits; return `$S/18-post/group-U-return.md`) dealt with them as follows:

| Id | Outcome |
|---|---|
| U-01 (BLOCKER) | fixed: `tabular-nums` at four sites (`d6d166fa` T, `e3c9be50` F) |
| U-02 | fixed: `gap-2` (`fdca2e28` T, `f3fd6973` F) |
| U-03 | fixed: the density toggle after `Columns` (`9624f1ad` T, `d33d16a8` F) |
| U-04 | **not built, pending the pilot.** Group U recommends an amendment recording 18-14 decision 15 (counts at the end edge only) |
| U-05 | **not built, pending the pilot.** Group U recommends an amendment approving `Column options for {header}` |
| U-06 | fixed: no vertical rule on the sticky column (`a1f44903` T, `0563b816` F) |
| U-07 | fixed: the markers in secondary text (`0eb773cb` T, `071043f1` F) |
| U-08 | fixed: `text-heading-sm` (`840ec3da` T, `b1fcd2e4` F) |
| U-09 | fixed: `gap-4` (`7d45bdc4` T, `8c2221a2` F) |
| U-10 | fixed: six `gap-1.5` sites on the scale (`559ca912` T, `365ee17a` F) |
| U-11 | fixed: the participant skeleton matches the grid (`6b55a8de` T, `48d1b378` F) |
| U-12 | fixed: no fade on the pending state (`16708427` T, `9dadf4b5` F) |

Group U's validation ran at `d33d16a8`:
- web 9,526 passed;
- `risk-table.spec.ts` 41 passed;
- the `focus.ts` users 20 passed on desktop and 3 on mobile;
- the 1,000-risk lag check (`RISK_TABLE_LAG_1000=1`) 43 passed, at p75 96 ms and max 168 ms against 200 ms and 500 ms.

Group U's decisions 1 and 3 to 8 are pending the pilot. Its slip, one read-only `git stash list`, is recorded in its return.

**The validation audit** (`18-VALIDATION.md`, `41a45c41`): `status: validated`, `nyquist_compliant: true`.
- **V-01 closed:** BI-04's neutraliser-mark half (`77e93f57`).
- **V-02 escalated after three attempts:** WG-08's bulk-popover loading state has no test, because vitest cannot mock the module so that the state shows. It is not a product defect.
- **The runs:** Strapi 2,084 tests (0 failed), web 9,526.

**The verifier** (`18-VERIFICATION.md`, `e0e0a175`): `passed`, 161/164, with no gaps. The three uncounted truths are two browser checks, plus 18-19 truth 7, which the final full gate proves.

## Every finding

Commit kinds: T, a test commit (RED, or test-only); F, a fix (GREEN); R, a refactor; D, docs or a comment. Every row's final disposition is checked against the group's return and `git log`.

| ID | Severity | Disposition | Group | Commits | Note |
|---|---|---|---|---|---|
| BS-01 | Critical | fixed in code | B | 28c8e14c T, d6dd6f03 F | E-11: a stage key the rule judges not sent is stored trimmed (`overlayStageWrite`), in `applyRatingRules` and the bulk pre-check. The RED reproduces the silent approver clear on the PATCH and the bulk save |
| BS-02 | Warning | fixed in code | B, B2 | 264d5d15 T, c3c8cbc6 F; 53c07af4 T, 34977a6e F | `scaleLabel` for readiness, `needsExecutiveApprover`, the bulk pre-check, the approver need and peer approval. Then the submit act, the decisions, their projection and release (E-12 decision 3; B2 decision 4). Part 1's RED found a second silent approver clear |
| BS-03 | Warning | fixed in code | B, B2 | 5099c7eb D; da75cbbf T, 40cfb5bb F | R1: 403 for a non-human caller's override or reason; one in-lock case (E-12 decision 1) |
| BS-04 | Info | left | — | — | Record 1 rule 5 permits it, and changing it is a contract change no one needs (E-11). T-18-15's wording goes to SECURITY |
| BS-05 | Info | documented | — | — | Transitional: only reviews taken before deployment compare v1. A known limitation for SECURITY |
| BS-06 | Info | cleanup | B | 4b1c0de6 R | The asserts call `namesActiveRiskRelation` |
| BS-07 | Info | cleanup | B | cd8125e4 R | Field set 2 frozen as a literal; the header names `DECISION_SCOPE_V2` |
| BB-01 | Warning | fixed in code | B | 267111ac T, a2043158 F | E-10, R15: the owner's `pg_advisory_xact_lock`, on PostgreSQL only, with the queue unchanged; no SQL names `idambox_users`. R-08-37 records it (TE-10) |
| BB-02 | Warning | fixed in code | B, B2, W1 | 0a99c5ee T, ea2407d1 F; 5099c7eb D; 83202190 T, aebc8763 F; 7f5eb7ea T, 0ac49afe F | R2: 255 and 65,535 as `VALUE_TOO_LONG` cells; the web's 255. The single PATCH and create are unchanged (E-12's known limitation) |
| BB-03 | Warning | fixed in code | B2 | 9ed63e50 T, 297703f4 F | The request lock before the assessment queue, in `withMutableAssessmentMutation`; `requestLock: "held"` for five callers. It ran last, with the wide selection |
| BB-04 | Info | fixed in code | B | c75226b0 T, 993956ee F | Both handlers re-read `humanAnalyst` and pass `isHumanSecurityAnalyst`, with the policy's existing sentence |
| BB-05 | Info | fixed in code | B | b97bb540 T, c38c5309 F | The author scan filtered by control and capped at 10 pages (E-12 decision 4); no `controlId` served |
| BB-06 | Info | fixed in code | B | 3a5a339f T, 1a7e42de F | A null status creates the implementation as `Planned` |
| BB-07 | Info | left | — | — | 1,000 shared views is far beyond the pilot's 50 per owner; a `truncated` flag is Phase 22's if it is ever reached |
| BB-08 | Info | cleanup | B | bbbd60be R | The wrapper's one message for an assessment with no request; it survives BB-03 |
| BI-01 | Warning | fixed in code | B | 9024a39d T, 2804ebae F | R15 (18-09 decisions 2 and 3): equality, never `$eqi`; constant equality reads of csrm's tables (E-12 decision 4) |
| BI-02 | Warning | fixed in code | B, B2, W1 | 5099c7eb D; 32cfce97 T, f0c1f600 F; eccbd6ba T, c41c38bc F | R3: `oldText` and `newText`, with the parser in the serving commit (E-12 decision 2); Review reads them. B2 decision 5 is flagged |
| BI-03 | Warning | fixed in code | B | c9458258 T, 28ec4476 F | `#CLEAR` in Risk statement is `CLEAR_REQUIRED` at Review (E-12 decision 4) |
| BI-04 | Warning | fixed in code | B | ab8bdb2a T, 65cf9833 F | An unchanged scale cell is not sent |
| BI-05 | Warning | fixed in code | B | 46aa7054 T, 655cb793 F | R15 (18-12 decision 32): the export's `notOnScale` reads off-scale values only |
| BI-06 | Info | fixed in code | B | c362bbd3 T, 09e0cc46 F | UTF-8 bytes: 8 MiB per record, and 64 MiB across both stores (E-12 decision 4) |
| BI-07 | Info | cleanup | B | eb5e2b08 R | One exported reader and record lookup |
| BI-08 | Info | fixed in code | B | da033ed1 T, e4fd7540 F | The preview record keeps the reader's format |
| BI-09 | Info | fixed in code | B | c8acfb2c T, 998f1bbc F | The spec's 404 before the upload is read |
| BI-10 | Info | left | — | — | Web and Strapi agree on UTF-16 units; for SECURITY |
| BI-11 | Info | left | — | — | Phase 19's `config/middlewares.ts`, unchanged by Phase 18; for the operator's report |
| TS-01 | Warning | fixed in code | B, B2, W1 | 5099c7eb D; 3bd1f54f T, e0bdee41 F, a18c4e61 T; 776e7996 T, 365fcc82 F | R4, R15: `assertAssessmentRiskRoom` counts every stored risk under the lock, giving 409 `ASSESSMENT_RISK_LIMIT`. X1's line for the single create; the AI accept keeps :834 (W1 decision 8, flagged) |
| TS-02 | Warning | fixed by tests only | S | 5e49cf75 T | A mis-granted agent is refused the nine literals in their own sentences |
| TS-03 | Warning | fixed by tests only | B, S | 267111ac T; 9bcb2640 T | The unit half is BB-01's stub-dialect test. Five SQLite races, parked at the lock's transaction (S decision 1) |
| TS-04 | Warning | fixed by tests only | S | d4d0bd10 T | `risk-table-write-scan.unit`: the bulk core is the only Phase 18 writer, and no AI module reaches it |
| TS-05 | Warning | fixed by tests only | S | fece4802 T | Deep-equal refusal bodies at the save, import, export, saved views and the PATCH with bases |
| TS-06 | Warning | fixed in code | B, B2 | 5099c7eb D; dbc83737 T, 9386fc77 F | R5: the first 5,000 cells or conflicts, in check order (B2 decisions 2 and 3) |
| TS-07 | Info | fixed by tests only | S | ef913af3 T, 5d0c09da T | The pin reads the cited body. Its first form passed its break, so it was tightened (S deviation 1) |
| TS-08 | Info | fixed by tests only | S | f9fea112 T | Error reports and exports during a round write nothing |
| TS-09 | Info | fixed by tests only | S | df4fa1bf T | The rollback undoes writes made inside the transaction |
| TS-10 | Info | fixed by tests only | S | ab9dff86 T | Exemptions named by function and statement |
| TS-11 | Info | fixed by tests only | S | 2a9d2fa9 T | Another analyst's report token is refused, unit and mounted |
| TS-12 | Info | fixed by tests only | S | cb608e69 T | Grants read off `catalogue.roles` |
| TS-13 | Info | documented | — | — | R13: carried to Phase 20's plan check, with the widening (above) |
| WD-01 | Warning | fixed in code | W1 | 354f2fe5 T, 9bf9b5bd F | One shared bases schema at 65,535 and 64 keys, each a sent field (`risk-field-bases.ts`) |
| WD-02 | Warning | fixed in code | W1 | b547fe25 T, 5ab7011e F | E-10, R15 (18-14 decision 11): approvers in the people lookups; the analyst's read-only `Executive approver` column (+32 bytes) |
| WD-03 | Warning | fixed in code | W1 | d4f30a79 T, a80dfb97 F | R15 (18-13 decision 3): exact matches across pages, bounded at ten pages of 100 |
| WD-04 | Warning | fixed in code | W1 | 3c01f0c5 T, d3abe8a0 F | A risk number resolves against every active served risk |
| WD-05 | Warning | fixed in code | W1 | d8609f76 R, 2b492738 T, bca8b575 F | R14: the save's outcome moved on demand (−442 bytes). Created rows are re-keyed and sent cells rebased |
| WD-06 | Warning | fixed in code | W1 | d556dddb T, ce1536f1 F | R6: amendment 20's controls line |
| WD-07 | Warning | fixed in code | W1 | cd7d33fb T, 73a5ac23 F | E-10: amendment 19's singular. The e2e line (TE-03) and the approved copy are in the GREEN |
| WD-08 | Warning | fixed by tests only | W1 | 59d21687 T | A `projections` section in the shared parity fixture, run by both apps. Breaks of WD-02's line and of BI-05's old rule each fail it |
| WD-09 | Info | fixed in code | W1 | 427abb16 T, c9b5ac91 F | An assessment-wide run counts its kept items, with `adjustments: []` |
| WD-10 | Info | fixed in code | W1 | badd2b9e T, 3fbaa055 F | The address drops `oneOf` values outside 1 to 200 characters |
| WD-11 | Info | fixed in code | W1 | d556dddb T, ce1536f1 F | A new row's controls count as its one change, with WD-06 |
| WD-12 | Info | fixed by tests only | W1 | d0c13dd2 T | The approver exclusion, commented and tested |
| WD-13 | Info | fixed in code | W1 | 10cde101 T, 6c95b5ec F | `Try again` reads the page again; a person's own saved value is no conflict. X1's line is unchanged |
| WD-14 | Info | fixed in code | W1 | db3d5375 T, cd109563 F | Proposed test-only. The registration's RED found the parser refusing contract payloads; three narrowings named |
| WD-15 | Info | fixed by tests only | W1 | 1acbe44a T | A Strapi pin: these kinds always serve the first changed risk's number |
| WD-16 | Info | fixed by tests only | W1 | 52c06446 T | §2.5's keymap cells admitted for the dialog alone; Phase 19's matcher left unanchored |
| WD-17 | Info | left | — | — | An unconfirmed assistive-technology interaction; for the operator's UAT screen-reader check |
| WG-01 | Warning | fixed in code | W2 | 9f2a271b T, 35fa3c1a F | A settled filter turns itself off; Discard clears the alert and the filter |
| WG-02 | Warning | fixed in code | W2 | 483c4d1d T, 08dceede F | The session follows the served mode |
| WG-03 | Warning | fixed in code | W2 | 2b92687c T, 13d43aaf F | No edit of a sent cell while the save is in flight |
| WG-04 | Warning | fixed in code | W2 | 8be9520c T, 88191732 F | `Ctrl+S` in an editor commits, then saves |
| WG-05 | Warning | fixed in code | W2, E | 60ea2d9d T, cfee31ab F; feda414b T, 4112e187 T, 6a4e53d7 F | R14 "by CSS": scroll padding for the header row, the measured Risk number column and the bar. E's e2e half found the focus scroll defect, fixed in JS (+27; E decision 1, flagged). The bar half has a unit proof only |
| WG-06 | Warning | fixed in code | W2 | aee590d2 T, 6afeacd3 F | `aria-disabled`, and focus back to the active cell |
| WG-07 | Warning | fixed in code | W2 | d4b72086 T, 222ec1cb F | Fresh announcements; the footer's outputs are not live; a refusal is said once |
| WG-08 | Warning | fixed in code | W2 | 03fae931 T, a6e6d700 F | R15 (18-18 decision 1, in part): the save's catch with X1's line, skeletons, and rejection paths |
| WG-09 | Warning | fixed in code | W2 | 3583b166 T, 19aaf169 F | An in-flight hold for `Confirm AI values` |
| WG-10 | Warning | fixed in code | W2 | 449e72e6 T, c089ac12 F | `aria-readonly` per cell in an editable grid |
| WG-11 | Info | documented | — | — | R7: amendment 20 (`444b5dba`); the labels are byte-identical |
| WG-12 | Info | fixed in code | W2 | 483c4d1d T, 08dceede F | The chooser compares without `status`, with WG-02 |
| WG-13 | Info | fixed in code | W2 | 2afd838f T, 47e980da F | The kept filter is re-sent; at most 50 checks |
| WG-14 | Info | fixed in code | W2 | 289edcbe T, c2518b5f F | The row or column anchored on the active cell |
| WG-15 | Info | fixed in code | W2 | 40f62a8b T, 1b963a1d F | `Tab` in the pickers moves without a commit |
| WG-16 | Info | fixed in code | W2 | 899fecb2 T, 153593c4 F | R8: `You can’t edit {column header} in the table.` |
| WG-17 | Info | fixed in code | W2 | 21b1c27e T, d9016e0d F | R14: built, with 604 bytes above the floor (+58) |
| WG-18 | Info | cleanup | W2 | fe047a94 R | Dead code and the impure updater |
| WG-19 | Info | fixed by tests only | W2 | b03451d2 T | The setup pauses every success toast after a test |
| WG-20 | Info | fixed in code | W2 | b6c0b6e8 T, c9801037 F | The popover returns focus on every close |
| WG-21 | Info | fixed in code | W2 | 8bf98e38 T, 0f029030 F | A persistent danger toast, said once (W2 decision 9, flagged) |
| WR-01 | Critical | fixed in code | W3 | 524787c9 T, e7f181c2 F | E-11: each field keeps its base from the value edited. The RED reproduces the overwrite of Cara's newer value, approver and the typed reason |
| WR-02 | Warning | fixed in code | W3, E | cf2d884b T, edb2016b F; 735ffbd0 T, d05ac20a T | E-10, R15 (18-12 decision 34, 18-18 decision 5): every Standard keeps `Decision` during a round (+51 bytes) |
| WR-03 | Warning | fixed in code | W3, E | 57e079d1 T, 5074d56e F; 735ffbd0 T | E-10, R15 (18-17 decision 25): a client forwarder keeps the fragment. E's case is the only proof of the streaming path |
| WR-04 | Warning | fixed in code | W1, W3 | b547fe25 T, 5ab7011e F; 3fe717ef T | E-10: the column is W1's (with WD-02); W3 tests both views |
| WR-05 | Warning | fixed in code | W3 | 31dce7df T, 3e1e3994 F | R15 (18-15 decision 7): Previous, Next and Alt+Arrow ask first |
| WR-06 | Warning | fixed in code | W3 | 31dce7df T, 3e1e3994 F | The markers ask too, the card's roll-up included |
| WR-07 | Warning | fixed in code | W3 | 97553d21 T, 2a46fc35 F | R15 (18-15 decision 10): `Take theirs` takes theirs |
| WR-08 | Warning | fixed in code | W3 | 97553d21 T, 2a46fc35 F | A re-read on a conflict; a line never shows an id, in the sheet and the Register |
| WR-09 | Warning | fixed in code | W3 | a4801bec T, c8cc4173 F | `router.refresh()` after a commit |
| WR-10 | Warning | fixed in code | W3 | ccca0e06 T, de226109 F | Focus returns to the recorded opener |
| WR-11 | Warning | fixed in code | W3 | dbb9d995 T, ceb8f129 F | The phone Add risk sheet asks with `newRiskLeaveCopy` |
| WR-12 | Warning | fixed by tests only | W3 | c31e2c66 T | The import route and the layout gate before any read |
| WR-13 | Info | fixed in code | W2, W3 | 500fbeb2 T, 0e0d01f7 F; 10a58515 T, 7ed942f5 F | `text-xs` at the two Phase 18 sites. The 17.1 and 17.2 sites go to the UI review |
| WR-14 | Info | fixed in code | W3 | 31dce7df T, 3e1e3994 F | `aria-modal` dropped |
| WR-15 | Info | fixed in code | W3 | 492b4c8a T, cb5c5e9b F | R9: `Show in AI proposals` |
| WR-16 | Info | fixed in code | W3 | ccca0e06 T, de226109 F | R10: `max-md:hidden`; no AI acts on phones |
| WR-17 | Info | fixed in code | W3 | 5d9aad0e T, 720dc95c F | The §3.6 badge labels the tile from 768px |
| WR-18 | Info | cleanup | W3 | d9feae88 D | The comment only; the link is not hidden (W3 decision 6, flagged) |
| WR-19 | Info | fixed in code | W3 | 57f7e261 T, 4e624bb1 F | X4's retryable line on a failed Undo |
| WR-20 | Info | fixed in code | W3 | d08c85d4 T, 2ae4e912 F | The preparing line in the participant grid |
| WR-21 | Info | fixed in code | W3 | 1b49c697 T, 88b27cf9 F | `pointercancel` and `lostpointercapture` end the drag |
| WR-22 | Info | fixed in code | W3 | 1b49c697 T, 88b27cf9 F | Proposed cleanup: `aria-current="true"` on a sub-route, and the comment |
| TE-01 | Warning | fixed by tests only | W3, E | aaa413f0 T; d143faf1 T, d05ac20a T, 70650f30 D | The unit case fails without the width gate; the spec states its premise and finds the preview by its real name |
| TE-02 | Warning | fixed by tests only | E | c9dff6f6 T | A per-run view name and an `afterAll` delete. It failed before at `--repeat-each=2`, and passed after |
| TE-03 | Warning | fixed by tests only | W1 | cd7d33fb T, 73a5ac23 F | E-10: the singular assertion, in WD-07's GREEN. It passed in W3's, E's and F's runs |
| TE-04 | Warning | fixed by tests only | W3 | b5fa838f T | Three real covers; the W-4 map and comments updated |
| TE-05 | Info | deferred | — | — | R11: to Phase 20's plan check (the note above) |
| TE-06 | Info | fixed by tests only | E | 786b7668 T | Reads in place only on Standard's Active list |
| TE-07 | Info | fixed by tests only | E | ace7f507 T | The fixture's count check |
| TE-08 | Info | fixed by tests only | E | 6b21beb9 T | Base-26 column letters |
| TE-09 | Info | documented | E | 864818e7 D | R12: the showcase's :138 to :151 in record 3 |
| TE-10 | Info | documented | E | 0172bbea D | R-08-37 names the PostgreSQL-only owner lock |
| TE-11 | Info | fixed by tests only | W3 | b5fa838f T | Retitled, and asserts `tableChanged` |
