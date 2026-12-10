---
phase: 21-management-dashboards-and-metrics
reviewed: 2026-12-05T05:29:03Z
depth: deep
diff_range: 4d34e541b57fb301bf488a64e21aa48496519ef7..HEAD (csrm, reviewed at 392499e31)
files_reviewed: 134
files_reviewed_list:
  - apps/backend/src/api/csrm-analyst-insight/controllers/dashboard.ts
  - apps/backend/src/api/csrm-analyst-insight/controllers/reports.ts
  - apps/backend/src/api/csrm-analyst-insight/operations.ts
  - apps/backend/src/api/csrm-analyst-insight/routes/report-records.ts
  - apps/backend/src/api/csrm-analyst-insight/services/ai-assistance-repository.ts
  - apps/backend/src/api/csrm-analyst-insight/services/contest-measure-reads.ts
  - apps/backend/src/api/csrm-analyst-insight/services/cycle-times-repository.ts
  - apps/backend/src/api/csrm-analyst-insight/services/dashboard-summary.ts
  - apps/backend/src/api/csrm-analyst-insight/services/report-definitions.ts
  - apps/backend/src/api/csrm-analyst-insight/services/report-query.ts
  - apps/backend/src/api/csrm-analyst-insight/services/report-records.ts
  - apps/backend/src/api/csrm-analyst-insight/services/report-repository.ts
  - apps/backend/src/api/csrm-analyst-insight/services/risk-trend-repository.ts
  - apps/backend/src/api/csrm-assessment-request/controllers/csrm-assessment-request.ts
  - apps/backend/src/api/csrm-assessment-request/services/collection-scope.ts
  - apps/backend/src/api/csrm-assessment-request/services/my-requests.ts
  - apps/backend/src/api/csrm-assessment-request/services/request-workflow.ts
  - apps/backend/src/api/csrm-assessment-request/services/review-queue-repository.ts
  - apps/backend/src/api/csrm-assessment/services/acceptance-rounds.ts
  - apps/backend/src/api/csrm-assessment/services/assessment-workflow.ts
  - apps/backend/src/api/csrm-assessment/services/response-rounds.ts
  - apps/backend/src/api/csrm-questionnaire/services/questionnaire-governance-workflow.ts
  - apps/backend/src/api/csrm-questionnaire/services/questionnaire-workflow.ts
  - apps/backend/src/api/csrm-risk/controllers/csrm-risk.ts
  - apps/backend/src/api/csrm-risk/operations.ts
  - apps/backend/src/api/csrm-risk/routes/risk-heat-map.ts
  - apps/backend/src/api/csrm-risk/services/risk-register-query.ts
  - apps/backend/src/api/csrm-risk/services/risk-register.ts
  - apps/backend/src/api/csrm-stage-transition/content-types/csrm-stage-transition/schema.json
  - apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json
  - apps/backend/src/bootstrap/seed-management-metrics.ts
  - apps/backend/src/bootstrap/seed-plan.ts
  - apps/backend/src/csrm/conflict-reasons.ts
  - apps/backend/src/csrm/exports/export-views.ts
  - apps/backend/src/csrm/exports/report-tables.ts
  - apps/backend/src/csrm/insights/ai-run-groups.ts
  - apps/backend/src/csrm/insights/heat-map-fold.ts
  - apps/backend/src/csrm/insights/insight-constants.ts
  - apps/backend/src/csrm/insights/report-math.ts
  - apps/backend/src/csrm/insights/stage-statistics.ts
  - apps/backend/src/csrm/insights/trend-as-at.ts
  - apps/backend/src/csrm/insights/working-days.ts
  - apps/backend/src/csrm/stage-history/stage-causes.ts
  - apps/backend/src/csrm/stage-history/stage-derivation.ts
  - apps/backend/src/csrm/stage-history/stage-facts.ts
  - apps/backend/src/csrm/stage-history/stage-history-read.ts
  - apps/backend/src/csrm/stage-history/stage-recorder.ts
  - apps/backend/src/index.ts
  - apps/backend/src/policies/csrm-authorization.ts
  - apps/csrm/app/(app)/app/reports/(report-index)/page.tsx
  - apps/csrm/app/(app)/app/reports/[reportKey]/page.tsx
  - apps/csrm/app/(app)/app/reports/[reportKey]/records/page.tsx
  - apps/csrm/src/components/csrm/column-choice-storage.ts
  - apps/csrm/src/components/csrm/kpi-tile-trend.tsx
  - apps/csrm/src/components/csrm/risk-trend-chart.tsx
  - apps/csrm/src/features/analyst-dashboard/analyst-dashboard-presentation.ts
  - apps/csrm/src/features/analyst-dashboard/analyst-dashboard-schema.ts
  - apps/csrm/src/features/analyst-dashboard/analyst-dashboard.tsx
  - apps/csrm/src/features/home/requestor-home-presentation.ts
  - apps/csrm/src/features/reports/leadership-view.tsx
  - apps/csrm/src/features/reports/report-access.ts
  - apps/csrm/src/features/reports/report-presentation.ts
  - apps/csrm/src/features/reports/report-schema.ts
  - apps/csrm/src/features/reports/report-service.ts
  - apps/csrm/src/features/risks/risk-domain.ts
  - apps/csrm/e2e/management-metrics.spec.ts
  - apps/backend/tests/stage-statistics.unit.test.ts
  - apps/backend/tests/report-records.integration.test.ts
  - "(plus a pattern scan of the remaining 66 production web files and 107 test files in phase21-files.txt)"
