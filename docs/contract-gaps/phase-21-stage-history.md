# Phase 21: Stage History and Management Metrics

Written on 2026-12-03 by plan 21-01, from `21-CONTEXT.md` D-01 to D-20 and D-25 to D-29 with its Orchestrator Confirmations (2026-10-01), `21-RESEARCH.md` R1 to R8, R10 and R11, and 21-PLAN-CHECK iteration 2 (2026-12-03) with its rulings 4, 5, 6, 9, 10 and 12 to 17, each flagged for the pilot's confirmation. The AI job history is in `docs/contract-gaps/phase-21-ai-job-history.md` (record 2). Nothing here is built before the pilot's approval below (G-6).

## Gap

The frozen CSRM JDL has no history entity, and no dated record of the stages a request passes through survives the acts that move it:

- a return to draft clears `submittedDate` and leaves no trace of the earlier submission (`docs/contract-gaps/phase-07-derived-insights.md`, item 2; `phase-06.1-revert-audit-facts.md` keeps the latest reversal only);
- a return to review clears the questionnaire's `releasedAt` (`phase-06.8-questionnaire-governance-facts.md`);
- answer submission times live inside each answer's JSON envelope;
- Phase 17 keeps the assessment's stage derived and never stored as a status (17 D-05), so nothing records when a request entered it.

UAT-059 and `REPORT.md` §4 need entry times: the median and 90th-percentile time per stage with the slowest items, queue ageing in working days, and time to release from the first submission. The round records of Phases 17, 17.1 and 17.2 date their rounds, but before the first round the entry times are overwritten or absent (D-05), so stage times cannot be derived on read.

## Approved Compatibility Extension

One new content type, `CsrmStageTransition` (D-01; F-W4): one immutable row per stage a request enters.

- UID `api::csrm-stage-transition.csrm-stage-transition`, collection `csrm_stage_transitions`, displayName `CSRM Stage Transition`, singular `csrm-stage-transition`, plural `csrm-stage-transitions`, `"draftAndPublish": false`.
- It ships as its content-types folder alone (`apps/backend/src/api/csrm-stage-transition/content-types/csrm-stage-transition/schema.json`), with no controller, service or route file, the form of Phase 17's `csrm-assessment-round` and 17.1's `csrm-risk-decision`, so no route mounts (17 D-02) and a `GET` of its plural path answers 404.

