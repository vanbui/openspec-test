---
phase: 21-management-dashboards-and-metrics
plan: 02
subsystem: backend-pure-rules
status: complete
tags: [stage-history, stage-derivation, stage-causes, working-days, ageing, statistics, percentile, trend, as-at, heat-map, risk-matrix, ai-runs, ai-health, tdd]
requires:
  - "apps/backend/src/api/csrm-assessment/services/assessment-participation.ts (deriveAssessmentStage; Phase 17, widened by 17.1)"
  - "apps/backend/src/csrm/risk-scale.ts (LIKELIHOODS, CONSEQUENCES, deriveRating, scaleLabel over readScaleValue; Phase 18)"
  - "apps/backend/src/csrm/risk-history-changes.ts (parseRiskHistoryChanges; Phase 20's residual-reviewed, risk-closed, risk-reopened)"
  - "apps/backend/src/api/csrm-ai-run/services/ai-run-record.ts (AI_RUN_STATUSES, type only; Phase 12)"
  - "apps/backend/src/csrm/insights/report-math.ts, utc-date.ts, insight-constants.ts (Phase 7)"
  - "apps/backend/src/csrm/active-risk.ts (isActiveRisk; Phase 16)"
provides:
  - "stage-derivation.ts: REQUEST_STAGES, OPEN_REQUEST_STAGES, RequestStage, OpenRequestStage, StageFacts, deriveRequestStage, isRequestStage"
  - "stage-causes.ts: STAGE_CAUSES (thirteen), StageCause, StageCauseAct, STAGE_CAUSE_ACTS, isStageCause"
  - "working-days.ts: workingDaysBetween, workingDayCutoff, ageBandCutoffs, ageBandOf, calendarDaysSince, AgeBand, AgeBandCutoffs"
  - "stage-statistics.ts: elapsedDaysSample, sampleMedian, nearestRank, stageStatistics, pairEpisodes, StageEpisode, StageHistoryRow"
  - "trend-as-at.ts: TrendCandidate, TrendHistoryRow, TREND_HISTORY_KINDS, foldRiskAsAt, foldTrend"
  - "heat-map-fold.ts: HEAT_MAP_SIDES, HeatMapSide, NOT_ON_SCALE, scalePosition, foldHeatMap, HeatMapRow"
  - "ai-run-groups.ts: AI_FAILED_STATUSES, RUN_PROPOSAL_OUTCOMES, failedWindowStart, inFailedWindow, groupRunsByJob, groupKeyOf, recoveryOf, laterCompletedForTarget, runOutcomeOf, foldAiHealth, editShareOf"
  - "insight-constants.ts: AGEING_BAND_BOUNDS, AGEING_BANDS, WORKING_WEEKDAYS, STAGE_PERCENTILE_MIN_SAMPLE, SLOWEST_ITEMS_LIMIT, REPORT_TOP_N, TREND_PERIODS, TREND_DEFAULT_PERIOD, TREND_RISK_CAP, TREND_HISTORY_ROW_CAP, TREND_ID_CHUNK, AI_FAILED_WINDOW_DAYS, AI_HEALTH_RUN_CAP, AI_FIELD_SAMPLE_CAP, REPORT_RECORDS_PAGE_SIZES, REPORT_RECORDS_DEFAULT_PAGE_SIZE"
  - "report-math.ts: medianDays over elapsedDaysSample (outputs unchanged)"
affects: ["21-03", "21-05", "21-06", "21-07", "21-08", "21-11", "21-12", "21-14"]
tech-stack:
  added: []
  patterns:
    - "One pure rule per figure, RED-first with node:test unit files; no zod, no Strapi, no database client, today passed explicitly"
    - "The median and the 90th percentile read one elapsedDaysSample, so they can never use different samples"
    - "Every stored scale position read through scalePosition (scaleLabel over readScaleValue): missing and off the scale are one not-on-scale"
    - "Malformed history makes a fold unable to say (null), and the figure Not available, never a partial count"
