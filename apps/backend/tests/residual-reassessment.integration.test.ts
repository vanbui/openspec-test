import assert from "node:assert/strict";
import path from "node:path";
import test, { after } from "node:test";

import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 17 "Reassess residual risk" on a mounted Strapi (17-14; D-46 to D-50; ASSESS-13; SC4; UAT-026;
 * docs/contract-gaps/phase-17-response-rounds.md "Residual Reassessment" and the Phase 17 amendment to
 * phase-12-ai-run-record-and-provenance.md). Once the controls are recorded, a human Security Analyst asks the AI to
 * reassess residual risk, for one Risk or for every eligible Risk, through POST /api/v1/risk_assessments/{assessmentId}/
 * residual_reassessments: a job in Phase 16's risk proposal job family whose run proposes, per Risk, the residual
 * likelihood and consequence with the derived rating and the residual rationale. The analyst confirms each unit through
 * Phase 12's decision operation; the AI never changes the record by itself. Controls are recorded through 17-09's,
 * 17-11's and 17-13's operations, on this file's own fixtures; every suite uses the deterministic provider.
 */

// Emitted to `.tmp/tests-dist/tests`, so three parents up is the Strapi application.
const strapiDir = path.resolve(__dirname, "..", "..", "..");

const harnessPromise = startAuthorizationHttpHarness();
after(async () => {
  holdModule().setDeterministicResidualReassessmentHold?.(null);
  await (await harnessPromise).close();
});

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const RISK_UID = "api::csrm-risk.csrm-risk";
const CONTROL_UID = "api::csrm-control.csrm-control";
const ITEM_UID = "api::csrm-response-item.csrm-response-item";
const RUN_UID = "api::csrm-ai-run.csrm-ai-run";

type Json = Record<string, unknown>;
type Harness = AuthorizationHttpHarness;
type Documents = { findMany: (input: Json) => Promise<Json[]> };
const documents = (backend: unknown, uid: string): Documents => (backend as { documents: (uid: string) => Documents }).documents(uid);

/* The compiled modules the running Strapi loaded (the require cache is shared in this process). */
type CompiledWorkflow = { settledRiskProposalJob: (strapi: unknown, jobId: string) => Promise<Json | null> };
function workflowModule(): CompiledWorkflow {
  return require(path.join(strapiDir, "dist", "src", "csrm", "ai", "risk-proposals", "risk-proposal-workflow.js")) as CompiledWorkflow;
}
type HoldModule = { setDeterministicResidualReassessmentHold?: (promise: Promise<unknown> | null) => void };
function holdModule(): HoldModule {
  try {
    return require(path.join(strapiDir, "dist", "src", "csrm", "ai", "residual-reassessment", "residual-reassessment-providers.js")) as HoldModule;
  } catch {
    return {};
  }
}

function relationId(value: unknown): string | null {
  return typeof value === "object" && value !== null && typeof (value as { documentId?: unknown }).documentId === "string"
    ? (value as { documentId: string }).documentId
    : null;
}

type Reply = { status: number; data: Json | null; reason: string | null; message: string | null };

async function call(h: Harness, identity: string, method: "GET" | "POST" | "PUT", requestPath: string, body?: unknown): Promise<Reply> {
  const response = await h.request({
    path: requestPath,
    identity,
    init: { method, ...(body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }) },
  });
  const parsed = (await response.json().catch(() => null)) as { data?: Json; error?: { message?: string; details?: { reason?: string } } } | null;
  return { status: response.status, data: parsed?.data ?? null, reason: parsed?.error?.details?.reason ?? null, message: parsed?.error?.message ?? null };
}

const reassessPath = (assessmentId: string) => `/api/v1/risk_assessments/${assessmentId}/residual_reassessments`;
const proposalsPath = (assessmentId: string) => `/api/v1/risk_assessments/${assessmentId}/ai_proposals`;
const decisionsPath = (assessmentId: string) => `/api/v1/risk_assessments/${assessmentId}/ai_proposal_decisions`;
const jobPath = (jobId: string) => `/api/v1/risk_proposal_jobs/${jobId}`;

let sequence = 0;
let controlSequence = 0;

/* A library control of this file's own, so no draft ever implemented it. */
async function libraryControl(h: Harness, name: string): Promise<{ controlId: string; controlNumber: string; name: string }> {
  controlSequence += 1;
  const controlNumber = `P17R-CTL-${String(controlSequence).padStart(3, "0")}`;
  const controlId = await h.createFixtureDocument(CONTROL_UID as never, { controlNumber, name, framework: "Phase 17 residual fixtures" });
  return { controlId, controlNumber, name };
}

type Fixture = { requestId: string; assessmentId: string; riskIds: string[] };

/*
 * Jane's request, drafted by Bob through 12-06's deterministic job and assigned to Bob, made ready to release for
 * response (17-09's fixture, written directly): the first Risk owned by the risk owner, every other Risk by Jane, each
 * with inherent Likely × Major and residual Possible × Moderate.
 */
async function readyAssessment(h: Harness, label: string): Promise<Fixture> {
  sequence += 1;
  const fixture = await h.seedUatALikeRequest(`RESIDUAL-${label}-${sequence}`);
  const { assessmentId } = await h.runAssessmentDraftJobFixture(fixture.questionnaireId, h.users.analyst);
  await h.updateFixtureDocument(REQUEST_UID, fixture.requestId, { assignedAnalyst: h.users.analyst, assignedBy: h.users.analyst, assignedAt: new Date().toISOString() });
  await h.setRequestStatusFixture(fixture.requestId, "under-review");
  const assessment = await h.getAssessment(assessmentId);
  const riskIds = ((assessment?.risks as Json[] | undefined) ?? [])
    .sort((left, right) => String(left.riskNumber).localeCompare(String(right.riskNumber)))
    .map((risk) => String(risk.documentId));
  assert.ok(riskIds.length >= 2, "RESIDUAL_DRAFT_NEEDS_TWO_RISKS");
  await h.updateFixtureDocument(ASSESSMENT_UID, assessmentId, {
    assessmentStatus: "in-review", reviewedBy: h.users.analyst, aiProvenance: null,
    summary: "Payroll changes are reviewed before each pay run.", overallRating: "High", overallRiskRationale: "Material payroll exposure remains.",
  });
  for (const [index, riskId] of riskIds.entries()) {
    await h.updateFixtureDocument(RISK_UID, riskId, {
      aiProvenance: null,
      riskStatement: `Unsigned payment file ${index + 1} could be altered before the pay run.`,
      inherentLikelihood: "Likely", highestInherentConsequence: "Major", inherentRating: "High",
      residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRating: "Moderate",
      residualRatingRationale: null,
      treatmentAction: "Accept", targetDate: "2027-08-30",
      riskOwner: index === 0 ? h.users.riskOwner : h.users.owner,
    });
  }
  return { requestId: fixture.requestId, assessmentId, riskIds };
}

