import assert from "node:assert/strict";
import path from "node:path";
import test, { after } from "node:test";

import { parseRiskHistoryChanges } from "../src/csrm/risk-history-changes";
import { withAssessmentMovedUnderTheLock } from "./helpers/assessment-move";
import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 17.1 executive approvers on a mounted Strapi (D-15 to D-18; docs/contract-gaps/
 * phase-17.1-acceptance-rounds-and-decisions.md "Executive Approvers"). Any human Security Analyst on the request names
 * the executive approver of a High or Critical risk, per risk on the risk update or create, or for many risks in one
 * batch. The person must be eligible (never the risk's owner, the assigned analyst, the reviewer of record or the named
 * peer approver; never inactive, the service identity or no user), the risk must need one, and a rating that falls
 * below High clears it in the same edit. Every naming is a content edit with one history row; a refusal changes
 * nothing.
 */

// Emitted to `.tmp/tests-dist/tests`, so three parents up is the Strapi application.
const strapiDir = path.resolve(__dirname, "..", "..", "..");

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const RISK_UID = "api::csrm-risk.csrm-risk";
const RUN_UID = "api::csrm-ai-run.csrm-ai-run";
const USER_UID = "api::idambox-user.idambox-user";
const REVIEWED_AT = "2026-11-07T09:00:00.000Z";
const ID = { fields: ["documentId"] };

type Json = Record<string, unknown>;
type Harness = AuthorizationHttpHarness;
type Documents = {
  findOne: (input: Json) => Promise<Json | null>;
  findMany: (input: Json) => Promise<Json[]>;
};
type Reply = { status: number; data: Json | null; reason: string | null; details: Json | null; text: string };

function documents(backend: unknown, uid: string): Documents {
  return (backend as { documents: (uid: string) => Documents }).documents(uid);
}

function relationId(value: unknown): string | null {
  return value && typeof value === "object" && typeof (value as Json).documentId === "string" ? (value as Json).documentId as string : null;
}

async function send(h: Harness, identity: string, method: string, requestPath: string, body?: unknown): Promise<Reply> {
  const response = await h.request({
    path: requestPath,
    identity,
    init: body === undefined ? { method } : { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) },
  });
  const text = await response.text();
  const parsed = (text ? JSON.parse(text) : null) as { data?: Json | null; error?: { details?: Json } } | null;
  const details = parsed?.error?.details ?? null;
  return { status: response.status, data: parsed?.data ?? null, reason: typeof details?.reason === "string" ? details.reason : null, details, text };
}

function refused(reply: Reply, status: number, reason: string, label: string): void {
  assert.equal(reply.status, status, `${label}: ${reply.status} ${reply.text}`);
  assert.equal(reply.reason, reason, `${label}: ${reply.text}`);
}

const riskPath = (riskId: string) => `/api/v1/risks/${encodeURIComponent(riskId)}`;
const createPath = (assessmentId: string) => `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/risks`;
const decisionsPath = (assessmentId: string) => `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/ai_proposal_decisions`;
const nominationPath = (assessmentId: string) => `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/risk_owners`;

/* A High residual (Likely × Moderate = 12) and a Moderate one (Possible × Moderate = 9). */
const HIGH_RESIDUAL = { residualLikelihood: "Likely", highestResidualConsequence: "Moderate", residualRating: "High" } as const;
const MODERATE_RESIDUAL = { residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRating: "Moderate" } as const;

let sequence = 0;
/*
 * An assessment of its own: in review on Jane's request, under review and assigned to the harness analyst, with one
 * active Risk owned by the risk owner, High by default. `risk` overrides the Risk's fields and `assessment` the
 * assessment's.
 */
async function fixture(h: Harness, options: { risk?: Json; assessment?: Json } = {}): Promise<{ requestId: string; assessmentId: string; riskId: string; riskNumber: string }> {
  sequence += 1;
  const number = String(sequence).padStart(3, "0");
  const requestId = await h.createFixtureDocument(REQUEST_UID, {
    requestNumber: `REQ-EXEC-${number}`, title: `Executive approver request ${number}`, requestStatus: "under-review",
    requestor: h.users.owner, assignedAnalyst: h.users.analyst,
  });
  const assessmentId = await h.createFixtureDocument(ASSESSMENT_UID, {
    assessmentNumber: `ASM-2026-EXA${number}`, assessmentStatus: "in-review", assessmentRequest: requestId,
    summary: "The executive approver fixture's summary", overallRating: "High", overallRiskRationale: "One high risk",
    ...options.assessment,
  });
  const riskNumber = `RSK-EXEC-${number}`;
  const riskId = await h.createRiskRegisterFixture(assessmentId, {
    riskNumber, riskStatement: `Executive approver fixture risk ${number}`,
    inherentLikelihood: "Likely", highestInherentConsequence: "Major", inherentRating: "High",
    ...HIGH_RESIDUAL,
    riskOwner: h.users.riskOwner, treatmentAction: "Treat", treatmentPlan: "Introduce compensating controls.",
    ...options.risk,
  });
  return { requestId, assessmentId, riskId, riskNumber };
}

async function approverOf(h: Harness, riskId: string): Promise<string | null> {
  return h.withBackendFixture(async (backend) => relationId((await documents(backend, RISK_UID).findOne({ documentId: riskId, populate: { executiveApprover: ID } }))?.executiveApprover));
}

async function displayNameOf(h: Harness, userDocumentId: string): Promise<string> {
  return h.withBackendFixture(async (backend) => String((await documents(backend, USER_UID).findOne({ documentId: userDocumentId, fields: ["displayName"] }))?.displayName ?? ""));
}

