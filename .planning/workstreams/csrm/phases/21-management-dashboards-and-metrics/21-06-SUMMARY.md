---
phase: 21-management-dashboards-and-metrics
plan: 06
subsystem: backend-insight-reads
status: complete
tags: [stage-history, latest-row, age-bands, episodes, stage-statistics, round-measures, time-to-release, queue-ageing, risk-trend, as-at, ai-runs, recovery, ai-health, run-outcomes, g-3, tdd]
requires:
  - "21-02: stageStatistics, nearestRank, sampleMedian, workingDaysBetween, ageBandCutoffs, calendarDaysSince, foldTrend, foldRiskAsAt, TREND_HISTORY_KINDS, recoveryOf, runOutcomeOf (with the pilot's optional proposedItems, P21-E1), laterCompletedForTarget, foldAiHealth, editShareOf, failedWindowStart, the Phase 21 constants"
  - "21-03: csrm_stage_transitions, csrm_stage_transitions_request_lnk, csrm_stage_transitions_round_lnk (executed names, as recorded)"
  - "21-05: every stage-changing act records its row (the history these reads fold)"
  - "report-repository.ts: releasedAssessments, assessmentsInScope (now exported); report-query.ts: ReportScope, ThroughputPeriod"
  - "review-queue-repository.ts: applyRequestScopeFilters, createReviewQueueRepository; collection-scope.ts: REVIEWABLE_REQUEST_STATUSES, RELEASED_REQUEST_STATUSES, reviewQueueStatuses"
  - "risk-register.ts: applyActiveRisk, applyDisclosableParent, applyRiskRequestScope, createStrapiRiskRegisterRepository(strapi).count; risk-register-query.ts: parseRiskRegisterQuery"
  - "ai-run-record.ts: parseRunProposalFor, parseRunDecisionsFor; ai-provenance.ts: parseAssessmentAiProvenance, parseRiskAiProvenance; active-risk.ts: ACTIVE_RISK_FILTER; contest-rules.ts: CONTEST_POINTS_PER_ROUND"
provides:
  - "csrm/stage-history/stage-history-read.ts: latestStageRows, joinLatestStage(connection, query, requestIdColumn, alias = \"ls\"), whereCurrentStage, whereAgeBand, readStageEpisodes, firstIntakeSubquery, stageHistoryRecordedFrom, projectInStage, RequestInStage, StageEpisodeRow, wholeCountOf"
  - "csrm-analyst-insight/services/cycle-times-repository.ts: createCycleTimesRepository (cycleTimes, stageRecords, roundMeasureRecords, queueAgeing), timeToReleaseSample, cycleTimesWindow, EPISODE_STAGES, ROUND_MEASURES, ROUND_OUTCOME_FILTERS, QueueAgeingFigures, AgeingTable, TimeToRelease, RoundMeasureFigure, AcceptanceOutcomeFigure, RoundMeasureRecord, StageEpisodeRecord, StageTimes"
  - "csrm-analyst-insight/services/contest-measure-reads.ts: contestPointCountsOfRounds, firstAnswersPostedIn (Document Service findMany only)"
  - "csrm-analyst-insight/services/risk-trend-repository.ts: createRiskTrendRepository(strapi, { riskCap?, historyRowCap?, idChunk? }) (riskTrend, trendPointRecords), TREND_RATINGS, TrendPointRecord, RiskTrend"
  - "csrm-analyst-insight/services/ai-assistance-repository.ts: createAiAssistanceRepository (aiAssistance, aiRunRecords, failedRunCount), AI_RUN_ROW_COLUMNS, AI_RUN_RECORD_OUTCOMES, AiRunRow"
  - "tests/helpers/insight-fixtures.ts: injectedToday, mountedModule, the record writers at given instants, numericIdOf"