function json(method: string, body?: unknown): RequestInit {
  return body === undefined ? { method } : { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}

async function ok(response: Response): Promise<Json> {
  assert.equal(response.status, 200, await response.clone().text());
  return (await response.json() as { data: Json }).data;
}

/* A due date the server accepts: `days` from today (UTC), as a calendar date. */
function dueIn(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

/*
 * The journey to recorded controls (17-09, 17-11, 17-13): round 1 opens, Jane proposes a Planned control on her Risk (the
 * second, the "Internet exposure" risk, with residual Unlikely × Minor), the round closes and Bob adds it to the risk as a
 * mitigation control. Returns the control implementation and its label (the control's number and name).
 */
async function recordedPlannedControl(h: Harness, label: string): Promise<Fixture & { janeRisk: string; implementationId: string; controlLabel: string }> {
  const fixture = await readyAssessment(h, label);
  const janeRisk = fixture.riskIds[1];
  await h.updateFixtureDocument(RISK_UID, janeRisk, {
    riskStatement: "Internet exposure of the payroll portal could let an outsider reach payroll data.",
    residualLikelihood: "Unlikely", highestResidualConsequence: "Minor", residualRating: "Low",
  });
  const opened = await h.request({ path: `/api/v1/risk_assessments/${fixture.assessmentId}/response_rounds`, identity: h.identities.analyst, init: json("POST", {}) });
  assert.equal(opened.status, 201, await opened.clone().text());
  const saved = await ok(await h.request({ path: `/api/v1/risk_assessments/${fixture.assessmentId}/my_response`, identity: h.identities.owner, init: json("PUT", { expectedSavedAt: null, draft: {
    schemaVersion: 1, nothingToAdd: false,
    risks: [{ riskId: janeRisk, controls: [{ key: "c1", title: "Web application firewall", status: "Planned", ownerId: h.users.riskOwner, dueDate: dueIn(60) }] }],
  } }) }));
  await ok(await h.request({ path: `/api/v1/risk_assessments/${fixture.assessmentId}/my_response/submit`, identity: h.identities.owner, init: json("POST", { expectedSavedAt: saved.savedAt }) }));
  await ok(await h.request({ path: `/api/v1/risk_assessments/${fixture.assessmentId}/response_rounds/1/close`, identity: h.identities.analyst, init: json("POST", {}) }));
  const items = await h.withBackendFixture(async (backend) => documents(backend, ITEM_UID).findMany({
    filters: { assessment: { documentId: { $eq: fixture.assessmentId } } }, sort: ["id:asc"],
  }));
  const item = items.find((entry) => (entry.proposal as Json | null)?.key === "c1");
  assert.ok(item, "PROPOSED_CONTROL_MISSING");
  const control = await libraryControl(h, "Web application firewall in front of the payroll portal");
  const decided = await ok(await h.request({
    path: `/api/v1/risk_assessments/${fixture.assessmentId}/response_decisions`, identity: h.identities.analyst,
    init: json("POST", { decisions: [{ itemId: item.documentId, action: "accept", accept: { controlId: control.controlId } }] }),
  }));
  const implementationId = String((decided.applied as Json[])[0].controlImplementationId);
  return { ...fixture, janeRisk, implementationId, controlLabel: `${control.controlNumber} · ${control.name}` };
}

async function settled(h: Harness, jobId: string): Promise<Json> {
  const job = await h.withBackendFixture((backend) => workflowModule().settledRiskProposalJob(backend, jobId));
  assert.ok(job, "RESIDUAL_JOB_NOT_FOUND");
  return job;
}

/* Starts "Reassess residual risk" as `identity`, waits for the job and returns its final read over HTTP. */
async function reassessAndWait(h: Harness, identity: string, assessmentId: string, body?: unknown): Promise<Json> {
  const started = await call(h, identity, "POST", reassessPath(assessmentId), body);
  assert.equal(started.status, 202, `REASSESSMENT_NOT_ACCEPTED_${started.status}_${started.reason}_${started.message}`);
  const jobId = String(started.data?.jobId);
  await settled(h, jobId);
  const read = await call(h, identity, "GET", jobPath(jobId));
  assert.equal(read.status, 200, "JOB_READ_REFUSED");
  return read.data as Json;
}

async function runOf(h: Harness, runId: string): Promise<Json> {
  const [run] = await h.withBackendFixture(async (backend) => documents(backend, RUN_UID).findMany({
    filters: { documentId: { $eq: runId } },
    populate: { initiatedBy: { fields: ["documentId"] }, risk: { fields: ["documentId"] }, assessment: { fields: ["documentId"] } },
    limit: 1,
  }));
  assert.ok(run, "RUN_MISSING");
  return run;
}

async function readProposals(h: Harness, assessmentId: string): Promise<Json> {
  const read = await call(h, h.identities.analyst, "GET", proposalsPath(assessmentId));
  assert.equal(read.status, 200, `PROPOSALS_READ_${read.status}_${read.message}`);
  return read.data as Json;
}

const itemsOfRun = (proposals: Json, runId: string): Json[] => (proposals.items as Json[]).filter((item) => item.runId === runId);
const unitOf = (items: Json[], unitKey: string): Json => {
  const found = items.find((item) => item.unitKey === unitKey);
  assert.ok(found, `UNIT_${unitKey}_MISSING`);
  return found;
};

async function readiness(h: Harness, assessmentId: string, key: string): Promise<Json | undefined> {
  const read = await call(h, h.identities.analyst, "GET", `/api/v1/risk_assessments/${assessmentId}`);
  assert.equal(read.status, 200, `DETAIL_${read.status}_${read.message}`);
  // Phase 17.1 (17.1-10): the Decisions on AI proposals requirement is submission readiness's.
  return ((read.data?.submissionReadiness as Json).requirements as Json[]).find((entry) => entry.key === key);
}

const RESIDUAL_FIELDS = ["residualLikelihood", "highestResidualConsequence", "residualRating", "residualRatingRationale"] as const;
const residualValues = (risk: Json | null): Json => Object.fromEntries(RESIDUAL_FIELDS.map((field) => [field, risk?.[field] ?? null]));

test("Bob reassesses one risk's residual risk: a recorded job whose run proposes Rare × Minor (Low) and a rationale citing the accepted planned control, and changes nothing by itself (D-46 to D-49, ASSESS-13 criterion 1)", async () => {
  const h = await harnessPromise;
  const fixture = await recordedPlannedControl(h, "TRACER");
  const riskBefore = await h.getRisk(fixture.janeRisk);
  const assessmentBefore = await h.getAssessment(fixture.assessmentId);
  assert.deepEqual(residualValues(riskBefore), { residualLikelihood: "Unlikely", highestResidualConsequence: "Minor", residualRating: "Low", residualRatingRationale: null });

  const job = await reassessAndWait(h, h.identities.analyst, fixture.assessmentId, { riskIds: [fixture.janeRisk] });
  assert.equal(job.status, "completed", `RESIDUAL_JOB_${String(job.failureCode)}_${String(job.failureMessage)}`);
  assert.equal(job.operation, "residual-reassessment");
  assert.equal(job.assessmentId, fixture.assessmentId);
  assert.equal(job.riskId, fixture.janeRisk, "A_ONE_RISK_JOB_NAMES_ITS_RISK");
  assert.equal((job.initiatedBy as Json | null)?.documentId, h.users.analyst, "JOB_DOES_NOT_NAME_BOB");
  const runId = String(job.runId);

  const run = await runOf(h, runId);
  assert.equal(run.operation, "residual-reassessment");
  assert.equal(run.status, "completed");
  assert.equal(relationId(run.risk), fixture.janeRisk, "THE_RUN_NAMES_ITS_RISK");
  assert.equal(relationId(run.assessment), fixture.assessmentId);
  assert.equal(relationId(run.initiatedBy), h.users.analyst, "RUN_DOES_NOT_NAME_BOB");
  assert.equal(run.providerName, "deterministic-residual-reassessment");
  assert.equal(run.instruction ?? null, null);
  const summary = run.contextSummary as Json;
  assert.equal(summary.operation, "residual-reassessment");
  assert.deepEqual(summary.instruction, { source: "default-task" });
  assert.deepEqual(summary.riskProposals, { scope: "risk", risksListed: 1, withdrawnListed: 0, rejectedListed: 0, openListed: 0, controlsListed: 1, focus: null });

  // The AI changed nothing by itself: the risk and the assessment read exactly as before the job.
  assert.deepEqual(await h.getRisk(fixture.janeRisk), riskBefore, "THE_JOB_CHANGED_THE_RISK");
  assert.deepEqual(await h.getAssessment(fixture.assessmentId), assessmentBefore, "THE_JOB_CHANGED_THE_ASSESSMENT");

  const proposals = await readProposals(h, fixture.assessmentId);
  const items = itemsOfRun(proposals, runId);
  assert.equal(items.length, 2, "TWO_UNITS_FOR_THE_RISK");
  assert.deepEqual(items.map((item) => item.unitKey).sort(), ["u-residual-rating", "u-residual-rating-rationale"]);
  assert.equal(new Set(items.map((item) => item.itemKey)).size, 2, "EACH_ITEM_HAS_ITS_OWN_KEY");
  for (const item of items) {
    assert.deepEqual([item.kind, item.state, item.stale, item.riskId], ["change", "open", false, fixture.janeRisk]);
    assert.match(String(item.itemKey), /^u-[a-z-]{3,40}$/, "THE_ITEM_KEY_IS_ONE_THE_DECISION_TARGET_TAKES");
  }
  const rating = unitOf(items, "u-residual-rating");
  assert.deepEqual(rating.proposed, { residualLikelihood: "Rare", highestResidualConsequence: "Minor", residualRating: "Low" });
  assert.deepEqual(rating.current, { residualLikelihood: "Unlikely", highestResidualConsequence: "Minor", residualRating: "Low" });
  assert.equal("plannedControlsCounted" in rating, false, "ONLY_THE_RATIONALE_COUNTS_PLANNED_CONTROLS");
  const rationale = unitOf(items, "u-residual-rating-rationale");
  assert.deepEqual(rationale.plannedControlsCounted, [{ controlImplementationId: fixture.implementationId, label: fixture.controlLabel }]);
  // 17-16 (the execution amendment of 2026-11-07): the read serves every control the rationale cites, with its status.
  assert.deepEqual(rationale.citedControls, [{ controlImplementationId: fixture.implementationId, label: fixture.controlLabel, status: "Planned" }], "THE_READ_SERVES_THE_CITED_CONTROLS");
  assert.equal("citedControls" in rating, false, "ONLY_THE_RATIONALE_LISTS_CITED_CONTROLS");
  assert.match(String((rationale.proposed as Json).residualRatingRationale), new RegExp(fixture.controlLabel.split(" · ")[0]), "THE_RATIONALE_NAMES_THE_PLANNED_CONTROL");
  assert.deepEqual(rationale.uncited, []);
  const facts = (proposals.runs as Json[]).find((entry) => entry.runId === runId);
  assert.ok(facts, "RUN_FACTS_MISSING");
  assert.deepEqual([facts.operation, facts.riskId, facts.outcome], ["residual-reassessment", fixture.janeRisk, "items"]);
  assert.equal((await readiness(h, fixture.assessmentId, "aiProposalsDecided"))?.state, "outstanding", "OPEN_UNITS_HOLD_RELEASE");
});

test("Bob confirms each unit through Phase 12's decision operation: the residual values and rationale change, history names the run, each field is a confirmed AI value and no unit stays open (D-50, ASSESS-13 criterion 2, SC4)", async () => {
  const h = await harnessPromise;
  const fixture = await recordedPlannedControl(h, "CONFIRM");
  const assessmentBefore = await h.getAssessment(fixture.assessmentId);
  const job = await reassessAndWait(h, h.identities.analyst, fixture.assessmentId, { riskIds: [fixture.janeRisk] });
  assert.equal(job.status, "completed", `RESIDUAL_JOB_${String(job.failureCode)}`);
  const runId = String(job.runId);
  const items = itemsOfRun(await readProposals(h, fixture.assessmentId), runId);
  const rating = unitOf(items, "u-residual-rating");
  const rationale = unitOf(items, "u-residual-rating-rationale");
  const historyBefore = await h.riskHistoryRowsFixture(fixture.janeRisk);

  const decided = await call(h, h.identities.analyst, "POST", decisionsPath(fixture.assessmentId), { decisions: [
    { target: { kind: "proposal", runId, item: rating.itemKey }, action: "accept" },
    { target: { kind: "proposal", runId, item: rationale.itemKey }, action: "accept" },
  ] });
  assert.equal(decided.status, 200, `DECISIONS_${decided.status}_${decided.reason}_${decided.message}`);
  assert.deepEqual(decided.data, { applied: 2, unchanged: 0 });

  const risk = await h.getRisk(fixture.janeRisk);
  assert.deepEqual(residualValues(risk), {
    residualLikelihood: "Rare", highestResidualConsequence: "Minor", residualRating: "Low",
    residualRatingRationale: (rationale.proposed as Json).residualRatingRationale,
  });
  // Each confirmed field is an accepted AI value naming the run, never one still proposed.
  const provenance = risk?.aiProvenance as { fields: Record<string, Json> } | null;
  for (const field of RESIDUAL_FIELDS) {
    assert.equal(provenance?.fields[field]?.state, "accepted", `FIELD_${field}_NOT_CONFIRMED`);
    assert.equal(provenance?.fields[field]?.by, h.users.analyst);
  }
  assert.equal(Object.values(provenance?.fields ?? {}).some((fact) => fact.state === "proposed"), false, "A_CONFIRMED_UNIT_LEFT_A_PROPOSED_VALUE");
  const rows = (await h.riskHistoryRowsFixture(fixture.janeRisk)).slice(historyBefore.length);
  assert.ok(rows.length >= 1, "NO_HISTORY_ROW_FOR_THE_CONFIRMATIONS");
  for (const row of rows) assert.deepEqual([row.kind, row.sourceKind, row.aiRun], ["updated", "ai-run", runId]);

  const after = await readProposals(h, fixture.assessmentId);
  assert.equal(after.openCount, 0, "NO_UNIT_STAYS_OPEN");
  assert.deepEqual(itemsOfRun(after, runId).map((item) => item.state), ["accepted", "accepted"]);
  assert.equal((await readiness(h, fixture.assessmentId, "aiProposalsDecided"))?.state, "met", "DECISIONS_ON_AI_PROPOSALS_MET");
  // Neither the run nor the decisions wrote the assessment's own AI values: no assessment-level field is left proposed.
  assert.deepEqual((await h.getAssessment(fixture.assessmentId))?.aiProvenance ?? null, assessmentBefore?.aiProvenance ?? null, "THE_ASSESSMENT_AI_VALUES_CHANGED");
});

/* -------------------------------------------------------------------------------------------------------------------
 * 17-14 Task 3: the whole-assessment run, single flight, supersession, staleness, lapse, Undo and every refusal
 * ----------------------------------------------------------------------------------------------------------------- */

const IMPLEMENTATION_UID = "api::csrm-control-implementation.csrm-control-implementation";
const ROUND_UID = "api::csrm-assessment-round.csrm-assessment-round";
const rewritePath = (riskId: string) => `/api/v1/risks/${riskId}/rewrite`;

/* Holds every deterministic residual reassessment call until `release` runs. */
function holdProvider(): { release: () => void } {
  let release: () => void = () => undefined;
  const set = holdModule().setDeterministicResidualReassessmentHold;
  assert.ok(set, "THE_RESIDUAL_PROVIDER_HAS_NO_HOLD");
  set(new Promise<void>((resolve) => { release = resolve; }));
  return { release: () => { set(null); release(); } };
}

/*
 * readyAssessment with control implementations written directly (17-13's journey is the tracer's): the first Risk has
 * an Existing, Effective control, so it is eligible; the second has none, so it is not.
 */
async function controlledAssessment(h: Harness, label: string): Promise<Fixture & { eligible: string; ineligible: string }> {
  const fixture = await readyAssessment(h, label);
  const control = await libraryControl(h, "Payroll file reconciliation");
  await h.createFixtureDocument(IMPLEMENTATION_UID as never, { control: control.controlId, risk: fixture.riskIds[0], controlStatus: "Existing", effectivenessRating: "Effective", evidence: "Signed reconciliation each pay run." });
  return { ...fixture, eligible: fixture.riskIds[0], ineligible: fixture.riskIds[1] };
}

async function residualRuns(h: Harness, assessmentId: string): Promise<Json[]> {
  return h.withBackendFixture(async (backend) => documents(backend, RUN_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentId } }, operation: { $eq: "residual-reassessment" } },
    populate: { risk: { fields: ["documentId"] } }, sort: ["id:asc"], limit: 1_000,
  }));
}

