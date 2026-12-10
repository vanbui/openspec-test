import assert from "node:assert/strict";
import path from "node:path";
import test, { after, afterEach } from "node:test";

import { deriveRating, DEFAULT_RISK_BANDS, isConsequence, isLikelihood, type RiskBands } from "../src/csrm/risk-scale";
import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 22 (22-06; D-13; B-W2; T-22-06b): a band change applies forward. A run validates under the bands current when it
 * validates: a draft queued before the Admin stores new bands and run after it stores ratings derived under the new
 * bands, and a proposal derived under the old bands but checked after the change fails the proposal check closed (the
 * provider's output is refused) and stores nothing, so no rating off the current scale is ever stored. Each test
 * restores the setting in its own teardown (the setting rows deleted and the mounted store emptied).
 */
const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

type Json = Record<string, any>;
type Harness = AuthorizationHttpHarness;

// Tests compile into `.tmp/tests-dist/tests`; three parents resolve apps/backend, whose `dist` Strapi mounts.
const backendDir = path.resolve(__dirname, "..", "..", "..");
const mounted = (...parts: string[]) => require(path.join(backendDir, "dist", "src", ...parts));

const SETTING_UID = "api::csrm-configuration-setting.csrm-configuration-setting";
const CHANGE_UID = "api::csrm-configuration-change.csrm-configuration-change";
const NEW_BANDS: RiskBands = { lowMax: 4, moderateMax: 8, highMax: 12 };

type Rows = { deleteMany: (query: Json) => Promise<unknown> };
const rowsOf = (backend: unknown, uid: string) => (backend as { db: { query: (uid: string) => Rows } }).db.query(uid);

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

/** The Admin stores the new bands from the current read of the scale, with a reason. */
async function storeNewBands(h: Harness): Promise<void> {
  const settingPath = "/api/v1/configuration_settings/risk-scale";
  const current = (await body(await h.request({ path: settingPath, identity: h.identities.admin }))).data;
  const response = await h.request({
    path: settingPath,
    identity: h.identities.admin,
    init: {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ value: { ...current.value, bands: NEW_BANDS }, expectedVersion: current.version, reason: "Risk Committee 2026-12-01: tighter bands" }),
    },
  });
  assert.equal(response.status, 200, JSON.stringify(await body(response)).slice(0, 300));
}

