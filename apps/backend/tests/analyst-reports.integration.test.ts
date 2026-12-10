import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test, { after } from "node:test";

import {
  createInsightAiRun,
  createInsightAssessment,
  createInsightHistoryRow,
  createInsightRequest,
  createInsightRisk,
  historyChanges,
  INSIGHT_FIXTURE_UIDS,
  mountedModule,
  numericIdOf,
  writeInsightStageRows,
} from "./helpers/insight-fixtures";
import { startAuthorizationHttpHarness } from "./helpers/strapi-http-harness";
import reportsController from "../src/api/csrm-analyst-insight/controllers/reports";
import { deriveTreatmentDueState } from "../src/csrm/insights/treatment-due-state";
import { addUtcDays, addUtcMonths, startOfUtcMonth, utcToday } from "../src/csrm/insights/utc-date";

/*
 * D-01, D-03, D-13, D-14, D-24, D-36, D-40 to D-43: the analyst reports, computed on read over
 * controlled fixtures whose dates are offsets from the test's own UTC today.
 * The mounted harness seeds the catalogue, users and the control library only,
 * plus two draft requests, so the fixtures below are the only report sources in
 * this file's database. The exposed-systems truncation test adds eleven more
 * Risks, which changes every other figure, so it runs last.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const DAY_MS = 86_400_000;
const today = utcToday(new Date());
const D = (days: number): string => addUtcDays(today, days);
const currentMonthStart = startOfUtcMonth(today);
/** The ISO instant `hours` after UTC midnight of `date`. */
const at = (date: string, hours = 0): string => new Date(Date.parse(`${date}T00:00:00.000Z`) + hours * 3_600_000).toISOString();
const daysBefore = (instant: string, days: number): string => new Date(Date.parse(instant) - days * DAY_MS).toISOString();

const INDEX_PATH = "/api/v1/reports";
const reportPath = (key: string): string => `${INDEX_PATH}/${key}`;

// Tests compile into `.tmp/tests-dist/tests`; three parents resolve apps/backend,
// two more resolve the repository root.
const repositoryDir = path.resolve(__dirname, "..", "..", "..", "..", "..");
/** UI-D19: the web's canonical key-to-copy map, which the served definitions must equal. */
const REPORT_COPY = JSON.parse(
  readFileSync(path.join(repositoryDir, "apps", "csrm", "src", "features", "reports", "report-copy.json"), "utf8"),
) as Array<{ key: string; title: string; description: string; metadataTitle: string }>;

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
  minLength?: number;
  maxLength?: number;
  oneOf?: SpecSchema[];
  anyOf?: SpecSchema[];
  discriminator?: { propertyName: string; mapping: Record<string, string> };
};
const specification = JSON.parse(
  readFileSync(path.join(repositoryDir, "docs", "references", "specification.json"), "utf8"),
) as { components?: { schemas?: Record<string, SpecSchema> } };

function specComponent(componentName: string): SpecSchema {
  const component = specification.components?.schemas?.[componentName];
  assert.ok(component, `REPORT_SPEC_COMPONENT_MISSING_${componentName}`);
  return component;
}

/** The published property names of a closed spec component, sorted: exactly what the server may serve. */
function specKeys(componentName: string): string[] {
  const component = specComponent(componentName);
  assert.equal(component.additionalProperties, false, `REPORT_SPEC_COMPONENT_OPEN_${componentName}`);
  return Object.keys(component.properties ?? {}).sort();
}

/**
 * Walks a served value against its published schema. Every object's keys equal
 * its closed component's properties, a union is resolved to the branch its
 * discriminator names (which must be one of the union's branches), and every
 * leaf has its published type, enumeration, format and bounds. A closed web
 * parser that would refuse what Strapi serves fails here first.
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
}

// The served key sets, restated literally at every level.
const ENVELOPE_KEYS = ["data"];
const DEFINITION_KEYS = ["description", "key", "title"];
// Phase 20 (20-11; D-22): residualRatingByAssessmentType.
// Phase 21 (21-16): heatMap, 21-12's heat map of the released open Risks in the report's scope.
const RISK_EXPOSURE_KEYS = ["acceptedByResidualRating", "acceptedReviews", "byInherentRating", "byResidualRating", "exposedInformationAssets", "exposedSystems", "heatMap", "key", "residualByTreatmentStatus", "residualRatingByAssessmentType", "riskTypes", "today", "underAssessment"];
const UNDER_ASSESSMENT_KEYS = ["byResidualRating"];
const RATING_COUNT_KEYS = ["Critical", "High", "Low", "Moderate", "notRated", "total"];
const RESIDUAL_BY_STATUS_KEYS = ["Critical", "High", "Low", "Moderate", "notRated"];
const TREATMENT_STATUS_COUNT_KEYS = ["complete", "inProgress", "notProvided", "notStarted", "overdue", "total"];
const EXPOSED_SYSTEMS_KEYS = ["risksWithoutSystem", "rows", "total", "truncated"];
const EXPOSED_SYSTEM_KEYS = ["critical", "documentId", "high", "name", "total"];
// Phase 21 (21-16; F-W22): the mitigation controls on open Risks under assessment, apart from the released default.
const CONTROL_EFFECTIVENESS_KEYS = ["effectivenessRating", "implementationStatus", "key", "today", "underAssessment"];
const CONTROL_STATUS_COUNT_KEYS = ["existing", "implemented", "notProvided", "planned", "retired", "total"];
const EFFECTIVENESS_COUNT_KEYS = ["effective", "ineffective", "notAssessed", "notProvided", "partiallyEffective", "total"];
const TREATMENT_PERFORMANCE_KEYS = ["dueByTreatmentOwner", "dueState", "dueWindowDays", "key", "mostOverdue", "today", "treatmentStatus"];
const DUE_STATE_COUNT_KEYS = ["dueWithinWindow", "later", "noTargetDate", "overdue", "total"];
const MOST_OVERDUE_KEYS = ["rows", "total", "truncated"];
const ALERT_ITEM_KEYS = ["dayOffset", "governingDate", "id", "kind", "link", "residualRating", "source", "urgency"];
const ALERT_SOURCE_KEYS = ["documentId", "identifier", "released", "title", "type"];
const ALERT_LINK_KEYS = ["documentId", "type"];
// Phase 20 (20-11; D-22): releasedByAssessmentType.
const THROUGHPUT_KEYS = ["key", "medianDaysToRelease", "p90DaysToRelease", "period", "periodStart", "released", "releasedByAssessmentType", "requestsByStatus", "today"];
const RELEASED_KEYS = ["months", "total"];
const THROUGHPUT_MONTH_KEYS = ["count", "monthStart", "partial"];
const MEDIAN_KEYS = ["sampleSize", "truncated", "value"];
const REQUEST_STATUS_COUNT_KEYS = ["approved", "closed", "questionnaireInProgress", "riskAssessmentDrafted", "submitted", "total", "underReview"];

const SYSTEMS = { S1: "Alpha system", S2: "Beta system" } as const;
type SystemName = keyof typeof SYSTEMS;

type AssessmentFixture = {
  assessmentStatus: string;
  approvalDate: string | null;
  approvedBy: boolean;
  /** The status of the assessment's own request. */
  requestStatus: string;
  requestSubmittedDate: string | null;
};
const releasedLongAgo = at(addUtcMonths(currentMonthStart, -20));
/** Parent assessments, each on its own request. */
const ASSESSMENTS = {
  AM: { assessmentStatus: "in-review", approvalDate: null, approvedBy: false, requestStatus: "under-review", requestSubmittedDate: null },
  // Released 20 months before this month began: outside every throughput period.
  AR: { assessmentStatus: "approved", approvalDate: releasedLongAgo, approvedBy: true, requestStatus: "approved", requestSubmittedDate: daysBefore(releasedLongAgo, 15) },
  // Partially released: approved with an approval date but no approver, so its Risks are out of scope.
  AP: { assessmentStatus: "approved", approvalDate: at(D(-30)), approvedBy: false, requestStatus: "approved", requestSubmittedDate: at(D(-40)) },
} as const satisfies Record<string, AssessmentFixture>;
type AssessmentName = keyof typeof ASSESSMENTS;

type RiskFixture = {
  parent: AssessmentName;
  residualRating: string | null;
  inherentRating: string | null;
  treatmentStatus: string | null;
  targetDate: string | null;
  closureDate?: string;
  system: SystemName | null;
  treatmentAction?: "Accept" | "Treat";
  /** Phase 20 (G-16): the governing date of a tracked treatment, with the target date as its fallback. */
  treatmentResolveDate?: string;
};
/*
 * D-40 to D-43: AR's Risks are released and AM's are under assessment. The exposure sections count
 * released open Risks only, and the under-assessment figure counts AM's open Risks apart; the
 * treatment and control figures keep both stages.
 */
const RISKS = {
  // Under assessment, and accepted on a draft: never counted as accepted (D-41), nor in S1's exposure.
  A: { parent: "AM", residualRating: "Critical", inherentRating: "High", treatmentStatus: "Not Started", targetDate: D(-2), system: "S1", treatmentAction: "Accept" },
  // D-38: B is due on the last day of the 14-day window, which is inclusive.
  B: { parent: "AR", residualRating: "High", inherentRating: "Critical", treatmentStatus: "In Progress", targetDate: D(14), system: "S1", treatmentAction: "Treat" },
  // Accepted, so it has no tracked treatment (Phase 20 D-07) and no due state.
  C: { parent: "AR", residualRating: "High", inherentRating: "High", treatmentStatus: null, targetDate: D(15), system: "S2", treatmentAction: "Accept" },
  D: { parent: "AR", residualRating: "Moderate", inherentRating: "Low", treatmentStatus: "Complete", targetDate: D(-5), system: null, treatmentAction: "Accept" },
  // D-38: E is due the day after the 14-day window ends, so it is due later. Phase 20 D-08: its stored Overdue, with no
  // progress set, reads Not Started, and it is not overdue by its date.
  E: { parent: "AR", residualRating: "Low", inherentRating: "Extreme", treatmentStatus: "Overdue", targetDate: D(15), system: null, treatmentAction: "Treat" },
  // Under assessment, so not tracked (Phase 20 D-04): in no due state, though its target is inside the window.
  F: { parent: "AM", residualRating: null, inherentRating: null, treatmentStatus: "Not Started", targetDate: D(14), system: null },
  I: { parent: "AR", residualRating: "High", inherentRating: "Moderate", treatmentStatus: "Not Started", targetDate: null, system: null, treatmentAction: "Treat" },
  // Closed: its ratings, status, past target date and system never count.
  G: { parent: "AM", residualRating: "Critical", inherentRating: "Critical", treatmentStatus: "In Progress", targetDate: D(-4), closureDate: D(-1), system: "S1" },
  // Its parent is only partially released, so it is outside the Risk Register scope.
  H: { parent: "AP", residualRating: "Critical", inherentRating: "Critical", treatmentStatus: "Not Started", targetDate: D(-6), system: "S2" },
  // G-16: overdue by its resolve date though its target is later; D-08: it shows Overdue though its stored status is In Progress.
  RR: { parent: "AR", residualRating: "Critical", inherentRating: "High", treatmentStatus: "In Progress", targetDate: D(30), treatmentResolveDate: D(-12), system: "S2", treatmentAction: "Treat" },
} as const satisfies Record<string, RiskFixture>;
type RiskName = keyof typeof RISKS;

type ControlImplementationFixture = { risk: RiskName; controlStatus: string | null; effectivenessRating: string | null };
const CONTROL_IMPLEMENTATIONS = {
  CA: { risk: "A", controlStatus: "Planned", effectivenessRating: "Not Assessed" },
  CB: { risk: "B", controlStatus: "Implemented", effectivenessRating: "Effective" },
  CC: { risk: "C", controlStatus: "Implemented", effectivenessRating: "Ineffective" },
  CRR: { risk: "RR", controlStatus: "Existing", effectivenessRating: "Partially Effective" },
  CI: { risk: "I", controlStatus: null, effectivenessRating: null },
  // On a closed Risk and on an out-of-scope Risk: never counted.
  CG: { risk: "G", controlStatus: "Implemented", effectivenessRating: "Ineffective" },
  CH: { risk: "H", controlStatus: "Planned", effectivenessRating: "Ineffective" },
} as const satisfies Record<string, ControlImplementationFixture>;

const riskNumber = (name: string) => `P7R-RSK-${name}`;

type Fixtures = {
  systems: Record<SystemName, string>;
  requests: Record<AssessmentName, string>;
  assessments: Record<AssessmentName, string>;
  risks: Record<RiskName, string>;
  control: string;
  /** P21-E10: each Control Implementation's documentId, so a test can change one rating and restore it. */
  controlImplementations: Record<keyof typeof CONTROL_IMPLEMENTATIONS, string>;
};

let fixtures: Promise<Fixtures> | null = null;

function seedReportFixtures(): Promise<Fixtures> {
  fixtures ??= (async () => {
    const harness = await harnessPromise;
    const owner = harness.users.owner;
    const analyst = harness.users.analyst;
    const systems = {} as Record<SystemName, string>;
    for (const [name, systemName] of Object.entries(SYSTEMS) as Array<[SystemName, string]>) {
      systems[name] = await harness.createFixtureDocument("api::csrm-information-system.csrm-information-system", { name: systemName });
    }
    const requests = {} as Record<AssessmentName, string>;
    const assessments = {} as Record<AssessmentName, string>;
    for (const [name, fixture] of Object.entries(ASSESSMENTS) as Array<[AssessmentName, AssessmentFixture]>) {
      requests[name] = await harness.createFixtureDocument("api::csrm-assessment-request.csrm-assessment-request", {
        requestNumber: `P7R-RAR-${name}`,
        title: `P7R report request ${name}`,
        requestStatus: fixture.requestStatus,
        requestor: owner,
        ...(fixture.requestSubmittedDate === null ? {} : { submittedDate: fixture.requestSubmittedDate }),
      });
      assessments[name] = await harness.createFixtureDocument("api::csrm-assessment.csrm-assessment", {
        assessmentNumber: `P7R-ASM-${name}`,
        assessmentStatus: fixture.assessmentStatus,
        summary: `P7R report parent assessment ${name}`,
        assessmentRequest: requests[name],
        ...(fixture.approvalDate === null ? {} : { approvalDate: fixture.approvalDate }),
        ...(fixture.approvedBy ? { approvedBy: analyst, reviewedBy: analyst } : {}),
      });
    }
    const risks = {} as Record<RiskName, string>;
    for (const [name, fixture] of Object.entries(RISKS) as Array<[RiskName, RiskFixture]>) {
      risks[name] = await harness.createFixtureDocument("api::csrm-risk.csrm-risk", {
        riskNumber: riskNumber(name),
        riskStatement: `P7R report Risk ${name}`,
        assessment: assessments[fixture.parent],
        ...(fixture.residualRating === null ? {} : { residualRating: fixture.residualRating }),
        ...(fixture.inherentRating === null ? {} : { inherentRating: fixture.inherentRating }),
        ...(fixture.treatmentStatus === null ? {} : { treatmentStatus: fixture.treatmentStatus }),
        ...(fixture.targetDate === null ? {} : { targetDate: fixture.targetDate }),
        ...(fixture.closureDate === undefined ? {} : { closureDate: fixture.closureDate }),
        ...(fixture.system === null ? {} : { informationSystemImpacted: systems[fixture.system] }),
        ...(fixture.treatmentAction === undefined ? {} : { treatmentAction: fixture.treatmentAction }),
        ...(fixture.treatmentResolveDate === undefined ? {} : { treatmentResolveDate: fixture.treatmentResolveDate }),
      });
    }
    const control = await harness.createFixtureDocument("api::csrm-control.csrm-control", {
      controlNumber: "P7R-CTL-001",
      name: "Phase 7 report fixture control",
      framework: "P7R report fixtures",
    });
    const controlImplementations = {} as Record<keyof typeof CONTROL_IMPLEMENTATIONS, string>;
    for (const [name, fixture] of Object.entries(CONTROL_IMPLEMENTATIONS) as Array<[keyof typeof CONTROL_IMPLEMENTATIONS, ControlImplementationFixture]>) {
      controlImplementations[name] = await harness.createFixtureDocument("api::csrm-control-implementation.csrm-control-implementation", {
        risk: risks[fixture.risk],
        control,
        ...(fixture.controlStatus === null ? {} : { controlStatus: fixture.controlStatus }),
        ...(fixture.effectivenessRating === null ? {} : { effectivenessRating: fixture.effectivenessRating }),
      });
    }
    return { systems, requests, assessments, risks, control, controlImplementations };
  })();
  return fixtures;
}

/** An approval instant `days` and `hours` into the UTC month `monthOffset` months from this one. */
const approvalAt = (monthOffset: number, days: number, hours: number): string =>
  at(addUtcDays(addUtcMonths(currentMonthStart, monthOffset), days), hours);

type ReleaseFixture = {
  assessmentStatus: string;
  approvalDate: string;
  approvedBy: boolean;
  requestStatus: string;
  /** Whole days from submission to approval, or null for a request with no submission date. */
  submittedDaysBefore: number | null;
};
/*
 * The throughput fixtures, each on its own request. AR from the first fixture
 * set was released twenty months ago and AP is only partially released, so
 * neither ever counts.
 */
