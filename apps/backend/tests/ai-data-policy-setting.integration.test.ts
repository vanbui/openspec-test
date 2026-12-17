import assert from "node:assert/strict";
import path from "node:path";
import test, { after, afterEach } from "node:test";

import type { AssessmentContextRecords } from "../src/csrm/ai/assessment-context";
import { aiPolicySourceNotice } from "../src/csrm/ai/data-policy";
import { uatALikeRecords } from "./fixtures/uat-a-like-context";
import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 22 (22-06; D-16; G-B10; T-22-14): the Admin's recorded AI data policy over the deployment bootstrap. Until the
 * Admin records one, CSRM_AI_DATA_CLASSIFICATION_CEILING bootstraps the ceiling exactly as 12 D-27 defines it; once
 * recorded, the Admin's value governs every caller of readAiDataPolicyConfiguration and evaluateAiDataPolicy (the
 * built callers unchanged): an enqueue, the hub's jobs read and a queued job when it runs. An unclassified request
 * takes the Admin's default classification. This harness boots with the deployment ceiling Restricted; each test
 * restores what it changed in its own teardown (the setting rows deleted and the mounted store emptied).
 */
const harnessPromise = startAuthorizationHttpHarness({ aiDataClassificationCeiling: "Restricted" });
after(async () => (await harnessPromise).close());

type Json = Record<string, any>;
type Harness = AuthorizationHttpHarness;

// Tests compile into `.tmp/tests-dist/tests`; three parents resolve apps/backend, whose `dist` Strapi mounts.
const backendDir = path.resolve(__dirname, "..", "..", "..");
const mounted = (...parts: string[]) => require(path.join(backendDir, "dist", "src", ...parts));

const SETTING_UID = "api::csrm-configuration-setting.csrm-configuration-setting";
const CHANGE_UID = "api::csrm-configuration-change.csrm-configuration-change";
const AI_POLICY = "/api/v1/configuration_settings/ai-data-policy";

type Rows = { deleteMany: (query: Json) => Promise<unknown> };
const rowsOf = (backend: unknown, uid: string) => (backend as { db: { query: (uid: string) => Rows } }).db.query(uid);

/* Every test leaves the database and the mounted store as a fresh boot reads them: no setting row, no change row. */
afterEach(async () => {
  const h = await harnessPromise;
  await h.withBackendFixture(async (backend) => {
    await rowsOf(backend, CHANGE_UID).deleteMany({ where: {} });
    await rowsOf(backend, SETTING_UID).deleteMany({ where: {} });
  });
  (mounted("csrm", "configuration", "configuration-store.js") as { resetConfigurationStore: () => void }).resetConfigurationStore();
});

async function body(response: Response): Promise<Json> {
  const text = await response.text();
  return text ? JSON.parse(text) as Json : {};
}

/** The Admin records the AI data policy from its current read, with a reason. */
async function recordPolicy(h: Harness, value: { ceiling: string | null; unclassifiedDefault: string }): Promise<Json> {
  const current = (await body(await h.request({ path: AI_POLICY, identity: h.identities.admin }))).data;
  const response = await h.request({
    path: AI_POLICY,
    identity: h.identities.admin,
    init: {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ value: { schemaVersion: 1, ...value }, expectedVersion: current.version, reason: "Risk Committee 2026-12-01: AI data policy" }),
    },
  });
  const payload = await body(response);
  assert.equal(response.status, 200, JSON.stringify(payload).slice(0, 300));
  return payload.data;
}

async function jobsPolicy(h: Harness, requestId: string): Promise<Json> {
  const response = await h.request({ path: `/api/v1/assessment_requests/${requestId}/generation_jobs`, identity: h.identities.analyst });
  const payload = await body(response);
  assert.equal(response.status, 200, JSON.stringify(payload).slice(0, 300));
  // 22-15 (D-03 item 8): the manual start block rides beside the policy; manual-start.integration pins it.
  const { manualStart, ...policy } = payload.data.aiPolicy as Json;
  assert.ok(manualStart !== undefined, "THE_POLICY_HAS_NO_MANUAL_START");
  return policy;
}

