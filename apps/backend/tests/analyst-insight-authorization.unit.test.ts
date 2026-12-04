import assert from "node:assert/strict";
import test from "node:test";

import csrmAuthorization, { analystInsightRequiredReads } from "../src/policies/csrm-authorization";
import { CSRM_ANALYST_INSIGHT_EXPORT_OPERATIONS, CSRM_ANALYST_INSIGHT_OPERATIONS } from "../src/api/csrm-analyst-insight/operations";
import { CSRM_AI_RUN_OPERATIONS } from "../src/api/csrm-ai-run/operations";
import { AnalystInsightError, assertAnalystInsightScope } from "../src/api/csrm-analyst-insight/services/insight-scope";
import { withScopedGrantReads } from "./helpers/scoped-grant-reads";

// The policy loads grants only for an enabled application (LMS record 9).
process.env.IDAMBOX_APP_CSRM_ENABLED = "true";

/*
 * The policy is exercised directly with a fake Strapi. Shapes follow
 * tests/fixtures/authorization.ts; every identity below exists only here.
 */

const insightOperations = [
  "GET:/api/v1/dashboard/summary",
  "GET:/api/v1/alerts",
  "GET:/api/v1/alerts/summary",
  "GET:/api/v1/reports",
  "GET:/api/v1/reports/{reportKey}",
  // Phase 21 (21-09; D-03 item 2): the records behind a report figure.
  "GET:/api/v1/reports/{reportKey}/records",
] as const;

/* D-14 and the plan-check amendment: an insight discloses these four reads, so it requires all of them. */
const RISK_REGISTER_READ = "GET:/api/v1/risks";
const REVIEW_QUEUE_READ = "GET:/api/v1/assessment_requests";
const QUESTIONNAIRE_REVIEW_READ = "GET:/api/v1/questionnaires";
const ASSESSMENT_REVIEW_READ = "GET:/api/v1/risk_assessments";
const underlyingReads = [RISK_REGISTER_READ, REVIEW_QUEUE_READ, QUESTIONNAIRE_REVIEW_READ, ASSESSMENT_REVIEW_READ];

type Role = { name: string; functions: ReadonlyArray<{ functionApis: ReadonlyArray<{ url: string }> }> };
type Identity = { id: number; documentId: string; accountStatus: "active" | "inactive"; roles: readonly Role[] };

function role(name: string, urls: readonly string[]): Role {
  return { name, functions: [{ functionApis: urls.map((url) => ({ url })) }] };
}

const everyAnalystGrant = [...insightOperations, ...underlyingReads];
const without = (url: string) => everyAnalystGrant.filter((entry) => entry !== url);

const requestorBirthright = role("Requestor", [
  "GET:/api/csrm-assessment-requests",
  "GET:/api/v1/my_requests/status_summary",
  "GET:/api/v1/my_questionnaires",
]);

const identities = {
  humanAnalyst: { id: 701, documentId: "insight-human-analyst", accountStatus: "active", roles: [role("Security Analyst", everyAnalystGrant)] },
  // Deliberately mis-granted: an automation identity holding every insight grant.
  analystAgent: { id: 702, documentId: "insight-analyst-agent", accountStatus: "active", roles: [role("Security Analyst Agent", everyAnalystGrant)] },
  analystWithoutRiskRegister: { id: 703, documentId: "insight-analyst-no-risks", accountStatus: "active", roles: [role("Security Analyst", without(RISK_REGISTER_READ))] },
  analystWithoutReviewQueue: { id: 704, documentId: "insight-analyst-no-requests", accountStatus: "active", roles: [role("Security Analyst", without(REVIEW_QUEUE_READ))] },
  analystWithoutQuestionnaires: { id: 705, documentId: "insight-analyst-no-questionnaires", accountStatus: "active", roles: [role("Security Analyst", without(QUESTIONNAIRE_REVIEW_READ))] },
  analystWithoutAssessments: { id: 706, documentId: "insight-analyst-no-assessments", accountStatus: "active", roles: [role("Security Analyst", without(ASSESSMENT_REVIEW_READ))] },
  analystWithoutInsightGrant: { id: 707, documentId: "insight-analyst-no-insight", accountStatus: "active", roles: [role("Security Analyst", underlyingReads)] },
  // The underlying reads come from an automation role the same identity also holds, not the human role.
  analystReadsOnlyThroughAgent: {
    id: 708,
    documentId: "insight-analyst-reads-through-agent",
    accountStatus: "active",
    roles: [role("Security Analyst", insightOperations), role("Security Analyst Agent", underlyingReads)],
  },
  requestor: { id: 709, documentId: "insight-requestor", accountStatus: "active", roles: [] },
  inactiveAnalyst: { id: 710, documentId: "insight-inactive-analyst", accountStatus: "inactive", roles: [role("Security Analyst", everyAnalystGrant)] },
  // Holds only the release and governance grants, to prove the older human-only messages are unchanged.
  releasingAgent: {
    id: 711,
    documentId: "insight-releasing-agent",
    accountStatus: "active",
    roles: [role("Security Analyst Agent", [
      "POST:/api/v1/risk_assessments/{assessmentId}/release",
      "POST:/api/v1/questionnaires/{questionnaireId}/release",
    ])],
  },
} as const satisfies Record<string, Identity>;