type CompiledActive = { activeRiskProposalJobs: (strapi: unknown, assessmentId: string) => Promise<readonly Json[]> };
async function activeJobs(h: Harness, assessmentId: string): Promise<readonly Json[]> {
  return h.withBackendFixture(async (backend) => (workflowModule() as unknown as CompiledActive).activeRiskProposalJobs(backend, assessmentId));
}

const itemState = (proposals: Json, runId: string, unitKey: string, riskId?: string): Json => {
  const found = (proposals.items as Json[]).find((item) => item.runId === runId && item.unitKey === unitKey && (riskId === undefined || item.riskId === riskId));
  assert.ok(found, `ITEM_${runId}_${unitKey}_MISSING`);
  return found;
};

async function rewriteAndWait(h: Harness, riskId: string): Promise<Json> {
  const started = await call(h, h.identities.analyst, "POST", rewritePath(riskId), {});
  assert.equal(started.status, 202, `REWRITE_NOT_ACCEPTED_${started.status}_${started.reason}`);
  const job = await settled(h, String(started.data?.jobId));
  assert.equal(job.status, "completed", `REWRITE_JOB_${JSON.stringify(job.failure)}`);
  return job;
}

test("with no riskIds one run reassesses every eligible risk and skips the ineligible; a second start while it runs answers the same job (D-46, D-47)", async () => {
  const h = await harnessPromise;
  const fixture = await controlledAssessment(h, "WHOLE");
  const held = holdProvider();
  let firstJobId = "";
  try {
    const first = await call(h, h.identities.analyst, "POST", reassessPath(fixture.assessmentId), {});
    assert.equal(first.status, 202, `WHOLE_NOT_ACCEPTED_${first.status}_${first.reason}_${first.message}`);
    firstJobId = String(first.data?.jobId);
    assert.equal(first.data?.riskId, null, "A_WHOLE_ASSESSMENT_JOB_NAMES_NO_RISK");
    const again = await call(h, h.identities.analyst, "POST", reassessPath(fixture.assessmentId), { riskIds: [fixture.eligible] });
    assert.equal(again.status, 202);
    assert.equal(again.data?.jobId, firstJobId, "SINGLE_FLIGHT_PER_ASSESSMENT");
    assert.equal((await activeJobs(h, fixture.assessmentId)).length, 1);
  } finally {
    held.release();
  }
  const job = await settled(h, firstJobId);
  assert.equal(job.status, "completed", `WHOLE_JOB_${JSON.stringify(job.failure)}`);
  const runs = await residualRuns(h, fixture.assessmentId);
  assert.equal(runs.length, 1, "ONE_RUN_FOR_THE_WHOLE_ASSESSMENT");
  assert.equal(relationId(runs[0].risk), null, "A_WHOLE_ASSESSMENT_RUN_NAMES_NO_RISK");
  assert.deepEqual((runs[0].contextSummary as Json).riskProposals, { scope: "assessment", risksListed: 1, withdrawnListed: 0, rejectedListed: 0, openListed: 0, controlsListed: 1, focus: null });
  const items = itemsOfRun(await readProposals(h, fixture.assessmentId), String(runs[0].documentId));
  assert.deepEqual([...new Set(items.map((item) => item.riskId))], [fixture.eligible], "ONLY_THE_ELIGIBLE_RISK_IS_REASSESSED");
  assert.deepEqual(unitOf(items, "u-residual-rating").proposed, { residualLikelihood: "Unlikely", highestResidualConsequence: "Moderate", residualRating: "Moderate" });
});

