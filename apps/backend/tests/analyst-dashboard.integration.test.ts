import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test, { after } from "node:test";

import { createInsightAiRun, INSIGHT_FIXTURE_UIDS, mountedModule, numericIdOf, writeInsightStageRows } from "./helpers/insight-fixtures";
import { startAuthorizationHttpHarness } from "./helpers/strapi-http-harness";
import dashboardController from "../src/api/csrm-analyst-insight/controllers/dashboard";
import { addUtcDays, utcToday } from "../src/csrm/insights/utc-date";

/*
 * DASH-01, D-02, D-03, D-05, D-09, D-14, D-18, D-21, D-24, D-34, D-36: the
 * analyst dashboard summary, computed on read over controlled fixtures whose
 * dates are offsets from the test's own UTC today. Every figure is asserted
 * literally and equal to the total of the list it opens.
 *
 * The mounted harness seeds the catalogue, users and the control library only,
 * plus two draft requests that no analyst figure counts, so the fixtures below
 * are the only dashboard sources in this file's database. The recent activity
 * test adds its own requests, questionnaires and assessments after every figure
 * test has run. The High and Critical truncation test adds four more Risks,
 * which changes the Risk figures, so it runs last.
 *
 * D-40 to D-42: Risk exposure counts released open Risks, the accepted ones
 * among them and the open Risks under assessment apart, each with the Risk
 * Register's own named branch, so every rating count equals the register list
 * filtered by that rating, state=open and its stage.
 *
 * Every served level is pinned literally and against its published closed
 * component, and the whole body is walked against DashboardSummaryResponse.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const today = utcToday(new Date());
const D = (days: number): string => addUtcDays(today, days);
/** The ISO instant at UTC midnight of `date`. Every Task 1 fixture timestamp is one of these, before today. */
const at = (date: string): string => `${date}T00:00:00.000Z`;

const SUMMARY_PATH = "/api/v1/dashboard/summary";

// Tests compile into `.tmp/tests-dist/tests`; three parents resolve apps/backend,
// two more resolve the repository root.
const repositoryDir = path.resolve(__dirname, "..", "..", "..", "..", "..");

type SpecSchema = {
  $ref?: string;
  type?: string | string[];
  properties?: Record<string, SpecSchema>;
  additionalProperties?: unknown;
  items?: SpecSchema;
  maxItems?: number;
  enum?: unknown[];
  format?: string;
  minimum?: number;
  anyOf?: SpecSchema[];
};
const specification = JSON.parse(
  readFileSync(path.join(repositoryDir, "docs", "references", "specification.json"), "utf8"),
) as { components?: { schemas?: Record<string, SpecSchema> } };

function specComponent(componentName: string): SpecSchema {
  const component = specification.components?.schemas?.[componentName];
  assert.ok(component, `DASHBOARD_SPEC_COMPONENT_MISSING_${componentName}`);
  return component;
}

/** The published property names of a closed spec component, sorted: exactly what the server may serve. */
function specKeys(componentName: string): string[] {
  const component = specComponent(componentName);
  assert.equal(component.additionalProperties, false, `DASHBOARD_SPEC_COMPONENT_OPEN_${componentName}`);
  return Object.keys(component.properties ?? {}).sort();
}

const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

/**
 * Walks a served value against its published schema: every object's keys
 * equal its closed component's properties, and every leaf has its published
 * type, enumeration, format and bounds. A closed web parser that would refuse
 * what Strapi serves fails here first.
 */
function assertMatchesSpec(value: unknown, reference: SpecSchema, label: string): void {
  const name = reference.$ref?.replace("#/components/schemas/", "") ?? null;
  const schema = name === null ? reference : specComponent(name);
  const at = name === null ? label : `${label}<${name}>`;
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
    for (const [property, propertySchema] of Object.entries(schema.properties ?? {})) {
      assertMatchesSpec(value[property], propertySchema, `${at}.${property}`);
    }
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
    if (schema.format === "date-time") assert.match(value as string, ISO_INSTANT, `${at}_NOT_A_DATE_TIME`);
    return;
  }
  if (types.includes("boolean")) {
    assert.equal(typeof value, "boolean", `${at}_NOT_A_BOOLEAN`);
    return;
  }
  if (types.includes("integer")) assert.ok(Number.isSafeInteger(value), `${at}_NOT_AN_INTEGER`);
  else assert.fail(`${at}_UNPUBLISHED_TYPE`);
  if (typeof schema.minimum === "number") assert.ok((value as number) >= schema.minimum, `${at}_BELOW_MINIMUM`);
}

// The served key sets, restated literally at every level.
const ENVELOPE_KEYS = ["data"];
// Phase 20 (20-11; D-22): exposureByAssessmentType. Phase 21 (21-15; D-18, D-21; SC4): failedAiRuns, served to a viewer
// whose granted state carries the run read, as the human analyst's does.
// Phase 21 (21-15 Task 2; D-12, D-18): queueAgeing. (Task 3; D-18, D-20): reviewsDue.
const SUMMARY_KEYS = ["dueSoonWindowDays", "exposureByAssessmentType", "failedAiRuns", "highCriticalRisks", "queueAgeing", "recentActivity", "reviewQueue", "reviewsDue", "riskExposure", "today", "treatmentsDue"];
const FAILED_AI_RUNS_KEYS = ["count", "windowStart"];
const QUEUE_AGEING_KEYS = ["predatingOpen", "recordedFrom", "team", "yours"];
const REVIEWS_DUE_KEYS = ["dueSoon", "notConfirmed", "overdue", "reviewerMissing"];
const REVIEW_QUEUE_KEYS = [
  "assessmentsDraft",
  "assessmentsInReview",
  "awaitingRequestor",
  "generationInProgress",
  "mine",
  "questionnairesReadyForReview",
  "requiresAttention",
  "unassigned",
];
// Phase 13 (D-15): the viewer's own queue counts. No `open` count is served, because no surface shows it.
const REVIEW_QUEUE_MINE_KEYS = ["awaitingRequestor", "generationInProgress", "requiresAttention", "withUnreadNotes"];
const RISK_EXPOSURE_KEYS = ["released", "releasedAccepted", "underAssessment"];
const RATING_COUNT_KEYS = ["Critical", "High", "Low", "Moderate", "notRated", "total"];
const HIGH_CRITICAL_KEYS = ["rows", "total", "truncated"];
// Phase 21 (21-15 Task 4; the follow-up amendment's item 2, WA-07; G-16): the governing date, always served.
const RISK_ROW_KEYS = ["documentId", "governingDate", "residualRating", "riskNumber", "riskStatement", "targetDate", "treatmentDueState"];
const TREATMENTS_DUE_KEYS = ["dueSoon", "overdue", "total"];
const RECENT_ACTIVITY_KEYS = ["rows", "truncated"];
const ACTIVITY_ITEM_KEYS = ["actorDisplayName", "documentId", "identifier", "kind", "occurredAt", "recordType", "title"];

type QuestionnaireState = "draft" | "submitted";
type RequestFixture = {
  requestStatus: string;
  submittedDays: number;
  questionnaire: QuestionnaireState | null;
  assessment: { assessmentStatus: string; generatedDays: number } | null;
};

/*
 * Five owner requests, one per queue position, carry every queue,
 * questionnaire and assessment figure. Each questionnaire hangs off its
 * request and is released by the analyst; each assessment sits on its request.
 */
const REQUESTS = {
  // Requires attention: submitted, nothing generated yet.
  Q1: { requestStatus: "submitted", submittedDays: -20, questionnaire: null, assessment: null },
  // Awaiting the Requestor: released, the Requestor is still drafting answers, no assessment.
  Q2: { requestStatus: "questionnaire-in-progress", submittedDays: -19, questionnaire: "draft", assessment: null },
  // Requires attention: the Requestor submitted, and the analyst has a draft assessment.
  Q3: { requestStatus: "risk-assessment-drafted", submittedDays: -18, questionnaire: "submitted", assessment: { assessmentStatus: "draft", generatedDays: -12 } },
  // Requires attention: in review. Its assessment (AX) parents every exposure Risk, so they are mutable and in scope.
  Q4: { requestStatus: "under-review", submittedDays: -17, questionnaire: "submitted", assessment: { assessmentStatus: "in-review", generatedDays: -11 } },
  // Requires attention: in review.
  Q5: { requestStatus: "under-review", submittedDays: -16, questionnaire: "submitted", assessment: { assessmentStatus: "in-review", generatedDays: -10 } },
} as const satisfies Record<string, RequestFixture>;
type RequestName = keyof typeof REQUESTS;

/*
 * Each Risk's parent: AX, the in-review assessment of Q4; AD, the draft assessment of Q3; AR, the
 * released assessment of RR (approved, with an approval date and an approver).
 */
type RiskParent = "AX" | "AD" | "AR";
type RiskFixture = {
  parent: RiskParent;
  residualRating: string | null;
  targetDate: string | null;
  closureDate?: string;
  treatmentAction?: "Accept" | "Treat";
  /** Phase 20 (G-16): the governing date of a tracked treatment, with the target date as its fallback. */
  treatmentResolveDate?: string;
};
/**
 * Every exposure Risk is In Progress. Under assessment (AX and AD): C1, H1, H2, M1, MA, N1 and DL1;
 * MA's Accept is a draft's, so it never counts as accepted (D-41). Released (AR): RC1, RH1, RM1 (the
 * one accepted), RL1 and RO1, whose rating is off the ladder, so it is not rated. X1 and RX1 are
 * closed, so they never count.
 */
const RISKS = {
  C1: { parent: "AX", residualRating: "Critical", targetDate: D(5) },
  // Phase 20 D-04: a Treat Risk under assessment with a past target is not tracked, so never due.
  H1: { parent: "AX", residualRating: "High", targetDate: D(-3), treatmentAction: "Treat" },
  H2: { parent: "AX", residualRating: "High", targetDate: null },
  M1: { parent: "AX", residualRating: "Moderate", targetDate: D(30) },
  MA: { parent: "AX", residualRating: "Moderate", targetDate: null, treatmentAction: "Accept" },
  N1: { parent: "AX", residualRating: null, targetDate: null },
  X1: { parent: "AX", residualRating: "Critical", targetDate: D(-10), closureDate: D(-1) },
  DL1: { parent: "AD", residualRating: "Low", targetDate: null },
  RC1: { parent: "AR", residualRating: "Critical", targetDate: D(-4), treatmentAction: "Treat" },
  RH1: { parent: "AR", residualRating: "High", targetDate: D(10), treatmentAction: "Treat" },
  RM1: { parent: "AR", residualRating: "Moderate", targetDate: D(60), treatmentAction: "Accept" },
  // G-16: overdue by its resolve date, with no target date.
  RL1: { parent: "AR", residualRating: "Low", targetDate: null, treatmentAction: "Treat", treatmentResolveDate: D(-2) },
  RO1: { parent: "AR", residualRating: "Severe", targetDate: null },
  RX1: { parent: "AR", residualRating: "Moderate", targetDate: D(-20), closureDate: D(-2), treatmentAction: "Accept" },
} as const satisfies Record<string, RiskFixture>;
type RiskName = keyof typeof RISKS;

