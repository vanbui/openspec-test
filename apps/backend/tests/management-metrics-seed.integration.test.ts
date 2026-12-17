import assert from "node:assert/strict";
import { mkdir, readFile, rm } from "node:fs/promises";
import path from "node:path";
import test, { after, before } from "node:test";

import {
  MANAGEMENT_METRICS_DAY_OFFSETS,
  MANAGEMENT_METRICS_FIXTURE,
  seedManagementMetrics,
} from "../src/bootstrap/seed-management-metrics";
import { seedAnalystInsights } from "../src/bootstrap/seed-analyst-insights";
import { seedAssessmentNavigationLifecycle } from "../src/bootstrap/seed-assessment-navigation-lifecycle";
import { seedAssessmentWorkflow } from "../src/bootstrap/seed-assessment-workflow";
import { seedCsrmData } from "../src/bootstrap/seed-csrm-data";
import { seedQuestionnaireWorkflow } from "../src/bootstrap/seed-questionnaire-workflow";
import { seedRiskRegisterWorkflow } from "../src/bootstrap/seed-risk-register-workflow";
import { createAiAssistanceRepository } from "../src/api/csrm-analyst-insight/services/ai-assistance-repository";
import { createCycleTimesRepository, type EpisodeStage } from "../src/api/csrm-analyst-insight/services/cycle-times-repository";
import { createRiskTrendRepository, type TrendRating } from "../src/api/csrm-analyst-insight/services/risk-trend-repository";
import { createStrapiRiskRegisterRepository, riskHeatMapCounts } from "../src/api/csrm-risk/services/risk-register";
import { deriveRequestStage } from "../src/csrm/stage-history/stage-derivation";
import { loadStageFacts } from "../src/csrm/stage-history/stage-facts";
import { addUtcDays, utcToday } from "../src/csrm/insights/utc-date";
import { compileBackendOnce } from "./helpers/backend-build";

/*
 * Phase 21 (21-18; D-08, D-28; Orchestrator Confirmation; F-W3, F-W24): the time-relative management metrics fixture.
 * It is inert while csrmUatFixturesEnabled() is false; it is one record per fixed number however often it runs, its stage
 * rows following each start's today while its history rows are created once; its facts match its stage rows, so the
 * stage-history oracle holds over every fixture request; it gives the cycle-times, trend, heat-map and AI reads the
 * figures its records were written for, read through a scope of its own division; and its requests are older by
 * updatedAt than every other fixture request of Jane's.
 */

type Document = { documentId: string; [key: string]: unknown };
type DocumentService = {
  count: (input?: Record<string, unknown>) => Promise<number>;
  findMany: (input: Record<string, unknown>) => Promise<Document[]>;
};
type RunningStrapi = {
  documents: (uid: string) => DocumentService;
  db: { query: (uid: string) => { findOne: (input: Record<string, unknown>) => Promise<{ id: number } | null> } };
  destroy: () => Promise<void>;
};

const appDir = path.resolve(__dirname, "..", "..", "..");
const databaseDir = path.resolve(appDir, ".tmp", "management-metrics-seed-tests");
const databaseFilename = path.join(databaseDir, `management-metrics-seed-${process.pid}.sqlite`);
const enabled = { nodeEnv: "development", environment: "development", identity: "true", seed: "true" };
const originalEnvironment = new Map(
  ["NODE_ENV", "CSRM_ENVIRONMENT", "CSRM_DEV_IDENTITY", "IDAMBOX_SEED_CSRM", "IDAMBOX_SEED_CSRM_UAT", "IDAMBOX_SEED_CORE", "DATABASE_CLIENT", "DATABASE_FILENAME", "STRAPI_ADMIN_AUTO_OPEN", "IDAMBOX_KEYCLOAK_PROVISIONING", "IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION"]
    .map((name) => [name, process.env[name]] as const),
);

const UID = {
  request: "api::csrm-assessment-request.csrm-assessment-request",
  assessment: "api::csrm-assessment.csrm-assessment",
  questionnaire: "api::csrm-questionnaire.csrm-questionnaire",
  risk: "api::csrm-risk.csrm-risk",
  round: "api::csrm-assessment-round.csrm-assessment-round",
  stage: "api::csrm-stage-transition.csrm-stage-transition",
  history: "api::csrm-risk-history-event.csrm-risk-history-event",
  run: "api::csrm-ai-run.csrm-ai-run",
  user: "api::idambox-user.idambox-user",
} as const;

