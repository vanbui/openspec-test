import assert from "node:assert/strict";
import test, { after } from "node:test";

import {
  createInsightAssessment,
  createInsightContestEntry,
  createInsightContestPoint,
  createInsightDecision,
  createInsightRequest,
  createInsightResponse,
  createInsightRound,
  injectedToday,
  INSIGHT_FIXTURE_UIDS,
  mountedModule,
  numericIdOf,
  writeInsightStageRows,
} from "./helpers/insight-fixtures";
import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 21 (21-06; D-08 to D-12, D-18, D-24 to D-26; 21-RESEARCH R7, R8, R11, Pitfall 4): the cycle-times reads over
 * controlled stage rows with an injected today. Every figure and its records come from one function, so a figure's
 * records total equals its sample. Each test owns its requests through a division of its own, read as the report's
 * scope (Phase 20 D-22), so the tests never count each other's rows. The repository is the mounted instance's compiled
 * module, as the running application loads it.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

type CycleTimesModule = typeof import("../src/api/csrm-analyst-insight/services/cycle-times-repository");

/** Wednesday 18 November 2026: the injected today of every read here. */
const clock = injectedToday("2026-11-18");
const DAY_MS = 86_400_000;

function repository(harness: AuthorizationHttpHarness) {
  return harness.withBackendFixture(async (backend) => mountedModule<CycleTimesModule>("api/csrm-analyst-insight/services/cycle-times-repository.js")
    .createCycleTimesRepository(backend));
}

let numbering = 0;
function nextNumber(prefix: string): string {
  numbering += 1;
  return `REQ-CT-${prefix}-${String(numbering).padStart(3, "0")}`;
}

const AGEING_GAP_WARNING = "CSRM queue ageing does not add up";

/**
 * 22-23 Task 4 (LW-06; P22-E2 item 4): runs `read` with the application's `log.warn` recorded and restored after, and
 * returns the queue ageing warnings it wrote, so a test sees whether a table that does not add up was logged.
 */
async function withAgeingWarnings<T>(harness: AuthorizationHttpHarness, read: () => Promise<T>): Promise<{ value: T; warnings: string[] }> {
  const log = await harness.withBackendFixture(async (backend) => backend.log as unknown as { warn: (...args: unknown[]) => unknown });
  const original = log.warn;
  const warnings: string[] = [];
  log.warn = (...args: unknown[]) => {
    const line = args.map(String).join(" ");
    if (line.includes(AGEING_GAP_WARNING)) warnings.push(line);
    else return original.apply(log, args);
    return undefined;
  };
  try {
    return { value: await read(), warnings };
  } finally {
    log.warn = original;
  }
}

/** One request with an `intake` row at `enteredAt` and the next stage at `leftAt`: one intake episode. */
async function episodeRequest(harness: AuthorizationHttpHarness, input: {
  division: string;
  status?: string;
  assessmentType?: "Project" | "BAU" | "Other";
  stages: ReadonlyArray<{ stage: string; at: Date }>;
}): Promise<string> {
  const requestId = await createInsightRequest(harness, {
    number: nextNumber(input.division),
    status: input.status ?? "under-review",
    division: input.division,
    ...(input.assessmentType ? { assessmentType: input.assessmentType } : {}),
  });
  await writeInsightStageRows(harness, requestId, input.stages);
  return requestId;
}

test("before any stage row, the history line has no date and every open request in scope predates it", async () => {
  const harness = await harnessPromise;
  const division = "CT before history";
  await createInsightRequest(harness, { number: nextNumber(division), status: "submitted", division });
  const ageing = await (await repository(harness)).queueAgeing({ today: clock.today, viewerId: null, scope: { division } });
  assert.deepEqual(ageing, { recordedFrom: null, predatingOpen: 1, team: { rows: [], total: 1, notRecorded: 1 }, yours: { rows: [], total: 0, notRecorded: 0 } }, "BEFORE_THE_HISTORY");
});

