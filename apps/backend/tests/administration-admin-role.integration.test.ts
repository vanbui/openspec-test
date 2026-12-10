import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test, { after } from "node:test";

import { CSRM_ANALYST_INSIGHT_EXPORT_OPERATIONS, CSRM_ANALYST_INSIGHT_OPERATIONS } from "../src/api/csrm-analyst-insight/operations";
import { REPORT_KEYS } from "../src/api/csrm-analyst-insight/services/report-definitions";
import { RECORDS_REPORT_KEYS } from "../src/api/csrm-analyst-insight/services/report-query";
import { CSRM_RISK_OPERATIONS } from "../src/api/csrm-risk/operations";
import csrmAuthorization, { HUMAN_ANALYST_ONLY_OPERATIONS, REFERENCE_DATA_MANAGE_OPERATIONS } from "../src/policies/csrm-authorization";
import { startAuthorizationHttpHarness, type AdministrationFixtureKind, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 22 (22-04; D-02, D-05, D-06; SC1; G-B5): the Admin owns the reference data writes and the Security Analyst keeps
 * the reads. role.admin alone holds the four API-only manage Functions, into which the 24 writes moved (create, import,
 * import preview, import template, import error report and update of each kind); the eight Administration Functions keep
 * their 16 reads, held by both roles. Strapi enforces it on the resolved IdamBox User: a reference read through the human
 * Security Analyst or the Admin role, a reference write through the Admin role only, never the service identity.
 */
const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

type Json = Record<string, unknown>;
type Harness = AuthorizationHttpHarness;

const backendDir = path.resolve(__dirname, "..", "..", "..");
const repoRoot = path.resolve(backendDir, "..", "..");

const FUNCTION_API_DENIED = "CSRM FunctionAPI access is denied.";
const READ_REFUSED = "CSRM reference data requires a human Security Analyst or the Admin role.";
const WRITE_REFUSED = "CSRM reference data changes require the Admin role.";
const WRITE_REFUSED_TO_AUTOMATION = "CSRM reference data changes are refused to automation identities.";

type Kind = {
  kind: AdministrationFixtureKind;
  segment: string;
  idParameter: string;
  fixture: "riskTypes" | "controls" | "informationSystems" | "informationAssets";
  listFunction: string;
  manageFunction: string;
  create: (label: string) => Json;
  csv: (label: string) => string;
};

let sequence = 0;
const unique = (prefix: string) => `${prefix} ${process.pid}-${++sequence}`;

const KINDS: readonly Kind[] = [
  { kind: "risk-types", segment: "risk_types", idParameter: "riskTypeId", fixture: "riskTypes", listFunction: "Risk Types", manageFunction: "Manage Risk Types API",
    create: (label) => ({ name: label, description: "Admin role fixture" }), csv: (label) => `name,description\r\n${label},Admin role import\r\n` },
  { kind: "controls", segment: "controls", idParameter: "controlId", fixture: "controls", listFunction: "Controls", manageFunction: "Manage Controls API",
    create: (label) => ({ controlNumber: label.replace(/\s+/g, "-").toUpperCase(), name: label, framework: "CSRM acceptance" }),
    csv: (label) => `controlNumber,name,framework\r\n${label.replace(/\s+/g, "-").toUpperCase()},${label},CSRM acceptance\r\n` },
  { kind: "information-systems", segment: "information_systems", idParameter: "informationSystemId", fixture: "informationSystems", listFunction: "Information Systems", manageFunction: "Manage Information Systems API",
    create: (label) => ({ name: label, description: "Admin role fixture" }), csv: (label) => `name,description\r\n${label},Admin role import\r\n` },
  { kind: "information-assets", segment: "information_assets", idParameter: "informationAssetId", fixture: "informationAssets", listFunction: "Information Assets", manageFunction: "Manage Information Assets API",
    create: (label) => ({ name: label, description: "Admin role fixture" }), csv: (label) => `name,description\r\n${label},Admin role import\r\n` },
];

const CANONICAL_LIST_QUERY = "?q=&sort=name%3Aasc&page=1&pageSize=25";

function json(method: string, body: unknown): RequestInit {
  return { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}

async function bodyOf(response: Response): Promise<Json> {
  return await response.json().catch(() => ({})) as Json;
}

/** The 24 writes of one kind, each built afresh per call so a multipart body is never reused. */
function writes(h: Harness, kind: Kind, documentId: string): Array<{ family: string; path: string; init: () => RequestInit; granted: number }> {
  return [
    { family: "create", path: `/api/v1/${kind.segment}`, init: () => json("POST", kind.create(unique(`Admin create ${kind.segment}`))), granted: 201 },
    { family: "import", path: `/api/v1/${kind.segment}/import`, init: () => ({ method: "POST", body: new FormData() }), granted: 400 },
    { family: "import preview", path: `/api/v1/${kind.segment}/import/preview`,
      init: () => ({ method: "POST", body: h.createCsvMultipart({ filename: "admin-role.csv", bytes: Buffer.from(kind.csv(unique(`Admin preview ${kind.segment}`))) }) }), granted: 200 },
    { family: "import template", path: `/api/v1/${kind.segment}/import/template?format=csv`, init: () => ({ method: "GET" }), granted: 200 },
    { family: "import error report", path: `/api/v1/${kind.segment}/import/error_report`, init: () => ({ method: "POST", body: new FormData() }), granted: 400 },
    { family: "update", path: `/api/v1/${kind.segment}/${encodeURIComponent(documentId)}`, init: () => json("PATCH", { description: "Admin role edit" }), granted: 200 },
  ];
}

/** The 16 reads of one kind (four per kind): list, detail, export and usage. */
function reads(kind: Kind, documentId: string): Array<{ family: string; path: string }> {
  return [
    { family: "list", path: `/api/v1/${kind.segment}${CANONICAL_LIST_QUERY}` },
    { family: "detail", path: `/api/v1/${kind.segment}/${encodeURIComponent(documentId)}` },
    { family: "export", path: `/api/v1/${kind.segment}/export?format=csv` },
    { family: "usage", path: `/api/v1/${kind.segment}/${encodeURIComponent(documentId)}/usage` },
  ];
}

type PolicyConfig = Parameters<typeof csrmAuthorization>[1];
type MountedRouter = { routes: Array<{ method: string; path: string; config?: { policies?: unknown[] } }> };

/** The authorization policy configuration of one mounted route, as Strapi registered it. */
function mountedPolicyConfig(h: Harness, apiName: string, method: string, routePath: string): Promise<PolicyConfig> {
  return h.withBackendFixture(async (backend) => {
    const routers = (backend as unknown as { apis: Record<string, { routes: Record<string, MountedRouter> }> }).apis[apiName]?.routes ?? {};
    const route = Object.values(routers).flatMap((router) => router.routes).find((candidate) => candidate.method === method && candidate.path === routePath);
    assert.ok(route, `ADMIN_ROUTE_MISSING_${method}_${routePath}`);
    const policy = route.config?.policies?.find((entry) => typeof entry === "object" && entry !== null && (entry as { name?: string }).name === "global::csrm-authorization");
    assert.ok(policy, `ADMIN_ROUTE_POLICY_MISSING_${routePath}`);
    return (policy as { config: PolicyConfig }).config;
  });
}

/* Strapi answers a policy refusal over HTTP with its generic body, so the sentence is read by running the route's policy. */
async function policyRefusal(h: Harness, config: PolicyConfig, userDocumentId: string): Promise<string | null> {
  return h.withBackendFixture(async (backend) => {
    let refusal: string | null = null;
    const allowed = await csrmAuthorization(
      { state: { idamboxUser: { documentId: userDocumentId } }, params: {}, query: {}, forbidden: (message: string) => { refusal = message; } },
      config,
      { strapi: backend },
    );
    return allowed ? null : refusal ?? "REFUSED_WITHOUT_A_MESSAGE";
  });
}

/** Runs `action` while the seeded Role `roleName` also holds the Function `functionName` (a mis-grant), then restores it. */
async function withRoleGrantedFunction<T>(h: Harness, roleName: string, functionName: string, action: () => Promise<T>): Promise<T> {
  type RoleService = {
    findMany: (query: Json) => Promise<Array<{ documentId: string; functions?: Array<{ documentId: string }> }>>;
    update: (query: { documentId: string; data: Json }) => Promise<unknown>;
  };
  const { roles, role, granted } = await h.withBackendFixture(async (backend) => {
    const roleService = backend.documents("api::role.role") as unknown as RoleService;
    const [found] = await roleService.findMany({ filters: { name: { $eq: roleName } }, populate: { functions: true }, limit: 1 });
    const functions = backend.documents("api::function.function") as unknown as { findMany: (query: Json) => Promise<Array<{ documentId: string }>> };
    const [grant] = await functions.findMany({ filters: { name: { $eq: functionName } }, limit: 1 });
    assert.ok(found && grant, `ADMIN_GRANT_FIXTURE_MISSING_${roleName}_${functionName}`);
    return { roles: roleService, role: found, granted: grant };
  });
  const held = (role.functions ?? []).map((grant) => grant.documentId);
  assert.ok(!held.includes(granted.documentId), `THE_ROLE_${roleName}_ALREADY_HOLDS_${functionName}`);
  await roles.update({ documentId: role.documentId, data: { functions: [...held, granted.documentId] } });
  try {
    return await action();
  } finally {
    await roles.update({ documentId: role.documentId, data: { functions: held } });
  }
}

test("the Admin creates and updates a Control that Bob reads but cannot change", async () => {
  const h = await harnessPromise;
  await h.seedAdministrationFixtures();
  const controlNumber = `ADMIN-TRACER-${process.pid}`;

  const created = await h.request({ path: "/api/v1/controls", identity: h.identities.admin,
    init: json("POST", { controlNumber, name: "Admin tracer control", framework: "CSRM acceptance" }) });
  assert.equal(created.status, 201, `ADMIN_CREATE_REFUSED: ${await created.clone().text()}`);
  const control = (await bodyOf(created)).data as { documentId: string };
  const updated = await h.request({ path: `/api/v1/controls/${control.documentId}`, identity: h.identities.admin,
    init: json("PATCH", { description: "Maintained by the Admin" }) });
  assert.equal(updated.status, 200, `ADMIN_UPDATE_REFUSED: ${await updated.clone().text()}`);
  assert.equal(String((await h.getAdministrationRecord("controls", control.documentId))?.description), "Maintained by the Admin");

  const count = await h.countAdministrationRecords("controls");
  const record = await h.getAdministrationRecord("controls", control.documentId);
  const bobCreate = await h.request({ path: "/api/v1/controls", identity: h.identities.analyst,
    init: json("POST", { controlNumber: `${controlNumber}-BOB`, name: "Bob's control", framework: "CSRM acceptance" }) });
  assert.equal(bobCreate.status, 403, "BOB_CREATE_NOT_REFUSED");
  // Over HTTP Strapi answers every policy refusal with its generic body; Bob's own sentence is read from the policy below.
  assert.equal(((await bodyOf(bobCreate)).error as { message?: string } | undefined)?.message, "Policy Failed", "BOB_CREATE_REFUSAL_BODY");
  const bobUpdate = await h.request({ path: `/api/v1/controls/${control.documentId}`, identity: h.identities.analyst,
    init: json("PATCH", { description: "Changed by Bob" }) });
  assert.equal(bobUpdate.status, 403, "BOB_UPDATE_NOT_REFUSED");
  assert.equal(await h.countAdministrationRecords("controls"), count, "BOB_CREATE_WROTE");
  assert.deepEqual(await h.getAdministrationRecord("controls", control.documentId), record, "BOB_UPDATE_WROTE");

  for (const read of reads(KINDS[1]!, control.documentId)) {
    const response = await h.request({ path: read.path, identity: h.identities.analyst });
    assert.equal(response.status, 200, `BOB_${read.family}_REFUSED: ${await response.clone().text()}`);
  }
  const detail = await bodyOf(await h.request({ path: `/api/v1/controls/${control.documentId}`, identity: h.identities.analyst }));
  assert.equal((detail.data as { description?: string }).description, "Maintained by the Admin", "BOB_READS_THE_ADMINS_CONTROL");

  // The policy speaks the write sentence when a person holds a reference write through any role but the Admin's (a later
  // catalogue edit re-granting it to the analyst), and the automation sentence to the service identity whatever it holds.
  const config = await mountedPolicyConfig(h, "csrm-administration", "POST", "/v1/controls");
  assert.equal((config as { requireAdminScope?: boolean }).requireAdminScope, true, "THE_CREATE_ROUTE_IS_NOT_ADMIN_SCOPED");
  // Bob holds no reference write: the FunctionAPI gate refuses him before any scope is read.
  assert.equal(await policyRefusal(h, config, h.users.analyst), FUNCTION_API_DENIED, "BOB_CREATE_REFUSAL_WORDING");
  await withRoleGrantedFunction(h, "Security Analyst", "Manage Controls API", async () => {
    assert.equal(await policyRefusal(h, config, h.users.analyst), WRITE_REFUSED, "BOB_WRITE_SENTENCE");
  });
  await withRoleGrantedFunction(h, "Security Analyst Agent", "Manage Controls API", async () => {
    assert.equal(await policyRefusal(h, config, h.users.serviceAnalystAgent), WRITE_REFUSED_TO_AUTOMATION, "AGENT_WRITE_SENTENCE");
  });
  assert.equal(await policyRefusal(h, config, h.users.admin), null, "THE_ADMIN_REFUSED_BY_THE_POLICY");
  const readConfig = await mountedPolicyConfig(h, "csrm-administration", "GET", "/v1/controls/:controlId");
  assert.equal((readConfig as { requireAdministrationReadScope?: boolean }).requireAdministrationReadScope, true, "THE_DETAIL_ROUTE_IS_NOT_READ_SCOPED");
  await withRoleGrantedFunction(h, "Requestor", "Control Details", async () => {
    assert.equal(await policyRefusal(h, readConfig, h.users.owner), READ_REFUSED, "JANE_MIS_GRANTED_READ_SENTENCE");
  });
});

for (const kind of KINDS) {
  test(`${kind.segment}: Bob is refused the six writes with nothing written, the Admin is granted each, and both read the four reads (D-02, D-06; SC1)`, async () => {
    const h = await harnessPromise;
    const fixtures = await h.seedAdministrationFixtures();
    const documentId = fixtures[kind.fixture].update;
    for (const write of writes(h, kind, documentId)) {
      const count = await h.countAdministrationRecords(kind.kind);
      const record = await h.getAdministrationRecord(kind.kind, documentId);
      for (const [who, identity] of [["BOB", h.identities.analyst], ["JANE", h.identities.owner], ["SERVICE_AGENT", h.identities.serviceAnalystAgent]] as const) {
        const refused = await h.request({ path: write.path, identity, init: write.init() });
        assert.equal(refused.status, 403, `${who}_${kind.segment}_${write.family}_NOT_REFUSED: ${await refused.clone().text()}`);
        assert.equal(await h.countAdministrationRecords(kind.kind), count, `${who}_${kind.segment}_${write.family}_WROTE`);
        assert.deepEqual(await h.getAdministrationRecord(kind.kind, documentId), record, `${who}_${kind.segment}_${write.family}_CHANGED`);
      }
      const granted = await h.request({ path: write.path, identity: h.identities.admin, init: write.init() });
      assert.equal(granted.status, write.granted, `ADMIN_${kind.segment}_${write.family}: ${await granted.clone().text()}`);
    }
    for (const read of reads(kind, documentId)) {
      for (const [who, identity] of [["BOB", h.identities.analyst], ["ADMIN", h.identities.admin]] as const) {
        const response = await h.request({ path: read.path, identity });
        assert.equal(response.status, 200, `${who}_${kind.segment}_${read.family}: ${await response.clone().text()}`);
      }
      for (const [who, identity] of [["JANE", h.identities.owner], ["SERVICE_AGENT", h.identities.serviceAnalystAgent]] as const) {
        const response = await h.request({ path: read.path, identity });
        assert.equal(response.status, 403, `${who}_${kind.segment}_${read.family}_NOT_REFUSED`);
      }
    }
  });
}

/*
 * P22-E1 item 1: demo's showcase signs in an Admin persona for its reference-data step, and the demo bootstrap
 * (apps/backend/src/iam/demo/bootstrap-cli.ts) resolves every persona role by name, stopping with IAM_DEMO_ROLE_NOT_FOUND
 * unless exactly one Role matches. So the personas name an Admin, and each role name resolves to exactly one Role.
 */
test("the demo showcase has an Admin persona whose roles each resolve to exactly one Role", async () => {
  const h = await harnessPromise;
  const { personas } = JSON.parse(readFileSync(path.join(repoRoot, "docker/showcase/personas.json"), "utf8")) as {
    personas: Array<{ username: string; roles: string[] }>;
  };
  assert.ok(personas.some((persona) => persona.roles.includes("Admin")), "NO_DEMO_ADMIN_PERSONA");
  const names = [...new Set(personas.flatMap((persona) => persona.roles))];
  for (const name of names) {
    const matches = await h.withBackendFixture(async (backend) =>
      (backend.documents("api::role.role") as unknown as { findMany: (query: Json) => Promise<unknown[]> })
        .findMany({ filters: { name: { $eq: name } }, limit: 2 }));
    assert.equal(matches.length, 1, `DEMO_PERSONA_ROLE_NOT_ONE_ROLE_${name}`);
  }
});

/*
 * 22-04 Task 2 (ruling 18; D-05; Phase 21 D-25): the Admin holds no Security Analyst grant. Every Phase 21 read and
 * insight export refuses the Admin as it refuses a Requestor, built from the served constants so a later Phase 21 read
 * joins this test; the Admin is never an assignee or a peer approver; the Admin reads another person's request as any
 * Requestor does; and /v1/me/access reports exactly that.
 */
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";

type Reply = { status: number; body: Json; text: string };

async function send(h: Harness, identity: string, requestPath: string, init?: RequestInit): Promise<Reply> {
  const response = await h.request({ path: requestPath, identity, ...(init === undefined ? {} : { init }) });
  const text = await response.text();
  let body: Json = {};
  try { body = text ? JSON.parse(text) as Json : {}; } catch { body = { unparsed: text }; }
  return { status: response.status, body, text };
}

const reasonOf = (reply: Reply) => ((reply.body.error as { details?: { reason?: unknown } } | undefined)?.details?.reason) ?? null;

/** Each Phase 21 read and insight export as concrete requests: a report key path is sent once per served key. */
function phase21Requests(): Array<{ operation: string; path: string; init?: RequestInit }> {
  const operations = [
    ...Object.values(CSRM_ANALYST_INSIGHT_OPERATIONS),
    CSRM_RISK_OPERATIONS.heatMap,
    ...Object.values(CSRM_ANALYST_INSIGHT_EXPORT_OPERATIONS),
  ];
  return operations.flatMap((operation) => {
    const [method, url] = [operation.slice(0, operation.indexOf(":")), operation.slice(operation.indexOf(":") + 1)];
    const init = method === "GET" ? undefined : json(method, { format: "csv" });
    const query = url.endsWith("/export") && method === "GET" ? "?format=csv" : "";
    if (!url.includes("{")) return [{ operation, path: `${url}${query}`, ...(init ? { init } : {}) }];
    assert.ok(/^[^{]*\{reportKey\}[^{]*$/.test(url), `NO_PHASE21_PATH_KNOWN_FOR_${operation}`);
    const keys: readonly string[] = url.endsWith("/records") ? RECORDS_REPORT_KEYS : REPORT_KEYS;
    return keys.map((key) => ({ operation: `${operation} (${key})`, path: `${url.replace("{reportKey}", key)}${query}`, ...(init ? { init } : {}) }));
  });
}

test("the Admin is refused every Phase 21 read and insight export, each as the Requestor is (Phase 21 D-25; ruling 18; D-05)", async () => {
  const h = await harnessPromise;
  const requests = phase21Requests();
  assert.ok(requests.length >= Object.keys(CSRM_ANALYST_INSIGHT_OPERATIONS).length + REPORT_KEYS.length + RECORDS_REPORT_KEYS.length, "PHASE21_READS_NOT_ENUMERATED");
  for (const { operation, path: requestPath, init } of requests) {
    const admin = await send(h, h.identities.admin, requestPath, init);
    const jane = await send(h, h.identities.owner, requestPath, init);
    assert.equal(admin.status, 403, `THE_ADMIN_REACHED_${operation}: ${admin.text.slice(0, 300)}`);
    assert.equal(jane.status, 403, `THE_REQUESTOR_REACHED_${operation}: ${jane.text.slice(0, 300)}`);
    assert.deepEqual(admin.body.error, jane.body.error, `THE_ADMIN_REFUSAL_DIFFERS_FROM_THE_REQUESTORS_${operation}`);
    // The Admin's refusal names nothing the analyst reads.
    assert.equal(admin.body.data ?? null, null, `THE_ADMIN_READ_DATA_${operation}`);
  }
});

test("the Admin is never an assignee or a peer approver: 409 ASSIGNEE_NOT_ELIGIBLE and 409 PEER_APPROVER_NOT_ELIGIBLE, with nothing changed (D-05)", async () => {
  const h = await harnessPromise;
  // request-assignment.integration's fixture: Jane's submitted request, unassigned; Bob names the Admin.
  sequence += 1;
  const requestId = await h.createAssessmentRequestFixture({
    requestNumber: `ADMIN-ASSIGN-${process.pid}-${sequence}`, title: `Admin assignment request ${sequence}`, requestStatus: "submitted",
    requestor: "owner", submittedDate: "2026-10-01T00:00:00.000Z",
  });
  const assignmentBefore = await h.getRequestAssignment(requestId);
  const assign = await send(h, h.identities.analyst, `/api/v1/assessment_requests/${encodeURIComponent(requestId)}/assignee`,
    { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ data: { analyst: h.users.admin, expectedAnalyst: null } }) });
  assert.equal(assign.status, 409, `ADMIN_ASSIGNEE_STATUS: ${assign.text.slice(0, 300)}`);
  assert.equal(reasonOf(assign), "ASSIGNEE_NOT_ELIGIBLE", "ADMIN_ASSIGNEE_REASON");
  assert.deepEqual(await h.getRequestAssignment(requestId), assignmentBefore, "ADMIN_ASSIGNEE_WROTE");

  // assessment-review.integration's fixture: a reviewed Critical assessment, assigned to Bob, needing a peer approval.
  const reviewRequest = await h.createFixtureDocument(REQUEST_UID, {
    requestNumber: `REQ-ADMIN-PEER-${process.pid}-${sequence}`, title: `Admin peer request ${sequence}`, requestStatus: "under-review",
    requestor: h.users.owner, assignedAnalyst: h.users.analyst,
  });
  const assessmentId = await h.createFixtureDocument(ASSESSMENT_UID, {
    assessmentNumber: `ASM-2026-ADMPEER${sequence}`, assessmentStatus: "in-review", assessmentRequest: reviewRequest,
    summary: "The Admin peer fixture's summary", overallRating: "Critical", overallRiskRationale: "One critical risk",
  });
  await h.createRiskRegisterFixture(assessmentId, {
    riskNumber: `RSK-ADMIN-PEER-${process.pid}-${sequence}`, riskStatement: "Admin peer fixture risk",
    inherentLikelihood: "Almost certain", highestInherentConsequence: "Major", inherentRating: "Critical",
    residualLikelihood: "Almost certain", highestResidualConsequence: "Major", residualRating: "Critical",
    riskOwner: h.users.riskOwner, executiveApprover: h.users.executiveApprover, treatmentAction: "Accept", treatmentPlan: "Accept the residual risk.",
  });
  const reviewed = await send(h, h.identities.analyst, `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/review`, json("POST", {}));
  assert.equal(reviewed.status, 200, `ADMIN_PEER_FIXTURE_NOT_REVIEWED: ${reviewed.text.slice(0, 300)}`);
  const peerFacts = () => h.withBackendFixture(async (backend) => {
    const documents = (backend as unknown as { documents: (uid: string) => { findOne: (input: Json) => Promise<Json | null> } }).documents(ASSESSMENT_UID);
    const assessment = await documents.findOne({ documentId: assessmentId, populate: { peerApprover: { fields: ["documentId"] }, peerApprovedBy: { fields: ["documentId"] } } });
    assert.ok(assessment, "ADMIN_PEER_FIXTURE_MISSING");
    return {
      peerApprover: (assessment.peerApprover as Json | null)?.documentId ?? null, peerApprovalRequestedAt: assessment.peerApprovalRequestedAt ?? null,
      peerApprovedBy: (assessment.peerApprovedBy as Json | null)?.documentId ?? null, reviewLog: assessment.reviewLog ?? null, updatedAt: assessment.updatedAt ?? null,
    };
  });
  const peerBefore = await peerFacts();
  const asked = await send(h, h.identities.analyst, `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/peer_approver`,
    json("PUT", { approverId: h.users.admin, expectedApproverId: null }));
  assert.equal(asked.status, 409, `ADMIN_PEER_STATUS: ${asked.text.slice(0, 300)}`);
  assert.equal(reasonOf(asked), "PEER_APPROVER_NOT_ELIGIBLE", "ADMIN_PEER_REASON");
  assert.deepEqual(await peerFacts(), peerBefore, "ADMIN_PEER_WROTE");
});

test("the Admin reads another person's request as any Requestor does (D-05)", async () => {
  const h = await harnessPromise;
  const fixtures = await h.seedRequestWorkflowFixtures();
  const requestId = fixtures.requests.submitted;
  for (const requestPath of [`/api/csrm-assessment-requests/${encodeURIComponent(requestId)}`, `/api/v1/assessment_requests/${encodeURIComponent(requestId)}`]) {
    const admin = await send(h, h.identities.admin, requestPath);
    const other = await send(h, h.identities.otherRequestor, requestPath);
    assert.equal(admin.status, other.status, `THE_ADMIN_READ_DIFFERS_${requestPath}: ${admin.text.slice(0, 300)}`);
    assert.ok(admin.status >= 400, `THE_ADMIN_READ_ANOTHER_PERSONS_REQUEST_${requestPath}`);
    assert.deepEqual(admin.body, other.body, `THE_ADMIN_REFUSAL_DIFFERS_${requestPath}`);
  }
});

test("/v1/me/access lists the Admin's 42 reference operations and the Requestor birthright's, with no analyst Function or human-only operation, and Bob's 16 reads without a write (D-02, D-05)", async () => {
  const h = await harnessPromise;
  type Catalogue = { roles: Array<{ id: string; functionIds: string[] }>; functions: Array<{ id: string; menuPath?: string; roleIds: string[] }>; functionApis: Array<{ functionId: string; url: string }> };
  const catalogue = JSON.parse(readFileSync(path.join(repoRoot, "docs/references/idambox-csrm-role-function-api-catalogue.json"), "utf8")) as Catalogue;
  const urlsOf = (functionIds: readonly string[]) => catalogue.functionApis.filter((api) => functionIds.includes(api.functionId)).map((api) => api.url);
  const readUrls = urlsOf(KINDS.flatMap((kind) => [`function.administration.${kind.segment}`, `function.administration.${kind.segment.replace(/s$/, "")}_details`]));
  const writeUrls = urlsOf(KINDS.map((kind) => `function.administration.${kind.segment}_manage_api`));
  assert.equal(readUrls.length, 16, "THE_16_READS");
  // 22-09 (D-18): the Risk Type manage Function also retires and reinstates a type, beside the 24 reference writes.
  const retirementUrls = ["POST:/api/v1/risk_types/{riskTypeId}/retire", "POST:/api/v1/risk_types/{riskTypeId}/reinstate"];
  assert.deepEqual([...writeUrls].sort(), [...REFERENCE_DATA_MANAGE_OPERATIONS, ...retirementUrls].sort(), "THE_24_WRITES_AND_THE_RETIREMENT_ACTS");
  const access = async (identity: string) => {
    const reply = await send(h, identity, "/api/v1/me/access");
    assert.equal(reply.status, 200, reply.text.slice(0, 300));
    return reply.body.data as { functions: Array<{ menuPath: string }>; operations: string[] };
  };
  const admin = await access(h.identities.admin);
  const jane = await access(h.identities.owner);
  for (const url of [...readUrls, ...writeUrls]) assert.ok(admin.operations.includes(url), `THE_ADMIN_LACKS_${url}`);
  for (const url of jane.operations) assert.ok(admin.operations.includes(url), `THE_ADMIN_LACKS_THE_BIRTHRIGHTS_${url}`);
  for (const url of admin.operations) assert.equal(HUMAN_ANALYST_ONLY_OPERATIONS.has(url), false, `THE_ADMIN_HOLDS_A_HUMAN_ONLY_OPERATION_${url}`);
  const adminMenus = new Set(catalogue.functions.filter((fn) => fn.roleIds.includes("role.admin") || fn.roleIds.includes("role.requestor")).map((fn) => fn.menuPath));
  for (const fn of admin.functions) assert.ok(adminMenus.has(fn.menuPath), `THE_ADMIN_SEES_AN_ANALYST_FUNCTION_${fn.menuPath}`);
  const bob = await access(h.identities.analyst);
  for (const url of readUrls) assert.ok(bob.operations.includes(url), `BOB_LACKS_${url}`);
  for (const url of writeUrls) assert.equal(bob.operations.includes(url), false, `BOB_HOLDS_${url}`);
});

test("the Admin uses the Requestor birthright as any Requestor: raises a draft request of its own and exports its own requests, questionnaires and risk assessments, none of another person's (D-05)", async () => {
  const h = await harnessPromise;
  sequence += 1;
  const janes = `Jane's request beside the Admin ${process.pid}-${sequence}`;
  await h.createAssessmentRequestFixture({ requestNumber: `ADMIN-JANE-${process.pid}-${sequence}`, title: janes, requestStatus: "draft", requestor: "owner", submittedDate: null });
  const before = await h.countRequestsForUser(h.users.admin);
  const title = `The Admin's own request ${process.pid}-${sequence}`;
  const raised = await send(h, h.identities.admin, "/api/csrm-assessment-requests",
    json("POST", { data: { requestNumber: `ADMIN-OWN-${process.pid}-${sequence}`, title, requestStatus: "draft" } }));
  assert.equal(raised.status, 200, `THE_ADMIN_CANNOT_RAISE_A_REQUEST: ${raised.text.slice(0, 300)}`);
  assert.equal(await h.countRequestsForUser(h.users.admin), before + 1, "THE_ADMINS_REQUEST_IS_NOT_ITS_OWN");
  const requests = await send(h, h.identities.admin, "/api/v1/my_requests/export?format=csv");
  assert.equal(requests.status, 200, `THE_ADMIN_CANNOT_EXPORT_ITS_REQUESTS: ${requests.text.slice(0, 300)}`);
  assert.ok(requests.text.includes(title), "THE_ADMINS_EXPORT_LACKS_ITS_REQUEST");
  assert.equal(requests.text.includes(janes), false, "THE_ADMINS_EXPORT_HOLDS_JANES_REQUEST");
  for (const exportPath of ["/api/v1/my_questionnaires/export?format=csv", "/api/v1/my_risk_assessments/export?format=csv"]) {
    const exported = await send(h, h.identities.admin, exportPath);
    assert.equal(exported.status, 200, `THE_ADMIN_CANNOT_EXPORT_${exportPath}: ${exported.text.slice(0, 300)}`);
  }
});

/*
 * Phase 22 (22-08; D-06, D-12, D-21, D-18; SC3; record 2): every Admin reference write records one change row in its own
 * transaction, the Information Asset has an optional owner any eligible person may be, and Risk Type reads say whether a
 * type is active. Rows are read straight from the change log's table, newest last.
 */
const CHANGE_UID = "api::csrm-configuration-change.csrm-configuration-change";

type ChangeRow = {
  area: unknown; subjectType: unknown; subjectRef: unknown; subjectLabel: unknown; action: unknown;
  fields: unknown; actor: unknown; actorLabel: unknown; origin: unknown; batchId: unknown;
};

async function changeRowsOf(h: Harness, subjectRef: string): Promise<ChangeRow[]> {
  return h.withBackendFixture(async (backend) => {
    const rows = await (backend.db.query(CHANGE_UID) as unknown as { findMany: (query: Json) => Promise<Json[]> }).findMany({
      where: { subjectRef }, populate: { actor: { select: ["documentId"] } }, orderBy: [{ id: "asc" }],
    });
    return rows.map((row) => ({
      area: row.area, subjectType: row.subjectType, subjectRef: row.subjectRef, subjectLabel: row.subjectLabel, action: row.action,
      fields: (row.changes as { fields?: unknown } | null)?.fields ?? null, actor: (row.actor as Json | null)?.documentId ?? null,
      actorLabel: row.actorLabel, origin: row.origin, batchId: row.batchId ?? null,
    }));
  });
}

test("the Admin gives an Information Asset an owner: Bob reads it, the change is recorded, and an ineligible owner is refused with nothing written (22-08; D-21, D-12)", async () => {
  const h = await harnessPromise;
  const name = unique("Owned asset");
  const created = await send(h, h.identities.admin, "/api/v1/information_assets", json("POST", { name, description: "An asset with an accountable owner" }));
  assert.equal(created.status, 201, `ASSET_CREATE: ${created.text.slice(0, 300)}`);
  const assetId = String((created.body.data as Json).documentId);
  assert.equal((created.body.data as Json).owner, null, "A_NEW_ASSET_HAS_NO_OWNER");
  assert.equal((await changeRowsOf(h, assetId)).length, 1, "THE_CREATE_WROTE_ONE_ROW");

  const jane = { documentId: h.users.owner, displayName: "Jane Doe", accountStatus: "active" };
  const owned = await send(h, h.identities.admin, `/api/v1/information_assets/${encodeURIComponent(assetId)}`, json("PATCH", { owner: h.users.owner }));
  assert.equal(owned.status, 200, `ASSET_OWNER_SET: ${owned.text.slice(0, 300)}`);
  assert.deepEqual((owned.body.data as Json).owner, jane, "THE_UPDATE_SERVES_THE_OWNER");
  for (const [who, identity] of [["ADMIN", h.identities.admin], ["BOB", h.identities.analyst]] as const) {
    const detail = await send(h, identity, `/api/v1/information_assets/${encodeURIComponent(assetId)}`);
    assert.equal(detail.status, 200, `${who}_DETAIL: ${detail.text.slice(0, 300)}`);
    assert.deepEqual((detail.body.data as Json).owner, jane, `${who}_READS_THE_OWNER_ON_THE_DETAIL`);
    const list = await send(h, identity, `/api/v1/information_assets?q=${encodeURIComponent(name)}&sort=name%3Aasc&page=1&pageSize=25`);
    assert.equal(list.status, 200, `${who}_LIST: ${list.text.slice(0, 300)}`);
    const row = (list.body.data as Json[]).find((item) => item.documentId === assetId);
    assert.deepEqual(row?.owner, jane, `${who}_READS_THE_OWNER_ON_THE_LIST`);
  }
  const rows = await changeRowsOf(h, assetId);
  assert.equal(rows.length, 2, "THE_OWNER_CHANGE_WROTE_ONE_ROW");
  assert.deepEqual(rows[1], {
    area: "information-assets", subjectType: "information-asset", subjectRef: assetId, subjectLabel: name, action: "updated",
    fields: [{ field: "owner", before: null, after: "Jane Doe" }], actor: h.users.admin, actorLabel: "Admin", origin: "csrm", batchId: null,
  }, "THE_OWNER_CHANGE_ROW");

  const before = await h.getAdministrationRecord("information-assets", assetId);
  for (const [who, ownerId] of [["INACTIVE", h.users.inactiveAnalyst], ["SERVICE_IDENTITY", h.users.serviceAnalystAgent], ["NOBODY", "no-such-person"]] as const) {
    const refused = await send(h, h.identities.admin, `/api/v1/information_assets/${encodeURIComponent(assetId)}`, json("PATCH", { owner: ownerId, description: `Changed with ${who}` }));
    assert.equal(refused.status, 400, `${who}_OWNER_NOT_REFUSED: ${refused.text.slice(0, 300)}`);
    assert.deepEqual(refused.body.error, { status: 400, code: "INVALID_ADMINISTRATION_DATA", message: "CSRM Administration record is invalid.", field: "owner" }, `${who}_OWNER_REFUSAL`);
    assert.deepEqual(await h.getAdministrationRecord("information-assets", assetId), before, `${who}_OWNER_CHANGED_THE_ASSET`);
    assert.equal((await changeRowsOf(h, assetId)).length, 2, `${who}_OWNER_WROTE_A_ROW`);
  }
  const refusedCreate = await send(h, h.identities.admin, "/api/v1/information_assets", json("POST", { name: unique("Refused owner asset"), owner: h.users.inactiveAnalyst }));
  assert.equal(refusedCreate.status, 400, `INACTIVE_OWNER_CREATE_NOT_REFUSED: ${refusedCreate.text.slice(0, 300)}`);
  assert.equal((refusedCreate.body.error as Json).field, "owner", "INACTIVE_OWNER_CREATE_FIELD");

  const cleared = await send(h, h.identities.admin, `/api/v1/information_assets/${encodeURIComponent(assetId)}`, json("PATCH", { owner: null }));
  assert.equal(cleared.status, 200, `ASSET_OWNER_CLEARED: ${cleared.text.slice(0, 300)}`);
  assert.equal((cleared.body.data as Json).owner, null, "THE_OWNER_IS_CLEARED");
  const afterClear = await changeRowsOf(h, assetId);
  assert.equal(afterClear.length, 3, "THE_CLEAR_WROTE_ONE_ROW");
  assert.deepEqual(afterClear[2]?.fields, [{ field: "owner", before: "Jane Doe", after: null }], "THE_CLEAR_ROW");
});

test("a Risk Type create writes one created row with every set field, and Risk Type reads carry isActive (22-08; D-06, D-18)", async () => {
  const h = await harnessPromise;
  const fixtures = await h.seedAdministrationFixtures();
  const control = await h.getAdministrationRecord("controls", fixtures.controls.unchanged);
  assert.ok(control && typeof control.controlNumber === "string", "THE_CONTROL_FIXTURE");
  const name = unique("Recorded Risk Type");
  const created = await send(h, h.identities.admin, "/api/v1/risk_types",
    json("POST", { name, description: "A recorded Risk Type", applicableControls: [fixtures.controls.unchanged] }));
  assert.equal(created.status, 201, `RISK_TYPE_CREATE: ${created.text.slice(0, 300)}`);
  const riskTypeId = String((created.body.data as Json).documentId);
  assert.equal((created.body.data as Json).isActive, true, "A_NEW_RISK_TYPE_IS_ACTIVE");
  assert.deepEqual(await changeRowsOf(h, riskTypeId), [{
    area: "risk-types", subjectType: "risk-type", subjectRef: riskTypeId, subjectLabel: name, action: "created",
    fields: [
      { field: "name", before: null, after: name },
      { field: "description", before: null, after: "A recorded Risk Type" },
      { field: "applicableControls", before: null, after: [control.controlNumber] },
      { field: "isActive", before: null, after: true },
    ],
    actor: h.users.admin, actorLabel: "Admin", origin: "csrm", batchId: null,
  }], "THE_CREATE_ROW");

  const seeded = await send(h, h.identities.analyst, `/api/v1/risk_types/${encodeURIComponent(fixtures.riskTypes.unchanged)}`);
  assert.equal(seeded.status, 200, seeded.text.slice(0, 300));
  assert.equal((seeded.body.data as Json).isActive, true, "THE_SEEDED_RISK_TYPE_READS_ACTIVE");
  const list = await send(h, h.identities.analyst, `/api/v1/risk_types${CANONICAL_LIST_QUERY}`);
  assert.equal(list.status, 200, list.text.slice(0, 300));
  assert.ok((list.body.data as Json[]).length > 0, "THE_RISK_TYPE_LIST_IS_EMPTY");
  for (const item of list.body.data as Json[]) assert.equal(item.isActive, true, `THE_LISTED_RISK_TYPE_${String(item.name)}_IS_NOT_ACTIVE`);
});


/* 22-08 Task 2 (D-06, D-12; record 2): an update of two fields writes one updated row naming exactly those two; an update that changes nothing writes none. */
const TWO_FIELD_UPDATES: Record<AdministrationFixtureKind, { create: (label: string) => Json; update: Json; fields: Json[] }> = {
  "risk-types": { create: (label) => ({ name: label, description: "Before" }), update: { description: "After", applicableControls: [] },
    fields: [{ field: "description", before: "Before", after: "After" }] },
  controls: { create: (label) => ({ controlNumber: label.replace(/\s+/g, "-").toUpperCase(), name: label, framework: "CSRM acceptance" }), update: { description: "After", controlType: "Preventive" },
    fields: [{ field: "description", before: null, after: "After" }, { field: "controlType", before: null, after: "Preventive" }] },
  "information-systems": { create: (label) => ({ name: label, description: "Before" }), update: { description: "After", internetFacing: true },
    fields: [{ field: "description", before: "Before", after: "After" }, { field: "internetFacing", before: false, after: true }] },
  "information-assets": { create: (label) => ({ name: label, description: "Before" }), update: { location: "Sydney", containsPersonalData: true },
    fields: [{ field: "location", before: null, after: "Sydney" }, { field: "containsPersonalData", before: false, after: true }] },
};

for (const kind of KINDS) {
  test(`${kind.segment}: an update of two fields writes one updated row with exactly those fields, and an unchanged update writes none (22-08; D-12)`, async () => {
    const h = await harnessPromise;
    const plan = TWO_FIELD_UPDATES[kind.kind];
    const created = await send(h, h.identities.admin, `/api/v1/${kind.segment}`, json("POST", plan.create(unique(`Recorded ${kind.segment}`))));
    assert.equal(created.status, 201, created.text.slice(0, 300));
    const documentId = String((created.body.data as Json).documentId);
    assert.deepEqual((await changeRowsOf(h, documentId)).map((row) => row.action), ["created"], `${kind.segment}_CREATE_ROW`);
    // A Risk Type's two fields: its description and its applicable controls (a fixture control added, by number).
    const update = kind.kind === "risk-types"
      ? { ...plan.update, applicableControls: [(await h.seedAdministrationFixtures()).controls.unchanged] } : plan.update;
    const updated = await send(h, h.identities.admin, `/api/v1/${kind.segment}/${encodeURIComponent(documentId)}`, json("PATCH", update));
    assert.equal(updated.status, 200, updated.text.slice(0, 300));
    const rows = await changeRowsOf(h, documentId);
    assert.equal(rows.length, 2, `${kind.segment}_ONE_UPDATED_ROW`);
    const control = kind.kind === "risk-types" ? await h.getAdministrationRecord("controls", (await h.seedAdministrationFixtures()).controls.unchanged) : null;
    const fields = kind.kind === "risk-types"
      ? [...plan.fields, { field: "applicableControls", before: null, after: [String(control?.controlNumber)] }] : plan.fields;
    assert.deepEqual([rows[1]?.action, rows[1]?.fields, rows[1]?.actor, rows[1]?.batchId], ["updated", fields, h.users.admin, null], `${kind.segment}_UPDATED_ROW`);
    const again = await send(h, h.identities.admin, `/api/v1/${kind.segment}/${encodeURIComponent(documentId)}`, json("PATCH", update));
    assert.equal(again.status, 200, again.text.slice(0, 300));
    assert.equal((await changeRowsOf(h, documentId)).length, 2, `${kind.segment}_AN_UNCHANGED_UPDATE_WROTE_A_ROW`);
  });
}