/* Everything a refusal must leave as it was: the assessment with its review facts, its request, every Risk and its history. */
async function persistence(h: Harness, assessmentId: string): Promise<unknown> {
  return h.withBackendFixture(async (backend) => {
    const assessment = await documents(backend, ASSESSMENT_UID).findOne({
      documentId: assessmentId,
      populate: {
        reviewedBy: ID, reviewWithdrawnBy: ID, peerApprover: ID,
        assessmentRequest: { fields: ["documentId", "requestStatus", "updatedAt"], populate: { assignedAnalyst: ID } },
        risks: { sort: ["riskNumber:asc"], populate: { riskOwner: ID, executiveApprover: ID, treatmentOwner: ID } },
      },
    });
    const riskIds = ((assessment?.risks as Json[] | undefined) ?? []).map((risk) => String(risk.documentId));
    const history = await documents(backend, "api::csrm-risk-history-event.csrm-risk-history-event").findMany({
      filters: { assessment: { documentId: { $eq: assessmentId } } }, fields: ["documentId"], sort: ["id:asc"], limit: 10_000,
    });
    return JSON.parse(JSON.stringify({ assessment, riskIds, history: history.map((row) => row.documentId) }));
  });
}

async function riskCount(h: Harness, assessmentId: string): Promise<number> {
  return h.countRisksForAssessment(assessmentId);
}

async function reviewLog(h: Harness, assessmentId: string): Promise<{ withdrawnAt: string | null; log: unknown }> {
  const assessment = await h.getAssessment(assessmentId);
  return {
    withdrawnAt: assessment?.reviewWithdrawnAt ? new Date(String(assessment.reviewWithdrawnAt)).toISOString() : null,
    log: assessment?.reviewLog ?? null,
  };
}

async function lastHistoryRow(h: Harness, riskId: string): Promise<Json> {
  const rows = await h.riskHistoryRowsFixture(riskId);
  assert.ok(rows.length > 0, "NO_HISTORY_ROW");
  return rows.at(-1) as Json;
}

function changedFields(row: Json): string[] {
  return (parseRiskHistoryChanges(row.changes)?.fields ?? []).map((change) => change.field).sort();
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Task 1: per risk, on the risk update and create, with history, the review withdrawn and the rating-driven clearing
 * ------------------------------------------------------------------------------------------------------------------- */

test("the risk update names Jane, the Requestor, executive approver of a High risk: one history row with who, when and the old and new person, and the review withdrawn naming executive-approver (D-15, D-16)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskId, riskNumber } = await fixture(h);
  await h.setReviewFactsFixture(assessmentId, { reviewedByDocumentId: h.users.analyst, reviewedAt: REVIEWED_AT });
  const historyBefore = (await h.riskHistoryRowsFixture(riskId)).length;

  const reply = await send(h, h.identities.analyst, "PATCH", riskPath(riskId), { executiveApprover: h.users.owner });
  assert.equal(reply.status, 200, reply.text);
  assert.equal(await approverOf(h, riskId), h.users.owner, "THE_RISK_DOES_NOT_NAME_THE_APPROVER");

  const rows = await h.riskHistoryRowsFixture(riskId);
  assert.equal(rows.length, historyBefore + 1, "NOT_ONE_HISTORY_ROW");
  const row = rows.at(-1) as Json;
  assert.deepEqual([row.kind, row.sourceKind, row.actor], ["updated", "analyst", h.users.analyst], "THE_HISTORY_ROW");
  assert.ok(Number.isFinite(Date.parse(String(row.occurredAt))), "THE_HISTORY_ROW_HAS_NO_TIME");
  assert.deepEqual(parseRiskHistoryChanges(row.changes)?.fields, [
    { field: "executiveApprover", from: null, to: { documentId: h.users.owner, label: await displayNameOf(h, h.users.owner) } },
  ], "THE_HISTORY_ROW_CHANGES");

  const review = await reviewLog(h, assessmentId);
  assert.ok(review.withdrawnAt, "THE_REVIEW_WAS_NOT_WITHDRAWN");
  assert.deepEqual(review.log, { schemaVersion: 1, entries: [{ action: "withdrawn", by: h.users.analyst, at: review.withdrawnAt,
    edit: { target: "risk", riskId, riskNumber, kind: "executive-approver" } }] }, "THE_WITHDRAWN_ENTRY");
});

test("the risk update refuses an ineligible executive approver with its eligibility detail, and one on a Moderate risk as not needed, changing nothing (D-16, D-17)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskId } = await fixture(h);
  // The reviewer of record and the named peer approver, so each refusal has its own person.
  await h.setReviewFactsFixture(assessmentId, { reviewedByDocumentId: h.users.secondAnalyst, reviewedAt: REVIEWED_AT });
  await h.updateFixtureDocument(ASSESSMENT_UID, assessmentId, { peerApprover: h.users.otherRequestor });
  const cases: Array<[string, string]> = [
    [h.users.riskOwner, "is-risk-owner"],
    [h.users.analyst, "is-assigned-analyst"],
    [h.users.secondAnalyst, "is-reviewer"],
    [h.users.otherRequestor, "is-peer-approver"],
    [h.users.inactiveAnalyst, "inactive"],
    [h.users.serviceAnalystAgent, "service-identity"],
    ["no-such-idambox-user", "not-found"],
  ];
  for (const [approverId, eligibility] of cases) {
    const before = await persistence(h, assessmentId);
    const reply = await send(h, h.identities.analyst, "PATCH", riskPath(riskId), { executiveApprover: approverId });
    refused(reply, 409, "EXECUTIVE_APPROVER_NOT_ELIGIBLE", eligibility);
    assert.deepEqual(reply.details, { reason: "EXECUTIVE_APPROVER_NOT_ELIGIBLE", riskId, eligibility }, `${eligibility}_DETAILS`);
    assert.deepEqual(await persistence(h, assessmentId), before, `${eligibility}_WROTE`);
  }

  const moderate = await fixture(h, { risk: { ...MODERATE_RESIDUAL } });
  const before = await persistence(h, moderate.assessmentId);
  refused(await send(h, h.identities.analyst, "PATCH", riskPath(moderate.riskId), { executiveApprover: h.users.owner }), 409, "EXECUTIVE_APPROVER_NOT_NEEDED", "MODERATE");
  assert.deepEqual(await persistence(h, moderate.assessmentId), before, "MODERATE_WROTE");
});