findings:
  critical: 0
  high: 0
  medium: 5
  low: 10
  info: 6
  warning: 15
  total: 21
status: issues_found
---

# Phase 21: Code Review Report

**Reviewed:** 2026-12-05T05:29:03Z
**Depth:** deep (backend traced end to end; web read at the presentation and service seams and pattern-scanned)
**Diff:** `git diff 4d34e541b..HEAD`, the 245 non-generated files in `phase21-files.txt` (134 production, 111 test). HEAD moved to `392499e31` while the review ran; the findings cite that tree.
**Status:** issues_found

## Severity scale

| This review | gsd tier | Meaning |
|---|---|---|
| Critical | critical | Security hole, data loss, or a wrong published figure on the main path |
| High | warning | Wrong behaviour that users will hit, or an authorisation gap |
| Medium | warning | Wrong behaviour on a reachable but narrower path, or a breach of a binding decision (D-26 figure equals list) |
| Low | warning | Robustness, a rare edge case, or a test-reliability problem |
| Info | info | Maintainability; nothing breaks |

## Summary

The core of the phase holds up when traced:

- **Authorisation.** Both new routes (`GET /v1/reports/:reportKey/records` and `GET /v1/risk_heat_map`) have `csrm-app-enabled` plus `csrm-authorization` with the insight or register scope. Both are in `SERVICE_IDENTITY_REFUSED_OPERATIONS`. The heat map is also in `HUMAN_ANALYST_ONLY_OPERATIONS`.
- **The AI run read.** It is required for the `ai-assistance` read, its records and its export, through the route's `:reportKey`. Koa's `ctx.params` is copied onto the policy context by `createPolicyContext`, so the param is present when the policy runs. The dashboard computes failed runs only when `analystInsightRunRead` holds.
- **The catalogue.** Both copies are identical. The two new Functions are granted to `role.security_analyst` only.
- **The Requestor's `inStage` projection.** It is read through `ownedRequests(connection, requestorId)`, so no other person's request leaks.
- **Raw SQL.** Every raw fragment interpolates only server constants: column maps, `checkedAlias`, `TREATMENT_GOVERNING_DATE_SQL`. Every value is bound. No injection was found.
- **The pure math is correct.**
  - The nearest-rank percentile uses `toFixed(9)`, so the rank is not thrown off by floating point.
  - The median has the right even and odd split.
  - `workingDayCutoff` and `workingDaysBetween` are monotone and bounded.
  - The band predicates bind UTC-midnight `Date`s, which match `projectInStage`'s calendar-date rule.
  - The as-at fold uses half-open month ends.
- **Widget isolation.** The dashboard's three new reads are started with their own `.catch`, so they neither poison `Promise.all` nor cause an unhandled rejection. The leadership view uses `Promise.allSettled`.
- **Dev fixture.** It is gated by `csrmUatFixturesEnabled()`.

The defects are at the edges:

- one stage-entry timestamp that can precede its predecessor;
- a Requestor-facing sentence that misattributes time;
- an unvalidated provider label that breaks a class of drill-down links;
- a heavy fan-out of concurrent queries behind the leadership view and the cycle-times report;
- a set of D-26 equalities that hold only below the read caps or with consistent data.

No Critical or High findings.

## Medium

### MD-01: The draft-persist stage row is stamped with the job's start, so it can precede the row before it