const RELEASES = {
  // This month, submitted ten days before release.
  AR1: { assessmentStatus: "approved", approvalDate: approvalAt(0, 0, 1), approvedBy: true, requestStatus: "approved", submittedDaysBefore: 10 },
  // This month, with no submission date: released, but never in the median sample.
  AR4: { assessmentStatus: "approved", approvalDate: approvalAt(0, 0, 2), approvedBy: true, requestStatus: "approved", submittedDaysBefore: null },
  // Two months back, submitted thirty days before release.
  AR2: { assessmentStatus: "approved", approvalDate: approvalAt(-2, 5, 0), approvedBy: true, requestStatus: "approved", submittedDaysBefore: 30 },
  // Eight months back: inside the twelve-month period only.
  AR3: { assessmentStatus: "approved", approvalDate: approvalAt(-8, 5, 0), approvedBy: true, requestStatus: "closed", submittedDaysBefore: 5 },
  // Partially released this month: approved with an approval date but no approver.
  APX: { assessmentStatus: "approved", approvalDate: approvalAt(0, 0, 3), approvedBy: false, requestStatus: "under-review", submittedDaysBefore: 7 },
  // Still in review, although it carries release facts this month: only the approved status releases.
  AIR: { assessmentStatus: "in-review", approvalDate: approvalAt(0, 0, 4), approvedBy: true, requestStatus: "under-review", submittedDaysBefore: 6 },
} as const satisfies Record<string, ReleaseFixture>;

/** Requests with no assessment, so every review-scope status has a count, and one draft that never counts. */
const STATUS_REQUESTS = {
  QS: "submitted",
  QQ1: "questionnaire-in-progress",
  QQ2: "questionnaire-in-progress",
  QD: "risk-assessment-drafted",
  QDRAFT: "draft",
} as const;

let throughputFixtures: Promise<void> | null = null;

function seedThroughputFixtures(): Promise<void> {
  throughputFixtures ??= (async () => {
    const harness = await harnessPromise;
    await seedReportFixtures();
    const owner = harness.users.owner;
    const analyst = harness.users.analyst;
    for (const [name, fixture] of Object.entries(RELEASES) as Array<[string, ReleaseFixture]>) {
      const request = await harness.createFixtureDocument("api::csrm-assessment-request.csrm-assessment-request", {
        requestNumber: `P7R-RAR-${name}`,
        title: `P7R throughput request ${name}`,
        requestStatus: fixture.requestStatus,
        requestor: owner,
        ...(fixture.submittedDaysBefore === null ? {} : { submittedDate: daysBefore(fixture.approvalDate, fixture.submittedDaysBefore) }),
      });
      await harness.createFixtureDocument("api::csrm-assessment.csrm-assessment", {
        assessmentNumber: `P7R-ASM-${name}`,
        assessmentStatus: fixture.assessmentStatus,
        summary: `P7R throughput assessment ${name}`,
        assessmentRequest: request,
        approvalDate: fixture.approvalDate,
        ...(fixture.approvedBy ? { approvedBy: analyst, reviewedBy: analyst } : {}),
      });
    }
    for (const [name, requestStatus] of Object.entries(STATUS_REQUESTS)) {
      await harness.createFixtureDocument("api::csrm-assessment-request.csrm-assessment-request", {
        requestNumber: `P7R-RAR-${name}`,
        title: `P7R status request ${name}`,
        requestStatus,
        requestor: owner,
        submittedDate: at(D(-3)),
      });
    }
  })();
  return throughputFixtures;
}

/*
 * The review-scope request counts once both fixture sets exist: AM, APX and AIR
 * are under review; AR, AP, AR1, AR4 and AR2 are approved; AR3 is closed. The
 * harness's two draft requests and QDRAFT are outside the analyst's scope.
 */
const EXPECTED_REQUESTS_BY_STATUS = {
  submitted: 1,
  questionnaireInProgress: 2,
  riskAssessmentDrafted: 1,
  underReview: 3,
  approved: 5,
  closed: 1,
  total: 13,
};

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

/** The union branch the contract publishes for each report key. */
const REPORT_COMPONENTS: Readonly<Record<string, string>> = {
  "risk-exposure": "RiskExposureReport",
  "treatment-performance": "TreatmentPerformanceReport",
  "assessment-throughput": "AssessmentThroughputReport",
  "control-effectiveness": "ControlEffectivenessReport",
  // Phase 21 (21-08; D-03): the cycle-times report.
  "cycle-times": "CycleTimesReport",
  // Phase 21 (21-11; D-03, D-13): the residual-rating trend.
  "risk-trend": "RiskTrendReport",
  // Phase 21 (21-14; D-03, D-21 to D-23): failed AI runs and AI assistance health.
  "ai-assistance": "AiAssistanceReport",
};

/**
 * One report read by the human analyst. The envelope and the report are pinned
 * against their components, and the whole body is walked against the published
 * union, so the served branch is the one the discriminator maps its key to.
 */
async function readReport(key: string, query = ""): Promise<Record<string, unknown>> {
  const { status, body, text } = await readJson(`${reportPath(key)}${query}`);
  assert.equal(status, 200, `REPORT_READ_FAILED_${key}${query}: ${text}`);
  assertMatchesSpec(body, { $ref: "#/components/schemas/ReportResponse" }, `REPORT_${key}${query}`);
  const envelope = assertKeys(body, ENVELOPE_KEYS, `REPORT_ENVELOPE_${key}`, "ReportResponse");
  assert.ok(isRecord(envelope.data), `REPORT_DATA_NOT_AN_OBJECT_${key}`);
  const data = envelope.data;
  assert.equal(data.key, key, `REPORT_KEY_${key}`);
  assert.equal(data.today, today, `REPORT_TODAY_${key}`);
  const union = specComponent("ReportResponse").properties?.data;
  assert.equal(union?.discriminator?.mapping[key], `#/components/schemas/${REPORT_COMPONENTS[key]}`, `REPORT_BRANCH_MAPPING_${key}`);
  assert.deepEqual(sortedKeys(data, `REPORT_BRANCH_${key}`), specKeys(REPORT_COMPONENTS[key]), `REPORT_BRANCH_SPEC_KEYS_${key}`);
  return data;
}

function assertRiskExposureShape(data: Record<string, unknown>, label: string): void {
  assertKeys(data, RISK_EXPOSURE_KEYS, `${label}_REPORT`, "RiskExposureReport");
  assertKeys(data.byResidualRating, RATING_COUNT_KEYS, `${label}_BY_RESIDUAL_RATING`, "RatingCounts");
  assertKeys(data.byInherentRating, RATING_COUNT_KEYS, `${label}_BY_INHERENT_RATING`, "RatingCounts");
  assertKeys(data.acceptedByResidualRating, RATING_COUNT_KEYS, `${label}_ACCEPTED_BY_RESIDUAL_RATING`, "RatingCounts");
  const underAssessment = assertKeys(data.underAssessment, UNDER_ASSESSMENT_KEYS, `${label}_UNDER_ASSESSMENT`, "RiskExposureUnderAssessment");
  assertKeys(underAssessment.byResidualRating, RATING_COUNT_KEYS, `${label}_UNDER_ASSESSMENT_BY_RESIDUAL_RATING`, "RatingCounts");
  const matrix = assertKeys(data.residualByTreatmentStatus, RESIDUAL_BY_STATUS_KEYS, `${label}_RESIDUAL_BY_STATUS`, "ResidualByTreatmentStatus");
  for (const rating of RESIDUAL_BY_STATUS_KEYS) {
    assertKeys(matrix[rating], TREATMENT_STATUS_COUNT_KEYS, `${label}_RESIDUAL_BY_STATUS_${rating}`, "TreatmentStatusCounts");
  }
  const systems = assertKeys(data.exposedSystems, EXPOSED_SYSTEMS_KEYS, `${label}_EXPOSED_SYSTEMS`, "ExposedSystems");
  assert.ok(Array.isArray(systems.rows), `${label}_EXPOSED_SYSTEM_ROWS_NOT_A_LIST`);
  for (const [index, row] of (systems.rows as unknown[]).entries()) {
    assertKeys(row, EXPOSED_SYSTEM_KEYS, `${label}_EXPOSED_SYSTEM_${index}`, "ExposedSystem");
  }
}

function assertControlEffectivenessShape(data: Record<string, unknown>, label: string): void {
  assertKeys(data, CONTROL_EFFECTIVENESS_KEYS, `${label}_REPORT`, "ControlEffectivenessReport");
  assertKeys(data.implementationStatus, CONTROL_STATUS_COUNT_KEYS, `${label}_IMPLEMENTATION_STATUS`, "ControlStatusCounts");
  assertKeys(data.effectivenessRating, EFFECTIVENESS_COUNT_KEYS, `${label}_EFFECTIVENESS_RATING`, "EffectivenessCounts");
  const underAssessment = assertKeys(data.underAssessment, ["implementationStatus"], `${label}_UNDER_ASSESSMENT`, "ControlEffectivenessUnderAssessment");
  assertKeys(underAssessment.implementationStatus, CONTROL_STATUS_COUNT_KEYS, `${label}_UNDER_ASSESSMENT_IMPLEMENTATION_STATUS`, "ControlStatusCounts");
}

function assertTreatmentPerformanceShape(data: Record<string, unknown>, label: string): void {
  assertKeys(data, TREATMENT_PERFORMANCE_KEYS, `${label}_REPORT`, "TreatmentPerformanceReport");
  assertKeys(data.dueState, DUE_STATE_COUNT_KEYS, `${label}_DUE_STATE`, "TreatmentDueStateCounts");
  assertKeys(data.treatmentStatus, TREATMENT_STATUS_COUNT_KEYS, `${label}_TREATMENT_STATUS`, "TreatmentStatusCounts");
  const mostOverdue = assertKeys(data.mostOverdue, MOST_OVERDUE_KEYS, `${label}_MOST_OVERDUE`, "MostOverdueTreatments");
  assert.ok(Array.isArray(mostOverdue.rows), `${label}_MOST_OVERDUE_ROWS_NOT_A_LIST`);
  for (const [index, row] of (mostOverdue.rows as unknown[]).entries()) {
    const item = assertKeys(row, ALERT_ITEM_KEYS, `${label}_MOST_OVERDUE_ROW_${index}`, "AlertItem");
    assertKeys(item.source, ALERT_SOURCE_KEYS, `${label}_MOST_OVERDUE_SOURCE_${index}`, "AlertSource");
    assertKeys(item.link, ALERT_LINK_KEYS, `${label}_MOST_OVERDUE_LINK_${index}`, "AlertLink");
  }
}

function assertThroughputShape(data: Record<string, unknown>, label: string): void {
  assertKeys(data, THROUGHPUT_KEYS, `${label}_REPORT`, "AssessmentThroughputReport");
  const released = assertKeys(data.released, RELEASED_KEYS, `${label}_RELEASED`, "ThroughputReleased");
  assert.ok(Array.isArray(released.months), `${label}_MONTHS_NOT_A_LIST`);
  for (const [index, month] of (released.months as unknown[]).entries()) {
    assertKeys(month, THROUGHPUT_MONTH_KEYS, `${label}_MONTH_${index}`, "ThroughputMonth");
  }
  assertKeys(data.medianDaysToRelease, MEDIAN_KEYS, `${label}_MEDIAN`, "MedianDaysToRelease");
  assertKeys(data.requestsByStatus, REQUEST_STATUS_COUNT_KEYS, `${label}_REQUESTS_BY_STATUS`, "RequestStatusCounts");
}

/** The Risk Register total for one query, read by the human analyst. */
async function registerTotal(query: string): Promise<number> {
  const { status, body, text } = await readJson(`/api/v1/risks?${query}`);
  assert.equal(status, 200, `REGISTER_READ_FAILED_${query}: ${text}`);
  const total = (body as { meta?: { pagination?: { total?: unknown } } }).meta?.pagination?.total;
  assert.ok(typeof total === "number", `REGISTER_TOTAL_MISSING_${query}`);
  return total;
}

/** The alert summary's count for one kind, read by the human analyst. */
async function alertCount(kind: string): Promise<number> {
  const { status, body, text } = await readJson("/api/v1/alerts/summary");
  assert.equal(status, 200, `ALERT_SUMMARY_READ_FAILED: ${text}`);
  const count = (body as { data?: { byKind?: Record<string, unknown> } }).data?.byKind?.[kind];
  assert.ok(typeof count === "number", `ALERT_SUMMARY_COUNT_MISSING_${kind}`);
  return count;
}

/*
 * Released open Risks: B, C, D, E, I and RR. A and F are under assessment, G is closed and H's parent is
 * only partly released. Without the released branch, A would lift Critical to 2 and F would add a Not rated.
 */
const EXPECTED_BY_RESIDUAL_RATING = { Critical: 1, High: 3, Moderate: 1, Low: 1, notRated: 0, total: 6 };
const EXPECTED_BY_INHERENT_RATING = { Critical: 1, High: 2, Moderate: 1, Low: 1, notRated: 1, total: 6 };
/* C and D are released and accepted; A's Accept is on a draft, so it never counts (D-41). */
const EXPECTED_ACCEPTED_BY_RESIDUAL_RATING = { Critical: 0, High: 1, Moderate: 1, Low: 0, notRated: 0, total: 2 };
/* A and F: the open Risks under assessment (D-42). */
const EXPECTED_UNDER_ASSESSMENT_BY_RESIDUAL_RATING = { Critical: 1, High: 0, Moderate: 0, Low: 0, notRated: 1, total: 2 };
/* Phase 20 D-08: by the derived status. RR is Overdue by its resolve date; E's stored Overdue reads Not Started. */
const EXPECTED_RESIDUAL_BY_TREATMENT_STATUS = {
  Critical: { notStarted: 0, inProgress: 0, overdue: 1, complete: 0, notProvided: 0, total: 1 },
  High: { notStarted: 1, inProgress: 1, overdue: 0, complete: 0, notProvided: 1, total: 3 },
  Moderate: { notStarted: 0, inProgress: 0, overdue: 0, complete: 1, notProvided: 0, total: 1 },
  Low: { notStarted: 1, inProgress: 0, overdue: 0, complete: 0, notProvided: 0, total: 1 },
  notRated: { notStarted: 0, inProgress: 0, overdue: 0, complete: 0, notProvided: 0, total: 0 },
};
/** The register's value for each rating key: notRated is the `none` value (D-35). */
const REGISTER_RATING_VALUES = { Critical: "Critical", High: "High", Moderate: "Moderate", Low: "Low", notRated: "none" } as const;

test("the report index lists exactly the seven reports with the web's canonical copy, risk-trend before cycle-times and ai-assistance last in display order (Phase 21 D-03; ruling 15)", async () => {
  const { status, body, text } = await readJson(INDEX_PATH);
  assert.equal(status, 200, `REPORT_INDEX_READ_FAILED: ${text}`);
  assertMatchesSpec(body, { $ref: "#/components/schemas/ReportDefinitionListResponse" }, "REPORT_INDEX");
  const envelope = assertKeys(body, ENVELOPE_KEYS, "REPORT_INDEX_ENVELOPE", "ReportDefinitionListResponse");
  assert.ok(Array.isArray(envelope.data), "REPORT_INDEX_DATA_NOT_A_LIST");
  for (const [index, definition] of (envelope.data as unknown[]).entries()) {
    assertKeys(definition, DEFINITION_KEYS, `REPORT_DEFINITION_${index}`, "ReportDefinition");
  }

  assert.equal(REPORT_COPY.length, 7, "REPORT_COPY_MAP_NOT_SEVEN_ENTRIES");
  assert.deepEqual(
    envelope.data,
    REPORT_COPY.map(({ key, title, description }) => ({ key, title, description })),
    "REPORT_DEFINITIONS_DIFFER_FROM_THE_WEB_COPY_MAP",
  );
  assert.deepEqual(
    (envelope.data as Array<{ key: string }>).map(({ key }) => key),
    // Ruling 15: REPORT_KEYS appends risk-trend after cycle-times and ai-assistance after it (21-14); the display order is
    // 21-UI-SPEC's Copywriting Contract's: Risk trend, Cycle times, AI assistance.
    ["risk-exposure", "treatment-performance", "assessment-throughput", "control-effectiveness", "risk-trend", "cycle-times", "ai-assistance"],
    "REPORT_INDEX_ORDER",
  );
});

/*
 * Phase 21 code review LW-07 (D-02; the leadership view's contract): the index lists ai-assistance only to an analyst whose
 * policy state records Phase 12's run read, so an analyst without it is never sent to a report that would refuse them;
 * every other report is listed whatever the run read. The policy's granted state decides, read through the controller.
 */