test("the risk create validates the executive approver as the update does: ineligible and not-needed refused with nothing written, an eligible one named (W9)", async () => {
  const h = await harnessPromise;
  const { assessmentId } = await fixture(h);
  const risk = (residual: Json, approverId: string): Json => ({
    riskStatement: "A created risk naming an executive approver", inherentLikelihood: "Likely", highestInherentConsequence: "Major",
    inherentRating: "High", ...residual, riskOwner: h.users.riskOwner, executiveApprover: approverId,
  });

  const count = await riskCount(h, assessmentId);
  let before = await persistence(h, assessmentId);
  const ineligible = await send(h, h.identities.analyst, "POST", createPath(assessmentId), risk(HIGH_RESIDUAL, h.users.analyst));
  refused(ineligible, 409, "EXECUTIVE_APPROVER_NOT_ELIGIBLE", "CREATE_INELIGIBLE");
  assert.equal(ineligible.details?.eligibility, "is-assigned-analyst", "CREATE_INELIGIBLE_DETAIL");
  assert.equal(typeof ineligible.details?.riskId, "string", "CREATE_INELIGIBLE_RISK_ID");
  assert.deepEqual(await persistence(h, assessmentId), before, "CREATE_INELIGIBLE_WROTE");
  assert.equal(await riskCount(h, assessmentId), count, "CREATE_INELIGIBLE_CREATED_A_RISK");

  const owner = await send(h, h.identities.analyst, "POST", createPath(assessmentId), risk(HIGH_RESIDUAL, h.users.riskOwner));
  refused(owner, 409, "EXECUTIVE_APPROVER_NOT_ELIGIBLE", "CREATE_OWNER");
  assert.equal(owner.details?.eligibility, "is-risk-owner", "CREATE_OWNER_DETAIL");
  assert.deepEqual(await persistence(h, assessmentId), before, "CREATE_OWNER_WROTE");

  refused(await send(h, h.identities.analyst, "POST", createPath(assessmentId), risk(MODERATE_RESIDUAL, h.users.owner)), 409, "EXECUTIVE_APPROVER_NOT_NEEDED", "CREATE_MODERATE");
  assert.deepEqual(await persistence(h, assessmentId), before, "CREATE_MODERATE_WROTE");
  assert.equal(await riskCount(h, assessmentId), count, "CREATE_MODERATE_CREATED_A_RISK");

  const created = await send(h, h.identities.analyst, "POST", createPath(assessmentId), risk(HIGH_RESIDUAL, h.users.owner));
  assert.equal(created.status, 201, created.text);
  const createdId = String(created.data?.documentId);
  assert.equal(await approverOf(h, createdId), h.users.owner, "THE_CREATED_RISK_DOES_NOT_NAME_THE_APPROVER");
  assert.equal(await riskCount(h, assessmentId), count + 1);
  before = await persistence(h, assessmentId);
  assert.ok(before, "PERSISTENCE_READ");
});

test("renaming the owner to the risk's executive approver is refused with OWNER_NOT_ELIGIBLE, on the risk update and in the owner batch (D-16)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskId } = await fixture(h, { risk: { executiveApprover: h.users.owner } });
  const before = await persistence(h, assessmentId);
  refused(await send(h, h.identities.analyst, "PATCH", riskPath(riskId), { riskOwner: h.users.owner }), 409, "OWNER_NOT_ELIGIBLE", "UPDATE");
  assert.deepEqual(await persistence(h, assessmentId), before, "UPDATE_WROTE");
  refused(await send(h, h.identities.analyst, "PUT", nominationPath(assessmentId), { owners: [{ riskId, ownerId: h.users.owner }] }), 409, "OWNER_NOT_ELIGIBLE", "BATCH");
  assert.deepEqual(await persistence(h, assessmentId), before, "BATCH_WROTE");
});