test("no eligible risk, or a named ineligible risk, is 409 RESIDUAL_REASSESSMENT_NOT_ELIGIBLE and a risk of another assessment is 404, with nothing queued or run (D-46)", async () => {
  const h = await harnessPromise;
  const fixture = await readyAssessment(h, "NONE-ELIGIBLE");
  const other = await controlledAssessment(h, "OTHER-ASSESSMENT");
  const before = await h.getAssessment(fixture.assessmentId);
  const none = await call(h, h.identities.analyst, "POST", reassessPath(fixture.assessmentId), {});
  assert.deepEqual([none.status, none.reason], [409, "RESIDUAL_REASSESSMENT_NOT_ELIGIBLE"]);
  const ineligible = await call(h, h.identities.analyst, "POST", reassessPath(fixture.assessmentId), { riskIds: [fixture.riskIds[1]] });
  assert.deepEqual([ineligible.status, ineligible.reason], [409, "RESIDUAL_REASSESSMENT_NOT_ELIGIBLE"]);
  const riskNumber = String((await h.getRisk(fixture.riskIds[1]))?.riskNumber);
  assert.ok(String(ineligible.message).includes(riskNumber), "THE_REFUSAL_NAMES_THE_FIRST_INELIGIBLE_RISK");
  const elsewhere = await call(h, h.identities.analyst, "POST", reassessPath(fixture.assessmentId), { riskIds: [other.eligible] });
  assert.equal(elsewhere.status, 404, "A_RISK_OF_ANOTHER_ASSESSMENT_IS_NOT_FOUND");
  for (const body of [{ riskIds: [] }, { riskIds: [fixture.riskIds[0], fixture.riskIds[0]] }, { riskIds: "all" }, { riskIds: Array.from({ length: 51 }, (_, index) => `risk-${index}`) }, { scope: "all" }]) {
    const invalid = await call(h, h.identities.analyst, "POST", reassessPath(fixture.assessmentId), body);
    assert.equal(invalid.status, 400, `BODY_${JSON.stringify(body).slice(0, 40)}`);
  }
  assert.deepEqual(await activeJobs(h, fixture.assessmentId), []);
  assert.deepEqual(await residualRuns(h, fixture.assessmentId), []);
  assert.deepEqual(await h.getAssessment(fixture.assessmentId), before, "A_REFUSED_START_CHANGED_THE_ASSESSMENT");
});

