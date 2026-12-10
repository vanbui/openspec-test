import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test, { after, before, beforeEach } from "node:test";

import {
  createInsightAiRun,
  createInsightAssessment,
  createInsightHistoryRow,
  createInsightRequest,
  createInsightRisk,
  createInsightRound,
  historyChanges,
  writeInsightStageRows,
} from "./helpers/insight-fixtures";
import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";
import { addUtcMonths, startOfUtcMonth, utcToday } from "../src/csrm/insights/utc-date";

/*
 * Phase 21 (21-09; D-02, D-03 items 2 and 7, D-10, D-12, D-25, D-26; 21-RESEARCH R10): GET
 * /api/v1/reports/{reportKey}/records, the one drill-down read behind every cycle-times figure no canonical list can
 * reproduce. One service function returns the figure and its rows, so a figure's records total equals it; the route is
 * human Security Analyst only. Every request here sits in a division of its own, read as the report's scope (Phase 20
 * D-22), so no other test's rows decide a value, and every instant is an offset from the test's own UTC today.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const DAY_MS = 86_400_000;
/*
 * Phase 21 code review LW-09: the server reads its own clock per request, so this file's today must not change while it
 * runs. Its tests take about a minute; a run that would start within CLOCK_GUARD_MS of a UTC midnight (which is also every
 * month start) first waits until just after it, and today and the current month are read then, before any fixture is
 * seeded, so every seeded offset, every served asAt and every trend point are of one UTC day. Each test re-reads the
 * clock and refuses to go on in another day (UTC_DAY_ROLLED_OVER_DURING_TEST).
 */
const CLOCK_GUARD_MS = 5 * 60_000;
let today = utcToday(new Date());
let currentMonthStart = startOfUtcMonth(today);

before(async () => {
  const now = Date.now();
  const nextMidnight = Date.parse(`${utcToday(new Date(now))}T00:00:00.000Z`) + DAY_MS;
  if (nextMidnight - now < CLOCK_GUARD_MS) await new Promise((resolve) => setTimeout(resolve, nextMidnight - now + 1_000));
  today = utcToday(new Date());
  currentMonthStart = startOfUtcMonth(today);
});

beforeEach(() => {
  assert.equal(utcToday(new Date()), today, "UTC_DAY_ROLLED_OVER_DURING_TEST");
});
/** UTC midnight of `days` after today (negative before), plus `hours`. */
const instantAt = (days: number, hours: number): Date => new Date(Date.parse(`${today}T00:00:00.000Z`) + days * DAY_MS + hours * 3_600_000);

const DIVISION = "P21-09 records";
const division = encodeURIComponent(DIVISION);
const REPORT_PATH = "/api/v1/reports/cycle-times";
const RECORDS_PATH = `${REPORT_PATH}/records`;

// Phase 21 (21-11; D-14, D-26): the risk trend and the Risks behind a past point, in a division of their own.
const TREND_DIVISION = "P21-11 trend records";
const trendDivision = encodeURIComponent(TREND_DIVISION);
const TREND_REPORT_PATH = "/api/v1/reports/risk-trend";
const TREND_RECORDS_PATH = `${TREND_REPORT_PATH}/records`;
// Phase 21 (21-14; D-21, D-22, D-26): the AI assistance report and the runs behind its figures.
const AI_REPORT_PATH = "/api/v1/reports/ai-assistance";
const AI_RECORDS_PATH = `${AI_REPORT_PATH}/records`;
/** The first day of the month `offset` months from this one. */
const trendMonth = (offset: number): string => addUtcMonths(currentMonthStart, offset);
/** The `point` (YYYY-MM) of the month `offset` months from this one. */
const trendPoint = (offset: number): string => trendMonth(offset).slice(0, 7);
/** Day `day` of the month `offset` months from this one, at `hours` UTC. */
const trendInstant = (offset: number, day: number, hours = 10): Date => new Date(Date.parse(`${trendMonth(offset).slice(0, 8)}${String(day).padStart(2, "0")}T00:00:00.000Z`) + hours * 3_600_000);

// Tests compile into `.tmp/tests-dist/tests`; three parents resolve apps/backend, two more the repository root.
const repositoryDir = path.resolve(__dirname, "..", "..", "..", "..", "..");