affects: ["21-07", "21-08", "21-10", "21-11", "21-14", "21-15", "21-18"]
tech-stack:
  added: []
  patterns:
    - "One function per figure returns { figure, rows } from one read, so a figure's records total equals it (D-26)"
    - "Repository tests load the mounted instance's compiled module (dist) and isolate their fixtures by a division of their own, read as the report scope"
    - "Contest records are read only through the Document Service with findMany, in a module pinned by contest-points-static.unit"
    - "A builder's order and page are set before a projection that joins idambox_users, so no call follows the people join (iam-write-discipline)"
key-files:
  created:
    - apps/backend/src/csrm/stage-history/stage-history-read.ts
    - apps/backend/src/api/csrm-analyst-insight/services/cycle-times-repository.ts
    - apps/backend/src/api/csrm-analyst-insight/services/contest-measure-reads.ts
    - apps/backend/src/api/csrm-analyst-insight/services/risk-trend-repository.ts
    - apps/backend/src/api/csrm-analyst-insight/services/ai-assistance-repository.ts
    - apps/backend/tests/helpers/insight-fixtures.ts
    - apps/backend/tests/cycle-times-repository.integration.test.ts
    - apps/backend/tests/risk-trend-repository.integration.test.ts
    - apps/backend/tests/ai-assistance-repository.integration.test.ts
  modified:
    - apps/backend/src/api/csrm-analyst-insight/services/report-repository.ts
    - apps/backend/tests/contest-points-static.unit.test.ts
decisions:
  - "21-06: an open request with no stage row is in no stage row of the ageing table; it counts in the table's total and, for the team, in predatingOpen, and every stage row's not-recorded cell is 0, so each cell equals the queue's list for its stage and band (executor decision 1, pending the pilot)."
  - "21-06: the contest-point counts and first answers are read through the Document Service in contest-measure-reads.ts, pinned with findMany in contest-points-static.unit, because that guard refuses any other raw reader of the contest tables (executor decision 2, pending the pilot)."
  - "21-06: a completing decision is a decision row with a review date that is not a void (17.1 D-36's completing act records the review date) (executor decision 3, pending the pilot)."
  - "21-06: episodes and round measures end before the end of today; time to release uses the throughput's window (the period's last month end) so the two medians read one sample (executor decision 4, pending the pilot)."
  - "21-06: the AI run target is the run's active Risk, else its assessment (titled with the request's title), else its questionnaire, else its request; the later-run rule compares the linked Risk whether withdrawn or not (executor decision 5, pending the pilot)."
metrics:
  duration: 175min
  completed: 2026-12-03
  tasks: 4
  files: 11
estimate:
  tokens: 160000
  tasks: 4
actuals:
  tokens: 41500
  tasks: 4
  commits: 9
---

# Phase 21 Plan 06: The Stage, Trend and AI Reads Behind Every New Report Summary

Every Phase 21 report figure now has its Strapi read, each returning the figure together with the records behind it: one shared stage-history module (the correlated NOT EXISTS latest row, Date-bound working-day bands, the `sequence + 1` episodes, the first-intake derived table and the `inStage` projection); a cycle-times repository with each stage's median and nearest-rank 90th percentile and its slowest episodes from one capped sample, the six round measures, time to release with its submission fallback (`timeToReleaseSample`, which 21-08 serves for both throughput medians) and queue ageing for the team and one numeric viewer; a month-end residual trend whose current point is the register's own count and whose past points list their Risks; and the AI assistance reads, failed runs with recovery, health by month, operation and provider and proposal outcome, and the runs records, with no run content in any row.

## The base

Read by form 5 (21) from `21-PLAN-CHECK.md` "### The base" in every verify (`PHASE_21_BASE=4d34e541`; never copied from a summary; ruling 1). Every verify's base read and first-parent segment walk passed: no merge since the base.

## What was built