test("a newer reassessment supersedes the older open units of the same risk; a newer rewrite proposing its residual fields supersedes the reassessment's and the reverse (D-50)", async () => {
  const h = await harnessPromise;
  const fixture = await controlledAssessment(h, "SUPERSEDE");
  const body = { riskIds: [fixture.eligible] };
  const first = String((await reassessAndWait(h, h.identities.analyst, fixture.assessmentId, body)).runId);
  const second = String((await reassessAndWait(h, h.identities.analyst, fixture.assessmentId, body)).runId);
  let proposals = await readProposals(h, fixture.assessmentId);
  for (const unitKey of ["u-residual-rating", "u-residual-rating-rationale"]) {
    const older = itemState(proposals, first, unitKey);
    assert.equal(older.state, "superseded", `OLDER_${unitKey}_NOT_SUPERSEDED`);
    assert.deepEqual((older.decision as Json).cause, { kind: "newer-rewrite", runId: second, riskId: null });
    assert.equal((older.decision as Json & { by: Json | null }).by?.documentId, h.users.analyst);
    assert.equal(itemState(proposals, second, unitKey).state, "open");
  }

  // A rewrite proposing the risk's residual scores supersedes the reassessment's scores unit, not its rationale.
  const rewrite = String((await rewriteAndWait(h, fixture.eligible)).runId);
  proposals = await readProposals(h, fixture.assessmentId);
  assert.equal(itemState(proposals, second, "u-residual-rating").state, "superseded", "A_REWRITE_DID_NOT_SUPERSEDE_THE_RESIDUAL_SCORES");
  assert.deepEqual((itemState(proposals, second, "u-residual-rating").decision as Json).cause, { kind: "newer-rewrite", runId: rewrite, riskId: null });
  assert.equal(itemState(proposals, second, "u-residual-rating-rationale").state, "open", "A_REWRITE_SUPERSEDED_A_FIELD_IT_DID_NOT_PROPOSE");
  assert.equal(itemState(proposals, rewrite, "u-residual-rating").state, "open");

  // A reassessment then supersedes the rewrite's residual unit and the older rationale, and leaves the rewrite's other units open.
  const third = String((await reassessAndWait(h, h.identities.analyst, fixture.assessmentId, body)).runId);
  proposals = await readProposals(h, fixture.assessmentId);
  assert.equal(itemState(proposals, rewrite, "u-residual-rating").state, "superseded", "A_REASSESSMENT_DID_NOT_SUPERSEDE_THE_REWRITE_RESIDUAL");
  assert.deepEqual((itemState(proposals, rewrite, "u-residual-rating").decision as Json).cause, { kind: "newer-rewrite", runId: third, riskId: null });
  assert.equal(itemState(proposals, second, "u-residual-rating-rationale").state, "superseded");
  const otherRewriteUnits = (proposals.items as Json[]).filter((item) => item.runId === rewrite && item.unitKey !== "u-residual-rating");
  assert.ok(otherRewriteUnits.length > 0 && otherRewriteUnits.every((item) => item.state === "open"), "A_REASSESSMENT_SUPERSEDED_A_REWRITE_UNIT_OUTSIDE_THE_RESIDUAL");
  assert.deepEqual(itemsOfRun(proposals, third).map((item) => item.state), ["open", "open"]);
});