type SpecSchema = {
  $ref?: string;
  type?: string | string[];
  properties?: Record<string, SpecSchema>;
  required?: string[];
  additionalProperties?: unknown;
  items?: SpecSchema;
  maxItems?: number;
  enum?: unknown[];
  format?: string;
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  oneOf?: SpecSchema[];
  anyOf?: SpecSchema[];
  discriminator?: { propertyName: string; mapping: Record<string, string> };
};
const specification = JSON.parse(readFileSync(path.join(repositoryDir, "docs", "references", "specification.json"), "utf8")) as {
  components?: { schemas?: Record<string, SpecSchema> };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function specComponent(name: string): SpecSchema {
  const component = specification.components?.schemas?.[name];
  assert.ok(component, `RECORDS_SPEC_COMPONENT_MISSING_${name}`);
  return component;
}

/**
 * Walks a served value against its published schema: every object's keys equal its closed properties, a union resolves
 * to the branch its discriminator names, and every leaf has its published type, enumeration, format and bounds.
 */
function assertMatchesSpec(value: unknown, reference: SpecSchema, label: string): void {
  const name = reference.$ref?.replace("#/components/schemas/", "") ?? null;
  const schema = name === null ? reference : specComponent(name);
  const at = name === null ? label : `${label}<${name}>`;
  if (schema.oneOf) {
    const discriminator = schema.discriminator;
    assert.ok(discriminator, `${at}_UNION_WITHOUT_DISCRIMINATOR`);
    assert.ok(isRecord(value), `${at}_UNION_VALUE_NOT_AN_OBJECT`);
    const branch = discriminator.mapping[String(value[discriminator.propertyName])];
    assert.ok(branch, `${at}_UNMAPPED_BRANCH_${String(value[discriminator.propertyName])}`);
    assert.ok(schema.oneOf.some((option) => option.$ref === branch), `${at}_BRANCH_OUTSIDE_THE_UNION_${branch}`);
    assertMatchesSpec(value, { $ref: branch }, at);
    return;
  }
  if (schema.anyOf) {
    if (value === null) {
      assert.ok(schema.anyOf.some((option) => option.type === "null"), `${at}_NULL_NOT_PUBLISHED`);
      return;
    }
    const options = schema.anyOf.filter((option) => option.type !== "null");
    assert.equal(options.length, 1, `${at}_AMBIGUOUS_ANY_OF`);
    assertMatchesSpec(value, options[0], at);
    return;
  }
  const types = Array.isArray(schema.type) ? schema.type : [schema.type];
  if (value === null) {
    assert.ok(types.includes("null"), `${at}_NULL_NOT_PUBLISHED`);
    return;
  }
  if (schema.enum) assert.ok(schema.enum.includes(value), `${at}_NOT_IN_THE_PUBLISHED_ENUM_${String(value)}`);
  if (types.includes("object")) {
    assert.ok(isRecord(value), `${at}_NOT_AN_OBJECT`);
    assert.equal(schema.additionalProperties, false, `${at}_OPEN_COMPONENT`);
    assert.deepEqual(Object.keys(value).sort(), Object.keys(schema.properties ?? {}).sort(), `${at}_KEYS`);
    for (const [property, propertySchema] of Object.entries(schema.properties ?? {})) assertMatchesSpec(value[property], propertySchema, `${at}.${property}`);
    return;
  }
  if (types.includes("array")) {
    assert.ok(Array.isArray(value), `${at}_NOT_A_LIST`);
    if (typeof schema.maxItems === "number") assert.ok(value.length <= schema.maxItems, `${at}_ABOVE_MAX_ITEMS`);
    assert.ok(schema.items, `${at}_ITEMS_UNPUBLISHED`);
    for (const [index, item] of value.entries()) assertMatchesSpec(item, schema.items, `${at}[${index}]`);
    return;
  }
  if (types.includes("string")) {
    assert.equal(typeof value, "string", `${at}_NOT_A_STRING`);
    if (schema.format === "date") assert.match(value as string, /^\d{4}-\d{2}-\d{2}$/, `${at}_NOT_A_DATE`);
    if (schema.format === "date-time") assert.ok(!Number.isNaN(Date.parse(value as string)), `${at}_NOT_A_DATE_TIME`);
    if (typeof schema.minLength === "number") assert.ok((value as string).length >= schema.minLength, `${at}_BELOW_MIN_LENGTH`);
    if (typeof schema.maxLength === "number") assert.ok((value as string).length <= schema.maxLength, `${at}_ABOVE_MAX_LENGTH`);
    return;
  }
  if (types.includes("boolean")) {
    assert.equal(typeof value, "boolean", `${at}_NOT_A_BOOLEAN`);
    return;
  }
  if (types.includes("integer")) assert.ok(Number.isSafeInteger(value), `${at}_NOT_AN_INTEGER`);
  else if (types.includes("number")) assert.ok(typeof value === "number" && Number.isFinite(value), `${at}_NOT_A_NUMBER`);
  else assert.fail(`${at}_UNPUBLISHED_TYPE`);
  if (typeof schema.minimum === "number") assert.ok((value as number) >= schema.minimum, `${at}_BELOW_MINIMUM`);
  if (typeof schema.maximum === "number") assert.ok((value as number) <= schema.maximum, `${at}_ABOVE_MAXIMUM`);
}

async function readJson(pathName: string, identity?: string): Promise<{ status: number; body: unknown; text: string }> {
  const harness = await harnessPromise;
  const response = await harness.request({ path: pathName, identity: identity ?? harness.identities.analyst });
  const text = await response.text();
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = null;
  }
  return { status: response.status, body, text };
}

type StageEpisodeRow = { requestNumber: string; durationDays: number; leftAt: string; enteredAt: string; round: unknown };
type RecordsBody = {
  data: { kind: string; figure: Record<string, unknown>; rows: Array<Record<string, unknown>> };
  meta: { pagination: { page: number; pageSize: number; pageCount: number; total: number }; scope: Record<string, unknown> };
};

/** One records read by Bob: 200, walked against the published ReportRecordsResponse. */
async function readRecords(query: string): Promise<RecordsBody> {
  const { status, body, text } = await readJson(`${RECORDS_PATH}?${query}`);
  assert.equal(status, 200, `RECORDS_READ_FAILED_${query}: ${text}`);
  assertMatchesSpec(body, { $ref: "#/components/schemas/ReportRecordsResponse" }, `RECORDS_${query}`);
  return body as RecordsBody;
}

async function readReport(query: string): Promise<Record<string, unknown>> {
  const { status, body, text } = await readJson(`${REPORT_PATH}?${query}`);
  assert.equal(status, 200, `REPORT_READ_FAILED_${query}: ${text}`);
  return (body as { data: Record<string, unknown> }).data;
}

/** Days in intake of the twelve episodes, slowest first once sorted: 20, 11, 10, ..., 1. */
const INTAKE_DAYS = [3, 1, 20, 2, 4, 6, 5, 8, 7, 10, 9, 11];

let fixtures: Promise<void> | null = null;

/**
 * Twelve requests in the division, each with one intake episode ending between 3 and 25 days ago; and one request whose
 * assessment had three acceptance rounds opened in the period: two returned and one recalled.
 */
function seedFixtures(): Promise<void> {
  fixtures ??= (async () => {
    const harness = await harnessPromise;
    for (const [index, days] of INTAKE_DAYS.entries()) {
      const leftAt = instantAt(-3 - index * 2, 9);
      const requestId = await createInsightRequest(harness, { number: `P219-RR-${String(index + 1).padStart(2, "0")}`, status: "under-review", division: DIVISION });
      await writeInsightStageRows(harness, requestId, [
        { stage: "intake", at: new Date(leftAt.getTime() - days * DAY_MS) },
        { stage: "questionnaire", at: leftAt },
      ]);
    }
    const accepting = await createInsightRequest(harness, { number: "P219-RR-ACC", status: "under-review", division: DIVISION });
    const assessment = await createInsightAssessment(harness, { requestDocumentId: accepting, number: "P219-RR-ASM-ACC" });
    await createInsightRound(harness, { assessmentDocumentId: assessment, kind: "acceptance", number: 1, openedAt: instantAt(-12, 9), closedAt: instantAt(-11, 9), outcome: "returned" });
    await createInsightRound(harness, { assessmentDocumentId: assessment, kind: "acceptance", number: 2, openedAt: instantAt(-10, 9), closedAt: instantAt(-9, 9), outcome: "recalled" });
    await createInsightRound(harness, { assessmentDocumentId: assessment, kind: "acceptance", number: 3, openedAt: instantAt(-8, 9), closedAt: instantAt(-7, 9), outcome: "returned" });
  })();
  return fixtures;
}

