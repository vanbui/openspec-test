import assert from "node:assert/strict";
import test, { after } from "node:test";

import csrmAuthorization from "../src/policies/csrm-authorization";
import { startAuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 20 (20-12; D-24; ADMIN-06; F-W8): a reference record's Used in figures, each equal to the total of the list it
 * opens (the register for risks, the review queue's queue=all for requests), human Security Analysts only; and the
 * administration list rows' usage, which the Requestor's selectors and the agent's pickers never carry.
 */
const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

type Json = Record<string, unknown>;
let sequence = 0;

async function read(path: string, identity?: string): Promise<{ status: number; body: Json }> {
  const harness = await harnessPromise;
  const response = await harness.request({ path, identity: identity ?? harness.identities.analyst });
  return { status: response.status, body: await response.json().catch(() => ({})) as Json };
}

async function total(path: string): Promise<number> {
  const { status, body } = await read(path);
  assert.equal(status, 200, `LIST_FAILED_${path}`);
  const meta = body.meta as { pagination?: { total?: number } } | undefined;
  assert.equal(typeof meta?.pagination?.total, "number", `LIST_TOTAL_${path}`);
  return meta!.pagination!.total!;
}

async function createRisk(assessmentId: string, data: Json): Promise<string> {
  const harness = await harnessPromise;
  sequence += 1;
  return harness.createRiskRegisterFixture(assessmentId, { riskNumber: `RSK-USAGE-${String(sequence).padStart(4, "0")}`, riskStatement: "Usage fixture", ...data });
}

const RATINGS = [["critical", "Critical"], ["high", "High"], ["moderate", "Moderate"], ["low", "Low"], ["notRated", "none"]] as const;

test("a system's and an asset's Used in figures equal the queue and register lists they open (Phase 20 D-24)", async () => {
  const harness = await harnessPromise;
  const fixtures = await harness.seedAssessmentWorkflowFixtures();
  const { relations } = await harness.seedRequestWorkflowFixtures();
  const system = relations.informationSystem;
  const asset = relations.informationAsset;
  for (const [suffix, status] of [["D", "draft"], ["S1", "submitted"], ["S2", "submitted"]] as const) {
    await harness.createAssessmentRequestFixture({ requestNumber: `USAGE-REQ-${suffix}`, title: `Usage ${suffix}`, requestStatus: status, requestor: "owner", informationSystems: [system], informationAssets: [asset] } as never);
  }
  for (const rating of ["Critical", "High", "Low"]) await createRisk(fixtures.releaseFacts.complete, { residualRating: rating, informationSystemImpacted: system, informationAssetImpacted: asset });
  await createRisk(fixtures.releaseFacts.complete, { residualRating: "High", informationSystemImpacted: system, closureDate: "2026-09-01" });
  const draft = await harness.createAssessmentFixture({ assessmentNumber: "ASM-USAGE-DRAFT", assessmentStatus: "draft", assessmentRequest: fixtures.requests.concurrent });
  await createRisk(draft, { residualRating: "Moderate", informationSystemImpacted: system });

  for (const [kind, id, registerKey, queueKey] of [["information_systems", system, "system", "informationSystem"], ["information_assets", asset, "asset", "informationAsset"]] as const) {
    const { status, body } = await read(`/api/v1/${kind}/${id}/usage`);
    assert.equal(status, 200, `USAGE_READ_${kind}`);
    const data = body.data as { requests: number; openRisksByResidualRating: Record<string, number>; underAssessment: number };
    assert.deepEqual(Object.keys(data).sort(), ["openRisksByResidualRating", "requests", "underAssessment"], `USAGE_KEYS_${kind}`);
    assert.equal(data.requests, await total(`/api/v1/assessment_requests?filters[queue]=all&filters[${queueKey}]=${id}&pagination[pageSize]=100`), `USAGE_REQUESTS_${kind}`);
    assert.ok(data.requests >= 2, `USAGE_REQUESTS_COUNTED_${kind}`);
    for (const [key, rating] of RATINGS) {
      assert.equal(data.openRisksByResidualRating[key], await total(`/api/v1/risks?stage=released&state=open&${registerKey}=${id}&residualRating=${rating}`), `USAGE_${kind}_${key}`);
    }
    assert.equal(data.underAssessment, await total(`/api/v1/risks?stage=under-assessment&state=open&${registerKey}=${id}`), `USAGE_UNDER_ASSESSMENT_${kind}`);
  }
  // 22-04 (D-02, D-06): the Admin reads the same figures through the Administration read scope.
  const asAdmin = await read(`/api/v1/information_systems/${system}/usage`, harness.identities.admin);
  assert.equal(asAdmin.status, 200, "USAGE_ADMIN_REFUSED");
  assert.deepEqual(asAdmin.body, (await read(`/api/v1/information_systems/${system}/usage`)).body, "USAGE_ADMIN_READS_OTHER_FIGURES");
  assert.equal((await read(`/api/v1/information_systems/${system}/usage`, harness.identities.owner)).status, 403, "USAGE_REQUESTOR_NOT_REFUSED");
  assert.equal((await read(`/api/v1/information_systems/${system}/usage`, harness.identities.serviceAnalystAgent)).status, 403, "USAGE_SERVICE_NOT_REFUSED");
  assert.equal((await read("/api/v1/information_systems/missing-system/usage")).status, 404, "USAGE_MISSING_NOT_404");
  assert.equal((await read(`/api/v1/information_systems/${system}/usage?x=1`)).status, 400, "USAGE_QUERY_NOT_REFUSED");
});

test("a control's and a Risk Type's Used in figures equal the register lists they open (Phase 20 D-24)", async () => {
  const harness = await harnessPromise;
  const fixtures = await harness.seedAssessmentWorkflowFixtures();
  const control = fixtures.aggregate.control;
  const held = await createRisk(fixtures.releaseFacts.complete, { residualRating: "High" });
  await harness.createRiskRegisterMitigationFixture(held, control, "Planned");
  const { status, body } = await read(`/api/v1/controls/${control}/usage`);
  assert.equal(status, 200, "CONTROL_USAGE_READ");
  const data = body.data as { controlImplementationsByStatus: Record<string, number>; openRisksHoldingControl: number };
  for (const [key, value] of [["existing", "Existing"], ["planned", "Planned"], ["implemented", "Implemented"], ["retired", "Retired"]] as const) {
    assert.equal(data.controlImplementationsByStatus[key], await total(`/api/v1/risks?control=${control}&mitigationStatus=${value}&state=open`), `CONTROL_USAGE_${key}`);
  }
  assert.equal(data.openRisksHoldingControl, await total(`/api/v1/risks?control=${control}&state=open`), "CONTROL_USAGE_HOLDING");
  assert.ok(data.openRisksHoldingControl >= 1, "CONTROL_USAGE_COUNTED");

  const administration = await harness.seedAdministrationFixtures();
  const riskType = administration.riskTypes.unchanged;
  await createRisk(fixtures.releaseFacts.complete, { residualRating: "Critical", riskType });
  const typed = await read(`/api/v1/risk_types/${riskType}/usage`);
  assert.equal(typed.status, 200, "RISK_TYPE_USAGE_READ");
  const typeData = typed.body.data as { openRisksByResidualRating: Record<string, number>; underAssessment: number };
  for (const [key, rating] of RATINGS) {
    assert.equal(typeData.openRisksByResidualRating[key], await total(`/api/v1/risks?stage=released&state=open&riskType=${riskType}&residualRating=${rating}`), `RISK_TYPE_USAGE_${key}`);
  }
  assert.ok(typeData.openRisksByResidualRating.critical >= 1, "RISK_TYPE_USAGE_COUNTED");
  assert.equal((await read(`/api/v1/controls/${control}/usage`, harness.identities.owner)).status, 403, "CONTROL_USAGE_REQUESTOR_NOT_REFUSED");
  // 22-04 (D-02, D-06): the Admin reads both usage reads as Bob does.
  for (const usage of [`/api/v1/controls/${control}/usage`, `/api/v1/risk_types/${riskType}/usage`]) {
    const asAdmin = await read(usage, harness.identities.admin);
    assert.equal(asAdmin.status, 200, `USAGE_ADMIN_REFUSED_${usage}`);
    assert.deepEqual(asAdmin.body, (await read(usage)).body, `USAGE_ADMIN_READS_OTHER_FIGURES_${usage}`);
  }
});

/*
 * 22-04 (D-02, D-06): the usage reads take the Administration read scope. A person who holds a usage read through any
 * role but the human Security Analyst's or the Admin's (a mis-grant to the Requestor birthright) is refused in the
 * reference data read sentence; the service identity keeps the usage family's own sentence.
 */
test("a usage read mis-granted to the Requestor refuses Jane in the reference data read sentence, and the service identity in the usage sentence (22-04)", async () => {
  const harness = await harnessPromise;
  const administration = await harness.seedAdministrationFixtures();
  type PolicyConfig = Parameters<typeof csrmAuthorization>[1];
  type Router = { routes: Array<{ method: string; path: string; config?: { policies?: unknown[] } }> };
  const config = await harness.withBackendFixture(async (backend) => {
    const routers = (backend as unknown as { apis: Record<string, { routes: Record<string, Router> }> }).apis["csrm-administration"]?.routes ?? {};
    const route = Object.values(routers).flatMap((router) => router.routes).find((candidate) => candidate.method === "GET" && candidate.path === "/v1/controls/:controlId/usage");
    const policy = route?.config?.policies?.find((entry) => typeof entry === "object" && entry !== null && (entry as { name?: string }).name === "global::csrm-authorization");
    assert.ok(policy, "USAGE_ROUTE_POLICY_MISSING");
    return (policy as { config: PolicyConfig }).config;
  });
  assert.equal((config as { requireAdministrationReadScope?: boolean }).requireAdministrationReadScope, true, "USAGE_ROUTE_NOT_READ_SCOPED");
  const refusal = (userDocumentId: string) => harness.withBackendFixture(async (backend) => {
    let message: string | null = null;
    const allowed = await csrmAuthorization({ state: { idamboxUser: { documentId: userDocumentId } }, params: {}, query: {}, forbidden: (text: string) => { message = text; } },
      config, { strapi: backend });
    return allowed ? null : message ?? "REFUSED_WITHOUT_A_MESSAGE";
  });
  assert.equal(await refusal(harness.users.analyst), null, "USAGE_BOB_REFUSED");
  assert.equal(await refusal(harness.users.admin), null, "USAGE_ADMIN_REFUSED");
  type RoleService = {
    findMany: (query: Json) => Promise<Array<{ documentId: string; functions?: Array<{ documentId: string }> }>>;
    update: (query: { documentId: string; data: Json }) => Promise<unknown>;
  };
  const withGranted = async (roleName: string, action: () => Promise<void>) => {
    const { role, grant } = await harness.withBackendFixture(async (backend) => {
      const [found] = await (backend.documents("api::role.role") as unknown as RoleService).findMany({ filters: { name: { $eq: roleName } }, populate: { functions: true }, limit: 1 });
      const [held] = await (backend.documents("api::function.function") as unknown as RoleService).findMany({ filters: { name: { $eq: "Control Details" } }, limit: 1 });
      assert.ok(found && held, `USAGE_GRANT_FIXTURE_MISSING_${roleName}`);
      return { role: found, grant: held };
    });
    const before = (role.functions ?? []).map((entry) => entry.documentId);
    const update = (functions: string[]) => harness.withBackendFixture(async (backend) =>
      (backend.documents("api::role.role") as unknown as RoleService).update({ documentId: role.documentId, data: { functions } }));
    await update([...before, grant.documentId]);
    try { await action(); } finally { await update(before); }
  };
  await withGranted("Requestor", async () => {
    assert.equal(await refusal(harness.users.owner), "CSRM reference data requires a human Security Analyst or the Admin role.", "USAGE_MIS_GRANTED_JANE_WORDING");
  });
  await withGranted("Security Analyst Agent", async () => {
    assert.equal(await refusal(harness.users.serviceAnalystAgent), "CSRM reference record usage is refused to automation identities.", "USAGE_AGENT_WORDING");
  });
  assert.ok(administration.controls.unchanged, "USAGE_FIXTURE");
});

test("the administration lists carry each row's usage, equal to its usage read, and the selectors and pickers never do (Phase 20 D-24; F-W8)", async () => {
  const harness = await harnessPromise;
  const { relations } = await harness.seedRequestWorkflowFixtures();
  const list = await read("/api/v1/information_systems?page=1&pageSize=100&q=&sort=name:asc");
  assert.equal(list.status, 200, `ADMIN_LIST_READ ${JSON.stringify(list.body).slice(0, 300)}`);
  const rows = list.body.data as Array<{ documentId: string; usage: { requests: number; openRisks: number } | null }>;
  const row = rows.find((entry) => entry.documentId === relations.informationSystem);
  assert.ok(row?.usage, "ADMIN_LIST_ROW_WITHOUT_USAGE");
  const usage = (await read(`/api/v1/information_systems/${relations.informationSystem}/usage`)).body.data as { requests: number };
  assert.equal(row.usage.requests, usage.requests, "ADMIN_LIST_REQUESTS_NOT_THE_USAGE_READ");
  // 20-review WA-02 (D-24; X-10; 20-UI-SPEC §11.1): the row's figure is `{n} Risks: {name}, released and open`, opening the
  // released open register list; a risk under assessment naming the system is in neither.
  const fixtures = await harness.seedAssessmentWorkflowFixtures();
  const rowRequest = await harness.createAssessmentRequestFixture({ requestNumber: "USAGE-REQ-ROW", title: "Usage row", requestStatus: "under-review", requestor: "owner" } as never);
  const draft = await harness.createAssessmentFixture({ assessmentNumber: "ASM-USAGE-ROW-DRAFT", assessmentStatus: "draft", assessmentRequest: rowRequest });
  await createRisk(draft, { residualRating: "High", informationSystemImpacted: relations.informationSystem });
  await createRisk(fixtures.releaseFacts.complete, { residualRating: "Low", informationSystemImpacted: relations.informationSystem });
  const relisted = (await read("/api/v1/information_systems?page=1&pageSize=100&q=&sort=name:asc")).body.data as Array<{ documentId: string; usage: { openRisks: number } | null }>;
  const reread = relisted.find((entry) => entry.documentId === relations.informationSystem);
  const released = await total(`/api/v1/risks?stage=released&state=open&system=${relations.informationSystem}`);
  assert.ok(released >= 1 && released < await total(`/api/v1/risks?state=open&system=${relations.informationSystem}`), "ADMIN_LIST_FIXTURE_HOLDS_NO_RISK_UNDER_ASSESSMENT");
  assert.equal(reread?.usage?.openRisks, released, "ADMIN_LIST_OPEN_RISKS_NOT_THE_RELEASED_OPEN_REGISTER");

  // 20-review BX-05 (F-W8): the Requestor's selector and the analyst's picker, as the web calls them, answer rows and no usage.
  const selector = await read("/api/v1/information_systems?q=&page=1&pageSize=25", harness.identities.owner);
  assert.equal(selector.status, 200, `SELECTOR_STATUS ${JSON.stringify(selector.body).slice(0, 200)}`);
  assert.ok(Array.isArray(selector.body.data) && (selector.body.data as unknown[]).length >= 1, "SELECTOR_HAS_NO_ROWS");
  assert.ok(!JSON.stringify(selector.body).includes('"usage"'), "SELECTOR_CARRIES_USAGE");
  // The picker is the bare read (listControls with no query); any query is the Administration list's. 22-16 (Phase 22
  // D-09): the service agent holds no explicit grant, so it reads the picker no longer; the human analyst does.
  const picker = await read("/api/v1/controls", harness.identities.analyst);
  assert.equal(picker.status, 200, `PICKER_STATUS ${JSON.stringify(picker.body).slice(0, 200)}`);
  assert.ok(Array.isArray(picker.body.data) && (picker.body.data as unknown[]).length >= 1, "PICKER_HAS_NO_ROWS");
  assert.ok(!JSON.stringify(picker.body).includes('"usage"'), "PICKER_CARRIES_USAGE");
  const agentPicker = await read("/api/v1/controls", harness.identities.serviceAnalystAgent);
  assert.equal(agentPicker.status, 403, `AGENT_PICKER_STATUS ${JSON.stringify(agentPicker.body).slice(0, 200)}`);
  assert.equal(agentPicker.body.data ?? null, null, "AGENT_PICKER_DISCLOSED_ROWS");
});

/*
 * 20-review BA-01 (D-24; 20-UI-SPEC §11.1): a control's figure by status counts the risks holding that control in that
 * status, one implementation row carrying both; a risk holding this control Implemented and another control Planned is
 * not one of this control's Planned risks.
 */
test("BA-01: a control's Used in figure by status counts its own implementations in that status, never another control's (D-24)", async () => {
  const harness = await harnessPromise;
  const fixtures = await harness.seedAssessmentWorkflowFixtures();
  const administration = await harness.seedAdministrationFixtures();
  const [mine, other] = [administration.controls.unchanged, administration.controls.update];
  const both = await createRisk(fixtures.releaseFacts.complete, { residualRating: "High" });
  await harness.createRiskRegisterMitigationFixture(both, mine, "Implemented");
  await harness.createRiskRegisterMitigationFixture(both, other, "Planned");
  const listed = async (query: string) => {
    const { status, body } = await read(`/api/v1/risks?${query}&pageSize=50`);
    assert.equal(status, 200, `REGISTER_${query}`);
    return (body.data as Array<{ documentId?: string; id?: string }>).map((risk) => risk.documentId ?? risk.id);
  };
  assert.ok((await listed(`control=${mine}&mitigationStatus=Implemented&state=open`)).includes(both), "OWN_STATUS_NOT_LISTED");
  assert.equal((await listed(`control=${mine}&mitigationStatus=Planned&state=open`)).includes(both), false, "ANOTHER_CONTROLS_STATUS_LISTED");
  const usage = (await read(`/api/v1/controls/${mine}/usage`)).body.data as { controlImplementationsByStatus: Record<string, number> };
  for (const [key, value] of [["existing", "Existing"], ["planned", "Planned"], ["implemented", "Implemented"], ["retired", "Retired"]] as const) {
    assert.equal(usage.controlImplementationsByStatus[key], await total(`/api/v1/risks?control=${mine}&mitigationStatus=${value}&state=open`), `CONTROL_USAGE_${key}`);
  }
});
