import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test, { after } from "node:test";

import { DECISION_SCOPE_POPULATE } from "../src/api/csrm-assessment/services/acceptance-rounds";
import { decisionFingerprint, decisionSnapshot } from "../src/csrm/decision-fingerprint";
import csrmAuthorization from "../src/policies/csrm-authorization";
import { withAssessmentMovedUnderTheLock } from "./helpers/assessment-move";
import { citedTestBody } from "./helpers/matrix-provenance";
import { releaseThroughAcceptance, servedSubmissionReadiness, startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 17.1 acceptance rounds on a mounted Strapi (D-19 to D-25, D-33, D-38, D-54, D-55; ASSESS-24 criteria 1 to 5;
 * SC3; docs/contract-gaps/phase-17.1-acceptance-rounds-and-decisions.md "Submission and Acceptance Rounds", "The Lock",
 * "Fingerprints and Voids" and "Notifications"). Only the request's assigned human Security Analyst submits the final
 * assessment, and only when submission readiness is met: one transaction opens acceptance round n, writes the gate
 * when no round ever did, sets each active risk's decision state and tells each decider. While the round is open the
 * one guard refuses every analyst content change by any route with ACCEPTANCE_ROUND_OPEN. Every refusal leaves
 * persistence deep-equal. Every case that opens an acceptance round lives in this file, on its own fixtures.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const RISK_UID = "api::csrm-risk.csrm-risk";
const ROUND_UID = "api::csrm-assessment-round.csrm-assessment-round";
const DECISION_UID = "api::csrm-risk-decision.csrm-risk-decision";
const NOTIFICATION_UID = "api::csrm-notification.csrm-notification";

type Json = Record<string, unknown>;
type Documents = {
  findOne: (input: Json) => Promise<Json | null>;
  findMany: (input: Json) => Promise<Json[]>;
  create: (input: { data: Json }) => Promise<Json>;
  update: (input: { documentId: string; data: Json }) => Promise<Json>;
};
type Harness = AuthorizationHttpHarness;
type Fixture = { requestId: string; assessmentId: string; riskIds: string[]; riskNumbers: string[] };
type Reply = { status: number; data: Json | null; reason: string | null; details: Json | null; message: string | null; text: string };

const documents = (backend: unknown, uid: string): Documents => (backend as { documents: (uid: string) => Documents }).documents(uid);

function json(method: string, body?: unknown): RequestInit {
  return body === undefined ? { method } : { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}

function iso(value: unknown): string | null {
  return value === null || value === undefined ? null : new Date(value as string).toISOString();
}

function relationId(value: unknown): string | null {
  return typeof value === "object" && value !== null && typeof (value as Json).documentId === "string" ? (value as Json).documentId as string : null;
}

async function send(h: Harness, identity: string, method: string, path: string, body?: unknown): Promise<Reply> {
  const response = await h.request({ path, identity, init: json(method, body) });
  const text = await response.text();
  const parsed = (text ? JSON.parse(text) : null) as { data?: Json | null; error?: { message?: string; details?: Json } } | null;
  const details = parsed?.error?.details ?? null;
  return {
    status: response.status,
    data: parsed?.data ?? null,
    reason: typeof details?.reason === "string" ? details.reason : null,
    details,
    message: typeof parsed?.error?.message === "string" ? parsed.error.message : null,
    text,
  };
}

function refused(reply: Reply, status: number, reason: string | null, label: string): void {
  assert.equal(reply.status, status, `${label}: ${reply.status} ${reply.text}`);
  if (reason !== null) assert.equal(reply.reason, reason, `${label}: ${reply.text}`);
}

const roundsPath = (assessmentId: string) => `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/acceptance_rounds`;

async function submit(h: Harness, identity: string, assessmentId: string, body: unknown = {}): Promise<Reply> {
  return send(h, identity, "POST", roundsPath(assessmentId), body);
}

async function submitted(h: Harness, assessmentId: string, body: unknown = {}): Promise<Json> {
  const reply = await submit(h, h.identities.analyst, assessmentId, body);
  assert.equal(reply.status, 201, `SUBMIT: ${reply.status} ${reply.text}`);
  assert.ok(reply.data, "SUBMIT_NO_DATA");
  return reply.data;
}

let sequence = 0;

/*
 * An assessment of its own, ready to submit: in review on Jane's request, under review and assigned to Bob, with its
 * summary, overall rating and rationale, reviewed by Bob, and two active Moderate Risks, the first owned by the risk
 * owner and the second by Jane, each with a recommended Accept and its advice (no executive approver and no peer
 * approval needed). `request`, `assessment` and `risks` add or override fields.
 */
async function readyFixture(h: Harness, options: { request?: Json; assessment?: Json; risks?: Json[] } = {}): Promise<Fixture> {
  sequence += 1;
  const number = String(sequence).padStart(3, "0");
  const requestId = await h.createFixtureDocument(REQUEST_UID, {
    requestNumber: `REQ-ACCEPT-${number}`, title: `Acceptance request ${number}`, requestStatus: "under-review",
    requestor: h.users.owner, assignedAnalyst: h.users.analyst, ...options.request,
  });
  const assessmentId = await h.createFixtureDocument(ASSESSMENT_UID, {
    assessmentNumber: `ASM-2026-ACC${number}`, assessmentStatus: "in-review", assessmentRequest: requestId,
    summary: "The acceptance fixture's summary", overallRating: "Moderate", overallRiskRationale: "Two moderate risks, within appetite",
    reviewedBy: h.users.analyst, reviewedAt: "2026-11-09T00:00:00.000Z",
    ...options.assessment,
  });
  const owners = [h.users.riskOwner, h.users.owner];
  const riskIds: string[] = [];
  const riskNumbers: string[] = [];
  for (const [index, ownerId] of owners.entries()) {
    const riskNumber = `RSK-ACC-${number}-${index + 1}`;
    riskIds.push(await h.createRiskRegisterFixture(assessmentId, {
      riskNumber, riskStatement: `Acceptance fixture risk ${number}-${index + 1}`,
      issueStatement: `Issue ${index + 1}`, residualRatingRationale: `Residual rationale ${index + 1}`,
      inherentLikelihood: "Likely", highestInherentConsequence: "Major", inherentRating: "High",
      residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRating: "Moderate",
      riskOwner: ownerId, treatmentAction: "Accept", treatmentPlan: "Accept the residual risk within appetite.",
      ...options.risks?.[index],
    }));
    riskNumbers.push(riskNumber);
  }
  return { requestId, assessmentId, riskIds, riskNumbers };
}

/*
 * 18-REVIEW BS-02, its downstream readers (E-12 decision 3): every rule reads a stored rating through readScaleValue
 * (scaleLabel), so a legacy case variant of a rating on the scale reads the same at submission readiness, at the submit
 * act, in each decider's acts, in the decisions and at release and close; none of them fails closed with a 500.
 */
test("18-REVIEW BS-02: a stored case variant of a rating on the scale passes submission, the submit act, the decisions and release and close alike, never a 500", async () => {
  const h = await harnessPromise;
  const fixture = await readyFixture(h, { risks: [
    { residualRating: "moderate", inherentRating: "high" },
    { residualLikelihood: "Likely", highestResidualConsequence: "Major", residualRating: "high", executiveApprover: h.users.executiveApprover },
  ] });
  const readiness = await servedSubmissionReadiness(h, fixture.assessmentId);
  assert.deepEqual(readiness.outstandingContent, [], `A_CASE_VARIANT_IS_OUTSTANDING ${JSON.stringify(readiness.outstanding)}`);
  const released = await releaseThroughAcceptance(h, {
    assessmentDocumentId: fixture.assessmentId,
    analyst: h.identities.analyst,
    deciders: [
      { identity: h.identities.riskOwner, documentId: h.users.riskOwner },
      { identity: h.identities.owner, documentId: h.users.owner },
      { identity: h.identities.executiveApprover, documentId: h.users.executiveApprover },
    ],
  });
  assert.equal(released.assessmentStatus, "approved", "THE_CASE_VARIANT_ASSESSMENT_WAS_NOT_RELEASED");
});

/* The assessment's acceptance rounds, oldest first, as stored. */
async function acceptanceRoundsOf(h: Harness, assessmentId: string): Promise<Json[]> {
  return h.withBackendFixture(async (backend) => documents(backend, ROUND_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentId } }, kind: { $eq: "acceptance" } },
    populate: { openedBy: { fields: ["documentId"] }, closedBy: { fields: ["documentId"] } },
    sort: ["number:asc"],
  }));
}

/* The assessment's decision rows, oldest first, each relation as its documentId. */
async function decisionRowsOf(h: Harness, assessmentId: string): Promise<Json[]> {
  const rows = await h.withBackendFixture(async (backend) => documents(backend, DECISION_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentId } } },
    populate: { risk: { fields: ["documentId"] }, round: { fields: ["number"] }, actor: { fields: ["documentId"] } },
    sort: ["id:asc"],
  }));
  return rows.map((row) => ({ ...row, risk: relationId(row.risk), round: (row.round as Json | null)?.number ?? null, actor: relationId(row.actor) }));
}

/* Each risk's stored decision state, by risk id. */
async function acceptanceStatesOf(h: Harness, riskIds: readonly string[]): Promise<Array<unknown>> {
  return h.withBackendFixture(async (backend) => {
    const states: unknown[] = [];
    for (const riskId of riskIds) states.push((await documents(backend, RISK_UID).findOne({ documentId: riskId, fields: ["acceptanceState"] }))?.acceptanceState ?? null);
    return states;
  });
}