test("an analyst reads the episodes behind a stage's figures, slowest first, with a total equal to the figure (D-03 item 2, D-12, D-26; SC3)", async () => {
  await seedFixtures();
  const report = await readReport(`division=${division}`);
  const intake = (report.stages as Array<Record<string, unknown>>).find((stage) => stage.stage === "intake");
  assert.ok(intake, "REPORT_INTAKE_MISSING");
  assert.equal(intake.sampleSize, 12, "REPORT_INTAKE_SAMPLE");

  const body = await readRecords(`stage=intake&period=6&division=${division}`);
  assert.equal(body.data.kind, "stage-episodes", "RECORDS_KIND");
  // The figure is the report's own statistic for the stage, from the same read.
  const { slowest, ...statistic } = intake as Record<string, unknown> & { slowest: Array<{ requestNumber: string; durationDays: number }> };
  assert.deepEqual(body.data.figure, statistic, "RECORDS_FIGURE_NOT_THE_REPORTS");
  assert.deepEqual(body.meta.pagination, { page: 1, pageSize: 25, pageCount: 1, total: 12 }, "RECORDS_PAGINATION");
  assert.equal(body.meta.pagination.total, body.data.figure.sampleSize, "RECORDS_TOTAL_NOT_THE_FIGURE");
  const rows = body.data.rows as unknown as StageEpisodeRow[];
  assert.deepEqual(rows.map((row) => row.durationDays), [...INTAKE_DAYS].sort((left, right) => right - left), "RECORDS_NOT_SLOWEST_FIRST");
  // The report's slowest items are the list's first rows.
  assert.deepEqual(rows.slice(0, slowest.length).map((row) => [row.requestNumber, row.durationDays]), slowest.map((row) => [row.requestNumber, row.durationDays]), "RECORDS_SLOWEST_NOT_THE_REPORTS");
  for (const row of rows) {
    assert.match(row.requestNumber, /^P219-RR-\d{2}$/, "RECORDS_ROW_OUTSIDE_THE_SCOPE");
    assert.equal(row.round, null, "RECORDS_INTAKE_HAS_NO_ROUND");
    assert.equal(Math.round((Date.parse(row.leftAt) - Date.parse(row.enteredAt)) / DAY_MS * 10) / 10, row.durationDays, "RECORDS_DURATION");
  }
  assert.deepEqual(body.meta.scope, { asAt: today, period: 6, scope: { assessmentType: null, division: DIVISION, businessUnit: null } }, "RECORDS_SCOPE");

  // A page of five: rows six to ten of the same list.
  const page = await readRecords(`stage=intake&period=6&division=${division}&pageSize=5&page=2`);
  assert.deepEqual(page.data.rows, body.data.rows.slice(5, 10), "RECORDS_PAGE_TWO");
  assert.deepEqual(page.meta.pagination, { page: 2, pageSize: 5, pageCount: 3, total: 12 }, "RECORDS_PAGE_TWO_PAGINATION");
  assert.deepEqual(page.data.figure, body.data.figure, "RECORDS_PAGE_CHANGED_THE_FIGURE");
  // A page past the last is empty, with the same total.
  const past = await readRecords(`stage=intake&division=${division}&pageSize=5&page=4`);
  assert.deepEqual([past.data.rows.length, past.meta.pagination.total], [0, 12], "RECORDS_PAGE_PAST_THE_LAST");

  // A stage with no episode in the scope lists none.
  const rework = await readRecords(`stage=rework&division=${division}`);
  assert.deepEqual([rework.data.figure.sampleSize, rework.data.rows.length, rework.meta.pagination.total, rework.meta.pagination.pageCount], [0, 0, 0, 0], "RECORDS_EMPTY_STAGE");
});

test("an analyst reads the rounds behind a round measure and each acceptance outcome, totals equal to the report's (D-10, D-26)", async () => {
  await seedFixtures();
  const report = await readReport(`division=${division}`);
  const outcomes = report.acceptanceRoundOutcomes as { any: number; recalled: number; returned: number };
  assert.deepEqual(outcomes, { any: 3, recalled: 1, returned: 2 }, "REPORT_OUTCOMES");

  for (const outcome of ["returned", "recalled", "any"] as const) {
    const body = await readRecords(`measure=acceptance-rounds&roundOutcome=${outcome}&division=${division}`);
    assert.equal(body.data.kind, "round-measure", `RECORDS_KIND_${outcome}`);
    assert.equal(body.data.figure.measure, "acceptance-rounds", `RECORDS_MEASURE_${outcome}`);
    assert.equal(body.data.figure.roundOutcome, outcome, `RECORDS_OUTCOME_${outcome}`);
    assert.equal(body.data.figure.sampleSize, outcomes[outcome], `RECORDS_FIGURE_NOT_THE_REPORTS_${outcome}`);
    assert.equal(body.meta.pagination.total, outcomes[outcome], `RECORDS_TOTAL_NOT_THE_FIGURE_${outcome}`);
    assert.equal(body.data.rows.length, outcomes[outcome], `RECORDS_ROWS_${outcome}`);
    for (const row of body.data.rows) {
      assert.equal(row.assessmentNumber, "P219-RR-ASM-ACC", `RECORDS_ROW_OUTSIDE_THE_SCOPE_${outcome}`);
      assert.equal((row.round as { kind: string }).kind, "acceptance", `RECORDS_ROW_NOT_AN_ACCEPTANCE_ROUND_${outcome}`);
    }
  }

  // Every round measure's figure is the report's own, and its rows are its sample.
  const measures = report.rounds as Array<Record<string, unknown>>;
  for (const measure of measures) {
    const body = await readRecords(`measure=${String(measure.measure)}&division=${division}`);
    assert.deepEqual(body.data.figure, { ...measure, roundOutcome: null }, `RECORDS_MEASURE_NOT_THE_REPORTS_${String(measure.measure)}`);
    assert.equal(body.meta.pagination.total, measure.sampleSize, `RECORDS_MEASURE_TOTAL_${String(measure.measure)}`);
  }
});