### Task 1 (tracer): stage statistics and their records
- **`stage-history-read.ts`.** `latestStageRows(connection)` (21-RESEARCH R7: columns `request_id`, `stage`, `entered_at`; a row no later row of the same request outranks by `sequence`); `joinLatestStage(connection, query, requestIdColumn, alias = "ls")` left-joins it as a derived table; `whereCurrentStage`; `whereAgeBand(query, band, today, alias)` binds `utcDateToInstant` of `ageBandCutoffs(today)` (`0-2` `>= c2`, `3-5` `[c5, c2)`, `6-10` `[c10, c5)`, `over-10` `< c10`, `not-recorded` `alias.request_id IS NULL`); `readStageEpisodes(connection, { periodStart, asOf, cap, scope, stage? })`: the self-join on the same request link with `st2.sequence = st1.sequence + 1`, `st2.entered_at` in `[periodStart, asOf)`, the request reviewable or released and in the scope (`applyRequestScopeFilters` on `rq`), `st2.entered_at DESC, st2.id DESC`, `LIMIT cap + 1`, returning the request, its assessment when it has one, both stages, both instants and the first row's round; `firstIntakeSubquery`; `stageHistoryRecordedFrom` (the earliest row's UTC date or null); `projectInStage(row, today)` through 21-02's `workingDaysBetween` and `calendarDaysSince`.
- **`cycle-times-repository.ts`.** `stageRecords({ stage, today, period, scope })` → `{ figure, rows }`: `stageStatistics` over the read's pairs (newest first, `THROUGHPUT_SAMPLE_CAP`), the rows that same capped sample with a readable non-negative duration, slowest first, so `rows.length === figure.sampleSize`. `cycleTimes` serves every stage but `released` in `REQUEST_STAGES` order, each with `SLOWEST_ITEMS_LIMIT` slowest records. `released` is refused as a stage.
- **The tracer gate.** Both auto-mode flags are false. Task 1's verify ran end to end on the committed tracer (EXIT=0) before Task 2's first file entered the tree.

### Task 2: round measures, time to release, queue ageing and the history line
- **`timeToReleaseSample(connection, { periodStart, periodEnd, scope, assessmentType? })`**: `assessmentsInScope(releasedAssessments(connection), scope)`, then, when `assessmentType` is given, `assessmentsInScope(…, { assessmentType: type ?? "none" })` (exactly `releasedOfType`); left-joined to `firstIntakeSubquery` and kept when it has an intake row or a `submitted_date`; `from = first intake ?? submitted_date`, `to = approval_date`; `approval_date DESC, a.id DESC`, `cap + 1`; `{ medianDays, p90Days, sampleSize, truncated, submissionFallbackCount }` from one `stageStatistics` sample (the fallback counts the sample's rows with no intake row). `cycleTimes.timeToRelease` calls it with the throughput's own window.
- **Round measures** (`ROUND_MEASURES`), each `{ measure, unit, median, p90, sampleSize, truncated }` with its records from the same read, the records sorted largest first: `response-rounds` (per assessment with a response round closed in the period, its response rounds), `days-to-response` (per response submitted in the period, from its round's `openedAt`), `acceptance-rounds` (per release in the period, its acceptance rounds), `contest-points` (per acceptance round closed in the period, its points), `days-to-first-answer` (per point whose first `answer` entry by sequence was posted in the period, from `raisedAt`), `days-to-decision` (per completing decision recorded in the period, from its round's `openedAt`). `roundMeasureRecords({ measure: "acceptance-rounds", roundOutcome })` lists the acceptance rounds opened in the period of that outcome (`ROUND_OUTCOME_FILTERS`: `any`, `recalled`, `returned`); `acceptanceRoundOutcomes` is their three counts.
- **`queueAgeing({ today, viewerId, scope })` → `QueueAgeingFigures`** `{ recordedFrom, predatingOpen, team, yours }`: the open bucket (`reviewQueueStatuses("open")`) in the scope, `joinLatestStage`, one grouped count by `ls.stage` per recorded band through `whereAgeBand`, the `not-recorded` count through the same predicate, the total; `yours` adds the queue's `csrm_assessment_requests_assigned_analyst_lnk.idambox_user_id = viewerId` (the policy's numeric id) and is `{ rows: [], total: 0 }` when `viewerId` is null. `cycleTimes` serves the one `queueAgeing` value's fields.
- **The history line**: `recordedFrom` is the earliest stage row's UTC date (`YYYY-MM-DD`), null with none; `predatingOpen` counts the open requests in scope with no row.

