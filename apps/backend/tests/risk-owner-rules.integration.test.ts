import assert from "node:assert/strict";
import test, { after } from "node:test";
import { releaseThroughAcceptance, startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 17 G-11 on a mounted Strapi (D-18, D-20, D-45; ASSESS-21 criterion 4): nobody who owns a risk assesses it. A
 * Security Analyst named owner of a non-withdrawn Risk of an assessment keeps reading it as an analyst, and is refused
 * every analyst act on it with 409 ACTOR_IS_RISK_OWNER, through the one editable guard, with persistence unchanged.
 * Another analyst who owns nothing on it still edits.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const RISK_UID = "api::csrm-risk.csrm-risk";

type Drafted = { requestId: string; assessmentId: string; riskIds: string[]; runId: string };

let sequence = 0;

/*
 * Jane's request, drafted by Bob through 12-06's deterministic job and assigned to Bob (Phase 13's assignment facts,
 * written directly), with every drafted Risk's owner cleared.
 */
async function draftedAssignedAssessment(h: AuthorizationHttpHarness, label: string): Promise<Drafted> {
  sequence += 1;
  const fixture = await h.seedUatALikeRequest(`OWNER-RULES-${label}-${sequence}`);
  const { assessmentId } = await h.runAssessmentDraftJobFixture(fixture.questionnaireId, h.users.analyst);
  await h.updateFixtureDocument(REQUEST_UID, fixture.requestId, { assignedAnalyst: h.users.analyst, assignedBy: h.users.analyst, assignedAt: new Date().toISOString() });
  const assessment = await h.getAssessment(assessmentId);
  const riskIds = ((assessment?.risks as Array<Record<string, unknown>> | undefined) ?? []).map((risk) => String(risk.documentId));
  assert.ok(riskIds.length >= 3, "OWNER_RULES_DRAFT_NEEDS_THREE_RISKS");
  for (const riskId of riskIds) await h.updateFixtureDocument(RISK_UID, riskId, { riskOwner: null });
  const runId = (assessment?.aiProvenance as { runId?: string } | null)?.runId;
  assert.ok(runId, "OWNER_RULES_DRAFT_NAMES_ITS_RUN");
  return { requestId: fixture.requestId, assessmentId, riskIds, runId };
}

function json(method: string, payload?: unknown): RequestInit {
  return payload === undefined
    ? { method }
    : { method, headers: { "content-type": "application/json" }, body: JSON.stringify(payload) };
}

function call(h: AuthorizationHttpHarness, identity: string, method: string, path: string, payload?: unknown): Promise<Response> {
  return h.request({ path, identity, init: json(method, payload) });
}

async function expectStatus(response: Response, status: number, label: string): Promise<Record<string, unknown>> {
  const text = await response.text();
  assert.equal(response.status, status, `${label}: ${text}`);
  return text ? JSON.parse(text) as Record<string, unknown> : {};
}

async function expectRefused(response: Response, status: number, reason: string, label: string): Promise<void> {
  const body = await expectStatus(response, status, label) as { error?: { details?: { reason?: string } } };
  assert.equal(body.error?.details?.reason, reason, label);
}

async function nominate(h: AuthorizationHttpHarness, identity: string, assessmentId: string, owners: Array<{ riskId: string; ownerId: string | null }>): Promise<Response> {
  return call(h, identity, "PUT", `/api/v1/risk_assessments/${assessmentId}/risk_owners`, { owners });
}

/* Everything an analyst act could change: the assessment with its Risks and implementations, each Risk, its history, the runs. */
async function persistence(h: AuthorizationHttpHarness, drafted: Drafted, implementationIds: readonly string[]): Promise<unknown[]> {
  return h.snapshot([
    () => h.getAssessment(drafted.assessmentId),
    () => h.getRequest(drafted.requestId),
    () => h.countRisksForAssessment(drafted.assessmentId),
    ...drafted.riskIds.map((riskId) => () => h.getRisk(riskId)),
    ...drafted.riskIds.map((riskId) => async () => (await h.riskHistoryRowsFixture(riskId)).length),
    ...drafted.riskIds.map((riskId) => () => h.countControlImplementationsForRisk(riskId)),
    ...implementationIds.map((implementationId) => () => h.getControlImplementation(implementationId)),
    () => h.getAiRun(drafted.runId),
    async () => (await h.listAiRunsForAssessment(drafted.assessmentId)).length,
  ]);
}

test("a Security Analyst named owner of a risk is refused every analyst act on that assessment with ACTOR_IS_RISK_OWNER and changes nothing, keeps the analyst reads, and Bob still edits (D-18, D-45)", async () => {
  const h = await harnessPromise;
  const drafted = await draftedAssignedAssessment(h, "ACTS");
  const { assessmentId, riskIds } = drafted;
  const [editedRisk, ownedRisk, withdrawnRisk] = riskIds;
  const controlId = (await h.seedAssessmentWorkflowFixtures()).aggregate.control;

  // Bob, the assigned analyst, prepares a control implementation and a withdrawn Risk, then names the second analyst owner.
  const created = await expectStatus(await call(h, h.identities.analyst, "POST", `/api/v1/risks/${editedRisk}/control_implementations`,
    { control: controlId, controlStatus: "Planned" }), 201, "BOB_CREATES_AN_IMPLEMENTATION");
  const implementationId = String((created.data as { documentId: string }).documentId);
  await expectStatus(await call(h, h.identities.analyst, "POST", `/api/v1/risk_assessments/${assessmentId}/risk_withdrawals`,
    { riskIds: [withdrawnRisk], reason: "Proposed under the wrong Risk Type" }), 200, "BOB_WITHDRAWS_A_RISK");
  await expectStatus(await nominate(h, h.identities.analyst, assessmentId, [{ riskId: ownedRisk, ownerId: h.users.secondAnalyst }]), 200, "BOB_NAMES_THE_SECOND_ANALYST");
  // Phase 17.1 (D-10): Bob's explicit review after his last edit, so the v1 release below is refused by the owner rule alone.
  await h.setReviewFactsFixture(assessmentId, { reviewedByDocumentId: h.users.analyst, reviewedAt: new Date().toISOString() });

  const second = h.identities.secondAnalyst;
  const acts: Array<[string, () => Promise<Response>]> = [
    ["ASSESSMENT_FIELDS_UPDATE", () => call(h, second, "PATCH", `/api/v1/risk_assessments/${assessmentId}`, { summary: "The owner rewrites the summary." })],
    ["RISK_CREATE", () => call(h, second, "POST", `/api/v1/risk_assessments/${assessmentId}/risks`, { riskStatement: "A risk the owner adds." })],
    ["RISK_UPDATE", () => call(h, second, "PATCH", `/api/v1/risks/${editedRisk}`, { riskStatement: "The owner rewrites a risk." })],
    ["OWNER_NOMINATION", () => nominate(h, second, assessmentId, [{ riskId: editedRisk, ownerId: h.users.owner }])],
    ["CONTROL_IMPLEMENTATION_CREATE", () => call(h, second, "POST", `/api/v1/risks/${editedRisk}/control_implementations`, { control: controlId, controlStatus: "Existing" })],
    ["CONTROL_IMPLEMENTATION_UPDATE", () => call(h, second, "PATCH", `/api/v1/control_implementations/${implementationId}`, { evidence: "The owner's evidence." })],
    ["CONTROL_IMPLEMENTATION_DELETE", () => call(h, second, "DELETE", `/api/v1/control_implementations/${implementationId}`)],
    ["RISK_WITHDRAWAL", () => call(h, second, "POST", `/api/v1/risk_assessments/${assessmentId}/risk_withdrawals`, { riskIds: [editedRisk], reason: "Proposed under the wrong Risk Type" })],
    ["RISK_REINSTATEMENT", () => call(h, second, "POST", `/api/v1/risk_assessments/${assessmentId}/risk_reinstatements`, { riskIds: [withdrawnRisk], reason: "The owner reinstates it." })],
    ["RISK_SUGGESTIONS_ENQUEUE", () => call(h, second, "POST", `/api/v1/risk_assessments/${assessmentId}/risk_suggestions`)],
    ["AI_PROPOSAL_DECISIONS", () => call(h, second, "POST", `/api/v1/risk_assessments/${assessmentId}/ai_proposal_decisions`,
      { decisions: [{ target: { kind: "risk", riskId: editedRisk }, action: "accept", fields: ["riskStatement"] }] })],
  ];
  for (const [label, act] of acts) {
    const before = await persistence(h, drafted, [implementationId]);
    await expectRefused(await act(), 409, "ACTOR_IS_RISK_OWNER", label);
    assert.deepEqual(await persistence(h, drafted, [implementationId]), before, `${label}_CHANGED_PERSISTENCE`);
  }
  // Phase 17.1 (17.1-10): release and close is the assigned analyst's act alone, so the named owner, who is not the
  // assignee, is refused by Phase 13's assignee rule before G-11 (record 3, "The order").
  const releaseBefore = await persistence(h, drafted, [implementationId]);
  await expectRefused(await call(h, second, "POST", `/api/v1/risk_assessments/${assessmentId}/release`, { roundNumber: 1, lastDecisionId: "no-such-decision" }), 403, "NOT_ASSIGNED_ANALYST", "RELEASE_AND_CLOSE");
  assert.deepEqual(await persistence(h, drafted, [implementationId]), releaseBefore, "RELEASE_AND_CLOSE_CHANGED_PERSISTENCE");

  // The analyst reads stay (D-20).
  await expectStatus(await call(h, second, "GET", `/api/v1/risk_assessments/${assessmentId}`), 200, "OWNER_READS_THE_ANALYST_DETAIL");
  await expectStatus(await call(h, second, "GET", `/api/v1/risk_assessments/${assessmentId}/risks`), 200, "OWNER_READS_THE_RISKS");

  // Bob, who owns nothing on it, still edits.
  await expectStatus(await call(h, h.identities.analyst, "PATCH", `/api/v1/risks/${editedRisk}`, { riskStatement: "Bob rewrites the risk." }), 200, "BOB_STILL_EDITS");

  // Ownership is current: once Bob clears the nomination, the second analyst edits again.
  await expectStatus(await nominate(h, h.identities.analyst, assessmentId, [{ riskId: ownedRisk, ownerId: null }]), 200, "BOB_CLEARS_THE_OWNER");
  await expectStatus(await call(h, second, "PATCH", `/api/v1/risks/${editedRisk}`, { riskStatement: "No longer an owner, the second analyst edits." }), 200, "FORMER_OWNER_EDITS");
});

/*
 * Phase 17.1 (17.1-10; G-11, D-18): a Security Analyst named owner decides their risk as its owner, never releases it,
 * and the assigned analyst releases and closes once that decision stands.
 */
test("a Security Analyst named owner decides their risk and is refused release and close; Bob, the assignee, releases and closes it (G-11; 17.1 D-42)", async () => {
  const h = await harnessPromise;
  sequence += 1;
  const requestId = await h.createFixtureDocument(REQUEST_UID, {
    requestNumber: `REQ-OWNER-RULES-CLOSE-${sequence}`, title: `Owner rules release ${sequence}`, requestStatus: "under-review",
    requestor: h.users.owner, assignedAnalyst: h.users.analyst,
  });
  const assessmentId = await h.createFixtureDocument("api::csrm-assessment.csrm-assessment", {
    assessmentNumber: `ASM-OWNER-RULES-CLOSE-${sequence}`, assessmentStatus: "in-review", assessmentRequest: requestId,
    summary: "Owner rules release", overallRating: "Moderate", overallRiskRationale: "Within appetite",
  });
  const riskId = await h.createRiskRegisterFixture(assessmentId, {
    riskNumber: `RSK-OWNER-RULES-CLOSE-${sequence}`, riskStatement: "The second analyst's own risk", inherentLikelihood: "Likely",
    highestInherentConsequence: "Major", inherentRating: "High", residualLikelihood: "Possible", highestResidualConsequence: "Moderate",
    residualRating: "Moderate", riskOwner: h.users.secondAnalyst, treatmentAction: "Accept", treatmentPlan: "Accept the residual risk within appetite.",
  });
  const second = { identity: h.identities.secondAnalyst, documentId: h.users.secondAnalyst };
  const before = await h.snapshot([() => h.getAssessment(assessmentId), () => h.getRequest(requestId), () => h.getRisk(riskId)]);
  await expectRefused(await call(h, second.identity, "POST", `/api/v1/risk_assessments/${assessmentId}/release`, { roundNumber: 1, lastDecisionId: "no-such-decision" }), 403, "NOT_ASSIGNED_ANALYST", "THE_OWNER_RELEASES");
  assert.deepEqual(await h.snapshot([() => h.getAssessment(assessmentId), () => h.getRequest(requestId), () => h.getRisk(riskId)]), before, "THE_OWNER'S_REFUSED_RELEASE_WROTE");
  const released = await releaseThroughAcceptance(h, { assessmentDocumentId: assessmentId, analyst: h.identities.analyst, deciders: [second] });
  assert.equal(released.assessmentStatus, "approved", "BOB_DID_NOT_RELEASE");
  assert.equal((await h.getRequest(requestId))?.requestStatus, "closed", "THE_REQUEST_IS_NOT_CLOSED");
  assert.equal((await h.getRisk(riskId))?.treatmentAction, "Accept", "THE_OWNER'S_DECISION_IS_NOT_RELEASED");
});

/*
 * Research §G, Pitfall 8 (T-17-14): assignment reads the owners under the request lock, and nomination takes the request
 * lock before the assessment serialisation, so "reassign to X" and "nominate X" started together on the same request
 * leave exactly one applied: X is never both the assignee and a named owner.
 */
test("racing 'reassign to the second analyst' against 'nominate the second analyst' applies exactly one, ten times (research §G)", async () => {
  const h = await harnessPromise;
  const drafted = await draftedAssignedAssessment(h, "RACE");
  const { requestId, assessmentId, riskIds } = drafted;
  const [riskId] = riskIds;
  const bob = h.users.analyst;
  const second = h.users.secondAnalyst;
  const winners: string[] = [];
  for (let run = 1; run <= 10; run += 1) {
    await h.updateFixtureDocument(REQUEST_UID, requestId, { assignedAnalyst: bob, assignedBy: bob, assignedAt: new Date().toISOString() });
    await h.updateFixtureDocument(RISK_UID, riskId, { riskOwner: null });
    const reassign = { path: `/api/v1/assessment_requests/${encodeURIComponent(requestId)}/assignee`, identity: h.identities.analyst,
      init: json("PUT", { data: { analyst: second, expectedAnalyst: bob } }) };
    const nominate = { path: `/api/v1/risk_assessments/${assessmentId}/risk_owners`, identity: h.identities.analyst,
      init: json("PUT", { owners: [{ riskId, ownerId: second }] }) };
    // Odd runs send the reassignment first, even runs the nomination, so both arrival orders are raced.
    const [assignment, nomination] = run % 2 === 1
      ? await h.simultaneousRequests([reassign, nominate])
      : (await h.simultaneousRequests([nominate, reassign])).reverse();
    const assignmentText = await assignment.text();
    const nominationText = await nomination.text();
    const label = `RUN_${run}: assignment ${assignment.status} ${assignmentText} / nomination ${nomination.status} ${nominationText}`;
    const applied = [assignment.status === 200, nomination.status === 200].filter(Boolean).length;
    assert.equal(applied, 1, `EXACTLY_ONE_APPLIED_${label}`);
    const loser = assignment.status === 200 ? { status: nomination.status, text: nominationText, reason: "OWNER_IS_ASSIGNED_ANALYST" } : { status: assignment.status, text: assignmentText, reason: "ASSIGNEE_NOT_ELIGIBLE" };
    assert.equal(loser.status, 409, label);
    assert.equal((JSON.parse(loser.text) as { error?: { details?: { reason?: string } } }).error?.details?.reason, loser.reason, label);
    const assignee = (await h.getRequestAssignment(requestId))?.assignedAnalyst ?? null;
    const owner = ((await h.getRisk(riskId))?.riskOwner as { documentId?: string } | null)?.documentId ?? null;
    assert.equal(assignee === second && owner === second, false, `BOTH_ASSIGNEE_AND_OWNER_${label}`);
    assert.equal(assignee === second || owner === second, true, `NEITHER_APPLIED_${label}`);
    winners.push(assignment.status === 200 ? "assignment" : "nomination");
  }
  assert.equal(winners.length, 10);
  console.log(`RACE_WINNERS ${winners.join(",")}`);
});

test("a reinstatement that would make the assigned analyst the owner of an active Risk is refused for the whole batch with OWNER_IS_ASSIGNED_ANALYST and changes nothing (BA-01; D-20, G-11)", async () => {
  const h = await harnessPromise;
  const drafted = await draftedAssignedAssessment(h, "REINSTATE");
  const { requestId, assessmentId, riskIds } = drafted;
  const [samsRisk, janesRisk] = riskIds;
  const bob = h.users.analyst;
  const sam = h.users.secondAnalyst;
  // Bob names Sam owner of the first Risk and Jane of the second, then withdraws both.
  await expectStatus(await nominate(h, h.identities.analyst, assessmentId, [{ riskId: samsRisk, ownerId: sam }, { riskId: janesRisk, ownerId: h.users.owner }]), 200, "NOMINATE");
  await expectStatus(await call(h, h.identities.analyst, "POST", `/api/v1/risk_assessments/${assessmentId}/risk_withdrawals`, { riskIds: [samsRisk, janesRisk], reason: "Out of scope for this review." }), 200, "WITHDRAW");
  // Sam owns only a withdrawn Risk now, so Bob may hand the request to him.
  await expectStatus(await call(h, h.identities.analyst, "PUT", `/api/v1/assessment_requests/${encodeURIComponent(requestId)}/assignee`, { data: { analyst: sam, expectedAnalyst: bob } }), 200, "REASSIGN_TO_SAM");

  // Reinstating Sam's Risk, alone or with Jane's, by Sam or by Bob, as a typed reinstatement or Bob's Undo, is refused.
  const before = await persistence(h, drafted, []);
  const reinstate = (identity: string, body: unknown) => call(h, identity, "POST", `/api/v1/risk_assessments/${assessmentId}/risk_reinstatements`, body);
  await expectRefused(await reinstate(h.identities.secondAnalyst, { riskIds: [samsRisk], reason: "Back in scope." }), 409, "OWNER_IS_ASSIGNED_ANALYST", "SAM_REINSTATES_HIS_RISK");
  await expectRefused(await reinstate(h.identities.analyst, { riskIds: [janesRisk, samsRisk], reason: "Back in scope." }), 409, "OWNER_IS_ASSIGNED_ANALYST", "BOB_REINSTATES_BOTH");
  await expectRefused(await reinstate(h.identities.analyst, { riskIds: [samsRisk], undo: true }), 409, "OWNER_IS_ASSIGNED_ANALYST", "BOB_UNDOES_THE_WITHDRAWAL");
  assert.deepEqual(await persistence(h, drafted, []), before, "A_REFUSED_REINSTATEMENT_WROTE");
  assert.equal((await h.getRequestAssignment(requestId))?.assignedAnalyst, sam, "ASSIGNEE_CHANGED");

  // Jane's Risk alone reinstates as before.
  await expectStatus(await reinstate(h.identities.secondAnalyst, { riskIds: [janesRisk], reason: "Back in scope." }), 200, "JANES_RISK_REINSTATES");
  assert.equal(((await h.getRisk(janesRisk))?.riskOwner as { documentId?: string } | null)?.documentId, h.users.owner);
});