test("every identity other than the human analyst is refused the records read, without a figure or a row (D-02, D-25)", async () => {
  const harness = await harnessPromise;
  await seedFixtures();
  const identities = [
    ["owner", harness.identities.owner],
    ["otherRequestor", harness.identities.otherRequestor],
    ["riskOwner", harness.identities.riskOwner],
    ["serviceAnalystAgent", harness.identities.serviceAnalystAgent],
    ["analystAgent", harness.identities.analystAgent],
    ["inactiveAnalyst", harness.identities.inactiveAnalyst],
    ["no identity", undefined],
  ] as const;
  // Phase 21 (21-11; D-25; T-21-25): the trend's point records are refused alike. Phase 21 (21-14; D-25; T-21-33): and the
  // AI runs, with and without their filters.
  for (const pathName of [`${RECORDS_PATH}?stage=intake&division=${division}`, `${RECORDS_PATH}?measure=nonsense`, "/api/v1/reports/unknown/records", `${TREND_RECORDS_PATH}?point=${trendPoint(-3)}&rating=High`, AI_RECORDS_PATH, `${AI_RECORDS_PATH}?outcome=any&window=period`]) {
    for (const [label, identity] of identities) {
      const response = await (harness as AuthorizationHttpHarness).request({ path: pathName, identity });
      assert.equal(response.status, 403, `RECORDS_DENIAL_FAILED_${label}_${pathName}`);
      const text = await response.text();
      assert.doesNotMatch(text, /SQL|stack|database/i, `RECORDS_DENIAL_LEAKED_INTERNALS_${label}_${pathName}`);
      assert.doesNotMatch(text, /P219-|P2111-|P2114-|durationDays|sampleSize|ratingThen|runDocumentId/, `RECORDS_DENIAL_LEAKED_DATA_${label}_${pathName}`);
    }
    const missingToken = await harness.request({ path: pathName, identity: harness.identities.analyst, omitApiToken: true });
    assert.equal(missingToken.status, 401, `RECORDS_TOKEN_GATE_MISSING_${pathName}`);
  }
});

test("every drill-down query outside the closed set is one 400 naming REPORT_RECORDS_QUERY_INVALID, and a key with no drill-down is 404 (D-03 item 7)", async () => {
  await seedFixtures();
  const invalid = [
    "stage=released",
    "stage=triage",
    `stage=intake&measure=response-rounds&division=${division}`,
    "",
    "period=6&page=1",
    "measure=response-rounds&roundOutcome=returned",
    "stage=intake&roundOutcome=any",
    "roundOutcome=returned",
    "stage=intake&pageSize=20",
    "stage=intake&page=0",
    "stage=intake&page=1000001",
    "stage=intake&page=1.5",
    "stage=intake&stage=rework",
    "stage%5B%24eq%5D=intake",
    "stage=intake&period=3",
    "stage=intake&period=6&period=12",
    "stage=intake&assessmentType=Programme",
    "stage=intake&viewer=1",
    "stage=intake&point=2026-10",
    "stage=intake&sort=durationDays%3Aasc",
  ];
  for (const query of invalid) {
    const { status, body, text } = await readJson(`${RECORDS_PATH}?${query}`);
    assert.equal(status, 400, `RECORDS_REFUSAL_STATUS_${query}: ${text}`);
    const error = (body as { error?: { status?: number; message?: string; details?: { reason?: string } } } | null)?.error;
    assert.equal(error?.status, 400, `RECORDS_REFUSAL_ERROR_STATUS_${query}`);
    assert.equal(error?.message, "CSRM report records query is invalid.", `RECORDS_REFUSAL_MESSAGE_${query}`);
    assert.equal(error?.details?.reason, "REPORT_RECORDS_QUERY_INVALID", `RECORDS_REFUSAL_REASON_${query}`);
    assert.doesNotMatch(text, /SQL|stack|database|P219-|durationDays/i, `RECORDS_REFUSAL_LEAKED_${query}`);
  }
  for (const pathName of [
    "/api/v1/reports/risk-exposure/records?stage=intake",
    "/api/v1/reports/treatment-performance/records",
    "/api/v1/reports/assessment-throughput/records?measure=response-rounds",
    "/api/v1/reports/control-effectiveness/records?x=1",
    "/api/v1/reports/nonsense/records?stage=intake",
    "/api/v1/reports/Cycle-Times/records?stage=intake",
  ]) {
    const { status, body, text } = await readJson(pathName);
    assert.equal(status, 404, `RECORDS_NOT_FOUND_STATUS_${pathName}: ${text}`);
    assert.equal((body as { error?: { message?: string } } | null)?.error?.message, "CSRM report was not found.", `RECORDS_NOT_FOUND_MESSAGE_${pathName}`);
  }
});

/*
 * Phase 21 (21-09 Task 3; D-02, D-25; ruling 13): each report needs the reads it discloses. Bob without the Risk
 * Register read is refused the records with today's insight denial; without Phase 12's run read he is refused the AI
 * assistance report's records (served from 21-14, so with the run read they are listed), and keeps the cycle-times
 * records.
 */
test("Bob without an underlying read is refused the records with the insight denial, and the AI report's records need the run read", async () => {
  const harness = await harnessPromise;
  await seedFixtures();
  // The insight denial over HTTP: the report read's own 403 body, which names no reason.
  let insightDenial: unknown = null;
  await harness.withRoleOperationWithdrawn("Security Analyst", "GET:/api/v1/risks", async () => {
    const records = await readJson(`${RECORDS_PATH}?stage=intake&division=${division}`);
    const report = await readJson(`${REPORT_PATH}?division=${division}`);
    assert.equal(records.status, 403, `RECORDS_WITHOUT_THE_REGISTER_READ: ${records.text}`);
    assert.equal(report.status, 403, `REPORT_WITHOUT_THE_REGISTER_READ: ${report.text}`);
    assert.deepEqual(records.body, report.body, "RECORDS_DENIAL_NOT_THE_INSIGHT_DENIAL");
    assert.equal(records.text.includes("reason"), false, "RECORDS_DENIAL_NAMES_A_REASON");
    assert.doesNotMatch(records.text, /P219-|durationDays|sampleSize/, "RECORDS_DENIAL_LEAKED_DATA");
    insightDenial = report.body;
  });
  assert.ok(insightDenial !== null, "NO_INSIGHT_DENIAL_READ");
  const aiRecords = `/api/v1/reports/ai-assistance/records?outcome=failed`;
  assert.equal((await readJson(aiRecords)).status, 200, "AI_RECORDS_WITH_THE_RUN_READ");
  await harness.withRoleOperationWithdrawn("Security Analyst", "GET:/api/v1/ai_runs/{runId}", async () => {
    const refused = await readJson(aiRecords);
    assert.equal(refused.status, 403, `AI_RECORDS_WITHOUT_THE_RUN_READ: ${refused.text}`);
    assert.deepEqual(refused.body, insightDenial, "AI_RECORDS_DENIAL_NOT_THE_INSIGHT_DENIAL");
    const kept = await readJson(`${RECORDS_PATH}?stage=intake&division=${division}`);
    assert.equal(kept.status, 200, `CYCLE_TIMES_RECORDS_NEED_NO_RUN_READ: ${kept.text}`);
  });
});