### Task 3: the month-end residual trend and its point records
- **`riskTrend({ today, period, scope })`**: Read 1 (knex, typed columns: `applyActiveRisk` on `csrm_risks as r`, `applyDisclosableParent`, the released triple through the assessment with `approval_date < asOf`, `closure_date IS NULL OR >= period start`, `applyRiskRequestScope`; a count first, Not available over `TREND_RISK_CAP`); Read 2 (`strapi.db.query("api::csrm-risk-history-event.csrm-risk-history-event")` `count` then `findMany` of the three kinds before `asOf`, `risk.id $in` chunks of `TREND_ID_CHUNK`, Not available over `TREND_HISTORY_ROW_CAP`); `foldTrend` over the complete months; the partial month is `createStrapiRiskRegisterRepository(strapi).count` over `parseRiskRegisterQuery({ state: "open", stage: "released", residualRating, …scope })` per rating (`notRated` is the register's `none`). The caps are options defaulting to the constants.
- **`trendPointRecords({ point, rating, today, period, scope })`**: the same reads and `foldRiskAsAt` at that month's end, the Risks counted at `rating`, sorted by Risk number, each `{ riskDocumentId, riskNumber, riskStatement, assessmentDocumentId, assessmentNumber, ratingThen, ratingNow, released, withdrawn, closed }` (`withdrawn` false on every row: the read is active Risks only, F-W12); the current month and a month outside the period are refused; unreadable history gives `{ figure: { available: false }, rows: [] }`.

### Task 4: failed AI runs, recovery, AI health and the runs records
- **Status lists** (`failed-or-interrupted`, `failed`, `interrupted`, `completed`): runs whose request link's request is reviewable or released, in the window (`7d` from `failedWindowStart`, `period`, or a `YYYY-MM` month), optionally by `operation` and `provider`, counted and paginated in SQL (`started_at DESC, id DESC`); a second query reads the completed runs of the page's failed `(operation, jobId)` groups, whatever the window, for `recoveryOf`.
- **`AI_RUN_ROW_COLUMNS`**: the run's typed columns, the request's, questionnaire's and assessment's number and title columns, the active Risk (a derived table under `applyActiveRisk`) and the starting analyst's documentId and display name; never `instruction`, `context_summary`, `proposal` or `decisions`. `AiRunRow` is the plan's shape; `startedBy` is the run's `initiatedBy`.
- **Health**: the period's runs in scope, newest first under `AI_HEALTH_RUN_CAP`, with each completed run's `decisions` and proposal item keys read through the Query Engine and parsed by `parseRunDecisionsFor`/`parseRunProposalFor`; `runOutcomeOf({ status, decisions, proposedItems }, { laterCompletedForTarget, targetReleased })` (P21-E1: the keys are passed, so a run whose every proposed item the system closed reads `lapsed`); `foldAiHealth` per month and per operation and provider. The proposal-outcome lists filter that same read and paginate in code, so each list equals its count. The edit share reads the newest `AI_FIELD_SAMPLE_CAP` assessments' and active Risks' `aiProvenance` in scope through the Query Engine and `editShareOf`.
- **`failedRunCount({ today })`** for 21-15's dashboard; **`aiAssistance({ today, period })`** → `{ failedLastSevenDays: { count, windowStart, newest (5) }, months, byOperationAndProvider, outcomes, editShare, truncated }`.

## R-08-37: the constructs introduced (D-24; F-W5)

1. The correlated `NOT EXISTS` over `csrm_stage_transitions_request_lnk` by `sequence` (`latestStageRows`), joined as a derived table (`leftJoin(subquery.as("ls"))`).
2. The self-join `st2.sequence = st1.sequence + 1` on the same request link (`readStageEpisodes`).
3. `MIN(entered_at)` of the `intake` rows grouped by request in a left-joined derived table (`firstIntakeSubquery`, under `timeToReleaseSample`); `MIN(entered_at)` over the table (`stageHistoryRecordedFrom`).
4. The band cut-offs computed in code and bound as UTC-midnight `Date`s against `entered_at` (`whereAgeBand`); every other datetime column (`approval_date`, `closed_at`, `opened_at`, `submitted_at`, `recorded_at`, `started_at`, `occurredAt`, `postedAt`) compared only with a bound `Date` (or, in a Document Service filter, its ISO string); the `date` column `closure_date` with a bound UTC date.
5. The correlated `EXISTS` of a response round closed in the period (`response-rounds`); `GROUP BY` with `COUNT(DISTINCT …)` over a `LEFT JOIN` whose `ON` binds a value (`andOnVal("release_round.kind", "=", "acceptance")`).
6. A left join to an active-Risk derived table (`applyActiveRisk(…).as("active_risk")`) for the run's target.
7. JSON (`changes`, `decisions`, `proposal`, `aiProvenance`) read only through the Query Engine, never in SQL; no `whereJsonPath`.
8. `csrm_ai_runs.status` compared with bound strings; counts read through `Number()`; an `id` tie-breaker on every ordered read. No window function, date arithmetic, percentile or JSON operator in SQL (each verify's grep). The modules only read: no row lock.

## Verification

Each verify was extracted byte for byte from the plan's `<automated>` blocks (`$S/21-06-T<k>-verify.sh`, `bash -n` clean) and run detached from the repository root on the committed tree, passing only on its log's last line. Pre-commit runs used `$S/targeted.sh` (the probe, `grading:build`, the tests' `tsc`, the named files, then with `GUARDS=1` the computed guard list). `$S` is this worker's scratchpad `worker21/exec06`. The listener probe printed nothing in every run.

| Run | Log | EXIT | Targeted files (tests/pass/fail/skip) | Guards (files; tests/pass/fail/skip) | Duration |
|---|---|---|---|---|---|
| Task 1 RED | `T1-red.log` | 1 (tsc: TS2307, the repository missing) | n/a | n/a | seconds |
| Task 1 GREEN pre-commit | `T1-green.log` | 0 | 44/44/0/0 | 85; 1,989/1,977/0/12 | 58 s + 723 s |
| Task 1 verify | `21-06-T1.log` | **0** | 44/44/0/0 | 85; 1,989/1,977/0/12 | 786 s |
| Task 2 RED | `T2-red.log` | 1 (tsc: TS2339, `queueAgeing`, `roundMeasureRecords`, `timeToReleaseSample` and the figures missing) | n/a | n/a | seconds |
| Task 2 GREEN pre-commit (first) | `T2-green.log` | 1 (`contest-points-static.unit`, deviation 1) | 48/48/0/0 | 85; 1,989/1,975/2/12 | 59 s + 723 s |
| Task 2 GREEN pre-commit | `T2-green2.log` | 0 | 48/48/0/0 | 85; 1,989/1,977/0/12 | 58 s + 725 s |
| Task 2 verify | `21-06-T2.log` | **0** | 48/48/0/0 | 85; 1,989/1,977/0/12 | 788 s |
| Task 3 RED | `T3-red.log` | 1 (tsc: TS2307, the repository missing) | n/a | n/a | seconds |
| Task 3 GREEN pre-commit | `T3-green.log` | 0 | 34/34/0/0 | 85; 1,989/1,977/0/12 | 56 s + 726 s |
| Task 3 verify | `21-06-T3.log` | **0** | 34/34/0/0 | 85; 1,989/1,977/0/12 | 787 s |
| Task 4 RED | `T4-red.log` | 1 (tsc: TS2307, the repository missing) | n/a | n/a | seconds |
| Task 4 GREEN pre-commit (first) | `T4-green.log` | 1 (`iam-write-discipline.unit`, deviation 3) | 56/56/0/0 | 85; 1,989/1,976/1/12 | 95 s + 729 s |
| Task 4 GREEN pre-commit + form 17 | `T4-green2.log`, `T4-form17b.log` | 0, 0 (`FORM17_OK`) | 56/56/0/0 | 85; 1,989/1,977/0/12 | 95 s + 725 s |
| Task 4 verify, first (with form 17) | `21-06-T4-first.log` | 1 (the clean-tree check only: this summary, written during the run, was untracked; deviation 5) | 56/56/0/0 | 85; 1,989/1,977/0/12 | 834 s |
| Task 4 verify (with form 17) | `21-06-T4.log` | **0** | 56/56/0/0 | 85; 1,989/1,977/0/12 | 823 s |

Per file at the end: `cycle-times-repository.integration` 8, `risk-trend-repository.integration` 4, `ai-assistance-repository.integration` 4, `analyst-reports.integration` and `review-queue-buckets.integration` unchanged, `active-risk-readers.unit` 5.

- **The guards moved (form 6b).** The list was computed at run time every time: 85 files before and after (none of the three new tests reads `src` from disk, so none joined it), 1,989 tests throughout. Two guards were touched: `contest-points-static.unit` pins the new `contest-measure-reads.ts` with `["findMany"]` (deviation 1), and `iam-write-discipline.unit` is unchanged but shaped the AI reader (deviation 3). `active-risk-readers.unit` passes with no exemption: every `csrm_risks` reader here (the trend's Read 1, the run target's derived table, the edit share's Query Engine read with `ACTIVE_RISK_FILTER`) applies the rule within its window. `analyst-insights.unit`, `stage-history-guards.unit` (no write to a stage row; no gate imports the module), `acceptance-round-close.unit` and both `iam-write-discipline` files pass.
- **Form 17**: the frozen `21-gate-static.sh` equals the base's copy and its `lms-fixed-inputs` and `e2e-helpers` groups pass (before the last code commit and in Task 4's verify).
- **No contract, no web.** No route, schema, specification, catalogue, generated type or web file changed; no Playwright run; no route bytes measured (the plan's "No contract, no web").

**Earlier-phase identifiers at HEAD**: the reliance list matched the built code (21-02's names; 21-03's table and link names; `applyRequestScopeFilters(query, criteria, alias)`; `reviewQueueStatuses`; `applyActiveRisk`, `applyDisclosableParent`, `applyRiskRequestScope`, `createStrapiRiskRegisterRepository(strapi).count(filters, today)`; `parseRiskRegisterQuery`; the history and run attributes; `runOutcomeOf`'s optional `proposedItems` from the pilot's P21-E1 reversal), with the differences below.

## Names that differ from the plan

- `joinLatestStage(connection, query, requestIdColumn, alias = "ls")`: the plan's `joinLatestStage(query, requestIdColumn, alias)` takes the connection first, because the derived table is built from it (21-07 calls it so).
- `readStageEpisodes(connection, { periodStart, asOf, cap, scope, stage? })` returns the rows (at most `cap + 1`), and takes an optional `stage` so each stage has its own capped sample.
- `RoundMeasureFigure` is `{ measure, unit, median, p90, sampleSize, truncated }` (21-08's `RoundMeasure` spec: `measure`, `unit`, `median`, `p90`, `sampleSize`), not the plan's `medianDays | medianCount`.
- `assessmentsInScope` and `releasedAssessments` were private to `report-repository.ts`; they are now exported (two `export` keywords, no behaviour change).
- `aiAssistance` also returns `truncated` (the health read over `AI_HEALTH_RUN_CAP`); `aiRunRecords`' figure is `{ outcome, window, count, truncated }`.
- The fixture helper writes through the Document Service (documentIds and relations by documentId, as the harness's fixtures do), not the Query Engine, which assigns no documentId.
- New: `contest-measure-reads.ts` (deviation 1), `cycleTimesWindow`, `EPISODE_STAGES`, `TREND_RATINGS`, `AI_RUN_RECORD_OUTCOMES`, `wholeCountOf`.

## Deviations from Plan

**1. [Rule 3 - Guard] The contest reads go through the Document Service in their own module.** Task 2's first pre-commit run failed `contest-points-static.unit` twice: a file naming `csrm_contest_points`/`csrm_contest_entries` in raw SQL is refused (only the history's reviewed raw reader may), and every file naming a contest type is pinned with its operations. The `contest-points` and `days-to-first-answer` measures now read through `contest-measure-reads.ts` (`strapi.documents(UID).findMany` only: the points of given rounds, bounded by `CONTEST_POINTS_PER_ROUND` per round; the answers posted in the window, newest first under the cap, less the points answered before it), and the guard's pin list gains `contest-measure-reads.ts: ["findMany"]` (3 lines, with a comment). The scope is applied by `cycle-times-repository.ts` through its own rounds read. Commit `d3e4bdf1`. Executor decision 2.

**2. [Rule 1 - Bug] The Query Engine called unbound.** Task 3's first run failed `Cannot read properties of undefined (reading 'metadata')`: `const query = strapi.db.query` lost its `this`. Both readers now call `database.query(uid)` on the database. Fixed before the GREEN commit (`ac08f1ba`; the AI draft before its RED).

**3. [Rule 3 - Guard] The AI runs' order and page come before their projection.** Task 4's first pre-commit run failed `iam-write-discipline.unit` (`unresolved-helper` at two calls): the run projection joins `idambox_users` for the starting analyst's display name, and the guard reads a later `.orderBy`/`.offset`/`.limit` on that builder as a helper receiving a user persistence target. The order and page are now set on the base builder and the projection applied last; no guard changed. Commit `2e326f40`.

**4. [Process] Pre-commit runs ran twice** where the first failed (deviations 1 and 3); the verifies of Tasks 1 to 3 ran once, on the committed tree, and passed.

**5. [Process] Task 4's verify ran twice.** Its first run (`21-06-T4-first.log`) passed every test, the guard list and form 17, and failed only its last check, the clean tree, because this summary had been written into the phase folder while it ran. The trailing checks were rerun alone with and without the file (1, then 0), the file was moved out, and the whole verify was rerun on the committed, clean tree (`21-06-T4.log`).

## Executor decisions (pending the pilot's confirmation)

1. **Not recorded in the ageing table.** An open request with no stage row has no recorded stage, so it sits in no stage row: it counts in the table's `total` and, for the team, in `predatingOpen`, and every stage row's `not-recorded` cell is 0. So each cell equals the queue's list for its `stage` and `ageBand` (21-07's equality, D-26), and `ageBand=not-recorded` alone lists exactly `predatingOpen`'s requests. The alternative (the stage derived in code for each unrecorded request, in a `not-recorded` cell of that stage's row) gives cells no SQL filter can open. For 21-08/21-15: the table's rows sum to `total - predatingOpen` (team); the `Not recorded` count is `predatingOpen`, or for Yours `yours.total` less its rows.
2. **The contest reader** (deviation 1).
3. **A completing decision** is a `csrm_risk_decisions` row with a `review_date` whose act is not `void` (17.1 D-36's completing act records the review date, as `COMPLETING_ACT_REVIEW_DATE_SQL` reads it); `days-to-decision` runs from its round's `openedAt` to its `recordedAt`.
4. **Windows.** Episodes and round measures end in `[period start, end of today)` (so an episode ending at today's end is out); time to release uses the throughput's window (`throughputMonths`' first start to its last month's end), so `cycleTimes.timeToRelease` and 21-08's throughput medians read one sample. The trend's reads run to the end of today.
5. **The run target and the later-run rule.** The target is the run's active Risk, else its assessment (its title the request's, an assessment having none), else its questionnaire, else its request. The later-run rule compares the linked Risk (withdrawn or not), else the assessment, questionnaire or request, by identity. `targetReleased` is the release triple on the run's request's assessment.
6. **Counts' median and percentile** use 21-02's `sampleMedian` and `nearestRank` (one decimal, so a count median can read 1.5); `acceptance-rounds` with a `roundOutcome` has a count figure, not a median.
7. **The edit share** reads the `AI_FIELD_SAMPLE_CAP` most recently updated assessments and active Risks with provenance in scope, then the newest `AI_FIELD_SAMPLE_CAP` decided fields among them by `at`; `truncated` is also set when either read meets the cap.
8. **Rows' durations** are served to one decimal; the slowest-first order uses the exact durations (ties: later end, then id).

## For later plans

- **21-07**: `joinLatestStage(connection, query, "r.id")`, then `whereCurrentStage(query, stage)` and `whereAgeBand(query, band, today)`; `projectInStage({ stage, entered_at }, today)`; the queue's totals equal `queueAgeing`'s cells for the same numeric viewer id. Select `ls.stage` and `ls.entered_at` for the projection.
- **21-08**: `timeToReleaseSample(connection, { periodStart, periodEnd, scope, assessmentType? })` with the throughput's `months[0].start` and last `end` for both medians (`assessmentType` `null` is the Not set row); `createCycleTimesRepository(strapi).cycleTimes({ today, period, scope, viewerId })` (`viewerId` from `reviewQueueViewer(ctx.state).id`); the report's `history` is `{ recordedFrom, predatingOpen }`, its `queueAgeing` `{ team, yours }`.
- **21-10**: `stageRecords`, `roundMeasureRecords`, `trendPointRecords` and `aiRunRecords` return the whole list (the records route paginates `rows` for the first three; `aiRunRecords` takes `page` and `pageSize` and paginates itself). `trendPointRecords` takes `rating` `"notRated"` for the route's `not-rated`.
- **21-14 / 21-15**: `createAiAssistanceRepository(strapi).aiAssistance({ today, period })` and `.failedRunCount({ today })`; `queueAgeing({ today, viewerId, scope: {} })` served whole as `DashboardQueueAgeing`.
- **Tests**: `tests/helpers/insight-fixtures.ts` (`injectedToday`, `mountedModule`, the writers, `numericIdOf`); isolate fixtures by a division read as the scope.
- **Guards**: a new reader of `csrm_contest_points`/`csrm_contest_entries` belongs in `contest-measure-reads.ts` or needs its own pin; a builder that joins `idambox_users` takes no call after the join.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register: T-21-13 (`AI_RUN_ROW_COLUMNS` names no content column; the seeded-content test over the records, the report and a proposal-outcome list), T-21-14 (status predicates and `applyActiveRisk` on every read; scope-exclusion cases in each test file), T-21-15 (every read capped, id lists chunked, Not available over the trend's caps), T-21-B1 (the named constructs only; each verify's grep), T-21-SC (no package).

## Commits

| Commit | Kind | Subject |
|---|---|---|
| `3887303d` | RED | test(21-06): expect stage statistics and their records from recorded episodes |
| `ce573d38` | GREEN (tracer) | feat(21-06): compute stage times and their slowest episodes from the stage history |
| `fa01f83a` | RED | test(21-06): expect round measures, time to release and queue ageing |
| `d3e4bdf1` | GREEN | feat(21-06): compute round measures, time to release and queue ageing |
| `517c36ed` | RED | test(21-06): expect the month-end residual trend and its point records |
| `ac08f1ba` | GREEN | feat(21-06): compute open released risks by residual rating at each month end |
| `586ac9d0` | RED | test(21-06): expect failed AI runs with recovery and no run content |
| `2e326f40` | GREEN | feat(21-06): read failed AI runs, their recovery and AI assistance health |
| (this file) | docs | docs(21-06): complete the stage, trend and AI reads plan |

## TDD Gate Compliance

Each task has a `test(21-06)` RED commit that failed for its stated reason (tsc: the repository or its new members missing), followed by its `feat(21-06)` GREEN commit whose pre-commit run and verify passed. No refactor commit was needed.

## Self-Check: PASSED

Every created file exists; the eight task commits exist; every verify log's last line is `EXIT=0` (`21-06-T1.log` to `21-06-T4.log`); the tree was clean after each commit and for each verify run.
