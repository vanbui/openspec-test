import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test, { after } from "node:test";

import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 17 post-execution, the pilot's open item 2 (D-26; 17-09's readiness `aiValuesConfirmed`): after the first
 * release for response, no assessment-level AI value (the assessment's own AI-provenanced fields: summary, overall
 * rating, overall risk rationale and recommendations) reaches a participant while it is `proposed`. One test per path
 * of AI_RUN_OPERATIONS, each failing if its path could leave such a value proposed in front of a participant:
 *  - questionnaire-generation, questionnaire-proposals and question-rewrite never name the assessment;
 *  - assessment-draft drafts only a request that has no assessment yet (409 otherwise), so after the gate it writes nothing;
 *  - risk-suggestions, risk-rewrite and residual-reassessment write Risk-level fields only;
 *  - the assessment-draft run's own decisions can return a confirmed assessment value to proposed (Phase 12's field
 *    restore) between rounds, so the participant projection masks every proposed assessment value until an analyst
 *    confirms it again, and never withholds a confirmed one.
 */

// Emitted to `.tmp/tests-dist/tests`, so three parents up is the Strapi application.
const strapiDir = path.resolve(__dirname, "..", "..", "..");

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const RISK_UID = "api::csrm-risk.csrm-risk";
const RUN_UID = "api::csrm-ai-run.csrm-ai-run";
const IMPLEMENTATION_UID = "api::csrm-control-implementation.csrm-control-implementation";
const CONTROL_UID = "api::csrm-control.csrm-control";
const ASSESSMENT_AI_FIELDS = ["summary", "overallRating", "overallRiskRationale", "recommendationsSummary"] as const;

type Json = Record<string, unknown>;
type Harness = AuthorizationHttpHarness;
type Documents = { findMany: (input: Json) => Promise<Json[]> };
const documents = (backend: unknown, uid: string): Documents => (backend as { documents: (uid: string) => Documents }).documents(uid);

type CompiledWorkflow = { settledRiskProposalJob: (strapi: unknown, jobId: string) => Promise<Json | null> };
function workflowModule(): CompiledWorkflow {
  return require(path.join(strapiDir, "dist", "src", "csrm", "ai", "risk-proposals", "risk-proposal-workflow.js")) as CompiledWorkflow;
}

type Reply = { status: number; data: Json | null; reason: string | null; text: string };

async function call(h: Harness, identity: string, method: "GET" | "POST" | "PUT", requestPath: string, body?: unknown): Promise<Reply> {
  const response = await h.request({
    path: requestPath,
    identity,
    init: { method, ...(body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }) },
  });
  const text = await response.text();
  const parsed = (text ? JSON.parse(text) : null) as { data?: Json; error?: { details?: { reason?: string } } } | null;
  return { status: response.status, data: parsed?.data ?? null, reason: parsed?.error?.details?.reason ?? null, text };
}

let sequence = 0;

/*
 * Jane's request drafted by Bob through 12-06's deterministic job (every assessment and Risk AI value proposed),
 * assigned to Bob; the first Risk owned by the risk owner, every other by Jane. `confirm` confirms the
 * assessment's own AI values first.
 */
async function draftedAssessment(h: Harness, label: string): Promise<{ requestId: string; assessmentId: string; riskIds: string[]; runId: string }> {
  sequence += 1;
  const fixture = await h.seedUatALikeRequest(`AI-AFTER-GATE-${label}-${sequence}`);
  const { assessmentId } = await h.runAssessmentDraftJobFixture(fixture.questionnaireId, h.users.analyst);
  await h.updateFixtureDocument(REQUEST_UID, fixture.requestId, { assignedAnalyst: h.users.analyst, assignedBy: h.users.analyst, assignedAt: new Date().toISOString() });
  const assessment = await h.getAssessment(assessmentId);
  const riskIds = ((assessment?.risks as Json[] | undefined) ?? [])
    .sort((left, right) => String(left.riskNumber).localeCompare(String(right.riskNumber)))
    .map((risk) => String(risk.documentId));
  for (const [index, riskId] of riskIds.entries()) await h.updateFixtureDocument(RISK_UID, riskId, { riskOwner: index === 0 ? h.users.riskOwner : h.users.owner });
  const runId = (assessment?.aiProvenance as { runId?: string } | null)?.runId;
  assert.ok(runId, "DRAFT_NAMES_ITS_RUN");
  return { requestId: fixture.requestId, assessmentId, riskIds, runId };
}