| Attribute | Type | Meaning |
| --- | --- | --- |
| `request` | many-to-one `api::csrm-assessment-request.csrm-assessment-request`, unidirectional, required in code | The request whose stage this row records. |
| `stage` | string, required, maxLength 32 | The stage entered, one of the closed vocabulary below. The vocabulary lives in code (Phase 16's `kind` precedent), so Phase 22's `manual-start` cause needs no schema change. |
| `enteredAt` | datetime, required | The act's own instant, never the clock. |
| `enteredBy` | many-to-one `api::idambox-user.idambox-user`, unidirectional | The actor of the act; null only for a system act, of which this phase has none. |
| `cause` | string, required, maxLength 64 | The act, one of the closed `STAGE_CAUSES` below, closed in code. |
| `round` | many-to-one `api::csrm-assessment-round.csrm-assessment-round`, unidirectional, optional | The round the act opened, closed or completed. |
| `sequence` | integer, required, min 1 | Per request, gap-free, assigned under the request row lock. |

Expected link tables: `csrm_stage_transitions_request_lnk` (`csrm_stage_transition_id`, `csrm_assessment_request_id`), `csrm_stage_transitions_entered_by_lnk` and `csrm_stage_transitions_round_lnk`. 21-03's boot test records the executed names, and a difference is recorded in its summary.

The stage is derived and never stored on the request (17 D-05); the rows record when each derived stage was entered. The relations are unidirectional, so `CsrmAssessmentRequest`, `IdamBoxUser` and `CsrmAssessmentRound` gain no attribute. 21-03 alone regenerates and commits `apps/backend/types/generated/contentTypes.d.ts` with this schema (form 10; ruling 7).

## The Stage Vocabulary and Its Derivation

`REQUEST_STAGES` (D-06), closed and owned by the contract; `OPEN_REQUEST_STAGES` are the first six.

| Stage | The request is | With |
| --- | --- | --- |
| `intake` | submitted, its questionnaire not released (or returned to review) | Security Analyst |
| `questionnaire` | waiting for answers to a released questionnaire | Requestor |
| `drafting` | past submitted answers, no round ever opened | Security Analyst |
| `response` | in an open response round | Requestor and risk owners |
| `rework` | between rounds, after a round closed, was recalled or was returned | Security Analyst |
| `acceptance` | in an open acceptance round | risk owners and executive approvers |
| `returned-to-draft` | a draft again after a submission (06.1) | Requestor |
| `released` | released (`approved` or `closed`, 17.1 D-45; G-13) | terminal |

One pure function derives the stage from the facts the lifecycle already reads, first match wins (21-RESEARCH R1):

1. `requestStatus` `draft`: `returned-to-draft` when `revertedAt` is set, otherwise no stage (a never-submitted draft has no row);
2. released (`approved` or `closed`): `released`;
3. with an assessment: Phase 17's built `deriveAssessmentStage({ released, responseRoundOpen, acceptanceRoundOpen, sharedWithParticipantsAt })`, mapped `released-for-response` to `response`, `awaiting-acceptance` to `acceptance`, `with-security-analyst` to `rework`, and otherwise `drafting`. The function calls it rather than restating it, so 17.1's and 17.2's widenings reach the history unchanged;
4. submitted answers: `drafting`;
5. a released questionnaire: `questionnaire`;
6. otherwise `intake`.

The edge cases, each a unit-test row:

- **A questionnaire returned after release.** Return to review needs the request in `submitted` or `questionnaire-in-progress` and no assessment, and drafts the submitted answers in the same transaction, so it moves `questionnaire` or `drafting` back to `intake` and can never happen after a round. A re-release gives a second `questionnaire` episode; samples count both and never merge them.
- **A recall with no earlier response round.** Submit final assessment sets the gate when no round ever did (17.1 D-21), so after the recall the stage is `rework`, as after any closed round: the gate is set exactly when some round was ever opened.
- **A resubmitted returned draft.** `revertedAt` stays set, but rule 1 applies to `draft` only, so it reads `intake` again; time to release runs from its first `intake` row.
- **A closed request** reads `released` (G-13), as does a legacy assessment released before Phase 17 with no gate.
- **An acceptance round in which every risk is decided** stays `acceptance`, although the holder is now the analyst (17.1 D-49): holder changes within a stage are not recorded, and D-10's time to each completing decision measures the decided tail.
- Questionnaire generation and regeneration never change the stage, nor do the acts 21-RESEARCH R2 verified: answer saves, question edits, assessment edits, risk creation, edits, withdrawal, bulk edits and imports, assignment, notes, attachments, response saves and submissions, decisions and approvals, contest points and their answers, and every Phase 20 act. They do not call the recorder.

Labels go through the one status mapping and Phase 19's label vocabulary (the G-13 seam).

## The Recorder, the Acts and the Lock Order

**The recorder** (D-07): `withStageRecording(strapi, { requestDocumentId, cause, actorDocumentId, at, roundDocumentId? }, work)` in `apps/backend/src/csrm/stage-history/stage-recorder.ts`. It:

1. refuses to run outside a transaction (`strapi.db.inTransaction()` false), as 19.1's `notify` does;
2. re-takes the request row lock inside the act's own transaction, in 19.1's `lockRequestRow` shape (`SELECT … FOR UPDATE` on the request row through the query builder, bound to the transaction), never through `withRequestLock`, whose in-process tail is never nested for one request;
3. derives the stage before the act, runs the act, and derives it after;
4. appends one row when the stage after is a stage and differs from the request's latest row or, with no row, from the stage before the act, so a request that predates deployment gets its first row only when its stage really changes and an act that changes nothing writes nothing;
5. writes `enteredAt` as the act's own instant (`at`, the same `Date` the act writes as `submittedDate`, `revertedAt`, `releasedAt`, `openedAt`, `closedAt`, `generatedDate` or `approvalDate`), never the clock, but never before the latest row's `enteredAt` (an act whose instant lags a row that committed while it ran is entered at that row's entry; Phase 21 code review MD-01), and `sequence` as the latest plus one.

The row is written through the Document Service inside the act's transaction, so an act that fails or rolls back leaves no row. If an act ever missed the recorder, the next act repairs the latest row to match the facts, and the oracle test still fails on the miss.

**The thirteen acts** (`STAGE_CAUSES`, D-07; rulings 9 and 10; F-I4). Each calls the recorder inside its own transaction:

| Cause | Act and site | Usual move | `at` | Actor | `round` |
| --- | --- | --- | --- | --- | --- |
| `request-submitted` | the request `PUT` (`prepareRequestorUpdate` setting `submittedDate`) | none or `returned-to-draft` to `intake` | `submittedDate` | the submitter | none |
| `request-returned-to-draft` | `revertRequestToDraft` | `intake` to `returned-to-draft` | `revertedAt` | the reverting actor | none |
| `questionnaire-released` | `releaseQuestionnaire` | `intake` to `questionnaire` | `releasedAt` | the releasing analyst | none |
| `questionnaire-returned-to-review` | `returnQuestionnaireToAnalystReview` | `questionnaire` or `drafting` to `intake` | the act's instant | the actor | none |
| `answers-submitted` | `submitQuestionnaire` | `questionnaire` to `drafting` | the batch's submission instant | the submitter | none |
| `answers-returned-to-draft` | `revertQuestionnaireToDraft` | `drafting` to `questionnaire` | `revertedAt` | the reverting actor | none |
| `assessment-drafted` | the draft persist, `persistAssessmentDraft` | `questionnaire` to `drafting` (see below) | the persist's commit instant, taken after the request lock (MD-01; the assessment's `generatedDate` stays the job's start) | the initiating analyst | none |
| `response-round-opened` | `openResponseRound` | `drafting` or `rework` to `response` | the round's `openedAt` | the opening analyst | the opened round |
| `response-round-closed` | `closeResponseRound` | `response` to `rework` | the round's `closedAt` | the closing analyst | the closed round |
| `final-assessment-submitted` | `submitFinalAssessment` | `drafting` or `rework` to `acceptance` | the acceptance round's `openedAt` | the submitting analyst | the acceptance round |
| `acceptance-round-recalled` | `recallAcceptanceRound`, through `closeAcceptanceRoundAndReopen` | `acceptance` to `rework` | the round's `closedAt` | the recalling analyst | the round |
| `acceptance-round-returned` | send back, `returnAcceptanceRound`, through `closeAcceptanceRoundAndReopen` | `acceptance` to `rework` | the round's `closedAt` | the sending participant | the round |
| `released-and-closed` | release and close, `releaseAssessment` | `acceptance` to `released` | `approvalDate` | the releasing analyst | the completed acceptance round |

- **`assessment-drafted`** (ruling 10; F-B10). The draft persist moves `requestStatus` to `risk-assessment-drafted` and checks only `questionnaire-in-progress`, so answers returned to draft while the draft job ran leave the derived stage at `questionnaire`, and the persist then moves it to `drafting`. In the ordinary path the stage is already `drafting` and the recorder appends nothing. Refused alternative: refusing that persist would change Phase 12's and 15's draft behaviour for a measurement concern.
- **The two early closes** are the public acts `recallAcceptanceRound` and `returnAcceptanceRound`, which share `closeAcceptanceRoundAndReopen`; the shared close receives the cause and the actor from its caller.
- **The `released` row** is written at `approvalDate`, so time to release ends where the release triple says it does (D-11).
- **Phase 22's manual start** (G-20) calls the recorder with a cause `manual-start` that its own record amends into the list. Under the derivation it is a no-op: a manual questionnaire is unreleased, and a manual draft needs submitted answers.

**One lock order** (ruling 9; F-B9; F-I2). Every act takes the request row first, in its own transaction, so the recorder's lock re-takes a row the act already holds and never inverts an order on PostgreSQL:

- the request `PUT`, which 21-03 wraps in `withRequestLock` and re-reads the persisted request inside it (closing today's race of two submits that both pass the `draft` check), and the revert (`withRequestLock`);
- the four questionnaire acts, through `lockQuestionnaireAndRequest`: the request row, then the questionnaire row;
- the draft persist, through `lockAssessmentRequest`;
- the response rounds, through `withRequestLock`;
- Submit final assessment, recall, and release and close, through `withAssignedAnalystAct`: the request lock, then the assessment lock;
- send back, which today runs `returnAcceptanceRound` in `withAssessmentLock` alone. From 21-05 it reads the assessment's request id, then runs its one `withAssessmentLock` inside `withRequestLock`, in `withAssignedAnalystAct`'s order and never through it, and refuses 409 `ASSESSMENT_CHANGED` when the locked assessment's request differs. An assessment without its request keeps its 404 or 409 `ASSESSMENT_RECORD_UNAVAILABLE` under the assessment lock alone. The specification's send-back description states the request-then-assessment order and lists 409 `ASSESSMENT_CHANGED` (21-05; ruling 21). Refused alternative: skipping the recorder's lock in send back would leave an assessment-then-request order that deadlocks on PostgreSQL.

The coverage test enumerates `STAGE_CAUSES` against these thirteen acts, and the oracle test proves the latest row equals the derived stage over fixtures for every path.

## Stage Times, Rounds, Time to Release and Ageing

- **History from deployment** (D-08). History starts when Phase 21 deploys, as Phase 16 D-19's did. Nothing is reconstructed: earlier entry times are partly lost (D-05), and an estimate would pass for a record. An earlier request's open stage reads `Not recorded` in ageing and in the time-in-stage projections, its episodes stay out of stage samples, and each stage figure carries the history line `Stage history recorded from {date}.` with the count of requests that predate it (X-71).
- **Statistics** (D-09). An episode runs from a row to the request's next row. A stage's sample is its episodes that ended within the period (6 or 12 months) on requests whose status is reviewable or released, in the analyst's current scope (D-25), newest first under `THROUGHPUT_SAMPLE_CAP` (5,000) with `truncated`. The median keeps `medianDays`'s definition and its one-decimal rounding. The 90th percentile is the nearest-rank value, shown from `STAGE_PERCENTILE_MIN_SAMPLE` (10) episodes, otherwise null with the sample size (`Not available`, `{k} of 10 needed`). Both are calendar days to one decimal, computed from one sample in the pure domain module over portable reads, with no percentile, date arithmetic or JSON in SQL (R-08-37). `released` has no episode; `returned-to-draft` episodes, ended by resubmission, count for requests now in scope, and the sample note says so.
- **Round measures** (D-10), read straight from the round records of Phases 17, 17.1 and 17.2: response rounds per assessment and the time to each response's submission; acceptance rounds per release, with recalled and returned counts; contest points per acceptance round and the median time to their first answer; and the time from a round's opening to each risk's completing decision (17.1 D-36's completing act). A test proves each round-stage episode starts and ends at its round's `openedAt` and `closedAt`.
- **Time to release** (D-11; Orchestrator Confirmation; F-B17). One definition: from the request's first `intake` row, else its `submittedDate` (counted in `submissionFallbackCount`), to `approvalDate`. The throughput report's overall median and its per-assessment-type median both read it, with the same scope and type narrowing, and gain the 90th percentile (`p90DaysToRelease`) and the sample note; the cycle-times total reads the same function over the same sample. This narrows the throughput median's sample (D-04): a request once returned to draft no longer drops out, because the filter becomes "has an intake row or a submitted date".
- **Ageing** (D-12). The open requests in the review queue by current stage, in bands of `0-2`, `3-5`, `6-10` and `over-10` working days since entering it, plus `not-recorded`. Working days are Monday to Friday over UTC dates with no holiday calendar: entering today gives 0, and entering on a Friday or Saturday gives 1 on the following Monday. The bounds and the week are `AGEING_BAND_BOUNDS` and `WORKING_WEEKDAYS` in `insight-constants.ts`, the one configuration point. Drafts, returned drafts included, never enter ageing or the queue (07 D-29).
- **Slowest items** (D-12; SC3). Each stage's median and 90th-percentile figures open the stage's episode drill-down for the period, slowest first, so its first rows are the slowest items, each opening its request, or its assessment for a round stage. The report also lists `SLOWEST_ITEMS_LIMIT` (5) per stage inline.

## Trend and Heat Map

- **The trend** (D-13). Open released risks by residual rating at the end of each UTC month over 6 or 12 months (default 12), with the current month to date as the partial point. Month-end instants are `throughputMonths(today, period)[m].end`, exclusive. As at an instant, a risk counts when its assessment's `approvalDate` is before it and it is not withdrawn (16 D-14); it is not closed then (Phase 20's `risk-closed` and `risk-reopened` rows decide, and a closure with no row counts from its `closureDate`'s UTC day, never later than today); and its rating is the `to` of its latest `residual-reviewed` row before the instant, otherwise the `from` of its first later one, otherwise the live value. The fold reads typed columns through knex and the history rows through the Query Engine, with JSON parsed in code (21-RESEARCH R6). Over `TREND_RISK_CAP` (5,000) candidate risks or `TREND_HISTORY_ROW_CAP` (25,000) history rows, or on a malformed `changes`, the whole trend is `Not available`, never a partial total (07 D-03). The current point is the register's live count, read by the register's own SQL, and an oracle test proves the fold at now equals it per rating.
- **The trend drill-down** (D-14). The current point opens the register's live filters (released, open, the rating). Each past point opens the trend's drill-down for that month and rating, listing each risk with its rating then and now; no withdrawn row is listed, and the rows equal the point.
- **The heat map** (D-15; F-B11). Risks by likelihood and consequence on the 5 × 5 scale, inherent and residual side by side, as one aggregate on the register repository's own SQL: `applyActiveRisk` and `applyFilters` with a four-column select, paged by `r.id`, so each cell equals its list (D-26). The four position filters join `applyFilters` as bound SQL in the ratings' form. Axes, scores and bands come from the published scale (18 D-20; 17.1 D-58, so Phase 22's configuration reaches it).
- **Not on the scale** (X-69; F-W2). Every stored position is read through 18 D-21's `readScaleValue` (21-02's `scalePosition`). A missing position and an off-scale position both count as not on the scale: one rule for the fold and for the register's `not-on-scale` filter value, tested in both. In SQL it is `col IS NULL OR col NOT IN (…)` over the bound scale labels. Withdrawn risks never count.
- **Decision 13 read with 07 D-19** (D-04; D-16). Plotted charts, the trend among them, are custom SVG with direct labels and a data table; the heat map is a native table with likelihood row headers and consequence column headers, so it is its own data table. Each cell carries its count, its band's icon and label and an accessible name; only §3.6 and §3.14 tokens, and no charting dependency.

## Report Keys, Drill-downs, Filters and Reasons

**Report keys** (D-03; ruling 15). `REPORT_KEYS` keeps the existing four (`risk-exposure`, `treatment-performance`, `assessment-throughput`, `control-effectiveness`) and appends, in plan order: `cycle-times` (21-08; default period 6), `risk-trend` (21-11; period 6 or 12, default 12) and `ai-assistance` (21-14; default period 6). No plan reorders another's; the Reports index's card order follows 21-UI-SPEC. Phase 20's report filters (`assessmentType`, `division`, `businessUnit`) apply to every new key except `ai-assistance`.

**The report export** (F-B16). The report export takes `period` and the scope filters for every key that has them, and Strapi's `reportExportAbout` writes the period line for each; 21-08 drives both from one parameter table, which 21-11 and 21-14 extend.

**Drill-downs** (D-26; 21-RESEARCH R10). `GET /api/v1/reports/{reportKey}/records`, with closed, exact-key, single-valued parameters:

- `risk-trend`: `point` (`YYYY-MM`, a complete month in the period; the current month is the register's link) and `rating` (`Critical`, `High`, `Moderate`, `Low`, `not-rated`);
- `cycle-times`: exactly one of `stage` (every stage but `released`) or `measure` (`response-rounds`, `days-to-response`, `acceptance-rounds` (the releases with their acceptance-round counts; with `roundOutcome` `any`, `recalled` or `returned`, the acceptance rounds of that outcome instead), `contest-points`, `days-to-first-answer`, `days-to-decision`);
- `ai-assistance`: `outcome` (`failed-or-interrupted` default, `failed`, `interrupted`, `completed`, `confirmed`, `edited`, `dismissed-or-rejected`, `lapsed`, `still-proposed`), `operation` (the run vocabulary), `provider` (exact, 1 to 64 of `[a-z0-9._-]`) and `window` (`7d` default, `period`, or a `YYYY-MM` in the period), whose rows and projection record 2 states;
- all: `period`, the key's report filters, `page` and `pageSize` (5, 10, 25 default, 50).

The response is `ReportRecordsResponse { data: { kind: "trend-point" | "stage-episodes" | "round-measure" | "ai-runs", figure, rows }, meta: { pagination, scope: { asAt, period, filters } } }`. One service function returns `{ figure, rows }` for both the figure and its list, so the totals cannot diverge (X-10). A key with no drill-down, or an unknown key, is 404.

**List filters** (D-03 items 5 and 6; D-12, D-15, D-17; rulings 12 and 14; F-W8). Phase 19's rule holds: an export reads as its list.

- **The register** gains `inherentLikelihood`, `inherentConsequence`, `residualLikelihood` and `residualConsequence` (each a served scale label or `not-on-scale`) and `exception` (`yes`). They are ordinary closed register filters, taken by the list, by `/v1/risks/export` (its parameters, its before-image and `export-views.ts`'s chips) and by saved views (`saved-views.ts`, and the web's `register-views.ts`). `exception` means the JDL exemption `isExempted` (column `r.is_exempted`), which the acceptance decision records (`DECISION_ONLY_RISK_FIELDS`), never appetite's `isException(rating)` (ruling 14). The web's `display=heat-map` is a web URL value, never sent to Strapi and never saved (D-08's deferred list).
- **The review queue** gains `stage` (`OPEN_REQUEST_STAGES`; `released`, `returned-to-draft` and unknown values are refused) and `ageBand` (`0-2`, `3-5`, `6-10`, `over-10`, `not-recorded`), the sort key `inStage`, and the row projection `inStage: { stage, enteredAt, workingDays, calendarDays } | null` (spec `RequestInStage`; null reads `Not recorded`). The same projection is served on `GET /api/v1/my_requests` rows (D-17), through the existing owner-scoped read. The queue's export carries `stage`, `ageBand` and `inStage` the same way (the web export schema, `assessment-list-chips.ts`, the export's parameters). The working-day and calendar-day counts come from one Strapi function, so the queue column, the band filter and the Home figure agree.

**Reasons** (D-03 item 7; ruling 13):

- 409 `REQUEST_HAS_STAGE_HISTORY` on the core request delete (below);
- 400 `REPORT_RECORDS_QUERY_INVALID` from the records parser;
- 400 `LIST_FILTER_INVALID` on every register and queue query 400, the new values and the existing ones alike: `RiskRegisterQueryError` and `AssessmentRequestQueryError` gain the reason and their controllers pass it, one refusal shape per list. The two exports keep their reasonless 400s, as their published descriptions say;
- the insight denial keeps its message-only 403 and names no reason: the web shows the permission state on any 403, and the five pinned denials stay unchanged.

**Operations, routes and Functions** (D-02, D-03; rulings 5 and 6). Both in both catalogue copies, granted to `role.security_analyst` only, never to `role.security_analyst_agent` or `role.requestor`, and both in `SERVICE_IDENTITY_REFUSED_OPERATIONS`:

| Operation | Route file | Function and FunctionApi | Notes |
| --- | --- | --- | --- |
| `CSRM_ANALYST_INSIGHT_OPERATIONS.listReportRecords` = `GET:/api/v1/reports/{reportKey}/records` | new `apps/backend/src/api/csrm-analyst-insight/routes/report-records.ts`, added to `INSIGHT_ROUTERS` and `SERVED_INSIGHT_ROUTES` | `function.reports.records_api` (`Report Records API`); `.api.01` `List Report Records` | An insight operation, with the analyst insight scope: `insightOperations` grows by one and the five-insight pins become six at 21-09. |
| `CSRM_RISK_OPERATIONS.heatMap` = `GET:/api/v1/risk_heat_map` | new `apps/backend/src/api/csrm-risk/routes/risk-heat-map.ts` | `function.risk_register.heat_map_api` (`Risk Heat Map API`); `.api.01` `Get Risk Heat Map`; `underlyingRead` the register list | A sibling path of the register list that no `/v1/risks/:riskId` route can capture. Not an insight operation: it joins `HUMAN_ANALYST_ONLY_OPERATIONS` (the literal 73 to 74 at 21-12). |

Both routes name `strategies: ["idambox-keycloak"]` in files lms's 02-07 does not count, so its settings count stays 133. The analyst insight scope additionally requires Phase 12's run read (`GET:/api/v1/ai_runs/{runId}`, `function.ai_runs.read_api`) for the `ai-assistance` key on the report read, its records and its export, and for the dashboard's failed-runs row, which is omitted (never refused) without it. No new IdamBox Role and no new Requestor operation. One catalogue design note, note 20 with the prefix `Phase 21 `, records the two Functions (21-09).

**Report additions** (D-17 to D-20; F-B20, F-B21, F-W22):

- `risk-exposure`: `heatMap`, `exposedInformationAssets`, `riskTypes` and `acceptedReviews`. Its `underAssessment` keeps Phase 20's shape (`{ byResidualRating }`), and the matrix's under-assessment count is the sum of that breakdown, shown in the existing section.
- `treatment-performance`: `dueByTreatmentOwner`, through the one due rule (`treatment-due-state.ts`; G-16), whose by-owner links carry `stage=released&state=open`.
- `assessment-throughput`: `p90DaysToRelease` and the time-to-release sample note.
- `control-effectiveness`: released by default with an `underAssessment` section, settling Phase 11 D-43's deferral for controls; alerts keep their population (07 D-10).
- The dashboard summary: `queueAgeing`, `failedAiRuns` and `reviewsDue`, each omitted on its own failure (07 D-34), with the viewer's own ageing through Phase 13's `assignee=me`.

## Who Reads

Every figure, drill-down, filter and the heat map counts only records in the human Security Analyst's current scopes (D-25; 07 D-14): drafts, requests returned to draft, withdrawn risks (16 D-14) and anything outside the register and review scopes never count; a figure and its list share one definition; and no Phase 21 read exists for any other caller. The Requestor's time in stage rides on the existing owner-scoped reads (D-17).

| Case | API outcome | UI outcome |
| --- | --- | --- |
| A Requestor, risk owner, executive approver or treatment owner calls any new report, drill-down, the heat map, the queue's new filters or Home's analyst additions | 403 (grant) | The permission state on every report, register and queue URL; their Home shows personal figures only |
| A Requestor reads another person's request, or its time in stage | 403 in Strapi, today's matrix convention, unchanged (pilot's correction of 2026-12-03, 21-07 deviation 7: the record first said 404) | Not-found page |
| The service identity calls any Phase 21 read | 403, whatever it holds | Not applicable |
| A human analyst lacking one underlying read | 403 (the insight scope's message-only denial) | The permission state |
| A draft, a request returned to draft, a withdrawn risk or an out-of-scope record | Never counted, listed or drilled into | Not shown |
| An unknown report key, measure, stage, period, band or position value | 400 (closed parser), or 404 for an unknown key | Not applicable |
| Any write to the stage history through a route | No route exists (inventory and matrix) | Not applicable |
| Phase 22's Admin | 403: no analyst grant (decision 1) | The permission state |
| No identity, or no token | The matrix conventions | The sign-in path |

Each new route has a matrix row stating all seven callers (17 D-75).

## Write Discipline

- Only the recorder writes rows, inside the transaction of one of the thirteen acts, appending on change, under the request row lock.
- The development fixture is the one other writer (Orchestrator Confirmation; D-08, D-28; F-W3): `apps/backend/src/bootstrap/seed-management-metrics.ts` (`seedManagementMetrics`, `MANAGEMENT_METRICS_FIXTURE`), behind `csrmUatFixturesEnabled()` (`apps/backend/src/bootstrap/seed-plan.ts`), creates and reconciles the `enteredAt` of its own requests' stage rows by `(request number, sequence)`, and the `occurredAt` of the `residual-reviewed`, `risk-closed` and `risk-reopened` history rows it creates, through the seed path only, never through any API. In the same pass it updates the facts those rows mirror, so the oracle holds.
- Rows are never updated or deleted outside the fixture's reconciliation; a static guard allow-lists only the recorder and the seed file.
- No policy or workflow gate reads the rows (D-05; 16 D-18's posture): they measure, they never decide.
- A request with rows cannot be deleted: the request controller's `delete(ctx)` refuses 409 `REQUEST_HAS_STAGE_HISTORY` when any row exists, after `REQUEST_HAS_ASSESSMENT`, `REQUEST_HAS_NOTES` and `REQUEST_HAS_ATTACHMENTS`, under the same `withRequestLock` (Orchestrator Confirmation; ruling 4). A never-submitted draft has no rows and stays deletable. The specification's core delete description is left untouched, as Phase 16 left it for `REQUEST_HAS_ASSESSMENT`: the refusal is documented by its reason value and this record.
- The rows follow the request's retention.

## What This Extension Does Not Add

- Stored durations: every duration is computed on read.
- A stored stage on the request: the stage stays derived (17 D-05).
- Reconstruction of earlier history (D-08).
- Holder changes within a stage.
- Alert state, acknowledgement or assignment (07 record item 3).
- A route to the rows, or any write operation: only the thirteen acts write.
- A reason on the insight denial.
- Breakdowns by division and business unit beyond Phase 20's filters, per-analyst workload, a holiday calendar, configurable ageing bands, drill-down exports, or a saved heat-map display.

## The Phase 20 Follow-up Amendment

`docs/contract-gaps/phase-20-followup-amendment.md` holds items 1 to 7 and item 9, added by the pilot's ruling of 2026-12-03 (BT-05: 409 `RISK_WITHDRAWN`); there is no item 8. Its placement (ruling 17), as 21-PLAN-CHECK iteration 2's "The Phase 20 follow-up amendment: placement" states it and that record's `## Placement` section repeats it:

| Item | Built in | Why |
| --- | --- | --- |
| 1 (WA-05 (a): confirmed acceptances) | 21-12 (the register filter value and the `Accepted risks` view's filter), 21-15 (the dashboard's Accepted figure and link), 21-16 (the risk-exposure Accepted figures and the new review-state table) | Those plans already change the register query and its view keys and recompute the Accepted figures. Option (a), the end state the pilot's ruling 1 routed here; it supersedes P20-E8's interim. |
| 2 (WA-07: the governing date on `DashboardRiskRow`) | 21-15 | 21-15 edits exactly the dashboard read, its schema and its presentation; the date reads `treatment-due-state.ts` (G-16). |
| 5 (BA-12: the suggestions FunctionApi's wording) | 21-09 | 21-09 already edits both catalogue copies. |
| 9 (BT-05: 409 `RISK_WITHDRAWN` in the treatment acts' and the analyst acts' descriptions) | 21-09 | Description text carried with 21-09's contract commit and its before-images: a published contract says what it refuses. |
| 3 (BT-03: nullable `base.completedAt`) | Phase 22's fresh plan check | No Phase 21 plan touches the treatment acts. |
| 4 (WT-02: serve the reviewer) | Phase 22's fresh plan check | No Phase 21 plan touches the owner read or the risk detail. |
| 6 (WT-12: category, Risk Type, mitigation controls on the owner read) | Phase 22's fresh plan check | Phase 22 builds the configurable lists they read from. |
| 7 (U20-01: earlier reviews) | Phase 22's fresh plan check | No Phase 21 surface. |

Each built item is approved through this record at 21-01's G-6 checkpoint and proven test-first in its plan, which removes the interim code it replaces. The follow-up record's status stays OPEN.

## Audit Semantics and Limitation

The rows are the dated record of the stages a request entered, from deployment on, with the act, the actor and the round that moved it. They are a measurement record, not an authorisation or workflow record: no gate reads them, and the authoritative facts stay where they are (the request's status, the questionnaire's release, the answers, the round records and the release triple). Holder changes within a stage are not recorded. The fixture's reconciliation of its own rows' times is the one, development-only exception to immutability. On SQLite the request row lock is omitted by knex, so the suites prove the serialised outcome only; the lock order is proven on PostgreSQL only (R-08-37).

## Migration

None. The change is additive: Strapi's schema sync creates `csrm_stage_transitions` and its three link tables, and `apps/backend/database/migrations/` stays empty (the 06.1 to 20 precedent). Earlier requests read `Not recorded`. The proof boots a fresh test database; the operator's development database shows the table after the orchestrator's next Strapi start. The content-type freeze check since the base lists exactly the `csrm-stage-transition` schema file, and the generated types change only in `apps/backend/types/generated/contentTypes.d.ts`, committed by 21-03.

## Dated Amendments

Each is one `## Phase 21 amendment (2026-12-03): {title}` section appended after its record's last section, with its own `### Affected Workstreams`, approved with this record. Record 1 makes thirteen; record 2 makes the Phase 12 one:

- `phase-06.1-revert-audit-facts.md`: returns write their stage transitions.
- `phase-06.8-questionnaire-governance-facts.md`: releases and returns write their stage transitions.
- `phase-07-derived-insights.md`: stage history, report keys and drill-downs (items 2 and 7 settled in part; time to release; the control-effectiveness split; item 9's constructs).
- `phase-13-request-assignment.md`: the review queue's stage filters, sort and projection.
- `phase-16-risk-withdrawal-and-history.md`: the development fixture's history times.
- `phase-17-response-rounds.md`: round acts write stage transitions.
- `phase-17.1-acceptance-rounds-and-decisions.md`: submission and recall write stage transitions.
- `phase-17.1-release-and-close.md`: the released transition at approvalDate.
- `phase-17.2-contest-points.md`: send back takes the request lock first and writes its stage transition.
- `phase-18-risk-scales-and-rating-override.md`: the heat map and the position filters read the scale.
- `phase-18-saved-views.md`: the register's position and exception filters.
- `phase-19-exports-and-export-log.md`: the new report keys' exports and the lists' export parity.
- `phase-20-treatment-tracking.md`: report scope filters on the new keys, the trend's reads and the follow-up placement.
- `phase-12-ai-run-record-and-provenance.md` (record 2): persisted job history.

## Affected Workstreams

`apps/backend` is shared by every workstream (`.planning/PROJECT.md`, "GSD Workstreams", "The shared backend"): `csrm` (`apps/csrm`), `lms` (`apps/lms`), `iam` (a platform workstream with no application: the midPoint identity engine and Strapi SCIM) and `demo` (a platform workstream; its showcase scenarios under `apps/csrm/e2e/showcase/`).

The four greps, each run on 2026-12-03 from the repository root at `7f275b0c` (the base plus the base's record commit and this plan's direction commit only, so its code equals the base's):

- **Grep A**, the shared files Phase 21 changes:
  - `grep -rlE "csrm-authorization|idambox-csrm-role-function-api-catalogue|served-operations|specification\.json|strapi-http-harness|contract-catalogue|lms-transport-identity|authorization-matrix|contentTypes\.d\.ts" .planning/workstreams/iam/` printed 34 files (exit status 0).
  - The same pattern over `.planning/workstreams/lms/` printed 204 files (exit status 0).
  - The same pattern over `.planning/workstreams/demo/` printed nothing (exit status 1).
- **Grep B**, Phase 21's own names: `grep -rlE "csrm-stage-transition|csrm_stage_transitions|withStageRecording|risk_heat_map|report-records|PHASE21_CONTRACT_DELTA|phase21-contract-before|phase-21-" .planning/workstreams/iam/` printed nothing (exit status 1), and the same pattern over `.planning/workstreams/lms/` and `.planning/workstreams/demo/` printed nothing (exit status 1 each).
- **The direct callers** outside `apps/csrm` and `apps/backend/src/api/csrm-*`: `git grep -lE "api/v1/(risk_heat_map|reports/[^ ]*/records)|csrm-stage-transition" -- apps packages docker scripts ':!apps/csrm' ':!apps/backend/src/api/csrm-*'` printed nothing (exit status 1).
- **The showcase's reads of the labels Phase 21 changes:** `grep -rlE "Time to release|Over 10 days|Under assessment|In stage|Heat map" apps/csrm/e2e/showcase/` printed nothing (exit status 1).

No other workstream names a Phase 21 name (grep B), and no direct caller names a Phase 21 path, so nothing here is a stop.

Each position, for the pilot's approval:

1. **Who reads what.** `csrm` is the only workstream whose application reads the stage history, the new report keys, drill-downs, filters and the heat map, and the only caller of the two operations. `lms` reads the shared contract through its transport tests, the catalogue digests and its generated client (positions (3) to (5)). `iam`: a new link table, `csrm_stage_transitions_entered_by_lnk`, to `idambox_users`, written by the recorder through the Document Service relation and read through relations only; the IdamBox User schema gains no attribute (the relation is unidirectional; `iam-schema-contract.unit` holds it), and Phase 21 adds no role and changes no iam file. `demo`: none; its showcase reads none of the labels Phase 21 changes (the showcase grep).
2. **The shared files Phase 21 changes:** `apps/backend/src/policies/csrm-authorization.ts` (`listReportRecords` as an insight operation; `heatMap` in `HUMAN_ANALYST_ONLY_OPERATIONS`; both in `SERVICE_IDENTITY_REFUSED_OPERATIONS`); both catalogue copies, `docs/references/idambox-csrm-role-function-api-catalogue.json` and `apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json`, byte-identical (the two Functions and their FunctionApis, note 20, and the follow-up amendment's item 5 wording); `docs/references/specification.json` (the two operations, their schemas and parameters, the new report keys and fields, the three reasons, the register's, the queue's and both exports' new parameters, item 9's descriptions, and send back's description, which states the request-then-assessment lock order and lists 409 `ASSESSMENT_CHANGED` (21-05; ruling 9)); `docs/references/served-operations.json` (regenerated); the harness `apps/backend/tests/helpers/strapi-http-harness.ts` (additive); `apps/backend/tests/fixtures/authorization-matrix.ts` (rows over the existing seven actors); `apps/backend/tests/authorization-matrix.integration.test.ts`; `apps/backend/tests/contract-catalogue.integration.test.ts`; `apps/backend/tests/lms-transport-identity.unit.test.ts`; and `apps/backend/types/generated/contentTypes.d.ts`. Every change is additive: existing endpoints, grants and readiness keys keep their meaning, and the reasons existing list 400s gain are an added field.
3. **lms's raise and the matrix** (form 8; ruling 6). In `lms-transport-identity.unit.test.ts`, the settings count stays 133: both new routes sit in new route files lms's 02-07 does not count and name `strategies: ["idambox-keycloak"]`. The non-SCIM served count rises from 195 to 197 in two steps: 21-09 to 196 (the records read) and 21-12 to 197 (the heat map), with no other line changed; `lms-transport-contract.unit.test.ts` is never edited. In the matrix, the human-analyst-only literal goes from 73 to 74 at 21-12 (the heat map), with its history line; 21-09's records read is an insight operation, so `insightOperations.size` grows by one and the five-insight pins become six. In sum: the settings count stays 133; the non-SCIM served count from 195 to 197; the human-analyst-only literal from 73 to 74, and insight operations +1. Each raising plan's summary records the new values for the pilot to carry to lms.
4. **The contract delta** (form 7; ruling 4). One closed `PHASE21_CONTRACT_DELTA` (`designNoteIndex: 20`, prefix `Phase 21 `, design note 20) and its before-image `apps/backend/tests/fixtures/phase21-contract-before.json`, in `contract-catalogue.integration.test.ts`, the test that holds iam's and lms's digests. 21-03 creates them, and 21-05 (send back's description, ruling 9), 21-07, 21-08, 21-09, 21-11, 21-12, 21-14, 21-15 and 21-16 extend them in the commit that changes the contract; Phase 21's strips run innermost, inside Phase 20's. The before-image holds every key that exists at the base, that Phase 21 modifies, and that no earlier delta restores, copied from the base by script. 21-09 adds note 20 and re-reads `PHASE20_NOTE_19_IS_LAST` and every pin Phase 20 rewired through the 21 strip, with their values unchanged. `USER_BEARER_OPERATION_COUNT` stays 129 and both digests stay unchanged; the closed deltas (19.1, 17, 17.1, 17.2, 18, 20) and their fixtures are never edited, and the core delete's description is never edited.
5. **lms's generated client.** `apps/lms/src/lib/api/generated/schema.d.ts` is generated from the whole specification; every Phase 21 specification change adds to its drift until lms regenerates it in its own workstream. Phase 21 never edits `apps/lms`; the pilot carries the regeneration to lms.
6. **The generated Strapi types** (form 10; ruling 7): `apps/backend/types/generated/contentTypes.d.ts` is regenerated and committed with 21-03's schema (the new type only), and with no other plan's; `apps/backend/types/generated/components.d.ts` does not change.

## Approval

The pilot writes the approval line; the executor never does. No schema file, catalogue entry, specification change or Strapi source change for Phase 21 lands before the pilot's dated approval of both Phase 21 records (this one and `phase-21-ai-job-history.md`) and the fourteen Phase 21 amendments (D-01, G-6); plan 21-02's pure modules, which change none of them, are the only Phase 21 code before it.

Status: **approved by the pilot on 2026-12-03** (G-6). 21-PLAN-CHECK iteration 2, the pilot's G-6 ruling at 21-01. The pilot checked it against the JDL (no history entity exists; `CsrmAssessmentRequest`, `CsrmRiskAssessment`, `CsrmRisk` and `isExempted` keep their meaning, and the new type adds no attribute to any JDL entity), `specification.json` (two new operations, additive parameters, reasons and report keys within `PHASE21_CONTRACT_DELTA` at note 20, `USER_BEARER_OPERATION_COUNT` 129 and both digests unchanged), the role-function catalogue (two Functions granted to `role.security_analyst` only, refused to the service identity and the agent role), AGENTS.md (authorisation in Strapi, Requestor scope via the existing owner-scoped reads, no AI output deciding anything, no new dependency), 21-CONTEXT.md D-01 to D-29, and `.planning/PROJECT.md`'s shared-backend rule (csrm, lms, iam and demo named; additive; lms's counts and generated-client drift carried by the pilot). Confirmed: 409 on delete with history and the core delete description untouched (its documentation is follow-up item 10 for Phase 22's plan check); fixture times only through `csrmUatFixturesEnabled()`; time to release ends at `approvalDate` for both medians; `stage` and `cause` as strings with closed vocabularies in code; `assessment-drafted` as the 13th act; send back takes the request lock first; the routes, files and counts; filter parity; `LIST_FILTER_INVALID` and no insight reason; Exception means `isExempted`; the report-key order; the follow-up placement; and record 2's proposal outcome as amended by the pilot (system-closed proposals read `lapsed`).

Amendment: **approved by the pilot on 2026-12-05** (21-PLAN-CHECK P21-E11). Phase 21 code review MD-01 (`e5b5732d7`) reworded recorder rule 5 and the `assessment-drafted` row's instant. A row's `enteredAt` is never before the latest row's, and the draft persist is stamped at its commit instant, after the request lock; the assessment's `generatedDate` stays the job's start. The pilot checked that there is no schema, catalogue or specification change, that the record stays append-only and reads no clock, that the stage-history oracle and D-26 (episodes equal their records) still hold in the final gate at `d841b1ffa`, and that it is backward compatible for every workstream that reads the content type.

## Phase 22 amendment (2026-12-06): the manual-start cause, the deferrals and the ageing bands

Decided in Phase 22 (22-CONTEXT; 22-PLAN-CHECK iteration 2, rulings 1 to 35) and written on 2026-12-06 by plan 22-01, before any code changes it. The manual start is in `docs/contract-gaps/phase-22-manual-start.md` (record 4). This record's own text above is unchanged except as this section states.

- **The `manual-start` cause** (ruling 21, option b): only the assessment draft start without AI records it, through `withStageRecording`, so `STAGE_CAUSES` holds fourteen causes; the guard's pin and `STAGE_CAUSE_ACTS` move in 22-14. The questionnaire start without AI is verified not to change the stage (a manual questionnaire is unreleased) and writes no row. No schema change: the vocabulary lives in code.
- **MD-04** (the query fan-out, about 30 concurrent queries per view: the one-query episode read, the leadership view's cache, and its index) is deferred to R-08-37's PostgreSQL-readiness owner, not declined. The route-byte budgets do not address it (ruling 9 as amended by the pilot's ruling P22-E1 item 8).
- **LW-08.** The recorder-side guard is code in 22-14:
  - `lockRequest` reports whether the request row was locked, and the recorder refuses `CSRM stage recording needs the request.` when it was not;
  - the recorder refuses `CSRM stage history has two rows at one sequence.` when two rows hold the latest sequence;
  - neither refusal involves a schema or migration change.

  Only the database's unique `(request, sequence)` index, with any database-level required link (Strapi's schema sync cannot declare either without a migration), is deferred to R-08-37's owner. The recorder's lock and `FOR UPDATE` remain the control (P22-E1 item 8).
- **LW-06** (`notRecorded` per ageing table) is built in 22-23 as the additive key `AgeingTable.notRecorded`, read by the report, the dashboard and the export in place of the total less the rows (P22-E1 item 8: a latent Phase 21 D-26 defect).
- **21 D-12's ageing bands are not taken over:** they stay in code; Phase 22 adds no ageing setting (ruling 29).
- **21 D-25 for the Admin:** the Admin reads no stage history, report or insight (403), as this record's "Who Reads" table states.

### Affected Workstreams

- **`csrm`** is the only workstream whose application calls the operations this amendment changes.
- **`iam`, `lms` and `demo`:** record 1's four greps of 2026-12-06, at `1996b77b` (`docs/contract-gaps/phase-22-admin-role-and-access-review.md`, "Affected Workstreams"): grep B, Phase 22's own names, printed nothing over any of the three (exit status 1 each); the direct callers another workstream owns name no Phase 22 path or moved write; the showcase grep printed two demo scenarios, which record 1's position (1) covers.
- **This amendment's reach:** one cause in code; no schema, index or migration (ruling 9); one additive contract key in 22-23 (`AgeingTable.notRecorded`); STATE's Deferred Items and R-08-37 record the deferrals.

Phase 22 amendment status: **approved by the pilot on 2026-12-06** (G-6). P22-E2 (22-PLAN-CHECK), after P22-E1's requested changes (`f79a8d906`, `97b597022`). Checked against the JDL, `specification.json` and both catalogue copies, AGENTS.md, CONTEXT.md, PROJECT.md's shared-backend rule (Affected Workstreams: csrm reads; lms counts and realm user count, iam realm re-pin after drift proof and its test exception, demo's showcase Admin persona; each notified by 22-04's notice), 22-CONTEXT and NEXT-WAVE-DECISIONS (G-3, G-20), with an independent read-only review.
