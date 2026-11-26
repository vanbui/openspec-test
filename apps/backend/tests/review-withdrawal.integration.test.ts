import assert from "node:assert/strict";
import path from "node:path";
import test, { after } from "node:test";

import { servedSubmissionReadiness, startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 17.1 (D-04, D-06 to D-08, D-10; UAT-040; docs/contract-gaps/phase-17.1-review-and-peer-approval.md "The Replaced
 * Edit Transition" and "Legacy facts"): saving never records a review. The first content edit after an explicit review
 * withdraws it, in the edit's own transaction, naming what was edited; later edits record nothing more; and v1 release
 * readiness counts a review only while reviewedAt is set and the review is not withdrawn, so the legacy save-driven
 * reviewedBy stamp is no review.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const REVIEWED_AT = "2026-11-07T09:00:00.000Z";

type Json = Record<string, unknown>;
type Documents = { findOne: (input: Json) => Promise<Json | null> };

function json(method: string, body: unknown): RequestInit {
  return { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}

function iso(value: unknown): string | null {
  return value === null || value === undefined ? null : new Date(value as string).toISOString();
}

function relationId(value: unknown): string | null {
  return value && typeof value === "object" && typeof (value as Json).documentId === "string" ? (value as Json).documentId as string : null;
}

let sequence = 0;
/*
 * An assessment of its own: by default in review on Jane's request, under review and assigned to Alice (the harness
 * analyst). `request` and `assessment` add or override fields.
 */
async function reviewFixture(
  harness: AuthorizationHttpHarness,
  options: { request?: Json; assessment?: Json } = {},
): Promise<{ requestId: string; assessmentId: string }> {
  sequence += 1;
  const number = String(sequence).padStart(3, "0");
  const requestId = await harness.createFixtureDocument(REQUEST_UID, {
    requestNumber: `REQ-WITHDRAWAL-${number}`, title: `Review withdrawal request ${number}`, requestStatus: "under-review",
    requestor: harness.users.owner, assignedAnalyst: harness.users.analyst, ...options.request,
  });
  const assessmentId = await harness.createFixtureDocument(ASSESSMENT_UID, {
    assessmentNumber: `ASM-2026-RWD${number}`, assessmentStatus: "in-review", assessmentRequest: requestId, ...options.assessment,
  });
  return { requestId, assessmentId };
}

type ReviewFacts = {
  assessmentStatus: unknown;
  requestStatus: unknown;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewWithdrawnAt: string | null;
  reviewWithdrawnBy: string | null;
  reviewLog: unknown;
};

/* The review facts as stored, read through the Document Service. */
async function reviewFacts(harness: AuthorizationHttpHarness, assessmentId: string): Promise<ReviewFacts> {
  return harness.withBackendFixture(async (backend) => {
    const assessment = await (backend.documents as unknown as (uid: string) => Documents)(ASSESSMENT_UID).findOne({
      documentId: assessmentId,
      populate: { reviewedBy: { fields: ["documentId"] }, reviewWithdrawnBy: { fields: ["documentId"] }, assessmentRequest: { fields: ["requestStatus"] } },
    });
    assert.ok(assessment, "REVIEW_FIXTURE_MISSING");
    return {
      assessmentStatus: assessment.assessmentStatus,
      requestStatus: (assessment.assessmentRequest as Json | null)?.requestStatus,
      reviewedBy: relationId(assessment.reviewedBy),
      reviewedAt: iso(assessment.reviewedAt),
      reviewWithdrawnAt: iso(assessment.reviewWithdrawnAt),
      reviewWithdrawnBy: relationId(assessment.reviewWithdrawnBy),
      reviewLog: assessment.reviewLog ?? null,
    };
  });
}

async function markReviewed(harness: AuthorizationHttpHarness, assessmentId: string): Promise<void> {
  await harness.setReviewFactsFixture(assessmentId, { reviewedByDocumentId: harness.users.analyst, reviewedAt: REVIEWED_AT });
}

async function patchAssessment(harness: AuthorizationHttpHarness, assessmentId: string, body: Json, identity = harness.identities.analyst): Promise<Response> {
  return harness.request({ path: `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}`, identity, init: json("PATCH", body) });
}

async function ok(response: Response, label: string): Promise<Json> {
  const text = await response.text();
  assert.equal(response.status, 200, `${label}: ${text}`);
  return text ? JSON.parse(text) as Json : {};
}

/* The one withdrawn entry an edit appends: by the editor, at the withdrawal's time, naming the edit. */
function withdrawnLog(by: string, at: string | null, edit: Json): Json {
  return { schemaVersion: 1, entries: [{ action: "withdrawn", by, at, edit }] };
}

test("an assessment field edit after an explicit review withdraws it once, naming the edit, and stamps nobody (D-06, D-08; UAT-040)", async () => {
  const harness = await harnessPromise;
  const { assessmentId } = await reviewFixture(harness);
  await markReviewed(harness, assessmentId);

  await ok(await patchAssessment(harness, assessmentId, { summary: "Edited after the review" }), "FIRST_EDIT");
  const first = await reviewFacts(harness, assessmentId);
  assert.equal(first.reviewedBy, harness.users.analyst, "THE_EDIT_MOVED_THE_REVIEWER");
  assert.equal(first.reviewedAt, REVIEWED_AT, "THE_EDIT_MOVED_THE_REVIEW_TIME");
  assert.equal(typeof first.reviewWithdrawnAt, "string", "THE_EDIT_DID_NOT_WITHDRAW_THE_REVIEW");
  assert.equal(first.reviewWithdrawnBy, harness.users.analyst, "THE_WITHDRAWAL_DOES_NOT_NAME_THE_EDITOR");
  assert.deepEqual(first.reviewLog, withdrawnLog(harness.users.analyst, first.reviewWithdrawnAt, { target: "assessment", kind: "fields" }), "THE_WITHDRAWN_ENTRY");
  assert.equal(first.assessmentStatus, "in-review", "THE_EDIT_REGRESSED_THE_ASSESSMENT");
  assert.equal(first.requestStatus, "under-review");

  await ok(await patchAssessment(harness, assessmentId, { summary: "Edited again" }), "SECOND_EDIT");
  assert.deepEqual(await reviewFacts(harness, assessmentId), first, "A_SECOND_EDIT_RECORDED_MORE");
});

test("an edit with no recorded review writes no withdrawal and stamps no reviewer: draft moves to in-review (D-04, D-06)", async () => {
  const harness = await harnessPromise;
  const { assessmentId } = await reviewFixture(harness, { request: { requestStatus: "risk-assessment-drafted" }, assessment: { assessmentStatus: "draft" } });
  await ok(await patchAssessment(harness, assessmentId, { summary: "First edit of the draft" }), "DRAFT_EDIT");
  assert.deepEqual(await reviewFacts(harness, assessmentId), {
    assessmentStatus: "in-review", requestStatus: "under-review",
    reviewedBy: null, reviewedAt: null, reviewWithdrawnAt: null, reviewWithdrawnBy: null, reviewLog: null,
  }, "AN_EDIT_RECORDED_A_REVIEW");
  await ok(await patchAssessment(harness, assessmentId, { summary: "Second edit, in review" }), "IN_REVIEW_EDIT");
  assert.equal((await reviewFacts(harness, assessmentId)).reviewedBy, null, "AN_IN_REVIEW_EDIT_STAMPED_A_REVIEWER");
});

let readyRiskSequence = 0;
async function readyRisk(harness: AuthorizationHttpHarness, assessmentId: string): Promise<string> {
  readyRiskSequence += 1;
  return harness.createRiskRegisterFixture(assessmentId, {
    riskNumber: `RSK-WITHDRAWAL-READY-${String(readyRiskSequence).padStart(3, "0")}`, riskStatement: `Release-ready withdrawal risk ${readyRiskSequence}`,
    inherentLikelihood: "Likely", highestInherentConsequence: "Major", inherentRating: "High",
    residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRating: "Moderate",
    // Code review TS-03: a recommendation is the action with its advice; v1's retired check never read the advice.
    riskOwner: harness.users.owner, treatmentAction: "Accept", treatmentPlan: "Accept the residual risk within appetite.", targetDate: "2027-08-30",
  });
}

test("served submission readiness reads the legacy reviewedBy stamp without reviewedAt as Marked reviewed outstanding, and submission refuses it with nothing written; an explicit review meets it, and an edit withdraws it again (D-10; code review TS-03)", async () => {
  const harness = await harnessPromise;
  const { assessmentId } = await reviewFixture(harness, {
    assessment: { reviewedBy: harness.users.analyst, summary: "Legacy reviewed fixture", overallRating: "High", overallRiskRationale: "Review is complete" },
  });
  await readyRisk(harness, assessmentId);
  // Code review TS-03: the rule as served, the one "Submit final assessment" re-evaluates in its transaction.
  const legacy = await servedSubmissionReadiness(harness, assessmentId);
  assert.equal(legacy.row("reviewCurrent")?.state, "outstanding", "THE_LEGACY_STAMP_COUNTS_AS_A_REVIEW");
  assert.deepEqual(legacy.outstanding, ["assessment:reviewCurrent"], "THE_FIXTURE_IS_NOT_OTHERWISE_READY");
  const before = await reviewFacts(harness, assessmentId);
  const submission = await harness.request({ path: `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/acceptance_rounds`, identity: harness.identities.analyst, init: json("POST", {}) });
  const submissionText = await submission.text();
  assert.equal(submission.status, 409, `THE_LEGACY_STAMP_SUBMITTED: ${submissionText}`);
  const details = (JSON.parse(submissionText) as { error?: { details?: Json } }).error?.details;
  assert.equal(details?.reason, "SUBMISSION_NOT_READY", `THE_SUBMISSION_REFUSAL_REASON: ${submissionText}`);
  assert.deepEqual(details?.outstanding, [{ scope: "assessment", key: "reviewCurrent" }], "THE_SUBMISSION_NAMES_THE_REVIEW");
  assert.deepEqual(await reviewFacts(harness, assessmentId), before, "A_REFUSED_SUBMISSION_WROTE");

  await markReviewed(harness, assessmentId);
  const reviewed = await servedSubmissionReadiness(harness, assessmentId);
  assert.equal(reviewed.row("reviewCurrent")?.state, "met", "AN_EXPLICIT_REVIEW_DOES_NOT_COUNT");
  assert.deepEqual(reviewed.outstanding, [], "THE_REVIEWED_FIXTURE_IS_NOT_READY");

  // An edit withdraws it, and the served readiness reads the review as outstanding again.
  await ok(await patchAssessment(harness, assessmentId, { summary: "Edited after the review" }), "EDIT_AFTER_REVIEW");
  assert.equal((await servedSubmissionReadiness(harness, assessmentId)).row("reviewCurrent")?.state, "outstanding", "A_WITHDRAWN_REVIEW_STILL_COUNTS");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Task 2: every content path names its edit and withdraws the review once; no non-content act does (D-07, D-08, D-55)
 * ------------------------------------------------------------------------------------------------------------------- */

const RISK_UID = "api::csrm-risk.csrm-risk";
const CONTROL_UID = "api::csrm-control.csrm-control";
const ROUND_UID = "api::csrm-assessment-round.csrm-assessment-round";
const NOTIFICATION_UID = "api::csrm-notification.csrm-notification";
// Emitted to `.tmp/tests-dist/tests`, so three parents up is the Strapi application.
const strapiDir = path.resolve(__dirname, "..", "..", "..");

type Reply = { status: number; data: Json | null; reason: string | null; text: string };

async function send(harness: AuthorizationHttpHarness, identity: string, method: string, requestPath: string, body?: unknown): Promise<Reply> {
  const response = await harness.request({ path: requestPath, identity, init: body === undefined ? { method } : json(method, body) });
  const text = await response.text();
  const parsed = (text ? JSON.parse(text) : null) as { data?: Json | null; error?: { details?: { reason?: string } } } | null;
  return { status: response.status, data: parsed?.data ?? null, reason: parsed?.error?.details?.reason ?? null, text };
}

function succeeded(reply: Reply, label: string): Json {
  assert.ok(reply.status >= 200 && reply.status < 300, `${label}: ${reply.status} ${reply.text}`);
  return reply.data ?? {};
}

/* The review was withdrawn once, by `by`, at the withdrawal's own time, with one entry naming `edit`; nothing else moved. */
async function assertWithdrawnBy(harness: AuthorizationHttpHarness, assessmentId: string, edit: Json, label: string, by = harness.users.analyst): Promise<void> {
  const facts = await reviewFacts(harness, assessmentId);
  assert.equal(facts.reviewedBy, harness.users.analyst, `${label}_MOVED_THE_REVIEWER`);
  assert.equal(facts.reviewedAt, REVIEWED_AT, `${label}_MOVED_THE_REVIEW_TIME`);
  assert.equal(typeof facts.reviewWithdrawnAt, "string", `${label}_DID_NOT_WITHDRAW_THE_REVIEW`);
  assert.equal(facts.reviewWithdrawnBy, by, `${label}_WITHDRAWAL_NAMES_ANOTHER`);
  assert.deepEqual(facts.reviewLog, withdrawnLog(by, facts.reviewWithdrawnAt, edit), `${label}_WITHDRAWN_ENTRY`);
  assert.notEqual(facts.assessmentStatus, "draft", `${label}_REGRESSED_THE_ASSESSMENT`);
}

/* The recorded review stands: nothing was withdrawn and nothing was logged. */
async function assertNotWithdrawn(harness: AuthorizationHttpHarness, assessmentId: string, label: string): Promise<void> {
  const facts = await reviewFacts(harness, assessmentId);
  assert.deepEqual(
    { reviewedBy: facts.reviewedBy, reviewedAt: facts.reviewedAt, reviewWithdrawnAt: facts.reviewWithdrawnAt, reviewWithdrawnBy: facts.reviewWithdrawnBy, reviewLog: facts.reviewLog },
    { reviewedBy: harness.users.analyst, reviewedAt: REVIEWED_AT, reviewWithdrawnAt: null, reviewWithdrawnBy: null, reviewLog: null },
    `${label}_WITHDREW_THE_REVIEW`,
  );
}

let riskFixtureSequence = 0;
async function riskOf(harness: AuthorizationHttpHarness, assessmentId: string, data: Json = {}): Promise<{ riskId: string; riskNumber: string }> {
  riskFixtureSequence += 1;
  const riskNumber = `RSK-WITHDRAWAL-${String(riskFixtureSequence).padStart(3, "0")}`;
  const riskId = await harness.createRiskRegisterFixture(assessmentId, { riskNumber, riskStatement: `Withdrawal risk ${riskFixtureSequence}`, ...data });
  return { riskId, riskNumber };
}

let controlSequence = 0;
async function controlOf(harness: AuthorizationHttpHarness): Promise<string> {
  controlSequence += 1;
  return harness.createFixtureDocument(CONTROL_UID, {
    controlNumber: `RWD-CTL-${String(controlSequence).padStart(3, "0")}`, name: `Withdrawal control ${controlSequence}`, framework: "Phase 17.1 withdrawal fixtures",
  });
}

const riskEdit = (risk: { riskId: string; riskNumber: string }, kind: string): Json => ({ target: "risk", riskId: risk.riskId, riskNumber: risk.riskNumber, kind });

/* A reviewed assessment of its own, with `count` Risks. */
async function reviewedWithRisks(harness: AuthorizationHttpHarness, count: number): Promise<{ requestId: string; assessmentId: string; risks: Array<{ riskId: string; riskNumber: string }> }> {
  const { requestId, assessmentId } = await reviewFixture(harness);
  const risks = [];
  for (let index = 0; index < count; index += 1) risks.push(await riskOf(harness, assessmentId));
  await markReviewed(harness, assessmentId);
  return { requestId, assessmentId, risks };
}

test("a Risk create, field edit and owner change each withdraw a recorded review once, naming the Risk and the edit (created, fields, owner); a change of nothing withdraws nothing (D-07, D-08)", async () => {
  const harness = await harnessPromise;
  const analyst = harness.identities.analyst;

  const created = await reviewedWithRisks(harness, 0);
  const risk = succeeded(await send(harness, analyst, "POST", `/api/v1/risk_assessments/${created.assessmentId}/risks`, { riskStatement: "A risk added after the review" }), "RISK_CREATE");
  await assertWithdrawnBy(harness, created.assessmentId, riskEdit({ riskId: String(risk.documentId), riskNumber: String(risk.riskNumber) }, "created"), "RISK_CREATE");

  const fields = await reviewedWithRisks(harness, 1);
  succeeded(await send(harness, analyst, "PATCH", `/api/v1/risks/${fields.risks[0].riskId}`, { riskStatement: "Restated after the review" }), "RISK_FIELDS");
  await assertWithdrawnBy(harness, fields.assessmentId, riskEdit(fields.risks[0], "fields"), "RISK_FIELDS");

  const owner = await reviewedWithRisks(harness, 1);
  succeeded(await send(harness, analyst, "PATCH", `/api/v1/risks/${owner.risks[0].riskId}`, { riskOwner: harness.users.owner }), "RISK_OWNER");
  await assertWithdrawnBy(harness, owner.assessmentId, riskEdit(owner.risks[0], "owner"), "RISK_OWNER");

  // A change that names the owner and a field is a field edit.
  const both = await reviewedWithRisks(harness, 1);
  succeeded(await send(harness, analyst, "PATCH", `/api/v1/risks/${both.risks[0].riskId}`, { riskOwner: harness.users.owner, riskStatement: "Owned and restated" }), "RISK_OWNER_AND_FIELDS");
  await assertWithdrawnBy(harness, both.assessmentId, riskEdit(both.risks[0], "fields"), "RISK_OWNER_AND_FIELDS");

  // D-23: a PATCH that changes nothing withdraws no review.
  const unchanged = await reviewedWithRisks(harness, 1);
  const stored = await harness.getRisk(unchanged.risks[0].riskId);
  succeeded(await send(harness, analyst, "PATCH", `/api/v1/risks/${unchanged.risks[0].riskId}`, { riskStatement: stored?.riskStatement }), "RISK_NO_OP");
  await assertNotWithdrawn(harness, unchanged.assessmentId, "RISK_NO_OP");
});

test("a control implementation's create, update and removal each withdraw a recorded review once, naming its Risk (control-added, control-updated, control-removed) (D-07)", async () => {
  const harness = await harnessPromise;
  const analyst = harness.identities.analyst;
  const control = await controlOf(harness);

  const added = await reviewedWithRisks(harness, 1);
  succeeded(await send(harness, analyst, "POST", `/api/v1/risks/${added.risks[0].riskId}/control_implementations`, { control, controlStatus: "Planned" }), "CONTROL_ADDED");
  await assertWithdrawnBy(harness, added.assessmentId, riskEdit(added.risks[0], "control-added"), "CONTROL_ADDED");

  const updated = await reviewFixture(harness);
  const updatedRisk = await riskOf(harness, updated.assessmentId);
  const updatedImplementation = await harness.createRiskRegisterMitigationFixture(updatedRisk.riskId, control, "Existing");
  await markReviewed(harness, updated.assessmentId);
  succeeded(await send(harness, analyst, "PATCH", `/api/v1/control_implementations/${updatedImplementation}`, { evidence: "Evidence recorded after the review" }), "CONTROL_UPDATED");
  await assertWithdrawnBy(harness, updated.assessmentId, riskEdit(updatedRisk, "control-updated"), "CONTROL_UPDATED");

  const removed = await reviewFixture(harness);
  const removedRisk = await riskOf(harness, removed.assessmentId);
  const removedImplementation = await harness.createRiskRegisterMitigationFixture(removedRisk.riskId, control, "Existing");
  await markReviewed(harness, removed.assessmentId);
  succeeded(await send(harness, analyst, "DELETE", `/api/v1/control_implementations/${removedImplementation}`), "CONTROL_REMOVED");
  await assertWithdrawnBy(harness, removed.assessmentId, riskEdit(removedRisk, "control-removed"), "CONTROL_REMOVED");
});

test("a withdrawal, a reinstatement and an owner nomination batch each withdraw a recorded review once, the batch's first applied Risk naming it (withdrawn, reinstated, owner) (D-07; Phase 17 D-42)", async () => {
  const harness = await harnessPromise;
  const analyst = harness.identities.analyst;

  const withdrawn = await reviewedWithRisks(harness, 2);
  succeeded(await send(harness, analyst, "POST", `/api/v1/risk_assessments/${withdrawn.assessmentId}/risk_withdrawals`, {
    riskIds: withdrawn.risks.map((risk) => risk.riskId), reason: "Out of scope for this request",
  }), "WITHDRAWAL");
  await assertWithdrawnBy(harness, withdrawn.assessmentId, riskEdit(withdrawn.risks[0], "withdrawn"), "WITHDRAWAL");

  const reinstated = await reviewFixture(harness);
  const reinstatedRisk = await riskOf(harness, reinstated.assessmentId);
  await harness.setRiskWithdrawalFactsFixture(reinstatedRisk.riskId, { withdrawnAt: new Date().toISOString(), withdrawnBy: harness.users.analyst, withdrawalReason: "Out of scope" });
  await markReviewed(harness, reinstated.assessmentId);
  succeeded(await send(harness, analyst, "POST", `/api/v1/risk_assessments/${reinstated.assessmentId}/risk_reinstatements`, {
    riskIds: [reinstatedRisk.riskId], reason: "Back in scope after all",
  }), "REINSTATEMENT");
  await assertWithdrawnBy(harness, reinstated.assessmentId, riskEdit(reinstatedRisk, "reinstated"), "REINSTATEMENT");

  const nominated = await reviewedWithRisks(harness, 2);
  succeeded(await send(harness, analyst, "PUT", `/api/v1/risk_assessments/${nominated.assessmentId}/risk_owners`, {
    owners: nominated.risks.map((risk) => ({ riskId: risk.riskId, ownerId: harness.users.owner })),
  }), "NOMINATION");
  await assertWithdrawnBy(harness, nominated.assessmentId, riskEdit(nominated.risks[0], "owner"), "NOMINATION");
});

test("a note, a change of assignee and a repeated withdrawal leave a recorded review in place (D-07)", async () => {
  const harness = await harnessPromise;
  const analyst = harness.identities.analyst;
  const { requestId, assessmentId, risks } = await reviewedWithRisks(harness, 1);
  await harness.setRiskWithdrawalFactsFixture(risks[0].riskId, { withdrawnAt: new Date().toISOString(), withdrawnBy: harness.users.analyst, withdrawalReason: "Out of scope" });

  succeeded(await send(harness, analyst, "POST", `/api/v1/assessment_requests/${requestId}/notes`, { data: { body: "A note after the review." } }), "NOTE");
  await assertNotWithdrawn(harness, assessmentId, "NOTE");
  succeeded(await send(harness, analyst, "PUT", `/api/v1/assessment_requests/${requestId}/assignee`, {
    data: { analyst: harness.users.secondAnalyst, expectedAnalyst: harness.users.analyst },
  }), "ASSIGNEE");
  await assertNotWithdrawn(harness, assessmentId, "ASSIGNEE");
  // An all-unchanged batch applies nothing and withdraws nothing (D-12, D-23).
  succeeded(await send(harness, analyst, "POST", `/api/v1/risk_assessments/${assessmentId}/risk_withdrawals`, { riskIds: [risks[0].riskId], reason: "Out of scope" }), "REPEATED_WITHDRAWAL");
  await assertNotWithdrawn(harness, assessmentId, "REPEATED_WITHDRAWAL");
});

/* ------------------------------------------- AI decisions ------------------------------------------------------- */

type CompiledProposalWorkflow = { settledRiskProposalJob: (strapi: unknown, jobId: string) => Promise<Json | null> };

async function settledJob(harness: AuthorizationHttpHarness, started: Reply): Promise<void> {
  assert.equal(started.status, 202, `JOB_NOT_ACCEPTED: ${started.text}`);
  const jobId = String(started.data?.jobId);
  const workflow = require(path.join(strapiDir, "dist", "src", "csrm", "ai", "risk-proposals", "risk-proposal-workflow.js")) as CompiledProposalWorkflow;
  const job = await harness.withBackendFixture((backend) => workflow.settledRiskProposalJob(backend, jobId));
  assert.equal(job?.status, "completed", `JOB_DID_NOT_COMPLETE: ${JSON.stringify(job)}`);
}

let draftSequence = 0;
async function draftedReviewed(harness: AuthorizationHttpHarness): Promise<{ assessmentId: string; riskIds: string[] }> {
  draftSequence += 1;
  const { questionnaireId } = await harness.seedUatALikeRequest(`WITHDRAWAL-${draftSequence}`);
  const { assessmentId } = await harness.runAssessmentDraftJobFixture(questionnaireId, harness.users.analyst);
  const riskIds = (((await harness.getAssessment(assessmentId))?.risks as Json[] | undefined) ?? []).map((risk) => String(risk.documentId));
  assert.ok(riskIds.length > 0, "DRAFT_HAS_NO_RISKS");
  await markReviewed(harness, assessmentId);
  return { assessmentId, riskIds };
}

async function riskNumberOf(harness: AuthorizationHttpHarness, riskId: string): Promise<{ riskId: string; riskNumber: string }> {
  return { riskId, riskNumber: String((await harness.getRisk(riskId))?.riskNumber) };
}

test("enqueuing an AI job, dismissing a suggested control and rejecting an AI unit leave a recorded review in place; accepting an AI unit or a suggested control withdraws it, naming its Risk (ai-accepted) (D-07)", async () => {
  const harness = await harnessPromise;
  const analyst = harness.identities.analyst;
  const { assessmentId, riskIds } = await draftedReviewed(harness);
  const decisions = `/api/v1/risk_assessments/${assessmentId}/ai_proposal_decisions`;
  const rewritten = riskIds[0];

  await settledJob(harness, await send(harness, analyst, "POST", `/api/v1/risks/${rewritten}/rewrite`));
  const run = ((await harness.withBackendFixture(async (backend) => (backend.documents as unknown as (uid: string) => { findMany: (query: Json) => Promise<Json[]> })("api::csrm-ai-run.csrm-ai-run")
    .findMany({ filters: { assessment: { documentId: { $eq: assessmentId } } }, sort: ["id:desc"], limit: 1 }))) as Json[])[0];
  const runId = String(run.documentId);
  await assertNotWithdrawn(harness, assessmentId, "AI_ENQUEUE");

  const withSuggestion = [];
  for (const riskId of riskIds) {
    const suggestions = (((await harness.getRisk(riskId))?.aiProvenance as { suggestions?: Json[] } | null)?.suggestions ?? []).filter((item) => item.state === "proposed");
    if (suggestions.length >= 2) withSuggestion.push({ riskId, keys: suggestions.map((item) => String(item.key)) });
  }
  assert.ok(withSuggestion.length > 0, "NO_RISK_CARRIES_TWO_PROPOSED_SUGGESTIONS");
  const suggested = withSuggestion[0];

  succeeded(await send(harness, analyst, "POST", decisions, { decisions: [{ target: { kind: "risk", riskId: suggested.riskId }, action: "dismiss", suggestion: suggested.keys[1] }] }), "AI_DISMISS");
  await assertNotWithdrawn(harness, assessmentId, "AI_DISMISS");
  succeeded(await send(harness, analyst, "POST", decisions, { decisions: [{ target: { kind: "proposal", runId, item: "u-risk-statement" }, action: "reject", reason: "The statement stays." }] }), "AI_REJECT");
  await assertNotWithdrawn(harness, assessmentId, "AI_REJECT");

  succeeded(await send(harness, analyst, "POST", decisions, { decisions: [{ target: { kind: "proposal", runId, item: "u-risk-cause" }, action: "accept" }] }), "AI_UNIT_ACCEPT");
  await assertWithdrawnBy(harness, assessmentId, riskEdit(await riskNumberOf(harness, rewritten), "ai-accepted"), "AI_UNIT_ACCEPT");

  // A fresh review; the log keeps the first withdrawal and the next content change appends one entry naming its Risk.
  await markReviewed(harness, assessmentId);
  succeeded(await send(harness, analyst, "POST", decisions, { decisions: [{ target: { kind: "risk", riskId: suggested.riskId }, action: "accept", suggestion: suggested.keys[0] }] }), "AI_SUGGESTION_ACCEPT");
  const facts = await reviewFacts(harness, assessmentId);
  assert.equal(typeof facts.reviewWithdrawnAt, "string", "AI_SUGGESTION_ACCEPT_DID_NOT_WITHDRAW_THE_REVIEW");
  const entries = (facts.reviewLog as { entries: Json[] }).entries;
  assert.equal(entries.length, 2, "AI_SUGGESTION_ACCEPT_DID_NOT_APPEND_ONE_ENTRY");
  assert.deepEqual(entries[1], { action: "withdrawn", by: harness.users.analyst, at: facts.reviewWithdrawnAt, edit: riskEdit(await riskNumberOf(harness, suggested.riskId), "ai-accepted") }, "AI_SUGGESTION_ACCEPT_ENTRY");
});

/* ------------------------------------------- Response decisions ------------------------------------------------- */

test("rejecting a response item leaves a recorded review in place; accepting a proposed control from a response withdraws it, naming its Risk (response-accepted) (D-07; Phase 17 D-42)", async () => {
  const harness = await harnessPromise;
  draftSequence += 1;
  const fixture = await harness.seedUatALikeRequest(`WITHDRAWAL-RESPONSE-${draftSequence}`);
  const { assessmentId } = await harness.runAssessmentDraftJobFixture(fixture.questionnaireId, harness.users.analyst);
  await harness.updateFixtureDocument(REQUEST_UID, fixture.requestId, { assignedAnalyst: harness.users.analyst, assignedBy: harness.users.analyst, assignedAt: new Date().toISOString() });
  await harness.setRequestStatusFixture(fixture.requestId, "under-review");
  const riskIds = (((await harness.getAssessment(assessmentId))?.risks as Json[] | undefined) ?? [])
    .sort((left, right) => String(left.riskNumber).localeCompare(String(right.riskNumber))).map((risk) => String(risk.documentId));
  await harness.updateFixtureDocument(ASSESSMENT_UID, assessmentId, {
    assessmentStatus: "in-review", aiProvenance: null,
    summary: "Payroll changes are reviewed before each pay run.", overallRating: "High", overallRiskRationale: "Material payroll exposure remains.",
  });
  for (const [index, riskId] of riskIds.entries()) {
    await harness.updateFixtureDocument(RISK_UID, riskId, {
      aiProvenance: null, riskStatement: `Unsigned payment file ${index + 1} could be altered before the pay run.`,
      inherentLikelihood: "Likely", highestInherentConsequence: "Major", inherentRating: "High",
      residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRating: "Moderate",
      treatmentAction: "Accept", targetDate: "2027-08-30", riskOwner: index === 0 ? harness.users.riskOwner : harness.users.owner,
    });
  }
  const janeRisk = riskIds[1];
  const dueDate = new Date(Date.now() + 60 * 86_400_000).toISOString().slice(0, 10);
  succeeded(await send(harness, harness.identities.analyst, "POST", `/api/v1/risk_assessments/${assessmentId}/response_rounds`, {}), "OPEN_ROUND");
  const saved = succeeded(await send(harness, harness.identities.owner, "PUT", `/api/v1/risk_assessments/${assessmentId}/my_response`, { expectedSavedAt: null, draft: {
    schemaVersion: 1, nothingToAdd: false, risks: [{ riskId: janeRisk, controls: [
      { key: "c1", title: "Payroll file reconciliation", status: "Existing", ownerId: harness.users.riskOwner, evidence: "Signed reconciliation each pay run." },
      { key: "c2", title: "Payment file signing", status: "Planned", ownerId: harness.users.riskOwner, dueDate },
    ] }],
  } }), "SAVE_RESPONSE");
  succeeded(await send(harness, harness.identities.owner, "POST", `/api/v1/risk_assessments/${assessmentId}/my_response/submit`, { expectedSavedAt: saved.savedAt }), "SUBMIT_RESPONSE");
  succeeded(await send(harness, harness.identities.analyst, "POST", `/api/v1/risk_assessments/${assessmentId}/response_rounds/1/close`, {}), "CLOSE_ROUND");
  await markReviewed(harness, assessmentId);

  const items = await harness.withBackendFixture(async (backend) => (backend.documents as unknown as (uid: string) => { findMany: (query: Json) => Promise<Json[]> })("api::csrm-response-item.csrm-response-item")
    .findMany({ filters: { assessment: { documentId: { $eq: assessmentId } } }, sort: ["id:asc"] }));
  const itemOf = (key: string) => String(items.find((item) => (item.proposal as Json | null)?.key === key)?.documentId);
  const decisions = `/api/v1/risk_assessments/${assessmentId}/response_decisions`;

  succeeded(await send(harness, harness.identities.analyst, "POST", decisions, { decisions: [{ itemId: itemOf("c1"), action: "reject", reason: "Already recorded." }] }), "RESPONSE_REJECT");
  await assertNotWithdrawn(harness, assessmentId, "RESPONSE_REJECT");
  succeeded(await send(harness, harness.identities.analyst, "POST", decisions, { decisions: [{ itemId: itemOf("c2"), action: "accept", accept: { controlId: await controlOf(harness) } }] }), "RESPONSE_ACCEPT");
  await assertWithdrawnBy(harness, assessmentId, riskEdit(await riskNumberOf(harness, janeRisk), "response-accepted"), "RESPONSE_ACCEPT");
});

/* ------------------------------------------- The peer approver's ask (D-55) ------------------------------------- */

test("a withdrawal reads the named peer approver's unread ask in the edit's transaction, and nobody else's, leaving the peer facts as they were (D-55)", async () => {
  const harness = await harnessPromise;
  const { requestId, assessmentId } = await reviewFixture(harness);
  await markReviewed(harness, assessmentId);
  const askedAt = new Date().toISOString();
  await harness.updateFixtureDocument(ASSESSMENT_UID, assessmentId, { peerApprover: harness.users.secondAnalyst, peerApprovalRequestedAt: askedAt });
  const ask = (recipient: string) => harness.createFixtureDocument(NOTIFICATION_UID, {
    recipient, recipientPart: "security-analyst", kind: "peer-approval-requested", assessmentRequest: requestId, assessment: assessmentId, notifiedAt: askedAt,
  });
  const named = await ask(harness.users.secondAnalyst);
  const other = await ask(harness.users.analyst);
  const readAt = (documentId: string) => harness.withBackendFixture(async (backend) =>
    (await (backend.documents as unknown as (uid: string) => Documents)(NOTIFICATION_UID).findOne({ documentId }))?.readAt ?? null);

  await ok(await patchAssessment(harness, assessmentId, { summary: "Edited while a colleague was asked" }), "PEER_EDIT");
  assert.notEqual(await readAt(named), null, "THE_NAMED_COLLEAGUE'S_ASK_STAYED_UNREAD");
  assert.equal(await readAt(other), null, "ANOTHER_RECIPIENT'S_NOTIFICATION_WAS_READ");
  const stored = await harness.withBackendFixture(async (backend) => (backend.documents as unknown as (uid: string) => Documents)(ASSESSMENT_UID)
    .findOne({ documentId: assessmentId, populate: { peerApprover: { fields: ["documentId"] } } }));
  assert.equal(relationId(stored?.peerApprover), harness.users.secondAnalyst, "THE_WITHDRAWAL_CLEARED_THE_PEER_APPROVER");
  assert.equal(iso(stored?.peerApprovalRequestedAt), askedAt, "THE_WITHDRAWAL_MOVED_THE_ASK");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * W-1 (17.1-PLAN-CHECK decision 6, X8): every 409 of the assessment save, Risk create and Risk save names its reason
 * ------------------------------------------------------------------------------------------------------------------- */

/* Everything a refused change must leave as it was: the assessment with its Risks, and its request. */
async function persistence(harness: AuthorizationHttpHarness, assessmentId: string, requestId: string | null): Promise<unknown> {
  const risks = await harness.withBackendFixture(async (backend) => (backend.documents as unknown as (uid: string) => { findMany: (query: Json) => Promise<Json[]> })(RISK_UID)
    .findMany({ filters: { assessment: { documentId: { $eq: assessmentId } } }, sort: ["id:asc"], populate: { riskOwner: { fields: ["documentId"] } } }));
  return JSON.parse(JSON.stringify([await harness.getAssessment(assessmentId), requestId ? await harness.getRequest(requestId) : null, risks]));
}

/* The three content routes, each sent as `identity` against `assessmentId` and `riskId`. */
function contentRoutes(assessmentId: string, riskId: string): Array<[label: string, method: string, path: string, body: Json]> {
  return [
    ["ASSESSMENT_SAVE", "PATCH", `/api/v1/risk_assessments/${assessmentId}`, { summary: "A refused save" }],
    ["RISK_CREATE", "POST", `/api/v1/risk_assessments/${assessmentId}/risks`, { riskStatement: "A refused risk" }],
    ["RISK_SAVE", "PATCH", `/api/v1/risks/${riskId}`, { riskStatement: "A refused restatement" }],
  ];
}

async function assertRefused(harness: AuthorizationHttpHarness, identity: string, routes: ReturnType<typeof contentRoutes>, reason: string, before: () => Promise<unknown>, label: string): Promise<void> {
  const expected = await before();
  for (const [route, method, requestPath, body] of routes) {
    const reply = await send(harness, identity, method, requestPath, body);
    assert.deepEqual([reply.status, reply.reason], [409, reason], `${label}_${route}: ${reply.text}`);
  }
  assert.deepEqual(await before(), expected, `${label}_A_REFUSAL_WROTE`);
}

test("a refused state pair answers 409 ASSESSMENT_CHANGED on the assessment save, Risk create and Risk save, and writes nothing (W-1)", async () => {
  const harness = await harnessPromise;
  const { requestId, assessmentId } = await reviewFixture(harness, { request: { requestStatus: "risk-assessment-drafted" } });
  const { riskId } = await riskOf(harness, assessmentId);
  await assertRefused(harness, harness.identities.analyst, contentRoutes(assessmentId, riskId), "ASSESSMENT_CHANGED", () => persistence(harness, assessmentId, requestId), "REFUSED_PAIR");
});

test("a Risk save of a Risk moved to another assessment while it waited answers 409 ASSESSMENT_CHANGED and writes nothing (W-1)", async () => {
  const harness = await harnessPromise;
  const { requestId, assessmentId } = await reviewFixture(harness);
  const { assessmentId: otherAssessmentId } = await reviewFixture(harness);
  const { riskId } = await riskOf(harness, assessmentId);
  const reply = await harness.withHeldRequestLock(requestId, async (lock) => {
    // An owner change takes the request lock first (17-REVIEW lock order), so the save waits at its door holding nothing.
    const pending = send(harness, harness.identities.analyst, "PATCH", `/api/v1/risks/${riskId}`, { riskOwner: harness.users.owner });
    await lock.atDoor;
    await harness.updateFixtureDocument(RISK_UID, riskId, { assessment: otherAssessmentId });
    const before = await persistence(harness, otherAssessmentId, null);
    lock.admitFirst();
    const result = await pending;
    assert.deepEqual(await persistence(harness, otherAssessmentId, null), before, "THE_MOVED_RISK_WAS_WRITTEN");
    return result;
  });
  assert.deepEqual([reply.status, reply.reason], [409, "ASSESSMENT_CHANGED"], `MOVED_RISK: ${reply.text}`);
});

test("an assessment that has lost its request answers 409 ASSESSMENT_RECORD_UNAVAILABLE on the assessment save, Risk create and Risk save, and writes nothing (W-1)", async () => {
  const harness = await harnessPromise;
  const { assessmentId } = await reviewFixture(harness);
  const { riskId } = await riskOf(harness, assessmentId);
  await harness.updateFixtureDocument(ASSESSMENT_UID, assessmentId, { assessmentRequest: null });
  const routes = contentRoutes(assessmentId, riskId);
  // An owner change reads the request before its lock, so it meets the broken ancestry first.
  routes.push(["RISK_OWNER_SAVE", "PATCH", `/api/v1/risks/${riskId}`, { riskOwner: harness.users.owner }]);
  await assertRefused(harness, harness.identities.analyst, routes, "ASSESSMENT_RECORD_UNAVAILABLE", () => persistence(harness, assessmentId, null), "NO_REQUEST");
});

test("the guard's refusals keep their reasons on the three content routes: ASSESSMENT_NOT_MUTABLE, RESPONSE_ROUND_OPEN, ACTOR_IS_RISK_OWNER, and RISK_WITHDRAWN on the Risk save (W-1, D-22)", async () => {
  const harness = await harnessPromise;
  const analyst = harness.identities.analyst;

  const released = await reviewFixture(harness);
  const releasedRisk = await riskOf(harness, released.assessmentId);
  await harness.updateFixtureDocument(ASSESSMENT_UID, released.assessmentId, { assessmentStatus: "approved", approvedBy: harness.users.analyst, approvalDate: new Date().toISOString() });
  await assertRefused(harness, analyst, contentRoutes(released.assessmentId, releasedRisk.riskId), "ASSESSMENT_NOT_MUTABLE", () => persistence(harness, released.assessmentId, released.requestId), "RELEASED");

  const round = await reviewFixture(harness);
  const roundRisk = await riskOf(harness, round.assessmentId);
  await harness.createFixtureDocument(ROUND_UID, { assessment: round.assessmentId, kind: "response", number: 1, openedAt: new Date().toISOString(), openedBy: harness.users.analyst });
  await assertRefused(harness, analyst, contentRoutes(round.assessmentId, roundRisk.riskId), "RESPONSE_ROUND_OPEN", () => persistence(harness, round.assessmentId, round.requestId), "ROUND_OPEN");

  const owned = await reviewFixture(harness);
  const ownedRisk = await riskOf(harness, owned.assessmentId);
  await riskOf(harness, owned.assessmentId, { riskOwner: harness.users.secondAnalyst });
  await assertRefused(harness, harness.identities.secondAnalyst, contentRoutes(owned.assessmentId, ownedRisk.riskId), "ACTOR_IS_RISK_OWNER", () => persistence(harness, owned.assessmentId, owned.requestId), "RISK_OWNER");

  const withdrawn = await reviewFixture(harness);
  const withdrawnRisk = await riskOf(harness, withdrawn.assessmentId);
  await harness.setRiskWithdrawalFactsFixture(withdrawnRisk.riskId, { withdrawnAt: new Date().toISOString(), withdrawnBy: harness.users.analyst, withdrawalReason: "Out of scope" });
  await assertRefused(harness, analyst, [contentRoutes(withdrawn.assessmentId, withdrawnRisk.riskId)[2]], "RISK_WITHDRAWN", () => persistence(harness, withdrawn.assessmentId, withdrawn.requestId), "WITHDRAWN");
});