async function openGate(h: Harness, assessmentId: string): Promise<void> {
  await h.updateFixtureDocument(ASSESSMENT_UID, assessmentId, { sharedWithParticipantsAt: new Date().toISOString(), sharedWithParticipantsBy: h.users.analyst });
}

const decisionsPath = (assessmentId: string) => `/api/v1/risk_assessments/${assessmentId}/ai_proposal_decisions`;

/* The assessment's own AI values and their provenance, as stored. */
async function assessmentValues(h: Harness, assessmentId: string): Promise<Json> {
  const assessment = await h.getAssessment(assessmentId);
  return { ...Object.fromEntries(ASSESSMENT_AI_FIELDS.map((field) => [field, assessment?.[field] ?? null])), aiProvenance: assessment?.aiProvenance ?? null };
}

function fieldState(values: Json, field: string): unknown {
  return ((values.aiProvenance as { fields?: Record<string, { state?: unknown }> } | null)?.fields?.[field])?.state;
}

async function assessmentRuns(h: Harness, assessmentId: string): Promise<number> {
  const rows = await h.withBackendFixture(async (backend) => documents(backend, RUN_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentId } } }, fields: ["documentId"], limit: 1_000,
  }));
  return rows.length;
}

test("questionnaire-generation, questionnaire-proposals and question-rewrite never name the assessment, so they cannot write its values (open item 2)", () => {
  const services = path.join(strapiDir, "src", "api", "csrm-questionnaire", "services");
  for (const file of [
    "questionnaire-generation-workflow.ts", "questionnaire-proposals-workflow.ts", "questionnaire-proposal-decisions.ts",
    "questionnaire-proposal-runs.ts", "questionnaire-proposal-gates.ts",
  ]) {
    const source = readFileSync(path.join(services, file), "utf8");
    assert.equal(source.includes(ASSESSMENT_UID), false, `QUESTIONNAIRE_OPERATION_NAMES_THE_ASSESSMENT_${file}`);
  }
});

test("assessment-draft after the gate writes nothing: the request already holds its assessment, so the draft is refused, no run is made and no value changes (open item 2)", async () => {
  const h = await harnessPromise;
  const drafted = await draftedAssessment(h, "REDRAFT");
  const confirmed = await call(h, h.identities.analyst, "POST", decisionsPath(drafted.assessmentId), { decisions: [{ target: { kind: "assessment" }, action: "accept" }] });
  assert.equal(confirmed.status, 200, confirmed.text);
  await openGate(h, drafted.assessmentId);
  const before = await assessmentValues(h, drafted.assessmentId);
  const runs = await assessmentRuns(h, drafted.assessmentId);
  const questionnaireId = relationIdOf((await h.getRequest(drafted.requestId))?.questionnaire);
  assert.ok(questionnaireId, "REQUEST_QUESTIONNAIRE_MISSING");
  // The draft refuses a request that already holds its assessment (409) before any provider call or run.
  await assert.rejects(h.runAssessmentDraftJobFixture(questionnaireId, h.users.analyst), (error: unknown) => (error as { status?: unknown }).status === 409, "A_SECOND_DRAFT_WAS_TAKEN");
  assert.deepEqual(await assessmentValues(h, drafted.assessmentId), before, "A_REDRAFT_CHANGED_THE_ASSESSMENT");
  assert.equal(await assessmentRuns(h, drafted.assessmentId), runs, "A_REDRAFT_MADE_A_RUN");
  for (const field of ASSESSMENT_AI_FIELDS) assert.notEqual(fieldState(before, field), "proposed", `CONFIRMED_${field}_PROPOSED`);
});

function relationIdOf(value: unknown): string | null {
  if (typeof value === "string" && value.length > 0) return value;
  return typeof value === "object" && value !== null && typeof (value as { documentId?: unknown }).documentId === "string"
    ? (value as { documentId: string }).documentId
    : null;
}