key-files:
  created:
    - apps/backend/src/csrm/stage-history/stage-derivation.ts
    - apps/backend/src/csrm/stage-history/stage-causes.ts
    - apps/backend/src/csrm/insights/working-days.ts
    - apps/backend/src/csrm/insights/stage-statistics.ts
    - apps/backend/src/csrm/insights/trend-as-at.ts
    - apps/backend/src/csrm/insights/heat-map-fold.ts
    - apps/backend/src/csrm/insights/ai-run-groups.ts
    - apps/backend/tests/stage-derivation.unit.test.ts
    - apps/backend/tests/working-days.unit.test.ts
    - apps/backend/tests/stage-statistics.unit.test.ts
    - apps/backend/tests/trend-as-at.unit.test.ts
    - apps/backend/tests/heat-map-fold.unit.test.ts
    - apps/backend/tests/ai-run-groups.unit.test.ts
  modified:
    - apps/backend/src/csrm/insights/insight-constants.ts
    - apps/backend/src/csrm/insights/report-math.ts
decisions:
  - "21-02: STAGE_CAUSE_ACTS's from is readonly (RequestStage | \"none\")[] rather than readonly RequestStage[] | \"none\", because request-submitted moves from no stage or from returned-to-draft (executor decision 1, pending the pilot)."
  - "21-02: deriveRequestStage reads approved and closed request statuses as released even when the released fact is false (R1 row 2 defines released as either) (executor decision 2, pending the pilot)."
  - "21-02: nearestRank reads the rank at nine decimals, so 0.9 x 70 is rank 63, not 64 (executor decision 3, pending the pilot)."
  - "21-02: foldRiskAsAt returns null when a risk's history cannot be read (a malformed envelope, an invalid row instant, approvalDate or closureDate, or a reopening's closure day that is not a date); foldTrend turns any null into Not available (executor decision 6, pending the pilot)."
  - "21-02: the heat map's offScale.total counts a risk once when either axis is not on the scale (executor decision 8, pending the pilot)."
  - "21-02: a run's proposal outcome follows record 2 exactly; a v2 accepted event with edits reads edited, a v2 rejected event dismissed-or-rejected, and v2 superseded and lapsed events are not decisions (executor decision 9, pending the pilot)."
  - "21-02: the failure rate and the edit share are percentages to one decimal (X-71: rates one decimal with %), null with no runs or no decided fields (executor decision 10, pending the pilot)."
metrics:
  duration: 115min
  completed: 2026-12-03
  tasks: 4
  files: 15
estimate:
  tokens: 120000
  tasks: 4
actuals:
  tokens: 26000
  tasks: 4
  commits: 8
---

# Phase 21 Plan 02: The Pure Stage, Ageing, Statistics, Trend, Matrix and AI Rules Summary

Seven zod-free pure modules prove every rule behind a Phase 21 figure before any table or route exists: a request's stage from its facts through Phase 17's `deriveAssessmentStage`, with the thirteen causes and their act table (ruling 10's `assessment-drafted` seventh; F-I4's `recallAcceptanceRound` and `returnAcceptanceRound`); Monday-to-Friday working days with the band cut-offs proven against a direct count; the median and nearest-rank 90th percentile from one `elapsedDaysSample` (which `medianDays` now reads, outputs unchanged); the as-at month-end fold over Phase 20's review, closure and reopen rows; the 5 x 5 heat map through X-69's one on-the-scale rule; and the AI run grouping, recovery, outcomes and health folds, with Phase 21's constants in `insight-constants.ts`.

## The base

Read by form 5 from `21-PLAN-CHECK.md` "### The base" in every verify (`PHASE_21_BASE=4d34e541`; never copied from a summary; ruling 1). Every verify's base read and first-parent segments check passed: no merge since the base.

## What was built