**File:** `apps/backend/src/api/csrm-assessment/services/assessment-workflow.ts:1514`, `:1530-1535`; `apps/backend/src/csrm/stage-history/stage-recorder.ts:99-108`

**Issue:** `generatedAt` is read before `provider.generate(built)`, which is the provider round-trip and can take minutes. It is then passed to `withStageRecording` as the stage row's `enteredAt`.

The recorder writes a row in this act only in ruling 10's race: the answers are returned to draft while the job runs (a `questionnaire` row at T1), and the persist then moves the request back to `drafting`. When T1 is later than `generatedAt`, the new `drafting` row (sequence n+1) has `enteredAt` before row n:

- the `questionnaire` episode is negative, and `elapsedDaysSample` silently drops it (`stage-statistics.ts:58`);
- the `drafting` episode is inflated by T1 − `generatedAt`.

The recorder has no monotonic guard, so any act whose `at` lags the latest row corrupts episode order in the same way.

**Fix:** Stamp the row with the commit-time instant, and clamp in the recorder:

```ts
// assessment-workflow.ts, inside the transaction, after lockAssessmentRequest
const persistedAt = new Date();
return withStageRecording(strapi, { ..., at: persistedAt }, async () => { ... generatedDate: generatedAt ... });

// stage-recorder.ts: readLatest also returns enteredAt; never append a row that precedes the latest one
const enteredAt = latest && latest.enteredAt.getTime() > input.at.getTime() ? latest.enteredAt : input.at;
```

Add an integration test for the ruling-10 race that asserts `enteredAt` is non-decreasing by `sequence`.

### MD-02: "With the Security Analyst for N days" counts time other people held the request

**File:** `apps/csrm/src/features/home/requestor-home-presentation.ts:484-487`; `apps/backend/src/api/csrm-assessment-request/services/my-requests.ts:345`

**Issue:** `withSecurityAnalystFor` prints `inStage.calendarDays` whenever `holder === 'analyst'`. The stage and the holder are decided independently:

- the holder comes from the lifecycle, which follows responses and decisions;
- the stage comes from the stage history, which follows round open and close.

Two concrete cases put the request with the analyst while its stage began when the round opened:

- an open response round whose responses are all submitted (`my-requests.ts:42`: "the holder follows its responses");
- an open acceptance round whose risks are all decided (17.1 D-49).

The Requestor then reads, for example, "With the Security Analyst for 12 days", when the risk owners held it for 11 of them. The figure is published to a first-line user (D-17) and is wrong.

**Fix:** Use the stage time only when the stage itself is held by the analyst:

```ts
const ANALYST_STAGES = new Set(['intake', 'drafting', 'rework']);
if (item.holder !== 'analyst' || !item.inStage || !ANALYST_STAGES.has(item.inStage.stage)) return null; // falls back to submitted age
```

A better fix serves the time since the holder became the analyst. Add a unit case for each round state.

### MD-03: Unvalidated AI provider labels break the "Runs by operation and provider" links

**File:** `apps/backend/src/api/csrm-analyst-insight/services/report-query.ts` (`AI_RUN_PROVIDER_PATTERN = /^[a-z0-9._-]{1,64}$/`); `apps/csrm/src/features/reports/report-schema.ts:486`; `apps/csrm/src/features/reports/report-presentation.ts:628`; `apps/backend/config/ai.ts:5`

**Issue:** `providerName` on a run is the configured `CSRM_AI_PROVIDER_LABEL`. It is free text: nothing validates it, and its default is `openai-compatible`. The report serves the group's `providerName` verbatim, and `aiRunsHref` puts it in `provider=`.

The web schema and Strapi both refuse any label outside `[a-z0-9._-]{1,64}`. So for a deployment labelled `Azure OpenAI`, `OpenAI`, or `ollama:llama3`:

- every count in "Runs by operation and provider" opens the "stale link" refusal (Z1) instead of its list;
- the figure therefore has no equal list, which breaks D-26.

The deterministic providers pass the pattern, so the tests do not catch it.

**Fix:** Pick one of these:

- validate `CSRM_AI_PROVIDER_LABEL` at boot (`ai-config-validation.ts`) against the same pattern and refuse to start otherwise; or
- accept any stored provider name by exact match: a bounded `string.max(200)` in both parsers, bound as a value (the filter is already an exact bound `where`).

Add an integration test with a provider label outside the pattern.