async function settledJob(h: Harness, started: Reply, label: string): Promise<Json> {
  assert.equal(started.status, 202, `${label}_NOT_ACCEPTED: ${started.text}`);
  const job = await h.withBackendFixture((backend) => workflowModule().settledRiskProposalJob(backend, String(started.data?.jobId)));
  assert.ok(job, `${label}_JOB_MISSING`);
  assert.equal(job.status, "completed", `${label}_JOB_${JSON.stringify(job.failure)}`);
  return job;
}

/* Accepts every open, fresh item of `runId`, one decision each; returns how many applied. */
async function acceptAll(h: Harness, assessmentId: string, runId: string): Promise<number> {
  const read = await call(h, h.identities.analyst, "GET", `/api/v1/risk_assessments/${assessmentId}/ai_proposals`);
  assert.equal(read.status, 200, read.text);
  const items = ((read.data?.items as Json[] | undefined) ?? []).filter((item) => item.runId === runId && item.state === "open" && item.stale !== true);
  let applied = 0;
  for (const item of items) {
    const decided = await call(h, h.identities.analyst, "POST", decisionsPath(assessmentId), { decisions: [{ target: { kind: "proposal", runId, item: item.itemKey }, action: "accept" }] });
    if (decided.status === 200) applied += 1;
  }
  return applied;
}

test("risk-suggestions, risk-rewrite and residual-reassessment after the gate write Risk-level values only: the assessment's own values and provenance never change (open item 2)", async () => {
  const h = await harnessPromise;
  const drafted = await draftedAssessment(h, "RISK-OPS");
  const confirmed = await call(h, h.identities.analyst, "POST", decisionsPath(drafted.assessmentId), { decisions: [{ target: { kind: "assessment" }, action: "accept" }] });
  assert.equal(confirmed.status, 200, confirmed.text);
  // Every Risk's draft values confirmed too, so each operation proposes on a settled record.
  for (const riskId of drafted.riskIds) {
    const risk = await call(h, h.identities.analyst, "POST", decisionsPath(drafted.assessmentId), { decisions: [{ target: { kind: "risk", riskId }, action: "accept" }] });
    assert.equal(risk.status, 200, risk.text);
  }
  const target = drafted.riskIds[1];
  const [control] = await h.withBackendFixture(async (backend) => documents(backend, CONTROL_UID).findMany({ fields: ["documentId"], limit: 1 }));
  assert.ok(control, "NO_LIBRARY_CONTROL");
  await h.createFixtureDocument(IMPLEMENTATION_UID as never, { control: String(control.documentId), risk: target, controlStatus: "Existing", effectivenessRating: "Effective", evidence: "Signed reconciliation each pay run." });
  await openGate(h, drafted.assessmentId);
  const before = await assessmentValues(h, drafted.assessmentId);

  let applied = 0;
  const suggestions = await settledJob(h, await call(h, h.identities.analyst, "POST", `/api/v1/risk_assessments/${drafted.assessmentId}/risk_suggestions`, {}), "SUGGESTIONS");
  applied += await acceptAll(h, drafted.assessmentId, String(suggestions.runId));
  const rewrite = await settledJob(h, await call(h, h.identities.analyst, "POST", `/api/v1/risks/${target}/rewrite`, {}), "REWRITE");
  applied += await acceptAll(h, drafted.assessmentId, String(rewrite.runId));
  const residual = await settledJob(h, await call(h, h.identities.analyst, "POST", `/api/v1/risk_assessments/${drafted.assessmentId}/residual_reassessments`, { riskIds: [target] }), "RESIDUAL");
  applied += await acceptAll(h, drafted.assessmentId, String(residual.runId));

  assert.ok(applied > 0, "NOTHING_WAS_APPLIED");
  assert.deepEqual(await assessmentValues(h, drafted.assessmentId), before, "A_RISK_OPERATION_CHANGED_AN_ASSESSMENT_VALUE");
});

