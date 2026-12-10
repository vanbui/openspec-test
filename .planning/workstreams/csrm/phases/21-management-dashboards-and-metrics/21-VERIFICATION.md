---
phase: 21-management-dashboards-and-metrics
verified: 2026-12-05T09:09:44Z
verified_head: 44e5e8b70
status: passed
score: 153/153 must-haves verified (4/4 roadmap success criteria; 144/144 plan truths, of which 141 verified and 3 passed by the pilot's recorded overrides (P21-E11) on review fixes MD-01 and MD-02; 5/5 derived contract truths, D5 closed). Not counted: the two backstops (21-17 truths 9 and 10, print and NVDA), which stay human verification items 1 and 2 for the operator's UAT
behavior_unverified: 0
overrides_applied: 3
overrides:
  - must_have: "21-03 truth 4: withStageRecording … takes enteredAt from the act's own instant"
    reason: "Code review MD-01 (e5b5732d7): an act whose instant lags the latest row (one that committed while it ran) is entered at the latest row's entry, so entries never decrease by sequence and no episode is negative; the recorder still reads no clock. Accepted with the matching rewording of approved record 1"
    accepted_by: "the pilot (21-PLAN-CHECK P21-E11)"
    accepted_at: "2026-12-05"
  - must_have: "21-05 truth 2: the draft persist (persistAssessmentDraft) calls the recorder … with the cause assessment-drafted, the assessment's generatedDate as its instant"
    reason: "Code review MD-01 (e5b5732d7): the row is stamped at the persist's commit instant, after the request lock, so a return to draft that committed while the job ran precedes it; generatedDate stays the job's start. Record 1's assessment-drafted row reworded to match, accepted in P21-E11"
    accepted_by: "the pilot (21-PLAN-CHECK P21-E11)"
    accepted_at: "2026-12-05"
  - must_have: "21-07 truth 5: in the Requestor Home's With others section, an item the Security Analyst holds reads '{request number} · With the Security Analyst for {n} days'"
    reason: "Code review MD-02 (64605445e): only the stages the analyst holds from their start (intake, drafting, rework) time the line; in response or acceptance the stage began with others, so the line keeps the submitted age and response or acceptance time is never attributed to the analyst"
    accepted_by: "the pilot (21-PLAN-CHECK P21-E11)"
    accepted_at: "2026-12-05"
re_verification:
  previous_status: gaps_found
  previous_score: 152/153
  previous_verified: 2026-12-05T05:10:18Z (commit 27875d198, HEAD bc7114d6b)
  gaps_closed:
    - "D5 (P21-E9): analyst-insights.spec.ts's journey test records its own stage history and one completed acceptance round through existing e2e helpers, with no helper or seed change, and passes alone in the desktop project. This is the only project that selects it (c8ca37a32)"
  gaps_remaining: []
  regressions: []
  superseded_by_review_fixes:
    - "21-03 truth 4 (enteredAt is the act's own instant): MD-01 clamps a lagging act's entry to the latest row's enteredAt (e5b5732d7)"
    - "21-05 truth 2 (the draft persist's row uses the assessment's generatedDate as its instant): MD-01 uses the persist's commit instant, taken after the request lock (e5b5732d7)"
    - "21-07 truth 5 (an item the Security Analyst holds reads 'With the Security Analyst for {n} days'): MD-02 shows it only in intake, drafting and rework, and otherwise keeps the submitted age (64605445e)"
deferred:
  - truth: "Phase 22's Admin is refused every Phase 21 read and figure (D-25; 21-CONTEXT decision 1)"
    addressed_in: "Phase 22"
    evidence: "Phase 22 (admin role and configurable lists) creates the Admin role. Today the catalogue holds only role.security_analyst, role.security_analyst_agent, role.requestor and role.identity_provisioning. The two new Functions are granted to role.security_analyst only. 21-CONTEXT :315 says 'Phase 22: ... the Admin gets no metrics (decision 1)'"
  - truth: "Follow-up amendment items 3, 4, 6, 7, 10, 11 and 12 (documentation and contract items routed by ruling 17, P21-E1, P21-E5 and P21-E10)"
    addressed_in: "Phase 22's plan check"
    evidence: "docs/contract-gaps/phase-20-followup-amendment.md, 'Placement' (ruling 17); P21-E1 (item 10), P21-E5 (item 11), P21-E10 (item 12)"
  - truth: "Code review MD-04 (rest), LW-06 and LW-08, and UI review findings that need new copy or a ruling (21-REVIEW-DISPOSITION.md)"
    addressed_in: "Phase 22's plan check"
    evidence: "21-REVIEW-DISPOSITION.md: MD-04 rest, LW-06 and LW-08 are 'Deferred to Phase 22's plan check' or 'Proposed as a follow-up amendment item'. None of them is a Phase 21 must-have"
behavior_unverified_items: []
human_verification:
  - test: "Print the Reports index (the leadership view) to A4 PDF and to paper"
    expected: "Severity tints, band icons, band labels and the dashed partial-month mark read on both. Every matrix cell shows its count, icon and band label. Shell, Print, Export and the filter controls are hidden"
    why_human: "Backstop truth 21-17 truth 9 (21-VALIDATION 'Manual-Only Verifications'). Print fidelity on paper cannot be automated. UI-1 (c12055759) added print-color-adjust: exact to the matrix cells and the sparkline marks. Unit tests prove the class is there; only a print proves the tints survive"
  - test: "With NVDA, move through the residual risk matrix (Reports index, risk-exposure, the register's Heat map)"
    expected: "Each cell announces its likelihood and consequence headers, its count and its band. Zero cells are plain text and not tab stops"
    why_human: "Backstop truth 21-17 truth 10. Unit tests prove the native table, headers and accessible names. The speech itself is not automated"
  - test: "Pilot decision on MD-01: accept that a stage row's enteredAt is never before the latest row's (21-03 truth 4) and that the draft persist's row is stamped at its commit instant, not at the assessment's generatedDate (21-05 truth 2). Also confirm the matching two-line rewording of approved record 1 (docs/contract-gaps/phase-21-stage-history.md, rule 5 and the assessment-drafted row)"
    expected: "Accept (add the two suggested overrides) or rule otherwise"
    why_human: "The code deliberately departs from the truths' literal text, and from an approved record's wording, to remove negative episodes when a return to draft commits while the draft job runs. Only the pilot can accept a change to an approved contract record. The disposition says so: 'The pilot should confirm that wording change to an approved record'"
  - test: "Pilot decision on MD-02: accept that Jane's 'With the Security Analyst for {n} days' line appears only while the request is in a stage the analyst holds (intake, drafting, rework), and otherwise keeps 'Submitted {n} days ago' (21-07 truth 5)"
    expected: "Accept (add the suggested override) or rule otherwise"
    why_human: "The truth says that any item the analyst holds reads the new line. The fix narrows this, so that response or acceptance time is never counted as the analyst's time. This changes approved behaviour (21-UI-SPEC §9), so the pilot must decide"
---

# Phase 21: Management dashboards and metrics Verification Report

**Phase goal:** As a risk manager or leader, I want trends, ageing, cycle times and a heat map, so that I can see whether risk and the assessment process are improving.
**Mode:** mvp. The goal fails `user-story.validate`'s form: "Story must include ', I want to [capability],'". The goal says "I want trends …", not "I want to …". The outcome clause is clear, so I verified against it as the operator's brief asks. See "Decisions for the pilot", item 2. It is not blocking. The worker fixes the wording in the record step, and at `44e5e8b70` ROADMAP :1150 still reads "I want trends".
**Verified:** first at 2026-12-05 16:10 AEDT (05:10Z), HEAD `bc7114d6b`. Re-verified at 2026-12-05 20:09 AEDT (09:09Z), HEAD `44e5e8b70` (branch `csrm`, clean tree).
**Re-verification:** Yes, after gap closure (`c8ca37a32`) and the verify:post fixes (`3791114a8..d841b1ffa`, 37 fix commits, dispositioned in `44e5e8b70`).

- **What I read:** Phase 21's ROADMAP entry and its four success criteria; DASH-04 and DASH-05; the 146 must-have truths of the 18 plans; the rulings in 21-PLAN-CHECK (1 to 21, the G-6 placement, P21-E1 to P21-E10); 21-UI-SPEC pilot amendments 1 to 14; the 21-18 SUMMARY's gate and P21-E9 notes; the code and tests named below; and gate run 2's log (`$S/worker21/exec18/21-18-gate-2.log`, grepped).
- **What I ran:** `gsd-tools verify.artifacts` and `verify.key-links` over all 18 plans; `git diff` from `PHASE_21_BASE` (`4d34e541`) to HEAD; a catalogue grant walk in `node`; read-only `grep`.
- **What I did not run:** no Playwright, Strapi suite, vitest, build or server. The gate already ran at code-identical HEAD.

**Status: human_needed** (it was gaps_found).
- **Closed:** gap 1 (P21-E9, derived truth D5), with test-only changes.
- **No regression:** the verify:post fixes did not regress any success criterion or D-26 equality. The final gate at `d841b1ffa` ended `EXIT=0`.
- **New:** two review fixes, MD-01 and MD-02, deliberately changed three plan truths' literal wording. These are not defects, but only the pilot can accept them. They are human items 3 and 4, with overrides suggested.
- **Still owed:** the two backstops, print (item 1) and NVDA (item 2).

## Re-verification (after gap closure and verify:post)

### Gap 1: P21-E9 (derived truth D5): CLOSED

| Check | Evidence | Result |
|---|---|---|
| The test records its own data | `apps/csrm/e2e/analyst-insights.spec.ts:1192`: the first `test.step` calls the new local `recordOwnCycle(browser)` (:1124-1150), which uses separate contexts for Jane and Bob and a run-unique title. In order: `arrangeConfirmedDraft` (raise through `createSubmittedRequest`, pick up, release the questionnaire, answers, draft confirmed), `completeRiskForRelease` on every risk, `markReviewedAndSubmit` (opens acceptance round 1), `decideEveryRisk`, `releaseAndCloseAssessment`. It asserts that the release closes its own request. These are the calls of review-and-acceptance's `arrangeCompleted`, copied, as the gap's `missing` list asked | VERIFIED |
| It asserts its own records (membership, not totals) | The last `test.step` (:1283-1292), through `ownCycleTimesRecord` (:1164-1182), finds exactly one row with its own number link and title in `stage=intake` (its request), `stage=questionnaire` (its request), `stage=acceptance` (its assessment, containing "Acceptance round 1") and `measure=acceptance-rounds` (its assessment, value cell `1`). It reads the pages from the last one, because the rows are listed slowest first, and it throws if the record is on no page | VERIFIED |
| 21-08's expectations unchanged | `git show c8ca37a32` removes three lines only: the import line (widened to `Browser`), `test.setTimeout(420_000)` (now `900_000`), and the test signature (now `{ browser, page }`). No `expect` was removed or changed. The file has not changed since `c8ca37a32` | VERIFIED |
| No helper, seed, app or Strapi change | `git diff 27875d198..HEAD -- apps/csrm/e2e/helpers apps/backend/src/bootstrap` is empty. `seed-management-metrics.ts` is unchanged. `c8ca37a32` touches only the spec. The helpers it imports (`assessment-release`, `navigation`, `requests`, `response-journey`) already existed | VERIFIED |
| Passes alone | Worker return: `pnpm --dir apps/csrm test:e2e e2e/analyst-insights.spec.ts --project=desktop` EXIT 0, 18/0/0/0, the target test in 40.3 s. Mobile `--list` reports 0 tests: `playwright.config.ts:219-242` gives the mobile project a `testMatch` without this spec, and `grep: /@journey/`. So "both projects" means desktop only | VERIFIED |
| Full run after the change | Gate at `d841b1ffa` (`gate-final.log`): `✓ 36 [desktop] › e2e/analyst-insights.spec.ts:1192:5 › a Security Analyst goes from the dashboard …` (40.1s, :53917). `E2E expected=381 unexpected=0 flaky=0 skipped=40 allowed=0 listed=0` (:59878), so the allow-list is empty | VERIFIED |

### Regression check on the verify:post fixes (`3791114a8..d841b1ffa`)

Each fix was test-first. I read each fix diff, and checked that each named test passed in `gate-final.log`.

| Fix | What changed (read in the diff) | Truths and D-26 equalities touched | Gate evidence | Result |
|---|---|---|---|---|
| **MD-01** stage recorder (`e5b5732d7`) | `stage-recorder.ts`: `readLatest` now returns `enteredAt`. A new row is entered at `max(latest.enteredAt, at)`, so `enteredAt` never decreases by sequence. The recorder still reads no clock. `persistAssessmentDraft` passes `persistedAt = new Date()`, taken after `lockAssessmentRequest` inside the transaction, in place of `generatedAt`. Record 1 has two lines reworded | Stage episodes are still the sample their records list (21-06 truth 2), so **D-26 holds**. 21-05 truth 8 (the oracle) holds. **21-03 truth 4 and 21-05 truth 2 now differ from their literal text** (UNCERTAIN, human item 3) | `an act whose instant precedes the latest row's entry … (MD-01)` :52064; `… follows … (MD-01)` :52065; `the draft persist after Jane returned her answers … never before the return (… MD-01)` :51847; `the stage-history oracle holds over every fixture request` :39929 | No regression; pilot decision |
| **MD-02** requestor line (`64605445e`) | `withSecurityAnalystFor` returns null unless `inStage.stage` is in `{intake, drafting, rework}`, and the line then keeps the submitted age | Not a D-26 figure. 21-18 truth "Jane's Home reads 'With the Security Analyst …' for her own request only" holds: SC4 now asserts "since today" on a request of its own run (LW-10). **21-07 truth 5 is narrowed** (UNCERTAIN, human item 4) | web vitest 374 files / 10,540 passed (:25-26); SC4 @journey passed (:55523) | No regression; pilot decision |
| **MD-03** provider filter (`724af6ef5`) | The Strapi parser, the web `aiRunProviderSchema` and `specification.json` accept any stored provider name, 1 to 200 characters, still bound as an exact `where` value. `schema.d.ts` was regenerated | 21-14 truth 2 (runs list by provider; total equals its figure) still holds. **D-26 is now true for providers outside `[a-z0-9._-]`** (an improvement). D3 and the closed schema still hold | `GATE_STATIC_PASSED` and `api:check` (:3-8); Strapi run serves `provider=Azure%20OpenAI` 200 (:44976-44998) | VERIFIED |
| **MD-05** AI health counts and first answers (`bf86b4422`) | `healthCounts` counts months (all, and failed or interrupted) and operation × provider groups (all, completed, failed, interrupted) in SQL, with `COUNT(DISTINCT run.id)` over `runsInScope` and the same window as the lists. `aiHealthFromCounts` serves them. The proposal outcomes still fold the capped read, as their lists do. `firstAnswersPostedIn` now takes the in-scope acceptance rounds before the cap | **D-26:** the test `above the health read's cap, every month and every operation-and-provider figure equals its exact list (MD-05)` injects `healthRunCap: 2` and asserts each month's and each group's figure equals `aiRunRecords(…).figure.count`, and each proposal outcome equals its list. 21-14 truth 1 holds | :1233 (the D-26 test); :11839-11841 (first answers scoped before the cap) | VERIFIED |
| **LW-07** report index (`b10947668`) | `GET /api/v1/reports` lists `ai-assistance` only when `ctx.state.csrmAuthorization.analystInsightRunRead === true` | D2 is stronger: the index no longer offers a report the analyst would be refused. 21-14 truth 4's order holds whenever `ai-assistance` is listed. The analyst journey's `index … toHaveCount(reports.length)` passed | `the report index lists ai-assistance only when the policy's granted state carries the run read (LW-07)` :2683; analyst-insights :1192 passed | VERIFIED |
| **UI-1** print (`c12055759`) | `print:[print-color-adjust:exact]` (and `-webkit-`) on the matrix cells and the sparkline marks. It is a Tailwind utility, so there is no hard-coded colour and `globals.css` is unchanged | SC2's "readable without colour" still holds (count, icon and label in text). Backstop 21-17 truth 9 is still for a human (item 1) | `kpi-tile.test`, `risk-matrix.test` in the web run (:25-26) | VERIFIED (print itself: human) |
| **UI-2** heading order (`0963c46a5`) | `QueueAgeing` takes `emptyHeadingLevel` (default `h3`). The leadership view passes `h5` | The ageing figures are unchanged | `leadership-view.test`, `queue-ageing.test` (:25-26) | VERIFIED |
| **UI-3** card padding (`3a6c19152`) | `p-4 sm:p-5` (and `px-4 sm:px-5` / `py-4 sm:py-5`) on the KPI tile, leadership, report-section and skeleton cards | Layout only. The routes are within their limits (`/app/reports` 267,224, :59896) | `report-views.test`, `leadership-view.test`, `kpi-tile.test` (:25-26) | VERIFIED |
| **U-2** records key (`01d1524f5`) | `recordsRequestInput` writes the route's `key` last, and renames any address `key` to `addressKey`, which the closed schema refuses (stale-link state, no read) | 21-10's records page reads the route's key. D2 is stronger | `report-drill-down.test`, `report-records-presentation.test` (:25-26) | VERIFIED |
| UI Low and Info (`1a0cb70a2`, `5fdf16304`, `e583f2b5a`, `d841b1ffa`) | Wording, legend visibility, a named scroll region, and the empty-state kind | No figure is touched | Web run (:25-26) | VERIFIED |
| LW-01 to LW-05, LW-09, LW-10, MD-04 (part) | Read in the disposition, with spot-checks: LW-04's trim matches SQL `TRIM` (the heat map equals its list); LW-05 reads one `today` per queue read (count, page and hydration agree); MD-04 groups ageing into one read per table; LW-10 makes SC4 stricter (own request, the pick-up asserted with no `.or`) | D-26 for the heat map and ageing is kept or tightened | Strapi run 7,865 / 7,802 pass / 0 fail / 63 skip (:53132-53137); E2E SC1 to SC4 and Maya/Riley passed (:55516-55532) | VERIFIED |

**Constraint scans since `27875d198`:**
- No added `TBD`, `FIXME`, `XXX`, `TODO` or `HACK` in `apps`, `packages` or `scripts`.
- No hex values or Tailwind palette classes added under `apps/csrm/src`.
- No `route.ts` or `/api/` file under `apps/csrm/app`, and no added `fetch(`, `axios` or `XMLHttpRequest` outside tests (D3).
- No `schema.json` change (D4).

**Contract changes the disposition leaves for the pilot** (pending, not gaps):
- MD-01's rewording of approved record 1 (human item 3).
- MD-03's `provider` parameter pattern in `specification.json`. It is a Phase 21 delta key, `api:check` passes, and it widens the parameter without breaking anything.

### Final gate at `d841b1ffa` (`gate-final.log`; HEAD `44e5e8b70` adds only `21-REVIEW-DISPOSITION.md`)

| Check | Result |
|---|---|
| `GATE_STATIC_PASSED`, `api:check`, typecheck, style (0 violations over 1,022 files) | passed (:3-17) |
| Web (vitest) | 374 files, 10,540 passed (:25-26) |
| Strapi, full | 7,865 tests: 7,802 pass, 0 fail, 63 skipped (:53132-53137) |
| Playwright, both projects | `E2E expected=381 unexpected=0 flaky=0 skipped=40 allowed=0 listed=0` (:59878) |
| Route bytes | All within limits (:59879-59896); `/app/reports` 267,224; `/app/risks?display=heat-map` 285,981; `/app/reports/{reportKey}/records` 269,124 |
| `EXIT=0` | :59897 |

## User Flow Coverage (MVP)

| Step of the story | Expected | Evidence in the codebase | Status |
|---|---|---|---|
| A risk manager or leader sees **trends** | Open released risks by residual rating over 12 months, from recorded history | Strapi: `risk-trend-repository.ts`. `riskTrend` folds each complete month with `foldTrend` (`trend-as-at.ts:152`). The current month is the register's live count via `parseRiskRegisterQuery` and `register.count` (`:231-240`). Over a cap or on malformed history, the whole trend is Not available, never partial (`:168,183,209`). Web: the leadership view reads `getReport('risk-trend', { period: 12 })` (`leadership-view.tsx:49,74`) through the typed `report-service.ts` (server client). `management-metrics.spec.ts:109` SC1 passed (final gate :55516) | VERIFIED |
| …sees **ageing** | Queue ageing by stage and working-day band, team and the viewer's own | One latest-row join and one band predicate serve the queue filters and the ageing figures (21-06, 21-07; MD-04 groups them into one read per table, LW-05 reads one `today`). The dashboard's `queueAgeing` comes from the same repository for the policy's numeric viewer id. SC3's ageing cell opens an equal queue with In stage (`management-metrics.spec.ts:235`, passed :55518) | VERIFIED |
| …sees **cycle times** | Median and 90th percentile per stage, linked to the slowest items | `stageTimesRows` links every non-null statistic to `/app/reports/cycle-times/records?stage=…`, "slowest first" (`report-presentation.ts:687-737`). A 90th percentile under ten values reads Not available with no link (`:715-717`). The records' figure equals the sample (21-09). SC3 passed. The P21-E9 journey now finds its own episodes in these records | VERIFIED |
| …sees a **heat map** | Inherent and residual positions for the filtered set, readable without colour | `GET /api/v1/risk_heat_map` (`csrm-risk/routes/risk-heat-map.ts`) runs the register export's closed query through the same `repository.count` and `applyFilters` (`risk-register.ts:669-721`). `RiskMatrix` is a native table with caption, `scope` headers, a count, a band icon and a band label in each cell (`risk-matrix.tsx`). SC2 passed (:55517) | VERIFIED |
| **Outcome:** they can see whether risk and the process are improving | Every figure from recorded history; every figure opens an equal list (D-26) | Stage history is written by one recorder in all thirteen acts (`stage-causes.ts:17-30`; the coverage test `stage-history-acts.integration.test.ts`). Each figure is computed by the same rule as the list it opens (below; MD-05 makes AI health exact above the cap). The leadership view leads the Reports index (`(report-index)/page.tsx`) | VERIFIED |

## Goal Achievement

### Roadmap success criteria (the contract)

| # | Success criterion | Status | Evidence |
|---|---|---|---|
| SC1 | The leadership view shows open released risks by residual rating over 12 months | VERIFIED | `leadershipPeriod = 12` (`leadership-view.tsx:49`). Section caption 'Open released risks by residual rating', drawn by `RiskTrendChart`. **D-26:** a past point's records use the same per-risk fold as the count (`trendPointRecords`, `foldRiskAsAt`, `risk-trend-repository.ts:258-290`; `foldTrend` uses `foldPrepared` the same way, `trend-as-at.ts:141-176`), and `count: rows.length`. LW-03 changes both the fold and the records the same way. The current month is the register count, and its link opens that register list. **Tests:** `trend-as-at.unit`, `risk-trend-repository.integration`, `management-metrics.spec.ts:109` passed in the final gate |
| SC2 | A likelihood-by-consequence heat map shows inherent and residual positions for the filtered set, readable without colour | VERIFIED | **Server:** `riskHeatMap` asserts the register scope, parses the export's closed query, counts through the register repository and folds positions with `foldHeatMap` (`risk-register.ts:669-721`). After LW-04, the fold trims as SQL `TRIM` does. Off-scale and missing positions count alike. **Web:** the register's `Show as: Heat map` (21-13) and the risk-exposure and leadership matrix pair (21-16, 21-17). Each cell has its count, `Icon` and band label in text. Tints are semantic tokens and print exact (UI-1). **Tests:** `heat-map-fold.unit`, `risk-heat-map.integration`, the SC2 e2e test passed. NVDA speech: human item 2 |
| SC3 | Median and 90th-percentile time per stage are shown and link to the slowest items | VERIFIED | `report-presentation.ts:719-737`. The records page `/app/reports/cycle-times/records` (21-10) lists episodes slowest first, and its total equals the figure (21-09 truth 1; `report-records.integration`). Slowest items per stage (`cycle-times-report.tsx`). SC3 e2e passed (:55518) |
| SC4 | Failed AI jobs in the last seven days are visible to analysts | VERIFIED | **Server:** `failedAiRuns` is computed only when the policy's granted state carries `analystInsightRunRead` (`dashboard-summary.ts`; `csrm-authorization.ts`). **Web:** the Review queue row 'Failed in the last 7 days' links to the runs list. The AI assistance report and the `ai-runs` drill-down come from 21-14. Run content is never projected (G-3). **Test:** `management-metrics.spec.ts:299` SC4 @journey passed (:55523) |

### Plan must-haves (18 plans, 146 truths)

**How the truths were checked:**
- **Read in the code:** every SC-bearing truth, every truth a pilot ruling changed (P21-E6, E8, E10), every authorisation truth, and (in the re-verification) every truth a verify:post fix touched.
- **The rest rely on these checks:**
  - `verify.artifacts`: 61/61 pass;
  - `verify.key-links`: 47/48. The one miss, 21-01's design-direction link, is a regex error in the tool ("Invalid regex pattern"). I checked it by hand: `csrm-design-direction.md` gained 10 lines and no deletions, holding all six extensions, and `risk-matrix.tsx` cites X-69;
  - the tests named in each truth, confirmed present;
  - the final gate's full runs.

| Result | Count | Which |
|---|---|---|
| VERIFIED | 141 | Every truth of 21-01 to 21-18 except the two backstops and the three below |
| UNCERTAIN (pilot decision) | 3 | 21-03 truth 4 and 21-05 truth 2 (MD-01); 21-07 truth 5 (MD-02). See human items 3 and 4 |
| Backstop (human) | 2 | 21-17 truth 9 (print) and truth 10 (NVDA) |
| FAILED | 0 | none |

**The three UNCERTAIN truths** are not defects. Each was VERIFIED in the first pass. A review fix then changed the code on purpose, and the plan text was not updated:

| Truth | Literal text | Code now | Why it changed | Suggested override |
|---|---|---|---|---|
| 21-03 truth 4 | "… takes enteredAt from the act's own instant …" | The act's instant, unless it is before the latest row's `enteredAt`. In that case the row is entered at the latest row's entry (`stage-recorder.ts`, MD-01) | A draft job that started before a return to draft, and committed after it, wrote a row dated before the latest row, which made a negative episode | below |
| 21-05 truth 2 | "… the assessment's generatedDate as its instant …" | The persist's commit instant, taken inside the transaction after the request lock (`assessment-workflow.ts` `persistedAt`). `generatedDate` stays the job's start | Same race (MD-01). Record 1's `assessment-drafted` row was reworded to match, and the pilot has not yet confirmed that | below |
| 21-07 truth 5 | "an item the Security Analyst holds reads '… With the Security Analyst for {n} days' …, falling back to 'Submitted {n} days ago' with no history" | It shows only while the stage is intake, drafting or rework. Otherwise it falls back to the submitted age (`requestor-home-presentation.ts`, MD-02) | The analyst can hold a request whose response or acceptance stage began while others held it. The stage time would then overstate the time with the analyst | below |

To accept them, add to this file's frontmatter and re-run verification:

```yaml
overrides:
  - must_have: "withStageRecording … takes enteredAt from the act's own instant"
    reason: "Code review MD-01: an act whose instant lags the latest row (one that committed while it ran) is entered at the latest row's entry, so entries never decrease by sequence and no episode is negative; the recorder still reads no clock"
    accepted_by: "{pilot}"
    accepted_at: "{ISO timestamp}"
  - must_have: "The draft persist (persistAssessmentDraft) calls the recorder … with the cause assessment-drafted, the assessment's generatedDate as its instant"
    reason: "Code review MD-01: the row is stamped at the persist's commit instant, after the request lock, so a return to draft that committed while the job ran precedes it; generatedDate stays the job's start; record 1's assessment-drafted row reworded to match"
    accepted_by: "{pilot}"
    accepted_at: "{ISO timestamp}"
  - must_have: "in the Requestor Home's With others section, an item the Security Analyst holds reads '{request number} · With the Security Analyst for {n} days'"
    reason: "Code review MD-02: only the stages the analyst holds (intake, drafting, rework) time the line; in a response or acceptance stage the analyst holds, the stage began with others, so the line keeps the submitted age"
    accepted_by: "{pilot}"
    accepted_at: "{ISO timestamp}"
```

These truths were checked in the first pass against later rulings, and all of them satisfy those rulings:
- **21-16, decision 16 (Rated Ineffective), reversed by P21-E10.** Fixed. The tile is the alert summary's `byKind['ineffective-control']` and links to `/app/alerts?kind=ineffective-control`, so the figure is that list's own count. Commits: `3a7af73dd` RED, then `f4875ab57`.
- **21-16, decision 5 (the Accepted tile's copy), reversed by P21-E10.** Fixed. The tile reads `Released Risks with an acceptance in force` (amendment 13; `207c40188` RED, then `72b4a5366`).
- **21-11 and 21-17 (the trend's `now` link name), P21-E10.** The name is now `{n} now: {Rating} {Risk|Risks}, released and open` (amendment 12; `2f6cd6703`). Axe passes on the trend in SC1.
- **21-13 truth 7 (route sizes), P21-E6.** `(register)/loading.tsx` is now a light skeleton. `/app/risks` measures 285,981, and so does `?display=heat-map`, both under the 300,000 limit (final gate, the same figures).
- **21-15 truth 6 (the Review queue has 12 rows), P21-E8.** The pinned assertions moved from 11 to 12, and the gate pins were re-hashed. `GATE_STATIC_PASSED`.
- **21-05 truth 10.** `risk-owner-journey.spec.ts` and `e2e/helpers/strapi-api.ts` have no diff since the base. The helpers are unchanged since `27875d198` too.

### Derived contract truths (the brief's checks)

| # | Truth | Status | Evidence |
|---|---|---|---|
| D1 | D-26: each figure on the dashboards and reports equals the list it opens | VERIFIED | Each figure and its list come from the same code: <br>• **Trend:** live point = `register.count` over the register parser. A past point = `rows.length` of the same fold. <br>• **Heat map:** `repository.count` and `applyFilters` of the register. Cells open the register with the position filters. The LW-04 trim matches SQL. <br>• **Stage statistics:** the records are the sample itself (21-06 truth 2). MD-01 changes the sample and the records alike. <br>• **Ageing:** shares one latest-row join and band predicate with the queue (21-07 truth 2). MD-04 and LW-05 keep that. <br>• **AI health:** after MD-05, the months and groups are exact SQL counts over the lists' scope and window. They are proved equal above the cap (gate :1233). <br>• **Reviews due and Accepted:** `register.count` with each `decisionReview` value. <br>• **Rated Ineffective:** the alert list's own count (P21-E10). <br>**Browser:** management-metrics SC1 to SC4 and analyst-insights' equal-total assertions, all passed in the final gate |
| D2 | Every new Phase 21 operation is authorised server-side; Requestor, risk owner and service identity are refused; record-level scope holds | VERIFIED (Admin: deferred to Phase 22) | **Routes:** both new routes use `strategies: ["idambox-keycloak"]` and `global::csrm-authorization`. Records use `requireAnalystInsightScope`; the heat map uses `requireAnalystRiskRegisterScope` with `underlyingRead: listRegister`. <br>**Catalogue:** `function.reports.records_api` and `function.risk_register.heat_map_api` are granted only to `role.security_analyst`. <br>**Strapi tests:** `risk-heat-map.integration` and `report-records.integration` give 403 to the owner, the other Requestor, the risk owner, both agent identities, the inactive analyst and no identity, with no data leak; 401 with no token. <br>**Since the first pass:** the index lists ai-assistance only with the run read (LW-07), and an address `key` can no longer override the route's key (U-2). `21-SECURITY.md`: SECURED, 72/72 threats closed, 0 open. <br>**Browser:** `management-metrics.spec.ts:358` (Maya and Riley refused) passed (:55532) |
| D3 | No frontend API facade or raw fetch in pages | VERIFIED | `git diff 4d34e541 HEAD -- apps/csrm/app` adds no `route.ts` and no `/api/` file. No added or changed non-test web file contains `fetch(`, `axios` or `XMLHttpRequest`, and the same holds since `27875d198`. Reads go through `report-service.ts` and `risk-service.ts` on `lib/api/transport/server-client`, with the generated `schema.d.ts` checked by `api:check` |
| D4 | No content-type change outside the approved G-6 records | VERIFIED | The only `schema.json` change since the base is the new `csrm-stage-transition` (record 1, approved by the pilot on 2026-12-03). There is no `schema.json` change since `27875d198`. Record 1's prose rule 5 and `assessment-drafted` row were reworded (MD-01). This is not a content-type change, and it waits on the pilot's confirmation (human item 3) |
| D5 | P21-E9: the analyst journey test owns its data and passes alone | VERIFIED (closed) | `c8ca37a32`; see "Gap 1" above |

**Score:** 150/153 verified (4 SC + 141 plan truths + 5 derived); 3 plan truths UNCERTAIN, waiting on the pilot's override decision (153/153 once accepted); 2 backstops for a human; 0 behaviour-unverified.

## Required artifacts

All 61 artifacts in the plans' frontmatter exist and pass the substance checks (`verify.artifacts`, first pass). No artifact was removed or emptied in `27875d198..HEAD` (64 files changed, +2,011 / −190; all are fixes, tests and docs). Wiring spot-checks:
- `withStageRecording` is called from seven act modules: the request controller, `request-workflow`, both questionnaire workflows, `assessment-workflow`, `response-rounds` and `acceptance-rounds`.
- `seedManagementMetrics` runs in `index.ts`, gated by `csrmUatFixturesEnabled()`. It is unchanged since `27875d198`.
- `RiskHeatMap` is reached from the register page only (21-13).
- `LeadershipView` is rendered by the Reports index page.

## Key link verification

47 of 48 verified by the tool. The miss is the tool's regex error on 21-01's link, checked by hand (above). Send back's lock order: `returnAcceptanceRound` runs `withAssessmentLock` inside `withRequestLock` (`acceptance-rounds.ts`), and the 409 `ASSESSMENT_CHANGED` tests passed. The P21-E9 test reaches cycle-times records through the page (`page.goto`), not through a raw API call.

## Data-flow trace (Level 4)

| Artifact | Data | Source | Real data | Status |
|---|---|---|---|---|
| Leadership view | four report reads | `getReport` → Strapi report service → repositories (Knex on `csrm_risks`, the stage rows, `csrm_ai_runs`) | yes | FLOWING |
| Risk matrix (register and reports) | `cells`, `offScale` | `/v1/risk_heat_map` and `riskExposure.heatMap` → `heatMapPositions` (keyset by `r.id`) | yes | FLOWING |
| Cycle times page and records | stage samples | `cycle-times-repository.ts` over `csrm_stage_transitions` | yes | FLOWING |
| AI assistance report | months, groups | `healthCounts` (SQL `COUNT(DISTINCT run.id)` over `runsInScope`, MD-05) | yes | FLOWING |
| Home failed AI runs, ageing, reviews due | summary fields | `dashboard-summary.ts` | yes | FLOWING |

## Behavioural evidence

The first pass used gate run 2 at `baa870e4f`. It is superseded by the final gate at `d841b1ffa` (table above): web 10,540; Strapi 7,865 (7,802 pass, 0 fail, 63 skip); Playwright 381/0/0/40; routes within limits; `EXIT=0`.

| Behaviour-dependent check | Result (final gate) |
|---|---|
| A failed act leaves no stage row; send back by Riley; coverage of 13 causes | `stage-history-acts.integration` passed in the full Strapi run (0 fail) |
| The stage-history oracle | "the stage-history oracle holds over every fixture request, and each round episode is its round's" :39929 |
| MD-01 monotonic entries and the draft-persist race | :51847, :52064, :52065 |
| MD-05 AI health equals its lists above the cap | :1233 |

## Probe execution

None declared. `scripts/*/tests/probe-*.sh` is not a Phase 21 form. The phase's static gate (`21-gate-static.sh`) ran inside the final gate: `GATE_STATIC_PASSED` (:3).

## Requirements coverage

| Requirement | Plans | Description | Status | Evidence |
|---|---|---|---|---|
| DASH-04 | 21-08 to 21-17 | Each audience has a metric set that answers its questions, with every figure opening its records | SATISFIED | **Leaders:** the leadership view. **Analysts:** Home's Review queue, Queue ageing and Reviews due, plus the three new reports. **Requestors:** In stage on My requests and Home (narrowed by MD-02, human item 4). D1 |
| DASH-05 | 21-02 to 21-06, 21-11 to 21-13 | Trends, a heat map, cycle times and ageing come from recorded history | SATISFIED | Stage transitions recorded in all 13 acts; the trend from the residual review, closure and reopen history; failed runs from `csrm_ai_runs` |
| UAT-059 (closes) | 21-18 | — | SATISFIED in automation | management-metrics.spec |

No orphaned requirement. REQUIREMENTS.md still shows both as `[ ]` / Pending. The traceability update belongs to phase completion (INFO).

## Anti-patterns found

| File | Pattern | Severity | Impact |
|---|---|---|---|
| (added lines, `apps packages scripts`, base to HEAD) | `TBD`, `FIXME`, `XXX`, `TODO`, `HACK`, placeholders | none found | — |
| (added web lines) | hard-coded colours, hex values, Tailwind palette classes | none found | — |
| `apps/csrm/e2e/analyst-insights.spec.ts` | order-dependent test, relying on data it does not create (P21-E9) | Closed (`c8ca37a32`) | Was a blocker in the first pass |
| `21-VALIDATION.md` | was `status: draft`, `nyquist_compliant: false` | Closed | Now `status: validated`, `nyquist_compliant: true` (`392499e31`) |
| `docs/contract-gaps/phase-21-stage-history.md` | an approved record reworded by a review fix (MD-01) | WARNING | Pilot to confirm (human item 3) |

## Human verification required

### 1. The leadership view on paper
**Test:** Print the Reports index to A4 PDF and to paper.
**Expected:** Tints, band icons, band labels and the dashed partial mark read on both. The shell and controls are hidden.
**Why human:** This is backstop truth 21-17 truth 9. UI-1 added exact print colour to the cells and marks. Only a print proves the result.

### 2. NVDA on the residual matrix
**Test:** Use NVDA to move through the residual matrix (Reports index, risk-exposure, the register's Heat map).
**Expected:** Each cell announces its headers, count and band. Zero cells are plain text and not tab stops.
**Why human:** This is backstop truth 21-17 truth 10.

### 3. Pilot decision: MD-01 (21-03 truth 4, 21-05 truth 2, record 1's wording)
**Test:** Decide whether to accept these three changes:
- a stage row is never entered before the latest row;
- the draft persist's row is stamped at its commit instant, not at `generatedDate`;
- the matching rewording of approved record 1.

**Expected:** Add the first two suggested overrides, or rule otherwise.
**Why human:** These are deliberate departures from approved wording. Only the pilot can accept them.

### 4. Pilot decision: MD-02 (21-07 truth 5)
**Test:** Decide whether to accept that "With the Security Analyst for {n} days" appears only in intake, drafting or rework, and that it otherwise keeps "Submitted {n} days ago".
**Expected:** Add the third suggested override, or rule otherwise.
**Why human:** This narrows approved Home behaviour (21-UI-SPEC §9).

## Deferred items

| Item | Addressed in | Evidence |
|---|---|---|
| Phase 22's Admin refused every Phase 21 read | Phase 22 | The role does not exist yet. No Admin grant exists, and the new Functions are granted to `role.security_analyst` only (21-CONTEXT :315) |
| Follow-up amendment items 3, 4, 6, 7, 10, 11 and 12 | Phase 22's plan check | Ruling 17's Placement; P21-E1, E5 and E10 |
| MD-04 (rest), LW-06, LW-08 and the UI findings needing copy or a ruling | Phase 22's plan check | `21-REVIEW-DISPOSITION.md`. None is a Phase 21 must-have |

## Decisions for the pilot (escalation gate)

1. **P21-E9 closure.** Done in `c8ca37a32`. It is test-only, uses existing helpers, and needed no helper or seed change. No stop was needed.
2. **The goal's wording.** ROADMAP Phase 21's goal still fails the MVP user-story form at `44e5e8b70` (:1150, "I want trends …"). It is not blocking, and the worker fixes it in the record step ("I want to see trends …").
3. **MD-01 and MD-02 supersessions.** Accept or rule on the three suggested overrides (human items 3 and 4). Also confirm MD-03's widened `provider` pattern in `specification.json` (a Phase 21 delta key; `api:check` passes).

## Gaps summary

**No open gap.** The first pass's only gap, P21-E9 (derived truth D5), is closed.
- **What it needed:** the test now records one request's path, through intake, the questionnaire, drafting and acceptance round 1, to its release. It uses only existing helpers.
- **What it asserts:** it finds its own request and assessment in the cycle-times records behind Time in each stage and Rounds, as members, never through a global total.
- **What it left alone:** 21-08's expectations, every helper and the seed.
- **Where it passed:** alone in the desktop project (the only project that selects it), and in the final full gate (`expected=381 unexpected=0 flaky=0`, empty allow-list).

The verify:post fixes regressed nothing. Every D-26 figure they touched still equals its list: MD-05 makes AI health exact above the cap, and MD-01 changes the stage sample and its records alike.

The phase now waits on:
- the two backstops (print and NVDA);
- the pilot's decision on three truths that MD-01 and MD-02 deliberately changed.

---

_Verified: 2026-12-05T05:10:18Z (initial); re-verified 2026-12-05T09:09:44Z_
_Verifier: Claude (gsd-verifier)_