test("confirming a unit after the risk's residual changed is 409 AI_PROPOSAL_STALE with persistence unchanged; Undo returns a confirmed unit to open and the risk to its base (D-37, D-39, D-50)", async () => {
  const h = await harnessPromise;
  const fixture = await controlledAssessment(h, "STALE-UNDO");
  const body = { riskIds: [fixture.eligible] };
  const stale = String((await reassessAndWait(h, h.identities.analyst, fixture.assessmentId, body)).runId);
  await h.updateFixtureDocument(RISK_UID, fixture.eligible, { residualLikelihood: "Likely", residualRating: "High" });
  let proposals = await readProposals(h, fixture.assessmentId);
  const staleRating = itemState(proposals, stale, "u-residual-rating");
  assert.equal(staleRating.stale, true);
  const riskBefore = await h.getRisk(fixture.eligible);
  const runBefore = (await residualRuns(h, fixture.assessmentId)).find((run) => run.documentId === stale);
  const refused = await call(h, h.identities.analyst, "POST", decisionsPath(fixture.assessmentId), { decisions: [{ target: { kind: "proposal", runId: stale, item: staleRating.itemKey }, action: "accept" }] });
  assert.deepEqual([refused.status, refused.reason], [409, "AI_PROPOSAL_STALE"]);
  assert.deepEqual(await h.getRisk(fixture.eligible), riskBefore, "A_STALE_UNIT_WAS_APPLIED");
  assert.deepEqual((await residualRuns(h, fixture.assessmentId)).find((run) => run.documentId === stale)?.decisions, runBefore?.decisions);

  const fresh = String((await reassessAndWait(h, h.identities.analyst, fixture.assessmentId, body)).runId);
  proposals = await readProposals(h, fixture.assessmentId);
  const rating = itemState(proposals, fresh, "u-residual-rating");
  assert.deepEqual(rating.proposed, { residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRating: "Moderate" });
  const confirmed = await call(h, h.identities.analyst, "POST", decisionsPath(fixture.assessmentId), { decisions: [{ target: { kind: "proposal", runId: fresh, item: rating.itemKey }, action: "accept" }] });
  assert.equal(confirmed.status, 200, `CONFIRM_${confirmed.reason}`);
  assert.equal((await h.getRisk(fixture.eligible))?.residualLikelihood, "Possible");
  assert.equal(itemState(await readProposals(h, fixture.assessmentId), fresh, "u-residual-rating").canUndo, true);
  const undone = await call(h, h.identities.analyst, "POST", decisionsPath(fixture.assessmentId), { decisions: [{ target: { kind: "proposal", runId: fresh, item: rating.itemKey }, action: "restore" }] });
  assert.equal(undone.status, 200, `UNDO_${undone.reason}_${undone.message}`);
  const restored = await h.getRisk(fixture.eligible);
  assert.deepEqual([restored?.residualLikelihood, restored?.highestResidualConsequence, restored?.residualRating], ["Likely", "Moderate", "High"]);
  assert.equal(itemState(await readProposals(h, fixture.assessmentId), fresh, "u-residual-rating").state, "open");
});

/*
 * D-50: release for response waits for no AI request running (17-09's `noAiJobRunning`), so a round cannot be opened
 * through the API while a reassessment runs. A round opened all the same (jobs are process-local, R-08-36: another
 * process's release does not see this one's job) is written directly here, and the job then completes with every unit
 * lapsed, as the guard reads the open round under the completing lock.
 */
test("a job held until a response round opens completes with every unit lapsed, by the system; release for response itself waits while the job runs (D-50)", async () => {
  const h = await harnessPromise;
  const fixture = await controlledAssessment(h, "LAPSE");
  const held = holdProvider();
  let jobId = "";
  try {
    const started = await call(h, h.identities.analyst, "POST", reassessPath(fixture.assessmentId), { riskIds: [fixture.eligible] });
    assert.equal(started.status, 202);
    jobId = String(started.data?.jobId);
    const refused = await h.request({ path: `/api/v1/risk_assessments/${fixture.assessmentId}/response_rounds`, identity: h.identities.analyst, init: json("POST", {}) });
    assert.equal(refused.status, 409, await refused.clone().text());
    const details = ((await refused.json()) as { error: { details: { reason: string; outstanding: string[] } } }).error.details;
    assert.equal(details.reason, "RELEASE_FOR_RESPONSE_NOT_READY");
    assert.ok(details.outstanding.includes("noAiJobRunning"), "RELEASE_FOR_RESPONSE_DID_NOT_WAIT_FOR_THE_REASSESSMENT");
    await h.createFixtureDocument(ROUND_UID as never, { assessment: fixture.assessmentId, kind: "response", number: 1, openedAt: new Date().toISOString(), openedBy: h.users.analyst });
  } finally {
    held.release();
  }
  const job = await settled(h, jobId);
  assert.equal(job.status, "completed", `LAPSE_JOB_${JSON.stringify(job.failure)}`);
  const proposals = await readProposals(h, fixture.assessmentId);
  const items = itemsOfRun(proposals, String(job.runId));
  assert.equal(items.length, 2);
  for (const item of items) {
    assert.equal(item.state, "lapsed");
    assert.deepEqual([(item.decision as Json).by, (item.decision as Json & { cause: Json }).cause.kind], [null, "assessment-not-editable"]);
  }
  assert.equal(proposals.openCount, 0);
});