/*
 * Phase 21 (21-11; D-03, D-14, D-25, D-26; F-W15; SC1): the Risks behind a past point of the risk trend. Relative to the
 * current month m0 (m-k is k months earlier): U1 (Project) released on day 10 of m-3 with R1 (High), R2 (High, closed on
 * day 5 of m-1), R3 (High, reviewed to Moderate on day 3 of m-2) and R4 (no rating); U2 (BAU) released on day 12 of m-3
 * with R5 (High). At the end of m-3, R1, R2, R3 and R5 were High and R4 not rated; at the end of m-1, R1 and R5 were High
 * and R3 Moderate.
 */
type TrendRow = { riskNumber: string; riskStatement: string; assessmentNumber: string; ratingThen: string; ratingNow: string; ratingNowState: string; released: string };
let trendFixtures: Promise<{ u1Released: Date; u2Released: Date }> | null = null;

function seedTrendFixtures(): Promise<{ u1Released: Date; u2Released: Date }> {
  trendFixtures ??= (async () => {
    const harness = await harnessPromise;
    const u1Released = trendInstant(-3, 10);
    const u2Released = trendInstant(-3, 12);
    const assessment = async (key: string, type: "Project" | "BAU", releasedAt: Date): Promise<string> => {
      const request = await createInsightRequest(harness, { number: `P2111-TR-${key}`, status: "approved", assessmentType: type, division: TREND_DIVISION });
      return createInsightAssessment(harness, { requestDocumentId: request, number: `P2111-TR-ASM-${key}`, releasedAt });
    };
    const u1 = await assessment("U1", "Project", u1Released);
    const u2 = await assessment("U2", "BAU", u2Released);
    const risk = (assessmentDocumentId: string, key: string, residualRating: string | null, closureDate?: string) =>
      createInsightRisk(harness, { assessmentDocumentId, number: `P2111-TR-${key}`, residualRating, ...(closureDate ? { closureDate } : {}) });
    await risk(u1, "R1", "High");
    const closedOn = trendInstant(-1, 5, 0).toISOString().slice(0, 10);
    const r2 = await risk(u1, "R2", "High", closedOn);
    const r3 = await risk(u1, "R3", "Moderate");
    await risk(u1, "R4", null);
    await risk(u2, "R5", "High");
    await createInsightHistoryRow(harness, { riskDocumentId: r3, kind: "residual-reviewed", occurredAt: trendInstant(-2, 3), changes: historyChanges([{ field: "residualRating", from: "High", to: "Moderate" }]) });
    await createInsightHistoryRow(harness, { riskDocumentId: r2, kind: "risk-closed", occurredAt: trendInstant(-1, 5, 12), changes: historyChanges([{ field: "closureDate", from: null, to: closedOn }]) });
    return { u1Released, u2Released };
  })();
  return trendFixtures;
}

type TrendMonth = { monthStart: string; partial: boolean; counts: Record<string, number> };
const TREND_RATING_KEYS = { Critical: "Critical", High: "High", Moderate: "Moderate", Low: "Low", "not-rated": "notRated" } as const;

async function readTrend(query: string): Promise<TrendMonth[]> {
  const { status, body, text } = await readJson(`${TREND_REPORT_PATH}?${query}`);
  assert.equal(status, 200, `TREND_READ_FAILED_${query}: ${text}`);
  return (body as { data: { months: TrendMonth[] } }).data.months;
}

async function readTrendRecords(query: string): Promise<RecordsBody> {
  const { status, body, text } = await readJson(`${TREND_RECORDS_PATH}?${query}`);
  assert.equal(status, 200, `TREND_RECORDS_READ_FAILED_${query}: ${text}`);
  assertMatchesSpec(body, { $ref: "#/components/schemas/ReportRecordsResponse" }, `TREND_RECORDS_${query}`);
  return body as RecordsBody;
}

test("an analyst reads the Risks behind a past trend point, with their rating then and now, totalling the point (D-14, D-26; SC1)", async () => {
  const { u1Released, u2Released } = await seedTrendFixtures();
  const months = await readTrend(`division=${trendDivision}`);
  const month = (offset: number) => months.find((entry) => entry.monthStart === trendMonth(offset)) as TrendMonth;
  assert.deepEqual([month(-3).counts.High, month(-3).counts.notRated, month(-1).counts.High, month(-1).counts.Moderate], [4, 1, 2, 1], "TREND_DIVISION_POINTS");

  const body = await readTrendRecords(`point=${trendPoint(-3)}&rating=High&division=${trendDivision}`);
  assert.equal(body.data.kind, "trend-point", "TREND_RECORDS_KIND");
  assert.deepEqual(body.data.figure, { monthStart: trendMonth(-3), rating: "High", available: true, count: 4 }, "TREND_RECORDS_FIGURE");
  assert.deepEqual(body.meta.pagination, { page: 1, pageSize: 25, pageCount: 1, total: 4 }, "TREND_RECORDS_PAGINATION");
  assert.deepEqual(body.meta.scope, { asAt: today, period: 12, scope: { assessmentType: null, division: TREND_DIVISION, businessUnit: null } }, "TREND_RECORDS_SCOPE");
  const rows = body.data.rows as unknown as TrendRow[];
  // Sorted by Risk number, each with its rating then and now, whether it is open now, and its release.
  assert.deepEqual(rows.map((row) => [row.riskNumber, row.assessmentNumber, row.ratingThen, row.ratingNow, row.ratingNowState, Date.parse(row.released)]), [
    ["P2111-TR-R1", "P2111-TR-ASM-U1", "High", "High", "open", u1Released.getTime()],
    ["P2111-TR-R2", "P2111-TR-ASM-U1", "High", "High", "closed", u1Released.getTime()],
    ["P2111-TR-R3", "P2111-TR-ASM-U1", "High", "Moderate", "open", u1Released.getTime()],
    ["P2111-TR-R5", "P2111-TR-ASM-U2", "High", "High", "open", u2Released.getTime()],
  ], "TREND_RECORDS_ROWS");
  assert.equal(rows[0]?.riskStatement, "Insight fixture risk P2111-TR-R1", "TREND_RECORDS_STATEMENT");

  // Not rated is the drill-down's not-rated; a page of two keeps the total.
  const notRated = await readTrendRecords(`point=${trendPoint(-3)}&rating=not-rated&division=${trendDivision}`);
  assert.deepEqual((notRated.data.rows as unknown as TrendRow[]).map((row) => [row.riskNumber, row.ratingThen, row.ratingNow]), [["P2111-TR-R4", "not-rated", "not-rated"]], "TREND_RECORDS_NOT_RATED");
  const page = await readTrendRecords(`point=${trendPoint(-3)}&rating=High&division=${trendDivision}&pageSize=5&page=1&period=6`);
  assert.equal(page.meta.pagination.total, 4, "TREND_RECORDS_SIX_MONTHS");

  // Every past point's records total the point, at every rating, unscoped by type and narrowed to BAU alike (D-26).
  const bau = await readTrend(`division=${trendDivision}&assessmentType=BAU`);
  for (const [query, figures] of [[`division=${trendDivision}`, months], [`division=${trendDivision}&assessmentType=BAU`, bau]] as const) {
    for (const offset of [-4, -3, -2, -1]) {
      const point = figures.find((entry) => entry.monthStart === trendMonth(offset)) as TrendMonth;
      for (const [rating, key] of Object.entries(TREND_RATING_KEYS)) {
        const records = await readTrendRecords(`point=${trendPoint(offset)}&rating=${rating}&${query}`);
        assert.equal(records.meta.pagination.total, point.counts[key], `TREND_RECORDS_TOTAL_NOT_THE_POINT_${offset}_${rating}_${query}`);
        assert.equal(records.data.figure.count, point.counts[key], `TREND_RECORDS_FIGURE_NOT_THE_POINT_${offset}_${rating}_${query}`);
      }
    }
  }
  const bauHigh = await readTrendRecords(`point=${trendPoint(-3)}&rating=High&division=${trendDivision}&assessmentType=BAU`);
  assert.deepEqual((bauHigh.data.rows as unknown as TrendRow[]).map((row) => row.riskNumber), ["P2111-TR-R5"], "TREND_RECORDS_BAU_DOES_NOT_NARROW");
});