test("a stage's median and nearest-rank 90th percentile come from its recorded episodes, and its records are that sample slowest first", async () => {
  const harness = await harnessPromise;
  const division = "CT intake twelve";
  const durations = [3, 1, 20, 2, 4, 6, 5, 8, 7, 10, 9, 11];
  for (const [index, days] of durations.entries()) {
    const leftAt = clock.instant(-10 - index * 7, 9);
    await episodeRequest(harness, { division, stages: [{ stage: "intake", at: new Date(leftAt.getTime() - days * DAY_MS) }, { stage: "questionnaire", at: leftAt }] });
  }
  // One more episode ending the day before the six-month period (1 June 2026) is outside it.
  const before = new Date(Date.UTC(2026, 4, 31, 12));
  await episodeRequest(harness, { division, stages: [{ stage: "intake", at: new Date(before.getTime() - 40 * DAY_MS) }, { stage: "questionnaire", at: before }] });

  const cycleTimes = await repository(harness);
  const figures = await cycleTimes.cycleTimes({ today: clock.today, period: 6, scope: { division }, viewerId: null });
  const intake = figures.stages.find((stage) => stage.stage === "intake");
  assert.ok(intake, "INTAKE_STAGE_MISSING");
  // Sorted 1..11, 20: the median is (6 + 7) / 2; the 90th percentile is rank ceil(0.9 x 12) = 11, the value 11.
  assert.equal(intake.medianDays, 6.5, "INTAKE_MEDIAN");
  assert.equal(intake.p90Days, 11, "INTAKE_P90");
  assert.equal(intake.sampleSize, 12, "INTAKE_SAMPLE_SIZE");
  assert.equal(intake.truncated, false, "INTAKE_TRUNCATED");
  assert.deepEqual(intake.slowest.map((row) => row.durationDays), [20, 11, 10, 9, 8], "SLOWEST_ITEMS");

  const records = await cycleTimes.stageRecords({ today: clock.today, period: 6, scope: { division }, stage: "intake" });
  assert.equal(records.rows.length, records.figure.sampleSize, "RECORDS_TOTAL_EQUALS_SAMPLE");
  assert.equal(records.rows.length, 12, "RECORDS_TOTAL");
  assert.deepEqual(records.rows.map((row) => row.durationDays), [20, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1], "RECORDS_SLOWEST_FIRST");
  assert.deepEqual(records.figure, { stage: "intake", medianDays: intake.medianDays, p90Days: intake.p90Days, sampleSize: intake.sampleSize, truncated: false }, "ONE_FIGURE");
  for (const row of records.rows) {
    assert.equal(row.stage, "intake");
    assert.match(row.requestNumber, /^REQ-CT-CT intake twelve-/);
    assert.ok(Date.parse(row.leftAt) >= Date.UTC(2026, 5, 1), "AN_EPISODE_BEFORE_THE_PERIOD_IS_LISTED");
  }
});

test("a stage with nine episodes has a median but no 90th percentile", async () => {
  const harness = await harnessPromise;
  const division = "CT questionnaire nine";
  for (let days = 1; days <= 9; days += 1) {
    const leftAt = clock.instant(-5 - days, 15);
    await episodeRequest(harness, {
      division,
      stages: [
        { stage: "intake", at: new Date(leftAt.getTime() - (days + 30) * DAY_MS) },
        { stage: "questionnaire", at: new Date(leftAt.getTime() - days * DAY_MS) },
        { stage: "drafting", at: leftAt },
      ],
    });
  }
  const cycleTimes = await repository(harness);
  const figures = await cycleTimes.cycleTimes({ today: clock.today, period: 6, scope: { division }, viewerId: null });
  const questionnaire = figures.stages.find((stage) => stage.stage === "questionnaire");
  assert.ok(questionnaire, "QUESTIONNAIRE_STAGE_MISSING");
  assert.equal(questionnaire.sampleSize, 9, "NINE_EPISODES");
  assert.equal(questionnaire.medianDays, 5, "NINE_MEDIAN");
  assert.equal(questionnaire.p90Days, null, "NO_P90_UNDER_TEN");
  const records = await cycleTimes.stageRecords({ today: clock.today, period: 6, scope: { division }, stage: "questionnaire" });
  assert.equal(records.rows.length, 9, "NINE_RECORDS");
});

test("a request back in draft drops out, an episode ending at the period start is in and one ending at today's end is out", async () => {
  const harness = await harnessPromise;
  const division = "CT window edges";
  const periodStart = new Date(Date.UTC(2026, 5, 1));
  const endOfToday = clock.instant(1);
  await episodeRequest(harness, { division, stages: [{ stage: "intake", at: new Date(periodStart.getTime() - 2 * DAY_MS) }, { stage: "questionnaire", at: periodStart }] });
  await episodeRequest(harness, { division, stages: [{ stage: "intake", at: clock.instant(0, 8) }, { stage: "questionnaire", at: endOfToday }] });
  // Returned to draft: every episode of the request leaves the samples while it is a draft (D-25).
  await episodeRequest(harness, {
    division,
    status: "draft",
    stages: [
      { stage: "intake", at: clock.instant(-30) },
      { stage: "questionnaire", at: clock.instant(-25) },
      { stage: "returned-to-draft", at: clock.instant(-20) },
    ],
  });
  const cycleTimes = await repository(harness);
  const figures = await cycleTimes.cycleTimes({ today: clock.today, period: 6, scope: { division }, viewerId: null });
  const byStage = new Map(figures.stages.map((stage) => [stage.stage, stage]));
  assert.equal(byStage.get("intake")?.sampleSize, 1, "ONLY_THE_PERIOD_START_EPISODE");
  assert.equal(byStage.get("intake")?.medianDays, 2, "THE_PERIOD_START_EPISODE_IS_TWO_DAYS");
  assert.equal(byStage.get("questionnaire")?.sampleSize, 0, "A_DRAFT'S_EPISODE_COUNTS");
  assert.equal(byStage.get("questionnaire")?.medianDays, null, "AN_EMPTY_SAMPLE_HAS_NO_MEDIAN");
  const records = await cycleTimes.stageRecords({ today: clock.today, period: 6, scope: { division }, stage: "intake" });
  assert.deepEqual(records.rows.map((row) => row.leftAt), [periodStart.toISOString()], "THE_RECORDS_ARE_THE_SAMPLE");
});