test("the report index lists ai-assistance only when the policy's granted state carries the run read (LW-07)", async () => {
  await harnessPromise;
  const listed = async (state: Record<string, unknown>): Promise<string[]> => {
    const ctx: Record<string, unknown> = { state: { csrmAuthorization: state }, query: {} };
    const response = await reportsController.list(ctx) as { data?: Array<{ key: string }> };
    assert.ok(Array.isArray(response.data), `LW07_INDEX_NOT_SERVED_${JSON.stringify(state)}`);
    return response.data.map(({ key }) => key);
  };
  const others = ["risk-exposure", "treatment-performance", "assessment-throughput", "control-effectiveness", "risk-trend", "cycle-times"];
  const granted = { analystInsightScope: "all", humanAnalyst: true };
  for (const [runRead, expected] of [
    [true, [...others, "ai-assistance"]],
    [false, others],
    [undefined, others],
    ["true", others],
  ] as const) {
    const state = runRead === undefined ? granted : { ...granted, analystInsightRunRead: runRead };
    assert.deepEqual(await listed(state), expected, `LW07_INDEX_WITH_RUN_READ_${String(runRead)}`);
  }
  // Over HTTP, Bob holds the run read through the Security Analyst role: all seven are listed (the index test above).
  const { body } = await readJson(INDEX_PATH);
  assert.deepEqual(((body as { data: Array<{ key: string }> }).data).map(({ key }) => key), [...others, "ai-assistance"], "LW07_BOB_INDEX");
});

test("risk exposure counts released open Risks by rating, treatment status and Information System, with accepted Risks and Risks under assessment apart (D-40 to D-42)", async () => {
  assertSameUtcDay();
  const created = await seedReportFixtures();
  const data = await readReport("risk-exposure");
  assertRiskExposureShape(data, "RISK_EXPOSURE");

  // A closed Risk (G), a Risk on a partly released parent (H) or one under assessment (A, F) never counts here.
  assert.deepEqual(data.byResidualRating, EXPECTED_BY_RESIDUAL_RATING, "RISK_EXPOSURE_BY_RESIDUAL_RATING");
  assert.deepEqual(data.byInherentRating, EXPECTED_BY_INHERENT_RATING, "RISK_EXPOSURE_BY_INHERENT_RATING");
  assert.deepEqual(data.acceptedByResidualRating, EXPECTED_ACCEPTED_BY_RESIDUAL_RATING, "RISK_EXPOSURE_ACCEPTED_BY_RESIDUAL_RATING");
  assert.deepEqual(data.underAssessment, { byResidualRating: EXPECTED_UNDER_ASSESSMENT_BY_RESIDUAL_RATING }, "RISK_EXPOSURE_UNDER_ASSESSMENT");
  assert.deepEqual(data.residualByTreatmentStatus, EXPECTED_RESIDUAL_BY_TREATMENT_STATUS, "RISK_EXPOSURE_RESIDUAL_BY_TREATMENT_STATUS");
  // S2 carries the released Critical RR and the High C; S1 only the High B, because A, its
  // Critical Risk, is under assessment. I is the one released High or Critical Risk with no
  // Information System; D and E are not High or Critical.
  assert.deepEqual(data.exposedSystems, {
    rows: [
      { documentId: created.systems.S2, name: SYSTEMS.S2, critical: 1, high: 1, total: 2 },
      { documentId: created.systems.S1, name: SYSTEMS.S1, critical: 0, high: 1, total: 1 },
    ],
    total: 2,
    truncated: false,
    risksWithoutSystem: 1,
  }, "RISK_EXPOSURE_EXPOSED_SYSTEMS");
  assertSameUtcDay();
});

test("every exposure figure equals the Risk Register total of the stage-filtered list it links to (D-40 to D-42)", async () => {
  await seedReportFixtures();
  const data = await readReport("risk-exposure");
  const byResidualRating = data.byResidualRating as Record<string, number>;
  const byInherentRating = data.byInherentRating as Record<string, number>;
  const accepted = data.acceptedByResidualRating as Record<string, number>;
  const underAssessment = (data.underAssessment as { byResidualRating: Record<string, number> }).byResidualRating;
  for (const [key, value] of Object.entries(REGISTER_RATING_VALUES)) {
    assert.equal(await registerTotal(`residualRating=${value}&state=open&stage=released`), byResidualRating[key], `REGISTER_RELEASED_RESIDUAL_DIFFERS_${key}`);
    assert.equal(await registerTotal(`inherentRating=${value}&state=open&stage=released`), byInherentRating[key], `REGISTER_RELEASED_INHERENT_DIFFERS_${key}`);
    assert.equal(
      await registerTotal(`residualRating=${value}&state=open&stage=released&treatmentAction=Accept&decisionReview=confirmed`),
      accepted[key],
      `REGISTER_ACCEPTED_DIFFERS_${key}`,
    );
    assert.equal(
      await registerTotal(`residualRating=${value}&state=open&stage=under-assessment`),
      underAssessment[key],
      `REGISTER_UNDER_ASSESSMENT_DIFFERS_${key}`,
    );
  }
  assert.equal(await registerTotal("state=open&stage=released"), byResidualRating.total, "REGISTER_RELEASED_TOTAL_DIFFERS");
  assert.equal(await registerTotal("state=open&stage=released&treatmentAction=Accept&decisionReview=confirmed"), accepted.total, "REGISTER_ACCEPTED_TOTAL_DIFFERS");
  assert.equal(await registerTotal("state=open&stage=under-assessment"), underAssessment.total, "REGISTER_UNDER_ASSESSMENT_TOTAL_DIFFERS");
  // The two stages partition the open register, so neither figure ever holds the other's Risks.
  assert.equal(await registerTotal("state=open"), byResidualRating.total + underAssessment.total, "REGISTER_OPEN_TOTAL_NOT_THE_TWO_STAGES");
  assert.equal(await registerTotal("state=open"), 8, "REGISTER_OPEN_TOTAL");
});

/*
 * Phase 21 (21-16; F-W22; 21-UI-SPEC §4.4): control effectiveness counts the Control Implementations on released open
 * Risks by default (the register's stage=released branch) and those on open Risks under assessment apart, by
 * implementation status (stage=under-assessment). The figures change deliberately from Phase 7's both-stage counts: AM's
 * Planned control on A moves to the under-assessment section, and the two parts add up to the old total of five.
 */
test("control effectiveness counts Control Implementations on released open Risks, and those under assessment apart", async () => {
  await seedReportFixtures();
  const data = await readReport("control-effectiveness");
  assertControlEffectivenessShape(data, "CONTROL_EFFECTIVENESS");

  assert.deepEqual(data.implementationStatus, {
    existing: 1,
    planned: 0,
    implemented: 2,
    retired: 0,
    notProvided: 1,
    total: 4,
  }, "CONTROL_EFFECTIVENESS_IMPLEMENTATION_STATUS");
  assert.deepEqual(data.effectivenessRating, {
    effective: 1,
    partiallyEffective: 1,
    ineffective: 1,
    notAssessed: 0,
    notProvided: 1,
    total: 4,
  }, "CONTROL_EFFECTIVENESS_RATING");
  assert.deepEqual((data.underAssessment as Record<string, unknown>).implementationStatus, {
    existing: 0,
    planned: 1,
    implemented: 0,
    retired: 0,
    notProvided: 0,
    total: 1,
  }, "CONTROL_EFFECTIVENESS_UNDER_ASSESSMENT");
  // Each row header opens the register's stage list with that status: the released Planned list holds no Risk, the
  // under-assessment one holds A, and the closed G and the partially released H are in neither.
  assert.equal(await registerTotal("mitigationStatus=Planned&stage=released&state=open"), 0, "REGISTER_RELEASED_PLANNED");
  assert.equal(await registerTotal("mitigationStatus=Planned&stage=under-assessment&state=open"), 1, "REGISTER_UNDER_ASSESSMENT_PLANNED");
  assert.equal(await registerTotal("mitigationStatus=Implemented&stage=released&state=open"), 2, "REGISTER_RELEASED_IMPLEMENTED");
});

/*
 * P21-E10 (D-26; 21-16 decision 16 reversed): the Rated Ineffective tile opens the ineffective-control alerts, which span
 * both stages, so its figure is that list's own count (the alert summary's ineffective-control count, which the page
 * reads beside the report), never the released-only Ineffective row. With an ineffective control on a Risk under
 * assessment the two differ, and the tile's figure still equals the list it opens.
 */
test("Rated Ineffective's figure equals the ineffective-control alert list it opens, in both stages", async () => {
  const harness = await harnessPromise;
  const created = await seedReportFixtures();
  const tileFigure = () => alertCount("ineffective-control");
  const listTotal = async () => {
    const { status, body, text } = await readJson("/api/v1/alerts?kind=ineffective-control&pageSize=50");
    assert.equal(status, 200, `ALERT_LIST_READ_FAILED: ${text}`);
    const total = (body as { meta?: { pagination?: { total?: unknown } } }).meta?.pagination?.total;
    assert.ok(typeof total === "number", "ALERT_LIST_TOTAL_MISSING");
    return total;
  };
  const releasedIneffective = async () => ((await readReport("control-effectiveness")).effectivenessRating as Record<string, number>).ineffective;

  // Only CC on the released C is ineffective on an open Risk in the register scope (CG's G is closed, CH's H is not released).
  assert.equal(await tileFigure(), 1, "RATED_INEFFECTIVE_RELEASED_ONLY");
  assert.equal(await tileFigure(), await listTotal(), "RATED_INEFFECTIVE_DIFFERS_FROM_ITS_LIST_RELEASED_ONLY");
  assert.equal(await releasedIneffective(), 1, "RELEASED_INEFFECTIVE_ROW");

  // CA sits on A, an open Risk under assessment: rated Ineffective, it joins the alert list and the tile, not the released row.
  const uid = "api::csrm-control-implementation.csrm-control-implementation" as const;
  await harness.updateFixtureDocument(uid, created.controlImplementations.CA, { effectivenessRating: "Ineffective" });
  try {
    assert.equal(await tileFigure(), 2, "RATED_INEFFECTIVE_BOTH_STAGES");
    assert.equal(await tileFigure(), await listTotal(), "RATED_INEFFECTIVE_DIFFERS_FROM_ITS_LIST_BOTH_STAGES");
    assert.equal(await releasedIneffective(), 1, "RELEASED_INEFFECTIVE_ROW_UNCHANGED");
  } finally {
    await harness.updateFixtureDocument(uid, created.controlImplementations.CA, { effectivenessRating: "Not Assessed" });
  }
  assert.equal(await tileFigure(), 1, "RATED_INEFFECTIVE_RESTORED");
});

test("both report operations refuse every identity other than the human analyst, before any key or query is read", async () => {
  const harness = await harnessPromise;
  await seedReportFixtures();
  const identities = [
    ["owner", harness.identities.owner],
    ["otherRequestor", harness.identities.otherRequestor],
    ["serviceAnalystAgent", harness.identities.serviceAnalystAgent],
    ["analystAgent", harness.identities.analystAgent],
    ["inactiveAnalyst", harness.identities.inactiveAnalyst],
    // Phase 21 (21-08; D-25; T-21-18): Riley, a risk owner, is refused every report as Jane is.
    ["riskOwner", harness.identities.riskOwner],
    ["no identity", undefined],
  ] as const;
  const paths = [
    INDEX_PATH,
    `${INDEX_PATH}?x=1`,
    reportPath("risk-exposure"),
    reportPath("treatment-performance"),
    reportPath("assessment-throughput"),
    `${reportPath("assessment-throughput")}?period=3`,
    reportPath("control-effectiveness"),
    reportPath("cycle-times"),
    `${reportPath("cycle-times")}?period=12`,
    // Phase 21 (21-11; D-25; T-21-25): the trend is refused as every report is.
    reportPath("risk-trend"),
    `${reportPath("risk-trend")}?period=6&assessmentType=BAU`,
    // Phase 21 (21-14; D-25; T-21-33): the AI assistance report is refused as every report is.
    reportPath("ai-assistance"),
    `${reportPath("ai-assistance")}?period=12`,
    reportPath("unknown"),
  ];
  for (const pathName of paths) {
    for (const [label, identity] of identities) {
      const response = await harness.request({ path: pathName, identity });
      assert.equal(response.status, 403, `REPORT_DENIAL_FAILED_${label}_${pathName}`);
      const text = await response.text();
      assert.doesNotMatch(text, /SQL|stack|database/i, `REPORT_DENIAL_LEAKED_INTERNALS_${label}_${pathName}`);
      assert.doesNotMatch(text, /P7R-|byResidualRating|exposedSystems|Alpha system/, `REPORT_DENIAL_LEAKED_DATA_${label}_${pathName}`);
    }
    const missingToken = await harness.request({ path: pathName, identity: harness.identities.analyst, omitApiToken: true });
    assert.equal(missingToken.status, 401, `REPORT_TOKEN_GATE_MISSING_${pathName}`);
  }
});

test("an unknown report key is a 404 to the analyst, and any other query is one safe 400", async () => {
  await seedReportFixtures();
  const refusals: ReadonlyArray<readonly [string, number, string]> = [
    [reportPath("unknown"), 404, "CSRM report was not found."],
    [reportPath("Risk-Exposure"), 404, "CSRM report was not found."],
    [reportPath("risk-exposure-report"), 404, "CSRM report was not found."],
    [`${INDEX_PATH}?x=1`, 400, "CSRM report query is invalid."],
    [`${INDEX_PATH}?period=6`, 400, "CSRM report query is invalid."],
    [`${reportPath("risk-exposure")}?period=6`, 400, "CSRM report query is invalid."],
    [`${reportPath("risk-exposure")}?x=1`, 400, "CSRM report query is invalid."],
    [`${reportPath("control-effectiveness")}?period=12`, 400, "CSRM report query is invalid."],
    [`${reportPath("treatment-performance")}?period=6`, 400, "CSRM report query is invalid."],
    [`${reportPath("treatment-performance")}?window=30`, 400, "CSRM report query is invalid."],
    // Phase 21 (21-08; D-03; ruling 15; T-21-19): cycle-times takes the period and the scope from REPORT_PARAMETERS, nothing else.
    [`${reportPath("cycle-times")}?stage=intake`, 400, "CSRM report query is invalid."],
    [`${reportPath("cycle-times")}?period=3`, 400, "CSRM report query is invalid."],
    [`${reportPath("cycle-times")}?period=6&period=12`, 400, "CSRM report query is invalid."],
    [`${reportPath("cycle-times")}?assessmentType=Programme`, 400, "CSRM report query is invalid."],
    [`${reportPath("cycle-times")}?viewer=1`, 400, "CSRM report query is invalid."],
    // Phase 21 (21-11; D-13; T-21-C1): risk-trend takes the period (6 or 12) and the scope, once each, nothing else.
    [`${reportPath("risk-trend")}?period=9`, 400, "CSRM report query is invalid."],
    [`${reportPath("risk-trend")}?period=6&period=12`, 400, "CSRM report query is invalid."],
    [`${reportPath("risk-trend")}?point=2026-01`, 400, "CSRM report query is invalid."],
    [`${reportPath("risk-trend")}?rating=High`, 400, "CSRM report query is invalid."],
    [`${reportPath("risk-trend")}?assessmentType=Programme`, 400, "CSRM report query is invalid."],
    [`${reportPath("risk-trend")}?division=`, 400, "CSRM report query is invalid."],
    // Phase 21 (21-14; D-03; F-B16; T-21-C6): ai-assistance takes the period (6 or 12) once and no report scope.
    [`${reportPath("ai-assistance")}?period=9`, 400, "CSRM report query is invalid."],
    [`${reportPath("ai-assistance")}?period=6&period=12`, 400, "CSRM report query is invalid."],
    [`${reportPath("ai-assistance")}?assessmentType=Project`, 400, "CSRM report query is invalid."],
    [`${reportPath("ai-assistance")}?division=Retail`, 400, "CSRM report query is invalid."],
    [`${reportPath("ai-assistance")}?businessUnit=Payments`, 400, "CSRM report query is invalid."],
    [`${reportPath("ai-assistance")}?outcome=failed`, 400, "CSRM report query is invalid."],
    [`${reportPath("ai-assistance")}?window=7d`, 400, "CSRM report query is invalid."],
    [`${reportPath("control-effectiveness")}?period=6`, 400, "CSRM report query is invalid."],
  ];
  for (const [pathName, status, message] of refusals) {
    const { status: served, body, text } = await readJson(pathName);
    assert.equal(served, status, `REPORT_REFUSAL_STATUS_${pathName}: ${text}`);
    assert.doesNotMatch(text, /SQL|stack|database/i, `REPORT_REFUSAL_LEAKED_INTERNALS_${pathName}`);
    assert.doesNotMatch(text, /P7R-|byResidualRating|exposedSystems|Alpha system/, `REPORT_REFUSAL_LEAKED_DATA_${pathName}`);
    const error = (body as { error?: { status?: number; message?: string } } | null)?.error;
    assert.equal(error?.status, status, `REPORT_REFUSAL_ERROR_STATUS_${pathName}`);
    assert.equal(error?.message, message, `REPORT_REFUSAL_ERROR_MESSAGE_${pathName}`);
  }
});