test("a trend point outside the closed set, the current month or a month outside the period is one 400 naming REPORT_RECORDS_QUERY_INVALID (D-14, D-26; T-21-C1)", async () => {
  await seedTrendFixtures();
  const invalid = [
    `point=${trendPoint(0)}&rating=High`,
    `point=${trendPoint(-12)}&rating=High`,
    `point=${trendPoint(-6)}&rating=High&period=6`,
    `point=${trendPoint(1)}&rating=High`,
    "point=2026-13&rating=High",
    "point=2026-1&rating=High",
    `point=${trendPoint(-3)}-01&rating=High`,
    `point=${trendPoint(-3)}`,
    "rating=High",
    "",
    `point=${trendPoint(-3)}&rating=notRated`,
    `point=${trendPoint(-3)}&rating=none`,
    `point=${trendPoint(-3)}&rating=high`,
    `point=${trendPoint(-3)}&rating=High&rating=Low`,
    `point=${trendPoint(-3)}&point=${trendPoint(-2)}&rating=High`,
    `point=${trendPoint(-3)}&rating=High&stage=intake`,
    `point=${trendPoint(-3)}&rating=High&measure=response-rounds`,
    `point=${trendPoint(-3)}&rating=High&period=9`,
    `point=${trendPoint(-3)}&rating=High&assessmentType=Programme`,
    `point=${trendPoint(-3)}&rating=High&pageSize=20`,
  ];
  for (const query of invalid) {
    const { status, body, text } = await readJson(`${TREND_RECORDS_PATH}?${query}`);
    assert.equal(status, 400, `TREND_RECORDS_REFUSAL_STATUS_${query}: ${text}`);
    const error = (body as { error?: { status?: number; message?: string; details?: { reason?: string } } } | null)?.error;
    assert.equal(error?.message, "CSRM report records query is invalid.", `TREND_RECORDS_REFUSAL_MESSAGE_${query}`);
    assert.equal(error?.details?.reason, "REPORT_RECORDS_QUERY_INVALID", `TREND_RECORDS_REFUSAL_REASON_${query}`);
    assert.doesNotMatch(text, /SQL|stack|database|P2111-|ratingThen/i, `TREND_RECORDS_REFUSAL_LEAKED_${query}`);
  }
  // A cycle-times selector on the trend, or a trend selector on cycle-times, is refused by the other key alike.
  const crossed = await readJson(`${RECORDS_PATH}?point=${trendPoint(-3)}&rating=High`);
  assert.equal(crossed.status, 400, `CYCLE_TIMES_TOOK_A_POINT: ${crossed.text}`);
});

/*
 * Phase 21 (21-14; D-21 to D-23, D-25, D-26; G-3; F-W19, F-W20; SC4): the runs behind every AI assistance figure. One
 * request under review holds them, relative to today (D-k is k days before): F1 (assessment-draft, failed on D-2, job a,
 * attempt 1, provider alpha) completed on retry by F1R (attempt 2); F2 (questionnaire-generation, failed on D-1, no job);
 * I1 (assessment-draft, interrupted on D-3); OLD (assessment-draft, failed on D-9); OPEN (assessment-draft, completed on
 * D-5, provider "Azure OpenAI", lapsed by F1R) and RUN (questionnaire-generation, still running on D-4). Every run carries distinct seeded run
 * content, none of which may be served (T-21-32).
 */
const AI_SEEDED = ["P2114-RR-SEEDED-INSTRUCTION", "P2114-RR-SEEDED-SUMMARY", "P2114-RR-SEEDED-PROPOSAL", "P2114-RR-SEEDED-DECISION"] as const;
const AI_RUN_CONTENT = Object.freeze({ instruction: AI_SEEDED[0], contextSummary: { note: AI_SEEDED[1] }, proposal: { note: AI_SEEDED[2] }, decisions: [{ note: AI_SEEDED[3] }] });
let aiFixtures: Promise<Record<string, string>> | null = null;

function seedAiFixtures(): Promise<Record<string, string>> {
  aiFixtures ??= (async () => {
    const harness = await harnessPromise;
    const request = await createInsightRequest(harness, { number: "P2114-RR-AI", status: "under-review", division: "P21-14 AI runs" });
    const assessment = await createInsightAssessment(harness, { requestDocumentId: request, number: "P2114-RR-ASM-AI" });
    const ids: Record<string, string> = {};
    const run = async (key: string, input: Omit<Parameters<typeof createInsightAiRun>[1], "requestDocumentId">) => {
      ids[key] = await createInsightAiRun(harness, { requestDocumentId: request, ...AI_RUN_CONTENT, ...input });
    };
    await run("F1", { operation: "assessment-draft", status: "failed", startedAt: instantAt(-2, 9), assessmentDocumentId: assessment, providerName: "alpha", jobId: "p2114-rr-job-a", attempt: 1, failureCode: "AI_PROVIDER_FAILED", failureMessage: "The provider did not answer." });
    await run("F1R", { operation: "assessment-draft", status: "completed", startedAt: instantAt(-2, 10), completedAt: instantAt(-2, 11), assessmentDocumentId: assessment, providerName: "alpha", jobId: "p2114-rr-job-a", attempt: 2 });
    await run("F2", { operation: "questionnaire-generation", status: "failed", startedAt: instantAt(-1, 9), jobId: null, attempt: 1 });
    await run("I1", { operation: "assessment-draft", status: "interrupted", startedAt: instantAt(-3, 9), assessmentDocumentId: assessment, jobId: "p2114-rr-job-b", attempt: 1 });
    await run("OLD", { operation: "assessment-draft", status: "failed", startedAt: instantAt(-9, 9), jobId: "p2114-rr-job-c", attempt: 1 });
    // MD-03: a provider label outside [a-z0-9._-] (a configured CSRM_AI_PROVIDER_LABEL is free text) still opens its list.
    await run("OPEN", { operation: "assessment-draft", status: "completed", startedAt: instantAt(-5, 9), completedAt: instantAt(-5, 10), assessmentDocumentId: assessment, providerName: "Azure OpenAI" });
    await run("RUN", { operation: "questionnaire-generation", status: "running", startedAt: instantAt(-4, 9), jobId: "p2114-rr-job-d", attempt: 1 });
    return ids;
  })();
  return aiFixtures;
}

