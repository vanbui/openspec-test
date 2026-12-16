import assert from "node:assert/strict";
import { approvedExamOperations, approvedExamMediaOperations, readApprovedFeedbackSchemas, readApprovedPasswordSetupSchemas, readApprovedPhase16Operations, readApprovedPhase17Operations,
  readApprovedPhase19Operations, readApprovedPhase20Operations, readApprovedPhase21Operations, readApprovedTestDetailOperation } from "./helpers/lms-endpoint-runtime";
import { createHash } from "node:crypto";
import { SCIM_ROUTES } from "../src/iam/scim/routes";
import { readFileSync } from "node:fs";
import path from "node:path";
import test, { after } from "node:test";

import { ALERT_LINK_TYPES, ALERT_SOURCE_TYPES } from "../src/api/csrm-analyst-insight/services/alert-repository";
import { HIGH_CRITICAL_RATINGS } from "../src/api/csrm-analyst-insight/services/dashboard-summary";
import { REPORT_DEFINITIONS, REPORT_KEYS } from "../src/api/csrm-analyst-insight/services/report-definitions";
import { RISK_REGISTER_STATES } from "../src/api/csrm-risk/services/risk-register-query";
import { ALERT_KINDS, ALERT_URGENCIES } from "../src/csrm/insights/alert-rules";
import {
  ALERT_PAGE_SIZES,
  DASHBOARD_WIDGET_ROW_LIMIT,
  EXPOSED_SYSTEMS_LIMIT,
  MOST_OVERDUE_TREATMENTS_LIMIT,
  RECENT_ACTIVITY_LIMIT,
  REPORT_TOP_N,
  THROUGHPUT_DEFAULT_PERIOD,
  THROUGHPUT_PERIODS,
  TREND_DEFAULT_PERIOD,
} from "../src/csrm/insights/insight-constants";
import { ACTIVITY_KINDS, ACTIVITY_RECORD_TYPES } from "../src/csrm/insights/recent-activity";
import { TREATMENT_DUE_STATES } from "../src/csrm/insights/treatment-due-state";
import { CHANGE_ROW_PROBLEMS } from "../src/csrm/configuration/change-entry";
import { REQUEST_LIFECYCLE_KEYS } from "../src/api/csrm-assessment-request/services/request-lifecycle";
import { CONFIGURATION_SETTING_KEYS } from "../src/csrm/configuration/configuration-settings";
import { startAuthorizationHttpHarness } from "./helpers/strapi-http-harness";

type JsonObject = Record<string, any>;

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

// Tests compile into `.tmp/tests-dist/tests`; three parents resolve apps/backend.
const appDir = path.resolve(__dirname, "..", "..", "..");
const repositoryDir = path.resolve(appDir, "..", "..");
const catalogueFilename = "idambox-csrm-role-function-api-catalogue.json";

function parseJsonFile(filename: string, diagnostic: string): JsonObject {
  try {
    return JSON.parse(readFileSync(filename, "utf8")) as JsonObject;
  } catch (error) {
    assert.fail(`${diagnostic}: ${(error as Error).message}`);
  }
}

function operation(specification: JsonObject, pathName: string, method: string): JsonObject {
  const value = specification.paths?.[pathName]?.[method];
  assert.ok(value, `UNEXPECTED_MISSING_${method.toUpperCase()}_${pathName}`);
  return value;
}

function parameter(operationValue: JsonObject, name: string): JsonObject | undefined {
  return operationValue.parameters?.find((entry: JsonObject) => entry.name === name);
}

function requestDataProperties(operationValue: JsonObject): JsonObject {
  const value = operationValue.requestBody?.content?.["application/json"]?.schema?.properties?.data?.properties;
  assert.ok(value, "UNEXPECTED_REQUEST_DATA_SCHEMA");
  return value;
}

function responseSchema(operationValue: JsonObject): JsonObject {
  const value = operationValue.responses?.["200"]?.content?.["application/json"]?.schema;
  assert.ok(value, "UNEXPECTED_RESPONSE_SCHEMA");
  return value;
}

function effectiveOperations(catalogue: JsonObject, roleId: string): Set<string> {
  const role = catalogue.roles.find((entry: JsonObject) => entry.id === roleId);
  assert.ok(role, `UNEXPECTED_MISSING_ROLE_${roleId}`);
  const functions = catalogue.functions.filter((entry: JsonObject) => role.functionIds.includes(entry.id));
  const functionIds = new Set(functions.map((entry: JsonObject) => entry.id));
  return new Set(
    catalogue.functionApis
      .filter((entry: JsonObject) => functionIds.has(entry.functionId))
      .map((entry: JsonObject) => entry.url),
  );
}

const phase3ServedRoutes = [
  {
    method: "get",
    path: "/v1/my_questionnaires",
    operationId: "questionnaire-workflow/get-my-questionnaires",
    grants: { "role.requestor": "function.questionnaire.my_questionnaires" },
  },
  {
    method: "get",
    path: "/v1/my_questionnaires/status_summary",
    operationId: "questionnaire-workflow/get-my-questionnaire-status-summary",
    grants: { "role.requestor": "function.questionnaire.my_questionnaires" },
  },
  {
    method: "get",
    path: "/v1/questionnaires",
    operationId: "questionnaire-workflow/get-questionnaires-for-review",
    grants: { "role.security_analyst": "function.questionnaires.questionnaires" },
  },
  {
    method: "get",
    path: "/v1/questionnaires/review_summary",
    operationId: "questionnaire-workflow/get-questionnaire-review-summary",
    grants: { "role.security_analyst": "function.questionnaires.questionnaires" },
  },
  {
    method: "get",
    path: "/v1/questionnaires/{questionnaireId}",
    operationId: "questionnaire-workflow/get-questionnaire",
    grants: {
      "role.requestor": "function.questionnaire.questionnaire_details",
      "role.security_analyst": "function.questionnaires.questionnaire_details",
    },
  },
  {
    method: "get",
    path: "/v1/questionnaires/{questionnaireId}/questions",
    operationId: "questionnaire-workflow/get-questionnaire-questions",
    grants: {
      "role.requestor": "function.questionnaire.questionnaire_details",
      "role.security_analyst": "function.questionnaires.questionnaire_details",
    },
  },
  {
    method: "patch",
    path: "/v1/questionnaires/{questionnaireId}/answers",
    operationId: "questionnaire-workflow/save-questionnaire-answers",
    grants: { "role.requestor": "function.questionnaire.questionnaire_details" },
  },
  {
    method: "post",
    path: "/v1/questionnaires/{questionnaireId}/submit",
    operationId: "questionnaire-workflow/submit-questionnaire",
    grants: { "role.requestor": "function.questionnaire.questionnaire_details" },
  },
  {
    method: "post",
    path: "/v1/questionnaires/{questionnaireId}/revert_to_draft",
    operationId: "questionnaire-workflow/revert-questionnaire-to-draft",
    /*
     * Reversal is its own API-only Function rather than part of the shared
     * questionnaire-details grants. Those are held by the service analyst agent
     * as well, and automation must not be able to return a submitted
     * questionnaire to draft. This mirrors the request reversal grant.
     */
    grants: {
      "role.requestor": "function.questionnaire.revert_to_draft_api",
      "role.security_analyst": "function.questionnaire.revert_to_draft_api",
    },
  },
] as const;

const phase4ServedRoutes = [
  { method: "get", path: "/v1/assessment_requests", operationId: "assessment-workflow/get-assessment-request-queue", grants: { "role.security_analyst": "function.risk_assessment_requests.requests" } },
  { method: "post", path: "/v1/questionnaires/{questionnaireId}/generate_assessment", operationId: "assessment-workflow/generate-assessment-draft", grants: { "role.security_analyst": "function.assessment_draft.generate_api" } },
  { method: "get", path: "/v1/assessment_draft_jobs/{jobId}", operationId: "assessment-workflow/get-assessment-draft-job", grants: { "role.security_analyst": "function.assessment_draft.job_read_api" } },
  { method: "post", path: "/v1/assessment_draft_jobs/{jobId}/retry", operationId: "assessment-workflow/retry-assessment-draft-job", grants: { "role.security_analyst": "function.assessment_draft.retry_api" } },
  { method: "get", path: "/v1/risk_assessments", operationId: "assessment-workflow/get-risk-assessments", grants: { "role.security_analyst": "function.risk_assessments.risk_assessments" } },
  { method: "get", path: "/v1/risk_assessments/status_summary", operationId: "assessment-workflow/get-risk-assessment-status-summary", grants: { "role.security_analyst": "function.risk_assessments.risk_assessments" } },
  { method: "get", path: "/v1/risk_assessments/{assessmentId}", operationId: "assessment-workflow/get-risk-assessment", grants: { "role.requestor": "function.risk_assessments.risk_assessment_details_read_only", "role.security_analyst": "function.risk_assessments.risk_assessment_details" } },
  { method: "patch", path: "/v1/risk_assessments/{assessmentId}", operationId: "assessment-workflow/update-risk-assessment", grants: { "role.security_analyst": "function.risk_assessments.risk_assessment_details" } },
  { method: "get", path: "/v1/risk_assessments/{assessmentId}/risks", operationId: "assessment-workflow/get-assessment-risks", grants: { "role.requestor": "function.risk_assessments.risk_assessment_details_read_only", "role.security_analyst": "function.risk_assessments.risk_assessment_details" } },
  { method: "post", path: "/v1/risk_assessments/{assessmentId}/risks", operationId: "assessment-workflow/create-assessment-risk", grants: { "role.security_analyst": "function.risk_assessments.risk_assessment_details" } },
  { method: "patch", path: "/v1/risks/{riskId}", operationId: "assessment-workflow/update-risk", grants: { "role.security_analyst": "function.risk_register.risk_details" } },
  { method: "get", path: "/v1/risks/{riskId}/control_implementations", operationId: "assessment-workflow/get-risk-control-implementations", grants: { "role.requestor": "function.risk_assessments.risk_assessment_details_read_only", "role.security_analyst": "function.risk_register.risk_details" } },
  { method: "post", path: "/v1/risks/{riskId}/control_implementations", operationId: "assessment-workflow/create-risk-control-implementation", grants: { "role.security_analyst": "function.risk_register.risk_details" } },
  { method: "patch", path: "/v1/control_implementations/{implementationId}", operationId: "assessment-workflow/update-control-implementation", grants: { "role.security_analyst": "function.risk_register.mitigation_control_details" } },
  { method: "delete", path: "/v1/control_implementations/{implementationId}", operationId: "assessment-workflow/delete-control-implementation", grants: { "role.security_analyst": "function.risk_register.mitigation_control_details" } },
  { method: "get", path: "/v1/risk_types", operationId: "assessment-workflow/get-risk-types", grants: { "role.security_analyst": "function.administration.risk_types" } },
  { method: "get", path: "/v1/controls", operationId: "assessment-workflow/get-controls", grants: { "role.security_analyst": "function.administration.controls" } },
  { method: "get", path: "/v1/users", cataloguePath: "/v1/users?search={query}", operationId: "assessment-workflow/search-active-users", grants: { "role.requestor": "function.risk_assessment_requests.new_request", "role.security_analyst": "function.risk_assessments.risk_assessment_details" } },
  { method: "post", path: "/v1/risk_assessments/{assessmentId}/release", operationId: "assessment-workflow/release-risk-assessment", grants: { "role.security_analyst": "function.risk_assessments.risk_assessment_details" } },
  { method: "get", path: "/v1/my_risk_assessments", operationId: "assessment-workflow/get-my-released-risk-assessments", grants: { "role.requestor": "function.risk_assessments.my_risk_assessments" } },
  { method: "get", path: "/v1/my_risk_assessments/rating_summary", operationId: "assessment-workflow/get-my-risk-assessment-rating-summary", grants: { "role.requestor": "function.risk_assessments.my_risk_assessments" } },
] as const;

const questionnaireGenerationRoutes = [
  { method: "post", path: "/v1/assessment_requests/{requestId}/generate_questionnaire", operationId: "questionnaire-generation/generate-questionnaire", functionId: "function.questionnaire_generation.generate_api" },
  { method: "get", path: "/v1/questionnaire_generation_jobs/{jobId}", operationId: "questionnaire-generation/get-questionnaire-generation-job", functionId: "function.questionnaire_generation.job_read_api" },
  { method: "post", path: "/v1/questionnaire_generation_jobs/{jobId}/retry", operationId: "questionnaire-generation/retry-questionnaire-generation-job", functionId: "function.questionnaire_generation.retry_api" },
  { method: "get", path: "/v1/assessment_requests/{requestId}/generation_jobs", operationId: "questionnaire-generation/get-request-generation-jobs", functionId: "function.questionnaire_generation.request_jobs_read_api" },
] as const;

test("questionnaire generation routes have byte-identical catalogue and human-only effective grants", () => {
  const specification = parseJsonFile(path.join(repositoryDir, "docs", "references", "specification.json"), "QUESTIONNAIRE_GENERATION_SPECIFICATION_PARSE");
  const authoritativePath = path.join(repositoryDir, "docs", "references", catalogueFilename);
  const bootstrapPath = path.join(appDir, "src", "bootstrap", catalogueFilename);
  const catalogue = parseJsonFile(authoritativePath, "QUESTIONNAIRE_GENERATION_CATALOGUE_PARSE");
  const generatedSchema = readFileSync(path.join(repositoryDir, "apps", "csrm", "src", "lib", "api", "generated", "schema.d.ts"), "utf8");
  assert.equal(Buffer.compare(readFileSync(authoritativePath), readFileSync(bootstrapPath)), 0, "QUESTIONNAIRE_GENERATION_CATALOGUE_BYTE_DRIFT");

  for (const route of questionnaireGenerationRoutes) {
    const catalogueUrl = `${route.method.toUpperCase()}:/api${route.path}`;
    const functions = catalogue.functions.filter((entry: JsonObject) => entry.id === route.functionId);
    const apis = catalogue.functionApis.filter((entry: JsonObject) => entry.url === catalogueUrl);
    assert.equal(functions.length, 1, `QUESTIONNAIRE_GENERATION_FUNCTION_MISSING_${route.functionId}`);
    assert.deepEqual(functions[0].roleIds, ["role.security_analyst"], `QUESTIONNAIRE_GENERATION_ROLE_SCOPE_${route.functionId}`);
    assert.deepEqual(apis.map((entry: JsonObject) => entry.functionId), [route.functionId], `QUESTIONNAIRE_GENERATION_FUNCTION_API_${catalogueUrl}`);
    assert.ok(effectiveOperations(catalogue, "role.security_analyst").has(catalogueUrl), `QUESTIONNAIRE_GENERATION_ANALYST_GRANT_${catalogueUrl}`);
    assert.ok(!effectiveOperations(catalogue, "role.security_analyst_agent").has(catalogueUrl), `QUESTIONNAIRE_GENERATION_AGENT_GRANT_${catalogueUrl}`);
    const contract = operation(specification, route.path, route.method);
    assert.equal(contract.operationId, route.operationId, `QUESTIONNAIRE_GENERATION_OPERATION_${route.path}`);
    assert.ok(generatedSchema.includes(`\"${route.path}\": {`), `QUESTIONNAIRE_GENERATION_GENERATED_PATH_${route.path}`);
    assert.ok(generatedSchema.includes(`${route.method}: operations[\"${route.operationId}\"];`), `QUESTIONNAIRE_GENERATION_GENERATED_OPERATION_${route.path}`);
  }
});

test("Phase 3 questionnaire routes have exact contract and effective-grant parity", () => {
  const specification = parseJsonFile(
    path.join(repositoryDir, "docs", "references", "specification.json"),
    "UNEXPECTED_SPECIFICATION_PARSE",
  );
  const authoritativePath = path.join(repositoryDir, "docs", "references", catalogueFilename);
  const bootstrapPath = path.join(appDir, "src", "bootstrap", catalogueFilename);
  const authoritativeBytes = readFileSync(authoritativePath);
  const bootstrapBytes = readFileSync(bootstrapPath);
  const catalogue = parseJsonFile(authoritativePath, "UNEXPECTED_CATALOGUE_PARSE");
  const generatedSchema = readFileSync(
    path.join(repositoryDir, "apps", "csrm", "src", "lib", "api", "generated", "schema.d.ts"),
    "utf8",
  );
  assert.equal(Buffer.compare(authoritativeBytes, bootstrapBytes), 0, "UNEXPECTED_CATALOGUE_BYTE_DRIFT");

  const effectiveByRole = new Map(
    ["role.requestor", "role.security_analyst"].map((roleId) => [roleId, effectiveOperations(catalogue, roleId)]),
  );
  for (const route of phase3ServedRoutes) {
    const catalogueUrl = `${route.method.toUpperCase()}:/api${route.path}`;
    const expectedGrants = Object.entries(route.grants);
    const exactApis = catalogue.functionApis.filter((entry: JsonObject) => entry.url === catalogueUrl);
    /*
     * Most questionnaire routes carry one FunctionAPI per role family, but a
     * route may instead be served by a single Function granted to several
     * roles. Compare the distinct Functions serving the route; the per-role
     * loop below still proves each role reaches it.
     */
    assert.deepEqual(
      [...new Set(exactApis.map((entry: JsonObject) => entry.functionId))].sort(),
      [...new Set(expectedGrants.map(([, functionId]) => functionId))].sort(),
      `UNEXPECTED_PHASE3_GRANTS_${catalogueUrl}`,
    );
    for (const [roleId, functionId] of expectedGrants) {
      assert.ok(effectiveByRole.get(roleId)?.has(catalogueUrl), `UNEXPECTED_MISSING_EFFECTIVE_GRANT_${roleId}_${catalogueUrl}`);
      const fn = catalogue.functions.find((entry: JsonObject) => entry.id === functionId);
      assert.ok(fn?.roleIds.includes(roleId), `UNEXPECTED_FUNCTION_ROLE_LINK_${functionId}_${roleId}`);
      assert.ok(
        exactApis.some((entry: JsonObject) => fn.functionApiIds.includes(entry.id)),
        `UNEXPECTED_FUNCTION_API_LINK_${functionId}_${catalogueUrl}`,
      );
    }
    const openApiOperation = specification.paths?.[route.path]?.[route.method];
    assert.ok(openApiOperation, `UNEXPECTED_MISSING_${route.method.toUpperCase()}_${route.path}`);
    assert.equal(openApiOperation.operationId, route.operationId, `UNEXPECTED_OPERATION_ID_${route.path}`);
    for (const status of ["400", "403"]) {
      assert.equal(
        openApiOperation.responses?.[status]?.$ref,
        status === "400"
          ? "#/components/responses/QuestionnaireBadRequest"
          : "#/components/responses/QuestionnaireForbidden",
        `UNEXPECTED_SAFE_ERROR_${status}_${route.path}`,
      );
    }
    if (route.path.includes("{questionnaireId}")) {
      assert.equal(
        openApiOperation.parameters?.[0]?.$ref,
        "#/components/parameters/QuestionnaireId",
        `UNEXPECTED_QUESTIONNAIRE_ID_PARAMETER_${route.path}`,
      );
      assert.equal(openApiOperation.responses?.["404"]?.$ref, "#/components/responses/QuestionnaireNotFound");
    }
    if (route.method === "patch" || route.method === "post") {
      assert.equal(openApiOperation.responses?.["409"]?.$ref, "#/components/responses/QuestionnaireConflict");
    }
    assert.ok(generatedSchema.includes(`"${route.path}": {`), `UNEXPECTED_GENERATED_PATH_${route.path}`);
    assert.ok(
      generatedSchema.includes(`${route.method}: operations["${route.operationId}"];`),
      `UNEXPECTED_GENERATED_OPERATION_${route.method}_${route.path}`,
    );
  }

  const answerDraft = specification.components?.schemas?.QuestionnaireAnswerDraftRequest;
  assert.deepEqual(Object.keys(answerDraft?.properties ?? {}), ["answers"], "UNEXPECTED_DRAFT_REQUEST_FIELDS");
  assert.equal(answerDraft?.additionalProperties, false, "UNEXPECTED_DRAFT_REQUEST_OPEN_SHAPE");
  const answerInput = specification.components?.schemas?.QuestionnaireAnswerInput;
  assert.deepEqual(Object.keys(answerInput?.properties ?? {}), ["questionKey", "value"], "UNEXPECTED_ANSWER_INPUT_FIELDS");
  assert.equal(answerInput?.additionalProperties, false, "UNEXPECTED_ANSWER_INPUT_OPEN_SHAPE");
  assert.equal(
    specification.paths["/v1/questionnaires/{questionnaireId}/answers"].patch.requestBody.content["application/json"]
      .schema.$ref,
    "#/components/schemas/QuestionnaireAnswerDraftRequest",
  );
  for (const schemaName of [
    "QuestionnaireListResponse",
    "QuestionnaireHeaderResponse",
    "QuestionnaireQuestionsResponse",
    "QuestionnaireAnswerDraftRequest",
    "QuestionnaireMutationResponse",
    "QuestionnaireSubmitResponse",
    "QuestionnaireRevertResponse",
  ]) {
    assert.ok(specification.components?.schemas?.[schemaName], `UNEXPECTED_MISSING_SCHEMA_${schemaName}`);
    assert.ok(generatedSchema.includes(`${schemaName}: {`), `UNEXPECTED_GENERATED_SCHEMA_${schemaName}`);
  }

  const revertOperation = operation(specification, "/v1/questionnaires/{questionnaireId}/revert_to_draft", "post");
  assert.equal(
    revertOperation.requestBody?.content?.["application/json"]?.schema?.$ref,
    "#/components/schemas/RevertReasonRequest",
    "UNEXPECTED_QUESTIONNAIRE_REVERT_REASON_SCHEMA",
  );
  assert.deepEqual(
    specification.components?.schemas?.RevertReasonRequest,
    { type: "object", properties: { reason: { type: "string", minLength: 1, maxLength: 500 } }, required: ["reason"], additionalProperties: false },
    "UNEXPECTED_SHARED_REVERT_REASON_CONTRACT",
  );

  for (const analystInventoryUrl of [
    "GET:/api/v1/questionnaires",
    "GET:/api/v1/questionnaires/review_summary",
  ]) {
    assert.ok(
      !effectiveByRole.get("role.requestor")?.has(analystInventoryUrl),
      `UNEXPECTED_REQUESTOR_ANALYST_INVENTORY_GRANT_${analystInventoryUrl}`,
    );
  }

  const phase4Routes = [
    "PATCH:/api/v1/questionnaires/{questionnaireId}/review_comments",
    "POST:/api/v1/questionnaires/{questionnaireId}/complete_review",
  ];
  const servedUrls = new Set(phase3ServedRoutes.map((route) => `${route.method.toUpperCase()}:/api${route.path}`));
  for (const route of phase4Routes) {
    assert.ok(!servedUrls.has(route), `UNEXPECTED_PHASE4_SERVED_ROUTE_${route}`);
    const [, apiPath] = route.split(":/api");
    assert.ok(!specification.paths?.[apiPath], `UNEXPECTED_PHASE4_OPENAPI_PATH_${apiPath}`);
    assert.ok(!generatedSchema.includes(`"${apiPath}": {`), `UNEXPECTED_PHASE4_GENERATED_PATH_${apiPath}`);
  }
});

test("Phase 4 assessment routes have closed DTOs and exact contract/catalogue parity", () => {
  const specification = parseJsonFile(
    path.join(repositoryDir, "docs", "references", "specification.json"),
    "UNEXPECTED_SPECIFICATION_PARSE",
  );
  const authoritativePath = path.join(repositoryDir, "docs", "references", catalogueFilename);
  const bootstrapPath = path.join(appDir, "src", "bootstrap", catalogueFilename);
  const authoritativeBytes = readFileSync(authoritativePath);
  const bootstrapBytes = readFileSync(bootstrapPath);
  const catalogue = parseJsonFile(authoritativePath, "UNEXPECTED_CATALOGUE_PARSE");
  const generatedSchema = readFileSync(
    path.join(repositoryDir, "apps", "csrm", "src", "lib", "api", "generated", "schema.d.ts"),
    "utf8",
  );
  assert.equal(Buffer.compare(authoritativeBytes, bootstrapBytes), 0, "UNEXPECTED_CATALOGUE_BYTE_DRIFT");

  const effectiveByRole = new Map(
    ["role.requestor", "role.security_analyst"].map((roleId) => [roleId, effectiveOperations(catalogue, roleId)]),
  );
  for (const route of phase4ServedRoutes) {
    const cataloguePath = "cataloguePath" in route ? route.cataloguePath : route.path;
    const catalogueUrl = `${route.method.toUpperCase()}:/api${cataloguePath}`;
    const expectedGrants = Object.entries(route.grants);
    const exactApis = catalogue.functionApis.filter((entry: JsonObject) => entry.url === catalogueUrl);
    assert.deepEqual(
      exactApis.map((entry: JsonObject) => entry.functionId).sort(),
      expectedGrants.map(([, functionId]) => functionId).sort(),
      `UNEXPECTED_PHASE4_GRANTS_${catalogueUrl}`,
    );
    for (const [roleId, functionId] of expectedGrants) {
      assert.ok(effectiveByRole.get(roleId)?.has(catalogueUrl), `UNEXPECTED_MISSING_EFFECTIVE_GRANT_${roleId}_${catalogueUrl}`);
      const fn = catalogue.functions.find((entry: JsonObject) => entry.id === functionId);
      assert.ok(fn?.roleIds.includes(roleId), `UNEXPECTED_FUNCTION_ROLE_LINK_${functionId}_${roleId}`);
      assert.ok(
        exactApis.some((entry: JsonObject) => fn.functionApiIds.includes(entry.id)),
        `UNEXPECTED_FUNCTION_API_LINK_${functionId}_${catalogueUrl}`,
      );
    }
    const openApiOperation = specification.paths?.[route.path]?.[route.method];
    assert.ok(openApiOperation, `UNEXPECTED_MISSING_${route.method.toUpperCase()}_${route.path}`);
    assert.equal(openApiOperation.operationId, route.operationId, `UNEXPECTED_OPERATION_ID_${route.path}`);
    // The Phase 18 code review amendment R1 (BS-03; record 1): the risk create's and update's 403 also name the human-only
    // rating override refusal, so each is an inline response with the shared response's schema; every other route keeps it.
    const ratingOverrideForbidden = ["assessment-workflow/create-assessment-risk", "assessment-workflow/update-risk"].includes(route.operationId);
    for (const status of ratingOverrideForbidden ? ["400"] : ["400", "403"]) {
      assert.equal(
        openApiOperation.responses?.[status]?.$ref,
        status === "400" ? "#/components/responses/AssessmentBadRequest" : "#/components/responses/AssessmentForbidden",
        `UNEXPECTED_SAFE_ERROR_${status}_${route.path}`,
      );
    }
    if (ratingOverrideForbidden) {
      assert.deepEqual(openApiOperation.responses?.["403"], {
        description: "The signed-in identity is not authorised for this operation, or (Phase 18 code review R1) a caller without the human Security Analyst Role sets or changes a rating override or its reason: CSRM rating overrides require a human Security Analyst.",
        content: { "application/json": { schema: { $ref: "#/components/schemas/AssessmentWorkflowErrorResponse" } } },
      }, `UNEXPECTED_RATING_OVERRIDE_FORBIDDEN_${route.path}`);
    }
    if (route.path.includes("{")) {
      assert.equal(openApiOperation.responses?.["404"]?.$ref, "#/components/responses/AssessmentNotFound");
    }
    if (["assessment-workflow/create-assessment-risk", "assessment-workflow/update-risk"].includes(route.operationId)) {
      // Phase 17.1 (D-16; 17.1-06): the risk create and update publish the executive approver refusal beside the
      // workflow conflict, because the shared AssessmentConflict response's details are closed.
      // Phase 18 (18-06 Task 1; D-14): the update alone also publishes the stale-base refusal; the create takes no bases.
      const phase18Conflicts = route.operationId === "assessment-workflow/update-risk" ? [{ $ref: "#/components/schemas/RiskChangesConflictErrorResponse" }] : [];
      assert.deepEqual(openApiOperation.responses?.["409"]?.content?.["application/json"]?.schema, { oneOf: [
        { $ref: "#/components/schemas/AssessmentWorkflowErrorResponse" }, { $ref: "#/components/schemas/ExecutiveApproverRefusalErrorResponse" },
        ...phase18Conflicts,
      ] }, `UNEXPECTED_RISK_MUTATION_CONFLICT_${route.path}`);
    } else if (route.operationId === "assessment-workflow/release-risk-assessment") {
      // Phase 17.1 (D-41, D-42; 17.1-10): release and close publishes RELEASE_NOT_READY's outstanding requirements and
      // waiting risks beside the workflow conflict, and its body names the round and the newest decision.
      assert.deepEqual(openApiOperation.responses?.["409"]?.content?.["application/json"]?.schema, { oneOf: [
        { $ref: "#/components/schemas/AssessmentWorkflowErrorResponse" }, { $ref: "#/components/schemas/ReleaseNotReadyErrorResponse" },
      ] }, `UNEXPECTED_RELEASE_AND_CLOSE_CONFLICT_${route.path}`);
      assert.equal(openApiOperation.requestBody?.content?.["application/json"]?.schema?.$ref, "#/components/schemas/ReleaseAndCloseRequest", "UNEXPECTED_RELEASE_AND_CLOSE_BODY");
      // Code review BW-01 (17.1-PLAN-CHECK ruling 40; record 3's amendment of 2026-11-15): the token is the round's newest
      // decision row or null when the round holds none, as AcceptanceRoundSummary serves it, and the key stays required.
      const releaseBody = specification.components?.schemas?.ReleaseAndCloseRequest;
      assert.deepEqual(releaseBody?.properties?.lastDecisionId, specification.components?.schemas?.AcceptanceRoundSummary?.properties?.lastDecisionId, "RELEASE_AND_CLOSE_TOKEN_IS_NOT_THE_SERVED_TOKEN");
      assert.deepEqual(releaseBody?.properties?.lastDecisionId, { type: ["string", "null"], minLength: 1, maxLength: 255 }, "RELEASE_AND_CLOSE_TOKEN_NOT_NULLABLE");
      assert.deepEqual(releaseBody?.required, ["roundNumber", "lastDecisionId"], "RELEASE_AND_CLOSE_TOKEN_NOT_REQUIRED");
    } else if (route.operationId === "assessment-workflow/generate-assessment-draft" || route.operationId === "assessment-workflow/retry-assessment-draft-job") {
      // Phase 22 (22-14 Task 4; ruling 17): generate assessment's and retry's 409s are inline, the workflow conflict whose
      // description names every reason the operation serves.
      const conflict = openApiOperation.responses?.["409"];
      assert.equal(conflict?.$ref, undefined, `DRAFT_CONFLICT_STILL_SHARED_${route.path}`);
      assert.deepEqual(conflict?.content, { "application/json": { schema: { $ref: "#/components/schemas/AssessmentWorkflowErrorResponse" } } }, `UNEXPECTED_DRAFT_CONFLICT_${route.path}`);
      const reasons = route.operationId === "assessment-workflow/generate-assessment-draft"
        ? ["QUESTIONNAIRE_NOT_SUBMITTED", "REQUEST_NOT_ELIGIBLE", "ASSESSMENT_STARTED", "AI_POLICY_NOT_CONFIGURED", "AI_CLASSIFICATION_ABOVE_CEILING", "AI_PROPOSALS_OPEN"]
        : ["ASSESSMENT_DRAFT_IN_PROGRESS", "ASSESSMENT_STARTED", "AI_POLICY_NOT_CONFIGURED", "AI_CLASSIFICATION_ABOVE_CEILING"];
      for (const reason of reasons) assert.match(String(conflict?.description), new RegExp(`\\b${reason}\\b`), `DRAFT_CONFLICT_REASON_UNNAMED_${reason}_${route.path}`);
    } else if (["patch", "delete"].includes(route.method) || route.method === "post") {
      assert.equal(openApiOperation.responses?.["409"]?.$ref, "#/components/responses/AssessmentConflict");
    }
    if (route.operationId === "assessment-workflow/generate-assessment-draft" || route.operationId === "assessment-workflow/retry-assessment-draft-job") {
      assert.ok(openApiOperation.responses?.["202"], `UNEXPECTED_ASYNC_ACCEPTED_${route.path}`);
    }
    if (route.operationId === "assessment-workflow/get-assessment-draft-job") {
      assert.ok(openApiOperation.responses?.["200"], `UNEXPECTED_JOB_POLL_RESPONSE_${route.path}`);
    }
    assert.ok(generatedSchema.includes(`"${route.path}": {`), `UNEXPECTED_GENERATED_PATH_${route.path}`);
    assert.ok(
      generatedSchema.includes(`${route.method}: operations["${route.operationId}"];`),
      `UNEXPECTED_GENERATED_OPERATION_${route.method}_${route.path}`,
    );
  }

  // Phase 17.1 (D-15; 17.1-06): the risk's executive approver beside its owner.
  const riskFields = [
    "issueStatement", "riskStatement", "riskCategory", "riskSubCategory", "riskCause", "potentialImpact",
    "riskType", "riskOwner", "executiveApprover", "informationSystemImpacted", "informationAssetImpacted", "dataClassification",
    "inherentLikelihood", "highestInherentConsequence", "inherentRating", "inherentRatingRationale",
    "residualLikelihood", "highestResidualConsequence", "residualRating", "residualRatingRationale",
    "controlEffectiveness", "riskVelocity", "identifiedDate", "targetDate", "closureDate", "isExempted",
    "exemptionReviewDate", "escalationDetails", "comments", "riskCommunicationDate", "treatmentAction",
    "treatmentPlan", "treatmentOwner", "treatmentResolveDate", "treatmentStatus",
    // Phase 18 (18-06 Task 1; D-22, D-14): the two override reasons, and the update's optional bases (the create refuses them).
    "inherentRatingOverrideReason", "residualRatingOverrideReason", "bases",
  ];
  const controlImplementationFields = [
    "control", "controlOwner", "controlStatus", "effectivenessRating", "evidence", "implementationDueDate",
    "implementedDate", "reviewDate",
  ];
  const riskMutation = specification.components?.schemas?.RiskMutationRequest;
  const controlMutation = specification.components?.schemas?.ControlImplementationMutationRequest;
  assert.deepEqual(Object.keys(riskMutation?.properties ?? {}), riskFields, "UNEXPECTED_RISK_MUTATION_FIELDS");
  assert.equal(riskMutation?.additionalProperties, false, "UNEXPECTED_RISK_MUTATION_OPEN_SHAPE");
  assert.deepEqual(Object.keys(controlMutation?.properties ?? {}), controlImplementationFields, "UNEXPECTED_CONTROL_MUTATION_FIELDS");
  assert.equal(controlMutation?.additionalProperties, false, "UNEXPECTED_CONTROL_MUTATION_OPEN_SHAPE");
  for (const blockedField of [
    "id", "documentId", "riskNumber", "assessment", "risk", "assessmentStatus", "approvedBy", "approvalDate",
    "generatedBy", "reviewedBy", "createdAt", "updatedAt", "publishedAt",
  ]) {
    assert.ok(!(blockedField in (riskMutation?.properties ?? {})), `UNEXPECTED_RISK_SERVER_FIELD_${blockedField}`);
    assert.ok(!(blockedField in (controlMutation?.properties ?? {})), `UNEXPECTED_CONTROL_SERVER_FIELD_${blockedField}`);
  }

  assert.deepEqual(specification.components?.schemas?.AssessmentRating?.enum, ["Low", "Moderate", "High", "Critical"]);
  assert.deepEqual(
    Object.keys(specification.components?.schemas?.ActiveUserSummary?.properties ?? {}),
    ["documentId", "displayName"],
    "UNEXPECTED_ACTIVE_USER_PROJECTION",
  );
  assert.equal(specification.components?.schemas?.ActiveUserSummary?.additionalProperties, false);
  const jobUnion = specification.components?.schemas?.AssessmentDraftJob?.oneOf ?? [];
  assert.deepEqual(
    jobUnion.map((entry: JsonObject) => entry.$ref),
    [
      "#/components/schemas/AssessmentDraftJobQueued", "#/components/schemas/AssessmentDraftJobRunning",
      "#/components/schemas/AssessmentDraftJobCompleted", "#/components/schemas/AssessmentDraftJobFailed",
    ],
  );
  assert.deepEqual(
    ["Queued", "Running", "Completed", "Failed"].map(
      (suffix) => specification.components.schemas[`AssessmentDraftJob${suffix}`].properties.status.const,
    ),
    ["queued", "running", "completed", "failed"],
  );

  for (const ambiguousPath of [
    "/v1/risk_assessments/{assessmentId}/submit_for_approval",
    "/v1/risk_assessments/{assessmentId}/approve",
    "/v1/risk_assessments/{assessmentId}/regenerate_draft",
  ]) {
    assert.ok(!specification.paths?.[ambiguousPath], `UNEXPECTED_AMBIGUOUS_OPENAPI_PATH_${ambiguousPath}`);
    assert.ok(!generatedSchema.includes(`"${ambiguousPath}": {`), `UNEXPECTED_AMBIGUOUS_GENERATED_PATH_${ambiguousPath}`);
  }
  const servedUrls = new Set(phase4ServedRoutes.map((route) => `${route.method.toUpperCase()}:/api${route.path}`));
  for (const unsafeUrl of [
    "GET:/api/csrm-assessments", "POST:/api/csrm-assessments", "GET:/api/csrm-assessments/{id}",
    "PUT:/api/csrm-assessments/{id}", "DELETE:/api/csrm-assessments/{id}", "GET:/api/csrm-risks",
    "POST:/api/csrm-risks", "GET:/api/csrm-risks/{id}", "PUT:/api/csrm-risks/{id}",
    "DELETE:/api/csrm-risks/{id}", "GET:/api/csrm-control-implementations",
    "POST:/api/csrm-control-implementations", "GET:/api/csrm-control-implementations/{id}",
    "PUT:/api/csrm-control-implementations/{id}", "DELETE:/api/csrm-control-implementations/{id}",
  ]) {
    assert.ok(!servedUrls.has(unsafeUrl), `UNEXPECTED_GENERIC_SERVED_ROUTE_${unsafeUrl}`);
    assert.ok(!catalogue.functionApis.some((entry: JsonObject) => entry.url === unsafeUrl), `UNEXPECTED_GENERIC_CATALOGUE_GRANT_${unsafeUrl}`);
  }

  const developmentPermissionSource = readFileSync(
    path.join(appDir, "src", "bootstrap", "reconcile-development-public-permissions.ts"),
    "utf8",
  );
  const developmentArray = developmentPermissionSource.match(/HISTORICAL_DEVELOPMENT_CONTENT_API_ACTIONS = \[([\s\S]*?)\] as const/)?.[1] ?? "";
  const developmentActions = [...developmentArray.matchAll(/"([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(developmentActions, [
    "api::csrm-assessment-request.csrm-assessment-request.find",
    "api::csrm-assessment-request.csrm-assessment-request.findOne",
    "api::csrm-assessment-request.csrm-assessment-request.create",
    "api::csrm-assessment-request.csrm-assessment-request.update",
    "api::csrm-information-system.csrm-information-system.find",
    "api::csrm-information-asset.csrm-information-asset.find",
    "api::csrm-questionnaire.csrm-questionnaire.listMine",
    "api::csrm-questionnaire.csrm-questionnaire.statusSummary",
    "api::csrm-questionnaire.csrm-questionnaire.listAll",
    "api::csrm-questionnaire.csrm-questionnaire.reviewSummary",
    "api::csrm-questionnaire.csrm-questionnaire.findWorkflowOne",
    "api::csrm-questionnaire.csrm-questionnaire.listQuestions",
    "api::csrm-questionnaire.csrm-questionnaire.saveAnswers",
    "api::csrm-questionnaire.csrm-questionnaire.submitQuestionnaire",
    "api::csrm-questionnaire.csrm-questionnaire.generateAssessment",
    "api::csrm-assessment.csrm-assessment.statusSummary",
    "api::csrm-assessment.csrm-assessment.listAssessments",
    "api::csrm-assessment.csrm-assessment.updateAssessment",
    "api::csrm-assessment.csrm-assessment.getAssessment",
    "api::csrm-assessment.csrm-assessment.releaseAssessment",
    "api::csrm-assessment.csrm-assessment.listMyReleasedAssessments",
    "api::csrm-assessment.csrm-assessment.myRatingSummary",
    "api::csrm-assessment.csrm-assessment.listAssessmentRisks",
    "api::csrm-assessment.csrm-assessment.listRiskControlImplementations",
    "api::csrm-assessment.csrm-assessment.getDraftJob",
    "api::csrm-assessment.csrm-assessment.retryDraftJob",
    "api::csrm-risk.csrm-risk.createAssessmentRisk",
    "api::csrm-risk.csrm-risk.updateRisk",
    "api::csrm-risk.csrm-risk.listRiskTypes",
    "api::csrm-risk.csrm-risk.listControls",
    "api::csrm-risk.csrm-risk.searchActiveUsers",
    "api::csrm-control-implementation.csrm-control-implementation.createRiskControlImplementation",
    "api::csrm-control-implementation.csrm-control-implementation.updateControlImplementation",
    "api::csrm-control-implementation.csrm-control-implementation.deleteControlImplementation",
  ], "UNEXPECTED_DEVELOPMENT_PERMISSION_SURFACE");
  assert.ok(developmentActions.every((action) => action.startsWith("api::csrm-")), "UNEXPECTED_IAM_DEVELOPMENT_PERMISSION");
  assert.deepEqual(developmentActions.filter((action) => /api::csrm-(assessment|risk|control-implementation)\./.test(action)), [
    "api::csrm-assessment.csrm-assessment.statusSummary",
    "api::csrm-assessment.csrm-assessment.listAssessments",
    "api::csrm-assessment.csrm-assessment.updateAssessment",
    "api::csrm-assessment.csrm-assessment.getAssessment",
    "api::csrm-assessment.csrm-assessment.releaseAssessment",
    "api::csrm-assessment.csrm-assessment.listMyReleasedAssessments",
    "api::csrm-assessment.csrm-assessment.myRatingSummary",
    "api::csrm-assessment.csrm-assessment.listAssessmentRisks",
    "api::csrm-assessment.csrm-assessment.listRiskControlImplementations",
    "api::csrm-assessment.csrm-assessment.getDraftJob",
    "api::csrm-assessment.csrm-assessment.retryDraftJob",
    "api::csrm-risk.csrm-risk.createAssessmentRisk",
    "api::csrm-risk.csrm-risk.updateRisk",
    "api::csrm-risk.csrm-risk.listRiskTypes",
    "api::csrm-risk.csrm-risk.listControls",
    "api::csrm-risk.csrm-risk.searchActiveUsers",
    "api::csrm-control-implementation.csrm-control-implementation.createRiskControlImplementation",
    "api::csrm-control-implementation.csrm-control-implementation.updateControlImplementation",
    "api::csrm-control-implementation.csrm-control-implementation.deleteControlImplementation",
  ], "UNEXPECTED_PHASE4_DEVELOPMENT_PERMISSION");
});

test("Phase 5 Risk Register list has a closed generated contract and exact catalogue parity", () => {
  const specification = parseJsonFile(
    path.join(repositoryDir, "docs", "references", "specification.json"),
    "UNEXPECTED_SPECIFICATION_PARSE",
  );
  const authoritativePath = path.join(repositoryDir, "docs", "references", catalogueFilename);
  const bootstrapPath = path.join(appDir, "src", "bootstrap", catalogueFilename);
  const authoritativeBytes = readFileSync(authoritativePath);
  const bootstrapBytes = readFileSync(bootstrapPath);
  const catalogue = parseJsonFile(authoritativePath, "UNEXPECTED_CATALOGUE_PARSE");
  const generatedSchema = readFileSync(
    path.join(repositoryDir, "apps", "csrm", "src", "lib", "api", "generated", "schema.d.ts"),
    "utf8",
  );

  assert.equal(Buffer.compare(authoritativeBytes, bootstrapBytes), 0, "UNEXPECTED_CATALOGUE_BYTE_DRIFT");
  const catalogueUrl = "GET:/api/v1/risks";
  const exactApis = catalogue.functionApis.filter((entry: JsonObject) => entry.url === catalogueUrl);
  assert.deepEqual(exactApis.map((entry: JsonObject) => entry.id), ["function.risk_register.risk_register.api.01"]);
  assert.deepEqual(exactApis.map((entry: JsonObject) => entry.functionId), ["function.risk_register.risk_register"]);
  assert.ok(effectiveOperations(catalogue, "role.security_analyst").has(catalogueUrl));
  assert.ok(!effectiveOperations(catalogue, "role.requestor").has(catalogueUrl));

  const register = operation(specification, "/v1/risks", "get");
  assert.equal(register.operationId, "risk-register/get-risks");
  // Phase 7 (D-36) adds the closed `state` filter after mitigationStatus, so the
  // target-date pair still sits directly before sort (the regex below). Phase 11
  // (D-44) adds the closed `stage` and `treatmentAction` filters after asset,
  // keeping both of those, and 11-15 (D-35) the closed `dueState`,
  // `mitigationEffectiveness` and `impactedSystem` filters after treatmentAction. Phase 20 (20-10; D-22 to D-24) appends
  // seven closed filters after pageSize, keeping state, the target-date pair and sort in place. Phase 21 (21-12; ruling 12)
  // appends the four position filters and exception after decisionReview.
  assert.deepEqual(
    register.parameters.map((entry: JsonObject) => entry.name),
    [
      "q", "treatmentStatus", "inherentRating", "residualRating", "riskOwner", "treatmentOwner",
      "assessment", "system", "asset", "stage", "treatmentAction", "dueState", "mitigationEffectiveness", "impactedSystem", "mitigationStatus", "state",
      "targetDateFrom", "targetDateTo", "sort", "page", "pageSize",
      "assessmentType", "division", "businessUnit", "control", "riskType", "progress", "decisionReview",
      "inherentLikelihood", "inherentConsequence", "residualLikelihood", "residualConsequence", "exception",
    ],
  );
  for (const name of ["targetDateFrom", "targetDateTo"]) {
    assert.deepEqual(parameter(register, name), {
      name,
      in: "query",
      required: false,
      schema: { type: "string", format: "date" },
    });
  }
  assert.deepEqual(parameter(register, "sort")?.schema?.enum, [
    "riskNumber:asc", "riskNumber:desc", "riskStatement:asc", "riskStatement:desc",
    "inherentRating:asc", "inherentRating:desc", "residualRating:asc", "residualRating:desc",
    "treatmentStatus:asc", "treatmentStatus:desc", "treatmentOwner:asc", "treatmentOwner:desc",
    "targetDate:asc", "targetDate:desc", "assessment:asc", "assessment:desc",
    // Phase 20 (20-10; D-22, D-23): the request's type, the governing resolve date and the decision review date.
    "assessmentType:asc", "assessmentType:desc", "resolveDate:asc", "resolveDate:desc", "reviewBy:asc", "reviewBy:desc",
  ]);
  assert.equal(parameter(register, "sort")?.schema?.default, "targetDate:asc");
  assert.deepEqual(parameter(register, "pageSize")?.schema?.enum, [10, 25, 50]);
  assert.equal(parameter(register, "pageSize")?.schema?.default, 25);
  assert.equal(parameter(register, "page")?.schema?.default, 1);
  assert.equal(register.responses?.["400"]?.$ref, "#/components/responses/RiskRegisterBadRequest");
  assert.equal(register.responses?.["403"]?.$ref, "#/components/responses/RiskRegisterForbidden");
  assert.equal(
    register.responses?.["200"]?.content?.["application/json"]?.schema?.$ref,
    "#/components/schemas/RiskRegisterResponse",
  );

  for (const schemaName of [
    "RiskRegisterResponse", "RiskRegisterItem", "RiskRegisterAssessment", "RiskRegisterUser",
    "RiskRegisterMeta", "RiskRegisterPagination", "RiskRegisterSelectedLabels", "RiskRegisterSelectedLabel",
  ]) {
    assert.equal(specification.components?.schemas?.[schemaName]?.additionalProperties, false, `UNEXPECTED_OPEN_${schemaName}`);
  }
  assert.ok("targetDate" in specification.components.schemas.RiskRegisterItem.properties);
  assert.ok(!("targetDateFrom" in specification.components.schemas.RiskRegisterItem.properties));
  assert.ok(!("targetDateTo" in specification.components.schemas.RiskRegisterItem.properties));
  assert.ok(generatedSchema.includes('"/v1/risks": {'));
  assert.ok(generatedSchema.includes('get: operations["risk-register/get-risks"];'));
  assert.ok(generatedSchema.includes("RiskRegisterResponse: {"));
  assert.match(generatedSchema, /targetDateFrom\?: string;\s+targetDateTo\?: string;\s+sort\?:/);

  const developmentPermissionSource = readFileSync(
    path.join(appDir, "src", "bootstrap", "reconcile-development-public-permissions.ts"),
    "utf8",
  );
  assert.ok(!developmentPermissionSource.includes("api::csrm-risk.csrm-risk.listRiskRegister"));
});

test("Phase 5 Risk detail has a closed generated contract and exact catalogue parity", () => {
  const specification = parseJsonFile(
    path.join(repositoryDir, "docs", "references", "specification.json"),
    "UNEXPECTED_SPECIFICATION_PARSE",
  );
  const authoritativePath = path.join(repositoryDir, "docs", "references", catalogueFilename);
  const bootstrapPath = path.join(appDir, "src", "bootstrap", catalogueFilename);
  const catalogue = parseJsonFile(authoritativePath, "UNEXPECTED_CATALOGUE_PARSE");
  const generatedSchema = readFileSync(
    path.join(repositoryDir, "apps", "csrm", "src", "lib", "api", "generated", "schema.d.ts"),
    "utf8",
  );

  assert.equal(Buffer.compare(readFileSync(authoritativePath), readFileSync(bootstrapPath)), 0, "UNEXPECTED_CATALOGUE_BYTE_DRIFT");
  const catalogueUrl = "GET:/api/v1/risks/{riskId}";
  const exactApis = catalogue.functionApis.filter((entry: JsonObject) => entry.url === catalogueUrl);
  assert.deepEqual(exactApis.map((entry: JsonObject) => entry.id), ["function.risk_register.risk_details.api.01"]);
  assert.deepEqual(exactApis.map((entry: JsonObject) => entry.functionId), ["function.risk_register.risk_details"]);
  assert.ok(effectiveOperations(catalogue, "role.security_analyst").has(catalogueUrl));
  assert.ok(!effectiveOperations(catalogue, "role.requestor").has(catalogueUrl));

  const detail = operation(specification, "/v1/risks/{riskId}", "get");
  assert.equal(detail.operationId, "risk-register/get-risk");
  assert.deepEqual(detail.parameters, [{ "$ref": "#/components/parameters/RiskId" }]);
  assert.equal(detail.responses?.["200"]?.content?.["application/json"]?.schema?.$ref, "#/components/schemas/RiskDetailResponse");
  assert.equal(detail.responses?.["403"]?.$ref, "#/components/responses/RiskRegisterForbidden");
  assert.equal(detail.responses?.["404"]?.$ref, "#/components/responses/RiskDetailNotAvailable");
  assert.equal(detail.responses?.["409"]?.$ref, "#/components/responses/RiskDetailConflict");

  for (const schemaName of [
    "RiskDetailResponse", "RiskDetail", "RiskDetailRiskType", "RiskDetailNamedRelation",
    "RiskDetailUser", "RiskDetailAssessment", "RiskDetailControl", "RiskDetailControlImplementation",
    "RiskDetailErrorResponse",
  ]) {
    assert.equal(specification.components?.schemas?.[schemaName]?.additionalProperties, false, `UNEXPECTED_OPEN_${schemaName}`);
  }
  assert.deepEqual(specification.components.schemas.RiskDetail.properties.parentLock.enum, ["mutable", "released"]);
  assert.equal(specification.components.schemas.RiskDetail.properties.controlImplementations.maxItems, 1_000);
  assert.ok(!("data" in specification.components.schemas.RiskDetailErrorResponse.properties));
  assert.ok(generatedSchema.includes('get: operations["risk-register/get-risk"];'));
  assert.ok(generatedSchema.includes("RiskDetailResponse: {"));
});

test("PHASE2 RED contract and reference-data grants", async () => {
  const specification = parseJsonFile(
    path.join(repositoryDir, "docs", "references", "specification.json"),
    "UNEXPECTED_SPECIFICATION_PARSE",
  );
  const authoritativePath = path.join(repositoryDir, "docs", "references", catalogueFilename);
  const bootstrapPath = path.join(appDir, "src", "bootstrap", catalogueFilename);
  const authoritativeBytes = readFileSync(authoritativePath);
  const bootstrapBytes = readFileSync(bootstrapPath);
  const catalogue = parseJsonFile(authoritativePath, "UNEXPECTED_CATALOGUE_PARSE");
  parseJsonFile(bootstrapPath, "UNEXPECTED_BOOTSTRAP_CATALOGUE_PARSE");
  assert.equal(Buffer.compare(authoritativeBytes, bootstrapBytes), 0, "UNEXPECTED_CATALOGUE_BYTE_DRIFT");

  const collectionGet = operation(specification, "/csrm-assessment-requests", "get");
  const detailGet = operation(specification, "/csrm-assessment-requests/{id}", "get");
  const create = operation(specification, "/csrm-assessment-requests", "post");
  const update = operation(specification, "/csrm-assessment-requests/{id}", "put");
  const missingFacts: string[] = [];

  for (const name of ["_q", "filters", "sort", "pagination[page]", "pagination[pageSize]"]) {
    if (!parameter(collectionGet, name)) missingFacts.push(`query:${name}`);
  }
  const collectionResponse = responseSchema(collectionGet);
  const pagination = collectionResponse.properties?.meta?.properties?.pagination;
  if (!pagination) missingFacts.push("response:meta.pagination");

  const populateItems = parameter(detailGet, "populate")?.schema?.anyOf
    ?.find((entry: JsonObject) => entry.type === "array")?.items?.enum;
  assert.ok(Array.isArray(populateItems), "UNEXPECTED_DETAIL_POPULATE_SCHEMA");
  for (const relation of ["informationSystems", "informationAssets", "questionnaire", "assessment"]) {
    if (!populateItems.includes(relation)) missingFacts.push(`populate:${relation}`);
  }

  const serverOwnedCreateFields = [
    "requestor",
    "requestNumber",
    "requestStatus",
    "submittedDate",
    "questionnaire",
    "assessment",
  ];
  const createProperties = requestDataProperties(create);
  for (const field of serverOwnedCreateFields) {
    if (field in createProperties) missingFacts.push(`create-server-owned:${field}`);
  }
  const createRequired = create.requestBody.content["application/json"].schema.properties.data.required ?? [];
  for (const field of serverOwnedCreateFields) {
    if (createRequired.includes(field)) missingFacts.push(`create-required-server-owned:${field}`);
  }
  const updateProperties = requestDataProperties(update);
  for (const field of ["requestor", "requestNumber", "submittedDate", "questionnaire", "assessment"]) {
    if (field in updateProperties) missingFacts.push(`update-server-owned:${field}`);
  }
  if (JSON.stringify(updateProperties.requestStatus?.enum) !== JSON.stringify(["submitted"])) {
    missingFacts.push("update:submitted-intent");
  }

  const deleteFunction = catalogue.functions.find(
    (entry: JsonObject) => entry.id === "function.risk_assessment_requests.delete_api",
  );
  assert.ok(deleteFunction, "UNEXPECTED_MISSING_DELETE_FUNCTION");
  assert.deepEqual(
    [...deleteFunction.roleIds].sort(),
    ["role.security_analyst"],
    "UNEXPECTED_DELETE_ROLE_SCOPE",
  );
  assert.deepEqual(
    deleteFunction.functionApiIds,
    ["function.risk_assessment_requests.delete_api.api.01"],
    "UNEXPECTED_DELETE_GRANT_SCOPE",
  );

  const referenceFunctionId = "function.risk_assessment_requests.reference_data_api";
  const referenceFunction = catalogue.functions.find((entry: JsonObject) => entry.id === referenceFunctionId);
  // Phase 12 D-33 (R-08-42): the service agent no longer holds the reference-data grant.
  const expectedRoles = ["role.requestor", "role.security_analyst"];
  const expectedApis = [
    ["function.risk_assessment_requests.reference_data_api.api.01", "GET:/api/csrm-information-systems"],
    ["function.risk_assessment_requests.reference_data_api.api.02", "GET:/api/csrm-information-assets"],
  ] as const;
  if (!referenceFunction) {
    missingFacts.push("catalogue:reference-data-function");
  } else {
    if (referenceFunction.name !== "Assessment Request Reference Data API") missingFacts.push("catalogue:reference-data-name");
    if ("menuPath" in referenceFunction) missingFacts.push("catalogue:reference-data-menuPath");
    if (JSON.stringify([...referenceFunction.roleIds].sort()) !== JSON.stringify(expectedRoles)) missingFacts.push("catalogue:reference-data-roles");
    if (JSON.stringify(referenceFunction.functionApiIds) !== JSON.stringify(expectedApis.map(([id]) => id))) missingFacts.push("catalogue:reference-data-api-links");
  }
  for (const roleId of expectedRoles) {
    const role = catalogue.roles.find((entry: JsonObject) => entry.id === roleId);
    assert.ok(role, `UNEXPECTED_MISSING_ROLE_${roleId}`);
    if (!role.functionIds.includes(referenceFunctionId)) missingFacts.push(`catalogue:reciprocal-role:${roleId}`);
  }
  for (const [id, url] of expectedApis) {
    const exactMatches = catalogue.functionApis.filter((entry: JsonObject) => entry.url === url);
    if (exactMatches.length !== 1 || exactMatches[0]?.id !== id || exactMatches[0]?.functionId !== referenceFunctionId) {
      missingFacts.push(`catalogue:canonical-operation:${url}`);
    }
  }
  for (const roleId of expectedRoles) {
    const operations = effectiveOperations(catalogue, roleId);
    for (const [, url] of expectedApis) {
      if (!operations.has(url)) missingFacts.push(`catalogue:effective:${roleId}:${url}`);
    }
  }

  const harness = await harnessPromise;
  const mountedRequest = (url: string, identity: string, init: RequestInit = {}) =>
    harness.request({ path: url, identity, init });
  // The grants above stay catalogued for traceability, but D-44 unmounts the
  // generic reference-data reads: the served /v1/information_* selectors are
  // the only read surface, so every request to the generic bases, anonymous or
  // identified, meets no route at all. The IAM base meets no route either
  // (D-36); docs/references/served-operations.json records both as unserved.
  for (const url of ["/api/csrm-information-systems", "/api/csrm-information-assets"]) {
    const anonymous = await harness.request({ path: url, omitApiToken: true });
    assert.equal(anonymous.status, 404, `UNEXPECTED_ANONYMOUS_REFERENCE_READ_${url}`);
  }
  for (const identity of [harness.identities.owner, harness.identities.analyst]) {
    for (const url of ["/api/csrm-information-systems", "/api/csrm-information-assets"]) {
      const response = await mountedRequest(url, identity);
      assert.equal(response.status, 404, `UNEXPECTED_REFERENCE_READ_${identity}_${url}`);
    }
    const iam = await harness.request({ path: "/api/idambox-users", identity, omitApiToken: true });
    assert.equal(iam.status, 404, `UNEXPECTED_IAM_STATUS_${identity}`);
    // koa answers a mutation on any unmounted /api path with 405 and
    // `Allow: HEAD, GET`, exactly as it does for a path that never existed.
    for (const method of ["POST", "PUT", "DELETE"]) {
      for (const url of ["/api/csrm-information-systems", "/api/csrm-information-assets"]) {
        const response = await mountedRequest(url, identity, { method });
        assert.ok(
          response.status === 404 || response.status === 405,
          `UNEXPECTED_INVENTORY_${method}_${identity}_${url}_${response.status}`,
        );
      }
    }
  }

  if (missingFacts.length > 0) {
    assert.fail(`PHASE2_RED_CONTRACT_REFERENCE_GRANTS_ABSENT: ${missingFacts.join(", ")}`);
  }
});

test("request revert contract, catalogue, generated types, and mounted route stay aligned", () => {
  const specification = parseJsonFile(path.join(repositoryDir, "docs", "references", "specification.json"), "UNEXPECTED_REVERT_SPEC_PARSE");
  const authoritativePath = path.join(repositoryDir, "docs", "references", catalogueFilename);
  const bootstrapPath = path.join(appDir, "src", "bootstrap", catalogueFilename);
  const catalogue = parseJsonFile(authoritativePath, "UNEXPECTED_REVERT_CATALOGUE_PARSE");
  const generatedSchema = readFileSync(path.join(repositoryDir, "apps", "csrm", "src", "lib", "api", "generated", "schema.d.ts"), "utf8");
  const route = "POST:/api/v1/assessment_requests/{requestId}/revert_to_draft";

  assert.equal(Buffer.compare(readFileSync(authoritativePath), readFileSync(bootstrapPath)), 0, "UNEXPECTED_REVERT_CATALOGUE_BYTE_DRIFT");
  const functionId = "function.risk_assessment_requests.revert_to_draft_api";
  const grant = catalogue.functionApis.filter((entry: JsonObject) => entry.url === route);
  assert.deepEqual(grant.map((entry: JsonObject) => entry.id), [`${functionId}.api.01`]);
  assert.deepEqual(grant.map((entry: JsonObject) => entry.functionId), [functionId]);
  assert.ok(effectiveOperations(catalogue, "role.requestor").has(route), "UNEXPECTED_REQUESTOR_REVERT_GRANT");
  assert.ok(effectiveOperations(catalogue, "role.security_analyst").has(route), "UNEXPECTED_HUMAN_ANALYST_REVERT_GRANT");
  assert.ok(!effectiveOperations(catalogue, "role.security_analyst_agent").has(route), "UNEXPECTED_AGENT_REVERT_GRANT");

  const operationValue = operation(specification, "/v1/assessment_requests/{requestId}/revert_to_draft", "post");
  assert.equal(operationValue.operationId, "assessment-workflow/revert-assessment-request-to-draft");
  assert.deepEqual(operationValue.parameters, [{ "$ref": "#/components/parameters/AssessmentRequestId" }]);
  assert.equal(operationValue.requestBody.content["application/json"].schema.$ref, "#/components/schemas/RevertReasonRequest");
  assert.deepEqual(specification.components.schemas.RevertReasonRequest, {
    type: "object",
    properties: { reason: { type: "string", minLength: 1, maxLength: 500 } },
    required: ["reason"],
    additionalProperties: false,
  });
  for (const status of ["400", "403", "404", "409"]) assert.ok(operationValue.responses[status], `UNEXPECTED_REVERT_${status}_RESPONSE`);
  assert.equal(operationValue.responses["200"].content["application/json"].schema.$ref, "#/components/schemas/AssessmentRequestRevertResponse");
  assert.ok(generatedSchema.includes('"/v1/assessment_requests/{requestId}/revert_to_draft": {'), "UNEXPECTED_REVERT_GENERATED_PATH");
  assert.ok(generatedSchema.includes('post: operations["assessment-workflow/revert-assessment-request-to-draft"];'), "UNEXPECTED_REVERT_GENERATED_OPERATION");
});

const phase68GovernanceRoutes = [
  {
    method: "post",
    path: "/v1/questionnaires/{questionnaireId}/release",
    operationId: "questionnaire-workflow/release-questionnaire",
    functionId: "function.questionnaire_governance.release_api",
    requestBody: null,
  },
  {
    method: "post",
    path: "/v1/questionnaires/{questionnaireId}/return_to_review",
    operationId: "questionnaire-workflow/return-questionnaire-to-review",
    functionId: "function.questionnaire_governance.return_to_review_api",
    requestBody: "#/components/schemas/RevertReasonRequest",
  },
  {
    method: "post",
    path: "/v1/questionnaires/{questionnaireId}/questions",
    operationId: "questionnaire-workflow/add-questionnaire-question",
    functionId: "function.questionnaire_governance.add_question_api",
    requestBody: "#/components/schemas/QuestionnaireQuestionMutationRequest",
  },
  {
    method: "patch",
    path: "/v1/questionnaires/{questionnaireId}/questions/{questionId}",
    operationId: "questionnaire-workflow/edit-questionnaire-question",
    functionId: "function.questionnaire_governance.edit_question_api",
    requestBody: "#/components/schemas/QuestionnaireQuestionMutationRequest",
  },
  {
    method: "delete",
    path: "/v1/questionnaires/{questionnaireId}/questions/{questionId}",
    operationId: "questionnaire-workflow/delete-questionnaire-question",
    functionId: "function.questionnaire_governance.delete_question_api",
    requestBody: null,
  },
] as const;

/*
 * The whole Phase 06.8 governance surface is published once, before any later
 * plan mounts a handler. Each operation is granted to the human Security
 * Analyst and to nobody else: automation cannot release a questionnaire or
 * rewrite its questions, and the Requestor reaches none of these operations.
 */
test("Phase 06.8 questionnaire governance surface is published and human-analyst only", () => {
  const specification = parseJsonFile(path.join(repositoryDir, "docs", "references", "specification.json"), "PHASE68_SPECIFICATION_PARSE");
  const authoritativePath = path.join(repositoryDir, "docs", "references", catalogueFilename);
  const bootstrapPath = path.join(appDir, "src", "bootstrap", catalogueFilename);
  const catalogue = parseJsonFile(authoritativePath, "PHASE68_CATALOGUE_PARSE");
  const generatedSchema = readFileSync(path.join(repositoryDir, "apps", "csrm", "src", "lib", "api", "generated", "schema.d.ts"), "utf8");
  assert.equal(Buffer.compare(readFileSync(authoritativePath), readFileSync(bootstrapPath)), 0, "PHASE68_CATALOGUE_BYTE_DRIFT");

  const analystOperations = effectiveOperations(catalogue, "role.security_analyst");
  const agentOperations = effectiveOperations(catalogue, "role.security_analyst_agent");
  const requestorOperations = effectiveOperations(catalogue, "role.requestor");

  for (const route of phase68GovernanceRoutes) {
    const catalogueUrl = `${route.method.toUpperCase()}:/api${route.path}`;
    const functions = catalogue.functions.filter((entry: JsonObject) => entry.id === route.functionId);
    assert.equal(functions.length, 1, `PHASE68_FUNCTION_MISSING_${route.functionId}`);
    assert.deepEqual(functions[0].roleIds, ["role.security_analyst"], `PHASE68_ROLE_SCOPE_${route.functionId}`);
    assert.equal("menuPath" in functions[0], false, `PHASE68_UNEXPECTED_MENU_PATH_${route.functionId}`);
    const apis = catalogue.functionApis.filter((entry: JsonObject) => entry.url === catalogueUrl);
    assert.equal(apis.length, 1, `PHASE68_FUNCTION_API_COUNT_${catalogueUrl}`);
    assert.equal(apis[0].functionId, route.functionId, `PHASE68_FUNCTION_API_LINK_${catalogueUrl}`);
    assert.deepEqual(functions[0].functionApiIds, [apis[0].id], `PHASE68_FUNCTION_API_BACKLINK_${catalogueUrl}`);
    assert.ok(analystOperations.has(catalogueUrl), `PHASE68_ANALYST_GRANT_${catalogueUrl}`);
    assert.ok(!agentOperations.has(catalogueUrl), `PHASE68_AGENT_GRANT_${catalogueUrl}`);
    assert.ok(!requestorOperations.has(catalogueUrl), `PHASE68_REQUESTOR_GRANT_${catalogueUrl}`);

    const contract = operation(specification, route.path, route.method);
    assert.equal(contract.operationId, route.operationId, `PHASE68_OPERATION_${route.method}_${route.path}`);
    assert.equal(
      contract.parameters?.[0]?.$ref,
      "#/components/parameters/QuestionnaireId",
      `PHASE68_QUESTIONNAIRE_ID_PARAMETER_${route.path}`,
    );
    if (route.path.includes("{questionId}")) {
      assert.equal(
        contract.parameters?.[1]?.$ref,
        "#/components/parameters/QuestionId",
        `PHASE68_QUESTION_ID_PARAMETER_${route.path}`,
      );
    }
    for (const [status, reference] of [
      ["400", "#/components/responses/QuestionnaireBadRequest"],
      ["403", "#/components/responses/QuestionnaireForbidden"],
      ["404", "#/components/responses/QuestionnaireNotFound"],
      ["409", "#/components/responses/QuestionnaireConflict"],
    ] as const) {
      assert.equal(contract.responses?.[status]?.$ref, reference, `PHASE68_SAFE_ERROR_${status}_${route.method}_${route.path}`);
    }
    const success = contract.responses?.["200"]?.content?.["application/json"]?.schema?.$ref;
    assert.equal(
      success,
      route.operationId === "questionnaire-workflow/release-questionnaire"
        ? "#/components/schemas/QuestionnaireReleaseResponse"
        : "#/components/schemas/QuestionnaireGovernanceResponse",
      `PHASE68_SUCCESS_SCHEMA_${route.method}_${route.path}`,
    );
    const body = contract.requestBody?.content?.["application/json"]?.schema;
    if (route.requestBody === null) {
      assert.equal(contract.requestBody, undefined, `PHASE68_UNEXPECTED_REQUEST_BODY_${route.method}_${route.path}`);
    } else {
      const references = body?.$ref
        ? [body.$ref]
        : (body?.allOf ?? []).map((entry: JsonObject) => entry.$ref).filter(Boolean);
      assert.ok(references.includes(route.requestBody), `PHASE68_REQUEST_BODY_${route.method}_${route.path}`);
    }
    assert.ok(generatedSchema.includes(`"${route.path}": {`), `PHASE68_GENERATED_PATH_${route.path}`);
    assert.ok(
      generatedSchema.includes(`${route.method}: operations["${route.operationId}"];`),
      `PHASE68_GENERATED_OPERATION_${route.method}_${route.path}`,
    );
  }

  // Every new request and response component is a closed shape: an unexpected
  // key is a rejection rather than a silently accepted extra field.
  for (const schemaName of [
    "QuestionnaireQuestionMutationRequest",
    "QuestionnaireGovernanceEvent",
    "QuestionnaireClearedAnswer",
    "QuestionnaireRevision",
    "QuestionnaireGovernanceResponse",
    "QuestionnaireRelease",
    "QuestionnaireReleaseActor",
    "QuestionnaireReleaseResponse",
    "AssessmentRequestLifecycle",
    "AssessmentRequestLifecycleStep",
    "AssessmentRequestLifecycleNextAction",
  ]) {
    const schema = specification.components?.schemas?.[schemaName];
    assert.ok(schema, `PHASE68_MISSING_SCHEMA_${schemaName}`);
    assert.equal(schema.additionalProperties, false, `PHASE68_OPEN_SHAPE_${schemaName}`);
    assert.ok(generatedSchema.includes(`${schemaName}: {`), `PHASE68_GENERATED_SCHEMA_${schemaName}`);
  }
  /*
   * These two were originally an allOf of QuestionnaireSummary plus a second
   * additionalProperties:false branch. Under JSON Schema, allOf requires an
   * instance to satisfy every branch INDEPENDENTLY: each closed branch only
   * recognises its own declared properties, so a real response carrying
   * fields from both branches (e.g. `title` from the summary branch alongside
   * `clearedAnswers` from the second) was rejected by whichever branch didn't
   * declare it — the composition was unsatisfiable by any real payload
   * (06.8-REVIEW.md CR-02). Both are now flattened into one closed object
   * schema that declares every field the server actually returns.
   */
  for (const schemaName of ["QuestionnaireGovernanceResult", "QuestionnaireReleaseResult"]) {
    const schema = specification.components?.schemas?.[schemaName];
    assert.ok(schema, `PHASE68_MISSING_RESULT_${schemaName}`);
    assert.equal(schema.allOf, undefined, `PHASE68_RESULT_STILL_UNSATISFIABLE_ALLOF_${schemaName}`);
    assert.equal(schema.type, "object", `PHASE68_RESULT_NOT_OBJECT_${schemaName}`);
    assert.equal(schema.additionalProperties, false, `PHASE68_OPEN_RESULT_${schemaName}`);
  }

  assert.deepEqual(
    specification.components.schemas.QuestionnaireGovernanceEvent.properties.kind.enum,
    // Phase 10 D-10 adds `regenerated` (the 06.8 record's Phase 10 amendment, part two); Phase 15 D-26 adds
    // `ai-proposal` and `question-restored` (the 06.8 record's Phase 15 amendment).
    ["released", "returned-to-review", "question-added", "question-edited", "question-deleted", "answer-cleared", "regenerated", "ai-proposal", "question-restored"],
    "PHASE68_GOVERNANCE_EVENT_KINDS",
  );
  assert.deepEqual(
    specification.components.schemas.AssessmentRequestLifecycleStep.properties.state.enum,
    // Phase 17 D-07 (X-41) adds `skipped`: the response step a request never used ("Not used").
    ["completed", "current", "future", "skipped"],
    "PHASE68_LIFECYCLE_STEP_STATES",
  );

  // The request-detail read declares the derived lifecycle projection.
  const requestDetail = operation(specification, "/csrm-assessment-requests/{id}", "get");
  const detailProperties = requestDetail.responses["200"].content["application/json"].schema.properties.data.properties;
  assert.equal(detailProperties.lifecycle?.$ref, "#/components/schemas/AssessmentRequestLifecycle", "PHASE68_REQUEST_LIFECYCLE_PROPERTY");

  // The analyst queue declares exactly the four documented lifecycle queues,
  // Phase 13's open (13-12; D-13), and, since Phase 11 (D-30), All requests,
  // their status union.
  const queue = operation(specification, "/v1/assessment_requests", "get");
  assert.deepEqual(
    parameter(queue, "filters[queue]")?.schema?.enum,
    ["requires-attention", "awaiting-requestor", "generation-in-progress", "open", "released", "all"],
    "PHASE68_QUEUE_FILTER_VALUES",
  );
  // D-30: one search term matches the request number or the title.
  assert.deepEqual(
    parameter(queue, "filters[q]")?.schema,
    { type: "string", minLength: 1, maxLength: 200 },
    "PHASE11_QUEUE_SEARCH_PARAMETER",
  );
  // Phase 13 (13-12; D-13, D-24): who holds the request and new notes are closed values; the caller is never one.
  assert.deepEqual(parameter(queue, "filters[assignee]")?.schema?.enum, ["me", "unassigned"], "PHASE13_QUEUE_ASSIGNEE_VALUES");
  assert.deepEqual(parameter(queue, "filters[notes]")?.schema?.enum, ["unread"], "PHASE13_QUEUE_NOTES_VALUES");

  // The controls tally belongs to the available assessment relation only: an
  // unavailable relation must carry no fact about the record it hides.
  const available = specification.components.schemas.RequestAssessmentRelationAvailable;
  assert.ok(available.properties.controlImplementationCount, "PHASE68_MISSING_CONTROL_IMPLEMENTATION_COUNT");
  assert.deepEqual(
    available.properties.controlImplementationCount,
    { type: "integer", minimum: 0 },
    "PHASE68_CONTROL_IMPLEMENTATION_COUNT_SHAPE",
  );
  assert.equal(available.required.includes("controlImplementationCount"), false, "PHASE68_CONTROL_IMPLEMENTATION_COUNT_REQUIRED");
  assert.deepEqual(
    Object.keys(specification.components.schemas.RelationUnavailable.properties),
    ["availability"],
    "PHASE68_UNAVAILABLE_RELATION_DISCLOSURE",
  );
  assert.deepEqual(
    Object.keys(specification.components.schemas.RelationAbsent.properties),
    ["availability"],
    "PHASE68_ABSENT_RELATION_DISCLOSURE",
  );
});

/*
 * GAP-1 (06.9-04): the two Analyst list filters offer the complete datamodel
 * vocabularies, so the published parameters must accept exactly those values.
 * The request queue filter intersects with the selected queue, and the
 * description has to say so, because a client reading the enum alone would
 * expect every value to return records in every queue.
 */
test("Phase 06.9 list status filters publish the complete datamodel vocabularies", () => {
  const specification = parseJsonFile(
    path.join(repositoryDir, "docs", "references", "specification.json"),
    "UNEXPECTED_SPECIFICATION_PARSE",
  );
  const generatedSchema = readFileSync(
    path.join(repositoryDir, "apps", "csrm", "src", "lib", "api", "generated", "schema.d.ts"),
    "utf8",
  );
  const contentType = (name: string) => parseJsonFile(
    path.join(appDir, "src", "api", name, "content-types", name, "schema.json"),
    `UNEXPECTED_CONTENT_TYPE_PARSE_${name}`,
  );
  const requestStatuses: string[] = contentType("csrm-assessment-request").attributes.requestStatus.enum;
  const assessmentStatuses: string[] = contentType("csrm-assessment").attributes.assessmentStatus.enum;
  const union = (values: readonly string[]) => values.map((value) => `"${value}"`).join(" | ");

  const requestStatus = parameter(operation(specification, "/v1/assessment_requests", "get"), "filters[requestStatus]");
  assert.deepEqual(requestStatus?.schema?.enum, requestStatuses, "PHASE69_REQUEST_STATUS_FILTER_VOCABULARY");
  assert.match(String(requestStatus?.description ?? ""), /intersect/i, "PHASE69_REQUEST_STATUS_FILTER_SEMANTICS");
  assert.ok(
    generatedSchema.includes(`"filters[requestStatus]"?: ${union(requestStatuses)};`),
    "PHASE69_GENERATED_REQUEST_STATUS_FILTER",
  );

  // 19-10: each assessment list's export takes its list's own status filter, so four operations publish it.
  const assessmentStatusPaths = ["/v1/risk_assessments", "/v1/my_risk_assessments", "/v1/risk_assessments/export", "/v1/my_risk_assessments/export"];
  for (const pathName of assessmentStatusPaths) {
    const status = parameter(operation(specification, pathName, "get"), "status");
    assert.deepEqual(status?.schema?.enum, assessmentStatuses, `PHASE69_ASSESSMENT_STATUS_FILTER_VOCABULARY_${pathName}`);
    assert.equal(typeof status?.description, "string", `PHASE69_ASSESSMENT_STATUS_FILTER_SEMANTICS_${pathName}`);
  }
  assert.equal(
    generatedSchema.split(`status?: ${union(assessmentStatuses)};`).length - 1,
    assessmentStatusPaths.length,
    "PHASE69_GENERATED_ASSESSMENT_STATUS_FILTERS",
  );

  // The queue response carries every status a review queue reads. The Released
  // queue returns approved and closed requests, and no queue ever returns a draft,
  // so a closed client parser built from a narrower enum would turn every
  // populated Released queue into an error.
  assert.deepEqual(
    specification.components?.schemas?.AssessmentRequestQueueItem?.properties?.requestStatus?.enum,
    requestStatuses.filter((status) => status !== "draft"),
    "PHASE69_QUEUE_ITEM_STATUS_VOCABULARY",
  );
});

/* D-07: one API-only, human-analyst-only Function per served analyst insight operation. */
const phase7InsightFunctions = [
  { functionId: "function.dashboard.summary_api", url: "GET:/api/v1/dashboard/summary" },
  { functionId: "function.alerts.list_api", url: "GET:/api/v1/alerts" },
  { functionId: "function.alerts.summary_api", url: "GET:/api/v1/alerts/summary" },
  { functionId: "function.reports.list_api", url: "GET:/api/v1/reports" },
  { functionId: "function.reports.run_api", url: "GET:/api/v1/reports/{reportKey}" },
] as const;

/*
 * D-06: catalogued, unserved, and kept under their menu Functions. Phase 19 (19-09) serves the report export, which moved
 * to function.reports.export_api (the Phase 19 export table below proves the move).
 */
const phase7UnservedOperations = [
  { method: "GET", path: "/v1/dashboard/reports", functionId: "function.dashboard.dashboard" },
  { method: "GET", path: "/v1/dashboard/alerts", functionId: "function.dashboard.dashboard" },
  { method: "GET", path: "/v1/alerts/{alertId}", functionId: "function.reports.alerts" },
  { method: "PATCH", path: "/v1/alerts/{alertId}/acknowledge", functionId: "function.reports.alerts" },
] as const;

test("Phase 7 analyst insight grants are API-only and human-analyst only", () => {
  const specification = parseJsonFile(path.join(repositoryDir, "docs", "references", "specification.json"), "PHASE7_SPECIFICATION_PARSE");
  const authoritativePath = path.join(repositoryDir, "docs", "references", catalogueFilename);
  const bootstrapPath = path.join(appDir, "src", "bootstrap", catalogueFilename);
  const catalogue = parseJsonFile(authoritativePath, "PHASE7_CATALOGUE_PARSE");
  assert.equal(Buffer.compare(readFileSync(authoritativePath), readFileSync(bootstrapPath)), 0, "PHASE7_CATALOGUE_BYTE_DRIFT");

  const analystOperations = effectiveOperations(catalogue, "role.security_analyst");
  const agentOperations = effectiveOperations(catalogue, "role.security_analyst_agent");
  const requestorOperations = effectiveOperations(catalogue, "role.requestor");
  const menuFunctionNames = new Set(
    catalogue.functions.filter((entry: JsonObject) => "menuPath" in entry).map((entry: JsonObject) => entry.name),
  );

  for (const insight of phase7InsightFunctions) {
    const functions = catalogue.functions.filter((entry: JsonObject) => entry.id === insight.functionId);
    assert.equal(functions.length, 1, `PHASE7_FUNCTION_MISSING_${insight.functionId}`);
    assert.deepEqual(functions[0].roleIds, ["role.security_analyst"], `PHASE7_ROLE_SCOPE_${insight.functionId}`);
    assert.equal("menuPath" in functions[0], false, `PHASE7_UNEXPECTED_MENU_PATH_${insight.functionId}`);
    // D-33: the seed reconciles an API-only Function by name, so it must never share a menu Function's name.
    assert.equal(menuFunctionNames.has(functions[0].name), false, `PHASE7_NAME_COLLIDES_WITH_MENU_${insight.functionId}`);
    assert.equal(
      catalogue.functions.filter((entry: JsonObject) => entry.name === functions[0].name).length,
      1,
      `PHASE7_DUPLICATE_FUNCTION_NAME_${insight.functionId}`,
    );

    const apis = catalogue.functionApis.filter((entry: JsonObject) => entry.url === insight.url);
    assert.equal(apis.length, 1, `PHASE7_FUNCTION_API_COUNT_${insight.url}`);
    assert.equal(apis[0].id, `${insight.functionId}.api.01`, `PHASE7_FUNCTION_API_ID_${insight.url}`);
    assert.equal(apis[0].functionId, insight.functionId, `PHASE7_FUNCTION_API_LINK_${insight.url}`);
    assert.deepEqual(functions[0].functionApiIds, [apis[0].id], `PHASE7_FUNCTION_API_BACKLINK_${insight.url}`);

    assert.ok(analystOperations.has(insight.url), `PHASE7_ANALYST_GRANT_${insight.url}`);
    assert.ok(!agentOperations.has(insight.url), `PHASE7_AGENT_GRANT_${insight.url}`);
    assert.ok(!requestorOperations.has(insight.url), `PHASE7_REQUESTOR_GRANT_${insight.url}`);
  }

  // The menu Functions stay as UI Functions and carry no served analyst insight API.
  for (const [functionId, functionApiIds] of [
    ["function.dashboard.dashboard", ["function.dashboard.dashboard.api.02", "function.dashboard.dashboard.api.03"]],
    // 19-09: the report export moved to function.reports.export_api, so the Reports menu Function carries no FunctionApi.
    ["function.reports.reports", []],
    ["function.reports.alerts", ["function.reports.alerts.api.03", "function.reports.alerts.api.04"]],
  ] as const) {
    const menuFunction = catalogue.functions.find((entry: JsonObject) => entry.id === functionId);
    assert.ok(menuFunction, `PHASE7_MENU_FUNCTION_MISSING_${functionId}`);
    assert.deepEqual(menuFunction.functionApiIds, functionApiIds, `PHASE7_MENU_FUNCTION_APIS_${functionId}`);
  }
  // 22-16 (D-09; BE2-07, F-I1): the empty Reports menu Function is no longer granted to the service agent.
  assert.deepEqual(catalogue.functions.find((entry: JsonObject) => entry.id === "function.reports.reports")?.roleIds,
    ["role.security_analyst"], "PHASE22_REPORTS_MENU_FUNCTION_ROLES");

  for (const unserved of phase7UnservedOperations) {
    const catalogueUrl = `${unserved.method}:/api${unserved.path}`;
    const apis = catalogue.functionApis.filter((entry: JsonObject) => entry.url === catalogueUrl);
    assert.equal(apis.length, 1, `PHASE7_UNSERVED_CATALOGUE_COUNT_${catalogueUrl}`);
    assert.equal(apis[0].functionId, unserved.functionId, `PHASE7_UNSERVED_OWNER_${catalogueUrl}`);
    assert.equal(specification.paths?.[unserved.path], undefined, `PHASE7_UNSERVED_PATH_PUBLISHED_${unserved.path}`);
  }

  // D-28 serves the reserved Requestor status summary unchanged.
  const statusSummaryUrl = "GET:/api/v1/my_requests/status_summary";
  const statusSummary = catalogue.functionApis.filter((entry: JsonObject) => entry.url === statusSummaryUrl);
  assert.deepEqual(
    statusSummary.map((entry: JsonObject) => [entry.id, entry.functionId]),
    [["function.risk_assessment_requests.my_requests.api.02", "function.risk_assessment_requests.my_requests"]],
    "PHASE7_REQUESTOR_STATUS_SUMMARY_ENTRY",
  );
  assert.ok(requestorOperations.has(statusSummaryUrl), "PHASE7_REQUESTOR_STATUS_SUMMARY_GRANT");

  // D-06: one design note names every unserved operation and says why.
  const unservedNames = phase7UnservedOperations.map((unserved) => `${unserved.method} /api${unserved.path}`);
  assert.equal(
    catalogue.designNotes.filter((note: string) => unservedNames.every((name) => note.includes(name))).length,
    1,
    "PHASE7_UNSERVED_DESIGN_NOTE",
  );
});

/*
 * D-05, D-28: the catalogue-reserved Requestor status summary is published
 * exactly as reserved. The Requestor role holds it through My Requests and the
 * birthright extends it to every actor, so no other role carries its own grant.
 * The counts are one closed key per datamodel request status, plus the total.
 */
test("Phase 7 Requestor status summary is published closed and granted through My Requests", () => {
  const specification = parseJsonFile(path.join(repositoryDir, "docs", "references", "specification.json"), "PHASE7_SUMMARY_SPECIFICATION_PARSE");
  const authoritativePath = path.join(repositoryDir, "docs", "references", catalogueFilename);
  const bootstrapPath = path.join(appDir, "src", "bootstrap", catalogueFilename);
  const catalogue = parseJsonFile(authoritativePath, "PHASE7_SUMMARY_CATALOGUE_PARSE");
  const generatedSchema = readFileSync(path.join(repositoryDir, "apps", "csrm", "src", "lib", "api", "generated", "schema.d.ts"), "utf8");
  assert.equal(Buffer.compare(readFileSync(authoritativePath), readFileSync(bootstrapPath)), 0, "PHASE7_SUMMARY_CATALOGUE_BYTE_DRIFT");

  const catalogueUrl = "GET:/api/v1/my_requests/status_summary";
  const functionId = "function.risk_assessment_requests.my_requests";
  const apis = catalogue.functionApis.filter((entry: JsonObject) => entry.url === catalogueUrl);
  assert.deepEqual(
    apis.map((entry: JsonObject) => [entry.id, entry.functionId]),
    [[`${functionId}.api.02`, functionId]],
    "PHASE7_SUMMARY_FUNCTION_API",
  );
  const myRequests = catalogue.functions.find((entry: JsonObject) => entry.id === functionId);
  assert.ok(myRequests, "PHASE7_SUMMARY_FUNCTION_MISSING");
  assert.deepEqual(myRequests.roleIds, ["role.requestor"], "PHASE7_SUMMARY_FUNCTION_ROLES");
  assert.ok(myRequests.functionApiIds.includes(`${functionId}.api.02`), "PHASE7_SUMMARY_FUNCTION_BACKLINK");
  assert.ok(effectiveOperations(catalogue, "role.requestor").has(catalogueUrl), "PHASE7_SUMMARY_REQUESTOR_GRANT");
  assert.ok(!effectiveOperations(catalogue, "role.security_analyst").has(catalogueUrl), "PHASE7_SUMMARY_EXPLICIT_ANALYST_GRANT");
  assert.ok(!effectiveOperations(catalogue, "role.security_analyst_agent").has(catalogueUrl), "PHASE7_SUMMARY_EXPLICIT_AGENT_GRANT");

  const summary = operation(specification, "/v1/my_requests/status_summary", "get");
  assert.equal(summary.operationId, "assessment-workflow/get-my-request-status-summary", "PHASE7_SUMMARY_OPERATION_ID");
  assert.deepEqual(summary.tags, ["assessment-workflow"], "PHASE7_SUMMARY_TAGS");
  assert.equal(summary.parameters, undefined, "PHASE7_SUMMARY_TAKES_NO_PARAMETERS");
  assert.equal(summary.requestBody, undefined, "PHASE7_SUMMARY_TAKES_NO_BODY");
  assert.deepEqual(Object.keys(summary.responses).sort(), ["200", "400", "403"], "PHASE7_SUMMARY_RESPONSES");
  assert.equal(responseSchema(summary).$ref, "#/components/schemas/MyRequestStatusSummaryResponse", "PHASE7_SUMMARY_SUCCESS_SCHEMA");
  assert.equal(summary.responses["400"].$ref, "#/components/responses/AssessmentBadRequest", "PHASE7_SUMMARY_400");
  assert.equal(summary.responses["403"].$ref, "#/components/responses/AssessmentForbidden", "PHASE7_SUMMARY_403");

  assert.deepEqual(specification.components.schemas.MyRequestStatusSummaryResponse, {
    type: "object",
    properties: { data: { $ref: "#/components/schemas/MyRequestStatusSummary" } },
    required: ["data"],
    additionalProperties: false,
  }, "PHASE7_SUMMARY_RESPONSE_SHAPE");
  const counts = specification.components.schemas.MyRequestStatusSummary;
  const requestStatuses: string[] = parseJsonFile(
    path.join(appDir, "src", "api", "csrm-assessment-request", "content-types", "csrm-assessment-request", "schema.json"),
    "PHASE7_SUMMARY_CONTENT_TYPE_PARSE",
  ).attributes.requestStatus.enum;
  const camelCase = (value: string) => value.replace(/-([a-z])/g, (_match, letter: string) => letter.toUpperCase());
  const keys = [...requestStatuses.map(camelCase), "total"];
  assert.deepEqual(keys, [
    "draft", "submitted", "questionnaireInProgress", "riskAssessmentDrafted", "underReview", "approved", "closed", "total",
  ], "PHASE7_SUMMARY_DATAMODEL_VOCABULARY");
  assert.equal(counts?.type, "object", "PHASE7_SUMMARY_COUNTS_TYPE");
  // Phase 11 D-02 item 6 adds the holder counts beside the status counts (D-11); Phase 13 the requests with new notes (D-24).
  assert.deepEqual(Object.keys(counts.properties), [...keys, "byHolder", "withUnreadNotes"], "PHASE7_SUMMARY_COUNT_KEYS");
  for (const key of keys) {
    assert.deepEqual(counts.properties[key], { type: "integer", minimum: 0 }, `PHASE7_SUMMARY_COUNT_SHAPE_${key}`);
  }
  assert.deepEqual(counts.properties.byHolder, { $ref: "#/components/schemas/MyRequestHolderCounts" }, "PHASE11_SUMMARY_BY_HOLDER_REF");
  assert.deepEqual(
    [counts.properties.withUnreadNotes?.type, counts.properties.withUnreadNotes?.minimum],
    ["integer", 0],
    "PHASE13_SUMMARY_WITH_UNREAD_NOTES_SHAPE",
  );
  assert.deepEqual(counts.required, [...keys, "byHolder", "withUnreadNotes"], "PHASE7_SUMMARY_COUNTS_REQUIRED");
  assert.equal(counts.additionalProperties, false, "PHASE7_SUMMARY_COUNTS_OPEN");
  const holderCounts = specification.components.schemas.MyRequestHolderCounts;
  assert.equal(holderCounts?.type, "object", "PHASE11_HOLDER_COUNTS_TYPE");
  // Phase 17 D-08: the participants holder, in requestHolders' order.
  assert.deepEqual(Object.keys(holderCounts.properties), ["requestor", "participants", "analyst", "none"], "PHASE11_HOLDER_COUNTS_KEYS");
  for (const key of ["requestor", "participants", "analyst", "none"]) {
    assert.deepEqual(holderCounts.properties[key], { type: "integer", minimum: 0 }, `PHASE11_HOLDER_COUNT_SHAPE_${key}`);
  }
  assert.deepEqual(holderCounts.required, ["requestor", "participants", "analyst", "none"], "PHASE11_HOLDER_COUNTS_REQUIRED");
  assert.equal(holderCounts.additionalProperties, false, "PHASE11_HOLDER_COUNTS_OPEN");

  assert.ok(generatedSchema.includes('"/v1/my_requests/status_summary": {'), "PHASE7_SUMMARY_GENERATED_PATH");
  assert.ok(
    generatedSchema.includes('get: operations["assessment-workflow/get-my-request-status-summary"];'),
    "PHASE7_SUMMARY_GENERATED_OPERATION",
  );
  assert.ok(generatedSchema.includes("MyRequestStatusSummaryResponse: {"), "PHASE7_SUMMARY_GENERATED_RESPONSE");
  assert.ok(generatedSchema.includes("MyRequestStatusSummary: {"), "PHASE7_SUMMARY_GENERATED_COUNTS");
  assert.ok(generatedSchema.includes("MyRequestHolderCounts: {"), "PHASE11_SUMMARY_GENERATED_HOLDER_COUNTS");
});

/*
 * Phase 11 D-03: the catalogue-reserved GET /api/v1/my_requests is served under
 * its existing FunctionApi in the Requestor's My Requests Function. No grant,
 * Function, FunctionApi or role is added: the Requestor role alone holds it, and
 * the birthright extends it to every actor. Design note 9 records the served
 * route and no longer lists my_requests among the core-route aliases.
 */
test("Phase 11 my requests is published closed and granted through My Requests", () => {
  const specification = parseJsonFile(path.join(repositoryDir, "docs", "references", "specification.json"), "PHASE11_MY_REQUESTS_SPECIFICATION_PARSE");
  const authoritativePath = path.join(repositoryDir, "docs", "references", catalogueFilename);
  const bootstrapPath = path.join(appDir, "src", "bootstrap", catalogueFilename);
  const catalogue = parseJsonFile(authoritativePath, "PHASE11_MY_REQUESTS_CATALOGUE_PARSE");
  const generatedSchema = readFileSync(path.join(repositoryDir, "apps", "csrm", "src", "lib", "api", "generated", "schema.d.ts"), "utf8");
  assert.equal(Buffer.compare(readFileSync(authoritativePath), readFileSync(bootstrapPath)), 0, "PHASE11_MY_REQUESTS_CATALOGUE_BYTE_DRIFT");

  const catalogueUrl = "GET:/api/v1/my_requests";
  const functionId = "function.risk_assessment_requests.my_requests";
  const apis = catalogue.functionApis.filter((entry: JsonObject) => entry.url === catalogueUrl);
  assert.deepEqual(apis.map((entry: JsonObject) => [entry.id, entry.functionId]), [[`${functionId}.api.01`, functionId]], "PHASE11_MY_REQUESTS_FUNCTION_API");
  const myRequests = catalogue.functions.find((entry: JsonObject) => entry.id === functionId);
  assert.ok(myRequests, "PHASE11_MY_REQUESTS_FUNCTION_MISSING");
  assert.deepEqual(myRequests.roleIds, ["role.requestor"], "PHASE11_MY_REQUESTS_FUNCTION_ROLES");
  assert.deepEqual(myRequests.functionApiIds, [`${functionId}.api.01`, `${functionId}.api.02`], "PHASE11_MY_REQUESTS_FUNCTION_APIS");
  assert.ok(effectiveOperations(catalogue, "role.requestor").has(catalogueUrl), "PHASE11_MY_REQUESTS_REQUESTOR_GRANT");
  assert.ok(!effectiveOperations(catalogue, "role.security_analyst").has(catalogueUrl), "PHASE11_MY_REQUESTS_EXPLICIT_ANALYST_GRANT");
  assert.ok(!effectiveOperations(catalogue, "role.security_analyst_agent").has(catalogueUrl), "PHASE11_MY_REQUESTS_EXPLICIT_AGENT_GRANT");

  const served = "Phase 11 serves GET /api/v1/my_requests as reserved, under the Requestor's My Requests Function, owner-scoped by the policy; it lists the caller's own requests with their lifecycle holder.";
  assert.equal(catalogue.designNotes.filter((note: string) => note.includes(served)).length, 1, "PHASE11_MY_REQUESTS_DESIGN_NOTE");
  assert.ok(catalogue.designNotes[8].includes(served), "PHASE11_MY_REQUESTS_NOT_IN_NOTE_9");
  assert.ok(!catalogue.designNotes[8].includes("aliases (my_requests,"), "PHASE11_MY_REQUESTS_STILL_A_CORE_ROUTE_ALIAS");

  const list = operation(specification, "/v1/my_requests", "get");
  assert.equal(list.operationId, "assessment-workflow/get-my-requests", "PHASE11_MY_REQUESTS_OPERATION_ID");
  assert.deepEqual(list.tags, ["assessment-workflow"], "PHASE11_MY_REQUESTS_TAGS");
  assert.deepEqual(list.parameters.map((parameter: JsonObject) => [parameter.name, parameter.in]), [
    ["q", "query"], ["status", "query"], ["holder", "query"], ["notes", "query"], ["sort", "query"], ["page", "query"], ["pageSize", "query"],
  ], "PHASE11_MY_REQUESTS_PARAMETERS");
  const parameter = (name: string) => list.parameters.find((entry: JsonObject) => entry.name === name).schema;
  // Phase 17 D-08: the holder filter takes the participants holder.
  assert.deepEqual(parameter("holder").enum, ["requestor", "participants", "analyst", "none"], "PHASE11_MY_REQUESTS_HOLDER_VALUES");
  // Phase 13 (D-24): the notes filter takes one closed value.
  assert.deepEqual(parameter("notes").enum, ["unread"], "PHASE13_MY_REQUESTS_NOTES_VALUES");
  assert.deepEqual(parameter("pageSize").enum, [10, 20, 50], "PHASE11_MY_REQUESTS_PAGE_SIZES");
  assert.deepEqual(parameter("sort").enum, [
    "updatedAt:desc", "updatedAt:asc", "dueDate:asc", "dueDate:desc", "requestNumber:asc", "requestNumber:desc", "title:asc", "title:desc",
  ], "PHASE11_MY_REQUESTS_SORT_VALUES");
  assert.deepEqual([parameter("q").minLength, parameter("q").maxLength], [1, 200], "PHASE11_MY_REQUESTS_SEARCH_BOUNDS");
  assert.equal(list.requestBody, undefined, "PHASE11_MY_REQUESTS_TAKES_NO_BODY");
  assert.deepEqual(Object.keys(list.responses).sort(), ["200", "400", "403"], "PHASE11_MY_REQUESTS_RESPONSES");
  assert.equal(responseSchema(list).$ref, "#/components/schemas/MyRequestListResponse", "PHASE11_MY_REQUESTS_SUCCESS_SCHEMA");
  assert.equal(list.responses["400"].$ref, "#/components/responses/AssessmentBadRequest", "PHASE11_MY_REQUESTS_400");
  assert.equal(list.responses["403"].$ref, "#/components/responses/AssessmentForbidden", "PHASE11_MY_REQUESTS_403");

  assert.deepEqual(specification.components.schemas.MyRequestListResponse, {
    type: "object",
    properties: { data: { type: "array", items: { $ref: "#/components/schemas/MyRequestItem" } }, meta: { $ref: "#/components/schemas/CollectionMeta" } },
    required: ["data", "meta"],
    additionalProperties: false,
  }, "PHASE11_MY_REQUESTS_RESPONSE_SHAPE");
  const item = specification.components.schemas.MyRequestItem;
  // 21-07 Task 3 (form 7 (21)): Phase 21 adds inStage (pinned with Phase 21's queue content), so the key pins read the
  // item through the 21 strip, which restores the base's item; their values are unchanged.
  const itemBefore21 = withoutPhase21Specification(specification).components.schemas.MyRequestItem;
  const itemKeys = [
    "documentId", "requestNumber", "title", "requestStatus", "submittedDate", "dueDate", "updatedAt", "daysSinceSubmission",
    "holder", "stage", "nextAction", "returned", "questionnaire",
    // Phase 13 (D-17, D-24): the assignee by display name alone, and the notes new to the Requestor.
    "assignee", "unreadNotes",
  ];
  assert.deepEqual(Object.keys(itemBefore21.properties), itemKeys, "PHASE11_MY_REQUESTS_ITEM_KEYS");
  assert.deepEqual(itemBefore21.required, itemKeys, "PHASE11_MY_REQUESTS_ITEM_REQUIRED");
  assert.equal(item.additionalProperties, false, "PHASE11_MY_REQUESTS_ITEM_OPEN");
  // Phase 17 D-08: an item is held by the participants while a round waits on them.
  assert.deepEqual(item.properties.holder.enum, ["requestor", "participants", "analyst", "none"], "PHASE11_MY_REQUESTS_ITEM_HOLDER");
  assert.deepEqual(itemKeys.filter((key) => /assessment|risk/i.test(key)), [], "PHASE11_MY_REQUESTS_ITEM_ASSESSMENT_FIELD");
  assert.deepEqual(item.properties.assignee.anyOf, [{ $ref: "#/components/schemas/MyRequestAssignee" }, { type: "null" }], "PHASE13_MY_REQUESTS_ASSIGNEE_REF");
  const assignee = specification.components.schemas.MyRequestAssignee;
  assert.deepEqual(
    [assignee?.type, Object.keys(assignee?.properties ?? {}), assignee?.required, assignee?.additionalProperties],
    ["object", ["displayName"], ["displayName"], false],
    "PHASE13_MY_REQUESTS_ASSIGNEE_IS_THE_DISPLAY_NAME_ALONE",
  );
  assert.deepEqual([item.properties.unreadNotes.type, item.properties.unreadNotes.minimum], ["integer", 0], "PHASE13_MY_REQUESTS_UNREAD_NOTES_SHAPE");

  assert.ok(generatedSchema.includes('"/v1/my_requests": {'), "PHASE11_MY_REQUESTS_GENERATED_PATH");
  assert.ok(generatedSchema.includes('get: operations["assessment-workflow/get-my-requests"];'), "PHASE11_MY_REQUESTS_GENERATED_OPERATION");
  assert.ok(generatedSchema.includes("MyRequestListResponse: {"), "PHASE11_MY_REQUESTS_GENERATED_RESPONSE");
  assert.ok(generatedSchema.includes("MyRequestItem: {"), "PHASE11_MY_REQUESTS_GENERATED_ITEM");
  assert.ok(generatedSchema.includes("MyRequestAssignee: {"), "PHASE13_MY_REQUESTS_GENERATED_ASSIGNEE");
});

/*
 * D-04, D-26: every Risk Register row carries the server-derived treatment due
 * state. The published vocabulary is exactly the one the shared insight rule
 * derives, so the contract, the server and the web client agree on one list.
 */
test("Phase 7 Risk Register rows publish the server-derived treatment due state", () => {
  const specification = parseJsonFile(path.join(repositoryDir, "docs", "references", "specification.json"), "PHASE7_DUE_STATE_SPECIFICATION_PARSE");
  const generatedSchema = readFileSync(path.join(repositoryDir, "apps", "csrm", "src", "lib", "api", "generated", "schema.d.ts"), "utf8");
  // Phase 20 (D-03 item 6, D-09; 20-04): the vocabulary gains not-tracked, last, the state of every untracked Risk.
  const dueStates = ["overdue", "due-soon", "later", "no-target-date", "complete-or-closed", "not-tracked"];

  const dueState = specification.components?.schemas?.TreatmentDueState;
  assert.ok(dueState, "PHASE7_DUE_STATE_COMPONENT_MISSING");
  assert.equal(dueState.type, "string", "PHASE7_DUE_STATE_TYPE");
  assert.deepEqual(dueState.enum, dueStates, "PHASE7_DUE_STATE_VOCABULARY");
  assert.deepEqual(dueState.enum, [...TREATMENT_DUE_STATES], "PHASE7_DUE_STATE_DIVERGES_FROM_THE_SHARED_RULE");

  const item = specification.components.schemas.RiskRegisterItem;
  assert.deepEqual(item.properties.treatmentDueState, { $ref: "#/components/schemas/TreatmentDueState" }, "PHASE7_DUE_STATE_PROPERTY");
  assert.ok(item.required.includes("treatmentDueState"), "PHASE7_DUE_STATE_NOT_REQUIRED");
  assert.deepEqual([...item.required].sort(), Object.keys(item.properties).sort(), "PHASE7_REGISTER_ROW_NOT_FULLY_REQUIRED");
  assert.equal(item.additionalProperties, false, "PHASE7_REGISTER_ROW_OPEN");
  assert.ok(!("closureDate" in item.properties), "PHASE7_REGISTER_ROW_DISCLOSES_CLOSURE_DATE");

  assert.ok(
    generatedSchema.includes(`TreatmentDueState: ${dueStates.map((value) => `"${value}"`).join(" | ")};`),
    "PHASE7_DUE_STATE_GENERATED_UNION",
  );
  assert.ok(
    generatedSchema.includes('treatmentDueState: components["schemas"]["TreatmentDueState"];'),
    "PHASE7_DUE_STATE_GENERATED_PROPERTY",
  );
});

/*
 * D-36: the Risk Register takes a closed `state` filter, so every open-exposure
 * figure can link to a list whose total equals it. The published values are
 * exactly the ones the server parser accepts.
 */
test("Phase 7 Risk Register publishes the closed open, closed and withdrawn state filter (Phase 16 D-08)", () => {
  const specification = parseJsonFile(path.join(repositoryDir, "docs", "references", "specification.json"), "PHASE7_STATE_SPECIFICATION_PARSE");
  const generatedSchema = readFileSync(path.join(repositoryDir, "apps", "csrm", "src", "lib", "api", "generated", "schema.d.ts"), "utf8");
  const register = operation(specification, "/v1/risks", "get");

  assert.deepEqual(parameter(register, "state"), {
    name: "state",
    in: "query",
    required: false,
    schema: { type: "string", enum: ["open", "closed", "withdrawn"] },
    description: "open: an active Risk with no closure date recorded. closed: an active Risk with a closure date recorded. Absent returns both, active Risks only. withdrawn: the Risks withdrawn from their assessment, and only those (Phase 16 D-08); no figure links to it and no default view includes them.",
  }, "PHASE7_STATE_PARAMETER");
  assert.deepEqual(parameter(register, "state")?.schema?.enum, [...RISK_REGISTER_STATES], "PHASE7_STATE_DIVERGES_FROM_THE_PARSER");
  const names = register.parameters.map((entry: JsonObject) => entry.name);
  assert.equal(names.indexOf("state"), names.indexOf("mitigationStatus") + 1, "PHASE7_STATE_POSITION");
  assert.equal(names.filter((name: string) => name === "state").length, 1, "PHASE7_STATE_DUPLICATED");
  assert.match(generatedSchema, /mitigationStatus\?: "Existing" \| "Planned" \| "Implemented" \| "Retired" \| "none" \| "any" \| "not-provided";\s+\/\*\* @description open: an active Risk with no closure date recorded\. closed: an active Risk with a closure date recorded\. Absent returns both, active Risks only\. withdrawn: the Risks withdrawn from their assessment, and only those \(Phase 16 D-08\); no figure links to it and no default view includes them\. \*\/\s+state\?: "open" \| "closed" \| "withdrawn";\s+targetDateFrom\?: string;/, "PHASE7_STATE_GENERATED_QUERY");
});

/*
 * D-05, D-08, D-10, D-11, D-12: the two served alert operations are published
 * with closed components. The kind and urgency vocabularies are exactly the
 * shared rule's, the source and link types exactly the repository's, and the
 * page sizes exactly the named constant. Every string is unpatterned, so the
 * web parsers never pin a format the contract does not promise.
 */
test("Phase 7 analyst alerts are published closed and match the shared alert vocabulary", () => {
  const specification = parseJsonFile(path.join(repositoryDir, "docs", "references", "specification.json"), "PHASE7_ALERT_SPECIFICATION_PARSE");
  const generatedSchema = readFileSync(path.join(repositoryDir, "apps", "csrm", "src", "lib", "api", "generated", "schema.d.ts"), "utf8");
  const schemas = specification.components?.schemas ?? {};
  const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });

  const list = operation(specification, "/v1/alerts", "get");
  assert.equal(list.operationId, "analyst-insights/get-alerts", "PHASE7_ALERT_LIST_OPERATION_ID");
  assert.deepEqual(list.tags, ["analyst-insights"], "PHASE7_ALERT_LIST_TAGS");
  assert.equal(list.requestBody, undefined, "PHASE7_ALERT_LIST_TAKES_NO_BODY");
  assert.deepEqual(list.parameters.map((entry: JsonObject) => entry.name), ["kind", "urgency", "page", "pageSize"], "PHASE7_ALERT_LIST_PARAMETERS");
  assert.deepEqual(parameter(list, "kind"), {
    name: "kind",
    in: "query",
    required: false,
    style: "form",
    explode: true,
    description: "One or more alert kinds, each at most once. Absent lists every kind.",
    schema: { type: "array", items: ref("AlertKind"), minItems: 1, maxItems: 8, uniqueItems: true },
  }, "PHASE7_ALERT_KIND_PARAMETER");
  assert.deepEqual(parameter(list, "urgency"), { name: "urgency", in: "query", required: false, schema: ref("AlertUrgency") }, "PHASE7_ALERT_URGENCY_PARAMETER");
  assert.deepEqual(parameter(list, "page"), {
    name: "page", in: "query", required: false, schema: { type: "integer", minimum: 1, maximum: 1000000, default: 1 },
  }, "PHASE7_ALERT_PAGE_PARAMETER");
  assert.deepEqual(parameter(list, "pageSize"), {
    name: "pageSize", in: "query", required: false, schema: { type: "integer", enum: [5, 10, 25, 50], minimum: 5, default: 25 },
  }, "PHASE7_ALERT_PAGE_SIZE_PARAMETER");
  assert.deepEqual(parameter(list, "pageSize")?.schema?.enum, [...ALERT_PAGE_SIZES], "PHASE7_ALERT_PAGE_SIZES_DIVERGE_FROM_THE_CONSTANT");
  assert.deepEqual(Object.keys(list.responses).sort(), ["200", "400", "403"], "PHASE7_ALERT_LIST_RESPONSES");
  assert.deepEqual(responseSchema(list), ref("AlertListResponse"), "PHASE7_ALERT_LIST_SUCCESS_SCHEMA");
  assert.equal(list.responses["400"].$ref, "#/components/responses/AnalystInsightBadRequest", "PHASE7_ALERT_LIST_400");
  assert.equal(list.responses["403"].$ref, "#/components/responses/AnalystInsightForbidden", "PHASE7_ALERT_LIST_403");

  const summary = operation(specification, "/v1/alerts/summary", "get");
  assert.equal(summary.operationId, "analyst-insights/get-alert-summary", "PHASE7_ALERT_SUMMARY_OPERATION_ID");
  assert.deepEqual(summary.tags, ["analyst-insights"], "PHASE7_ALERT_SUMMARY_TAGS");
  assert.equal(summary.parameters, undefined, "PHASE7_ALERT_SUMMARY_TAKES_NO_PARAMETERS");
  assert.equal(summary.requestBody, undefined, "PHASE7_ALERT_SUMMARY_TAKES_NO_BODY");
  assert.deepEqual(Object.keys(summary.responses).sort(), ["200", "400", "403"], "PHASE7_ALERT_SUMMARY_RESPONSES");
  assert.deepEqual(responseSchema(summary), ref("AlertSummaryResponse"), "PHASE7_ALERT_SUMMARY_SUCCESS_SCHEMA");
  assert.equal(summary.responses["400"].$ref, "#/components/responses/AnalystInsightBadRequest", "PHASE7_ALERT_SUMMARY_400");
  assert.equal(summary.responses["403"].$ref, "#/components/responses/AnalystInsightForbidden", "PHASE7_ALERT_SUMMARY_403");

  for (const name of ["AnalystInsightBadRequest", "AnalystInsightForbidden"]) {
    const response = specification.components?.responses?.[name];
    assert.ok(response, `PHASE7_ALERT_ERROR_RESPONSE_MISSING_${name}`);
    assert.deepEqual(
      response.content,
      { "application/json": { schema: ref("AssessmentWorkflowErrorResponse") } },
      `PHASE7_ALERT_ERROR_RESPONSE_SCHEMA_${name}`,
    );
  }

  const enumeration = (name: string) => {
    assert.equal(schemas[name]?.type, "string", `PHASE7_ALERT_ENUM_TYPE_${name}`);
    return schemas[name].enum;
  };
  assert.deepEqual(enumeration("AlertKind"), [...ALERT_KINDS], "PHASE7_ALERT_KINDS_DIVERGE_FROM_THE_SHARED_RULE");
  assert.deepEqual(enumeration("AlertUrgency"), [...ALERT_URGENCIES], "PHASE7_ALERT_URGENCIES_DIVERGE_FROM_THE_SHARED_RULE");
  assert.deepEqual(enumeration("AlertSourceType"), [...ALERT_SOURCE_TYPES], "PHASE7_ALERT_SOURCE_TYPES_DIVERGE_FROM_THE_REPOSITORY");
  assert.deepEqual(enumeration("AlertLinkType"), [...ALERT_LINK_TYPES], "PHASE7_ALERT_LINK_TYPES_DIVERGE_FROM_THE_REPOSITORY");

  const closedComponents: Record<string, string[]> = {
    AlertSource: ["type", "documentId", "identifier", "title", "released"],
    AlertLink: ["type", "documentId"],
    AlertItem: ["id", "kind", "urgency", "governingDate", "dayOffset", "source", "link", "residualRating"],
    AlertPagination: ["page", "pageSize", "pageCount", "total"],
    AlertListMeta: ["pagination", "today", "dueSoonWindowDays"],
    AlertListResponse: ["data", "meta"],
    AlertCountsByKind: [...ALERT_KINDS],
    AlertCountsByUrgency: [...ALERT_URGENCIES],
    AlertSummary: ["byKind", "byUrgency", "total", "today", "dueSoonWindowDays"],
    AlertSummaryResponse: ["data"],
  };
  for (const [name, keys] of Object.entries(closedComponents)) {
    const component = schemas[name];
    assert.ok(component, `PHASE7_ALERT_COMPONENT_MISSING_${name}`);
    assert.equal(component.type, "object", `PHASE7_ALERT_COMPONENT_TYPE_${name}`);
    assert.equal(component.additionalProperties, false, `PHASE7_ALERT_COMPONENT_OPEN_${name}`);
    assert.deepEqual(Object.keys(component.properties), keys, `PHASE7_ALERT_COMPONENT_KEYS_${name}`);
    assert.deepEqual(component.required, keys, `PHASE7_ALERT_COMPONENT_NOT_FULLY_REQUIRED_${name}`);
  }
  for (const name of [...Object.keys(closedComponents), "AlertKind", "AlertUrgency", "AlertSourceType", "AlertLinkType"]) {
    assert.equal(JSON.stringify(schemas[name]).includes('"pattern"'), false, `PHASE7_ALERT_COMPONENT_PATTERNED_${name}`);
  }

  const item = schemas.AlertItem.properties;
  assert.deepEqual(item.kind, ref("AlertKind"), "PHASE7_ALERT_ITEM_KIND");
  assert.deepEqual(item.urgency, ref("AlertUrgency"), "PHASE7_ALERT_ITEM_URGENCY");
  assert.deepEqual(item.governingDate, { type: ["string", "null"], format: "date" }, "PHASE7_ALERT_ITEM_GOVERNING_DATE");
  assert.deepEqual(item.dayOffset, { type: ["integer", "null"] }, "PHASE7_ALERT_ITEM_DAY_OFFSET");
  assert.deepEqual(item.source, ref("AlertSource"), "PHASE7_ALERT_ITEM_SOURCE");
  assert.deepEqual(item.link, ref("AlertLink"), "PHASE7_ALERT_ITEM_LINK");
  assert.deepEqual(item.residualRating, { anyOf: [ref("AssessmentRating"), { type: "null" }] }, "PHASE7_ALERT_ITEM_RESIDUAL_RATING");
  const source = schemas.AlertSource.properties;
  assert.deepEqual(source.type, ref("AlertSourceType"), "PHASE7_ALERT_SOURCE_TYPE");
  assert.deepEqual(source.title, { type: ["string", "null"] }, "PHASE7_ALERT_SOURCE_TITLE");
  assert.deepEqual(source.released, { type: "boolean" }, "PHASE7_ALERT_SOURCE_RELEASED");
  assert.deepEqual(schemas.AlertLink.properties.type, ref("AlertLinkType"), "PHASE7_ALERT_LINK_TYPE");
  // The parity guard synthesises max(minimum, 1) for an integer, so the page-size enum declares its own minimum.
  assert.deepEqual(schemas.AlertPagination.properties.pageSize, { type: "integer", enum: [5, 10, 25, 50], minimum: 5 }, "PHASE7_ALERT_PAGINATION_PAGE_SIZE");
  assert.deepEqual(schemas.AlertListResponse.properties.data, { type: "array", items: ref("AlertItem"), maxItems: 50 }, "PHASE7_ALERT_LIST_DATA");
  assert.deepEqual(schemas.AlertListResponse.properties.meta, ref("AlertListMeta"), "PHASE7_ALERT_LIST_META");
  for (const name of ["AlertListMeta", "AlertSummary"]) {
    assert.deepEqual(schemas[name].properties.today, { type: "string", format: "date" }, `PHASE7_ALERT_TODAY_${name}`);
    assert.deepEqual(schemas[name].properties.dueSoonWindowDays, { type: "integer", minimum: 1 }, `PHASE7_ALERT_WINDOW_${name}`);
  }
  for (const name of ["AlertCountsByKind", "AlertCountsByUrgency"]) {
    for (const [key, count] of Object.entries(schemas[name].properties)) {
      assert.deepEqual(count, { type: "integer", minimum: 0 }, `PHASE7_ALERT_COUNT_SHAPE_${name}_${key}`);
    }
  }
  assert.deepEqual(schemas.AlertSummary.properties.byKind, ref("AlertCountsByKind"), "PHASE7_ALERT_SUMMARY_BY_KIND");
  assert.deepEqual(schemas.AlertSummary.properties.byUrgency, ref("AlertCountsByUrgency"), "PHASE7_ALERT_SUMMARY_BY_URGENCY");
  assert.deepEqual(schemas.AlertSummaryResponse.properties.data, ref("AlertSummary"), "PHASE7_ALERT_SUMMARY_DATA");

  assert.ok(generatedSchema.includes('"/v1/alerts": {'), "PHASE7_ALERT_LIST_GENERATED_PATH");
  assert.ok(generatedSchema.includes('"/v1/alerts/summary": {'), "PHASE7_ALERT_SUMMARY_GENERATED_PATH");
  assert.ok(generatedSchema.includes('get: operations["analyst-insights/get-alerts"];'), "PHASE7_ALERT_LIST_GENERATED_OPERATION");
  assert.ok(generatedSchema.includes('get: operations["analyst-insights/get-alert-summary"];'), "PHASE7_ALERT_SUMMARY_GENERATED_OPERATION");
  assert.ok(generatedSchema.includes("AlertListResponse: {"), "PHASE7_ALERT_LIST_GENERATED_RESPONSE");
  assert.ok(generatedSchema.includes("AlertSummaryResponse: {"), "PHASE7_ALERT_SUMMARY_GENERATED_RESPONSE");

  // The development public-permission reconciler never opens an analyst insight action.
  const reconciler = readFileSync(path.join(appDir, "src", "bootstrap", "reconcile-development-public-permissions.ts"), "utf8");
  assert.equal(reconciler.includes("csrm-analyst-insight"), false, "PHASE7_ALERT_PUBLIC_PERMISSION");
});

/*
 * D-05, D-08, D-13: the two served report operations are published with closed
 * components. The report keys are exactly the server's closed set, the period
 * exactly the named throughput periods, and each capped list's maxItems exactly
 * its named cap. Every report is a closed branch of one union discriminated by
 * its key, so the web parses each report with its own closed parser. The
 * partitions name exactly the datamodel's vocabularies.
 */
test("Phase 7 analyst reports are published closed and match the served report set", () => {
  const specification = parseJsonFile(path.join(repositoryDir, "docs", "references", "specification.json"), "PHASE7_REPORT_SPECIFICATION_PARSE");
  const generatedSchema = readFileSync(path.join(repositoryDir, "apps", "csrm", "src", "lib", "api", "generated", "schema.d.ts"), "utf8");
  const schemas = specification.components?.schemas ?? {};
  const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
  const count = { type: "integer", minimum: 0 };

  const index = operation(specification, "/v1/reports", "get");
  assert.equal(index.operationId, "analyst-insights/get-reports", "PHASE7_REPORT_INDEX_OPERATION_ID");
  assert.deepEqual(index.tags, ["analyst-insights"], "PHASE7_REPORT_INDEX_TAGS");
  assert.equal(index.parameters, undefined, "PHASE7_REPORT_INDEX_TAKES_NO_PARAMETERS");
  assert.equal(index.requestBody, undefined, "PHASE7_REPORT_INDEX_TAKES_NO_BODY");
  assert.deepEqual(Object.keys(index.responses).sort(), ["200", "400", "403"], "PHASE7_REPORT_INDEX_RESPONSES");
  assert.deepEqual(responseSchema(index), ref("ReportDefinitionListResponse"), "PHASE7_REPORT_INDEX_SUCCESS_SCHEMA");
  assert.equal(index.responses["400"].$ref, "#/components/responses/AnalystInsightBadRequest", "PHASE7_REPORT_INDEX_400");
  assert.equal(index.responses["403"].$ref, "#/components/responses/AnalystInsightForbidden", "PHASE7_REPORT_INDEX_403");

  const detail = operation(specification, "/v1/reports/{reportKey}", "get");
  assert.equal(detail.operationId, "analyst-insights/get-report", "PHASE7_REPORT_OPERATION_ID");
  assert.deepEqual(detail.tags, ["analyst-insights"], "PHASE7_REPORT_TAGS");
  assert.equal(detail.requestBody, undefined, "PHASE7_REPORT_TAKES_NO_BODY");
  // Phase 20 (20-11; D-22): the request scope filters of risk-exposure and assessment-throughput.
  assert.deepEqual(detail.parameters.map((entry: JsonObject) => entry.name), ["reportKey", "period", "assessmentType", "division", "businessUnit"], "PHASE7_REPORT_PARAMETERS");
  assert.deepEqual(parameter(detail, "reportKey"), { name: "reportKey", in: "path", required: true, schema: ref("ReportKey") }, "PHASE7_REPORT_KEY_PARAMETER");
  const period = parameter(detail, "period");
  assert.equal(typeof period?.description, "string", "PHASE7_REPORT_PERIOD_DESCRIPTION");
  assert.deepEqual({ ...period, description: undefined }, {
    name: "period",
    in: "query",
    required: false,
    description: undefined,
    // The parity guard synthesises max(minimum, 1) for an integer, so the enum declares its own minimum. Phase 21 (21-11;
    // F-B16): risk-trend reads twelve months by default and the others six, so no single default is published.
    schema: { type: "integer", enum: [6, 12], minimum: 6 },
  }, "PHASE7_REPORT_PERIOD_PARAMETER");
  assert.deepEqual(period?.schema?.enum, [...THROUGHPUT_PERIODS], "PHASE7_REPORT_PERIODS_DIVERGE_FROM_THE_CONSTANT");
  assert.ok(String(period?.description).includes(`Absent means ${TREND_DEFAULT_PERIOD} for risk-trend and ${THROUGHPUT_DEFAULT_PERIOD} for`), "PHASE7_REPORT_DEFAULT_PERIOD_DIVERGES_FROM_THE_CONSTANT");
  assert.deepEqual(Object.keys(detail.responses).sort(), ["200", "400", "403", "404"], "PHASE7_REPORT_RESPONSES");
  assert.deepEqual(responseSchema(detail), ref("ReportResponse"), "PHASE7_REPORT_SUCCESS_SCHEMA");
  assert.equal(detail.responses["400"].$ref, "#/components/responses/AnalystInsightBadRequest", "PHASE7_REPORT_400");
  assert.equal(detail.responses["403"].$ref, "#/components/responses/AnalystInsightForbidden", "PHASE7_REPORT_403");
  assert.equal(detail.responses["404"].$ref, "#/components/responses/ReportNotFound", "PHASE7_REPORT_404");
  assert.deepEqual(
    specification.components?.responses?.ReportNotFound?.content,
    { "application/json": { schema: ref("AssessmentWorkflowErrorResponse") } },
    "PHASE7_REPORT_NOT_FOUND_SCHEMA",
  );

  assert.equal(schemas.ReportKey?.type, "string", "PHASE7_REPORT_KEY_TYPE");
  assert.deepEqual(schemas.ReportKey?.enum, [...REPORT_KEYS], "PHASE7_REPORT_KEYS_DIVERGE_FROM_THE_SERVER");
  // Phase 21 (21-11; ruling 15): REPORT_KEYS is the append order and REPORT_DEFINITIONS the display order, so they are
  // compared as sets; the mounted report test pins the display order (REPORT_INDEX_ORDER).
  assert.deepEqual(REPORT_DEFINITIONS.map(({ key }) => key).sort(), [...REPORT_KEYS].sort(), "PHASE7_REPORT_DEFINITIONS_ORDER");

  const reportComponents = {
    "risk-exposure": "RiskExposureReport",
    "treatment-performance": "TreatmentPerformanceReport",
    "assessment-throughput": "AssessmentThroughputReport",
    "control-effectiveness": "ControlEffectivenessReport",
    // Phase 21 (21-08; D-03; ruling 15): the cycle-times report, the satisfies over the server's REPORT_KEYS requiring it.
    "cycle-times": "CycleTimesReport",
    // Phase 21 (21-11; D-03, D-13): the residual-rating trend.
    "risk-trend": "RiskTrendReport",
    // Phase 21 (21-14; D-03, D-21 to D-23): failed AI runs and AI assistance health.
    "ai-assistance": "AiAssistanceReport",
  } as const satisfies Record<typeof REPORT_KEYS[number], string>;
  const closedComponents: Record<string, string[]> = {
    ReportDefinition: ["key", "title", "description"],
    ReportDefinitionListResponse: ["data"],
    RatingCounts: ["Critical", "High", "Moderate", "Low", "notRated", "total"],
    TreatmentStatusCounts: ["notStarted", "inProgress", "overdue", "complete", "notProvided", "total"],
    ControlStatusCounts: ["existing", "planned", "implemented", "retired", "notProvided", "total"],
    EffectivenessCounts: ["effective", "partiallyEffective", "ineffective", "notAssessed", "notProvided", "total"],
    RequestStatusCounts: ["submitted", "questionnaireInProgress", "riskAssessmentDrafted", "underReview", "approved", "closed", "total"],
    ResidualByTreatmentStatus: ["Critical", "High", "Moderate", "Low", "notRated"],
    ExposedSystem: ["documentId", "name", "critical", "high", "total"],
    ExposedSystems: ["rows", "total", "truncated", "risksWithoutSystem"],
    TreatmentDueStateCounts: ["overdue", "dueWithinWindow", "later", "noTargetDate", "total"],
    MostOverdueTreatments: ["rows", "total", "truncated"],
    ThroughputMonth: ["monthStart", "count", "partial"],
    ThroughputReleased: ["months", "total"],
    MedianDaysToRelease: ["value", "sampleSize", "truncated"],
    RiskExposureUnderAssessment: ["byResidualRating"],
    // Phase 20 (20-11; D-22): each report's type section, last.
    // Phase 21 (21-16; D-15): heatMap; then (D-20) the Information Assets, the Risk Types and the review states, last.
    RiskExposureReport: ["key", "today", "byResidualRating", "byInherentRating", "acceptedByResidualRating", "residualByTreatmentStatus", "exposedSystems", "underAssessment", "residualRatingByAssessmentType", "heatMap", "exposedInformationAssets", "riskTypes", "acceptedReviews"],
    // Phase 21 (21-16; D-20, D-26): the exposure report's new sections, closed.
    ExposedInformationAsset: ["documentId", "name", "critical", "high", "total"],
    ExposedInformationAssets: ["rows", "total", "truncated"],
    RiskTypeExposureRow: ["riskTypeDocumentId", "name", "critical", "high", "all"],
    RiskTypeExposure: ["rows", "total"],
    ReviewStateCounts: ["overdue", "dueSoon", "notConfirmed", "reviewerMissing"],
    AcceptedReviews: ["accepted", "exceptions"],
    // Phase 21 (21-16; D-20, D-11): due by treatment owner, and the throughput's 90th percentile, last.
    TreatmentPerformanceReport: ["key", "today", "dueWindowDays", "dueState", "treatmentStatus", "mostOverdue", "dueByTreatmentOwner"],
    AssessmentThroughputReport: ["key", "today", "period", "periodStart", "released", "medianDaysToRelease", "requestsByStatus", "releasedByAssessmentType", "p90DaysToRelease"],
    DueByTreatmentOwner: ["rows", "total"],
    DueByTreatmentOwnerRow: ["treatmentOwner", "overdue", "dueSoon", "total"],
    P90DaysToRelease: ["value", "submissionFallbackCount"],
    // Phase 21 (21-16; F-W22): the mitigation controls on open Risks under assessment, apart, last.
    ControlEffectivenessReport: ["key", "today", "implementationStatus", "effectivenessRating", "underAssessment"],
    ControlEffectivenessUnderAssessment: ["implementationStatus"],
    ReportResponse: ["data"],
  };
  for (const [name, keys] of Object.entries(closedComponents)) {
    const component = schemas[name];
    assert.ok(component, `PHASE7_REPORT_COMPONENT_MISSING_${name}`);
    assert.equal(component.type, "object", `PHASE7_REPORT_COMPONENT_TYPE_${name}`);
    assert.equal(component.additionalProperties, false, `PHASE7_REPORT_COMPONENT_OPEN_${name}`);
    assert.deepEqual(Object.keys(component.properties), keys, `PHASE7_REPORT_COMPONENT_KEYS_${name}`);
    assert.deepEqual(component.required, keys, `PHASE7_REPORT_COMPONENT_NOT_FULLY_REQUIRED_${name}`);
  }
  for (const name of [...Object.keys(closedComponents), "ReportKey"]) {
    assert.equal(JSON.stringify(schemas[name]).includes('"pattern"'), false, `PHASE7_REPORT_COMPONENT_PATTERNED_${name}`);
  }

  // Every partition names exactly the datamodel vocabulary it folds, then its total.
  const frozenEnum = (api: string, attribute: string): string[] => parseJsonFile(
    path.join(appDir, "src", "api", api, "content-types", api, "schema.json"),
    `PHASE7_REPORT_CONTENT_TYPE_PARSE_${api}`,
  ).attributes[attribute].enum;
  const camelCase = (value: string) => value.replace(/[- ]([a-zA-Z])/g, (_match, letter: string) => letter.toUpperCase())
    .replace(/^[A-Z]/, (letter) => letter.toLowerCase());
  assert.deepEqual(
    Object.keys(schemas.TreatmentStatusCounts.properties),
    [...frozenEnum("csrm-risk", "treatmentStatus").map(camelCase), "notProvided", "total"],
    "PHASE7_REPORT_TREATMENT_STATUS_VOCABULARY",
  );
  assert.deepEqual(
    Object.keys(schemas.ControlStatusCounts.properties),
    [...frozenEnum("csrm-control-implementation", "controlStatus").map(camelCase), "notProvided", "total"],
    "PHASE7_REPORT_CONTROL_STATUS_VOCABULARY",
  );
  assert.deepEqual(
    Object.keys(schemas.EffectivenessCounts.properties),
    [...frozenEnum("csrm-control-implementation", "effectivenessRating").map(camelCase), "notProvided", "total"],
    "PHASE7_REPORT_EFFECTIVENESS_VOCABULARY",
  );
  assert.deepEqual(
    Object.keys(schemas.RequestStatusCounts.properties),
    [...frozenEnum("csrm-assessment-request", "requestStatus").filter((status) => status !== "draft").map(camelCase), "total"],
    "PHASE7_REPORT_REQUEST_STATUS_VOCABULARY",
  );
  for (const name of ["RatingCounts", "TreatmentStatusCounts", "ControlStatusCounts", "EffectivenessCounts", "RequestStatusCounts", "TreatmentDueStateCounts", "ReviewStateCounts"]) {
    for (const [key, value] of Object.entries(schemas[name].properties)) {
      assert.deepEqual(value, count, `PHASE7_REPORT_COUNT_SHAPE_${name}_${key}`);
    }
  }
  for (const [key, value] of Object.entries(schemas.ResidualByTreatmentStatus.properties)) {
    assert.deepEqual(value, ref("TreatmentStatusCounts"), `PHASE7_REPORT_RESIDUAL_BY_STATUS_${key}`);
  }

  // Lists are bounded by their named caps.
  assert.deepEqual(schemas.ReportDefinitionListResponse.properties.data, { type: "array", items: ref("ReportDefinition"), maxItems: REPORT_KEYS.length }, "PHASE7_REPORT_DEFINITION_LIST");
  assert.deepEqual(schemas.ReportDefinition.properties, {
    key: ref("ReportKey"),
    title: { type: "string", minLength: 1 },
    description: { type: "string", minLength: 1 },
  }, "PHASE7_REPORT_DEFINITION");
  assert.deepEqual(schemas.ExposedSystem.properties, {
    documentId: { type: "string", minLength: 1, maxLength: 255 },
    name: { type: "string", minLength: 1, maxLength: 255 },
    critical: count,
    high: count,
    total: count,
  }, "PHASE7_REPORT_EXPOSED_SYSTEM");
  assert.deepEqual(schemas.ExposedSystems.properties, {
    rows: { type: "array", items: ref("ExposedSystem"), maxItems: EXPOSED_SYSTEMS_LIMIT },
    total: count,
    truncated: { type: "boolean" },
    risksWithoutSystem: count,
  }, "PHASE7_REPORT_EXPOSED_SYSTEMS");
  // Phase 21 (21-16; D-20, D-26): the Information Assets in the systems' anatomy, the Risk Types and the review states.
  assert.deepEqual(schemas.ExposedInformationAsset.properties, schemas.ExposedSystem.properties, "PHASE21_REPORT_EXPOSED_INFORMATION_ASSET");
  assert.deepEqual(schemas.ExposedInformationAssets.properties, {
    rows: { type: "array", items: ref("ExposedInformationAsset"), maxItems: EXPOSED_SYSTEMS_LIMIT },
    total: count,
    truncated: { type: "boolean" },
  }, "PHASE21_REPORT_EXPOSED_INFORMATION_ASSETS");
  assert.deepEqual(schemas.RiskTypeExposureRow.properties, {
    riskTypeDocumentId: { type: "string", minLength: 1, maxLength: 255 },
    name: { type: "string", minLength: 1, maxLength: 255 },
    critical: count,
    high: count,
    all: count,
  }, "PHASE21_REPORT_RISK_TYPE_ROW");
  assert.deepEqual(schemas.RiskTypeExposure.properties, {
    rows: { type: "array", items: ref("RiskTypeExposureRow"), maxItems: REPORT_TOP_N },
    total: count,
  }, "PHASE21_REPORT_RISK_TYPES");
  assert.deepEqual(schemas.AcceptedReviews.properties, { accepted: ref("ReviewStateCounts"), exceptions: ref("ReviewStateCounts") }, "PHASE21_REPORT_ACCEPTED_REVIEWS");
  assert.deepEqual(schemas.MostOverdueTreatments.properties, {
    rows: { type: "array", items: ref("AlertItem"), maxItems: MOST_OVERDUE_TREATMENTS_LIMIT },
    total: count,
    truncated: { type: "boolean" },
  }, "PHASE7_REPORT_MOST_OVERDUE");
  assert.deepEqual(schemas.ThroughputMonth.properties, {
    monthStart: { type: "string", format: "date" },
    count,
    partial: { type: "boolean" },
  }, "PHASE7_REPORT_THROUGHPUT_MONTH");
  assert.deepEqual(schemas.ThroughputReleased.properties, {
    months: { type: "array", items: ref("ThroughputMonth"), maxItems: Math.max(...THROUGHPUT_PERIODS) },
    total: count,
  }, "PHASE7_REPORT_THROUGHPUT_RELEASED");
  assert.deepEqual(schemas.MedianDaysToRelease.properties, {
    value: { type: ["number", "null"], minimum: 0 },
    sampleSize: count,
    truncated: { type: "boolean" },
  }, "PHASE7_REPORT_MEDIAN");

  // Each report is keyed by its own single value and carries the server's today.
  for (const [key, name] of Object.entries(reportComponents)) {
    assert.deepEqual(schemas[name].properties.key, { type: "string", enum: [key] }, `PHASE7_REPORT_BRANCH_KEY_${name}`);
    assert.deepEqual(schemas[name].properties.today, { type: "string", format: "date" }, `PHASE7_REPORT_BRANCH_TODAY_${name}`);
  }
  assert.deepEqual(schemas.RiskExposureReport.properties, {
    key: { type: "string", enum: ["risk-exposure"] },
    today: { type: "string", format: "date" },
    byResidualRating: ref("RatingCounts"),
    byInherentRating: ref("RatingCounts"),
    acceptedByResidualRating: ref("RatingCounts"),
    residualByTreatmentStatus: ref("ResidualByTreatmentStatus"),
    exposedSystems: ref("ExposedSystems"),
    underAssessment: ref("RiskExposureUnderAssessment"),
    // Phase 20 (20-11; D-22): the type section, inline and closed.
    residualRatingByAssessmentType: schemas.RiskExposureReport.properties.residualRatingByAssessmentType,
    // Phase 21 (21-16; D-15; F-B11): the register's heat map of the released open Risks in the report's scope.
    heatMap: ref("RiskHeatMap"),
    // Phase 21 (21-16; D-20, D-26; ruling 17): the Information Assets, the Risk Types and the review states.
    exposedInformationAssets: ref("ExposedInformationAssets"),
    riskTypes: ref("RiskTypeExposure"),
    acceptedReviews: ref("AcceptedReviews"),
  }, "PHASE7_REPORT_RISK_EXPOSURE");
  // Ruling 17 (21-16; the follow-up amendment's item 1): the Accepted figures are the confirmed acceptances.
  assert.ok(schemas.RiskExposureReport.description.includes("treatmentAction=Accept and decisionReview=confirmed"), "PHASE21_REPORT_ACCEPTED_NOT_CONFIRMED");
  // D-42: the Risks under assessment are counted apart from the released sections, by residual rating.
  assert.deepEqual(schemas.RiskExposureUnderAssessment.properties, { byResidualRating: ref("RatingCounts") }, "PHASE11_REPORT_UNDER_ASSESSMENT");
  assert.deepEqual(schemas.TreatmentPerformanceReport.properties, {
    key: { type: "string", enum: ["treatment-performance"] },
    today: { type: "string", format: "date" },
    dueWindowDays: { type: "integer", minimum: 1 },
    dueState: ref("TreatmentDueStateCounts"),
    treatmentStatus: ref("TreatmentStatusCounts"),
    mostOverdue: ref("MostOverdueTreatments"),
    // Phase 21 (21-16; D-20, D-26; G-16): the released tracked treatments overdue and due soon, by treatment owner.
    dueByTreatmentOwner: ref("DueByTreatmentOwner"),
  }, "PHASE7_REPORT_TREATMENT_PERFORMANCE");
  assert.deepEqual(schemas.DueByTreatmentOwner.properties, {
    rows: { type: "array", items: ref("DueByTreatmentOwnerRow"), maxItems: REPORT_TOP_N },
    total: count,
  }, "PHASE21_REPORT_DUE_BY_TREATMENT_OWNER");
  assert.deepEqual(schemas.DueByTreatmentOwnerRow.properties, {
    treatmentOwner: ref("RiskRegisterUser"),
    overdue: count,
    dueSoon: count,
    total: count,
  }, "PHASE21_REPORT_DUE_BY_TREATMENT_OWNER_ROW");
  assert.deepEqual(schemas.AssessmentThroughputReport.properties, {
    key: { type: "string", enum: ["assessment-throughput"] },
    today: { type: "string", format: "date" },
    period: { type: "integer", enum: [...THROUGHPUT_PERIODS], minimum: 6 },
    periodStart: { type: "string", format: "date" },
    released: ref("ThroughputReleased"),
    medianDaysToRelease: ref("MedianDaysToRelease"),
    requestsByStatus: ref("RequestStatusCounts"),
    releasedByAssessmentType: schemas.AssessmentThroughputReport.properties.releasedByAssessmentType,
    // Phase 21 (21-16; D-04, D-11; F-B17): the 90th percentile of the median's one sample.
    p90DaysToRelease: ref("P90DaysToRelease"),
  }, "PHASE7_REPORT_ASSESSMENT_THROUGHPUT");
  assert.deepEqual(schemas.P90DaysToRelease.properties, {
    value: { type: ["number", "null"], minimum: 0 },
    submissionFallbackCount: count,
  }, "PHASE21_REPORT_P90_DAYS_TO_RELEASE");
  // Phase 20 (20-11; D-22): both type sections are closed objects of four rows.
  for (const section of [schemas.RiskExposureReport.properties.residualRatingByAssessmentType, schemas.AssessmentThroughputReport.properties.releasedByAssessmentType]) {
    assert.equal(section.additionalProperties, false, "PHASE20_REPORT_TYPE_SECTION_OPEN");
    assert.deepEqual([section.properties.rows.minItems, section.properties.rows.maxItems], [4, 4], "PHASE20_REPORT_TYPE_SECTION_ROWS");
  }
  assert.deepEqual(schemas.ControlEffectivenessReport.properties, {
    key: { type: "string", enum: ["control-effectiveness"] },
    today: { type: "string", format: "date" },
    implementationStatus: ref("ControlStatusCounts"),
    effectivenessRating: ref("EffectivenessCounts"),
    // Phase 21 (21-16; F-W22): released open Risks by default, and the open Risks under assessment apart.
    underAssessment: ref("ControlEffectivenessUnderAssessment"),
  }, "PHASE7_REPORT_CONTROL_EFFECTIVENESS");
  assert.deepEqual(schemas.ControlEffectivenessUnderAssessment.properties, { implementationStatus: ref("ControlStatusCounts") }, "PHASE21_REPORT_CONTROLS_UNDER_ASSESSMENT");
  assert.ok(
    operation(specification, "/v1/reports/{reportKey}", "get").description.includes("control-effectiveness counts the Control Implementations on released open Risks and, apart, those on open Risks still under assessment"),
    "PHASE21_REPORT_OPERATION_CONTROLS_NOT_RELEASED",
  );
  assert.deepEqual(schemas.ReportResponse.properties.data, {
    oneOf: REPORT_KEYS.map((key) => ref(reportComponents[key])),
    discriminator: {
      propertyName: "key",
      mapping: Object.fromEntries(REPORT_KEYS.map((key) => [key, `#/components/schemas/${reportComponents[key]}`])),
    },
  }, "PHASE7_REPORT_RESPONSE_UNION");

  // Phase 19 (19-09): the report export Phase 7 kept unserved is published at its reserved URL and served by
  // function.reports.export_api.
  assert.equal(operation(specification, "/v1/reports/{reportKey}/export", "post").operationId, "analyst-insights/export-report", "PHASE7_REPORT_EXPORT_PUBLISHED");
  const reportExportCatalogue = parseJsonFile(path.join(repositoryDir, "docs", "references", catalogueFilename), "PHASE7_REPORT_EXPORT_CATALOGUE_PARSE");
  assert.deepEqual(
    reportExportCatalogue.functionApis.filter((entry: JsonObject) => entry.url === "POST:/api/v1/reports/{reportKey}/export").map((entry: JsonObject) => [entry.id, entry.functionId]),
    [["function.reports.export_api.api.01", "function.reports.export_api"]],
    "PHASE7_REPORT_EXPORT_SERVED_BY",
  );

  assert.ok(generatedSchema.includes('"/v1/reports": {'), "PHASE7_REPORT_INDEX_GENERATED_PATH");
  assert.ok(generatedSchema.includes('"/v1/reports/{reportKey}": {'), "PHASE7_REPORT_GENERATED_PATH");
  assert.ok(generatedSchema.includes('get: operations["analyst-insights/get-reports"];'), "PHASE7_REPORT_INDEX_GENERATED_OPERATION");
  assert.ok(generatedSchema.includes('get: operations["analyst-insights/get-report"];'), "PHASE7_REPORT_GENERATED_OPERATION");
  assert.ok(generatedSchema.includes("ReportDefinitionListResponse: {"), "PHASE7_REPORT_INDEX_GENERATED_RESPONSE");
  assert.ok(generatedSchema.includes("ReportResponse: {"), "PHASE7_REPORT_GENERATED_RESPONSE");
  assert.ok(
    generatedSchema.includes(`ReportKey: ${REPORT_KEYS.map((key) => `"${key}"`).join(" | ")};`),
    "PHASE7_REPORT_KEY_GENERATED_UNION",
  );
});

/*
 * D-05, D-08, D-34: the served analyst dashboard summary is published with
 * closed components. Its capped lists' maxItems are exactly their named caps,
 * the activity kinds and record types exactly the server's closed
 * vocabularies, the High and Critical ratings exactly the served pair, and the
 * exposure (three counts since 11-16: released, released and accepted, and
 * under assessment) and due-state shapes reuse the published RatingCounts and
 * TreatmentDueState, so the dashboard and the reports and register it links to
 * describe one shape.
 */
test("Phase 7 analyst dashboard summary is published closed and matches the served summary", () => {
  const specification = parseJsonFile(path.join(repositoryDir, "docs", "references", "specification.json"), "PHASE7_DASHBOARD_SPECIFICATION_PARSE");
  const generatedSchema = readFileSync(path.join(repositoryDir, "apps", "csrm", "src", "lib", "api", "generated", "schema.d.ts"), "utf8");
  const schemas = specification.components?.schemas ?? {};
  const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
  const count = { type: "integer", minimum: 0 };

  const summary = operation(specification, "/v1/dashboard/summary", "get");
  assert.equal(summary.operationId, "analyst-insights/get-dashboard-summary", "PHASE7_DASHBOARD_OPERATION_ID");
  assert.deepEqual(summary.tags, ["analyst-insights"], "PHASE7_DASHBOARD_TAGS");
  assert.equal(summary.parameters, undefined, "PHASE7_DASHBOARD_TAKES_NO_PARAMETERS");
  assert.equal(summary.requestBody, undefined, "PHASE7_DASHBOARD_TAKES_NO_BODY");
  assert.deepEqual(Object.keys(summary.responses).sort(), ["200", "400", "403"], "PHASE7_DASHBOARD_RESPONSES");
  assert.deepEqual(responseSchema(summary), ref("DashboardSummaryResponse"), "PHASE7_DASHBOARD_SUCCESS_SCHEMA");
  assert.equal(summary.responses["400"].$ref, "#/components/responses/AnalystInsightBadRequest", "PHASE7_DASHBOARD_400");
  assert.equal(summary.responses["403"].$ref, "#/components/responses/AnalystInsightForbidden", "PHASE7_DASHBOARD_403");

  const closedComponents: Record<string, string[]> = {
    DashboardSummaryResponse: ["data"],
    // Phase 20 (20-11; D-22): exposureByAssessmentType. Phase 21 (21-15; D-18, D-21): failedAiRuns, optional; (D-12):
    // queueAgeing; (D-20): reviewsDue.
    DashboardSummary: ["today", "dueSoonWindowDays", "reviewQueue", "riskExposure", "highCriticalRisks", "treatmentsDue", "recentActivity", "exposureByAssessmentType", "failedAiRuns", "queueAgeing", "reviewsDue"],
    DashboardReviewQueue: [
      "requiresAttention",
      "awaitingRequestor",
      "generationInProgress",
      "questionnairesReadyForReview",
      "assessmentsDraft",
      "assessmentsInReview",
      // Phase 13 (D-15): the viewer's own counts and the team's pick-up pool.
      "mine",
      "unassigned",
    ],
    DashboardReviewQueueMine: ["requiresAttention", "awaitingRequestor", "generationInProgress", "withUnreadNotes"],
    DashboardRiskExposure: ["released", "releasedAccepted", "underAssessment"],
    DashboardHighCriticalRisks: ["rows", "total", "truncated"],
    // Phase 21 (21-15; the follow-up amendment's item 2): governingDate, optional.
    DashboardRiskRow: ["documentId", "riskNumber", "riskStatement", "residualRating", "targetDate", "treatmentDueState", "governingDate"],
    DashboardTreatmentsDue: ["overdue", "dueSoon", "total"],
    DashboardRecentActivity: ["rows", "truncated"],
    ActivityItem: ["kind", "recordType", "documentId", "identifier", "title", "actorDisplayName", "occurredAt"],
    // Phase 21 (21-15; D-21; SC4): the failed AI runs of today and the six days before.
    DashboardFailedAiRuns: ["count", "windowStart"],
    // Phase 21 (21-15; D-12, D-26): queue ageing on Home, the history line's facts and 21-08's two ageing tables.
    DashboardQueueAgeing: ["recordedFrom", "predatingOpen", "team", "yours"],
    // Phase 21 (21-15; D-20, D-26): released open acceptances by decision review state.
    DashboardReviewsDue: ["overdue", "dueSoon", "notConfirmed", "reviewerMissing"],
  };
  // Phase 21 (21-15): the keys published but not required: failedAiRuns, served only with the run read; governingDate, the
  // follow-up amendment's backward-compatible form (item 2), always served.
  const optionalKeys: Record<string, string[]> = { DashboardSummary: ["failedAiRuns"], DashboardRiskRow: ["governingDate"] };
  for (const [name, keys] of Object.entries(closedComponents)) {
    const component = schemas[name];
    assert.ok(component, `PHASE7_DASHBOARD_COMPONENT_MISSING_${name}`);
    assert.equal(component.type, "object", `PHASE7_DASHBOARD_COMPONENT_TYPE_${name}`);
    assert.equal(component.additionalProperties, false, `PHASE7_DASHBOARD_COMPONENT_OPEN_${name}`);
    assert.deepEqual(Object.keys(component.properties), keys, `PHASE7_DASHBOARD_COMPONENT_KEYS_${name}`);
    assert.deepEqual(component.required, keys.filter((key) => !(optionalKeys[name] ?? []).includes(key)), `PHASE7_DASHBOARD_COMPONENT_NOT_FULLY_REQUIRED_${name}`);
  }
  for (const name of [...Object.keys(closedComponents), "ActivityKind"]) {
    assert.equal(JSON.stringify(schemas[name]).includes('"pattern"'), false, `PHASE7_DASHBOARD_COMPONENT_PATTERNED_${name}`);
  }

  assert.equal(schemas.ActivityKind?.type, "string", "PHASE7_DASHBOARD_ACTIVITY_KIND_TYPE");
  assert.deepEqual(schemas.ActivityKind?.enum, [...ACTIVITY_KINDS], "PHASE7_DASHBOARD_ACTIVITY_KINDS_DIVERGE_FROM_THE_SERVER");

  assert.deepEqual(schemas.DashboardSummaryResponse.properties.data, ref("DashboardSummary"), "PHASE7_DASHBOARD_RESPONSE_DATA");
  assert.deepEqual(schemas.DashboardSummary.properties, {
    today: { type: "string", format: "date" },
    dueSoonWindowDays: { type: "integer", minimum: 1 },
    reviewQueue: ref("DashboardReviewQueue"),
    riskExposure: ref("DashboardRiskExposure"),
    highCriticalRisks: ref("DashboardHighCriticalRisks"),
    treatmentsDue: ref("DashboardTreatmentsDue"),
    recentActivity: ref("DashboardRecentActivity"),
    // Phase 20 (20-11; D-22): the Home's exposure by type, four rows of three counts.
    exposureByAssessmentType: schemas.DashboardSummary.properties.exposureByAssessmentType,
    // Phase 21 (21-15; D-21; 07 D-34): null when its own read failed.
    failedAiRuns: { anyOf: [ref("DashboardFailedAiRuns"), { type: "null" }] },
    // Phase 21 (21-15; D-12; 07 D-34): null when its own read failed.
    queueAgeing: { anyOf: [ref("DashboardQueueAgeing"), { type: "null" }] },
    // Phase 21 (21-15; D-20; 07 D-34): null when its own read failed.
    reviewsDue: { anyOf: [ref("DashboardReviewsDue"), { type: "null" }] },
  }, "PHASE7_DASHBOARD_SUMMARY");
  assert.deepEqual(schemas.DashboardFailedAiRuns.properties, { count, windowStart: { type: "string", format: "date-time" } }, "PHASE21_DASHBOARD_FAILED_AI_RUNS");
  assert.deepEqual(schemas.DashboardQueueAgeing.properties, {
    recordedFrom: { type: ["string", "null"], format: "date" },
    predatingOpen: count,
    team: ref("AgeingTable"),
    yours: ref("AgeingTable"),
  }, "PHASE21_DASHBOARD_QUEUE_AGEING");
  assert.deepEqual(schemas.DashboardReviewsDue.properties, { overdue: count, dueSoon: count, notConfirmed: count, reviewerMissing: count }, "PHASE21_DASHBOARD_REVIEWS_DUE");
  assert.deepEqual(schemas.DashboardSummary.properties.exposureByAssessmentType.items.required, ["assessmentType", "critical", "high", "all"], "PHASE20_DASHBOARD_EXPOSURE_BY_TYPE");
  // D-40 to D-42 (11-16): exposure is three rating counts on the one published RatingCounts shape.
  assert.deepEqual(schemas.DashboardRiskExposure.properties, {
    released: ref("RatingCounts"),
    releasedAccepted: ref("RatingCounts"),
    underAssessment: ref("RatingCounts"),
  }, "PHASE11_DASHBOARD_RISK_EXPOSURE");
  for (const name of ["DashboardReviewQueue", "DashboardReviewQueueMine", "DashboardTreatmentsDue"]) {
    for (const [key, value] of Object.entries(schemas[name].properties)) {
      // Phase 13 (D-15): the review queue's one non-count is the viewer's own block, a closed component of counts.
      const expected = name === "DashboardReviewQueue" && key === "mine" ? ref("DashboardReviewQueueMine") : count;
      assert.deepEqual(value, expected, `PHASE7_DASHBOARD_COUNT_SHAPE_${name}_${key}`);
    }
  }
  assert.deepEqual(schemas.DashboardHighCriticalRisks.properties, {
    rows: { type: "array", items: ref("DashboardRiskRow"), maxItems: DASHBOARD_WIDGET_ROW_LIMIT },
    total: count,
    truncated: { type: "boolean" },
  }, "PHASE7_DASHBOARD_HIGH_CRITICAL_RISKS");
  assert.deepEqual(schemas.DashboardRiskRow.properties, {
    documentId: { type: "string", minLength: 1, maxLength: 255 },
    riskNumber: { type: "string", minLength: 1, maxLength: 255 },
    riskStatement: { type: ["string", "null"] },
    residualRating: { type: "string", enum: [...HIGH_CRITICAL_RATINGS] },
    targetDate: { type: ["string", "null"], format: "date" },
    treatmentDueState: ref("TreatmentDueState"),
    governingDate: { type: ["string", "null"], format: "date" },
  }, "PHASE7_DASHBOARD_RISK_ROW");
  // Phase 21 (21-15; ruling 17): the follow-up amendment's items 1 and 2 as published. No digest constrains the wording (the
  // 21 strip restores the base's), so it is pinned here, positively.
  assert.ok(String(summary.description).includes("with treatmentAction=Accept and decisionReview=confirmed for the accepted counts"), "PHASE21_DASHBOARD_SUMMARY_CONFIRMED");
  assert.ok(String(schemas.DashboardRiskExposure.description).includes("releasedAccepted counts the confirmed acceptances"), "PHASE21_DASHBOARD_EXPOSURE_CONFIRMED");
  assert.ok(String(schemas.DashboardRiskExposure.description).includes("(with treatmentAction=Accept and decisionReview=confirmed for releasedAccepted)"), "PHASE21_DASHBOARD_EXPOSURE_CONFIRMED_LIST");
  assert.ok(String(schemas.DashboardHighCriticalRisks.description).includes("then governing date ascending (the treatment resolve date where recorded, else the target date)"), "PHASE21_DASHBOARD_HIGH_CRITICAL_ORDER");
  assert.deepEqual(schemas.DashboardRecentActivity.properties, {
    rows: { type: "array", items: ref("ActivityItem"), maxItems: RECENT_ACTIVITY_LIMIT },
    truncated: { type: "boolean" },
  }, "PHASE7_DASHBOARD_RECENT_ACTIVITY");
  assert.deepEqual(schemas.ActivityItem.properties, {
    kind: ref("ActivityKind"),
    recordType: { type: "string", enum: [...ACTIVITY_RECORD_TYPES] },
    documentId: { type: "string", minLength: 1, maxLength: 255 },
    identifier: { type: ["string", "null"], minLength: 1, maxLength: 255 },
    title: { type: ["string", "null"] },
    actorDisplayName: { type: ["string", "null"] },
    occurredAt: { type: "string", format: "date-time" },
  }, "PHASE7_DASHBOARD_ACTIVITY_ITEM");

  // D-06: the dashboard's report and alert reads stay catalogued and unserved.
  assert.equal(specification.paths?.["/v1/dashboard/reports"], undefined, "PHASE7_DASHBOARD_REPORTS_PUBLISHED");
  assert.equal(specification.paths?.["/v1/dashboard/alerts"], undefined, "PHASE7_DASHBOARD_ALERTS_PUBLISHED");

  assert.ok(generatedSchema.includes('"/v1/dashboard/summary": {'), "PHASE7_DASHBOARD_GENERATED_PATH");
  assert.ok(generatedSchema.includes('get: operations["analyst-insights/get-dashboard-summary"];'), "PHASE7_DASHBOARD_GENERATED_OPERATION");
  assert.ok(generatedSchema.includes("DashboardSummaryResponse: {"), "PHASE7_DASHBOARD_GENERATED_RESPONSE");
  assert.ok(
    generatedSchema.includes(`ActivityKind: ${ACTIVITY_KINDS.map((kind) => `"${kind}"`).join(" | ")};`),
    "PHASE7_DASHBOARD_ACTIVITY_KIND_GENERATED_UNION",
  );
});

/*
 * Phase 12 D-24, D-25, D-32 and D-33: draft generation, its job read and its retry, the AI run read and the proposal
 * decision operation are each held by a human Security Analyst-only Function, and the service agent holds no
 * assessment-request grant.
 */
const assessmentDraftRoutes = [
  { method: "post", path: "/v1/questionnaires/{questionnaireId}/generate_assessment", functionId: "function.assessment_draft.generate_api", functionApiId: "function.assessment_draft.generate_api.api.01" },
  { method: "get", path: "/v1/assessment_draft_jobs/{jobId}", functionId: "function.assessment_draft.job_read_api", functionApiId: "function.assessment_draft.job_read_api.api.01" },
  { method: "post", path: "/v1/assessment_draft_jobs/{jobId}/retry", functionId: "function.assessment_draft.retry_api", functionApiId: "function.assessment_draft.retry_api.api.01" },
  { method: "get", path: "/v1/ai_runs/{runId}", functionId: "function.ai_runs.read_api", functionApiId: "function.ai_runs.read_api.api.01" },
  { method: "post", path: "/v1/risk_assessments/{assessmentId}/ai_proposal_decisions", functionId: "function.ai_proposals.decide_api", functionApiId: "function.ai_proposals.decide_api.api.01" },
] as const;

test("Phase 12 draft generation, the AI run read and the proposal decisions are human Security Analyst-only, and the agent holds no request grant", () => {
  const authoritativePath = path.join(repositoryDir, "docs", "references", catalogueFilename);
  const bootstrapPath = path.join(appDir, "src", "bootstrap", catalogueFilename);
  assert.equal(Buffer.compare(readFileSync(authoritativePath), readFileSync(bootstrapPath)), 0, "PHASE12_CATALOGUE_BYTE_DRIFT");
  const catalogue = parseJsonFile(authoritativePath, "PHASE12_CATALOGUE_PARSE");
  // IN-108: the Phase 12 note records the decision Function the catalogue holds as done, not as a later plan's work.
  const phase12Notes = catalogue.designNotes.filter((note: string) => note.startsWith("Phase 12 "));
  assert.equal(phase12Notes.length, 1, "PHASE12_DESIGN_NOTE_COUNT");
  assert.ok(phase12Notes[0].includes("function.ai_proposals.decide_api"), "PHASE12_DESIGN_NOTE_DECISION_FUNCTION");
  assert.doesNotMatch(phase12Notes[0], /gets its own Function|in plan 12-12/, "PHASE12_DESIGN_NOTE_FUTURE_TENSE");
  const specification = parseJsonFile(path.join(repositoryDir, "docs", "references", "specification.json"), "PHASE12_SPECIFICATION_PARSE");
  for (const route of assessmentDraftRoutes) {
    const catalogueUrl = `${route.method.toUpperCase()}:/api${route.path}`;
    const functions = catalogue.functions.filter((entry: JsonObject) => entry.id === route.functionId);
    assert.equal(functions.length, 1, `PHASE12_FUNCTION_MISSING_${route.functionId}`);
    assert.deepEqual(functions[0].roleIds, ["role.security_analyst"], `PHASE12_ROLE_SCOPE_${route.functionId}`);
    assert.equal("menuPath" in functions[0], false, `PHASE12_MENU_PATH_${route.functionId}`);
    assert.deepEqual(catalogue.functionApis.filter((entry: JsonObject) => entry.url === catalogueUrl).map((entry: JsonObject) => [entry.id, entry.functionId]), [[route.functionApiId, route.functionId]], `PHASE12_FUNCTION_API_${catalogueUrl}`);
    assert.ok(effectiveOperations(catalogue, "role.security_analyst").has(catalogueUrl), `PHASE12_ANALYST_GRANT_${catalogueUrl}`);
    assert.ok(!effectiveOperations(catalogue, "role.security_analyst_agent").has(catalogueUrl), `PHASE12_AGENT_GRANT_${catalogueUrl}`);
    assert.ok(operation(specification, route.path, route.method), `PHASE12_CONTRACT_MISSING_${route.path}`);
  }
  for (const id of ["function.questionnaires.questionnaire_details.api.05", "function.risk_assessments.risk_assessment_details.api.09", "function.risk_assessments.risk_assessment_details.api.10"]) {
    assert.equal(JSON.stringify(catalogue).includes(`"${id}"`), false, `PHASE12_MOVED_ID_REMAINS_${id}`);
  }
  const agent = catalogue.roles.find((entry: JsonObject) => entry.id === "role.security_analyst_agent");
  assert.ok(agent, "PHASE12_AGENT_ROLE_MISSING");
  for (const functionId of ["function.risk_assessment_requests.core_api", "function.risk_assessment_requests.delete_api", "function.risk_assessment_requests.reference_data_api"]) {
    assert.equal(agent.functionIds.includes(functionId), false, `PHASE12_AGENT_STILL_HOLDS_${functionId}`);
    const fn = catalogue.functions.find((entry: JsonObject) => entry.id === functionId);
    assert.equal(fn.roleIds.includes("role.security_analyst_agent"), false, `PHASE12_FUNCTION_STILL_GRANTS_AGENT_${functionId}`);
  }
  for (const functionId of ["function.risk_assessment_requests.core_api", "function.risk_assessment_requests.reference_data_api"]) {
    assert.ok(catalogue.functions.find((entry: JsonObject) => entry.id === functionId).roleIds.includes("role.requestor"), `PHASE12_REQUESTOR_LOST_${functionId}`);
  }
  // 22-16 (Phase 22 D-09; reverses 12 D-33 and 16 D-44 in part): the role review withdrew every explicit grant, so the
  // agent's role holds no Function and no Function lists it; a holder keeps only the Requestor birthright.
  assert.deepEqual(agent.functionIds, [], "PHASE22_AGENT_HOLDS_A_FUNCTION");
  assert.deepEqual(catalogue.functions.filter((entry: JsonObject) => (entry.roleIds ?? []).includes("role.security_analyst_agent")).map((entry: JsonObject) => entry.id),
    [], "PHASE22_FUNCTION_STILL_GRANTS_AGENT");
});

/*
 * Phase 15 (D-02, D-31, C-1): the questionnaire AI operations are each held by a human Security Analyst-only,
 * API-only Function, granted both ways (the Function's roleIds and role.security_analyst's functionIds), and no other
 * role holds them.
 */
const questionnaireAiRoutes = [
  { method: "get", path: "/v1/questionnaires/{questionnaireId}/ai_proposals", functionId: "function.questionnaire_ai.proposals_read_api", functionApiId: "function.questionnaire_ai.proposals_read_api.api.01" },
  { method: "post", path: "/v1/questionnaires/{questionnaireId}/ai_proposals", functionId: "function.questionnaire_ai.propose_api", functionApiId: "function.questionnaire_ai.propose_api.api.01" },
  { method: "post", path: "/v1/questionnaires/{questionnaireId}/questions/{questionId}/rewrite", functionId: "function.questionnaire_ai.propose_api", functionApiId: "function.questionnaire_ai.propose_api.api.02" },
  { method: "get", path: "/v1/questionnaire_proposal_jobs/{jobId}", functionId: "function.questionnaire_ai.job_read_api", functionApiId: "function.questionnaire_ai.job_read_api.api.01" },
  { method: "post", path: "/v1/questionnaire_proposal_jobs/{jobId}/retry", functionId: "function.questionnaire_ai.retry_api", functionApiId: "function.questionnaire_ai.retry_api.api.01" },
  { method: "post", path: "/v1/questionnaires/{questionnaireId}/ai_proposal_decisions", functionId: "function.questionnaire_ai.decide_api", functionApiId: "function.questionnaire_ai.decide_api.api.01" },
] as const;

test("Phase 15 questionnaire AI operations are human Security Analyst-only, granted both ways, and published in the contract", () => {
  const authoritativePath = path.join(repositoryDir, "docs", "references", catalogueFilename);
  const bootstrapPath = path.join(appDir, "src", "bootstrap", catalogueFilename);
  assert.equal(Buffer.compare(readFileSync(authoritativePath), readFileSync(bootstrapPath)), 0, "PHASE15_CATALOGUE_BYTE_DRIFT");
  const catalogue = parseJsonFile(authoritativePath, "PHASE15_CATALOGUE_PARSE");
  const specification = parseJsonFile(path.join(repositoryDir, "docs", "references", "specification.json"), "PHASE15_SPECIFICATION_PARSE");
  const analyst = catalogue.roles.find((entry: JsonObject) => entry.id === "role.security_analyst");
  for (const route of questionnaireAiRoutes) {
    const catalogueUrl = `${route.method.toUpperCase()}:/api${route.path}`;
    const functions = catalogue.functions.filter((entry: JsonObject) => entry.id === route.functionId);
    assert.equal(functions.length, 1, `PHASE15_FUNCTION_MISSING_${route.functionId}`);
    assert.deepEqual(functions[0].roleIds, ["role.security_analyst"], `PHASE15_ROLE_SCOPE_${route.functionId}`);
    assert.equal("menuPath" in functions[0], false, `PHASE15_MENU_PATH_${route.functionId}`);
    assert.ok(analyst.functionIds.includes(route.functionId), `PHASE15_ANALYST_FUNCTION_IDS_${route.functionId}`);
    for (const role of catalogue.roles) {
      if (role.id !== "role.security_analyst") assert.equal(role.functionIds.includes(route.functionId), false, `PHASE15_OTHER_ROLE_${role.id}_${route.functionId}`);
    }
    assert.deepEqual(catalogue.functionApis.filter((entry: JsonObject) => entry.url === catalogueUrl).map((entry: JsonObject) => [entry.id, entry.functionId]), [[route.functionApiId, route.functionId]], `PHASE15_FUNCTION_API_${catalogueUrl}`);
    assert.ok(effectiveOperations(catalogue, "role.security_analyst").has(catalogueUrl), `PHASE15_ANALYST_GRANT_${catalogueUrl}`);
    assert.ok(!effectiveOperations(catalogue, "role.security_analyst_agent").has(catalogueUrl), `PHASE15_AGENT_GRANT_${catalogueUrl}`);
    assert.ok(!effectiveOperations(catalogue, "role.requestor").has(catalogueUrl), `PHASE15_REQUESTOR_GRANT_${catalogueUrl}`);
    assert.ok(operation(specification, route.path, route.method), `PHASE15_CONTRACT_MISSING_${route.path}`);
  }
  const notes = catalogue.designNotes.filter((note: string) => note.startsWith("Phase 15 "));
  assert.equal(notes.length, 1, "PHASE15_DESIGN_NOTE_COUNT");
});

/*
 * Phase 16 (D-43, D-21; the approved record "Operations, Functions and Reasons"): withdrawing and reinstating Risks
 * and reading a Risk's history are each held by a human Security Analyst-only, API-only Function, granted both ways
 * (the Function's roleIds and role.security_analyst's functionIds), and no other role holds them.
 */
const riskCurationRoutes = [
  { method: "post", path: "/v1/risk_assessments/{assessmentId}/risk_withdrawals", operationId: "risk-curation/withdraw-risks", functionId: "function.risk_curation.withdraw_api", functionApiId: "function.risk_curation.withdraw_api.api.01" },
  { method: "post", path: "/v1/risk_assessments/{assessmentId}/risk_reinstatements", operationId: "risk-curation/reinstate-risks", functionId: "function.risk_curation.withdraw_api", functionApiId: "function.risk_curation.withdraw_api.api.02" },
  { method: "get", path: "/v1/risks/{riskId}/history", operationId: "risk-curation/get-risk-history", functionId: "function.risk_curation.history_read_api", functionApiId: "function.risk_curation.history_read_api.api.01" },
] as const;

test("Phase 16 risk curation operations are human Security Analyst-only, API-only, granted both ways, and published in the contract", () => {
  const authoritativePath = path.join(repositoryDir, "docs", "references", catalogueFilename);
  const bootstrapPath = path.join(appDir, "src", "bootstrap", catalogueFilename);
  assert.equal(Buffer.compare(readFileSync(authoritativePath), readFileSync(bootstrapPath)), 0, "PHASE16_CATALOGUE_BYTE_DRIFT");
  const catalogue = parseJsonFile(authoritativePath, "PHASE16_CATALOGUE_PARSE");
  const specification = parseJsonFile(path.join(repositoryDir, "docs", "references", "specification.json"), "PHASE16_SPECIFICATION_PARSE");
  const analyst = catalogue.roles.find((entry: JsonObject) => entry.id === "role.security_analyst");
  for (const route of riskCurationRoutes) {
    const catalogueUrl = `${route.method.toUpperCase()}:/api${route.path}`;
    const functions = catalogue.functions.filter((entry: JsonObject) => entry.id === route.functionId);
    assert.equal(functions.length, 1, `PHASE16_FUNCTION_MISSING_${route.functionId}`);
    assert.deepEqual(functions[0].roleIds, ["role.security_analyst"], `PHASE16_ROLE_SCOPE_${route.functionId}`);
    assert.equal("menuPath" in functions[0], false, `PHASE16_MENU_PATH_${route.functionId}`);
    assert.match(functions[0].description, /^Human analyst-only .*This API-only Function intentionally has no menuPath\.$/, `PHASE16_FUNCTION_DESCRIPTION_${route.functionId}`);
    assert.ok(analyst.functionIds.includes(route.functionId), `PHASE16_ANALYST_FUNCTION_IDS_${route.functionId}`);
    for (const role of catalogue.roles) {
      if (role.id !== "role.security_analyst") assert.equal(role.functionIds.includes(route.functionId), false, `PHASE16_OTHER_ROLE_${role.id}_${route.functionId}`);
    }
    assert.deepEqual(catalogue.functionApis.filter((entry: JsonObject) => entry.url === catalogueUrl).map((entry: JsonObject) => [entry.id, entry.functionId]), [[route.functionApiId, route.functionId]], `PHASE16_FUNCTION_API_${catalogueUrl}`);
    assert.ok(effectiveOperations(catalogue, "role.security_analyst").has(catalogueUrl), `PHASE16_ANALYST_GRANT_${catalogueUrl}`);
    assert.ok(!effectiveOperations(catalogue, "role.security_analyst_agent").has(catalogueUrl), `PHASE16_AGENT_GRANT_${catalogueUrl}`);
    assert.ok(!effectiveOperations(catalogue, "role.requestor").has(catalogueUrl), `PHASE16_REQUESTOR_GRANT_${catalogueUrl}`);
    const documented = operation(specification, route.path, route.method);
    assert.equal(documented.operationId, route.operationId, `PHASE16_OPERATION_ID_${route.path}`);
    assert.deepEqual(documented.tags, ["risk-curation"], `PHASE16_TAG_${route.path}`);
    for (const status of ["400", "403", "404", "409"]) {
      assert.ok(documented.responses?.[status], `PHASE16_RESPONSE_${status}_${route.path}`);
    }
  }
  // One design note records the curation Functions and that no route deletes a Risk (D-16).
  const notes = catalogue.designNotes.filter((note: string) => note.startsWith("Phase 16 "));
  assert.equal(notes.length, 1, "PHASE16_DESIGN_NOTE_COUNT");
  for (const functionId of ["function.risk_curation.withdraw_api", "function.risk_curation.history_read_api"]) {
    assert.ok(notes[0].includes(functionId), `PHASE16_DESIGN_NOTE_NAMES_${functionId}`);
  }
  assert.match(notes[0], /no route deletes a Risk/, "PHASE16_DESIGN_NOTE_NO_DELETE");
});

/*
 * Phase 16 (D-26, D-41, D-43; 16-09): asking the AI to suggest more risks or rewrite one, following and retrying its job
 * and reading the assessment's AI proposals are each held by a human Security Analyst-only, API-only Function, granted
 * both ways, and no other role holds them. The one Phase 16 design note names them and that a requesting analyst is
 * refused by record (G-1).
 */
const riskAiProposalRoutes = [
  { method: "post", path: "/v1/risk_assessments/{assessmentId}/risk_suggestions", operationId: "risk-ai-proposals/start-risk-suggestions", functionId: "function.risk_ai_proposals.propose_api", functionApiId: "function.risk_ai_proposals.propose_api.api.01" },
  { method: "post", path: "/v1/risks/{riskId}/rewrite", operationId: "risk-ai-proposals/start-risk-rewrite", functionId: "function.risk_ai_proposals.propose_api", functionApiId: "function.risk_ai_proposals.propose_api.api.02" },
  { method: "get", path: "/v1/risk_proposal_jobs/{jobId}", operationId: "risk-ai-proposals/get-risk-proposal-job", functionId: "function.risk_ai_proposals.job_read_api", functionApiId: "function.risk_ai_proposals.job_read_api.api.01" },
  { method: "post", path: "/v1/risk_proposal_jobs/{jobId}/retry", operationId: "risk-ai-proposals/retry-risk-proposal-job", functionId: "function.risk_ai_proposals.retry_api", functionApiId: "function.risk_ai_proposals.retry_api.api.01" },
  { method: "get", path: "/v1/risk_assessments/{assessmentId}/ai_proposals", operationId: "risk-ai-proposals/list-risk-ai-proposals", functionId: "function.risk_ai_proposals.proposals_read_api", functionApiId: "function.risk_ai_proposals.proposals_read_api.api.01" },
] as const;

test("Phase 16 risk AI proposal operations are human Security Analyst-only, API-only, granted both ways, and published in the contract", () => {
  const authoritativePath = path.join(repositoryDir, "docs", "references", catalogueFilename);
  const bootstrapPath = path.join(appDir, "src", "bootstrap", catalogueFilename);
  assert.equal(Buffer.compare(readFileSync(authoritativePath), readFileSync(bootstrapPath)), 0, "PHASE16_AI_CATALOGUE_BYTE_DRIFT");
  const catalogue = parseJsonFile(authoritativePath, "PHASE16_AI_CATALOGUE_PARSE");
  const specification = parseJsonFile(path.join(repositoryDir, "docs", "references", "specification.json"), "PHASE16_AI_SPECIFICATION_PARSE");
  const analyst = catalogue.roles.find((entry: JsonObject) => entry.id === "role.security_analyst");
  for (const route of riskAiProposalRoutes) {
    const catalogueUrl = `${route.method.toUpperCase()}:/api${route.path}`;
    const functions = catalogue.functions.filter((entry: JsonObject) => entry.id === route.functionId);
    assert.equal(functions.length, 1, `PHASE16_AI_FUNCTION_MISSING_${route.functionId}`);
    assert.deepEqual(functions[0].roleIds, ["role.security_analyst"], `PHASE16_AI_ROLE_SCOPE_${route.functionId}`);
    assert.equal("menuPath" in functions[0], false, `PHASE16_AI_MENU_PATH_${route.functionId}`);
    assert.match(functions[0].description, /^Human analyst-only .*This API-only Function intentionally has no menuPath\.$/, `PHASE16_AI_FUNCTION_DESCRIPTION_${route.functionId}`);
    assert.ok(analyst.functionIds.includes(route.functionId), `PHASE16_AI_ANALYST_FUNCTION_IDS_${route.functionId}`);
    for (const role of catalogue.roles) {
      if (role.id !== "role.security_analyst") assert.equal(role.functionIds.includes(route.functionId), false, `PHASE16_AI_OTHER_ROLE_${role.id}_${route.functionId}`);
    }
    assert.deepEqual(catalogue.functionApis.filter((entry: JsonObject) => entry.url === catalogueUrl).map((entry: JsonObject) => [entry.id, entry.functionId]), [[route.functionApiId, route.functionId]], `PHASE16_AI_FUNCTION_API_${catalogueUrl}`);
    assert.ok(effectiveOperations(catalogue, "role.security_analyst").has(catalogueUrl), `PHASE16_AI_ANALYST_GRANT_${catalogueUrl}`);
    assert.ok(!effectiveOperations(catalogue, "role.security_analyst_agent").has(catalogueUrl), `PHASE16_AI_AGENT_GRANT_${catalogueUrl}`);
    assert.ok(!effectiveOperations(catalogue, "role.requestor").has(catalogueUrl), `PHASE16_AI_REQUESTOR_GRANT_${catalogueUrl}`);
    const documented = operation(specification, route.path, route.method);
    assert.equal(documented.operationId, route.operationId, `PHASE16_AI_OPERATION_ID_${route.path}`);
    assert.deepEqual(documented.tags, ["risk-ai-proposals"], `PHASE16_AI_TAG_${route.path}`);
    for (const status of ["400", "403", "404", "409"]) {
      const declared = documented.responses?.[status];
      const response = typeof declared?.$ref === "string" ? specification.components.responses[declared.$ref.replace("#/components/responses/", "")] : declared;
      assert.equal(response?.content?.["application/json"]?.schema?.$ref, "#/components/schemas/AssessmentWorkflowErrorResponse", `PHASE16_AI_RESPONSE_${status}_${route.path}`);
    }
  }
  const notes = catalogue.designNotes.filter((note: string) => note.startsWith("Phase 16 "));
  assert.equal(notes.length, 1, "PHASE16_AI_DESIGN_NOTE_COUNT");
  for (const route of riskAiProposalRoutes) assert.ok(notes[0].includes(route.functionId), `PHASE16_AI_DESIGN_NOTE_NAMES_${route.functionId}`);
  assert.match(notes[0], /requesting analyst is refused by record with OWN_REQUEST \(G-1\)/, "PHASE16_AI_DESIGN_NOTE_OWN_REQUEST");
});

/*
 * Phase 13 (D-02, D-30, G-1): the request assignment operation is held by its own human Security Analyst-only
 * Function, granted both ways (the Function's roleIds and the role's functionIds, which the bootstrap seeds from),
 * and neither the Requestor birthright nor the service agent holds it.
 */
test("Phase 13 request assignment is held by one human Security Analyst-only Function and published in the contract", () => {
  const authoritativePath = path.join(repositoryDir, "docs", "references", catalogueFilename);
  const bootstrapPath = path.join(appDir, "src", "bootstrap", catalogueFilename);
  assert.equal(Buffer.compare(readFileSync(authoritativePath), readFileSync(bootstrapPath)), 0, "PHASE13_CATALOGUE_BYTE_DRIFT");
  const catalogue = parseJsonFile(authoritativePath, "PHASE13_CATALOGUE_PARSE");
  const functionId = "function.risk_assessment_requests.assignment_api";
  const catalogueUrl = "PUT:/api/v1/assessment_requests/{requestId}/assignee";
  const functions = catalogue.functions.filter((entry: JsonObject) => entry.id === functionId);
  assert.equal(functions.length, 1, "PHASE13_ASSIGNMENT_FUNCTION_MISSING");
  assert.deepEqual(functions[0].roleIds, ["role.security_analyst"], "PHASE13_ASSIGNMENT_ROLE_SCOPE");
  assert.equal("menuPath" in functions[0], false, "PHASE13_ASSIGNMENT_MENU_PATH");
  assert.deepEqual(catalogue.functionApis.filter((entry: JsonObject) => entry.url === catalogueUrl).map((entry: JsonObject) => [entry.id, entry.functionId]),
    [[`${functionId}.api.01`, functionId]], "PHASE13_ASSIGNMENT_FUNCTION_API");
  assert.ok(effectiveOperations(catalogue, "role.security_analyst").has(catalogueUrl), "PHASE13_ANALYST_ASSIGNMENT_GRANT");
  for (const roleId of ["role.requestor", "role.security_analyst_agent"]) {
    assert.ok(!effectiveOperations(catalogue, roleId).has(catalogueUrl), `PHASE13_ASSIGNMENT_GRANT_${roleId}`);
    assert.equal(catalogue.roles.find((entry: JsonObject) => entry.id === roleId).functionIds.includes(functionId), false, `PHASE13_ASSIGNMENT_FUNCTION_${roleId}`);
  }
  const phase13Notes = catalogue.designNotes.filter((note: string) => note.startsWith("Phase 13 "));
  assert.equal(phase13Notes.length, 1, "PHASE13_DESIGN_NOTE_COUNT");
  assert.ok(phase13Notes[0].includes(functionId), "PHASE13_DESIGN_NOTE_ASSIGNMENT_FUNCTION");

  const specification = parseJsonFile(path.join(repositoryDir, "docs", "references", "specification.json"), "PHASE13_SPECIFICATION_PARSE");
  const operationValue = operation(specification, "/v1/assessment_requests/{requestId}/assignee", "put");
  assert.equal(operationValue.operationId, "assessment-workflow/put-assessment-request-assignee", "PHASE13_ASSIGNMENT_OPERATION_ID");
  assert.equal(operationValue.requestBody.content["application/json"].schema.$ref, "#/components/schemas/AssessmentRequestAssigneeChangeRequest", "PHASE13_ASSIGNMENT_REQUEST_BODY");
  assert.equal(responseSchema(operationValue).$ref, "#/components/schemas/AssessmentRequestAssignmentResponse", "PHASE13_ASSIGNMENT_RESPONSE");
  for (const status of ["400", "403", "404", "409"]) assert.ok(operationValue.responses[status], `PHASE13_ASSIGNMENT_${status}_RESPONSE`);
  const generatedSchema = readFileSync(path.join(repositoryDir, "apps", "csrm", "src", "lib", "api", "generated", "schema.d.ts"), "utf8");
  assert.ok(generatedSchema.includes('"/v1/assessment_requests/{requestId}/assignee": {'), "PHASE13_ASSIGNMENT_GENERATED_PATH");
  assert.ok(generatedSchema.includes('put: operations["assessment-workflow/put-assessment-request-assignee"];'), "PHASE13_ASSIGNMENT_GENERATED_OPERATION");
});

/*
 * Phase 13 (D-02, D-06, D-30): the eligible-analyst read is the assignment Function's second FunctionApi, so the
 * human Security Analyst alone holds it, and the contract publishes it with a closed, bounded list of people.
 */
test("Phase 13 eligible-analyst read is held by the assignment Function alone and published as a closed list of at most 50 people", () => {
  const authoritativePath = path.join(repositoryDir, "docs", "references", catalogueFilename);
  const bootstrapPath = path.join(appDir, "src", "bootstrap", catalogueFilename);
  assert.equal(Buffer.compare(readFileSync(authoritativePath), readFileSync(bootstrapPath)), 0, "PHASE13_ASSIGNABLE_CATALOGUE_BYTE_DRIFT");
  const catalogue = parseJsonFile(authoritativePath, "PHASE13_ASSIGNABLE_CATALOGUE_PARSE");
  const functionId = "function.risk_assessment_requests.assignment_api";
  const catalogueUrl = "GET:/api/v1/assessment_requests/{requestId}/assignable_analysts";
  const assignmentFunction = catalogue.functions.find((entry: JsonObject) => entry.id === functionId);
  assert.ok(assignmentFunction, "PHASE13_ASSIGNABLE_FUNCTION_MISSING");
  assert.deepEqual(assignmentFunction.functionApiIds, [`${functionId}.api.01`, `${functionId}.api.02`], "PHASE13_ASSIGNABLE_FUNCTION_API_IDS");
  const functionApis = catalogue.functionApis.filter((entry: JsonObject) => entry.url === catalogueUrl);
  assert.deepEqual(functionApis.map((entry: JsonObject) => [entry.id, entry.functionId]), [[`${functionId}.api.02`, functionId]], "PHASE13_ASSIGNABLE_FUNCTION_API");
  assert.deepEqual(functionApis[0].sourceEntities, ["CsrmAssessmentRequest", "IdamBoxUser"], "PHASE13_ASSIGNABLE_SOURCE_ENTITIES");
  assert.ok(effectiveOperations(catalogue, "role.security_analyst").has(catalogueUrl), "PHASE13_ANALYST_ASSIGNABLE_GRANT");
  for (const roleId of ["role.requestor", "role.security_analyst_agent"]) {
    assert.ok(!effectiveOperations(catalogue, roleId).has(catalogueUrl), `PHASE13_ASSIGNABLE_GRANT_${roleId}`);
  }

  const specification = parseJsonFile(path.join(repositoryDir, "docs", "references", "specification.json"), "PHASE13_ASSIGNABLE_SPECIFICATION_PARSE");
  const operationValue = operation(specification, "/v1/assessment_requests/{requestId}/assignable_analysts", "get");
  assert.equal(operationValue.operationId, "assessment-workflow/get-assignable-analysts", "PHASE13_ASSIGNABLE_OPERATION_ID");
  assert.deepEqual(operationValue.tags, ["assessment-workflow"], "PHASE13_ASSIGNABLE_TAGS");
  const search = parameter(operationValue, "q");
  assert.equal(search?.in, "query", "PHASE13_ASSIGNABLE_QUERY_IN");
  assert.equal(search?.required, false, "PHASE13_ASSIGNABLE_QUERY_REQUIRED");
  assert.deepEqual([search?.schema?.minLength, search?.schema?.maxLength], [1, 100], "PHASE13_ASSIGNABLE_QUERY_BOUNDS");
  assert.equal(responseSchema(operationValue).$ref, "#/components/schemas/AssignableAnalystListResponse", "PHASE13_ASSIGNABLE_RESPONSE");
  for (const status of ["400", "403", "404", "409"]) assert.ok(operationValue.responses[status], `PHASE13_ASSIGNABLE_${status}_RESPONSE`);
  const list = specification.components.schemas.AssignableAnalystListResponse;
  assert.equal(list.additionalProperties, false, "PHASE13_ASSIGNABLE_LIST_CLOSED");
  assert.deepEqual(list.required, ["data"], "PHASE13_ASSIGNABLE_LIST_REQUIRED");
  assert.equal(list.properties.data.maxItems, 50, "PHASE13_ASSIGNABLE_LIST_BOUND");
  assert.equal(list.properties.data.items.$ref, "#/components/schemas/ActiveUserSummary", "PHASE13_ASSIGNABLE_LIST_ITEMS");
  const generatedSchema = readFileSync(path.join(repositoryDir, "apps", "csrm", "src", "lib", "api", "generated", "schema.d.ts"), "utf8");
  assert.ok(generatedSchema.includes('"/v1/assessment_requests/{requestId}/assignable_analysts": {'), "PHASE13_ASSIGNABLE_GENERATED_PATH");
  assert.ok(generatedSchema.includes('get: operations["assessment-workflow/get-assignable-analysts"];'), "PHASE13_ASSIGNABLE_GENERATED_OPERATION");
});

/*
 * Phase 13 (D-02, D-30): request notes are held by one API-only Function granted both ways to the Security Analyst
 * and the Requestor, never to the Security Analyst Agent, and published closed in the contract. Design note 6 records
 * the notes as Phase 13's collaboration entity.
 */
test("Phase 13 request notes are held by one Function granted to the Security Analyst and the Requestor alone and published closed", () => {
  const authoritativePath = path.join(repositoryDir, "docs", "references", catalogueFilename);
  const bootstrapPath = path.join(appDir, "src", "bootstrap", catalogueFilename);
  assert.equal(Buffer.compare(readFileSync(authoritativePath), readFileSync(bootstrapPath)), 0, "PHASE13_NOTES_CATALOGUE_BYTE_DRIFT");
  const catalogue = parseJsonFile(authoritativePath, "PHASE13_NOTES_CATALOGUE_PARSE");
  const functionId = "function.risk_assessment_requests.notes_api";
  const operations = [
    { url: "GET:/api/v1/assessment_requests/{requestId}/notes", id: `${functionId}.api.01`, name: "List Assessment Request Notes" },
    { url: "POST:/api/v1/assessment_requests/{requestId}/notes", id: `${functionId}.api.02`, name: "Add Assessment Request Note" },
    { url: "POST:/api/v1/assessment_requests/{requestId}/notes/read", id: `${functionId}.api.03`, name: "Mark Assessment Request Notes Read" },
  ];
  const functions = catalogue.functions.filter((entry: JsonObject) => entry.id === functionId);
  assert.equal(functions.length, 1, "PHASE13_NOTES_FUNCTION_MISSING");
  assert.equal(functions[0].name, "Assessment Request Notes API", "PHASE13_NOTES_FUNCTION_NAME");
  assert.deepEqual(functions[0].roleIds, ["role.security_analyst", "role.requestor"], "PHASE13_NOTES_ROLE_SCOPE");
  assert.equal("menuPath" in functions[0], false, "PHASE13_NOTES_MENU_PATH");
  assert.deepEqual(functions[0].functionApiIds, operations.map((entry) => entry.id), "PHASE13_NOTES_FUNCTION_API_IDS");
  assert.deepEqual(functions[0].sourceEntities, ["CsrmAssessmentRequest", "CsrmRequestNote", "CsrmRequestNoteReadState"], "PHASE13_NOTES_SOURCE_ENTITIES");
  for (const { url, id, name } of operations) {
    const apis = catalogue.functionApis.filter((entry: JsonObject) => entry.url === url);
    assert.deepEqual(apis.map((entry: JsonObject) => [entry.id, entry.functionId, entry.name]), [[id, functionId, name]], `PHASE13_NOTES_FUNCTION_API_${url}`);
    for (const roleId of ["role.security_analyst", "role.requestor"]) {
      assert.ok(effectiveOperations(catalogue, roleId).has(url), `PHASE13_NOTES_GRANT_${roleId}_${url}`);
    }
    assert.ok(!effectiveOperations(catalogue, "role.security_analyst_agent").has(url), `PHASE13_NOTES_AGENT_GRANT_${url}`);
  }
  for (const roleId of ["role.security_analyst", "role.requestor"]) {
    assert.ok(catalogue.roles.find((entry: JsonObject) => entry.id === roleId).functionIds.includes(functionId), `PHASE13_NOTES_FUNCTION_${roleId}`);
  }
  assert.equal(catalogue.roles.find((entry: JsonObject) => entry.id === "role.security_analyst_agent").functionIds.includes(functionId), false, "PHASE13_NOTES_FUNCTION_AGENT");
  assert.ok(catalogue.designNotes[5].includes("docs/contract-gaps/phase-13-request-notes.md"), "PHASE13_NOTES_DESIGN_NOTE_6");
  assert.ok(catalogue.designNotes[5].includes("COLLAB-03"), "PHASE13_NOTES_DESIGN_NOTE_6_COLLAB_03");

  const specification = parseJsonFile(path.join(repositoryDir, "docs", "references", "specification.json"), "PHASE13_NOTES_SPECIFICATION_PARSE");
  const list = operation(specification, "/v1/assessment_requests/{requestId}/notes", "get");
  const add = operation(specification, "/v1/assessment_requests/{requestId}/notes", "post");
  const read = operation(specification, "/v1/assessment_requests/{requestId}/notes/read", "post");
  assert.deepEqual([list.operationId, add.operationId, read.operationId], [
    "assessment-workflow/list-request-notes",
    "assessment-workflow/add-request-note",
    "assessment-workflow/mark-request-notes-read",
  ], "PHASE13_NOTES_OPERATION_IDS");
  assert.deepEqual([parameter(list, "before")?.schema?.minimum, parameter(list, "limit")?.schema?.minimum, parameter(list, "limit")?.schema?.maximum], [1, 1, 50], "PHASE13_NOTES_LIST_QUERY");
  assert.equal(responseSchema(list).$ref, "#/components/schemas/RequestNoteListResponse", "PHASE13_NOTES_LIST_RESPONSE");
  assert.equal(add.requestBody.content["application/json"].schema.$ref, "#/components/schemas/RequestNoteCreateRequest", "PHASE13_NOTES_ADD_BODY");
  assert.equal(responseSchema(add).$ref, "#/components/schemas/RequestNoteResponse", "PHASE13_NOTES_ADD_RESPONSE");
  assert.equal(read.requestBody.content["application/json"].schema.$ref, "#/components/schemas/RequestNotesReadRequest", "PHASE13_NOTES_READ_BODY");
  assert.equal(responseSchema(read).$ref, "#/components/schemas/RequestNotesReadResponse", "PHASE13_NOTES_READ_RESPONSE");
  for (const value of [list, add, read]) {
    for (const status of ["400", "403", "404"]) assert.ok(value.responses[status], `PHASE13_NOTES_${status}_RESPONSE_${value.operationId}`);
  }
  assert.ok(add.responses["409"], "PHASE13_NOTES_ADD_409_RESPONSE");
  const schemas = specification.components.schemas;
  for (const name of ["RequestNote", "RequestNoteListMeta", "RequestNoteListResponse", "RequestNoteCreateRequest", "RequestNoteResponse", "RequestNotesReadRequest", "RequestNotesReadState", "RequestNotesReadResponse"]) {
    assert.ok(schemas[name], `PHASE13_NOTES_SCHEMA_MISSING_${name}`);
    assert.equal(schemas[name].additionalProperties, false, `PHASE13_NOTES_SCHEMA_OPEN_${name}`);
  }
  assert.deepEqual(schemas.RequestNotePart.enum, ["requestor", "security-analyst"], "PHASE13_NOTES_PART");
  assert.deepEqual([schemas.RequestNote.properties.body.minLength, schemas.RequestNote.properties.body.maxLength], [1, 5000], "PHASE13_NOTES_BODY_BOUNDS");
  assert.equal(schemas.RequestNoteListResponse.properties.data.maxItems, 50, "PHASE13_NOTES_PAGE_BOUND");
  assert.deepEqual(Object.keys(schemas.RequestNoteCreateRequest.properties.data.properties).sort(), ["body", "changesAiInputs"], "PHASE13_NOTES_CREATE_KEYS");
  assert.deepEqual(Object.keys(schemas.RequestNotesReadRequest.properties.data.properties), ["throughNoteId"], "PHASE13_NOTES_READ_KEYS");
  const generatedSchema = readFileSync(path.join(repositoryDir, "apps", "csrm", "src", "lib", "api", "generated", "schema.d.ts"), "utf8");
  assert.ok(generatedSchema.includes('"/v1/assessment_requests/{requestId}/notes": {'), "PHASE13_NOTES_GENERATED_PATH");
  assert.ok(generatedSchema.includes('"/v1/assessment_requests/{requestId}/notes/read": {'), "PHASE13_NOTES_READ_GENERATED_PATH");
  assert.ok(generatedSchema.includes('get: operations["assessment-workflow/list-request-notes"];'), "PHASE13_NOTES_GENERATED_LIST");
  assert.ok(generatedSchema.includes('post: operations["assessment-workflow/add-request-note"];'), "PHASE13_NOTES_GENERATED_ADD");
  assert.ok(generatedSchema.includes('post: operations["assessment-workflow/mark-request-notes-read"];'), "PHASE13_NOTES_GENERATED_READ");
});

/*
 * Phase 14 (D-03, D-38): request attachments are held by one API-only Function granted both ways to the Security
 * Analyst and the Requestor, never to the Security Analyst Agent, and published closed. Design note 6 records the
 * attachment as the recorded entity of docs/contract-gaps/phase-14-request-attachments.md.
 */
test("Phase 14 request attachments are held by one Function granted to the Security Analyst and the Requestor alone and published closed", () => {
  const authoritativePath = path.join(repositoryDir, "docs", "references", catalogueFilename);
  const bootstrapPath = path.join(appDir, "src", "bootstrap", catalogueFilename);
  assert.equal(Buffer.compare(readFileSync(authoritativePath), readFileSync(bootstrapPath)), 0, "PHASE14_ATTACHMENTS_CATALOGUE_BYTE_DRIFT");
  const catalogue = parseJsonFile(authoritativePath, "PHASE14_ATTACHMENTS_CATALOGUE_PARSE");
  const functionId = "function.risk_assessment_requests.attachments_api";
  const operations = [
    { url: "GET:/api/v1/assessment_requests/{requestId}/attachments", id: `${functionId}.api.01`, name: "List Assessment Request Attachments" },
    { url: "POST:/api/v1/assessment_requests/{requestId}/attachments", id: `${functionId}.api.02`, name: "Upload Assessment Request Attachment" },
    { url: "GET:/api/v1/assessment_requests/{requestId}/attachments/{attachmentId}/content", id: `${functionId}.api.03`, name: "Download Assessment Request Attachment" },
    { url: "PUT:/api/v1/assessment_requests/{requestId}/attachments/{attachmentId}/removal", id: `${functionId}.api.04`, name: "Set Assessment Request Attachment Removal" },
  ];
  const functions = catalogue.functions.filter((entry: JsonObject) => entry.id === functionId);
  assert.equal(functions.length, 1, "PHASE14_ATTACHMENTS_FUNCTION_MISSING");
  assert.equal(functions[0].name, "Assessment Request Attachments API", "PHASE14_ATTACHMENTS_FUNCTION_NAME");
  assert.equal(functions[0].description, "Requestor and Security Analyst request attachments. This API-only Function intentionally has no menuPath.", "PHASE14_ATTACHMENTS_FUNCTION_DESCRIPTION");
  assert.deepEqual(functions[0].roleIds, ["role.security_analyst", "role.requestor"], "PHASE14_ATTACHMENTS_ROLE_SCOPE");
  assert.equal("menuPath" in functions[0], false, "PHASE14_ATTACHMENTS_MENU_PATH");
  assert.deepEqual(functions[0].functionApiIds, operations.map((entry) => entry.id), "PHASE14_ATTACHMENTS_FUNCTION_API_IDS");
  assert.deepEqual(functions[0].sourceEntities, ["CsrmAssessmentRequest", "CsrmRequestAttachment"], "PHASE14_ATTACHMENTS_SOURCE_ENTITIES");
  for (const { url, id, name } of operations) {
    const apis = catalogue.functionApis.filter((entry: JsonObject) => entry.url === url);
    assert.deepEqual(apis.map((entry: JsonObject) => [entry.id, entry.functionId, entry.name]), [[id, functionId, name]], `PHASE14_ATTACHMENTS_FUNCTION_API_${url}`);
    assert.deepEqual(apis[0].sourceEntities, ["CsrmAssessmentRequest", "CsrmRequestAttachment"], `PHASE14_ATTACHMENTS_FUNCTION_API_SOURCES_${url}`);
    for (const roleId of ["role.security_analyst", "role.requestor"]) {
      assert.ok(effectiveOperations(catalogue, roleId).has(url), `PHASE14_ATTACHMENTS_GRANT_${roleId}_${url}`);
    }
    assert.ok(!effectiveOperations(catalogue, "role.security_analyst_agent").has(url), `PHASE14_ATTACHMENTS_AGENT_GRANT_${url}`);
  }
  for (const role of catalogue.roles as JsonObject[]) {
    const holds = role.id === "role.security_analyst" || role.id === "role.requestor";
    assert.equal(role.functionIds.includes(functionId), holds, `PHASE14_ATTACHMENTS_FUNCTION_${role.id}`);
  }
  assert.ok(catalogue.designNotes[5].includes("docs/contract-gaps/phase-14-request-attachments.md"), "PHASE14_ATTACHMENTS_DESIGN_NOTE_6");
  assert.ok(catalogue.designNotes[5].includes("CsrmRequestAttachment"), "PHASE14_ATTACHMENTS_DESIGN_NOTE_6_ENTITY");
  assert.ok(catalogue.designNotes[5].includes("docs/contract-gaps/phase-13-request-notes.md"), "PHASE14_ATTACHMENTS_DESIGN_NOTE_6_KEEPS_NOTES");

  const specification = parseJsonFile(path.join(repositoryDir, "docs", "references", "specification.json"), "PHASE14_ATTACHMENTS_SPECIFICATION_PARSE");
  const list = operation(specification, "/v1/assessment_requests/{requestId}/attachments", "get");
  const upload = operation(specification, "/v1/assessment_requests/{requestId}/attachments", "post");
  assert.deepEqual([list.operationId, upload.operationId], ["assessment-workflow/list-request-attachments", "assessment-workflow/upload-request-attachment"], "PHASE14_ATTACHMENTS_OPERATION_IDS");
  assert.equal(responseSchema(list).$ref, "#/components/schemas/RequestAttachmentListResponse", "PHASE14_ATTACHMENTS_LIST_RESPONSE");
  assert.deepEqual(Object.keys(list.responses).sort(), ["200", "403", "404"], "PHASE14_ATTACHMENTS_LIST_STATUSES");
  assert.deepEqual(Object.keys(upload.requestBody.content), ["multipart/form-data"], "PHASE14_ATTACHMENTS_UPLOAD_MEDIA_TYPE");
  assert.equal(upload.requestBody.content["multipart/form-data"].schema.$ref, "#/components/schemas/RequestAttachmentUploadRequest", "PHASE14_ATTACHMENTS_UPLOAD_BODY");
  assert.equal(upload.responses["201"].content["application/json"].schema.$ref, "#/components/schemas/RequestAttachmentResponse", "PHASE14_ATTACHMENTS_UPLOAD_RESPONSE");
  // The stage B amendment (2026-10-11, item 5): a full screening queue answers 503 ATTACHMENT_BUSY, retryable (WR-204).
  assert.deepEqual(Object.keys(upload.responses).sort(), ["201", "400", "403", "404", "409", "413", "415", "422", "503"], "PHASE14_ATTACHMENTS_UPLOAD_STATUSES");
  for (const [status, response] of [["400", "AssessmentBadRequest"], ["403", "AssessmentForbidden"], ["404", "AssessmentNotFound"], ["409", "AssessmentConflict"]]) {
    assert.equal(upload.responses[status].$ref, `#/components/responses/${response}`, `PHASE14_ATTACHMENTS_UPLOAD_${status}_RESPONSE`);
  }
  // 413, 415, 422 and 503 carry the closed reason in the same error envelope (422 is new to the contract, with details.detection).
  for (const status of ["413", "415", "422", "503"]) {
    assert.equal(upload.responses[status].content["application/json"].schema.$ref, "#/components/schemas/AssessmentWorkflowErrorResponse", `PHASE14_ATTACHMENTS_UPLOAD_${status}_SCHEMA`);
  }
  for (const reason of ["ATTACHMENT_UNSUPPORTED_STRUCTURE", "ATTACHMENT_ACTIVE_CONTENT"]) {
    assert.ok(String(upload.responses["415"].description).includes(reason), `PHASE14_ATTACHMENTS_UPLOAD_415_${reason}`);
    assert.ok(String(upload.description).includes(reason), `PHASE14_ATTACHMENTS_UPLOAD_DESCRIBES_${reason}`);
  }
  assert.ok(String(upload.responses["503"].description).includes("ATTACHMENT_BUSY"), "PHASE14_ATTACHMENTS_UPLOAD_503_REASON");
  assert.ok(String(upload.description).includes("ATTACHMENT_BUSY"), "PHASE14_ATTACHMENTS_UPLOAD_DESCRIBES_BUSY");
  const schemas = specification.components.schemas;
  // The list's total counts the files that are not removed (stage A's decision, confirmed by the pilot on 2026-10-11).
  assert.match(String(schemas.RequestAttachmentListMeta.properties.total.description), /not removed/, "PHASE14_ATTACHMENTS_TOTAL_DESCRIPTION");
  for (const name of [
    "RequestAttachmentActions", "RequestAttachment", "RequestAttachmentAddFacts", "RequestAttachmentListMeta", "RequestAttachmentListResponse",
    "RequestAttachmentResponse", "RequestAttachmentUploadRequest",
  ]) {
    assert.ok(schemas[name], `PHASE14_ATTACHMENTS_SCHEMA_MISSING_${name}`);
    assert.equal(schemas[name].additionalProperties, false, `PHASE14_ATTACHMENTS_SCHEMA_OPEN_${name}`);
  }
  assert.deepEqual(schemas.RequestAttachmentType.enum, ["pdf", "docx", "xlsx", "pptx", "csv", "txt", "png", "jpeg"], "PHASE14_ATTACHMENTS_TYPE");
  assert.deepEqual(schemas.RequestAttachmentState.enum, ["available", "pending", "blocked", "removed", "unavailable"], "PHASE14_ATTACHMENTS_STATE");
  assert.deepEqual(schemas.RequestAttachmentPart.enum, ["requestor", "security-analyst"], "PHASE14_ATTACHMENTS_PART");
  assert.deepEqual(Object.keys(schemas.RequestAttachmentUploadRequest.properties).sort(), ["file", "noteId"], "PHASE14_ATTACHMENTS_UPLOAD_PARTS");
  assert.deepEqual(schemas.RequestAttachmentUploadRequest.required, ["file"], "PHASE14_ATTACHMENTS_UPLOAD_REQUIRED");
  assert.equal(schemas.RequestAttachmentUploadRequest.properties.file.format, "binary", "PHASE14_ATTACHMENTS_UPLOAD_FILE");
  assert.deepEqual([schemas.RequestAttachment.properties.byteSize.minimum, schemas.RequestAttachment.properties.byteSize.maximum], [1, 26_214_400], "PHASE14_ATTACHMENTS_SIZE_BOUNDS");
  assert.equal(schemas.RequestAttachmentListResponse.properties.data.maxItems, 60, "PHASE14_ATTACHMENTS_LIST_BOUND");
  for (const secret of ["sha256", "hash", "url", "aiText", "file", "storageKey"]) {
    assert.equal(secret in schemas.RequestAttachment.properties, false, `PHASE14_ATTACHMENTS_SERVES_${secret}`);
  }
  const generatedSchema = readFileSync(path.join(repositoryDir, "apps", "csrm", "src", "lib", "api", "generated", "schema.d.ts"), "utf8");
  assert.ok(generatedSchema.includes('"/v1/assessment_requests/{requestId}/attachments": {'), "PHASE14_ATTACHMENTS_GENERATED_PATH");
  assert.ok(generatedSchema.includes('get: operations["assessment-workflow/list-request-attachments"];'), "PHASE14_ATTACHMENTS_GENERATED_LIST");
  assert.ok(generatedSchema.includes('post: operations["assessment-workflow/upload-request-attachment"];'), "PHASE14_ATTACHMENTS_GENERATED_UPLOAD");

  // 14-07 (D-23; 14-RESEARCH Pitfall 12): the contract's first binary response. The 200 is the file under each allowed
  // type's media type, with the four hardening headers; every refusal is the JSON error envelope.
  const downloadPath = "/v1/assessment_requests/{requestId}/attachments/{attachmentId}/content";
  const contentOperation = operation(specification, downloadPath, "get");
  assert.equal(contentOperation.operationId, "assessment-workflow/download-request-attachment", "PHASE14_ATTACHMENTS_DOWNLOAD_OPERATION_ID");
  assert.equal(contentOperation.requestBody, undefined, "PHASE14_ATTACHMENTS_DOWNLOAD_BODY");
  assert.deepEqual(contentOperation.parameters.map((entry: JsonObject) => [entry.name, entry.in, entry.required]), [["requestId", "path", true], ["attachmentId", "path", true]], "PHASE14_ATTACHMENTS_DOWNLOAD_PARAMETERS");
  assert.deepEqual(Object.keys(contentOperation.responses).sort(), ["200", "403", "404", "409"], "PHASE14_ATTACHMENTS_DOWNLOAD_STATUSES");
  const mediaTypes = [
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "text/csv",
    "text/plain",
    "image/png",
    "image/jpeg",
  ];
  const fileContent = contentOperation.responses["200"].content;
  assert.deepEqual(Object.keys(fileContent), mediaTypes, "PHASE14_ATTACHMENTS_DOWNLOAD_MEDIA_TYPES");
  for (const mediaType of mediaTypes) {
    assert.deepEqual(fileContent[mediaType].schema, { type: "string", contentMediaType: mediaType }, `PHASE14_ATTACHMENTS_DOWNLOAD_SCHEMA_${mediaType}`);
  }
  assert.deepEqual(Object.keys(contentOperation.responses["200"].headers).sort(), ["Cache-Control", "Content-Disposition", "Content-Security-Policy", "X-Content-Type-Options"], "PHASE14_ATTACHMENTS_DOWNLOAD_HEADERS");
  for (const [status, response] of [["403", "AssessmentForbidden"], ["404", "AssessmentNotFound"], ["409", "AssessmentConflict"]]) {
    assert.equal(contentOperation.responses[status].$ref, `#/components/responses/${response}`, `PHASE14_ATTACHMENTS_DOWNLOAD_${status}_RESPONSE`);
  }
  assert.ok(generatedSchema.includes(`"${downloadPath}": {`), "PHASE14_ATTACHMENTS_GENERATED_DOWNLOAD_PATH");
  assert.ok(generatedSchema.includes('get: operations["assessment-workflow/download-request-attachment"];'), "PHASE14_ATTACHMENTS_GENERATED_DOWNLOAD");

  // 14-08 (D-04 item 4, D-20): soft removal and restore, one closed body `{ data: { removed } }`, the file back.
  const removalPath = "/v1/assessment_requests/{requestId}/attachments/{attachmentId}/removal";
  const removal = operation(specification, removalPath, "put");
  assert.equal(removal.operationId, "assessment-workflow/set-request-attachment-removal", "PHASE14_ATTACHMENTS_REMOVAL_OPERATION_ID");
  assert.deepEqual(removal.parameters.map((entry: JsonObject) => [entry.name, entry.in, entry.required]), [["requestId", "path", true], ["attachmentId", "path", true]], "PHASE14_ATTACHMENTS_REMOVAL_PARAMETERS");
  assert.deepEqual(Object.keys(removal.requestBody.content), ["application/json"], "PHASE14_ATTACHMENTS_REMOVAL_MEDIA_TYPE");
  assert.equal(removal.requestBody.content["application/json"].schema.$ref, "#/components/schemas/RequestAttachmentRemovalRequest", "PHASE14_ATTACHMENTS_REMOVAL_BODY");
  assert.equal(removal.responses["200"].content["application/json"].schema.$ref, "#/components/schemas/RequestAttachmentResponse", "PHASE14_ATTACHMENTS_REMOVAL_RESPONSE");
  assert.deepEqual(Object.keys(removal.responses).sort(), ["200", "400", "403", "404", "409"], "PHASE14_ATTACHMENTS_REMOVAL_STATUSES");
  for (const [status, response] of [["400", "AssessmentBadRequest"], ["403", "AssessmentForbidden"], ["404", "AssessmentNotFound"], ["409", "AssessmentConflict"]]) {
    assert.equal(removal.responses[status].$ref, `#/components/responses/${response}`, `PHASE14_ATTACHMENTS_REMOVAL_${status}_RESPONSE`);
  }
  const removalRequest = schemas.RequestAttachmentRemovalRequest;
  assert.equal(removalRequest?.additionalProperties, false, "PHASE14_ATTACHMENTS_REMOVAL_REQUEST_OPEN");
  assert.deepEqual(removalRequest?.required, ["data"], "PHASE14_ATTACHMENTS_REMOVAL_REQUEST_REQUIRED");
  assert.deepEqual(removalRequest?.properties?.data, {
    type: "object",
    properties: { removed: { type: "boolean", description: removalRequest?.properties?.data?.properties?.removed?.description } },
    required: ["removed"],
    additionalProperties: false,
  }, "PHASE14_ATTACHMENTS_REMOVAL_REQUEST_DATA");
  assert.ok(generatedSchema.includes(`"${removalPath}": {`), "PHASE14_ATTACHMENTS_GENERATED_REMOVAL_PATH");
  assert.ok(generatedSchema.includes('put: operations["assessment-workflow/set-request-attachment-removal"];'), "PHASE14_ATTACHMENTS_GENERATED_REMOVAL");
});

/*
 * Phase 13 (D-26, D-30): the AI-input mark on a request note is held by its own API-only Function, granted both ways to
 * the human Security Analyst alone (never the Requestor, never the Security Analyst Agent), and published closed.
 */
test("Phase 13 note AI-input mark is held by one human Security Analyst-only Function and published closed", () => {
  const authoritativePath = path.join(repositoryDir, "docs", "references", catalogueFilename);
  const bootstrapPath = path.join(appDir, "src", "bootstrap", catalogueFilename);
  assert.equal(Buffer.compare(readFileSync(authoritativePath), readFileSync(bootstrapPath)), 0, "PHASE13_AI_INPUT_CATALOGUE_BYTE_DRIFT");
  const catalogue = parseJsonFile(authoritativePath, "PHASE13_AI_INPUT_CATALOGUE_PARSE");
  const functionId = "function.risk_assessment_requests.note_ai_input_api";
  const catalogueUrl = "PUT:/api/v1/assessment_requests/{requestId}/notes/{noteId}/ai_input";
  const functions = catalogue.functions.filter((entry: JsonObject) => entry.id === functionId);
  assert.equal(functions.length, 1, "PHASE13_AI_INPUT_FUNCTION_MISSING");
  assert.equal(functions[0].name, "Assessment Request Note AI Input API", "PHASE13_AI_INPUT_FUNCTION_NAME");
  assert.equal(functions[0].description, "Human analyst-only AI-input mark on request notes. This API-only Function intentionally has no menuPath.", "PHASE13_AI_INPUT_FUNCTION_DESCRIPTION");
  assert.deepEqual(functions[0].roleIds, ["role.security_analyst"], "PHASE13_AI_INPUT_ROLE_SCOPE");
  assert.equal("menuPath" in functions[0], false, "PHASE13_AI_INPUT_MENU_PATH");
  assert.deepEqual(functions[0].functionApiIds, [`${functionId}.api.01`], "PHASE13_AI_INPUT_FUNCTION_API_IDS");
  const apis = catalogue.functionApis.filter((entry: JsonObject) => entry.url === catalogueUrl);
  assert.deepEqual(apis.map((entry: JsonObject) => [entry.id, entry.functionId, entry.name]), [[`${functionId}.api.01`, functionId, "Set Request Note AI Input Mark"]], "PHASE13_AI_INPUT_FUNCTION_API");
  assert.deepEqual(apis[0].sourceEntities, ["CsrmRequestNote", "CsrmAssessmentRequest"], "PHASE13_AI_INPUT_SOURCE_ENTITIES");
  assert.ok(effectiveOperations(catalogue, "role.security_analyst").has(catalogueUrl), "PHASE13_ANALYST_AI_INPUT_GRANT");
  for (const role of catalogue.roles as JsonObject[]) {
    const holds = role.id === "role.security_analyst";
    assert.equal(role.functionIds.includes(functionId), holds, `PHASE13_AI_INPUT_FUNCTION_${role.id}`);
    assert.equal(effectiveOperations(catalogue, role.id).has(catalogueUrl), holds, `PHASE13_AI_INPUT_GRANT_${role.id}`);
  }

  const specification = parseJsonFile(path.join(repositoryDir, "docs", "references", "specification.json"), "PHASE13_AI_INPUT_SPECIFICATION_PARSE");
  const operationValue = operation(specification, "/v1/assessment_requests/{requestId}/notes/{noteId}/ai_input", "put");
  assert.equal(operationValue.operationId, "assessment-workflow/set-request-note-ai-input", "PHASE13_AI_INPUT_OPERATION_ID");
  assert.deepEqual([parameter(operationValue, "requestId")?.in, parameter(operationValue, "noteId")?.in], ["path", "path"], "PHASE13_AI_INPUT_PARAMETERS");
  assert.equal(operationValue.requestBody.content["application/json"].schema.$ref, "#/components/schemas/RequestNoteAiInputRequest", "PHASE13_AI_INPUT_REQUEST_BODY");
  assert.equal(responseSchema(operationValue).$ref, "#/components/schemas/RequestNoteResponse", "PHASE13_AI_INPUT_RESPONSE");
  for (const status of ["400", "403", "404", "409"]) assert.ok(operationValue.responses[status], `PHASE13_AI_INPUT_${status}_RESPONSE`);
  const body = specification.components.schemas.RequestNoteAiInputRequest;
  assert.equal(body.additionalProperties, false, "PHASE13_AI_INPUT_BODY_CLOSED");
  assert.equal(body.properties.data.additionalProperties, false, "PHASE13_AI_INPUT_BODY_DATA_CLOSED");
  assert.deepEqual(body.properties.data.required, ["changesAiInputs"], "PHASE13_AI_INPUT_BODY_REQUIRED");
  assert.equal(body.properties.data.properties.changesAiInputs.type, "boolean", "PHASE13_AI_INPUT_BODY_TYPE");
  const generatedSchema = readFileSync(path.join(repositoryDir, "apps", "csrm", "src", "lib", "api", "generated", "schema.d.ts"), "utf8");
  assert.ok(generatedSchema.includes('"/v1/assessment_requests/{requestId}/notes/{noteId}/ai_input": {'), "PHASE13_AI_INPUT_GENERATED_PATH");
  assert.ok(generatedSchema.includes('put: operations["assessment-workflow/set-request-note-ai-input"];'), "PHASE13_AI_INPUT_GENERATED_OPERATION");
});

/*
 * Phase 14 (D-30, D-31, D-38): a request attachment's AI inclusion and its text preview are held by their own API-only
 * Function, granted both ways to the human Security Analyst alone (never the Requestor, never the Security Analyst
 * Agent), and published closed.
 */
test("Phase 14 attachment AI inclusion and preview are held by one human Security Analyst-only Function and published closed", () => {
  const authoritativePath = path.join(repositoryDir, "docs", "references", catalogueFilename);
  const bootstrapPath = path.join(appDir, "src", "bootstrap", catalogueFilename);
  assert.equal(Buffer.compare(readFileSync(authoritativePath), readFileSync(bootstrapPath)), 0, "PHASE14_AI_INPUT_CATALOGUE_BYTE_DRIFT");
  const catalogue = parseJsonFile(authoritativePath, "PHASE14_AI_INPUT_CATALOGUE_PARSE");
  const functionId = "function.risk_assessment_requests.attachment_ai_input_api";
  const operations = [
    { url: "PUT:/api/v1/assessment_requests/{requestId}/attachments/{attachmentId}/ai_input", id: `${functionId}.api.01`, name: "Set Assessment Request Attachment AI Input" },
    { url: "GET:/api/v1/assessment_requests/{requestId}/attachments/{attachmentId}/ai_text", id: `${functionId}.api.02`, name: "Read Assessment Request Attachment AI Text" },
  ];
  const functions = catalogue.functions.filter((entry: JsonObject) => entry.id === functionId);
  assert.equal(functions.length, 1, "PHASE14_AI_INPUT_FUNCTION_MISSING");
  assert.equal(functions[0].name, "Assessment Request Attachment AI Input API", "PHASE14_AI_INPUT_FUNCTION_NAME");
  assert.equal(functions[0].description, "Security Analyst choice of which attachment text the AI may read. This API-only Function intentionally has no menuPath.", "PHASE14_AI_INPUT_FUNCTION_DESCRIPTION");
  assert.deepEqual(functions[0].roleIds, ["role.security_analyst"], "PHASE14_AI_INPUT_ROLE_SCOPE");
  assert.equal("menuPath" in functions[0], false, "PHASE14_AI_INPUT_MENU_PATH");
  assert.deepEqual(functions[0].functionApiIds, operations.map((entry) => entry.id), "PHASE14_AI_INPUT_FUNCTION_API_IDS");
  assert.deepEqual(functions[0].sourceEntities, ["CsrmAssessmentRequest", "CsrmRequestAttachment"], "PHASE14_AI_INPUT_SOURCE_ENTITIES");
  for (const { url, id, name } of operations) {
    const apis = catalogue.functionApis.filter((entry: JsonObject) => entry.url === url);
    assert.deepEqual(apis.map((entry: JsonObject) => [entry.id, entry.functionId, entry.name]), [[id, functionId, name]], `PHASE14_AI_INPUT_FUNCTION_API_${url}`);
    assert.deepEqual(apis[0].sourceEntities, ["CsrmAssessmentRequest", "CsrmRequestAttachment"], `PHASE14_AI_INPUT_FUNCTION_API_SOURCES_${url}`);
    for (const role of catalogue.roles as JsonObject[]) {
      assert.equal(effectiveOperations(catalogue, role.id).has(url), role.id === "role.security_analyst", `PHASE14_AI_INPUT_GRANT_${role.id}_${url}`);
    }
  }
  for (const role of catalogue.roles as JsonObject[]) {
    assert.equal(role.functionIds.includes(functionId), role.id === "role.security_analyst", `PHASE14_AI_INPUT_FUNCTION_${role.id}`);
  }
  assert.ok(catalogue.designNotes[5].includes(functionId), "PHASE14_AI_INPUT_DESIGN_NOTE_6");

  const specification = parseJsonFile(path.join(repositoryDir, "docs", "references", "specification.json"), "PHASE14_AI_INPUT_SPECIFICATION_PARSE");
  const schemas = specification.components.schemas;
  const aiInputPath = "/v1/assessment_requests/{requestId}/attachments/{attachmentId}/ai_input";
  const aiTextPath = "/v1/assessment_requests/{requestId}/attachments/{attachmentId}/ai_text";
  const setAiInput = operation(specification, aiInputPath, "put");
  const getAiText = operation(specification, aiTextPath, "get");
  assert.deepEqual([setAiInput.operationId, getAiText.operationId], ["assessment-workflow/set-request-attachment-ai-input", "assessment-workflow/get-request-attachment-ai-text"], "PHASE14_AI_INPUT_OPERATION_IDS");
  for (const value of [setAiInput, getAiText]) {
    assert.deepEqual(value.parameters.map((entry: JsonObject) => [entry.name, entry.in, entry.required]), [["requestId", "path", true], ["attachmentId", "path", true]], `PHASE14_AI_INPUT_PARAMETERS_${value.operationId}`);
  }
  assert.equal(setAiInput.requestBody.content["application/json"].schema.$ref, "#/components/schemas/RequestAttachmentAiInputRequest", "PHASE14_AI_INPUT_REQUEST_BODY");
  assert.equal(responseSchema(setAiInput).$ref, "#/components/schemas/RequestAttachmentResponse", "PHASE14_AI_INPUT_RESPONSE");
  // The stage B amendment (2026-10-11, item 5): a full extraction queue answers 503 ATTACHMENT_BUSY, retryable (WR-204).
  assert.deepEqual(Object.keys(setAiInput.responses).sort(), ["200", "400", "403", "404", "409", "503"], "PHASE14_AI_INPUT_STATUSES");
  assert.equal(setAiInput.responses["503"].content["application/json"].schema.$ref, "#/components/schemas/AssessmentWorkflowErrorResponse", "PHASE14_AI_INPUT_503_SCHEMA");
  assert.ok(String(setAiInput.responses["503"].description).includes("ATTACHMENT_BUSY"), "PHASE14_AI_INPUT_503_REASON");
  assert.ok(String(setAiInput.description).includes("ATTACHMENT_BUSY"), "PHASE14_AI_INPUT_DESCRIBES_BUSY");
  assert.equal(getAiText.requestBody, undefined, "PHASE14_AI_TEXT_BODY");
  assert.equal(responseSchema(getAiText).$ref, "#/components/schemas/RequestAttachmentAiTextResponse", "PHASE14_AI_TEXT_RESPONSE");
  assert.deepEqual(Object.keys(getAiText.responses).sort(), ["200", "403", "404", "409"], "PHASE14_AI_TEXT_STATUSES");
  for (const [status, response] of [["400", "AssessmentBadRequest"], ["403", "AssessmentForbidden"], ["404", "AssessmentNotFound"], ["409", "AssessmentConflict"]]) {
    assert.equal(setAiInput.responses[status].$ref, `#/components/responses/${response}`, `PHASE14_AI_INPUT_${status}_RESPONSE`);
    if (status !== "400") assert.equal(getAiText.responses[status].$ref, `#/components/responses/${response}`, `PHASE14_AI_TEXT_${status}_RESPONSE`);
  }
  for (const name of ["RequestAttachmentAiInputRequest", "RequestAttachmentAiFacts", "RequestAttachmentAi", "RequestAttachmentAiTextResponse"]) {
    assert.ok(schemas[name], `PHASE14_AI_INPUT_SCHEMA_MISSING_${name}`);
    assert.equal(schemas[name].additionalProperties, false, `PHASE14_AI_INPUT_SCHEMA_OPEN_${name}`);
  }
  assert.deepEqual(schemas.RequestAttachmentAiInputRequest.properties.data, {
    type: "object",
    properties: { included: { type: "boolean", description: schemas.RequestAttachmentAiInputRequest.properties.data.properties.included.description } },
    required: ["included"],
    additionalProperties: false,
  }, "PHASE14_AI_INPUT_REQUEST_DATA");
  assert.deepEqual(Object.keys(schemas.RequestAttachmentAi.properties), ["included", "facts", "unavailableReason", "canChange"], "PHASE14_AI_FIELD_KEYS");
  assert.deepEqual(schemas.RequestAttachmentAi.properties.unavailableReason.enum, ["ATTACHMENT_NOT_TEXT_BEARING", "ATTACHMENT_QUARANTINED", null], "PHASE14_AI_UNAVAILABLE_REASONS");
  assert.deepEqual(Object.keys(schemas.RequestAttachmentAiFacts.properties), ["available", "kept", "truncated"], "PHASE14_AI_FACT_KEYS");
  // The list's meta gains the analysts' optional AI policy for the section (D-28, D-30).
  assert.equal(schemas.RequestAttachmentAiPolicy?.additionalProperties, false, "PHASE14_AI_POLICY_OPEN");
  assert.deepEqual(Object.keys(schemas.RequestAttachmentAiPolicy.properties), ["canChange", "refusal", "classification", "ceiling"], "PHASE14_AI_POLICY_KEYS");
  assert.deepEqual(schemas.RequestAttachmentAiPolicy.properties.refusal.enum, ["OWN_REQUEST", "REQUEST_NOT_SUBMITTED", "ATTACHMENTS_CLOSED", "AI_CLASSIFICATION_ABOVE_CEILING", "AI_POLICY_NOT_CONFIGURED", null], "PHASE14_AI_POLICY_REFUSALS");
  assert.equal(schemas.RequestAttachmentListMeta.properties.aiPolicy.$ref, "#/components/schemas/RequestAttachmentAiPolicy", "PHASE14_AI_POLICY_ON_META");
  assert.equal(schemas.RequestAttachmentListMeta.required.includes("aiPolicy"), false, "PHASE14_AI_POLICY_ON_META_REQUIRED");
  // The served attachment gains the analysts' optional AI facts, never the text itself (D-05, D-31).
  assert.equal(schemas.RequestAttachment.properties.ai.$ref, "#/components/schemas/RequestAttachmentAi", "PHASE14_AI_ON_ATTACHMENT");
  assert.equal(schemas.RequestAttachment.required.includes("ai"), false, "PHASE14_AI_ON_ATTACHMENT_REQUIRED");
  const preview = schemas.RequestAttachmentAiTextResponse.properties.data;
  assert.deepEqual(Object.keys(preview.properties), ["text", "facts"], "PHASE14_AI_TEXT_KEYS");
  assert.equal(preview.properties.text.maxLength, 20_000, "PHASE14_AI_TEXT_CAP");
  assert.deepEqual(Object.keys(preview.properties.facts.properties), ["available", "kept", "truncated", "extractor", "extractedAt"], "PHASE14_AI_TEXT_FACT_KEYS");
  // IN-703: the run read serves each file's current name, so the description says the stored summary holds no
  // Requestor, note or file free text, and that the names are resolved from the attachment records when the run is
  // read (D-35). It does not say "no free text" at all: the summary keeps section titles and register names.
  const runSummary = String(schemas.AiRunContextSummary.description);
  assert.equal(runSummary.includes("with no Requestor, note or file free text"), false, "PHASE14_RUN_SUMMARY_CLAIMS_NO_FILE_FREE_TEXT");
  assert.ok(runSummary.includes("The stored summary holds no Requestor, note or file free text"), "PHASE14_RUN_SUMMARY_STORED_TEXT");
  assert.ok(runSummary.includes("each file's current name is resolved from its attachment record"), "PHASE14_RUN_SUMMARY_NAMES_AT_READ");
  const generatedSchema = readFileSync(path.join(repositoryDir, "apps", "csrm", "src", "lib", "api", "generated", "schema.d.ts"), "utf8");
  assert.ok(generatedSchema.includes(`"${aiInputPath}": {`), "PHASE14_AI_INPUT_GENERATED_PATH");
  assert.ok(generatedSchema.includes('put: operations["assessment-workflow/set-request-attachment-ai-input"];'), "PHASE14_AI_INPUT_GENERATED_OPERATION");
  assert.ok(generatedSchema.includes(`"${aiTextPath}": {`), "PHASE14_AI_TEXT_GENERATED_PATH");
  assert.ok(generatedSchema.includes('get: operations["assessment-workflow/get-request-attachment-ai-text"];'), "PHASE14_AI_TEXT_GENERATED_OPERATION");
});

/*
 * Phase 13 (D-18): any human Security Analyst on a request follows and retries its generation jobs, so no job
 * FunctionAPI describes itself as an initiating analyst's. No grant changes: every job Function stays the human
 * Security Analyst's alone, in both catalogue copies.
 */
test("Phase 13 generation job FunctionAPIs are neutral about who follows them and keep their grants (D-18)", () => {
  const authoritativePath = path.join(repositoryDir, "docs", "references", catalogueFilename);
  const bootstrapPath = path.join(appDir, "src", "bootstrap", catalogueFilename);
  assert.equal(Buffer.compare(readFileSync(authoritativePath), readFileSync(bootstrapPath)), 0, "PHASE13_JOB_CATALOGUE_BYTE_DRIFT");
  const catalogue = parseJsonFile(authoritativePath, "PHASE13_JOB_CATALOGUE_PARSE");
  const description = (url: string) => (catalogue.functionApis as JsonObject[]).find((entry) => entry.url === url)?.description;
  assert.equal(description("GET:/api/v1/questionnaire_generation_jobs/{jobId}"), "Returns a retained questionnaire generation job.", "PHASE13_QUESTIONNAIRE_JOB_READ_DESCRIPTION");
  assert.equal(description("POST:/api/v1/questionnaire_generation_jobs/{jobId}/retry"), "Retries a failed questionnaire generation job.", "PHASE13_QUESTIONNAIRE_JOB_RETRY_DESCRIPTION");
  const jobFunctionIds = [
    "function.questionnaire_generation.generate_api",
    "function.questionnaire_generation.job_read_api",
    "function.questionnaire_generation.retry_api",
    "function.questionnaire_generation.request_jobs_read_api",
    "function.assessment_draft.generate_api",
    "function.assessment_draft.job_read_api",
    "function.assessment_draft.retry_api",
  ];
  for (const functionId of jobFunctionIds) {
    const entry = (catalogue.functions as JsonObject[]).find((candidate) => candidate.id === functionId);
    assert.deepEqual(entry?.roleIds, ["role.security_analyst"], `PHASE13_JOB_FUNCTION_ROLES_${functionId}`);
    for (const role of catalogue.roles as JsonObject[]) assert.equal(role.functionIds.includes(functionId), role.id === "role.security_analyst", `PHASE13_JOB_FUNCTION_GRANT_${functionId}_${role.id}`);
    for (const api of (catalogue.functionApis as JsonObject[]).filter((candidate) => candidate.functionId === functionId)) {
      assert.doesNotMatch(String(api.description), /initiating analyst/i, `PHASE13_JOB_FUNCTION_API_NAMES_THE_INITIATOR_${api.id}`);
    }
  }
});

/*
 * Phase 19 (D-13; phase-19-exports-and-export-log.md, "Functions, Grants and the Service Identity"): the reserved Risk
 * register export moved, with its name, URL and description unchanged, from the Risk Register menu Function (which the
 * Security Analyst Agent holds) into a human Security Analyst-only, API-only Function granted both ways, and the one
 * Phase 19 design note names the export Functions and the service-identity refusal set. 19-07 adds the request lists'
 * exports: the review queue's in the human analyst-only Analyst List Export API, and My requests' in the Requestor
 * birthright's My List Export API (every person exports their own records; the policy refuses the service identity).
 * 19-10 adds the released assessment's export, in the one Function granted to both Roles (the record-read check decides
 * which assessments each caller may export), and the two assessment lists' exports.
 * This is the operation-to-Function table of every served export.
 */
type Phase19Role = "role.security_analyst" | "role.requestor";

type Phase19ExportRoute = {
  /** Every list export is a GET; the report export is the catalogue's reserved POST with a closed JSON body (19-09). */
  method: "get" | "post";
  path: string;
  catalogueUrl: string;
  operationId: string;
  functionId: string;
  functionApiId: string;
  /** The Roles whose functionIds grant the Function: one, or both for the released assessment's export (19-10). */
  roleIds: readonly Phase19Role[];
  /** A fixed-table export takes no columns parameter (UI-D5): the report and the released assessment. */
  fixedTables?: true;
  /** The reserved entry the FunctionApi moved from, unchanged; absent for an operation Phase 19 adds. */
  reserved?: { functionId: string; functionApiId: string };
  name: string;
  description: string;
};

const phase19ExportRoutes: readonly Phase19ExportRoute[] = [
  {
    method: "get",
    path: "/v1/risks/export",
    catalogueUrl: "GET:/api/v1/risks/export?format={format}",
    operationId: "risk-register/export-risk-register",
    functionId: "function.risk_register.export_api",
    functionApiId: "function.risk_register.export_api.api.01",
    roleIds: ["role.security_analyst"],
    reserved: { functionId: "function.risk_register.risk_register", functionApiId: "function.risk_register.risk_register.api.04" },
    name: "Export Risk Register",
    description: "Exports the current authorized and filtered risk register view.",
  },
  {
    method: "get",
    path: "/v1/assessment_requests/export",
    catalogueUrl: "GET:/api/v1/assessment_requests/export",
    operationId: "assessment-workflow/export-assessment-request-queue",
    functionId: "function.analyst_exports.list_export_api",
    functionApiId: "function.analyst_exports.list_export_api.api.01",
    roleIds: ["role.security_analyst"],
    name: "Export Requests",
    description: "Exports the current authorized request queue view in the requested supported format.",
  },
  {
    method: "get",
    path: "/v1/my_requests/export",
    catalogueUrl: "GET:/api/v1/my_requests/export",
    operationId: "assessment-workflow/export-my-requests",
    functionId: "function.my_exports.list_export_api",
    functionApiId: "function.my_exports.list_export_api.api.01",
    roleIds: ["role.requestor"],
    name: "Export My Requests",
    description: "Exports the caller's own requests in the current view.",
  },
  // 19-08: the questionnaire review list's and the alert list's exports join the Analyst List Export API, My
  // questionnaires' joins the My List Export API.
  {
    method: "get",
    path: "/v1/questionnaires/export",
    catalogueUrl: "GET:/api/v1/questionnaires/export",
    operationId: "questionnaire-workflow/export-questionnaires-for-review",
    functionId: "function.analyst_exports.list_export_api",
    functionApiId: "function.analyst_exports.list_export_api.api.02",
    roleIds: ["role.security_analyst"],
    name: "Export Questionnaires",
    description: "Exports the current authorized questionnaire review view in the requested supported format.",
  },
  {
    method: "get",
    path: "/v1/alerts/export",
    catalogueUrl: "GET:/api/v1/alerts/export",
    operationId: "analyst-insights/export-alerts",
    functionId: "function.analyst_exports.list_export_api",
    functionApiId: "function.analyst_exports.list_export_api.api.03",
    roleIds: ["role.security_analyst"],
    name: "Export Alerts",
    description: "Exports the current authorized alert view in the requested supported format.",
  },
  {
    method: "get",
    path: "/v1/my_questionnaires/export",
    catalogueUrl: "GET:/api/v1/my_questionnaires/export",
    operationId: "questionnaire-workflow/export-my-questionnaires",
    functionId: "function.my_exports.list_export_api",
    functionApiId: "function.my_exports.list_export_api.api.02",
    roleIds: ["role.requestor"],
    name: "Export My Questionnaires",
    description: "Exports the caller's own questionnaires in the current view.",
  },
  // 19-09: the reserved report export moved, unchanged, from the Reports menu Function into the Report Export API.
  {
    method: "post",
    path: "/v1/reports/{reportKey}/export",
    catalogueUrl: "POST:/api/v1/reports/{reportKey}/export",
    operationId: "analyst-insights/export-report",
    functionId: "function.reports.export_api",
    functionApiId: "function.reports.export_api.api.01",
    roleIds: ["role.security_analyst"],
    reserved: { functionId: "function.reports.reports", functionApiId: "function.reports.reports.api.03" },
    fixedTables: true,
    name: "Export Report",
    description: "Generates an export of a selected report in the requested supported format.",
  },
  // 19-10: the released assessment's export, in a Function of its own granted to both Roles, and the two assessment
  // lists' exports, joining the Analyst List Export API and the My List Export API.
  {
    method: "get",
    path: "/v1/risk_assessments/{assessmentId}/export",
    catalogueUrl: "GET:/api/v1/risk_assessments/{assessmentId}/export",
    operationId: "assessment-workflow/export-released-risk-assessment",
    functionId: "function.risk_assessments.export_api",
    functionApiId: "function.risk_assessments.export_api.api.01",
    roleIds: ["role.security_analyst", "role.requestor"],
    fixedTables: true,
    name: "Export Risk Assessment",
    description: "Exports a released risk assessment in the requested supported format.",
  },
  {
    method: "get",
    path: "/v1/risk_assessments/export",
    catalogueUrl: "GET:/api/v1/risk_assessments/export",
    operationId: "assessment-workflow/export-risk-assessments",
    functionId: "function.analyst_exports.list_export_api",
    functionApiId: "function.analyst_exports.list_export_api.api.04",
    roleIds: ["role.security_analyst"],
    name: "Export Risk Assessments",
    description: "Exports the current authorized risk assessment review view in the requested supported format.",
  },
  {
    method: "get",
    path: "/v1/my_risk_assessments/export",
    catalogueUrl: "GET:/api/v1/my_risk_assessments/export",
    operationId: "assessment-workflow/export-my-released-risk-assessments",
    functionId: "function.my_exports.list_export_api",
    functionApiId: "function.my_exports.list_export_api.api.03",
    roleIds: ["role.requestor"],
    name: "Export My Risk Assessments",
    description: "Exports the current view of the risk assessments the signed-in person takes part in.",
  },
];

/**
 * A Phase 19 export Function's description: human analyst-only, the Requestor birthright's, or (granted to both Roles)
 * the released assessment's, which the record-read check scopes; always API-only.
 */
/*
 * The Phase 19 design note, verbatim as at PHASE_19_1_BASE (7a00f8c2). Phase 19.1 appended its own note after it, so the
 * note is pinned by its own index and its text, never as the last note, and later phases append without editing this.
 */
const PHASE19_DESIGN_NOTE = "Phase 19 serves the reserved risk register and report exports at their catalogued URLs and adds the list, released-assessment, template and error-report operations of docs/contract-gaps/phase-19-exports-and-export-log.md and phase-19-import-tolerance.md. Their FunctionApis sit in human-only API Functions (function.risk_register.export_api, function.reports.export_api, function.analyst_exports.list_export_api), a Requestor-birthright API Function for own records (function.my_exports.list_export_api), one Function granted to role.security_analyst and role.requestor for the released assessment (function.risk_assessments.export_api), and the four Administration Functions for reference data; the reserved entries moved with their names, URLs and descriptions unchanged. Every export also requires its list read, and the policy refuses the service identity on every export whatever it holds (SERVICE_IDENTITY_REFUSED_OPERATIONS).";

function phase19FunctionDescription(roleIds: readonly Phase19Role[]): RegExp {
  if (roleIds.length > 1) return /^Export grant for a released risk assessment; the record-read check decides .*This API-only Function intentionally has no menuPath\.$/;
  return roleIds[0] === "role.security_analyst"
    ? /^Human analyst-only .*This API-only Function intentionally has no menuPath\.$/
    : /^Requestor birthright .*This API-only Function intentionally has no menuPath\.$/;
}

test("Phase 19 exports are API-only, granted to one Role, human Security Analyst-only or the birthright's, moved unchanged where reserved, and published as files", () => {
  const authoritativePath = path.join(repositoryDir, "docs", "references", catalogueFilename);
  const bootstrapPath = path.join(appDir, "src", "bootstrap", catalogueFilename);
  assert.equal(Buffer.compare(readFileSync(authoritativePath), readFileSync(bootstrapPath)), 0, "PHASE19_CATALOGUE_BYTE_DRIFT");
  const catalogue = parseJsonFile(authoritativePath, "PHASE19_CATALOGUE_PARSE");
  const specification = parseJsonFile(path.join(repositoryDir, "docs", "references", "specification.json"), "PHASE19_SPECIFICATION_PARSE");
  for (const route of phase19ExportRoutes) {
    const functions = catalogue.functions.filter((entry: JsonObject) => entry.id === route.functionId);
    assert.equal(functions.length, 1, `PHASE19_FUNCTION_MISSING_${route.functionId}`);
    // 19-10: function.risk_assessments.export_api holds exactly role.security_analyst and role.requestor.
    assert.deepEqual(functions[0].roleIds, route.roleIds, `PHASE19_ROLE_SCOPE_${route.functionId}`);
    assert.equal("menuPath" in functions[0], false, `PHASE19_MENU_PATH_${route.functionId}`);
    assert.match(functions[0].description, phase19FunctionDescription(route.roleIds), `PHASE19_FUNCTION_DESCRIPTION_${route.functionId}`);
    // A Function lists exactly the table's FunctionApis for it, in their id order (19-08 added the second and third).
    const tabled = phase19ExportRoutes.filter((entry) => entry.functionId === route.functionId).map((entry) => entry.functionApiId).sort();
    assert.deepEqual(functions[0].functionApiIds, tabled, `PHASE19_FUNCTION_APIS_${route.functionId}`);
    for (const role of catalogue.roles) {
      assert.equal(role.functionIds.includes(route.functionId), route.roleIds.includes(role.id), `PHASE19_ROLE_GRANT_${role.id}_${route.functionId}`);
    }
    assert.deepEqual(
      catalogue.functionApis.filter((entry: JsonObject) => entry.url === route.catalogueUrl).map((entry: JsonObject) => ({ id: entry.id, functionId: entry.functionId, name: entry.name, description: entry.description })),
      [{ id: route.functionApiId, functionId: route.functionId, name: route.name, description: route.description }],
      `PHASE19_FUNCTION_API_${route.catalogueUrl}`,
    );
    // A reserved entry moved with its name, URL and description unchanged, and its old menu Function no longer lists it.
    const reservedEntry = route.reserved;
    if (reservedEntry) {
      const reserved = catalogue.functions.find((entry: JsonObject) => entry.id === reservedEntry.functionId);
      assert.ok(reserved, `PHASE19_RESERVED_FUNCTION_MISSING_${reservedEntry.functionId}`);
      for (const id of [route.functionApiId, reservedEntry.functionApiId]) {
        assert.equal(reserved.functionApiIds.includes(id), false, `PHASE19_RESERVED_FUNCTION_STILL_LISTS_${id}`);
      }
      assert.equal(catalogue.functionApis.some((entry: JsonObject) => entry.id === reservedEntry.functionApiId), false, `PHASE19_RESERVED_ID_KEPT_${reservedEntry.functionApiId}`);
    }
    // The agent's role never holds an export; the human analyst's role holds an analyst export, the Requestor birthright its own.
    assert.equal(effectiveOperations(catalogue, "role.security_analyst").has(route.catalogueUrl), route.roleIds.includes("role.security_analyst"), `PHASE19_ANALYST_GRANT_${route.catalogueUrl}`);
    assert.ok(!effectiveOperations(catalogue, "role.security_analyst_agent").has(route.catalogueUrl), `PHASE19_AGENT_GRANT_${route.catalogueUrl}`);
    assert.equal(effectiveOperations(catalogue, "role.requestor").has(route.catalogueUrl), route.roleIds.includes("role.requestor"), `PHASE19_REQUESTOR_GRANT_${route.catalogueUrl}`);
    // The specification publishes the export as a file under exactly the two media types the server sends.
    const documented = operation(specification, route.path, route.method);
    assert.equal(documented.operationId, route.operationId, `PHASE19_OPERATION_ID_${route.path}`);
    const content = documented.responses?.["200"]?.content ?? {};
    assert.deepEqual(Object.keys(content).sort(), ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "text/csv; charset=utf-8"], `PHASE19_MEDIA_TYPES_${route.path}`);
    for (const [mediaType, value] of Object.entries(content)) {
      assert.equal((value as JsonObject).schema?.contentMediaType, mediaType, `PHASE19_CONTENT_MEDIA_TYPE_${route.path}_${mediaType}`);
    }
    if (route.method === "get") {
      assert.equal(parameter(documented, "format")?.required, true, `PHASE19_FORMAT_REQUIRED_${route.path}`);
    } else {
      // The report export's controls are a closed JSON body: format required, and no columns (UI-D5).
      const body = documented.requestBody?.content?.["application/json"]?.schema;
      assert.equal(documented.requestBody?.required, true, `PHASE19_BODY_REQUIRED_${route.path}`);
      assert.equal(body?.additionalProperties, false, `PHASE19_BODY_OPEN_${route.path}`);
      assert.deepEqual(body?.required, ["format"], `PHASE19_FORMAT_REQUIRED_${route.path}`);
      assert.deepEqual(Object.keys(body?.properties ?? {}).sort(), ["format", "query", "table", "timeZone"], `PHASE19_BODY_KEYS_${route.path}`);
    }
    // A fixed-table export takes no columns (UI-D5); the report export's controls are its body.
    for (const absent of ["page", "pageSize", "pagination[page]", "pagination[pageSize]", ...(route.fixedTables ? ["columns"] : []), ...(route.method === "post" ? ["format"] : [])]) {
      assert.equal(parameter(documented, absent), undefined, `PHASE19_PAGED_EXPORT_${route.path}_${absent}`);
    }
    for (const status of ["400", "403", "422"]) {
      assert.ok(documented.responses?.[status], `PHASE19_RESPONSE_${status}_${route.path}`);
    }
  }
  // One design note records the export Functions and the service-identity refusal set, pinned at its index with its text.
  const notes = catalogue.designNotes.filter((note: string) => note.startsWith("Phase 19 "));
  assert.equal(notes.length, 1, "PHASE19_DESIGN_NOTE_COUNT");
  assert.equal(catalogue.designNotes[13], PHASE19_DESIGN_NOTE, "PHASE19_DESIGN_NOTE_INDEX");
  for (const named of ["function.risk_register.export_api", "function.reports.export_api", "function.analyst_exports.list_export_api", "function.my_exports.list_export_api", "function.risk_assessments.export_api", "SERVICE_IDENTITY_REFUSED_OPERATIONS"]) {
    assert.ok(notes[0].includes(named), `PHASE19_DESIGN_NOTE_NAMES_${named}`);
  }
});

/*
 * 19-14 (D-13, D-31 to D-33): each collection's reference-list export, import template and error report is a FunctionApi
 * of the collection's own Administration Function, which only role.security_analyst holds, so the Security Analyst
 * Agent and the Requestor birthright never reach one. The export's catalogue URL carries `?format={format}`, as the
 * register export's does. Each is published as a file under exactly the two export media types.
 */
const administrationFileCollections = [
  { segment: "risk_types", slug: "risk-types", plural: "Risk Types", lower: "risk types" },
  { segment: "controls", slug: "controls", plural: "Controls", lower: "controls" },
  { segment: "information_systems", slug: "information-systems", plural: "Information Systems", lower: "information systems" },
  { segment: "information_assets", slug: "information-assets", plural: "Information Assets", lower: "information assets" },
] as const;

test("19-14 the reference-list exports, import templates and error reports map to their Administration Function, human Security Analyst only, and are published as files", () => {
  const authoritativePath = path.join(repositoryDir, "docs", "references", catalogueFilename);
  const bootstrapPath = path.join(appDir, "src", "bootstrap", catalogueFilename);
  assert.equal(Buffer.compare(readFileSync(authoritativePath), readFileSync(bootstrapPath)), 0, "ADMIN_FILES_CATALOGUE_BYTE_DRIFT");
  // 22-04 (D-02; G-B5): the templates and error reports moved into the Admin-only manage Functions and the reads gained
  // role.admin; 19-14's pins read the catalogue as it stood before Phase 22, through the 22 strip (PHASE22_ADMIN_REGRANT
  // pins the new state).
  const catalogue = withoutPhase21Catalogue(withoutPhase22Catalogue(parseJsonFile(authoritativePath, "ADMIN_FILES_CATALOGUE_PARSE")));
  const specification = parseJsonFile(path.join(repositoryDir, "docs", "references", "specification.json"), "ADMIN_FILES_SPECIFICATION_PARSE");
  const media = ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "text/csv; charset=utf-8"];
  for (const collection of administrationFileCollections) {
    const functionId = `function.administration.${collection.segment}`;
    const fn = catalogue.functions.find((entry: JsonObject) => entry.id === functionId);
    assert.ok(fn, `ADMIN_FILES_FUNCTION_MISSING_${functionId}`);
    assert.deepEqual(fn.roleIds, ["role.security_analyst"], `ADMIN_FILES_ROLE_SCOPE_${functionId}`);
    const operations = [
      {
        url: `GET:/api/v1/${collection.segment}/import/template`, method: "get", path: `/v1/${collection.segment}/import/template`,
        operationId: `administration/download-${collection.slug}-import-template`,
        name: `Download ${collection.plural} Import Template`, description: `Generates the ${collection.lower} import template in the requested supported format.`,
      },
      {
        url: `POST:/api/v1/${collection.segment}/import/error_report`, method: "post", path: `/v1/${collection.segment}/import/error_report`,
        operationId: `administration/download-${collection.slug}-import-error-report`,
        name: `Download ${collection.plural} Import Error Report`, description: `Rebuilds the rows of an uploaded ${collection.lower} file that were not imported, with their issues.`,
      },
      {
        url: `GET:/api/v1/${collection.segment}/export?format={format}`, method: "get", path: `/v1/${collection.segment}/export`,
        operationId: `administration/export-${collection.slug}`,
        name: `Export ${collection.plural}`, description: `Exports the ${collection.lower} list in the requested supported format, with its import columns.`,
      },
    ] as const;
    for (const expected of operations) {
      const entries = catalogue.functionApis.filter((entry: JsonObject) => entry.url === expected.url);
      assert.equal(entries.length, 1, `ADMIN_FILES_FUNCTION_API_COUNT_${expected.url}`);
      assert.deepEqual(
        { functionId: entries[0].functionId, name: entries[0].name, description: entries[0].description },
        { functionId, name: expected.name, description: expected.description },
        `ADMIN_FILES_FUNCTION_API_${expected.url}`,
      );
      assert.ok(fn.functionApiIds.includes(entries[0].id), `ADMIN_FILES_FUNCTION_LISTS_${entries[0].id}`);
      assert.ok(effectiveOperations(catalogue, "role.security_analyst").has(expected.url), `ADMIN_FILES_ANALYST_GRANT_${expected.url}`);
      assert.ok(!effectiveOperations(catalogue, "role.security_analyst_agent").has(expected.url), `ADMIN_FILES_AGENT_GRANT_${expected.url}`);
      assert.ok(!effectiveOperations(catalogue, "role.requestor").has(expected.url), `ADMIN_FILES_REQUESTOR_GRANT_${expected.url}`);

      const documented = operation(specification, expected.path, expected.method);
      assert.equal(documented.operationId, expected.operationId, `ADMIN_FILES_OPERATION_ID_${expected.path}`);
      const content = documented.responses?.["200"]?.content ?? {};
      assert.deepEqual(Object.keys(content).sort(), media, `ADMIN_FILES_MEDIA_TYPES_${expected.path}`);
      for (const [mediaType, value] of Object.entries(content)) {
        assert.equal((value as JsonObject).schema?.contentMediaType, mediaType, `ADMIN_FILES_CONTENT_MEDIA_TYPE_${expected.path}_${mediaType}`);
      }
      const rowCount = documented.responses?.["200"]?.headers?.["X-CSRM-Row-Count"];
      assert.equal(rowCount !== undefined, !expected.url.includes("/import/template"), `ADMIN_FILES_ROW_COUNT_${expected.path}`);
      for (const status of ["400", "403"]) assert.ok(documented.responses?.[status], `ADMIN_FILES_RESPONSE_${status}_${expected.path}`);
      if (expected.method === "get") {
        assert.equal(parameter(documented, "format")?.required, true, `ADMIN_FILES_FORMAT_REQUIRED_${expected.path}`);
        for (const absent of ["page", "pageSize"]) assert.equal(parameter(documented, absent), undefined, `ADMIN_FILES_PAGED_${expected.path}_${absent}`);
      } else {
        // The error report's body is closed: the file and exactly one record token, never client issues (D-32).
        const body = documented.requestBody?.content?.["multipart/form-data"]?.schema;
        assert.equal(body?.additionalProperties, false, `ADMIN_FILES_BODY_OPEN_${expected.path}`);
        assert.deepEqual(body?.required, ["file"], `ADMIN_FILES_BODY_REQUIRED_${expected.path}`);
        assert.deepEqual(Object.keys(body?.properties ?? {}).sort(), ["file", "previewDigest", "resultToken", "timeZone"], `ADMIN_FILES_BODY_KEYS_${expected.path}`);
        assert.ok(documented.responses?.["409"], `ADMIN_FILES_RESPONSE_409_${expected.path}`);
      }
      if (expected.url.includes("/export?")) assert.ok(documented.responses?.["422"], `ADMIN_FILES_RESPONSE_422_${expected.path}`);
    }
  }
});

/*
 * Phase 19.1 (docs/contract-gaps/phase-19.1-notifications.md "Affected Workstreams", change (1); the lms 98dc3bbc
 * precedent): exactly the delta Phase 19.1 adds to the shared contract and catalogue, written once as a closed list. The
 * iam- and lms-owned test below removes these keys, and no other, before hashing, so both of its digests stay as they
 * were: any other contract or grant change still changes a digest.
 */
const PHASE19_1_CONTRACT_DELTA = {
  paths: ["/v1/notifications", "/v1/notifications/summary", "/v1/notifications/read"],
  schemas: [
    "NotificationKind", "Notification", "NotificationListMeta", "NotificationListResponse", "NotificationSummary",
    "NotificationSummaryResponse", "NotificationMarkRequest", "NotificationMarkResult", "NotificationMarkResponse",
  ],
  responses: ["NotificationBadRequest", "NotificationForbidden", "NotificationNotFound"],
  functionId: "function.notifications.notifications_api",
  functionApiIds: [
    "function.notifications.notifications_api.api.01",
    "function.notifications.notifications_api.api.02",
    "function.notifications.notifications_api.api.03",
  ],
  grantedRoleIds: ["role.security_analyst", "role.requestor"],
  designNoteIndex: 14,
  designNotePrefix: "Phase 19.1 ",
} as const;

/** Every key of PHASE19_1_CONTRACT_DELTA that is not in the specification and catalogue: none once the delta has landed. */
function phase19_1DeltaMissing(specification: JsonObject, catalogue: JsonObject): string[] {
  const delta = PHASE19_1_CONTRACT_DELTA;
  const missing: string[] = [];
  for (const key of delta.paths) if (!(key in (specification.paths ?? {}))) missing.push(`path ${key}`);
  for (const key of delta.schemas) if (!(key in (specification.components?.schemas ?? {}))) missing.push(`schema ${key}`);
  for (const key of delta.responses) if (!(key in (specification.components?.responses ?? {}))) missing.push(`response ${key}`);
  if (!catalogue.functions.some((entry: JsonObject) => entry.id === delta.functionId)) missing.push(`function ${delta.functionId}`);
  for (const id of delta.functionApiIds) if (!catalogue.functionApis.some((entry: JsonObject) => entry.id === id)) missing.push(`functionApi ${id}`);
  for (const roleId of delta.grantedRoleIds) {
    if (!catalogue.roles.find((role: JsonObject) => role.id === roleId)?.functionIds.includes(delta.functionId)) missing.push(`grant ${roleId}`);
  }
  const note = catalogue.designNotes[delta.designNoteIndex];
  if (typeof note !== "string" || !note.startsWith(delta.designNotePrefix)) missing.push(`designNote ${delta.designNoteIndex}`);
  return missing;
}

/** `record` without the keys `removed` names, every other key in its order. */
function withoutKeys(record: JsonObject | undefined, removed: readonly string[]): JsonObject | undefined {
  return record === undefined ? undefined : Object.fromEntries(Object.entries(record).filter(([key]) => !removed.includes(key)));
}

/** The specification without PHASE19_1_CONTRACT_DELTA's paths, schemas and responses (the notifications tag leaves with its paths). */
function withoutPhase19_1Specification(legacy: JsonObject): JsonObject {
  const delta = PHASE19_1_CONTRACT_DELTA;
  const components = legacy.components as JsonObject;
  return { ...legacy, paths: withoutKeys(legacy.paths, delta.paths),
    components: { ...components, schemas: withoutKeys(components.schemas, delta.schemas),
      ...(components.responses === undefined ? {} : { responses: withoutKeys(components.responses, delta.responses) }) } };
}

/** The catalogue without PHASE19_1_CONTRACT_DELTA's Function, FunctionApis, role-side grants and design note. */
function withoutPhase19_1Catalogue(preserved: JsonObject): JsonObject {
  const delta = PHASE19_1_CONTRACT_DELTA;
  const grantedRoleIds: readonly string[] = delta.grantedRoleIds;
  const functionApiIds: readonly string[] = delta.functionApiIds;
  return { ...preserved,
    designNotes: preserved.designNotes.filter((note: string, index: number) => !(index === delta.designNoteIndex && note.startsWith(delta.designNotePrefix))),
    roles: preserved.roles.map((role: JsonObject) => (grantedRoleIds.includes(role.id)
      ? { ...role, functionIds: role.functionIds.filter((id: string) => id !== delta.functionId) }
      : role)),
    functions: preserved.functions.filter((entry: JsonObject) => entry.id !== delta.functionId),
    functionApis: preserved.functionApis.filter((entry: JsonObject) => !functionApiIds.includes(entry.id)) };
}

/*
 * Phase 17 (17-PLAN-CHECK iteration 2, decision 4, approved by the pilot on 2026-11-06; Phase 19.1's ruling 3 and the
 * lms 98dc3bbc precedent): exactly the delta Phase 17 adds to the shared contract and catalogue, written once as a
 * closed list that each Phase 17 contract plan extends with its own keys in the same commit. The existing keys Phase 17
 * modifies are restored from their before-images in tests/fixtures/phase17-contract-before.json, copied from
 * PHASE_17_BASE. The iam- and lms-owned test below removes the delta and restores the before-images, and nothing else,
 * before hashing, so both of its digests and the bearer count stay as they were: any other contract or grant change
 * still changes a digest.
 *
 * A new path's parameters reuse an existing component parameter or are written inline, so `parameters` stays empty
 * unless a plan adds a component parameter and lists it here (17-PLAN-CHECK re-check RA-W1). Note 15 records the Phase
 * 17 Functions, so it exists from the plan that adds the first Function (17-05).
 */
const PHASE17_CONTRACT_DELTA = {
  // 17-05: risk owner nomination's path, its request, pair result and response.
  paths: ["/v1/risk_assessments/{assessmentId}/risk_owners",
    // 17-09: release for response and close round {n}.
    "/v1/risk_assessments/{assessmentId}/response_rounds", "/v1/risk_assessments/{assessmentId}/response_rounds/{roundNumber}/close",
    // 17-11: the participant's own response and its submission (the rounds read's GET sits on 17-09's path above).
    "/v1/risk_assessments/{assessmentId}/my_response", "/v1/risk_assessments/{assessmentId}/my_response/submit",
    // 17-13: the response decisions (its one parameter reuses AssessmentId).
    "/v1/risk_assessments/{assessmentId}/response_decisions",
    // 17-14: residual reassessment (its one parameter reuses AssessmentId).
    "/v1/risk_assessments/{assessmentId}/residual_reassessments"] as readonly string[],
  schemas: ["ReleaseForResponseNotReadyErrorResponse", "ResponseIncompleteErrorResponse", "ReleaseForResponseRequirementKey",
    "RiskOwnerNominationRequest", "RiskOwnerNominationResult", "RiskOwnerNominationResponse",
    // 17-07: the participant read's detail branch and risk list item, with their stage, part, request and round components.
    "AssessmentStage", "ParticipantPart", "ParticipantRequestSummary", "ParticipantRoundSummary", "ParticipantAssessmentDetail",
    "ParticipantRiskListItem",
    // 17-08: My risk assessments' own item and response.
    "MyRiskAssessmentSummary", "MyRiskAssessmentListResponse",
    // 17-09: the round operations' request, round and response, and the analyst detail's participant, rounds, readiness and viewer.
    "ResponseRoundOpenRequest", "ResponseRound", "ResponseRoundResponse", "AssessmentParticipant", "ResponseRoundsSummary",
    "ReleaseForResponseReadiness", "ViewerParticipation",
    // 17-11: the draft envelope, the own response and its requests, and the rounds read with its responses and items.
    "ResponseDraft", "ResponseDraftRisk", "ResponseDraftControl", "MyResponse", "MyResponseResponse", "MyResponseSaveRequest",
    "MyResponseSubmitRequest", "ResponseRoundsView", "ResponseRoundView", "SubmittedResponse", "ResponseItemView", "ResponseItemDecisionView",
    // 17-13: the decisions batch's request, decision, accept values, result and response (17-13 completes 17-11's
    // ResponseItemDecisionView above, a Phase 17 key).
    "ResponseDecisionRequest", "ResponseDecision", "ResponseDecisionAccept", "ResponseDecisionResult", "ResponseDecisionResponse",
    // 17-14: residual reassessment's request (it widens five existing schemas, whose before-images the fixture holds).
    "ResidualReassessmentRequest"] as readonly string[],
  parameters: [] as readonly string[],
  responses: [] as readonly string[],
  // 17-05: risk owner nomination's Function, its FunctionApi and its role-side grant (with design note 15).
  // 17-09: response round control's Function, its FunctionApis and its role-side grant (note 15 names it).
  // 17-11: the rounds read's and the participant's own response's Functions, their four FunctionApis and their grants
  // (note 15 names them).
  // 17-13: the response decisions' Function, its FunctionApi and its role-side grant (note 15 names it).
  // 17-14: residual reassessment's Function, its FunctionApi and its role-side grant (note 15 names it).
  functionIds: ["function.risk_owners.nomination_api", "function.response_rounds.manage_api", "function.response_rounds.read_api",
    "function.response_rounds.my_response_api", "function.response_rounds.decide_api", "function.risk_ai_proposals.residual_reassessment_api"] as readonly string[],
  functionApiIds: ["function.risk_owners.nomination_api.api.01", "function.response_rounds.manage_api.api.01", "function.response_rounds.manage_api.api.02",
    "function.response_rounds.read_api.api.01",
    "function.response_rounds.my_response_api.api.01", "function.response_rounds.my_response_api.api.02", "function.response_rounds.my_response_api.api.03",
    "function.response_rounds.decide_api.api.01", "function.risk_ai_proposals.residual_reassessment_api.api.01"] as readonly string[],
  roleGrants: { "role.security_analyst": ["function.risk_owners.nomination_api", "function.response_rounds.manage_api", "function.response_rounds.read_api",
    "function.response_rounds.decide_api", "function.risk_ai_proposals.residual_reassessment_api"] as readonly string[],
    "role.requestor": ["function.response_rounds.read_api", "function.response_rounds.my_response_api"] as readonly string[] },
  designNoteIndex: 15,
  designNotePrefix: "Phase 17 ",
} as const;

type Phase17BeforeImages = {
  schemaVersion: 1;
  specification: Array<{ pointer: string; before: unknown; after: string | null }>;
  catalogue: Array<{ functionApiId: string; before: JsonObject }>;
};

/** The closed before-images of the existing keys Phase 17 modifies, copied from PHASE_17_BASE by a one-off script. */
function phase17BeforeImages(): Phase17BeforeImages {
  const fixture = parseJsonFile(path.join(appDir, "tests", "fixtures", "phase17-contract-before.json"), "PHASE17_BEFORE_IMAGES_PARSE");
  assert.equal(fixture.schemaVersion, 1, "PHASE17_BEFORE_IMAGES_VERSION");
  assert.ok(Array.isArray(fixture.specification) && Array.isArray(fixture.catalogue), "PHASE17_BEFORE_IMAGES_SHAPE");
  return fixture as Phase17BeforeImages;
}

/** Every key of PHASE17_CONTRACT_DELTA that is not in the specification and catalogue: none once the delta has landed. */
function phase17DeltaMissing(specification: JsonObject, catalogue: JsonObject): string[] {
  const delta = PHASE17_CONTRACT_DELTA;
  const missing: string[] = [];
  for (const key of delta.paths) if (!(key in (specification.paths ?? {}))) missing.push(`path ${key}`);
  for (const key of delta.schemas) if (!(key in (specification.components?.schemas ?? {}))) missing.push(`schema ${key}`);
  for (const key of delta.parameters) if (!(key in (specification.components?.parameters ?? {}))) missing.push(`parameter ${key}`);
  for (const key of delta.responses) if (!(key in (specification.components?.responses ?? {}))) missing.push(`response ${key}`);
  for (const id of delta.functionIds) if (!catalogue.functions.some((entry: JsonObject) => entry.id === id)) missing.push(`function ${id}`);
  for (const id of delta.functionApiIds) if (!catalogue.functionApis.some((entry: JsonObject) => entry.id === id)) missing.push(`functionApi ${id}`);
  for (const [roleId, functionIds] of Object.entries(delta.roleGrants)) {
    const role = catalogue.roles.find((entry: JsonObject) => entry.id === roleId);
    for (const functionId of functionIds) {
      if (!role?.functionIds.includes(functionId)) missing.push(`grant ${roleId} ${functionId}`);
      const granted = catalogue.functions.find((entry: JsonObject) => entry.id === functionId);
      if (!granted?.roleIds?.includes(roleId)) missing.push(`grant ${functionId} ${roleId}`);
    }
  }
  if (delta.functionIds.length > 0) {
    const note = catalogue.designNotes[delta.designNoteIndex];
    if (typeof note !== "string" || !note.startsWith(delta.designNotePrefix)) missing.push(`designNote ${delta.designNoteIndex}`);
  }
  return missing;
}

/** A JSON pointer's reference tokens, `~1` read as `/` and `~0` as `~`. */
function pointerTokens(pointer: string): string[] {
  assert.ok(pointer.startsWith("/") && pointer.length > 1, `PHASE17_BEFORE_IMAGE_POINTER_${pointer}`);
  return pointer.slice(1).split("/").map((token) => token.replace(/~1/g, "/").replace(/~0/g, "~"));
}

/**
 * `record` with `before` put back at `tokens`: in place when the key is there, or re-inserted directly after the key
 * `after` (first when `after` is null) when it was removed, so every parent keeps its base key order. Each object on the
 * path is copied; nothing is mutated.
 */
function withBeforeImage(record: JsonObject, tokens: readonly string[], before: unknown, after: string | null): JsonObject {
  const [key, ...rest] = tokens;
  if (rest.length > 0) {
    const child = record[key];
    assert.ok(child !== null && typeof child === "object" && !Array.isArray(child), `PHASE17_BEFORE_IMAGE_PARENT_MISSING_${key}`);
    return Object.fromEntries(Object.entries(record).map(([entryKey, value]) => [entryKey, entryKey === key ? withBeforeImage(child, rest, before, after) : value]));
  }
  if (key in record) return Object.fromEntries(Object.entries(record).map(([entryKey, value]) => [entryKey, entryKey === key ? before : value]));
  const entries = Object.entries(record);
  const index = after === null ? 0 : entries.findIndex(([entryKey]) => entryKey === after) + 1;
  assert.ok(after === null || index > 0, `PHASE17_BEFORE_IMAGE_ANCHOR_MISSING_${after}`);
  entries.splice(index, 0, [key, before]);
  return Object.fromEntries(entries);
}

/**
 * The specification without PHASE17_CONTRACT_DELTA's paths, schemas, parameters and responses, with each fixture
 * before-image put back at its pointer. The parsed specification is never mutated.
 */
function withoutPhase17Specification(legacy: JsonObject): JsonObject {
  const delta = PHASE17_CONTRACT_DELTA;
  const components = legacy.components as JsonObject;
  let result: JsonObject = { ...legacy, paths: withoutKeys(legacy.paths, delta.paths),
    components: { ...components, schemas: withoutKeys(components.schemas, delta.schemas),
      ...(components.parameters === undefined ? {} : { parameters: withoutKeys(components.parameters, delta.parameters) }),
      ...(components.responses === undefined ? {} : { responses: withoutKeys(components.responses, delta.responses) }) } };
  for (const entry of phase17BeforeImages().specification) {
    result = withBeforeImage(result, pointerTokens(entry.pointer), entry.before, entry.after);
  }
  return result;
}

/**
 * The catalogue without PHASE17_CONTRACT_DELTA's Functions, FunctionApis, role-side grants and its one design note
 * (found by its prefix: Phase 19.1's removal runs first and drops note 14), with each fixture FunctionApi put back as
 * it was, at the same index.
 */
function withoutPhase17Catalogue(preserved: JsonObject): JsonObject {
  const delta = PHASE17_CONTRACT_DELTA;
  const grants: Readonly<Record<string, readonly string[]>> = delta.roleGrants;
  const beforeApis = new Map(phase17BeforeImages().catalogue.map((entry) => [entry.functionApiId, entry.before]));
  return { ...preserved,
    designNotes: preserved.designNotes.filter((note: string) => !note.startsWith(delta.designNotePrefix)),
    roles: preserved.roles.map((role: JsonObject) => (grants[role.id] === undefined
      ? role
      : { ...role, functionIds: role.functionIds.filter((id: string) => !grants[role.id].includes(id)) })),
    functions: preserved.functions.filter((entry: JsonObject) => !delta.functionIds.includes(entry.id)),
    functionApis: preserved.functionApis
      .filter((entry: JsonObject) => !delta.functionApiIds.includes(entry.id))
      .map((entry: JsonObject) => beforeApis.get(entry.id) ?? entry) };
}

/*
 * Phase 17.1 (17.1-PLAN-CHECK iteration 2, X1 and decision 2, approved by the pilot on 2026-11-08, as Phase 17's
 * decision 4; "Revision (iteration 2)" form 7): exactly the delta Phase 17.1 adds to the shared contract and catalogue,
 * written once as a closed list that each Phase 17.1 contract plan extends with its own keys in the same commit. The
 * existing keys Phase 17.1 modifies that no earlier delta restores or removes are restored from their before-images in
 * tests/fixtures/phase17-1-contract-before.json, copied from PHASE_17_1_BASE. Its restoration runs before Phase 19.1's
 * and Phase 17's, which then restore the keys they own, so both digests and the bearer count stay as they were and
 * Phase 17's delta is never reopened.
 *
 * 17.1-03 adds the four error components and modifies only keys an earlier delta restores (the two reason schemas and
 * RiskHistoryEvent from phase17-contract-before.json) or removes (NotificationKind and Notification, Phase 19.1's), so
 * its fixture is empty. Note 16 records the Phase 17.1 Functions from the plan that adds the first one (17.1-05).
 * 17.1-06 enters the fixture's first before-images: RiskMutationRequest and the risk update and create paths, which gain
 * the executive approver and its refusal (Task 1), and the risk update FunctionApi, whose description names it (Task 2).
 * 17.1-09 enters AnalystRiskDetail, which gains each risk's decision facts; AnalystAssessmentDetail's widening sits in
 * Phase 17's before-image, and ParticipantAssessmentDetail's and ParticipantRiskListItem's in Phase 17's strips.
 */
const PHASE17_1_CONTRACT_DELTA = {
  // 17.1-05 Task 1: "Mark reviewed" and its Undo; Task 2: the eligible-colleague read, asking and approving.
  paths: ["/v1/risk_assessments/{assessmentId}/review", "/v1/risk_assessments/{assessmentId}/review/undo",
    "/v1/risk_assessments/{assessmentId}/peer_approvers", "/v1/risk_assessments/{assessmentId}/peer_approver",
    "/v1/risk_assessments/{assessmentId}/peer_approval",
    // 17.1-06 Task 2: "Set one executive approver for every High and Critical risk".
    "/v1/risk_assessments/{assessmentId}/executive_approvers",
    // 17.1-07 Task 1: "Submit final assessment"; Task 3: "Recall round {n}".
    "/v1/risk_assessments/{assessmentId}/acceptance_rounds",
    "/v1/risk_assessments/{assessmentId}/acceptance_rounds/{roundNumber}/recall",
    // 17.1-08 Task 1: "Record decisions".
    "/v1/risk_assessments/{assessmentId}/risk_decisions"] as readonly string[],
  // 17.1-03: the readiness, release-and-close and executive approver refusal schemas, with the readiness item.
  schemas: ["AcceptanceReadinessErrorResponse", "AcceptanceReadinessOutstandingItem", "ReleaseNotReadyErrorResponse",
    "ExecutiveApproverRefusalErrorResponse",
    // 17.1-05 Task 1: the review block, its response and the Undo's body.
    "AssessmentReviewState", "AssessmentReviewResponse", "UndoReviewRequest",
    // 17.1-05 Task 2: the ask's and the approval's bodies and the eligible-colleague read.
    "PeerApproverRequest", "PeerApprovalRequest", "PeerApproversResponse",
    // 17.1-06 Task 2: the executive approver batch's body, result and response.
    "ExecutiveApproverBatchRequest", "ExecutiveApproverBatchResult", "ExecutiveApproverBatchResponse",
    // 17.1-07 Task 1: the submission's body, the acceptance round and its response.
    "SubmitFinalAssessmentRequest", "AcceptanceRound", "AcceptanceRoundResponse",
    // 17.1-07 Task 3: the recall's body; Task 4: the acceptance read's decision row, view and response.
    "RecallAcceptanceRoundRequest", "RiskDecisionView", "AcceptanceView", "AcceptanceViewResponse",
    // 17.1-08 Task 1: the decision batch's item, body, result and response, and its per-item refusal (new decision 23).
    "RiskDecisionItem", "RiskDecisionBatchRequest", "RiskDecisionBatchResult", "RiskDecisionBatchResponse",
    "RiskDecisionRefusalErrorResponse",
    // 17.1-09 Task 1: the participant projection's authority, recommendation, viewer's act and review disclosure.
    "RiskAuthority", "RiskRecommendation", "ViewerDecisionAct", "ParticipantReviewDisclosure",
    // 17.1-09 Task 2: the analyst detail's round summary, its progress, the allowed action and the between-rounds outlook.
    "AcceptanceProgress", "AcceptanceRoundSummary", "AssessmentAllowedAction", "DecisionOutlook",
    // 17.1-10 Task 1: release and close's body (the release path itself is a before-image). Code review BW-01 (ruling 40;
    // record 3's amendment of 2026-11-15) widens its lastDecisionId to string | null: a key 17.1 added, so no before-image.
    "ReleaseAndCloseRequest",
    // 17.1-12 Task 4: the Risk Register risk detail's decision group (RiskDetail itself is a before-image).
    "RegisterRiskDecision"] as readonly string[],
  parameters: [] as readonly string[],
  responses: [] as readonly string[],
  // 17.1-05: the review Function (Task 1) and the peer approval Function (Task 2) with their FunctionApis, granted
  // to role.security_analyst alone; 17.1-06 Task 2: the executive approver naming Function, likewise; 17.1-07 Task 1: the
  // acceptance rounds Function with its submit FunctionApi, likewise.
  functionIds: ["function.assessment_review.review_api", "function.assessment_review.peer_approval_api",
    "function.risk_owners.executive_approvers_api", "function.acceptance_rounds.manage_api",
    "function.acceptance_rounds.read_api",
    // 17.1-08 Task 1: the decision Function, granted to the birthright alone.
    "function.risk_decisions.record_api"] as readonly string[],
  functionApiIds: ["function.assessment_review.review_api.api.01", "function.assessment_review.review_api.api.02",
    "function.assessment_review.peer_approval_api.api.01", "function.assessment_review.peer_approval_api.api.02",
    "function.assessment_review.peer_approval_api.api.03", "function.risk_owners.executive_approvers_api.api.01",
    "function.acceptance_rounds.manage_api.api.01", "function.acceptance_rounds.manage_api.api.02",
    "function.acceptance_rounds.read_api.api.01", "function.risk_decisions.record_api.api.01"] as readonly string[],
  roleGrants: {
    "role.security_analyst": ["function.assessment_review.review_api", "function.assessment_review.peer_approval_api",
      "function.risk_owners.executive_approvers_api", "function.acceptance_rounds.manage_api",
      "function.acceptance_rounds.read_api"] as readonly string[],
    // 17.1-07 Task 4: the acceptance read through the birthright.
    // 17.1-08 Task 1: the decision operation through the birthright.
    "role.requestor": ["function.acceptance_rounds.read_api", "function.risk_decisions.record_api"] as readonly string[],
  },
  designNoteIndex: 16,
  designNotePrefix: "Phase 17.1 ",
} as const;

/** The closed before-images of the existing keys Phase 17.1 modifies that no earlier delta restores, from PHASE_17_1_BASE. */
function phase17_1BeforeImages(): Phase17BeforeImages {
  const fixture = parseJsonFile(path.join(appDir, "tests", "fixtures", "phase17-1-contract-before.json"), "PHASE17_1_BEFORE_IMAGES_PARSE");
  assert.equal(fixture.schemaVersion, 1, "PHASE17_1_BEFORE_IMAGES_VERSION");
  assert.ok(Array.isArray(fixture.specification) && Array.isArray(fixture.catalogue), "PHASE17_1_BEFORE_IMAGES_SHAPE");
  return fixture as Phase17BeforeImages;
}

/** Every key of PHASE17_1_CONTRACT_DELTA that is not in the specification and catalogue: none once the delta has landed. */
function phase17_1DeltaMissing(specification: JsonObject, catalogue: JsonObject): string[] {
  const delta = PHASE17_1_CONTRACT_DELTA;
  const missing: string[] = [];
  for (const key of delta.paths) if (!(key in (specification.paths ?? {}))) missing.push(`path ${key}`);
  for (const key of delta.schemas) if (!(key in (specification.components?.schemas ?? {}))) missing.push(`schema ${key}`);
  for (const key of delta.parameters) if (!(key in (specification.components?.parameters ?? {}))) missing.push(`parameter ${key}`);
  for (const key of delta.responses) if (!(key in (specification.components?.responses ?? {}))) missing.push(`response ${key}`);
  for (const id of delta.functionIds) if (!catalogue.functions.some((entry: JsonObject) => entry.id === id)) missing.push(`function ${id}`);
  for (const id of delta.functionApiIds) if (!catalogue.functionApis.some((entry: JsonObject) => entry.id === id)) missing.push(`functionApi ${id}`);
  for (const [roleId, functionIds] of Object.entries(delta.roleGrants)) {
    const role = catalogue.roles.find((entry: JsonObject) => entry.id === roleId);
    for (const functionId of functionIds) {
      if (!role?.functionIds.includes(functionId)) missing.push(`grant ${roleId} ${functionId}`);
      const granted = catalogue.functions.find((entry: JsonObject) => entry.id === functionId);
      if (!granted?.roleIds?.includes(roleId)) missing.push(`grant ${functionId} ${roleId}`);
    }
  }
  if (delta.functionIds.length > 0) {
    const note = catalogue.designNotes[delta.designNoteIndex];
    if (typeof note !== "string" || !note.startsWith(delta.designNotePrefix)) missing.push(`designNote ${delta.designNoteIndex}`);
  }
  return missing;
}

/**
 * The specification without PHASE17_1_CONTRACT_DELTA's paths, schemas, parameters and responses, with each fixture
 * before-image put back at its pointer. The parsed specification is never mutated.
 */
function withoutPhase17_1Specification(legacy: JsonObject): JsonObject {
  const delta = PHASE17_1_CONTRACT_DELTA;
  const components = legacy.components as JsonObject;
  let result: JsonObject = { ...legacy, paths: withoutKeys(legacy.paths, delta.paths),
    components: { ...components, schemas: withoutKeys(components.schemas, delta.schemas),
      ...(components.parameters === undefined ? {} : { parameters: withoutKeys(components.parameters, delta.parameters) }),
      ...(components.responses === undefined ? {} : { responses: withoutKeys(components.responses, delta.responses) }) } };
  for (const entry of phase17_1BeforeImages().specification) {
    result = withBeforeImage(result, pointerTokens(entry.pointer), entry.before, entry.after);
  }
  return result;
}

/**
 * The catalogue without PHASE17_1_CONTRACT_DELTA's Functions, FunctionApis, role-side grants and its one design note
 * (found by its prefix, which no earlier note starts with), with each fixture FunctionApi put back as it was, in place.
 */
function withoutPhase17_1Catalogue(preserved: JsonObject): JsonObject {
  const delta = PHASE17_1_CONTRACT_DELTA;
  const grants: Readonly<Record<string, readonly string[]>> = delta.roleGrants;
  const beforeApis = new Map(phase17_1BeforeImages().catalogue.map((entry) => [entry.functionApiId, entry.before]));
  return { ...preserved,
    designNotes: preserved.designNotes.filter((note: string) => !note.startsWith(delta.designNotePrefix)),
    roles: preserved.roles.map((role: JsonObject) => (grants[role.id] === undefined
      ? role
      : { ...role, functionIds: role.functionIds.filter((id: string) => !grants[role.id].includes(id)) })),
    functions: preserved.functions.filter((entry: JsonObject) => !delta.functionIds.includes(entry.id)),
    functionApis: preserved.functionApis
      .filter((entry: JsonObject) => !delta.functionApiIds.includes(entry.id))
      .map((entry: JsonObject) => beforeApis.get(entry.id) ?? entry) };
}

test("Phase 17.1's delta removal strips exactly its own keys and leaves every other key in place (decision 2)", () => {
  const specification = parseJsonFile(path.join(repositoryDir, "docs/references/specification.json"), "PHASE17_1_DELTA_SPEC");
  const catalogue = parseJsonFile(path.join(repositoryDir, "docs", "references", catalogueFilename), "PHASE17_1_DELTA_CATALOGUE");
  // 17.1-03 modifies only keys an earlier delta restores or removes; 17.1-06 Task 1 enters the first before-images, each
  // restored in its base position (the key that preceded it at PHASE_17_1_BASE), and Task 2 the risk update FunctionApi.
  const images = phase17_1BeforeImages();
  assert.deepEqual(images.specification.map((entry) => [entry.pointer, entry.after]), [
    ["/components/schemas/RiskMutationRequest", "RiskDetailErrorResponse"],
    ["/paths/~1v1~1risks~1{riskId}", "/v1/risks/export"],
    ["/paths/~1v1~1risk_assessments~1{assessmentId}~1risks", "/v1/risk_assessments/{assessmentId}/ai_proposal_decisions"],
    // 17.1-09 Task 2: each analyst risk gains its decision facts.
    ["/components/schemas/AnalystRiskDetail", "RiskWithdrawal"],
    // 17.1-10 Task 1: the release path becomes release and close (its body, its 409 and its wording).
    ["/paths/~1v1~1risk_assessments~1{assessmentId}~1release", "/v1/users"],
    // 17.1-10 Task 3: an outstanding risk requirement names who its decision waits on.
    ["/components/schemas/ReleaseReadinessRiskRequirement", "ReleaseReadinessAssessmentRequirement"],
    // 17.1-11 Task 3: the analyst list and its export take filters[peer] (UI-D14).
    ["/paths/~1v1~1risk_assessments", "/v1/assessment_draft_jobs/{jobId}/retry"],
    ["/paths/~1v1~1risk_assessments~1export", "/v1/risk_assessments/status_summary"],
    // 17.1-12 Task 4: the Risk Register risk detail gains its decision group.
    ["/components/schemas/RiskDetail", "RiskDetailControlImplementation"],
  ], "PHASE17_1_BEFORE_IMAGES_NOT_THIS_PLANS");
  // 17.1-06 Task 2: the risk update; 17.1-10 Task 3: the release FunctionApi renamed release and close (D-46, D-60).
  assert.deepEqual(images.catalogue.map((entry) => entry.functionApiId), ["function.risk_register.risk_details.api.02",
    "function.risk_assessments.risk_assessment_details.api.08"], "PHASE17_1_CATALOGUE_BEFORE_IMAGES_NOT_THIS_PLANS");
  const frozen = JSON.stringify(specification);
  const stripped = withoutPhase17_1Specification(specification);
  assert.equal(JSON.stringify(specification), frozen, "PHASE17_1_REMOVAL_MUTATED_THE_SPECIFICATION");
  const schemas = stripped.components.schemas as JsonObject;
  for (const key of PHASE17_1_CONTRACT_DELTA.schemas) assert.equal(key in schemas, false, `PHASE17_1_SCHEMA_NOT_REMOVED_${key}`);
  // Every other key survives in its order, so a key the delta does not list still changes the digest.
  const kept = Object.keys(specification.components.schemas).filter((key) => !PHASE17_1_CONTRACT_DELTA.schemas.includes(key));
  assert.deepEqual(Object.keys(schemas), kept, "PHASE17_1_REMOVAL_MOVED_A_KEY");
  const unlisted = { ...specification, components: { ...specification.components, schemas: { ...specification.components.schemas, UnlistedPhase17_1Schema: { type: "string" } } } };
  assert.ok("UnlistedPhase17_1Schema" in withoutPhase17_1Specification(unlisted).components.schemas, "PHASE17_1_REMOVAL_DROPPED_AN_UNLISTED_KEY");
  // Design note 16 names every Phase 17.1 Function (17.1-05's two, 17.1-06's executive approver naming).
  const note16 = catalogue.designNotes[PHASE17_1_CONTRACT_DELTA.designNoteIndex] as string;
  assert.ok(note16.startsWith(PHASE17_1_CONTRACT_DELTA.designNotePrefix), "PHASE17_1_NOTE_16_PREFIX");
  for (const id of PHASE17_1_CONTRACT_DELTA.functionIds) assert.ok(note16.includes(id), `PHASE17_1_NOTE_16_MISSING_${id}`);
  // From 17.1-05, the catalogue removal strips exactly the delta's Functions, FunctionApis, grants and design note 16.
  const strippedCatalogue = withoutPhase17_1Catalogue(catalogue);
  // 17.2-04 Task 1: note 17 follows note 16, so the 17.2 strip comes off first (form 7); 18-07: and note 18 before it.
  assert.deepEqual(withoutPhase17_1Catalogue(withoutPhase17_2Catalogue(withoutPhase18Catalogue(withoutPhase20Catalogue(withoutPhase21Catalogue(withoutPhase22Catalogue(catalogue)))))).designNotes, withoutPhase20Catalogue(withoutPhase21Catalogue(withoutPhase22Catalogue(catalogue))).designNotes.slice(0, PHASE17_1_CONTRACT_DELTA.designNoteIndex), "PHASE17_1_CATALOGUE_REMOVAL_NOTES");
  assert.deepEqual(strippedCatalogue.functions.map((entry: JsonObject) => entry.id),
    catalogue.functions.map((entry: JsonObject) => entry.id).filter((id: string) => !PHASE17_1_CONTRACT_DELTA.functionIds.includes(id)), "PHASE17_1_CATALOGUE_REMOVAL_FUNCTIONS");
  assert.deepEqual(strippedCatalogue.functionApis.map((entry: JsonObject) => entry.id),
    catalogue.functionApis.map((entry: JsonObject) => entry.id).filter((id: string) => !PHASE17_1_CONTRACT_DELTA.functionApiIds.includes(id)), "PHASE17_1_CATALOGUE_REMOVAL_FUNCTION_APIS");
  assert.deepEqual({ ...strippedCatalogue, designNotes: [], functions: [], functionApis: [], roles: [] },
    { ...catalogue, designNotes: [], functions: [], functionApis: [], roles: [] }, "PHASE17_1_CATALOGUE_REMOVAL_CHANGED_THE_CATALOGUE");
});

/*
 * Phase 17.2 (17.2-PLAN-CHECK "Canonical forms (17.2)" form 7, F-B7; docs/contract-gaps/phase-17.2-contest-points.md,
 * "Affected Workstreams" position 4): exactly the delta Phase 17.2 adds to the shared contract and catalogue, written
 * once as a closed list that each Phase 17.2 contract plan extends with its own keys in the same commit. The existing
 * keys Phase 17.2 modifies that no earlier delta restores or removes are restored from their before-images in
 * tests/fixtures/phase17-2-contract-before.json, copied from PHASE_17_2_BASE. Its restoration runs first, before Phase
 * 17.1's, 19.1's and 17's, which then restore the keys they own, so both digests and the bearer count stay as they were
 * and no earlier delta is reopened.
 *
 * 17.2-03 adds ContestPointLimitErrorResponse and modifies only keys an earlier delta restores or removes: the two reason
 * schemas, AssessmentWorkflowErrorResponse and QuestionnaireWorkflowErrorResponse (their reason enums and descriptions),
 * which phase17-contract-before.json restores whole, and ReleaseNotReadyErrorResponse (its optional contestPoints), which
 * PHASE17_1_CONTRACT_DELTA strips whole. So its fixture is empty. Note 17 records the Phase 17.2 Functions from the plan
 * that adds the first one (17.2-04).
 *
 * 17.2-04 adds the eight contest point operations on seven new paths, their schemas, the three contest Functions with
 * their FunctionApis and grants, and design note 17, task by task. Every key it adds is new and it modifies no existing
 * key, so the fixture stays empty. From its Task 1, Phase 17's design-note length pins and Phase 17.1's note removal read
 * the catalogue through the 17.2 strip first.
 */
const PHASE17_2_CONTRACT_DELTA = {
  paths: [
    // 17.2-04 Task 1: raising a contest point.
    "/v1/risk_assessments/{assessmentId}/contest_points",
    // 17.2-04 Task 2: one point with its thread, and replies (the list is a GET on Task 1's path).
    "/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}",
    "/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/replies",
    // 17.2-04 Task 3: a Security Analyst's answer.
    "/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/answers",
    // 17.2-04 Task 4: the raiser's resolve, withdraw and undo.
    "/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/resolve",
    "/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/withdraw",
    "/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/undo",
    // 17.2-05 Task 1: a risk owner's or executive approver's send back.
    "/v1/risk_assessments/{assessmentId}/acceptance_rounds/{roundNumber}/return",
    // 17.2-08 Task 1: the assessment history, round by round.
    "/v1/risk_assessments/{assessmentId}/history",
  ] as readonly string[],
  schemas: [
    // 17.2-03: the contest point limit refusal schema.
    "ContestPointLimitErrorResponse",
    // 17.2-04 Task 1: the raise's request and the point it answers with.
    "ContestTargetInput", "RaiseContestPointRequest", "ContestTargetView", "ContestPointSummary", "ContestEntryView",
    "ContestSnapshotView", "SnapshotComparison", "ContestViewerActs", "ContestPointDetail", "ContestPointResponse",
    // 17.2-04 Task 2: the list's page, the reply and the entry it answers with.
    "ContestPointListResponse", "ContestReplyRequest", "ContestEntryResponse",
    // 17.2-04 Task 3: the answer's request.
    "ContestAnswerRequest",
    // 17.2-04 Task 4: the closing acts' and the undo's requests.
    "ContestClosingActRequest", "ContestUndoRequest",
    // 17.2-05 Task 1: the send back's request (AcceptanceRound's returned outcome, closedByParts and widened outcomeReason
    // are inside a PHASE17_1_CONTRACT_DELTA key, stripped whole, so they add no key here).
    "ReturnAcceptanceRoundRequest",
    // 17.2-07 Task 1: the participant detail's raise vocabulary, contest counts, latest closed round and the viewer's acts
    // (ParticipantAssessmentDetail itself is a PHASE17_CONTRACT_DELTA key, stripped whole).
    "ContestTargetVocabulary", "ContestTargetCount", "ContestFacts", "LatestRoundOutcome", "ViewerContestActs",
    // 17.2-07 Task 2: the analyst detail's answer permission (AnalystAssessmentDetail, which phase17-contract-before.json
    // restores, also references ViewerContestActs; RiskDecisionView and ViewerDecisionAct are PHASE17_1_CONTRACT_DELTA keys).
    // 17.2-13 (ruling 31): AnalystAssessmentDetail also gains the nullable contestTargetVocabulary, a reference to this
    // delta's ContestTargetVocabulary, inside the key phase17-contract-before.json restores, so it adds no key here.
    "ViewerContestAnswer",
    // 17.2-08 Task 1: the history's event kinds, events, windows and response (every key new: no before-image).
    "HistoryEventKind", "HistoryEventView", "HistoryWindowView", "AssessmentHistory", "AssessmentHistoryResponse",
  ] as readonly string[],
  parameters: [] as readonly string[],
  responses: [] as readonly string[],
  functionIds: [
    // 17.2-04 Task 1: the raiser's Function.
    "function.contest_points.raise_api",
    // 17.2-04 Task 2: the readers' Function.
    "function.contest_points.read_api",
    // 17.2-04 Task 3: the answerers' Function.
    "function.contest_points.answer_api",
  ] as readonly string[],
  functionApiIds: [
    // 17.2-04 Task 1: raising a contest point.
    "function.contest_points.raise_api.api.01",
    // 17.2-04 Task 2: the list, one point and a reply.
    "function.contest_points.read_api.api.01", "function.contest_points.read_api.api.02", "function.contest_points.read_api.api.03",
    // 17.2-04 Task 3: a Security Analyst's answer.
    "function.contest_points.answer_api.api.01",
    // 17.2-04 Task 4: the raiser's resolve, withdraw and undo.
    "function.contest_points.raise_api.api.02", "function.contest_points.raise_api.api.03", "function.contest_points.raise_api.api.04",
    // 17.2-05 Task 1: a risk owner's or executive approver's send back.
    "function.contest_points.raise_api.api.05",
    // 17.2-08 Task 1: the assessment history (the Function and its grants are 17.2-04's).
    "function.contest_points.read_api.api.04",
  ] as readonly string[],
  roleGrants: {
    // 17.2-04 Task 2: the readers' Function; Task 3: the answerers' Function.
    "role.security_analyst": ["function.contest_points.read_api", "function.contest_points.answer_api"] as readonly string[],
    // 17.2-04 Task 1: the raiser's Function, through the Requestor birthright; Task 2: the readers' Function.
    "role.requestor": ["function.contest_points.raise_api", "function.contest_points.read_api"] as readonly string[],
  },
  designNoteIndex: 17,
  designNotePrefix: "Phase 17.2 ",
} as const;

/** The closed before-images of the existing keys Phase 17.2 modifies that no earlier delta restores, from PHASE_17_2_BASE. */
function phase17_2BeforeImages(): Phase17BeforeImages {
  const fixture = parseJsonFile(path.join(appDir, "tests", "fixtures", "phase17-2-contract-before.json"), "PHASE17_2_BEFORE_IMAGES_PARSE");
  assert.equal(fixture.schemaVersion, 1, "PHASE17_2_BEFORE_IMAGES_VERSION");
  assert.ok(Array.isArray(fixture.specification) && Array.isArray(fixture.catalogue), "PHASE17_2_BEFORE_IMAGES_SHAPE");
  return fixture as Phase17BeforeImages;
}

/** Every key of PHASE17_2_CONTRACT_DELTA that is not in the specification and catalogue: none once the delta has landed. */
function phase17_2DeltaMissing(specification: JsonObject, catalogue: JsonObject): string[] {
  const delta = PHASE17_2_CONTRACT_DELTA;
  const missing: string[] = [];
  for (const key of delta.paths) if (!(key in (specification.paths ?? {}))) missing.push(`path ${key}`);
  for (const key of delta.schemas) if (!(key in (specification.components?.schemas ?? {}))) missing.push(`schema ${key}`);
  for (const key of delta.parameters) if (!(key in (specification.components?.parameters ?? {}))) missing.push(`parameter ${key}`);
  for (const key of delta.responses) if (!(key in (specification.components?.responses ?? {}))) missing.push(`response ${key}`);
  for (const id of delta.functionIds) if (!catalogue.functions.some((entry: JsonObject) => entry.id === id)) missing.push(`function ${id}`);
  for (const id of delta.functionApiIds) if (!catalogue.functionApis.some((entry: JsonObject) => entry.id === id)) missing.push(`functionApi ${id}`);
  for (const [roleId, functionIds] of Object.entries(delta.roleGrants)) {
    const role = catalogue.roles.find((entry: JsonObject) => entry.id === roleId);
    for (const functionId of functionIds) {
      if (!role?.functionIds.includes(functionId)) missing.push(`grant ${roleId} ${functionId}`);
      const granted = catalogue.functions.find((entry: JsonObject) => entry.id === functionId);
      if (!granted?.roleIds?.includes(roleId)) missing.push(`grant ${functionId} ${roleId}`);
    }
  }
  if (delta.functionIds.length > 0) {
    const note = catalogue.designNotes[delta.designNoteIndex];
    if (typeof note !== "string" || !note.startsWith(delta.designNotePrefix)) missing.push(`designNote ${delta.designNoteIndex}`);
  }
  return missing;
}

/**
 * The specification without PHASE17_2_CONTRACT_DELTA's paths, schemas, parameters and responses, with each fixture
 * before-image put back at its pointer. The parsed specification is never mutated.
 */
function withoutPhase17_2Specification(legacy: JsonObject): JsonObject {
  const delta = PHASE17_2_CONTRACT_DELTA;
  const components = legacy.components as JsonObject;
  let result: JsonObject = { ...legacy, paths: withoutKeys(legacy.paths, delta.paths),
    components: { ...components, schemas: withoutKeys(components.schemas, delta.schemas),
      ...(components.parameters === undefined ? {} : { parameters: withoutKeys(components.parameters, delta.parameters) }),
      ...(components.responses === undefined ? {} : { responses: withoutKeys(components.responses, delta.responses) }) } };
  for (const entry of phase17_2BeforeImages().specification) {
    result = withBeforeImage(result, pointerTokens(entry.pointer), entry.before, entry.after);
  }
  return result;
}

/**
 * The catalogue without PHASE17_2_CONTRACT_DELTA's Functions, FunctionApis, role-side grants and its one design note
 * (found by its prefix, which no earlier note starts with), with each fixture FunctionApi put back as it was, in place.
 */
function withoutPhase17_2Catalogue(preserved: JsonObject): JsonObject {
  const delta = PHASE17_2_CONTRACT_DELTA;
  const grants: Readonly<Record<string, readonly string[]>> = delta.roleGrants;
  const beforeApis = new Map(phase17_2BeforeImages().catalogue.map((entry) => [entry.functionApiId, entry.before]));
  return { ...preserved,
    designNotes: preserved.designNotes.filter((note: string) => !note.startsWith(delta.designNotePrefix)),
    roles: preserved.roles.map((role: JsonObject) => (grants[role.id] === undefined
      ? role
      : { ...role, functionIds: role.functionIds.filter((id: string) => !grants[role.id].includes(id)) })),
    functions: preserved.functions.filter((entry: JsonObject) => !delta.functionIds.includes(entry.id)),
    functionApis: preserved.functionApis
      .filter((entry: JsonObject) => !delta.functionApiIds.includes(entry.id))
      .map((entry: JsonObject) => beforeApis.get(entry.id) ?? entry) };
}

test("Phase 17.2's delta removal strips exactly its own keys and leaves every other key in place (form 7)", () => {
  const specification = parseJsonFile(path.join(repositoryDir, "docs/references/specification.json"), "PHASE17_2_DELTA_SPEC");
  const catalogue = parseJsonFile(path.join(repositoryDir, "docs", "references", catalogueFilename), "PHASE17_2_DELTA_CATALOGUE");
  // 17.2-03 modifies only keys an earlier delta restores or removes, so the fixture starts empty; 17.2-06 Task 1 enters
  // the first before-image, restored in its base position (the key that preceded it at PHASE_17_2_BASE).
  const images = phase17_2BeforeImages();
  assert.deepEqual(images.specification.map((entry) => [entry.pointer, entry.after]), [
    // 17.2-06 Task 1: an outstanding contest item lists its open points.
    ["/components/schemas/ReleaseReadinessAssessmentRequirement", "ReleaseReadinessRequirement"],
  ], "PHASE17_2_BEFORE_IMAGES_NOT_THIS_PLANS");
  assert.deepEqual(images.catalogue.map((entry) => entry.functionApiId), [], "PHASE17_2_CATALOGUE_BEFORE_IMAGES_NOT_THIS_PLANS");
  const frozen = JSON.stringify(specification);
  const stripped = withoutPhase17_2Specification(specification);
  assert.equal(JSON.stringify(specification), frozen, "PHASE17_2_REMOVAL_MUTATED_THE_SPECIFICATION");
  const schemas = stripped.components.schemas as JsonObject;
  for (const key of PHASE17_2_CONTRACT_DELTA.schemas) assert.equal(key in schemas, false, `PHASE17_2_SCHEMA_NOT_REMOVED_${key}`);
  // Every other key survives in its order, so a key the delta does not list still changes the digest.
  const kept = Object.keys(specification.components.schemas).filter((key) => !PHASE17_2_CONTRACT_DELTA.schemas.includes(key));
  assert.deepEqual(Object.keys(schemas), kept, "PHASE17_2_REMOVAL_MOVED_A_KEY");
  for (const key of PHASE17_2_CONTRACT_DELTA.paths) assert.equal(key in stripped.paths, false, `PHASE17_2_PATH_NOT_REMOVED_${key}`);
  assert.deepEqual(Object.keys(stripped.paths), Object.keys(specification.paths).filter((key) => !PHASE17_2_CONTRACT_DELTA.paths.includes(key)), "PHASE17_2_REMOVAL_MOVED_A_PATH");
  const unlisted = { ...specification, components: { ...specification.components, schemas: { ...specification.components.schemas, UnlistedPhase17_2Schema: { type: "string" } } } };
  assert.ok("UnlistedPhase17_2Schema" in withoutPhase17_2Specification(unlisted).components.schemas, "PHASE17_2_REMOVAL_DROPPED_AN_UNLISTED_KEY");
  // The modified keys an earlier delta owns stay for that delta: the 17.2 strip leaves them as they are.
  for (const key of ["AssessmentWorkflowErrorResponse", "QuestionnaireWorkflowErrorResponse", "ReleaseNotReadyErrorResponse"]) {
    assert.deepEqual(schemas[key], specification.components.schemas[key], `PHASE17_2_REMOVAL_CHANGED_${key}`);
  }
  // Design note 17 names the three Phase 17.2 Functions and that the two types have no core route (17.2-04 Task 1).
  const note17 = catalogue.designNotes[PHASE17_2_CONTRACT_DELTA.designNoteIndex] as string;
  assert.ok(note17.startsWith(PHASE17_2_CONTRACT_DELTA.designNotePrefix), "PHASE17_2_NOTE_17_PREFIX");
  // 18-07: note 17 is the last note before Phase 18's, so it is read through the 18 strip (form 7).
  assert.equal(withoutPhase18Catalogue(withoutPhase20Catalogue(withoutPhase21Catalogue(withoutPhase22Catalogue(catalogue)))).designNotes.length, PHASE17_2_CONTRACT_DELTA.designNoteIndex + 1, "PHASE17_2_NOTE_17_IS_LAST");
  for (const id of ["function.contest_points.read_api", "function.contest_points.raise_api", "function.contest_points.answer_api", ...PHASE17_2_CONTRACT_DELTA.functionIds]) {
    assert.ok(note17.includes(id), `PHASE17_2_NOTE_17_MISSING_${id}`);
  }
  assert.ok(note17.includes("no core route"), "PHASE17_2_NOTE_17_CORE_ROUTES");
  // The catalogue removal strips exactly the delta's Functions, FunctionApis, grants and design note 17.
  const strippedCatalogue = withoutPhase17_2Catalogue(catalogue);
  assert.deepEqual(withoutPhase17_2Catalogue(withoutPhase18Catalogue(withoutPhase20Catalogue(withoutPhase21Catalogue(withoutPhase22Catalogue(catalogue))))).designNotes, withoutPhase20Catalogue(withoutPhase21Catalogue(withoutPhase22Catalogue(catalogue))).designNotes.slice(0, PHASE17_2_CONTRACT_DELTA.designNoteIndex), "PHASE17_2_CATALOGUE_REMOVAL_NOTES");
  assert.deepEqual(strippedCatalogue.functions.map((entry: JsonObject) => entry.id),
    catalogue.functions.map((entry: JsonObject) => entry.id).filter((id: string) => !PHASE17_2_CONTRACT_DELTA.functionIds.includes(id)), "PHASE17_2_CATALOGUE_REMOVAL_FUNCTIONS");
  assert.deepEqual(strippedCatalogue.functionApis.map((entry: JsonObject) => entry.id),
    catalogue.functionApis.map((entry: JsonObject) => entry.id).filter((id: string) => !PHASE17_2_CONTRACT_DELTA.functionApiIds.includes(id)), "PHASE17_2_CATALOGUE_REMOVAL_FUNCTION_APIS");
  for (const role of strippedCatalogue.roles as JsonObject[]) {
    for (const ids of Object.values(PHASE17_2_CONTRACT_DELTA.roleGrants)) for (const id of ids) assert.equal(role.functionIds.includes(id), false, `PHASE17_2_GRANT_NOT_REMOVED_${role.id}_${id}`);
  }
  assert.deepEqual({ ...strippedCatalogue, designNotes: [], functions: [], functionApis: [], roles: [] },
    { ...catalogue, designNotes: [], functions: [], functionApis: [], roles: [] }, "PHASE17_2_CATALOGUE_REMOVAL_CHANGED_THE_CATALOGUE");
});

/*
 * Phase 18 (18-PLAN-CHECK "Canonical forms (18)" form 7, F-B7; docs/contract-gaps/phase-18-bulk-risk-changes-and-import.md,
 * "Affected Workstreams" position 4): exactly the delta Phase 18 adds to the shared contract and catalogue, written once
 * as a closed list that each Phase 18 contract plan (18-04, 18-06, 18-07, 18-09, 18-10) extends with its own keys in the
 * same commit as its change. The existing keys Phase 18 modifies that no earlier delta restores or removes are restored
 * from their before-images in tests/fixtures/phase18-contract-before.json, copied from PHASE_18_BASE. Its removal runs
 * innermost, before Phase 17.2's, 17.1's, 19.1's and 17's, which then restore the keys they own, so both digests and the
 * bearer count stay as they were and no earlier delta is reopened.
 *
 * 18-04 Task 2 adds the cell reason, the cell conflict and the two bulk refusal schemas, and modifies only keys an
 * earlier delta restores whole: AssessmentWorkflowErrorResponse and QuestionnaireWorkflowErrorResponse (their reason
 * enums and descriptions), which phase17-contract-before.json restores. So its fixture is empty. Design note 18 records
 * the Phase 18 Functions from the plan that adds the first one (18-07).
 *
 * 18-04 Task 3 adds RiskTableMode and modifies AnalystAssessmentDetail (its required riskTableMode), which
 * phase17-contract-before.json restores whole, so the fixture stays empty.
 *
 * 18-07 Task 1 adds the bulk save (its path, three schemas, the first Phase 18 Function and its FunctionApi, the analyst's
 * grant and design note 18), and modifies only keys an earlier delta restores or strips whole: RiskHistoryEvent (its
 * sourceKind enum, phase17-contract-before.json) and AssessmentReviewState (its edit kind enum, PHASE17_1_CONTRACT_DELTA).
 * So the fixture is unchanged.
 *
 * 18-10 Task 1 adds the saved views (two paths, six schemas, function.saved_views.manage_api with its four FunctionApis
 * and the analyst's grant, named in design note 18). Every key is new, so the fixture is unchanged.
 */
const PHASE18_CONTRACT_DELTA = {
  paths: [
    // 18-07 Task 1: the risk table's one all-or-nothing save (D-13).
    "/v1/risk_assessments/{assessmentId}/risk_changes",
    // 18-09 Task 1: the import of an assessment's risks or mitigation controls, previewed then committed (D-23).
    "/v1/risk_assessments/{assessmentId}/risk_imports/{table}/preview",
    "/v1/risk_assessments/{assessmentId}/risk_imports/{table}/commit",
    "/v1/risk_assessments/{assessmentId}/risk_imports/{table}/template",
    "/v1/risk_assessments/{assessmentId}/risk_imports/{table}/error_report",
    // 18-09 Task 3: the risk table's current view as a file (D-24).
    "/v1/risk_assessments/{assessmentId}/risks/export",
    // 18-10 Task 1: a human Security Analyst's saved views, listed and created, then changed and deleted by id (D-09).
    "/v1/saved_views",
    "/v1/saved_views/{viewId}",
  ] as readonly string[],
  schemas: [
    // 18-04 Task 2: the closed cell reason, the stale cell and the two bulk refusal schemas.
    "RiskCellReason", "RiskCellConflict", "RiskChangesConflictErrorResponse", "RiskChangesInvalidErrorResponse",
    // 18-04 Task 3: the analyst detail's risk table mode (AnalystAssessmentDetail, which phase17-contract-before.json
    // restores whole, gains the required riskTableMode referencing it, so it adds no other key and no before-image).
    "RiskTableMode",
    // 18-06 Task 1: the risk update's response with the overrides it cleared (D-22 step 6). The update's path and
    // RiskMutationRequest, which gain `bases`, the two reasons and the 409's stale-cell refusal, are restored whole by
    // phase17-1-contract-before.json, so they add no other key and no before-image.
    "RiskUpdateResponse",
    // 18-06 Task 2: the published scale and each risk's control summary (D-20, D-27). AnalystAssessmentDetail and
    // AnalystRiskDetail are restored whole by phase17-contract-before.json and phase17-1-contract-before.json,
    // ParticipantRiskListItem and HistoryWindowView are stripped whole by the 17 and 17.2 deltas, and
    // AssessmentRiskListItem's base value is this delta's first before-image (phase18-contract-before.json).
    "RiskScale", "RiskControlSummary",
    // 18-07 Task 1: the bulk save's request, result and response (D-13).
    "RiskChangesRequest", "RiskChangesResult", "RiskChangesResponse",
    // 18-09 Task 1: the import's two multipart requests, its preview and commit responses and the drift refusal (D-23).
    "RiskImportPreviewRequest", "RiskImportCommitRequest", "RiskImportPreviewResponse", "RiskImportCommitResponse", "RiskImportDriftedErrorResponse",
    // 18-09 Task 3: the export's request, the view in the saved-view definition's terms (D-24).
    "RiskTableExportRequest",
    // 18-10 Task 1: the view definition's envelope, the view, its list and single responses and its two requests (D-09).
    "SavedViewDefinition", "SavedView", "SavedViewListResponse", "SavedViewResponse", "SavedViewCreateRequest", "SavedViewUpdateRequest",
  ] as readonly string[],
  parameters: [] as readonly string[],
  responses: [] as readonly string[],
  // 18-07 Task 1: the first Phase 18 Function, API-only and human-only (D-25).
  // 18-09 Tasks 1 and 3: the import and export Functions, API-only and human-only (D-25).
  // 18-10 Task 1: the saved views Function, API-only and human-only (D-09, D-25).
  functionIds: ["function.risk_table.changes_api", "function.risk_table.import_api", "function.risk_table.export_api", "function.saved_views.manage_api"] as readonly string[],
  functionApiIds: [
    "function.risk_table.changes_api.api.01",
    "function.risk_table.import_api.api.01", "function.risk_table.import_api.api.02", "function.risk_table.import_api.api.03", "function.risk_table.import_api.api.04",
    "function.risk_table.export_api.api.01",
    "function.saved_views.manage_api.api.01", "function.saved_views.manage_api.api.02", "function.saved_views.manage_api.api.03", "function.saved_views.manage_api.api.04",
  ] as readonly string[],
  roleGrants: {
    // Phase 18 grants only to the human Security Analyst: nothing to role.requestor or the agent (D-25).
    "role.security_analyst": ["function.risk_table.changes_api", "function.risk_table.import_api", "function.risk_table.export_api", "function.saved_views.manage_api"] as readonly string[],
  },
  designNoteIndex: 18,
  designNotePrefix: "Phase 18 ",
} as const;

/** The closed before-images of the existing keys Phase 18 modifies that no earlier delta restores, from PHASE_18_BASE. */
function phase18BeforeImages(): Phase17BeforeImages {
  const fixture = parseJsonFile(path.join(appDir, "tests", "fixtures", "phase18-contract-before.json"), "PHASE18_BEFORE_IMAGES_PARSE");
  assert.equal(fixture.schemaVersion, 1, "PHASE18_BEFORE_IMAGES_VERSION");
  assert.ok(Array.isArray(fixture.specification) && Array.isArray(fixture.catalogue), "PHASE18_BEFORE_IMAGES_SHAPE");
  return fixture as Phase17BeforeImages;
}

/** Every key of PHASE18_CONTRACT_DELTA that is not in the specification and catalogue: none once the delta has landed. */
function phase18DeltaMissing(specification: JsonObject, catalogue: JsonObject): string[] {
  const delta = PHASE18_CONTRACT_DELTA;
  const missing: string[] = [];
  for (const key of delta.paths) if (!(key in (specification.paths ?? {}))) missing.push(`path ${key}`);
  for (const key of delta.schemas) if (!(key in (specification.components?.schemas ?? {}))) missing.push(`schema ${key}`);
  for (const key of delta.parameters) if (!(key in (specification.components?.parameters ?? {}))) missing.push(`parameter ${key}`);
  for (const key of delta.responses) if (!(key in (specification.components?.responses ?? {}))) missing.push(`response ${key}`);
  for (const id of delta.functionIds) if (!catalogue.functions.some((entry: JsonObject) => entry.id === id)) missing.push(`function ${id}`);
  for (const id of delta.functionApiIds) if (!catalogue.functionApis.some((entry: JsonObject) => entry.id === id)) missing.push(`functionApi ${id}`);
  for (const [roleId, functionIds] of Object.entries(delta.roleGrants)) {
    const role = catalogue.roles.find((entry: JsonObject) => entry.id === roleId);
    for (const functionId of functionIds) {
      if (!role?.functionIds.includes(functionId)) missing.push(`grant ${roleId} ${functionId}`);
      const granted = catalogue.functions.find((entry: JsonObject) => entry.id === functionId);
      if (!granted?.roleIds?.includes(roleId)) missing.push(`grant ${functionId} ${roleId}`);
    }
  }
  // Design note 18 is checked once the first Phase 18 Function lands (18-07), and from then on it is the last note.
  if (delta.functionIds.length > 0) {
    const note = catalogue.designNotes[delta.designNoteIndex];
    if (typeof note !== "string" || !note.startsWith(delta.designNotePrefix)) missing.push(`designNote ${delta.designNoteIndex}`);
    if (withoutPhase20Catalogue(withoutPhase21Catalogue(withoutPhase22Catalogue(catalogue))).designNotes.length !== delta.designNoteIndex + 1) missing.push("PHASE18_NOTE_18_IS_LAST");
  }
  return missing;
}

/**
 * The specification without PHASE18_CONTRACT_DELTA's paths, schemas, parameters and responses, with each fixture
 * before-image put back at its pointer. The parsed specification is never mutated.
 */
function withoutPhase18Specification(legacy: JsonObject): JsonObject {
  const delta = PHASE18_CONTRACT_DELTA;
  const components = legacy.components as JsonObject;
  let result: JsonObject = { ...legacy, paths: withoutKeys(legacy.paths, delta.paths),
    components: { ...components, schemas: withoutKeys(components.schemas, delta.schemas),
      ...(components.parameters === undefined ? {} : { parameters: withoutKeys(components.parameters, delta.parameters) }),
      ...(components.responses === undefined ? {} : { responses: withoutKeys(components.responses, delta.responses) }) } };
  for (const entry of phase18BeforeImages().specification) {
    result = withBeforeImage(result, pointerTokens(entry.pointer), entry.before, entry.after);
  }
  return result;
}

/**
 * The catalogue without PHASE18_CONTRACT_DELTA's Functions, FunctionApis, role-side grants and its one design note
 * (found by its prefix, which no earlier note starts with), with each fixture FunctionApi put back as it was, in place.
 */
function withoutPhase18Catalogue(preserved: JsonObject): JsonObject {
  const delta = PHASE18_CONTRACT_DELTA;
  const grants: Readonly<Record<string, readonly string[]>> = delta.roleGrants;
  const beforeApis = new Map(phase18BeforeImages().catalogue.map((entry) => [entry.functionApiId, entry.before]));
  return { ...preserved,
    designNotes: preserved.designNotes.filter((note: string) => !note.startsWith(delta.designNotePrefix)),
    roles: preserved.roles.map((role: JsonObject) => (grants[role.id] === undefined
      ? role
      : { ...role, functionIds: role.functionIds.filter((id: string) => !grants[role.id].includes(id)) })),
    functions: preserved.functions.filter((entry: JsonObject) => !delta.functionIds.includes(entry.id)),
    functionApis: preserved.functionApis
      .filter((entry: JsonObject) => !delta.functionApiIds.includes(entry.id))
      .map((entry: JsonObject) => beforeApis.get(entry.id) ?? entry) };
}

/*
 * Phase 20 (20-PLAN-CHECK form 7; F-B4; ruling 5): exactly the delta Phase 20 adds to the shared contract and catalogue,
 * written once as a closed list that each Phase 20 contract plan extends with its own keys in the same commit. Its
 * removal runs innermost, before Phase 18's, so both digests and the bearer count stay as they were and no earlier delta
 * is reopened. The existing keys Phase 20 modifies that no earlier delta restores are restored from their before-images
 * in tests/fixtures/phase20-contract-before.json, copied from PHASE_20_BASE.
 *
 * 20-03 Task 3 creates the delta with no key of its own, and modifies only a key an earlier delta restores whole:
 * RiskHistoryEvent (its kind and sourceKind enums gain the fourteen post-release kinds and the post-release and
 * scheduled-run sources, ruling 5), which phase17-contract-before.json restores. So its fixture is empty. Design note 19
 * records the Phase 20 Functions from the plan that adds the first one (20-06).
 */
const PHASE20_CONTRACT_DELTA = {
  // 20-06 (D-02, D-03 item 2): the five treatment acts, their bodies and answers, and the stale-base conflict.
  paths: [
    "/v1/risks/{riskId}/treatment/progress", "/v1/risks/{riskId}/treatment/notes", "/v1/risks/{riskId}/treatment/completion",
    "/v1/risks/{riskId}/treatment/reopening", "/v1/risks/{riskId}/treatment",
    // 20-07 (D-03 item 3, D-18): the treatment evidence list and upload, download, and removal.
    "/v1/risks/{riskId}/evidence", "/v1/risks/{riskId}/evidence/{evidenceId}/content", "/v1/risks/{riskId}/evidence/{evidenceId}/removal",
    // 20-08 (D-14 to D-17): the analyst acts and the decision review.
    "/v1/risks/{riskId}/close", "/v1/risks/{riskId}/reopen", "/v1/risks/{riskId}/residual_reviews",
    "/v1/risks/{riskId}/control_implementations/{controlImplementationId}/delivery", "/v1/risks/{riskId}/decision_reviews",
    // 20-09 (D-19 to D-21): the owner reads.
    "/v1/my_risks", "/v1/my_risks/summary", "/v1/my_risks/export", "/v1/my_risks/{riskId}", "/v1/my_risks/{riskId}/history",
    // 20-12 (D-22, D-24): the reference records' Used in reads and the request field suggestions.
    "/v1/information_systems/{informationSystemId}/usage", "/v1/information_assets/{informationAssetId}/usage",
    "/v1/controls/{controlId}/usage", "/v1/risk_types/{riskTypeId}/usage", "/v1/request_field_suggestions",
  ] as readonly string[],
  schemas: [
    "TreatmentProgressRequest", "ProgressNoteRequest", "TreatmentCompletionRequest", "TreatmentReopeningRequest", "TreatmentChangeRequest",
    "TreatmentTracking", "TreatmentTrackingResponse", "ProgressNote", "ProgressNoteResponse", "TreatmentConflictResponse",
    "TreatmentEvidence", "TreatmentEvidenceListResponse", "TreatmentEvidenceUploadResponse", "TreatmentEvidenceRemovalRequest", "TreatmentEvidenceUploadRequest",
    "RiskClosureRequest", "RiskReopeningRequest", "ResidualReviewRequest", "ControlDeliveryRequest", "DecisionReviewRequest", "RiskReviewStateResponse",
    "MyRiskItem", "MyRisksListResponse", "MyRisksSummaryResponse", "OwnerRiskDetail", "OwnerRiskDetailResponse", "OwnerRiskHistoryResponse",
    "InformationSystemUsage", "InformationSystemUsageResponse", "InformationAssetUsage", "InformationAssetUsageResponse", "ControlUsage",
    "ControlUsageResponse", "RiskTypeUsage", "RiskTypeUsageResponse", "ReferenceUsageCounts", "RequestFieldSuggestionsResponse",
  ] as readonly string[],
  parameters: [] as readonly string[],
  responses: [] as readonly string[],
  functionIds: ["function.risk_register.treatment_api", "function.risk_register.treatment_evidence_api", "function.risk_register.post_release_api",
    "function.risk_register.decision_review_api", "function.risk_register.my_risks_api", "function.risk_assessment_requests.field_suggestions_api"] as readonly string[],
  functionApiIds: [
    "function.risk_register.treatment_api.api.01", "function.risk_register.treatment_api.api.02", "function.risk_register.treatment_api.api.03",
    "function.risk_register.treatment_api.api.04", "function.risk_register.treatment_api.api.05",
    "function.risk_register.treatment_evidence_api.api.01", "function.risk_register.treatment_evidence_api.api.02",
    "function.risk_register.treatment_evidence_api.api.03", "function.risk_register.treatment_evidence_api.api.04",
    "function.risk_register.post_release_api.api.01", "function.risk_register.post_release_api.api.02", "function.risk_register.post_release_api.api.03",
    "function.risk_register.post_release_api.api.04", "function.risk_register.decision_review_api.api.01",
    "function.risk_register.my_risks_api.api.01", "function.risk_register.my_risks_api.api.02", "function.risk_register.my_risks_api.api.03",
    "function.risk_register.my_risks_api.api.04", "function.risk_register.my_risks_api.api.05",
    "function.administration.information_system_details.api.03", "function.administration.information_asset_details.api.03",
    "function.administration.control_details.api.03", "function.administration.risk_type_details.api.03",
    "function.risk_assessment_requests.field_suggestions_api.api.01",
  ] as readonly string[],
  roleGrants: {
    "role.requestor": ["function.risk_register.treatment_api", "function.risk_register.treatment_evidence_api", "function.risk_register.decision_review_api",
      "function.risk_register.my_risks_api", "function.risk_assessment_requests.field_suggestions_api"] as readonly string[],
    "role.security_analyst": ["function.risk_register.treatment_api", "function.risk_register.treatment_evidence_api", "function.risk_register.post_release_api",
      "function.risk_register.decision_review_api", "function.risk_register.my_risks_api", "function.risk_assessment_requests.field_suggestions_api"] as readonly string[],
  },
  designNoteIndex: 19,
  designNotePrefix: "Phase 20 ",
} as const;

/*
 * 20-08: Phase 20's catalogue before-images name a FunctionApi (with its index, to put a moved one back in place), a
 * Function or a design note by index, so the strip can reverse the Close Risk move and note 8's corrected clause.
 */
type Phase20CatalogueBeforeImage =
  | { functionApiId: string; before: JsonObject; index?: number }
  | { functionId: string; before: JsonObject }
  | { designNoteIndex: number; before: string };
type Phase20BeforeImages = { schemaVersion: 1; specification: Phase17BeforeImages["specification"]; catalogue: Phase20CatalogueBeforeImage[] };

/** The closed before-images of the existing keys Phase 20 modifies that no earlier delta restores, from PHASE_20_BASE. */
function phase20BeforeImages(): Phase20BeforeImages {
  const fixture = parseJsonFile(path.join(appDir, "tests", "fixtures", "phase20-contract-before.json"), "PHASE20_BEFORE_IMAGES_PARSE");
  assert.equal(fixture.schemaVersion, 1, "PHASE20_BEFORE_IMAGES_VERSION");
  assert.ok(Array.isArray(fixture.specification) && Array.isArray(fixture.catalogue), "PHASE20_BEFORE_IMAGES_SHAPE");
  return fixture as Phase20BeforeImages;
}

/** Every key of PHASE20_CONTRACT_DELTA that is not in the specification and catalogue: none once the delta has landed. */
function phase20DeltaMissing(specification: JsonObject, catalogue: JsonObject): string[] {
  const delta = PHASE20_CONTRACT_DELTA;
  const missing: string[] = [];
  for (const key of delta.paths) if (!(key in (specification.paths ?? {}))) missing.push(`path ${key}`);
  for (const key of delta.schemas) if (!(key in (specification.components?.schemas ?? {}))) missing.push(`schema ${key}`);
  for (const key of delta.parameters) if (!(key in (specification.components?.parameters ?? {}))) missing.push(`parameter ${key}`);
  for (const key of delta.responses) if (!(key in (specification.components?.responses ?? {}))) missing.push(`response ${key}`);
  for (const id of delta.functionIds) if (!catalogue.functions.some((entry: JsonObject) => entry.id === id)) missing.push(`function ${id}`);
  for (const id of delta.functionApiIds) if (!catalogue.functionApis.some((entry: JsonObject) => entry.id === id)) missing.push(`functionApi ${id}`);
  for (const [roleId, functionIds] of Object.entries(delta.roleGrants)) {
    const role = catalogue.roles.find((entry: JsonObject) => entry.id === roleId);
    for (const functionId of functionIds) {
      if (!role?.functionIds.includes(functionId)) missing.push(`grant ${roleId} ${functionId}`);
      const granted = catalogue.functions.find((entry: JsonObject) => entry.id === functionId);
      if (!granted?.roleIds?.includes(roleId)) missing.push(`grant ${functionId} ${roleId}`);
    }
  }
  // Design note 19 is checked once the first Phase 20 Function lands (20-06), and from then on it is the last note.
  if (delta.functionIds.length > 0) {
    const note = catalogue.designNotes[delta.designNoteIndex];
    if (typeof note !== "string" || !note.startsWith(delta.designNotePrefix)) missing.push(`designNote ${delta.designNoteIndex}`);
    if (withoutPhase21Catalogue(withoutPhase22Catalogue(catalogue)).designNotes.length !== delta.designNoteIndex + 1) missing.push("PHASE20_NOTE_19_IS_LAST");
  }
  return missing;
}

/**
 * The specification without PHASE20_CONTRACT_DELTA's paths, schemas, parameters and responses, with each fixture
 * before-image put back at its pointer. The parsed specification is never mutated.
 */
function withoutPhase20Specification(legacy: JsonObject): JsonObject {
  const delta = PHASE20_CONTRACT_DELTA;
  const components = legacy.components as JsonObject;
  let result: JsonObject = { ...legacy, paths: withoutKeys(legacy.paths, delta.paths),
    components: { ...components, schemas: withoutKeys(components.schemas, delta.schemas),
      ...(components.parameters === undefined ? {} : { parameters: withoutKeys(components.parameters, delta.parameters) }),
      ...(components.responses === undefined ? {} : { responses: withoutKeys(components.responses, delta.responses) }) } };
  for (const entry of phase20BeforeImages().specification) {
    result = withBeforeImage(result, pointerTokens(entry.pointer), entry.before, entry.after);
  }
  return result;
}

/**
 * The catalogue without PHASE20_CONTRACT_DELTA's Functions, FunctionApis, role-side grants and its one design note
 * (found by its prefix, which no earlier note starts with), with each fixture FunctionApi put back as it was, in place.
 */
function withoutPhase20Catalogue(preserved: JsonObject): JsonObject {
  const delta = PHASE20_CONTRACT_DELTA;
  const grants: Readonly<Record<string, readonly string[]>> = delta.roleGrants;
  const images = phase20BeforeImages().catalogue;
  const beforeApis = new Map(images.flatMap((entry) => ("functionApiId" in entry ? [[entry.functionApiId, entry] as const] : [])));
  const beforeFunctions = new Map(images.flatMap((entry) => ("functionId" in entry ? [[entry.functionId, entry.before] as const] : [])));
  const designNotes = preserved.designNotes.filter((note: string) => !note.startsWith(delta.designNotePrefix)).slice();
  for (const entry of images) if ("designNoteIndex" in entry) designNotes[entry.designNoteIndex] = entry.before;
  const functionApis = preserved.functionApis
    .filter((entry: JsonObject) => !delta.functionApiIds.includes(entry.id))
    .map((entry: JsonObject) => beforeApis.get(entry.id)?.before ?? entry);
  // A FunctionApi Phase 20 moved under a new id (20-08's Close Risk) goes back at its base index.
  for (const [id, entry] of beforeApis) {
    if (!functionApis.some((api: JsonObject) => api.id === id) && typeof entry.index === "number") functionApis.splice(entry.index, 0, entry.before);
  }
  return { ...preserved,
    designNotes,
    roles: preserved.roles.map((role: JsonObject) => (grants[role.id] === undefined
      ? role
      : { ...role, functionIds: role.functionIds.filter((id: string) => !grants[role.id].includes(id)) })),
    functions: preserved.functions.filter((entry: JsonObject) => !delta.functionIds.includes(entry.id)).map((entry: JsonObject) => beforeFunctions.get(entry.id) ?? entry),
    functionApis };
}

/*
 * Phase 21 (21-PLAN-CHECK form 7 (21); ruling 4): exactly the delta Phase 21 adds to the shared contract and catalogue,
 * written once as a closed list that each Phase 21 contract plan extends with its own keys in the same commit. Its
 * removal runs innermost, before Phase 20's, so both digests and the bearer count stay as they were and no earlier delta
 * is reopened. The existing keys Phase 21 modifies that no earlier delta restores are restored from their before-images
 * in tests/fixtures/phase21-contract-before.json, copied by script from PHASE_21_BASE.
 *
 * 21-03 Task 3 creates the delta with no key of its own, and modifies only keys an earlier delta restores whole: the
 * reason enums and descriptions of AssessmentWorkflowErrorResponse and QuestionnaireWorkflowErrorResponse gain
 * REQUEST_HAS_STAGE_HISTORY, REPORT_RECORDS_QUERY_INVALID and LIST_FILTER_INVALID (ruling 13), which
 * phase17-contract-before.json restores. So its fixture is empty. The core request delete's description is left as it is
 * (ruling 4). Design note 20 records the Phase 21 Functions from the plan that adds the first one (21-09).
 */
const PHASE21_CONTRACT_DELTA = {
  // 21-05 Task 3 (ruling 9): send back's description states its lock order and 409 ASSESSMENT_CHANGED; no key is added, its base image is in phase21-contract-before.json.
  // 21-09 Task 1 (D-03 item 2, D-26; ruling 5): the records behind a report figure.
  // 21-12 Task 1 (D-03 item 4, D-15; ruling 5): the register's heat map.
  paths: ["/v1/reports/{reportKey}/records", "/v1/risk_heat_map"] as readonly string[],
  // 21-07 Task 1 (D-03 items 5 and 7, D-12): a request's process stage and its time in its current stage, which the queue
  // item and (Task 3) My requests' item carry; the queue's and its export's parameters and AssessmentRequestQueueItem are
  // imaged in phase21-contract-before.json.
  schemas: ["RequestStage", "RequestInStage",
    // 21-08 Task 1 (D-03, D-09 to D-12, D-18; ruling 15): the cycle-times report and its parts; ReportKey, ReportResponse,
    // ReportDefinitionListResponse, the report read's parameters and the report export's request body are imaged in
    // phase21-contract-before.json.
    "CycleTimesReport", "TimeToRelease", "StageTimes", "SlowestItem", "RoundMeasure", "AcceptanceRoundOutcomes", "QueueAgeing", "AgeingTable", "AgeingRow",
    // 21-09 Task 1 (D-03 item 2, D-10, D-12, D-26): the records read's response and its parts. Nothing existing is
    // modified, so no before-image is this task's.
    "ReportRecordsResponse", "StageEpisodeRecords", "RoundMeasureRecords", "StageEpisodeRecord", "RoundMeasureRecord", "ReportRecordsPagination", "ReportRecordsScope",
    // 21-11 Task 1 (D-03, D-13, D-14, D-26; ruling 15): the residual-rating trend and the Risks behind a past point.
    // ReportKey, ReportResponse, ReportDefinitionListResponse, the report read's parameters and the report export's request
    // body are modified again; each keeps 21-08's one image (PHASE21_REPORT_IMAGES). ReportRecordsResponse and the records
    // path are 21-09's own, stripped whole.
    "RiskTrendReport", "TrendPointRecords", "TrendPointRecord",
    // 21-12 Task 1 (D-03 item 4, D-15, D-16): the heat map's response and its parts. Nothing existing is modified, so no
    // before-image is this task's.
    "RiskHeatMapResponse", "RiskHeatMap", "RiskMatrixCounts", "RiskMatrixCell",
    // 21-14 Task 1 (D-03, D-21 to D-23, D-26; ruling 15; G-3): the AI assistance report, the runs behind its figures and
    // their one row. ReportKey, ReportResponse, ReportDefinitionListResponse, the report read's parameters and the report
    // export's request body are modified again; each keeps 21-08's one image (PHASE21_REPORT_IMAGES). ReportRecordsResponse
    // and the records path are 21-09's own, stripped whole.
    "AiAssistanceReport", "AiRunRecords", "AiRunRow",
    // 21-15 Task 1 (D-18, D-21; SC4; F-B21): the dashboard summary's failed AI runs; DashboardSummary is imaged in
    // phase21-contract-before.json (PHASE21_DASHBOARD_IMAGES).
    "DashboardFailedAiRuns",
    // 21-15 Task 2 (D-12, D-18, D-26): the dashboard summary's queue ageing, its tables 21-08's AgeingTable.
    "DashboardQueueAgeing",
    // 21-15 Task 3 (D-18, D-20, D-26): the dashboard summary's reviews due, each the register's count.
    "DashboardReviewsDue",
    // 21-16 Task 2 (D-20, D-26; ruling 17): the exposure report's Information Assets, Risk Types and review states;
    // RiskExposureReport is modified again and keeps Task 1's one image (PHASE21_REPORT_ADDITION_IMAGES).
    "ExposedInformationAssets", "ExposedInformationAsset", "RiskTypeExposure", "RiskTypeExposureRow", "AcceptedReviews", "ReviewStateCounts",
    // 21-16 Task 3 (D-04, D-11, D-20; G-16; F-B17): due by treatment owner and the throughput's 90th percentile;
    // TreatmentPerformanceReport is imaged (PHASE21_REPORT_ADDITION_IMAGES), AssessmentThroughputReport keeps 21-08's image.
    "DueByTreatmentOwner", "DueByTreatmentOwnerRow", "P90DaysToRelease",
    // 21-16 Task 4 (D-20; F-W22): control effectiveness's under-assessment section; ControlEffectivenessReport and the
    // report operation's description are imaged (PHASE21_REPORT_ADDITION_IMAGES).
    "ControlEffectivenessUnderAssessment",
  ] as readonly string[],
  parameters: [] as readonly string[],
  responses: [] as readonly string[],
  // 21-09 Task 1 (D-02, D-25): the human analyst-only Function that holds the records read, named in design note 20.
  // 21-12 Task 1 (D-02, D-25): the human analyst-only Function that holds the heat map, named in design note 20.
  functionIds: ["function.reports.records_api", "function.risk_register.heat_map_api"] as readonly string[],
  functionApiIds: ["function.reports.records_api.api.01", "function.risk_register.heat_map_api.api.01"] as readonly string[],
  roleGrants: {
    "role.security_analyst": ["function.reports.records_api", "function.risk_register.heat_map_api"] as readonly string[],
  },
  designNoteIndex: 20,
  designNotePrefix: "Phase 21 ",
} as const;

/* Phase 21's before-images take Phase 20's three catalogue kinds: a FunctionApi (with its index), a Function, a note. */
type Phase21BeforeImages = { schemaVersion: 1; specification: Phase17BeforeImages["specification"]; catalogue: Phase20CatalogueBeforeImage[] };

/** The closed before-images of the existing keys Phase 21 modifies that no earlier delta restores, from PHASE_21_BASE. */
function phase21BeforeImages(): Phase21BeforeImages {
  const fixture = parseJsonFile(path.join(appDir, "tests", "fixtures", "phase21-contract-before.json"), "PHASE21_BEFORE_IMAGES_PARSE");
  assert.equal(fixture.schemaVersion, 1, "PHASE21_BEFORE_IMAGES_VERSION");
  assert.ok(Array.isArray(fixture.specification) && Array.isArray(fixture.catalogue), "PHASE21_BEFORE_IMAGES_SHAPE");
  return fixture as Phase21BeforeImages;
}

/** Every key of PHASE21_CONTRACT_DELTA that is not in the specification and catalogue: none once the delta has landed. */
function phase21DeltaMissing(specification: JsonObject, catalogue: JsonObject): string[] {
  const delta = PHASE21_CONTRACT_DELTA;
  const missing: string[] = [];
  for (const key of delta.paths) if (!(key in (specification.paths ?? {}))) missing.push(`path ${key}`);
  for (const key of delta.schemas) if (!(key in (specification.components?.schemas ?? {}))) missing.push(`schema ${key}`);
  for (const key of delta.parameters) if (!(key in (specification.components?.parameters ?? {}))) missing.push(`parameter ${key}`);
  for (const key of delta.responses) if (!(key in (specification.components?.responses ?? {}))) missing.push(`response ${key}`);
  for (const id of delta.functionIds) if (!catalogue.functions.some((entry: JsonObject) => entry.id === id)) missing.push(`function ${id}`);
  for (const id of delta.functionApiIds) if (!catalogue.functionApis.some((entry: JsonObject) => entry.id === id)) missing.push(`functionApi ${id}`);
  for (const [roleId, functionIds] of Object.entries(delta.roleGrants)) {
    const role = catalogue.roles.find((entry: JsonObject) => entry.id === roleId);
    for (const functionId of functionIds) {
      if (!role?.functionIds.includes(functionId)) missing.push(`grant ${roleId} ${functionId}`);
      const granted = catalogue.functions.find((entry: JsonObject) => entry.id === functionId);
      if (!granted?.roleIds?.includes(roleId)) missing.push(`grant ${functionId} ${roleId}`);
    }
  }
  // Design note 20 is checked once the first Phase 21 Function lands (21-09), and from then on it is the last note.
  if (delta.functionIds.length > 0) {
    const note = catalogue.designNotes[delta.designNoteIndex];
    if (typeof note !== "string" || !note.startsWith(delta.designNotePrefix)) missing.push(`designNote ${delta.designNoteIndex}`);
    if (withoutPhase22Catalogue(catalogue).designNotes.length !== delta.designNoteIndex + 1) missing.push("PHASE21_NOTE_20_IS_LAST");
  }
  return missing;
}

/**
 * The specification without PHASE21_CONTRACT_DELTA's paths, schemas, parameters and responses, with each fixture
 * before-image put back at its pointer. The parsed specification is never mutated.
 */
function withoutPhase21Specification(legacy: JsonObject): JsonObject {
  const delta = PHASE21_CONTRACT_DELTA;
  const components = legacy.components as JsonObject;
  let result: JsonObject = { ...legacy, paths: withoutKeys(legacy.paths, delta.paths),
    components: { ...components, schemas: withoutKeys(components.schemas, delta.schemas),
      ...(components.parameters === undefined ? {} : { parameters: withoutKeys(components.parameters, delta.parameters) }),
      ...(components.responses === undefined ? {} : { responses: withoutKeys(components.responses, delta.responses) }) } };
  for (const entry of phase21BeforeImages().specification) {
    result = withBeforeImage(result, pointerTokens(entry.pointer), entry.before, entry.after);
  }
  return result;
}

/**
 * The catalogue without PHASE21_CONTRACT_DELTA's Functions, FunctionApis, role-side grants and its one design note
 * (found by its prefix, which no earlier note starts with), with each fixture FunctionApi, Function and note put back as it
 * was, in place.
 */
function withoutPhase21Catalogue(preserved: JsonObject): JsonObject {
  const delta = PHASE21_CONTRACT_DELTA;
  const grants: Readonly<Record<string, readonly string[]>> = delta.roleGrants;
  const images = phase21BeforeImages().catalogue;
  const beforeApis = new Map(images.flatMap((entry) => ("functionApiId" in entry ? [[entry.functionApiId, entry] as const] : [])));
  const beforeFunctions = new Map(images.flatMap((entry) => ("functionId" in entry ? [[entry.functionId, entry.before] as const] : [])));
  const designNotes = preserved.designNotes.filter((note: string) => !note.startsWith(delta.designNotePrefix)).slice();
  for (const entry of images) if ("designNoteIndex" in entry) designNotes[entry.designNoteIndex] = entry.before;
  const functionApis = preserved.functionApis
    .filter((entry: JsonObject) => !delta.functionApiIds.includes(entry.id))
    .map((entry: JsonObject) => beforeApis.get(entry.id)?.before ?? entry);
  for (const [id, entry] of beforeApis) {
    if (!functionApis.some((api: JsonObject) => api.id === id) && typeof entry.index === "number") functionApis.splice(entry.index, 0, entry.before);
  }
  return { ...preserved,
    designNotes,
    roles: preserved.roles.map((role: JsonObject) => (grants[role.id] === undefined
      ? role
      : { ...role, functionIds: role.functionIds.filter((id: string) => !grants[role.id].includes(id)) })),
    functions: preserved.functions.filter((entry: JsonObject) => !delta.functionIds.includes(entry.id)).map((entry: JsonObject) => beforeFunctions.get(entry.id) ?? entry),
    functionApis };
}

/*
 * Phase 22 (form 7 (22); 22-PLAN-CHECK ruling 5): the paths, schemas, parameters, responses, roles, Functions,
 * FunctionApis and role-side grants Phase 22 adds, each entered by the plan that adds it in the commit that changes the
 * contract. Every existing specification node and catalogue entry Phase 22 modifies is imaged in
 * tests/fixtures/phase22-contract-before.json, copied by script from PHASE_22_BASE whether or not an earlier delta also
 * images it, so the 22 strips, innermost in both chains, return the base exactly; a node keeps the first Phase 22 plan's
 * image. Design note 21 records the Phase 22 Functions from the plan that adds the first one.
 *
 * 22-03 Task 2 opens the delta with no key of its own. It modifies five existing nodes, each imaged: the two reason
 * schemas, whose enums and descriptions gain the ten Phase 22 reasons (D-03 item 9), and three descriptions from the
 * follow-up amendment (ruling 14): the core request delete's 409 (item 10), the report records read (item 11) and the
 * report read (item 12).
 */
const PHASE22_CONTRACT_DELTA = {
  // 22-05 Task 1 (D-02, D-03 group 1, D-10, D-12): the configuration settings operations, their components (P22-E1 item
  // 2's ConfigurationChangeUnreadable and ConfigurationChangeItem among them), function.configuration.settings_api and
  // its three FunctionApis. AssessmentWorkflowErrorResponse's details gain problems and current inside 22-03's whole
  // image; role.admin's grant and design note 21's sentence are Phase 22's own, so no image is added.
  paths: ["/v1/configuration_settings", "/v1/configuration_settings/{settingKey}",
    // 22-09 Task 1 (D-18, D-03 group 3): retiring and reinstating a Risk Type, the Admin's alone.
    "/v1/risk_types/{riskTypeId}/retire", "/v1/risk_types/{riskTypeId}/reinstate",
    // 22-10 Task 1 (D-19, D-03 group 2): the Admin's list read, a new division and a new business unit, and the request
    // form's metadata, served from Phase 22 with the lists.
    "/v1/divisions", "/v1/divisions/{divisionId}/business_units", "/v1/assessment_requests/form_metadata",
    // 22-10 Task 2 (D-19, D-12): rename or move, retire and reinstate a division or a business unit.
    "/v1/divisions/{divisionId}", "/v1/divisions/{divisionId}/retire", "/v1/divisions/{divisionId}/reinstate",
    "/v1/business_units/{businessUnitId}", "/v1/business_units/{businessUnitId}/retire", "/v1/business_units/{businessUnitId}/reinstate",
    // 22-12 Task 1 (D-07, D-03 group 5; ruling 19): the role holders read, the Admin's alone.
    "/v1/role_holders",
    // 22-12 Task 2 (D-12, D-03 group 6; P22-E1 item 2): the change log read, the Admin's alone.
    "/v1/configuration_changes",
    // 22-12 Task 3 (D-07, D-12; decision 12): both access review exports, the Admin's alone.
    "/v1/role_holders/export", "/v1/configuration_changes/export",
    // 22-13 Task 1 (D-20, D-03 group 7; ruling 20): the Admin's shared-view list and transfer.
    "/v1/shared_views", "/v1/shared_views/{viewId}/transfer",
    // 22-13 Task 2 (D-20): the Admin's rename, unshare and restore of a shared view.
    "/v1/shared_views/{viewId}", "/v1/shared_views/{viewId}/unshare", "/v1/shared_views/{viewId}/restore_sharing",
    // 22-14 Task 1 (G-20; D-22, D-03 group 8): the assigned analyst's start of a questionnaire without AI.
    "/v1/assessment_requests/{requestId}/start_questionnaire_without_ai",
    // 22-14 Task 2 (G-20; D-22, D-23): the assigned analyst's start of an assessment draft without AI.
    "/v1/questionnaires/{questionnaireId}/start_assessment_without_ai",
    // 22-14 Task 4 (ruling 17; 10 W-1): no new key. Generate assessment's and retry's 409s become inline responses whose
    // descriptions name their reasons, each 409 imaged in the fixture.
  ] as readonly string[],
  schemas: [
    "ConfigurationSettingKey", "RiskScaleSettingValue", "RiskAppetiteSettingValue", "ReviewPolicySettingValue", "AiDataPolicySettingValue",
    "RecordRetentionSettingValue", "ConfigurationSettingValue", "ConfigurationPerson", "ConfigurationSetting", "ConfigurationChange",
    "ConfigurationChangeUnreadable", "ConfigurationChangeItem", "ConfigurationSettingDetail", "ConfigurationSettingUpdateRequest",
    "ConfigurationSettingListResponse", "ConfigurationSettingDetailResponse", "ConfigurationProblem",
    // 22-07 Task 3 (D-11, D-14; 22-UI-SPEC §6.7): the round's recorded criteria versions and the setting a readiness
    // requirement follows.
    "AcceptanceRoundCriteria", "ReadinessFollows",
    // 22-08 Task 1 (D-21): the Information Asset's owner as its record serves it.
    "InformationAssetOwner",
    // 22-09 Task 4 (ruling 12; follow-up items 6 and 7): an earlier decision review, and a mitigation control as the
    // owner page reads it.
    "EarlierDecisionReview", "OwnerMitigationControl",
    // 22-10 Task 1 (D-19): the lists as the Admin reads them, a new entry's label, and the request form's metadata.
    "RequestListDivision", "RequestListBusinessUnit", "RequestListLabelRequest", "RequestListsResponse", "RequestListDivisionResponse",
    "RequestFormMetadata", "RequestFormMetadataResponse",
    // 22-10 Task 2 (D-19): a rename or a move.
    "RequestListUpdateRequest",
    // 22-12 Task 1 (D-07, D-09): the role summary, a held role, a review note, a person and the read's response.
    "RoleHolderRoleSummary", "RoleHolderRole", "RoleHolderReviewNote", "RoleHolderPerson", "RoleHoldersResponse",
    // 22-12 Task 2 (D-12; P22-E1 item 2): a page of the change log with its unreadable count.
    "ConfigurationChangeListResponse",
    // 22-13 Task 1 (D-20): a shared view as the Admin governs it, a page of them, a transfer and an act's response.
    "SharedViewGovernanceItem", "SharedViewListResponse", "SharedViewTransferRequest", "SharedViewResponse",
    // 22-13 Task 2 (D-20): the rename, unshare and restore requests.
    "SharedViewRenameRequest", "SharedViewUnshareRequest", "SharedViewRestoreRequest",
    // 22-14 Task 1 (D-22, D-23): the questionnaire a start without AI created. QuestionnaireWorkflowErrorResponse's details
    // gain because inside 22-03's whole image, so no image is added.
    "ManualQuestionnaireStartResponse",
    // 22-14 Task 2 (D-22, D-23): the draft a start without AI created. AssessmentWorkflowErrorResponse's details gain
    // because inside 22-03's whole image, so no image is added.
    "ManualAssessmentStartResponse",
    // 22-15 Task 1 (D-03 item 8; D-22; C-W6): the jobs read's manual start states, per card and viewer. AiPolicyStatus
    // gains the required manualStart, imaged whole in phase22-contract-before.json from PHASE_22_BASE and listed in
    // PHASE22_CONTRACT_IMAGES.
    "ManualStartStates", "ManualStartState",
    // 22-15 Task 2 (D-23; X-80; C-W6): how a record nobody generated began, on the analyst's generation facts.
    // AiGenerationFacts gains the required manualStart, imaged whole in phase22-contract-before.json from PHASE_22_BASE
    // and listed in PHASE22_CONTRACT_IMAGES; AnalystAssessmentDetail's generation description changes inside 22-26's
    // whole image.
    "ManualStartFact",
    // 22-15 Task 3 (P22-E1 item 6, option (a); INT-06): no new key. ActivityKind's enum and MyRequestItem's stage key enum
    // gain questionnaire-started after questionnaire-generated, each imaged in phase22-contract-before.json from
    // PHASE_22_BASE and listed in PHASE22_CONTRACT_IMAGES.
  ] as readonly string[],
  parameters: [] as readonly string[],
  responses: [] as readonly string[],
  // 22-04 Task 1 (D-02, D-05, D-06; G-B5): role.admin, the four Admin-only manage Functions and the 24 reference writes
  // moved into them (each kind's create, import, import preview, import template, import error report and update);
  // the eight Administration Functions, their 24 old FunctionApis and role.security_analyst are imaged. 22-04 Task 3
  // adds no key: it rewords each kind's template, error report, export and Used in read, the 16 imaged whole.
  roleIds: ["role.admin"] as readonly string[],
  functionIds: ["function.administration.risk_types_manage_api", "function.administration.controls_manage_api", "function.administration.information_systems_manage_api", "function.administration.information_assets_manage_api",
    "function.configuration.settings_api",
    // 22-10 Task 1 (D-19, D-03 group 2): the Admin's request lists.
    "function.configuration.request_lists_api",
    // 22-12 Task 1 (D-07, D-03 group 5): the Admin's role holders read.
    "function.access_review.role_holders_api",
    // 22-12 Task 2 (D-12, D-03 group 6): the Admin's change log read.
    "function.access_review.change_log_api",
    // 22-13 Task 1 (D-20, D-03 group 7): the Admin's shared-view governance.
    "function.saved_views.governance_api",
    // 22-14 Task 1 (G-20; D-22, D-03 group 8): the human Security Analyst's start without AI.
    "function.generation.manual_start_api"] as readonly string[],
  functionApiIds: [
    "function.administration.risk_types_manage_api.api.01", "function.administration.risk_types_manage_api.api.02", "function.administration.risk_types_manage_api.api.03", "function.administration.risk_types_manage_api.api.04", "function.administration.risk_types_manage_api.api.05", "function.administration.risk_types_manage_api.api.06",
    "function.administration.controls_manage_api.api.01", "function.administration.controls_manage_api.api.02", "function.administration.controls_manage_api.api.03", "function.administration.controls_manage_api.api.04", "function.administration.controls_manage_api.api.05", "function.administration.controls_manage_api.api.06",
    "function.administration.information_systems_manage_api.api.01", "function.administration.information_systems_manage_api.api.02", "function.administration.information_systems_manage_api.api.03", "function.administration.information_systems_manage_api.api.04", "function.administration.information_systems_manage_api.api.05", "function.administration.information_systems_manage_api.api.06",
    "function.administration.information_assets_manage_api.api.01", "function.administration.information_assets_manage_api.api.02", "function.administration.information_assets_manage_api.api.03", "function.administration.information_assets_manage_api.api.04", "function.administration.information_assets_manage_api.api.05", "function.administration.information_assets_manage_api.api.06",
    "function.configuration.settings_api.api.01", "function.configuration.settings_api.api.02", "function.configuration.settings_api.api.03",
    // 22-09 Task 1 (D-18, D-03 group 3): Retire Risk Type and Reinstate Risk Type, in 22-04's Risk Type manage Function.
    "function.administration.risk_types_manage_api.api.07", "function.administration.risk_types_manage_api.api.08",
    // 22-10 Task 1 (D-19): List Divisions, Create Division and Create Business Unit, in the commit that serves them.
    "function.configuration.request_lists_api.api.01", "function.configuration.request_lists_api.api.02", "function.configuration.request_lists_api.api.06",
    // 22-10 Task 2 (D-19, D-12): Update, Retire and Reinstate Division, and Update, Retire and Reinstate Business Unit.
    "function.configuration.request_lists_api.api.03", "function.configuration.request_lists_api.api.04", "function.configuration.request_lists_api.api.05",
    "function.configuration.request_lists_api.api.07", "function.configuration.request_lists_api.api.08", "function.configuration.request_lists_api.api.09",
    // 22-12 Task 1 (D-07): List Role Holders, in the commit that serves it.
    "function.access_review.role_holders_api.api.01",
    // 22-12 Task 2 (D-12): List Configuration Changes, in the commit that serves it.
    "function.access_review.change_log_api.api.01",
    // 22-12 Task 3 (D-07, D-12; decision 12): Export Role Holders and Export Configuration Changes, in the commit that serves them.
    "function.access_review.role_holders_api.api.02", "function.access_review.change_log_api.api.02",
    // 22-13 Task 1 (D-20): List Shared Views and Transfer Shared View, in the commit that serves them.
    "function.saved_views.governance_api.api.01", "function.saved_views.governance_api.api.05",
    // 22-13 Task 2 (D-20): Rename Shared View, Unshare Shared View and Restore Shared View Sharing, in the commit that serves them.
    "function.saved_views.governance_api.api.02", "function.saved_views.governance_api.api.03", "function.saved_views.governance_api.api.04",
    // 22-14 Task 1 (D-22): Start Questionnaire Without AI, in the commit that serves it.
    "function.generation.manual_start_api.api.01",
    // 22-14 Task 2 (D-22): Start Assessment Draft Without AI, in the commit that serves it.
    "function.generation.manual_start_api.api.02",
  ] as readonly string[],
  roleGrants: {} as Readonly<Record<string, readonly string[]>>,
  // 22-06 Task 4 (D-17; ruling 13, follow-up item 3) adds no key: it modifies two existing schemas, each imaged in
  // phase22-contract-before.json from PHASE_22_BASE and listed in PHASE22_CONTRACT_IMAGES: RequestAttachmentListMeta
  // gains the required retentionYears, and TreatmentReopeningRequest's base.completedAt admits null (the 22 strip
  // restores it, so BX-13 holds).
  // 22-07 Task 3 (D-11, D-14; 22-UI-SPEC §6.7) adds AcceptanceRoundCriteria and ReadinessFollows above and modifies five
  // existing schemas, each imaged in phase22-contract-before.json from PHASE_22_BASE and listed in PHASE22_CONTRACT_IMAGES:
  // AcceptanceRoundSummary gains criteria and criteriaDifferFromCurrent, RiskAuthority treatmentExpected, both readiness
  // requirement variants the required nullable follows, and AcceptanceReadinessOutstandingItem's key the value
  // executiveApproverNotNeeded.
  // 22-26 Task 1 (ruling 11; follow-up item 4; 20 D-17) adds no key: both decision reviews gain the required reviewerPart
  // and reviewerName, so OwnerRiskDetail and RiskDetail are each imaged whole in phase22-contract-before.json from
  // PHASE_22_BASE and listed in PHASE22_CONTRACT_IMAGES (the 22 strip restores Phase 20's after-images, so BX-13 holds).
  // 22-26 Task 2 (ruling 11; 17.1 WD-11) adds no key: AnalystAssessmentDetail gains the required executiveApproverRatings,
  // imaged whole in phase22-contract-before.json from PHASE_22_BASE and listed in PHASE22_CONTRACT_IMAGES.
  // 22-08 Task 1 (D-21, D-18) adds InformationAssetOwner above and modifies four existing schemas, each imaged whole in
  // phase22-contract-before.json from PHASE_22_BASE and listed in PHASE22_CONTRACT_IMAGES: the Information Asset record
  // gains the optional owner (InformationAssetOwner or null), its create and update inputs the owner's documentId or
  // null, and RiskTypesAdministrationRecord the required isActive.
  // 22-09 Task 1 (D-18, D-03 group 3; ruling 12) adds the two retirement paths and FunctionApis above. The Risk Type manage
  // Function is Phase 22's own (its two new FunctionApi ids and its description change with no image), and
  // AssessmentWorkflowErrorResponse's details gain riskTypeId (served beside RISK_TYPE_RETIRED) inside 22-03's whole image.
  // 22-09 Task 2 (D-18; 12 D-09) adds no key: the GET /v1/risk_types operation's parameters gain the status filter and
  // RiskTypesAdministrationListResponse's meta the required statusCounts, each imaged whole in phase22-contract-before.json
  // from PHASE_22_BASE and listed in PHASE22_CONTRACT_IMAGES.
  // 22-09 Task 4 (ruling 12; follow-up items 6 and 7) adds EarlierDecisionReview and OwnerMitigationControl above, and
  // modifies OwnerRiskDetail (the required category, riskType and mitigationControls, and its decision review's
  // earlierReviews and earlierReviewCount) and RiskDetail (its decision review's two): each keeps 22-26's one whole image
  // from PHASE_22_BASE unchanged (an image is the base node, so a later addition never edits it), and no image is added.
  // 22-10 Task 1 (D-19, D-03 group 2, D-04) adds the three paths, seven schemas, the request lists Function and its three
  // FunctionApis above, and changes no base node: AssessmentWorkflowErrorResponse's details gain field (served beside
  // DIVISION_NOT_ON_LIST and BUSINESS_UNIT_NOT_ON_LIST) inside 22-03's whole image; ConfigurationProblem is 22-05's own;
  // role.admin's grant and design note 21's sentence are Phase 22's own; the form metadata's FunctionApi is unchanged.
  // 22-12 Task 1 (D-07, D-03 group 5; ruling 19) adds the role holders path, its five schemas, the role holders Function and
  // its first FunctionApi above, and changes no base node: AdministrationPagination is reused unchanged; role.admin's grant
  // and design note 21's sentence are Phase 22's own.
  // 22-12 Task 2 (D-12, D-03 group 6; P22-E1 item 2) adds the change log path, ConfigurationChangeListResponse, the change
  // log Function and its first FunctionApi above, and changes no base node: ConfigurationChangeItem is 22-05's own and
  // AdministrationPagination is reused unchanged.
  // 22-12 Task 3 (D-07, D-12; decision 12) adds the two export paths and the two FunctionApis above, and changes no base node
  // or component: each export's responses are its own (19-05's binary shape), and both Functions are Phase 22's own.
  // 22-12 Task 4 (ruling 15; Phase 19's routed items) adds no key: every export operation's responses gain the 429 with
  // Retry-After and its 422 the 64 MiB bound. The four reference-list exports keep 22-04's whole-operation images (worker
  // ruling P22-W1); the other twelve export operations' responses are each imaged whole in phase22-contract-before.json
  // from PHASE_22_BASE and listed in PHASE22_CONTRACT_IMAGES; the two access review exports are this plan's own paths.
  // 22-13 Task 1 (D-20, D-03 group 7; ruling 20) adds the list and transfer paths, their four schemas, the governance
  // Function and its .api.01 and .api.05 above, and changes no base node: AdministrationPagination is reused unchanged,
  // SHARED_VIEW_CHANGED and VIEW_OWNER_NOT_ELIGIBLE are 22-03's, and role.admin's grant and design note 21's sentence are
  // Phase 22's own.
  // 22-13 Task 2 (D-20) adds the rename, unshare and restore paths, their three request schemas and .api.02 to .api.04
  // above, and changes no base node: each answers SharedViewResponse, Task 1's.
  // 22-16 Task 1 (D-09; R-08-42) adds no key: it withdraws every explicit grant of role.security_analyst_agent, so the
  // role and the 14 Functions that listed it are each imaged whole in phase22-contract-before.json from PHASE_22_BASE
  // (none held an earlier Phase 22 image), and design note 21's sentence is Phase 22's own.
  // 22-29 Task 2 (D-19; moved from 22-10) adds no key: the suggestions read narrows to human Security Analysts, so its
  // Function, its FunctionApi, role.requestor and the operation's description are each imaged in
  // phase22-contract-before.json from PHASE_22_BASE (none held an earlier Phase 22 image).
  // 22-23 Task 4 (P22-E1 item 8; LW-06) adds no key: AgeingTable gains the required notRecorded, the served Not recorded
  // count (the review queue's ageBand=not-recorded list), imaged whole in phase22-contract-before.json from PHASE_22_BASE
  // and listed in PHASE22_CONTRACT_IMAGES (none held an earlier Phase 22 image).
  // 22 verification gap 1 (P22-E3; D-14) adds no key: RiskDetail gains the required exceptionRatings and
  // executiveApproverRatings, and its PHASE_22_BASE node is already imaged whole and listed in PHASE22_CONTRACT_IMAGES (22-26).
  // 22 verification gap 7 (22-19 truth 2; 22-UI-SPEC §10) adds no key: the role holders read and its export, both Phase
  // 22's own paths above, gain the optional closed person filter, so no image is added.
  // 22 review LW-03 (D-20; T-22-33) adds no key: the transfer's Undo re-checks the previous owner's eligibility, so the
  // transfer operation's description and its 409's description change, a Phase 22 path above, and no image is added.
  // 22 review F HI-01 and F MD-01 (D-16) add no key: ConfigurationSetting and ConfigurationSettingDetail, Phase 22's own
  // schemas above, gain the optional ai-data-policy facts ceilingInForce and developmentRuntime, and
  // AiDataPolicySettingValue's ceiling description says a recorded null is no ceiling, so no image is added.
  // 22 review R MD-01 (D-18) adds no key: GET /v1/risk_types/export gains the list's optional closed status filter; its
  // whole-operation image is already 22-04's (worker ruling P22-W1), so no image is added.
  designNoteIndex: 21,
  designNotePrefix: "Phase 22 ",
} as const;

/* Phase 22's before-images take Phase 20's three catalogue kinds and a Role, which 22-04 images first (22-03 holds none). */
type Phase22BeforeImages = {
  schemaVersion: 1;
  specification: Phase17BeforeImages["specification"];
  catalogue: Array<Phase20CatalogueBeforeImage | { roleId: string; before: JsonObject }>;
};

/** The closed before-images of every existing key Phase 22 modifies, each copied from PHASE_22_BASE by script. */
function phase22BeforeImages(): Phase22BeforeImages {
  const fixture = parseJsonFile(path.join(appDir, "tests", "fixtures", "phase22-contract-before.json"), "PHASE22_BEFORE_IMAGES_PARSE");
  assert.equal(fixture.schemaVersion, 1, "PHASE22_BEFORE_IMAGES_VERSION");
  assert.ok(Array.isArray(fixture.specification) && Array.isArray(fixture.catalogue), "PHASE22_BEFORE_IMAGES_SHAPE");
  return fixture as Phase22BeforeImages;
}

/** Every key of PHASE22_CONTRACT_DELTA that is not in the specification and catalogue: none once the delta has landed. */
function phase22DeltaMissing(specification: JsonObject, catalogue: JsonObject): string[] {
  const delta = PHASE22_CONTRACT_DELTA;
  const missing: string[] = [];
  for (const key of delta.paths) if (!(key in (specification.paths ?? {}))) missing.push(`path ${key}`);
  for (const key of delta.schemas) if (!(key in (specification.components?.schemas ?? {}))) missing.push(`schema ${key}`);
  for (const key of delta.parameters) if (!(key in (specification.components?.parameters ?? {}))) missing.push(`parameter ${key}`);
  for (const key of delta.responses) if (!(key in (specification.components?.responses ?? {}))) missing.push(`response ${key}`);
  for (const id of delta.roleIds) if (!catalogue.roles.some((entry: JsonObject) => entry.id === id)) missing.push(`role ${id}`);
  for (const id of delta.functionIds) if (!catalogue.functions.some((entry: JsonObject) => entry.id === id)) missing.push(`function ${id}`);
  for (const id of delta.functionApiIds) if (!catalogue.functionApis.some((entry: JsonObject) => entry.id === id)) missing.push(`functionApi ${id}`);
  for (const [roleId, functionIds] of Object.entries(delta.roleGrants)) {
    const role = catalogue.roles.find((entry: JsonObject) => entry.id === roleId);
    for (const functionId of functionIds) {
      if (!role?.functionIds.includes(functionId)) missing.push(`grant ${roleId} ${functionId}`);
      const granted = catalogue.functions.find((entry: JsonObject) => entry.id === functionId);
      if (!granted?.roleIds?.includes(roleId)) missing.push(`grant ${functionId} ${roleId}`);
    }
  }
  // Design note 21 is checked once the first Phase 22 Function lands, and from then on it is the last note.
  if (delta.functionIds.length > 0) {
    const note = catalogue.designNotes[delta.designNoteIndex];
    if (typeof note !== "string" || !note.startsWith(delta.designNotePrefix)) missing.push(`designNote ${delta.designNoteIndex}`);
    if (catalogue.designNotes.length !== delta.designNoteIndex + 1) missing.push("PHASE22_NOTE_21_IS_LAST");
  }
  return missing;
}

/**
 * The specification without PHASE22_CONTRACT_DELTA's paths, schemas, parameters and responses, with each fixture
 * before-image put back at its pointer. The parsed specification is never mutated.
 */
function withoutPhase22Specification(legacy: JsonObject): JsonObject {
  const delta = PHASE22_CONTRACT_DELTA;
  const components = legacy.components as JsonObject;
  let result: JsonObject = { ...legacy, paths: withoutKeys(legacy.paths, delta.paths),
    components: { ...components, schemas: withoutKeys(components.schemas, delta.schemas),
      ...(components.parameters === undefined ? {} : { parameters: withoutKeys(components.parameters, delta.parameters) }),
      ...(components.responses === undefined ? {} : { responses: withoutKeys(components.responses, delta.responses) }) } };
  for (const entry of phase22BeforeImages().specification) {
    result = withBeforeImage(result, pointerTokens(entry.pointer), entry.before, entry.after);
  }
  return result;
}

/**
 * The catalogue without PHASE22_CONTRACT_DELTA's roles, Functions, FunctionApis, role-side grants and its one design note
 * (found by its prefix, which no earlier note starts with), with each fixture image put back as it was, in place: a
 * Function and a Role by id; a FunctionApi by id or, when its id is gone, at its base index, in ascending index order; a
 * design note by index. A removed role's id is also taken out of every Function's roleIds.
 */
function withoutPhase22Catalogue(preserved: JsonObject): JsonObject {
  const delta = PHASE22_CONTRACT_DELTA;
  const grants: Readonly<Record<string, readonly string[]>> = delta.roleGrants;
  const roleIds: readonly string[] = delta.roleIds;
  const images = phase22BeforeImages().catalogue;
  const apiImages = images.flatMap((entry) => ("functionApiId" in entry ? [entry] : []));
  const beforeApis = new Map(apiImages.map((entry) => [entry.functionApiId, entry.before] as const));
  const beforeFunctions = new Map(images.flatMap((entry) => ("functionId" in entry ? [[entry.functionId, entry.before] as const] : [])));
  const beforeRoles = new Map(images.flatMap((entry) => ("roleId" in entry ? [[entry.roleId, entry.before] as const] : [])));
  const designNotes = preserved.designNotes.filter((note: string) => !note.startsWith(delta.designNotePrefix)).slice();
  for (const entry of images) if ("designNoteIndex" in entry) designNotes[entry.designNoteIndex] = entry.before;
  const functionApis = preserved.functionApis
    .filter((entry: JsonObject) => !delta.functionApiIds.includes(entry.id))
    .map((entry: JsonObject) => beforeApis.get(entry.id) ?? entry);
  const reinserted = apiImages.filter((entry) => typeof entry.index === "number").sort((a, b) => (a.index as number) - (b.index as number));
  for (const entry of reinserted) {
    if (!functionApis.some((api: JsonObject) => api.id === entry.functionApiId)) functionApis.splice(entry.index as number, 0, entry.before);
  }
  return { ...preserved,
    designNotes,
    roles: preserved.roles
      .filter((role: JsonObject) => !roleIds.includes(role.id))
      .map((role: JsonObject) => (grants[role.id] === undefined
        ? role
        : { ...role, functionIds: role.functionIds.filter((id: string) => !grants[role.id].includes(id)) }))
      .map((role: JsonObject) => beforeRoles.get(role.id) ?? role),
    functions: preserved.functions
      .filter((entry: JsonObject) => !delta.functionIds.includes(entry.id))
      .map((entry: JsonObject) => beforeFunctions.get(entry.id) ?? entry)
      .map((entry: JsonObject) => (Array.isArray(entry.roleIds) && entry.roleIds.some((id: string) => roleIds.includes(id))
        ? { ...entry, roleIds: entry.roleIds.filter((id: string) => !roleIds.includes(id)) }
        : entry)),
    functionApis };
}

/* 21-05 Task 3 (ruling 9; 21-PLAN-CHECK ruling 21): the pointer of send back's description, imaged in phase21-contract-before.json. */
const PHASE21_SEND_BACK_DESCRIPTION = "/paths/~1v1~1risk_assessments~1{assessmentId}~1acceptance_rounds~1{roundNumber}~1return/post/description";

/* 21-07 Task 1 (form 7 (21); ruling 4): the queue's three before-images, each with the key before it at PHASE_21_BASE. */
const PHASE21_QUEUE_IMAGES = [
  ["/paths/~1v1~1assessment_requests/get/parameters", "tags"],
  ["/paths/~1v1~1assessment_requests~1export/get/parameters", "tags"],
  ["/components/schemas/AssessmentRequestQueueItem", "AssessmentRating"],
  // 21-07 Task 3 (D-17): My requests' item gains inStage.
  ["/components/schemas/MyRequestItem", "MyRequestListResponse"],
] as const;

/* 21-08 Task 1 (form 7 (21); ruling 4): the report key's nodes, each with the key before it at PHASE_21_BASE. */
const PHASE21_REPORT_IMAGES = [
  ["/components/schemas/ReportKey", "AlertSummaryResponse"],
  ["/components/schemas/ReportResponse", "ControlEffectivenessReport"],
  ["/paths/~1v1~1reports~1{reportKey}/get/parameters", "tags"],
  ["/paths/~1v1~1reports~1{reportKey}~1export/post/requestBody", "parameters"],
  // The index lists every report, so its list's maxItems follows REPORT_KEYS (Phase 7's pin): five at 21-08, six at 21-11.
  ["/components/schemas/ReportDefinitionListResponse", "ReportDefinition"],
  // 21-08 Task 2 (D-04, D-11; F-B17): both throughput medians read the one time-to-release sample; whole schemas, so 21-16
  // adds no second image of AssessmentThroughputReport.
  ["/components/schemas/MedianDaysToRelease", "ThroughputReleased"],
  ["/components/schemas/AssessmentThroughputReport", "TreatmentPerformanceReport"],
] as const;

/*
 * 21-12 Task 2 (form 7 (21); ruling 12; F-B4): the register's three nodes the position and exception filters modify, each
 * with the key before it at PHASE_21_BASE. Phase 20's images restore the list's and the export's parameters only to the
 * pre-Phase-20 lists and BX-13 pins their Phase 20 after-images, so the 21 strip restores the base's; no earlier delta
 * restores RiskRegisterMeta. 21-12 Task 3 changes only these nodes again (decisionReview's enum), so it adds no image.
 */
const PHASE21_REGISTER_IMAGES = [
  ["/paths/~1v1~1risks/get/parameters", "tags"],
  ["/paths/~1v1~1risks~1export/get/parameters", "tags"],
  ["/components/schemas/RiskRegisterMeta", "RiskRegisterPagination"],
] as const;

/*
 * 21-15 (form 7 (21); F-B4): the dashboard summary's nodes this plan modifies, each with the key before it at
 * PHASE_21_BASE. Phase 20's images restore DashboardSummary only to the pre-Phase-20 node and BX-13 pins its Phase 20
 * after-image through the 21 strip, so the 21 strip restores the base's.
 */
const PHASE21_DASHBOARD_IMAGES = [
  // Task 1 (D-18, D-21): failedAiRuns. Tasks 2 (D-12) and 3 (D-20) modify it again (queueAgeing, reviewsDue) and add no
  // image.
  ["/components/schemas/DashboardSummary", "DashboardSummaryResponse"],
  // Task 4 (ruling 17; the follow-up amendment's items 1 and 2): the summary operation's description and the exposure's
  // name the confirmed acceptances, and the High and Critical rows gain governingDate and sort by it.
  ["/paths/~1v1~1dashboard~1summary/get/description", "summary"],
  ["/components/schemas/DashboardRiskExposure", "DashboardReviewQueueMine"],
  ["/components/schemas/DashboardHighCriticalRisks", "DashboardRiskExposure"],
  ["/components/schemas/DashboardRiskRow", "DashboardHighCriticalRisks"],
] as const;

/*
 * 21-16 (form 7 (21); F-B4): the existing reports' nodes this plan modifies that no earlier Phase 21 plan imaged, each with
 * the key before it at PHASE_21_BASE. Phase 20 images RiskExposureReport and TreatmentPerformanceReport only to their
 * pre-Phase-20 nodes and BX-13 pins their Phase 20 after-images through the 21 strip, so the 21 strip restores the
 * base's. AssessmentThroughputReport keeps 21-08's one image (PHASE21_REPORT_IMAGES).
 */
const PHASE21_REPORT_ADDITION_IMAGES = [
  // Task 1 (D-15; F-B20): heatMap. Task 2 (D-20; ruling 17) modifies it again (three properties and the description) and adds no image.
  ["/components/schemas/RiskExposureReport", "RiskExposureUnderAssessment"],
  // Task 3 (D-20; G-16): dueByTreatmentOwner. AssessmentThroughputReport's p90DaysToRelease keeps 21-08's one image.
  ["/components/schemas/TreatmentPerformanceReport", "RiskExposureReport"],
  // Task 4 (D-20; F-W22): underAssessment, and the report operation's description, which says control effectiveness counts
  // released Risks with those under assessment apart.
  ["/components/schemas/ControlEffectivenessReport", "AssessmentThroughputReport"],
  ["/paths/~1v1~1reports~1{reportKey}/get/description", "summary"],
] as const;

/* 21-07 (D-12): the queue's open stages and its working-day bands, as the queue's closed filters publish them. */
const PHASE21_OPEN_STAGES = ["intake", "questionnaire", "drafting", "response", "rework", "acceptance"];
const PHASE21_AGE_BANDS = ["0-2", "3-5", "6-10", "over-10", "not-recorded"];

/*
 * 21-07 (D-03 items 5 and 7, D-12; rulings 12 and 13): the queue's and its export's stage and ageBand filters and inStage
 * sort, the queue item's inStage and the two components, pinned positively: the 21 strip restores every node it changes,
 * so no digest constrains what this plan put in them.
 */
test("Phase 21's queue filters, inStage sort and inStage are published on the queue and its export (21-07)", () => {
  const specification = parseJsonFile(path.join(repositoryDir, "docs/references/specification.json"), "PHASE21_QUEUE_SPEC");
  const schemas = specification.components.schemas as JsonObject;
  assert.deepEqual(schemas.RequestStage.enum, [...PHASE21_OPEN_STAGES, "returned-to-draft", "released"], "PHASE21_REQUEST_STAGE_VALUES");
  assert.equal(schemas.RequestStage.type, "string", "PHASE21_REQUEST_STAGE_TYPE");
  assert.deepEqual({ ...schemas.RequestInStage, description: undefined }, {
    type: "object",
    description: undefined,
    properties: {
      stage: { $ref: "#/components/schemas/RequestStage" },
      enteredAt: { type: "string", format: "date-time" },
      workingDays: { type: "integer", minimum: 0 },
      calendarDays: { type: "integer", minimum: 0 },
    },
    required: ["stage", "enteredAt", "workingDays", "calendarDays"],
    additionalProperties: false,
  }, "PHASE21_REQUEST_IN_STAGE_SHAPE");
  const item = schemas.AssessmentRequestQueueItem as JsonObject;
  assert.deepEqual(item.properties.inStage.anyOf, [{ $ref: "#/components/schemas/RequestInStage" }, { type: "null" }], "PHASE21_QUEUE_ITEM_IN_STAGE");
  assert.equal((item.required as string[]).at(-1), "inStage", "PHASE21_QUEUE_ITEM_IN_STAGE_REQUIRED");
  assert.equal(item.additionalProperties, false, "PHASE21_QUEUE_ITEM_OPEN");
  for (const [label, path_] of [["QUEUE", "/v1/assessment_requests"], ["EXPORT", "/v1/assessment_requests/export"]] as const) {
    const listed = operation(specification, path_, "get");
    const names = (listed.parameters as JsonObject[]).map((entry) => entry.name);
    assert.deepEqual(names.slice(names.indexOf("filters[informationAsset]") + 1, names.indexOf("sort") + 1), ["filters[stage]", "filters[ageBand]", "sort"], `PHASE21_${label}_PARAMETER_ORDER`);
    assert.deepEqual(parameter(listed, "filters[stage]")?.schema, { type: "string", enum: PHASE21_OPEN_STAGES }, `PHASE21_${label}_STAGE_VALUES`);
    assert.deepEqual(parameter(listed, "filters[ageBand]")?.schema, { type: "string", enum: PHASE21_AGE_BANDS }, `PHASE21_${label}_AGE_BAND_VALUES`);
    assert.ok(String(parameter(listed, "sort")?.description).includes("inStage:desc"), `PHASE21_${label}_SORT_NAMES_IN_STAGE`);
  }
  // 21-07 Task 3 (D-17): My requests' item carries the same inStage, last and required, and no other new key.
  const mine = schemas.MyRequestItem as JsonObject;
  assert.deepEqual(mine.properties.inStage.anyOf, [{ $ref: "#/components/schemas/RequestInStage" }, { type: "null" }], "PHASE21_MY_REQUEST_IN_STAGE");
  assert.equal(Object.keys(mine.properties).at(-1), "inStage", "PHASE21_MY_REQUEST_IN_STAGE_LAST");
  assert.equal((mine.required as string[]).at(-1), "inStage", "PHASE21_MY_REQUEST_IN_STAGE_REQUIRED");
  assert.equal(mine.additionalProperties, false, "PHASE21_MY_REQUEST_OPEN");
  assert.equal(JSON.stringify(operation(specification, "/v1/my_requests", "get").parameters).includes("inStage"), false, "PHASE21_MY_REQUESTS_GAINED_A_PARAMETER");
  // Ruling 13: the queue's 400 is still AssessmentBadRequest, whose reason enum 21-03 closed with LIST_FILTER_INVALID.
  assert.equal(operation(specification, "/v1/assessment_requests", "get").responses["400"].$ref, "#/components/responses/AssessmentBadRequest", "PHASE21_QUEUE_400");
  assert.ok(String(parameter(operation(specification, "/v1/assessment_requests", "get"), "filters[stage]")?.description).includes("400 LIST_FILTER_INVALID"), "PHASE21_QUEUE_STAGE_REASON");
  assert.equal(String(parameter(operation(specification, "/v1/assessment_requests/export", "get"), "filters[stage]")?.description).includes("LIST_FILTER_INVALID"), false, "PHASE21_EXPORT_STAGE_NAMES_A_REASON");
});

/*
 * 21-08 Task 1 (D-03, D-09 to D-12, D-18; ruling 15; F-B16): the cycle-times report as published. No digest constrains
 * these keys (the 21 strip removes the new components and restores the base's ReportKey, ReportResponse, index list,
 * parameters and request body), so they are pinned here, positively.
 */
test("Phase 21 publishes the cycle-times report, its closed parts and its parameters (21-08; D-03; ruling 15)", () => {
  // 22-23 Task 4 (P22-E1 item 8; LW-06): AgeingTable now requires notRecorded, so these pins read the specification
  // through the 22 strip, which restores the base's AgeingTable from its image; Phase 21's assertions are unchanged.
  const specification = withoutPhase22Specification(parseJsonFile(path.join(repositoryDir, "docs/references/specification.json"), "PHASE21_CYCLE_TIMES_SPEC"));
  const schemas = specification.components.schemas as JsonObject;
  const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
  // 21-11 appends risk-trend after it (ruling 15), so these read the fifth place.
  assert.deepEqual(schemas.ReportKey.enum.slice(0, 5), ["risk-exposure", "treatment-performance", "assessment-throughput", "control-effectiveness", "cycle-times"], "PHASE21_REPORT_KEY_FIFTH");
  assert.deepEqual(schemas.ReportResponse.properties.data.oneOf[4], ref("CycleTimesReport"), "PHASE21_REPORT_RESPONSE_BRANCH");
  assert.equal(schemas.ReportResponse.properties.data.discriminator.mapping["cycle-times"], "#/components/schemas/CycleTimesReport", "PHASE21_REPORT_RESPONSE_MAPPING");
  assert.equal(schemas.ReportDefinitionListResponse.properties.data.maxItems, schemas.ReportKey.enum.length, "PHASE21_REPORT_INDEX_EVERY_KEY");
  const closed: Record<string, string[]> = {
    CycleTimesReport: ["key", "today", "period", "scope", "history", "timeToRelease", "stages", "rounds", "acceptanceRoundOutcomes", "queueAgeing"],
    TimeToRelease: ["medianDays", "p90Days", "sampleSize", "truncated", "submissionFallbackCount"],
    StageTimes: ["stage", "medianDays", "p90Days", "sampleSize", "truncated", "slowest"],
    SlowestItem: ["requestDocumentId", "requestNumber", "title", "assessmentDocumentId", "assessmentNumber", "round", "durationDays", "leftAt"],
    RoundMeasure: ["measure", "unit", "median", "p90", "sampleSize", "truncated"],
    AcceptanceRoundOutcomes: ["any", "recalled", "returned"],
    QueueAgeing: ["team", "yours"],
    AgeingTable: ["rows", "total"],
    AgeingRow: ["stage", "bands", "total"],
  };
  for (const [name, keys] of Object.entries(closed)) {
    assert.equal(schemas[name]?.type, "object", `PHASE21_CYCLE_TIMES_TYPE_${name}`);
    assert.equal(schemas[name].additionalProperties, false, `PHASE21_CYCLE_TIMES_OPEN_${name}`);
    assert.deepEqual(Object.keys(schemas[name].properties), keys, `PHASE21_CYCLE_TIMES_KEYS_${name}`);
    assert.deepEqual(schemas[name].required, keys, `PHASE21_CYCLE_TIMES_REQUIRED_${name}`);
  }
  assert.deepEqual(schemas.CycleTimesReport.properties.key, { type: "string", enum: ["cycle-times"] }, "PHASE21_CYCLE_TIMES_KEY");
  assert.deepEqual(schemas.CycleTimesReport.properties.period, { type: "integer", enum: [6, 12], minimum: 6 }, "PHASE21_CYCLE_TIMES_PERIOD");
  assert.deepEqual(schemas.StageTimes.properties.stage.enum, ["intake", "questionnaire", "drafting", "response", "rework", "acceptance", "returned-to-draft"], "PHASE21_STAGE_TIMES_STAGES");
  assert.deepEqual(schemas.AgeingRow.properties.stage.enum, PHASE21_OPEN_STAGES, "PHASE21_AGEING_ROW_STAGES");
  assert.deepEqual(Object.keys(schemas.AgeingRow.properties.bands.properties), PHASE21_AGE_BANDS, "PHASE21_AGEING_ROW_BANDS");
  assert.deepEqual(schemas.RoundMeasure.properties.measure.enum, ["response-rounds", "days-to-response", "acceptance-rounds", "contest-points", "days-to-first-answer", "days-to-decision"], "PHASE21_ROUND_MEASURES");
  assert.deepEqual(schemas.QueueAgeing.properties, { team: ref("AgeingTable"), yours: ref("AgeingTable") }, "PHASE21_QUEUE_AGEING_TABLES");
  const read = operation(specification, "/v1/reports/{reportKey}", "get");
  assert.deepEqual(read.parameters.map((entry: JsonObject) => entry.name), ["reportKey", "period", "assessmentType", "division", "businessUnit"], "PHASE21_REPORT_PARAMETERS_UNCHANGED");
  for (const name of ["period", "assessmentType", "division", "businessUnit"]) {
    assert.ok(String(parameter(read, name)?.description).includes("cycle-times"), `PHASE21_REPORT_PARAMETER_NAMES_CYCLE_TIMES_${name}`);
  }
  const body = operation(specification, "/v1/reports/{reportKey}/export", "post").requestBody.content["application/json"].schema.properties;
  assert.ok(String(body.table.description).includes("cycle-times: time-in-each-stage, slowest-items, rounds, queue-ageing"), "PHASE21_REPORT_EXPORT_TABLES");
  assert.ok(String(body.query.description).includes("cycle-times"), "PHASE21_REPORT_EXPORT_QUERY");
  // 21-08 Task 2 (D-04, D-11; F-B17): both throughput medians name the one definition of time to release.
  const definition = "from the first intake row, or the submission date where the stage history starts later, to release";
  assert.ok(String(schemas.MedianDaysToRelease.description).includes(definition), "PHASE21_MEDIAN_DAYS_TO_RELEASE_DEFINITION");
  assert.ok(String(schemas.AssessmentThroughputReport.properties.releasedByAssessmentType.description).includes(definition), "PHASE21_RELEASED_BY_TYPE_DEFINITION");
});

/*
 * 21-09 Task 1 (D-02, D-03 items 2 and 7, D-10, D-12, D-25, D-26; rulings 4 and 5): the records read as published, and
 * its human analyst-only Function. The 21 strip removes the path, its seven components, the Function, its FunctionApi,
 * the grant and design note 20, so no digest constrains them; they are pinned here, positively.
 */
const PHASE21_RECORDS_PATH = "/v1/reports/{reportKey}/records";
const PHASE21_RECORDS_FUNCTION = "function.reports.records_api";
const PHASE21_EPISODE_STAGES = ["intake", "questionnaire", "drafting", "response", "rework", "acceptance", "returned-to-draft"];
const PHASE21_ROUND_MEASURES = ["response-rounds", "days-to-response", "acceptance-rounds", "contest-points", "days-to-first-answer", "days-to-decision"];

test("Phase 21 publishes the records behind a report figure, closed, human analyst only (21-09; D-02, D-03 items 2 and 7, D-26)", () => {
  const specification = parseJsonFile(path.join(repositoryDir, "docs/references/specification.json"), "PHASE21_RECORDS_SPEC");
  const schemas = specification.components.schemas as JsonObject;
  const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
  const read = operation(specification, PHASE21_RECORDS_PATH, "get");
  assert.deepEqual(Object.keys(specification.paths[PHASE21_RECORDS_PATH]), ["get"], "PHASE21_RECORDS_METHODS");
  assert.equal(read.operationId, "analyst-insights/list-report-records", "PHASE21_RECORDS_OPERATION_ID");
  assert.deepEqual(read.security, [{ idamboxKeycloakBearer: [] }], "PHASE21_RECORDS_BEARER");
  assert.deepEqual(read.tags, ["analyst-insights"], "PHASE21_RECORDS_TAGS");
  assert.deepEqual(read.parameters.map((entry: JsonObject) => [entry.name, entry.in]), [
    // 21-11 (D-14): risk-trend's point and rating follow cycle-times' selectors; 21-14 (D-22): ai-assistance's four follow them.
    ["reportKey", "path"], ["stage", "query"], ["measure", "query"], ["roundOutcome", "query"], ["point", "query"], ["rating", "query"],
    ["outcome", "query"], ["operation", "query"], ["provider", "query"], ["window", "query"], ["period", "query"],
    ["assessmentType", "query"], ["division", "query"], ["businessUnit", "query"], ["page", "query"], ["pageSize", "query"],
  ], "PHASE21_RECORDS_PARAMETERS");
  assert.deepEqual(parameter(read, "stage")?.schema, { type: "string", enum: PHASE21_EPISODE_STAGES }, "PHASE21_RECORDS_STAGES");
  assert.deepEqual(parameter(read, "measure")?.schema, { type: "string", enum: PHASE21_ROUND_MEASURES }, "PHASE21_RECORDS_MEASURES");
  assert.deepEqual(parameter(read, "roundOutcome")?.schema, { type: "string", enum: ["any", "recalled", "returned"] }, "PHASE21_RECORDS_OUTCOMES");
  assert.deepEqual(parameter(read, "page")?.schema, { type: "integer", minimum: 1, maximum: 1000000, default: 1 }, "PHASE21_RECORDS_PAGE");
  assert.deepEqual(parameter(read, "pageSize")?.schema, { type: "integer", enum: [5, 10, 25, 50], default: 25 }, "PHASE21_RECORDS_PAGE_SIZE");
  assert.deepEqual(read.responses["200"].content["application/json"].schema, ref("ReportRecordsResponse"), "PHASE21_RECORDS_200");
  assert.ok(String(read.responses["400"].description).includes("400 REPORT_RECORDS_QUERY_INVALID"), "PHASE21_RECORDS_400_REASON");
  assert.deepEqual(read.responses["400"].content["application/json"].schema, ref("AssessmentWorkflowErrorResponse"), "PHASE21_RECORDS_400_SCHEMA");
  assert.deepEqual(read.responses["403"], { $ref: "#/components/responses/AnalystInsightForbidden" }, "PHASE21_RECORDS_403");
  assert.deepEqual(read.responses["404"], { $ref: "#/components/responses/ReportNotFound" }, "PHASE21_RECORDS_404");

  const closed: ReadonlyArray<readonly [string, readonly string[]]> = [
    ["ReportRecordsResponse", ["data", "meta"]],
    ["StageEpisodeRecords", ["kind", "figure", "rows"]],
    ["RoundMeasureRecords", ["kind", "figure", "rows"]],
    ["StageEpisodeRecord", ["requestDocumentId", "requestNumber", "title", "assessmentDocumentId", "assessmentNumber", "round", "enteredAt", "leftAt", "durationDays"]],
    ["RoundMeasureRecord", ["assessmentDocumentId", "assessmentNumber", "requestDocumentId", "requestNumber", "title", "round", "value", "unit", "at"]],
    ["ReportRecordsPagination", ["page", "pageSize", "pageCount", "total"]],
    ["ReportRecordsScope", ["asAt", "period", "scope"]],
  ];
  for (const [name, keys] of closed) {
    assert.equal(schemas[name]?.type, "object", `PHASE21_RECORDS_TYPE_${name}`);
    assert.equal(schemas[name].additionalProperties, false, `PHASE21_RECORDS_OPEN_${name}`);
    assert.deepEqual(Object.keys(schemas[name].properties), keys, `PHASE21_RECORDS_KEYS_${name}`);
    assert.deepEqual(schemas[name].required, keys, `PHASE21_RECORDS_REQUIRED_${name}`);
  }
  const data = schemas.ReportRecordsResponse.properties.data;
  // 21-11 (D-14) appends the trend point's kind, and 21-14 (D-22) the AI runs'.
  assert.deepEqual(data.oneOf, [ref("StageEpisodeRecords"), ref("RoundMeasureRecords"), ref("TrendPointRecords"), ref("AiRunRecords")], "PHASE21_RECORDS_UNION");
  assert.deepEqual(data.discriminator, { propertyName: "kind", mapping: {
    "stage-episodes": "#/components/schemas/StageEpisodeRecords",
    "round-measure": "#/components/schemas/RoundMeasureRecords",
    "trend-point": "#/components/schemas/TrendPointRecords",
    "ai-runs": "#/components/schemas/AiRunRecords",
  } }, "PHASE21_RECORDS_DISCRIMINATOR");
  assert.deepEqual(schemas.StageEpisodeRecords.properties.kind, { type: "string", enum: ["stage-episodes"] }, "PHASE21_RECORDS_STAGE_KIND");
  assert.deepEqual(schemas.RoundMeasureRecords.properties.kind, { type: "string", enum: ["round-measure"] }, "PHASE21_RECORDS_MEASURE_KIND");
  assert.deepEqual(schemas.StageEpisodeRecords.properties.figure.properties.stage.enum, PHASE21_EPISODE_STAGES, "PHASE21_RECORDS_FIGURE_STAGES");
  assert.deepEqual(schemas.RoundMeasureRecords.properties.figure.properties.measure.enum, PHASE21_ROUND_MEASURES, "PHASE21_RECORDS_FIGURE_MEASURES");
  for (const name of ["StageEpisodeRecords", "RoundMeasureRecords"]) assert.equal(schemas[name].properties.rows.maxItems, 50, `PHASE21_RECORDS_PAGE_BOUND_${name}`);
  assert.deepEqual(schemas.ReportRecordsPagination.properties.pageSize.enum, [5, 10, 25, 50], "PHASE21_RECORDS_PAGINATION_SIZES");

  // The Function: API-only, human Security Analyst only, its one FunctionApi naming the read.
  const catalogue = parseJsonFile(path.join(repositoryDir, "docs", "references", catalogueFilename), "PHASE21_RECORDS_CATALOGUE");
  const granted = catalogue.functions.find((entry: JsonObject) => entry.id === PHASE21_RECORDS_FUNCTION);
  assert.deepEqual(granted, {
    id: PHASE21_RECORDS_FUNCTION,
    name: "Report Records API",
    description: "Human analyst-only drill-down of a report figure. This API-only Function intentionally has no menuPath.",
    roleIds: ["role.security_analyst"],
    functionApiIds: [`${PHASE21_RECORDS_FUNCTION}.api.01`],
    sourceEntities: ["CsrmAssessmentRequest", "CsrmAssessment", "CsrmRisk"],
  }, "PHASE21_RECORDS_FUNCTION");
  const api = catalogue.functionApis.find((entry: JsonObject) => entry.id === `${PHASE21_RECORDS_FUNCTION}.api.01`);
  assert.equal(api?.name, "List Report Records", "PHASE21_RECORDS_API_NAME");
  assert.equal(api?.url, "GET:/api/v1/reports/{reportKey}/records", "PHASE21_RECORDS_API_URL");
  assert.equal(api?.functionId, PHASE21_RECORDS_FUNCTION, "PHASE21_RECORDS_API_FUNCTION");
  for (const role of catalogue.roles as JsonObject[]) {
    assert.equal(role.functionIds.includes(PHASE21_RECORDS_FUNCTION), role.id === "role.security_analyst", `PHASE21_RECORDS_GRANT_${role.id}`);
  }
  const note20 = catalogue.designNotes[PHASE21_CONTRACT_DELTA.designNoteIndex] as string;
  assert.ok(note20.includes(PHASE21_RECORDS_FUNCTION) && note20.includes("GET /api/v1/reports/{reportKey}/records"), "PHASE21_NOTE_20_NAMES_THE_READ");
});

/*
 * 21-11 Task 1 (D-03, D-13, D-14, D-19, D-26; ruling 15; F-B16; F-W15): the residual-rating trend and the Risks behind a
 * past point, as published. The 21 strip removes the three new components and restores the base's ReportKey,
 * ReportResponse, index list, read parameters and export request body from 21-08's one image each, and removes the
 * records path and ReportRecordsResponse whole, so no digest constrains these keys; they are pinned here, positively.
 */
const PHASE21_TREND_RATINGS = ["Critical", "High", "Moderate", "Low", "not-rated"];

test("Phase 21 publishes the risk-trend report, its trend-point records and its parameters (21-11; D-03, D-13, D-14; ruling 15)", () => {
  const specification = parseJsonFile(path.join(repositoryDir, "docs/references/specification.json"), "PHASE21_RISK_TREND_SPEC");
  const schemas = specification.components.schemas as JsonObject;
  const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
  // Ruling 15: appended after 21-08's cycle-times; the display order is report-copy.json's, not this enum's. 21-14 appends
  // ai-assistance after it, so these read the sixth place.
  assert.deepEqual(schemas.ReportKey.enum.slice(0, 6), ["risk-exposure", "treatment-performance", "assessment-throughput", "control-effectiveness", "cycle-times", "risk-trend"], "PHASE21_REPORT_KEY_RISK_TREND_SIXTH");
  assert.deepEqual(schemas.ReportResponse.properties.data.oneOf[5], ref("RiskTrendReport"), "PHASE21_RISK_TREND_BRANCH");
  assert.equal(schemas.ReportResponse.properties.data.discriminator.mapping["risk-trend"], "#/components/schemas/RiskTrendReport", "PHASE21_RISK_TREND_MAPPING");
  assert.equal(schemas.ReportDefinitionListResponse.properties.data.maxItems, schemas.ReportKey.enum.length, "PHASE21_REPORT_INDEX_SIX");
  const closed: Record<string, string[]> = {
    RiskTrendReport: ["key", "today", "period", "available", "months"],
    TrendPointRecords: ["kind", "figure", "rows"],
    TrendPointRecord: ["riskDocumentId", "riskNumber", "riskStatement", "assessmentDocumentId", "assessmentNumber", "ratingThen", "ratingNow", "ratingNowState", "released"],
  };
  for (const [name, keys] of Object.entries(closed)) {
    assert.equal(schemas[name]?.type, "object", `PHASE21_RISK_TREND_TYPE_${name}`);
    assert.equal(schemas[name].additionalProperties, false, `PHASE21_RISK_TREND_OPEN_${name}`);
    assert.deepEqual(Object.keys(schemas[name].properties), keys, `PHASE21_RISK_TREND_KEYS_${name}`);
    assert.deepEqual(schemas[name].required, keys, `PHASE21_RISK_TREND_REQUIRED_${name}`);
  }
  const trend = schemas.RiskTrendReport.properties;
  assert.deepEqual(trend.key, { type: "string", enum: ["risk-trend"] }, "PHASE21_RISK_TREND_KEY");
  assert.deepEqual(trend.period, { type: "integer", enum: [6, 12], minimum: 6 }, "PHASE21_RISK_TREND_PERIOD");
  assert.equal(trend.months.maxItems, 12, "PHASE21_RISK_TREND_MONTH_BOUND");
  assert.deepEqual(trend.months.items, { type: "object", properties: { monthStart: { type: "string", format: "date" }, partial: { type: "boolean" }, counts: ref("RatingCounts") }, required: ["monthStart", "partial", "counts"], additionalProperties: false }, "PHASE21_RISK_TREND_MONTH");
  const point = schemas.TrendPointRecords.properties;
  assert.deepEqual(point.kind, { type: "string", enum: ["trend-point"] }, "PHASE21_TREND_POINT_KIND");
  assert.deepEqual(point.figure.required, ["monthStart", "rating", "available", "count"], "PHASE21_TREND_POINT_FIGURE");
  assert.equal(point.figure.additionalProperties, false, "PHASE21_TREND_POINT_FIGURE_OPEN");
  assert.deepEqual(point.figure.properties.rating.enum, PHASE21_TREND_RATINGS, "PHASE21_TREND_POINT_FIGURE_RATINGS");
  assert.equal(point.rows.maxItems, 50, "PHASE21_TREND_POINT_PAGE_BOUND");
  for (const name of ["ratingThen", "ratingNow"]) assert.deepEqual(schemas.TrendPointRecord.properties[name].enum, PHASE21_TREND_RATINGS, `PHASE21_TREND_POINT_${name}`);
  assert.deepEqual(schemas.TrendPointRecord.properties.ratingNowState.enum, ["open", "closed", "withdrawn"], "PHASE21_TREND_POINT_STATE");
  assert.deepEqual(schemas.TrendPointRecord.properties.released, { type: "string", format: "date-time" }, "PHASE21_TREND_POINT_RELEASED");

  // The read's parameters keep their names; the period names each key's default and no longer publishes one (F-B16).
  const read = operation(specification, "/v1/reports/{reportKey}", "get");
  assert.deepEqual(read.parameters.map((entry: JsonObject) => entry.name), ["reportKey", "period", "assessmentType", "division", "businessUnit"], "PHASE21_RISK_TREND_PARAMETER_NAMES");
  assert.deepEqual(parameter(read, "period")?.schema, { type: "integer", enum: [6, 12], minimum: 6 }, "PHASE21_RISK_TREND_PERIOD_HAS_NO_DEFAULT");
  assert.ok(String(parameter(read, "period")?.description).includes("Absent means 12 for risk-trend and 6 for"), "PHASE21_RISK_TREND_PERIOD_DEFAULTS");
  for (const name of ["period", "assessmentType", "division", "businessUnit"]) {
    assert.ok(String(parameter(read, name)?.description).includes("risk-trend"), `PHASE21_REPORT_PARAMETER_NAMES_RISK_TREND_${name}`);
  }
  const body = operation(specification, "/v1/reports/{reportKey}/export", "post").requestBody.content["application/json"].schema.properties;
  assert.ok(String(body.table.description).includes("risk-trend: residual-trend"), "PHASE21_RISK_TREND_EXPORT_TABLE");
  assert.ok(String(body.query.description).includes("risk-trend take period"), "PHASE21_RISK_TREND_EXPORT_QUERY");

  // The records read takes point and rating for risk-trend (D-14), with the closed rating vocabulary.
  const records = operation(specification, PHASE21_RECORDS_PATH, "get");
  assert.deepEqual(parameter(records, "point")?.schema, { type: "string", pattern: "^[0-9]{4}-(0[1-9]|1[0-2])$" }, "PHASE21_TREND_POINT_PARAMETER");
  assert.deepEqual(parameter(records, "rating")?.schema, { type: "string", enum: PHASE21_TREND_RATINGS }, "PHASE21_TREND_RATING_PARAMETER");
  assert.ok(String(parameter(records, "reportKey")?.description).includes("risk-trend"), "PHASE21_RECORDS_KEYS_NAME_RISK_TREND");
  assert.equal(parameter(records, "period")?.schema?.default, undefined, "PHASE21_RECORDS_PERIOD_HAS_NO_DEFAULT");
});

/*
 * 21-14 Task 1 (D-03, D-21 to D-23, D-26; ruling 15; F-B16; G-3): the AI assistance report, the runs behind its figures
 * and their one row, as published. The 21 strip removes the three new components and restores the base's ReportKey,
 * ReportResponse, index list, read parameters and export request body from 21-08's one image each, and removes the
 * records path and ReportRecordsResponse whole, so no digest constrains these keys; they are pinned here, positively.
 */
const PHASE21_AI_RUN_OPERATIONS = ["questionnaire-generation", "assessment-draft", "questionnaire-proposals", "question-rewrite", "risk-suggestions", "risk-rewrite", "residual-reassessment"];
const PHASE21_AI_RUN_OUTCOMES = ["failed-or-interrupted", "failed", "interrupted", "completed", "any", "confirmed", "edited", "dismissed-or-rejected", "lapsed", "still-proposed"];
/** Every schema a component reaches through $ref, itself included. */
function reachableSchemas(schemas: JsonObject, name: string, seen: Set<string> = new Set()): Set<string> {
  if (seen.has(name)) return seen;
  seen.add(name);
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) node.forEach(walk);
    else if (node !== null && typeof node === "object") {
      for (const [key, value] of Object.entries(node as JsonObject)) {
        if (key === "$ref" && typeof value === "string") reachableSchemas(schemas, value.split("/").pop() as string, seen);
        else walk(value);
      }
    }
  };
  walk(schemas[name]);
  return seen;
}

test("Phase 21 publishes the ai-assistance report, its AI runs records and its parameters, with no run content (21-14; D-03, D-21 to D-23; ruling 15; G-3)", () => {
  const specification = parseJsonFile(path.join(repositoryDir, "docs/references/specification.json"), "PHASE21_AI_ASSISTANCE_SPEC");
  const schemas = specification.components.schemas as JsonObject;
  const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
  // Ruling 15: appended after 21-11's risk-trend; the display order is report-copy.json's, not this enum's.
  assert.deepEqual(schemas.ReportKey.enum, ["risk-exposure", "treatment-performance", "assessment-throughput", "control-effectiveness", "cycle-times", "risk-trend", "ai-assistance"], "PHASE21_REPORT_KEY_AI_ASSISTANCE_SEVENTH");
  assert.deepEqual(schemas.ReportResponse.properties.data.oneOf.at(-1), ref("AiAssistanceReport"), "PHASE21_AI_ASSISTANCE_BRANCH");
  assert.equal(schemas.ReportResponse.properties.data.discriminator.mapping["ai-assistance"], "#/components/schemas/AiAssistanceReport", "PHASE21_AI_ASSISTANCE_MAPPING");
  assert.equal(schemas.ReportDefinitionListResponse.properties.data.maxItems, 7, "PHASE21_REPORT_INDEX_SEVEN");
  const closed: Record<string, string[]> = {
    AiAssistanceReport: ["key", "today", "period", "failedLastSevenDays", "runsInPeriod", "failedOrInterruptedInPeriod", "failureRate", "truncated", "months", "byOperationAndProvider", "outcomes", "editShare"],
    AiRunRecords: ["kind", "figure", "rows"],
    AiRunRow: ["runDocumentId", "operation", "providerName", "startedAt", "completedAt", "attempt", "status", "recovery", "failureCode", "failureMessage", "target", "startedBy"],
  };
  for (const [name, keys] of Object.entries(closed)) {
    assert.equal(schemas[name]?.type, "object", `PHASE21_AI_TYPE_${name}`);
    assert.equal(schemas[name].additionalProperties, false, `PHASE21_AI_OPEN_${name}`);
    assert.deepEqual(Object.keys(schemas[name].properties), keys, `PHASE21_AI_KEYS_${name}`);
    assert.deepEqual(schemas[name].required, keys, `PHASE21_AI_REQUIRED_${name}`);
  }
  const report = schemas.AiAssistanceReport.properties;
  assert.deepEqual(report.key, { type: "string", enum: ["ai-assistance"] }, "PHASE21_AI_ASSISTANCE_KEY");
  assert.deepEqual(report.period, { type: "integer", enum: [6, 12], minimum: 6 }, "PHASE21_AI_ASSISTANCE_PERIOD");
  assert.deepEqual(report.failedLastSevenDays.required, ["count", "windowStart", "newest"], "PHASE21_AI_FAILED_LAST_SEVEN_DAYS");
  assert.deepEqual(report.failedLastSevenDays.properties.newest, { type: "array", items: ref("AiRunRow"), maxItems: 5 }, "PHASE21_AI_NEWEST_FIVE");
  assert.equal(report.months.maxItems, 12, "PHASE21_AI_MONTH_BOUND");
  assert.deepEqual(report.months.items.required, ["monthStart", "partial", "runs", "failedOrInterrupted", "failureRate"], "PHASE21_AI_MONTH");
  assert.deepEqual(report.byOperationAndProvider.items.required, ["operation", "providerName", "runs", "completed", "failed", "interrupted", "failureRate"], "PHASE21_AI_GROUP");
  assert.deepEqual(report.outcomes.required, ["confirmed", "edited", "dismissedOrRejected", "lapsed", "stillProposed"], "PHASE21_AI_OUTCOMES");
  assert.deepEqual(report.editShare.required, ["share", "sampleSize", "truncated"], "PHASE21_AI_EDIT_SHARE");
  const row = schemas.AiRunRow.properties;
  assert.deepEqual(row.operation.enum, PHASE21_AI_RUN_OPERATIONS, "PHASE21_AI_ROW_OPERATIONS");
  assert.deepEqual(row.status.enum, ["running", "completed", "failed", "interrupted"], "PHASE21_AI_ROW_STATUSES");
  assert.deepEqual(row.recovery, { type: ["string", "null"], enum: ["completed-on-retry", null] }, "PHASE21_AI_ROW_RECOVERY");
  assert.deepEqual(row.target.required, ["kind", "documentId", "number", "title"], "PHASE21_AI_ROW_TARGET");
  assert.deepEqual(row.target.properties.kind.enum, ["request", "questionnaire", "assessment", "risk"], "PHASE21_AI_ROW_TARGET_KINDS");
  const records = schemas.AiRunRecords.properties;
  assert.deepEqual(records.kind, { type: "string", enum: ["ai-runs"] }, "PHASE21_AI_RECORDS_KIND");
  assert.deepEqual(records.figure.required, ["outcome", "window", "count", "truncated"], "PHASE21_AI_RECORDS_FIGURE");
  assert.deepEqual(records.figure.properties.outcome.enum, PHASE21_AI_RUN_OUTCOMES, "PHASE21_AI_RECORDS_FIGURE_OUTCOMES");
  assert.deepEqual(records.rows, { type: "array", items: ref("AiRunRow"), maxItems: 50 }, "PHASE21_AI_RECORDS_PAGE_BOUND");
  // G-3 (T-21-32): no schema the report or its records reach names a run's content.
  for (const root of ["AiAssistanceReport", "AiRunRecords", "AiRunRow"]) {
    for (const name of reachableSchemas(schemas, root)) {
      const text = JSON.stringify(schemas[name].properties ?? {});
      assert.doesNotMatch(text, /"(instruction|contextSummary|proposal|proposals|decisions|requestorText)":/, `PHASE21_AI_RUN_CONTENT_IN_${root}_${name}`);
    }
  }

  // The read's parameters keep their names; ai-assistance takes the period alone (F-B16).
  const read = operation(specification, "/v1/reports/{reportKey}", "get");
  assert.deepEqual(read.parameters.map((entry: JsonObject) => entry.name), ["reportKey", "period", "assessmentType", "division", "businessUnit"], "PHASE21_AI_PARAMETER_NAMES");
  assert.ok(String(parameter(read, "period")?.description).includes("ai-assistance"), "PHASE21_AI_PERIOD_NAMES_THE_KEY");
  for (const name of ["assessmentType", "division", "businessUnit"]) {
    assert.ok(String(parameter(read, name)?.description).includes("ai-assistance refuses it"), `PHASE21_AI_REFUSES_THE_SCOPE_${name}`);
  }
  const body = operation(specification, "/v1/reports/{reportKey}/export", "post").requestBody.content["application/json"].schema.properties;
  assert.ok(String(body.table.description).includes("ai-assistance: failed-runs, runs-per-month, runs-by-operation-and-provider, proposal-outcomes"), "PHASE21_AI_EXPORT_TABLES");
  assert.ok(String(body.query.description).includes("ai-assistance takes period alone"), "PHASE21_AI_EXPORT_QUERY");

  // The records read takes outcome, operation, provider and window for ai-assistance (D-22).
  const list = operation(specification, PHASE21_RECORDS_PATH, "get");
  assert.deepEqual(parameter(list, "outcome")?.schema, { type: "string", enum: PHASE21_AI_RUN_OUTCOMES }, "PHASE21_AI_OUTCOME_PARAMETER");
  assert.deepEqual(parameter(list, "operation")?.schema, { type: "string", enum: PHASE21_AI_RUN_OPERATIONS }, "PHASE21_AI_OPERATION_PARAMETER");
  assert.deepEqual(parameter(list, "provider")?.schema, { type: "string", minLength: 1, maxLength: 200 }, "PHASE21_AI_PROVIDER_PARAMETER");
  assert.deepEqual(parameter(list, "window")?.schema, { type: "string", pattern: "^(7d|period|[0-9]{4}-(0[1-9]|1[0-2]))$" }, "PHASE21_AI_WINDOW_PARAMETER");
  assert.ok(String(parameter(list, "reportKey")?.description).includes("cycle-times, risk-trend or ai-assistance"), "PHASE21_RECORDS_KEYS_NAME_AI_ASSISTANCE");
});

/*
 * 21-12 Task 1 (D-02, D-03 item 4, D-15, D-16, D-25; ruling 5): the register's heat map, as published. The 21 strip
 * removes its path and its four components whole, so no digest constrains them; they are pinned here, positively.
 */
const PHASE21_HEAT_MAP_PATH = "/v1/risk_heat_map";
const PHASE21_HEAT_MAP_FUNCTION = "function.risk_register.heat_map_api";

test("Phase 21 publishes the register's heat map and its human analyst-only Function (21-12; D-02, D-15, D-16; ruling 5)", () => {
  const specification = parseJsonFile(path.join(repositoryDir, "docs/references/specification.json"), "PHASE21_HEAT_MAP_SPEC");
  const schemas = specification.components.schemas as JsonObject;
  const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
  const read = operation(specification, PHASE21_HEAT_MAP_PATH, "get");
  assert.deepEqual(Object.keys(specification.paths[PHASE21_HEAT_MAP_PATH]), ["get"], "PHASE21_HEAT_MAP_METHODS");
  assert.equal(read.operationId, "risk-register/get-risk-heat-map", "PHASE21_HEAT_MAP_OPERATION_ID");
  assert.deepEqual(read.security, [{ idamboxKeycloakBearer: [] }], "PHASE21_HEAT_MAP_BEARER");
  assert.deepEqual(read.tags, ["risk-register"], "PHASE21_HEAT_MAP_TAGS");
  // The register's closed query, its filters and sort, never a page (ruling 5): the list's own parameters, page and
  // pageSize left out, value for value.
  const list = operation(specification, "/v1/risks", "get");
  assert.deepEqual(read.parameters, list.parameters.filter((entry: JsonObject) => entry.name !== "page" && entry.name !== "pageSize"), "PHASE21_HEAT_MAP_PARAMETERS_ARE_THE_REGISTER_QUERY");
  assert.deepEqual(read.responses["200"].content["application/json"].schema, ref("RiskHeatMapResponse"), "PHASE21_HEAT_MAP_200");
  assert.deepEqual(read.responses["400"], { $ref: "#/components/responses/RiskRegisterBadRequest" }, "PHASE21_HEAT_MAP_400");
  assert.deepEqual(read.responses["403"], { $ref: "#/components/responses/RiskRegisterForbidden" }, "PHASE21_HEAT_MAP_403");
  const closed: Record<string, [string[], string[]]> = {
    RiskHeatMapResponse: [["data"], ["data"]],
    RiskHeatMap: [["available", "total", "scale", "inherent", "residual"], ["available", "total", "scale"]],
    RiskMatrixCounts: [["cells", "offScale"], ["cells", "offScale"]],
    RiskMatrixCell: [["likelihood", "consequence", "band", "count"], ["likelihood", "consequence", "band", "count"]],
  };
  for (const [name, [keys, required]] of Object.entries(closed)) {
    assert.equal(schemas[name]?.type, "object", `PHASE21_HEAT_MAP_TYPE_${name}`);
    assert.equal(schemas[name].additionalProperties, false, `PHASE21_HEAT_MAP_OPEN_${name}`);
    assert.deepEqual(Object.keys(schemas[name].properties), keys, `PHASE21_HEAT_MAP_KEYS_${name}`);
    assert.deepEqual(schemas[name].required, required, `PHASE21_HEAT_MAP_REQUIRED_${name}`);
  }
  const map = schemas.RiskHeatMap.properties;
  assert.deepEqual(map.scale, ref("RiskScale"), "PHASE21_HEAT_MAP_SCALE");
  for (const side of ["inherent", "residual"]) assert.deepEqual(map[side], ref("RiskMatrixCounts"), `PHASE21_HEAT_MAP_SIDE_${side}`);
  assert.deepEqual(map.total, { type: "integer", minimum: 0, description: map.total.description }, "PHASE21_HEAT_MAP_TOTAL");
  const counts = schemas.RiskMatrixCounts.properties;
  assert.deepEqual([counts.cells.minItems, counts.cells.maxItems], [25, 25], "PHASE21_HEAT_MAP_25_CELLS");
  assert.deepEqual(counts.cells.items, ref("RiskMatrixCell"), "PHASE21_HEAT_MAP_CELL_ITEMS");
  assert.deepEqual(counts.offScale.required, ["likelihood", "consequence", "total"], "PHASE21_HEAT_MAP_OFF_SCALE");
  assert.equal(counts.offScale.additionalProperties, false, "PHASE21_HEAT_MAP_OFF_SCALE_OPEN");
  assert.deepEqual(schemas.RiskMatrixCell.properties.band, ref("AssessmentRating"), "PHASE21_HEAT_MAP_CELL_BAND");

  // The Function: API-only, human Security Analyst only, its one FunctionApi naming the read; in both catalogue copies.
  for (const file of [path.join(repositoryDir, "docs", "references", catalogueFilename), path.join(appDir, "src", "bootstrap", catalogueFilename)]) {
    const catalogue = parseJsonFile(file, "PHASE21_HEAT_MAP_CATALOGUE");
    assert.deepEqual(catalogue.functions.find((entry: JsonObject) => entry.id === PHASE21_HEAT_MAP_FUNCTION), {
      id: PHASE21_HEAT_MAP_FUNCTION,
      name: "Risk Heat Map API",
      description: "Human analyst-only likelihood and consequence counts over the register's filters. This API-only Function intentionally has no menuPath.",
      roleIds: ["role.security_analyst"],
      functionApiIds: [`${PHASE21_HEAT_MAP_FUNCTION}.api.01`],
      sourceEntities: ["CsrmRisk"],
    }, `PHASE21_HEAT_MAP_FUNCTION ${file}`);
    const api = catalogue.functionApis.find((entry: JsonObject) => entry.id === `${PHASE21_HEAT_MAP_FUNCTION}.api.01`);
    assert.equal(api?.name, "Get Risk Heat Map", `PHASE21_HEAT_MAP_API_NAME ${file}`);
    assert.equal(api?.url, "GET:/api/v1/risk_heat_map", `PHASE21_HEAT_MAP_API_URL ${file}`);
    assert.equal(api?.functionId, PHASE21_HEAT_MAP_FUNCTION, `PHASE21_HEAT_MAP_API_FUNCTION ${file}`);
    assert.deepEqual(api?.sourceEntities, ["CsrmRisk"], `PHASE21_HEAT_MAP_API_SOURCES ${file}`);
    for (const role of catalogue.roles as JsonObject[]) {
      assert.equal(role.functionIds.includes(PHASE21_HEAT_MAP_FUNCTION), role.id === "role.security_analyst", `PHASE21_HEAT_MAP_GRANT_${role.id} ${file}`);
    }
    const note20 = catalogue.designNotes[PHASE21_CONTRACT_DELTA.designNoteIndex] as string;
    assert.ok(note20.includes(PHASE21_HEAT_MAP_FUNCTION) && note20.includes("GET /api/v1/risk_heat_map"), `PHASE21_NOTE_20_NAMES_THE_HEAT_MAP ${file}`);
  }
});

/*
 * 21-12 Task 2 (D-03 items 5 and 7, D-26; rulings 12 to 14): the position and exception filters on the list, the export
 * and the heat map, and the served scale on the register meta. The 21 strip restores the base's three nodes from their
 * images (asserted equal to the base by the plan's verify), so these are pinned here, positively.
 */
const PHASE21_POSITION_FILTERS = ["inherentLikelihood", "inherentConsequence", "residualLikelihood", "residualConsequence"];

test("Phase 21 publishes the register's position and exception filters on the list, the export and the heat map, and the served scale on its meta (21-12; ruling 12)", () => {
  const specification = parseJsonFile(path.join(repositoryDir, "docs/references/specification.json"), "PHASE21_REGISTER_FILTERS_SPEC");
  for (const [pathName, label] of [["/v1/risks", "LIST"], ["/v1/risks/export", "EXPORT"], [PHASE21_HEAT_MAP_PATH, "HEAT_MAP"]] as const) {
    const read = operation(specification, pathName, "get");
    const names = read.parameters.map((entry: JsonObject) => entry.name);
    // In the list's order, after Phase 20's decisionReview.
    assert.deepEqual(names.slice(names.indexOf("decisionReview") + 1, names.indexOf("decisionReview") + 6), [...PHASE21_POSITION_FILTERS, "exception"], `PHASE21_${label}_FILTER_ORDER`);
    for (const name of PHASE21_POSITION_FILTERS) {
      assert.deepEqual(parameter(read, name)?.schema, { type: "string", minLength: 1, maxLength: 64 }, `PHASE21_${label}_${name}_SCHEMA`);
      assert.ok(String(parameter(read, name)?.description).includes("not-on-scale"), `PHASE21_${label}_${name}_NOT_ON_SCALE`);
    }
    assert.deepEqual(parameter(read, "exception")?.schema, { type: "string", enum: ["yes"] }, `PHASE21_${label}_EXCEPTION`);
    // 21-12 Task 3 (ruling 17): the four review states, then the confirmed acceptances.
    assert.deepEqual(parameter(read, "decisionReview")?.schema, { type: "string", enum: ["due-soon", "overdue", "not-confirmed", "reviewer-missing", "confirmed"] }, `PHASE21_${label}_DECISION_REVIEW_CONFIRMED`);
    assert.ok(String(parameter(read, "decisionReview")?.description).includes("confirmed lists"), `PHASE21_${label}_DECISION_REVIEW_CONFIRMED_DESCRIBED`);
    assert.ok(String(parameter(read, "exception")?.description).includes("isExempted"), `PHASE21_${label}_EXCEPTION_IS_THE_EXEMPTION`);
  }
  const meta = specification.components.schemas.RiskRegisterMeta as JsonObject;
  assert.deepEqual(Object.keys(meta.properties), ["pagination", "selectedLabels", "scale"], "PHASE21_REGISTER_META_KEYS");
  assert.equal(meta.properties.scale.$ref, "#/components/schemas/RiskScale", "PHASE21_REGISTER_META_SCALE");
  assert.deepEqual(meta.required, ["pagination", "selectedLabels", "scale"], "PHASE21_REGISTER_META_REQUIRED");
  // The strip restores each of the three nodes to the base's image (form 7 (21)).
  const stripped = withoutPhase21Specification(specification);
  const images = phase21BeforeImages().specification;
  for (const [pointer] of PHASE21_REGISTER_IMAGES) {
    const image = images.filter((entry) => entry.pointer === pointer);
    assert.equal(image.length, 1, `PHASE21_REGISTER_IMAGE_${pointer}`);
    const node = pointerTokens(pointer).reduce<unknown>((value, token) => (value as JsonObject | undefined)?.[token], stripped);
    assert.deepEqual(node, image[0].before, `PHASE21_REGISTER_IMAGE_NOT_RESTORED_${pointer}`);
  }
});

/*
 * 21-09 Task 4 (21-PLAN-CHECK ruling 17; docs/contract-gaps/phase-20-followup-amendment.md items 5 and 9): the follow-up
 * amendment's two contract-wording items. Each modified node and entry is restored from its base image by the 21 strip,
 * so BX-13 holds through it and phase20-contract-after.json is not regenerated; the wording is pinned here, positively.
 */
const PHASE21_SUGGESTIONS_FUNCTION = "function.risk_assessment_requests.field_suggestions_api";
const PHASE21_AMENDMENT_ACT_DESCRIPTIONS = [
  "/paths/~1v1~1risks~1{riskId}~1close/post/description",
  "/paths/~1v1~1risks~1{riskId}~1reopen/post/description",
  "/paths/~1v1~1risks~1{riskId}~1residual_reviews/post/description",
  "/paths/~1v1~1risks~1{riskId}~1control_implementations~1{controlImplementationId}~1delivery/put/description",
] as const;

test("Phase 21 publishes the follow-up amendment's items 5 and 9: whose requests the suggestions read, and the withdrawn risk's 409 (21-09; ruling 17)", () => {
  // Item 5 (BA-12): the suggestions read serves values on the requests the caller raised, every value to a human analyst.
  // 22-29 (D-19; ruling 5) narrows the read to human Security Analysts, so Phase 21's words are read at their own layer,
  // through the Phase 22 strip, innermost; 22-29's test pins the narrowed grant and words.
  for (const file of [path.join(repositoryDir, "docs", "references", catalogueFilename), path.join(appDir, "src", "bootstrap", catalogueFilename)]) {
    const catalogue = withoutPhase22Catalogue(parseJsonFile(file, "PHASE21_AMENDMENT_CATALOGUE"));
    const granted = catalogue.functions.find((entry: JsonObject) => entry.id === PHASE21_SUGGESTIONS_FUNCTION);
    const api = catalogue.functionApis.find((entry: JsonObject) => entry.id === `${PHASE21_SUGGESTIONS_FUNCTION}.api.01`);
    assert.equal(granted?.description, "Suggests division and business-unit values already in use as a request is written: every value for a human Security Analyst, and otherwise only values on the requests the caller raised. This API-only Function intentionally has no menuPath.", `PHASE21_ITEM_5_FUNCTION ${file}`);
    assert.equal(api?.description, "Lists at most eight division or business-unit values in use that contain the typed text: every value for a human Security Analyst, and otherwise only values on the requests the caller raised.", `PHASE21_ITEM_5_FUNCTION_API ${file}`);
    for (const description of [granted?.description, api?.description]) assert.equal(String(description).includes("may read"), false, `PHASE21_ITEM_5_MAY_READ ${file}`);
    // The 21 strip restores each entry as it stood at the base, so BX-13 reads Phase 20's after-images unchanged.
    const stripped = withoutPhase21Catalogue(catalogue);
    const images = phase21BeforeImages().catalogue;
    assert.deepEqual(stripped.functions.find((entry: JsonObject) => entry.id === PHASE21_SUGGESTIONS_FUNCTION),
      images.find((entry) => "functionId" in entry && entry.functionId === PHASE21_SUGGESTIONS_FUNCTION)?.before, `PHASE21_ITEM_5_FUNCTION_NOT_RESTORED ${file}`);
    assert.deepEqual(stripped.functionApis.find((entry: JsonObject) => entry.id === `${PHASE21_SUGGESTIONS_FUNCTION}.api.01`),
      images.find((entry) => "functionApiId" in entry && entry.functionApiId === `${PHASE21_SUGGESTIONS_FUNCTION}.api.01`)?.before, `PHASE21_ITEM_5_FUNCTION_API_NOT_RESTORED ${file}`);
    // Nothing else of the Function moved: its name, grants, FunctionApi and source entities are as they were.
    assert.deepEqual({ ...granted, description: null }, { ...stripped.functions.find((entry: JsonObject) => entry.id === PHASE21_SUGGESTIONS_FUNCTION), description: null }, `PHASE21_ITEM_5_ONLY_THE_DESCRIPTION ${file}`);
  }
  // Item 9 (BT-05): the four analyst acts whose state refusal returns RISK_WITHDRAWN say so.
  const specification = parseJsonFile(path.join(repositoryDir, "docs/references/specification.json"), "PHASE21_AMENDMENT_SPEC");
  for (const pointer of PHASE21_AMENDMENT_ACT_DESCRIPTIONS) {
    const description = String(pointerTokens(pointer).reduce<unknown>((node, token) => (node as JsonObject | undefined)?.[token], specification));
    assert.ok(description.includes("before release it is 409 RISK_NOT_RELEASED, a risk withdrawn before its assessment's release 409 RISK_WITHDRAWN, and a stale base 409 TREATMENT_CHANGED."), `PHASE21_ITEM_9 ${pointer}`);
    assert.equal(description.includes("before release it is 409 RISK_NOT_RELEASED, and a stale base"), false, `PHASE21_ITEM_9_OLD_CLAUSE ${pointer}`);
  }
});

/* Phase 21 (D-03 item 7; ruling 13): the three closed reasons, each with its status, which close the reason list. */
const PHASE21_REASON_STATUSES = [["REQUEST_HAS_STAGE_HISTORY", 409], ["REPORT_RECORDS_QUERY_INVALID", 400], ["LIST_FILTER_INVALID", 400]] as const;

test("Phase 21's delta removal strips exactly its own keys and leaves every other key in place (form 7)", () => {
  const specification = parseJsonFile(path.join(repositoryDir, "docs/references/specification.json"), "PHASE21_DELTA_SPEC");
  const catalogue = parseJsonFile(path.join(repositoryDir, "docs", "references", catalogueFilename), "PHASE21_DELTA_CATALOGUE");
  // 21-03 modifies only the two reason schemas, which phase17-contract-before.json restores whole, so no before-image is
  // 21-03's (form 7's rule); each later plan enters its own, copied by script from PHASE_21_BASE.
  const images = phase21BeforeImages();
  assert.deepEqual(images.specification.map((entry) => [entry.pointer, entry.after]), [
    // 21-05 Task 3 (ruling 9): send back's description, which no earlier delta's image restores (17.2's strip removes its
    // whole path, which restores no base value).
    [PHASE21_SEND_BACK_DESCRIPTION, "summary"],
    // 21-07 Task 1 (form 7 (21); ruling 4): the queue's and its export's parameters (Phase 20's images restore the
    // pre-Phase 20 lists; BX-13 pins the served nodes, so the 21 strip restores the base's) and the queue item.
    ...PHASE21_QUEUE_IMAGES,
    // 21-08 Task 1 (D-03; ruling 15): the report key's nodes.
    ...PHASE21_REPORT_IMAGES,
    // 21-09 Task 4 (ruling 17): the four analyst acts' descriptions, which name 409 RISK_WITHDRAWN (item 9).
    ...PHASE21_AMENDMENT_ACT_DESCRIPTIONS.map((pointer) => [pointer, "summary"] as const),
    // 21-12 Task 2 (ruling 12): the register list's and export's parameters and the register meta.
    ...PHASE21_REGISTER_IMAGES,
    // 21-15 (form 7 (21)): the dashboard summary's nodes.
    ...PHASE21_DASHBOARD_IMAGES,
    // 21-16 (form 7 (21)): the existing reports' nodes.
    ...PHASE21_REPORT_ADDITION_IMAGES,
  ], "PHASE21_BEFORE_IMAGES_NOT_THIS_PLANS");
  // 21-09 Task 4 (ruling 17): the suggestions Function and its FunctionApi, whose descriptions item 5 corrects.
  assert.deepEqual(images.catalogue.map((entry) => ("functionApiId" in entry ? entry.functionApiId : "functionId" in entry ? entry.functionId : `designNote ${entry.designNoteIndex}`)),
    [PHASE21_SUGGESTIONS_FUNCTION, `${PHASE21_SUGGESTIONS_FUNCTION}.api.01`], "PHASE21_CATALOGUE_BEFORE_IMAGES_NOT_THIS_PLANS");
  const restored = withoutPhase21Specification(specification);
  for (const entry of images.specification) {
    let node: unknown = restored;
    for (const token of pointerTokens(entry.pointer)) node = (node as JsonObject)[token];
    assert.deepEqual(node, entry.before, `PHASE21_STRIP_DOES_NOT_RESTORE_${entry.pointer}`);
  }
  const frozen = JSON.stringify(specification);
  const stripped = withoutPhase21Specification(specification);
  assert.equal(JSON.stringify(specification), frozen, "PHASE21_REMOVAL_MUTATED_THE_SPECIFICATION");
  const schemas = stripped.components.schemas as JsonObject;
  for (const key of PHASE21_CONTRACT_DELTA.schemas) assert.equal(key in schemas, false, `PHASE21_SCHEMA_NOT_REMOVED_${key}`);
  // Every other key survives in its order, so a key the delta does not list still changes the digest.
  const kept = Object.keys(specification.components.schemas).filter((key) => !PHASE21_CONTRACT_DELTA.schemas.includes(key));
  assert.deepEqual(Object.keys(schemas), kept, "PHASE21_REMOVAL_MOVED_A_KEY");
  for (const key of PHASE21_CONTRACT_DELTA.paths) assert.equal(key in stripped.paths, false, `PHASE21_PATH_NOT_REMOVED_${key}`);
  assert.deepEqual(Object.keys(stripped.paths), Object.keys(specification.paths).filter((key) => !PHASE21_CONTRACT_DELTA.paths.includes(key)), "PHASE21_REMOVAL_MOVED_A_PATH");
  const unlisted = { ...specification, components: { ...specification.components, schemas: { ...specification.components.schemas, UnlistedPhase21Schema: { type: "string" } } } };
  assert.ok("UnlistedPhase21Schema" in withoutPhase21Specification(unlisted).components.schemas, "PHASE21_REMOVAL_DROPPED_AN_UNLISTED_KEY");
  // The modified keys an earlier delta owns stay for that delta: the 21 strip leaves them as they are.
  for (const name of ["AssessmentWorkflowErrorResponse", "QuestionnaireWorkflowErrorResponse"]) {
    assert.deepEqual(schemas[name], specification.components.schemas[name], `PHASE21_REMOVAL_CHANGED_${name}`);
    // That edit changes no digest (each schema is restored whole by Phase 17's strip), so it is pinned here, positively
    // (ruling 13): the three reasons close the enum and the description names each with its status; no insight reason.
    // 22-03 Task 2 (form 7 (22)): Phase 22's reasons now close the enum, so this pin reads the schema through the 22 strip.
    const reason = (withoutPhase22Specification(specification).components.schemas[name] as JsonObject).properties.error.properties.details.properties.reason as JsonObject;
    assert.deepEqual((reason.enum as string[]).slice(-PHASE21_REASON_STATUSES.length), PHASE21_REASON_STATUSES.map(([code]) => code), `PHASE21_REASONS_NOT_THE_TAIL_${name}`);
    for (const [code, status] of PHASE21_REASON_STATUSES) assert.ok(String(reason.description).includes(`${status} ${code} (`), `PHASE21_REASON_NOT_DESCRIBED_${name}_${code}`);
    assert.equal((reason.enum as string[]).includes("INSIGHT_SCOPE_MISSING"), false, `PHASE21_INSIGHT_REASON_PUBLISHED_${name}`);
  }
  // 21-PLAN-CHECK ruling 21 (21-05 Task 3; ruling 9): send back's published description states the request-then-assessment
  // lock order and its 409 ASSESSMENT_CHANGED. No digest constrains the edit (the 21 strip restores the base text above
  // and 17.2's strip removes the whole path), so it is pinned here, positively (Phase 20's ruling 5 precedent).
  const sendBack = specification.paths["/v1/risk_assessments/{assessmentId}/acceptance_rounds/{roundNumber}/return"].post as JsonObject;
  for (const phrase of ["under the request's lock then the assessment's serialisation and row lock it closes",
    "an assessment whose request changed since it was read 409 ASSESSMENT_CHANGED, and a sender"]) {
    assert.ok(String(sendBack.description).includes(phrase), `PHASE21_SEND_BACK_LOCK_ORDER ${phrase}`);
  }
  assert.equal(String(sendBack.description).includes("under the assessment's serialisation and row lock it closes"), false, "PHASE21_SEND_BACK_LOCK_ORDER old lock clause");
  assert.equal(sendBack.responses["409"].content["application/json"].schema.$ref, "#/components/schemas/AssessmentWorkflowErrorResponse", "PHASE21_SEND_BACK_LOCK_ORDER 409 schema");
  // Ruling 4: the core request delete's 409 names no new text; REQUEST_HAS_STAGE_HISTORY is documented by its reason value.
  // 22-03 Task 2 (ruling 14, item 10) names it in the description, so this Phase 21 pin reads through the 22 strip.
  assert.equal(JSON.stringify(withoutPhase22Specification(specification).paths["/csrm-assessment-requests/{id}"].delete).includes("REQUEST_HAS_STAGE_HISTORY"), false, "PHASE21_CORE_DELETE_DESCRIPTION_CHANGED");
  // No Phase 21 Function exists before 21-09, so no note 20 yet: Phase 20's note 19 stays the last.
  if (PHASE21_CONTRACT_DELTA.functionIds.length === 0) {
    assert.equal(catalogue.designNotes.some((note: string) => note.startsWith(PHASE21_CONTRACT_DELTA.designNotePrefix)), false, "PHASE21_NOTE_BEFORE_ITS_FUNCTION");
  } else {
    // From 21-09: design note 20 is the one Phase 21 note, the last before Phase 22's note 21 (22-04; through the 22
    // strip), and names every Phase 21 Function.
    const note20 = catalogue.designNotes[PHASE21_CONTRACT_DELTA.designNoteIndex] as string;
    assert.ok(typeof note20 === "string" && note20.startsWith(PHASE21_CONTRACT_DELTA.designNotePrefix), "PHASE21_NOTE_20_PREFIX");
    assert.equal(withoutPhase22Catalogue(catalogue).designNotes.length, PHASE21_CONTRACT_DELTA.designNoteIndex + 1, "PHASE21_NOTE_20_IS_LAST");
    assert.equal(catalogue.designNotes.filter((note: string) => note.startsWith(PHASE21_CONTRACT_DELTA.designNotePrefix)).length, 1, "PHASE21_ONE_NOTE");
    for (const id of PHASE21_CONTRACT_DELTA.functionIds) assert.ok(note20.includes(id), `PHASE21_NOTE_20_MISSING_${id}`);
  }
  // The catalogue removal strips exactly the delta's Functions, FunctionApis, grants and design note 20.
  const strippedCatalogue = withoutPhase21Catalogue(catalogue);
  const expectedNotes = catalogue.designNotes.filter((note: string) => !note.startsWith(PHASE21_CONTRACT_DELTA.designNotePrefix));
  for (const entry of images.catalogue) if ("designNoteIndex" in entry) expectedNotes[entry.designNoteIndex] = entry.before;
  assert.deepEqual(strippedCatalogue.designNotes, expectedNotes, "PHASE21_CATALOGUE_REMOVAL_NOTES");
  assert.deepEqual(strippedCatalogue.functions.map((entry: JsonObject) => entry.id),
    catalogue.functions.map((entry: JsonObject) => entry.id).filter((id: string) => !PHASE21_CONTRACT_DELTA.functionIds.includes(id)), "PHASE21_CATALOGUE_REMOVAL_FUNCTIONS");
  const expectedApis = catalogue.functionApis.map((entry: JsonObject) => entry.id).filter((id: string) => !PHASE21_CONTRACT_DELTA.functionApiIds.includes(id));
  for (const entry of images.catalogue) {
    if ("functionApiId" in entry && typeof entry.index === "number" && !expectedApis.includes(entry.functionApiId)) expectedApis.splice(entry.index, 0, entry.functionApiId);
  }
  assert.deepEqual(strippedCatalogue.functionApis.map((entry: JsonObject) => entry.id), expectedApis, "PHASE21_CATALOGUE_REMOVAL_FUNCTION_APIS");
  for (const role of strippedCatalogue.roles as JsonObject[]) {
    for (const ids of Object.values(PHASE21_CONTRACT_DELTA.roleGrants)) for (const id of ids) assert.equal(role.functionIds.includes(id), false, `PHASE21_GRANT_NOT_REMOVED_${role.id}_${id}`);
  }
  assert.deepEqual({ ...strippedCatalogue, designNotes: [], functions: [], functionApis: [], roles: [] },
    { ...catalogue, designNotes: [], functions: [], functionApis: [], roles: [] }, "PHASE21_CATALOGUE_REMOVAL_CHANGED_THE_CATALOGUE");
  // With nothing of Phase 21's in the catalogue yet, the strip is the identity on it.
  if (PHASE21_CONTRACT_DELTA.functionIds.length === 0 && images.catalogue.length === 0) {
    assert.deepEqual(strippedCatalogue, catalogue, "PHASE21_EMPTY_STRIP_CHANGED_THE_CATALOGUE");
  }
});

/* Phase 22 (D-03 item 9): the ten closed reasons, each with its status, which close the reason list after Phase 21's. */
const PHASE22_REASON_STATUSES = [["CONFIGURATION_CHANGED", 409], ["CONFIGURATION_INVALID", 400], ["DIVISION_NOT_ON_LIST", 400],
  ["BUSINESS_UNIT_NOT_ON_LIST", 400], ["LIST_LABEL_IN_USE", 409], ["LIST_LABEL_TAKEN", 409], ["RISK_TYPE_RETIRED", 409],
  ["VIEW_OWNER_NOT_ELIGIBLE", 409], ["SHARED_VIEW_CHANGED", 409], ["MANUAL_START_NOT_AVAILABLE", 409]] as const;

/* 22-03 Task 2 (form 7 (22); ruling 14): the follow-up amendment's three descriptions, items 10, 11 and 12. */
const PHASE22_CORE_DELETE_409 = "/paths/~1csrm-assessment-requests~1{id}/delete/responses/409/description";
const PHASE22_RECORDS_READ_DESCRIPTION = "/paths/~1v1~1reports~1{reportKey}~1records/get/description";
const PHASE22_REPORT_READ_DESCRIPTION = "/paths/~1v1~1reports~1{reportKey}/get/description";

/* 22-03 Task 2 (form 7 (22)): the five nodes 22-03 modifies, each with the key before it at PHASE_22_BASE. */
const PHASE22_CONTRACT_IMAGES = [
  ["/components/schemas/AssessmentWorkflowErrorResponse", "AiProposalDecisionResponse"],
  ["/components/schemas/QuestionnaireWorkflowErrorResponse", "AssessmentRatingSummaryResponse"],
  [PHASE22_CORE_DELETE_409, null],
  [PHASE22_RECORDS_READ_DESCRIPTION, "summary"],
  [PHASE22_REPORT_READ_DESCRIPTION, "summary"],
  // 22-04 Task 3 (D-02, D-06): each kind's template, error report, export and Used in read, reworded and imaged whole.
  ...([["risk_types", "riskTypeId"], ["controls", "controlId"], ["information_systems", "informationSystemId"], ["information_assets", "informationAssetId"]] as const)
    .flatMap(([kind, id]) => [
      [`/paths/~1v1~1${kind}~1import~1template/get`, null],
      [`/paths/~1v1~1${kind}~1import~1error_report/post`, null],
      [`/paths/~1v1~1${kind}~1export/get`, null],
      [`/paths/~1v1~1${kind}~1{${id}}~1usage/get`, null],
    ] as const),
  // 22-06 Task 4 (D-17; ruling 13, follow-up item 3): the files list meta gains retentionYears and the reopening base's
  // completedAt admits null, both imaged whole.
  ["/components/schemas/RequestAttachmentListMeta", "RequestAttachmentAddFacts"],
  ["/components/schemas/TreatmentReopeningRequest", "TreatmentCompletionRequest"],
  // 22-07 Task 3 (D-11, D-14; 22-UI-SPEC §6.7): the round summary, the authority, both readiness requirement variants and
  // the outstanding item, each imaged whole.
  ["/components/schemas/AcceptanceRoundSummary", "AcceptanceProgress"],
  ["/components/schemas/RiskAuthority", "RiskDecisionRefusalErrorResponse"],
  ["/components/schemas/ReleaseReadinessRiskRequirement", "ReleaseReadinessAssessmentRequirement"],
  ["/components/schemas/ReleaseReadinessAssessmentRequirement", "ReleaseReadinessRequirement"],
  ["/components/schemas/AcceptanceReadinessOutstandingItem", "AcceptanceReadinessErrorResponse"],
  // 22-26 Task 1 (ruling 11; follow-up item 4): both decision reviews serve reviewerPart and reviewerName, imaged whole.
  ["/components/schemas/OwnerRiskDetail", "MyRisksSummaryResponse"],
  ["/components/schemas/RiskDetail", "RiskDetailControlImplementation"],
  // 22-26 Task 2 (ruling 11; 17.1 WD-11): the analyst detail serves executiveApproverRatings, imaged whole.
  ["/components/schemas/AnalystAssessmentDetail", "AnalystRiskDetail"],
  // 22-08 Task 1 (D-21, D-18): the asset record and its two inputs gain the owner, the Risk Type record isActive, each
  // imaged whole.
  ["/components/schemas/InformationAssetsAdministrationRecord", "InformationSystemsAdministrationResponse"],
  ["/components/schemas/InformationAssetsAdministrationCreateInput", "InformationAssetsAdministrationRecord"],
  ["/components/schemas/InformationAssetsAdministrationUpdateInput", "InformationAssetsAdministrationCreateInput"],
  ["/components/schemas/RiskTypesAdministrationRecord", "AdministrationImportResultResponse"],
  // 22-09 Task 2 (D-18): the Risk Type list's status filter and its status counts, each imaged whole.
  ["/paths/~1v1~1risk_types/get/parameters", "tags"],
  ["/components/schemas/RiskTypesAdministrationListResponse", "RiskTypesAdministrationUpdateInput"],
  // 22-12 Task 4 (ruling 15; worker ruling P22-W1): each export's responses gain the 429 and the 64 MiB bound. The four
  // reference-list exports sit inside 22-04's whole-operation images; the other twelve are imaged here, responses whole.
  ...([
    ["my_questionnaires~1export", "get", "parameters"],
    ["questionnaires~1export", "get", "parameters"],
    ["assessment_requests~1export", "get", "parameters"],
    ["my_requests~1export", "get", "parameters"],
    ["risk_assessments~1export", "get", "parameters"],
    ["risk_assessments~1{assessmentId}~1export", "get", "parameters"],
    ["risks~1export", "get", "parameters"],
    ["my_risk_assessments~1export", "get", "parameters"],
    ["alerts~1export", "get", "parameters"],
    ["risk_assessments~1{assessmentId}~1risks~1export", "post", "requestBody"],
    ["my_risks~1export", "get", "parameters"],
    ["reports~1{reportKey}~1export", "post", "requestBody"],
  ] as const).map(([path, method, after]) => [`/paths/~1v1~1${path}/${method}/responses`, after] as const),
  // 22-14 Task 4 (ruling 17): generate assessment's and retry's 409s, inline with their reasons; the base value of each is
  // the shared AssessmentConflict.
  ["/paths/~1v1~1questionnaires~1{questionnaireId}~1generate_assessment/post/responses/409", "404"],
  ["/paths/~1v1~1assessment_draft_jobs~1{jobId}~1retry/post/responses/409", "404"],
  // 22-15 Task 1 (D-03 item 8; C-W6): the policy status gains manualStart, imaged whole.
  ["/components/schemas/AiPolicyStatus", "RequestGenerationJobs"],
  // 22-15 Task 2 (D-23; C-W6): the generation facts gain manualStart, imaged whole.
  ["/components/schemas/AiGenerationFacts", "AiRunContextNote"],
  // 22-15 Task 3 (P22-E1 item 6, option (a)): the two enums gain questionnaire-started.
  ["/components/schemas/ActivityKind/enum", "description"],
  ["/components/schemas/MyRequestItem/properties/stage/properties/key/enum", "type"],
  // 22-29 Task 2 (D-19): the suggestions read's description names its narrowing to human Security Analysts.
  ["/paths/~1v1~1request_field_suggestions/get/description", "summary"],
  // 22-23 Task 4 (P22-E1 item 8; LW-06): each ageing table serves notRecorded, imaged whole. 22-25: anchored after
  // AgeingRow, its key at the base, as the static gate's before-images group requires.
  ["/components/schemas/AgeingTable", "AgeingRow"],
] as const;

/*
 * 22-29 Task 2 (D-19; moved from 22-10; P22-E1 items 4 and 5): the division and business-unit suggestions read is the
 * human Security Analyst's alone. role.requestor no longer holds its Function, and the Function, FunctionApi and operation
 * say so, pinned raw in both catalogue copies; only the grant and the words moved from each base image, which the 22
 * strip restores, so BX-13 and both digests hold. The record rule is unchanged, and the operation stays out of the
 * human-only literal (ruling 6).
 */
const PHASE22_SUGGESTIONS_FUNCTION = "function.risk_assessment_requests.field_suggestions_api";
const PHASE22_SUGGESTIONS_DESCRIPTION = "/paths/~1v1~1request_field_suggestions/get/description";
const PHASE22_SUGGESTIONS_WORDING = {
  function: "Suggests division and business-unit values already in use, for the register's and reports' filters: a human Security Analyst reads the values on every request but another person's draft. This API-only Function intentionally has no menuPath.",
  functionApi: "Lists at most eight division or business-unit values in use that contain the typed text, for a human Security Analyst: the values on every request but another person's draft.",
  operation: "Phase 20 (D-22), narrowed in Phase 22 (D-19): human Security Analysts only; every other caller, the service identity and the Admin among them, is 403. At most eight distinct trimmed values containing q, case-insensitively, alphabetical, from every request but another person's draft.",
} as const;

test("22-29: the suggestions read is granted to human Security Analysts alone, and its Function, FunctionApi and operation say so (D-19)", () => {
  const images = phase22BeforeImages();
  const functionImage = images.catalogue.find((entry) => "functionId" in entry && entry.functionId === PHASE22_SUGGESTIONS_FUNCTION)?.before as JsonObject | undefined;
  const apiImage = images.catalogue.find((entry) => "functionApiId" in entry && entry.functionApiId === `${PHASE22_SUGGESTIONS_FUNCTION}.api.01`)?.before as JsonObject | undefined;
  const requestorImage = images.catalogue.find((entry) => "roleId" in entry && entry.roleId === "role.requestor")?.before as JsonObject | undefined;
  assert.ok(functionImage && apiImage && requestorImage, "PHASE22_SUGGESTIONS_IMAGES_MISSING");
  assert.ok((requestorImage.functionIds as string[]).includes(PHASE22_SUGGESTIONS_FUNCTION), "PHASE22_SUGGESTIONS_BASE_REQUESTOR_GRANT");
  for (const file of [path.join(repositoryDir, "docs", "references", catalogueFilename), path.join(appDir, "src", "bootstrap", catalogueFilename)]) {
    const catalogue = parseJsonFile(file, "PHASE22_SUGGESTIONS_CATALOGUE");
    const granted = catalogue.functions.find((entry: JsonObject) => entry.id === PHASE22_SUGGESTIONS_FUNCTION);
    const api = catalogue.functionApis.find((entry: JsonObject) => entry.id === `${PHASE22_SUGGESTIONS_FUNCTION}.api.01`);
    const requestor = catalogue.roles.find((role: JsonObject) => role.id === "role.requestor");
    assert.deepEqual(granted?.roleIds, ["role.security_analyst"], `PHASE22_SUGGESTIONS_GRANT ${file}`);
    for (const role of catalogue.roles as JsonObject[]) {
      assert.equal(role.functionIds.includes(PHASE22_SUGGESTIONS_FUNCTION), role.id === "role.security_analyst", `PHASE22_SUGGESTIONS_ROLE_SIDE_${role.id} ${file}`);
    }
    assert.equal(granted?.description, PHASE22_SUGGESTIONS_WORDING.function, `PHASE22_SUGGESTIONS_FUNCTION_WORDS ${file}`);
    assert.equal(api?.description, PHASE22_SUGGESTIONS_WORDING.functionApi, `PHASE22_SUGGESTIONS_FUNCTION_API_WORDS ${file}`);
    for (const description of [granted?.description, api?.description]) {
      assert.equal(String(description).includes("the requests the caller raised"), false, `PHASE22_SUGGESTIONS_OLD_CLAUSE ${file}`);
    }
    // Only the grant and the words moved: the name, FunctionApi ids, URL and source entities are the base's.
    assert.deepEqual({ ...granted, roleIds: null, description: null }, { ...functionImage, roleIds: null, description: null }, `PHASE22_SUGGESTIONS_FUNCTION_ONLY_GRANT_AND_WORDS ${file}`);
    assert.deepEqual({ ...api, description: null }, { ...apiImage, description: null }, `PHASE22_SUGGESTIONS_FUNCTION_API_ONLY_WORDS ${file}`);
    assert.deepEqual(requestor, { ...requestorImage, functionIds: (requestorImage.functionIds as string[]).filter((id) => id !== PHASE22_SUGGESTIONS_FUNCTION) }, `PHASE22_SUGGESTIONS_REQUESTOR_ONLY_LOSES_IT ${file}`);
    // The 22 strip restores each image, so the earlier layers read the base.
    const stripped = withoutPhase22Catalogue(catalogue);
    assert.deepEqual(stripped.functions.find((entry: JsonObject) => entry.id === PHASE22_SUGGESTIONS_FUNCTION), functionImage, `PHASE22_SUGGESTIONS_FUNCTION_NOT_RESTORED ${file}`);
    assert.deepEqual(stripped.functionApis.find((entry: JsonObject) => entry.id === `${PHASE22_SUGGESTIONS_FUNCTION}.api.01`), apiImage, `PHASE22_SUGGESTIONS_FUNCTION_API_NOT_RESTORED ${file}`);
    assert.deepEqual(stripped.roles.find((role: JsonObject) => role.id === "role.requestor"), requestorImage, `PHASE22_SUGGESTIONS_REQUESTOR_NOT_RESTORED ${file}`);
  }
  const specification = parseJsonFile(path.join(repositoryDir, "docs/references/specification.json"), "PHASE22_SUGGESTIONS_SPEC");
  const read = (source: JsonObject) => pointerTokens(PHASE22_SUGGESTIONS_DESCRIPTION).reduce<unknown>((node, token) => (node as JsonObject | undefined)?.[token], source);
  assert.equal(read(specification), PHASE22_SUGGESTIONS_WORDING.operation, "PHASE22_SUGGESTIONS_OPERATION_WORDS");
  const image = images.specification.find((entry) => entry.pointer === PHASE22_SUGGESTIONS_DESCRIPTION);
  assert.ok(image, "PHASE22_SUGGESTIONS_OPERATION_IMAGE_MISSING");
  assert.equal(read(withoutPhase22Specification(specification)), image.before, "PHASE22_SUGGESTIONS_OPERATION_NOT_RESTORED");
});

/* The request controller's delete refusals, in the order it checks them (the first that applies is returned). */
const PHASE22_CORE_DELETE_REASONS = ["REQUEST_HAS_ASSESSMENT", "REQUEST_HAS_NOTES", "REQUEST_HAS_ATTACHMENTS", "REQUEST_HAS_STAGE_HISTORY"] as const;

/*
 * 22-15 Task 3 (P22-E1 item 6, option (a); INT-06): the two enums serve questionnaire-started right after
 * questionnaire-generated, read raw from the specification (no strip), equal to what the server serves, and generated.
 */
test("22-15 Task 3: ActivityKind and My requests' stage key serve questionnaire-started after questionnaire-generated (P22-E1 item 6)", () => {
  const raw = readFileSync(path.join(repositoryDir, "docs", "references", "specification.json"), "utf8");
  const schemas = JSON.parse(raw).components.schemas;
  const activityKinds = schemas.ActivityKind.enum as string[];
  const stageKeys = schemas.MyRequestItem.properties.stage.properties.key.enum as string[];
  for (const [label, values] of [["ACTIVITY_KIND", activityKinds], ["MY_REQUEST_STAGE_KEY", stageKeys]] as const) {
    assert.ok(values.includes("questionnaire-generated"), `${label}_LOST_GENERATED`);
    assert.equal(values.indexOf("questionnaire-started"), values.indexOf("questionnaire-generated") + 1, `${label}_STARTED_NOT_AFTER_GENERATED`);
  }
  assert.deepEqual(activityKinds, [...ACTIVITY_KINDS], "ACTIVITY_KIND_DIVERGES_FROM_THE_SERVER");
  assert.deepEqual(stageKeys, [...REQUEST_LIFECYCLE_KEYS], "MY_REQUEST_STAGE_KEY_DIVERGES_FROM_THE_SERVER");
  const generatedSchema = readFileSync(path.join(repositoryDir, "apps", "csrm", "src", "lib", "api", "generated", "schema.d.ts"), "utf8");
  assert.ok(generatedSchema.includes(`"questionnaire-generated" | "questionnaire-started"`), "GENERATED_SCHEMA_LACKS_STARTED");
});

test("Phase 22's delta removal strips exactly its own keys, puts back exactly its images and leaves every other key in place (form 7 (22))", () => {
  const specification = parseJsonFile(path.join(repositoryDir, "docs/references/specification.json"), "PHASE22_DELTA_SPEC");
  const catalogue = parseJsonFile(path.join(repositoryDir, "docs", "references", catalogueFilename), "PHASE22_DELTA_CATALOGUE");
  const images = phase22BeforeImages();
  assert.deepEqual(images.specification.map((entry) => [entry.pointer, entry.after]), PHASE22_CONTRACT_IMAGES.map(([pointer, after]) => [pointer, after]), "PHASE22_BEFORE_IMAGES_NOT_THIS_PLANS");
  // 22-03 images no catalogue entry; 22-04 Task 1 adds the first 33: the eight Administration Functions, the 24 moved
  // FunctionApis (each kind's five list writes and its details update) with their base index, and role.security_analyst.
  // 22-16 Task 1 (D-09) adds 15: the 14 Functions the service agent's role held at the base, in its base order, and
  // role.security_analyst_agent.
  const regrantKinds = [["risk_types", "risk_type_details"], ["controls", "control_details"],
    ["information_systems", "information_system_details"], ["information_assets", "information_asset_details"]] as const;
  assert.deepEqual(images.catalogue.map((entry) => ("functionId" in entry ? `function ${entry.functionId}` : "functionApiId" in entry ? `functionApi ${entry.functionApiId}` : "roleId" in entry ? `role ${entry.roleId}` : "other")), [
    ...regrantKinds.flatMap(([kind, details]) => [`function function.administration.${kind}`, `function function.administration.${details}`]),
    ...regrantKinds.flatMap(([kind, details]) => [2, 3, 4, 5, 6].map((n) => `functionApi function.administration.${kind}.api.0${n}`).concat(`functionApi function.administration.${details}.api.02`)),
    "role role.security_analyst",
    ...["function.dashboard.dashboard", "function.risk_assessment_requests.request_details", "function.risk_assessment_requests.requests",
      "function.questionnaires.questionnaires", "function.questionnaires.questionnaire_details", "function.risk_assessments.risk_assessments",
      "function.risk_assessments.risk_assessment_details", "function.risk_register.risk_register", "function.risk_register.risk_details",
      "function.risk_register.mitigation_controls", "function.risk_register.mitigation_control_details", "function.reports.reports",
      "function.reports.alerts", "function.current_user.access_api"].map((id) => `function ${id}`),
    "role role.security_analyst_agent",
    // 22-29 Task 2 (D-19) adds 3: the suggestions Function, its FunctionApi with its base index, and role.requestor.
    "function function.risk_assessment_requests.field_suggestions_api",
    "functionApi function.risk_assessment_requests.field_suggestions_api.api.01",
    "role role.requestor",
  ], "PHASE22_CATALOGUE_BEFORE_IMAGES_NOT_THIS_PLANS");
  for (const entry of images.catalogue) if ("functionApiId" in entry) assert.equal(typeof entry.index, "number", `PHASE22_API_IMAGE_WITHOUT_INDEX_${entry.functionApiId}`);
  const frozen = JSON.stringify(specification);
  const stripped = withoutPhase22Specification(specification);
  assert.equal(JSON.stringify(specification), frozen, "PHASE22_REMOVAL_MUTATED_THE_SPECIFICATION");
  for (const entry of images.specification) {
    const node = pointerTokens(entry.pointer).reduce<unknown>((value, token) => (value as JsonObject | undefined)?.[token], stripped);
    assert.deepEqual(node, entry.before, `PHASE22_STRIP_DOES_NOT_RESTORE_${entry.pointer}`);
  }
  const schemas = stripped.components.schemas as JsonObject;
  for (const key of PHASE22_CONTRACT_DELTA.schemas) assert.equal(key in schemas, false, `PHASE22_SCHEMA_NOT_REMOVED_${key}`);
  // Every other key survives in its order, so a key the delta does not list still changes the digest.
  assert.deepEqual(Object.keys(schemas), Object.keys(specification.components.schemas).filter((key) => !PHASE22_CONTRACT_DELTA.schemas.includes(key)), "PHASE22_REMOVAL_MOVED_A_KEY");
  for (const key of PHASE22_CONTRACT_DELTA.paths) assert.equal(key in stripped.paths, false, `PHASE22_PATH_NOT_REMOVED_${key}`);
  assert.deepEqual(Object.keys(stripped.paths), Object.keys(specification.paths).filter((key) => !PHASE22_CONTRACT_DELTA.paths.includes(key)), "PHASE22_REMOVAL_MOVED_A_PATH");
  const unlisted = { ...specification, components: { ...specification.components, schemas: { ...specification.components.schemas, UnlistedPhase22Schema: { type: "string" } } } };
  assert.ok("UnlistedPhase22Schema" in withoutPhase22Specification(unlisted).components.schemas, "PHASE22_REMOVAL_DROPPED_AN_UNLISTED_KEY");
  // The reason edit changes no digest (the 22 strip restores both schemas whole), so it is pinned here, positively
  // (D-03 item 9): the ten reasons close each enum, in 22-01's order, and the description names each with its status.
  for (const name of ["AssessmentWorkflowErrorResponse", "QuestionnaireWorkflowErrorResponse"]) {
    const reason = (specification.components.schemas[name] as JsonObject).properties.error.properties.details.properties.reason as JsonObject;
    assert.deepEqual((reason.enum as string[]).slice(-PHASE22_REASON_STATUSES.length), PHASE22_REASON_STATUSES.map(([code]) => code), `PHASE22_REASONS_NOT_THE_TAIL_${name}`);
    for (const [code, status] of PHASE22_REASON_STATUSES) assert.ok(String(reason.description).includes(`${status} ${code} (`), `PHASE22_REASON_NOT_DESCRIBED_${name}_${code}`);
  }
  // Items 11 and 12 (ruling 14), pinned positively: whose requests the records come from, and each report key's parameters.
  const records = String(pointerTokens(PHASE22_RECORDS_READ_DESCRIPTION).reduce<unknown>((value, token) => (value as JsonObject | undefined)?.[token], specification));
  assert.ok(records.includes("a human Security Analyst reads every request but another person's draft"), "PHASE22_RECORDS_READ_DRAFTS");
  const report = String(pointerTokens(PHASE22_REPORT_READ_DESCRIPTION).reduce<unknown>((value, token) => (value as JsonObject | undefined)?.[token], specification));
  assert.equal(report.includes("Only assessment-throughput takes a query parameter"), false, "PHASE22_REPORT_READ_OLD_CLAUSE");
  for (const clause of [
    "risk-exposure takes the request scope (assessmentType, division and businessUnit)",
    "assessment-throughput, cycle-times and risk-trend take period and the request scope",
    "ai-assistance takes period alone",
    "treatment-performance and control-effectiveness take none",
  ]) assert.ok(report.includes(clause), `PHASE22_REPORT_READ_PARAMETERS ${clause}`);
  // No Phase 22 Function exists before 22-04, so no note 21 yet: Phase 21's note 20 stays the last.
  if (PHASE22_CONTRACT_DELTA.functionIds.length === 0) {
    assert.equal(catalogue.designNotes.some((note: string) => note.startsWith(PHASE22_CONTRACT_DELTA.designNotePrefix)), false, "PHASE22_NOTE_BEFORE_ITS_FUNCTION");
  } else {
    const note21 = catalogue.designNotes[PHASE22_CONTRACT_DELTA.designNoteIndex] as string;
    assert.ok(typeof note21 === "string" && note21.startsWith(PHASE22_CONTRACT_DELTA.designNotePrefix), "PHASE22_NOTE_21_PREFIX");
    assert.equal(catalogue.designNotes.length, PHASE22_CONTRACT_DELTA.designNoteIndex + 1, "PHASE22_NOTE_21_IS_LAST");
    assert.equal(catalogue.designNotes.filter((note: string) => note.startsWith(PHASE22_CONTRACT_DELTA.designNotePrefix)).length, 1, "PHASE22_ONE_NOTE");
    for (const id of PHASE22_CONTRACT_DELTA.functionIds) assert.ok(note21.includes(id), `PHASE22_NOTE_21_MISSING_${id}`);
  }
  // The catalogue removal strips exactly the delta's roles, Functions, FunctionApis, grants and design note 21.
  const strippedCatalogue = withoutPhase22Catalogue(catalogue);
  const expectedNotes = catalogue.designNotes.filter((note: string) => !note.startsWith(PHASE22_CONTRACT_DELTA.designNotePrefix));
  for (const entry of images.catalogue) if ("designNoteIndex" in entry) expectedNotes[entry.designNoteIndex] = entry.before;
  assert.deepEqual(strippedCatalogue.designNotes, expectedNotes, "PHASE22_CATALOGUE_REMOVAL_NOTES");
  assert.deepEqual(strippedCatalogue.roles.map((role: JsonObject) => role.id),
    catalogue.roles.map((role: JsonObject) => role.id).filter((id: string) => !PHASE22_CONTRACT_DELTA.roleIds.includes(id)), "PHASE22_CATALOGUE_REMOVAL_ROLES");
  assert.deepEqual(strippedCatalogue.functions.map((entry: JsonObject) => entry.id),
    catalogue.functions.map((entry: JsonObject) => entry.id).filter((id: string) => !PHASE22_CONTRACT_DELTA.functionIds.includes(id)), "PHASE22_CATALOGUE_REMOVAL_FUNCTIONS");
  for (const entry of strippedCatalogue.functions as JsonObject[]) {
    for (const id of PHASE22_CONTRACT_DELTA.roleIds) assert.equal((entry.roleIds ?? []).includes(id), false, `PHASE22_ROLE_NOT_REMOVED_FROM_${entry.id}_${id}`);
  }
  for (const role of strippedCatalogue.roles as JsonObject[]) {
    for (const ids of Object.values(PHASE22_CONTRACT_DELTA.roleGrants)) for (const id of ids) assert.equal(role.functionIds.includes(id), false, `PHASE22_GRANT_NOT_REMOVED_${role.id}_${id}`);
  }
  assert.deepEqual({ ...strippedCatalogue, designNotes: [], roles: [], functions: [], functionApis: [] },
    { ...catalogue, designNotes: [], roles: [], functions: [], functionApis: [] }, "PHASE22_CATALOGUE_REMOVAL_CHANGED_THE_CATALOGUE");
  // An unlisted role, Function or FunctionApi survives the strip.
  const unlistedCatalogue = { ...catalogue, roles: [...catalogue.roles, { id: "role.unlisted_phase22", functionIds: [] }] };
  assert.ok(withoutPhase22Catalogue(unlistedCatalogue).roles.some((role: JsonObject) => role.id === "role.unlisted_phase22"), "PHASE22_CATALOGUE_REMOVAL_DROPPED_AN_UNLISTED_ROLE");
  // With nothing of Phase 22's in the catalogue yet, the strip is the identity on it.
  if (PHASE22_CONTRACT_DELTA.roleIds.length === 0 && PHASE22_CONTRACT_DELTA.functionIds.length === 0 && images.catalogue.length === 0) {
    assert.deepEqual(strippedCatalogue, catalogue, "PHASE22_EMPTY_STRIP_CHANGED_THE_CATALOGUE");
  }
});

/*
 * 22-03 Task 2 (ruling 14; docs/contract-gaps/phase-20-followup-amendment.md item 10): the core request delete's 409
 * names every refusal the controller returns, in the order it checks them. The 22 strip restores the base text, so no
 * digest constrains the edit; it is pinned here, positively.
 */
test("PHASE22_CORE_DELETE_409S: the core request delete's 409 names its four refusals in the controller's order (ruling 14, item 10)", () => {
  const specification = parseJsonFile(path.join(repositoryDir, "docs/references/specification.json"), "PHASE22_CORE_DELETE_SPEC");
  const description = String(pointerTokens(PHASE22_CORE_DELETE_409).reduce<unknown>((value, token) => (value as JsonObject | undefined)?.[token], specification));
  const positions = PHASE22_CORE_DELETE_REASONS.map((code) => description.indexOf(code));
  for (const [index, code] of PHASE22_CORE_DELETE_REASONS.entries()) assert.ok(positions[index] >= 0, `PHASE22_CORE_DELETE_409S_MISSING_${code}`);
  for (let index = 1; index < positions.length; index += 1) {
    assert.ok(positions[index] > positions[index - 1], `PHASE22_CORE_DELETE_409S_ORDER_${PHASE22_CORE_DELETE_REASONS[index]}`);
  }
  assert.ok(description.includes("nothing is deleted"), "PHASE22_CORE_DELETE_409S_NOTHING_DELETED");
  // The controller's own order, read from its source, so the published list follows the code.
  const controller = readFileSync(path.join(appDir, "src", "api", "csrm-assessment-request", "controllers", "csrm-assessment-request.ts"), "utf8");
  const served = PHASE22_CORE_DELETE_REASONS.map((code) => controller.indexOf(`"${code}")`));
  for (const [index, code] of PHASE22_CORE_DELETE_REASONS.entries()) {
    assert.ok(served[index] >= 0 && (index === 0 || served[index] > served[index - 1]), `PHASE22_CORE_DELETE_CONTROLLER_ORDER_${code}`);
  }
  // The 409 still serves the workflow error response, whose reason enum lists all four.
  const conflict = specification.paths["/csrm-assessment-requests/{id}"].delete.responses["409"] as JsonObject;
  assert.equal(conflict.content["application/json"].schema.$ref, "#/components/schemas/AssessmentWorkflowErrorResponse", "PHASE22_CORE_DELETE_409S_SCHEMA");
});

/*
 * 22-04 Task 1 (D-02, D-05, D-06; G-B5; record 1, "The Re-grant and the Policy Scope"): the re-grant, pinned raw, in a form
 * later Phase 22 plans keep: role.admin holds the twelve reference Functions (22-05 onwards add their own), design note 21
 * holds this plan's sentence (later plans extend the note), and the eight Administration Functions, the four manage
 * Functions and the 24 moved FunctionApis equal their stated values, each derived from its base image in
 * phase22-contract-before.json.
 */
const PHASE22_REFERENCE_KINDS = [
  { kind: "risk_types", details: "risk_type_details", name: "Risk Types", sourceEntities: ["CsrmRiskType"],
    listDescription: "Lists, searches and exports reusable risk definitions used by the AI and analysts to contextualize risks within assessments.",
    detailsDescription: "Displays a reusable risk definition, its applicable control catalogue mappings and where it is used." },
  { kind: "controls", details: "control_details", name: "Controls", sourceEntities: ["CsrmControl"],
    listDescription: "Lists, searches and exports reusable control definitions that may be selected as mitigation controls for contextualized risks.",
    detailsDescription: "Displays a reusable control definition and shows where it is applied." },
  { kind: "information_systems", details: "information_system_details", name: "Information Systems", sourceEntities: ["CsrmInformationSystem"],
    listDescription: "Lists, searches and exports information systems, which the Admin role maintains.",
    detailsDescription: "Displays an information system, its related assessment context and where it is used." },
  { kind: "information_assets", details: "information_asset_details", name: "Information Assets", sourceEntities: ["CsrmInformationAsset"],
    listDescription: "Lists, searches and exports information assets, which the Admin role maintains.",
    detailsDescription: "Displays an information asset, its related assessment context and where it is used." },
] as const;
const PHASE22_ADMIN_ROLE = {
  id: "role.admin",
  name: "Admin",
  description: "Owns CSRM's reference data and configuration: Risk Types, controls, information systems and assets, the risk criteria, the review and AI data policies, records retention, request lists and shared register views; reads role holders and the change log. Holds no Security Analyst grant. Roles are assigned in the identity platform.",
  application: "csrm",
  birthright: false,
} as const;
const PHASE22_ANALYST_ROLE_DESCRIPTION = "Reviews and manages cyber risk assessment requests and questionnaires; creates, edits, approves, and releases risk assessments; manages the risk register, mitigation control implementations, reports, and alerts; reads the risk and control catalogues and the information systems and assets, which the Admin role maintains.";
const PHASE22_NOTE_21_REGRANT = "Phase 22 (D-02, D-05, D-06; record 1): role.admin (csrm, not a birthright) holds the eight Administration Functions' reads with role.security_analyst and, alone, the four API-only Functions function.administration.<kind>_manage_api, into which every reference write moved with its name, URL and description: create, import, import preview, import template, import error report and update. The reads keep their built ids. The Admin holds no Security Analyst grant, and Strapi refuses every reference write to the service identity whatever it holds.";

test("PHASE22_ADMIN_REGRANT: role.admin holds the reference Functions, the reads keep their ids under both roles and the 24 writes moved whole into four Admin-only Functions (D-02; G-B5)", () => {
  const catalogue = parseJsonFile(path.join(repositoryDir, "docs", "references", catalogueFilename), "PHASE22_REGRANT_CATALOGUE");
  const images = phase22BeforeImages().catalogue;
  const functionImage = (id: string) => images.find((entry) => "functionId" in entry && entry.functionId === id)?.before as JsonObject | undefined;
  const apiImage = (id: string) => images.find((entry) => "functionApiId" in entry && entry.functionApiId === id)?.before as JsonObject | undefined;
  const roleImage = (id: string) => images.find((entry) => "roleId" in entry && entry.roleId === id)?.before as JsonObject | undefined;
  const find = (list: JsonObject[], id: string) => list.find((entry) => entry.id === id);

  const admin = find(catalogue.roles, "role.admin");
  assert.ok(admin, "PHASE22_REGRANT_NO_ADMIN_ROLE");
  assert.deepEqual({ id: admin.id, name: admin.name, description: admin.description, application: admin.application, birthright: admin.birthright }, PHASE22_ADMIN_ROLE, "PHASE22_REGRANT_ADMIN_ROLE");
  const analystBefore = roleImage("role.security_analyst");
  assert.ok(analystBefore, "PHASE22_REGRANT_NO_ANALYST_IMAGE");
  // 22-14 (G-20; D-22, D-03 group 8): role.security_analyst also holds Phase 22's one analyst Function, the start without
  // AI, appended after its imaged grants; every other grant stays as imaged.
  const analystPhase22Functions = PHASE22_CONTRACT_DELTA.functionIds.filter((id) => {
    const roleIds = find(catalogue.functions, id)?.roleIds;
    return Array.isArray(roleIds) && roleIds.includes("role.security_analyst");
  });
  assert.deepEqual(analystPhase22Functions, ["function.generation.manual_start_api"], "PHASE22_REGRANT_ANALYST_FUNCTIONS");
  assert.deepEqual(find(catalogue.roles, "role.security_analyst"), {
    ...analystBefore,
    description: PHASE22_ANALYST_ROLE_DESCRIPTION,
    functionIds: [...(analystBefore.functionIds as string[]), ...analystPhase22Functions],
  }, "PHASE22_REGRANT_ANALYST_ROLE");
  const note21 = catalogue.designNotes[PHASE22_CONTRACT_DELTA.designNoteIndex];
  assert.ok(typeof note21 === "string" && note21.includes(PHASE22_NOTE_21_REGRANT), "PHASE22_REGRANT_NOTE_21");

  for (const entry of PHASE22_REFERENCE_KINDS) {
    const list = `function.administration.${entry.kind}`;
    const details = `function.administration.${entry.details}`;
    const manage = `${list}_manage_api`;
    for (const id of [list, details, manage]) assert.ok(admin.functionIds.includes(id), `PHASE22_REGRANT_ADMIN_LACKS_${id}`);
    const listBefore = functionImage(list);
    const detailsBefore = functionImage(details);
    assert.ok(listBefore && detailsBefore, `PHASE22_REGRANT_NO_FUNCTION_IMAGE_${entry.kind}`);
    assert.deepEqual(find(catalogue.functions, list), { ...listBefore, description: entry.listDescription,
      roleIds: ["role.security_analyst", "role.admin"], functionApiIds: [`${list}.api.01`, `${list}.api.07`] }, `PHASE22_REGRANT_READS_${list}`);
    assert.deepEqual(find(catalogue.functions, details), { ...detailsBefore, description: entry.detailsDescription,
      roleIds: ["role.security_analyst", "role.admin"], functionApiIds: [`${details}.api.01`, `${details}.api.03`] }, `PHASE22_REGRANT_READS_${details}`);
    const moved = [`${list}.api.02`, `${list}.api.03`, `${list}.api.04`, `${list}.api.05`, `${list}.api.06`, `${details}.api.02`];
    assert.deepEqual(find(catalogue.functions, manage), {
      id: manage,
      name: `Manage ${entry.name} API`,
      description: `Admin-only reference data changes: creates, imports and updates ${entry.name.toLowerCase()}, with the import preview, template and error report. This API-only Function intentionally has no menuPath.`,
      roleIds: ["role.admin"],
      // 22-09 (D-18): the Risk Type manage Function also retires (.api.07) and reinstates (.api.08) a type.
      functionApiIds: [...moved.map((_, index) => `${manage}.api.0${index + 1}`), ...(entry.kind === "risk_types" ? [`${manage}.api.07`, `${manage}.api.08`] : [])],
      sourceEntities: [...entry.sourceEntities],
    }, `PHASE22_REGRANT_MANAGE_${manage}`);
    for (const [index, before] of moved.entries()) {
      const image = apiImage(before);
      assert.ok(image, `PHASE22_REGRANT_NO_API_IMAGE_${before}`);
      const id = `${manage}.api.0${index + 1}`;
      assert.deepEqual(find(catalogue.functionApis, id), { ...image, id, functionId: manage }, `PHASE22_REGRANT_MOVED_${before}`);
      assert.equal(find(catalogue.functionApis, before), undefined, `PHASE22_REGRANT_OLD_ID_KEPT_${before}`);
      assert.equal(catalogue.functionApis.filter((api: JsonObject) => api.url === image.url).length, 1, `PHASE22_REGRANT_URL_TWICE_${image.url}`);
    }
    // The manage FunctionApis follow the details Function's last kept read.
    const at = (id: string) => catalogue.functionApis.findIndex((api: JsonObject) => api.id === id);
    assert.equal(at(`${manage}.api.01`), at(`${details}.api.03`) + 1, `PHASE22_REGRANT_PLACE_${manage}`);
  }
});

/*
 * 22-04 Task 3 (D-02, D-06): the published words of the reference operations name who may call them, raw (the 22 strip
 * restores the base words for every earlier pin). Each kind's template and error report are the Admin's alone; its
 * export and Used in read name the human Security Analyst or the Admin; no moved write names the Security Analyst.
 */
const PHASE22_REFERENCE_WORDING = {
  templateSummarySuffix: "(Admin only)",
  template403: "The signed-in identity does not hold the Admin role's template operation",
  errorReportSummarySuffix: "(Admin only)",
  errorReport403: "The signed-in identity does not hold the Admin role's error report operation",
  errorReportClauses: ["for the same person and collection", "the person's own skipped similar rows", "another person's or another collection's"],
  exportSummarySuffix: "(human Security Analyst or Admin)",
  exportDescription: (kind: string) => `Only a human Security Analyst or the Admin, holding both the export and GET /api/v1/${kind}, may export; the service identity is refused whatever it holds.`,
  export403: "it is not a human Security Analyst or the Admin holding both the export and the list read, or it is an automation identity, which every export refuses",
  usageClauses: ["for a human Security Analyst or the Admin (the ", ".api.03, which both roles hold); the service identity is 403."],
} as const;

test("PHASE22_REFERENCE_WORDING: the reference template and error report read as the Admin's, the export and Used in read name both roles, and no moved write names the Security Analyst (D-02, D-06)", () => {
  const specification = parseJsonFile(path.join(repositoryDir, "docs/references/specification.json"), "PHASE22_WORDING_SPEC");
  const wording = PHASE22_REFERENCE_WORDING;
  for (const kind of ["risk_types", "controls", "information_systems", "information_assets"]) {
    const paths = specification.paths as JsonObject;
    const itemPath = Object.keys(paths).find((key) => new RegExp(`^/v1/${kind}/[{][A-Za-z]+[}]$`).test(key));
    const usagePath = Object.keys(paths).find((key) => new RegExp(`^/v1/${kind}/[{][A-Za-z]+[}]/usage$`).test(key));
    assert.ok(itemPath && usagePath, `PHASE22_WORDING_PATHS_${kind}`);
    const template = paths[`/v1/${kind}/import/template`].get as JsonObject;
    assert.ok(String(template.summary).endsWith(wording.templateSummarySuffix), `PHASE22_WORDING_TEMPLATE_SUMMARY_${kind}`);
    assert.equal(template.responses["403"].description, wording.template403, `PHASE22_WORDING_TEMPLATE_403_${kind}`);
    const report = paths[`/v1/${kind}/import/error_report`].post as JsonObject;
    assert.ok(String(report.summary).endsWith(wording.errorReportSummarySuffix), `PHASE22_WORDING_ERROR_REPORT_SUMMARY_${kind}`);
    assert.equal(report.responses["403"].description, wording.errorReport403, `PHASE22_WORDING_ERROR_REPORT_403_${kind}`);
    for (const clause of wording.errorReportClauses) assert.ok(JSON.stringify(report).includes(clause), `PHASE22_WORDING_ERROR_REPORT_${kind} ${clause}`);
    assert.equal(/analyst/i.test(JSON.stringify(report)), false, `PHASE22_WORDING_ERROR_REPORT_NAMES_AN_ANALYST_${kind}`);
    const exported = paths[`/v1/${kind}/export`].get as JsonObject;
    assert.ok(String(exported.summary).endsWith(wording.exportSummarySuffix), `PHASE22_WORDING_EXPORT_SUMMARY_${kind}`);
    assert.ok(String(exported.description).includes(wording.exportDescription(kind)), `PHASE22_WORDING_EXPORT_DESCRIPTION_${kind}`);
    assert.ok(String(exported.responses["403"].description).includes(wording.export403), `PHASE22_WORDING_EXPORT_403_${kind}`);
    const usage = paths[usagePath].get as JsonObject;
    for (const clause of wording.usageClauses) assert.ok(String(usage.description).includes(clause), `PHASE22_WORDING_USAGE_${kind} ${clause}`);
    for (const [method, writePath] of [["post", `/v1/${kind}`], ["post", `/v1/${kind}/import`], ["post", `/v1/${kind}/import/preview`],
      ["get", `/v1/${kind}/import/template`], ["post", `/v1/${kind}/import/error_report`], ["patch", itemPath]] as const) {
      assert.equal(/Security Analyst/.test(JSON.stringify(paths[writePath][method])), false, `PHASE22_WORDING_WRITE_NAMES_THE_ANALYST_${method}_${writePath}`);
    }
  }
});

/*
 * 22-05 Task 1 (D-02, D-03 group 1, D-10, D-12; ruling 5): the configuration settings operations as published, raw (the 22
 * strip removes them for every earlier pin). Three operations under the tag configuration on the shared user bearer, each
 * naming its settingKey; one API-only Function held by role.admin alone; design note 21 recording it; and the refusal
 * details the write serves: every problem beside CONFIGURATION_INVALID and the current read beside CONFIGURATION_CHANGED.
 */
const PHASE22_CONFIGURATION_SETTINGS = {
  functionId: "function.configuration.settings_api",
  functionName: "Configuration Settings API",
  operations: [
    { method: "get", path: "/v1/configuration_settings", operationId: "configuration/list-configuration-settings", url: "GET:/api/v1/configuration_settings", responses: ["200", "401", "403"] },
    { method: "get", path: "/v1/configuration_settings/{settingKey}", operationId: "configuration/get-configuration-setting", url: "GET:/api/v1/configuration_settings/{settingKey}", responses: ["200", "401", "403", "404"] },
    { method: "put", path: "/v1/configuration_settings/{settingKey}", operationId: "configuration/update-configuration-setting", url: "PUT:/api/v1/configuration_settings/{settingKey}", responses: ["200", "400", "401", "403", "404", "409"] },
  ],
  forbidden: "The signed-in identity does not hold the Admin role's configuration operation, or it is an automation identity",
  note: "22-05: function.configuration.settings_api, held by role.admin alone, reads and changes the five configuration settings; every change is recorded in the change log.",
} as const;

test("PHASE22_CONFIGURATION_SETTINGS: the three configuration operations are published on the user bearer, held by role.admin alone through one API-only Function, and recorded in design note 21 (D-02, D-10, D-12)", () => {
  const specification = parseJsonFile(path.join(repositoryDir, "docs/references/specification.json"), "PHASE22_SETTINGS_SPEC");
  const catalogue = parseJsonFile(path.join(repositoryDir, "docs", "references", catalogueFilename), "PHASE22_SETTINGS_CATALOGUE");
  const pin = PHASE22_CONFIGURATION_SETTINGS;
  const schemas = specification.components.schemas as JsonObject;
  assert.deepEqual(schemas.ConfigurationSettingKey?.enum, [...CONFIGURATION_SETTING_KEYS], "PHASE22_SETTINGS_KEYS");
  for (const entry of pin.operations) {
    const operation = specification.paths[entry.path]?.[entry.method] as JsonObject | undefined;
    assert.ok(operation, `PHASE22_SETTINGS_OPERATION_MISSING_${entry.operationId}`);
    assert.equal(operation.operationId, entry.operationId, `PHASE22_SETTINGS_OPERATION_ID_${entry.path}`);
    assert.deepEqual(operation.tags, ["configuration"], `PHASE22_SETTINGS_TAG_${entry.operationId}`);
    assert.deepEqual(operation.security, [{ idamboxKeycloakBearer: [] }], `PHASE22_SETTINGS_BEARER_${entry.operationId}`);
    assert.deepEqual(Object.keys(operation.responses).sort(), [...entry.responses].sort(), `PHASE22_SETTINGS_RESPONSES_${entry.operationId}`);
    assert.equal(operation.responses["403"].description, pin.forbidden, `PHASE22_SETTINGS_403_${entry.operationId}`);
    const parameters = (operation.parameters ?? []) as JsonObject[];
    if (entry.path.includes("{settingKey}")) {
      assert.deepEqual(parameters.map((parameter) => [parameter.name, parameter.in, parameter.required, parameter.schema?.$ref]),
        [["settingKey", "path", true, "#/components/schemas/ConfigurationSettingKey"]], `PHASE22_SETTINGS_KEY_PARAMETER_${entry.operationId}`);
    } else {
      assert.deepEqual(parameters, [], `PHASE22_SETTINGS_NO_PARAMETER_${entry.operationId}`);
    }
  }
  assert.deepEqual(Object.keys(specification.paths["/v1/configuration_settings"]), ["get"], "PHASE22_SETTINGS_LIST_METHODS");
  assert.deepEqual(Object.keys(specification.paths["/v1/configuration_settings/{settingKey}"]).sort(), ["get", "put"], "PHASE22_SETTINGS_ITEM_METHODS");
  const update = specification.paths["/v1/configuration_settings/{settingKey}"].put as JsonObject;
  assert.equal(update.requestBody?.content?.["application/json"]?.schema?.$ref, "#/components/schemas/ConfigurationSettingUpdateRequest", "PHASE22_SETTINGS_UPDATE_BODY");
  const request = schemas.ConfigurationSettingUpdateRequest as JsonObject;
  assert.equal(request.additionalProperties, false, "PHASE22_SETTINGS_UPDATE_CLOSED");
  assert.deepEqual([...request.required].sort(), ["expectedVersion", "reason", "value"], "PHASE22_SETTINGS_UPDATE_REQUIRED");

  // The refusal details: closed, optional, each served beside one reason.
  const details = schemas.AssessmentWorkflowErrorResponse.properties.error.properties.details as JsonObject;
  assert.equal(details.additionalProperties, false, "PHASE22_SETTINGS_DETAILS_CLOSED");
  assert.equal(details.properties.problems?.items?.$ref, "#/components/schemas/ConfigurationProblem", "PHASE22_SETTINGS_DETAILS_PROBLEMS");
  assert.equal(details.properties.current?.$ref, "#/components/schemas/ConfigurationSettingDetail", "PHASE22_SETTINGS_DETAILS_CURRENT");
  assert.equal((details.required ?? []).includes("problems") || (details.required ?? []).includes("current"), false, "PHASE22_SETTINGS_DETAILS_OPTIONAL");

  // P22-E1 item 2: a departed person reads with a null documentId, and an unreadable row is served in its place.
  const person = (schemas.ConfigurationChange.properties.changedBy.oneOf as JsonObject[]).find((kind) => kind.properties?.kind?.const === "person");
  assert.ok(person, "PHASE22_SETTINGS_PERSON_KIND");
  assert.ok(JSON.stringify(person.properties.documentId).includes("null"), "PHASE22_SETTINGS_PERSON_NULLABLE");
  const unreadable = schemas.ConfigurationChangeUnreadable as JsonObject;
  assert.equal(unreadable.additionalProperties, false, "PHASE22_SETTINGS_UNREADABLE_CLOSED");
  assert.equal(unreadable.properties.unreadable.const, true, "PHASE22_SETTINGS_UNREADABLE_CONST");
  assert.deepEqual(unreadable.properties.problems.items.enum, [...CHANGE_ROW_PROBLEMS], "PHASE22_SETTINGS_UNREADABLE_PROBLEMS");
  assert.deepEqual(schemas.ConfigurationChangeItem.oneOf, [{ $ref: "#/components/schemas/ConfigurationChange" }, { $ref: "#/components/schemas/ConfigurationChangeUnreadable" }], "PHASE22_SETTINGS_ITEM");
  assert.equal(schemas.ConfigurationSettingDetail.allOf?.[1]?.properties?.recentChanges?.maxItems ?? schemas.ConfigurationSettingDetail.properties?.recentChanges?.maxItems, 5, "PHASE22_SETTINGS_RECENT_FIVE");

  // The catalogue: one API-only Function, role.admin alone, both ways, and its three FunctionApis once each.
  const granted = catalogue.functions.find((entry: JsonObject) => entry.id === pin.functionId);
  assert.ok(granted, "PHASE22_SETTINGS_FUNCTION_MISSING");
  assert.equal(granted.name, pin.functionName, "PHASE22_SETTINGS_FUNCTION_NAME");
  assert.equal("menuPath" in granted, false, "PHASE22_SETTINGS_FUNCTION_MENU");
  assert.ok(String(granted.description).endsWith("This API-only Function intentionally has no menuPath."), "PHASE22_SETTINGS_FUNCTION_DESCRIPTION");
  assert.deepEqual(granted.roleIds, ["role.admin"], "PHASE22_SETTINGS_FUNCTION_ROLES");
  assert.deepEqual(granted.functionApiIds, pin.operations.map((_, index) => `${pin.functionId}.api.0${index + 1}`), "PHASE22_SETTINGS_FUNCTION_APIS");
  pin.operations.forEach((entry, index) => {
    const api = catalogue.functionApis.find((candidate: JsonObject) => candidate.id === `${pin.functionId}.api.0${index + 1}`);
    assert.ok(api && api.url === entry.url && api.functionId === pin.functionId, `PHASE22_SETTINGS_API_${entry.url}`);
    assert.ok(String(api.description).endsWith("only for the Admin."), `PHASE22_SETTINGS_API_DESCRIPTION_${entry.url}`);
    assert.equal(catalogue.functionApis.filter((candidate: JsonObject) => candidate.url === entry.url).length, 1, `PHASE22_SETTINGS_URL_ONCE_${entry.url}`);
  });
  for (const role of catalogue.roles) {
    assert.equal(role.functionIds.includes(pin.functionId), role.id === "role.admin", `PHASE22_SETTINGS_GRANT_${role.id}`);
  }
  const note21 = catalogue.designNotes[PHASE22_CONTRACT_DELTA.designNoteIndex];
  // 22-10 appends its own sentence after this one, so the settings sentence is held whole, not as the note's end.
  assert.ok(typeof note21 === "string" && note21.includes(pin.note), "PHASE22_SETTINGS_NOTE_21");
});

/* Phase 20 (D-19; ruling 5): the history enums' closed values, the backend's and the web's lists with the read fallback. */
const PHASE20_HISTORY_KINDS = ["created", "updated", "withdrawn", "reinstated", "control-implementation-added", "control-implementation-updated",
  "control-implementation-removed", "release-baseline", "progress-set", "progress-noted", "treatment-completed", "treatment-reopened",
  "treatment-changed", "status-derived", "evidence-added", "evidence-removed", "evidence-restored", "residual-reviewed", "risk-closed",
  "risk-reopened", "decision-reviewed", "unrecognised"];
const PHASE20_HISTORY_SOURCES = ["analyst", "ai-run", "nomination", "response", "decision", "table", "import", "analyst-agent", "post-release",
  "scheduled-run", "unrecognised"];

test("Phase 20's delta removal strips exactly its own keys and leaves every other key in place (form 7)", () => {
  const specification = parseJsonFile(path.join(repositoryDir, "docs/references/specification.json"), "PHASE20_DELTA_SPEC");
  const catalogue = parseJsonFile(path.join(repositoryDir, "docs", "references", catalogueFilename), "PHASE20_DELTA_CATALOGUE");
  // 20-03 modifies only RiskHistoryEvent, which phase17-contract-before.json restores whole, so no before-image is 20-03's.
  // 20-04 (D-03 item 6, D-09) enters the first nine: the due-state vocabulary gains not-tracked, the register's and its
  // export's dueState and treatmentStatus parameters say the switched rule, and five report and dashboard schemas say
  // the resolve date and the derived status. No earlier delta restores any of them.
  const images = phase20BeforeImages();
  assert.deepEqual(images.specification.map((entry) => [entry.pointer, entry.after]), [
    ["/components/schemas/TreatmentDueState", "RiskRegisterItem"],
    ["/paths/~1v1~1risks/get/parameters", "tags"],
    ["/paths/~1v1~1risks~1export/get/parameters", "tags"],
    ["/components/schemas/DashboardTreatmentsDue", "DashboardRiskRow"],
    ["/components/schemas/TreatmentDueStateCounts", "ExposedSystems"],
    ["/components/schemas/MostOverdueTreatments", "TreatmentDueStateCounts"],
    ["/components/schemas/TreatmentStatusCounts", "RatingCounts"],
    ["/components/schemas/ResidualByTreatmentStatus", "RequestStatusCounts"],
    ["/components/schemas/TreatmentPerformanceReport", "RiskExposureReport"],
    // 20-10 (D-22 to D-24): the register row and detail, the analyst list item, the saved view key at its three sites,
    // and the queue's and the analyst list's parameters. The register's own parameters are 20-04's two images above.
    ["/components/schemas/RiskRegisterItem", "RiskRegisterAssessment"],
    ["/components/schemas/RiskDetail", "RiskDetailControlImplementation"],
    ["/components/schemas/AssessmentSummary", "AssessmentAiProvenance"],
    ["/components/schemas/SavedView", "SavedViewDefinition"],
    ["/components/schemas/SavedViewCreateRequest", "SavedViewResponse"],
    ["/paths/~1v1~1saved_views/get/parameters", "tags"],
    ["/paths/~1v1~1assessment_requests/get/parameters", "tags"],
    ["/paths/~1v1~1assessment_requests~1export/get/parameters", "tags"],
    ["/paths/~1v1~1risk_assessments/get/parameters", "tags"],
    ["/paths/~1v1~1risk_assessments~1export/get/parameters", "tags"],
    // 20-11 (D-22): the two reports' type sections, the Home's exposure by type and the report filters.
    ["/components/schemas/RiskExposureReport", "RiskExposureUnderAssessment"],
    ["/components/schemas/AssessmentThroughputReport", "TreatmentPerformanceReport"],
    ["/components/schemas/DashboardSummary", "DashboardSummaryResponse"],
    ["/paths/~1v1~1reports~1{reportKey}/get/parameters", "tags"],
    // 20-12 (D-24; F-W8): the four administration records gain their list rows' usage.
    ["/components/schemas/RiskTypesAdministrationRecord", "AdministrationImportResultResponse"],
    ["/components/schemas/ControlsAdministrationRecord", "RiskTypesAdministrationResponse"],
    ["/components/schemas/InformationSystemsAdministrationRecord", "ControlsAdministrationResponse"],
    ["/components/schemas/InformationAssetsAdministrationRecord", "InformationSystemsAdministrationResponse"],
  ], "PHASE20_BEFORE_IMAGES_NOT_THIS_PLANS");
  // 20-04: the published vocabulary is the one rule's, in its order, on the component and on both dueState parameters,
  // and the strip reads each modified key back as it was at the base.
  const published = specification.components.schemas.TreatmentDueState as JsonObject;
  assert.deepEqual(published.enum, [...TREATMENT_DUE_STATES], "PHASE20_DUE_STATE_VOCABULARY");
  for (const pathName of ["/v1/risks", "/v1/risks/export"]) {
    const parameter = (specification.paths[pathName].get.parameters as JsonObject[]).find((entry) => entry.name === "dueState");
    assert.deepEqual(parameter?.schema?.enum, [...TREATMENT_DUE_STATES], `PHASE20_DUE_STATE_PARAMETER_${pathName}`);
  }
  const restored = withoutPhase20Specification(specification);
  for (const entry of images.specification) {
    const tokens = pointerTokens(entry.pointer);
    let node: unknown = restored;
    for (const token of tokens) node = (node as JsonObject)[token];
    assert.deepEqual(node, entry.before, `PHASE20_STRIP_DOES_NOT_RESTORE_${entry.pointer}`);
  }
  assert.deepEqual((restored.components.schemas.TreatmentDueState as JsonObject).enum, ["overdue", "due-soon", "later", "no-target-date", "complete-or-closed"], "PHASE20_STRIP_DUE_STATE_NOT_THE_BASE");
  // 20-08 enters the catalogue's first three: Close Risk's FunctionApi before its move, its Function's API list, and
  // design note 8's clause, which Phase 20 corrects.
  assert.deepEqual(images.catalogue.map((entry) => ("functionApiId" in entry ? entry.functionApiId : "functionId" in entry ? entry.functionId : `designNote ${entry.designNoteIndex}`)),
    ["function.risk_register.risk_details.api.05", "function.risk_register.risk_details", "designNote 8",
      // 20-12 (D-24): the four Administration details Functions before their .api.03 usage reads.
      "function.administration.information_system_details", "function.administration.information_asset_details",
      "function.administration.control_details", "function.administration.risk_type_details"], "PHASE20_CATALOGUE_BEFORE_IMAGES_NOT_THIS_PLANS");
  const frozen = JSON.stringify(specification);
  const stripped = withoutPhase20Specification(specification);
  assert.equal(JSON.stringify(specification), frozen, "PHASE20_REMOVAL_MUTATED_THE_SPECIFICATION");
  const schemas = stripped.components.schemas as JsonObject;
  for (const key of PHASE20_CONTRACT_DELTA.schemas) assert.equal(key in schemas, false, `PHASE20_SCHEMA_NOT_REMOVED_${key}`);
  // Every other key survives in its order, so a key the delta does not list still changes the digest.
  const kept = Object.keys(specification.components.schemas).filter((key) => !PHASE20_CONTRACT_DELTA.schemas.includes(key));
  assert.deepEqual(Object.keys(schemas), kept, "PHASE20_REMOVAL_MOVED_A_KEY");
  for (const key of PHASE20_CONTRACT_DELTA.paths) assert.equal(key in stripped.paths, false, `PHASE20_PATH_NOT_REMOVED_${key}`);
  assert.deepEqual(Object.keys(stripped.paths), Object.keys(specification.paths).filter((key) => !PHASE20_CONTRACT_DELTA.paths.includes(key)), "PHASE20_REMOVAL_MOVED_A_PATH");
  const unlisted = { ...specification, components: { ...specification.components, schemas: { ...specification.components.schemas, UnlistedPhase20Schema: { type: "string" } } } };
  assert.ok("UnlistedPhase20Schema" in withoutPhase20Specification(unlisted).components.schemas, "PHASE20_REMOVAL_DROPPED_AN_UNLISTED_KEY");
  // The modified key an earlier delta owns stays for that delta: the 20 strip leaves it as it is.
  assert.deepEqual(schemas.RiskHistoryEvent, specification.components.schemas.RiskHistoryEvent, "PHASE20_REMOVAL_CHANGED_RiskHistoryEvent");
  // That edit changes no digest (the key is restored whole), so it is pinned here, positively (ruling 5): both enums hold
  // the post-release values and still end with the read fallback.
  const historyEvent = specification.components.schemas.RiskHistoryEvent as JsonObject;
  assert.deepEqual(historyEvent.properties.kind.enum, PHASE20_HISTORY_KINDS, "PHASE20_RISK_HISTORY_KINDS");
  assert.deepEqual(historyEvent.properties.sourceKind.enum, PHASE20_HISTORY_SOURCES, "PHASE20_RISK_HISTORY_SOURCES");
  // No Phase 20 Function exists before 20-06, so no note 19 yet: Phase 18's note 18 stays the last.
  if (PHASE20_CONTRACT_DELTA.functionIds.length === 0) {
    assert.equal(catalogue.designNotes.some((note: string) => note.startsWith(PHASE20_CONTRACT_DELTA.designNotePrefix)), false, "PHASE20_NOTE_BEFORE_ITS_FUNCTION");
  } else {
    // From 20-06: design note 19 is the one Phase 20 note, the last, and names every Phase 20 Function.
    const note19 = catalogue.designNotes[PHASE20_CONTRACT_DELTA.designNoteIndex] as string;
    assert.ok(typeof note19 === "string" && note19.startsWith(PHASE20_CONTRACT_DELTA.designNotePrefix), "PHASE20_NOTE_19_PREFIX");
    assert.equal(withoutPhase21Catalogue(withoutPhase22Catalogue(catalogue)).designNotes.length, PHASE20_CONTRACT_DELTA.designNoteIndex + 1, "PHASE20_NOTE_19_IS_LAST");
    assert.equal(catalogue.designNotes.filter((note: string) => note.startsWith(PHASE20_CONTRACT_DELTA.designNotePrefix)).length, 1, "PHASE20_ONE_NOTE");
    for (const id of PHASE20_CONTRACT_DELTA.functionIds) assert.ok(note19.includes(id), `PHASE20_NOTE_19_MISSING_${id}`);
  }
  // The catalogue removal strips exactly the delta's Functions, FunctionApis, grants and design note 19.
  const strippedCatalogue = withoutPhase20Catalogue(catalogue);
  // 20-08: the strip also puts design note 8's clause back as it stood at the base.
  const expectedNotes = catalogue.designNotes.filter((note: string) => !note.startsWith(PHASE20_CONTRACT_DELTA.designNotePrefix));
  for (const entry of images.catalogue) if ("designNoteIndex" in entry) expectedNotes[entry.designNoteIndex] = entry.before;
  assert.deepEqual(strippedCatalogue.designNotes, expectedNotes, "PHASE20_CATALOGUE_REMOVAL_NOTES");
  assert.deepEqual(strippedCatalogue.functions.map((entry: JsonObject) => entry.id),
    catalogue.functions.map((entry: JsonObject) => entry.id).filter((id: string) => !PHASE20_CONTRACT_DELTA.functionIds.includes(id)), "PHASE20_CATALOGUE_REMOVAL_FUNCTIONS");
  // 20-08: and puts the moved Close Risk FunctionApi back at its base index.
  const expectedApis = catalogue.functionApis.map((entry: JsonObject) => entry.id).filter((id: string) => !PHASE20_CONTRACT_DELTA.functionApiIds.includes(id));
  for (const entry of images.catalogue) {
    if ("functionApiId" in entry && typeof entry.index === "number" && !expectedApis.includes(entry.functionApiId)) expectedApis.splice(entry.index, 0, entry.functionApiId);
  }
  assert.deepEqual(strippedCatalogue.functionApis.map((entry: JsonObject) => entry.id), expectedApis, "PHASE20_CATALOGUE_REMOVAL_FUNCTION_APIS");
  for (const role of strippedCatalogue.roles as JsonObject[]) {
    for (const ids of Object.values(PHASE20_CONTRACT_DELTA.roleGrants)) for (const id of ids) assert.equal(role.functionIds.includes(id), false, `PHASE20_GRANT_NOT_REMOVED_${role.id}_${id}`);
  }
  assert.deepEqual({ ...strippedCatalogue, designNotes: [], functions: [], functionApis: [], roles: [] },
    { ...catalogue, designNotes: [], functions: [], functionApis: [], roles: [] }, "PHASE20_CATALOGUE_REMOVAL_CHANGED_THE_CATALOGUE");
});

/*
 * 20-review BX-13: the strip restores 27 existing nodes whole and removes the delta's own keys, so no digest constrains
 * what Phase 20 put in them. Each is pinned here, positively, by its after-image's SHA-256 in
 * tests/fixtures/phase20-contract-after.json: every before-imaged node, every Phase 20 schema and path, every Phase 20
 * Function and FunctionApi, the before-imaged catalogue entries, design notes 8 and 19, and the two roles' Phase 20 grants.
 * The map is closed, so an unapproved edit to any of them, or a key added or dropped, fails here; an approved amendment
 * (docs/contract-gaps/phase-20-followup-amendment.md) regenerates the fixture with its own before-images. Close Risk's
 * move (record 1, "Close Risk's corrected description") is asserted literally, in both catalogue copies.
 */
test("BX-13: Phase 20's own contract content is pinned by its after-images, and Close Risk keeps its name and URL with the record's description", () => {
  /*
   * 21-07 Task 1 (form 7 (21); ruling 4): Phase 21 changes nodes this test pins (the queue's and its export's parameters),
   * so it reads the specification and the catalogue through the 21 strips, which restore them as Phase 20 left them;
   * phase20-contract-after.json is never regenerated (a closed delta's fixture is never edited).
   */
  // 22-03 Task 2 (form 7 (22)): Phase 22 modifies nodes too, so the 22 strips run innermost and restore the base first.
  const specification = withoutPhase21Specification(withoutPhase22Specification(parseJsonFile(path.join(repositoryDir, "docs/references/specification.json"), "PHASE20_AFTER_SPEC")));
  const catalogue = withoutPhase21Catalogue(withoutPhase22Catalogue(parseJsonFile(path.join(repositoryDir, "docs", "references", catalogueFilename), "PHASE20_AFTER_CATALOGUE")));
  const pinned = parseJsonFile(path.join(appDir, "tests", "fixtures", "phase20-contract-after.json"), "PHASE20_AFTER_IMAGES_PARSE") as {
    schemaVersion: number; specification: Record<string, string>; catalogue: Record<string, string>;
  };
  assert.equal(pinned.schemaVersion, 1, "PHASE20_AFTER_IMAGES_VERSION");
  const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
  const at = (pointer: string) => pointerTokens(pointer).reduce<unknown>((node, token) => (node as JsonObject | undefined)?.[token], specification);
  const escape = (key: string) => key.replace(/~/g, "~0").replace(/\//g, "~1");
  const delta = PHASE20_CONTRACT_DELTA;
  const images = phase20BeforeImages();
  const specPointers = [
    ...images.specification.map((entry) => entry.pointer),
    ...delta.schemas.map((key) => `/components/schemas/${key}`),
    ...delta.paths.map((key) => `/paths/${escape(key)}`),
  ];
  const served: Record<string, string> = {};
  for (const pointer of specPointers) {
    const node = at(pointer);
    assert.ok(node !== undefined, `PHASE20_AFTER_NODE_MISSING_${pointer}`);
    served[pointer] = digest(node);
  }
  assert.deepEqual(Object.keys(served), Object.keys(pinned.specification), "PHASE20_AFTER_SPECIFICATION_KEYS");
  for (const pointer of specPointers) assert.equal(served[pointer], pinned.specification[pointer], `PHASE20_AFTER_IMAGE_CHANGED ${pointer}`);
  const functionIds = [...delta.functionIds, ...images.catalogue.flatMap((entry) => ("functionId" in entry ? [entry.functionId] : []))];
  const servedCatalogue: Record<string, string> = {};
  for (const id of functionIds) servedCatalogue[`function:${id}`] = digest((catalogue.functions as JsonObject[]).find((entry) => entry.id === id));
  for (const id of delta.functionApiIds) servedCatalogue[`functionApi:${id}`] = digest((catalogue.functionApis as JsonObject[]).find((entry) => entry.id === id));
  for (const entry of images.catalogue) if ("designNoteIndex" in entry) servedCatalogue[`designNote:${entry.designNoteIndex}`] = digest(catalogue.designNotes[entry.designNoteIndex]);
  servedCatalogue[`designNote:${delta.designNoteIndex}`] = digest(catalogue.designNotes[delta.designNoteIndex]);
  for (const roleId of Object.keys(delta.roleGrants)) {
    const role = (catalogue.roles as JsonObject[]).find((entry) => entry.id === roleId) as JsonObject;
    servedCatalogue[`role:${roleId}`] = digest((role.functionIds as string[]).filter((id) => delta.functionIds.includes(id)));
  }
  assert.deepEqual(servedCatalogue, pinned.catalogue, "PHASE20_AFTER_CATALOGUE_CHANGED");
  // Close Risk's move, literally, in both catalogue copies: name and URL kept, its new Function, the record's description.
  const bootstrap = parseJsonFile(path.join(appDir, "src", "bootstrap", catalogueFilename), "PHASE20_AFTER_BOOTSTRAP_CATALOGUE");
  for (const [label, copy] of [["REFERENCE", catalogue], ["BOOTSTRAP", bootstrap]] as const) {
    const apis = copy.functionApis as JsonObject[];
    assert.deepEqual(apis.find((entry) => entry.id === "function.risk_register.post_release_api.api.01"), {
      id: "function.risk_register.post_release_api.api.01",
      name: "Close Risk",
      description: "Closes a released risk with a reason, recording who closed it and when; closure needs no completed treatment and ends tracking, reminders and decision reviews.",
      url: "POST:/api/v1/risks/{riskId}/close",
      functionId: "function.risk_register.post_release_api",
      sourceEntities: ["CsrmRisk"],
    }, `PHASE20_CLOSE_RISK_MOVED_${label}`);
    assert.equal(apis.some((entry) => entry.id === "function.risk_register.risk_details.api.05"), false, `PHASE20_CLOSE_RISK_LEFT_BEHIND_${label}`);
    assert.equal(apis.filter((entry) => entry.url === "POST:/api/v1/risks/{riskId}/close").length, 1, `PHASE20_CLOSE_RISK_URL_TWICE_${label}`);
  }
});

test("Phase 18's delta removal strips exactly its own keys and leaves every other key in place (form 7)", () => {
  const specification = parseJsonFile(path.join(repositoryDir, "docs/references/specification.json"), "PHASE18_DELTA_SPEC");
  const catalogue = parseJsonFile(path.join(repositoryDir, "docs", "references", catalogueFilename), "PHASE18_DELTA_CATALOGUE");
  // 18-04 modifies only keys an earlier delta restores whole; 18-06 enters the first entry, the released projection
  // AssessmentRiskListItem, which no earlier fixture restores (its parent AssessmentRiskListResponse is 17's).
  const images = phase18BeforeImages();
  // The Phase 18 code review amendment R4 (TS-01) enters the second: the AI decisions' 409, which no earlier delta
  // restores, gains ASSESSMENT_RISK_LIMIT as an inline response; its base value is the shared AssessmentConflict.
  assert.deepEqual(images.specification.map((entry) => [entry.pointer, entry.after]), [
    ["/components/schemas/AssessmentRiskListItem", "RiskResponse"],
    ["/paths/~1v1~1risk_assessments~1{assessmentId}~1ai_proposal_decisions/post/responses/409", "404"],
  ], "PHASE18_BEFORE_IMAGES_NOT_THIS_PLANS");
  assert.deepEqual(images.catalogue.map((entry) => entry.functionApiId), [], "PHASE18_CATALOGUE_BEFORE_IMAGES_NOT_THIS_PLANS");
  const frozen = JSON.stringify(specification);
  const stripped = withoutPhase18Specification(specification);
  assert.equal(JSON.stringify(specification), frozen, "PHASE18_REMOVAL_MUTATED_THE_SPECIFICATION");
  const schemas = stripped.components.schemas as JsonObject;
  for (const key of PHASE18_CONTRACT_DELTA.schemas) assert.equal(key in schemas, false, `PHASE18_SCHEMA_NOT_REMOVED_${key}`);
  // Every other key survives in its order, so a key the delta does not list still changes the digest.
  const kept = Object.keys(specification.components.schemas).filter((key) => !PHASE18_CONTRACT_DELTA.schemas.includes(key));
  assert.deepEqual(Object.keys(schemas), kept, "PHASE18_REMOVAL_MOVED_A_KEY");
  for (const key of PHASE18_CONTRACT_DELTA.paths) assert.equal(key in stripped.paths, false, `PHASE18_PATH_NOT_REMOVED_${key}`);
  assert.deepEqual(Object.keys(stripped.paths), Object.keys(specification.paths).filter((key) => !PHASE18_CONTRACT_DELTA.paths.includes(key)), "PHASE18_REMOVAL_MOVED_A_PATH");
  const unlisted = { ...specification, components: { ...specification.components, schemas: { ...specification.components.schemas, UnlistedPhase18Schema: { type: "string" } } } };
  assert.ok("UnlistedPhase18Schema" in withoutPhase18Specification(unlisted).components.schemas, "PHASE18_REMOVAL_DROPPED_AN_UNLISTED_KEY");
  // The modified keys an earlier delta owns stay for that delta: the 18 strip leaves them as they are.
  for (const key of ["AssessmentWorkflowErrorResponse", "QuestionnaireWorkflowErrorResponse", "AnalystAssessmentDetail"]) {
    assert.deepEqual(schemas[key], specification.components.schemas[key], `PHASE18_REMOVAL_CHANGED_${key}`);
  }
  // Those edits change no digest (the key is restored whole), so they are pinned here, positively: the analyst
  // detail's required riskTableMode references this delta's RiskTableMode (18-04 Task 3).
  const analystDetail = specification.components.schemas.AnalystAssessmentDetail as JsonObject;
  assert.deepEqual(analystDetail.properties.riskTableMode, { $ref: "#/components/schemas/RiskTableMode" }, "PHASE18_ANALYST_DETAIL_RISK_TABLE_MODE");
  assert.ok((analystDetail.required as string[]).includes("riskTableMode"), "PHASE18_ANALYST_DETAIL_RISK_TABLE_MODE_REQUIRED");
  // No Phase 18 Function exists before 18-07, so no note 18 yet: 17.2's note 17 stays the last.
  if (PHASE18_CONTRACT_DELTA.functionIds.length === 0) {
    assert.equal(catalogue.designNotes.some((note: string) => note.startsWith(PHASE18_CONTRACT_DELTA.designNotePrefix)), false, "PHASE18_NOTE_BEFORE_ITS_FUNCTION");
  } else {
    // From 18-07: design note 18 is the one Phase 18 note, the last, and names every Phase 18 Function (D-25).
    const note18 = catalogue.designNotes[PHASE18_CONTRACT_DELTA.designNoteIndex] as string;
    assert.ok(typeof note18 === "string" && note18.startsWith(PHASE18_CONTRACT_DELTA.designNotePrefix), "PHASE18_NOTE_18_PREFIX");
    assert.equal(withoutPhase20Catalogue(withoutPhase21Catalogue(withoutPhase22Catalogue(catalogue))).designNotes.length, PHASE18_CONTRACT_DELTA.designNoteIndex + 1, "PHASE18_NOTE_18_IS_LAST");
    assert.equal(catalogue.designNotes.filter((note: string) => note.startsWith(PHASE18_CONTRACT_DELTA.designNotePrefix)).length, 1, "PHASE18_ONE_NOTE");
    for (const id of PHASE18_CONTRACT_DELTA.functionIds) assert.ok(note18.includes(id), `PHASE18_NOTE_18_MISSING_${id}`);
  }
  // The catalogue removal strips exactly the delta's Functions, FunctionApis, grants and design note 18.
  const strippedCatalogue = withoutPhase18Catalogue(catalogue);
  assert.deepEqual(strippedCatalogue.designNotes, catalogue.designNotes.filter((note: string) => !note.startsWith(PHASE18_CONTRACT_DELTA.designNotePrefix)), "PHASE18_CATALOGUE_REMOVAL_NOTES");
  assert.deepEqual(strippedCatalogue.functions.map((entry: JsonObject) => entry.id),
    catalogue.functions.map((entry: JsonObject) => entry.id).filter((id: string) => !PHASE18_CONTRACT_DELTA.functionIds.includes(id)), "PHASE18_CATALOGUE_REMOVAL_FUNCTIONS");
  assert.deepEqual(strippedCatalogue.functionApis.map((entry: JsonObject) => entry.id),
    catalogue.functionApis.map((entry: JsonObject) => entry.id).filter((id: string) => !PHASE18_CONTRACT_DELTA.functionApiIds.includes(id)), "PHASE18_CATALOGUE_REMOVAL_FUNCTION_APIS");
  for (const role of strippedCatalogue.roles as JsonObject[]) {
    for (const ids of Object.values(PHASE18_CONTRACT_DELTA.roleGrants)) for (const id of ids) assert.equal(role.functionIds.includes(id), false, `PHASE18_GRANT_NOT_REMOVED_${role.id}_${id}`);
  }
  assert.deepEqual({ ...strippedCatalogue, designNotes: [], functions: [], functionApis: [], roles: [] },
    { ...catalogue, designNotes: [], functions: [], functionApis: [], roles: [] }, "PHASE18_CATALOGUE_REMOVAL_CHANGED_THE_CATALOGUE");
  // Phase 18 grants nothing to the Requestor birthright or the agent (D-25). Code review TS-12 (18-REVIEW.md): read off
  // the published catalogue's roles, never the delta's own constant, so a grant to any other role fails here. The
  // human Security Analyst holds every Phase 18 Function, and the agent and the Requestor are named so neither can go
  // missing from the catalogue unseen.
  const phase18Holders = (catalogue.roles as JsonObject[])
    .map((role) => [role.id as string, PHASE18_CONTRACT_DELTA.functionIds.filter((id) => (role.functionIds as string[]).includes(id))] as const)
    .filter(([, held]) => held.length > 0);
  assert.deepEqual(phase18Holders, [["role.security_analyst", [...PHASE18_CONTRACT_DELTA.functionIds]]], "PHASE18_GRANTS_BEYOND_THE_ANALYST");
  for (const roleId of ["role.security_analyst_agent", "role.requestor"]) {
    assert.ok((catalogue.roles as JsonObject[]).some((role) => role.id === roleId), `PHASE18_GRANT_CHECK_ROLE_MISSING_${roleId}`);
  }
});

/*
 * Code review TS-09 (17.2-REVIEW.md): 17.2's edits inside keys an earlier delta restores or strips whole change no
 * digest, so they are pinned here, positively: the analyst list's and export's two filters, and the properties 17.2
 * added to the four read schemas, each with its schema and its place in `required`.
 */
test("Phase 17.2's list and export filters and the read fields it added are published as approved (TS-09)", () => {
  const specification = parseJsonFile(path.join(repositoryDir, "docs/references/specification.json"), "PHASE17_2_PINS_SPEC");
  const rejected = "Any other value, a repeated parameter or an operator object is rejected with 400.";
  const assigned = "me reads only the assessments whose request's assigned analyst is the signed-in Security Analyst, as Strapi resolves them, never a query value.";
  const contestPoints = "open reads only the assessments with at least one open contest point.";
  for (const operationPath of ["/v1/risk_assessments", "/v1/risk_assessments/export"]) {
    const parameters = (specification.paths[operationPath]?.get?.parameters ?? []) as JsonObject[];
    for (const [name, value, sentence] of [["filters[assigned]", "me", assigned], ["filters[contestPoints]", "open", contestPoints]] as const) {
      const matching = parameters.filter((parameter) => parameter.name === name);
      assert.equal(matching.length, 1, `PHASE17_2_FILTER_MISSING_${operationPath}_${name}`);
      const [parameter] = matching;
      assert.equal(parameter.in, "query", `PHASE17_2_FILTER_IN_${operationPath}_${name}`);
      assert.notEqual(parameter.required, true, `PHASE17_2_FILTER_REQUIRED_${operationPath}_${name}`);
      assert.deepEqual(parameter.schema, { type: "string", enum: [value] }, `PHASE17_2_FILTER_SCHEMA_${operationPath}_${name}`);
      const description = String(parameter.description);
      for (const expected of [sentence, "Absent reads every assessment.", rejected]) {
        assert.ok(description.includes(expected), `PHASE17_2_FILTER_DESCRIPTION_${operationPath}_${name}: ${expected}`);
      }
      if (operationPath.endsWith("/export")) {
        assert.ok(description.includes("The export applies it exactly as the list does (ruling 21), so an export started from a filtered list holds exactly its rows."), `PHASE17_2_EXPORT_FILTER_PARITY_${name}`);
      }
    }
  }
  const count = (description: string) => ({ type: "integer", minimum: 0, description });
  const openCount = count("Phase 17.2 (D-16): how many of the assessment's contest points are open.");
  const pins: ReadonlyArray<readonly [string, string, unknown]> = [
    ["AssessmentSummary", "openContestPointCount", openCount],
    ["MyRiskAssessmentSummary", "openContestPointCount", openCount],
    ["MyRiskAssessmentSummary", "viewerAnsweredPointCount", count("Phase 17.2 (D-16): how many of the viewer's own contest points are answered and not yet resolved or withdrawn. Never a reason the assessment waits on the viewer: resolving is optional.")],
    ["AnalystAssessmentDetail", "contestPoints", { $ref: "#/components/schemas/ContestFacts", description: "Phase 17.2 (D-16): the assessment's contest points by status, in total, per target and per risk." }],
    ["AnalystAssessmentDetail", "viewerContestAnswer", { $ref: "#/components/schemas/ViewerContestAnswer" }],
    ["AnalystAssessmentDetail", "viewerContestActs", {
      anyOf: [{ $ref: "#/components/schemas/ViewerContestActs" }, { type: "null" }],
      description: "Phase 17.2 (D-19; ruling 16): null for an analyst who takes no part in the assessment; for one named risk owner or executive approver, or the requesting analyst, the raise and send back the participant detail serves, from the same decisions.",
    }],
    ["AnalystAssessmentDetail", "contestTargetVocabulary", {
      anyOf: [{ $ref: "#/components/schemas/ContestTargetVocabulary" }, { type: "null" }],
      description: "Phase 17.2 (D-04; 17.2-PLAN-CHECK ruling 31): the raise form's target vocabulary, built by the participant projection's own function; null exactly when viewerContestActs is null, for an analyst who takes no part. Strapi decides every raise against it.",
    }],
    ["ParticipantAssessmentDetail", "contestTargetVocabulary", { $ref: "#/components/schemas/ContestTargetVocabulary" }],
    ["ParticipantAssessmentDetail", "contestPoints", { $ref: "#/components/schemas/ContestFacts" }],
    ["ParticipantAssessmentDetail", "latestRoundOutcome", { anyOf: [{ $ref: "#/components/schemas/LatestRoundOutcome" }, { type: "null" }], description: "Phase 17.2: null until an acceptance round has closed." }],
    ["ParticipantAssessmentDetail", "viewerContestActs", { $ref: "#/components/schemas/ViewerContestActs" }],
  ];
  for (const [schemaName, property, expected] of pins) {
    const schema = specification.components.schemas[schemaName] as JsonObject;
    assert.ok(schema, `PHASE17_2_SCHEMA_MISSING_${schemaName}`);
    assert.deepEqual((schema.properties as JsonObject)[property], expected, `PHASE17_2_PROPERTY_${schemaName}.${property}`);
    assert.ok((schema.required as string[]).includes(property), `PHASE17_2_PROPERTY_NOT_REQUIRED_${schemaName}.${property}`);
  }
  for (const referenced of ["ContestFacts", "ViewerContestAnswer", "ViewerContestActs", "ContestTargetVocabulary", "LatestRoundOutcome"]) {
    assert.ok(specification.components.schemas[referenced], `PHASE17_2_REFERENCED_SCHEMA_MISSING_${referenced}`);
  }
});

test("Phase 17's delta removal strips exactly its own keys and restores each before-image in its base position (decision 4)", () => {
  const specification = parseJsonFile(path.join(repositoryDir, "docs/references/specification.json"), "PHASE17_DELTA_SPEC");
  const images = phase17BeforeImages();
  assert.deepEqual(images.specification.map((entry) => [entry.pointer, entry.after]), [
    ["/components/schemas/AssessmentWorkflowErrorResponse", "AiProposalDecisionResponse"],
    ["/components/schemas/QuestionnaireWorkflowErrorResponse", "AssessmentRatingSummaryResponse"],
    // 17-04: the people search's bound and description.
    ["/paths/~1v1~1users", "/v1/controls"],
    // 17-05: the history event's sourceKind gains nomination and response.
    ["/components/schemas/RiskHistoryEvent", "RiskHistoryChanges"],
    // 17-07: the detail union's participant branch, the risk list's two item branches, and the retired Requestor read.
    ["/components/schemas/AssessmentDetailGetResponse", "AssessmentDetailResponse"],
    ["/components/schemas/AssessmentRiskListResponse", "AssessmentRiskListItem"],
    ["/components/schemas/RequestorReleasedAssessmentDetail", "AnalystAssessmentDetail"],
    // 17-08: the list item's stage, and the two My operations' item, filters and restated text.
    ["/components/schemas/AssessmentSummary", "AssessmentAiProvenance"],
    ["/paths/~1v1~1my_risk_assessments", "/v1/my_risk_assessments/export"],
    ["/paths/~1v1~1my_risk_assessments~1export", "/v1/risk_assessments/{assessmentId}/release"],
    // 17-08 (RB-W2): the released export's description and 409 text, restated for participants.
    ["/paths/~1v1~1risk_assessments~1{assessmentId}~1export", "/v1/risk_assessments/export"],
    // 17-09: the analyst detail's six response stage fields.
    ["/components/schemas/AnalystAssessmentDetail", "AnalystRiskDetail"],
    // 17-10: the response step's skipped state, the participants holder in every holder enum and count, and the stage key.
    ["/components/schemas/AssessmentRequestLifecycleStep", "QuestionnaireGovernanceResponse"],
    ["/components/schemas/AssessmentRequestLifecycleNextAction", "AssessmentRequestLifecycleStep"],
    ["/components/schemas/MyRequestItem", "MyRequestListResponse"],
    ["/components/schemas/MyRequestHolderCounts", "MyRequestStatusSummary"],
    ["/paths/~1v1~1my_requests", "/v1/assessment_requests/export"],
    ["/paths/~1v1~1my_requests~1export", "/v1/my_requests"],
    // 17-14: the five schemas that name a risk AI operation or its adjustment codes widen with residual reassessment.
    ["/components/schemas/AiRun", "AiRunResponse"],
    ["/components/schemas/AiRunContextSummary", "AiRun"],
    ["/components/schemas/RiskProposalJob", "RiskProposalJobResponse"],
    ["/components/schemas/RiskAiRunFacts", "RiskAiOpenByRisk"],
    ["/components/schemas/RiskAiProposalItem", "RiskAiDecisionFacts"],
    // Phase 17 post-execution: the reinstatement's description names OWNER_IS_ASSIGNED_ANALYST (17-REVIEW BA-01).
    ["/paths/~1v1~1risk_assessments~1{assessmentId}~1risk_reinstatements", "/v1/risk_assessments/{assessmentId}/risk_withdrawals"],
    // Phase 17 post-execution: RiskAiAction.reason names every refusal of the editable guard (the pilot's open item 3b).
    ["/components/schemas/RiskAiAction", "RiskAiProposals"],
    // Phase 17 post-execution: the decision entry and the run summary describe residual reassessment runs (open item 5d).
    ["/components/schemas/AiProposalRunDecision", "AiProposalDecisionRequest"],
    ["/components/schemas/AiRunContextRiskProposals", "AiRunContextQuestionnaire"],
    // Phase 17 post-execution: the status summary's four holder counts (17-REVIEW BA-05; MyRequestItem is 17-10's above).
    ["/components/schemas/MyRequestStatusSummary", "MyRequestStatusSummaryResponse"],
  ], "PHASE17_BEFORE_IMAGES_NOT_THIS_PLANS");
  // 17-04: the two people-search FunctionApis' descriptions (D-65).
  assert.deepEqual(images.catalogue.map((entry) => entry.functionApiId), [
    "function.risk_assessment_requests.new_request.api.04",
    "function.risk_assessments.risk_assessment_details.api.11",
    // 17-08 (D-65; decision 12, extended): the widened reads and the My export, restated for participants.
    "function.risk_assessments.risk_assessment_details_read_only.api.01",
    "function.risk_assessments.risk_assessment_details_read_only.api.02",
    "function.risk_assessments.risk_assessment_details_read_only.api.03",
    "function.risk_assessments.my_risk_assessments.api.01",
    "function.risk_assessments.my_risk_assessments.api.02",
    "function.my_exports.list_export_api.api.03",
  ], "PHASE17_CATALOGUE_BEFORE_IMAGES_NOT_THIS_PLANS");
  const frozen = JSON.stringify(specification);
  const stripped = withoutPhase17Specification(specification);
  assert.equal(JSON.stringify(specification), frozen, "PHASE17_REMOVAL_MUTATED_THE_SPECIFICATION");
  const schemas = stripped.components.schemas as JsonObject;
  for (const key of PHASE17_CONTRACT_DELTA.schemas) assert.equal(key in schemas, false, `PHASE17_SCHEMA_NOT_REMOVED_${key}`);
  for (const entry of images.specification) {
    const tokens = pointerTokens(entry.pointer);
    const key = tokens[tokens.length - 1];
    const parent = tokens.slice(0, -1).reduce((value: JsonObject, token) => value[token] as JsonObject, stripped);
    const keys = Object.keys(parent);
    assert.deepEqual(parent[key], entry.before, `PHASE17_BEFORE_IMAGE_NOT_RESTORED_${key}`);
    assert.equal(keys[keys.indexOf(key) - 1], entry.after, `PHASE17_BEFORE_IMAGE_MOVED_${key}`);
  }
  // Each catalogue before-image is put back in place: looked up by its id in the restored list (TS-11), and found at the
  // position it holds among the FunctionApis the removal keeps, whatever order the new ones were added in.
  const catalogue = parseJsonFile(path.join(repositoryDir, "docs", "references", catalogueFilename), "PHASE17_DELTA_CATALOGUE");
  const restoredApis = withoutPhase17Catalogue(catalogue).functionApis as JsonObject[];
  const keptIds = (catalogue.functionApis as JsonObject[]).map((api) => api.id).filter((id) => !PHASE17_CONTRACT_DELTA.functionApiIds.includes(id));
  for (const entry of images.catalogue) {
    assert.ok(catalogue.functionApis.some((api: JsonObject) => api.id === entry.functionApiId), `PHASE17_CATALOGUE_KEY_MISSING_${entry.functionApiId}`);
    const restored = restoredApis.find((api) => api.id === entry.functionApiId);
    assert.deepEqual(restored, entry.before, `PHASE17_CATALOGUE_BEFORE_IMAGE_NOT_RESTORED_${entry.functionApiId}`);
    assert.equal(restoredApis.findIndex((api) => api.id === entry.functionApiId), keptIds.indexOf(entry.functionApiId), `PHASE17_CATALOGUE_BEFORE_IMAGE_MOVED_${entry.functionApiId}`);
  }
  // A key the delta does not list survives the removal, so it still changes the digest.
  const unlisted = { ...specification, components: { ...specification.components, schemas: { ...specification.components.schemas, UnlistedPhase17Schema: { type: "string" } } } };
  assert.ok("UnlistedPhase17Schema" in withoutPhase17Specification(unlisted).components.schemas, "PHASE17_REMOVAL_DROPPED_AN_UNLISTED_KEY");
  // A removed modified key is re-inserted directly after its anchor.
  const removed = { ...specification, components: { ...specification.components, schemas: withoutKeys(specification.components.schemas, ["QuestionnaireWorkflowErrorResponse"]) } };
  const reinserted = Object.keys(withoutPhase17Specification(removed).components.schemas);
  assert.equal(reinserted[reinserted.indexOf("QuestionnaireWorkflowErrorResponse") - 1], "AssessmentRatingSummaryResponse", "PHASE17_REINSERTED_OUT_OF_PLACE");
});

/* Phase 19.1 (D-35; docs/contract-gaps/phase-19.1-notifications.md "Operations, Function and Grants"): the catalogue's last note. */
const PHASE19_1_DESIGN_NOTE = "Phase 19.1 serves GET /api/v1/notifications, GET /api/v1/notifications/summary and POST /api/v1/notifications/read: each person's own in-app notifications, their unread count and their read marks (docs/contract-gaps/phase-19.1-notifications.md). Their FunctionApis sit in one API-only Function, function.notifications.notifications_api, granted to role.security_analyst and role.requestor and never to role.security_analyst_agent. Every call is scoped to the caller, and the policy refuses the service identity on all three whatever it holds (SERVICE_IDENTITY_REFUSED_OPERATIONS). CsrmNotification is the model extension for persisted workflow collaboration that design note 6 anticipates; only CSRM reads and writes it.";

const PHASE19_1_FUNCTION_APIS: ReadonlyArray<readonly [id: string, url: string]> = [
  ["function.notifications.notifications_api.api.01", "GET:/api/v1/notifications"],
  ["function.notifications.notifications_api.api.02", "GET:/api/v1/notifications/summary"],
  ["function.notifications.notifications_api.api.03", "POST:/api/v1/notifications/read"],
];

test("Phase 19.1 notifications are one API-only Function granted both ways to role.security_analyst and role.requestor, served at their three routes, and recorded in its own design note", () => {
  const authoritativePath = path.join(repositoryDir, "docs", "references", catalogueFilename);
  assert.equal(Buffer.compare(readFileSync(authoritativePath), readFileSync(path.join(appDir, "src", "bootstrap", catalogueFilename))), 0, "PHASE19_1_CATALOGUE_BYTE_DRIFT");
  const catalogue = parseJsonFile(authoritativePath, "PHASE19_1_CATALOGUE_PARSE");
  const functionId = "function.notifications.notifications_api";
  const functions = catalogue.functions.filter((entry: JsonObject) => entry.id === functionId);
  assert.equal(functions.length, 1, "PHASE19_1_FUNCTION_MISSING");
  assert.equal(functions[0].name, "Notifications API", "PHASE19_1_FUNCTION_NAME");
  assert.equal("menuPath" in functions[0], false, "PHASE19_1_MENU_PATH");
  assert.match(functions[0].description, /This API-only Function intentionally has no menuPath\.$/, "PHASE19_1_FUNCTION_DESCRIPTION");
  assert.deepEqual(functions[0].roleIds, ["role.security_analyst", "role.requestor"], "PHASE19_1_ROLE_IDS");
  assert.deepEqual(functions[0].functionApiIds, PHASE19_1_FUNCTION_APIS.map(([id]) => id), "PHASE19_1_FUNCTION_APIS");
  // Granted on both sides, because the bootstrap seeds a Role from its own functionIds; never to the agent or IAM.
  for (const role of catalogue.roles) {
    assert.equal(role.functionIds.includes(functionId), functions[0].roleIds.includes(role.id), `PHASE19_1_ROLE_GRANT_${role.id}`);
  }
  const inventory = parseJsonFile(path.join(repositoryDir, "docs", "references", "served-operations.json"), "PHASE19_1_INVENTORY_PARSE");
  for (const [id, url] of PHASE19_1_FUNCTION_APIS) {
    const apis = catalogue.functionApis.filter((entry: JsonObject) => entry.url === url);
    assert.deepEqual(apis.map((entry: JsonObject) => [entry.id, entry.functionId]), [[id, functionId]], `PHASE19_1_FUNCTION_API_${url}`);
    const served = inventory.served.filter((row: JsonObject) => row.catalogueUrl === url);
    assert.equal(served.length, 1, `PHASE19_1_NOT_SERVED_${url}`);
    assert.deepEqual(served[0].functionApiIds, [id], `PHASE19_1_SERVED_FUNCTION_API_${url}`);
    assert.equal(served[0].policyConfig?.requireNotificationScope, true, `PHASE19_1_SERVED_WITHOUT_SCOPE_${url}`);
    assert.ok(effectiveOperations(catalogue, "role.requestor").has(url), `PHASE19_1_REQUESTOR_GRANT_${url}`);
    assert.ok(effectiveOperations(catalogue, "role.security_analyst").has(url), `PHASE19_1_ANALYST_GRANT_${url}`);
    assert.ok(!effectiveOperations(catalogue, "role.security_analyst_agent").has(url), `PHASE19_1_AGENT_GRANT_${url}`);
  }
  // Exactly one Phase 19.1 note, at its own index, with its text; a later phase appends after it.
  const notes = catalogue.designNotes.filter((note: string) => note.startsWith("Phase 19.1 "));
  assert.equal(notes.length, 1, "PHASE19_1_DESIGN_NOTE_COUNT");
  assert.equal(catalogue.designNotes[14], PHASE19_1_DESIGN_NOTE, "PHASE19_1_DESIGN_NOTE_INDEX");
  assert.equal(catalogue.designNotes[13], PHASE19_DESIGN_NOTE, "PHASE19_DESIGN_NOTE_INDEX");
});

/*
 * Phase 17 (17-05; D-17, D-64; docs/contract-gaps/phase-17-participant-read.md "Separation of Duties"): risk owner
 * nomination is one API-only Function granted both ways to role.security_analyst alone, served once on the shared
 * bearer, and recorded in design note 15, the catalogue's Phase 17 note.
 */
test("Phase 17 risk owner nomination is one API-only Function granted both ways to role.security_analyst only, served on the shared bearer, and recorded in design note 15", () => {
  const authoritativePath = path.join(repositoryDir, "docs", "references", catalogueFilename);
  assert.equal(Buffer.compare(readFileSync(authoritativePath), readFileSync(path.join(appDir, "src", "bootstrap", catalogueFilename))), 0, "PHASE17_CATALOGUE_BYTE_DRIFT");
  const catalogue = parseJsonFile(authoritativePath, "PHASE17_CATALOGUE_PARSE");
  const functionId = "function.risk_owners.nomination_api";
  const apiId = `${functionId}.api.01`;
  const url = "PUT:/api/v1/risk_assessments/{assessmentId}/risk_owners";
  const functions = catalogue.functions.filter((entry: JsonObject) => entry.id === functionId);
  assert.equal(functions.length, 1, "PHASE17_NOMINATION_FUNCTION_MISSING");
  assert.equal(functions[0].name, "Risk Owner Nomination API", "PHASE17_NOMINATION_FUNCTION_NAME");
  assert.equal("menuPath" in functions[0], false, "PHASE17_NOMINATION_MENU_PATH");
  assert.equal(functions[0].description, "Lets a human Security Analyst name the risk owner of one or more risks of an assessment. This API-only Function intentionally has no menuPath.", "PHASE17_NOMINATION_FUNCTION_DESCRIPTION");
  assert.deepEqual(functions[0].roleIds, ["role.security_analyst"], "PHASE17_NOMINATION_ROLE_IDS");
  assert.deepEqual(functions[0].functionApiIds, [apiId], "PHASE17_NOMINATION_FUNCTION_APIS");
  // Granted on both sides, because the bootstrap seeds a Role from its own functionIds; never to the agent.
  for (const role of catalogue.roles) {
    assert.equal(role.functionIds.includes(functionId), role.id === "role.security_analyst", `PHASE17_NOMINATION_ROLE_GRANT_${role.id}`);
  }
  const apis = catalogue.functionApis.filter((entry: JsonObject) => entry.url === url);
  assert.deepEqual(apis.map((entry: JsonObject) => [entry.id, entry.functionId, entry.name]), [[apiId, functionId, "Nominate Risk Owners"]], "PHASE17_NOMINATION_FUNCTION_API");
  assert.ok(effectiveOperations(catalogue, "role.security_analyst").has(url), "PHASE17_NOMINATION_ANALYST_GRANT");
  assert.ok(!effectiveOperations(catalogue, "role.security_analyst_agent").has(url), "PHASE17_NOMINATION_AGENT_GRANT");
  assert.ok(!effectiveOperations(catalogue, "role.requestor").has(url), "PHASE17_NOMINATION_REQUESTOR_GRANT");
  // Served once, on the shared bearer, through the operation the policy compares.
  const inventory = parseJsonFile(path.join(repositoryDir, "docs", "references", "served-operations.json"), "PHASE17_INVENTORY_PARSE");
  const served = inventory.served.filter((row: JsonObject) => row.catalogueUrl === url);
  assert.equal(served.length, 1, "PHASE17_NOMINATION_NOT_SERVED");
  assert.deepEqual([served[0].method, served[0].path, served[0].authStrategies, served[0].policyOperation, served[0].functionApiIds, served[0].specOperationId],
    ["PUT", "/api/v1/risk_assessments/:assessmentId/risk_owners", ["idambox-keycloak"], url, [apiId], "risk-owners/nominate-risk-owners"], "PHASE17_NOMINATION_SERVED_ROW");
  const specification = parseJsonFile(path.join(repositoryDir, "docs/references/specification.json"), "PHASE17_NOMINATION_SPEC");
  const operation = specification.paths["/v1/risk_assessments/{assessmentId}/risk_owners"]?.put;
  assert.deepEqual(operation?.security, [{ idamboxKeycloakBearer: [] }], "PHASE17_NOMINATION_BEARER");
  assert.deepEqual(operation?.parameters, [{ $ref: "#/components/parameters/AssessmentId" }], "PHASE17_NOMINATION_PARAMETER");
  // Exactly one Phase 17 note, at index 15 after Phase 19.1's.
  const notes = catalogue.designNotes.filter((note: string) => note.startsWith("Phase 17 "));
  assert.equal(notes.length, 1, "PHASE17_DESIGN_NOTE_COUNT");
  assert.equal(withoutPhase17_1Catalogue(withoutPhase17_2Catalogue(withoutPhase18Catalogue(withoutPhase20Catalogue(withoutPhase21Catalogue(withoutPhase22Catalogue(catalogue)))))).designNotes.length, 16, "PHASE17_DESIGN_NOTE_LENGTH");
  assert.ok(catalogue.designNotes[15].startsWith("Phase 17 ") && catalogue.designNotes[15].includes(functionId), "PHASE17_DESIGN_NOTE_INDEX");
  assert.equal(catalogue.designNotes[14], PHASE19_1_DESIGN_NOTE, "PHASE19_1_DESIGN_NOTE_KEPT");
});

/*
 * Phase 17 (17-09; D-09, D-12, D-64; docs/contract-gaps/phase-17-response-rounds.md "Operations, Functions, Reasons and
 * Bounds"): response round control is one API-only Function granted both ways to role.security_analyst alone, its two
 * operations served once each on the shared bearer, published with it, and named in design note 15.
 */
test("Phase 17 response round control is one API-only Function granted both ways to role.security_analyst only, served on the shared bearer, and named in design note 15", () => {
  const authoritativePath = path.join(repositoryDir, "docs", "references", catalogueFilename);
  assert.equal(Buffer.compare(readFileSync(authoritativePath), readFileSync(path.join(appDir, "src", "bootstrap", catalogueFilename))), 0, "PHASE17_ROUNDS_CATALOGUE_BYTE_DRIFT");
  const catalogue = parseJsonFile(authoritativePath, "PHASE17_ROUNDS_CATALOGUE_PARSE");
  const functionId = "function.response_rounds.manage_api";
  const apis: ReadonlyArray<readonly [id: string, name: string, url: string, path: string, specPath: string, operationId: string]> = [
    [`${functionId}.api.01`, "Release Assessment For Response", "POST:/api/v1/risk_assessments/{assessmentId}/response_rounds",
      "/api/v1/risk_assessments/:assessmentId/response_rounds", "/v1/risk_assessments/{assessmentId}/response_rounds", "response-rounds/open-response-round"],
    [`${functionId}.api.02`, "Close Response Round", "POST:/api/v1/risk_assessments/{assessmentId}/response_rounds/{roundNumber}/close",
      "/api/v1/risk_assessments/:assessmentId/response_rounds/:roundNumber/close", "/v1/risk_assessments/{assessmentId}/response_rounds/{roundNumber}/close", "response-rounds/close-response-round"],
  ];
  const functions = catalogue.functions.filter((entry: JsonObject) => entry.id === functionId);
  assert.equal(functions.length, 1, "PHASE17_ROUNDS_FUNCTION_MISSING");
  assert.equal(functions[0].name, "Response Round Management API", "PHASE17_ROUNDS_FUNCTION_NAME");
  assert.equal("menuPath" in functions[0], false, "PHASE17_ROUNDS_MENU_PATH");
  assert.match(functions[0].description, /This API-only Function intentionally has no menuPath\.$/, "PHASE17_ROUNDS_FUNCTION_DESCRIPTION");
  assert.deepEqual(functions[0].roleIds, ["role.security_analyst"], "PHASE17_ROUNDS_ROLE_IDS");
  assert.deepEqual(functions[0].functionApiIds, apis.map(([id]) => id), "PHASE17_ROUNDS_FUNCTION_APIS");
  for (const role of catalogue.roles) {
    assert.equal(role.functionIds.includes(functionId), role.id === "role.security_analyst", `PHASE17_ROUNDS_ROLE_GRANT_${role.id}`);
  }
  const inventory = parseJsonFile(path.join(repositoryDir, "docs", "references", "served-operations.json"), "PHASE17_ROUNDS_INVENTORY_PARSE");
  const specification = parseJsonFile(path.join(repositoryDir, "docs/references/specification.json"), "PHASE17_ROUNDS_SPEC");
  for (const [id, name, url, routePath, specPath, operationId] of apis) {
    const entries = catalogue.functionApis.filter((entry: JsonObject) => entry.url === url);
    assert.deepEqual(entries.map((entry: JsonObject) => [entry.id, entry.functionId, entry.name]), [[id, functionId, name]], `PHASE17_ROUNDS_FUNCTION_API_${url}`);
    assert.ok(effectiveOperations(catalogue, "role.security_analyst").has(url), `PHASE17_ROUNDS_ANALYST_GRANT_${url}`);
    assert.ok(!effectiveOperations(catalogue, "role.security_analyst_agent").has(url), `PHASE17_ROUNDS_AGENT_GRANT_${url}`);
    assert.ok(!effectiveOperations(catalogue, "role.requestor").has(url), `PHASE17_ROUNDS_REQUESTOR_GRANT_${url}`);
    const served = inventory.served.filter((row: JsonObject) => row.catalogueUrl === url);
    assert.equal(served.length, 1, `PHASE17_ROUNDS_NOT_SERVED_${url}`);
    assert.deepEqual([served[0].method, served[0].path, served[0].authStrategies, served[0].policyOperation, served[0].functionApiIds, served[0].specOperationId],
      ["POST", routePath, ["idambox-keycloak"], url, [id], operationId], `PHASE17_ROUNDS_SERVED_ROW_${url}`);
    const operation = specification.paths[specPath]?.post;
    assert.equal(operation?.operationId, operationId, `PHASE17_ROUNDS_OPERATION_${url}`);
    assert.deepEqual(operation?.security, [{ idamboxKeycloakBearer: [] }], `PHASE17_ROUNDS_BEARER_${url}`);
    assert.deepEqual(operation?.parameters?.[0], { $ref: "#/components/parameters/AssessmentId" }, `PHASE17_ROUNDS_PARAMETER_${url}`);
  }
  assert.ok(catalogue.designNotes[15].startsWith("Phase 17 ") && catalogue.designNotes[15].includes(functionId), "PHASE17_ROUNDS_DESIGN_NOTE");
  assert.equal(withoutPhase17_1Catalogue(withoutPhase17_2Catalogue(withoutPhase18Catalogue(withoutPhase20Catalogue(withoutPhase21Catalogue(withoutPhase22Catalogue(catalogue)))))).designNotes.length, 16, "PHASE17_ROUNDS_DESIGN_NOTE_LENGTH");
});

/*
 * Phase 17 (17-11; D-02, D-32, D-36, D-64; docs/contract-gaps/phase-17-response-rounds.md "Operations, Functions,
 * Reasons and Bounds"): the rounds read is one API-only Function granted both ways to role.security_analyst and
 * role.requestor, and the participant's own response one granted both ways to role.requestor alone; neither reaches the
 * agent. Their four operations are served once each on the shared bearer, published with it, and named in note 15.
 */
const PHASE17_RESPONSE_FUNCTIONS: ReadonlyArray<{
  functionId: string;
  name: string;
  roleIds: readonly string[];
  apis: ReadonlyArray<readonly [id: string, name: string, method: string, url: string, path: string, specPath: string, operationId: string]>;
}> = [
  {
    functionId: "function.response_rounds.read_api",
    name: "Response Rounds Read API",
    roleIds: ["role.security_analyst", "role.requestor"],
    apis: [["function.response_rounds.read_api.api.01", "List Response Rounds", "GET", "GET:/api/v1/risk_assessments/{assessmentId}/response_rounds",
      "/api/v1/risk_assessments/:assessmentId/response_rounds", "/v1/risk_assessments/{assessmentId}/response_rounds", "response-rounds/list-response-rounds"]],
  },
  {
    functionId: "function.response_rounds.my_response_api",
    name: "My Response API",
    roleIds: ["role.requestor"],
    apis: [
      ["function.response_rounds.my_response_api.api.01", "Get My Response", "GET", "GET:/api/v1/risk_assessments/{assessmentId}/my_response",
        "/api/v1/risk_assessments/:assessmentId/my_response", "/v1/risk_assessments/{assessmentId}/my_response", "response-rounds/get-my-response"],
      ["function.response_rounds.my_response_api.api.02", "Save My Response", "PUT", "PUT:/api/v1/risk_assessments/{assessmentId}/my_response",
        "/api/v1/risk_assessments/:assessmentId/my_response", "/v1/risk_assessments/{assessmentId}/my_response", "response-rounds/save-my-response"],
      ["function.response_rounds.my_response_api.api.03", "Submit My Response", "POST", "POST:/api/v1/risk_assessments/{assessmentId}/my_response/submit",
        "/api/v1/risk_assessments/:assessmentId/my_response/submit", "/v1/risk_assessments/{assessmentId}/my_response/submit", "response-rounds/submit-my-response"],
    ],
  },
];

test("Phase 17 responses are two API-only Functions, the rounds read granted both ways to role.security_analyst and role.requestor and the own response to role.requestor only, served on the shared bearer, and named in design note 15", () => {
  const authoritativePath = path.join(repositoryDir, "docs", "references", catalogueFilename);
  assert.equal(Buffer.compare(readFileSync(authoritativePath), readFileSync(path.join(appDir, "src", "bootstrap", catalogueFilename))), 0, "PHASE17_RESPONSES_CATALOGUE_BYTE_DRIFT");
  const catalogue = parseJsonFile(authoritativePath, "PHASE17_RESPONSES_CATALOGUE_PARSE");
  const inventory = parseJsonFile(path.join(repositoryDir, "docs", "references", "served-operations.json"), "PHASE17_RESPONSES_INVENTORY_PARSE");
  const specification = parseJsonFile(path.join(repositoryDir, "docs/references/specification.json"), "PHASE17_RESPONSES_SPEC");
  for (const { functionId, name, roleIds, apis } of PHASE17_RESPONSE_FUNCTIONS) {
    const functions = catalogue.functions.filter((entry: JsonObject) => entry.id === functionId);
    assert.equal(functions.length, 1, `PHASE17_RESPONSES_FUNCTION_MISSING_${functionId}`);
    assert.equal(functions[0].name, name, `PHASE17_RESPONSES_FUNCTION_NAME_${functionId}`);
    assert.equal("menuPath" in functions[0], false, `PHASE17_RESPONSES_MENU_PATH_${functionId}`);
    assert.match(functions[0].description, /This API-only Function intentionally has no menuPath\.$/, `PHASE17_RESPONSES_FUNCTION_DESCRIPTION_${functionId}`);
    assert.deepEqual(functions[0].roleIds, roleIds, `PHASE17_RESPONSES_ROLE_IDS_${functionId}`);
    assert.deepEqual(functions[0].functionApiIds, apis.map(([id]) => id), `PHASE17_RESPONSES_FUNCTION_APIS_${functionId}`);
    // Granted on both sides, because the bootstrap seeds a Role from its own functionIds; never to the agent.
    for (const role of catalogue.roles) {
      assert.equal(role.functionIds.includes(functionId), roleIds.includes(role.id), `PHASE17_RESPONSES_ROLE_GRANT_${functionId}_${role.id}`);
    }
    for (const [id, apiName, method, url, routePath, specPath, operationId] of apis) {
      const entries = catalogue.functionApis.filter((entry: JsonObject) => entry.url === url);
      assert.deepEqual(entries.map((entry: JsonObject) => [entry.id, entry.functionId, entry.name]), [[id, functionId, apiName]], `PHASE17_RESPONSES_FUNCTION_API_${url}`);
      for (const roleId of ["role.security_analyst", "role.requestor"]) {
        assert.equal(effectiveOperations(catalogue, roleId).has(url), roleIds.includes(roleId), `PHASE17_RESPONSES_GRANT_${roleId}_${url}`);
      }
      assert.ok(!effectiveOperations(catalogue, "role.security_analyst_agent").has(url), `PHASE17_RESPONSES_AGENT_GRANT_${url}`);
      const served = inventory.served.filter((row: JsonObject) => row.catalogueUrl === url);
      assert.equal(served.length, 1, `PHASE17_RESPONSES_NOT_SERVED_${url}`);
      assert.deepEqual([served[0].method, served[0].path, served[0].authStrategies, served[0].policyOperation, served[0].functionApiIds, served[0].specOperationId],
        [method, routePath, ["idambox-keycloak"], url, [id], operationId], `PHASE17_RESPONSES_SERVED_ROW_${url}`);
      const operation = specification.paths[specPath]?.[method.toLowerCase()];
      assert.equal(operation?.operationId, operationId, `PHASE17_RESPONSES_OPERATION_${url}`);
      assert.deepEqual(operation?.security, [{ idamboxKeycloakBearer: [] }], `PHASE17_RESPONSES_BEARER_${url}`);
      assert.deepEqual(operation?.parameters, [{ $ref: "#/components/parameters/AssessmentId" }], `PHASE17_RESPONSES_PARAMETER_${url}`);
    }
    assert.ok(catalogue.designNotes[15].startsWith("Phase 17 ") && catalogue.designNotes[15].includes(functionId), `PHASE17_RESPONSES_DESIGN_NOTE_${functionId}`);
  }
  assert.equal(withoutPhase17_1Catalogue(withoutPhase17_2Catalogue(withoutPhase18Catalogue(withoutPhase20Catalogue(withoutPhase21Catalogue(withoutPhase22Catalogue(catalogue)))))).designNotes.length, 16, "PHASE17_RESPONSES_DESIGN_NOTE_LENGTH");
});

/*
 * Phase 17 (17-13; D-02, D-38, D-64; docs/contract-gaps/phase-17-response-rounds.md "Operations, Functions, Reasons and
 * Bounds"): the response decisions are one API-only Function granted both ways to role.security_analyst alone, never
 * to the agent or the Requestor, its one operation served once on the shared bearer, published with it, and named in
 * design note 15.
 */
test("Phase 17 response decisions are one API-only Function granted both ways to role.security_analyst only, served on the shared bearer, and named in design note 15", () => {
  const authoritativePath = path.join(repositoryDir, "docs", "references", catalogueFilename);
  assert.equal(Buffer.compare(readFileSync(authoritativePath), readFileSync(path.join(appDir, "src", "bootstrap", catalogueFilename))), 0, "PHASE17_DECISIONS_CATALOGUE_BYTE_DRIFT");
  const catalogue = parseJsonFile(authoritativePath, "PHASE17_DECISIONS_CATALOGUE_PARSE");
  const inventory = parseJsonFile(path.join(repositoryDir, "docs", "references", "served-operations.json"), "PHASE17_DECISIONS_INVENTORY_PARSE");
  const specification = parseJsonFile(path.join(repositoryDir, "docs/references/specification.json"), "PHASE17_DECISIONS_SPEC");
  const functionId = "function.response_rounds.decide_api";
  const id = `${functionId}.api.01`;
  const url = "POST:/api/v1/risk_assessments/{assessmentId}/response_decisions";
  const functions = catalogue.functions.filter((entry: JsonObject) => entry.id === functionId);
  assert.equal(functions.length, 1, "PHASE17_DECISIONS_FUNCTION_MISSING");
  assert.equal(functions[0].name, "Response Decisions API", "PHASE17_DECISIONS_FUNCTION_NAME");
  assert.equal("menuPath" in functions[0], false, "PHASE17_DECISIONS_MENU_PATH");
  assert.match(functions[0].description, /This API-only Function intentionally has no menuPath\.$/, "PHASE17_DECISIONS_FUNCTION_DESCRIPTION");
  assert.deepEqual(functions[0].roleIds, ["role.security_analyst"], "PHASE17_DECISIONS_ROLE_IDS");
  assert.deepEqual(functions[0].functionApiIds, [id], "PHASE17_DECISIONS_FUNCTION_APIS");
  // Granted on both sides, because the bootstrap seeds a Role from its own functionIds; never to the agent.
  for (const role of catalogue.roles) {
    assert.equal(role.functionIds.includes(functionId), role.id === "role.security_analyst", `PHASE17_DECISIONS_ROLE_GRANT_${role.id}`);
  }
  const entries = catalogue.functionApis.filter((entry: JsonObject) => entry.url === url);
  assert.deepEqual(entries.map((entry: JsonObject) => [entry.id, entry.functionId, entry.name]), [[id, functionId, "Decide Response Items"]], "PHASE17_DECISIONS_FUNCTION_API");
  assert.ok(effectiveOperations(catalogue, "role.security_analyst").has(url), "PHASE17_DECISIONS_ANALYST_GRANT");
  assert.ok(!effectiveOperations(catalogue, "role.security_analyst_agent").has(url), "PHASE17_DECISIONS_AGENT_GRANT");
  assert.ok(!effectiveOperations(catalogue, "role.requestor").has(url), "PHASE17_DECISIONS_REQUESTOR_GRANT");
  const served = inventory.served.filter((row: JsonObject) => row.catalogueUrl === url);
  assert.equal(served.length, 1, "PHASE17_DECISIONS_NOT_SERVED");
  assert.deepEqual([served[0].method, served[0].path, served[0].authStrategies, served[0].policyOperation, served[0].functionApiIds, served[0].specOperationId],
    ["POST", "/api/v1/risk_assessments/:assessmentId/response_decisions", ["idambox-keycloak"], url, [id], "response-rounds/decide-response-items"], "PHASE17_DECISIONS_SERVED_ROW");
  const operation = specification.paths["/v1/risk_assessments/{assessmentId}/response_decisions"]?.post;
  assert.equal(operation?.operationId, "response-rounds/decide-response-items", "PHASE17_DECISIONS_OPERATION");
  assert.deepEqual(operation?.security, [{ idamboxKeycloakBearer: [] }], "PHASE17_DECISIONS_BEARER");
  assert.deepEqual(operation?.parameters, [{ $ref: "#/components/parameters/AssessmentId" }], "PHASE17_DECISIONS_PARAMETER");
  assert.ok(catalogue.designNotes[15].startsWith("Phase 17 ") && catalogue.designNotes[15].includes(functionId), "PHASE17_DECISIONS_DESIGN_NOTE");
  assert.equal(withoutPhase17_1Catalogue(withoutPhase17_2Catalogue(withoutPhase18Catalogue(withoutPhase20Catalogue(withoutPhase21Catalogue(withoutPhase22Catalogue(catalogue)))))).designNotes.length, 16, "PHASE17_DECISIONS_DESIGN_NOTE_LENGTH");
});

/*
 * Phase 17 (17-14; D-02, D-46, D-64; docs/contract-gaps/phase-17-response-rounds.md "Residual Reassessment"): residual
 * reassessment is one API-only Function in the risk AI proposal family, granted both ways to role.security_analyst
 * alone, never to the agent or the Requestor, its one operation served once on the shared bearer, published with it,
 * and named in design note 15.
 */
test("Phase 17 residual reassessment is one API-only Function granted both ways to role.security_analyst only, served on the shared bearer, and named in design note 15", () => {
  const authoritativePath = path.join(repositoryDir, "docs", "references", catalogueFilename);
  assert.equal(Buffer.compare(readFileSync(authoritativePath), readFileSync(path.join(appDir, "src", "bootstrap", catalogueFilename))), 0, "PHASE17_RESIDUAL_CATALOGUE_BYTE_DRIFT");
  const catalogue = parseJsonFile(authoritativePath, "PHASE17_RESIDUAL_CATALOGUE_PARSE");
  const inventory = parseJsonFile(path.join(repositoryDir, "docs", "references", "served-operations.json"), "PHASE17_RESIDUAL_INVENTORY_PARSE");
  const specification = parseJsonFile(path.join(repositoryDir, "docs/references/specification.json"), "PHASE17_RESIDUAL_SPEC");
  const functionId = "function.risk_ai_proposals.residual_reassessment_api";
  const id = `${functionId}.api.01`;
  const url = "POST:/api/v1/risk_assessments/{assessmentId}/residual_reassessments";
  const functions = catalogue.functions.filter((entry: JsonObject) => entry.id === functionId);
  assert.equal(functions.length, 1, "PHASE17_RESIDUAL_FUNCTION_MISSING");
  assert.equal(functions[0].name, "Residual Reassessment API", "PHASE17_RESIDUAL_FUNCTION_NAME");
  assert.equal("menuPath" in functions[0], false, "PHASE17_RESIDUAL_MENU_PATH");
  assert.match(functions[0].description, /This API-only Function intentionally has no menuPath\.$/, "PHASE17_RESIDUAL_FUNCTION_DESCRIPTION");
  assert.deepEqual(functions[0].roleIds, ["role.security_analyst"], "PHASE17_RESIDUAL_ROLE_IDS");
  assert.deepEqual(functions[0].functionApiIds, [id], "PHASE17_RESIDUAL_FUNCTION_APIS");
  // Granted on both sides, because the bootstrap seeds a Role from its own functionIds; never to the agent.
  for (const role of catalogue.roles) {
    assert.equal(role.functionIds.includes(functionId), role.id === "role.security_analyst", `PHASE17_RESIDUAL_ROLE_GRANT_${role.id}`);
  }
  const entries = catalogue.functionApis.filter((entry: JsonObject) => entry.url === url);
  assert.deepEqual(entries.map((entry: JsonObject) => [entry.id, entry.functionId, entry.name]), [[id, functionId, "Start Residual Reassessment"]], "PHASE17_RESIDUAL_FUNCTION_API");
  assert.ok(effectiveOperations(catalogue, "role.security_analyst").has(url), "PHASE17_RESIDUAL_ANALYST_GRANT");
  assert.ok(!effectiveOperations(catalogue, "role.security_analyst_agent").has(url), "PHASE17_RESIDUAL_AGENT_GRANT");
  assert.ok(!effectiveOperations(catalogue, "role.requestor").has(url), "PHASE17_RESIDUAL_REQUESTOR_GRANT");
  const served = inventory.served.filter((row: JsonObject) => row.catalogueUrl === url);
  assert.equal(served.length, 1, "PHASE17_RESIDUAL_NOT_SERVED");
  assert.deepEqual([served[0].method, served[0].path, served[0].authStrategies, served[0].policyOperation, served[0].functionApiIds, served[0].specOperationId],
    ["POST", "/api/v1/risk_assessments/:assessmentId/residual_reassessments", ["idambox-keycloak"], url, [id], "risk-ai-proposals/start-residual-reassessment"], "PHASE17_RESIDUAL_SERVED_ROW");
  const operation = specification.paths["/v1/risk_assessments/{assessmentId}/residual_reassessments"]?.post;
  assert.equal(operation?.operationId, "risk-ai-proposals/start-residual-reassessment", "PHASE17_RESIDUAL_OPERATION");
  assert.deepEqual(operation?.security, [{ idamboxKeycloakBearer: [] }], "PHASE17_RESIDUAL_BEARER");
  assert.deepEqual(operation?.parameters, [{ $ref: "#/components/parameters/AssessmentId" }], "PHASE17_RESIDUAL_PARAMETER");
  assert.equal(operation?.responses?.["202"]?.content?.["application/json"]?.schema?.$ref, "#/components/schemas/RiskProposalJobResponse", "PHASE17_RESIDUAL_RESPONSE");
  // The operation widens the five schemas that name a risk AI operation or its adjustment codes, and the item's new key is optional.
  const schemas = specification.components.schemas;
  for (const name of ["AiRun", "AiRunContextSummary", "RiskProposalJob", "RiskAiRunFacts"]) {
    assert.ok(schemas[name].properties.operation.enum.includes("residual-reassessment"), `PHASE17_RESIDUAL_OPERATION_ENUM_${name}`);
  }
  assert.deepEqual(schemas.RiskAiRunFacts.properties.adjustments.items.properties.code.enum.slice(-2), ["no-change", "residual-above-inherent-dropped"], "PHASE17_RESIDUAL_ADJUSTMENT_CODE");
  assert.equal(schemas.RiskAiProposalItem.required.includes("plannedControlsCounted"), false, "PHASE17_RESIDUAL_PLANNED_CONTROLS_OPTIONAL");
  assert.equal(schemas.RiskAiProposalItem.properties.plannedControlsCounted.maxItems, 100, "PHASE17_RESIDUAL_PLANNED_CONTROLS_BOUND");
  // 17-16 (the execution amendment of 2026-11-07): the rationale's cited controls, optional and at most 100.
  assert.equal(schemas.RiskAiProposalItem.required.includes("citedControls"), false, "PHASE17_RESIDUAL_CITED_CONTROLS_OPTIONAL");
  assert.equal(schemas.RiskAiProposalItem.properties.citedControls?.maxItems, 100, "PHASE17_RESIDUAL_CITED_CONTROLS_BOUND");
  assert.ok(catalogue.designNotes[15].startsWith("Phase 17 ") && catalogue.designNotes[15].includes(functionId), "PHASE17_RESIDUAL_DESIGN_NOTE");
  assert.equal(withoutPhase17_1Catalogue(withoutPhase17_2Catalogue(withoutPhase18Catalogue(withoutPhase20Catalogue(withoutPhase21Catalogue(withoutPhase22Catalogue(catalogue)))))).designNotes.length, 16, "PHASE17_RESIDUAL_DESIGN_NOTE_LENGTH");
});

/*
 * Phase 17.1 code review TS-11 (records 1 to 3, "Operations, Functions and Grants"): each of Phase 17.1's six Functions
 * on its own, as Phase 17's are: API-only, its exact Roles granted both ways (never the Security Analyst Agent), its
 * FunctionApis exactly PHASE17_1_CONTRACT_DELTA's, and each FunctionApi served once on the shared bearer at the
 * specification operation it names. PHASE17_1_CONTRACT_DELTA's role grants are the approved Roles.
 */
test("Phase 17.1's six Functions are each API-only, granted both ways to exactly their Roles, and each FunctionApi is served once on the shared bearer at its specification operation (TS-11)", () => {
  const authoritativePath = path.join(repositoryDir, "docs", "references", catalogueFilename);
  assert.equal(Buffer.compare(readFileSync(authoritativePath), readFileSync(path.join(appDir, "src", "bootstrap", catalogueFilename))), 0, "PHASE17_1_FUNCTIONS_CATALOGUE_BYTE_DRIFT");
  const catalogue = parseJsonFile(authoritativePath, "PHASE17_1_FUNCTIONS_CATALOGUE_PARSE");
  const inventory = parseJsonFile(path.join(repositoryDir, "docs", "references", "served-operations.json"), "PHASE17_1_FUNCTIONS_INVENTORY_PARSE");
  const specification = parseJsonFile(path.join(repositoryDir, "docs/references/specification.json"), "PHASE17_1_FUNCTIONS_SPEC");
  const delta = PHASE17_1_CONTRACT_DELTA;
  const grants = delta.roleGrants as Readonly<Record<string, readonly string[]>>;
  for (const functionId of delta.functionIds) {
    const label = functionId.toUpperCase();
    const functions = catalogue.functions.filter((entry: JsonObject) => entry.id === functionId);
    assert.equal(functions.length, 1, `${label}_MISSING`);
    const fn = functions[0] as JsonObject;
    assert.equal("menuPath" in fn, false, `${label}_MENU_PATH`);
    assert.match(String(fn.description), /This API-only Function intentionally has no menuPath\.$/u, `${label}_DESCRIPTION`);
    const roles = Object.keys(grants).filter((roleId) => grants[roleId].includes(functionId)).sort();
    assert.deepEqual([...(fn.roleIds as string[])].sort(), roles, `${label}_ROLE_IDS`);
    for (const role of catalogue.roles) {
      assert.equal(role.functionIds.includes(functionId), roles.includes(role.id), `${label}_ROLE_GRANT_${role.id}`);
    }
    const apiIds = delta.functionApiIds.filter((id) => id.startsWith(`${functionId}.api.`));
    assert.deepEqual(fn.functionApiIds, apiIds, `${label}_FUNCTION_APIS`);
    for (const apiId of apiIds) {
      const apis = catalogue.functionApis.filter((entry: JsonObject) => entry.id === apiId);
      assert.equal(apis.length, 1, `${apiId}_MISSING`);
      const api = apis[0] as JsonObject;
      assert.equal(api.functionId, functionId, `${apiId}_FUNCTION`);
      const url = String(api.url);
      const match = /^(GET|POST|PUT|PATCH|DELETE):(\/api(\/v1\/.+))$/u.exec(url);
      assert.ok(match, `${apiId}_URL_FORM: ${url}`);
      const [, method, routeTemplate, specPath] = match;
      assert.equal(catalogue.functionApis.filter((entry: JsonObject) => entry.url === url).length, 1, `${apiId}_URL_NOT_UNIQUE`);
      for (const roleId of roles) assert.ok(effectiveOperations(catalogue, roleId).has(url), `${apiId}_GRANT_${roleId}`);
      assert.ok(!effectiveOperations(catalogue, "role.security_analyst_agent").has(url), `${apiId}_AGENT_GRANT`);
      const operation = specification.paths[specPath]?.[method.toLowerCase()];
      assert.ok(operation, `${apiId}_NO_SPECIFICATION_OPERATION: ${method} ${specPath}`);
      assert.deepEqual(operation.security, [{ idamboxKeycloakBearer: [] }], `${apiId}_BEARER`);
      const served = inventory.served.filter((row: JsonObject) => row.catalogueUrl === url);
      assert.equal(served.length, 1, `${apiId}_NOT_SERVED_ONCE`);
      assert.deepEqual([served[0].method, served[0].path, served[0].authStrategies, served[0].policyOperation, served[0].functionApiIds, served[0].specOperationId],
        [method, routeTemplate.replace(/\{([^}]+)\}/gu, ":$1"), ["idambox-keycloak"], url, [apiId], operation.operationId], `${apiId}_SERVED_ROW`);
    }
  }
});

// docs/contract-gaps/platform-phase-01-unused-schema-elements.md (S-1) takes reviewComment out of the CRUD entries of the
// CSRM question. It stood right after `answer` in all 24 places. This puts it back, so that the digest below still covers
// everything else.
function withReviewComment(legacy: JsonObject): JsonObject {
  let restored = 0;
  const restore = (node: unknown): unknown => {
    if (Array.isArray(node)) {
      return node.flatMap((item) => {
        if (item === "answer") { restored++; return [item, "reviewComment"]; }
        return [restore(item)];
      });
    }
    if (!node || typeof node !== "object") return node;
    return Object.fromEntries(Object.entries(node).flatMap(([key, value]) => {
      if (key !== "answer") return [[key, restore(value)]];
      restored++;
      return [[key, value], ["reviewComment", { description: "A text field", type: "string" }]];
    }));
  };
  const schema = "ApiCsrmQuestionCsrmQuestionDocument";
  const paths = Object.fromEntries(Object.entries(legacy.paths as JsonObject)
    .map(([key, value]) => [key, /^\/csrm-questions(\/|$)/.test(key) ? restore(value) : value]));
  const schemas = Object.fromEntries(Object.entries(legacy.components.schemas as JsonObject)
    .map(([key, value]) => [key, key === schema ? restore(value) : value]));
  assert.equal(restored, 24, "REVIEW_COMMENT_PLACES");
  return { ...legacy, paths, components: { ...legacy.components, schemas } };
}

test("IAM root SCIM contract is additive and preserves all existing operations and grants", () => {
  const specification = parseJsonFile(path.join(repositoryDir, "docs/references/specification.json"), "SCIM_SPEC");
  const catalogue = parseJsonFile(path.join(repositoryDir, "docs/references", catalogueFilename), "SCIM_CATALOGUE");
  // Phase 19.1: the full delta has landed, then PHASE19_1_CONTRACT_DELTA is removed from both before anything below reads
  // them, and nothing else is.
  assert.deepEqual(phase19_1DeltaMissing(specification, catalogue), [], "PHASE19_1_CONTRACT_DELTA_PRESENT");
  // Phase 17 (decision 4): the same for its closed delta, which withoutPhase17Specification and withoutPhase17Catalogue
  // remove, with its before-images restored, right after Phase 19.1's.
  assert.deepEqual(phase17DeltaMissing(specification, catalogue), [], "PHASE17_CONTRACT_DELTA_PRESENT");
  // Phase 17.1 (decision 2): the same for its closed delta, whose removal runs first, before Phase 19.1's and 17's.
  assert.deepEqual(phase17_1DeltaMissing(specification, catalogue), [], "PHASE17_1_CONTRACT_DELTA_PRESENT");
  // Phase 17.2 (form 7): the same for its closed delta, whose removal runs first of all, before Phase 17.1's.
  assert.deepEqual(phase17_2DeltaMissing(specification, catalogue), [], "PHASE17_2_CONTRACT_DELTA_PRESENT");
  // Phase 18 (form 7): the same for its closed delta, whose removal runs innermost, before Phase 17.2's.
  assert.deepEqual(phase18DeltaMissing(specification, catalogue), [], "PHASE18_CONTRACT_DELTA_PRESENT");
  // Phase 20 (form 7): the same for its closed delta, whose removal runs innermost, before Phase 18's. 22-29 (D-19;
  // ruling 5) withdraws Phase 20's one role-side grant, role.requestor's of the suggestions Function, so the delta is
  // read at its own layer, through the Phase 22 strip, which restores that grant from its base image.
  assert.deepEqual(phase20DeltaMissing(withoutPhase22Specification(specification), withoutPhase22Catalogue(catalogue)), [], "PHASE20_CONTRACT_DELTA_PRESENT");
  // Phase 21 (form 7 (21); ruling 4): the same for its closed delta, whose removal runs innermost, before Phase 20's.
  assert.deepEqual(phase21DeltaMissing(specification, catalogue), [], "PHASE21_CONTRACT_DELTA_PRESENT");
  // Phase 22 (form 7 (22); ruling 5): the same for its open delta, whose removal runs innermost, before Phase 21's.
  assert.deepEqual(phase22DeltaMissing(specification, catalogue), [], "PHASE22_CONTRACT_DELTA_PRESENT");
  const legacy0 = { ...specification, paths: Object.fromEntries(Object.entries(specification.paths).filter(([key]) => !key.startsWith("/scim/"))),
    components: { ...Object.fromEntries(Object.entries(specification.components).filter(([key]) => key !== "securitySchemes")),
      schemas: Object.fromEntries(Object.entries(specification.components.schemas).filter(([key]) => !key.startsWith("Scim"))),
      ...(Object.keys(specification.components.securitySchemes ?? {}).some(key => key !== "scimSourceBearer") ? { securitySchemes: Object.fromEntries(Object.entries(specification.components.securitySchemes).filter(([key]) => key !== "scimSourceBearer")) } : {}),
    } };
  // The Phase 19.1 operations are served human operations too, so each carries the shared user bearer (LMS 02-07)
  // before the delta is removed; the check below then covers the rest.
  const phase19_1Operations = new Set<string>();
  for (const key of PHASE19_1_CONTRACT_DELTA.paths) {
    for (const [method, operation] of Object.entries(specification.paths[key] as Record<string, JsonObject>)) {
      assert.deepEqual(operation.security, [{ idamboxKeycloakBearer: [] }], `PHASE19_1_USER_BEARER_${method}_${key}`);
      phase19_1Operations.add(operation.operationId);
    }
  }
  assert.equal(phase19_1Operations.size, 3, "PHASE19_1_USER_BEARER_OPERATION_COUNT");
  // Phase 17's operations are served human operations too: each carries the shared user bearer before its delta is
  // removed, and servedHuman leaves them out as it does Phase 19.1's.
  const phase17Operations = new Set<string>();
  for (const key of PHASE17_CONTRACT_DELTA.paths) {
    for (const [method, operation] of Object.entries(specification.paths[key] as Record<string, JsonObject>)) {
      assert.deepEqual(operation.security, [{ idamboxKeycloakBearer: [] }], `PHASE17_USER_BEARER_${method}_${key}`);
      phase17Operations.add(operation.operationId);
    }
  }
  // Phase 17.1's operations likewise (17.1-05 adds the first paths).
  const phase17_1Operations = new Set<string>();
  for (const key of PHASE17_1_CONTRACT_DELTA.paths) {
    for (const [method, operation] of Object.entries(specification.paths[key] as Record<string, JsonObject>)) {
      assert.deepEqual(operation.security, [{ idamboxKeycloakBearer: [] }], `PHASE17_1_USER_BEARER_${method}_${key}`);
      phase17_1Operations.add(operation.operationId);
    }
  }
  // Phase 17.2's operations likewise (17.2-04 adds the first paths; 17.2-03 adds none).
  const phase17_2Operations = new Set<string>();
  for (const key of PHASE17_2_CONTRACT_DELTA.paths) {
    for (const [method, operation] of Object.entries(specification.paths[key] as Record<string, JsonObject>)) {
      assert.deepEqual(operation.security, [{ idamboxKeycloakBearer: [] }], `PHASE17_2_USER_BEARER_${method}_${key}`);
      phase17_2Operations.add(operation.operationId);
    }
  }
  // Phase 18's operations likewise (18-07 adds the first path; 18-04 adds none).
  const phase18Operations = new Set<string>();
  for (const key of PHASE18_CONTRACT_DELTA.paths) {
    for (const [method, operation] of Object.entries(specification.paths[key] as Record<string, JsonObject>)) {
      assert.deepEqual(operation.security, [{ idamboxKeycloakBearer: [] }], `PHASE18_USER_BEARER_${method}_${key}`);
      phase18Operations.add(operation.operationId);
    }
  }
  // Phase 20's operations likewise (20-06 adds the first paths; 20-03 adds none).
  const phase20Operations = new Set<string>();
  for (const key of PHASE20_CONTRACT_DELTA.paths) {
    for (const [method, operation] of Object.entries(specification.paths[key] as Record<string, JsonObject>)) {
      assert.deepEqual(operation.security, [{ idamboxKeycloakBearer: [] }], `PHASE20_USER_BEARER_${method}_${key}`);
      phase20Operations.add(operation.operationId);
    }
  }
  // Phase 21's operations likewise (21-09 adds the first path; 21-03 adds none).
  const phase21Operations = new Set<string>();
  for (const key of PHASE21_CONTRACT_DELTA.paths) {
    for (const [method, operation] of Object.entries(specification.paths[key] as Record<string, JsonObject>)) {
      assert.deepEqual(operation.security, [{ idamboxKeycloakBearer: [] }], `PHASE21_USER_BEARER_${method}_${key}`);
      phase21Operations.add(operation.operationId);
    }
  }
  // Phase 22's operations likewise (form 7 (22); ruling 5): each carries the shared user bearer, and servedHuman leaves
  // them out, so USER_BEARER_OPERATION_COUNT stays 129 (22-03 adds none; 22-05 adds the three configuration operations).
  const phase22Operations = new Set<string>();
  for (const key of PHASE22_CONTRACT_DELTA.paths) {
    for (const [method, operation] of Object.entries(specification.paths[key] as Record<string, JsonObject>)) {
      assert.deepEqual(operation.security, [{ idamboxKeycloakBearer: [] }], `PHASE22_USER_BEARER_${method}_${key}`);
      phase22Operations.add(operation.operationId);
    }
  }
  const lmsLedger = JSON.parse(readFileSync(path.join(repositoryDir, "docs/contract-gaps/lms-endpoint-contract.md"), "utf8")
    .match(/```json\n([\s\S]*?)\n```/)![1]) as { operations: JsonObject[]; schemas: JsonObject };
  const membership = JSON.parse(readFileSync(path.join(repositoryDir, "docs/contract-gaps/lms-shell-membership.md"), "utf8")
    .match(/```json\n([\s\S]*?)\n```/)![1]).operations[0] as JsonObject;
  assert.equal(membership.operationId, "getLmsMeMembership");
  const membershipOperation = specification.paths[membership.path];
  assert.deepEqual(Object.keys(membershipOperation), ["get"]);
  assert.equal(membershipOperation.get.operationId, membership.operationId);
  assert.deepEqual(membershipOperation.get.security, membership.security);
  assert.deepEqual(membershipOperation.get.servers, membership.servers);
  assert.deepEqual(membershipOperation.get.parameters, []);
  assert.equal(membershipOperation.get.requestBody, undefined);
  assert.deepEqual(membershipOperation.get["x-lms-scope"], membership.scope);
  assert.equal(membershipOperation.get["x-lms-projection"], null);
  assert.deepEqual(specification.components.schemas[membership.responseSchemaName], membership.response);
  // Remove only the independently checked additive shell delta from the historical compatibility view.
  delete specification.paths[membership.path];
  delete specification.components.schemas[membership.responseSchemaName];
  delete legacy0.paths[membership.path];
  delete legacy0.components.schemas[membership.responseSchemaName];
  const testDetail = readApprovedTestDetailOperation();
  if (testDetail) {
    // The shared reader validates the whole addition before only its two keys leave the historical view.
    for (const view of [specification, legacy0]) {
      delete view.paths[testDetail.specPath];
      delete view.components.schemas[testDetail.response.name];
    }
  }
  // The approved exam-link surface (08-05) likewise: the checker validated its four operations and two schemas exactly.
  // Only the exam's own response schemas leave; the attempt schemas it reuses stay with the Phase 4 ledger.
  const examSchemas = [...new Set(approvedExamOperations.map(exam => exam.response.name))].filter(name => !(name in lmsLedger.schemas));
  for (const view of [specification, legacy0]) {
    for (const exam of [...approvedExamOperations, ...approvedExamMediaOperations]) delete view.paths[exam.specPath];
    for (const name of examSchemas) delete view.components.schemas[name];
  }
  // LMS Phases 16, 17, 19 and 20 add operations through their approved records (docs/contract-gaps/lms-phase-*.md). The Phase 4
  // checker (scripts/lms/check-phase4-contract.mjs, the same reader as the helpers) composes every approved record and refuses
  // any unapproved LMS operation or Lms* schema, so each added operation is asserted here and then leaves both views, as the
  // exam link's do above. Phase 15 adds no operation; its schema changes are the checker's, like Phases 16 to 20's.
  type LaterLmsRow = { row: string; specPath: string; method: string; operationId: string; role: string[] };
  const laterLmsRows = [...readApprovedPhase16Operations(), ...readApprovedPhase17Operations(), ...readApprovedPhase19Operations(),
    ...readApprovedPhase20Operations(), ...readApprovedPhase21Operations()] as unknown as LaterLmsRow[];
  assert.ok(laterLmsRows.length > 0, "LMS_LATER_ROWS_PRESENT");
  for (const row of laterLmsRows) {
    const operation = specification.paths[row.specPath]?.[row.method.toLowerCase()];
    assert.equal(operation?.operationId, row.operationId, `LMS_LATER_OPERATION_${row.row}`);
    assert.deepEqual(operation.security, row.role.includes("public") ? [] : [{ idamboxKeycloakBearer: [] }], `LMS_LATER_SECURITY_${row.row}`);
  }
  for (const view of [specification, legacy0]) {
    for (const row of laterLmsRows) {
      const methods = view.paths[row.specPath] as JsonObject | undefined;
      if (!methods) continue;
      delete methods[row.method.toLowerCase()];
      if (Object.keys(methods).length === 0) delete view.paths[row.specPath];
    }
  }
  const lmsRows = lmsLedger.operations.filter(row => row.specPath?.startsWith("/v1/lms/"));
  const lmsPaths = [...new Set(lmsRows.map(row => row.specPath))];
  assert.deepEqual(Object.keys(specification.paths).filter(key => key.startsWith("/v1/lms/")).sort(), lmsPaths.sort(), "LMS_PHASE4_PATHS");
  // Every Phase 4 schema remains; the Lms* schemas later records add or change are verified by the checker, not here.
  const laterLmsSchemas = Object.keys(specification.components.schemas).filter(key => key.startsWith("Lms") && !(key in lmsLedger.schemas));
  for (const name of Object.keys(lmsLedger.schemas)) assert.ok(name in specification.components.schemas, `LMS_PHASE4_SCHEMA_KEY_${name}`);
  // The approved feedback request record (07-15) changes exactly three ledger schemas; the checker verified and composed them.
  // Amendment 2 (08-19) adds the approved optional passwordSetup field to the approve response. Phase 15 to 20 records
  // compose further Phase 4 schemas; the checker verifies those, so only the schemas no later record changes are compared.
  const expectedLmsSchemas = { ...lmsLedger.schemas, ...(readApprovedFeedbackSchemas() ?? {}), ...(readApprovedPasswordSetupSchemas(lmsLedger.schemas) ?? {}) };
  // The twelve Phase 4 schemas the Phase 15 to 20 records compose. Naming them keeps any other change to a Phase 4 schema a failure here.
  const laterComposed = ["LmsCreatePracticeAttemptResponse", "LmsGetMasteryResponse", "LmsGetOnlineTestResultResponse", "LmsGetScoreTrendResponse",
    "LmsGetTestKpCohortResponse", "LmsGetWritingSubmissionCountsResponse", "LmsListOnlineTestsResponse", "LmsListWritingSubmissionsResponse",
    "LmsMaterializeQuestionSetRequest", "LmsSubmitOnlineTestAttemptRequest", "LmsWritingSubmissionReleasedSafe", "LmsWritingSubmissionTutorSafe"];
  for (const name of laterComposed) assert.ok(name in lmsLedger.schemas, `LMS_LATER_COMPOSED_IN_LEDGER_${name}`);
  for (const name of Object.keys(lmsLedger.schemas).filter(name => !laterComposed.includes(name))) {
    assert.deepEqual(specification.components.schemas[name], expectedLmsSchemas[name], `LMS_PHASE4_SCHEMA_${name}`);
  }
  for (const key of lmsPaths) {
    const rows = lmsRows.filter(row => row.specPath === key);
    assert.deepEqual(Object.keys(specification.paths[key]).sort(), rows.map(row => row.method.toLowerCase()).sort(), `LMS_PHASE4_METHODS_${key}`);
    for (const row of rows) {
      const operation = specification.paths[key][row.method.toLowerCase()];
      assert.equal(operation.operationId, row.operationId, `LMS_PHASE4_OPERATION_${row.row}`);
      assert.deepEqual(operation.security, row.role.includes("public") ? [] : [{ idamboxKeycloakBearer: [] }], `LMS_PHASE4_SECURITY_${row.row}`);
    }
  }
  assert.equal(lmsRows.filter(row => row.role.includes("public")).length, 3, "LMS_PHASE4_PUBLIC_COUNT");
  // LMS Phase 4's paths and Lms* schemas are removed first; Phase 22's, 21's, 20's, 18's, 17.2's, 17.1's, 19.1's and 17's deltas then come off.
  assert.equal(JSON.stringify(specification).includes("reviewComment"), false, "REVIEW_COMMENT_REMOVED");
  const legacy = withReviewComment(withoutPhase17Specification(withoutPhase19_1Specification(withoutPhase17_1Specification(withoutPhase17_2Specification(withoutPhase18Specification(withoutPhase20Specification(withoutPhase21Specification(withoutPhase22Specification({ ...legacy0,
    paths: withoutKeys(legacy0.paths, lmsPaths),
    components: { ...legacy0.components, schemas: withoutKeys(legacy0.components.schemas, [...Object.keys(lmsLedger.schemas), ...laterLmsSchemas]) } })))))))));
  const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
  // LMS record 6 (docs/contract-gaps/lms-effective-access.md) adds the optional application query to GET /me/access and
  // words its description and 400/403 responses for it. That exact delta is asserted, then removed, so the rest of the
  // existing contract must still hash as it did.
  const accessPaths = legacy.paths as Record<string, JsonObject>;
  // LMS 02-07 publishes the shared user bearer: its scheme, the refusal rules in info, one security requirement on
  // every human operation, and /me/access naming it. That exact delta is asserted, then removed, as above.
  assert.deepEqual(legacy.components.securitySchemes, { idamboxKeycloakBearer: { type: "http", scheme: "bearer", bearerFormat: "JWT",
    description: "Keycloak user access token for human application operations." } }, "USER_BEARER_SCHEME");
  delete (legacy.components as JsonObject).securitySchemes;
  assert.equal((legacy as JsonObject).info.description, "API documentation for backend v0.1.0. Human application operations use the user access token in Authorization: Bearer through idambox-keycloak. No credential returns 401. Any presented credential that does not resolve to one active application-bound IdamBox User returns 403 with the route application's <APP> FunctionAPI access is denied. message. Existing grants and record scope still apply.", "USER_BEARER_INFO");
  (legacy as JsonObject).info = { ...(legacy as JsonObject).info, description: "API documentation for backend v0.1.0" };
  // Exactly the served human operations carry the bearer; unserved catalogue operations stay as they were.
  const served = parseJsonFile(path.join(repositoryDir, "docs/references/served-operations.json"), "SERVED_INVENTORY") as { served: JsonObject[] };
  const servedHuman = new Set(served.served.filter(route => !route.path.startsWith("/scim/") && !phase19_1Operations.has(route.specOperationId as string)
    && !phase17Operations.has(route.specOperationId as string) && !phase17_1Operations.has(route.specOperationId as string)
    && !phase17_2Operations.has(route.specOperationId as string) && !phase18Operations.has(route.specOperationId as string)
    && !phase20Operations.has(route.specOperationId as string)
    && !phase21Operations.has(route.specOperationId as string)
    && !phase22Operations.has(route.specOperationId as string)
    && !route.path.startsWith("/api/v1/lms/"))
    .map(route => route.specOperationId));
  const bearerOperations = new Set<string>();
  for (const [route, operations] of Object.entries(accessPaths)) {
    accessPaths[route] = Object.fromEntries(Object.entries(operations).map(([method, operation]: [string, JsonObject]) => {
      if (!servedHuman.has(operation.operationId)) {
        assert.equal(operation.security, undefined, `USER_BEARER_UNSERVED_${method}_${route}`);
        return [method, operation];
      }
      assert.deepEqual(operation.security, [{ idamboxKeycloakBearer: [] }], `USER_BEARER_SECURITY_${method}_${route}`);
      bearerOperations.add(operation.operationId);
      const { security: _security, ...rest } = operation;
      return [method, rest];
    }));
  }
  assert.deepEqual([...bearerOperations].sort(), [...servedHuman].sort(), "USER_BEARER_OPERATIONS");
  assert.equal(bearerOperations.size, 129, "USER_BEARER_OPERATION_COUNT");
  accessPaths["/v1/me/access"].get.description = accessPaths["/v1/me/access"].get.description.replace("the Keycloak user access token in Authorization: Bearer",
    "the Keycloak access token in x-csrm-identity-token, or the development identity header where that bridge is on");
  const access = accessPaths["/v1/me/access"].get as JsonObject;
  assert.deepEqual(access.parameters, [{ name: "application", in: "query", required: false,
    schema: { type: "string", minLength: 1, maxLength: 32, pattern: "^[a-z][a-z0-9-]*$", default: "csrm" } }], "ACCESS_APPLICATION_PARAMETER");
  const { parameters: _parameters, ...accessWithoutParameters } = access;
  accessPaths["/v1/me/access"] = { ...accessPaths["/v1/me/access"], get: { ...accessWithoutParameters,
    description: access.description.replace(" The only accepted query parameter is `application` (default `csrm`). Any other key, a repeated or malformed value is rejected with 400. An unknown, disabled, non-human or client-mismatched application is refused with 403. The response lists only the selected application's Functions and operations.", " The operation takes no query parameters: any query key is rejected with 400."),
    responses: { ...access.responses,
      "400": { $ref: access.responses["400"].$ref }, "403": { $ref: access.responses["403"].$ref } } } };
  assert.equal(digest(legacy), "e8435422ad1e716db9f0fa138cf70fffa4f396f1a6c74be2c5a77318eeb3c604", "existing contract changed");
  // Records 1 and 2 add Role ownership metadata only; without it the catalogue must be exactly what it was.
  const { RoleToApplication: _roleToApplication, ...relationshipModel } = catalogue.metadata.relationshipModel;
  // 22-04: the 22 strip runs first, before the ownership metadata comes off, because its Role images carry that metadata.
  const catalogue22 = withoutPhase22Catalogue(catalogue);
  const preserved0 = { ...catalogue22,
    metadata: { ...catalogue22.metadata, relationshipModel },
    roles: catalogue22.roles.map(({ application: _application, birthright: _birthright, ...role }: JsonObject) => role),
    functionApis: catalogue22.functionApis.map((entry: JsonObject) => {
    if (!entry.url.includes(":/scim/")) return entry;
    const { description: _description, ...rest } = entry; return rest;
  }) };
  const preserved = withoutPhase17Catalogue(withoutPhase19_1Catalogue(withoutPhase17_1Catalogue(withoutPhase17_2Catalogue(withoutPhase18Catalogue(withoutPhase20Catalogue(withoutPhase21Catalogue(preserved0)))))));
  assert.equal(digest(preserved), "e35454762ad74a9bdd16c46c094fe525f5ec1e600742f1ce6d99d4592c7b5a51", "existing capability or grant changed");
  assert.equal(Buffer.compare(readFileSync(path.join(repositoryDir, "docs/references", catalogueFilename)), readFileSync(path.join(appDir, "src/bootstrap", catalogueFilename))), 0);
  const ids = new Set<string>();
  for (const route of SCIM_ROUTES) {
    const wirePath = `/scim/v2${route.path.replace(":id", "{id}")}`;
    const value = operation(specification, wirePath, route.method.toLowerCase());
    assert.deepEqual(value.servers, [{ url: "/" }]);
    assert.deepEqual(value.security, [{ scimSourceBearer: [] }]);
    assert.ok(value.operationId.startsWith("scim/"));
    assert.equal(ids.has(value.operationId), false); ids.add(value.operationId);
    assert.ok(catalogue.functionApis.some((entry: JsonObject) => entry.url === `${route.method}:${wirePath}`));
    for (const status of ["400", "401", "403", "406", "413", "415", "429", "500"]) {
      assert.equal(value.responses[status].content["application/scim+json"].schema.$ref, "#/components/schemas/ScimError");
      assert.deepEqual(Object.keys(value.responses[status].content), ["application/scim+json", "application/json"]);
    }
    assert.ok(value.responses["401"].headers["WWW-Authenticate"]);
    assert.ok(value.responses["429"].headers["Retry-After"]);
    if (wirePath.includes("Groups") && route.method !== "GET") {
      assert.ok(value.responses["501"]); assert.equal(value.responses["200"], undefined);
    } else if (route.method === "DELETE") assert.equal(value.responses["204"].content, undefined);
    else if (wirePath === "/scim/v2/Groups/{id}") assert.equal(value.responses["200"], undefined);
    else {
      const response = value.responses[route.method === "POST" ? "201" : "200"];
      assert.ok(response.content["application/scim+json"]);
      assert.equal(response.content["application/json"].schema.$ref, response.content["application/scim+json"].schema.$ref);
      assert.equal(response.content["application/json"].schema.properties?.data, undefined);
    }
    if (route.method === "POST" && wirePath.endsWith("Users")) assert.ok(value.responses["201"].headers.Location);
    if (wirePath.includes("Users") && route.method !== "GET") {
      assert.ok(value.responses["503"].headers["Retry-After"]);
      if (route.method !== "DELETE") assert.deepEqual(Object.keys(value.requestBody.content), ["application/scim+json", "application/json"]);
    }
  }
  assert.equal(ids.size, 21);
  assert.deepEqual(specification.components.securitySchemes.scimSourceBearer, { type: "http", scheme: "bearer", description: "Identity Source bearer credential; independent of CSRM authentication." });
  const schemas = specification.components.schemas;
  assert.match(schemas.ScimReplaceUser.description, /omitted.*keep/i);
  assert.match(schemas.ScimReplaceUser.description, /active/);
  assert.equal(schemas.ScimPatchRequest.properties.Operations.maxItems, 100);
  assert.equal(schemas.ScimError.properties.status.type, "string");
  assert.equal(schemas.ScimUser.properties.externalId.readOnly, true);
  assert.equal(schemas.ScimUser.properties.emails.maxItems, 1);
  const list = operation(specification, "/scim/v2/Users", "get");
  assert.deepEqual(list.parameters.map((entry: JsonObject) => entry.name), ["filter", "startIndex", "count", "attributes", "excludedAttributes"]);
  assert.equal(parameter(list, "count")?.schema.default, 100);
  assert.match(parameter(list, "filter")?.description, /4096/);
  assert.equal(Object.keys(specification.paths).filter(key => key.startsWith("/api/scim/")).length, 0);
});

test("records 1 and 2: every catalogued Role names its owning Application and birthright, identically in both copies", () => {
  for (const location of [path.join(repositoryDir, "docs/references", catalogueFilename), path.join(appDir, "src/bootstrap", catalogueFilename)]) {
    const catalogue = parseJsonFile(location, "ROLE_OWNERSHIP_CATALOGUE");
    assert.equal(catalogue.metadata.relationshipModel.RoleToApplication, "many-to-one");
    assert.deepEqual(
      catalogue.roles.map((role: JsonObject) => [role.id, role.application, role.birthright]),
      [
        ["role.security_analyst", "csrm", false],
        ["role.security_analyst_agent", "csrm", false],
        ["role.requestor", "csrm", true],
        // 22-04 (D-02, D-05; record 1): the Admin role, explicit, owned by CSRM.
        ["role.admin", "csrm", false],
        ["role.identity_provisioning", "iam", false],
      ],
    );
  }
});