test("released has no episodes and the assessment type narrows the sample", async () => {
  const harness = await harnessPromise;
  const division = "CT released and type";
  await episodeRequest(harness, {
    division,
    status: "approved",
    assessmentType: "Project",
    stages: [
      { stage: "intake", at: clock.instant(-40) },
      { stage: "drafting", at: clock.instant(-30) },
      { stage: "released", at: clock.instant(-20) },
    ],
  });
  await episodeRequest(harness, {
    division,
    assessmentType: "BAU",
    stages: [{ stage: "intake", at: clock.instant(-12) }, { stage: "questionnaire", at: clock.instant(-10) }],
  });
  const cycleTimes = await repository(harness);
  const all = await cycleTimes.cycleTimes({ today: clock.today, period: 6, scope: { division }, viewerId: null });
  assert.deepEqual(all.stages.map((stage) => stage.stage), ["intake", "questionnaire", "drafting", "response", "rework", "acceptance", "returned-to-draft"], "EVERY_STAGE_BUT_RELEASED");
  const allByStage = new Map(all.stages.map((stage) => [stage.stage, stage]));
  assert.equal(allByStage.get("intake")?.sampleSize, 2, "BOTH_INTAKE_EPISODES");
  assert.equal(allByStage.get("drafting")?.sampleSize, 1, "THE_DRAFTING_EPISODE_ENDS_AT_RELEASE");
  await assert.rejects(
    () => cycleTimes.stageRecords({ today: clock.today, period: 6, scope: { division }, stage: "released" as never }),
    /stage is invalid/,
    "RELEASED_HAS_RECORDS",
  );
  const project = await cycleTimes.cycleTimes({ today: clock.today, period: 6, scope: { division, assessmentType: "Project" }, viewerId: null });
  const projectByStage = new Map(project.stages.map((stage) => [stage.stage, stage]));
  assert.equal(projectByStage.get("intake")?.sampleSize, 1, "PROJECT_INTAKE_ONLY");
  assert.equal(projectByStage.get("intake")?.medianDays, 10, "THE_PROJECT_INTAKE_IS_TEN_DAYS");
  const projectRecords = await cycleTimes.stageRecords({ today: clock.today, period: 6, scope: { division, assessmentType: "Project" }, stage: "intake" });
  assert.equal(projectRecords.rows.length, 1, "PROJECT_RECORDS");
});

/* ------------------------------------------------ Task 2: rounds, time to release, queue ageing and the history line */

type ReviewQueueModule = typeof import("../src/api/csrm-assessment-request/services/review-queue-repository");
type CollectionScopeModule = typeof import("../src/api/csrm-assessment-request/services/collection-scope");

async function release(harness: AuthorizationHttpHarness, input: {
  division: string;
  assessmentType?: "Project" | "BAU" | "Other";
  submittedDate?: Date | null;
  stages?: ReadonlyArray<{ stage: string; at: Date }>;
  releasedAt: Date;
  status?: string;
}): Promise<{ requestId: string; assessmentId: string }> {
  const number = nextNumber(input.division);
  const requestId = await createInsightRequest(harness, {
    number,
    status: input.status ?? "approved",
    division: input.division,
    ...(input.assessmentType ? { assessmentType: input.assessmentType } : {}),
    ...(input.submittedDate !== undefined ? { submittedDate: input.submittedDate } : {}),
  });
  if (input.stages) await writeInsightStageRows(harness, requestId, input.stages);
  const assessmentId = await createInsightAssessment(harness, { requestDocumentId: requestId, number: `ASM-${number}`, releasedAt: input.releasedAt });
  return { requestId, assessmentId };
}