/* Every notification stored about the request, as kind, recipient, part, facts and read state, oldest first. */
async function notificationsOn(h: Harness, requestId: string): Promise<Json[]> {
  const rows = await h.withBackendFixture(async (backend) => documents(backend, NOTIFICATION_UID).findMany({
    filters: { assessmentRequest: { documentId: { $eq: requestId } } },
    populate: { recipient: { fields: ["documentId"] } },
    sort: ["id:asc"],
  }));
  return rows.map((row) => ({ kind: row.kind, recipient: relationId(row.recipient), part: row.recipientPart, facts: row.facts, read: row.readAt !== null && row.readAt !== undefined }));
}

/* The gate pair and every review fact as stored: the private attributes, read without a fields list. */
async function storedAssessment(h: Harness, assessmentId: string): Promise<Json> {
  return h.withBackendFixture(async (backend) => {
    const assessment = await documents(backend, ASSESSMENT_UID).findOne({
      documentId: assessmentId,
      populate: { sharedWithParticipantsBy: { fields: ["documentId"] }, reviewedBy: { fields: ["documentId"] }, assessmentRequest: { fields: ["requestStatus"] } },
    });
    assert.ok(assessment, "ACCEPTANCE_FIXTURE_MISSING");
    return {
      ...assessment,
      sharedWithParticipantsAt: iso(assessment.sharedWithParticipantsAt),
      sharedWithParticipantsBy: relationId(assessment.sharedWithParticipantsBy),
      reviewedBy: relationId(assessment.reviewedBy),
    };
  });
}