### Task 1 (tracer): the stage and its causes
- **`stage-derivation.ts`** (D-06). `REQUEST_STAGES` (eight, frozen), `OPEN_REQUEST_STAGES` (the first six), `isRequestStage`. `deriveRequestStage(facts)`, first match wins: a draft is `returned-to-draft` when `returnedToDraft`, else null; `released` (or status `approved`/`closed`) is `released`; with an assessment, the built `deriveAssessmentStage({ released: false, responseRoundOpen, acceptanceRoundOpen, sharedWithParticipantsAt: gateSetAt })` mapped `released-for-response` to `response`, `awaiting-acceptance` to `acceptance`, `with-security-analyst` to `rework`, else `drafting`; submitted answers `drafting`; a released questionnaire `questionnaire`; else `intake`. `StageFacts` keeps the plan's `openRoundKind` and maps it to the two booleans.
- **`stage-causes.ts`** (D-07; ruling 10; F-I4). `STAGE_CAUSES` in act order, `isStageCause`, and `STAGE_CAUSE_ACTS`: each cause's repository-relative site, public act and move. The test resolves each site from the repository root, checks it exists and that its text declares the act (`function <act>(` or `async <act>(`), and checks that no entry names `closeAcceptanceRoundAndReopen`.

### Task 2: working days, bands and one sample
- **`working-days.ts`** (D-12, D-17). `workingDaysBetween` counts the working dates after the entry up to today in closed form (whole weeks, then the remainder ending today); `workingDayCutoff` walks back from today (21-RESEARCH's example); `ageBandCutoffs` gives `{ c2, c5, c10 }`; `ageBandOf(null)` is `not-recorded`; `calendarDaysSince` is whole UTC days, 0 for a later entry. The week is validated (0 to 6, at least one day).
- **`stage-statistics.ts`** (D-09, D-11). `elapsedDaysSample` holds `medianDays`'s cap and drop rules; `sampleMedian`; `nearestRank(sorted, p, minimum)`; `stageStatistics` gives `{ medianDays, p90Days, sampleSize, truncated }` from one sample; `pairEpisodes` pairs each row with the row whose `sequence` is one higher (as the `sequence + 1` self-join does), the round the first row's, no episode for `released`.
- **`report-math.ts`**: `medianDays` is `elapsedDaysSample` plus `sampleMedian`; `analyst-insights.unit`'s cases pass unchanged.
- **`insight-constants.ts`**: the plan's sixteen constants, each with a one-line JSDoc, lists in `Object.freeze([...] as const)`.

### Task 3: the as-at trend and the heat map
- **`trend-as-at.ts`** (D-13; 21-RESEARCH R6). Released when `approvalDate` is before the instant; closed per the latest closure or reopen row before it, else a first later reopening's `closureDate` `from` day (closed when absent), else `closureDate` from `min(closureDate, today)`; the rating the latest review's `to`, else the first later review's `from`, else live, through `normaliseRating` (null is `notRated`). Rows are read once per risk, oldest first; other kinds and other risks' rows are ignored. `foldTrend` folds each complete month of the `ThroughputMonth` list and skips the partial one.
- **`heat-map-fold.ts`** (D-15, D-16; X-69; F-W2, F-W17). `scalePosition(kind, stored)` is `scaleLabel(kind, stored) ?? NOT_ON_SCALE`; `foldHeatMap` drops withdrawn risks (`isActiveRisk`), counts both sides' 25 cells (likelihood then consequence, in scale order, each with `deriveRating`'s band) and each axis's not-on-the-scale count. No scale label is a literal in the module.

### Task 4: AI runs
- **`ai-run-groups.ts`** (D-21, D-23; amendment 1; F-W19). `failedWindowStart(today)` and `inFailedWindow`; `groupRunsByJob` keyed `(operation, jobId)`, a null `jobId` its own group; `recoveryOf` only for a `failed` run with a `jobId` and a whole `attempt`, when a `completed` run of its group has a higher attempt; `laterCompletedForTarget` (a completed run of the same operation and target started later); `runOutcomeOf` in record 2's order; `foldAiHealth` per month (runs, failed or interrupted, rate), per `(operation, providerName)` (runs, completed, failed, interrupted, rate) and runs by outcome, counting only runs started inside the months; `editShareOf` over the newest `cap` accepted or edited fields by `at`. Inputs are operation, status, times, attempt, provider, target id and decision kinds only (T-21-04).