### MD-04: The leadership view and the cycle-times report fan out about 30 concurrent queries each, with large capped reads

**File:** `apps/backend/src/api/csrm-analyst-insight/services/cycle-times-repository.ts:537-549`, `:486-496`; `apps/csrm/src/features/reports/leadership-view.tsx` (`readLeadershipReports`); `apps/backend/src/api/csrm-analyst-insight/services/ai-assistance-repository.ts:430-440`; `risk-trend-repository.ts:161-229`

**Issue:** One `cycleTimes` call issues these concurrently through `Promise.all`:

| Read | Queries |
|---|---|
| Queue ageing: two tables, each with 4 band queries, a not-recorded query and a total | 12 |
| Stage episode reads, each up to 5,001 rows with six joins over a correlated `NOT EXISTS` derived table | 7 |
| Round-measure reads | 6 |
| Acceptance-outcome reads | 3 |
| `stageHistoryRecordedFrom` | 1 |

That is about 29 knex queries per call. The Reports index runs it alongside:

- risk-trend: up to 5,000 risks plus 25,000 history rows parsed in Node;
- risk-exposure: about 20 queries, including the heat map's keyset pages;
- ai-assistance: up to 5,000 runs, plus an O(n²) `laterCompletedForTarget` scan (25 million comparisons at the cap).

Strapi's default knex pool is small (max 10). A few concurrent leadership-view loads can therefore queue every other API request behind the pool, and `acquireConnectionTimeout` errors will surface as unrelated 500s. Every export of these reports repeats the work.

**Fix:**

- Serialise the cycle-times read into a few grouped queries. For example, fold the four band counts into one `SUM(CASE WHEN ls.entered_at >= ? ...)` grouped by `ls.stage`.
- Read all seven stages' episodes in one query and partition by `st1.stage` in code.
- Replace `laterCompletedForTarget`'s nested scan with a per-target max-`startedAt` map, which is O(n).
- Add an index on `(csrm_stage_transitions_request_lnk.csrm_assessment_request_id)` with `csrm_stage_transitions.sequence`.
- Consider caching the leadership view per `today`.

### MD-05: Figures served from capped samples do not equal their exact drill-downs (D-26)

**File:** `apps/backend/src/api/csrm-analyst-insight/services/ai-assistance-repository.ts:395-401`, `:376-392`; `apps/backend/src/api/csrm-analyst-insight/services/cycle-times-repository.ts:389-404`

**Issue:** Two families of figures diverge from their lists above the read caps:

- **AI health.** `months[].runs`, `failedOrInterrupted`, `runsInPeriod`, `failureRate` and the per-provider counts are folded from `healthRuns`, which reads at most `AI_HEALTH_RUN_CAP` (5,000) newest runs. Their links open `statusRecords`, which counts exactly in SQL. Above the cap, the oldest months read low (or zero), and each opens a list with a larger total. `truncated` is served, but D-26 requires equality or no link.
- **Days to first answer.** `firstAnswersPostedIn` caps the answers across all scopes before `inScopeRound` narrows them to the analyst's scope. A scoped report can lose in-scope answers to out-of-scope ones under the cap.

**Fix:** For each figure:

- when `truncated` is true, drop the link (`href: null`) and show "Not available" for month rows outside the read; or
- compute the month and group counts with SQL `COUNT ... GROUP BY` over `started_at` buckets (bound `Date`s, as the throughput months do), keeping the fold for outcomes only.

For first answers, join the scope before the cap: read the in-scope round ids first, then filter the entries by `point.round.documentId $in`.

## Low

### LW-01: Dashboard widget failures are swallowed without a log

**File:** `apps/backend/src/api/csrm-analyst-insight/services/dashboard-summary.ts` (`readFailedAiRuns(...).catch(() => null)`, `readQueueAgeing(...).catch(() => null)`, `readReviewsDue(...).catch(() => null)`)

**Issue:** Isolation is correct, but the error is discarded. A broken query, such as a schema drift on `csrm_stage_transitions`, shows as a permanently "unavailable" widget with nothing in the logs.

**Fix:** `.catch((error) => { strapi.log.warn("CSRM dashboard widget read failed", { widget: "queueAgeing", error: error instanceof Error ? error.name : "unknown" }); return null; })`. Log no record content.

### LW-02: The trend's candidate filter and the stage-time first-intake rule can misplace pre-deployment requests