const fakeStrapi = withScopedGrantReads({
  documents(uid: string) {
    if (uid === "api::identity-source.identity-source") {
      return { findMany: async () => [] };
    }
    if (uid === "api::idambox-user.idambox-user") {
      return {
        findOne: async ({ documentId }: { documentId: string }) =>
          Object.values(identities).find((identity) => identity.documentId === documentId) ?? null,
      };
    }
    if (uid === "api::role.role") {
      return { findMany: async () => [requestorBirthright] };
    }
    throw new Error(`Unexpected Strapi document service: ${uid}`);
  },
});

type PolicyStrapi = Parameters<typeof csrmAuthorization>[2]["strapi"];

async function authorize(identity: Identity | null, config: Parameters<typeof csrmAuthorization>[1], params: Record<string, string> = {}) {
  const messages: string[] = [];
  const context = {
    params,
    state: identity ? { idamboxUser: { documentId: identity.documentId } } : {},
    forbidden(message: string) {
      messages.push(message);
      return undefined;
    },
  } as Parameters<typeof csrmAuthorization>[0];
  const allowed = await csrmAuthorization(context, config, { strapi: fakeStrapi as unknown as PolicyStrapi });
  return { allowed, messages, decision: context.state.csrmAuthorization };
}

const FUNCTION_API_DENIED = "CSRM FunctionAPI access is denied.";
const HUMAN_ANALYST_REQUIRED = "CSRM analyst insights require a human Security Analyst.";
const INSIGHT_DENIED = "CSRM analyst insight access is denied.";
/* Phase 21 (21-09): the records behind a report figure, refused to every automation identity whatever it holds. */
const RECORDS_OPERATION = "GET:/api/v1/reports/{reportKey}/records";

test("the six served analyst insight operations are named once", () => {
  assert.deepEqual(CSRM_ANALYST_INSIGHT_OPERATIONS, {
    dashboardSummary: "GET:/api/v1/dashboard/summary",
    listAlerts: "GET:/api/v1/alerts",
    alertSummary: "GET:/api/v1/alerts/summary",
    listReports: "GET:/api/v1/reports",
    getReport: "GET:/api/v1/reports/{reportKey}",
    listReportRecords: "GET:/api/v1/reports/{reportKey}/records",
  });
  assert.ok(Object.isFrozen(CSRM_ANALYST_INSIGHT_OPERATIONS));
});