type AiRunRecordRow = { runDocumentId: string; operation: string; providerName: string; status: string; recovery: string | null; attempt: number | null; failureMessage: string | null; target: { kind: string; number: string }; startedBy: { displayName: string } | null };
type AiReport = {
  failedLastSevenDays: { count: number };
  runsInPeriod: number;
  failedOrInterruptedInPeriod: number;
  months: Array<{ monthStart: string; runs: number; failedOrInterrupted: number }>;
  byOperationAndProvider: Array<{ operation: string; providerName: string; completed: number; failed: number; interrupted: number }>;
  outcomes: Record<string, number>;
};

async function readAiReport(query = ""): Promise<{ data: AiReport; text: string }> {
  const { status, body, text } = await readJson(`${AI_REPORT_PATH}${query}`);
  assert.equal(status, 200, `AI_REPORT_READ_FAILED_${query}: ${text}`);
  return { data: (body as { data: AiReport }).data, text };
}

async function readAiRecords(query: string): Promise<{ body: RecordsBody; text: string }> {
  const { status, body, text } = await readJson(`${AI_RECORDS_PATH}${query === "" ? "" : `?${query}`}`);
  assert.equal(status, 200, `AI_RECORDS_READ_FAILED_${query}: ${text}`);
  assertMatchesSpec(body, { $ref: "#/components/schemas/ReportRecordsResponse" }, `AI_RECORDS_${query}`);
  return { body: body as RecordsBody, text };
}

/** Every run the records list for `query`, read a page of 50 at a time, and its total, which must equal `figure`. */
async function aiRecordsTotal(query: string, figure: number, label: string): Promise<string[]> {
  const { body } = await readAiRecords(`${query}${query === "" ? "" : "&"}pageSize=50`);
  assert.equal(body.data.figure.count, figure, `AI_RECORDS_FIGURE_NOT_THE_REPORT_${label}`);
  assert.equal(body.meta.pagination.total, figure, `AI_RECORDS_TOTAL_NOT_THE_REPORT_${label}`);
  assert.equal(body.data.rows.length, Math.min(figure, 50), `AI_RECORDS_ROWS_${label}`);
  return (body.data.rows as unknown as AiRunRecordRow[]).map((row) => row.runDocumentId);
}

test("an analyst reads the failed AI runs of the last seven days, newest first, with recovery and no run content, totalling the report's figure (D-21, D-22, D-26; F-W19; SC4)", async () => {
  const ids = await seedAiFixtures();
  const byId = new Map(Object.entries(ids).map(([key, id]) => [id, key]));
  const report = await readAiReport();
  assert.equal(report.data.failedLastSevenDays.count, 3, "AI_REPORT_FAILED_LAST_SEVEN_DAYS");

  const { body, text } = await readAiRecords("");
  assert.equal(body.data.kind, "ai-runs", "AI_RECORDS_KIND");
  assert.deepEqual(body.data.figure, { outcome: "failed-or-interrupted", window: "7d", count: 3, truncated: false }, "AI_RECORDS_FIGURE");
  assert.deepEqual(body.meta.pagination, { page: 1, pageSize: 25, pageCount: 1, total: 3 }, "AI_RECORDS_PAGINATION");
  assert.deepEqual(body.meta.scope, { asAt: today, period: 6, scope: { assessmentType: null, division: null, businessUnit: null } }, "AI_RECORDS_SCOPE");
  const rows = body.data.rows as unknown as AiRunRecordRow[];
  assert.deepEqual(rows.map((row) => [byId.get(row.runDocumentId), row.status, row.recovery]), [
    ["F2", "failed", null],
    ["F1", "failed", "completed-on-retry"],
    ["I1", "interrupted", null],
  ], "AI_RECORDS_ROWS_NEWEST_FIRST_WITH_RECOVERY");
  const f1 = rows.find((row) => row.runDocumentId === ids.F1);
  assert.deepEqual([f1?.operation, f1?.providerName, f1?.attempt, f1?.failureMessage, f1?.target.kind, f1?.target.number], ["assessment-draft", "alpha", 1, "The provider did not answer.", "assessment", "P2114-RR-ASM-AI"], "AI_RECORDS_F1");
  assert.equal(rows.find((row) => row.runDocumentId === ids.F2)?.target.kind, "request", "AI_RECORDS_NULL_JOB_TARGET");
  for (const seeded of AI_SEEDED) assert.equal(text.includes(seeded), false, `AI_RECORDS_SERVED_RUN_CONTENT_${seeded}`);
  assert.doesNotMatch(text, /"(instruction|contextSummary|proposal|decisions)":/, "AI_RECORDS_SERVED_A_CONTENT_PROPERTY");

  // Each filter narrows, single and exact, and a page keeps the total.
  assert.deepEqual((await aiRecordsTotal("outcome=interrupted", 1, "INTERRUPTED")).map((id) => byId.get(id)), ["I1"], "AI_RECORDS_INTERRUPTED");
  assert.deepEqual((await aiRecordsTotal("outcome=failed", 2, "FAILED")).map((id) => byId.get(id)), ["F2", "F1"], "AI_RECORDS_FAILED");
  assert.deepEqual((await aiRecordsTotal("operation=assessment-draft", 2, "OPERATION")).map((id) => byId.get(id)), ["F1", "I1"], "AI_RECORDS_OPERATION");
  assert.deepEqual((await aiRecordsTotal("provider=alpha", 1, "PROVIDER")).map((id) => byId.get(id)), ["F1"], "AI_RECORDS_PROVIDER");
  // MD-03: any stored provider name is matched exactly, as a bound value: a label with a space and capitals opens its run.
  assert.deepEqual((await aiRecordsTotal("outcome=any&window=period&provider=Azure%20OpenAI", 1, "PROVIDER_FREE_TEXT")).map((id) => byId.get(id)), ["OPEN"], "AI_RECORDS_PROVIDER_FREE_TEXT");
  assert.deepEqual(await aiRecordsTotal("outcome=any&window=period&provider=Alpha", 0, "PROVIDER_EXACT"), [], "AI_RECORDS_PROVIDER_IS_EXACT");
  assert.deepEqual((await aiRecordsTotal("window=period", 4, "PERIOD")).map((id) => byId.get(id)), ["F2", "F1", "I1", "OLD"], "AI_RECORDS_PERIOD");
  const second = await readAiRecords("window=period&pageSize=5&page=1&period=12");
  assert.equal(second.body.meta.pagination.total, 4, "AI_RECORDS_TWELVE_MONTHS");
  const past = await readAiRecords("pageSize=5&page=2");
  assert.deepEqual([past.body.data.rows.length, past.body.meta.pagination.total], [0, 3], "AI_RECORDS_PAGE_PAST_THE_LAST");
});