test("time to release runs from the first intake row, else the submission date, to the approval date, and one type narrows as the throughput does", async () => {
  const harness = await harnessPromise;
  const division = "CT time to release";
  // An intake row: 15 days (the earlier submission date is not read).
  await release(harness, { division, assessmentType: "Project", submittedDate: clock.instant(-25), stages: [{ stage: "intake", at: clock.instant(-20) }, { stage: "released", at: clock.instant(-5) }], releasedAt: clock.instant(-5) });
  // No row: the submission date, 10 days, and one fallback.
  await release(harness, { division, assessmentType: "Project", submittedDate: clock.instant(-12), releasedAt: clock.instant(-2) });
  // Returned to draft and resubmitted: from the first intake row, 30 days, not the resubmission's 20.
  await release(harness, {
    division,
    assessmentType: "Project",
    submittedDate: clock.instant(-30),
    stages: [
      { stage: "intake", at: clock.instant(-40) },
      { stage: "returned-to-draft", at: clock.instant(-35) },
      { stage: "intake", at: clock.instant(-30) },
      { stage: "released", at: clock.instant(-10) },
    ],
    releasedAt: clock.instant(-10),
  });
  // Neither an intake row nor a submission date: no interval, not in the sample.
  await release(harness, { division, assessmentType: "Project", submittedDate: null, releasedAt: clock.instant(-1) });

  const cycleTimesModule = await harness.withBackendFixture(async () => mountedModule<CycleTimesModule>("api/csrm-analyst-insight/services/cycle-times-repository.js"));
  const window = cycleTimesModule.cycleTimesWindow(clock.today, 6);
  const sample = (assessmentType?: "Project" | "BAU" | null) => harness.withBackendFixture((backend) => cycleTimesModule.timeToReleaseSample(
    backend.db.connection as never,
    { periodStart: window.periodStart, periodEnd: window.periodEnd, scope: { division }, ...(assessmentType !== undefined ? { assessmentType } : {}) },
  ));
  const overall = await sample();
  assert.deepEqual(overall, { medianDays: 15, p90Days: null, sampleSize: 3, truncated: false, submissionFallbackCount: 1 }, "TIME_TO_RELEASE");
  assert.deepEqual(await sample("Project"), overall, "THE_PROJECT_ROW_IS_NOT_THE_OVERALL_SAMPLE");
  assert.deepEqual(await sample("BAU"), { medianDays: null, p90Days: null, sampleSize: 0, truncated: false, submissionFallbackCount: 0 }, "THE_BAU_ROW_IS_NOT_EMPTY");
  assert.equal((await sample(null)).sampleSize, 0, "THE_NOT_SET_ROW_IS_NOT_EMPTY");
  const cycleTimes = await repository(harness);
  const figures = await cycleTimes.cycleTimes({ today: clock.today, period: 6, scope: { division }, viewerId: null });
  assert.deepEqual(figures.timeToRelease, overall, "THE_CYCLE_TIMES_TOTAL_IS_ANOTHER_SAMPLE");
});

/*
 * Phase 21 code review LW-02 (D-11): a request submitted before the history began has no intake row for its submission;
 * an intake row it gains later (a questionnaire returned to review) is not its first intake. Time to release reads the
 * first intake only when it is the request's sequence-1 row, else the submission date, counted as a fallback.
 */
test("time to release reads the first intake only when it is the request's first row, else the submission date (LW-02)", async () => {
  const harness = await harnessPromise;
  const division = "CT LW-02 first intake";
  // Submitted 50 days ago, before the history: its first row is drafting, and it gains an intake row 20 days ago.
  await release(harness, {
    division,
    submittedDate: clock.instant(-50),
    stages: [
      { stage: "drafting", at: clock.instant(-30) },
      { stage: "intake", at: clock.instant(-20) },
      { stage: "released", at: clock.instant(-5) },
    ],
    releasedAt: clock.instant(-5),
  });
  const cycleTimesModule = await harness.withBackendFixture(async () => mountedModule<CycleTimesModule>("api/csrm-analyst-insight/services/cycle-times-repository.js"));
  const window = cycleTimesModule.cycleTimesWindow(clock.today, 6);
  const sample = await harness.withBackendFixture((backend) => cycleTimesModule.timeToReleaseSample(
    backend.db.connection as never,
    { periodStart: window.periodStart, periodEnd: window.periodEnd, scope: { division } },
  ));
  assert.deepEqual(sample, { medianDays: 45, p90Days: null, sampleSize: 1, truncated: false, submissionFallbackCount: 1 }, "LW02_FROM_THE_SUBMISSION");
});