for (const operation of insightOperations) {
  const config = { operation, requireAnalystInsightScope: true };

  test(`a human Security Analyst holding every underlying read gets the insight scope for ${operation}`, async () => {
    const result = await authorize(identities.humanAnalyst, config);
    assert.equal(result.allowed, true);
    assert.deepEqual(result.messages, []);
    // Only the insight scope is granted: no Risk Register, review or administration scope widens with it. The two
    // Phase 13 facts (T-13-09) say who the resolved caller is, never what it may read.
    assert.deepEqual(result.decision, {
      assessmentRequestActor: "analyst",
      humanAnalyst: true,
      eligibleHumanAnalyst: true,
      canMarkNoteAiInputs: false,
      canUseAttachmentAiInputs: false,
      viewerId: identities.humanAnalyst.id,
      analystInsightScope: "all",
      // Phase 21 (21-09; ruling 13): whether the viewer holds Phase 12's run read, which the dashboard summary reads.
      analystInsightRunRead: false,
    });
  });

  test(`an automation identity is refused ${operation} by the guard even when mis-granted`, async () => {
    const result = await authorize(identities.analystAgent, config);
    assert.equal(result.allowed, false);
    assert.deepEqual(result.messages, [HUMAN_ANALYST_REQUIRED]);
  });

  test(`a human analyst missing any underlying read is refused ${operation}`, async () => {
    for (const identity of [
      identities.analystWithoutRiskRegister,
      identities.analystWithoutReviewQueue,
      identities.analystWithoutQuestionnaires,
      identities.analystWithoutAssessments,
      identities.analystReadsOnlyThroughAgent,
    ]) {
      const result = await authorize(identity, config);
      assert.equal(result.allowed, false, identity.documentId);
      // Phase 21 (21-09; D-25): the records read is also in SERVICE_IDENTITY_REFUSED_OPERATIONS, so a holder of the
      // Security Analyst Agent role is refused it before its reads are counted, in the insights' own words.
      const expected = operation === RECORDS_OPERATION && identity === identities.analystReadsOnlyThroughAgent ? HUMAN_ANALYST_REQUIRED : INSIGHT_DENIED;
      assert.deepEqual(result.messages, [expected], identity.documentId);
      assert.equal(result.decision?.analystInsightScope, undefined, identity.documentId);
    }
  });

  test(`a Requestor, an analyst without the grant, an inactive analyst and no identity are refused ${operation}`, async () => {
    for (const identity of [identities.requestor, identities.analystWithoutInsightGrant, identities.inactiveAnalyst, null]) {
      const result = await authorize(identity, config);
      assert.equal(result.allowed, false, identity?.documentId ?? "no identity");
      assert.deepEqual(result.messages, [FUNCTION_API_DENIED], identity?.documentId ?? "no identity");
    }
  });
}

test("the release and questionnaire governance refusals keep their own messages", async () => {
  const release = await authorize(identities.releasingAgent, { operation: "POST:/api/v1/risk_assessments/{assessmentId}/release" });
  assert.equal(release.allowed, false);
  assert.deepEqual(release.messages, ["CSRM assessment release requires a human Security Analyst."]);

  const governance = await authorize(identities.releasingAgent, { operation: "POST:/api/v1/questionnaires/{questionnaireId}/release" });
  assert.equal(governance.allowed, false);
  assert.deepEqual(governance.messages, ["CSRM questionnaire governance requires a human Security Analyst."]);
});

test("the insight scope assertion accepts only the policy's all-scope decision", () => {
  for (const state of [undefined, {}, { csrmAuthorization: {} }, { csrmAuthorization: { analystInsightScope: "own" } }]) {
    assert.throws(
      () => assertAnalystInsightScope(state),
      (error: unknown) => error instanceof AnalystInsightError
        && error.status === 403
        && error.message === INSIGHT_DENIED,
      JSON.stringify(state),
    );
  }
  assert.doesNotThrow(() => assertAnalystInsightScope({ csrmAuthorization: { analystInsightScope: "all" } }));
  assert.equal(new AnalystInsightError(404, "CSRM analyst report was not found.").status, 404);
});

/*
 * Phase 21 (21-09; D-02, D-25; 21-PLAN-CHECK ruling 13): the insight policy computes its required reads from the
 * operation and the report key. The AI assistance report's read, its records and its export also need Phase 12's run
 * read; a human analyst lacking any required read is refused with the existing message-only denial. The granted state
 * records whether the viewer holds the run read, on every insight operation the dashboard summary included, which is
 * granted without it.
 */