test("lowering the residual likelihood so the rating is Moderate clears the executive approver in the same edit, in its one history row (D-17; Pitfall 18)", async () => {
  const h = await harnessPromise;
  const { riskId } = await fixture(h, { risk: { executiveApprover: h.users.owner } });
  const historyBefore = (await h.riskHistoryRowsFixture(riskId)).length;
  const reply = await send(h, h.identities.analyst, "PATCH", riskPath(riskId), { residualLikelihood: "Possible", residualRating: "Moderate" });
  assert.equal(reply.status, 200, reply.text);
  assert.equal(await approverOf(h, riskId), null, "THE_APPROVER_WAS_KEPT_BELOW_HIGH");
  const rows = await h.riskHistoryRowsFixture(riskId);
  assert.equal(rows.length, historyBefore + 1, "NOT_ONE_HISTORY_ROW");
  assert.deepEqual(changedFields(rows.at(-1) as Json), ["executiveApprover", "residualLikelihood", "residualRating"], "THE_ROW_DOES_NOT_LIST_BOTH_CHANGES");
  const approverChange = parseRiskHistoryChanges((rows.at(-1) as Json).changes)?.fields.find((change) => change.field === "executiveApprover");
  assert.deepEqual(approverChange?.to, null, "THE_ROW_DOES_NOT_RECORD_THE_CLEARING");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Task 1: the AI paths. An accepted AI risk names no approver; an accepted residual unit below High clears it.
 * ------------------------------------------------------------------------------------------------------------------- */

type CompiledWorkflow = { settledRiskProposalJob: (strapi: unknown, jobId: string) => Promise<Json | null> };
function workflowModule(): CompiledWorkflow {
  return require(path.join(strapiDir, "dist", "src", "csrm", "ai", "risk-proposals", "risk-proposal-workflow.js")) as CompiledWorkflow;
}

async function draftedAssessment(h: Harness, label: string): Promise<{ assessmentId: string; riskIds: string[] }> {
  sequence += 1;
  const { questionnaireId } = await h.seedUatALikeRequest(`EXEC-${label}-${sequence}`);
  const { assessmentId } = await h.runAssessmentDraftJobFixture(questionnaireId, h.users.analyst);
  const riskIds = (((await h.getAssessment(assessmentId))?.risks as Json[] | undefined) ?? []).map((risk) => String(risk.documentId));
  assert.ok(riskIds.length > 0, "DRAFT_HAS_NO_RISKS");
  return { assessmentId, riskIds };
}

async function settledRun(h: Harness, started: Reply): Promise<Json> {
  assert.equal(started.status, 202, `JOB_NOT_ACCEPTED: ${started.text}`);
  const jobId = String(started.data?.jobId);
  const job = await h.withBackendFixture((backend) => workflowModule().settledRiskProposalJob(backend, jobId));
  assert.ok(job, "RISK_PROPOSAL_JOB_NOT_FOUND");
  const read = await send(h, h.identities.analyst, "GET", `/api/v1/risk_proposal_jobs/${jobId}`);
  assert.equal(read.status, 200, read.text);
  assert.equal(read.data?.status, "completed", `JOB_${String(read.data?.failureCode)}`);
  const runId = String(read.data?.runId);
  return h.withBackendFixture(async (backend) => {
    const run = await documents(backend, RUN_UID).findOne({ documentId: runId });
    assert.ok(run, "RUN_NOT_FOUND");
    return run;
  });
}

test("accepting an AI-suggested risk rated High creates it with no executive approver (W9)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskIds } = await draftedAssessment(h, "AI-ADD");
  const run = await settledRun(h, await send(h, h.identities.analyst, "POST", `/api/v1/risk_assessments/${assessmentId}/risk_suggestions`,
    { instruction: "Risks about payment file integrity" }));
  const items = ((run.proposal as Json).items as Json[]);
  const high = items.find((item) => (item.proposed as Json | undefined)?.residualRating === "High" || (item.proposed as Json | undefined)?.residualRating === "Critical");
  assert.ok(high, "NO_HIGH_SUGGESTION");
  const decided = await send(h, h.identities.analyst, "POST", decisionsPath(assessmentId),
    { decisions: [{ target: { kind: "proposal", runId: run.documentId, item: high.key }, action: "accept" }] });
  assert.equal(decided.status, 200, decided.text);
  const added = (((await h.getAssessment(assessmentId))?.risks as Json[]) ?? []).find((risk) => !riskIds.includes(String(risk.documentId)));
  assert.ok(added, "NO_RISK_ADDED");
  assert.ok(["High", "Critical"].includes(String(added.residualRating)), "THE_ADDED_RISK_IS_NOT_HIGH");
  assert.equal(await approverOf(h, String(added.documentId)), null, "AN_AI_CREATED_RISK_CARRIES_AN_APPROVER");
});

test("accepting an AI residual unit that lowers the rating below High clears the executive approver, in the unit's history row (D-17; Pitfall 18)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskIds } = await draftedAssessment(h, "AI-RESIDUAL");
  const riskId = riskIds[0];
  const named = await send(h, h.identities.analyst, "PATCH", riskPath(riskId), { ...HIGH_RESIDUAL, riskOwner: h.users.riskOwner, executiveApprover: h.users.owner });
  assert.equal(named.status, 200, named.text);
  assert.equal(await approverOf(h, riskId), h.users.owner, "THE_APPROVER_WAS_NOT_NAMED");

  const started = await send(h, h.identities.analyst, "POST", `/api/v1/risks/${riskId}/rewrite`);
  const run = await settledRun(h, started);
  await h.updateFixtureDocument(RUN_UID, String(run.documentId), {
    proposal: { schemaVersion: 1, operation: "risk-rewrite", outcome: "items", adjustments: [], items: [{
      key: "u-residual-rating", kind: "change", riskDocumentId: riskId,
      fields: ["residualLikelihood", "highestResidualConsequence", "residualRating"],
      base: { ...HIGH_RESIDUAL }, proposed: { ...MODERATE_RESIDUAL },
    }] },
    decisions: [],
  });
  const decided = await send(h, h.identities.analyst, "POST", decisionsPath(assessmentId),
    { decisions: [{ target: { kind: "proposal", runId: run.documentId, item: "u-residual-rating" }, action: "accept" }] });
  assert.equal(decided.status, 200, decided.text);
  assert.equal((await h.getRisk(riskId))?.residualRating, "Moderate", "THE_UNIT_DID_NOT_APPLY");
  assert.equal(await approverOf(h, riskId), null, "THE_APPROVER_WAS_KEPT_BELOW_HIGH");
  const row = await lastHistoryRow(h, riskId);
  assert.equal(row.sourceKind, "ai-run", "THE_ROW_IS_NOT_THE_UNIT'S");
  assert.ok(changedFields(row).includes("executiveApprover") && changedFields(row).includes("residualRating"), "THE_UNIT'S_ROW_DOES_NOT_LIST_THE_CLEARING");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Task 2: "Set one executive approver for every High and Critical risk", the batch, all or nothing
 * ------------------------------------------------------------------------------------------------------------------- */

const batchPath = (assessmentId: string) => `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/executive_approvers`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
type BatchResult = { applied: Array<{ riskId: string; previousApproverId: string | null; approverId: string | null }>; unchanged: Array<{ riskId: string }> };

/* The fixture's High Risk with a second High one and a Critical one (Likely × Severe = 20), each owned by the risk owner. */
async function threeRiskFixture(h: Harness): Promise<{ assessmentId: string; riskIds: string[]; firstRiskNumber: string }> {
  const { assessmentId, riskId, riskNumber } = await fixture(h);
  const more: string[] = [];
  for (const [suffix, residual] of [["B", HIGH_RESIDUAL], ["C", { residualLikelihood: "Likely", highestResidualConsequence: "Severe", residualRating: "Critical" }]] as const) {
    more.push(await h.createRiskRegisterFixture(assessmentId, {
      riskNumber: `${riskNumber}-${suffix}`, riskStatement: `Executive approver batch risk ${suffix}`,
      inherentLikelihood: "Likely", highestInherentConsequence: "Severe", inherentRating: "Critical", ...residual,
      riskOwner: h.users.riskOwner, treatmentAction: "Treat", treatmentPlan: "Introduce compensating controls.",
    }));
  }
  return { assessmentId, riskIds: [riskId, ...more], firstRiskNumber: riskNumber };
}

function batched(reply: Reply, label: string): BatchResult {
  assert.equal(reply.status, 200, `${label}: ${reply.status} ${reply.text}`);
  return reply.data as unknown as BatchResult;
}

test("one batch names the executive approver of two High risks and a Critical one: one history row each with the batch id, the review withdrawn once; a repeat changes nothing and the Undo clears them (D-15, D-19)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskIds, firstRiskNumber } = await threeRiskFixture(h);
  await h.setReviewFactsFixture(assessmentId, { reviewedByDocumentId: h.users.analyst, reviewedAt: REVIEWED_AT });
  const approver = { documentId: h.users.executiveApprover, label: await displayNameOf(h, h.users.executiveApprover) };

  const first = batched(await send(h, h.identities.analyst, "PUT", batchPath(assessmentId),
    { items: riskIds.map((riskId) => ({ riskId, approverId: approver.documentId })) }), "FIRST");
  assert.deepEqual(first, { applied: riskIds.map((riskId) => ({ riskId, previousApproverId: null, approverId: approver.documentId })), unchanged: [] });
  for (const riskId of riskIds) assert.equal(await approverOf(h, riskId), approver.documentId, `NOT_NAMED_${riskId}`);
  const rows = await Promise.all(riskIds.map(async (riskId) => (await h.riskHistoryRowsFixture(riskId)).filter((row) => row.sourceKind === "nomination")));
  const batchId = String(rows[0][0]?.batchId);
  assert.match(batchId, UUID, "THE_BATCH_ID_IS_NOT_A_UUID");
  rows.forEach((riskRows, index) => {
    assert.equal(riskRows.length, 1, `ROWS_${index}`);
    assert.deepEqual([riskRows[0].kind, riskRows[0].actor, riskRows[0].batchId], ["updated", h.users.analyst, batchId], `ROW_${index}`);
    assert.deepEqual(parseRiskHistoryChanges(riskRows[0].changes)?.fields, [{ field: "executiveApprover", from: null, to: approver }], `ROW_CHANGES_${index}`);
  });
  const review = await reviewLog(h, assessmentId);
  assert.deepEqual(review.log, { schemaVersion: 1, entries: [{ action: "withdrawn", by: h.users.analyst, at: review.withdrawnAt,
    edit: { target: "risk", riskId: riskIds[0], riskNumber: firstRiskNumber, kind: "executive-approver" } }] }, "THE_REVIEW_WAS_NOT_WITHDRAWN_ONCE");

  // The same batch again: every item unchanged, no history row, no further withdrawal.
  const before = await persistence(h, assessmentId);
  const repeat = batched(await send(h, h.identities.analyst, "PUT", batchPath(assessmentId),
    { items: riskIds.map((riskId) => ({ riskId, approverId: approver.documentId })) }), "REPEAT");
  assert.deepEqual(repeat, { applied: [], unchanged: riskIds.map((riskId) => ({ riskId })) });
  assert.deepEqual(await persistence(h, assessmentId), before, "AN_UNCHANGED_BATCH_WROTE");

  // The Undo sends the returned previous approvers back: null clears each one, as its own batch.
  const undo = batched(await send(h, h.identities.analyst, "PUT", batchPath(assessmentId),
    { items: first.applied.map(({ riskId, previousApproverId }) => ({ riskId, approverId: previousApproverId })) }), "UNDO");
  assert.deepEqual(undo, { applied: riskIds.map((riskId) => ({ riskId, previousApproverId: approver.documentId, approverId: null })), unchanged: [] });
  for (const riskId of riskIds) assert.equal(await approverOf(h, riskId), null, `NOT_CLEARED_${riskId}`);
  const undoRow = (await h.riskHistoryRowsFixture(riskIds[0])).at(-1) as Json;
  assert.notEqual(undoRow.batchId, batchId, "THE_UNDO_REUSED_THE_BATCH_ID");
  assert.deepEqual(parseRiskHistoryChanges(undoRow.changes)?.fields, [{ field: "executiveApprover", from: approver, to: null }], "THE_UNDO_ROW");
});

test("a batch with a Moderate risk, an ineligible person, a withdrawn risk, a duplicate, a missing risk or 201 items is refused whole and nothing changes (D-16, D-17)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskIds } = await threeRiskFixture(h);
  const moderate = await h.createRiskRegisterFixture(assessmentId, {
    riskNumber: `RSK-EXEC-MOD-${riskIds[0]}`, riskStatement: "A moderate risk", inherentLikelihood: "Likely", highestInherentConsequence: "Major",
    inherentRating: "High", ...MODERATE_RESIDUAL, riskOwner: h.users.riskOwner,
  });
  const withdrawn = await h.createRiskRegisterFixture(assessmentId, {
    riskNumber: `RSK-EXEC-WD-${riskIds[0]}`, riskStatement: "A withdrawn risk", inherentLikelihood: "Likely", highestInherentConsequence: "Major",
    inherentRating: "High", ...HIGH_RESIDUAL, riskOwner: h.users.riskOwner, withdrawnAt: "2026-11-06T09:00:00.000Z", withdrawalReason: "Duplicate",
  });
  const other = await fixture(h);
  const named = { riskId: riskIds[0], approverId: h.users.owner };
  const cases: Array<[string, unknown, number, string | null]> = [
    ["MODERATE", { items: [named, { riskId: moderate, approverId: h.users.owner }] }, 409, "EXECUTIVE_APPROVER_NOT_NEEDED"],
    ["INELIGIBLE", { items: [named, { riskId: riskIds[1], approverId: h.users.analyst }] }, 409, "EXECUTIVE_APPROVER_NOT_ELIGIBLE"],
    ["WITHDRAWN", { items: [named, { riskId: withdrawn, approverId: h.users.owner }] }, 409, "RISK_WITHDRAWN"],
    ["DUPLICATE", { items: [named, { riskId: riskIds[0], approverId: null }] }, 400, null],
    ["MISSING", { items: [named, { riskId: "no-such-risk", approverId: h.users.owner }] }, 404, null],
    ["ANOTHER_ASSESSMENT", { items: [named, { riskId: other.riskId, approverId: h.users.owner }] }, 404, null],
    ["TOO_MANY", { items: Array.from({ length: 201 }, (_, index) => ({ riskId: `risk-${index}`, approverId: null })) }, 400, null],
    ["EMPTY", { items: [] }, 400, null],
    ["EXTRA_KEY", { items: [{ ...named, note: "x" }] }, 400, null],
  ];
  for (const [label, body, status, reason] of cases) {
    const before = await persistence(h, assessmentId);
    const reply = await send(h, h.identities.analyst, "PUT", batchPath(assessmentId), body);
    assert.equal(reply.status, status, `${label}: ${reply.text}`);
    if (reason !== null) assert.equal(reply.reason, reason, `${label}: ${reply.text}`);
    if (label === "INELIGIBLE") assert.deepEqual(reply.details, { reason, riskId: riskIds[1], eligibility: "is-assigned-analyst" }, "INELIGIBLE_DETAILS");
    assert.deepEqual(await persistence(h, assessmentId), before, `${label}_WROTE`);
  }
});