## For 21-12: the case list and `scalePosition`

The register's `not-on-scale` position filter must read positions through `scalePosition` (`apps/backend/src/csrm/insights/heat-map-fold.ts`), or its SQL must match it value for value. `heat-map-fold.unit.test.ts` names X-69's case list as `X69_CASES`: `null`, `""`, `"   "` read `not-on-scale`; `"Likely"`, `" likely "`, `"LIKELY"` read `Likely`; `"Probable"` reads `not-on-scale` (also proven: `undefined`, a blank consequence, `"Catastrophic"`, and another axis's label). Trimming and case-folding happen before matching, so the filter's SQL must trim and case-fold too, or read through the same function.

## Verification

Each verify was extracted byte for byte from the plan's `<automated>` block (`$S/21-02-T<k>-verify.sh`) and run detached on the committed tree, passing only on its log's last line `EXIT=0`. Every pre-commit run used `$S/targeted.sh` (the probe, `grading:build`, the tests' `tsc`, the task's files, then the computed guard list). `$S` is this worker's scratchpad `worker21/exec02`.

| Run | Log | EXIT | Unit files (tests/pass/fail/skip) | Guards (files; tests/pass/fail/skip) | Duration |
|---|---|---|---|---|---|
| Task 1 RED | `T1-red.log` | 1 (tsc: 4 x TS2307, both modules missing) | n/a | n/a | 4 s |
| Task 1 GREEN pre-commit | `T1-guards.log` | 0 | 7/7/0/0 | 84; 1,979/1,967/0/12 | 691 s |
| Task 1 verify | `21-02-T1.log` | **0** | 7/7/0/0 | 84; 1,979/1,967/0/12 (685.5 s) | 689 s |
| Task 2 RED | `T2-red.log` | 1 (tsc: TS2307 and TS2305, modules and constants missing) | n/a | n/a | seconds |
| Task 2 GREEN pre-commit | `T2-guards.log` | 0 | 51/51/0/0 | 84; 1,979/1,967/0/12 | 695 s |
| Task 2 verify | `21-02-T2.log` | **0** | 51/51/0/0 | 84; 1,979/1,967/0/12 (747.8 s) | 751 s |
| Task 3 RED | `T3-red.log` | 1 (tsc: TS2307, both modules missing) | n/a | n/a | seconds |
| Task 3 GREEN pre-commit | `T3-guards.log` | 0 | 12/12/0/0 | 84; 1,979/1,967/0/12 | 694 s |
| Task 3 verify | `21-02-T3.log` | **0** | 12/12/0/0 | 84; 1,979/1,967/0/12 (694.0 s) | 698 s |
| Task 4 RED | `T4-red.log` | 1 (tsc: TS2307, the module missing) | n/a | n/a | seconds |
| Task 4 GREEN pre-commit (first module) | `T4-guards.log` | 0 | 80/80/0/0 | 84; 1,979/1,967/0/12 | 698 s |
| Task 4 GREEN pre-commit (record 2's outcome rule) | `T4-guards2.log` | 0 | 80/80/0/0 | 84; 1,979/1,967/0/12 | 698 s |
| Form 17 before the last commit | `T4-form17.log` | 0 (`FORM17_OK`) | n/a | n/a | seconds |
| Task 4 verify (with form 17) | `21-02-T4.log` | **0** | 80/80/0/0 | 84; 1,979/1,967/0/12 (696.5 s) | 701 s |

Per file: `stage-derivation.unit` 7, `working-days.unit` 6, `stage-statistics.unit` 6, `analyst-insights.unit` 39 (unchanged), `trend-as-at.unit` 7, `heat-map-fold.unit` 5, `ai-run-groups.unit` 10.

- **The guards moved (form 6b).** The list was computed at run time every time. Before this plan it held 83 files; from Task 1 on it holds 84: `stage-derivation.unit` joined it, because it reads the act sites with `readFileSync` and imports `../src`. Its 7 tests are inside the 1,979. No guard changed state: the guards that walk `apps/backend/src` read the seven new modules and pass, as pure modules with no Strapi import, no write and no database read.
- **Form 17**: the frozen `21-gate-static.sh` equals the base's copy, and its `lms-fixed-inputs` and `e2e-helpers` groups pass.
- **Static checks (each verify):** no module imports zod or `@strapi`; `stage-derivation.ts` names `deriveAssessmentStage` and `"returned-to-draft"`; `stage-causes.ts` holds the thirteen causes and the five named acts; the constants exist; `report-math.ts` reads `elapsedDaysSample`; `heat-map-fold.ts` reads `scaleLabel`, exports `NOT_ON_SCALE` and `scalePosition`, and holds no scale label outside a comment; `ai-run-groups.ts` holds `"completed-on-retry"`, `"still-proposed"`, `failedWindowStart` and `groupRunsByJob`; the tree is clean apart from the allowed items.
- **No schema, route, contract or generated type changed**; no Playwright run; no web file changed.

**Earlier-phase identifiers at HEAD:** every name in the reliance list matched the built code: `deriveAssessmentStage({ released, responseRoundOpen, acceptanceRoundOpen, sharedWithParticipantsAt })`; the act sites `update` (`async update(ctx)` in the request controller), `revertRequestToDraft`, `releaseQuestionnaire`, `returnQuestionnaireToAnalystReview`, `submitQuestionnaire`, `revertQuestionnaireToDraft`, `persistAssessmentDraft`, `releaseAssessment`, `openResponseRound`, `closeResponseRound`, `submitFinalAssessment`, `recallAcceptanceRound` and `returnAcceptanceRound`, each in the file named; `scaleLabel`/`readScaleValue`; `parseRiskHistoryChanges`; Phase 20's history rows (`closureDate` on `risk-closed` and `risk-reopened`, `residualRating` on `residual-reviewed`, written by `csrm/treatment/analyst-acts.ts`); `AI_RUN_STATUSES`. No act differed from the reliance list.

## Deviations from Plan

**1. [Rule 1 - Correctness] `STAGE_CAUSE_ACTS`'s `from` type.** The plan types it `readonly RequestStage[] | "none"`, which cannot say "none or `returned-to-draft`", R2's move for `request-submitted`. It is `readonly (RequestStage | "none")[]`. Files: `stage-causes.ts`. Commit `3f452a9e`.

**2. [Rule 1 - Correctness] The nearest rank in floating point.** `Math.ceil(0.9 * 70)` is 64, because `0.9 * 70` is `63.00000000000001`. The rank is read at nine decimals; the test pins 70 values to rank 63. Files: `stage-statistics.ts`. Commit `eb232435`.

**3. [Rule 2 - Correctness] Folds that cannot read history.** The plan's `foldRiskAsAt` result has two variants; it also returns null when the risk's history cannot be read, so the drill-down (21-06) can refuse exactly as the trend does. Commit `58a8bb26`.

**4. [Rule 1 - Plan conformance] Task 4's outcome rule revised before its GREEN commit.** The first module also read the v2 item closures (`superseded`, `lapsed`) as `lapsed`. Record 2 (`docs/contract-gaps/phase-21-ai-job-history.md`, written by 21-01 during this plan) defines `lapsed` by the later-run and release rule only, and the plan says "per 21-01's record 2 order", so the module follows the record; the RED test's two assertions for those events were changed in the GREEN commit to pin record 2's reading. The pre-commit files, guards and form 17 were rerun on the revised module (`T4-guards2.log`). Executor decision 9.

**5. [Process] The tracer gate.** Both auto-mode flags are false. Task 1's verify ran end to end on the committed tracer (EXIT=0, `21-02-T1.log`) and finished before Task 2's first file entered the tree, so no expansion task started on an unproven slice; it was not rerun a second time (18-02 and 20-02 reran it). Task 4's verify reruns `stage-derivation.unit` at the end.

## Executor decisions (pending the pilot's confirmation)

1. **`from` widened** (deviation 1): `readonly (RequestStage | "none")[]`; `"none"` is a request with no stage.
2. **Released by status too.** `deriveRequestStage` reads `approved` and `closed` as `released` even when the caller's `released` fact is false (R1 row 2's fact is either), so a caller that passes only the assessment's release fact cannot misread a closed request.
3. **Nearest rank at nine decimals** (deviation 2).
4. **`pairEpisodes`** sorts by `sequence`, pairs only `sequence + 1` (a gap pairs nothing, as the SQL self-join), and gives no episode for `released`, a stage outside the vocabulary or an invalid instant. Negative durations stay episodes; the statistics drop them, as `medianDays` always did.
5. **Working days.** An entry after today counts 0 working days and 0 calendar days (clock skew never shows a negative age); the working week is validated (each day 0 to 6, at least one).
6. **Unreadable history is null, the trend Not available** (deviation 3): a malformed envelope on a row the fold reads, an invalid row instant, an invalid `approvalDate`, a `closureDate` that is not a UTC date, or a reopening's closure `from` that is a string but not a date. A reopening with no closure day reads closed before it.
7. **The trend reads only its three kinds and the candidate's own rows**, in time order (ties keep the read's order), so a row of another kind or risk can never make it unavailable.
8. **Off the scale.** `offScale.total` counts a risk once when either axis is not on the scale (the plan names the both-axes case); a withdrawn risk counts nowhere, not even off the scale. Cells are listed likelihood then consequence, in scale order; the web arranges them.
9. **Run outcomes follow record 2 exactly.** A v2 `accepted` event with a non-empty `edits` reads `edited` (the v2 form of an edit before accepting); a v2 `rejected` event is a rejection; `restored`, `superseded` and `lapsed` are not decisions. For the pilot: a completed run whose items the system closed (`superseded`, or `lapsed` because the assessment stopped being editable) with no later run and an unreleased target reads `still-proposed`; widening `lapsed` to those events would be a record 2 amendment.
10. **Rates are percentages to one decimal** (X-71), null with no runs; the edit share likewise, null with no decided field; a field without a readable `at` is not in the sample. A `running` run counts in a month's and a group's runs but not as failed.
11. **`foldAiHealth` takes each run's outcome precomputed** (`runOutcomeOf` with `laterCompletedForTarget` and the target's release), and counts only runs started inside the months it is given; groups sort by operation, then provider.
12. **Extra exports** for the later plans: `sampleMedian`, `StageHistoryRow`, `ElapsedDaysSample`, `StageStatistics`, `TREND_HISTORY_KINDS`, `RiskAsAt`, `TrendFold`, `HeatMapRow`, `HeatMapCounts`, `inFailedWindow`, `groupKeyOf`, `laterCompletedForTarget`, `isFailedRunStatus`, `RUN_RECOVERY`, `AiRunFacts`, `AiHealthRun`, `RunDecisionSignal`.
13. **`stage-statistics.ts` imports `isRequestStage`**, so `report-math.ts` now loads `stage-derivation.ts` and `assessment-participation.ts` (pure, importing only `active-risk.ts`); no import cycle at run time (`stage-statistics.ts` takes `ElapsedPair` from `report-math.ts` as a type only).