const RUN_READ = CSRM_AI_RUN_OPERATIONS.getRun;
const EXPORT_REPORT = CSRM_ANALYST_INSIGHT_EXPORT_OPERATIONS.exportReport;
const GET_REPORT = CSRM_ANALYST_INSIGHT_OPERATIONS.getReport;
const RECORDS = CSRM_ANALYST_INSIGHT_OPERATIONS.listReportRecords;
const runReadIdentities = {
  withRunRead: { id: 721, documentId: "insight-analyst-run-read", accountStatus: "active", roles: [role("Security Analyst", [...everyAnalystGrant, EXPORT_REPORT, RUN_READ])] },
  withoutRunRead: { id: 722, documentId: "insight-analyst-no-run-read", accountStatus: "active", roles: [role("Security Analyst", [...everyAnalystGrant, EXPORT_REPORT])] },
  // The run read only through another role the same person also holds, never the human Security Analyst role.
  runReadThroughOtherRole: {
    id: 723,
    documentId: "insight-analyst-run-read-through-other-role",
    accountStatus: "active",
    roles: [role("Security Analyst", [...everyAnalystGrant, EXPORT_REPORT]), role("Risk Viewer", [RUN_READ])],
  },
  // A human Security Analyst who also holds the Security Analyst Agent role, with nothing granted through it.
  humanAlsoAgent: {
    id: 724,
    documentId: "insight-analyst-also-agent",
    accountStatus: "active",
    roles: [role("Security Analyst", [...everyAnalystGrant, EXPORT_REPORT, RUN_READ]), role("Security Analyst Agent", [])],
  },
} as const satisfies Record<string, Identity>;
const runReadStrapi = withScopedGrantReads({
  documents(uid: string) {
    if (uid === "api::identity-source.identity-source") return { findMany: async () => [] };
    if (uid === "api::idambox-user.idambox-user") {
      return { findOne: async ({ documentId }: { documentId: string }) => Object.values(runReadIdentities).find((identity) => identity.documentId === documentId) ?? null };
    }
    if (uid === "api::role.role") return { findMany: async () => [requestorBirthright] };
    throw new Error(`Unexpected Strapi document service: ${uid}`);
  },
});

async function authorizeRunRead(identity: Identity, config: Parameters<typeof csrmAuthorization>[1], params: Record<string, string> = {}) {
  const messages: string[] = [];
  const context = {
    params,
    state: { idamboxUser: { documentId: identity.documentId } },
    forbidden(message: string) {
      messages.push(message);
      return undefined;
    },
  } as Parameters<typeof csrmAuthorization>[0];
  const allowed = await csrmAuthorization(context, config, { strapi: runReadStrapi as unknown as PolicyStrapi });
  return { allowed, messages, decision: context.state.csrmAuthorization as Record<string, unknown> | undefined };
}

/** Each report operation's route config, as its router declares it. */
const reportConfigs = [
  [GET_REPORT, { operation: GET_REPORT, requireAnalystInsightScope: true }],
  [RECORDS, { operation: RECORDS, requireAnalystInsightScope: true }],
  [EXPORT_REPORT, { operation: EXPORT_REPORT, requireAnalystInsightScope: true, underlyingRead: GET_REPORT }],
] as const;

test("the required reads are the four underlying reads, and Phase 12's run read for the AI assistance report's read, records and export", () => {
  assert.deepEqual([...analystInsightRequiredReads(GET_REPORT, "cycle-times")], underlyingReads);
  for (const [operation] of reportConfigs) {
    assert.deepEqual([...analystInsightRequiredReads(operation, "ai-assistance")], [...underlyingReads, RUN_READ], operation);
    assert.deepEqual([...analystInsightRequiredReads(operation, "risk-trend")], underlyingReads, `${operation} risk-trend`);
    assert.deepEqual([...analystInsightRequiredReads(operation, undefined)], underlyingReads, `${operation} no key`);
  }
  for (const operation of [CSRM_ANALYST_INSIGHT_OPERATIONS.dashboardSummary, CSRM_ANALYST_INSIGHT_OPERATIONS.listReports, CSRM_ANALYST_INSIGHT_OPERATIONS.listAlerts]) {
    assert.deepEqual([...analystInsightRequiredReads(operation, "ai-assistance")], underlyingReads, operation);
  }
  assert.equal(RUN_READ, "GET:/api/v1/ai_runs/{runId}");
});