test("treatment performance partitions open treatments by due state over the 14-day due-soon window and lists the most overdue first (D-38)", async () => {
  assertSameUtcDay();
  const created = await seedReportFixtures();
  const data = await readReport("treatment-performance");
  assertTreatmentPerformanceShape(data, "TREATMENT_PERFORMANCE");

  // D-38: the product's one due-soon window, reversing Phase 7 D-13's thirty days.
  assert.equal(data.dueWindowDays, 14, "TREATMENT_PERFORMANCE_WINDOW");
  // Phase 20 D-04, D-09: tracked open treatments only, B, E, I and RR. B's target is exactly today plus fourteen days,
  // so the window is inclusive at its end; E's, one day later, is later; RR is overdue by its resolve date. A and F
  // (under assessment) and C and D (accepted) are not tracked.
  assert.deepEqual(data.dueState, { overdue: 1, dueWithinWindow: 1, later: 1, noTargetDate: 1, total: 4 }, "TREATMENT_DUE_STATE");
  // Every open contextual Risk by its derived status (D-08): RR is Overdue, E's stored Overdue reads Not Started; C records none.
  assert.deepEqual(data.treatmentStatus, {
    notStarted: 4,
    inProgress: 1,
    overdue: 1,
    complete: 1,
    notProvided: 1,
    total: 8,
  }, "TREATMENT_STATUS");
  // Each status figure equals the register's treatmentStatus list over the open Risks, the same derived value.
  const statusKeys = { notStarted: "Not Started", inProgress: "In Progress", overdue: "Overdue", complete: "Complete", notProvided: "none" } as const;
  for (const [key, value] of Object.entries(statusKeys)) {
    assert.equal(await registerTotal(`treatmentStatus=${encodeURIComponent(value)}&state=open`), (data.treatmentStatus as Record<string, number>)[key], `TREATMENT_STATUS_DIFFERS_FROM_THE_REGISTER_${key}`);
  }

  // The due state agrees with the single D-04 rule on every in-scope fixture.
  const oracle = { overdue: 0, dueWithinWindow: 0, later: 0, noTargetDate: 0, total: 0 };
  const oracleKey = { overdue: "overdue", "due-soon": "dueWithinWindow", later: "later", "no-target-date": "noTargetDate" } as const;
  for (const fixture of Object.values(RISKS) as RiskFixture[]) {
    if (fixture.parent === "AP") continue;
    const state = deriveTreatmentDueState({
      released: fixture.parent === "AR",
      treatmentAction: fixture.treatmentAction ?? null,
      withdrawnAt: null,
      treatmentProgress: null,
      treatmentResolveDate: fixture.treatmentResolveDate ?? null,
      targetDate: fixture.targetDate,
      treatmentStatus: fixture.treatmentStatus,
      closureDate: fixture.closureDate ?? null,
    }, today, 14);
    // Phase 20 D-09: the report partitions tracked open treatments; a closed, complete or untracked one is in no state.
    if (state === "complete-or-closed" || state === "not-tracked") continue;
    oracle[oracleKey[state]] += 1;
    oracle.total += 1;
  }
  assert.deepEqual(data.dueState, oracle, "TREATMENT_DUE_STATE_DISAGREES_WITH_THE_SHARED_RULE");

  // The most overdue are the risk-treatment-overdue alerts, oldest target date first.
  const risk = (name: RiskName, targetDays: number, released: boolean) => ({
    id: `risk-treatment-overdue:${created.risks[name]}`,
    kind: "risk-treatment-overdue",
    urgency: "overdue",
    governingDate: D(targetDays),
    dayOffset: targetDays,
    source: { type: "risk", documentId: created.risks[name], identifier: riskNumber(name), title: `P7R report Risk ${name}`, released },
    link: { type: "risk", documentId: created.risks[name] },
    residualRating: "Critical",
  });
  // RR's governing date is its resolve date; A is under assessment, so it is no longer overdue (D-04).
  assert.deepEqual(data.mostOverdue, {
    rows: [risk("RR", -12, true)],
    total: 1,
    truncated: false,
  }, "MOST_OVERDUE_TREATMENTS");

  // The Overdue tile links to the risk-treatment-overdue alerts, over the same predicate.
  const dueState = data.dueState as Record<string, number>;
  assert.equal(dueState.overdue, await alertCount("risk-treatment-overdue"), "OVERDUE_DIFFERS_FROM_THE_ALERT_TOTAL");
  assert.equal((data.mostOverdue as { total: number }).total, dueState.overdue, "MOST_OVERDUE_TOTAL_DIFFERS_FROM_THE_DUE_STATE");
  assertSameUtcDay();
});

/*
 * D-38, G-16 seam: the report's four due-state figures read the shared due-state rule with the alerts' window, so
 * each equals the list it opens: the due-soon and overdue alert lists, and the Risk register's dueState lists.
 */
test("every treatment due-state figure equals its alert list or its Risk register dueState list (D-38, G-16)", async () => {
  assertSameUtcDay();
  await seedReportFixtures();
  const data = await readReport("treatment-performance");
  const dueState = data.dueState as Record<string, number>;
  assert.equal(dueState.dueWithinWindow, await alertCount("risk-treatment-due-soon"), "DUE_WITHIN_WINDOW_DIFFERS_FROM_THE_DUE_SOON_ALERTS");
  assert.equal(dueState.overdue, await alertCount("risk-treatment-overdue"), "OVERDUE_DIFFERS_FROM_THE_OVERDUE_ALERTS");
  assert.equal(dueState.dueWithinWindow, await registerTotal("dueState=due-soon"), "DUE_WITHIN_WINDOW_DIFFERS_FROM_THE_REGISTER");
  assert.equal(dueState.overdue, await registerTotal("dueState=overdue"), "OVERDUE_DIFFERS_FROM_THE_REGISTER");
  assert.equal(dueState.later, await registerTotal("dueState=later"), "LATER_DIFFERS_FROM_THE_REGISTER");
  assert.equal(dueState.noTargetDate, await registerTotal("dueState=no-target-date"), "NO_TARGET_DATE_DIFFERS_FROM_THE_REGISTER");
  // The figures were not vacuous: each list holds at least one fixture Risk.
  for (const [key, value] of Object.entries(dueState)) assert.ok(value > 0, `DUE_STATE_FIGURE_EMPTY_${key}`);
  assertSameUtcDay();
});

test("assessment throughput counts releases per UTC month over six months, with a partial current month and the median", async () => {
  assertSameUtcDay();
  await seedThroughputFixtures();
  for (const query of ["", "?period=6"]) {
    const data = await readReport("assessment-throughput", query);
    assertThroughputShape(data, `THROUGHPUT_SIX${query}`);
    assert.equal(data.period, 6, `THROUGHPUT_PERIOD${query}`);
    assert.equal(data.periodStart, addUtcMonths(currentMonthStart, -5), `THROUGHPUT_PERIOD_START${query}`);
    const released = data.released as { months: Array<{ monthStart: string; count: number; partial: boolean }>; total: number };
    assert.deepEqual(
      released.months.map(({ monthStart }) => monthStart),
      [-5, -4, -3, -2, -1, 0].map((offset) => addUtcMonths(currentMonthStart, offset)),
      `THROUGHPUT_MONTHS${query}`,
    );
    // AR2 two months back; AR1 and AR4 this month. APX, AIR, AP and AR never count.
    assert.deepEqual(released.months.map(({ count }) => count), [0, 0, 0, 1, 0, 2], `THROUGHPUT_MONTH_COUNTS${query}`);
    assert.deepEqual(released.months.map(({ partial }) => partial), [false, false, false, false, false, true], `THROUGHPUT_PARTIAL_MONTH${query}`);
    assert.equal(released.total, 3, `THROUGHPUT_RELEASED_TOTAL${query}`);
    // AR1 took ten days and AR2 thirty; AR4 has no submission date.
    assert.deepEqual(data.medianDaysToRelease, { value: 20, sampleSize: 2, truncated: false }, `THROUGHPUT_MEDIAN${query}`);
    assert.deepEqual(data.requestsByStatus, EXPECTED_REQUESTS_BY_STATUS, `THROUGHPUT_REQUESTS_BY_STATUS${query}`);
  }
  assertSameUtcDay();
});

test("assessment throughput over twelve months reaches the release eight months back", async () => {
  assertSameUtcDay();
  await seedThroughputFixtures();
  const data = await readReport("assessment-throughput", "?period=12");
  assertThroughputShape(data, "THROUGHPUT_TWELVE");
  assert.equal(data.period, 12, "THROUGHPUT_TWELVE_PERIOD");
  assert.equal(data.periodStart, addUtcMonths(currentMonthStart, -11), "THROUGHPUT_TWELVE_PERIOD_START");
  const released = data.released as { months: Array<{ monthStart: string; count: number; partial: boolean }>; total: number };
  assert.equal(released.months.length, 12, "THROUGHPUT_TWELVE_MONTH_COUNT");
  assert.equal(released.months[3]?.monthStart, addUtcMonths(currentMonthStart, -8), "THROUGHPUT_TWELVE_AR3_MONTH");
  assert.equal(released.months[3]?.count, 1, "THROUGHPUT_TWELVE_AR3_COUNT");
  assert.deepEqual(released.months.map(({ count }) => count), [0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 2], "THROUGHPUT_TWELVE_MONTH_COUNTS");
  assert.deepEqual(released.months.filter(({ partial }) => partial).map(({ monthStart }) => monthStart), [currentMonthStart], "THROUGHPUT_TWELVE_PARTIAL");
  assert.equal(released.total, 4, "THROUGHPUT_TWELVE_TOTAL");
  // Five, ten and thirty days: the median is ten.
  assert.deepEqual(data.medianDaysToRelease, { value: 10, sampleSize: 3, truncated: false }, "THROUGHPUT_TWELVE_MEDIAN");
  // Requests by lifecycle state are a current snapshot, whatever the period.
  assert.deepEqual(data.requestsByStatus, EXPECTED_REQUESTS_BY_STATUS, "THROUGHPUT_TWELVE_REQUESTS_BY_STATUS");
  assertSameUtcDay();
});

test("throughput figure drill-downs equal the Released assessment population and partial approvals remain reviewable", async () => {
  assertSameUtcDay();
  await seedThroughputFixtures();
  const list = async (query: string): Promise<{ numbers: string[]; total: number }> => {
    const { status, body, text } = await readJson(`/api/v1/risk_assessments?${query}&pageSize=100`);
    assert.equal(status, 200, `THROUGHPUT_DRILLDOWN_REFUSED_${text}`);
    assert.ok(isRecord(body) && Array.isArray(body.data) && isRecord(body.meta));
    assert.ok(isRecord(body.meta.pagination));
    return {
      numbers: (body.data as Array<{ assessmentNumber: string }>).map((row) => row.assessmentNumber).sort(),
      total: body.meta.pagination.total as number,
    };
  };
  for (const period of [6, 12]) {
    const data = await readReport("assessment-throughput", `?period=${period}`);
    const released = data.released as { months: Array<{ monthStart: string; count: number }>; total: number };
    const periodList = await list(`status=approved&approvedFrom=${data.periodStart}&approvedTo=${today}`);
    assert.equal(periodList.total, released.total, `THROUGHPUT_PERIOD_LIST_DIFFERS_${period}`);
    assert.deepEqual(periodList.numbers, (period === 6
      ? ["P7R-ASM-AR1", "P7R-ASM-AR2", "P7R-ASM-AR4"]
      : ["P7R-ASM-AR1", "P7R-ASM-AR2", "P7R-ASM-AR3", "P7R-ASM-AR4"]));
    for (const month of released.months) {
      const nextMonth = addUtcMonths(month.monthStart, 1);
      const monthEnd = nextMonth > today ? today : addUtcDays(nextMonth, -1);
      const monthList = await list(`status=approved&approvedFrom=${month.monthStart}&approvedTo=${monthEnd}`);
      assert.equal(monthList.total, month.count, `THROUGHPUT_MONTH_LIST_DIFFERS_${month.monthStart}`);
      assert.equal(monthList.numbers.includes("P7R-ASM-APX"), false, "PARTIAL_APPROVAL_PRESENTED_AS_RELEASED");
    }
  }
  assert.ok((await list("q=P7R-ASM-APX")).numbers.includes("P7R-ASM-APX"), "PARTIAL_APPROVAL_UNAVAILABLE_FOR_REVIEW");
  assertSameUtcDay();
});

/*
 * Phase 20 (20-11; D-22): the exposure and throughput reports by the request's assessment type, each cell equal to the
 * register's list for that type, and the type, division and business unit filters that only narrow.
 */
test("risk exposure and throughput break down by assessment type, each cell equal to its register list, and the scope filters only narrow (Phase 20 D-22)", async () => {
  await seedReportFixtures();
  const data = await readReport("risk-exposure");
  const section = data.residualRatingByAssessmentType as { rows: Array<Record<string, unknown>>; total: number };
  assert.deepEqual(section.rows.map((row) => row.assessmentType), ["Project", "BAU", "Other", null], "TYPE_ROWS_ORDER");
  const byRating = data.byResidualRating as Record<string, number>;
  assert.equal(section.total, byRating.total, "TYPE_TOTAL_IS_THE_RELEASED_TOTAL");
  const cells = { critical: "Critical", high: "High", moderate: "Moderate", low: "Low", notRated: "none" } as const;
  for (const row of section.rows) {
    const type = row.assessmentType === null ? "none" : String(row.assessmentType);
    for (const [cell, rating] of Object.entries(cells)) {
      assert.equal(await registerTotal(`assessmentType=${type}&residualRating=${rating}&state=open&stage=released`), row[cell], `TYPE_CELL_DIFFERS_${type}_${cell}`);
    }
    assert.equal(await registerTotal(`assessmentType=${type}&state=open&stage=released`), row.total, `TYPE_ROW_TOTAL_DIFFERS_${type}`);
  }
  const project = await readReport("risk-exposure", "?assessmentType=Project");
  assert.equal((project.byResidualRating as Record<string, number>).total, await registerTotal("assessmentType=Project&state=open&stage=released"), "TYPE_FILTER_NOT_THE_REGISTER");
  const narrowed = project.residualRatingByAssessmentType as { rows: Array<Record<string, number>> };
  assert.deepEqual(narrowed.rows.slice(1).map((row) => row.total), [0, 0, 0], "TYPE_FILTER_DOES_NOT_NARROW_THE_OTHER_ROWS");
  const throughput = await readReport("assessment-throughput", "?period=12");
  const releasedTypes = (throughput.releasedByAssessmentType as { rows: Array<{ releasedInPeriod: number }> }).rows;
  assert.equal(releasedTypes.length, 4, "THROUGHPUT_TYPE_ROWS");
  assert.equal(releasedTypes.reduce((sum, row) => sum + row.releasedInPeriod, 0), (throughput.released as { total: number }).total, "THROUGHPUT_TYPES_NOT_THE_RELEASES");
  const unknownDivision = await readReport("assessment-throughput", "?period=12&division=No%20such%20division");
  assert.equal((unknownDivision.released as { total: number }).total, 0, "THROUGHPUT_DIVISION_DOES_NOT_NARROW");
  for (const pathName of [
    `${reportPath("risk-exposure")}?assessmentType=project`,
    `${reportPath("risk-exposure")}?division=`,
    `${reportPath("control-effectiveness")}?assessmentType=Project`,
    `${reportPath("treatment-performance")}?division=Finance`,
  ]) {
    const { status } = await readJson(pathName);
    assert.equal(status, 400, `SCOPE_NOT_REFUSED_${pathName}`);
  }
});

test("the throughput period is closed to six or twelve months, and no other query is taken", async () => {
  await seedThroughputFixtures();
  const refused = [
    "?period=3",
    "?period=6&x=1",
    "?period=",
    "?period=06",
    "?period=6.0",
    "?period=6&period=12",
    "?period[$eq]=6",
    "?months=6",
  ];
  for (const query of refused) {
    const { status, body, text } = await readJson(`${reportPath("assessment-throughput")}${query}`);
    assert.equal(status, 400, `THROUGHPUT_QUERY_NOT_REFUSED_${query}: ${text}`);
    assert.doesNotMatch(text, /SQL|stack|database/i, `THROUGHPUT_QUERY_LEAKED_INTERNALS_${query}`);
    assert.doesNotMatch(text, /P7R-|released|requestsByStatus/, `THROUGHPUT_QUERY_LEAKED_DATA_${query}`);
    assert.equal((body as { error?: { message?: string } } | null)?.error?.message, "CSRM report query is invalid.", `THROUGHPUT_QUERY_MESSAGE_${query}`);
  }
});

/*
 * Phase 16 D-13, D-14, decision 11: a withdrawn Risk counts in no report. WU, a Critical Risk with an overdue treatment
 * and an ineffective control, impacting S1, sits on an in-review assessment of its own (which a withdrawal, an accepted
 * edit, keeps in review: D-23, so the throughput's request counts hold) and is withdrawn and reinstated through
 * the 16-05 operations; WR, a Critical, accepted Risk with an overdue treatment and an ineffective control, impacting S2,
 * on the released AR carries the withdrawal facts through the fixture, as a Risk withdrawn before its assessment was
 * released does. Withdrawn, every report equals the reports without them and each exposure and due-state figure still
 * equals its register list; reinstated, each figure is back. The two are left withdrawn, so the last test's figures hold.
 */
type CurationOperation = "risk_withdrawals" | "risk_reinstatements";
const WITHDRAWAL_REPORT_KEYS = ["risk-exposure", "control-effectiveness", "treatment-performance", "assessment-throughput"] as const;

async function curateRisks(operation: CurationOperation, assessmentId: string, riskIds: readonly string[], reason: string): Promise<void> {
  const harness = await harnessPromise;
  const response = await harness.request({
    path: `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/${operation}`,
    identity: harness.identities.analyst,
    init: { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ riskIds, reason }) },
  });
  assert.equal(response.status, 200, `REPORTS_${operation}_FAILED: ${await response.clone().text()}`);
}