## Known Stubs

None. The modules are complete pure rules; their callers are later plans (21-03, 21-05, 21-06, 21-12, 21-14).

## Threat Flags

None. T-21-03 is mitigated (the as-at fold's null and Not available, the one not-on-the-scale rule, both unit-tested); T-21-04 (the AI folds read no instruction, context summary or proposal); T-21-SC (no package added). No endpoint, auth path, file access or schema was added.

## Commits

| Commit | Kind | Subject |
|---|---|---|
| `5882d817` | RED | test(21-02): expect the request stage from its facts and the thirteen causes |
| `3f452a9e` | GREEN (tracer) | feat(21-02): derive a request's stage and name the acts that change it |
| `3bdd8018` | RED | test(21-02): expect working-day bands and one sample for both statistics |
| `eb232435` | GREEN | feat(21-02): count working days in a stage and take both statistics from one sample |
| `bd483a8b` | RED | test(21-02): expect the as-at trend fold and the heat-map fold with one on-the-scale rule |
| `58a8bb26` | GREEN | feat(21-02): fold released risks as at each month end and onto the risk matrix |
| `74b9f0fe` | RED | test(21-02): expect failed AI jobs grouped with recovery and run outcomes |
| `9066f79b` | GREEN | feat(21-02): group AI runs by job with recovery, outcomes and health |

## TDD Gate Compliance

Each task has a `test(21-02)` RED commit that failed for its stated reason (tsc: the modules, and in Task 2 the constants, missing), followed by a `feat(21-02)` GREEN commit whose pre-commit run and verify passed. Task 4's GREEN commit also revises two RED assertions (deviation 4). No refactor commit was needed.

## Next

21-03 (continue `/gsd-execute-phase 21 --ws csrm`), after the pilot's approval of 21-01's records.

## Self-Check: PASSED

## Decision 9 reversed by the pilot at G-6 (2026-12-03)

**The ruling.** At the G-6 checkpoint (commit `c3977132`, record 2 `docs/contract-gaps/phase-21-ai-job-history.md`, "AI Assistance Health", amended) the pilot reversed executor decision 9: a completed run reads `lapsed` when it proposed at least one item and every proposed item's latest event is a system closure (`superseded`, or `lapsed` because its target stopped being editable). A run with any item still open and no decision stays `still-proposed`. A proposal the system has closed is not open and is never shown as one. Decisions still outrank it (`edited`, `confirmed`, `dismissed-or-rejected` first), and the later-run and release rule is unchanged.

**The change.** `runOutcomeOf`'s run argument gains an optional `proposedItems` (the proposal's item keys, `i-1` and so on, never its content, so T-21-04 holds), and `RunDecisionSignal` gains `item`. After the later-run and release rule, the run reads `lapsed` when `proposedItems` is non-empty and each key's latest v2 event (last in log order) is `superseded` or `lapsed`; an item with no event, or whose latest event is `restored`, is open. A run without item keys (a v1 log) has no item the system could close. For the callers (21-12 and the `ai-assistance` reads): pass the parsed proposal's item keys, or a system-closed run reads `still-proposed`.