test("each round measure is exact over its round records, and its records come from the same read", async () => {
  const harness = await harnessPromise;
  const division = "CT rounds";
  const request = (status: string) => createInsightRequest(harness, { number: nextNumber(division), status, division });
  const firstRequest = await request("under-review");
  const first = await createInsightAssessment(harness, { requestDocumentId: firstRequest, number: `ASM-${firstRequest}` });
  const secondRequest = await request("under-review");
  const second = await createInsightAssessment(harness, { requestDocumentId: secondRequest, number: `ASM-${secondRequest}` });
  // Two response rounds on the first assessment, one on the second; one response in each (5, 3 and 4 days).
  const r1 = await createInsightRound(harness, { assessmentDocumentId: first, kind: "response", number: 1, openedAt: clock.instant(-30), closedAt: clock.instant(-20), outcome: "completed" });
  const r2 = await createInsightRound(harness, { assessmentDocumentId: first, kind: "response", number: 2, openedAt: clock.instant(-15), closedAt: clock.instant(-10), outcome: "completed" });
  const r3 = await createInsightRound(harness, { assessmentDocumentId: second, kind: "response", number: 1, openedAt: clock.instant(-40), closedAt: clock.instant(-8), outcome: "completed" });
  await createInsightResponse(harness, { roundDocumentId: r1, assessmentDocumentId: first, submittedAt: clock.instant(-25) });
  await createInsightResponse(harness, { roundDocumentId: r2, assessmentDocumentId: first, submittedAt: clock.instant(-12) });
  await createInsightResponse(harness, { roundDocumentId: r3, assessmentDocumentId: second, submittedAt: clock.instant(-36) });
  await createInsightResponse(harness, { roundDocumentId: r3, assessmentDocumentId: second, submittedAt: null });
  // A release with three acceptance rounds: recalled, returned, then completed.
  const releasedRequest = await request("approved");
  const released = await createInsightAssessment(harness, { requestDocumentId: releasedRequest, number: `ASM-${releasedRequest}`, releasedAt: clock.instant(-2) });
  const a1 = await createInsightRound(harness, { assessmentDocumentId: released, kind: "acceptance", number: 1, openedAt: clock.instant(-20), closedAt: clock.instant(-18), outcome: "recalled" });
  const a2 = await createInsightRound(harness, { assessmentDocumentId: released, kind: "acceptance", number: 2, openedAt: clock.instant(-16), closedAt: clock.instant(-12), outcome: "returned" });
  const a3 = await createInsightRound(harness, { assessmentDocumentId: released, kind: "acceptance", number: 3, openedAt: clock.instant(-10), closedAt: clock.instant(-2), outcome: "completed" });
  assert.ok(a1);
  // Two points on the returned round: the first answered after a reply (its first answer 2 days in, a second answer
  // later), the second answered at once (3 days); one point on the completed round, never answered.
  const p1 = await createInsightContestPoint(harness, { roundDocumentId: a2, assessmentDocumentId: released, number: 1, raisedAt: clock.instant(-15) });
  await createInsightContestEntry(harness, { pointDocumentId: p1, sequence: 1, kind: "reply", postedAt: clock.instant(-14) });
  await createInsightContestEntry(harness, { pointDocumentId: p1, sequence: 2, kind: "answer", postedAt: clock.instant(-13) });
  await createInsightContestEntry(harness, { pointDocumentId: p1, sequence: 3, kind: "answer", postedAt: clock.instant(-12, 12) });
  const p2 = await createInsightContestPoint(harness, { roundDocumentId: a2, assessmentDocumentId: released, number: 2, raisedAt: clock.instant(-14) });
  await createInsightContestEntry(harness, { pointDocumentId: p2, sequence: 1, kind: "answer", postedAt: clock.instant(-11) });
  await createInsightContestPoint(harness, { roundDocumentId: a3, assessmentDocumentId: released, number: 3, raisedAt: clock.instant(-9) });
  // One completing decision (it records a review date), 4 days into its round; a proposal records none.
  await createInsightDecision(harness, { roundDocumentId: a3, assessmentDocumentId: released, act: "decide", recordedAt: clock.instant(-6), reviewDate: clock.date(300) });
  await createInsightDecision(harness, { roundDocumentId: a3, assessmentDocumentId: released, act: "propose", recordedAt: clock.instant(-8) });

  const cycleTimes = await repository(harness);
  const scope = { division };
  const figures = await cycleTimes.cycleTimes({ today: clock.today, period: 6, scope, viewerId: null });
  const measure = (name: string) => figures.rounds.find((round) => round.measure === name);
  assert.deepEqual(figures.rounds.map((round) => round.measure), ["response-rounds", "days-to-response", "acceptance-rounds", "contest-points", "days-to-first-answer", "days-to-decision"], "THE_SIX_MEASURES");
  assert.deepEqual(measure("response-rounds"), { measure: "response-rounds", unit: "count", median: 1.5, p90: null, sampleSize: 2, truncated: false }, "RESPONSE_ROUNDS");
  assert.deepEqual(measure("days-to-response"), { measure: "days-to-response", unit: "days", median: 4, p90: null, sampleSize: 3, truncated: false }, "DAYS_TO_RESPONSE");
  assert.deepEqual(measure("acceptance-rounds"), { measure: "acceptance-rounds", unit: "count", median: 3, p90: null, sampleSize: 1, truncated: false }, "ACCEPTANCE_ROUNDS");
  assert.deepEqual(measure("contest-points"), { measure: "contest-points", unit: "count", median: 1, p90: null, sampleSize: 3, truncated: false }, "CONTEST_POINTS");
  assert.deepEqual(measure("days-to-first-answer"), { measure: "days-to-first-answer", unit: "days", median: 2.5, p90: null, sampleSize: 2, truncated: false }, "DAYS_TO_FIRST_ANSWER");
  assert.deepEqual(measure("days-to-decision"), { measure: "days-to-decision", unit: "days", median: 4, p90: null, sampleSize: 1, truncated: false }, "DAYS_TO_DECISION");
  assert.deepEqual(figures.acceptanceRoundOutcomes, { any: 3, recalled: 1, returned: 1 }, "ACCEPTANCE_ROUND_OUTCOMES");

  for (const name of ["response-rounds", "days-to-response", "acceptance-rounds", "contest-points", "days-to-first-answer", "days-to-decision"] as const) {
    const records = await cycleTimes.roundMeasureRecords({ today: clock.today, period: 6, scope, measure: name });
    assert.deepEqual(records.figure, measure(name), `${name}_FIGURE_IS_NOT_THE_REPORT'S`);
    assert.equal(records.rows.length, measure(name)?.sampleSize, `${name}_RECORDS_TOTAL`);
  }
  const responseRounds = await cycleTimes.roundMeasureRecords({ today: clock.today, period: 6, scope, measure: "response-rounds" });
  assert.deepEqual(responseRounds.rows.map((row) => [row.assessmentDocumentId, row.value]), [[first, 2], [second, 1]], "RESPONSE_ROUND_ROWS");
  const firstAnswers = await cycleTimes.roundMeasureRecords({ today: clock.today, period: 6, scope, measure: "days-to-first-answer" });
  assert.deepEqual(firstAnswers.rows.map((row) => row.value), [3, 2], "THE_FIRST_ANSWER_BY_SEQUENCE");
  assert.deepEqual(firstAnswers.rows.map((row) => row.round?.documentId), [a2, a2], "FIRST_ANSWER_ROUNDS");
  const returned = await cycleTimes.roundMeasureRecords({ today: clock.today, period: 6, scope, measure: "acceptance-rounds", roundOutcome: "returned" });
  assert.deepEqual(returned.rows.map((row) => row.round?.documentId), [a2], "ONLY_THE_RETURNED_ROUND");
  assert.equal((returned.figure as { count: number }).count, figures.acceptanceRoundOutcomes.returned, "RETURNED_COUNT_IS_NOT_ITS_LIST");
  const any = await cycleTimes.roundMeasureRecords({ today: clock.today, period: 6, scope, measure: "acceptance-rounds", roundOutcome: "any" });
  assert.deepEqual(any.rows.map((row) => row.round?.number), [3, 2, 1], "EVERY_ACCEPTANCE_ROUND_NEWEST_FIRST");
  await assert.rejects(() => cycleTimes.roundMeasureRecords({ today: clock.today, period: 6, scope, measure: "contest-points", roundOutcome: "any" }), /round outcome is invalid/);
});