async function everyReport(): Promise<Record<string, Record<string, unknown>>> {
  const reports: Record<string, Record<string, unknown>> = {};
  for (const key of WITHDRAWAL_REPORT_KEYS) reports[key] = await readReport(key);
  return reports;
}

/** The Phase 11 equality: each exposure and due-state figure is the total of the register list it links to. */
async function assertFiguresEqualTheRegister(label: string): Promise<void> {
  const exposure = await readReport("risk-exposure");
  const byResidualRating = exposure.byResidualRating as Record<string, number>;
  const accepted = exposure.acceptedByResidualRating as Record<string, number>;
  const underAssessment = (exposure.underAssessment as { byResidualRating: Record<string, number> }).byResidualRating;
  for (const [key, value] of Object.entries(REGISTER_RATING_VALUES)) {
    assert.equal(await registerTotal(`residualRating=${value}&state=open&stage=released`), byResidualRating[key], `${label}_RELEASED_${key}`);
    assert.equal(await registerTotal(`residualRating=${value}&state=open&stage=released&treatmentAction=Accept&decisionReview=confirmed`), accepted[key], `${label}_ACCEPTED_${key}`);
    assert.equal(await registerTotal(`residualRating=${value}&state=open&stage=under-assessment`), underAssessment[key], `${label}_UNDER_ASSESSMENT_${key}`);
  }
  const dueState = (await readReport("treatment-performance")).dueState as Record<string, number>;
  assert.equal(dueState.overdue, await registerTotal("dueState=overdue"), `${label}_OVERDUE_DIFFERS_FROM_THE_REGISTER`);
  assert.equal(dueState.overdue, await alertCount("risk-treatment-overdue"), `${label}_OVERDUE_DIFFERS_FROM_THE_ALERTS`);
  assert.equal(dueState.dueWithinWindow, await registerTotal("dueState=due-soon"), `${label}_DUE_SOON_DIFFERS_FROM_THE_REGISTER`);
}

test("a withdrawn Critical Risk with an overdue treatment changes no report figure, and reinstating it restores each (Phase 16 D-13, D-14)", async () => {
  assertSameUtcDay();
  const harness = await harnessPromise;
  const created = await seedReportFixtures();
  const request = await harness.createFixtureDocument("api::csrm-assessment-request.csrm-assessment-request", {
    requestNumber: "P7R-RAR-AW",
    title: "P7R report request AW",
    requestStatus: "under-review",
    requestor: harness.users.owner,
  });
  const draft = await harness.createFixtureDocument("api::csrm-assessment.csrm-assessment", {
    assessmentNumber: "P7R-ASM-AW",
    assessmentStatus: "in-review",
    summary: "P7R report withdrawal assessment AW",
    assessmentRequest: request,
    reviewedBy: harness.users.analyst,
  });
  const without = await everyReport();

  const underAssessment = await harness.createFixtureDocument("api::csrm-risk.csrm-risk", {
    riskNumber: riskNumber("WU"), riskStatement: "P7R report Risk WU", assessment: draft,
    residualRating: "Critical", inherentRating: "Critical", treatmentStatus: "Not Started", targetDate: D(-7),
    informationSystemImpacted: created.systems.S1, treatmentAction: "Treat",
  });
  const released = await harness.createFixtureDocument("api::csrm-risk.csrm-risk", {
    riskNumber: riskNumber("WR"), riskStatement: "P7R report Risk WR", assessment: created.assessments.AR,
    residualRating: "Critical", inherentRating: "Critical", treatmentStatus: "In Progress", targetDate: D(-9),
    informationSystemImpacted: created.systems.S2, treatmentAction: "Accept",
  });
  for (const risk of [underAssessment, released]) {
    await harness.createFixtureDocument("api::csrm-control-implementation.csrm-control-implementation", {
      risk, control: created.control, controlStatus: "Implemented", effectivenessRating: "Ineffective",
    });
  }
  const withRisks = await everyReport();
  for (const key of ["risk-exposure", "control-effectiveness", "treatment-performance"] as const) {
    assert.notDeepEqual(withRisks[key], without[key], `WITHDRAWAL_FIXTURES_NOT_IN_${key}`);
  }

  const reason = "Proposed under the wrong Risk Type";
  const withdraw = async () => {
    await curateRisks("risk_withdrawals", draft, [underAssessment], reason);
    await harness.setRiskWithdrawalFactsFixture(released, { withdrawnAt: new Date().toISOString(), withdrawnBy: harness.users.analyst, withdrawalReason: reason });
  };
  await withdraw();
  assert.deepEqual(await everyReport(), without, "A_WITHDRAWN_RISK_CHANGED_A_REPORT_FIGURE");
  await assertFiguresEqualTheRegister("WITHDRAWN");

  await curateRisks("risk_reinstatements", draft, [underAssessment], "Withdrawn by mistake");
  await harness.setRiskWithdrawalFactsFixture(released, { withdrawnAt: null, withdrawnBy: null, withdrawalReason: null });
  assert.deepEqual(await everyReport(), withRisks, "REINSTATING_DID_NOT_RESTORE_THE_REPORT_FIGURES");
  await assertFiguresEqualTheRegister("REINSTATED");

  await withdraw();
  assert.deepEqual(await everyReport(), without, "WITHDRAWN_AGAIN_CHANGED_A_REPORT_FIGURE");
  assertSameUtcDay();
});

test("the exposed Information Systems are capped at ten, flagged as truncated, and totalled in full", async () => {
  // This test adds eleven released open High Risks, which changes every other figure, so it runs last.
  assertSameUtcDay();
  const harness = await harnessPromise;
  const created = await seedReportFixtures();
  const extraNames = Array.from({ length: 11 }, (_, index) => `P7R extra system ${String(index + 1).padStart(2, "0")}`);
  const extraSystems: string[] = [];
  for (const [index, name] of extraNames.entries()) {
    const system = await harness.createFixtureDocument("api::csrm-information-system.csrm-information-system", { name });
    extraSystems.push(system);
    await harness.createFixtureDocument("api::csrm-risk.csrm-risk", {
      riskNumber: riskNumber(`X${String(index + 1).padStart(2, "0")}`),
      riskStatement: `P7R extra exposed Risk ${index + 1}`,
      assessment: created.assessments.AR,
      residualRating: "High",
      inherentRating: "High",
      treatmentStatus: "Not Started",
      informationSystemImpacted: system,
    });
  }

  const data = await readReport("risk-exposure");
  assertRiskExposureShape(data, "RISK_EXPOSURE_TRUNCATED");
  const exposedSystems = data.exposedSystems as { rows: Array<{ documentId: string }>; total: number; truncated: boolean; risksWithoutSystem: number };
  assert.equal(exposedSystems.rows.length, 10, "EXPOSED_SYSTEMS_NOT_CAPPED_AT_TEN");
  assert.equal(exposedSystems.truncated, true, "EXPOSED_SYSTEMS_NOT_FLAGGED_AS_TRUNCATED");
  assert.equal(exposedSystems.total, 13, "EXPOSED_SYSTEMS_TOTAL_NOT_IN_FULL");
  assert.equal(exposedSystems.risksWithoutSystem, 1, "RISKS_WITHOUT_SYSTEM_CHANGED");
  // The system carrying a released Critical Risk leads, then the rest by name.
  assert.deepEqual(
    exposedSystems.rows,
    [
      { documentId: created.systems.S2, name: SYSTEMS.S2, critical: 1, high: 1, total: 2 },
      { documentId: created.systems.S1, name: SYSTEMS.S1, critical: 0, high: 1, total: 1 },
      ...extraSystems.slice(0, 8).map((documentId, index) => ({ documentId, name: extraNames[index], critical: 0, high: 1, total: 1 })),
    ],
    "EXPOSED_SYSTEMS_ORDER",
  );
  assert.deepEqual(data.byResidualRating, { ...EXPECTED_BY_RESIDUAL_RATING, High: 14, total: 17 }, "RISK_EXPOSURE_AFTER_EXTRA_RISKS");
  assert.deepEqual(data.underAssessment, { byResidualRating: EXPECTED_UNDER_ASSESSMENT_BY_RESIDUAL_RATING }, "UNDER_ASSESSMENT_AFTER_EXTRA_RISKS");
  assertSameUtcDay();
});

/*
 * 20-review BX-04 and WA-10 (D-22; X-10): the breakdowns by assessment type over typed releases. Each typed row holds a
 * release of its own, so a report that ignored the request's type would fail; each cell still equals its register and
 * Released list; and under a type filter every other type's throughput row is empty, as risk exposure's is. Last in the
 * file: its releases are new and recent, so the throughput tests above keep their fixed populations.
 */
test("BX-04, WA-10: every typed row counts its own releases and risks, equal to its lists, and a type filter empties the other rows (D-22)", async () => {
  await seedReportFixtures();
  const harness = await harnessPromise;
  const TYPES = ["Project", "BAU", "Other"] as const;
  for (const [index, type] of TYPES.entries()) {
    const request = await harness.createFixtureDocument("api::csrm-assessment-request.csrm-assessment-request", {
      requestNumber: `P20T-RAR-${type}`, title: `Typed report request ${type}`, requestStatus: "approved", requestor: harness.users.owner,
      assessmentType: type, division: "Typed Division", businessUnit: `Typed Unit ${type}`, submittedDate: at(D(-20 - index)),
    });
    const assessment = await harness.createFixtureDocument("api::csrm-assessment.csrm-assessment", {
      assessmentNumber: `P20T-ASM-${type}`, assessmentStatus: "approved", summary: `Typed report assessment ${type}`, assessmentRequest: request,
      approvalDate: at(D(-10 - index)), approvedBy: harness.users.analyst, reviewedBy: harness.users.analyst,
    });
    await harness.createFixtureDocument("api::csrm-risk.csrm-risk", {
      riskNumber: `P20T-RSK-${type}`, riskStatement: `Typed report risk ${type}`, assessment, residualRating: ["High", "Moderate", "Low"][index], inherentRating: "High",
    });
  }
  const exposure = await readReport("risk-exposure");
  const rows = (exposure.residualRatingByAssessmentType as { rows: Array<Record<string, unknown>> }).rows;
  const cells = { critical: "Critical", high: "High", moderate: "Moderate", low: "Low", notRated: "none" } as const;
  for (const row of rows) {
    const type = row.assessmentType === null ? "none" : String(row.assessmentType);
    if (type !== "none") assert.ok(Number(row.total) >= 1, `TYPE_ROW_EMPTY_${type}`);
    for (const [cell, rating] of Object.entries(cells)) {
      assert.equal(await registerTotal(`assessmentType=${type}&residualRating=${rating}&state=open&stage=released`), row[cell], `TYPED_CELL_DIFFERS_${type}_${cell}`);
    }
  }
  const released = async (query: string) => {
    const { status, body, text } = await readJson(`/api/v1/risk_assessments?status=approved&${query}&pageSize=100`);
    assert.equal(status, 200, `TYPED_RELEASED_LIST_${text}`);
    return ((body as { meta: { pagination: { total: number } } }).meta.pagination.total);
  };
  const throughput = await readReport("assessment-throughput", "?period=6");
  const periodStart = String(throughput.periodStart);
  const typed = (throughput.releasedByAssessmentType as { rows: Array<{ assessmentType: string | null; releasedInPeriod: number }> }).rows;
  for (const row of typed) {
    const type = row.assessmentType ?? "none";
    if (type !== "none") assert.ok(row.releasedInPeriod >= 1, `THROUGHPUT_TYPE_ROW_EMPTY_${type}`);
    assert.equal(await released(`assessmentType=${type}&approvedFrom=${periodStart}&approvedTo=${today}`), row.releasedInPeriod, `THROUGHPUT_TYPE_NOT_ITS_LIST_${type}`);
  }
  const project = await readReport("assessment-throughput", "?period=6&assessmentType=Project");
  const projectRows = (project.releasedByAssessmentType as { rows: Array<{ assessmentType: string | null; releasedInPeriod: number; medianDaysToRelease: number | null }> }).rows;
  assert.ok((projectRows.find((row) => row.assessmentType === "Project")?.releasedInPeriod ?? 0) >= 1, "THROUGHPUT_FILTERED_PROJECT_ROW_EMPTY");
  assert.deepEqual(projectRows.filter((row) => row.assessmentType !== "Project").map((row) => [row.releasedInPeriod, row.medianDaysToRelease]), [[0, null], [0, null], [0, null]], "THROUGHPUT_TYPE_FILTER_DOES_NOT_NARROW_THE_OTHER_ROWS");
  assert.equal(projectRows.reduce((sum, row) => sum + row.releasedInPeriod, 0), (project.released as { total: number }).total, "THROUGHPUT_FILTERED_ROWS_NOT_THE_RELEASES");
});

test("21-16 Task 2 (ruling 17): an acceptance not confirmed at its review is left out of Accepted, which counts the confirmed acceptances its decisionReview=confirmed list opens, and counts in its own review state (the follow-up amendment's item 1; replaces WA-05's interim)", async () => {
  const created = await seedReportFixtures();
  const harness = await harnessPromise;
  const exposure = await readReport("risk-exposure");
  const before = exposure.acceptedByResidualRating as Record<string, number>;
  const notConfirmedBefore = (exposure.acceptedReviews as { accepted: { notConfirmed: number } }).accepted.notConfirmed;
  await harness.createFixtureDocument("api::csrm-risk.csrm-risk", {
    riskNumber: riskNumber("NC"), riskStatement: "P7R report Risk NC, its acceptance not confirmed", assessment: created.assessments.AR,
    residualRating: "Moderate", inherentRating: "Moderate", treatmentAction: "Accept", decisionReviewDate: D(30), decisionReviewOutcome: "not-confirmed",
  });
  const after = await readReport("risk-exposure");
  const accepted = after.acceptedByResidualRating as Record<string, number>;
  assert.deepEqual(accepted, before, "NOT_CONFIRMED_ACCEPTANCE_COUNTED_IN_ACCEPTED");
  assert.equal(await registerTotal("residualRating=Moderate&state=open&stage=released&treatmentAction=Accept&decisionReview=confirmed"), accepted.Moderate, "ACCEPTED_MODERATE_NOT_ITS_LIST");
  assert.equal(await registerTotal("state=open&stage=released&treatmentAction=Accept&decisionReview=confirmed"), accepted.total, "ACCEPTED_TOTAL_NOT_ITS_LIST");
  // The list without decisionReview still holds it, so Accepted is no longer that list's total.
  assert.equal(await registerTotal("state=open&stage=released&treatmentAction=Accept"), accepted.total + 1, "ACCEPT_LIST_NOT_CONFIRMED_PLUS_ONE");
  const notConfirmed = (after.acceptedReviews as { accepted: { notConfirmed: number } }).accepted.notConfirmed;
  assert.equal(notConfirmed, notConfirmedBefore + 1, "NOT_CONFIRMED_ROW_DID_NOT_COUNT_IT");
  assert.equal(await registerTotal("state=open&stage=released&treatmentAction=Accept&decisionReview=not-confirmed"), notConfirmed, "NOT_CONFIRMED_ROW_NOT_ITS_LIST");
});

/*
 * Phase 21 (21-08; D-03, D-08 to D-12, D-18, D-25; ruling 15; F-B21): the cycle-times report, served through the closed
 * parameter table, equals 21-06's computation for the same today, period, scope and viewer. Its requests sit in a
 * division of their own, read as the report's scope; the unscoped reads compare whole figures, so the other tests'
 * records never decide a value here. These tests run after every earlier one, so the requests they add change no
 * figure an earlier test pins.
 */
type CycleTimesModule = typeof import("../src/api/csrm-analyst-insight/services/cycle-times-repository");
type CycleTimesFigures = Awaited<ReturnType<ReturnType<CycleTimesModule["createCycleTimesRepository"]>["cycleTimes"]>>;

const CYCLE_DIVISION = "P21-08 cycle times";
const CYCLE_KEYS = ["acceptanceRoundOutcomes", "history", "key", "period", "queueAgeing", "rounds", "scope", "stages", "timeToRelease", "today"];
/** UTC midnight of `days` after today, plus `hours`, as an instant. */
const instantAt = (days: number, hours: number): Date => new Date(Date.parse(`${D(days)}T00:00:00.000Z`) + hours * 3_600_000);

type CycleFixtures = { assigned: string; intakeOnly: string; released: string; unrecorded: string };
let cycleFixtures: Promise<CycleFixtures> | null = null;

/**
 * Four requests in the division: A (Project, under review, assigned to Bob) entered intake 30 days ago, the
 * questionnaire 20 days ago and drafting 3 days ago; B (BAU, submitted) entered intake yesterday; C (Project) entered
 * intake 40 days ago and drafting 25 days ago, and was released 2 days ago, submitted 45 days ago; D (Project, submitted)
 * has no stage row, so it predates the history.
 */