**The test.** The old assertion pinning decision 9 (`superseded` and `lapsed` with no context read `still-proposed`) is removed; a new test asserts the all-closed run (one item restored and then lapsed) reads `lapsed` with no later run and an unreleased target, a mixed run with one item still open and no decision reads `still-proposed`, an item whose latest event is `restored` is open, a run that proposed nothing stays `still-proposed`, and a rejection outranks a closure. Every other case is kept.

| Commit | Kind | Subject |
|---|---|---|
| `62442d58` | RED | test(21-02): expect a run whose proposed items the system closed to read lapsed |
| `593d8a3a` | GREEN | fix(21-02): read a run whose proposed items the system closed as lapsed |

**RED** (targeted form 6 run, `$S/red.log`, `$S` this worker's scratchpad `worker21/exec02b`): `grading:build` and the tests' `tsc` passed, then `ai-run-groups.unit` failed on the assertion, 11 tests, 10 pass, 1 fail: `AssertionError [ERR_ASSERTION]: every proposed item's latest event is a system closure, with no later run and an unreleased target` (`+ 'still-proposed'`, `- 'lapsed'`). GREEN's pre-commit targeted run (`$S/green-pre.log`): 11/11, EXIT=0.

**The rerun.** Task 4's `<automated>` verify, extracted byte for byte from the plan (`$S/t4-verify.sh`), run detached on the committed tree after both commits (`$S/t4-rerun.log`): last line `EXIT=0`; the listener probe printed nothing; the seven files 81/81/0 fail (80 before, plus the new test); the computed guard list 84 files, 1,979 tests, 1,967 pass, 0 fail, 12 skipped (unchanged, 707 s); form 17's `lms-fixed-inputs` and `e2e-helpers` groups from the base's frozen copy passed; the tree was clean apart from the allowed items. No guard moved.
