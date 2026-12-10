import assert from "node:assert/strict";
import test, { after } from "node:test";

import { addUtcMonths, utcToday } from "../src/csrm/insights/utc-date";
import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 17.1 (17.1-09; D-08, D-09, D-26, D-36, D-37, D-40, D-47 as amended, D-48; UX-06 criterion 1): everyone reads
 * exactly what they need to act, on a mounted Strapi. Each decider's participant reads carry what they decide, under
 * which authority, until when, and their own pending acts, through the one projector the acceptance read uses; the
 * analyst detail carries the review, what changed, the round's progress, what each risk waits on, what a resubmission
 * would void and which acts the viewer may take, each from the operation's own predicate. Participants never read the
 * analyst-only facts.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const CONTROL_UID = "api::csrm-control.csrm-control";
const IMPLEMENTATION_UID = "api::csrm-control-implementation.csrm-control-implementation";

type Json = Record<string, unknown>;
type Harness = AuthorizationHttpHarness;
type Rating = "Low" | "Moderate" | "High" | "Critical";
type Reply = { status: number; data: unknown; reason: string | null; text: string };
type Fixture = { requestId: string; assessmentId: string; riskIds: string[]; riskNumbers: string[] };

function json(method: string, body?: unknown): RequestInit {
  return body === undefined ? { method } : { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}

async function send(h: Harness, identity: string, method: string, path: string, body?: unknown): Promise<Reply> {
  const response = await h.request({ path, identity, init: json(method, body) });
  const text = await response.text();
  const parsed = (text ? JSON.parse(text) : null) as { data?: unknown; error?: Json & { details?: Json } } | null;
  const reason = parsed?.error?.details?.reason;
  return { status: response.status, data: parsed?.data ?? null, reason: typeof reason === "string" ? reason : null, text };
}

async function ok(h: Harness, identity: string, method: string, path: string, body: unknown, status: number, label: string): Promise<Json> {
  const reply = await send(h, identity, method, path, body);
  assert.equal(reply.status, status, `${label}: ${reply.status} ${reply.text}`);
  return reply.data as Json;
}

const base = (assessmentId: string) => `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}`;
const today = () => utcToday(new Date());

const RESIDUAL: Readonly<Record<Rating, Json>> = {
  Low: { residualLikelihood: "Rare", highestResidualConsequence: "Minor", residualRating: "Low" },
  Moderate: { residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRating: "Moderate" },
  High: { residualLikelihood: "Likely", highestResidualConsequence: "Major", residualRating: "High" },
  Critical: { residualLikelihood: "Almost certain", highestResidualConsequence: "Severe", residualRating: "Critical" },
};

type RiskSpec = { owner: string; rating?: Rating; extra?: Json };

let sequence = 0;

/*
 * An assessment of its own on Jane's request, assigned to Bob, in review and reviewed by Bob (the stored review facts),
 * with one active risk per spec: the analyst's recommendation an Accept with its advice unless `extra` says otherwise.
 */
async function readyFixture(h: Harness, specs: RiskSpec[]): Promise<Fixture> {
  sequence += 1;
  const number = String(sequence).padStart(3, "0");
  const requestId = await h.createFixtureDocument(REQUEST_UID, {
    requestNumber: `REQ-READS-${number}`, title: `Acceptance reads request ${number}`, requestStatus: "under-review",
    requestor: h.users.owner, assignedAnalyst: h.users.analyst,
  });
  const assessmentId = await h.createFixtureDocument(ASSESSMENT_UID, {
    assessmentNumber: `ASM-2026-RDS${number}`, assessmentStatus: "in-review", assessmentRequest: requestId,
    summary: "The acceptance reads fixture's summary", overallRating: "Moderate", overallRiskRationale: "Within appetite",
    reviewedBy: h.users.analyst, reviewedAt: "2026-11-09T00:00:00.000Z",
  });
  const riskIds: string[] = [];
  const riskNumbers: string[] = [];
  for (const [index, spec] of specs.entries()) {
    const riskNumber = `RSK-RDS-${number}-${index + 1}`;
    riskIds.push(await h.createRiskRegisterFixture(assessmentId, {
      riskNumber, riskStatement: `Acceptance reads risk ${number}-${index + 1}`,
      issueStatement: `Issue ${index + 1}`, riskCause: `Cause ${index + 1}`, potentialImpact: `Impact ${index + 1}`,
      inherentRatingRationale: `Inherent rationale ${index + 1}`, residualRatingRationale: `Residual rationale ${index + 1}`,
      inherentLikelihood: "Likely", highestInherentConsequence: "Major", inherentRating: "High",
      ...RESIDUAL[spec.rating ?? "Moderate"],
      riskOwner: spec.owner, treatmentAction: "Accept", treatmentPlan: "Accept the residual risk within appetite.",
      ...spec.extra,
    }));
    riskNumbers.push(riskNumber);
  }
  return { requestId, assessmentId, riskIds, riskNumbers };
}

/* A Planned control implementation on the risk, so Accept is not available on it (D-27). */
async function plannedControl(h: Harness, riskId: string): Promise<string> {
  sequence += 1;
  const controlNumber = `READS-CTRL-${sequence}`;
  const control = await h.createFixtureDocument(CONTROL_UID, {
    controlNumber, name: "Privileged access review", description: "Reads fixture control", controlType: "Preventive", framework: "Mounted test framework", frameworkVersion: "1",
  });
  await h.createFixtureDocument(IMPLEMENTATION_UID, {
    control, risk: riskId, controlStatus: "Planned", controlOwner: h.users.riskOwner, effectivenessRating: "Not Assessed", implementationDueDate: "2026-12-01",
  });
  return `${controlNumber} · Privileged access review`;
}

async function participantDetail(h: Harness, identity: string, assessmentId: string): Promise<Json> {
  return ok(h, identity, "GET", base(assessmentId), undefined, 200, "PARTICIPANT_DETAIL");
}

async function participantRisks(h: Harness, identity: string, assessmentId: string): Promise<Json[]> {
  return ok(h, identity, "GET", `${base(assessmentId)}/risks`, undefined, 200, "PARTICIPANT_RISKS") as unknown as Json[];
}

function riskOf(items: Json[], riskId: string): Json {
  const item = items.find((entry) => entry.documentId === riskId);
  assert.ok(item, `RISK_NOT_LISTED_${riskId}`);
  return item;
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Task 1: a decider's projection, end to end
 * ------------------------------------------------------------------------------------------------------------------- */

test("with round 1 open, the risk owner reads stage awaiting-acceptance, round 1 with its message and two pending acts; on their Moderate risk the recommendation, its authority and a decide act with the review date it would record; on their Low risk with a planned control no Accept; on Jane's risk no act (D-26, D-27, D-36, D-47)", async () => {
  const h = await harnessPromise;
  const fixture = await readyFixture(h, [
    { owner: h.users.riskOwner },
    { owner: h.users.riskOwner, rating: "Low", extra: { treatmentAction: "Treat", treatmentPlan: "Complete the privileged access review.", treatmentOwner: h.users.riskOwner, treatmentResolveDate: "2027-03-31" } },
    { owner: h.users.owner },
  ]);
  const [moderate, low, janes] = fixture.riskIds;
  const label = await plannedControl(h, low);
  await ok(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/acceptance_rounds`, { message: "Please decide by Friday." }, 201, "SUBMIT");

  const detail = await participantDetail(h, h.identities.riskOwner, fixture.assessmentId);
  assert.equal(detail.stage, "awaiting-acceptance", "THE_STAGE");
  const round = detail.acceptanceRound as Json;
  assert.deepEqual({ number: round.number, message: round.message, closedAt: round.closedAt, outcome: round.outcome, outcomeReason: round.outcomeReason, openedByName: round.openedByName },
    { number: 1, message: "Please decide by Friday.", closedAt: null, outcome: null, outcomeReason: null, openedByName: "Bob Doe" }, "THE_ROUND");
  assert.ok(typeof round.openedAt === "string" && Number.isFinite(Date.parse(round.openedAt)), "THE_ROUND_OPENED_AT");
  assert.equal(detail.viewerPendingActCount, 2, "TWO_PENDING_ACTS");

  const items = await participantRisks(h, h.identities.riskOwner, fixture.assessmentId);
  const first = riskOf(items, moderate);
  assert.deepEqual(first.recommendation, { treatmentAction: "Accept", advice: "Accept the residual risk within appetite.", suggestedTreatmentOwner: null, suggestedResolveDate: null }, "THE_RECOMMENDATION");
  assert.deepEqual(first.authority, { kind: "risk-owner", reviewIntervalMonths: 12, exception: false, executiveApproverRequired: false, treatmentExpected: false }, "THE_AUTHORITY");
  assert.equal(first.acceptanceState, "awaiting-owner", "THE_STATE");
  assert.equal(first.executiveApprover, null, "NO_EXECUTIVE_APPROVER");
  assert.deepEqual(first.decisions, [], "NO_DECISION_YET");
  assert.deepEqual(first.viewerActs, [{
    act: "decide", part: "risk-owner", allowed: true, pending: true, because: null, previewReviewDate: addUtcMonths(today(), 12),
    acceptAvailable: true, plannedControlLabel: null, revisesDecisionId: null, approvesDecisionId: null,
    // Phase 17.2 (17.2-07; D-14): a first act stands from no earlier round.
    standsFromRound: null,
  }], "THE_DECIDE_ACT");

  const second = riskOf(items, low);
  assert.equal(second.authority && (second.authority as Json).reviewIntervalMonths, 12, "LOW_INTERVAL");
  assert.deepEqual(second.recommendation, {
    treatmentAction: "Treat", advice: "Complete the privileged access review.",
    suggestedTreatmentOwner: { documentId: h.users.riskOwner, displayName: "Risk Owner" }, suggestedResolveDate: "2027-03-31",
  }, "THE_TREAT_RECOMMENDATION");
  const [lowAct] = second.viewerActs as Json[];
  assert.deepEqual([lowAct.act, lowAct.allowed, lowAct.acceptAvailable, lowAct.plannedControlLabel], ["decide", true, false, label], "NO_ACCEPT_WITH_A_PLANNED_CONTROL");

  const third = riskOf(items, janes);
  assert.deepEqual(third.viewerActs, [], "NO_ACT_ON_JANE'S_RISK");
  assert.equal(third.acceptanceState, "awaiting-owner", "JANE'S_RISK_STATE");

  // Jane reads her own risk's act and one pending act; the owner's acts are not hers.
  const jane = await participantDetail(h, h.identities.owner, fixture.assessmentId);
  assert.equal(jane.viewerPendingActCount, 1, "JANE_ONE_PENDING_ACT");
  const janeItems = await participantRisks(h, h.identities.owner, fixture.assessmentId);
  assert.deepEqual(riskOf(janeItems, moderate).viewerActs, [], "JANE_NO_ACT_ON_THE_OWNER'S_RISK");
  assert.equal((riskOf(janeItems, janes).viewerActs as Json[])[0]?.allowed, true, "JANE_DECIDES_HER_RISK");

  // Once decided, the act reads as a revision of the standing decision, no longer pending, and the row is in the trail.
  const decided = await ok(h, h.identities.riskOwner, "POST", `${base(fixture.assessmentId)}/risk_decisions`, {
    items: [{ riskId: moderate, roundNumber: 1, act: "decide", choice: "Accept", rationale: "Within appetite: retain it." }],
  }, 200, "DECIDE");
  const decisionId = ((decided.applied as Json[])[0] as Json).decisionId;
  const revised = riskOf(await participantRisks(h, h.identities.riskOwner, fixture.assessmentId), moderate);
  assert.equal(revised.acceptanceState, "decided", "DECIDED");
  assert.deepEqual((revised.decisions as Json[]).map((row) => [row.id, row.act, row.choice, row.reviewDate]), [[decisionId, "decide", "Accept", addUtcMonths(today(), 12)]], "THE_TRAIL");
  const [revise] = revised.viewerActs as Json[];
  assert.deepEqual([revise.allowed, revise.pending, revise.revisesDecisionId], [true, false, decisionId], "THE_REVISION_ACT");
  assert.equal((await participantDetail(h, h.identities.riskOwner, fixture.assessmentId)).viewerPendingActCount, 1, "ONE_PENDING_ACT_LEFT");
  const text = JSON.stringify(revised);
  for (const marker of ["fingerprint", "snapshot"]) assert.equal(text.includes(marker), false, `THE_RISK_DISCLOSED_${marker}`);
});

test("with no acceptance round open, a participant reads no round, no pending act and no act on their risk (D-47)", async () => {
  const h = await harnessPromise;
  const fixture = await readyFixture(h, [{ owner: h.users.riskOwner }]);
  await h.withBackendFixture(async (backend) => (backend as unknown as { documents: (uid: string) => { update: (input: Json) => Promise<unknown> } })
    .documents(ASSESSMENT_UID).update({ documentId: fixture.assessmentId, data: { sharedWithParticipantsAt: "2026-11-09T00:01:00.000Z", sharedWithParticipantsBy: h.users.analyst } }));
  const detail = await participantDetail(h, h.identities.riskOwner, fixture.assessmentId);
  assert.deepEqual([detail.acceptanceRound, detail.viewerPendingActCount], [null, 0], "NO_ROUND_NO_ACT");
  const [item] = await participantRisks(h, h.identities.riskOwner, fixture.assessmentId);
  assert.deepEqual([item.viewerActs, item.acceptanceState, item.decisions], [[], null, []], "NO_ACT_BETWEEN_ROUNDS");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Task 2: the analyst detail, and what participants never read
 * ------------------------------------------------------------------------------------------------------------------- */

async function analystDetail(h: Harness, identity: string, assessmentId: string): Promise<Json> {
  const detail = await ok(h, identity, "GET", base(assessmentId), undefined, 200, "ANALYST_DETAIL");
  assert.equal(detail.actor, "analyst", "ANALYST_ACTOR");
  return detail;
}

/* Each action as [allowed, reason], keyed by its name. */
function actionsOf(detail: Json): Record<string, [boolean, string | null]> {
  const actions = detail.actions as Json[];
  assert.deepEqual(actions.map((entry) => entry.action), ["mark-reviewed", "ask-peer", "approve-as-peer", "submit", "recall", "release-and-close"], "THE_ACTIONS_IN_ORDER");
  return Object.fromEntries(actions.map((entry) => [entry.action as string, [entry.allowed as boolean, entry.reason as string | null]]));
}

function analystRiskOf(detail: Json, riskId: string): Json {
  return riskOf(detail.risks as Json[], riskId);
}

/* Every key at any depth of a read, so an analyst-only fact cannot hide in a nested object. */
function keysOf(value: unknown, into: Set<string> = new Set()): Set<string> {
  if (Array.isArray(value)) for (const entry of value) keysOf(entry, into);
  else if (typeof value === "object" && value !== null) {
    for (const [key, entry] of Object.entries(value)) {
      into.add(key);
      keysOf(entry, into);
    }
  }
  return into;
}

/** What participants never read (D-26, D-47 as amended): the review facts, what changed, the peer facts, the outlook. */
const ANALYST_ONLY_KEYS = [
  "reviewLog", "reviewedAt", "reviewWithdrawnAt", "reviewWithdrawnBy", "withdrawal", "changed", "changedRiskNumbers", "peerApproval",
  "peerApprover", "peerApprovedBy", "peerApprovedAt", "peerApprovalRequestedAt", "decisionOutlook", "fingerprint", "fingerprintVersion",
  "snapshot", "submissionReadiness", "actions", "waitingOn", "lastDecisionId",
] as const;

async function assertParticipantReadsNoAnalystFact(h: Harness, identity: string, assessmentId: string, label: string): Promise<Json> {
  const detail = await participantDetail(h, identity, assessmentId);
  const risks = await participantRisks(h, identity, assessmentId);
  const keys = keysOf([detail, risks]);
  for (const key of ANALYST_ONLY_KEYS) assert.equal(keys.has(key), false, `${label}_READS_${key}`);
  assert.deepEqual(Object.keys(detail.review as Json).sort(), ["peerApproved", "reviewed"], `${label}_REVIEW_DISCLOSURE_ONLY`);
  if (detail.stage !== "released") assert.equal(detail.reviewedBy, null, `${label}_READS_WHO_REVIEWED`);
  return detail;
}

test("after Mark reviewed and an edit to one risk, the assignee reads the withdrawn review with its editor and edit, that risk changed, Mark reviewed allowed and Submit refused SUBMISSION_NOT_READY; another analyst is refused NOT_ASSIGNED_ANALYST (D-08, D-09, D-48)", async () => {
  const h = await harnessPromise;
  const fixture = await readyFixture(h, [{ owner: h.users.riskOwner }, { owner: h.users.owner }]);
  const [edited] = fixture.riskIds;
  await ok(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/review`, {}, 200, "MARK_REVIEWED");
  let detail = await analystDetail(h, h.identities.analyst, fixture.assessmentId);
  assert.equal((detail.review as Json).state, "current", "REVIEWED");
  let actions = actionsOf(detail);
  assert.deepEqual([actions.submit, actions["mark-reviewed"], actions.recall], [[true, null], [true, null], [false, "ACCEPTANCE_ROUND_NOT_OPEN"]], "READY_TO_SUBMIT");
  assert.deepEqual(actions["ask-peer"], [false, "REVIEW_NOT_READY"], "NO_PEER_NEEDED");
  assert.deepEqual(actions["approve-as-peer"], [false, "NOT_PEER_APPROVER"], "THE_ASSIGNEE_IS_NOT_THE_PEER");
  assert.deepEqual(actions["release-and-close"], [false, "RELEASE_NOT_READY"], "NO_ROUND_TO_CLOSE");
  assert.equal((detail.submissionReadiness as Json).ready, true, "SUBMISSION_READY");

  await ok(h, h.identities.analyst, "PATCH", `/api/v1/risks/${edited}`, { riskStatement: "An edited risk statement" }, 200, "EDIT_A_RISK");
  detail = await analystDetail(h, h.identities.analyst, fixture.assessmentId);
  const review = detail.review as Json;
  assert.equal(review.state, "withdrawn", "WITHDRAWN");
  const withdrawal = review.withdrawal as Json;
  assert.deepEqual([withdrawal.by, withdrawal.edit], [
    { documentId: h.users.analyst, displayName: "Bob Doe" },
    { target: "risk", riskId: edited, riskNumber: fixture.riskNumbers[0], kind: "fields" },
  ], "THE_WITHDRAWAL_LINE");
  assert.deepEqual((review.changed as Json).changedRiskNumbers, [fixture.riskNumbers[0]], "THAT_RISK_CHANGED");
  actions = actionsOf(detail);
  assert.deepEqual([actions["mark-reviewed"], actions.submit], [[true, null], [false, "SUBMISSION_NOT_READY"]], "REVIEW_AGAIN_BEFORE_SUBMITTING");
  const outstanding = ((detail.submissionReadiness as Json).requirements as Json[]).filter((requirement) => requirement.state === "outstanding").map((requirement) => requirement.key);
  assert.deepEqual(outstanding, ["reviewCurrent"], "ONLY_THE_REVIEW_OUTSTANDING");
  assert.deepEqual(analystRiskOf(detail, edited).viewerActs, [], "NO_ACT_FOR_AN_ANALYST_NOT_NAMED");

  const second = actionsOf(await analystDetail(h, h.identities.secondAnalyst, fixture.assessmentId));
  for (const action of ["mark-reviewed", "ask-peer", "submit", "recall", "release-and-close"]) {
    assert.deepEqual(second[action], [false, "NOT_ASSIGNED_ANALYST"], `ANOTHER_ANALYST_${action}`);
  }
});

test("with a Critical risk the peer approval is required for that risk; once the colleague approves the current review, Submit is allowed, and participants read only that it was reviewed and approved (D-11 to D-14, D-47)", async () => {
  const h = await harnessPromise;
  const fixture = await readyFixture(h, [{ owner: h.users.riskOwner, rating: "Critical", extra: { executiveApprover: h.users.executiveApprover } }]);
  const reviewed = await ok(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/review`, {}, 200, "MARK_REVIEWED");
  let detail = await analystDetail(h, h.identities.analyst, fixture.assessmentId);
  let peer = (detail.review as Json).peerApproval as Json;
  assert.deepEqual([peer.state, peer.required, (peer.reason as Json).riskNumbers], ["not-asked", true, [fixture.riskNumbers[0]]], "PEER_APPROVAL_REQUIRED_FOR_THAT_RISK");
  let actions = actionsOf(detail);
  assert.deepEqual([actions.submit, actions["ask-peer"]], [[false, "PEER_APPROVAL_REQUIRED"], [true, null]], "ASK_BEFORE_SUBMITTING");
  assert.deepEqual(analystRiskOf(detail, fixture.riskIds[0]).executiveApprover, { documentId: h.users.executiveApprover, displayName: "Executive Approver" }, "THE_APPROVER_NAMED");
  assert.deepEqual(analystRiskOf(detail, fixture.riskIds[0]).authority, { kind: "executive-exception", reviewIntervalMonths: 3, exception: true, executiveApproverRequired: true, treatmentExpected: true }, "THE_CRITICAL_AUTHORITY");

  await ok(h, h.identities.analyst, "PUT", `${base(fixture.assessmentId)}/peer_approver`, { approverId: h.users.secondAnalyst, expectedApproverId: null }, 200, "ASK");
  const colleague = actionsOf(await analystDetail(h, h.identities.secondAnalyst, fixture.assessmentId));
  assert.deepEqual([colleague["approve-as-peer"], colleague["mark-reviewed"]], [[true, null], [false, "NOT_ASSIGNED_ANALYST"]], "THE_COLLEAGUE_MAY_APPROVE");
  assert.deepEqual(actionsOf(await analystDetail(h, h.identities.analyst, fixture.assessmentId))["approve-as-peer"], [false, "NOT_PEER_APPROVER"], "THE_ASSIGNEE_MAY_NOT");
  await ok(h, h.identities.secondAnalyst, "POST", `${base(fixture.assessmentId)}/peer_approval`, { reviewedAt: reviewed.reviewedAt }, 200, "APPROVE");

  detail = await analystDetail(h, h.identities.analyst, fixture.assessmentId);
  peer = (detail.review as Json).peerApproval as Json;
  assert.equal(peer.state, "approved", "PEER_APPROVED");
  actions = actionsOf(detail);
  assert.deepEqual(actions.submit, [true, null], "SUBMIT_ALLOWED");
  await ok(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/acceptance_rounds`, {}, 201, "SUBMIT");
  for (const [label, identity] of [["OWNER", h.identities.riskOwner], ["APPROVER", h.identities.executiveApprover], ["JANE", h.identities.owner]] as const) {
    const read = await assertParticipantReadsNoAnalystFact(h, identity, fixture.assessmentId, label);
    assert.deepEqual(read.review, { reviewed: true, peerApproved: true }, `${label}_REVIEWED_AND_APPROVED`);
  }
  // The approver's act waits on the owner's proposal; the owner proposes with the review date left to the approver.
  const [approverAct] = riskOf(await participantRisks(h, h.identities.executiveApprover, fixture.assessmentId), fixture.riskIds[0]).viewerActs as Json[];
  assert.deepEqual([approverAct.act, approverAct.part, approverAct.allowed, approverAct.because], ["decide", "executive-approver", false, "owner-proposal-missing"], "THE_APPROVER_WAITS");
  const [ownerAct] = riskOf(await participantRisks(h, h.identities.riskOwner, fixture.assessmentId), fixture.riskIds[0]).viewerActs as Json[];
  assert.deepEqual([ownerAct.act, ownerAct.allowed, ownerAct.previewReviewDate], ["propose", true, null], "THE_OWNER_PROPOSES");
});

/*
 * Code review BA-02 (17.1-PLAN-CHECK ruling 43's condition): the participant disclosure does not re-read review currency,
 * so it must never show "peer approved" between rounds once an edit has made the review stale. Every accepted edit
 * withdraws a recorded review in the edit's own transaction (transitionForAcceptedEdit, withMutableAssessmentMutation),
 * and the disclosure reads a withdrawn review as not reviewed and so not approved; a fresh review reads reviewed, but
 * the approval stays with the review it approved. Pinned for an assessment-level edit and for a risk edit.
 */
test("code review BA-02: after a recall, an edit that makes the review stale leaves participants reading neither reviewed nor peer approved, and a fresh review reads reviewed without the earlier approval; before the edit the recalled round's approved review still reads as given (ruling 43)", async () => {
  const h = await harnessPromise;
  for (const edit of ["assessment", "risk"] as const) {
    const fixture = await readyFixture(h, [{ owner: h.users.riskOwner, rating: "Critical", extra: { executiveApprover: h.users.executiveApprover } }]);
    const path = base(fixture.assessmentId);
    const reviewed = await ok(h, h.identities.analyst, "POST", `${path}/review`, {}, 200, `${edit}_MARK_REVIEWED`);
    await ok(h, h.identities.analyst, "PUT", `${path}/peer_approver`, { approverId: h.users.secondAnalyst, expectedApproverId: null }, 200, `${edit}_ASK`);
    await ok(h, h.identities.secondAnalyst, "POST", `${path}/peer_approval`, { reviewedAt: reviewed.reviewedAt }, 200, `${edit}_APPROVE`);
    await ok(h, h.identities.analyst, "POST", `${path}/acceptance_rounds`, {}, 201, `${edit}_SUBMIT`);
    const disclosures = async (label: string): Promise<Json[]> => {
      const reads: Json[] = [];
      for (const [who, identity] of [["OWNER", h.identities.riskOwner], ["APPROVER", h.identities.executiveApprover], ["JANE", h.identities.owner]] as const) {
        reads.push((await assertParticipantReadsNoAnalystFact(h, identity, fixture.assessmentId, `${edit}_${label}_${who}`)).review as Json);
      }
      return reads;
    };
    const everyone = (review: Json) => [review, review, review];
    assert.deepEqual(await disclosures("IN_ROUND_1"), everyone({ reviewed: true, peerApproved: true }), `${edit}_APPROVED_IN_ROUND_1`);

    await ok(h, h.identities.analyst, "POST", `${path}/acceptance_rounds/1/recall`, { reason: "The risk needs another look." }, 200, `${edit}_RECALL`);
    // The recall alone changes no content: the review the colleague approved is still the one the participants were given.
    assert.deepEqual(await disclosures("RECALLED"), everyone({ reviewed: true, peerApproved: true }), `${edit}_RECALLED_BEFORE_ANY_EDIT`);

    if (edit === "assessment") await ok(h, h.identities.analyst, "PATCH", path, { summary: "Edited between rounds" }, 200, "ASSESSMENT_EDIT");
    else await ok(h, h.identities.analyst, "PATCH", `/api/v1/risks/${fixture.riskIds[0]}`, { riskStatement: "Edited between rounds" }, 200, "RISK_EDIT");
    let detail = await analystDetail(h, h.identities.analyst, fixture.assessmentId);
    assert.deepEqual([(detail.review as Json).state, ((detail.review as Json).peerApproval as Json).state], ["withdrawn", "not-asked"], `${edit}_THE_ANALYST_READS_IT_STALE`);
    assert.deepEqual(await disclosures("EDITED"), everyone({ reviewed: false, peerApproved: false }), `${edit}_STALE_REVIEW_IS_NOT_DISCLOSED`);

    await ok(h, h.identities.analyst, "POST", `${path}/review`, {}, 200, `${edit}_REVIEW_AGAIN`);
    detail = await analystDetail(h, h.identities.analyst, fixture.assessmentId);
    assert.deepEqual([(detail.review as Json).state, ((detail.review as Json).peerApproval as Json).state], ["current", "not-asked"], `${edit}_A_FRESH_REVIEW_NEEDS_A_FRESH_ASK`);
    assert.deepEqual(await disclosures("REVIEWED_AGAIN"), everyone({ reviewed: true, peerApproved: false }), `${edit}_THE_OLD_APPROVAL_IS_NOT_THE_NEW_REVIEW'S`);
  }
});

test("during round 1 the analyst reads the round, its progress, who it waits on and the newest row, with Recall allowed and Release and close refused until every risk is decided; after a recall and an edit, a changed decision will be decided again and an unchanged one stands, and participants read the recall's reason and no analyst-only fact (D-40, D-41, D-47, D-48)", async () => {
  const h = await harnessPromise;
  const fixture = await readyFixture(h, [{ owner: h.users.riskOwner }, { owner: h.users.riskOwner }, { owner: h.users.owner }]);
  const [first, second, janes] = fixture.riskIds;
  await ok(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/acceptance_rounds`, { message: "Please decide." }, 201, "SUBMIT");
  const accept = (riskId: string) => ({ riskId, roundNumber: 1, act: "decide", choice: "Accept", rationale: "Within appetite: retain it." });
  const firstDecision = await ok(h, h.identities.riskOwner, "POST", `${base(fixture.assessmentId)}/risk_decisions`, { items: [accept(first)] }, 200, "DECIDE_FIRST");

  let detail = await analystDetail(h, h.identities.analyst, fixture.assessmentId);
  let round = detail.acceptanceRound as Json;
  assert.equal((round.current as Json).number, 1, "ROUND_ONE_OPEN");
  assert.equal((round.latest as Json).number, 1, "ROUND_ONE_LATEST");
  assert.deepEqual(round.progress, { decided: 1, total: 3 }, "ONE_OF_THREE");
  assert.deepEqual(round.waitingOn, [
    { person: { documentId: h.users.owner, displayName: "Jane Doe" }, toDecide: 1, toApprove: 0 },
    { person: { documentId: h.users.riskOwner, displayName: "Risk Owner" }, toDecide: 1, toApprove: 0 },
  ], "WAITING_ON");
  assert.equal(round.lastDecisionId, ((firstDecision.applied as Json[])[0] as Json).decisionId, "THE_NEWEST_ROW");
  let actions = actionsOf(detail);
  assert.deepEqual([actions.recall, actions["release-and-close"], actions["mark-reviewed"], actions.submit],
    [[true, null], [false, "RELEASE_NOT_READY"], [false, "ACCEPTANCE_ROUND_OPEN"], [false, "ACCEPTANCE_ROUND_OPEN"]], "DURING_THE_ROUND");
  const decidedRisk = analystRiskOf(detail, first);
  assert.deepEqual([decidedRisk.acceptanceState, (decidedRisk.decisions as Json[]).length, decidedRisk.decisionOutlook, decidedRisk.viewerActs], ["decided", 1, null, []], "THE_DECIDED_RISK");

  await ok(h, h.identities.riskOwner, "POST", `${base(fixture.assessmentId)}/risk_decisions`, { items: [accept(second)] }, 200, "DECIDE_SECOND");
  const last = await ok(h, h.identities.owner, "POST", `${base(fixture.assessmentId)}/risk_decisions`, { items: [accept(janes)] }, 200, "DECIDE_JANE'S");
  detail = await analystDetail(h, h.identities.analyst, fixture.assessmentId);
  round = detail.acceptanceRound as Json;
  assert.deepEqual([round.progress, round.waitingOn, round.lastDecisionId], [{ decided: 3, total: 3 }, [], ((last.applied as Json[])[0] as Json).decisionId], "EVERY_RISK_DECIDED");
  assert.deepEqual(actionsOf(detail)["release-and-close"], [true, null], "READY_TO_RELEASE_AND_CLOSE");

  await ok(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/acceptance_rounds/1/recall`, { reason: "The executive approver is on leave until March" }, 200, "RECALL");
  await ok(h, h.identities.analyst, "PATCH", `/api/v1/risks/${first}`, { riskStatement: "Changed after the recall" }, 200, "EDIT_A_DECIDED_RISK");
  detail = await analystDetail(h, h.identities.analyst, fixture.assessmentId);
  round = detail.acceptanceRound as Json;
  assert.deepEqual([round.current, (round.latest as Json).outcome, round.waitingOn], [null, "recalled", []], "BETWEEN_ROUNDS");
  assert.deepEqual(analystRiskOf(detail, first).decisionOutlook, { stands: false, decidedBy: { documentId: h.users.riskOwner, displayName: "Risk Owner" }, roundNumber: 1 }, "WILL_BE_DECIDED_AGAIN");
  assert.deepEqual(analystRiskOf(detail, second).decisionOutlook, { stands: true, decidedBy: { documentId: h.users.riskOwner, displayName: "Risk Owner" }, roundNumber: 1 }, "STANDS");
  assert.equal(analystRiskOf(detail, janes).decisionOutlook && (analystRiskOf(detail, janes).decisionOutlook as Json).stands, true, "JANE'S_STANDS");
  actions = actionsOf(detail);
  assert.deepEqual([actions.recall, actions["release-and-close"], actions.submit], [[false, "ACCEPTANCE_ROUND_NOT_OPEN"], [false, "RELEASE_NOT_READY"], [false, "SUBMISSION_NOT_READY"]], "AFTER_THE_RECALL");

  for (const [label, identity] of [["JANE", h.identities.owner], ["OWNER", h.identities.riskOwner]] as const) {
    const read = await assertParticipantReadsNoAnalystFact(h, identity, fixture.assessmentId, label);
    const recalled = read.acceptanceRound as Json;
    assert.deepEqual([recalled.number, recalled.outcome, recalled.outcomeReason], [1, "recalled", "The executive approver is on leave until March"], `${label}_READS_THE_RECALL_REASON`);
    assert.equal(read.viewerPendingActCount, 0, `${label}_NOTHING_PENDING_BETWEEN_ROUNDS`);
  }
});

test("the decision fingerprint's v1 allowlist equals the participant risk projection's decision-relevant fields, the issue statement, cause, impact and both rating rationales among them (D-37, D-47)", async () => {
  const h = await harnessPromise;
  // Phase 18 (18-06; ruling 7): the projection gained both override reasons, so it equals decision scope v2.
  const { DECISION_SCOPE_V2 } = await import("../src/csrm/decision-fingerprint");
  const fixture = await readyFixture(h, [{ owner: h.users.riskOwner }]);
  await ok(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/acceptance_rounds`, {}, 201, "SUBMIT");
  const [item] = await participantRisks(h, h.identities.riskOwner, fixture.assessmentId);
  const decisionBlock = ["beingPrepared", "recommendation", "executiveApprover", "acceptanceState", "authority", "decisions", "viewerActs"];
  const content = Object.keys(item).filter((key) => !decisionBlock.includes(key));
  for (const field of ["issueStatement", "riskCause", "potentialImpact", "inherentRatingRationale", "residualRatingRationale"]) {
    assert.ok(content.includes(field), `THE_PROJECTION_LACKS_${field}`);
  }
  // The decision block names the executive approver, and the recommendation is the treatment fields the analyst wrote.
  const derived = [...new Set([...content, "executiveApprover", "treatmentAction", "treatmentPlan", "treatmentOwner", "treatmentResolveDate"])].sort();
  assert.deepEqual([...DECISION_SCOPE_V2.risk].sort(), derived, "THE_ALLOWLISTS_DIFFER");
});