function seedCycleTimesFixtures(): Promise<CycleFixtures> {
  cycleFixtures ??= (async () => {
    const harness = await harnessPromise;
    const assigned = await createInsightRequest(harness, { number: "P218-CT-A", status: "under-review", assessmentType: "Project", division: CYCLE_DIVISION, assignedAnalyst: harness.users.analyst, submittedDate: instantAt(-31, 9) });
    await writeInsightStageRows(harness, assigned, [{ stage: "intake", at: instantAt(-30, 9) }, { stage: "questionnaire", at: instantAt(-20, 9) }, { stage: "drafting", at: instantAt(-3, 9) }]);
    const intakeOnly = await createInsightRequest(harness, { number: "P218-CT-B", status: "submitted", assessmentType: "BAU", division: CYCLE_DIVISION, submittedDate: instantAt(-1, 9) });
    await writeInsightStageRows(harness, intakeOnly, [{ stage: "intake", at: instantAt(-1, 9) }]);
    const released = await createInsightRequest(harness, { number: "P218-CT-C", status: "approved", assessmentType: "Project", division: CYCLE_DIVISION, submittedDate: instantAt(-45, 9) });
    await createInsightAssessment(harness, { requestDocumentId: released, number: "P218-CT-ASM-C", releasedAt: instantAt(-2, 9) });
    await writeInsightStageRows(harness, released, [{ stage: "intake", at: instantAt(-40, 9) }, { stage: "drafting", at: instantAt(-25, 9) }, { stage: "released", at: instantAt(-2, 9) }]);
    const unrecorded = await createInsightRequest(harness, { number: "P218-CT-D", status: "submitted", assessmentType: "Project", division: CYCLE_DIVISION, submittedDate: instantAt(-4, 9) });
    return { assigned, intakeOnly, released, unrecorded };
  })();
  return cycleFixtures;
}

/** The cycle-times report as the contract publishes it, restated from 21-06's figures: the served shape, no figure recomputed. */
function servedCycleTimes(figures: CycleTimesFigures, period: number, scope: Record<string, string>): Record<string, unknown> {
  return {
    key: "cycle-times",
    today,
    period,
    // The scope it states, every key present, null where the read did not give it.
    scope: { assessmentType: scope.assessmentType ?? null, division: scope.division ?? null, businessUnit: scope.businessUnit ?? null },
    history: { recordedFrom: figures.recordedFrom, predatingOpen: figures.predatingOpen },
    timeToRelease: figures.timeToRelease,
    stages: figures.stages.map((stage) => ({
      stage: stage.stage,
      medianDays: stage.medianDays,
      p90Days: stage.p90Days,
      sampleSize: stage.sampleSize,
      truncated: stage.truncated,
      slowest: stage.slowest.map((row) => ({
        requestDocumentId: row.requestDocumentId,
        requestNumber: row.requestNumber,
        title: row.title,
        assessmentDocumentId: row.assessmentDocumentId,
        assessmentNumber: row.assessmentNumber,
        round: row.round === null ? null : { kind: row.round.kind, number: row.round.number },
        durationDays: row.durationDays,
        leftAt: row.leftAt,
      })),
    })),
    rounds: figures.rounds,
    acceptanceRoundOutcomes: figures.acceptanceRoundOutcomes,
    queueAgeing: figures.queueAgeing,
  };
}

test("cycle-times serves every figure of 21-06's computation for the period, the scope and the viewer, Yours being Bob's own (D-03, D-09 to D-12, D-18; F-B21)", async () => {
  assertSameUtcDay();
  const harness = await harnessPromise;
  await seedCycleTimesFixtures();
  const bob = await numericIdOf(harness, INSIGHT_FIXTURE_UIDS.user, harness.users.analyst);
  const repository = await harness.withBackendFixture(async (backend) => mountedModule<CycleTimesModule>("api/csrm-analyst-insight/services/cycle-times-repository.js")
    .createCycleTimesRepository(backend));
  const division = encodeURIComponent(CYCLE_DIVISION);
  const reads: ReadonlyArray<readonly [string, 6 | 12, Record<string, string>]> = [
    [`?division=${division}`, 6, { division: CYCLE_DIVISION }],
    [`?period=12&division=${division}`, 12, { division: CYCLE_DIVISION }],
    [`?period=6&division=${division}&assessmentType=Project`, 6, { assessmentType: "Project", division: CYCLE_DIVISION }],
    ["", 6, {}],
    ["?period=12", 12, {}],
  ];
  for (const [query, period, scope] of reads) {
    const data = await readReport("cycle-times", query);
    assert.deepEqual(sortedKeys(data, `CYCLE_TIMES${query}`), CYCLE_KEYS, `CYCLE_TIMES_KEYS${query}`);
    const figures = await repository.cycleTimes({ today, period, scope, viewerId: bob });
    assert.deepEqual(data, servedCycleTimes(figures, period, scope), `CYCLE_TIMES_NOT_THE_COMPUTATION${query}`);
  }

  // The division's own figures, so the equality above is never vacuous.
  const scoped = await readReport("cycle-times", `?division=${division}`);
  const ageing = scoped.queueAgeing as { team: { total: number; rows: Array<{ stage: string; total: number }> }; yours: { total: number; rows: Array<{ stage: string; total: number }> } };
  assert.equal(ageing.team.total, 3, "CYCLE_TIMES_TEAM_TOTAL");
  assert.deepEqual(ageing.team.rows.map((row) => [row.stage, row.total]), [["intake", 1], ["drafting", 1]], "CYCLE_TIMES_TEAM_ROWS");
  // Yours is Bob's own queue (the policy's numeric id, never a query value): A alone.
  assert.equal(ageing.yours.total, 1, "CYCLE_TIMES_YOURS_NOT_BOBS");
  assert.deepEqual(ageing.yours.rows.map((row) => [row.stage, row.total]), [["drafting", 1]], "CYCLE_TIMES_YOURS_ROWS");
  assert.deepEqual(scoped.history, { recordedFrom: (scoped.history as { recordedFrom: string }).recordedFrom, predatingOpen: 1 }, "CYCLE_TIMES_PREDATING");
  assert.deepEqual(scoped.timeToRelease, { medianDays: 38, p90Days: null, sampleSize: 1, truncated: false, submissionFallbackCount: 0 }, "CYCLE_TIMES_TIME_TO_RELEASE_FROM_THE_FIRST_INTAKE");
  const stages = scoped.stages as Array<{ stage: string; sampleSize: number; medianDays: number | null; slowest: Array<{ requestNumber: string; durationDays: number }> }>;
  assert.deepEqual(stages.map((stage) => stage.stage), ["intake", "questionnaire", "drafting", "response", "rework", "acceptance", "returned-to-draft"], "CYCLE_TIMES_STAGE_ORDER");
  const intake = stages.find((stage) => stage.stage === "intake");
  assert.deepEqual([intake?.sampleSize, intake?.medianDays, intake?.slowest.map((row) => [row.requestNumber, row.durationDays])], [2, 12.5, [["P218-CT-C", 15], ["P218-CT-A", 10]]], "CYCLE_TIMES_INTAKE");

  // The type narrows every figure: B (BAU) leaves the ageing; A and C keep their episodes.
  const project = await readReport("cycle-times", `?division=${division}&assessmentType=Project`);
  assert.deepEqual(project.scope, { assessmentType: "Project", division: CYCLE_DIVISION, businessUnit: null }, "CYCLE_TIMES_SCOPE_ECHO");
  assert.equal((project.queueAgeing as { team: { total: number } }).team.total, 2, "CYCLE_TIMES_TYPE_DOES_NOT_NARROW");
  const bau = await readReport("cycle-times", `?division=${division}&assessmentType=BAU`);
  assert.equal((bau.timeToRelease as { sampleSize: number }).sampleSize, 0, "CYCLE_TIMES_BAU_HAS_A_RELEASE");
  assert.equal((bau.queueAgeing as { yours: { total: number } }).yours.total, 0, "CYCLE_TIMES_BAU_HAS_BOBS_REQUEST");
  assertSameUtcDay();
});

/*
 * Phase 21 (21-08 Task 2; D-04, D-11; F-B17): both throughput medians read the one time-to-release sample, from the
 * request's first intake row, falling back to its submission date, to release. Three releases in a division of their
 * own, all Project: R1 submitted 30 days ago, entered intake 20 days ago and released 5 days ago (15 days from intake,
 * 25 from submission); R2 submitted 12 days ago with no stage row, released 2 days ago (10 days, by the fallback); R3
 * with neither, released yesterday (not sampled).
 */
const RELEASE_DIVISION = "P21-08 time to release";
let releaseFixtures: Promise<void> | null = null;

function seedTimeToReleaseFixtures(): Promise<void> {
  releaseFixtures ??= (async () => {
    const harness = await harnessPromise;
    const r1 = await createInsightRequest(harness, { number: "P218-TTR-1", status: "approved", assessmentType: "Project", division: RELEASE_DIVISION, submittedDate: instantAt(-30, 9) });
    await writeInsightStageRows(harness, r1, [{ stage: "intake", at: instantAt(-20, 9) }, { stage: "released", at: instantAt(-5, 9) }]);
    await createInsightAssessment(harness, { requestDocumentId: r1, number: "P218-TTR-ASM-1", releasedAt: instantAt(-5, 9) });
    const r2 = await createInsightRequest(harness, { number: "P218-TTR-2", status: "approved", assessmentType: "Project", division: RELEASE_DIVISION, submittedDate: instantAt(-12, 9) });
    await createInsightAssessment(harness, { requestDocumentId: r2, number: "P218-TTR-ASM-2", releasedAt: instantAt(-2, 9) });
    const r3 = await createInsightRequest(harness, { number: "P218-TTR-3", status: "approved", assessmentType: "Project", division: RELEASE_DIVISION, submittedDate: null });
    await createInsightAssessment(harness, { requestDocumentId: r3, number: "P218-TTR-ASM-3", releasedAt: instantAt(-1, 9) });
  })();
  return releaseFixtures;
}

test("both throughput medians read the one time-to-release sample, from the first intake row or the submission date, equal to cycle-times (D-04, D-11; F-B17)", async () => {
  assertSameUtcDay();
  await seedTimeToReleaseFixtures();
  const division = encodeURIComponent(RELEASE_DIVISION);
  for (const period of [6, 12] as const) {
    const throughput = await readReport("assessment-throughput", `?period=${period}&division=${division}`);
    assert.equal((throughput.released as { total: number }).total, 3, `TTR_RELEASES_${period}`);
    // R1 from its intake row (15), R2 from its submission (10); R3 has neither and is not sampled.
    assert.deepEqual(throughput.medianDaysToRelease, { value: 12.5, sampleSize: 2, truncated: false }, `TTR_OVERALL_MEDIAN_${period}`);
    const rows = (throughput.releasedByAssessmentType as { rows: Array<{ assessmentType: string | null; medianDaysToRelease: number | null }> }).rows;
    assert.equal(rows.find((row) => row.assessmentType === "Project")?.medianDaysToRelease, 12.5, `TTR_PROJECT_MEDIAN_NOT_THE_OVERALL_${period}`);
    assert.deepEqual(rows.filter((row) => row.assessmentType !== "Project").map((row) => row.medianDaysToRelease), [null, null, null], `TTR_OTHER_TYPES_${period}`);
    const cycle = await readReport("cycle-times", `?period=${period}&division=${division}`);
    assert.deepEqual(cycle.timeToRelease, { medianDays: 12.5, p90Days: null, sampleSize: 2, truncated: false, submissionFallbackCount: 1 }, `TTR_CYCLE_TIMES_${period}`);
    assert.equal((throughput.medianDaysToRelease as { value: number }).value, (cycle.timeToRelease as { medianDays: number }).medianDays, `TTR_ONE_DEFINITION_${period}`);
  }
  // The type narrows both the same way: under Project the Project row equals the overall.
  const project = await readReport("assessment-throughput", `?division=${division}&assessmentType=Project`);
  const projectRow = (project.releasedByAssessmentType as { rows: Array<{ assessmentType: string | null; medianDaysToRelease: number | null }> }).rows.find((row) => row.assessmentType === "Project");
  assert.equal(projectRow?.medianDaysToRelease, (project.medianDaysToRelease as { value: number }).value, "TTR_FILTERED_PROJECT_ROW_NOT_THE_OVERALL");
  assertSameUtcDay();
});

/*
 * Phase 21 (21-11; D-03, D-13, D-14, D-25; ruling 15; F-W15; SC1): the residual-rating trend, served through the closed
 * parameter table, equals 21-06's computation for the same today, period and scope; the current month is the register's
 * live count, Not rated read with residualRating=none. Its Risks sit in a division of their own, read as the report's
 * scope, so the other tests' records never decide a pinned value. Relative to the current month m0 (m-k is k months
 * earlier): T1 (Project) released on day 11 of m-4 with TA (Moderate, reviewed to High on day 4 of m-2), TB (Critical),
 * TC (no rating) and TD (Moderate, closed on day 6 of m-2), and TW (High, withdrawn before the release); T2 (BAU)
 * released on day 6 of m-2 with TE (High) and TF (Low); T3 (Project) under assessment with TG (High).
 */
type RiskTrendModule = typeof import("../src/api/csrm-analyst-insight/services/risk-trend-repository");

const TREND_DIVISION = "P21-11 risk trend";
const TREND_KEYS = ["available", "key", "months", "period", "today"];
const trendMonth = (offset: number): string => addUtcMonths(currentMonthStart, offset);
/** Day `day` of the month `offset` months from this one, at `hours` UTC. */
const trendInstant = (offset: number, day: number, hours = 10): Date => new Date(Date.parse(`${trendMonth(offset).slice(0, 8)}${String(day).padStart(2, "0")}T00:00:00.000Z`) + hours * 3_600_000);
let trendFixtures: Promise<void> | null = null;

function seedTrendFixtures(): Promise<void> {
  trendFixtures ??= (async () => {
    const harness = await harnessPromise;
    const assessment = async (key: string, type: "Project" | "BAU", releasedAt?: Date): Promise<string> => {
      const request = await createInsightRequest(harness, { number: `P2111-RT-${key}`, status: releasedAt ? "approved" : "under-review", assessmentType: type, division: TREND_DIVISION });
      return createInsightAssessment(harness, { requestDocumentId: request, number: `P2111-RT-ASM-${key}`, ...(releasedAt ? { releasedAt } : {}) });
    };
    const risk = (assessmentDocumentId: string, key: string, residualRating: string | null, extra: { closureDate?: string; withdrawnAt?: Date } = {}) =>
      createInsightRisk(harness, { assessmentDocumentId, number: `P2111-RT-${key}`, residualRating, ...extra });
    const t1 = await assessment("T1", "Project", trendInstant(-4, 11));
    const t2 = await assessment("T2", "BAU", trendInstant(-2, 6));
    const t3 = await assessment("T3", "Project");
    const ta = await risk(t1, "TA", "High");
    await risk(t1, "TB", "Critical");
    await risk(t1, "TC", null);
    const closedOn = trendInstant(-2, 6, 0).toISOString().slice(0, 10);
    const td = await risk(t1, "TD", "Moderate", { closureDate: closedOn });
    await risk(t1, "TW", "High", { withdrawnAt: trendInstant(-5, 2) });
    await risk(t2, "TE", "High");
    await risk(t2, "TF", "Low");
    await risk(t3, "TG", "High");
    await createInsightHistoryRow(harness, { riskDocumentId: ta, kind: "residual-reviewed", occurredAt: trendInstant(-2, 4), changes: historyChanges([{ field: "residualRating", from: "Moderate", to: "High" }]) });
    await createInsightHistoryRow(harness, { riskDocumentId: td, kind: "risk-closed", occurredAt: trendInstant(-2, 6, 12), changes: historyChanges([{ field: "closureDate", from: null, to: closedOn }]) });
  })();
  return trendFixtures;
}

const trendCounts = (Critical: number, High: number, Moderate: number, Low: number, notRated: number) => ({ Critical, High, Moderate, Low, notRated, total: Critical + High + Moderate + Low + notRated });