test("refused with persistence unchanged: Jane, the risk owner and the service identity (403), an over-long instruction (400), a policy refusal, a named owner, an open round, a released assessment (409) and the analyst who raised the request (403 OWN_REQUEST) (D-46, D-47, T-17-42)", async () => {
  const h = await harnessPromise;
  const fixture = await controlledAssessment(h, "REFUSALS");
  const path = reassessPath(fixture.assessmentId);
  const body = { riskIds: [fixture.eligible] };
  const nothingQueued = async (label: string) => {
    assert.deepEqual(await activeJobs(h, fixture.assessmentId), [], `${label}_QUEUED_A_JOB`);
    assert.deepEqual(await residualRuns(h, fixture.assessmentId), [], `${label}_CREATED_A_RUN`);
  };
  const riskOwn = async () => {
    const risk = await h.getRisk(fixture.eligible);
    return { ...residualValues(risk), aiProvenance: risk?.aiProvenance ?? null, updatedAt: risk?.updatedAt ?? null };
  };
  const riskBefore = await riskOwn();
  for (const identity of [h.identities.owner, h.identities.riskOwner, h.identities.serviceAnalystAgent]) {
    const refused = await call(h, identity, "POST", path, body);
    assert.equal(refused.status, 403, `NOT_REFUSED_${identity}`);
  }
  await nothingQueued("A_NON_ANALYST");
  const tooLong = await call(h, h.identities.analyst, "POST", path, { ...body, instruction: "a".repeat(501) });
  assert.deepEqual([tooLong.status, tooLong.reason], [400, "INSTRUCTION_TOO_LONG"]);
  await h.withAiDataClassificationCeiling("Internal", async () => {
    const policy = await call(h, h.identities.analyst, "POST", path, body);
    assert.deepEqual([policy.status, policy.reason], [409, "AI_CLASSIFICATION_ABOVE_CEILING"]);
  });
  await h.updateFixtureDocument(RISK_UID, fixture.ineligible, { riskOwner: h.users.analyst });
  const owner = await call(h, h.identities.analyst, "POST", path, body);
  assert.deepEqual([owner.status, owner.reason], [409, "ACTOR_IS_RISK_OWNER"]);
  await h.updateFixtureDocument(RISK_UID, fixture.ineligible, { riskOwner: h.users.owner });
  const opened = await h.request({ path: `/api/v1/risk_assessments/${fixture.assessmentId}/response_rounds`, identity: h.identities.analyst, init: json("POST", {}) });
  assert.equal(opened.status, 201, await opened.clone().text());
  const round = await call(h, h.identities.analyst, "POST", path, body);
  assert.deepEqual([round.status, round.reason], [409, "RESPONSE_ROUND_OPEN"]);
  await ok(await h.request({ path: `/api/v1/risk_assessments/${fixture.assessmentId}/response_rounds/1/close`, identity: h.identities.analyst, init: json("POST", {}) }));
  await h.updateFixtureDocument(ASSESSMENT_UID, fixture.assessmentId, { assessmentStatus: "approved", approvedBy: h.users.secondAnalyst, approvalDate: new Date().toISOString() });
  const released = await call(h, h.identities.analyst, "POST", path, body);
  assert.deepEqual([released.status, released.reason], [409, "ASSESSMENT_NOT_MUTABLE"]);
  await h.updateFixtureDocument(REQUEST_UID, fixture.requestId, { requestor: h.users.analyst });
  const own = await call(h, h.identities.analyst, "POST", path, body);
  assert.deepEqual([own.status, own.reason], [403, "OWN_REQUEST"]);
  await nothingQueued("A_REFUSED_START");
  assert.deepEqual(await riskOwn(), riskBefore, "A_REFUSED_START_CHANGED_THE_RISK");
});

test("Phase 12's field review of a confirmed residual value returns it to proposed on the risk only and appends to the residual run's log, which still reads (the Phase 17 amendment; Phase 16 code review item 2's rule)", async () => {
  const h = await harnessPromise;
  const fixture = await controlledAssessment(h, "FIELD-REVIEW");
  const assessmentBefore = await h.getAssessment(fixture.assessmentId);
  const runId = String((await reassessAndWait(h, h.identities.analyst, fixture.assessmentId, { riskIds: [fixture.eligible] })).runId);
  const rationale = itemState(await readProposals(h, fixture.assessmentId), runId, "u-residual-rating-rationale");
  const confirmed = await call(h, h.identities.analyst, "POST", decisionsPath(fixture.assessmentId), { decisions: [{ target: { kind: "proposal", runId, item: rationale.itemKey }, action: "accept" }] });
  assert.equal(confirmed.status, 200, `CONFIRM_${confirmed.reason}`);
  const restored = await call(h, h.identities.analyst, "POST", decisionsPath(fixture.assessmentId), { decisions: [{ target: { kind: "risk", riskId: fixture.eligible }, action: "restore", fields: ["residualRatingRationale"] }] });
  assert.equal(restored.status, 200, `FIELD_RESTORE_${restored.reason}_${restored.message}`);
  const provenance = (await h.getRisk(fixture.eligible))?.aiProvenance as { fields: Record<string, Json> };
  assert.equal(provenance.fields.residualRatingRationale.state, "proposed", "THE_FIELD_DID_NOT_RETURN_TO_PROPOSED");
  const [run] = (await residualRuns(h, fixture.assessmentId)).filter((entry) => entry.documentId === runId);
  const log = run.decisions as Json[];
  assert.deepEqual(log.map((event) => event.schemaVersion), [2, 1], "THE_FIELD_EVENT_DID_NOT_REACH_THE_RUN_THAT_PROPOSED_IT");
  assert.deepEqual([log[1].target, log[1].fields], [fixture.eligible, ["residualRatingRationale"]]);
  const proposals = await readProposals(h, fixture.assessmentId);
  assert.equal(itemState(proposals, runId, "u-residual-rating-rationale").state, "accepted", "THE_RUN_NO_LONGER_READS");
  // Only the Risk holds the value under review: the assessment's own AI values are untouched.
  assert.deepEqual((await h.getAssessment(fixture.assessmentId))?.aiProvenance ?? null, assessmentBefore?.aiProvenance ?? null);
});