test("queue ageing counts open requests by recorded stage and working-day band, Not recorded apart, for the team and for one viewer", async () => {
  const harness = await harnessPromise;
  const division = "CT ageing";
  const bob = harness.users.analyst;
  const bobId = await numericIdOf(harness, INSIGHT_FIXTURE_UIDS.user, bob);
  const open = async (input: { stages?: ReadonlyArray<{ stage: string; at: Date }>; status?: string; assigned?: boolean }) => {
    const requestId = await createInsightRequest(harness, { number: nextNumber(division), status: input.status ?? "questionnaire-in-progress", division, ...(input.assigned ? { assignedAnalyst: bob } : {}) });
    if (input.stages) await writeInsightStageRows(harness, requestId, input.stages);
    return requestId;
  };
  const inQuestionnaire = (at: Date) => [{ stage: "intake", at: new Date(at.getTime() - 30 * DAY_MS) }, { stage: "questionnaire", at }];
  // Today is Wednesday 18 November 2026.
  await open({ stages: inQuestionnaire(clock.instant(0, 9)), assigned: true }); // today: 0
  await open({ stages: inQuestionnaire(clock.instant(-2, 23)) }); // Monday: 2
  await open({ stages: inQuestionnaire(clock.instant(-5, 10)), assigned: true }); // Friday: 3
  await open({ stages: inQuestionnaire(clock.instant(-4, 10)) }); // Saturday: 3
  await open({ stages: inQuestionnaire(clock.instant(-7)) }); // last Wednesday: 5
  await open({ stages: inQuestionnaire(clock.instant(-8, 12)), assigned: true }); // last Tuesday: 6
  await open({ stages: inQuestionnaire(clock.instant(-14)) }); // two Wednesdays ago: 10
  await open({ stages: inQuestionnaire(clock.instant(-15, 23)) }); // two Tuesdays ago: 11
  await open({ stages: [{ stage: "intake", at: clock.instant(-1, 8) }], status: "submitted" }); // intake since Tuesday: 1
  await open({ status: "submitted", assigned: true }); // submitted before the history: no row
  await open({ status: "draft", assigned: true }); // never submitted
  await open({ status: "draft", stages: [{ stage: "intake", at: clock.instant(-9) }, { stage: "returned-to-draft", at: clock.instant(-6) }] });

  const cycleTimes = await repository(harness);
  const scope = { division };
  const { value: ageing, warnings } = await withAgeingWarnings(harness, () => cycleTimes.queueAgeing({ today: clock.today, viewerId: bobId, scope }));
  // 22-23 Task 4 (LW-06): consistent data adds up, so nothing is logged.
  assert.deepEqual(warnings, [], "CONSISTENT_AGEING_LOGGED");
  assert.deepEqual(Object.keys(ageing).sort(), ["predatingOpen", "recordedFrom", "team", "yours"], "QUEUE_AGEING_KEYS");
  const bands = (counts: Partial<Record<string, number>>) => ({ "0-2": 0, "3-5": 0, "6-10": 0, "over-10": 0, "not-recorded": 0, ...counts });
  assert.deepEqual(ageing.team, {
    rows: [
      { stage: "intake", bands: bands({ "0-2": 1 }), total: 1 },
      { stage: "questionnaire", bands: bands({ "0-2": 2, "3-5": 3, "6-10": 2, "over-10": 1 }), total: 8 },
    ],
    total: 10,
    notRecorded: 1,
  }, "TEAM_AGEING");
  assert.equal(ageing.predatingOpen, 1, "THE_REQUEST_BEFORE_THE_HISTORY_IS_NOT_RECORDED");
  // 22-23 Task 4 (LW-06): Not recorded is served, predatingOpen is the team's, and consistent data adds up.
  assert.equal(ageing.predatingOpen, ageing.team.notRecorded, "PREDATING_OPEN_IS_NOT_THE_TEAM'S_NOT_RECORDED");
  assert.equal(ageing.team.rows.reduce((sum, row) => sum + row.total, 0) + ageing.team.notRecorded, ageing.team.total, "CONSISTENT_AGEING_DOES_NOT_ADD_UP");
  assert.deepEqual(ageing.yours, {
    rows: [{ stage: "questionnaire", bands: bands({ "0-2": 1, "3-5": 1, "6-10": 1 }), total: 3 }],
    total: 4,
    notRecorded: 1,
  }, "BOB'S_AGEING");
  const nobody = await cycleTimes.queueAgeing({ today: clock.today, viewerId: null, scope });
  assert.deepEqual(nobody.yours, { rows: [], total: 0, notRecorded: 0 }, "NO_VIEWER_IS_NOT_ALL_ZERO");
  assert.deepEqual(nobody.team, ageing.team, "THE_TEAM_DEPENDS_ON_THE_VIEWER");

  // The team total is the review queue's open bucket over the same scope.
  const openCount = await harness.withBackendFixture(async (backend) => {
    const queue = mountedModule<ReviewQueueModule>("api/csrm-assessment-request/services/review-queue-repository.js");
    const collection = mountedModule<CollectionScopeModule>("api/csrm-assessment-request/services/collection-scope.js");
    return queue.createReviewQueueRepository(backend).count({ bucket: "open", statuses: collection.reviewQueueStatuses("open"), division }, []);
  });
  assert.equal(ageing.team.total, openCount, "THE_TEAM_TOTAL_IS_NOT_THE_OPEN_BUCKET");
  const notRecordedCount = await harness.withBackendFixture(async (backend) => {
    const queue = mountedModule<ReviewQueueModule>("api/csrm-assessment-request/services/review-queue-repository.js");
    const collection = mountedModule<CollectionScopeModule>("api/csrm-assessment-request/services/collection-scope.js");
    return queue.createReviewQueueRepository(backend, { now: () => clock.instant(0, 12) })
      .count({ bucket: "open", statuses: collection.reviewQueueStatuses("open"), division, ageBand: "not-recorded" }, []);
  });
  assert.equal(ageing.team.notRecorded, notRecordedCount, "THE_TEAM_NOT_RECORDED_IS_NOT_ITS_LIST");

  // The history line: the earliest stage row's UTC date, from every recorded row.
  const earliest = await harness.withBackendFixture(async (backend) => {
    const rows = await (backend.db.query(INSIGHT_FIXTURE_UIDS.stageTransition as never) as unknown as { findMany: (input: Record<string, unknown>) => Promise<Array<Record<string, unknown>>> })
      .findMany({ select: ["enteredAt"], orderBy: [{ enteredAt: "asc" }, { id: "asc" }], limit: 1 });
    return new Date(rows[0].enteredAt as string).toISOString().slice(0, 10);
  });
  assert.equal(ageing.recordedFrom, earliest, "RECORDED_FROM");

  // cycleTimes serves the one queueAgeing value.
  const figures = await cycleTimes.cycleTimes({ today: clock.today, period: 6, scope, viewerId: bobId });
  assert.deepEqual(
    { recordedFrom: figures.recordedFrom, predatingOpen: figures.predatingOpen, team: figures.queueAgeing.team, yours: figures.queueAgeing.yours },
    ageing,
    "CYCLE_TIMES_READS_ANOTHER_AGEING",
  );
});