test("risk-trend serves 21-06's month-end trend for the period and the scope, its current month the register's live count (D-03, D-13, D-14; F-W15; SC1)", async () => {
  assertSameUtcDay();
  const harness = await harnessPromise;
  await seedTrendFixtures();
  const repository = await harness.withBackendFixture(async (backend) => mountedModule<RiskTrendModule>("api/csrm-analyst-insight/services/risk-trend-repository.js")
    .createRiskTrendRepository(backend));
  const division = encodeURIComponent(TREND_DIVISION);
  const reads: ReadonlyArray<readonly [string, 6 | 12, Record<string, string>]> = [
    ["", 12, {}],
    ["?period=6", 6, {}],
    ["?period=12", 12, {}],
    [`?division=${division}`, 12, { division: TREND_DIVISION }],
    [`?period=6&division=${division}`, 6, { division: TREND_DIVISION }],
    [`?division=${division}&assessmentType=BAU`, 12, { division: TREND_DIVISION, assessmentType: "BAU" }],
  ];
  for (const [query, period, scope] of reads) {
    const data = await readReport("risk-trend", query);
    assert.deepEqual(sortedKeys(data, `RISK_TREND${query}`), TREND_KEYS, `RISK_TREND_KEYS${query}`);
    const trend = await repository.riskTrend({ today, period, scope });
    assert.ok(trend.available, `RISK_TREND_NOT_AVAILABLE${query}`);
    assert.deepEqual(data, { key: "risk-trend", today, period, available: true, months: trend.months }, `RISK_TREND_NOT_THE_COMPUTATION${query}`);
    assert.equal((data.months as unknown[]).length, period, `RISK_TREND_MONTHS${query}`);
  }

  // The division's own months: exact, and the scope narrows every month and the live point alike.
  const scoped = (await readReport("risk-trend", `?division=${division}`)).months as Array<{ monthStart: string; partial: boolean; counts: Record<string, number> }>;
  const tail = scoped.slice(-6).map((month) => [month.monthStart, month.partial, month.counts]);
  assert.deepEqual(tail, [
    [trendMonth(-5), false, trendCounts(0, 0, 0, 0, 0)],
    [trendMonth(-4), false, trendCounts(1, 0, 2, 0, 1)],
    [trendMonth(-3), false, trendCounts(1, 0, 2, 0, 1)],
    [trendMonth(-2), false, trendCounts(1, 2, 0, 1, 1)],
    [trendMonth(-1), false, trendCounts(1, 2, 0, 1, 1)],
    [trendMonth(0), true, trendCounts(1, 2, 0, 1, 1)],
  ], "RISK_TREND_DIVISION_MONTHS");
  const bau = (await readReport("risk-trend", `?division=${division}&assessmentType=BAU`)).months as typeof scoped;
  assert.deepEqual(bau.slice(-4).map((month) => month.counts), [trendCounts(0, 0, 0, 0, 0), trendCounts(0, 1, 0, 1, 0), trendCounts(0, 1, 0, 1, 0), trendCounts(0, 1, 0, 1, 0)], "RISK_TREND_BAU_DOES_NOT_NARROW");

  // F-W15: the current month equals the register's live list for each rating, Not rated read as residualRating=none.
  for (const [months, filter] of [[scoped, `division=${division}`], [bau, `division=${division}&assessmentType=BAU`]] as const) {
    const live = months.at(-1)?.counts as Record<string, number>;
    for (const [key, value] of Object.entries(REGISTER_RATING_VALUES)) {
      assert.equal(await registerTotal(`state=open&stage=released&residualRating=${value}&${filter}`), live[key], `RISK_TREND_LIVE_POINT_NOT_THE_REGISTER_${key}_${filter}`);
    }
    assert.equal(await registerTotal(`state=open&stage=released&${filter}`), live.total, `RISK_TREND_LIVE_TOTAL_NOT_THE_REGISTER_${filter}`);
  }
  assertSameUtcDay();
});

/*
 * Phase 21 (21-14; D-03, D-21 to D-23, D-25; G-3; F-W19, F-W20; SC4): the AI assistance report, served through the
 * closed parameter table, equals 21-06's computation for the same today and period. Its runs sit on one request under
 * review, relative to today (D-k is k days before): F1 (assessment-draft, failed on D-2, job a, attempt 1) completed on
 * retry by F1R (attempt 2); F2 (questionnaire-generation, failed on D-1, no job); I1 (assessment-draft, interrupted on
 * D-3); OLD (failed on D-9, outside the seven days); and OPEN (assessment-draft, completed on D-5, lapsed by F1R).
 * Every run carries distinct seeded instruction, context summary, proposal and decisions strings, none of which may be
 * served (T-21-32).
 */
type AiAssistanceModule = typeof import("../src/api/csrm-analyst-insight/services/ai-assistance-repository");

const AI_ASSISTANCE_KEYS = ["byOperationAndProvider", "editShare", "failedLastSevenDays", "failedOrInterruptedInPeriod", "failureRate", "key", "months", "outcomes", "period", "runsInPeriod", "today", "truncated"];
const AI_SEEDED = ["P2114-SEEDED-INSTRUCTION", "P2114-SEEDED-SUMMARY", "P2114-SEEDED-PROPOSAL", "P2114-SEEDED-DECISION"] as const;
const AI_RUN_CONTENT = Object.freeze({ instruction: AI_SEEDED[0], contextSummary: { note: AI_SEEDED[1] }, proposal: { note: AI_SEEDED[2] }, decisions: [{ note: AI_SEEDED[3] }] });
/** UTC midnight of D(days), plus `hours`. */
const aiInstant = (days: number, hours: number): Date => new Date(at(D(days), hours));
let aiFixtures: Promise<Record<string, string>> | null = null;

function seedAiAssistanceFixtures(): Promise<Record<string, string>> {
  aiFixtures ??= (async () => {
    const harness = await harnessPromise;
    const request = await createInsightRequest(harness, { number: "P2114-AI-REQ", status: "under-review", division: "P21-14 AI assistance" });
    const assessment = await createInsightAssessment(harness, { requestDocumentId: request, number: "P2114-AI-ASM" });
    const ids: Record<string, string> = {};
    const run = async (key: string, input: Omit<Parameters<typeof createInsightAiRun>[1], "requestDocumentId">) => {
      ids[key] = await createInsightAiRun(harness, { requestDocumentId: request, ...AI_RUN_CONTENT, ...input });
    };
    await run("F1", { operation: "assessment-draft", status: "failed", startedAt: aiInstant(-2, 9), assessmentDocumentId: assessment, jobId: "p2114-job-a", attempt: 1, failureCode: "AI_PROVIDER_FAILED", failureMessage: "The provider did not answer." });
    await run("F1R", { operation: "assessment-draft", status: "completed", startedAt: aiInstant(-2, 10), completedAt: aiInstant(-2, 11), assessmentDocumentId: assessment, jobId: "p2114-job-a", attempt: 2 });
    await run("F2", { operation: "questionnaire-generation", status: "failed", startedAt: aiInstant(-1, 9), jobId: null, attempt: 1, failureCode: "AI_PROVIDER_FAILED", failureMessage: "The provider did not answer." });
    await run("I1", { operation: "assessment-draft", status: "interrupted", startedAt: aiInstant(-3, 9), assessmentDocumentId: assessment, jobId: "p2114-job-b", attempt: 1 });
    await run("OLD", { operation: "assessment-draft", status: "failed", startedAt: aiInstant(-9, 9), jobId: "p2114-job-c", attempt: 1 });
    await run("OPEN", { operation: "assessment-draft", status: "completed", startedAt: aiInstant(-5, 9), completedAt: aiInstant(-5, 10), assessmentDocumentId: assessment });
    return ids;
  })();
  return aiFixtures;
}

type ServedAiRunRow = { runDocumentId: string; status: string; recovery: string | null; target: { kind: string } };

test("ai-assistance serves 21-06's failed runs of the last seven days and AI health for the period, with recovery and no run content (D-03, D-21 to D-23; F-W19, F-W20; SC4)", async () => {
  assertSameUtcDay();
  const harness = await harnessPromise;
  const ids = await seedAiAssistanceFixtures();
  const mounted = () => mountedModule<AiAssistanceModule>("api/csrm-analyst-insight/services/ai-assistance-repository.js");
  const repository = await harness.withBackendFixture(async (backend) => mounted().createAiAssistanceRepository(backend));
  for (const [query, period] of [["", 6], ["?period=6", 6], ["?period=12", 12]] as const) {
    const data = await readReport("ai-assistance", query);
    assert.deepEqual(sortedKeys(data, `AI_ASSISTANCE${query}`), AI_ASSISTANCE_KEYS, `AI_ASSISTANCE_KEYS${query}`);
    const figures = await repository.aiAssistance({ today, period });
    assert.deepEqual(data, { key: "ai-assistance", today, ...mounted().aiAssistanceReportFigures(figures, period) }, `AI_ASSISTANCE_NOT_THE_COMPUTATION${query}`);
    assert.equal((data.months as unknown[]).length, period, `AI_ASSISTANCE_MONTHS${query}`);
    assert.equal(data.runsInPeriod, (data.months as Array<{ runs: number }>).reduce((sum, month) => sum + month.runs, 0), `AI_ASSISTANCE_RUNS_IN_PERIOD${query}`);
    // G-3: no seeded run content in the body, and no property of run content anywhere in it.
    const text = JSON.stringify(data);
    for (const seeded of AI_SEEDED) assert.equal(text.includes(seeded), false, `AI_ASSISTANCE_SERVED_RUN_CONTENT_${seeded}${query}`);
    assert.doesNotMatch(text, /"(instruction|contextSummary|proposal|decisions)":/, `AI_ASSISTANCE_SERVED_A_CONTENT_PROPERTY${query}`);
  }

  // SC4: the failed and interrupted runs of today and the six days before, newest first; F1 completed on retry, while F2,
  // whose job is null, is its own group and reads as no recovery (F-W19), and an interrupted run is never recovered.
  const data = await readReport("ai-assistance");
  const failed = data.failedLastSevenDays as { count: number; windowStart: string; newest: ServedAiRunRow[] };
  assert.equal(failed.count, 3, "AI_FAILED_LAST_SEVEN_DAYS");
  assert.equal(failed.windowStart, `${D(-6)}T00:00:00.000Z`, "AI_FAILED_WINDOW_START");
  assert.deepEqual(failed.newest.map((row) => row.runDocumentId), [ids.F2, ids.F1, ids.I1], "AI_FAILED_NEWEST_FIRST");
  const row = (key: string) => failed.newest.find((candidate) => candidate.runDocumentId === ids[key]);
  assert.equal(row("F1")?.recovery, "completed-on-retry", "AI_RETRIED_RUN_NOT_RECOVERED");
  assert.equal(row("F2")?.recovery, null, "AI_NULL_JOB_RUN_RECOVERED");
  assert.equal(row("F2")?.target.kind, "request", "AI_NULL_JOB_RUN_TARGET");
  assert.equal(row("I1")?.recovery, null, "AI_INTERRUPTED_RUN_RECOVERED");
  assert.equal(row("I1")?.status, "interrupted", "AI_INTERRUPTED_STATUS");
  assert.equal(data.runsInPeriod, 6, "AI_RUNS_IN_PERIOD");
  assert.equal(data.failedOrInterruptedInPeriod, 4, "AI_FAILED_OR_INTERRUPTED_IN_PERIOD");
  assert.equal(data.failureRate, 66.7, "AI_FAILURE_RATE");
  // OPEN's proposal lapsed: F1R, a later completed assessment draft on the same assessment, replaced it; F1R is still proposed.
  assert.deepEqual(data.outcomes, { confirmed: 0, edited: 0, dismissedOrRejected: 0, lapsed: 1, stillProposed: 1 }, "AI_PROPOSAL_OUTCOMES");
  assertSameUtcDay();
});

/*
 * Phase 21 (21-16; D-15, D-19, D-20, D-26; ruling 17; F-B11, F-B20): the four existing reports' additions. The exposure
 * Risks sit under requests in a division of their own, read as the report's scope (Phase 20 D-22), so no other test's
 * Risks decide a scoped count; these tests run last, so no figure an earlier test pins sees them.
 */
const ADDITIONS_DIVISION = "P21-16 report additions";
const additionsScope = `division=${encodeURIComponent(ADDITIONS_DIVISION)}`;
let additionsSequence = 0;
type AdditionsScope = { bau: string; project: string; underAssessment: string };
let additionsScopePromise: Promise<AdditionsScope> | null = null;

/** A released BAU assessment and a released Project assessment, and one under assessment, all in the division. */
function seedAdditionsScope(): Promise<AdditionsScope> {
  additionsScopePromise ??= (async () => {
    const harness = await harnessPromise;
    const bauRequest = await createInsightRequest(harness, { number: "P2116-RAR-BAU", status: "approved", division: ADDITIONS_DIVISION, assessmentType: "BAU" });
    const bau = await createInsightAssessment(harness, { requestDocumentId: bauRequest, number: "P2116-ASM-BAU", releasedAt: new Date(at(D(-40), 9)) });
    const projectRequest = await createInsightRequest(harness, { number: "P2116-RAR-PRJ", status: "approved", division: ADDITIONS_DIVISION, assessmentType: "Project" });
    const project = await createInsightAssessment(harness, { requestDocumentId: projectRequest, number: "P2116-ASM-PRJ", releasedAt: new Date(at(D(-35), 9)) });
    const draftRequest = await createInsightRequest(harness, { number: "P2116-RAR-DRAFT", status: "risk-assessment-drafted", division: ADDITIONS_DIVISION, assessmentType: "Project" });
    const underAssessment = await createInsightAssessment(harness, { requestDocumentId: draftRequest, number: "P2116-ASM-DRAFT" });
    return { bau, project, underAssessment };
  })();
  return additionsScopePromise;
}

async function additionsRisk(assessment: string, data: Record<string, unknown>): Promise<string> {
  const harness = await harnessPromise;
  additionsSequence += 1;
  const number = String(additionsSequence).padStart(3, "0");
  return harness.createRiskRegisterFixture(assessment, { riskNumber: `P2116-RSK-${number}`, riskStatement: `P21-16 report Risk ${number}`, ...data });
}

const positions = (inherent: readonly [string | null, string | null], residual: readonly [string | null, string | null]): Record<string, unknown> => ({
  inherentLikelihood: inherent[0], highestInherentConsequence: inherent[1], residualLikelihood: residual[0], highestResidualConsequence: residual[1],
});

type ServedHeatMap = {
  available: boolean;
  total: number;
  inherent?: { cells: Array<{ likelihood: string; consequence: string; count: number }>; offScale: { likelihood: number; consequence: number; total: number } };
  residual?: { cells: Array<{ likelihood: string; consequence: string; count: number }>; offScale: { likelihood: number; consequence: number; total: number } };
};

/** The register's own heat map for one query, read by the human analyst. */
async function registerHeatMap(query: string): Promise<ServedHeatMap> {
  const { status, body, text } = await readJson(`/api/v1/risk_heat_map?${query}`);
  assert.equal(status, 200, `HEAT_MAP_READ_FAILED_${query}: ${text}`);
  return (body as { data: ServedHeatMap }).data;
}

let additionsRisksPromise: Promise<void> | null = null;

/*
 * The exposure additions' Risks. BAU: R1 (inherent Likely × Major, residual Possible × Minor), R2 (the same inherent,
 * residual Unlikely × Minor) and a closed R3. Project: R4 (Almost certain × Severe, Likely × Major) and R5, whose inherent
 * consequence is missing, so it is off the scale on that axis. Under assessment: R6, on no released matrix.
 */
function seedAdditionsRisks(): Promise<void> {
  additionsRisksPromise ??= (async () => {
    const scope = await seedAdditionsScope();
    await additionsRisk(scope.bau, { residualRating: "High", inherentRating: "Critical", ...positions(["Likely", "Major"], ["Possible", "Minor"]) });
    await additionsRisk(scope.bau, { residualRating: "Moderate", inherentRating: "Critical", ...positions(["Likely", "Major"], ["Unlikely", "Minor"]) });
    await additionsRisk(scope.bau, { residualRating: "High", inherentRating: "High", closureDate: D(-1), ...positions(["Likely", "Major"], ["Likely", "Major"]) });
    await additionsRisk(scope.project, { residualRating: "Critical", inherentRating: "Critical", ...positions(["Almost certain", "Severe"], ["Likely", "Major"]) });
    await additionsRisk(scope.project, { residualRating: "Low", inherentRating: "Low", ...positions(["Rare", null], ["Rare", "Insignificant"]) });
    await additionsRisk(scope.underAssessment, { residualRating: "Critical", inherentRating: "Critical", ...positions(["Likely", "Major"], ["Likely", "Major"]) });
  })();
  return additionsRisksPromise;
}

test("21-16 Task 1: the exposure report's risk matrix is the register's heat map of its released open Risks and scope, each cell its list, with the under-assessment count beside it (D-15, D-20, D-26; F-B11, F-B20)", async () => {
  assertSameUtcDay();
  await seedAdditionsRisks();
  for (const extra of ["", "&assessmentType=Project", "&assessmentType=BAU", "&assessmentType=Other"]) {
    const query = `${additionsScope}${extra}`;
    const data = await readReport("risk-exposure", `?${query}`);
    assertRiskExposureShape(data, `RISK_MATRIX${extra}`);
    const heatMap = data.heatMap as ServedHeatMap;
    assert.deepEqual(heatMap, await registerHeatMap(`stage=released&state=open&${query}`), `RISK_MATRIX_NOT_THE_REGISTER_HEAT_MAP${extra}`);
    assert.equal(heatMap.total, await registerTotal(`stage=released&state=open&${query}`), `RISK_MATRIX_TOTAL_NOT_THE_LIST${extra}`);
    assert.equal(heatMap.total, (data.byResidualRating as { total: number }).total, `RISK_MATRIX_TOTAL_NOT_THE_RELEASED_TOTAL${extra}`);
    for (const side of ["inherent", "residual"] as const) {
      for (const cell of heatMap[side]?.cells ?? []) {
        if (cell.count === 0) continue;
        const cellQuery = `stage=released&state=open&${query}&${side}Likelihood=${encodeURIComponent(cell.likelihood)}&${side}Consequence=${encodeURIComponent(cell.consequence)}`;
        assert.equal(await registerTotal(cellQuery), cell.count, `RISK_MATRIX_CELL_NOT_ITS_LIST${extra}_${side}_${cell.likelihood}_${cell.consequence}`);
      }
    }
    // F-B20: underAssessment keeps its served shape; its total is the matrix's under-assessment count, equal to its list.
    const underAssessment = (data.underAssessment as { byResidualRating: { total: number } }).byResidualRating;
    assert.equal(underAssessment.total, await registerTotal(`stage=under-assessment&state=open&${query}`), `RISK_MATRIX_UNDER_ASSESSMENT_NOT_THE_LIST${extra}`);
  }

  const scoped = (await readReport("risk-exposure", `?${additionsScope}`)).heatMap as Required<ServedHeatMap>;
  assert.equal(scoped.available, true, "RISK_MATRIX_NOT_AVAILABLE");
  assert.equal(scoped.total, 4, "RISK_MATRIX_SCOPED_TOTAL");
  const count = (side: "inherent" | "residual", likelihood: string, consequence: string) =>
    scoped[side].cells.find((cell) => cell.likelihood === likelihood && cell.consequence === consequence)?.count;
  // R1 and R2 share one inherent position; R6 is under assessment and R3 is closed, so neither lands on it.
  assert.equal(count("inherent", "Likely", "Major"), 2, "RISK_MATRIX_INHERENT_LIKELY_MAJOR");
  assert.equal(count("residual", "Likely", "Major"), 1, "RISK_MATRIX_RESIDUAL_LIKELY_MAJOR");
  assert.deepEqual(scoped.inherent.offScale, { likelihood: 0, consequence: 1, total: 1 }, "RISK_MATRIX_INHERENT_OFF_SCALE");
  assert.deepEqual(scoped.residual.offScale, { likelihood: 0, consequence: 0, total: 0 }, "RISK_MATRIX_RESIDUAL_OFF_SCALE");
  const project = (await readReport("risk-exposure", `?${additionsScope}&assessmentType=Project`)).heatMap as Required<ServedHeatMap>;
  assert.equal(project.total, 2, "RISK_MATRIX_PROJECT_TOTAL");
  const underAssessment = ((await readReport("risk-exposure", `?${additionsScope}`)).underAssessment as { byResidualRating: { total: number } }).byResidualRating;
  assert.equal(underAssessment.total, 1, "RISK_MATRIX_UNDER_ASSESSMENT_TOTAL");

  // Unscoped, the matrix is the register's heat map of every released open Risk.
  const whole = await readReport("risk-exposure");
  assert.deepEqual(whole.heatMap, await registerHeatMap("stage=released&state=open"), "RISK_MATRIX_UNSCOPED_NOT_THE_REGISTER_HEAT_MAP");
  assertSameUtcDay();
});