test("a residual unit is stale once its proposed score exceeds the risk's current inherent score, or a control its rationale cites is no longer the risk's: the read says stale and Confirm is 409 AI_PROPOSAL_STALE (BR-01; D-49)", async () => {
  const h = await harnessPromise;
  const fixture = await controlledAssessment(h, "STALE-INPUTS");
  const runId = String((await reassessAndWait(h, h.identities.analyst, fixture.assessmentId, { riskIds: [fixture.eligible] })).runId);
  let proposals = await readProposals(h, fixture.assessmentId);
  const rating = itemState(proposals, runId, "u-residual-rating");
  const rationale = itemState(proposals, runId, "u-residual-rating-rationale");
  assert.deepEqual([rating.stale, rationale.stale], [false, false], "FRESH_UNITS_STALE");
  const cited = rationale.citedControls as Json[] | undefined;
  assert.ok(cited && cited.length > 0, "RATIONALE_CITES_NO_CONTROL");
  const confirm = (item: unknown) => call(h, h.identities.analyst, "POST", decisionsPath(fixture.assessmentId), { decisions: [{ target: { kind: "proposal", runId, item }, action: "accept" }] });

  // The analyst lowers the inherent rating below the proposed residual (Rare × Minor scores 2): the rating unit is stale.
  await h.updateFixtureDocument(RISK_UID, fixture.eligible, { inherentLikelihood: "Rare", highestInherentConsequence: "Minor", inherentRating: "Low" });
  proposals = await readProposals(h, fixture.assessmentId);
  assert.equal(itemState(proposals, runId, "u-residual-rating").stale, true, "ABOVE_INHERENT_NOT_STALE");
  assert.equal(itemState(proposals, runId, "u-residual-rating-rationale").stale, false, "RATIONALE_STALE_FOR_THE_INHERENT");
  let before = await h.getRisk(fixture.eligible);
  const above = await confirm(rating.itemKey);
  assert.deepEqual([above.status, above.reason], [409, "AI_PROPOSAL_STALE"], "ABOVE_INHERENT_CONFIRMED");
  assert.deepEqual(await h.getRisk(fixture.eligible), before, "AN_ABOVE_INHERENT_UNIT_WAS_APPLIED");
  // Back to the inherent rating it was proposed against: no longer stale.
  await h.updateFixtureDocument(RISK_UID, fixture.eligible, { inherentLikelihood: "Likely", highestInherentConsequence: "Major", inherentRating: "High" });
  assert.equal(itemState(await readProposals(h, fixture.assessmentId), runId, "u-residual-rating").stale, false, "RESTORED_INHERENT_STILL_STALE");

  // The control the rationale cites is removed from the risk: the rationale unit is stale.
  await h.withBackendFixture(async (backend) => {
    await (backend as unknown as { documents: (uid: string) => { delete: (input: Json) => Promise<unknown> } })
      .documents(IMPLEMENTATION_UID).delete({ documentId: String(cited[0].controlImplementationId) });
  });
  proposals = await readProposals(h, fixture.assessmentId);
  assert.equal(itemState(proposals, runId, "u-residual-rating-rationale").stale, true, "REMOVED_CITATION_NOT_STALE");
  before = await h.getRisk(fixture.eligible);
  const removed = await confirm(rationale.itemKey);
  assert.deepEqual([removed.status, removed.reason], [409, "AI_PROPOSAL_STALE"], "REMOVED_CITATION_CONFIRMED");
  assert.deepEqual(await h.getRisk(fixture.eligible), before, "A_UNIT_CITING_A_REMOVED_CONTROL_WAS_APPLIED");
});

test("a newer reassessment supersedes the older open units of every risk it targets, including one whose new result is no change (BR-07; D-50)", async () => {
  const h = await harnessPromise;
  const fixture = await readyAssessment(h, "SUPERSEDE-TARGETS");
  const target = fixture.riskIds[0];
  const control = await libraryControl(h, "Payroll file reconciliation");
  const implementationId = await h.createFixtureDocument(IMPLEMENTATION_UID as never, { control: control.controlId, risk: target, controlStatus: "Existing", effectivenessRating: "Effective", evidence: "Signed reconciliation each pay run." });
  const older = String((await reassessAndWait(h, h.identities.analyst, fixture.assessmentId, { riskIds: [target] })).runId);
  let proposals = await readProposals(h, fixture.assessmentId);
  assert.deepEqual([itemState(proposals, older, "u-residual-rating").state, itemState(proposals, older, "u-residual-rating-rationale").state], ["open", "open"]);

  // The control proves ineffective and the analyst records the rationale the provider gives for that: the newer run
  // keeps the current values, so it proposes nothing for the risk.
  await h.updateFixtureDocument(IMPLEMENTATION_UID as never, implementationId, { effectivenessRating: "Ineffective" });
  await h.updateFixtureDocument(RISK_UID, target, { residualRatingRationale: "The recorded controls are not yet effective, so the residual likelihood and consequence stay as they are." });
  const newer = await reassessAndWait(h, h.identities.analyst, fixture.assessmentId, { riskIds: [target] });
  assert.equal(newer.status, "completed", `NEWER_JOB_${JSON.stringify(newer.failure)}`);
  proposals = await readProposals(h, fixture.assessmentId);
  assert.deepEqual(itemsOfRun(proposals, String(newer.runId)), [], "THE_NEWER_RUN_PROPOSED_SOMETHING");
  for (const unitKey of ["u-residual-rating", "u-residual-rating-rationale"]) {
    assert.equal(itemState(proposals, older, unitKey).state, "superseded", `OLDER_${unitKey}_STILL_OPEN`);
  }
});