test("every AI assistance figure opens an equal list of runs: months, operation and provider, outcomes and the period (D-22, D-23, D-26)", async () => {
  const ids = await seedAiFixtures();
  for (const [query, period] of [["", 6], ["?period=12", 12]] as const) {
    const { data, text } = await readAiReport(query);
    for (const seeded of AI_SEEDED) assert.equal(text.includes(seeded), false, `AI_REPORT_SERVED_RUN_CONTENT_${seeded}${query}`);
    const periodQuery = `period=${period}`;
    assert.equal(data.runsInPeriod, 7, `AI_RUNS_IN_PERIOD${query}`);
    await aiRecordsTotal(`outcome=any&window=period&${periodQuery}`, data.runsInPeriod, `RUNS_IN_PERIOD${query}`);
    await aiRecordsTotal(`window=period&${periodQuery}`, data.failedOrInterruptedInPeriod, `FAILED_IN_PERIOD${query}`);
    for (const month of data.months) {
      const window = month.monthStart.slice(0, 7);
      await aiRecordsTotal(`outcome=any&window=${window}&${periodQuery}`, month.runs, `MONTH_RUNS_${window}${query}`);
      await aiRecordsTotal(`window=${window}&${periodQuery}`, month.failedOrInterrupted, `MONTH_FAILED_${window}${query}`);
    }
    for (const group of data.byOperationAndProvider) {
      const filter = `operation=${group.operation}&provider=${encodeURIComponent(group.providerName)}&window=period&${periodQuery}`;
      for (const outcome of ["completed", "failed", "interrupted"] as const) {
        await aiRecordsTotal(`outcome=${outcome}&${filter}`, group[outcome], `GROUP_${group.operation}_${group.providerName}_${outcome}${query}`);
      }
    }
    for (const [outcome, key] of [["confirmed", "confirmed"], ["edited", "edited"], ["dismissed-or-rejected", "dismissedOrRejected"], ["lapsed", "lapsed"], ["still-proposed", "stillProposed"]] as const) {
      await aiRecordsTotal(`outcome=${outcome}&window=period&${periodQuery}`, data.outcomes[key], `OUTCOME_${outcome}${query}`);
    }
  }
  const { data } = await readAiReport();
  assert.deepEqual(data.outcomes, { confirmed: 0, edited: 0, dismissedOrRejected: 0, lapsed: 1, stillProposed: 1 }, "AI_REPORT_OUTCOMES");
  assert.ok(data.byOperationAndProvider.some((group) => group.providerName === "Azure OpenAI"), "AI_REPORT_FREE_TEXT_PROVIDER_GROUP");
  assert.deepEqual(await aiRecordsTotal("outcome=lapsed&window=period", 1, "LAPSED_ROWS"), [ids.OPEN], "AI_RECORDS_LAPSED_IS_OPEN");
  const anyRows = await aiRecordsTotal("outcome=any&window=period", 7, "ANY_ROWS");
  assert.ok(anyRows.includes(ids.RUN), "AI_RECORDS_ANY_OMITS_THE_RUNNING_RUN");
  const { text } = await readAiRecords("outcome=still-proposed&window=period");
  for (const seeded of AI_SEEDED) assert.equal(text.includes(seeded), false, `AI_RECORDS_STILL_PROPOSED_SERVED_RUN_CONTENT_${seeded}`);
});

test("an AI runs query outside the closed set, or a month outside the period, is one 400 naming REPORT_RECORDS_QUERY_INVALID (D-22; T-21-C6)", async () => {
  await seedAiFixtures();
  const invalid = [
    "window=2025-01",
    `window=${trendPoint(-6)}`,
    `window=${trendPoint(-12)}&period=12`,
    `window=${trendPoint(1)}`,
    "window=2026-13",
    "window=7days",
    "window=7d&window=period",
    "outcome=Failed",
    "outcome=running",
    "outcome=failed&outcome=interrupted",
    "operation=Assessment-draft",
    "operation=unknown",
    `provider=${"a".repeat(201)}`,
    "provider=",
    "provider=alpha&provider=beta",
    "period=9",
    "assessmentType=Project",
    "division=Retail",
    "stage=intake",
    "point=2026-01&rating=High",
    "outcome%5B%24eq%5D=failed",
    "pageSize=20",
  ];
  for (const query of invalid) {
    const { status, body, text } = await readJson(`${AI_RECORDS_PATH}?${query}`);
    assert.equal(status, 400, `AI_RECORDS_REFUSAL_STATUS_${query}: ${text}`);
    const error = (body as { error?: { status?: number; message?: string; details?: { reason?: string } } } | null)?.error;
    assert.equal(error?.message, "CSRM report records query is invalid.", `AI_RECORDS_REFUSAL_MESSAGE_${query}`);
    assert.equal(error?.details?.reason, "REPORT_RECORDS_QUERY_INVALID", `AI_RECORDS_REFUSAL_REASON_${query}`);
    assert.doesNotMatch(text, /SQL|stack|database|P2114-|runDocumentId/i, `AI_RECORDS_REFUSAL_LEAKED_${query}`);
  }
  // A drill-down selector of the AI runs on another report is refused by that report alike.
  const crossed = await readJson(`${TREND_RECORDS_PATH}?point=${trendPoint(-3)}&rating=High&outcome=failed`);
  assert.equal(crossed.status, 400, `TREND_TOOK_AN_OUTCOME: ${crossed.text}`);
});