test("a second human analyst on the request may name executive approvers; Jane, Maya, the risk owner, the executive approver and the service identity are refused 403 by grant and nothing changes (D-02, D-59, D-68)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskIds } = await threeRiskFixture(h);
  const body = { items: [{ riskId: riskIds[0], approverId: h.users.owner }] };
  for (const identity of [h.identities.owner, h.identities.otherRequestor, h.identities.riskOwner, h.identities.executiveApprover,
    h.identities.serviceAnalystAgent, h.identities.analystAgent]) {
    const before = await persistence(h, assessmentId);
    const reply = await send(h, identity, "PUT", batchPath(assessmentId), body);
    assert.equal(reply.status, 403, `${identity}: ${reply.text}`);
    assert.deepEqual(await persistence(h, assessmentId), before, `${identity}_WROTE`);
  }
  const second = batched(await send(h, h.identities.secondAnalyst, "PUT", batchPath(assessmentId), body), "SECOND_ANALYST");
  assert.deepEqual(second, { applied: [{ riskId: riskIds[0], previousApproverId: null, approverId: h.users.owner }], unchanged: [] });
});

/*
 * Phase 17.1 code review BA-01: naming is human-only on every path, not only on the batch. 22-16 (Phase 22 D-09): the
 * service identity no longer holds the risk update or the risk create, so the route refuses it by grant, as it refuses
 * the birthright-only agent: any body, `executiveApprover` in it or not, is 403 and nothing is written. The field's own
 * refusal stays in the update and create handlers as defence in depth.
 */