**File:** `apps/backend/src/csrm/stage-history/stage-history-read.ts:246-254`; `apps/backend/src/api/csrm-analyst-insight/services/cycle-times-repository.ts:230-243`

**Issue:** D-11 takes time to release from the first `intake` row, else from `submittedDate`. A request submitted before deployment has no `intake` row. If its questionnaire is later returned to review, it gains an `intake` row at the return. `first_intake` is then the return instant, not the submission:

- the time to release is understated;
- the request is not counted in `submissionFallbackCount`.

**Fix:** Take `first_intake` only when it is the request's sequence-1 row. Otherwise use `submitted_date`. Or use the earlier of the two values in code.

### LW-03: The trend ignores a closure written without a row after a reopen

**File:** `apps/backend/src/csrm/insights/trend-as-at.ts:95-111`

**Issue:** If a risk has a `risk-reopened` row and later gains a `closureDate` through a path that writes no history row (legacy or import), `closedAt` returns false for every later instant, because `latestBefore` is the reopen. The live register says the risk is closed, so the fold and the register disagree at "now".

**Fix:** After `latestBefore` says the risk is open, also treat it as closed when `risk.closureDate` is set and its UTC day is after `latestBefore.at` and before the instant.

### LW-04: The position filter's SQL `TRIM` differs from JavaScript `trim()`

**File:** `apps/backend/src/api/csrm-risk/services/risk-register.ts:799-813` vs `apps/backend/src/csrm/risk-scale.ts:182`

**Issue:** `readScaleValue` trims all Unicode whitespace (tab, newline, NBSP). `LOWER(TRIM(col))` removes spaces only. A stored `"Likely\t"` counts in the heat map's Likely cell, but the cell's register link lists it under `not-on-scale`, so the figure and the list differ (D-26).

**Fix:** Normalise stored positions on write and in a one-off migration, or make the fold trim spaces only, to match SQL.

### LW-05: The queue reads the clock separately for count, page and hydrate

**File:** `apps/backend/src/api/csrm-assessment-request/controllers/csrm-assessment-request.ts:192-195`; `apps/backend/src/csrm/exports/export-views.ts:510`

**Issue:** `repository.count`, `selectPage` and `hydrate` are each called without `today`, so `todayOf` reads `new Date()` three times. Across UTC midnight, the `ageBand` filter used for the total and the one used for the page can differ, and the "In stage" days can be computed for another day. The export pipeline passes `today` to count and select but not to `hydrate`.

**Fix:** Read `const today = utcToday(new Date())` once in the controller and pass it to all three. Pass it to `hydrate` in `export-views.ts:510` as well.

### LW-06: The web derives "Not recorded" as total minus rows, which is not the server's not-recorded predicate

**File:** `apps/csrm/src/features/reports/report-presentation.ts:893-907`; `apps/backend/src/csrm/exports/report-tables.ts` (`cycleTimesRows`)

**Issue:** The backend counts not-recorded as `ls.request_id IS NULL`. The web and the export compute `total - Σ rows`. A request in the open bucket whose latest row is outside `OPEN_REQUEST_STAGES` (inconsistent data, or a future act that bypasses the recorder) lands in the web's Not recorded figure. The `ageBand=not-recorded` list never contains it. The Over-10 tile has the same problem: it sums the stage rows, but its link has no stage filter.

**Fix:** Serve `notRecorded` per table from `ageingTable`; it is already computed. Render that value, and assert server-side that `Σ rows + notRecorded === total`.

### LW-07: The served report definitions are not filtered by the run read, contrary to the leadership view's stated contract

**File:** `apps/backend/src/api/csrm-analyst-insight/controllers/reports.ts:103-107`; `apps/csrm/src/features/reports/leadership-view.tsx` (`readLeadershipReports` comment)

**Issue:** `list` returns every definition. The leadership view says "an analyst without a report's underlying read is never sent to it", but an analyst without Phase 12's run read gets the `ai-assistance` card and a guaranteed 403 section.

**Fix:** In `list`, omit `ai-assistance` unless `ctx.state.csrmAuthorization.analystInsightRunRead === true`. Add a matrix test.

### LW-08: Stage history has no uniqueness or required request at the database

**File:** `apps/backend/src/api/csrm-stage-transition/content-types/csrm-stage-transition/schema.json`

**Issue:** Nothing enforces one row per `(request, sequence)` or a non-null `request`. D-01 says the request is required. The append rule relies wholly on the in-process lock plus `FOR UPDATE`.

If two rows ever share the latest `sequence`:

- `latestStageRows` returns both;
- the queue's left join duplicates the request;
- `selectPage` returns duplicate ids while `count` (distinct) does not.

**Fix:**

- Add a unique index on `(csrm_stage_transitions_request_lnk.csrm_assessment_request_id, sequence)` through a migration, or a `sequence`/`request` composite guard in the recorder.
- Mark `request` as required in the recorder's own validation.

### LW-09: The records integration test reads its own clock at module load

**File:** `apps/backend/tests/report-records.integration.test.ts:31`

**Issue:** `const today = utcToday(new Date())` is fixed at import, while the server route reads its own clock per request. A run that crosses UTC midnight, or a month start for the trend-point tests, fails `RECORDS_SCOPE` and the point assertions.

**Fix:** Inject the clock into the route under test, or recompute `today` per test and retry once when it changed between seeding and request.

### LW-10: The E2E journey mutates shared fixture state and accepts both outcomes

**File:** `apps/csrm/e2e/management-metrics.spec.ts:330-335`

**Issue:** The SC4 test picks up the fixture's "unassigned drafting" request and asserts `pickUp.or(held)`. After the first run, the fixture is no longer unassigned. Other specs or later runs that rely on it being pickable become order-dependent, and the assertion cannot detect a regression in pick-up.

**Fix:** Have the seed's start-time reconcile clear the drafting request's assignee, or create a per-run request, and assert the pick-up button strictly.

## Info

### IN-01: Production helpers used only by tests

**File:** `apps/backend/src/csrm/insights/stage-statistics.ts:94-113` (`pairEpisodes`); `apps/backend/src/csrm/insights/ai-run-groups.ts:96-116` (`inFailedWindow`, `groupRunsByJob`)

**Issue:** None of these is called from production code. `pairEpisodes` re-implements the SQL `sequence + 1` self-join in JavaScript, so the two can drift unnoticed.

**Fix:** Move them into test helpers, or use `pairEpisodes` in the oracle test against `readStageEpisodes`.

### IN-02: `wholeCount` exists six times

**File:** `report-math.ts:109`, `stage-history-read.ts:84` (`wholeCountOf`), `ai-assistance-repository.ts:215`, `risk-trend-repository.ts:95`, `dashboard-summary.ts`, `report-repository.ts`

**Issue:** They are identical apart from the error class.

**Fix:** Export one from `report-math.ts` that takes an error factory.

### IN-03: `IN_SCOPE_REQUEST_STATUSES` is redefined in three modules

**File:** `stage-history-read.ts:168`, `cycle-times-repository.ts:159`, `ai-assistance-repository.ts:67`

**Issue:** D-25's review scope should have one definition.

**Fix:** Export one constant from `collection-scope.ts`.

### IN-04: Chunk constants are reused for unrelated bounds

**File:** `apps/backend/src/api/csrm-analyst-insight/services/ai-assistance-repository.ts:363`; `apps/backend/src/api/csrm-risk/services/risk-register.ts` (heat-map keyset page)

**Issue:** `TREND_ID_CHUNK` (the trend's history id bound) also sizes the recovery `OR` groups and the heat-map keyset pages. Tuning the trend would silently change the other two.

**Fix:** Name each bound separately in `insight-constants.ts`.

### IN-05: Every request edit now runs through the stage recorder

**File:** `apps/backend/src/api/csrm-assessment-request/controllers/csrm-assessment-request.ts:360-388`

**Issue:** Every analyst field edit runs under the request lock and the recorder, labelled `cause: "request-submitted"`. The recorder loads the full facts twice (questionnaire with all questions, plus two round lookups) for edits that cannot change the stage. If one ever did change it, the row would carry the wrong cause.

**Fix:** Wrap in the recorder only when `input.requestStatus === "submitted"`, or pass a cause that names the edit.

### IN-06: The cycle-times type-row narrowing hides its null mapping

**File:** `apps/backend/src/api/csrm-analyst-insight/services/cycle-times-repository.ts:226`

**Issue:** In `input.assessmentType === undefined ? released : assessmentsInScope(released, { assessmentType: input.assessmentType ?? "none" })`, the `?? "none"` maps a `null` type ("Not set") to `none`. That is correct, but easy to misread as dead code.

**Fix:** Write `toScopeType(type)` explicitly, as `report-repository.ts`'s `releasedOfType` does.

---

_Reviewed: 2026-12-05T05:29:03Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: deep_