async function terminalJob(h: Harness, jobId: string): Promise<Json> {
  let data: Json = {};
  for (let attempt = 0; attempt < 300; attempt++) {
    data = (await body(await h.request({ path: `/api/v1/assessment_draft_jobs/${jobId}`, identity: h.identities.analyst }))).data;
    if (data.status === "completed" || data.status === "failed") return data;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return data;
}

async function startDraft(h: Harness, questionnaireId: string): Promise<string> {
  const started = await h.request({ path: `/api/v1/questionnaires/${questionnaireId}/generate_assessment`, identity: h.identities.analyst, init: { method: "POST" } });
  const payload = await body(started);
  assert.equal(started.status, 202, JSON.stringify(payload).slice(0, 300));
  return String(payload.data.jobId);
}

function ratingUnder(bands: RiskBands, likelihood: unknown, consequence: unknown): string | null {
  return isLikelihood(likelihood) && isConsequence(consequence) ? deriveRating(likelihood, consequence, bands) : null;
}

test("a draft queued before the Admin stores new bands and run after it stores ratings derived under the new bands (B-W2)", async () => {
  const h = await harnessPromise;
  const fixture = await h.seedUatALikeRequest("SCALE-QUEUED");
  const job = await h.withHeldAiContext(async ({ reached, release }) => {
    const jobId = await startDraft(h, fixture.questionnaireId);
    await reached;
    await storeNewBands(h);
    release();
    return terminalJob(h, jobId);
  });
  assert.equal(job.status, "completed", JSON.stringify(job));
  const risks = await h.listRisksForAssessment(String(job.assessmentId));
  assert.ok(risks.length > 0, "THE_DRAFT_STORED_NO_RISK");
  let straddling = 0;
  for (const risk of risks) {
    for (const [likelihood, consequence, rating] of [
      [risk.inherentLikelihood, risk.highestInherentConsequence, risk.inherentRating],
      [risk.residualLikelihood, risk.highestResidualConsequence, risk.residualRating],
    ]) {
      assert.equal(rating, ratingUnder(NEW_BANDS, likelihood, consequence), `${String(risk.riskNumber)} ${String(likelihood)} x ${String(consequence)}`);
      if (ratingUnder(DEFAULT_RISK_BANDS, likelihood, consequence) !== rating) straddling += 1;
    }
  }
  assert.ok(straddling > 0, "NO_STORED_RATING_DIFFERS_BETWEEN_THE_TWO_BAND_SETS");
  // The third-party risk (Possible x Moderate, 9) is Moderate under decision 8's bands, where the deterministic draft
  // proposes Accept; under the new bands it is High, so the proposal is Treat (accept-not-permitted), never an Accept
  // the AI may not propose.
  const thirdParty = risks.find((risk) => risk.riskCategory === "Third party");
  assert.ok(thirdParty, "THE_THIRD_PARTY_RISK_IS_MISSING");
  assert.deepEqual([thirdParty.residualRating, thirdParty.treatmentAction], ["High", "Treat"], "ACCEPT_NARROWED_UNDER_THE_NEW_BANDS");
});

test("a proposal derived under the old bands and checked after the change fails the proposal check closed and stores nothing (B-W2)", async () => {
  const h = await harnessPromise;
  const fixture = await h.seedUatALikeRequest("SCALE-STRADDLING");
  type Provider = { generate: (...args: unknown[]) => Promise<unknown> };
  const provider = (mounted("api", "csrm-assessment", "services", "deterministic-assessment-draft-provider.js") as { deterministicAssessmentDraftProvider: Provider }).deterministicAssessmentDraftProvider;
  const originalGenerate = provider.generate;
  const seen: { proposal: Json | null } = { proposal: null };
  // The provider builds and checks its proposal under the bands of the moment; the Admin changes them before the
  // workflow's own check of that proposal, which then runs under the new bands.
  provider.generate = async (...args: unknown[]) => {
    const proposal = await originalGenerate.apply(provider, args) as Json;
    seen.proposal = proposal;
    await storeNewBands(h);
    return proposal;
  };
  let job: Json;
  try {
    job = await terminalJob(h, await startDraft(h, fixture.questionnaireId));
  } finally {
    provider.generate = originalGenerate;
  }
  assert.ok(seen.proposal, "THE_PROVIDER_WAS_NOT_CALLED");
  const proposed = seen.proposal.risks as Json[];
  assert.ok(proposed.some((risk) => ratingUnder(DEFAULT_RISK_BANDS, risk.inherentLikelihood, risk.highestInherentConsequence) !== ratingUnder(NEW_BANDS, risk.inherentLikelihood, risk.highestInherentConsequence)), "NO_PROPOSED_RATING_STRADDLES_THE_CHANGE");
  assert.equal(job.status, "failed", JSON.stringify(job));
  assert.equal(job.failureCode, "DRAFT_GENERATION_FAILED", "THE_WORKFLOW_CHECK_REFUSES_THE_PROVIDERS_OUTPUT");
  assert.equal(job.assessmentId ?? null, null, "AN_ASSESSMENT_WAS_STORED");
  const request = await h.getRequest(fixture.requestId);
  assert.equal(request?.assessment ?? null, null, "THE_REQUEST_HAS_AN_ASSESSMENT");
  const runs = await h.listAiRunsForRequest(fixture.requestId);
  assert.equal(runs.length, 1, "ONE_RUN");
  assert.equal(runs[0].status, "failed", JSON.stringify(runs[0]).slice(0, 300));
});