/*
 * 22-23 Task 4 (P22-E1 item 8; P22-E2 item 4; 21-REVIEW LW-06; D-26): an open request whose latest stage row is not an
 * open stage (written directly here, as inconsistent data or an act that bypassed the recorder would leave it) is in the
 * total, in no stage row and not in Not recorded. The read succeeds, every figure is served as counted and equals its
 * list, the gap stays visible, and the read logs it once.
 */
test("an ageing table that does not add up shows its gap", async () => {
  const harness = await harnessPromise;
  const division = "CT ageing gap";
  const bob = harness.users.analyst;
  const bobId = await numericIdOf(harness, INSIGHT_FIXTURE_UIDS.user, bob);
  const create = (status: string, assigned = false) => createInsightRequest(harness, { number: nextNumber(division), status, division, ...(assigned ? { assignedAnalyst: bob } : {}) });
  // Today is Wednesday 18 November 2026.
  const inQuestionnaire = await create("questionnaire-in-progress", true);
  await writeInsightStageRows(harness, inQuestionnaire, [{ stage: "intake", at: clock.instant(-20, 9) }, { stage: "questionnaire", at: clock.instant(-1, 9) }]);
  await create("submitted"); // before the history: Not recorded
  const releasedRow = await create("under-review"); // open, but its latest stage row is released
  await writeInsightStageRows(harness, releasedRow, [{ stage: "intake", at: clock.instant(-40, 9) }, { stage: "released", at: clock.instant(-10, 9) }]);

  const cycleTimes = await repository(harness);
  const { value: ageing, warnings } = await withAgeingWarnings(harness, () => cycleTimes.queueAgeing({ today: clock.today, viewerId: bobId, scope: { division } }));
  assert.equal(ageing.team.total, 3, "THE_RELEASED_ROW_IS_NOT_IN_THE_TOTAL");
  assert.deepEqual(ageing.team.rows.map((row) => [row.stage, row.total]), [["questionnaire", 1]], "THE_RELEASED_ROW_IS_IN_A_STAGE_ROW");
  assert.equal(ageing.team.notRecorded, 1, "THE_RELEASED_ROW_IS_FOLDED_INTO_NOT_RECORDED");
  assert.equal(ageing.predatingOpen, ageing.team.notRecorded, "PREDATING_OPEN_IS_NOT_THE_TEAM'S_NOT_RECORDED");
  assert.ok(ageing.team.rows.reduce((sum, row) => sum + row.total, 0) + ageing.team.notRecorded < ageing.team.total, "THE_GAP_IS_HIDDEN");
  // Bob's table holds only his consistent request, so the read logs the team's gap once.
  assert.deepEqual(ageing.yours, { rows: [{ stage: "questionnaire", bands: { "0-2": 1, "3-5": 0, "6-10": 0, "over-10": 0, "not-recorded": 0 }, total: 1 }], total: 1, notRecorded: 0 }, "BOB'S_AGEING");
  assert.deepEqual(warnings, ["CSRM queue ageing does not add up: 3 open, 1 in stage rows, 1 not recorded."], "THE_GAP_IS_NOT_LOGGED_ONCE");

  // Each served figure equals the review queue's list for the same scope.
  const counts = await harness.withBackendFixture(async (backend) => {
    const queue = mountedModule<ReviewQueueModule>("api/csrm-assessment-request/services/review-queue-repository.js")
      .createReviewQueueRepository(backend, { now: () => clock.instant(0, 12) });
    const collection = mountedModule<CollectionScopeModule>("api/csrm-assessment-request/services/collection-scope.js");
    const open = { bucket: "open" as const, statuses: collection.reviewQueueStatuses("open"), division };
    return {
      open: await queue.count(open, []),
      notRecorded: await queue.count({ ...open, ageBand: "not-recorded" }, []),
      questionnaire: await queue.count({ ...open, stage: "questionnaire" }, []),
    };
  });
  assert.equal(ageing.team.total, counts.open, "THE_TOTAL_IS_NOT_ITS_LIST");
  assert.equal(ageing.team.notRecorded, counts.notRecorded, "NOT_RECORDED_IS_NOT_ITS_LIST");
  assert.equal(ageing.team.rows[0]?.total, counts.questionnaire, "THE_STAGE_ROW_IS_NOT_ITS_LIST");
});