type ServedExposedAsset = { documentId: string; name: string; critical: number; high: number; total: number };
type ServedRiskTypeRow = { riskTypeDocumentId: string; name: string; critical: number; high: number; all: number };
type ServedReviewStates = { overdue: number; dueSoon: number; notConfirmed: number; reviewerMissing: number };
type ServedAcceptedReviews = { accepted: ServedReviewStates; exceptions: ServedReviewStates };
type AdditionsCatalogue = { assets: { A1: string; A2: string }; riskTypes: { T1: string; T2: string } };
let additionsCataloguePromise: Promise<AdditionsCatalogue> | null = null;

/*
 * Task 2's Risks, beside Task 1's. Two Information Assets and two Risk Types: R7 (BAU, Critical, A1, T1) and R8 (Project,
 * High, A1, T1); R9 (BAU, Moderate, T2, an exception accepted with its review overdue); R10 (Project, Low, accepted, due
 * soon); R11 (BAU, Moderate, accepted, not confirmed); R12 (Project, Low, an exception accepted with no reviewer); R13 (BAU,
 * High, A2, T2, accepted and never reviewed).
 */
function seedAdditionsReviewRisks(): Promise<AdditionsCatalogue> {
  additionsCataloguePromise ??= (async () => {
    await seedAdditionsRisks();
    const harness = await harnessPromise;
    const scope = await seedAdditionsScope();
    const asset = (name: string) => harness.createFixtureDocument("api::csrm-information-asset.csrm-information-asset", { name });
    const riskType = (name: string) => harness.createFixtureDocument("api::csrm-risk-type.csrm-risk-type", { name });
    const assets = { A1: await asset("P21-16 Asset One"), A2: await asset("P21-16 Asset Two") };
    const riskTypes = { T1: await riskType("P21-16 Risk Type One"), T2: await riskType("P21-16 Risk Type Two") };
    const owner = harness.users.riskOwner;
    await additionsRisk(scope.bau, { residualRating: "Critical", inherentRating: "Critical", informationAssetImpacted: assets.A1, riskType: riskTypes.T1 });
    await additionsRisk(scope.project, { residualRating: "High", inherentRating: "Critical", informationAssetImpacted: assets.A1, riskType: riskTypes.T1 });
    await additionsRisk(scope.bau, { residualRating: "Moderate", inherentRating: "High", riskType: riskTypes.T2, treatmentAction: "Accept", isExempted: true, decisionReviewDate: D(-3), riskOwner: owner });
    await additionsRisk(scope.project, { residualRating: "Low", inherentRating: "Moderate", treatmentAction: "Accept", decisionReviewDate: D(2), riskOwner: owner });
    await additionsRisk(scope.bau, { residualRating: "Moderate", inherentRating: "Moderate", treatmentAction: "Accept", decisionReviewDate: D(30), decisionReviewOutcome: "not-confirmed", riskOwner: owner });
    await additionsRisk(scope.project, { residualRating: "Low", inherentRating: "Low", treatmentAction: "Accept", isExempted: true, decisionReviewDate: D(10) });
    await additionsRisk(scope.bau, { residualRating: "High", inherentRating: "High", informationAssetImpacted: assets.A2, riskType: riskTypes.T2, treatmentAction: "Accept" });
    return { assets, riskTypes };
  })();
  return additionsCataloguePromise;
}

const REVIEW_STATE_FILTERS = [["overdue", "overdue"], ["dueSoon", "due-soon"], ["notConfirmed", "not-confirmed"], ["reviewerMissing", "reviewer-missing"]] as const;

test("21-16 Task 2: the exposure report's Information Assets, Risk Types and accepted risks and exceptions by review state each equal the register's list, the Accepted figures counting confirmed acceptances only (D-20, D-26; ruling 17)", async () => {
  assertSameUtcDay();
  const catalogue = await seedAdditionsReviewRisks();
  for (const extra of ["", "&assessmentType=Project", "&assessmentType=BAU", "&assessmentType=Other"]) {
    const query = `${additionsScope}${extra}`;
    const released = `stage=released&state=open&${query}`;
    const data = await readReport("risk-exposure", `?${query}`);
    assertRiskExposureShape(data, `ADDITIONS${extra}`);
    const assets = data.exposedInformationAssets as { rows: ServedExposedAsset[]; total: number; truncated: boolean };
    for (const asset of assets.rows) {
      assert.equal(await registerTotal(`${released}&asset=${asset.documentId}&residualRating=Critical`), asset.critical, `ASSET_CRITICAL_NOT_ITS_LIST${extra}_${asset.name}`);
      assert.equal(await registerTotal(`${released}&asset=${asset.documentId}&residualRating=High`), asset.high, `ASSET_HIGH_NOT_ITS_LIST${extra}_${asset.name}`);
      assert.equal(asset.total, asset.critical + asset.high, `ASSET_TOTAL_NOT_ITS_PARTS${extra}_${asset.name}`);
    }
    const riskTypes = data.riskTypes as { rows: ServedRiskTypeRow[]; total: number };
    for (const row of riskTypes.rows) {
      assert.equal(await registerTotal(`${released}&riskType=${row.riskTypeDocumentId}`), row.all, `RISK_TYPE_ALL_NOT_ITS_LIST${extra}_${row.name}`);
      assert.equal(await registerTotal(`${released}&riskType=${row.riskTypeDocumentId}&residualRating=Critical`), row.critical, `RISK_TYPE_CRITICAL_NOT_ITS_LIST${extra}_${row.name}`);
      assert.equal(await registerTotal(`${released}&riskType=${row.riskTypeDocumentId}&residualRating=High`), row.high, `RISK_TYPE_HIGH_NOT_ITS_LIST${extra}_${row.name}`);
    }
    const reviews = data.acceptedReviews as ServedAcceptedReviews;
    for (const [key, state] of REVIEW_STATE_FILTERS) {
      assert.equal(await registerTotal(`${released}&treatmentAction=Accept&decisionReview=${state}`), reviews.accepted[key], `ACCEPTED_REVIEW_NOT_ITS_LIST${extra}_${key}`);
      assert.equal(await registerTotal(`${released}&treatmentAction=Accept&decisionReview=${state}&exception=yes`), reviews.exceptions[key], `EXCEPTION_REVIEW_NOT_ITS_LIST${extra}_${key}`);
    }
    const accepted = data.acceptedByResidualRating as Record<string, number>;
    for (const [key, value] of Object.entries(REGISTER_RATING_VALUES)) {
      assert.equal(await registerTotal(`${released}&residualRating=${value}&treatmentAction=Accept&decisionReview=confirmed`), accepted[key], `SCOPED_ACCEPTED_NOT_ITS_LIST${extra}_${key}`);
    }
  }

  const scoped = await readReport("risk-exposure", `?${additionsScope}`);
  assert.deepEqual(scoped.exposedInformationAssets, {
    rows: [
      { documentId: catalogue.assets.A1, name: "P21-16 Asset One", critical: 1, high: 1, total: 2 },
      { documentId: catalogue.assets.A2, name: "P21-16 Asset Two", critical: 0, high: 1, total: 1 },
    ],
    total: 2,
    truncated: false,
  }, "SCOPED_EXPOSED_INFORMATION_ASSETS");
  assert.deepEqual(scoped.riskTypes, {
    rows: [
      { riskTypeDocumentId: catalogue.riskTypes.T1, name: "P21-16 Risk Type One", critical: 1, high: 1, all: 2 },
      { riskTypeDocumentId: catalogue.riskTypes.T2, name: "P21-16 Risk Type Two", critical: 0, high: 1, all: 2 },
    ],
    total: 2,
  }, "SCOPED_RISK_TYPES");
  assert.deepEqual(scoped.acceptedReviews, {
    accepted: { overdue: 1, dueSoon: 1, notConfirmed: 1, reviewerMissing: 1 },
    exceptions: { overdue: 1, dueSoon: 0, notConfirmed: 0, reviewerMissing: 1 },
  }, "SCOPED_ACCEPTED_REVIEWS");
  // R11, not confirmed, is in no Accepted figure: R9 alone is the Moderate acceptance that stands.
  assert.deepEqual(scoped.acceptedByResidualRating, { Critical: 0, High: 1, Moderate: 1, Low: 2, notRated: 0, total: 4 }, "SCOPED_ACCEPTED_CONFIRMED_ONLY");

  // Under assessmentType=Project every new figure narrows to the Project Risks.
  const project = await readReport("risk-exposure", `?${additionsScope}&assessmentType=Project`);
  assert.deepEqual(project.exposedInformationAssets, {
    rows: [{ documentId: catalogue.assets.A1, name: "P21-16 Asset One", critical: 0, high: 1, total: 1 }],
    total: 1,
    truncated: false,
  }, "PROJECT_EXPOSED_INFORMATION_ASSETS");
  assert.deepEqual(project.riskTypes, { rows: [{ riskTypeDocumentId: catalogue.riskTypes.T1, name: "P21-16 Risk Type One", critical: 0, high: 1, all: 1 }], total: 1 }, "PROJECT_RISK_TYPES");
  assert.deepEqual(project.acceptedReviews, {
    accepted: { overdue: 0, dueSoon: 1, notConfirmed: 0, reviewerMissing: 1 },
    exceptions: { overdue: 0, dueSoon: 0, notConfirmed: 0, reviewerMissing: 1 },
  }, "PROJECT_ACCEPTED_REVIEWS");

  // Unscoped, each review cell is still the register's own count.
  const whole = await readReport("risk-exposure");
  const reviews = whole.acceptedReviews as ServedAcceptedReviews;
  for (const [key, state] of REVIEW_STATE_FILTERS) {
    assert.equal(await registerTotal(`stage=released&state=open&treatmentAction=Accept&decisionReview=${state}`), reviews.accepted[key], `UNSCOPED_ACCEPTED_REVIEW_NOT_ITS_LIST_${key}`);
  }
  assertSameUtcDay();
});

type ServedOwnerRow = { treatmentOwner: { documentId: string; displayName: string }; overdue: number; dueSoon: number; total: number };
let ownerTreatmentsPromise: Promise<void> | null = null;

/*
 * Task 3's tracked treatments, the only ones in this file with a treatment owner: the second analyst owns two overdue and
 * one due soon on released BAU Risks; the executive approver one overdue and two due soon on released Project Risks, and
 * one complete; the risk owner one overdue under assessment, which counts in no row.
 */
function seedOwnerTreatments(): Promise<void> {
  ownerTreatmentsPromise ??= (async () => {
    await seedAdditionsRisks();
    const harness = await harnessPromise;
    const scope = await seedAdditionsScope();
    const treat = (assessment: string, owner: string, resolveBy: string, facts: Record<string, unknown> = {}) => additionsRisk(assessment, {
      residualRating: "Moderate", inherentRating: "High", treatmentAction: "Treat", treatmentResolveDate: resolveBy, treatmentOwner: owner, ...facts,
    });
    const { secondAnalyst, executiveApprover, riskOwner } = harness.users;
    await treat(scope.bau, secondAnalyst, D(-2));
    await treat(scope.bau, secondAnalyst, D(-10));
    await treat(scope.bau, secondAnalyst, D(5));
    await treat(scope.project, executiveApprover, D(-1));
    await treat(scope.project, executiveApprover, D(3));
    await treat(scope.project, executiveApprover, D(13));
    await treat(scope.project, executiveApprover, D(-4), { treatmentProgress: "Complete" });
    await treat(scope.underAssessment, riskOwner, D(-3));
  })();
  return ownerTreatmentsPromise;
}

test("21-16 Task 3: treatment performance's overdue and due soon by treatment owner each equal the register's released dueState list, most overdue first, and a treatment under assessment counts in no row (D-20, D-26; G-16; F-W22)", async () => {
  assertSameUtcDay();
  await seedOwnerTreatments();
  const harness = await harnessPromise;
  const data = await readReport("treatment-performance");
  assertTreatmentPerformanceShape(data, "DUE_BY_OWNER");
  const owners = data.dueByTreatmentOwner as { rows: ServedOwnerRow[]; total: number };
  for (const row of owners.rows) {
    const owner = `stage=released&state=open&treatmentOwner=${row.treatmentOwner.documentId}`;
    assert.equal(await registerTotal(`${owner}&dueState=overdue`), row.overdue, `OWNER_OVERDUE_NOT_ITS_LIST_${row.treatmentOwner.displayName}`);
    assert.equal(await registerTotal(`${owner}&dueState=due-soon`), row.dueSoon, `OWNER_DUE_SOON_NOT_ITS_LIST_${row.treatmentOwner.displayName}`);
    assert.equal(row.total, row.overdue + row.dueSoon, `OWNER_TOTAL_NOT_ITS_PARTS_${row.treatmentOwner.displayName}`);
    assert.ok(row.treatmentOwner.displayName.length > 0, "OWNER_UNNAMED");
  }
  assert.deepEqual(owners.rows.map((row) => [row.treatmentOwner.documentId, row.overdue, row.dueSoon, row.total]), [
    [harness.users.secondAnalyst, 2, 1, 3],
    [harness.users.executiveApprover, 1, 2, 3],
  ], "DUE_BY_OWNER_ROWS");
  assert.equal(owners.total, 2, "DUE_BY_OWNER_TOTAL");
  // The risk owner's overdue treatment is under assessment, so it is in no row, as the released list leaves it out.
  assert.equal(await registerTotal(`stage=released&state=open&treatmentOwner=${harness.users.riskOwner}&dueState=overdue`), 0, "UNDER_ASSESSMENT_OWNER_LISTED");
  assert.equal(owners.rows.some((row) => row.treatmentOwner.documentId === harness.users.riskOwner), false, "UNDER_ASSESSMENT_OWNER_COUNTED");
  assertSameUtcDay();
});

test("21-16 Task 3: the throughput's 90th percentile days to release is cycle times' time-to-release 90th percentile for the same period and scope, null under ten releases (D-04, D-11; F-B17)", async () => {
  assertSameUtcDay();
  await seedAdditionsRisks();
  for (const query of ["period=6", "period=12", `period=6&${additionsScope}`, `period=12&${additionsScope}&assessmentType=Project`]) {
    const throughput = await readReport("assessment-throughput", `?${query}`);
    const timeToRelease = (await readReport("cycle-times", `?${query}`)).timeToRelease as { medianDays: number | null; p90Days: number | null; sampleSize: number; truncated: boolean; submissionFallbackCount: number };
    assert.deepEqual(throughput.p90DaysToRelease, { value: timeToRelease.p90Days, submissionFallbackCount: timeToRelease.submissionFallbackCount }, `P90_NOT_CYCLE_TIMES_${query}`);
    assert.deepEqual(throughput.medianDaysToRelease, { value: timeToRelease.medianDays, sampleSize: timeToRelease.sampleSize, truncated: timeToRelease.truncated }, `MEDIAN_NOT_CYCLE_TIMES_${query}`);
  }
  // The additions division releases two assessments, under the ten a 90th percentile needs.
  const scoped = await readReport("assessment-throughput", `?period=6&${additionsScope}`);
  assert.equal((scoped.p90DaysToRelease as { value: number | null }).value, null, "P90_UNDER_TEN_NOT_NULL");
  assertSameUtcDay();
});