/* Everything a refused submission or a refused content change could change. */
async function persistence(h: Harness, fixture: Fixture): Promise<unknown[]> {
  return h.snapshot([
    () => storedAssessment(h, fixture.assessmentId),
    () => h.getRequest(fixture.requestId),
    ...fixture.riskIds.map((riskId) => () => h.getRisk(riskId)),
    () => acceptanceStatesOf(h, fixture.riskIds),
    () => acceptanceRoundsOf(h, fixture.assessmentId),
    () => decisionRowsOf(h, fixture.assessmentId),
    () => notificationsOn(h, fixture.requestId),
  ]);
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Task 1: "Submit final assessment" opens round 1, and the assessment locks
 * ------------------------------------------------------------------------------------------------------------------- */

test("Bob, the assigned analyst, submits a ready assessment with a message: round 1 opens, every risk awaits its owner, the gate is written and each decider is told once (D-19, D-21, D-22, D-33, D-54)", async () => {
  const h = await harnessPromise;
  const fixture = await readyFixture(h);
  assert.equal((await storedAssessment(h, fixture.assessmentId)).sharedWithParticipantsAt, null, "THE_FIXTURE_IS_ALREADY_SHARED");

  const reply = await submit(h, h.identities.analyst, fixture.assessmentId, { message: "  Please decide by Friday.  " });
  assert.equal(reply.status, 201, `SUBMIT: ${reply.status} ${reply.text}`);
  const round = reply.data as Json;
  // 17.2-05 (D-11, D-13): every round carries the sender's parts, null for a round not returned.
  assert.deepEqual(Object.keys(round).sort(), ["closedAt", "closedBy", "closedByParts", "message", "number", "openedAt", "openedBy", "outcome", "outcomeReason"], "ROUND_KEYS");
  assert.equal(round.closedByParts, null, "OPEN_ROUND_PARTS");
  assert.equal(round.number, 1);
  assert.deepEqual(round.openedBy, { documentId: h.users.analyst, displayName: "Bob Doe" });
  assert.equal(round.message, "Please decide by Friday.", "THE_MESSAGE_WAS_NOT_TRIMMED");
  assert.deepEqual([round.closedAt, round.closedBy, round.outcome, round.outcomeReason], [null, null, null, null]);
  assert.ok(typeof round.openedAt === "string" && Number.isFinite(Date.parse(round.openedAt)), "ROUND_OPENED_AT");

  const rounds = await acceptanceRoundsOf(h, fixture.assessmentId);
  assert.equal(rounds.length, 1, "ONE_ACCEPTANCE_ROUND");
  assert.deepEqual([rounds[0].kind, rounds[0].number, relationId(rounds[0].openedBy), iso(rounds[0].openedAt), rounds[0].closedAt ?? null],
    ["acceptance", 1, h.users.analyst, round.openedAt, null]);
  assert.deepEqual(await acceptanceStatesOf(h, fixture.riskIds), ["awaiting-owner", "awaiting-owner"], "EVERY_RISK_AWAITS_ITS_OWNER");
  assert.deepEqual(await decisionRowsOf(h, fixture.assessmentId), [], "ROUND_ONE_VOIDS_NOTHING");

  const stored = await storedAssessment(h, fixture.assessmentId);
  assert.deepEqual([stored.sharedWithParticipantsAt, stored.sharedWithParticipantsBy], [round.openedAt, h.users.analyst], "THE_GATE_WAS_NOT_WRITTEN");

  const told = await notificationsOn(h, fixture.requestId);
  assert.deepEqual(told.filter((row) => row.recipient === h.users.analyst), [], "THE_SUBMITTING_ANALYST_WAS_TOLD");
  const byRecipient = (left: Json, right: Json) => String(left.recipient).localeCompare(String(right.recipient));
  assert.deepEqual(told.map(({ kind, recipient, part, read }) => ({ kind, recipient, part, read })).sort(byRecipient), [
    { kind: "acceptance-requested", recipient: h.users.owner, part: "requestor", read: false },
    { kind: "acceptance-requested", recipient: h.users.riskOwner, part: "risk-owner", read: false },
  ].sort(byRecipient), "EACH_DECIDER_TOLD_ONCE");
  for (const row of told) {
    assert.deepEqual(row.facts, { schemaVersion: 1, actorDocumentId: h.users.analyst, roundNumber: 1, riskCount: 1 }, `FACTS_${String(row.recipient)}`);
  }
});

test("submission is refused, with nothing written, without a current review, with only the peer approval missing, to another analyst, to the requesting analyst, on an unassigned request, for a long message and while round 1 is open (D-19, D-21, D-22; ASSESS-24 criteria 1 and 5)", async () => {
  const h = await harnessPromise;

  // The review withdrawn: SUBMISSION_NOT_READY with exactly the review outstanding.
  const withdrawn = await readyFixture(h, { assessment: { reviewWithdrawnAt: "2026-11-09T00:01:00.000Z", reviewWithdrawnBy: h.users.analyst } });
  let before = await persistence(h, withdrawn);
  const notReady = await submit(h, h.identities.analyst, withdrawn.assessmentId);
  refused(notReady, 409, "SUBMISSION_NOT_READY", "REVIEW_WITHDRAWN");
  assert.deepEqual(notReady.details?.outstanding, [{ scope: "assessment", key: "reviewCurrent" }], "THE_OUTSTANDING_ITEMS");
  assert.deepEqual(await persistence(h, withdrawn), before, "A_REFUSED_SUBMISSION_WROTE");

  // A Critical risk with its executive approver named and no peer approval: PEER_APPROVAL_REQUIRED, the only key.
  const critical = await readyFixture(h, {
    assessment: { overallRating: "Critical" },
    risks: [{ residualLikelihood: "Almost certain", highestResidualConsequence: "Severe", residualRating: "Critical", executiveApprover: h.users.executiveApprover }],
  });
  before = await persistence(h, critical);
  refused(await submit(h, h.identities.analyst, critical.assessmentId), 409, "PEER_APPROVAL_REQUIRED", "PEER_APPROVAL_ONLY");
  assert.deepEqual(await persistence(h, critical), before, "A_REFUSED_CRITICAL_SUBMISSION_WROTE");

  // Another analyst, the requesting analyst, an unassigned request and a long message.
  const ready = await readyFixture(h);
  before = await persistence(h, ready);
  refused(await submit(h, h.identities.secondAnalyst, ready.assessmentId), 403, "NOT_ASSIGNED_ANALYST", "ANOTHER_ANALYST");
  refused(await submit(h, h.identities.analyst, ready.assessmentId, { message: "x".repeat(2001) }), 400, null, "LONG_MESSAGE");
  refused(await submit(h, h.identities.analyst, ready.assessmentId, { message: "Hi", extra: true }), 400, null, "UNKNOWN_KEY");
  assert.deepEqual(await persistence(h, ready), before, "A_REFUSED_CALLER_WROTE");
  const ownRequest = await readyFixture(h, { request: { requestor: h.users.secondAnalyst } });
  before = await persistence(h, ownRequest);
  refused(await submit(h, h.identities.secondAnalyst, ownRequest.assessmentId), 403, "OWN_REQUEST", "REQUESTING_ANALYST");
  assert.deepEqual(await persistence(h, ownRequest), before, "A_REFUSED_REQUESTOR_WROTE");
  const unassigned = await readyFixture(h, { request: { assignedAnalyst: null } });
  before = await persistence(h, unassigned);
  refused(await submit(h, h.identities.analyst, unassigned.assessmentId), 409, "REQUEST_UNASSIGNED", "UNASSIGNED");
  assert.deepEqual(await persistence(h, unassigned), before, "A_REFUSED_UNASSIGNED_WROTE");

  // Everyone without the grant is refused by the policy: Jane, Maya, the risk owner and the service identity.
  before = await persistence(h, ready);
  for (const identity of [h.identities.owner, h.identities.otherRequestor, h.identities.riskOwner, h.identities.serviceAnalystAgent]) {
    refused(await submit(h, identity, ready.assessmentId), 403, null, `NO_GRANT_${identity}`);
  }
  assert.deepEqual(await persistence(h, ready), before, "A_REFUSED_GRANT_WROTE");

  // A second submission while round 1 is open: the guard's ACCEPTANCE_ROUND_OPEN.
  await submitted(h, ready.assessmentId);
  before = await persistence(h, ready);
  refused(await submit(h, h.identities.analyst, ready.assessmentId), 409, "ACCEPTANCE_ROUND_OPEN", "SECOND_SUBMISSION");
  assert.deepEqual(await persistence(h, ready), before, "A_SECOND_SUBMISSION_WROTE");
});

test("while round 1 is open the assignee's assessment save is 409 ACCEPTANCE_ROUND_OPEN, with nothing written (D-23; SC3)", async () => {
  const h = await harnessPromise;
  const fixture = await readyFixture(h);
  await submitted(h, fixture.assessmentId);
  const before = await persistence(h, fixture);
  const save = await send(h, h.identities.analyst, "PATCH", `/api/v1/risk_assessments/${fixture.assessmentId}`, { summary: "Changed during the round" });
  refused(save, 409, "ACCEPTANCE_ROUND_OPEN", "ASSESSMENT_SAVE");
  assert.deepEqual(await persistence(h, fixture), before, "A_SAVE_DURING_THE_ROUND_WROTE");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Task 2: the lock on every analyst content route and AI path, and one open round of either kind
 * ------------------------------------------------------------------------------------------------------------------- */

const CONTROL_UID = "api::csrm-control.csrm-control";
const IMPLEMENTATION_UID = "api::csrm-control-implementation.csrm-control-implementation";

/* A control of its own, and one Existing implementation of it on the fixture's first risk (an Accept stays allowed). */
async function withControl(h: Harness, fixture: Fixture): Promise<{ controlId: string; implementationId: string }> {
  sequence += 1;
  const controlId = await h.createFixtureDocument(CONTROL_UID, { controlNumber: `ACC-CTRL-${sequence}`, name: `Acceptance control ${sequence}`, framework: "CSRM acceptance" });
  const implementationId = await h.createRiskRegisterMitigationFixture(fixture.riskIds[0], controlId, "Existing");
  return { controlId, implementationId };
}

/*
 * The lock's route inventory (17.1-RESEARCH "The lock's route inventory"; record 2, "The Lock"): every analyst content
 * route of the assessment, its Risks and their control implementations, keyed by its served handler, with the request
 * the assigned analyst sends while round 1 is open. Each answers 409 ACCEPTANCE_ROUND_OPEN and writes nothing.
 */
type Inventory = Record<string, (fixture: Fixture, control: { controlId: string; implementationId: string }, users: Harness["users"]) => { method: string; path: string; body?: unknown }>;
const LOCKED_ROUTES: Inventory = {
  "csrm-assessment.csrm-assessment.updateAssessment": (f) => ({ method: "PATCH", path: `/api/v1/risk_assessments/${f.assessmentId}`, body: { summary: "Changed during the round" } }),
  "csrm-risk.csrm-risk.createAssessmentRisk": (f) => ({ method: "POST", path: `/api/v1/risk_assessments/${f.assessmentId}/risks`, body: { riskStatement: "A risk added during the round" } }),
  "csrm-risk.csrm-risk.updateRisk": (f) => ({ method: "PATCH", path: `/api/v1/risks/${f.riskIds[0]}`, body: { riskStatement: "Edited in the editor during the round" } }),
  "csrm-control-implementation.csrm-control-implementation.createRiskControlImplementation": (f, c) => ({ method: "POST", path: `/api/v1/risks/${f.riskIds[1]}/control_implementations`, body: { control: c.controlId, controlStatus: "Existing" } }),
  "csrm-control-implementation.csrm-control-implementation.updateControlImplementation": (_f, c) => ({ method: "PATCH", path: `/api/v1/control_implementations/${c.implementationId}`, body: { evidence: "Changed during the round" } }),
  "csrm-control-implementation.csrm-control-implementation.deleteControlImplementation": (_f, c) => ({ method: "DELETE", path: `/api/v1/control_implementations/${c.implementationId}` }),
  "csrm-risk.risk-curation.withdraw": (f) => ({ method: "POST", path: `/api/v1/risk_assessments/${f.assessmentId}/risk_withdrawals`, body: { riskIds: [f.riskIds[1]], reason: "Withdrawn during the round" } }),
  "csrm-risk.risk-curation.reinstate": (f) => ({ method: "POST", path: `/api/v1/risk_assessments/${f.assessmentId}/risk_reinstatements`, body: { riskIds: [f.riskIds[1]], reason: "Reinstated during the round" } }),
  "csrm-assessment.risk-proposals.startSuggestions": (f) => ({ method: "POST", path: `/api/v1/risk_assessments/${f.assessmentId}/risk_suggestions`, body: { instruction: "Suggest during the round" } }),
  "csrm-assessment.risk-proposals.startRewrite": (f) => ({ method: "POST", path: `/api/v1/risks/${f.riskIds[0]}/rewrite`, body: { focus: ["statement"] } }),
  "csrm-assessment.risk-proposals.startResidualReassessment": (f) => ({ method: "POST", path: `/api/v1/risk_assessments/${f.assessmentId}/residual_reassessments`, body: { riskIds: [f.riskIds[0]] } }),
  "csrm-assessment.csrm-assessment.decideAiProposals": (f) => ({ method: "POST", path: `/api/v1/risk_assessments/${f.assessmentId}/ai_proposal_decisions`, body: { decisions: [{ target: { kind: "risk", riskId: f.riskIds[0] }, action: "accept", fields: ["riskStatement"] }] } }),
  "csrm-assessment.csrm-assessment.nominateRiskOwners": (f, _c, users) => ({ method: "PUT", path: `/api/v1/risk_assessments/${f.assessmentId}/risk_owners`, body: { owners: [{ riskId: f.riskIds[0], ownerId: users.otherRequestor }] } }),
  "csrm-assessment.csrm-assessment.setExecutiveApprovers": (f) => ({ method: "PUT", path: `/api/v1/risk_assessments/${f.assessmentId}/executive_approvers`, body: { items: [{ riskId: f.riskIds[0], approverId: null }] } }),
  "csrm-assessment.csrm-assessment.openResponseRound": (f) => ({ method: "POST", path: `/api/v1/risk_assessments/${f.assessmentId}/response_rounds`, body: {} }),
  "csrm-assessment.csrm-assessment.closeResponseRound": (f) => ({ method: "POST", path: `/api/v1/risk_assessments/${f.assessmentId}/response_rounds/1/close`, body: {} }),
  "csrm-assessment.csrm-assessment.decideResponseItems": (f) => ({ method: "POST", path: `/api/v1/risk_assessments/${f.assessmentId}/response_decisions`, body: { decisions: [{ itemId: "acceptance-response-item", action: "reject", reason: "Decided during the round" }] } }),
  "csrm-assessment.csrm-assessment.markReviewed": (f) => ({ method: "POST", path: `/api/v1/risk_assessments/${f.assessmentId}/review`, body: {} }),
  "csrm-assessment.csrm-assessment.undoReview": (f) => ({ method: "POST", path: `/api/v1/risk_assessments/${f.assessmentId}/review/undo`, body: { reviewedAt: "2026-11-09T00:00:00.000Z" } }),
  "csrm-assessment.csrm-assessment.setPeerApprover": (f) => ({ method: "PUT", path: `/api/v1/risk_assessments/${f.assessmentId}/peer_approver`, body: { approverId: null, expectedApproverId: null } }),
  "csrm-assessment.csrm-assessment.submitFinalAssessment": (f) => ({ method: "POST", path: roundsPath(f.assessmentId), body: {} }),
  // 18-07 (D-23): the risk table's bulk save, refused by the one guard like every other analyst write.
  "csrm-assessment.risk-table.saveRiskChanges": (f) => ({ method: "POST", path: `/api/v1/risk_assessments/${f.assessmentId}/risk_changes`, body: { updates: [{ riskId: f.riskIds[0], fields: { comments: "Saved from the risk table during the round" } }] } }),
};

/*
 * The mutating handlers of the three content controllers the lock does not refuse, each with why: a participant's own
 * response, the colleague's attestation, a generation job that writes another assessment, a retried job (its execution
 * reads the round fact and fails as not editable, below), release, whose own rule the release-and-close plan sets, and
 * (17.1-08) the deciders' risk decisions, which the round is open for.
 */
const NOT_LOCKED_ROUTES: Readonly<Record<string, string>> = {
  "csrm-assessment.csrm-assessment.saveMyResponse": "a participant's own response (Phase 17), never analyst content",
  "csrm-assessment.csrm-assessment.submitMyResponse": "a participant's own response (Phase 17), never analyst content",
  "csrm-assessment.csrm-assessment.approveAsPeer": "the named colleague's attestation of the review (record 1), never analyst content",
  "csrm-assessment.csrm-assessment.retryDraftJob": "a generation job, which writes a new assessment from a questionnaire",
  "csrm-assessment.risk-proposals.retryJob": "a retried risk AI proposal job, whose execution reads the round fact and fails as not editable",
  "csrm-assessment.csrm-assessment.releaseAssessment": "release, which release and close (17.1-10) decides on the open acceptance round",
  "csrm-assessment.csrm-assessment.recallAcceptanceRound": "the recall itself, through the guard's recall variant (every rule but the acceptance round)",
  // 17.1-08 (D-24): what an open acceptance round is for: the named deciders' acts, never analyst content.
  "csrm-assessment.csrm-assessment.recordRiskDecisions": "the named deciders' risk decisions (17.1-08), which the round is open for, never analyst content",
  // 17.2-05 (D-11): a risk owner's or executive approver's send back, which closes the open round, never analyst content.
  "csrm-assessment.csrm-assessment.returnAcceptanceRound": "an owner's or approver's send back (17.2-05), which closes the open round through the path recall shares, never analyst content",
  // 18-09 (D-23, D-24): an import's error report and the view's export, neither of which writes analyst content.
  "csrm-assessment.risk-table.downloadRiskImportErrorReport": "an import's error report, rebuilt from the upload and Strapi's own record of its preview or result (18-09), which writes nothing",
  "csrm-assessment.risk-table.exportRiskTable": "the risk table's export of the current view (18-09; D-24), which an analyst may take at any stage, an open round included (risk-table-export.integration.test.ts), and which writes no analyst content",
  // 20-06 (D-05, D-07): the treatment acts write only a released risk, refused before release with RISK_NOT_RELEASED, so
  // an open acceptance round, which only an unreleased assessment has, never meets them.
  "csrm-risk.risk-tracking.setProgress": "a released risk's treatment progress (20-06), refused before release with RISK_NOT_RELEASED, never analyst content of an assessment under acceptance",
  "csrm-risk.risk-tracking.addNote": "a released risk's progress note (20-06), refused before release with RISK_NOT_RELEASED",
  "csrm-risk.risk-tracking.complete": "a released risk's treatment completion (20-06), refused before release with RISK_NOT_RELEASED",
  "csrm-risk.risk-tracking.reopen": "a released risk's treatment reopening (20-06), refused before release with RISK_NOT_RELEASED",
  "csrm-risk.risk-tracking.change": "a released risk's treatment date, plan or owner (20-06), refused before release with RISK_NOT_RELEASED",
  // 20-08 (D-14 to D-17): the analyst acts and the decision review, also released risks only.
  "csrm-risk.risk-tracking.close": "a released risk's closure (20-08), refused before release with RISK_NOT_RELEASED",
  "csrm-risk.risk-tracking.reopenRisk": "a released risk's reopening (20-08), refused before release with RISK_NOT_RELEASED",
  "csrm-risk.risk-tracking.recordResidualReview": "a released risk's residual review (20-08), refused before release with RISK_NOT_RELEASED",
  "csrm-risk.risk-tracking.recordControlDelivery": "a released risk's control delivery (20-08), refused before release with RISK_NOT_RELEASED",
  "csrm-risk.risk-tracking.reviewDecision": "a released risk's decision review (20-08), refused before release with RISK_NOT_RELEASED",
};

/*
 * 18-09 (D-23): the import's preview and commit, which the one guard refuses as it refuses a save, but which this file's
 * JSON inventory cannot reach: each takes a multipart file, and a commit names a preview taken before the round opened.
 * Each names the test that proves its refusal with an acceptance round open, deep-equal, and the static test below
 * checks that the test is still there.
 */
const IMPORT_LOCK_TEST = "a released assessment, an open response round and an open acceptance round refuse the preview and the commit like a save, deep-equal (D-23; 17.1 D-23)";
/*
 * Code review TS-07 (18-REVIEW.md): each also names what the cited test's body must still send and expect, so a gutted
 * body fails as a removed test does: the acceptance round and its reason, and the handler's own refusal on each table,
 * by its label (each `refusedWith(…, 409, reason, `${label}_…`)` line of the cited loop).
 */
const IMPORT_LOCK_PROOF = ["\"ACCEPTANCE_ROUND_OPEN\"", "acceptance:", "\"mitigation_controls\""] as const;
const refusalLabelled = (act: string) => `409, reason, \`\${label}_${act}\`);`;
const LOCKED_IN_THEIR_OWN_SUITE: Readonly<Record<string, { file: string; test: string; sends: readonly string[] }>> = {
  "csrm-assessment.risk-table.previewRiskImport": { file: "risk-import.integration.test.ts", test: IMPORT_LOCK_TEST, sends: [refusalLabelled("PREVIEW"), refusalLabelled("CONTROLS_PREVIEW"), ...IMPORT_LOCK_PROOF] },
  "csrm-assessment.risk-table.commitRiskImport": { file: "risk-import.integration.test.ts", test: IMPORT_LOCK_TEST, sends: [refusalLabelled("COMMIT"), refusalLabelled("CONTROLS_COMMIT"), ...IMPORT_LOCK_PROOF] },
};

/* The served mutating handlers of the assessment, risk and control implementation controllers. */
function servedContentMutations(): string[] {
  // Emitted to `.tmp/tests-dist/tests`, so five parents up is the repository.
  const inventory = JSON.parse(readFileSync(path.resolve(__dirname, "..", "..", "..", "..", "..", "docs", "references", "served-operations.json"), "utf8")) as { served: Array<{ method: string; handler: string }> };
  return inventory.served
    .filter((route) => route.method !== "GET" && /^api::csrm-(assessment|risk|control-implementation)\./u.test(route.handler))
    .map((route) => route.handler.replace(/^api::/u, ""))
    .sort();
}

test("static: every served mutating handler of the assessment, risk and control implementation controllers is in the lock's inventory or named with why it is not (D-23; Pitfall 8)", () => {
  const named = [...Object.keys(LOCKED_ROUTES), ...Object.keys(NOT_LOCKED_ROUTES), ...Object.keys(LOCKED_IN_THEIR_OWN_SUITE)].sort();
  assert.deepEqual(servedContentMutations(), named, "A_MUTATING_HANDLER_IS_NOT_CLASSIFIED");
  for (const handler of Object.keys(LOCKED_ROUTES)) assert.equal(handler in NOT_LOCKED_ROUTES, false, `CLASSIFIED_TWICE_${handler}`);
  // 18-09: a route locked in its own suite is classified once, and that suite still holds the test that proves it.
  for (const [handler, proof] of Object.entries(LOCKED_IN_THEIR_OWN_SUITE)) {
    assert.equal(handler in LOCKED_ROUTES || handler in NOT_LOCKED_ROUTES, false, `CLASSIFIED_TWICE_${handler}`);
    // Emitted to `.tmp/tests-dist/tests`, so three parents up is the Strapi application.
    const suite = readFileSync(path.resolve(__dirname, "..", "..", "..", "tests", proof.file), "utf8");
    assert.ok(suite.includes(`test(${JSON.stringify(proof.test)}, async`), `THE_LOCK_PROOF_IS_GONE_${handler}`);
    // TS-07: the body, read as the matrix reads a cited test, still sends what proves the lock.
    const body = citedTestBody(suite, proof.test);
    assert.ok(body !== null, `THE_LOCK_PROOF_BODY_UNREADABLE_${handler}`);
    for (const sent of proof.sends) assert.ok(body.includes(sent), `THE_LOCK_PROOF_NO_LONGER_SENDS_${handler}: ${sent}`);
  }
});

test("with round 1 open every route of the lock's inventory answers the assignee 409 ACCEPTANCE_ROUND_OPEN and writes nothing: the assessment, risks, control implementations, curation, AI enqueue and decisions, owners, executive approvers, response rounds and decisions, the review and the submission (D-22, D-23; ASSESS-24 criterion 2; SC3)", async () => {
  const h = await harnessPromise;
  const fixture = await readyFixture(h);
  const control = await withControl(h, fixture);
  await submitted(h, fixture.assessmentId);
  const implementationBefore = () => h.withBackendFixture(async (backend) => documents(backend, IMPLEMENTATION_UID).findMany({ filters: { risk: { documentId: { $in: fixture.riskIds } } }, sort: ["id:asc"] }));
  const before = await h.snapshot([() => persistence(h, fixture), implementationBefore]);
  for (const [handler, build] of Object.entries(LOCKED_ROUTES)) {
    const { method, path: route, body } = build(fixture, control, h.users);
    refused(await send(h, h.identities.analyst, method, route, body), 409, "ACCEPTANCE_ROUND_OPEN", handler);
  }
  assert.deepEqual(await h.snapshot([() => persistence(h, fixture), implementationBefore]), before, "A_ROUTE_WROTE_DURING_THE_ROUND");
});

/*
 * Jane's request drafted by Bob through 12-06's deterministic job (so an AI job has its context), assigned to Bob and
 * made ready to submit, written directly: reviewed by Bob, every drafted Risk complete with a recommended Accept, its
 * first Risk owned by the risk owner and the rest by Jane (17-09's arrangement, with the recommendation and the review).
 */
async function draftedFixture(h: Harness, label: string): Promise<Fixture> {
  sequence += 1;
  const seeded = await h.seedUatALikeRequest(`ACCEPT-${label}-${sequence}`);
  const { assessmentId } = await h.runAssessmentDraftJobFixture(seeded.questionnaireId, h.users.analyst);
  await h.updateFixtureDocument(REQUEST_UID, seeded.requestId, { assignedAnalyst: h.users.analyst, assignedBy: h.users.analyst, assignedAt: new Date().toISOString() });
  await h.setRequestStatusFixture(seeded.requestId, "under-review");
  const assessment = await h.getAssessment(assessmentId);
  const risks = ((assessment?.risks as Json[] | undefined) ?? []).sort((left, right) => String(left.riskNumber).localeCompare(String(right.riskNumber)));
  assert.ok(risks.length >= 2, "ACCEPTANCE_DRAFT_NEEDS_TWO_RISKS");
  await h.updateFixtureDocument(ASSESSMENT_UID, assessmentId, {
    assessmentStatus: "in-review", aiProvenance: null, summary: "Payroll changes are reviewed before each pay run.", overallRating: "High",
    overallRiskRationale: "Material payroll exposure remains.",
  });
  for (const [index, risk] of risks.entries()) {
    await h.updateFixtureDocument(RISK_UID, String(risk.documentId), {
      aiProvenance: null, riskStatement: `Unsigned payment file ${index + 1} could be altered before the pay run.`,
      inherentLikelihood: "Likely", highestInherentConsequence: "Major", inherentRating: "High",
      residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRating: "Moderate",
      treatmentAction: "Accept", treatmentPlan: "Accept the residual risk within appetite.", riskOwner: index === 0 ? h.users.riskOwner : h.users.owner,
    });
  }
  await h.setReviewFactsFixture(assessmentId, { reviewedByDocumentId: h.users.analyst, reviewedAt: new Date().toISOString() });
  return { requestId: seeded.requestId, assessmentId, riskIds: risks.map((risk) => String(risk.documentId)), riskNumbers: risks.map((risk) => String(risk.riskNumber)) };
}

// Emitted to `.tmp/tests-dist/tests`, so three parents up is the Strapi application.
const strapiDir = path.resolve(__dirname, "..", "..", "..");
type CompiledProposals = { settledRiskProposalJob: (strapi: unknown, jobId: string) => Promise<Json | null> };
function proposalsModule(): CompiledProposals {
  return require(path.join(strapiDir, "dist", "src", "csrm", "ai", "risk-proposals", "risk-proposal-workflow.js")) as CompiledProposals;
}
function holdModule(): { setDeterministicRiskProposalHold: (promise: Promise<unknown> | null) => void } {
  return require(path.join(strapiDir, "dist", "src", "csrm", "ai", "risk-proposals", "deterministic-risk-proposal-provider.js")) as { setDeterministicRiskProposalHold: (promise: Promise<unknown> | null) => void };
}
function releasePopulate(): unknown {
  return (require(path.join(strapiDir, "dist", "src", "api", "csrm-assessment", "services", "assessment-workflow.js")) as { assessmentReleasePopulate: unknown }).assessmentReleasePopulate;
}

async function startSuggestions(h: Harness, assessmentId: string): Promise<string> {
  const response = await h.request({ path: `/api/v1/risk_assessments/${assessmentId}/risk_suggestions`, identity: h.identities.analyst, init: json("POST", { instruction: "Risks about payment file integrity" }) });
  assert.equal(response.status, 202, await response.clone().text());
  return String((await response.json() as { data: Json }).data.jobId);
}

/* An acceptance round opened directly, as submission writes it, while an AI job is in flight (submission refuses then). */
async function openAcceptanceRoundDirectly(h: Harness, assessmentId: string): Promise<string> {
  return h.createFixtureDocument(ROUND_UID, { assessment: assessmentId, kind: "acceptance", number: 1, openedAt: new Date().toISOString(), openedBy: h.users.analyst });
}

async function runningRiskRun(h: Harness, assessmentId: string): Promise<void> {
  for (let attempt = 0; attempt < 400; attempt += 1) {
    const runs = await h.listAiRunsForAssessment(assessmentId);
    if (runs.some((run) => run.status === "running" && run.operation === "risk-suggestions")) return;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error("NO_RUNNING_RISK_PROPOSAL_RUN");
}

test("an AI suggestions job that completes after an acceptance round opened records its items lapsed, one that reaches execution while it is open fails as not editable, and the proposals read offers no action (D-23, SC3; B3)", async () => {
  const h = await harnessPromise;
  // Completion: the job runs, an acceptance round opens meanwhile, and the completion under the lock lapses every item.
  const lapsing = await draftedFixture(h, "AI-LAPSE");
  let release: () => void = () => undefined;
  holdModule().setDeterministicRiskProposalHold(new Promise<void>((resolve) => { release = resolve; }));
  let jobId: string;
  try {
    jobId = await startSuggestions(h, lapsing.assessmentId);
    await runningRiskRun(h, lapsing.assessmentId);
    await openAcceptanceRoundDirectly(h, lapsing.assessmentId);
  } finally {
    holdModule().setDeterministicRiskProposalHold(null);
    release();
  }
  const completed = await h.withBackendFixture((backend) => proposalsModule().settledRiskProposalJob(backend, jobId));
  assert.equal(completed?.status, "completed", "A_LAPSED_RUN_FAILED_ITS_JOB");
  const read = await h.request({ path: `/api/v1/risk_assessments/${lapsing.assessmentId}/ai_proposals`, identity: h.identities.analyst });
  assert.equal(read.status, 200, await read.clone().text());
  const proposals = (await read.json() as { data: Json }).data;
  const items = proposals.items as Json[];
  assert.ok(items.length > 0, "LAPSED_RUN_KEPT_NO_ITEM");
  for (const item of items) {
    assert.equal(item.state, "lapsed");
    assert.deepEqual((item.decision as Json).cause, { kind: "assessment-not-editable", runId: null, riskId: null });
  }
  assert.equal(proposals.openCount, 0);
  assert.equal(((proposals.actions as Json).suggest as Json).allowed, false, "THE_READ_OFFERED_A_START_DURING_AN_ACCEPTANCE_ROUND");

  // Execution: an acceptance round opens between the enqueue and the job's first read of the assessment: no run.
  const executing = await draftedFixture(h, "AI-EXECUTION");
  const runsBefore = (await h.listAiRunsForAssessment(executing.assessmentId)).length;
  const populate = releasePopulate();
  const failed = await h.withBackendFixture(async (backend) => {
    const service = (backend as unknown as { documents: (uid: string) => { findOne: (query: Json) => Promise<Json | null> } }).documents(ASSESSMENT_UID);
    const db = (backend as unknown as { db: { inTransaction: () => boolean } }).db;
    const original = service.findOne;
    let opened = false;
    service.findOne = async (query: Json) => {
      if (!opened && query.documentId === executing.assessmentId && query.populate === populate && !db.inTransaction()) {
        opened = true;
        await openAcceptanceRoundDirectly(h, executing.assessmentId);
      }
      return original.call(service, query);
    };
    try {
      const id = await startSuggestions(h, executing.assessmentId);
      return await proposalsModule().settledRiskProposalJob(backend, id);
    } finally {
      service.findOne = original;
    }
  });
  assert.equal(failed?.status, "failed");
  assert.equal((failed?.failure as Json | undefined)?.code, "ASSESSMENT_NOT_MUTABLE");
  assert.equal((await h.listAiRunsForAssessment(executing.assessmentId)).length, runsBefore, "A_JOB_DURING_AN_ACCEPTANCE_ROUND_CREATED_A_RUN");
});

test("with round 1 open the analyst reads the detail, adds a note and reassigns to the second analyst, who inherits the request; unassigning is refused with ASSIGNMENT_REQUIRED (D-24)", async () => {
  const h = await harnessPromise;
  const fixture = await readyFixture(h);
  await submitted(h, fixture.assessmentId);
  assert.equal((await send(h, h.identities.analyst, "GET", `/api/v1/risk_assessments/${fixture.assessmentId}`)).status, 200, "THE_DETAIL_READ");
  const note = await send(h, h.identities.analyst, "POST", `/api/v1/assessment_requests/${fixture.requestId}/notes`, { data: { body: "A note during the acceptance round." } });
  assert.ok(note.status === 200 || note.status === 201, `THE_NOTE: ${note.status} ${note.text}`);
  const assignee = `/api/v1/assessment_requests/${fixture.requestId}/assignee`;
  const reassigned = await send(h, h.identities.analyst, "PUT", assignee, { data: { analyst: h.users.secondAnalyst, expectedAnalyst: h.users.analyst } });
  assert.equal(reassigned.status, 200, `THE_REASSIGNMENT: ${reassigned.text}`);
  const before = await persistence(h, fixture);
  refused(await send(h, h.identities.secondAnalyst, "PUT", assignee, { data: { analyst: null, expectedAnalyst: h.users.secondAnalyst } }), 409, "ASSIGNMENT_REQUIRED", "UNASSIGN");
  assert.deepEqual(await persistence(h, fixture), before, "A_REFUSED_UNASSIGNMENT_WROTE");
});

test("release-for-response readiness lists noAcceptanceRoundOpen outstanding directly after noRoundOpen while round 1 is open, and opening a response round is 409 ACCEPTANCE_ROUND_OPEN (D-22; the Phase 17 amendment)", async () => {
  const h = await harnessPromise;
  const fixture = await readyFixture(h);
  const readinessOf = async () => ((await send(h, h.identities.analyst, "GET", `/api/v1/risk_assessments/${fixture.assessmentId}`)).data?.releaseForResponseReadiness as { requirements: Json[] }).requirements;
  const quiet = await readinessOf();
  const keys = quiet.map((row) => row.key);
  assert.equal(keys.indexOf("noAcceptanceRoundOpen"), keys.indexOf("noRoundOpen") + 1, "THE_KEY_IS_NOT_AFTER_NO_ROUND_OPEN");
  assert.deepEqual(quiet.find((row) => row.key === "noAcceptanceRoundOpen"), { key: "noAcceptanceRoundOpen", label: "No acceptance round open", state: "met", destination: "acceptance-round" });
  await submitted(h, fixture.assessmentId);
  const during = await readinessOf();
  assert.equal(during.find((row) => row.key === "noAcceptanceRoundOpen")?.state, "outstanding", "AN_OPEN_ACCEPTANCE_ROUND_IS_MET");
  assert.equal(during.find((row) => row.key === "noRoundOpen")?.state, "met");
  refused(await send(h, h.identities.analyst, "POST", `/api/v1/risk_assessments/${fixture.assessmentId}/response_rounds`, {}), 409, "ACCEPTANCE_ROUND_OPEN", "A_RESPONSE_ROUND_DURING_AN_ACCEPTANCE_ROUND");
  assert.deepEqual((await acceptanceRoundsOf(h, fixture.assessmentId)).length, 1);
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Task 3: "Recall round {n}" with a reason, and round 2's voids by fingerprint
 * ------------------------------------------------------------------------------------------------------------------- */

const recallPath = (assessmentId: string, roundNumber: number | string) => `${roundsPath(assessmentId)}/${roundNumber}/recall`;
const LEAVE_REASON = "Executive approver is on leave until March";

async function recall(h: Harness, identity: string, assessmentId: string, roundNumber: number | string, body: unknown = { reason: LEAVE_REASON }): Promise<Reply> {
  return send(h, identity, "POST", recallPath(assessmentId, roundNumber), body);
}

test("Bob recalls round 1 with a reason: the round is recalled with its reason, by and when, no decision or state changes, each participant is told and their requests are read (D-25, D-55; SC3)", async () => {
  const h = await harnessPromise;
  const fixture = await readyFixture(h);
  await submitted(h, fixture.assessmentId);
  const states = await acceptanceStatesOf(h, fixture.riskIds);
  const rows = await decisionRowsOf(h, fixture.assessmentId);

  const reply = await recall(h, h.identities.analyst, fixture.assessmentId, 1);
  assert.equal(reply.status, 200, `RECALL: ${reply.text}`);
  const round = reply.data as Json;
  assert.deepEqual([round.number, round.outcome, round.outcomeReason, round.closedBy], [1, "recalled", LEAVE_REASON, { documentId: h.users.analyst, displayName: "Bob Doe" }]);
  assert.ok(typeof round.closedAt === "string" && Number.isFinite(Date.parse(round.closedAt)), "RECALL_CLOSED_AT");
  const [stored] = await acceptanceRoundsOf(h, fixture.assessmentId);
  assert.deepEqual([stored.outcome, stored.outcomeReason, relationId(stored.closedBy), iso(stored.closedAt)], ["recalled", LEAVE_REASON, h.users.analyst, round.closedAt]);
  assert.deepEqual(await decisionRowsOf(h, fixture.assessmentId), rows, "A_RECALL_WROTE_A_DECISION");
  assert.deepEqual(await acceptanceStatesOf(h, fixture.riskIds), states, "A_RECALL_CHANGED_A_STATE");

  const told = await notificationsOn(h, fixture.requestId);
  const requested = told.filter((row) => row.kind === "acceptance-requested");
  assert.equal(requested.length, 2);
  assert.ok(requested.every((row) => row.read), "A_ROUND_ONE_REQUEST_WAS_NOT_READ");
  const recalled = told.filter((row) => row.kind === "acceptance-round-recalled").map(({ recipient, part, facts }) => ({ recipient, part, facts }));
  const byRecipient = (left: Json, right: Json) => String(left.recipient).localeCompare(String(right.recipient));
  assert.deepEqual(recalled.sort(byRecipient), [
    { recipient: h.users.owner, part: "requestor", facts: { schemaVersion: 1, actorDocumentId: h.users.analyst, roundNumber: 1 } },
    { recipient: h.users.riskOwner, part: "risk-owner", facts: { schemaVersion: 1, actorDocumentId: h.users.analyst, roundNumber: 1 } },
  ].sort(byRecipient), "EACH_PARTICIPANT_TOLD_OF_THE_RECALL");

  // Editing reopens: the assessment save succeeds; the round-1 review is no longer current, so a submission now is
  // SUBMISSION_NOT_READY with reviewCurrent (reviewed before recall).
  const saved = await send(h, h.identities.analyst, "PATCH", `/api/v1/risk_assessments/${fixture.assessmentId}`, { summary: "Edited after the recall" });
  assert.equal(saved.status, 200, `SAVE_AFTER_RECALL: ${saved.text}`);
  const stale = await submit(h, h.identities.analyst, fixture.assessmentId);
  refused(stale, 409, "SUBMISSION_NOT_READY", "STALE_REVIEW");
  assert.deepEqual(stale.details?.outstanding, [{ scope: "assessment", key: "reviewCurrent" }], "THE_STALE_REVIEW_OUTSTANDING");
});

test("recall is refused, with nothing written, for an empty or a 501-character reason, for a round that is not the open one, to another analyst and to everyone without the grant; a new assignee after reassignment recalls (D-24, D-25)", async () => {
  const h = await harnessPromise;
  const fixture = await readyFixture(h);
  await submitted(h, fixture.assessmentId);
  const before = await persistence(h, fixture);
  for (const [label, body] of [["EMPTY", { reason: "   " }], ["LONG", { reason: "x".repeat(501) }], ["NO_BODY", {}], ["EXTRA", { reason: "ok", more: 1 }]] as const) {
    refused(await recall(h, h.identities.analyst, fixture.assessmentId, 1, body), 400, null, label);
  }
  refused(await recall(h, h.identities.analyst, fixture.assessmentId, "one"), 400, null, "NOT_A_NUMBER");
  refused(await recall(h, h.identities.analyst, fixture.assessmentId, 2), 409, "ACCEPTANCE_ROUND_NOT_OPEN", "ROUND_TWO");
  refused(await recall(h, h.identities.secondAnalyst, fixture.assessmentId, 1), 403, "NOT_ASSIGNED_ANALYST", "ANOTHER_ANALYST");
  for (const identity of [h.identities.owner, h.identities.otherRequestor, h.identities.riskOwner, h.identities.serviceAnalystAgent]) {
    refused(await recall(h, identity, fixture.assessmentId, 1), 403, null, `NO_GRANT_${identity}`);
  }
  assert.deepEqual(await persistence(h, fixture), before, "A_REFUSED_RECALL_WROTE");

  // The assignee named a risk owner meanwhile (a direct write: no analyst route can name one during the round) is no
  // longer the request's eligible assignee: Phase 13's assignee rule, which reads the named participants, refuses them
  // first, as it does every analyst act (17.1-05, 17.1-06); the recall variant's own owner step is the guard unit's.
  const named = await readyFixture(h);
  await submitted(h, named.assessmentId);
  await h.updateFixtureDocument(RISK_UID, named.riskIds[1], { riskOwner: h.users.analyst });
  const namedBefore = await persistence(h, named);
  refused(await recall(h, h.identities.analyst, named.assessmentId, 1), 403, "NOT_ASSIGNED_ANALYST", "THE_ASSIGNEE_NAMED_OWNER");
  assert.deepEqual(await persistence(h, named), namedBefore, "A_REFUSED_OWNER_RECALL_WROTE");

  // Reassigned during the round, the new assignee inherits recall (D-24).
  const reassigned = await send(h, h.identities.analyst, "PUT", `/api/v1/assessment_requests/${fixture.requestId}/assignee`, { data: { analyst: h.users.secondAnalyst, expectedAnalyst: h.users.analyst } });
  assert.equal(reassigned.status, 200, reassigned.text);
  refused(await recall(h, h.identities.analyst, fixture.assessmentId, 1), 403, "NOT_ASSIGNED_ANALYST", "THE_FORMER_ASSIGNEE");
  const recalled = await recall(h, h.identities.secondAnalyst, fixture.assessmentId, 1);
  assert.equal(recalled.status, 200, `THE_NEW_ASSIGNEE: ${recalled.text}`);
  assert.equal((recalled.data as Json).outcome, "recalled");
});

/* The risk as the decision scope reads it, and its fingerprint and snapshot (decision-fingerprint.ts, version 1). */
async function decisionScopeOf(h: Harness, riskId: string): Promise<{ fingerprint: string; snapshot: Json }> {
  return h.withBackendFixture(async (backend) => {
    const risk = await documents(backend, RISK_UID).findOne({ documentId: riskId, populate: DECISION_SCOPE_POPULATE });
    assert.ok(risk, "DECISION_SCOPE_RISK_MISSING");
    return { fingerprint: decisionFingerprint(risk, 1), snapshot: decisionSnapshot(risk, 1) };
  });
}

/* An owner's decide on a Moderate risk in `roundId`, written as the decision operation (17.1-08) will write it. */
async function ownerDecides(h: Harness, fixture: Fixture, index: number, roundId: string, ownerId: string): Promise<string> {
  const scope = await decisionScopeOf(h, fixture.riskIds[index]);
  return h.createFixtureDocument(DECISION_UID, {
    risk: fixture.riskIds[index], assessment: fixture.assessmentId, round: roundId, actor: ownerId, part: "risk-owner", act: "decide",
    choice: "Accept", rationale: "Within appetite for this quarter.", reviewDate: "2027-05-01", residualRating: "Moderate", authority: "risk-owner",
    fingerprint: scope.fingerprint, fingerprintVersion: 1, snapshot: scope.snapshot, revision: 1, recordedAt: new Date().toISOString(),
  });
}

test("round 2 voids exactly the decision whose risk changed: one void row on it, it awaits its owner again and its owner is told decision-voided; the unchanged risk's decision stands; an assessment-only edit voids nothing (D-38, D-54; SC3)", async () => {
  const h = await harnessPromise;
  const fixture = await readyFixture(h);
  await submitted(h, fixture.assessmentId);
  const [round1] = await acceptanceRoundsOf(h, fixture.assessmentId);
  const changedDecide = await ownerDecides(h, fixture, 0, String(round1.documentId), h.users.riskOwner);
  const keptDecide = await ownerDecides(h, fixture, 1, String(round1.documentId), h.users.owner);
  assert.equal((await recall(h, h.identities.analyst, fixture.assessmentId, 1)).status, 200);

  // The first risk's residual rationale changes; Bob marks the assessment reviewed again and submits round 2.
  const edited = await send(h, h.identities.analyst, "PATCH", `/api/v1/risks/${fixture.riskIds[0]}`, { residualRatingRationale: "Compensating controls were reassessed." });
  assert.equal(edited.status, 200, `RISK_EDIT: ${edited.text}`);
  const reviewed = await send(h, h.identities.analyst, "POST", `/api/v1/risk_assessments/${fixture.assessmentId}/review`, {});
  assert.equal(reviewed.status, 200, `REVIEW: ${reviewed.text}`);
  const told1 = (await notificationsOn(h, fixture.requestId)).length;
  const round2 = await submitted(h, fixture.assessmentId);
  assert.equal(round2.number, 2);

  const voids = (await decisionRowsOf(h, fixture.assessmentId)).filter((row) => row.act === "void");
  assert.equal(voids.length, 1, "ONE_VOID_ROW");
  assert.deepEqual([voids[0].risk, voids[0].voids, voids[0].voidCause, voids[0].voidRoundNumber, voids[0].round, voids[0].actor],
    [fixture.riskIds[0], [changedDecide], "risk-changed", 2, 2, h.users.analyst], "THE_VOID_ROW");
  assert.deepEqual(await acceptanceStatesOf(h, fixture.riskIds), ["awaiting-owner", "decided"], "THE_STATES_AFTER_ROUND_TWO");
  const told2 = (await notificationsOn(h, fixture.requestId)).slice(told1);
  assert.deepEqual(told2.map(({ kind, recipient, part, facts }) => ({ kind, recipient, part, facts })), [
    { kind: "decision-voided", recipient: h.users.riskOwner, part: "risk-owner", facts: { schemaVersion: 1, actorDocumentId: h.users.analyst, roundNumber: 2, voidedCount: 1, newCount: 0 } },
  ], "ONLY_THE_CHANGED_RISK_OWNER_IS_TOLD");
  assert.ok(!told2.some((row) => row.recipient === h.users.owner), "THE_UNCHANGED_RISK_OWNER_WAS_ASKED_AGAIN");
  assert.ok(keptDecide.length > 0);

  // Round 3 after an edit only to an assessment field: nothing more is voided and the kept decision still stands.
  assert.equal((await recall(h, h.identities.analyst, fixture.assessmentId, 2)).status, 200);
  assert.equal((await send(h, h.identities.analyst, "PATCH", `/api/v1/risk_assessments/${fixture.assessmentId}`, { summary: "Only the summary changed." })).status, 200);
  assert.equal((await send(h, h.identities.analyst, "POST", `/api/v1/risk_assessments/${fixture.assessmentId}/review`, {})).status, 200);
  assert.equal((await submitted(h, fixture.assessmentId)).number, 3);
  assert.equal((await decisionRowsOf(h, fixture.assessmentId)).filter((row) => row.act === "void").length, 1, "AN_ASSESSMENT_EDIT_VOIDED_A_DECISION");
  assert.deepEqual(await acceptanceStatesOf(h, fixture.riskIds), ["awaiting-owner", "decided"]);
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Task 4: the acceptance read for analysts and participants
 * ------------------------------------------------------------------------------------------------------------------- */

const ACCEPTANCE_REFUSED_TO_AUTOMATION = "CSRM risk acceptance is refused to automation identities.";

type PolicyConfig = Parameters<typeof csrmAuthorization>[1];
type MountedRouter = { routes: Array<{ method: string; path: string; config?: { policies?: unknown[] } }> };

/*
 * Strapi answers a policy refusal over HTTP with its generic body, so the exact sentence is read by running the mounted
 * route's own policy configuration through the policy, against this database's grants (responses.integration's way).
 */
async function policySentence(h: Harness, method: string, routePath: string, userDocumentId: string): Promise<string | null> {
  return h.withBackendFixture(async (backend) => {
    const routers = (backend as unknown as { apis: Record<string, { routes: Record<string, MountedRouter> }> }).apis["csrm-assessment"]?.routes ?? {};
    const route = Object.values(routers).flatMap((router) => router.routes).find((candidate) => candidate.method === method && candidate.path === routePath);
    assert.ok(route, `ROUTE_MISSING_${method}_${routePath}`);
    const policy = route.config?.policies?.find((entry) => typeof entry === "object" && entry !== null && (entry as { name?: string }).name === "global::csrm-authorization");
    assert.ok(policy, `ROUTE_POLICY_MISSING_${method}_${routePath}`);
    let refusedWith: string | null = null;
    const allowed = await csrmAuthorization(
      { state: { idamboxUser: { documentId: userDocumentId } }, params: {}, query: {}, forbidden: (message: string) => { refusedWith = message; } },
      (policy as { config: PolicyConfig }).config,
      { strapi: backend },
    );
    return allowed ? null : refusedWith ?? "REFUSED_WITHOUT_A_MESSAGE";
  });
}

async function readAcceptance(h: Harness, identity: string, assessmentId: string): Promise<Reply> {
  return send(h, identity, "GET", roundsPath(assessmentId));
}

test("analysts, Jane and the risk owner read every acceptance round newest first with the recall reason and every decision row, a participant without the withdrawn risk's, nobody a fingerprint or snapshot; Maya is 404 and the service identity 403 (D-22, D-47, D-59)", async () => {
  const h = await harnessPromise;
  const fixture = await readyFixture(h);
  // A withdrawn third risk, its owner's decision and the void its withdrawal wrote (round null, cause risk-withdrawn).
  const withdrawnId = await h.createRiskRegisterFixture(fixture.assessmentId, {
    riskNumber: `${fixture.riskNumbers[0]}-W`, riskStatement: "A risk withdrawn between rounds", residualRating: "Moderate",
    riskOwner: h.users.riskOwner, withdrawnAt: "2026-11-09T00:30:00.000Z", withdrawnBy: h.users.analyst, withdrawalReason: "Duplicate of the first risk",
  });

  // Before any submission Maya, Jane and the risk owner may not read it (the gate is unset): 404; analysts read nothing.
  for (const identity of [h.identities.otherRequestor, h.identities.owner, h.identities.riskOwner]) {
    refused(await readAcceptance(h, identity, fixture.assessmentId), 404, null, `BEFORE_${identity}`);
  }
  const empty = await readAcceptance(h, h.identities.analyst, fixture.assessmentId);
  assert.equal(empty.status, 200, empty.text);
  assert.deepEqual(empty.data, { rounds: [], decisions: [] });

  await submitted(h, fixture.assessmentId, { message: "Round one" });
  const [round1] = await acceptanceRoundsOf(h, fixture.assessmentId);
  const decideId = await ownerDecides(h, fixture, 0, String(round1.documentId), h.users.riskOwner);
  const withdrawnDecide = await h.createFixtureDocument(DECISION_UID, {
    risk: withdrawnId, assessment: fixture.assessmentId, round: String(round1.documentId), actor: h.users.riskOwner, part: "risk-owner", act: "decide",
    choice: "Accept", rationale: "Decided before the withdrawal.", residualRating: "Moderate", authority: "risk-owner",
    fingerprint: `sha256:${"0".repeat(64)}`, fingerprintVersion: 1, snapshot: { riskNumber: "W" }, revision: 1, recordedAt: "2026-11-09T00:20:00.000Z",
  });
  await h.createFixtureDocument(DECISION_UID, {
    risk: withdrawnId, assessment: fixture.assessmentId, actor: h.users.analyst, act: "void", voids: [withdrawnDecide], voidCause: "risk-withdrawn",
    recordedAt: "2026-11-09T00:30:00.000Z",
  });
  refused(await readAcceptance(h, h.identities.otherRequestor, fixture.assessmentId), 404, null, "MAYA_DURING_THE_ROUND");
  assert.equal((await recall(h, h.identities.analyst, fixture.assessmentId, 1)).status, 200);
  assert.equal((await send(h, h.identities.analyst, "POST", `/api/v1/risk_assessments/${fixture.assessmentId}/review`, {})).status, 200);
  await submitted(h, fixture.assessmentId, { message: "Round two" });

  const before = await persistence(h, fixture);
  const views: Record<string, Json> = {};
  for (const [label, identity] of [["analyst", h.identities.analyst], ["secondAnalyst", h.identities.secondAnalyst], ["owner", h.identities.owner], ["riskOwner", h.identities.riskOwner]] as const) {
    const reply = await readAcceptance(h, identity, fixture.assessmentId);
    assert.equal(reply.status, 200, `${label}: ${reply.text}`);
    views[label] = reply.data as Json;
    const rounds = views[label].rounds as Json[];
    assert.deepEqual(rounds.map((round) => [round.number, round.outcome, round.outcomeReason, round.message]),
      [[2, null, null, "Round two"], [1, "recalled", LEAVE_REASON, "Round one"]], `${label}_ROUNDS`);
    for (const decision of views[label].decisions as Json[]) {
      assert.equal(Object.keys(decision).includes("fingerprint"), false, `${label}_A_FINGERPRINT`);
      assert.equal(Object.keys(decision).includes("snapshot"), false, `${label}_A_SNAPSHOT`);
    }
  }
  const idsOf = (view: Json) => (view.decisions as Json[]).map((decision) => decision.id);
  // Analysts see every row, the withdrawn risk's decision and its void included; participants only the active risk's.
  assert.deepEqual([...idsOf(views.analyst)].sort(), [decideId, withdrawnDecide, ...(views.analyst.decisions as Json[]).filter((row) => row.voidCause === "risk-withdrawn").map((row) => row.id)].sort());
  assert.ok((views.analyst.decisions as Json[]).some((row) => row.voidCause === "risk-withdrawn"), "THE_ANALYST_MISSES_THE_WITHDRAWAL_VOID");
  assert.deepEqual(idsOf(views.secondAnalyst), idsOf(views.analyst), "ANALYST_VIEWS_DIFFER");
  for (const participant of ["owner", "riskOwner"]) assert.deepEqual(idsOf(views[participant]), [decideId], `${participant}_SEES_A_WITHDRAWN_RISK`);
  const decide = (views.owner.decisions as Json[])[0];
  // Phase 17.2 (17.2-07; D-14): the acceptance read serves each row's comparison, never a fingerprint or a snapshot.
  assert.deepEqual(Object.keys(decide).sort(), ["act", "actor", "approvesId", "authority", "choice", "comment", "comparison", "id", "part", "rationale", "recordedAt", "residualRating",
    "reviewDate", "revision", "riskId", "riskNumber", "roundNumber", "supersedesId", "treatmentOwner", "treatmentPlan", "treatmentResolveDate", "voidCause", "voidRoundNumber", "voidsIds"]);
  assert.deepEqual([decide.riskId, decide.roundNumber, decide.act, decide.part, decide.choice, decide.reviewDate, decide.authority],
    [fixture.riskIds[0], 1, "decide", "risk-owner", "Accept", "2027-05-01", "risk-owner"]);
  assert.equal((decide.actor as Json).documentId, h.users.riskOwner);

  // Maya after the recall and in round 2 is still 404; the service identity is 403 in risk acceptance's sentence.
  refused(await readAcceptance(h, h.identities.otherRequestor, fixture.assessmentId), 404, null, "MAYA_AFTER_THE_RECALL");
  const service = await readAcceptance(h, h.identities.serviceAnalystAgent, fixture.assessmentId);
  refused(service, 403, null, "SERVICE_IDENTITY");
  assert.equal(await policySentence(h, "GET", "/v1/risk_assessments/:assessmentId/acceptance_rounds", h.users.serviceAnalystAgent), ACCEPTANCE_REFUSED_TO_AUTOMATION, "THE_SERVICE_IDENTITY_SENTENCE");
  for (const user of [h.users.analyst, h.users.owner, h.users.riskOwner, h.users.otherRequestor]) {
    assert.equal(await policySentence(h, "GET", "/v1/risk_assessments/:assessmentId/acceptance_rounds", user), null, `THE_POLICY_REFUSED_${user}`);
  }
  assert.deepEqual(await persistence(h, fixture), before, "A_READ_WROTE");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Code review TS-02, TS-04, TS-05: submission and recall under the lock, under a forced failure and under a race
 * ------------------------------------------------------------------------------------------------------------------- */

/* A request of its own, under review and assigned to Bob, to move an assessment to under the lock. */
async function elsewhereRequest(h: Harness): Promise<string> {
  sequence += 1;
  return h.createFixtureDocument(REQUEST_UID, {
    requestNumber: `REQ-ACCEPT-MOVED-${sequence}`, title: `Acceptance request elsewhere ${sequence}`, requestStatus: "under-review",
    requestor: h.users.owner, assignedAnalyst: h.users.analyst,
  });
}

test("submission and recall while the assessment moves to another request under the lock are each 409 ASSESSMENT_CHANGED with nothing written, and the move rolls back with them (TS-02; Phase 17.1 decision 17)", async () => {
  const h = await harnessPromise;
  const fixture = await readyFixture(h);
  const elsewhere = await elsewhereRequest(h);
  let before = await persistence(h, fixture);
  const submission = await withAssessmentMovedUnderTheLock(h, { assessmentId: fixture.assessmentId, toRequestId: elsewhere }, () => submit(h, h.identities.analyst, fixture.assessmentId));
  assert.equal(submission.moved, true, "THE_SUBMISSION_WAS_NOT_MOVED");
  refused(submission.result, 409, "ASSESSMENT_CHANGED", "MOVED_SUBMISSION");
  assert.deepEqual(await persistence(h, fixture), before, "A_MOVED_SUBMISSION_WROTE");
  assert.equal(relationId((await h.getAssessment(fixture.assessmentId))?.assessmentRequest), fixture.requestId, "THE_SUBMISSION'S_MOVE_WAS_NOT_ROLLED_BACK");

  await submitted(h, fixture.assessmentId);
  before = await persistence(h, fixture);
  const recalled = await withAssessmentMovedUnderTheLock(h, { assessmentId: fixture.assessmentId, toRequestId: elsewhere }, () => recall(h, h.identities.analyst, fixture.assessmentId, 1));
  assert.equal(recalled.moved, true, "THE_RECALL_WAS_NOT_MOVED");
  refused(recalled.result, 409, "ASSESSMENT_CHANGED", "MOVED_RECALL");
  assert.deepEqual(await persistence(h, fixture), before, "A_MOVED_RECALL_WROTE");
  assert.equal(relationId((await h.getAssessment(fixture.assessmentId))?.assessmentRequest), fixture.requestId, "THE_RECALL'S_MOVE_WAS_NOT_ROLLED_BACK");
});

test("a forced failure at submission's last write (the last decider's acceptance-requested) and at recall's last write (the last participant's notice) each leave the round, the gate, the states, the rows and the notifications as they were, answer the bare 500, and the retry succeeds (TS-04; record 2 \"Write Discipline\"; Pitfall 16)", async () => {
  const h = await harnessPromise;
  const fixture = await readyFixture(h);
  // The risk owner and Jane decide, and are told in that order: the second notification is the transaction's last write.
  let before = await persistence(h, fixture);
  const failedSubmission = await h.withDocumentWriteFailure(NOTIFICATION_UID, "create", 2, () => submit(h, h.identities.analyst, fixture.assessmentId));
  assert.equal(failedSubmission.status, 500, `FORCED_SUBMISSION_FAILURE: ${failedSubmission.status} ${failedSubmission.text}`);
  assert.doesNotMatch(failedSubmission.text, /infrastructure detail/u, "THE_SUBMISSION_FAILURE_DETAIL_LEAKED");
  assert.deepEqual(await persistence(h, fixture), before, "A_PARTIAL_SUBMISSION_PERSISTED");
  await submitted(h, fixture.assessmentId);
  assert.deepEqual(await acceptanceStatesOf(h, fixture.riskIds), ["awaiting-owner", "awaiting-owner"], "THE_RETRIED_SUBMISSION_SETS_EVERY_STATE");

  before = await persistence(h, fixture);
  const failedRecall = await h.withDocumentWriteFailure(NOTIFICATION_UID, "create", 2, () => recall(h, h.identities.analyst, fixture.assessmentId, 1));
  assert.equal(failedRecall.status, 500, `FORCED_RECALL_FAILURE: ${failedRecall.status} ${failedRecall.text}`);
  assert.doesNotMatch(failedRecall.text, /infrastructure detail/u, "THE_RECALL_FAILURE_DETAIL_LEAKED");
  assert.deepEqual(await persistence(h, fixture), before, "A_PARTIAL_RECALL_PERSISTED");
  const retried = await recall(h, h.identities.analyst, fixture.assessmentId, 1);
  assert.equal(retried.status, 200, `THE_RETRIED_RECALL: ${retried.status} ${retried.text}`);
  assert.deepEqual((await acceptanceRoundsOf(h, fixture.assessmentId)).map((round) => [round.number, round.outcome]), [[1, "recalled"]], "ONE_RECALLED_ROUND");
});

/*
 * TS-05 (record 2: the round number and every round write are taken under the assessment's lock). Both acts are sent
 * at once and the outcome is asserted whichever runs first, so the test is deterministic on correct code. It cannot
 * force the interleaving a missing lock would allow: the request lock's in-process queue and the assessment's
 * serialisation queue each order the acts, and the harness's SQLite has one writer.
 */
test("two submissions sent at once open one round: 201 and 409 ACCEPTANCE_ROUND_OPEN; two recalls of it sent at once recall it once: 200 and 409 ACCEPTANCE_ROUND_NOT_OPEN (TS-05; D-19, D-25; Pitfall 23)", async () => {
  const h = await harnessPromise;
  const fixture = await readyFixture(h);
  const submission = { path: roundsPath(fixture.assessmentId), identity: h.identities.analyst, init: json("POST", {}) };
  const submissions = await Promise.all((await h.simultaneousRequests([submission, submission])).map(async (response) => ({ status: response.status, text: await response.text() })));
  assert.deepEqual(submissions.map((reply) => reply.status).sort(), [201, 409], `SUBMISSION_RACE_STATUSES: ${JSON.stringify(submissions)}`);
  const lostSubmission = submissions.find((reply) => reply.status === 409) as { text: string };
  assert.equal((JSON.parse(lostSubmission.text) as { error: { details: Json } }).error.details.reason, "ACCEPTANCE_ROUND_OPEN", "SUBMISSION_RACE_REASON");
  assert.deepEqual((await acceptanceRoundsOf(h, fixture.assessmentId)).map((round) => [round.number, round.outcome ?? null]), [[1, null]], "ONE_ROUND");
  const asked = (await notificationsOn(h, fixture.requestId)).filter((row) => row.kind === "acceptance-requested").map((row) => row.recipient);
  assert.deepEqual([...asked].sort(), [h.users.owner, h.users.riskOwner].sort(), "EACH_DECIDER_ASKED_ONCE");

  const recallRequest = { path: recallPath(fixture.assessmentId, 1), identity: h.identities.analyst, init: json("POST", { reason: LEAVE_REASON }) };
  const recalls = await Promise.all((await h.simultaneousRequests([recallRequest, recallRequest])).map(async (response) => ({ status: response.status, text: await response.text() })));
  assert.deepEqual(recalls.map((reply) => reply.status).sort(), [200, 409], `RECALL_RACE_STATUSES: ${JSON.stringify(recalls)}`);
  const lostRecall = recalls.find((reply) => reply.status === 409) as { text: string };
  assert.equal((JSON.parse(lostRecall.text) as { error: { details: Json } }).error.details.reason, "ACCEPTANCE_ROUND_NOT_OPEN", "RECALL_RACE_REASON");
  assert.deepEqual((await acceptanceRoundsOf(h, fixture.assessmentId)).map((round) => [round.number, round.outcome]), [[1, "recalled"]], "RECALLED_ONCE");
  const told = (await notificationsOn(h, fixture.requestId)).filter((row) => row.kind === "acceptance-round-recalled").map((row) => row.recipient);
  assert.deepEqual([...told].sort(), [h.users.owner, h.users.riskOwner].sort(), "EACH_PARTICIPANT_TOLD_ONCE");
});