test("the service identity is refused the risk update and the risk create by grant, naming an executive approver or not, and nothing changes (BA-01; D-15, D-59; Phase 22 D-09)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskId } = await fixture(h);
  const named = await fixture(h, { risk: { executiveApprover: h.users.executiveApprover } });
  const fieldSentence = "CSRM executive approver naming requires a human Security Analyst.";
  for (const identity of [h.identities.serviceAnalystAgent, h.identities.analystAgent]) {
    const acts: Array<[string, string, string, () => Promise<Reply>]> = [
      ["UPDATE_NAMES", assessmentId, riskId, () => send(h, identity, "PATCH", riskPath(riskId), { executiveApprover: h.users.owner })],
      ["UPDATE_NAMES_WITH_AN_EDIT", assessmentId, riskId, () => send(h, identity, "PATCH", riskPath(riskId), { riskStatement: "The agent rewrites the risk.", executiveApprover: h.users.owner })],
      ["UPDATE_CLEARS", named.assessmentId, named.riskId, () => send(h, identity, "PATCH", riskPath(named.riskId), { executiveApprover: null })],
      ["CREATE_NAMES", assessmentId, riskId, () => send(h, identity, "POST", createPath(assessmentId), { riskStatement: "A High risk the agent adds", ...HIGH_RESIDUAL, executiveApprover: h.users.owner })],
      ["CREATE_NULL", assessmentId, riskId, () => send(h, identity, "POST", createPath(assessmentId), { riskStatement: "A High risk the agent adds", ...HIGH_RESIDUAL, executiveApprover: null })],
    ];
    for (const [label, targetAssessment, targetRisk, act] of acts) {
      const before = [await persistence(h, targetAssessment), await riskCount(h, targetAssessment), await approverOf(h, targetRisk)];
      const reply = await act();
      assert.equal(reply.status, 403, `${identity} ${label}: ${reply.status} ${reply.text}`);
      // 22-16 (D-09): both are refused by grant at the policy, before the field's own refusal is reached.
      assert.notEqual((JSON.parse(reply.text) as { error?: { message?: unknown } }).error?.message, fieldSentence, `${identity} ${label}_SENTENCE`);
      assert.deepEqual([await persistence(h, targetAssessment), await riskCount(h, targetAssessment), await approverOf(h, targetRisk)], before, `${identity} ${label}_WROTE`);
    }
  }
  assert.equal(await approverOf(h, riskId), null, "THE_AGENT_NAMED_AN_APPROVER");
  assert.equal(await approverOf(h, named.riskId), h.users.executiveApprover, "THE_AGENT_CLEARED_THE_APPROVER");
  // 22-16 (D-09): the route is refused too, so the agent's other edits on the risk update and the risk create are 403 with nothing written.
  const plainBefore = [await persistence(h, assessmentId), await riskCount(h, assessmentId)];
  assert.equal((await send(h, h.identities.serviceAnalystAgent, "PATCH", riskPath(riskId), { riskStatement: "The agent rewrites the risk." })).status, 403, "AGENT_UPDATE_WITHOUT_THE_FIELD");
  assert.equal((await send(h, h.identities.serviceAnalystAgent, "POST", createPath(assessmentId), { riskStatement: "A risk the agent adds" })).status, 403, "AGENT_CREATE_WITHOUT_THE_FIELD");
  assert.deepEqual([await persistence(h, assessmentId), await riskCount(h, assessmentId)], plainBefore, "AGENT_PLAIN_EDITS_WROTE");
  // A human Security Analyst still names on both paths.
  assert.equal((await send(h, h.identities.analyst, "PATCH", riskPath(riskId), { executiveApprover: h.users.owner })).status, 200, "HUMAN_UPDATE_NAMES");
  assert.equal(await approverOf(h, riskId), h.users.owner, "HUMAN_UPDATE_DID_NOT_NAME");
  const created = await send(h, h.identities.analyst, "POST", createPath(assessmentId), { riskStatement: "A High risk the analyst adds", ...HIGH_RESIDUAL, executiveApprover: h.users.owner });
  assert.equal(created.status, 201, `HUMAN_CREATE_NAMES: ${created.text}`);
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Task 3: G-11 in the guard. A named executive approver is never an analyst on that assessment, and keeps the reads.
 * ------------------------------------------------------------------------------------------------------------------- */

async function implementationsOf(h: Harness, riskId: string): Promise<string[]> {
  return h.withBackendFixture(async (backend) => (await documents(backend, "api::csrm-control-implementation.csrm-control-implementation").findMany({
    filters: { risk: { documentId: { $eq: riskId } } }, fields: ["documentId"], sort: ["id:asc"], limit: 1_000,
  })).map((row) => String(row.documentId)));
}

test("the second analyst, named executive approver of one risk, is refused every analyst act on that assessment and changes nothing, and still reads it (D-18, D-23, D-56; G-11)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskId } = await fixture(h);
  // The second analyst is named on a second High Risk of the same assessment; the first stays unnamed for the edits.
  const namedRisk = await h.createRiskRegisterFixture(assessmentId, {
    riskNumber: `RSK-EXEC-G11-${riskId}`, riskStatement: "The risk the second analyst approves", inherentLikelihood: "Likely",
    highestInherentConsequence: "Major", inherentRating: "High", ...HIGH_RESIDUAL, riskOwner: h.users.riskOwner, executiveApprover: h.users.secondAnalyst,
  });
  assert.equal(await approverOf(h, namedRisk), h.users.secondAnalyst, "THE_FIXTURE_DID_NOT_NAME_THE_APPROVER");
  const controlId = (await h.seedAssessmentWorkflowFixtures()).aggregate.control;
  const second = h.identities.secondAnalyst;
  const acts: Array<[string, () => Promise<Reply>, number, string]> = [
    ["ASSESSMENT_FIELDS_UPDATE", () => send(h, second, "PATCH", `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}`, { summary: "The approver rewrites the summary." }), 409, "ACTOR_IS_EXECUTIVE_APPROVER"],
    ["RISK_UPDATE", () => send(h, second, "PATCH", riskPath(riskId), { riskStatement: "The approver rewrites a risk." }), 409, "ACTOR_IS_EXECUTIVE_APPROVER"],
    ["CONTROL_IMPLEMENTATION_CREATE", () => send(h, second, "POST", `/api/v1/risks/${encodeURIComponent(riskId)}/control_implementations`, { control: controlId, controlStatus: "Existing" }), 409, "ACTOR_IS_EXECUTIVE_APPROVER"],
    ["OWNER_NOMINATION", () => send(h, second, "PUT", nominationPath(assessmentId), { owners: [{ riskId, ownerId: h.users.owner }] }), 409, "ACTOR_IS_EXECUTIVE_APPROVER"],
    ["EXECUTIVE_APPROVER_NAMING", () => send(h, second, "PUT", batchPath(assessmentId), { items: [{ riskId, approverId: h.users.owner }] }), 409, "ACTOR_IS_EXECUTIVE_APPROVER"],
    // Mark reviewed is the assigned analyst's: its assignee rule answers first, and reads the approvers too (17.1-05).
    ["MARK_REVIEWED", () => send(h, second, "POST", `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/review`, {}), 403, "NOT_ASSIGNED_ANALYST"],
  ];
  for (const [label, act, status, reason] of acts) {
    const before = [await persistence(h, assessmentId), await implementationsOf(h, riskId)];
    refused(await act(), status, reason, label);
    assert.deepEqual([await persistence(h, assessmentId), await implementationsOf(h, riskId)], before, `${label}_CHANGED_PERSISTENCE`);
  }
  // The analyst reads stay (D-56).
  assert.equal((await send(h, second, "GET", `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}`)).status, 200, "APPROVER_READS_THE_ANALYST_DETAIL");
  assert.equal((await send(h, second, "GET", `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/risks`)).status, 200, "APPROVER_READS_THE_RISKS");
  // The assigned analyst, named on nothing, still edits; once the approver is cleared, the second analyst edits again.
  assert.equal((await send(h, h.identities.analyst, "PATCH", riskPath(riskId), { riskStatement: "Bob rewrites the risk." })).status, 200, "BOB_STILL_EDITS");
  batched(await send(h, h.identities.analyst, "PUT", batchPath(assessmentId), { items: [{ riskId: namedRisk, approverId: null }] }), "BOB_CLEARS_THE_APPROVER");
  assert.equal((await send(h, second, "PATCH", riskPath(riskId), { riskStatement: "No longer an approver, the second analyst edits." })).status, 200, "FORMER_APPROVER_EDITS");
});