/* The participant detail and My item as `identity` reads them. */
async function participantRead(h: Harness, identity: string, assessmentId: string): Promise<{ detail: Json; item: Json | undefined }> {
  const detail = await call(h, identity, "GET", `/api/v1/risk_assessments/${assessmentId}`);
  assert.equal(detail.status, 200, detail.text);
  const list = await call(h, identity, "GET", "/api/v1/my_risk_assessments?pageSize=100");
  assert.equal(list.status, 200, list.text);
  const rows = (JSON.parse(list.text) as { data: Json[] }).data;
  return { detail: detail.data as Json, item: rows.find((row) => row.documentId === assessmentId) };
}

test("the assessment-draft run's Undo can return a confirmed assessment value to proposed between rounds, so participants read every proposed assessment value as null until an analyst confirms it again (open item 2; D-26)", async () => {
  const h = await harnessPromise;
  const drafted = await draftedAssessment(h, "RESTORE");
  const confirmed = await call(h, h.identities.analyst, "POST", decisionsPath(drafted.assessmentId), { decisions: [{ target: { kind: "assessment" }, action: "accept" }] });
  assert.equal(confirmed.status, 200, confirmed.text);
  await openGate(h, drafted.assessmentId);
  const stored = await assessmentValues(h, drafted.assessmentId);
  assert.ok(typeof stored.summary === "string" && typeof stored.overallRating === "string", "DRAFT_HAS_NO_VALUES");

  // Confirmed values are read by every participant.
  for (const identity of [h.identities.owner, h.identities.riskOwner]) {
    const { detail } = await participantRead(h, identity, drafted.assessmentId);
    for (const field of ASSESSMENT_AI_FIELDS) assert.equal(detail[field], stored[field], `CONFIRMED_${field}_WITHHELD`);
  }

  // Bob's Undo of the confirmation returns the summary and the overall rating to proposed (the editable guard allows it
  // between rounds): no participant reads either, on the detail or the My item, while every other value still reads.
  const restored = await call(h, h.identities.analyst, "POST", decisionsPath(drafted.assessmentId), { decisions: [{ target: { kind: "assessment" }, action: "restore", fields: ["summary", "overallRating"] }] });
  assert.equal(restored.status, 200, restored.text);
  const proposed = await assessmentValues(h, drafted.assessmentId);
  assert.deepEqual([fieldState(proposed, "summary"), fieldState(proposed, "overallRating")], ["proposed", "proposed"], "RESTORE_DID_NOT_PROPOSE");
  for (const identity of [h.identities.owner, h.identities.riskOwner]) {
    const { detail, item } = await participantRead(h, identity, drafted.assessmentId);
    assert.deepEqual([detail.summary, detail.overallRating], [null, null], `PROPOSED_ASSESSMENT_VALUE_SHOWN_${identity}`);
    assert.equal(detail.overallRiskRationale, stored.overallRiskRationale, `CONFIRMED_RATIONALE_WITHHELD_${identity}`);
    assert.equal(detail.recommendationsSummary, stored.recommendationsSummary, `CONFIRMED_RECOMMENDATIONS_WITHHELD_${identity}`);
    assert.ok(item, `MY_ITEM_MISSING_${identity}`);
    assert.deepEqual([item.summary, item.overallRating], [null, null], `PROPOSED_ASSESSMENT_VALUE_ON_MY_ITEM_${identity}`);
  }
  // The analyst's own read still shows them, proposed.
  const analyst = await call(h, h.identities.analyst, "GET", `/api/v1/risk_assessments/${drafted.assessmentId}`);
  assert.equal((analyst.data as Json).summary, stored.summary, "ANALYST_READ_MASKED");

  // Confirmed again, the participants read them.
  const again = await call(h, h.identities.analyst, "POST", decisionsPath(drafted.assessmentId), { decisions: [{ target: { kind: "assessment" }, action: "accept" }] });
  assert.equal(again.status, 200, again.text);
  const { detail } = await participantRead(h, h.identities.owner, drafted.assessmentId);
  assert.deepEqual([detail.summary, detail.overallRating], [stored.summary, stored.overallRating], "RECONFIRMED_VALUE_WITHHELD");
});