test("the AI assistance report's read, records and export refuse a human analyst without the run read, with the insight denial and no reason", async () => {
  for (const [operation, config] of reportConfigs) {
    for (const identity of [runReadIdentities.withoutRunRead, runReadIdentities.runReadThroughOtherRole]) {
      const refused = await authorizeRunRead(identity, config, { reportKey: "ai-assistance" });
      assert.equal(refused.allowed, false, `${operation} ${identity.documentId}`);
      assert.deepEqual(refused.messages, [INSIGHT_DENIED], `${operation} ${identity.documentId}`);
      assert.equal(refused.decision?.analystInsightScope, undefined, `${operation} ${identity.documentId}`);
      // Another report needs no run read.
      const cycleTimes = await authorizeRunRead(identity, config, { reportKey: "cycle-times" });
      assert.equal(cycleTimes.allowed, true, `${operation} cycle-times ${identity.documentId}`);
      assert.equal(cycleTimes.decision?.analystInsightRunRead, false, `${operation} cycle-times run read ${identity.documentId}`);
    }
    const admitted = await authorizeRunRead(runReadIdentities.withRunRead, config, { reportKey: "ai-assistance" });
    assert.equal(admitted.allowed, true, operation);
    assert.deepEqual(admitted.messages, [], operation);
    assert.equal(admitted.decision?.analystInsightScope, "all", operation);
    assert.equal(admitted.decision?.analystInsightRunRead, true, operation);
  }
});

test("every insight operation records whether the viewer holds the run read, the dashboard summary included and granted without it", async () => {
  for (const operation of insightOperations) {
    const config = { operation, requireAnalystInsightScope: true };
    const params: Record<string, string> = operation.includes("{reportKey}") ? { reportKey: "cycle-times" } : {};
    const holding = await authorizeRunRead(runReadIdentities.withRunRead, config, params);
    assert.equal(holding.allowed, true, operation);
    assert.equal(holding.decision?.analystInsightRunRead, true, operation);
    const without = await authorizeRunRead(runReadIdentities.withoutRunRead, config, params);
    assert.equal(without.allowed, true, operation);
    assert.equal(without.decision?.analystInsightRunRead, false, operation);
    // Held only through another role, the run read is not the human analyst's.
    const throughOtherRole = await authorizeRunRead(runReadIdentities.runReadThroughOtherRole, config, params);
    assert.equal(throughOtherRole.allowed, true, operation);
    assert.equal(throughOtherRole.decision?.analystInsightRunRead, false, operation);
  }
  const summary = await authorizeRunRead(runReadIdentities.withoutRunRead, { operation: CSRM_ANALYST_INSIGHT_OPERATIONS.dashboardSummary, requireAnalystInsightScope: true });
  assert.deepEqual(summary.messages, [], "SUMMARY_NEEDS_NO_RUN_READ");
  assert.equal(summary.decision?.analystInsightRunRead, false);
});

test("the run-read refusal is the five existing insight denials' message, with no reason", async () => {
  const denials: string[] = [];
  for (const operation of insightOperations.filter((entry) => entry !== RECORDS)) {
    denials.push(...(await authorize(identities.analystWithoutRiskRegister, { operation, requireAnalystInsightScope: true }, { reportKey: "cycle-times" })).messages);
  }
  const runRead = await authorizeRunRead(runReadIdentities.withoutRunRead, { operation: RECORDS, requireAnalystInsightScope: true }, { reportKey: "ai-assistance" });
  assert.equal(denials.length, 5);
  for (const message of [...denials, ...runRead.messages]) assert.equal(message, INSIGHT_DENIED);
});

test("a caller holding any Security Analyst Agent role is refused the records read even with every grant", async () => {
  const refused = await authorizeRunRead(runReadIdentities.humanAlsoAgent, { operation: RECORDS, requireAnalystInsightScope: true }, { reportKey: "cycle-times" });
  assert.equal(refused.allowed, false);
  assert.deepEqual(refused.messages, [HUMAN_ANALYST_REQUIRED]);
  assert.equal(refused.decision?.analystInsightScope, undefined);
});