test("an assigned analyst who is named executive approver of a risk cannot control its response round: the assignee rule reads the approvers as it reads the owners (17.1-05 carry-over; G-11)", async () => {
  const h = await harnessPromise;
  const { assessmentId } = await fixture(h, { risk: { executiveApprover: h.users.analyst } });
  const before = await persistence(h, assessmentId);
  refused(await send(h, h.identities.analyst, "POST", `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/response_rounds`, {}), 403, "NOT_ASSIGNED_ANALYST", "ROUND_OPEN");
  assert.deepEqual(await persistence(h, assessmentId), before, "ROUND_OPEN_CHANGED_PERSISTENCE");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Code review TS-02, TS-04: the executive approver batch under the lock and under a forced failure
 * ------------------------------------------------------------------------------------------------------------------- */

test("the executive approver batch while the assessment moves to another request under the lock is 409 ASSESSMENT_CHANGED with nothing written, and the move rolls back with it (TS-02; Phase 17.1 decision 17)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskIds } = await threeRiskFixture(h);
  sequence += 1;
  const elsewhere = await h.createFixtureDocument(REQUEST_UID, {
    requestNumber: `REQ-EXEC-MOVED-${sequence}`, title: `Executive approver request elsewhere ${sequence}`, requestStatus: "under-review",
    requestor: h.users.owner, assignedAnalyst: h.users.analyst,
  });
  const body = { items: riskIds.map((riskId) => ({ riskId, approverId: h.users.executiveApprover })) };
  const before = await persistence(h, assessmentId);
  const moved = await withAssessmentMovedUnderTheLock(h, { assessmentId, toRequestId: elsewhere }, () => send(h, h.identities.analyst, "PUT", batchPath(assessmentId), body));
  assert.equal(moved.moved, true, "THE_BATCH_WAS_NOT_MOVED");
  refused(moved.result, 409, "ASSESSMENT_CHANGED", "MOVED");
  assert.deepEqual(await persistence(h, assessmentId), before, "A_MOVED_BATCH_WROTE");
  batched(await send(h, h.identities.analyst, "PUT", batchPath(assessmentId), body), "THE_UNMOVED_BATCH");
});

test("a forced failure at the executive approver batch's second risk leaves every risk, its history and the review as they were, answers the bare 500, and the retry names all three (TS-04; D-15; Pitfall 16)", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskIds } = await threeRiskFixture(h);
  await h.setReviewFactsFixture(assessmentId, { reviewedByDocumentId: h.users.analyst, reviewedAt: REVIEWED_AT });
  const body = { items: riskIds.map((riskId) => ({ riskId, approverId: h.users.executiveApprover })) };
  const before = await persistence(h, assessmentId);
  const failed = await h.withDocumentWriteFailure(RISK_UID, "update", 2, () => send(h, h.identities.analyst, "PUT", batchPath(assessmentId), body));
  assert.equal(failed.status, 500, `FORCED_FAILURE: ${failed.status} ${failed.text}`);
  assert.doesNotMatch(failed.text, /infrastructure detail/u, "THE_FAILURE_DETAIL_LEAKED");
  assert.deepEqual(await persistence(h, assessmentId), before, "A_PARTIAL_BATCH_PERSISTED");
  for (const riskId of riskIds) assert.equal(await approverOf(h, riskId), null, `A_PARTIAL_NAMING_${riskId}`);
  const retried = batched(await send(h, h.identities.analyst, "PUT", batchPath(assessmentId), body), "THE_RETRY");
  assert.equal(retried.applied.length, 3, "THE_RETRY_NAMES_ALL_THREE");
});