const riskNumber = (name: string): string => `P7D-RSK-${name}`;
const riskStatement = (name: string): string => `P7D dashboard Risk ${name}`;

type Fixtures = {
  requests: Record<RequestName, string>;
  /** AX, the in-review parent of the Risks under assessment. */
  ax: string;
  /** AR, the released parent of the released Risks. */
  ar: string;
  risks: Record<RiskName | "P1", string>;
};

let fixtures: Promise<Fixtures> | null = null;

function seedDashboardFixtures(): Promise<Fixtures> {
  fixtures ??= (async () => {
    const harness = await harnessPromise;
    const owner = harness.users.owner;
    const analyst = harness.users.analyst;
    const requests = {} as Record<RequestName, string>;
    const assessments = {} as Partial<Record<RequestName, string>>;
    for (const [name, fixture] of Object.entries(REQUESTS) as Array<[RequestName, RequestFixture]>) {
      requests[name] = await harness.createFixtureDocument("api::csrm-assessment-request.csrm-assessment-request", {
        requestNumber: `P7D-RAR-${name}`,
        title: `P7D dashboard request ${name}`,
        requestStatus: fixture.requestStatus,
        requestor: owner,
        submittedDate: at(D(fixture.submittedDays)),
      });
      if (fixture.questionnaire !== null) {
        await harness.createQuestionnaireLifecycleFixture({
          requestDocumentId: requests[name],
          released: true,
          answerState: fixture.questionnaire,
        });
      }
      if (fixture.assessment !== null) {
        assessments[name] = await harness.createFixtureDocument("api::csrm-assessment.csrm-assessment", {
          assessmentNumber: `P7D-ASM-${name}`,
          assessmentStatus: fixture.assessment.assessmentStatus,
          summary: `P7D dashboard assessment ${name}`,
          assessmentRequest: requests[name],
          generatedDate: at(D(fixture.assessment.generatedDays)),
          generatedBy: analyst,
        });
      }
    }
    const ax = assessments.Q4;
    assert.ok(ax, "DASHBOARD_FIXTURE_AX_MISSING");
    const ad = assessments.Q3;
    assert.ok(ad, "DASHBOARD_FIXTURE_AD_MISSING");

    /*
     * AR: a released assessment, with the complete release facts (approved, an approval date and an
     * approver). Its request is approved, so it is in no action queue, and the assessment is in
     * neither the draft nor the in-review list. Its release, at a UTC midnight before today, is older
     * than every controlled activity event.
     */
    const releasedRequest = await harness.createFixtureDocument("api::csrm-assessment-request.csrm-assessment-request", {
      requestNumber: "P7D-RAR-RR",
      title: "P7D dashboard request RR",
      requestStatus: "approved",
      requestor: owner,
      submittedDate: at(D(-45)),
    });
    const ar = await harness.createFixtureDocument("api::csrm-assessment.csrm-assessment", {
      assessmentNumber: "P7D-ASM-RR",
      assessmentStatus: "approved",
      summary: "P7D released assessment",
      assessmentRequest: releasedRequest,
      approvalDate: at(D(-25)),
      assessmentDate: at(D(-25)),
      approvedBy: analyst,
      reviewedBy: analyst,
    });

    const parents: Record<RiskParent, string> = { AX: ax, AD: ad, AR: ar };
    const risks = {} as Record<RiskName | "P1", string>;
    for (const [name, fixture] of Object.entries(RISKS) as Array<[RiskName, RiskFixture]>) {
      risks[name] = await harness.createFixtureDocument("api::csrm-risk.csrm-risk", {
        riskNumber: riskNumber(name),
        riskStatement: riskStatement(name),
        assessment: parents[fixture.parent],
        treatmentStatus: "In Progress",
        ...(fixture.residualRating === null ? {} : { residualRating: fixture.residualRating }),
        ...(fixture.targetDate === null ? {} : { targetDate: fixture.targetDate }),
        ...(fixture.closureDate === undefined ? {} : { closureDate: fixture.closureDate }),
        ...(fixture.treatmentAction === undefined ? {} : { treatmentAction: fixture.treatmentAction }),
        ...(fixture.treatmentResolveDate === undefined ? {} : { treatmentResolveDate: fixture.treatmentResolveDate }),
      });
    }

    /*
     * Out of scope: an open, overdue Critical Risk whose parent is only
     * partially released (approved with an approval date but no approver), so
     * the Risk Register never discloses it. Its request is approved, so it is in
     * no action queue, and its assessment is in neither the draft nor the
     * in-review list.
     */
    const partialRequest = await harness.createFixtureDocument("api::csrm-assessment-request.csrm-assessment-request", {
      requestNumber: "P7D-RAR-P",
      title: "P7D dashboard request P",
      requestStatus: "approved",
      requestor: owner,
      submittedDate: at(D(-40)),
    });
    const partialAssessment = await harness.createFixtureDocument("api::csrm-assessment.csrm-assessment", {
      assessmentNumber: "P7D-ASM-P",
      assessmentStatus: "approved",
      summary: "P7D partially released assessment",
      assessmentRequest: partialRequest,
      approvalDate: at(D(-30)),
      assessmentDate: at(D(-30)),
    });
    risks.P1 = await harness.createFixtureDocument("api::csrm-risk.csrm-risk", {
      riskNumber: riskNumber("P1"),
      riskStatement: riskStatement("P1"),
      assessment: partialAssessment,
      residualRating: "Critical",
      treatmentStatus: "In Progress",
      targetDate: D(-6),
      treatmentAction: "Accept",
    });
    return { requests, ax, ar, risks };
  })();
  return fixtures;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function assertSameUtcDay(): void {
  assert.equal(utcToday(new Date()), today, "UTC_DAY_ROLLED_OVER_DURING_TEST");
}

function sortedKeys(value: unknown, label: string): string[] {
  assert.ok(isRecord(value), `${label}_NOT_AN_OBJECT`);
  return Object.keys(value).sort();
}

/** Pins one served level: its keys literally, and against the closed component the contract publishes for it. */
function assertKeys(value: unknown, expected: readonly string[], label: string, component: string): Record<string, unknown> {
  assert.deepEqual(sortedKeys(value, label), expected, `${label}_KEYS`);
  assert.deepEqual(sortedKeys(value, label), specKeys(component), `${label}_SPEC_KEYS_${component}`);
  return value as Record<string, unknown>;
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

type ActivityRow = {
  kind: string;
  recordType: string;
  documentId: string;
  identifier: string | null;
  title: string | null;
  actorDisplayName: string | null;
  occurredAt: string;
};

type Summary = {
  today: string;
  dueSoonWindowDays: number;
  reviewQueue: Record<string, number> & { mine: Record<string, number> };
  riskExposure: { released: Record<string, number>; releasedAccepted: Record<string, number>; underAssessment: Record<string, number> };
  highCriticalRisks: { rows: Array<Record<string, unknown>>; total: number; truncated: boolean };
  treatmentsDue: Record<string, number>;
  recentActivity: { rows: ActivityRow[]; truncated: boolean };
  failedAiRuns?: { count: number; windowStart: string } | null;
  queueAgeing: { recordedFrom: string | null; predatingOpen: number; team: AgeingTableShape; yours: AgeingTableShape } | null;
  reviewsDue: { overdue: number; dueSoon: number; notConfirmed: number; reviewerMissing: number } | null;
};
type AgeingTableShape = { rows: Array<{ stage: string; bands: Record<string, number>; total: number }>; total: number };

/**
 * The summary read by the human analyst. The whole body is walked against the
 * published DashboardSummaryResponse, and every served level (the envelope, the
 * summary, each section, each High and Critical row and each activity item) is
 * pinned literally and against its closed component.
 */
async function readSummary(identity?: string): Promise<Summary> {
  const { status, body, text } = await readJson(SUMMARY_PATH, identity);
  assert.equal(status, 200, `DASHBOARD_SUMMARY_READ_FAILED: ${text}`);
  assertMatchesSpec(body, { $ref: "#/components/schemas/DashboardSummaryResponse" }, "DASHBOARD");
  const envelope = assertKeys(body, ENVELOPE_KEYS, "DASHBOARD_ENVELOPE", "DashboardSummaryResponse");
  const data = assertKeys(envelope.data, SUMMARY_KEYS, "DASHBOARD_SUMMARY", "DashboardSummary");
  const queue = assertKeys(data.reviewQueue, REVIEW_QUEUE_KEYS, "DASHBOARD_REVIEW_QUEUE", "DashboardReviewQueue");
  assertKeys(queue.mine, REVIEW_QUEUE_MINE_KEYS, "DASHBOARD_REVIEW_QUEUE_MINE", "DashboardReviewQueueMine");
  const exposure = assertKeys(data.riskExposure, RISK_EXPOSURE_KEYS, "DASHBOARD_RISK_EXPOSURE", "DashboardRiskExposure");
  for (const part of RISK_EXPOSURE_KEYS) {
    assertKeys(exposure[part], RATING_COUNT_KEYS, `DASHBOARD_RISK_EXPOSURE_${part}`, "RatingCounts");
  }
  const highCritical = assertKeys(data.highCriticalRisks, HIGH_CRITICAL_KEYS, "DASHBOARD_HIGH_CRITICAL", "DashboardHighCriticalRisks");
  assert.ok(Array.isArray(highCritical.rows), "DASHBOARD_HIGH_CRITICAL_ROWS_NOT_A_LIST");
  for (const [index, row] of (highCritical.rows as unknown[]).entries()) {
    assertKeys(row, RISK_ROW_KEYS, `DASHBOARD_HIGH_CRITICAL_ROW_${index}`, "DashboardRiskRow");
  }
  assertKeys(data.treatmentsDue, TREATMENTS_DUE_KEYS, "DASHBOARD_TREATMENTS_DUE", "DashboardTreatmentsDue");
  if (data.failedAiRuns !== null) assertKeys(data.failedAiRuns, FAILED_AI_RUNS_KEYS, "DASHBOARD_FAILED_AI_RUNS", "DashboardFailedAiRuns");
  if (data.queueAgeing !== null) assertKeys(data.queueAgeing, QUEUE_AGEING_KEYS, "DASHBOARD_QUEUE_AGEING", "DashboardQueueAgeing");
  if (data.reviewsDue !== null) assertKeys(data.reviewsDue, REVIEWS_DUE_KEYS, "DASHBOARD_REVIEWS_DUE", "DashboardReviewsDue");
  const activity = assertKeys(data.recentActivity, RECENT_ACTIVITY_KEYS, "DASHBOARD_RECENT_ACTIVITY", "DashboardRecentActivity");
  assert.ok(Array.isArray(activity.rows), "DASHBOARD_RECENT_ACTIVITY_ROWS_NOT_A_LIST");
  for (const [index, row] of (activity.rows as unknown[]).entries()) {
    assertKeys(row, ACTIVITY_ITEM_KEYS, `DASHBOARD_ACTIVITY_ROW_${index}`, "ActivityItem");
  }
  return data as unknown as Summary;
}

/** The total of a list the analyst can open, from its own pagination. */
async function listTotal(pathName: string, identity?: string): Promise<number> {
  const { status, body, text } = await readJson(pathName, identity);
  assert.equal(status, 200, `LIST_READ_FAILED_${pathName}: ${text}`);
  const total = (body as { meta?: { pagination?: { total?: unknown } } } | null)?.meta?.pagination?.total;
  assert.ok(typeof total === "number" && Number.isSafeInteger(total), `LIST_TOTAL_MISSING_${pathName}`);
  return total;
}

/** The alert summary's count for one kind, read by the human analyst. */
async function alertCount(kind: string): Promise<number> {
  const { status, body, text } = await readJson("/api/v1/alerts/summary");
  assert.equal(status, 200, `ALERT_SUMMARY_READ_FAILED: ${text}`);
  const count = (body as { data?: { byKind?: Record<string, unknown> } } | null)?.data?.byKind?.[kind];
  assert.ok(typeof count === "number", `ALERT_SUMMARY_COUNT_MISSING_${kind}`);
  return count;
}

/** A High and Critical row; its governing date is the resolve date where recorded, else the target date (G-16). */
const riskRow = (created: Fixtures, name: string, residualRating: string, targetDate: string | null, treatmentDueState: string, governingDate: string | null = targetDate) => ({
  documentId: created.risks[name as RiskName],
  riskNumber: riskNumber(name),
  riskStatement: riskStatement(name),
  residualRating,
  targetDate,
  treatmentDueState,
  governingDate,
});

/*
 * D-15 (Phase 13): each of the viewer's own counts, and the team's pick-up pool, equals the total of the queue read the
 * Home opens for it, read by the same viewer: Assigned to me (`filters[assignee]=me`) by queue, its new notes over the
 * open queue, and Requests' requires-attention queue with nobody holding the request.
 */
const VIEWER_COUNT_LISTS = [
  ["requiresAttention", "/api/v1/assessment_requests?filters[queue]=requires-attention&filters[assignee]=me"],
  ["awaitingRequestor", "/api/v1/assessment_requests?filters[queue]=awaiting-requestor&filters[assignee]=me"],
  ["generationInProgress", "/api/v1/assessment_requests?filters[queue]=generation-in-progress&filters[assignee]=me"],
  ["withUnreadNotes", "/api/v1/assessment_requests?filters[queue]=open&filters[assignee]=me&filters[notes]=unread"],
] as const;
const UNASSIGNED_LIST = "/api/v1/assessment_requests?filters[queue]=requires-attention&filters[assignee]=unassigned";

async function assertViewerCountsEqualTheirLists(reviewQueue: Summary["reviewQueue"], label: string, identity?: string): Promise<void> {
  for (const [key, pathName] of VIEWER_COUNT_LISTS) {
    assert.equal(await listTotal(pathName, identity), reviewQueue.mine[key], `MINE_${key}_DIFFERS_FROM_ITS_LIST_${label}`);
  }
  assert.equal(await listTotal(UNASSIGNED_LIST, identity), reviewQueue.unassigned, `UNASSIGNED_DIFFERS_FROM_ITS_LIST_${label}`);
}

test("the review queue counts equal the totals of the review lists they open", async () => {
  assertSameUtcDay();
  await seedDashboardFixtures();
  const { reviewQueue } = await readSummary();

  // Q1, Q3, Q4 and Q5 require attention; Q2 waits on the Requestor. The boot drafts count nowhere.
  // Nobody holds any of them yet, so the analyst's own counts are zero and all four wait for pick-up (D-15).
  assert.deepEqual(reviewQueue, {
    requiresAttention: 4,
    awaitingRequestor: 1,
    generationInProgress: 0,
    questionnairesReadyForReview: 3,
    assessmentsDraft: 1,
    assessmentsInReview: 2,
    mine: { requiresAttention: 0, awaitingRequestor: 0, generationInProgress: 0, withUnreadNotes: 0 },
    unassigned: 4,
  }, "DASHBOARD_REVIEW_QUEUE");
  await assertViewerCountsEqualTheirLists(reviewQueue, "BOB_BEFORE_PICK_UP");

  // D-21: each queue figure is the queue page's own total.
  assert.equal(await listTotal("/api/v1/assessment_requests"), reviewQueue.requiresAttention, "REQUIRES_ATTENTION_DIFFERS_FROM_THE_QUEUE");
  assert.equal(
    await listTotal("/api/v1/assessment_requests?filters[queue]=awaiting-requestor"),
    reviewQueue.awaitingRequestor,
    "AWAITING_REQUESTOR_DIFFERS_FROM_THE_QUEUE",
  );
  assert.equal(
    await listTotal("/api/v1/assessment_requests?filters[queue]=generation-in-progress"),
    reviewQueue.generationInProgress,
    "GENERATION_IN_PROGRESS_DIFFERS_FROM_THE_QUEUE",
  );
  // The questionnaires of Q3, Q4 and Q5 hold submitted answers; Q2's answer is a draft.
  assert.equal(
    await listTotal("/api/v1/questionnaires?status=submitted"),
    reviewQueue.questionnairesReadyForReview,
    "READY_FOR_REVIEW_DIFFERS_FROM_THE_QUESTIONNAIRE_LIST",
  );
  assert.equal(await listTotal("/api/v1/risk_assessments?status=draft"), reviewQueue.assessmentsDraft, "DRAFT_DIFFERS_FROM_THE_ASSESSMENT_LIST");
  assert.equal(
    await listTotal("/api/v1/risk_assessments?status=in-review"),
    reviewQueue.assessmentsInReview,
    "IN_REVIEW_DIFFERS_FROM_THE_ASSESSMENT_LIST",
  );
  assertSameUtcDay();
});

/**
 * Phase 21 (21-15 Task 4; the follow-up amendment's item 1, ruling 17): the Accepted figures count confirmed acceptances
 * only, the Accepted risks view's own filters (21-12's decisionReview=confirmed), so each equals the list its link opens.
 */
const ACCEPTED_FILTERS = "&stage=released&treatmentAction=Accept&decisionReview=confirmed";

/** Each count of a RatingCounts with the register's own residualRating value: `none` for not rated (D-35). */
const EXPOSURE_RATING_FILTERS = [
  ["Critical", "Critical"],
  ["High", "High"],
  ["Moderate", "Moderate"],
  ["Low", "Low"],
  ["notRated", "none"],
] as const;

test("Risk exposure counts released open Risks apart from those under assessment, with the confirmed accepted released Risks, each equal to its Risk Register list (D-40, D-41, D-42; item 1)", async () => {
  assertSameUtcDay();
  await seedDashboardFixtures();
  const { riskExposure } = await readSummary();

  // RX1 is closed, RO1's rating is off the ladder, and P1's parent is only partially released.
  assert.deepEqual(riskExposure.released, { Critical: 1, High: 1, Moderate: 1, Low: 1, notRated: 1, total: 5 }, "DASHBOARD_RELEASED_EXPOSURE");
  // RM1 alone (never reviewed, so its acceptance stands): RX1 is closed, MA's Accept is a draft's and P1 is in neither stage.
  assert.deepEqual(riskExposure.releasedAccepted, { Critical: 0, High: 0, Moderate: 1, Low: 0, notRated: 0, total: 1 }, "DASHBOARD_ACCEPTED_EXPOSURE");
  // The in-review AX and the draft AD; X1 is closed.
  assert.deepEqual(riskExposure.underAssessment, { Critical: 1, High: 2, Moderate: 2, Low: 1, notRated: 1, total: 7 }, "DASHBOARD_UNDER_ASSESSMENT_EXPOSURE");

  // D-40: each figure is the total of the register list it opens, filtered by its own stage.
  const lists = [
    ["released", riskExposure.released, "&stage=released"],
    ["releasedAccepted", riskExposure.releasedAccepted, ACCEPTED_FILTERS],
    ["underAssessment", riskExposure.underAssessment, "&stage=under-assessment"],
  ] as const;
  for (const [label, counts, filters] of lists) {
    for (const [key, value] of EXPOSURE_RATING_FILTERS) {
      assert.equal(
        await listTotal(`/api/v1/risks?residualRating=${value}&state=open${filters}`),
        counts[key],
        `EXPOSURE_DIFFERS_FROM_THE_REGISTER_${label}_${key}`,
      );
    }
    assert.equal(await listTotal(`/api/v1/risks?state=open${filters}`), counts.total, `EXPOSURE_TOTAL_DIFFERS_FROM_THE_REGISTER_${label}`);
  }
  // The two stages partition the open register, so the two figures are never one total read twice.
  assert.equal(
    await listTotal("/api/v1/risks?state=open"),
    riskExposure.released.total + riskExposure.underAssessment.total,
    "EXPOSURE_STAGES_DO_NOT_PARTITION_THE_OPEN_REGISTER",
  );
  assertSameUtcDay();
});

test("the Home's exposure by assessment type lists Project, BAU, Other and Not set, each figure equal to its register list (Phase 20 D-22)", async () => {
  await seedDashboardFixtures();
  const summary = await readSummary();
  const rows = (summary as unknown as { exposureByAssessmentType: Array<{ assessmentType: string | null; critical: number; high: number; all: number }> }).exposureByAssessmentType;
  assert.deepEqual(rows.map((row) => row.assessmentType), ["Project", "BAU", "Other", null], "HOME_TYPE_ROWS_ORDER");
  for (const row of rows) {
    const type = row.assessmentType ?? "none";
    assert.equal(await listTotal(`/api/v1/risks?assessmentType=${type}&residualRating=Critical&state=open&stage=released`), row.critical, `HOME_TYPE_CRITICAL_${type}`);
    assert.equal(await listTotal(`/api/v1/risks?assessmentType=${type}&residualRating=High&state=open&stage=released`), row.high, `HOME_TYPE_HIGH_${type}`);
    assert.equal(await listTotal(`/api/v1/risks?assessmentType=${type}&state=open&stage=released`), row.all, `HOME_TYPE_ALL_${type}`);
  }
  assert.equal(rows.reduce((sum, row) => sum + row.all, 0), await listTotal("/api/v1/risks?state=open&stage=released"), "HOME_TYPES_NOT_THE_RELEASED_TOTAL");
});

test("the High and Critical residual Risks list released open Risks only, Critical first, then the earliest governing date, each with its treatment due state (D-42; item 2)", async () => {
  assertSameUtcDay();
  const created = await seedDashboardFixtures();
  const { highCriticalRisks } = await readSummary();

  // C1, H1 and H2 are under assessment, X1 is closed and P1's parent is only partially released.
  assert.deepEqual(highCriticalRisks, {
    rows: [
      riskRow(created, "RC1", "Critical", D(-4), "overdue"),
      riskRow(created, "RH1", "High", D(10), "due-soon"),
    ],
    total: 2,
    truncated: false,
  }, "DASHBOARD_HIGH_CRITICAL_RISKS");
  assert.equal(
    highCriticalRisks.rows.some((row) => row.documentId === created.risks.C1),
    false,
    "DASHBOARD_HIGH_CRITICAL_LISTS_A_CRITICAL_RISK_UNDER_ASSESSMENT",
  );
  // D-37: the total is the sum of the two released lists the footer opens.
  assert.equal(
    (await listTotal("/api/v1/risks?residualRating=Critical&state=open&stage=released"))
      + (await listTotal("/api/v1/risks?residualRating=High&state=open&stage=released")),
    highCriticalRisks.total,
    "HIGH_CRITICAL_TOTAL_DIFFERS_FROM_THE_RELEASED_LISTS",
  );
  assertSameUtcDay();
});

test("treatments due count the two treatment alert kinds over the alert list's own predicate", async () => {
  assertSameUtcDay();
  await seedDashboardFixtures();
  const { treatmentsDue } = await readSummary();

  /*
   * Phase 20 D-04, D-09: tracked treatments only. RC1 is overdue by its target date and RL1 by its resolve date; RH1 is
   * due soon. H1 and C1 sit under assessment, so they are not tracked; RM1 is accepted; X1, RX1 and P1 are out of scope.
   */
  assert.deepEqual(treatmentsDue, { overdue: 2, dueSoon: 1, total: 3 }, "DASHBOARD_TREATMENTS_DUE");
  // Each figure equals the register's dueState list, and the total their sum.
  assert.equal(await listTotal("/api/v1/risks?dueState=overdue"), treatmentsDue.overdue, "OVERDUE_DIFFERS_FROM_THE_REGISTER");
  assert.equal(await listTotal("/api/v1/risks?dueState=due-soon"), treatmentsDue.dueSoon, "DUE_SOON_DIFFERS_FROM_THE_REGISTER");
  assert.equal(treatmentsDue.total, treatmentsDue.overdue + treatmentsDue.dueSoon, "TREATMENTS_DUE_TOTAL_NOT_THE_SUM");
  assert.equal(treatmentsDue.overdue, await alertCount("risk-treatment-overdue"), "OVERDUE_DIFFERS_FROM_THE_ALERT_SUMMARY");
  assert.equal(treatmentsDue.dueSoon, await alertCount("risk-treatment-due-soon"), "DUE_SOON_DIFFERS_FROM_THE_ALERT_SUMMARY");
  assert.equal(
    await listTotal("/api/v1/alerts?kind=risk-treatment-overdue&kind=risk-treatment-due-soon"),
    treatmentsDue.total,
    "TREATMENTS_DUE_TOTAL_DIFFERS_FROM_THE_ALERT_LIST",
  );
  assertSameUtcDay();
});

test("the summary is stamped with the server's UTC today and the due-soon window", async () => {
  assertSameUtcDay();
  await seedDashboardFixtures();
  const summary = await readSummary();
  assert.equal(summary.today, today, "DASHBOARD_TODAY");
  assert.equal(summary.dueSoonWindowDays, 14, "DASHBOARD_DUE_SOON_WINDOW");
  assertSameUtcDay();
});

test("the summary refuses every identity other than the human analyst, and any query, without leaking a figure", async () => {
  const harness = await harnessPromise;
  await seedDashboardFixtures();
  const identities = [
    ["owner", harness.identities.owner],
    ["otherRequestor", harness.identities.otherRequestor],
    ["serviceAnalystAgent", harness.identities.serviceAnalystAgent],
    // Phase 21 (21-15; D-17, D-25): the risk owner persona sees personal figures only.
    ["riskOwner", harness.identities.riskOwner],
    ["analystAgent", harness.identities.analystAgent],
    ["inactiveAnalyst", harness.identities.inactiveAnalyst],
    ["no identity", undefined],
  ] as const;
  const leaks = /P7D-|reviewQueue|riskExposure|highCriticalRisks|treatmentsDue|recentActivity|failedAiRuns|queueAgeing|reviewsDue|Jane Doe|Bob Doe/;
  for (const pathName of [SUMMARY_PATH, `${SUMMARY_PATH}?x=1`]) {
    for (const [label, identity] of identities) {
      const response = await harness.request({ path: pathName, identity });
      assert.equal(response.status, 403, `DASHBOARD_DENIAL_FAILED_${label}_${pathName}`);
      const text = await response.text();
      assert.doesNotMatch(text, /SQL|stack|database/i, `DASHBOARD_DENIAL_LEAKED_INTERNALS_${label}_${pathName}`);
      assert.doesNotMatch(text, leaks, `DASHBOARD_DENIAL_LEAKED_DATA_${label}_${pathName}`);
    }
    const missingToken = await harness.request({ path: pathName, identity: harness.identities.analyst, omitApiToken: true });
    assert.equal(missingToken.status, 401, `DASHBOARD_TOKEN_GATE_MISSING_${pathName}`);
  }

  // The analyst's summary takes no query at all: one safe 400, before any read.
  for (const query of ["?x=1", `?today=${D(-1)}`, "?populate=*", "?filters[requestStatus]=draft", "?pageSize=5"]) {
    const { status, body, text } = await readJson(`${SUMMARY_PATH}${query}`);
    assert.equal(status, 400, `DASHBOARD_QUERY_NOT_REFUSED_${query}: ${text}`);
    assert.doesNotMatch(text, /SQL|stack|database/i, `DASHBOARD_QUERY_LEAKED_INTERNALS_${query}`);
    assert.doesNotMatch(text, leaks, `DASHBOARD_QUERY_LEAKED_DATA_${query}`);
    const error = (body as { error?: { status?: number; message?: string } } | null)?.error;
    assert.equal(error?.status, 400, `DASHBOARD_QUERY_ERROR_STATUS_${query}`);
    assert.equal(error?.message, "CSRM dashboard query is invalid.", `DASHBOARD_QUERY_ERROR_MESSAGE_${query}`);
  }
});

/*
 * Recent activity. NINE controlled in-scope events, T1 < T2 < ... < T9, cover
 * all seven kinds. Each is later than every other timestamp any fixture in
 * this file writes: those are UTC midnights before today, or the harness's
 * fixed 2026-08-15 questionnaire release. The feed shows eight, so it is
 * exactly T9 down to T2, and T1, the ninth, makes it truncated.
 *
 * Two excluded facts carry later instants, so a leak of either would top the
 * feed: T10 is the partially released assessment's approvalDate (it has no
 * generatedDate, which would be an in-scope "draft generated" event), and T11
 * is the still-draft request's revertedAt.
 */
const CONTROLLED_ACTIVITY_EVENTS = 9;
const activityStart = Date.now();
const T = (step: number): string => new Date(activityStart + step * 60_000).toISOString();

type ActivityFixtures = {
  resubmitted: string;
  generatedQuestionnaire: string;
  returnedQuestionnaire: string;
  releasedAssessment: string;
};

let activityFixtures: Promise<ActivityFixtures> | null = null;

function seedActivityFixtures(): Promise<ActivityFixtures> {
  activityFixtures ??= (async () => {
    const harness = await harnessPromise;
    await seedDashboardFixtures();
    const owner = harness.users.owner;
    const analyst = harness.users.analyst;
    const request = (name: string, data: Record<string, unknown>) =>
      harness.createFixtureDocument("api::csrm-assessment-request.csrm-assessment-request", {
        requestNumber: `P7D-ACT-${name}`,
        title: `P7D activity request ${name}`,
        requestor: owner,
        ...data,
      });

    // T1: submitted by the owner. It is the ninth event, so the feed does not show it.
    await request("R1", { requestStatus: "submitted", submittedDate: T(1) });
    // T3: returned to draft by the analyst; T6: resubmitted by the owner. Both are in scope.
    const resubmitted = await request("R2", {
      requestStatus: "submitted",
      revertReason: "Describe the data flows.",
      revertedAt: T(3),
      revertedBy: analyst,
      submittedDate: T(6),
    });
    // T11: returned to draft and still a draft, so outside the analyst scope (D-14).
    await request("R3", { requestStatus: "draft", revertReason: "Not ready yet.", revertedAt: T(11), revertedBy: analyst });

    // The questionnaire and assessment events hang off their own requests, submitted before T1.
    const generatedHost = await request("RQ1", { requestStatus: "questionnaire-in-progress", submittedDate: at(D(-2)) });
    const returnedHost = await request("RQ2", { requestStatus: "questionnaire-in-progress", submittedDate: at(D(-3)) });
    const releasedHost = await request("RA1", { requestStatus: "approved", submittedDate: at(D(-4)) });
    const partialHost = await request("RA2", { requestStatus: "under-review", submittedDate: at(D(-5)) });

    // T2: a draft generated for review; T5: released to the Requestor by the analyst.
    const generatedQuestionnaire = await harness.createFixtureDocument("api::csrm-questionnaire.csrm-questionnaire", {
      questionnaireNumber: "P7D-ACT-QUES-1",
      title: "P7D activity questionnaire generated and released",
      assessmentRequest: generatedHost,
      generatedDate: T(2),
      generatedBy: analyst,
      releasedAt: T(5),
      releasedBy: analyst,
    });
    // No questionnaire number (the attribute is optional). Generated before T1; T4: released by
    // the analyst; T8: returned to draft by the owner. Its events carry a null identifier.
    const returnedQuestionnaire = await harness.createFixtureDocument("api::csrm-questionnaire.csrm-questionnaire", {
      title: "P7D activity questionnaire returned to draft",
      assessmentRequest: returnedHost,
      generatedDate: at(D(-1)),
      generatedBy: analyst,
      releasedAt: T(4),
      releasedBy: analyst,
      revertReason: "One answer needs correcting.",
      revertedAt: T(8),
      revertedBy: owner,
    });
    // T7: a draft generated for review; T9: released with the complete triple by the analyst.
    const releasedAssessment = await harness.createFixtureDocument("api::csrm-assessment.csrm-assessment", {
      assessmentNumber: "P7D-ACT-ASM-1",
      assessmentStatus: "approved",
      summary: "P7D activity assessment released",
      assessmentRequest: releasedHost,
      generatedDate: T(7),
      generatedBy: analyst,
      approvalDate: T(9),
      assessmentDate: T(9),
      approvedBy: analyst,
      reviewedBy: analyst,
    });
    // T10: approved with an approval date but no approver, so it is not released; never generated.
    await harness.createFixtureDocument("api::csrm-assessment.csrm-assessment", {
      assessmentNumber: "P7D-ACT-ASM-2",
      assessmentStatus: "approved",
      summary: "P7D activity assessment partially released",
      assessmentRequest: partialHost,
      approvalDate: T(10),
      assessmentDate: T(10),
    });
    return { resubmitted, generatedQuestionnaire, returnedQuestionnaire, releasedAssessment };
  })();
  return activityFixtures;
}

test("recent activity lists the eight newest workflow events in the review scope, each with its named actor", async () => {
  const created = await seedActivityFixtures();
  const { recentActivity } = await readSummary();

  const generatedTitle = "P7D activity questionnaire generated and released";
  const returnedTitle = "P7D activity questionnaire returned to draft";
  const expected: ActivityRow[] = [
    {
      kind: "assessment-released",
      recordType: "assessment",
      documentId: created.releasedAssessment,
      identifier: "P7D-ACT-ASM-1",
      title: "P7D activity request RA1",
      actorDisplayName: "Bob Doe",
      occurredAt: T(9),
    },
    {
      kind: "questionnaire-returned-to-draft",
      recordType: "questionnaire",
      documentId: created.returnedQuestionnaire,
      identifier: null,
      title: returnedTitle,
      actorDisplayName: "Jane Doe",
      occurredAt: T(8),
    },
    {
      kind: "assessment-draft-generated",
      recordType: "assessment",
      documentId: created.releasedAssessment,
      identifier: "P7D-ACT-ASM-1",
      title: "P7D activity request RA1",
      actorDisplayName: null,
      occurredAt: T(7),
    },
    {
      kind: "request-submitted",
      recordType: "assessment-request",
      documentId: created.resubmitted,
      identifier: "P7D-ACT-R2",
      title: "P7D activity request R2",
      actorDisplayName: "Jane Doe",
      occurredAt: T(6),
    },
    {
      kind: "questionnaire-released",
      recordType: "questionnaire",
      documentId: created.generatedQuestionnaire,
      identifier: "P7D-ACT-QUES-1",
      title: generatedTitle,
      actorDisplayName: "Bob Doe",
      occurredAt: T(5),
    },
    {
      kind: "questionnaire-released",
      recordType: "questionnaire",
      documentId: created.returnedQuestionnaire,
      identifier: null,
      title: returnedTitle,
      actorDisplayName: "Bob Doe",
      occurredAt: T(4),
    },
    {
      kind: "request-returned-to-draft",
      recordType: "assessment-request",
      documentId: created.resubmitted,
      identifier: "P7D-ACT-R2",
      title: "P7D activity request R2",
      actorDisplayName: "Bob Doe",
      occurredAt: T(3),
    },
    {
      kind: "questionnaire-generated",
      recordType: "questionnaire",
      documentId: created.generatedQuestionnaire,
      identifier: "P7D-ACT-QUES-1",
      title: generatedTitle,
      actorDisplayName: null,
      occurredAt: T(2),
    },
  ];
  // The feed shows eight of the nine controlled events: T9 down to T2.
  assert.equal(expected.length, CONTROLLED_ACTIVITY_EVENTS - 1, "ACTIVITY_FIXTURE_ARITHMETIC");
  assert.deepEqual(recentActivity, { rows: expected, truncated: true }, "DASHBOARD_RECENT_ACTIVITY");

  // All seven kinds appear, and a generated draft is never attributed to anyone.
  assert.deepEqual(
    [...new Set(recentActivity.rows.map(({ kind }) => kind))].sort(),
    [
      "assessment-draft-generated",
      "assessment-released",
      "questionnaire-generated",
      "questionnaire-released",
      "questionnaire-returned-to-draft",
      "request-returned-to-draft",
      "request-submitted",
    ],
    "ACTIVITY_KINDS_NOT_ALL_SHOWN",
  );
  // Neither excluded fact leaks: the still-draft revert (T11) and the partial release (T10).
  assert.equal(recentActivity.rows.some(({ occurredAt }) => occurredAt === T(10) || occurredAt === T(11)), false, "ACTIVITY_EXCLUDED_FACT_LEAKED");
});

/*
 * 22-15 Task 3 (P22-E1 item 6, option (a); 22-UI-SPEC pilot amendment 11): a questionnaire the analyst started without
 * AI (22-14) is listed as started, by that analyst at the start's instant, never as generated. It runs after the feed's
 * own test, so its T12 event does not move that feed; it hangs off no request, so no queue or request figure moves.
 */
test("recent activity lists a questionnaire started without AI as started by its analyst at the start's instant, never as generated (P22-E1 item 6)", async () => {
  const created = await seedActivityFixtures();
  const harness = await harnessPromise;
  const startedAt = T(12);
  const started = await harness.createFixtureDocument("api::csrm-questionnaire.csrm-questionnaire", {
    questionnaireNumber: "P7D-ACT-QUES-S",
    title: "P7D activity questionnaire started without AI",
    governanceLog: [{ schemaVersion: 1, kind: "started-without-ai", at: startedAt, by: harness.users.analyst, reason: "AI_CLASSIFICATION_ABOVE_CEILING" }],
  });
  const { recentActivity } = await readSummary();
  assert.deepEqual(recentActivity.rows[0], {
    kind: "questionnaire-started",
    recordType: "questionnaire",
    documentId: started,
    identifier: "P7D-ACT-QUES-S",
    title: "P7D activity questionnaire started without AI",
    actorDisplayName: "Bob Doe",
    occurredAt: startedAt,
  }, "STARTED_QUESTIONNAIRE_ACTIVITY");
  assert.deepEqual(recentActivity.rows.filter(({ documentId }) => documentId === started).map(({ kind }) => kind), ["questionnaire-started"], "STARTED_QUESTIONNAIRE_READS_GENERATED");
  // The generated questionnaire is never read as started, and a generated event names no one.
  assert.equal(recentActivity.rows.some(({ kind, documentId }) => kind === "questionnaire-started" && documentId === created.generatedQuestionnaire), false, "GENERATED_READS_STARTED");
  assert.equal(recentActivity.rows.some(({ kind, actorDisplayName }) => kind === "questionnaire-generated" && actorDisplayName !== null), false, "GENERATED_ATTRIBUTED");
});

test("the High and Critical residual Risks are capped at five, flagged as truncated, and totalled in full", async () => {
  // This test adds four more released, open High Risks, which changes the Risk figures, so it runs last.
  assertSameUtcDay();
  const harness = await harnessPromise;
  const created = await seedDashboardFixtures();
  // Phase 21 (21-15 Task 4; item 2, G-16): E2's resolve date, before its target date, governs its place and its due state.
  const extra: Record<string, { targetDate: string | null; treatmentResolveDate?: string }> = {
    E1: { targetDate: D(-7) },
    E2: { targetDate: D(20), treatmentResolveDate: D(-9) },
    E3: { targetDate: null },
    E4: { targetDate: null },
  };
  const risks = { ...created.risks } as Record<string, string>;
  for (const [name, fixture] of Object.entries(extra)) {
    risks[name] = await harness.createFixtureDocument("api::csrm-risk.csrm-risk", {
      riskNumber: riskNumber(name),
      riskStatement: riskStatement(name),
      assessment: created.ar,
      residualRating: "High",
      treatmentStatus: "In Progress",
      // Phase 20 D-09: Treat, so each has a tracked treatment and a due state.
      treatmentAction: "Treat",
      ...(fixture.targetDate === null ? {} : { targetDate: fixture.targetDate }),
      ...(fixture.treatmentResolveDate === undefined ? {} : { treatmentResolveDate: fixture.treatmentResolveDate }),
    });
  }
  const withExtra: Fixtures = { ...created, risks: risks as Fixtures["risks"] };

  const { highCriticalRisks, riskExposure } = await readSummary();
  // Released only. Critical first; then the High Risks by governing date (item 2, G-16), undated last; undated ties by
  // Risk number (E3 before E4). E2's resolve date (9 days ago) comes before its target date and E1's, so it leads.
  assert.deepEqual(highCriticalRisks, {
    rows: [
      riskRow(withExtra, "RC1", "Critical", D(-4), "overdue"),
      riskRow(withExtra, "E2", "High", D(20), "overdue", D(-9)),
      riskRow(withExtra, "E1", "High", D(-7), "overdue"),
      riskRow(withExtra, "RH1", "High", D(10), "due-soon"),
      riskRow(withExtra, "E3", "High", null, "no-target-date"),
    ],
    total: 6,
    truncated: true,
  }, "DASHBOARD_HIGH_CRITICAL_RISKS_TRUNCATED");
  assert.equal(riskExposure.released.High, 5, "DASHBOARD_RELEASED_HIGH_AFTER_EXTRA_RISKS");
  assert.equal(
    await listTotal("/api/v1/risks?residualRating=High&state=open&stage=released"),
    riskExposure.released.High,
    "EXPOSURE_DIFFERS_FROM_THE_REGISTER_AFTER_EXTRA_RISKS",
  );
  assertSameUtcDay();
});

/*
 * D-15 (Phase 13; T-13-46): the summary's own counts belong to the viewer the policy resolved. Bob holds two requests
 * that need him (one with a note from Jane he has not read), one with the Requestor (Jane's note read) and one
 * released (an unread note, outside the open queue); the second analyst holds one that needs them, with Jane's note;
 * one more waits for pick-up. Each analyst's figures are literal and equal to the lists they open, read as that
 * analyst. Assignment and notes write no dashboard-counted Risk or activity fact, but the requests are new, so this
 * test runs after every literal figure test.
 */
const jsonBody = (body: unknown, method = "POST"): RequestInit => ({ method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const notesPath = (requestId: string, suffix = "") => `/api/v1/assessment_requests/${encodeURIComponent(requestId)}/notes${suffix}`;

async function addNote(requestId: string, identity: string, body: string): Promise<string> {
  const harness = await harnessPromise;
  const response = await harness.request({ path: notesPath(requestId), identity, init: jsonBody({ data: { body } }) });
  assert.equal(response.status, 200, `NOTE_NOT_ADDED_${identity}: ${await response.clone().text()}`);
  return String(((await response.json()) as { data: { documentId: string } }).data.documentId);
}

async function markRead(requestId: string, identity: string, throughNoteId: string): Promise<void> {
  const harness = await harnessPromise;
  const response = await harness.request({ path: notesPath(requestId, "/read"), identity, init: jsonBody({ data: { throughNoteId } }) });
  assert.equal(response.status, 200, `NOTES_NOT_MARKED_READ_${identity}`);
}

async function pickUp(requestId: string, identity: string, analyst: string): Promise<void> {
  const harness = await harnessPromise;
  const response = await harness.request({
    path: `/api/v1/assessment_requests/${encodeURIComponent(requestId)}/assignee`,
    identity,
    init: jsonBody({ data: { analyst, expectedAnalyst: null } }, "PUT"),
  });
  assert.equal(response.status, 200, `PICK_UP_FAILED_${identity}: ${await response.clone().text()}`);
}

test("each analyst's summary counts the requests that analyst holds, and the team's pick-up pool, each equal to its list (D-15)", async () => {
  assertSameUtcDay();
  const harness = await harnessPromise;
  await seedDashboardFixtures();
  const ids = harness.identities;
  const { analyst: bob, secondAnalyst } = harness.users;
  const before = (await readSummary()).reviewQueue;
  const request = (name: string, requestStatus: string) => harness.createFixtureDocument("api::csrm-assessment-request.csrm-assessment-request", {
    requestNumber: `P13D-RAR-${name}`,
    title: `P13 dashboard request ${name}`,
    requestStatus,
    requestor: harness.users.owner,
    submittedDate: at(D(-9)),
  });

  // B1: Bob holds it; Jane's note is new to him.
  const b1 = await request("B1", "submitted");
  await pickUp(b1, ids.analyst, bob);
  const b1Note = await addNote(b1, ids.owner, "The supplier hosts the data in Sydney.");
  // B2: Bob holds it; no notes.
  const b2 = await request("B2", "submitted");
  await pickUp(b2, ids.analyst, bob);
  // B3: with the Requestor; Bob holds it and has read Jane's note.
  const b3 = await request("B3", "questionnaire-in-progress");
  await harness.createQuestionnaireLifecycleFixture({ requestDocumentId: b3, released: true, answerState: "draft" });
  await pickUp(b3, ids.analyst, bob);
  await markRead(b3, ids.analyst, await addNote(b3, ids.owner, "I will finish the answers on Friday."));
  // B4: released and held by Bob, with a note nobody has read: outside the open queue, so never new work.
  const b4 = await request("B4", "approved");
  await harness.createQuestionnaireLifecycleFixture({ requestDocumentId: b4, released: true, answerState: "submitted" });
  await harness.createFixtureDocument("api::csrm-assessment.csrm-assessment", {
    assessmentNumber: "P13D-ASM-B4",
    assessmentStatus: "approved",
    summary: "P13 dashboard released assessment B4",
    assessmentRequest: b4,
    approvalDate: at(D(-3)),
    assessmentDate: at(D(-3)),
    approvedBy: bob,
    reviewedBy: bob,
  });
  await pickUp(b4, ids.analyst, bob);
  await harness.createRequestNoteFixtures(b4, 1);
  // S1: the second analyst holds it; Jane's note is new to both analysts, but it is not Bob's.
  const s1 = await request("S1", "submitted");
  await pickUp(s1, ids.secondAnalyst, secondAnalyst);
  await addNote(s1, ids.owner, "Please call me about the contract.");
  // U1: nobody holds it.
  await request("U1", "submitted");

  const bobs = (await readSummary()).reviewQueue;
  assert.deepEqual(bobs.mine, { requiresAttention: 2, awaitingRequestor: 1, generationInProgress: 0, withUnreadNotes: 1 }, "BOB_MINE");
  // The five Q fixtures and the activity test's requests are unchanged; U1 joins the pool.
  assert.equal(bobs.unassigned, before.unassigned + 1, "BOB_UNASSIGNED");
  assert.equal(bobs.requiresAttention, before.requiresAttention + 4, "TEAM_REQUIRES_ATTENTION");
  await assertViewerCountsEqualTheirLists(bobs, "BOB");

  const theirs = (await readSummary(ids.secondAnalyst)).reviewQueue;
  assert.deepEqual(theirs.mine, { requiresAttention: 1, awaitingRequestor: 0, generationInProgress: 0, withUnreadNotes: 1 }, "SECOND_ANALYST_MINE");
  // The team's figures are the same for every analyst; only `mine` is personal.
  const { mine: _bobsOwn, ...bobsTeam } = bobs;
  const { mine: _theirOwn, ...theirTeam } = theirs;
  assert.deepEqual(theirTeam, bobsTeam, "TEAM_FIGURES_DIFFER_BY_VIEWER");
  await assertViewerCountsEqualTheirLists(theirs, "SECOND_ANALYST", ids.secondAnalyst);

  // Reading is personal: once Bob reads Jane's note on B1, his new-notes count drops and the second analyst's stays.
  await markRead(b1, ids.analyst, b1Note);
  assert.equal((await readSummary()).reviewQueue.mine.withUnreadNotes, 0, "BOB_READ_NOT_COUNTED");
  assert.equal((await readSummary(ids.secondAnalyst)).reviewQueue.mine.withUnreadNotes, 1, "BOBS_READ_CHANGED_ANOTHER_ANALYST");
  assertSameUtcDay();
});

test("the summary controller refuses a caller the policy resolved no viewer for, before any read (T-13-46)", async () => {
  await harnessPromise;
  let status: number | undefined;
  let message: string | undefined;
  const ctx: Record<string, unknown> = {
    state: { csrmAuthorization: { analystInsightScope: "all", humanAnalyst: true } },
    query: {},
    forbidden(text: string) {
      status = 403;
      message = text;
      return { data: null, error: { status: 403, message: text } };
    },
  };
  const response = await dashboardController.summary(ctx) as { data?: unknown };
  assert.equal(status, 403, "SUMMARY_WITHOUT_VIEWER_NOT_REFUSED");
  assert.equal(message, "CSRM analyst insight access is denied.", "SUMMARY_WITHOUT_VIEWER_MESSAGE");
  assert.equal(response.data, null, "SUMMARY_WITHOUT_VIEWER_LEAKED_DATA");
});

/*
 * Phase 16 D-13, D-14, decision 11: a withdrawn Risk counts in no figure. WU, a Critical Risk with an overdue treatment
 * on an in-review assessment of its own (which a withdrawal, an accepted edit, keeps in review: D-23), is withdrawn and reinstated through the 16-05 operations; WR, a Critical, accepted
 * Risk with an overdue treatment on the released AR, carries the withdrawal facts through the fixture, as a Risk withdrawn
 * before its assessment was released does (an API withdrawal is refused on a released assessment). Withdrawn, the two
 * change no Risk figure; reinstated, each figure is back. The review queue and recent activity are request and
 * assessment figures, compared too, apart from the activity rows the curation itself writes. This test adds Risks, so
 * it runs last, and it leaves them withdrawn.
 */
type CurationOperation = "risk_withdrawals" | "risk_reinstatements";

async function curateRisks(operation: CurationOperation, assessmentId: string, riskIds: readonly string[], reason: string): Promise<void> {
  const harness = await harnessPromise;
  const response = await harness.request({
    path: `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/${operation}`,
    identity: harness.identities.analyst,
    init: { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ riskIds, reason }) },
  });
  assert.equal(response.status, 200, `DASHBOARD_${operation}_FAILED: ${await response.clone().text()}`);
}

/** Every Risk figure of the summary, the parts a Risk can move; the review queue is kept to prove nothing else moved. */
function riskFigures(summary: Summary): Record<string, unknown> {
  return {
    reviewQueue: summary.reviewQueue,
    riskExposure: summary.riskExposure,
    highCriticalRisks: summary.highCriticalRisks,
    treatmentsDue: summary.treatmentsDue,
  };
}

async function assertExposureEqualsTheRegister(label: string): Promise<void> {
  const { riskExposure } = await readSummary();
  const lists = [
    ["released", riskExposure.released, "&stage=released"],
    ["releasedAccepted", riskExposure.releasedAccepted, ACCEPTED_FILTERS],
    ["underAssessment", riskExposure.underAssessment, "&stage=under-assessment"],
  ] as const;
  for (const [part, counts, filters] of lists) {
    for (const [key, value] of EXPOSURE_RATING_FILTERS) {
      assert.equal(await listTotal(`/api/v1/risks?residualRating=${value}&state=open${filters}`), counts[key], `${label}_EXPOSURE_DIFFERS_FROM_THE_REGISTER_${part}_${key}`);
    }
    assert.equal(await listTotal(`/api/v1/risks?state=open${filters}`), counts.total, `${label}_EXPOSURE_TOTAL_DIFFERS_FROM_THE_REGISTER_${part}`);
  }
  const { treatmentsDue } = await readSummary();
  assert.equal(treatmentsDue.overdue, await alertCount("risk-treatment-overdue"), `${label}_OVERDUE_DIFFERS_FROM_THE_ALERTS`);
  assert.equal(treatmentsDue.dueSoon, await alertCount("risk-treatment-due-soon"), `${label}_DUE_SOON_DIFFERS_FROM_THE_ALERTS`);
}

test("a withdrawn Critical Risk with an overdue treatment changes no dashboard figure, and reinstating it restores each (Phase 16 D-13, D-14)", async () => {
  assertSameUtcDay();
  const harness = await harnessPromise;
  const created = await seedDashboardFixtures();
  const request = await harness.createFixtureDocument("api::csrm-assessment-request.csrm-assessment-request", {
    requestNumber: "P7D-RAR-WD",
    title: "P7D dashboard request WD",
    requestStatus: "under-review",
    requestor: harness.users.owner,
    submittedDate: at(D(-9)),
  });
  const draft = await harness.createFixtureDocument("api::csrm-assessment.csrm-assessment", {
    assessmentNumber: "P7D-ASM-WD",
    assessmentStatus: "in-review",
    summary: "P7D dashboard withdrawal assessment",
    assessmentRequest: request,
    reviewedBy: harness.users.analyst,
  });
  const without = riskFigures(await readSummary());

  const underAssessment = await harness.createFixtureDocument("api::csrm-risk.csrm-risk", {
    riskNumber: riskNumber("WU"), riskStatement: riskStatement("WU"), assessment: draft,
    residualRating: "Critical", treatmentStatus: "In Progress", targetDate: D(-7), treatmentAction: "Treat",
  });
  const released = await harness.createFixtureDocument("api::csrm-risk.csrm-risk", {
    riskNumber: riskNumber("WR"), riskStatement: riskStatement("WR"), assessment: created.ar,
    residualRating: "Critical", treatmentStatus: "In Progress", targetDate: D(-8), treatmentAction: "Accept",
  });
  // Phase 20 D-09: WU and WR have no tracked treatment, so WT, a released Treat Risk, carries the due figure.
  const tracked = await harness.createFixtureDocument("api::csrm-risk.csrm-risk", {
    riskNumber: riskNumber("WT"), riskStatement: riskStatement("WT"), assessment: created.ar,
    residualRating: "Low", treatmentStatus: "In Progress", targetDate: D(-6), treatmentAction: "Treat",
  });
  const withRisks = riskFigures(await readSummary());
  const exposure = (figures: Record<string, unknown>) => figures.riskExposure as Summary["riskExposure"];
  assert.equal(exposure(withRisks).underAssessment.Critical, exposure(without).underAssessment.Critical + 1, "WU_NOT_IN_UNDER_ASSESSMENT");
  assert.equal(exposure(withRisks).released.Critical, exposure(without).released.Critical + 1, "WR_NOT_IN_RELEASED");
  assert.equal(exposure(withRisks).releasedAccepted.Critical, exposure(without).releasedAccepted.Critical + 1, "WR_NOT_ACCEPTED");
  assert.notDeepEqual(withRisks.highCriticalRisks, without.highCriticalRisks, "WR_NOT_IN_HIGH_CRITICAL");
  assert.notDeepEqual(withRisks.treatmentsDue, without.treatmentsDue, "WITHDRAWAL_FIXTURES_NOT_DUE");

  const reason = "Proposed under the wrong Risk Type";
  const withdraw = async () => {
    await curateRisks("risk_withdrawals", draft, [underAssessment], reason);
    await harness.setRiskWithdrawalFactsFixture(released, { withdrawnAt: new Date().toISOString(), withdrawnBy: harness.users.analyst, withdrawalReason: reason });
    await harness.setRiskWithdrawalFactsFixture(tracked, { withdrawnAt: new Date().toISOString(), withdrawnBy: harness.users.analyst, withdrawalReason: reason });
  };
  await withdraw();
  assert.deepEqual(riskFigures(await readSummary()), without, "A_WITHDRAWN_RISK_CHANGED_A_DASHBOARD_FIGURE");
  await assertExposureEqualsTheRegister("WITHDRAWN");

  await curateRisks("risk_reinstatements", draft, [underAssessment], "Withdrawn by mistake");
  await harness.setRiskWithdrawalFactsFixture(released, { withdrawnAt: null, withdrawnBy: null, withdrawalReason: null });
  await harness.setRiskWithdrawalFactsFixture(tracked, { withdrawnAt: null, withdrawnBy: null, withdrawalReason: null });
  assert.deepEqual(riskFigures(await readSummary()), withRisks, "REINSTATING_DID_NOT_RESTORE_THE_DASHBOARD_FIGURES");
  await assertExposureEqualsTheRegister("REINSTATED");

  await withdraw();
  assert.deepEqual(riskFigures(await readSummary()), without, "WITHDRAWN_AGAIN_CHANGED_A_DASHBOARD_FIGURE");
  assertSameUtcDay();
});

/*
 * Phase 21 (21-15 Task 4; the follow-up amendment's item 1, option (a); ruling 17; superseding P20-E8's interim): the
 * Home's Accepted figures count the acceptances that stand, the Accepted risks view's decisionReview=confirmed list. An
 * acceptance confirmed at its review, and one whose review is due but not yet held, count; one not confirmed does not.
 */
test("item 1: the Home's accepted figures count confirmed acceptances only, each equal to the confirmed list it opens", async () => {
  const harness = await harnessPromise;
  const created = await seedDashboardFixtures();
  const before = (await readSummary()).riskExposure.releasedAccepted;
  const acceptance = (name: string, facts: Record<string, unknown>) => harness.createFixtureDocument("api::csrm-risk.csrm-risk", {
    riskNumber: riskNumber(name), riskStatement: riskStatement(name), assessment: created.ar, treatmentAction: "Accept", ...facts,
  });
  await acceptance("NC", { residualRating: "Moderate", decisionReviewDate: D(30), decisionReviewOutcome: "not-confirmed" });
  await acceptance("CF", { residualRating: "Moderate", decisionReviewDate: D(90), decisionReviewOutcome: "confirmed", riskOwner: harness.users.riskOwner });
  await acceptance("DU", { residualRating: "Low", decisionReviewDate: D(2), riskOwner: harness.users.riskOwner });
  const accepted = (await readSummary()).riskExposure.releasedAccepted;
  assert.equal(accepted.Moderate, before.Moderate + 1, "ACCEPTED_MODERATE_NOT_THE_CONFIRMED_ONE_ONLY");
  assert.equal(accepted.Low, before.Low + 1, "ACCEPTED_LOW_LEFT_OUT_THE_DUE_ACCEPTANCE");
  assert.equal(accepted.total, before.total + 2, "ACCEPTED_TOTAL_COUNTED_THE_ACCEPTANCE_NOT_CONFIRMED");
  // The acceptance not confirmed is still on the treatmentAction=Accept list, so the interim count would include it.
  assert.equal(
    await listTotal("/api/v1/risks?residualRating=Moderate&state=open&stage=released&treatmentAction=Accept"),
    accepted.Moderate + 1,
    "NOT_CONFIRMED_ACCEPTANCE_NOT_ON_THE_ACCEPT_LIST",
  );
  await assertExposureEqualsTheRegister("CONFIRMED");
});

/*
 * Phase 21 (21-15 Task 1; D-18, D-21; 07 D-34; SC4; F-B21; T-21-34, T-21-D1): failed AI runs of today and the six days
 * before, on Home. The runs hang off Q4, a request in the review scope, so no queue, questionnaire, assessment or Risk
 * figure moves; this test runs after every figure test. The count is 21-06's failedRunCount, equal to the AI assistance
 * report's own failed count and window. A viewer whose granted state lacks the run read gets no key at all, and a failed
 * read of this one figure serves null while every other figure is served.
 */
type AiRepositoryModule = { createAiAssistanceRepository: (strapi: unknown) => unknown };

async function summaryThroughTheController(state: Record<string, unknown>): Promise<Record<string, unknown>> {
  await harnessPromise;
  const ctx: Record<string, unknown> = { state, query: {} };
  const response = await dashboardController.summary(ctx) as { data?: unknown };
  assert.ok(isRecord(response.data), "SUMMARY_THROUGH_THE_CONTROLLER_NOT_SERVED");
  return JSON.parse(JSON.stringify(response.data)) as Record<string, unknown>;
}

test("failed AI runs of the last seven days are served to an analyst with the run read, equal to the AI assistance report, and fail alone (21-15; SC4)", async () => {
  assertSameUtcDay();
  const harness = await harnessPromise;
  const created = await seedDashboardFixtures();
  // Zero is served before any run fails (21-UI-SPEC §8: zero renders).
  assert.deepEqual((await readSummary()).failedAiRuns, { count: 0, windowStart: `${D(-6)}T00:00:00.000Z` }, "FAILED_AI_RUNS_ZERO");
  const instant = (days: number, hours: number) => new Date(`${D(days)}T${String(hours).padStart(2, "0")}:00:00.000Z`);
  const run = (input: Omit<Parameters<typeof createInsightAiRun>[1], "requestDocumentId">) => createInsightAiRun(harness, { requestDocumentId: created.requests.Q4, ...input });
  await run({ operation: "assessment-draft", status: "failed", startedAt: instant(-1, 9), jobId: "p2115-job-a", attempt: 1, failureCode: "AI_PROVIDER_FAILED", failureMessage: "The provider did not answer." });
  await run({ operation: "questionnaire-generation", status: "interrupted", startedAt: instant(-6, 1), jobId: "p2115-job-b", attempt: 1 });
  // Outside the window (seven days ago), and a completed run: neither counts.
  await run({ operation: "assessment-draft", status: "failed", startedAt: instant(-7, 23), jobId: "p2115-job-c", attempt: 1, failureCode: "AI_PROVIDER_FAILED", failureMessage: "The provider did not answer." });
  await run({ operation: "assessment-draft", status: "completed", startedAt: instant(-2, 9), completedAt: instant(-2, 10), jobId: "p2115-job-d", attempt: 1 });

  const summary = await readSummary();
  const report = await readJson("/api/v1/reports/ai-assistance");
  assert.equal(report.status, 200, `AI_ASSISTANCE_REPORT_READ_FAILED: ${report.text}`);
  const failed = (report.body as { data: { failedLastSevenDays: { count: number; windowStart: string } } }).data.failedLastSevenDays;
  assert.deepEqual(summary.failedAiRuns, { count: 2, windowStart: `${D(-6)}T00:00:00.000Z` }, "FAILED_AI_RUNS");
  assert.deepEqual(summary.failedAiRuns, { count: failed.count, windowStart: failed.windowStart }, "FAILED_AI_RUNS_DIFFER_FROM_THE_REPORT");

  // The policy's granted state decides: without the run read, the figure is never computed and its key is absent.
  const viewerId = await numericIdOf(harness, INSIGHT_FIXTURE_UIDS.user, harness.users.analyst);
  const granted = { analystInsightScope: "all", humanAnalyst: true, viewerId };
  const { failedAiRuns: served, ...everyOtherFigure } = summary as unknown as Record<string, unknown>;
  assert.deepEqual(served, { count: 2, windowStart: `${D(-6)}T00:00:00.000Z` }, "FAILED_AI_RUNS_SERVED");
  const withoutRunRead = await summaryThroughTheController({ csrmAuthorization: granted });
  assert.equal("failedAiRuns" in withoutRunRead, false, "FAILED_AI_RUNS_SERVED_WITHOUT_THE_RUN_READ");
  assert.deepEqual(withoutRunRead, everyOtherFigure, "WITHOUT_THE_RUN_READ_ANOTHER_FIGURE_MOVED");
  const withFalseRunRead = await summaryThroughTheController({ csrmAuthorization: { ...granted, analystInsightRunRead: false } });
  assert.equal("failedAiRuns" in withFalseRunRead, false, "FAILED_AI_RUNS_SERVED_WITH_A_FALSE_RUN_READ");
  const withRunRead = await summaryThroughTheController({ csrmAuthorization: { ...granted, analystInsightRunRead: true } });
  assert.deepEqual(withRunRead, summary, "WITH_THE_RUN_READ_THE_CONTROLLER_DIFFERS");

  // Its own read failing serves null, and every other figure is served (07 D-34; T-21-D1).
  const aiRepository = require("../src/api/csrm-analyst-insight/services/ai-assistance-repository") as AiRepositoryModule;
  const original = aiRepository.createAiAssistanceRepository;
  aiRepository.createAiAssistanceRepository = () => ({ failedRunCount: () => Promise.reject(new Error("P2115 failed read")) });
  try {
    const withFailedRead = await summaryThroughTheController({ csrmAuthorization: { ...granted, analystInsightRunRead: true } });
    assert.equal(withFailedRead.failedAiRuns, null, "FAILED_AI_RUNS_NOT_NULL_WHEN_ITS_READ_FAILS");
    const rest = { ...withFailedRead };
    delete rest.failedAiRuns;
    assert.deepEqual(rest, everyOtherFigure, "A_FAILED_AI_RUNS_READ_MOVED_ANOTHER_FIGURE");
  } finally {
    aiRepository.createAiAssistanceRepository = original;
  }
  assertSameUtcDay();
});

/*
 * Phase 21 (21-15 Task 2; D-12, D-18, D-26; F-B21; T-21-D1): queue ageing on Home is the whole of 21-06's queueAgeing for
 * the team and for the viewer, whose Yours reads the numeric IdamBox User id the policy resolved (the id the queue's
 * assignee=me reads), never a documentId. Q1 gains an intake stage row, so a stage row is served beside the requests that
 * began their stage before the history. Its own read failing serves null while every other figure is served.
 */
type CycleTimesModule = { createCycleTimesRepository: (strapi: unknown) => { queueAgeing: (input: { today: string; viewerId: number | null; scope: Record<string, never> }) => Promise<unknown> } };

test("queue ageing on Home is 21-06's figure for the team and for each viewer by the numeric id, and fails alone (21-15; D-12)", async () => {
  assertSameUtcDay();
  const harness = await harnessPromise;
  const created = await seedDashboardFixtures();
  await writeInsightStageRows(harness, created.requests.Q1, [{ stage: "intake", at: new Date(`${D(-20)}T09:00:00.000Z`) }]);
  const repository = await harness.withBackendFixture(async (backend) => mountedModule<CycleTimesModule>("api/csrm-analyst-insight/services/cycle-times-repository.js")
    .createCycleTimesRepository(backend));
  const bob = await numericIdOf(harness, INSIGHT_FIXTURE_UIDS.user, harness.users.analyst);
  const second = await numericIdOf(harness, INSIGHT_FIXTURE_UIDS.user, harness.users.secondAnalyst);

  const summary = await readSummary();
  const expected = JSON.parse(JSON.stringify(await repository.queueAgeing({ today, viewerId: bob, scope: {} })));
  assert.deepEqual(summary.queueAgeing, expected, "QUEUE_AGEING_NOT_21_06_FOR_BOB");
  assert.equal(summary.queueAgeing?.recordedFrom, D(-20), "QUEUE_AGEING_RECORDED_FROM");
  assert.deepEqual(summary.queueAgeing?.team.rows.map((row) => row.stage), ["intake"], "QUEUE_AGEING_TEAM_STAGE_ROWS");
  assert.ok((summary.queueAgeing?.predatingOpen ?? 0) > 0, "QUEUE_AGEING_PREDATING_OPEN");
  // Yours is the viewer's own: the second analyst reads the same team and its own Yours.
  const secondSummary = await readSummary(harness.identities.secondAnalyst);
  const secondExpected = JSON.parse(JSON.stringify(await repository.queueAgeing({ today, viewerId: second, scope: {} })));
  assert.deepEqual(secondSummary.queueAgeing, secondExpected, "QUEUE_AGEING_NOT_21_06_FOR_THE_SECOND_ANALYST");
  assert.deepEqual(secondSummary.queueAgeing?.team, summary.queueAgeing?.team, "QUEUE_AGEING_TEAM_DIFFERS_BY_VIEWER");

  // Its own read failing serves null, and every other figure is served (07 D-34; T-21-D1).
  const granted = { analystInsightScope: "all", humanAnalyst: true, viewerId: bob, analystInsightRunRead: true };
  const cycleTimes = require("../src/api/csrm-analyst-insight/services/cycle-times-repository") as CycleTimesModule;
  const original = cycleTimes.createCycleTimesRepository;
  cycleTimes.createCycleTimesRepository = () => ({ queueAgeing: () => Promise.reject(new Error("P2115 failed read")) });
  try {
    const withFailedRead = await summaryThroughTheController({ csrmAuthorization: granted });
    assert.equal(withFailedRead.queueAgeing, null, "QUEUE_AGEING_NOT_NULL_WHEN_ITS_READ_FAILS");
    const rest = { ...withFailedRead };
    delete rest.queueAgeing;
    const everyOtherFigure: Record<string, unknown> = { ...(summary as unknown as Record<string, unknown>) };
    delete everyOtherFigure.queueAgeing;
    assert.deepEqual(rest, everyOtherFigure, "A_FAILED_QUEUE_AGEING_READ_MOVED_ANOTHER_FIGURE");
  } finally {
    cycleTimes.createCycleTimesRepository = original;
  }
  assertSameUtcDay();
});

/*
 * Phase 21 (21-15 Task 3; D-18, D-20, D-26, D-27; F-W21; 07 D-34): Reviews due on Home. Each figure is the Risk Register's
 * own count for stage=released&state=open&treatmentAction=Accept with its decisionReview state, so it equals the list the
 * row opens. Four released, open acceptances on AR, rated Moderate or Low so no High and Critical figure moves, are one
 * in each state: overdue and due soon name a risk owner, so a reviewer is there; reviewer missing names nobody; not
 * confirmed is the review's outcome. With the register's count for a review state made to throw, reviewsDue is null and
 * every other figure is served.
 */
const REVIEWS_DUE_STATES = [
  ["overdue", "overdue"],
  ["dueSoon", "due-soon"],
  ["notConfirmed", "not-confirmed"],
  ["reviewerMissing", "reviewer-missing"],
] as const;
const reviewsDuePath = (state: string) => `/api/v1/risks?stage=released&state=open&treatmentAction=Accept&decisionReview=${state}`;

type RegisterModule = { createStrapiRiskRegisterRepository: (strapi: unknown) => { count: (filters: { decisionReview?: string }, today: string) => Promise<number> } };

test("reviews due on Home count the register's released open acceptances in each review state, each equal to its list, and fail alone (21-15; D-20)", async () => {
  assertSameUtcDay();
  const harness = await harnessPromise;
  const created = await seedDashboardFixtures();
  const before = (await readSummary()).reviewsDue;
  assert.ok(before, "REVIEWS_DUE_NOT_SERVED");
  const acceptance = (name: string, facts: Record<string, unknown>) => harness.createFixtureDocument("api::csrm-risk.csrm-risk", {
    riskNumber: riskNumber(name), riskStatement: riskStatement(name), assessment: created.ar, treatmentAction: "Accept", ...facts,
  });
  await acceptance("RDO", { residualRating: "Moderate", decisionReviewDate: D(-3), riskOwner: harness.users.riskOwner });
  await acceptance("RDS", { residualRating: "Low", decisionReviewDate: D(2), riskOwner: harness.users.riskOwner });
  await acceptance("RDN", { residualRating: "Moderate", decisionReviewDate: D(30), decisionReviewOutcome: "not-confirmed", riskOwner: harness.users.riskOwner });
  await acceptance("RDM", { residualRating: "Low", decisionReviewDate: D(10) });

  const summary = await readSummary();
  const reviewsDue = summary.reviewsDue;
  assert.ok(reviewsDue, "REVIEWS_DUE_NOT_SERVED_AFTER_THE_FIXTURES");
  for (const [key, state] of REVIEWS_DUE_STATES) {
    assert.equal(reviewsDue[key], await listTotal(reviewsDuePath(state)), `REVIEWS_DUE_${key}_NOT_THE_REGISTER_TOTAL`);
    assert.equal(reviewsDue[key], before[key] + 1, `REVIEWS_DUE_${key}_DID_NOT_COUNT_ITS_FIXTURE`);
  }

  // The register's count for a review state failing serves null, and every other figure is served (07 D-34).
  const granted = { analystInsightScope: "all", humanAnalyst: true, viewerId: await numericIdOf(harness, INSIGHT_FIXTURE_UIDS.user, harness.users.analyst), analystInsightRunRead: true };
  const register = require("../src/api/csrm-risk/services/risk-register") as RegisterModule;
  const original = register.createStrapiRiskRegisterRepository;
  register.createStrapiRiskRegisterRepository = (strapi: unknown) => {
    const repository = original(strapi);
    return {
      ...repository,
      count: (filters, day) => (filters.decisionReview !== undefined && filters.decisionReview !== "confirmed"
        ? Promise.reject(new Error("P2115 failed count"))
        : repository.count(filters, day)),
    };
  };
  try {
    const withFailedCount = await summaryThroughTheController({ csrmAuthorization: granted });
    assert.equal(withFailedCount.reviewsDue, null, "REVIEWS_DUE_NOT_NULL_WHEN_ITS_COUNT_FAILS");
    const rest = { ...withFailedCount };
    delete rest.reviewsDue;
    const everyOtherFigure: Record<string, unknown> = { ...(summary as unknown as Record<string, unknown>) };
    delete everyOtherFigure.reviewsDue;
    assert.deepEqual(rest, everyOtherFigure, "A_FAILED_REVIEWS_DUE_COUNT_MOVED_ANOTHER_FIGURE");
  } finally {
    register.createStrapiRiskRegisterRepository = original;
  }
  assertSameUtcDay();
});

/*
 * Phase 21 code review LW-01 (07 D-34; T-21-D1): a widget whose read fails is still served as null alone, and the failure
 * is logged as a warning naming the widget and the error's name only, never its message or any record content.
 */
test("a failed widget read is logged as a warning naming the widget and the error's name only (LW-01)", async () => {
  const harness = await harnessPromise;
  await seedDashboardFixtures();
  const granted = { analystInsightScope: "all", humanAnalyst: true, viewerId: await numericIdOf(harness, INSIGHT_FIXTURE_UIDS.user, harness.users.analyst), analystInsightRunRead: true };
  const aiRepository = require("../src/api/csrm-analyst-insight/services/ai-assistance-repository") as AiRepositoryModule;
  const cycleTimes = require("../src/api/csrm-analyst-insight/services/cycle-times-repository") as CycleTimesModule;
  const register = require("../src/api/csrm-risk/services/risk-register") as RegisterModule;
  const originals = { ai: aiRepository.createAiAssistanceRepository, cycle: cycleTimes.createCycleTimesRepository, register: register.createStrapiRiskRegisterRepository };
  const secret = "P21LW01 SECRET REQ-2026-0042 record content";
  aiRepository.createAiAssistanceRepository = () => ({ failedRunCount: () => Promise.reject(new TypeError(secret)) });
  cycleTimes.createCycleTimesRepository = () => ({ queueAgeing: () => Promise.reject(new RangeError(secret)) });
  register.createStrapiRiskRegisterRepository = (strapi: unknown) => {
    const repository = originals.register(strapi);
    return { ...repository, count: (filters, day) => (filters.decisionReview !== undefined && filters.decisionReview !== "confirmed" ? Promise.reject(new Error(secret)) : repository.count(filters, day)) };
  };
  const log = (globalThis as unknown as { strapi: { log: { warn: (...args: unknown[]) => unknown } } }).strapi.log;
  const originalWarn = log.warn;
  const warnings: unknown[][] = [];
  log.warn = (...args: unknown[]) => { warnings.push(args); };
  try {
    const summary = await summaryThroughTheController({ csrmAuthorization: granted });
    assert.deepEqual([summary.failedAiRuns, summary.queueAgeing, summary.reviewsDue], [null, null, null], "EACH_FAILED_WIDGET_IS_NULL");
  } finally {
    log.warn = originalWarn;
    aiRepository.createAiAssistanceRepository = originals.ai;
    cycleTimes.createCycleTimesRepository = originals.cycle;
    register.createStrapiRiskRegisterRepository = originals.register;
  }
  const widgetWarnings = warnings.filter((args) => args[0] === "CSRM dashboard widget read failed");
  assert.deepEqual(widgetWarnings.map((args) => args[1]).sort((left, right) => String((left as { widget: string }).widget).localeCompare(String((right as { widget: string }).widget))), [
    { widget: "failedAiRuns", error: "TypeError" },
    { widget: "queueAgeing", error: "RangeError" },
    { widget: "reviewsDue", error: "Error" },
  ], "ONE_WARNING_PER_FAILED_WIDGET");
  assert.equal(JSON.stringify(warnings).includes("P21LW01"), false, "A_WARNING_CARRIES_THE_ERROR_MESSAGE");
});