let sequence = 0;
async function submittedRequest(h: Harness, classification: string | null): Promise<string> {
  sequence += 1;
  const assets = classification === null
    ? []
    : [await h.createFixtureDocument("api::csrm-information-asset.csrm-information-asset", { name: `AI setting asset ${sequence}`, dataClassification: classification })];
  return h.createFixtureDocument("api::csrm-assessment-request.csrm-assessment-request", {
    requestNumber: `AI-SETTING-${String(sequence).padStart(3, "0")}`, title: `AI setting ${sequence}`, requestStatus: "submitted", requestor: h.users.owner, informationAssets: assets,
  });
}

async function terminalJob(h: Harness, jobPath: string): Promise<Json> {
  let data: Json = {};
  for (let attempt = 0; attempt < 300; attempt++) {
    data = (await body(await h.request({ path: jobPath, identity: h.identities.analyst }))).data;
    if (data.status === "completed" || data.status === "failed") return data;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return data;
}

test("the default harness's empty ceiling in development allows generation, and the jobs read's ceiling is null (12 D-27 unchanged)", async () => {
  const h = await harnessPromise;
  const requestId = await submittedRequest(h, "Restricted");
  const policy = await h.withAiDataClassificationCeiling("", () => jobsPolicy(h, requestId));
  assert.deepEqual(policy, { status: "allowed", reason: null, requestClassification: "Restricted", classificationSource: "assets", ceiling: null });
  const source = (await body(await h.request({ path: AI_POLICY, identity: h.identities.admin }))).data.source;
  assert.equal(await h.withAiDataClassificationCeiling("", async () => (await body(await h.request({ path: AI_POLICY, identity: h.identities.admin }))).data.source), "none");
  assert.equal(source, "deployment", "CSRM_AI_DATA_CLASSIFICATION_CEILING bootstraps the ceiling");
});

test("the Admin's recorded ceiling replaces CSRM_AI_DATA_CLASSIFICATION_CEILING: a Restricted request allowed under the deployment's Restricted is refused under the Admin's Internal (D-16)", async () => {
  const h = await harnessPromise;
  const requestId = await submittedRequest(h, "Restricted");
  assert.deepEqual(await jobsPolicy(h, requestId), { status: "allowed", reason: null, requestClassification: "Restricted", classificationSource: "assets", ceiling: "Restricted" }, "THE_BOOTSTRAP_ALLOWS");

  const recorded = await recordPolicy(h, { ceiling: "Internal", unclassifiedDefault: "Internal" });
  assert.equal(recorded.source, "setting");
  const before = await h.getRequest(requestId);
  await h.withProviderCallRecorder(async (counts) => {
    const response = await h.request({ path: `/api/v1/assessment_requests/${requestId}/generate_questionnaire`, identity: h.identities.analyst, init: { method: "POST" } });
    const payload = await body(response);
    assert.equal(response.status, 409, JSON.stringify(payload).slice(0, 300));
    assert.deepEqual(payload.error.details, { reason: "AI_CLASSIFICATION_ABOVE_CEILING" });
    assert.match(payload.error.message, /Restricted.*Internal/);
    assert.equal(counts.questionnaire(), 0, "A_PROVIDER_WAS_CALLED");
  });
  assert.deepEqual(await jobsPolicy(h, requestId), { status: "refused", reason: "AI_CLASSIFICATION_ABOVE_CEILING", requestClassification: "Restricted", classificationSource: "assets", ceiling: "Internal" }, "THE_HUB_READS_THE_ADMINS_CEILING");
  assert.deepEqual(await h.getRequest(requestId), before, "A_REFUSAL_CHANGED_THE_REQUEST");
  assert.deepEqual(await h.listAiRunsForRequest(requestId), [], "A_REFUSAL_CREATED_A_RUN");

  // The boot names the source once when the two differ.
  assert.equal(
    aiPolicySourceNotice("Internal", "Restricted"),
    "CSRM AI data policy: the Admin's recorded ceiling Internal applies; CSRM_AI_DATA_CLASSIFICATION_CEILING (Restricted) is ignored.",
  );
  assert.equal(aiPolicySourceNotice("Restricted", "Restricted"), null, "THE_SAME_VALUE_NEEDS_NO_NOTICE");
  assert.equal(aiPolicySourceNotice(undefined, "Restricted"), null, "NO_RECORDED_POLICY_NEEDS_NO_NOTICE");
  assert.equal(aiPolicySourceNotice("Internal", null), null, "NO_DEPLOYMENT_VALUE_NEEDS_NO_NOTICE");
  const lines: string[] = [];
  await h.withBackendFixture(async (backend) => {
    const log = { info: (line: string) => lines.push(line), warn: () => undefined, error: () => undefined, debug: () => undefined };
    const instance = new Proxy(backend as object, { get: (target, key) => key === "log" ? log : (target as Record<PropertyKey, unknown>)[key] });
    await (mounted("api", "csrm-configuration-setting", "services", "configuration-settings.js") as { loadConfigurationStore: (strapi: unknown) => Promise<void> }).loadConfigurationStore(instance);
  });
  assert.deepEqual(lines.filter((line) => line.startsWith("CSRM AI data policy:")), [aiPolicySourceNotice("Internal", "Restricted")], "ONE_BOOT_NOTICE");
});

test("a job queued under the deployment's Restricted ceiling is refused when it runs after the Admin lowers it to Internal (D-16; T-22-14)", async () => {
  const h = await harnessPromise;
  const requestId = await submittedRequest(h, "Restricted");
  await h.withProviderCallRecorder(async (counts) => {
    const job = await h.withHeldAiContext(async ({ reached, release }) => {
      const started = await h.request({ path: `/api/v1/assessment_requests/${requestId}/generate_questionnaire`, identity: h.identities.analyst, init: { method: "POST" } });
      assert.equal(started.status, 202, `queued under the bootstrap: ${await started.clone().text()}`);
      const { jobId } = (await body(started)).data;
      await reached;
      await recordPolicy(h, { ceiling: "Internal", unclassifiedDefault: "Internal" });
      release();
      return terminalJob(h, `/api/v1/questionnaire_generation_jobs/${jobId}`);
    });
    assert.equal(job.status, "failed", JSON.stringify(job));
    assert.equal(job.attempt, 1);
    assert.equal(job.failureCode, "AI_CLASSIFICATION_ABOVE_CEILING", "JOB_FAILURE_CODE");
    assert.match(String(job.failureMessage), /Restricted.*Internal/);
    assert.equal(counts.questionnaire(), 0, "A_PROVIDER_WAS_CALLED");
  });
  assert.deepEqual(await h.listAiRunsForRequest(requestId), [], "THE_REFUSED_JOB_CREATED_A_RUN");
  const request = await h.getRequest(requestId);
  assert.deepEqual([request?.requestStatus, request?.questionnaire ?? null], ["submitted", null], "THE_REFUSED_JOB_SAVED_A_QUESTIONNAIRE");
});

test("an unclassified request takes the Admin's default classification, in the policy and in a context built without one (D-16)", async () => {
  const h = await harnessPromise;
  const requestId = await submittedRequest(h, null);
  assert.deepEqual(await jobsPolicy(h, requestId), { status: "allowed", reason: null, requestClassification: "Internal", classificationSource: "default", ceiling: "Restricted" }, "THE_BUILT_DEFAULT");

  await recordPolicy(h, { ceiling: "Restricted", unclassifiedDefault: "Restricted" });
  assert.deepEqual(await jobsPolicy(h, requestId), { status: "allowed", reason: null, requestClassification: "Restricted", classificationSource: "default", ceiling: "Restricted" }, "THE_ADMINS_DEFAULT");
  const dataPolicy = mounted("csrm", "ai", "data-policy.js") as { requestClassification: (assets: unknown[]) => unknown };
  assert.deepEqual(dataPolicy.requestClassification([]), { level: "Restricted", source: "default" });
  assert.deepEqual(dataPolicy.requestClassification([{ dataClassification: "Public" }]), { level: "Public", source: "assets" }, "A_CLASSIFIED_ASSET_GOVERNS");

  const records = uatALikeRecords();
  const unclassified: AssessmentContextRecords = { ...records, assets: records.assets.map((asset) => ({ ...asset, dataClassification: null })) };
  const context = (mounted("csrm", "ai", "assessment-context.js") as { buildAssessmentContext: (records: unknown, input: unknown) => { summary: Json } })
    .buildAssessmentContext(unclassified, { operation: "questionnaire-generation" });
  assert.deepEqual(context.summary.classification, { level: "Restricted", source: "default", ceiling: null, decision: "allowed" }, "THE_CONTEXT_TAKES_THE_ADMINS_DEFAULT");

  // The Admin's default above the Admin's ceiling refuses the unclassified request.
  await recordPolicy(h, { ceiling: "Internal", unclassifiedDefault: "Restricted" });
  assert.deepEqual(await jobsPolicy(h, requestId), { status: "refused", reason: "AI_CLASSIFICATION_ABOVE_CEILING", requestClassification: "Restricted", classificationSource: "default", ceiling: "Internal" });
});

/*
 * 22 review F HI-01 and F MD-01 / R MD-02: the policy's read serves the ceiling in force with where it comes from, and the
 * runtime fact by Strapi's own rule (isDevelopmentRuntime), so the web words what applies and edits from it, never from
 * the stored value's code default or its own environment. Every other setting's read carries none of the three.
 */
test("the AI data policy read serves the ceiling in force, where it comes from and whether the runtime is development, in the list and the setting's read (22 review F HI-01, F MD-01)", async () => {
  const h = await harnessPromise;
  const { isDevelopmentRuntime } = mounted("platform", "development-runtime.js") as { isDevelopmentRuntime: (env: NodeJS.ProcessEnv) => boolean };
  const development = isDevelopmentRuntime(process.env);
  assert.equal(development, true, "THE_HARNESS_RUNS_IN_DEVELOPMENT");
  const read = async () => (await body(await h.request({ path: AI_POLICY, identity: h.identities.admin }))).data as Json;
  const listed = async () => ((await body(await h.request({ path: "/api/v1/configuration_settings", identity: h.identities.admin }))).data as Json[]);
  const facts = (setting: Json) => [setting.source, setting.ceilingInForce, setting.developmentRuntime];

  // Before the Admin records one, the deployment's Restricted is in force although the stored value's ceiling is null.
  const bootstrap = await read();
  assert.equal((bootstrap.value as Json).ceiling, null, "THE_CODE_DEFAULT_VALUE");
  assert.deepEqual(facts(bootstrap), ["deployment", "Restricted", development], "THE_DEPLOYMENT_CEILING_IN_FORCE");
  const inList = (await listed()).find((setting) => setting.key === "ai-data-policy")!;
  assert.deepEqual(facts(inList), ["deployment", "Restricted", development], "THE_LIST_SERVES_THE_SAME_FACTS");
  for (const other of (await listed()).filter((setting) => setting.key !== "ai-data-policy")) {
    assert.deepEqual([other.source, other.ceilingInForce, other.developmentRuntime], [undefined, undefined, undefined], `ONLY_THE_POLICY_${other.key}`);
  }
  assert.deepEqual(await h.withAiDataClassificationCeiling("", async () => facts(await read())), ["none", null, development], "NO_CEILING_ANYWHERE");

  // Once recorded, the Admin's value governs whole, a null ceiling included.
  const recorded = await recordPolicy(h, { ceiling: "Internal", unclassifiedDefault: "Restricted" });
  assert.deepEqual(facts(recorded), ["setting", "Internal", development], "THE_ADMINS_CEILING_IN_FORCE");
  const cleared = await recordPolicy(h, { ceiling: null, unclassifiedDefault: "Restricted" });
  assert.deepEqual(facts(cleared), ["setting", null, development], "A_RECORDED_NULL_IS_NO_CEILING");
});