const F = MANAGEMENT_METRICS_FIXTURE;
const SCOPE = { division: F.division } as const;
const RELEASED_NUMBERS: readonly string[] = F.released.map((fixture) => fixture.requestNumber);
const OPEN_NUMBERS: readonly string[] = Object.values(F.open).map((fixture) => fixture.requestNumber);
const REQUEST_NUMBERS: readonly string[] = [...RELEASED_NUMBERS, ...OPEN_NUMBERS];
const DAY_MS = 86_400_000;
/** A fixed Wednesday, so every month and band the figures read is known. */
const NOW = new Date("2026-06-17T12:00:00.000Z");
const TODAY = utcToday(NOW);

let strapi: RunningStrapi;

async function withSeedEnvironment<T>(
  values: { nodeEnv?: string; environment?: string; identity?: string; seed?: string; uat?: string },
  action: () => Promise<T>,
): Promise<T> {
  const entries = [
    ["NODE_ENV", values.nodeEnv],
    ["CSRM_ENVIRONMENT", values.environment],
    ["CSRM_DEV_IDENTITY", values.identity],
    ["IDAMBOX_SEED_CSRM", values.seed],
    ["IDAMBOX_SEED_CSRM_UAT", values.uat],
  ] as const;
  const previous = new Map(entries.map(([name]) => [name, process.env[name]]));
  for (const [name, value] of entries) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  try {
    return await action();
  } finally {
    for (const [name, value] of previous) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}

function seedAt(now: Date): Promise<void> {
  return withSeedEnvironment(enabled, () => seedManagementMetrics(strapi as never, { now: () => now }));
}

async function findBy(uid: string, filters: Record<string, unknown>, extra: Record<string, unknown> = {}): Promise<Document[]> {
  return strapi.documents(uid).findMany({ filters, limit: 5_000, ...extra });
}

async function requestByNumber(requestNumber: string): Promise<Document> {
  const rows = await findBy(UID.request, { requestNumber: { $eq: requestNumber } });
  assert.equal(rows.length, 1, `EXPECTED_ONE_REQUEST_${requestNumber}`);
  return rows[0];
}

async function stageRowsOf(requestDocumentId: string): Promise<Document[]> {
  return findBy(UID.stage, { request: { documentId: { $eq: requestDocumentId } } }, { sort: ["sequence:asc"], populate: { round: true } });
}

/** Every record the fixture writes, counted: requests, assessments, questionnaires, risks, rounds, stage and history rows, runs. */
async function fixtureCounts(): Promise<Record<string, number>> {
  const requests = await findBy(UID.request, { requestNumber: { $startsWith: F.requestPrefix } });
  const requestIds = requests.map((request) => request.documentId);
  const risks = await findBy(UID.risk, { riskNumber: { $startsWith: F.riskPrefix } });
  return {
    requests: requests.length,
    assessments: (await findBy(UID.assessment, { assessmentNumber: { $startsWith: "ASM-E2E-P21-" } })).length,
    questionnaires: (await findBy(UID.questionnaire, { questionnaireNumber: { $startsWith: "QUES-E2E-P21-" } })).length,
    risks: risks.length,
    rounds: (await findBy(UID.round, { assessment: { assessmentNumber: { $startsWith: "ASM-E2E-P21-" } } })).length,
    stageRows: requestIds.length ? (await findBy(UID.stage, { request: { documentId: { $in: requestIds } } })).length : 0,
    historyRows: risks.length ? (await findBy(UID.history, { risk: { documentId: { $in: risks.map((risk) => risk.documentId) } } })).length : 0,
    runs: requestIds.length ? (await findBy(UID.run, { assessmentRequest: { documentId: { $in: requestIds } } })).length : 0,
  };
}

/** The month (YYYY-MM) of the day `offset` days from TODAY. */
const monthOf = (offset: number): string => addUtcDays(TODAY, offset).slice(0, 7);

before(async () => {
  await mkdir(databaseDir, { recursive: true });
  await rm(databaseFilename, { force: true });
  process.env.APP_KEYS = "management-metrics-seed-test-1,management-metrics-seed-test-2";
  process.env.ADMIN_JWT_SECRET = "management-metrics-seed-admin";
  process.env.API_TOKEN_SALT = "management-metrics-seed-api";
  process.env.TRANSFER_TOKEN_SALT = "management-metrics-seed-transfer";
  process.env.ENCRYPTION_KEY = "management-metrics-seed-encryption";
  process.env.JWT_SECRET = "management-metrics-seed-jwt";
  process.env.DATABASE_CLIENT = "sqlite";
  process.env.DATABASE_FILENAME = path.relative(appDir, databaseFilename);
  process.env.IDAMBOX_SEED_CSRM = "false";
  process.env.IDAMBOX_SEED_CORE = "false";
  process.env.STRAPI_DISABLE_UPDATE_NOTIFICATION = "true";
  // Tests never reach Keycloak, whatever the developer .env enables.
  process.env.IDAMBOX_KEYCLOAK_PROVISIONING = "false";
  process.env.IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION = "false";
  process.env.STRAPI_ADMIN_AUTO_OPEN = "false";

  const strapiPackage = require("@strapi/strapi") as {
    compileStrapi: (options: { appDir: string }) => Promise<{ appDir: string; distDir: string }>;
    createStrapi: (options: { appDir: string; distDir: string }) => RunningStrapi & { load: () => Promise<RunningStrapi> };
  };
  const compiled = await compileBackendOnce(appDir, strapiPackage.compileStrapi);
  strapi = await strapiPackage.createStrapi(compiled).load();
  (strapi as unknown as { cron?: { destroy?: () => void } }).cron?.destroy?.();

  process.env.IDAMBOX_SEED_CSRM = "true";
  await seedCsrmData(strapi as never);
});

after(async () => {
  if (strapi) await strapi.destroy();
  await rm(databaseFilename, { force: true });
  for (const [name, value] of originalEnvironment) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

test("while csrmUatFixturesEnabled() is false, the fixture seeds nothing", async () => {
  for (const values of [
    { nodeEnv: "development", environment: "development", identity: "true", seed: undefined },
    { nodeEnv: "development", environment: "development", identity: "true", seed: "false" },
    { nodeEnv: "development", environment: "development", identity: "false", seed: "true" },
    { nodeEnv: "development", environment: "development", identity: "false", seed: "true", uat: "false" },
    { nodeEnv: "production", environment: "development", identity: "true", seed: "true", uat: "true" },
  ]) {
    await withSeedEnvironment(values, () => seedManagementMetrics(strapi as never, { now: () => NOW }));
  }
  assert.deepEqual(await fixtureCounts(), {
    requests: 0, assessments: 0, questionnaires: 0, risks: 0, rounds: 0, stageRows: 0, historyRows: 0, runs: 0,
  }, "GATED_SEED_WROTE_RECORDS");
  assert.equal(await strapi.documents(UID.stage).count(), 0, "GATED_SEED_WROTE_STAGE_ROWS");
  assert.equal(await strapi.documents(UID.run).count(), 0, "GATED_SEED_WROTE_RUNS");
});

test("bootstrap calls the fixture after the earlier CSRM fixtures, gated as every CSRM fixture is", async () => {
  const bootstrap = await readFile(path.join(appDir, "src", "index.ts"), "utf8");
  const reminders = bootstrap.indexOf("await seedTreatmentReminders(strapi);");
  const metrics = bootstrap.indexOf("await seedManagementMetrics(strapi);");
  const lms = bootstrap.indexOf("await seedLmsData(strapi);");
  assert.ok(reminders > 0 && metrics > reminders && lms > metrics, `BOOTSTRAP_SEED_ORDER_${reminders}_${metrics}_${lms}`);
  const seed = await readFile(path.join(appDir, "src", "bootstrap", "seed-management-metrics.ts"), "utf8");
  assert.match(seed, /if \(!csrmUatFixturesEnabled\(\)\) return Promise\.resolve\(\);/u, "THE_SEED_IS_NOT_GATED");
  assert.doesNotMatch(seed, /process\.env\.IDAMBOX_SEED_CSRM/u, "THE_SEED_READS_THE_RAW_FLAG");
});

test("one record per fixed number however often it runs; a later start moves the stage rows, never the history", async () => {
  await withSeedEnvironment(enabled, () => Promise.all([
    seedManagementMetrics(strapi as never, { now: () => NOW }),
    seedManagementMetrics(strapi as never, { now: () => NOW }),
  ]).then(() => undefined));
  const first = await fixtureCounts();
  assert.deepEqual(first, {
    requests: 20, assessments: 17, questionnaires: 1, risks: 12,
    // Each released request: a response round and one acceptance round; the open ones: 4.
    rounds: 12 + 12 + 4,
    stageRows: first.stageRows, historyRows: 5, runs: 6,
  }, "FIXTURE_RECORD_COUNTS");
  // 12 released requests: 7 rows each; the open ones 1 + 2 + 3 + 4 + 5 + 6 + 0 + 2.
  assert.equal(first.stageRows, 12 * 7 + 23, "FIXTURE_STAGE_ROW_COUNT");

  const intake = await requestByNumber(F.open.intake.requestNumber);
  const response = await requestByNumber(F.open.response.requestNumber);
  const before = await stageRowsOf(response.documentId);
  const historyBefore = (await findBy(UID.history, { risk: { riskNumber: { $startsWith: F.riskPrefix } } })).map((row) => `${row.kind}@${String(row.occurredAt)}`).sort();

  await seedAt(new Date(NOW.getTime() + DAY_MS));
  assert.deepEqual(await fixtureCounts(), first, "RESEED_CHANGED_RECORD_COUNTS");
  const after = await stageRowsOf(response.documentId);
  assert.deepEqual(after.map((row) => row.stage), before.map((row) => row.stage), "RESEED_CHANGED_STAGES");
  after.forEach((row, index) => {
    assert.equal(Date.parse(String(row.enteredAt)) - Date.parse(String(before[index].enteredAt)), DAY_MS, `STAGE_ROW_DID_NOT_FOLLOW_TODAY_${row.sequence}`);
  });
  const historyAfter = (await findBy(UID.history, { risk: { riskNumber: { $startsWith: F.riskPrefix } } })).map((row) => `${row.kind}@${String(row.occurredAt)}`).sort();
  assert.deepEqual(historyAfter, historyBefore, "RESEED_MOVED_OR_ADDED_HISTORY");
  assert.equal((await stageRowsOf(intake.documentId)).length, 1, "RESEED_ADDED_INTAKE_ROWS");

  // Back to the fixed today the figures below read.
  await seedAt(NOW);
});

test("the stage-history oracle holds over every fixture request, and each round episode is its round's", async () => {
  await seedAt(NOW);
  for (const requestNumber of REQUEST_NUMBERS) {
    const request = await requestByNumber(requestNumber);
    const rows = await stageRowsOf(request.documentId);
    const facts = await loadStageFacts(strapi as never, request.documentId);
    assert.ok(facts, `NO_FACTS_${requestNumber}`);
    const derived = deriveRequestStage(facts);
    if (requestNumber === F.open.predating.requestNumber) {
      assert.equal(rows.length, 0, "THE_PREDATING_REQUEST_HAS_A_ROW");
      assert.equal(derived, "drafting", "THE_PREDATING_REQUEST'S_STAGE");
      continue;
    }
    assert.ok(rows.length > 0, `NO_ROWS_${requestNumber}`);
    rows.forEach((row, index) => assert.equal(row.sequence, index + 1, `SEQUENCE_GAP_${requestNumber}`));
    assert.equal(rows[rows.length - 1].stage, derived, `ORACLE_${requestNumber}`);
    for (const [index, row] of rows.entries()) {
      if (index > 0) assert.ok(Date.parse(String(row.enteredAt)) >= Date.parse(String(rows[index - 1].enteredAt)), `ROWS_OUT_OF_ORDER_${requestNumber}`);
    }
  }

  for (const fixture of F.released) {
    const request = await requestByNumber(fixture.requestNumber);
    const rows = await stageRowsOf(request.documentId);
    const [assessment] = await findBy(UID.assessment, { assessmentNumber: { $eq: fixture.assessmentNumber } });
    const releasedRow = rows[rows.length - 1];
    assert.equal(releasedRow.stage, "released", `NOT_RELEASED_${fixture.key}`);
    assert.equal(Date.parse(String(releasedRow.enteredAt)), Date.parse(String(assessment.approvalDate)), `RELEASED_ROW_NOT_AT_APPROVAL_${fixture.key}`);
    assert.equal(addUtcDays(TODAY, fixture.releasedDay), String(assessment.approvalDate).slice(0, 10), `APPROVAL_DAY_${fixture.key}`);
    // Each round episode starts at its round's openedAt and ends at its closedAt (the next row).
    for (const [index, row] of rows.entries()) {
      if (row.stage !== "response" && row.stage !== "acceptance") continue;
      const round = row.round as Document | null;
      assert.ok(round, `ROUND_MISSING_${fixture.key}_${row.sequence}`);
      assert.equal(Date.parse(String(round.openedAt)), Date.parse(String(row.enteredAt)), `ROUND_OPENED_${fixture.key}_${row.sequence}`);
      assert.equal(Date.parse(String(round.closedAt)), Date.parse(String(rows[index + 1].enteredAt)), `ROUND_CLOSED_${fixture.key}_${row.sequence}`);
    }
    // The episodes are the fixture's declared lengths, in whole days.
    const lengths = rows.slice(0, -1).map((row, index) => Math.round((Date.parse(String(rows[index + 1].enteredAt)) - Date.parse(String(row.enteredAt))) / DAY_MS));
    const declared = [fixture.days.intake, fixture.days.questionnaire, fixture.days.drafting, fixture.days.response, fixture.days.rework,
      ...fixture.acceptance.map((round) => round.days)];
    assert.deepEqual(lengths, declared, `EPISODE_LENGTHS_${fixture.key}`);
  }
});

test("over the fixture's division, the cycle-times read returns its stage samples, its ageing and its time to release", async () => {
  await seedAt(NOW);
  const repository = createCycleTimesRepository(strapi);
  const bob = await strapi.db.query(UID.user).findOne({ where: { email: "bob.doe@idambox.com" } });
  assert.ok(bob, "BOB_MISSING");
  const figures = await repository.cycleTimes({ today: TODAY, period: 6, scope: SCOPE, viewerId: bob.id });

  // Ten releases in the last six months, each timed from its first intake row.
  assert.equal(figures.timeToRelease.sampleSize, 10, "TIME_TO_RELEASE_SAMPLE");
  assert.equal(figures.timeToRelease.submissionFallbackCount, 0, "TIME_TO_RELEASE_FALLBACK");
  const releaseDays = F.released.slice(0, 10).map((fixture) => {
    const acceptance = fixture.acceptance.reduce((sum, round) => sum + round.days, 0);
    return fixture.days.intake + fixture.days.questionnaire + fixture.days.drafting + fixture.days.response + fixture.days.rework + acceptance;
  }).sort((left, right) => left - right);
  assert.equal(Math.round(figures.timeToRelease.medianDays ?? -1), Math.round((releaseDays[4] + releaseDays[5]) / 2), "TIME_TO_RELEASE_MEDIAN");
  assert.equal(Math.round(figures.timeToRelease.p90Days ?? -1), releaseDays[8], "TIME_TO_RELEASE_P90");

  // Every stage has at least ten episodes, so every 90th percentile is served; the slowest intake episode is REL-08's five days.
  for (const stage of ["intake", "questionnaire", "drafting", "response", "rework", "acceptance"] as EpisodeStage[]) {
    const { figure, rows } = await repository.stageRecords({ today: TODAY, period: 6, scope: SCOPE, stage });
    assert.equal(figure.sampleSize, rows.length, `STAGE_FIGURE_IS_NOT_ITS_LIST_${stage}`);
    assert.ok(figure.sampleSize >= 10, `STAGE_SAMPLE_${stage}_${figure.sampleSize}`);
    assert.notEqual(figure.p90Days, null, `STAGE_P90_${stage}`);
    assert.ok(rows.every((row) => row.requestNumber.startsWith(F.requestPrefix)), `STAGE_OUT_OF_SCOPE_${stage}`);
    for (let index = 1; index < rows.length; index += 1) assert.ok(rows[index - 1].durationDays >= rows[index].durationDays, `NOT_SLOWEST_FIRST_${stage}`);
  }
  const intake = await repository.stageRecords({ today: TODAY, period: 6, scope: SCOPE, stage: "intake" });
  assert.equal(intake.rows[0].requestNumber, "RAR-E2E-P21-REL-08", "SLOWEST_INTAKE");
  assert.equal(Math.round(intake.rows[0].durationDays), 5, "SLOWEST_INTAKE_DAYS");

  // No early close: only closeAcceptanceRoundAndReopen writes one (acceptance-round-close.unit). The open requests stand
  // in their bands, the predating one Not recorded.
  assert.equal(figures.acceptanceRoundOutcomes.recalled, 0, "RECALLED_ROUNDS");
  assert.equal(figures.acceptanceRoundOutcomes.returned, 0, "RETURNED_ROUNDS");
  const band = (table: typeof figures.queueAgeing.team) => Object.fromEntries(table.rows.map((row) => [
    row.stage, Object.fromEntries(Object.entries(row.bands).filter(([, count]) => count > 0)),
  ]));
  assert.deepEqual(band(figures.queueAgeing.team), {
    intake: { "6-10": 1 },
    questionnaire: { "3-5": 1 },
    drafting: { "6-10": 1 },
    response: { "over-10": 1 },
    rework: { "3-5": 1 },
    acceptance: { "0-2": 1 },
  }, "TEAM_AGEING");
  assert.equal(figures.queueAgeing.team.total, 7, "TEAM_AGEING_TOTAL");
  assert.equal(figures.predatingOpen, 1, "PREDATING_OPEN");
  // Nobody has picked up the drafting request, so Bob's own ageing lacks it.
  assert.deepEqual(band(figures.queueAgeing.yours), {
    intake: { "6-10": 1 },
    questionnaire: { "3-5": 1 },
    response: { "over-10": 1 },
    rework: { "3-5": 1 },
    acceptance: { "0-2": 1 },
  }, "YOUR_AGEING");
  assert.equal(figures.queueAgeing.yours.total, 6, "YOUR_AGEING_TOTAL");
  assert.ok(figures.recordedFrom !== null && figures.recordedFrom <= addUtcDays(TODAY, -300), `RECORDED_FROM_${figures.recordedFrom}`);
});

test("over the fixture's division, the trend folds its reviews, closures and reopening, and its current point is the register's", async () => {
  await seedAt(NOW);
  const trend = createRiskTrendRepository(strapi);
  const register = createStrapiRiskRegisterRepository(strapi as never);
  const result = await trend.riskTrend({ today: TODAY, period: 12, scope: SCOPE });
  assert.equal(result.available, true, "TREND_NOT_AVAILABLE");
  if (!result.available) return;
  assert.equal(result.months.length, 12, "TREND_MONTHS");
  const now = result.months[result.months.length - 1];
  assert.equal(now.partial, true, "CURRENT_POINT_NOT_PARTIAL");
  const ratings: Record<TrendRating, string> = { Critical: "Critical", High: "High", Moderate: "Moderate", Low: "Low", notRated: "none" };
  let open = 0;
  for (const [rating, value] of Object.entries(ratings) as [TrendRating, string][]) {
    const count = await register.count({ stage: "released", state: "open", residualRating: value, division: F.division } as never, TODAY);
    assert.equal(now.counts[rating], count, `CURRENT_POINT_IS_NOT_THE_REGISTER_${rating}`);
    open += count;
  }
  // Twelve released Risks, three of them closed now (one with its row, one with no row, one dated in the future).
  assert.equal(open, 9, "OPEN_RELEASED_FIXTURE_RISKS");

  const pointRisks = async (offset: number, rating: TrendRating) => {
    const { figure, rows } = await trend.trendPointRecords({ today: TODAY, period: 12, scope: SCOPE, point: monthOf(offset), rating });
    assert.equal(figure.available, true, `POINT_NOT_AVAILABLE_${offset}_${rating}`);
    if (figure.available) assert.equal(figure.count, rows.length, `POINT_IS_NOT_ITS_LIST_${offset}_${rating}`);
    return rows.map((row) => row.riskNumber);
  };
  // REL-11 was Critical before its residual review (day -100) and High after it.
  assert.ok((await pointRisks(-160, "Critical")).includes("RSK-E2E-P21-REL-11"), "REL-11_CRITICAL_BEFORE_ITS_REVIEW");
  assert.ok((await pointRisks(-60, "High")).includes("RSK-E2E-P21-REL-11"), "REL-11_HIGH_AFTER_ITS_REVIEW");
  // REL-12 (Moderate) counts before its closure (day -200), not while closed, and again after its reopening (day -120).
  assert.ok((await pointRisks(-250, "Moderate")).includes("RSK-E2E-P21-REL-12"), "REL-12_BEFORE_ITS_CLOSURE");
  assert.ok(!(await pointRisks(-160, "Moderate")).includes("RSK-E2E-P21-REL-12"), "REL-12_WHILE_CLOSED");
  assert.ok((await pointRisks(-60, "Moderate")).includes("RSK-E2E-P21-REL-12"), "REL-12_AFTER_ITS_REOPENING");
  // REL-10's closure has no row: it counts before its closure date (day -45) and not after it.
  assert.ok((await pointRisks(-80, "High")).includes("RSK-E2E-P21-REL-10"), "REL-10_BEFORE_ITS_CLOSURE_DATE");
  assert.ok(!(await pointRisks(-30, "High")).includes("RSK-E2E-P21-REL-10"), "REL-10_AFTER_ITS_CLOSURE_DATE");
  // REL-04's closure date lies in the future: it counts in every past month and not now.
  assert.ok((await pointRisks(-30, "Low")).includes("RSK-E2E-P21-REL-04"), "REL-04_IN_A_PAST_MONTH");
  // REL-08 has no residual rating: Not rated.
  assert.ok((await pointRisks(-30, "notRated")).includes("RSK-E2E-P21-REL-08"), "REL-08_NOT_RATED");
});

test("over the fixture's division, the heat map places every open released Risk once on each side, REL-08's residual off the scale", async () => {
  await seedAt(NOW);
  const repository = createStrapiRiskRegisterRepository(strapi as never);
  const filters = { stage: "released", state: "open", division: F.division } as never;
  const map = await riskHeatMapCounts({ repository: repository as never, filters, today: TODAY });
  assert.equal(map.available, true, "HEAT_MAP_NOT_AVAILABLE");
  if (!map.available) return;
  assert.equal(map.total, await repository.count(filters, TODAY), "HEAT_MAP_TOTAL_IS_NOT_THE_REGISTER");
  assert.equal(map.total, 9, "HEAT_MAP_TOTAL");
  for (const side of ["inherent", "residual"] as const) {
    const counts = map[side];
    const placed: number = counts.cells.reduce((sum: number, cell) => sum + cell.count, 0) + counts.offScale.total;
    assert.equal(placed, map.total, `EVERY_RISK_ONCE_${side}`);
  }
  assert.equal(map.residual.offScale.total, 1, "REL-08_OFF_THE_RESIDUAL_SCALE");
  assert.equal(map.inherent.offScale.total, 0, "INHERENT_OFF_SCALE");
  const cell = map.residual.cells.find((entry) => entry.likelihood === "Likely" && entry.consequence === "Severe");
  assert.equal(cell?.count, 1, "REL-01_RESIDUAL_CELL");
  assert.equal(cell?.band, "Critical", "REL-01_RESIDUAL_BAND");
});

test("the failed runs of the last seven days hold the fixture's, the retried job completed on retry and the jobless run unrecovered", async () => {
  await seedAt(NOW);
  const repository = createAiAssistanceRepository(strapi);
  const { figure, rows } = await repository.aiRunRecords({ today: TODAY, period: 6, outcome: "failed-or-interrupted", window: "7d", page: 1, pageSize: 50 });
  assert.equal(figure.count, await repository.failedRunCount({ today: TODAY }), "THE_FIGURE_IS_NOT_HOME'S_COUNT");
  const drafting = await requestByNumber(F.open.drafting.requestNumber);
  const intake = await requestByNumber(F.open.intake.requestNumber);
  const predating = await requestByNumber(F.open.predating.requestNumber);
  const rework = await requestByNumber(F.open.rework.requestNumber);
  const of = (requestDocumentId: string) => rows.filter((row) => row.target.documentId === requestDocumentId);
  const retried = of(drafting.documentId);
  assert.equal(retried.length, 1, "RETRIED_JOB_FAILED_ATTEMPTS");
  assert.equal(retried[0].attempt, 1, "RETRIED_ATTEMPT");
  assert.equal(retried[0].recovery, "completed-on-retry", "RETRIED_RECOVERY");
  const jobless = of(intake.documentId);
  assert.equal(jobless.length, 1, "JOBLESS_RUN");
  assert.equal(jobless[0].recovery, null, "JOBLESS_RUN_RECOVERED");
  assert.equal(of(predating.documentId)[0]?.status, "interrupted", "INTERRUPTED_RUN");
  assert.deepEqual(of(rework.documentId), [], "THE_OUTSIDE_RUN_IS_IN_THE_WINDOW");
  // The run outside the window is a failed run all the same.
  const [outside] = await findBy(UID.run, { assessmentRequest: { documentId: { $eq: rework.documentId } } });
  assert.equal(outside.status, "failed", "OUTSIDE_RUN_STATUS");
  assert.equal(String(outside.startedAt).slice(0, 10), addUtcDays(TODAY, MANAGEMENT_METRICS_DAY_OFFSETS["run.outside-window"]), "OUTSIDE_RUN_DAY");
  // The returned draft's failed run is recorded on its request.
  const returned = await requestByNumber(F.open.returned.requestNumber);
  const [returnedRun] = await findBy(UID.run, { assessmentRequest: { documentId: { $eq: returned.documentId } } });
  assert.equal(returnedRun.status, "failed", "RETURNED_DRAFT_RUN_STATUS");
  assert.equal(returned.requestStatus, "draft", "RETURNED_REQUEST_STATUS");
});

test("every fixture event the analyst Home's Recent activity lists is older than the Phase 7 fixture's release, five days ago", async () => {
  await seedAt(NOW);
  // The feed shows the eight newest events (RECENT_ACTIVITY_LIMIT), and analyst-insights.spec.ts finds the Phase 7 release
  // among them, so no submission, questionnaire release or generation, generated draft or release here is newer.
  const before = Date.parse(`${addUtcDays(TODAY, -5)}T00:00:00.000Z`);
  const requests = (await findBy(UID.request, {})).filter((request) => String(request.requestNumber).startsWith(F.requestPrefix));
  const ids = requests.map((request) => request.documentId);
  const questionnaires = await findBy(UID.questionnaire, { assessmentRequest: { documentId: { $in: ids } } });
  const assessments = await findBy(UID.assessment, { assessmentRequest: { documentId: { $in: ids } } });
  // A request still a draft is outside the feed's review scope, so its return to draft is never listed.
  const listed = requests.filter((request) => request.requestStatus !== "draft");
  const events: [string, unknown][] = [
    ...listed.flatMap((request): [string, unknown][] => [[`${request.requestNumber}.submittedDate`, request.submittedDate], [`${request.requestNumber}.revertedAt`, request.revertedAt]]),
    ...questionnaires.flatMap((questionnaire): [string, unknown][] => ["generatedDate", "releasedAt", "revertedAt"].map((field) => [`${questionnaire.questionnaireNumber}.${field}`, questionnaire[field]])),
    ...assessments.flatMap((assessment): [string, unknown][] => ["generatedDate", "approvalDate"].map((field) => [`${assessment.assessmentNumber}.${field}`, assessment[field]])),
  ];
  assert.ok(events.some(([, value]) => value), "THE_FIXTURE_HAS_FEED_EVENTS");
  for (const [event, value] of events) {
    if (value) assert.ok(Date.parse(String(value)) < before, `FEED_EVENT_NEWER_THAN_THE_PHASE_7_RELEASE_${event}`);
  }
});

test("the fixture's requests are older by updatedAt than every other fixture request of Jane's", async () => {
  await withSeedEnvironment(enabled, async () => {
    await seedAnalystInsights(strapi as never, { now: () => new Date() });
    await seedQuestionnaireWorkflow(strapi as never);
    await seedAssessmentWorkflow(strapi as never);
    await seedAssessmentNavigationLifecycle(strapi as never);
    await seedRiskRegisterWorkflow(strapi as never);
    await seedManagementMetrics(strapi as never, { now: () => new Date() });
  });
  const requests = await findBy(UID.request, {}, { populate: { requestor: true } });
  const janes = requests.filter((request) => (request.requestor as Document | null)?.email === "jane.doe@idambox.com");
  const fixture = janes.filter((request) => String(request.requestNumber).startsWith(F.requestPrefix));
  const others = janes.filter((request) => !String(request.requestNumber).startsWith(F.requestPrefix));
  assert.equal(fixture.length, REQUEST_NUMBERS.length, "FIXTURE_REQUESTS_ARE_JANE'S");
  assert.ok(others.length >= 5, `JANES_OTHER_REQUESTS_${others.length}`);
  const newestFixture = Math.max(...fixture.map((request) => Date.parse(String(request.updatedAt))));
  const oldestOther = Math.min(...others.map((request) => Date.parse(String(request.updatedAt))));
  assert.ok(newestFixture < oldestOther, `FIXTURE_UPDATED_AFTER_ANOTHER_${new Date(newestFixture).toISOString()}_${new Date(oldestOther).toISOString()}`);
  // My risk assessments sorts by generatedDate, newest first: the fixture's assessments sort after every other of Jane's.
  const assessments = await findBy(UID.assessment, {}, { populate: { assessmentRequest: { populate: { requestor: true } } } });
  const janesAssessments = assessments.filter((assessment) => ((assessment.assessmentRequest as Document | null)?.requestor as Document | null)?.email === "jane.doe@idambox.com");
  const generated = (list: Document[]) => list.filter((assessment) => assessment.generatedDate).map((assessment) => Date.parse(String(assessment.generatedDate)));
  const fixtureAssessments = janesAssessments.filter((assessment) => String(assessment.assessmentNumber).startsWith("ASM-E2E-P21-"));
  const otherAssessments = janesAssessments.filter((assessment) => !String(assessment.assessmentNumber).startsWith("ASM-E2E-P21-"));
  assert.equal(generated(fixtureAssessments).length, fixtureAssessments.length, "FIXTURE_ASSESSMENTS_UNDATED");
  assert.ok(generated(otherAssessments).length >= 1, "JANES_OTHER_ASSESSMENTS");
  assert.ok(Math.max(...generated(fixtureAssessments)) < Math.min(...generated(otherAssessments)), "FIXTURE_ASSESSMENT_GENERATED_AFTER_ANOTHER");
});
