import assert from "node:assert/strict";
import path from "node:path";
import test, { after } from "node:test";
import { withAssessmentMovedUnderTheLock } from "./helpers/assessment-move";
import { releaseThroughAcceptance, startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 17 response rounds on a mounted Strapi (D-09 to D-14, D-41, D-43 to D-45; ASSESS-11 criteria 1 and 2; ASSESS-21
 * criterion 2; SC1; docs/contract-gaps/phase-17-response-rounds.md "Rounds" and "Release-for-Response Readiness and the
 * Editable Guard"). Only the request's assigned analyst, a human Security Analyst, releases a ready assessment for
 * response: one transaction opens round n, asks every participant (the Requestor and each current owner of an active
 * Risk) for a response with the parts they hold, and on the first round writes the gate pair, which nothing clears.
 * While the round is open the one guard refuses every analyst content mutation with RESPONSE_ROUND_OPEN; reads, notes,
 * reassignment and closing stay allowed. Every case that opens a round lives in this file, on its own fixtures.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const RISK_UID = "api::csrm-risk.csrm-risk";
const ROUND_UID = "api::csrm-assessment-round.csrm-assessment-round";
const RESPONSE_UID = "api::csrm-round-response.csrm-round-response";
const ITEM_UID = "api::csrm-response-item.csrm-response-item";

type Json = Record<string, unknown>;
type Documents = {
  findOne: (input: Json) => Promise<Json | null>;
  findMany: (input: Json) => Promise<Json[]>;
};
type Harness = AuthorizationHttpHarness;
type Fixture = { requestId: string; assessmentId: string; riskIds: string[] };

const documents = (backend: unknown, uid: string): Documents => (backend as { documents: (uid: string) => Documents }).documents(uid);

function relationId(value: unknown): string | null {
  return typeof value === "object" && value !== null && typeof (value as { documentId?: unknown }).documentId === "string"
    ? (value as { documentId: string }).documentId
    : null;
}

let sequence = 0;

/*
 * Jane's request, drafted by Bob through 12-06's deterministic job and assigned to Bob, then made ready to release for
 * response and for release, written directly: the assessment reviewed with its summary, rating and rationale, every
 * drafted Risk complete, every AI-proposed value confirmed (no provenance) and every Risk owned by Jane but the first,
 * owned by the risk owner.
 */
async function readyAssessment(h: Harness, label: string): Promise<Fixture> {
  sequence += 1;
  const fixture = await h.seedUatALikeRequest(`ROUNDS-${label}-${sequence}`);
  const { assessmentId } = await h.runAssessmentDraftJobFixture(fixture.questionnaireId, h.users.analyst);
  await h.updateFixtureDocument(REQUEST_UID, fixture.requestId, { assignedAnalyst: h.users.analyst, assignedBy: h.users.analyst, assignedAt: new Date().toISOString() });
  await h.setRequestStatusFixture(fixture.requestId, "under-review");
  const assessment = await h.getAssessment(assessmentId);
  const riskIds = ((assessment?.risks as Json[] | undefined) ?? []).map((risk) => String(risk.documentId));
  assert.ok(riskIds.length >= 2, "ROUNDS_DRAFT_NEEDS_TWO_RISKS");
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
      treatmentAction: "Accept", targetDate: "2027-08-30",
      riskOwner: index === 0 ? h.users.riskOwner : h.users.owner,
    });
  }
  return { requestId: fixture.requestId, assessmentId, riskIds };
}

function json(method: string, body?: unknown): RequestInit {
  return body === undefined ? { method } : { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}

async function openRound(h: Harness, identity: string, assessmentId: string, body?: unknown): Promise<Response> {
  return h.request({ path: `/api/v1/risk_assessments/${assessmentId}/response_rounds`, identity, init: json("POST", body ?? {}) });
}

async function opened(response: Response): Promise<Json> {
  assert.equal(response.status, 201, await response.clone().text());
  return (await response.json() as { data: Json }).data;
}

async function refusal(response: Response, status: number): Promise<{ message: string; reason: string | undefined; outstanding: unknown }> {
  assert.equal(response.status, status, await response.clone().text());
  const body = await response.json() as { data: unknown; error: { message: string; details?: { reason?: string; outstanding?: unknown } } };
  assert.equal(body.data, null);
  return { message: body.error.message, reason: body.error.details?.reason, outstanding: body.error.details?.outstanding };
}

/* The assessment's response rounds, oldest first, with who opened and closed them. */
async function roundsOf(h: Harness, assessmentId: string): Promise<Json[]> {
  return h.withBackendFixture(async (backend) => documents(backend, ROUND_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentId } } },
    populate: { openedBy: { fields: ["documentId"] }, closedBy: { fields: ["documentId"] } },
    sort: ["number:asc"],
  }));
}

/* The assessment's responses, by round then responder, each relation as its documentId. */
async function responsesOf(h: Harness, assessmentId: string): Promise<Json[]> {
  const rows = await h.withBackendFixture(async (backend) => documents(backend, RESPONSE_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentId } } },
    populate: { round: { fields: ["documentId", "number"] }, responder: { fields: ["documentId"] } },
    sort: ["id:asc"],
  }));
  return rows.map((row) => ({ ...row, round: (row.round as Json | null)?.number ?? null, responder: relationId(row.responder) }));
}

/* The gate pair as stored: the private attributes, read without a fields list (17-06 deviation 1). */
async function gateOf(h: Harness, assessmentId: string): Promise<{ at: string | null; by: string | null }> {
  return h.withBackendFixture(async (backend) => {
    const assessment = await documents(backend, ASSESSMENT_UID).findOne({ documentId: assessmentId, populate: { sharedWithParticipantsBy: true } });
    const at = assessment?.sharedWithParticipantsAt;
    return { at: at === null || at === undefined ? null : new Date(String(at)).toISOString(), by: relationId(assessment?.sharedWithParticipantsBy) };
  });
}

/* Everything a refused open or a refused mutation could change. */
async function persistence(h: Harness, fixture: Fixture): Promise<unknown[]> {
  return h.snapshot([
    () => h.getAssessment(fixture.assessmentId),
    () => h.getRequest(fixture.requestId),
    ...fixture.riskIds.map((riskId) => () => h.getRisk(riskId)),
    ...fixture.riskIds.map((riskId) => () => h.countControlImplementationsForRisk(riskId)),
    () => roundsOf(h, fixture.assessmentId),
    () => responsesOf(h, fixture.assessmentId),
    () => gateOf(h, fixture.assessmentId),
  ]);
}

async function detailOf(h: Harness, identity: string, assessmentId: string): Promise<Json> {
  const response = await h.request({ path: `/api/v1/risk_assessments/${assessmentId}`, identity });
  assert.equal(response.status, 200, await response.clone().text());
  return (await response.json() as { data: Json }).data;
}

test("Bob, the assigned analyst, releases a ready assessment for response: round 1 opens, every participant is asked, the gate is written and the risk owner reads it (D-09, D-11)", async () => {
  const h = await harnessPromise;
  const fixture = await readyAssessment(h, "OPEN");
  assert.deepEqual(await gateOf(h, fixture.assessmentId), { at: null, by: null }, "GATE_SET_BEFORE_THE_FIRST_ROUND");
  // Before the gate the risk owner reads nothing (D-24).
  assert.equal((await h.request({ path: `/api/v1/risk_assessments/${fixture.assessmentId}`, identity: h.identities.riskOwner })).status, 404, "OWNER_READ_BEFORE_THE_GATE");

  const before = Date.now();
  const round = await opened(await openRound(h, h.identities.analyst, fixture.assessmentId, { message: "  Please confirm the controls you run on each payroll risk.  " }));
  assert.equal(round.number, 1);
  assert.equal(round.message, "Please confirm the controls you run on each payroll risk.");
  assert.equal(round.closedAt, null);
  assert.equal(round.closedBy, null);
  assert.deepEqual(round.openedBy, { documentId: h.users.analyst, displayName: "Bob Doe" });
  assert.deepEqual([round.askedCount, round.submittedCount], [2, 0]);
  const openedAt = Date.parse(String(round.openedAt));
  assert.ok(openedAt >= before - 1000 && openedAt <= Date.now() + 1000, "OPENED_AT_NOT_NOW");

  const stored = await roundsOf(h, fixture.assessmentId);
  assert.equal(stored.length, 1);
  assert.deepEqual([stored[0].kind, stored[0].number, relationId(stored[0].openedBy), stored[0].closedAt ?? null, stored[0].outcome ?? null], ["response", 1, h.users.analyst, null, null]);

  // One requested response per participant, with the parts and owned Risks they hold at opening.
  const responses = await responsesOf(h, fixture.assessmentId);
  const byPerson = new Map(responses.map((response) => [response.responder, response]));
  assert.equal(responses.length, 2, "ONE_RESPONSE_PER_PARTICIPANT");
  assert.deepEqual(byPerson.get(h.users.owner)?.partsAtOpening, { schemaVersion: 1, parts: ["requestor", "risk-owner"], ownedRiskIds: fixture.riskIds.slice(1) });
  assert.deepEqual(byPerson.get(h.users.riskOwner)?.partsAtOpening, { schemaVersion: 1, parts: ["risk-owner"], ownedRiskIds: [fixture.riskIds[0]] });
  for (const response of responses) {
    assert.equal(response.status, "requested");
    assert.equal(response.round, 1);
    assert.equal(response.submittedAt ?? null, null);
  }

  // The gate pair: the round's own instant and the opening analyst.
  const gate = await gateOf(h, fixture.assessmentId);
  assert.deepEqual(gate, { at: new Date(openedAt).toISOString(), by: h.users.analyst }, "GATE_PAIR_NOT_WRITTEN");

  // Every participant now reads the assessment, released for response.
  for (const identity of [h.identities.riskOwner, h.identities.owner]) {
    const detail = await detailOf(h, identity, fixture.assessmentId);
    assert.equal(detail.actor, "participant");
    assert.equal(detail.stage, "released-for-response");
  }
});

test("release for response is refused, with nothing written, while not ready, to another analyst, on an unassigned request, for a long message and to everyone without the grant (D-09, D-10, D-64; SC1)", async () => {
  const h = await harnessPromise;
  const fixture = await readyAssessment(h, "REFUSALS");

  // SC1: a risk with no owner is outstanding, named in the refusal.
  await h.updateFixtureDocument(RISK_UID, fixture.riskIds[1], { riskOwner: null });
  const unowned = await persistence(h, fixture);
  const notReady = await refusal(await openRound(h, h.identities.analyst, fixture.assessmentId), 409);
  assert.equal(notReady.reason, "RELEASE_FOR_RESPONSE_NOT_READY");
  assert.deepEqual(notReady.outstanding, ["eligibleOwner"]);
  assert.deepEqual(await persistence(h, fixture), unowned, "NOT_READY_WROTE");
  await h.updateFixtureDocument(RISK_UID, fixture.riskIds[1], { riskOwner: h.users.owner });

  // The assignee's rule (Phase 13 D-10): another analyst is 403, an unassigned request 409.
  await h.updateFixtureDocument(REQUEST_UID, fixture.requestId, { assignedAnalyst: null });
  const unassignedState = await persistence(h, fixture);
  const unassigned = await refusal(await openRound(h, h.identities.analyst, fixture.assessmentId), 409);
  assert.equal(unassigned.reason, "REQUEST_UNASSIGNED");
  assert.deepEqual(await persistence(h, fixture), unassignedState, "UNASSIGNED_REFUSAL_WROTE");
  await h.updateFixtureDocument(REQUEST_UID, fixture.requestId, { assignedAnalyst: h.users.analyst });
  const before = await persistence(h, fixture);
  const other = await refusal(await openRound(h, h.identities.secondAnalyst, fixture.assessmentId), 403);
  assert.equal(other.reason, "NOT_ASSIGNED_ANALYST");

  // The closed body: a message of at most 2,000 characters after trimming, plain text, and nothing else.
  for (const [label, body] of [
    ["LONG_MESSAGE", { message: "x".repeat(2001) }],
    ["NUMERIC_MESSAGE", { message: 7 }],
    ["CONTROL_CHARACTER", { message: "Please \u0007 respond" }],
    ["EXTRA_KEY", { message: "Hello", notify: true }],
    ["WRAPPED", { data: { message: "Hello" } }],
    ["NOT_AN_OBJECT", ["Hello"]],
  ] as Array<[string, unknown]>) {
    const refused = await refusal(await openRound(h, h.identities.analyst, fixture.assessmentId, body), 400);
    assert.equal(refused.reason, undefined, label);
  }
  // An unknown assessment is the missing record.
  assert.equal((await openRound(h, h.identities.analyst, "no-such-assessment")).status, 404);

  // Jane, the risk owner and the service identity hold no grant (D-64).
  for (const identity of [h.identities.owner, h.identities.riskOwner, h.identities.serviceAnalystAgent, h.identities.otherRequestor]) {
    const response = await openRound(h, identity, fixture.assessmentId);
    assert.equal(response.status, 403, `${identity}: ${await response.clone().text()}`);
  }
  assert.deepEqual(await persistence(h, fixture), before, "A_REFUSED_OPEN_WROTE");

  // A 2,000-character message is the bound, accepted.
  const round = await opened(await openRound(h, h.identities.analyst, fixture.assessmentId, { message: "y".repeat(2000) }));
  assert.equal(String(round.message).length, 2000);
});

/*
 * Worker instruction 1 (D-10; 17-07's finding that the participant projection masks only Risks): an assessment whose only
 * AI-proposed value awaiting review is its own (here the overall rating) is not ready, so nothing the AI wrote reaches
 * first-line people unconfirmed.
 */
test("an assessment whose only unreviewed AI value is assessment-level is refused with aiValuesConfirmed outstanding (D-10)", async () => {
  const h = await harnessPromise;
  const fixture = await readyAssessment(h, "AI-VALUE");
  const runId = String((await h.listAiRunsForAssessment(fixture.assessmentId))[0]?.documentId ?? "run-1");
  await h.updateFixtureDocument(ASSESSMENT_UID, fixture.assessmentId, {
    aiProvenance: { schemaVersion: 1, runId, proposalKey: "assessment", fields: { overallRating: { state: "proposed" } } },
  });
  const before = await persistence(h, fixture);
  const refused = await refusal(await openRound(h, h.identities.analyst, fixture.assessmentId), 409);
  assert.equal(refused.reason, "RELEASE_FOR_RESPONSE_NOT_READY");
  assert.deepEqual(refused.outstanding, ["aiValuesConfirmed"]);
  assert.deepEqual(await persistence(h, fixture), before, "AI_VALUE_REFUSAL_WROTE");
});

test("while round 1 is open every analyst content mutation is refused with RESPONSE_ROUND_OPEN and nothing changes; a note and a reassignment still succeed (D-43 to D-45, D-14)", async () => {
  const h = await harnessPromise;
  const fixture = await readyAssessment(h, "PAUSED");
  await opened(await openRound(h, h.identities.analyst, fixture.assessmentId));
  const controlId = (await h.seedAssessmentWorkflowFixtures()).aggregate.control;
  const before = await persistence(h, fixture);
  const attempts: Array<[string, string, RequestInit]> = [
    ["OPEN_AGAIN", `/api/v1/risk_assessments/${fixture.assessmentId}/response_rounds`, json("POST", {})],
    ["ASSESSMENT_UPDATE", `/api/v1/risk_assessments/${fixture.assessmentId}`, json("PATCH", { summary: "Changed during the round" })],
    ["RISK_UPDATE", `/api/v1/risks/${fixture.riskIds[1]}`, json("PATCH", { comments: "Changed during the round" })],
    ["RISK_CREATE", `/api/v1/risk_assessments/${fixture.assessmentId}/risks`, json("POST", { riskStatement: "A new risk during the round" })],
    ["NOMINATION", `/api/v1/risk_assessments/${fixture.assessmentId}/risk_owners`, json("PUT", { owners: [{ riskId: fixture.riskIds[1], ownerId: h.users.riskOwner }] })],
    ["CONTROL_IMPLEMENTATION_CREATE", `/api/v1/risks/${fixture.riskIds[1]}/control_implementations`, json("POST", { control: controlId, controlOwner: h.users.owner, controlStatus: "Planned" })],
    ["WITHDRAWAL", `/api/v1/risk_assessments/${fixture.assessmentId}/risk_withdrawals`, json("POST", { riskIds: [fixture.riskIds[1]], reason: "Duplicate" })],
    ["AI_SUGGESTIONS", `/api/v1/risk_assessments/${fixture.assessmentId}/risk_suggestions`, json("POST", {})],
  ];
  for (const [label, path, init] of attempts) {
    const refused = await refusal(await h.request({ path, identity: h.identities.analyst, init }), 409);
    assert.equal(refused.reason, "RESPONSE_ROUND_OPEN", label);
  }
  // Phase 17.1 (17.1-10): release and close needs an open acceptance round, which a response round never leaves open.
  const release = await refusal(await h.request({ path: `/api/v1/risk_assessments/${fixture.assessmentId}/release`, identity: h.identities.analyst, init: json("POST", { roundNumber: 1, lastDecisionId: "no-such-decision" }) }), 409);
  assert.equal(release.reason, "RELEASE_NOT_READY", "RELEASE_AND_CLOSE");
  assert.deepEqual(release.outstanding, ["acceptanceRoundOpen"], "RELEASE_AND_CLOSE_OUTSTANDING");
  assert.deepEqual(await persistence(h, fixture), before, "A_PAUSED_MUTATION_WROTE");

  // Reads stay open, and the analyst detail reads as before.
  assert.equal((await h.request({ path: `/api/v1/risk_assessments/${fixture.assessmentId}`, identity: h.identities.analyst })).status, 200);
  assert.equal((await h.request({ path: `/api/v1/risk_assessments/${fixture.assessmentId}/ai_proposals`, identity: h.identities.analyst })).status, 200);
  // A note (Phase 13's window includes under-review) and a reassignment (not an unassignment, D-15) succeed.
  const note = await h.request({ path: `/api/v1/assessment_requests/${fixture.requestId}/notes`, identity: h.identities.analyst, init: json("POST", { data: { body: "Round 1 is open for the business." } }) });
  assert.ok(note.ok, await note.clone().text());
  const reassigned = await h.request({
    path: `/api/v1/assessment_requests/${fixture.requestId}/assignee`, identity: h.identities.analyst,
    init: json("PUT", { data: { analyst: h.users.secondAnalyst, expectedAnalyst: h.users.analyst, reason: "Handover while the business responds" } }),
  });
  assert.equal(reassigned.status, 200, await reassigned.clone().text());
  assert.equal((await h.getRequestAssignment(fixture.requestId))?.assignedAnalyst, h.users.secondAnalyst);
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Close round {n}, repeat rounds and the v1 release refusals (D-12 to D-14, D-41)
 * ------------------------------------------------------------------------------------------------------------------- */

async function closeRound(h: Harness, identity: string, assessmentId: string, roundNumber: number | string, body: unknown = {}): Promise<Response> {
  return h.request({ path: `/api/v1/risk_assessments/${assessmentId}/response_rounds/${roundNumber}/close`, identity, init: json("POST", body) });
}

/* One participant's response in a round, as stored: its documentId and status. */
async function responseOf(h: Harness, assessmentId: string, roundNumber: number, responderId: string): Promise<Json> {
  const response = (await h.withBackendFixture(async (backend) => documents(backend, RESPONSE_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentId } }, round: { number: { $eq: roundNumber } }, responder: { documentId: { $eq: responderId } } },
  })))[0];
  assert.ok(response, `NO_RESPONSE_OF_${responderId}_IN_ROUND_${roundNumber}`);
  return response;
}

const DRAFT = { schemaVersion: 1, nothingToAdd: false, risks: [{ riskId: "kept", controls: [{ key: "c1", title: "Dual control on payment files", status: "Existing" }] }] };

test("Bob closes round 1: the round records who and when, an unsubmitted response is not-submitted with its draft kept, and editing resumes (D-12)", async () => {
  const h = await harnessPromise;
  const fixture = await readyAssessment(h, "CLOSE");
  await opened(await openRound(h, h.identities.analyst, fixture.assessmentId));
  const gate = await gateOf(h, fixture.assessmentId);
  // Jane has submitted; the risk owner keeps a saved draft.
  const jane = await responseOf(h, fixture.assessmentId, 1, h.users.owner);
  const owner = await responseOf(h, fixture.assessmentId, 1, h.users.riskOwner);
  const submittedAt = "2026-11-06T10:00:00.000Z";
  await h.updateFixtureDocument(RESPONSE_UID as never, String(jane.documentId), { status: "submitted", submittedAt });
  await h.updateFixtureDocument(RESPONSE_UID as never, String(owner.documentId), { status: "draft", draft: DRAFT, savedAt: "2026-11-06T09:00:00.000Z" });

  // Refusals first, each writing nothing: another analyst, a round that is not the open one, a body or number outside the closed shape.
  const before = await persistence(h, fixture);
  assert.equal((await refusal(await closeRound(h, h.identities.secondAnalyst, fixture.assessmentId, 1), 403)).reason, "NOT_ASSIGNED_ANALYST");
  assert.equal((await refusal(await closeRound(h, h.identities.analyst, fixture.assessmentId, 2), 409)).reason, "RESPONSE_ROUND_NOT_OPEN");
  for (const [label, roundNumber, body] of [["EXTRA_KEY", 1, { reason: "Done" }], ["NOT_A_NUMBER", "first", {}], ["ZERO", 0, {}]] as Array<[string, number | string, unknown]>) {
    assert.equal((await refusal(await closeRound(h, h.identities.analyst, fixture.assessmentId, roundNumber, body), 400)).reason, undefined, label);
  }
  for (const identity of [h.identities.owner, h.identities.riskOwner, h.identities.serviceAnalystAgent]) {
    assert.equal((await closeRound(h, identity, fixture.assessmentId, 1)).status, 403, identity);
  }
  assert.deepEqual(await persistence(h, fixture), before, "A_REFUSED_CLOSE_WROTE");

  const response = await closeRound(h, h.identities.analyst, fixture.assessmentId, 1);
  assert.equal(response.status, 200, await response.clone().text());
  const closed = (await response.json() as { data: Json }).data;
  assert.equal(closed.number, 1);
  assert.deepEqual(closed.closedBy, { documentId: h.users.analyst, displayName: "Bob Doe" });
  assert.ok(typeof closed.closedAt === "string" && Number.isFinite(Date.parse(closed.closedAt)), "CLOSED_AT_MISSING");
  assert.deepEqual([closed.askedCount, closed.submittedCount], [2, 1]);
  const [stored] = await roundsOf(h, fixture.assessmentId);
  assert.deepEqual([relationId(stored.closedBy), stored.outcome], [h.users.analyst, "closed"]);
  assert.equal(new Date(String(stored.closedAt)).toISOString(), closed.closedAt);

  const ownerAfter = await responseOf(h, fixture.assessmentId, 1, h.users.riskOwner);
  assert.equal(ownerAfter.status, "not-submitted");
  assert.deepEqual(ownerAfter.draft, DRAFT, "CLOSE_LOST_THE_DRAFT");
  const janeAfter = await responseOf(h, fixture.assessmentId, 1, h.users.owner);
  assert.equal(janeAfter.status, "submitted");
  assert.equal(new Date(String(janeAfter.submittedAt)).toISOString(), submittedAt);
  assert.deepEqual(await gateOf(h, fixture.assessmentId), gate, "CLOSE_CHANGED_THE_GATE");

  // Closing again is refused; editing resumes; participants read the assessment with the Security Analyst.
  assert.equal((await refusal(await closeRound(h, h.identities.analyst, fixture.assessmentId, 1), 409)).reason, "RESPONSE_ROUND_NOT_OPEN");
  const edit = await h.request({ path: `/api/v1/risks/${fixture.riskIds[1]}`, identity: h.identities.analyst, init: json("PATCH", { comments: "Edited after round 1" }) });
  assert.equal(edit.status, 200, await edit.clone().text());
  assert.equal((await detailOf(h, h.identities.riskOwner, fixture.assessmentId)).stage, "with-security-analyst");
});

test("rounds repeat through the same operation: round 2 keeps round 1's gate, and the 21st round is refused with RESPONSE_ROUND_LIMIT (D-11, D-13)", async () => {
  const h = await harnessPromise;
  const fixture = await readyAssessment(h, "REPEAT");
  const first = await opened(await openRound(h, h.identities.analyst, fixture.assessmentId));
  const gate = await gateOf(h, fixture.assessmentId);
  assert.equal((await closeRound(h, h.identities.analyst, fixture.assessmentId, 1)).status, 200);
  const second = await opened(await openRound(h, h.identities.analyst, fixture.assessmentId, { message: "Round two" }));
  assert.deepEqual([first.number, second.number], [1, 2]);
  assert.deepEqual(await gateOf(h, fixture.assessmentId), gate, "ROUND_2_REWROTE_THE_GATE");
  assert.equal((await responsesOf(h, fixture.assessmentId)).filter((response) => response.round === 2).length, 2, "ROUND_2_ASKED");
  assert.equal((await closeRound(h, h.identities.analyst, fixture.assessmentId, 2)).status, 200);

  // Rounds 3 to 19, written directly and closed; round 20, the last allowed, opens through the operation, so a limit
  // applied a round too early fails here, and closes.
  for (let number = 3; number <= 19; number += 1) {
    await h.createFixtureDocument(ROUND_UID as never, {
      assessment: fixture.assessmentId, kind: "response", number, openedAt: new Date().toISOString(), openedBy: h.users.analyst,
      closedAt: new Date().toISOString(), closedBy: h.users.analyst, outcome: "closed",
    });
  }
  const twentieth = await opened(await openRound(h, h.identities.analyst, fixture.assessmentId, { message: "Round twenty" }));
  assert.equal(twentieth.number, 20, "ROUND_20_NOT_OPENED");
  assert.equal((await closeRound(h, h.identities.analyst, fixture.assessmentId, 20)).status, 200, "ROUND_20_NOT_CLOSED");
  const before = await persistence(h, fixture);
  const limit = await refusal(await openRound(h, h.identities.analyst, fixture.assessmentId), 409);
  assert.equal(limit.reason, "RESPONSE_ROUND_LIMIT");
  assert.deepEqual(await persistence(h, fixture), before, "THE_21ST_ROUND_WROTE");
});

/*
 * TS-07 (T-17-32): two releases for response sent together. On SQLite the one connection serialises their transactions,
 * so this proves the serialised outcome (the request-assignment race pattern): one opens round 1 and the other is
 * refused, with one round and one response per participant written.
 */
test("two releases for response sent at once are serialised: one opens round 1, the other is refused, and one round is written (D-09, D-11)", async () => {
  const h = await harnessPromise;
  const fixture = await readyAssessment(h, "RACE");
  const path = `/api/v1/risk_assessments/${fixture.assessmentId}/response_rounds`;
  const pair = await h.simultaneousRequests([
    { path, identity: h.identities.analyst, init: json("POST", { message: "First click" }) },
    { path, identity: h.identities.analyst, init: json("POST", { message: "Second click" }) },
  ]);
  assert.deepEqual(pair.map((response) => response.status).sort(), [201, 409], "OPEN_RACE_STATUSES");
  const loser = pair[0].status === 201 ? pair[1] : pair[0];
  assert.equal((await refusal(loser, 409)).reason, "RESPONSE_ROUND_OPEN", "OPEN_RACE_REASON");
  const rounds = await roundsOf(h, fixture.assessmentId);
  assert.deepEqual(rounds.map((round) => round.number), [1], "OPEN_RACE_ROUNDS");
  const responders = (await responsesOf(h, fixture.assessmentId)).map((response) => response.responder);
  assert.equal(new Set(responders).size, responders.length, "OPEN_RACE_ASKED_SOMEONE_TWICE");
  assert.deepEqual([...responders].sort(), [h.users.owner, h.users.riskOwner].sort(), "OPEN_RACE_PARTICIPANTS");
});

type ReadinessRow = { key: string; state: string; destination?: string };

async function releaseReadinessOf(h: Harness, assessmentId: string): Promise<ReadinessRow[]> {
  return ((await detailOf(h, h.identities.analyst, assessmentId)).releaseReadiness as { requirements: ReadinessRow[] }).requirements;
}

test("release and close waits for no open round and every response decided, and the gate pair survives release (D-14, D-41; 17.1 D-41)", async () => {
  const h = await harnessPromise;
  const fixture = await readyAssessment(h, "V1-RELEASE");
  // Phase 17.1 (17.1-10): with no acceptance round open, release and close is refused for its own reason.
  const releaseIt = () => h.request({ path: `/api/v1/risk_assessments/${fixture.assessmentId}/release`, identity: h.identities.analyst, init: json("POST", { roundNumber: 1, lastDecisionId: "no-such-decision" }) });
  const submitIt = () => h.request({ path: `/api/v1/risk_assessments/${fixture.assessmentId}/acceptance_rounds`, identity: h.identities.analyst, init: json("POST", {}) });
  const rowOf = (rows: ReadinessRow[], key: string) => rows.find((row) => row.key === key);

  // Before any round both rows are met.
  const quiet = await releaseReadinessOf(h, fixture.assessmentId);
  assert.equal(rowOf(quiet, "noResponseRoundOpen")?.state, "met");
  assert.equal(rowOf(quiet, "responsesDecided")?.state, "met");
  // Phase 17.1 (17.1-10; W6): release-and-close readiness, the acceptance round first, keeps both rows beside it.
  assert.deepEqual(quiet.slice(0, 3).map((row) => row.key), ["acceptanceRoundOpen", "noResponseRoundOpen", "responsesDecided"], "THE_ROUND_ROWS_ARE_NOT_FIRST");

  await opened(await openRound(h, h.identities.analyst, fixture.assessmentId));
  const open = await releaseReadinessOf(h, fixture.assessmentId);
  assert.deepEqual(rowOf(open, "noResponseRoundOpen"), { scope: "assessment", key: "noResponseRoundOpen", label: "No response round open", follows: null, state: "outstanding", destination: "response-round" });
  assert.equal((await refusal(await submitIt(), 409)).reason, "RESPONSE_ROUND_OPEN");
  assert.equal((await refusal(await releaseIt(), 409)).reason, "RELEASE_NOT_READY");

  // Jane submits a control for the second risk, written directly in the shape submission writes (a proposed-control at
  // position 1 with a v1 proposal), and the round closes: its item awaits a decision.
  const jane = await responseOf(h, fixture.assessmentId, 1, h.users.owner);
  await h.updateFixtureDocument(RESPONSE_UID as never, String(jane.documentId), { status: "submitted", submittedAt: new Date().toISOString() });
  const [round] = await roundsOf(h, fixture.assessmentId);
  const itemId = await h.createFixtureDocument(ITEM_UID as never, {
    response: String(jane.documentId), round: String(round.documentId), assessment: fixture.assessmentId, risk: fixture.riskIds[1],
    position: 1, kind: "proposed-control", proposal: {
      schemaVersion: 1, key: "c1", title: "Dual control on payment files", description: null, status: "Existing",
      ownerId: h.users.owner, dueDate: null, evidence: "Signed approval log",
    },
  });
  assert.equal((await closeRound(h, h.identities.analyst, fixture.assessmentId, 1)).status, 200);
  const undecided = await releaseReadinessOf(h, fixture.assessmentId);
  assert.equal(rowOf(undecided, "noResponseRoundOpen")?.state, "met");
  assert.deepEqual(rowOf(undecided, "responsesDecided"), { scope: "assessment", key: "responsesDecided", label: "Responses decided", follows: null, state: "outstanding", destination: `risk-${fixture.riskIds[1]}-responses` });
  // Phase 17.1 (17.1-10): an undecided response keeps the assessment from submission, so from release and close.
  for (const riskId of fixture.riskIds) await h.updateFixtureDocument(RISK_UID, riskId, { treatmentPlan: "Accept the residual risk within appetite." });
  await h.setReviewFactsFixture(fixture.assessmentId, { reviewedByDocumentId: h.users.analyst, reviewedAt: new Date().toISOString() });
  const before = await persistence(h, fixture);
  const notSubmitted = await refusal(await submitIt(), 409);
  assert.equal(notSubmitted.reason, "SUBMISSION_NOT_READY");
  assert.ok(JSON.stringify(notSubmitted.outstanding).includes("responsesDecided"), "THE_UNDECIDED_RESPONSE_IS_NOT_OUTSTANDING");
  assert.equal((await refusal(await releaseIt(), 409)).reason, "RELEASE_NOT_READY");
  assert.deepEqual(await persistence(h, fixture), before, "AN_UNDECIDED_RELEASE_WROTE");

  // Once the item is decided both rows are met, and v1 release succeeds with the gate pair kept.
  await h.updateFixtureDocument(ITEM_UID as never, itemId, { decision: "rejected", decisionReason: "Not a control of this risk", decidedBy: h.users.analyst, decidedAt: new Date().toISOString() });
  const decided = await releaseReadinessOf(h, fixture.assessmentId);
  assert.equal(rowOf(decided, "responsesDecided")?.state, "met");
  const gate = await gateOf(h, fixture.assessmentId);
  await releaseThroughAcceptance(h, {
    assessmentDocumentId: fixture.assessmentId,
    analyst: h.identities.analyst,
    deciders: [{ identity: h.identities.riskOwner, documentId: h.users.riskOwner }, { identity: h.identities.owner, documentId: h.users.owner }],
  });
  assert.equal((await h.getRequest(fixture.requestId))?.requestStatus, "closed", "THE_REQUEST_IS_NOT_CLOSED");
  assert.deepEqual(await gateOf(h, fixture.assessmentId), gate, "RELEASE_CHANGED_THE_GATE");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * AI jobs and the round (W13; Phase 16 D-22, D-40)
 * ------------------------------------------------------------------------------------------------------------------- */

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

async function settledJob(h: Harness, jobId: string): Promise<Json> {
  const job = await h.withBackendFixture((backend) => proposalsModule().settledRiskProposalJob(backend, jobId));
  assert.ok(job, "RISK_PROPOSAL_JOB_NOT_FOUND");
  return job;
}

/* A response round opened directly, as the open operation writes it, while an AI job is in flight (opening refuses then). */
async function openRoundDirectly(h: Harness, assessmentId: string): Promise<string> {
  return h.createFixtureDocument(ROUND_UID as never, { assessment: assessmentId, kind: "response", number: 1, openedAt: new Date().toISOString(), openedBy: h.users.analyst });
}

async function runningRiskRun(h: Harness, assessmentId: string): Promise<void> {
  for (let attempt = 0; attempt < 400; attempt += 1) {
    const runs = await h.listAiRunsForAssessment(assessmentId);
    if (runs.some((run) => run.status === "running" && (run.operation === "risk-suggestions" || run.operation === "risk-rewrite"))) return;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error("NO_RUNNING_RISK_PROPOSAL_RUN");
}

test("an AI suggestions job that completes after a round opened records its items lapsed, and one that reaches execution while a round is open fails as not editable (W13; Phase 16 D-22, D-40)", async () => {
  const h = await harnessPromise;
  // Completion: the job runs, a round opens meanwhile, and the completion under the lock lapses every item.
  const lapsing = await readyAssessment(h, "AI-LAPSE");
  let release: () => void = () => undefined;
  holdModule().setDeterministicRiskProposalHold(new Promise<void>((resolve) => { release = resolve; }));
  let jobId: string;
  try {
    jobId = await startSuggestions(h, lapsing.assessmentId);
    await runningRiskRun(h, lapsing.assessmentId);
    await openRoundDirectly(h, lapsing.assessmentId);
  } finally {
    holdModule().setDeterministicRiskProposalHold(null);
    release();
  }
  const completed = await settledJob(h, jobId);
  assert.equal(completed.status, "completed", "A_LAPSED_RUN_FAILED_ITS_JOB");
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
  // The read offers no start during a round (its published reason list names the guard's record refusal).
  assert.equal(((proposals.actions as Json).suggest as Json).allowed, false, "THE_READ_OFFERED_A_START_DURING_A_ROUND");

  // Execution: a round opens between the enqueue and the job's first read of the assessment, so no run is created.
  const executing = await readyAssessment(h, "AI-EXECUTION");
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
        await openRoundDirectly(h, executing.assessmentId);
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
  assert.ok(failed, "RISK_PROPOSAL_JOB_NOT_FOUND");
  assert.equal(failed.status, "failed");
  assert.equal((failed.failure as Json | undefined)?.code, "ASSESSMENT_NOT_MUTABLE");
  assert.equal((await h.listAiRunsForAssessment(executing.assessmentId)).length, runsBefore, "A_JOB_DURING_A_ROUND_CREATED_A_RUN");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * The detail shapes that show the response stage (D-06, D-10, D-13, D-37)
 * ------------------------------------------------------------------------------------------------------------------- */

const READINESS_KEYS_IN_ORDER = (riskIds: readonly string[]) => [
  "activeRisk",
  ...riskIds.flatMap(() => ["riskStatement", "inherentRating", "residualRating", "eligibleOwner"]),
  "aiValuesConfirmed", "aiProposalsDecided", "noAiJobRunning", "noRoundOpen", "noAcceptanceRoundOpen", "assessmentEditable", "requestAssigned",
];

test("the analyst detail shows the response stage: participants, the round, readiness and the viewer's part, before and during round 1 (D-06, D-10, D-13, D-37)", async () => {
  const h = await harnessPromise;
  const fixture = await readyAssessment(h, "DETAIL");
  const before = await detailOf(h, h.identities.analyst, fixture.assessmentId);
  assert.equal(before.stage, "not-shared");
  const readiness = before.releaseForResponseReadiness as { ready: boolean; requirements: Array<{ key: string; state: string; riskId?: string }>; undecidedFromEarlierRounds: number };
  assert.equal(readiness.ready, true);
  assert.deepEqual(readiness.requirements.map((row) => row.key), READINESS_KEYS_IN_ORDER(fixture.riskIds));
  assert.equal(readiness.undecidedFromEarlierRounds, 0);
  assert.deepEqual(before.responseRounds, { current: null, latest: null, earlier: [], undecidedCount: 0 });
  assert.deepEqual(before.releaseForResponse, { viewerMayAct: true, assignedAnalyst: { documentId: h.users.analyst, displayName: "Bob Doe" } });
  assert.deepEqual(before.viewerParticipation, { parts: [], ownRiskIds: [], namedOwner: false });
  const participantsBefore = before.participants as Json[];
  assert.deepEqual(participantsBefore.map((person) => [person.documentId, person.parts, person.ownedRiskCount, person.responseStatus, person.submittedAt]), [
    [h.users.owner, ["requestor", "risk-owner"], fixture.riskIds.length - 1, null, null],
    [h.users.riskOwner, ["risk-owner"], 1, null, null],
  ]);

  await opened(await openRound(h, h.identities.analyst, fixture.assessmentId, { message: "Please respond by Friday." }));
  const during = await detailOf(h, h.identities.analyst, fixture.assessmentId);
  assert.equal(during.stage, "released-for-response");
  assert.deepEqual((during.participants as Json[]).map((person) => [person.documentId, person.responseStatus]), [[h.users.owner, "requested"], [h.users.riskOwner, "requested"]]);
  const rounds = during.responseRounds as { current: Json; latest: Json; earlier: Json[]; undecidedCount: number };
  assert.deepEqual([rounds.current.number, rounds.current.askedCount, rounds.current.submittedCount, rounds.current.message], [1, 2, 0, "Please respond by Friday."]);
  assert.deepEqual(rounds.latest, rounds.current);
  assert.deepEqual([rounds.earlier, rounds.undecidedCount], [[], 0]);
  const duringReadiness = during.releaseForResponseReadiness as { ready: boolean; requirements: Array<{ key: string; state: string }> };
  assert.equal(duringReadiness.ready, false);
  assert.deepEqual([...new Set(duringReadiness.requirements.filter((row) => row.state === "outstanding").map((row) => row.key))], ["noRoundOpen"]);
  assert.equal((during.releaseForResponse as Json).viewerMayAct, true);

  // The second analyst reads who may act: the assignee, Bob.
  const second = await detailOf(h, h.identities.secondAnalyst, fixture.assessmentId);
  assert.deepEqual(second.releaseForResponse, { viewerMayAct: false, assignedAnalyst: { documentId: h.users.analyst, displayName: "Bob Doe" } });

  // The risk owner's participant detail carries the round with their own response status.
  const participant = await detailOf(h, h.identities.riskOwner, fixture.assessmentId);
  const round = participant.responseRound as Json;
  assert.deepEqual([round.number, round.openedByName, round.message, round.closedAt, round.yourResponseStatus], [1, "Bob Doe", "Please respond by Friday.", null, "requested"]);
  assert.ok(typeof round.openedAt === "string" && Number.isFinite(Date.parse(round.openedAt)), "PARTICIPANT_ROUND_OPENED_AT");

  // After the close, the latest round is closed and the stage is with the Security Analyst.
  assert.equal((await closeRound(h, h.identities.analyst, fixture.assessmentId, 1)).status, 200);
  const after = await detailOf(h, h.identities.analyst, fixture.assessmentId);
  assert.equal(after.stage, "with-security-analyst");
  const closedRounds = after.responseRounds as { current: Json | null; latest: Json };
  assert.equal(closedRounds.current, null);
  assert.equal(closedRounds.latest.number, 1);
  assert.equal(typeof closedRounds.latest.closedAt, "string");
  assert.deepEqual((after.participants as Json[]).map((person) => person.responseStatus), ["not-submitted", "not-submitted"]);
  assert.equal(((await detailOf(h, h.identities.riskOwner, fixture.assessmentId)).responseRound as Json).yourResponseStatus, "not-submitted");
});

test("an analyst named owner of a risk reads namedOwner true and the parts they hold (D-18, D-37)", async () => {
  const h = await harnessPromise;
  const fixture = await readyAssessment(h, "ANALYST-OWNER");
  await h.updateFixtureDocument(RISK_UID, fixture.riskIds[1], { riskOwner: h.users.secondAnalyst });
  const detail = await detailOf(h, h.identities.secondAnalyst, fixture.assessmentId);
  assert.deepEqual(detail.viewerParticipation, { parts: ["risk-owner"], ownRiskIds: [fixture.riskIds[1]], namedOwner: true });
  assert.equal((detail.releaseForResponse as Json).viewerMayAct, false);
  assert.ok((detail.participants as Json[]).some((person) => person.documentId === h.users.secondAnalyst), "ANALYST_OWNER_NOT_A_PARTICIPANT");
});

/*
 * Phase 17.1 (17.1-PLAN-CHECK iteration 2, new decision 17; 17.1-07): the round paths' bare "edit transition is
 * invalid" 409s name their reason by cause. An assessment that holds no request is a broken record
 * (ASSESSMENT_RECORD_UNAVAILABLE); an assessment moved to another request between the read before the locks and the one
 * under them is a stale view (ASSESSMENT_CHANGED). Each is reached through the API, and nothing is written.
 */
async function emptyRequest(h: Harness, label: string): Promise<string> {
  sequence += 1;
  return h.createAssessmentRequestFixture({ requestor: "owner", requestNumber: `REQ-MOVED-${label}-${sequence}`, title: `Moved ${label}`, requestStatus: "under-review" });
}

test("opening a round on an assessment whose request was removed is 409 ASSESSMENT_RECORD_UNAVAILABLE, with nothing written (decision 17)", async () => {
  const h = await harnessPromise;
  const fixture = await readyAssessment(h, "NO-REQUEST");
  await h.updateFixtureDocument(ASSESSMENT_UID, fixture.assessmentId, { assessmentRequest: null });
  const before = await h.snapshot([() => h.getAssessment(fixture.assessmentId), () => roundsOf(h, fixture.assessmentId), () => responsesOf(h, fixture.assessmentId), () => gateOf(h, fixture.assessmentId)]);
  assert.equal((await refusal(await openRound(h, h.identities.analyst, fixture.assessmentId), 409)).reason, "ASSESSMENT_RECORD_UNAVAILABLE");
  const after = await h.snapshot([() => h.getAssessment(fixture.assessmentId), () => roundsOf(h, fixture.assessmentId), () => responsesOf(h, fixture.assessmentId), () => gateOf(h, fixture.assessmentId)]);
  assert.deepEqual(after, before, "A_REFUSED_OPEN_WROTE");
});

test("opening and closing a round while the assessment moves to another request under the lock is 409 ASSESSMENT_CHANGED, with nothing written (decision 17)", async () => {
  const h = await harnessPromise;
  const fixture = await readyAssessment(h, "MOVED");
  const elsewhere = await emptyRequest(h, "OPEN");
  const before = await persistence(h, fixture);
  const open = await withAssessmentMovedUnderTheLock(h, { assessmentId: fixture.assessmentId, toRequestId: elsewhere }, () => openRound(h, h.identities.analyst, fixture.assessmentId));
  assert.equal(open.moved, true, "THE_OPEN_WAS_NOT_MOVED");
  assert.equal((await refusal(open.result, 409)).reason, "ASSESSMENT_CHANGED");
  assert.deepEqual(await persistence(h, fixture), before, "A_REFUSED_OPEN_WROTE");
  assert.equal(relationId((await h.getAssessment(fixture.assessmentId))?.assessmentRequest), fixture.requestId, "THE_MOVE_WAS_NOT_ROLLED_BACK");

  await opened(await openRound(h, h.identities.analyst, fixture.assessmentId));
  const open1 = await persistence(h, fixture);
  const close = await withAssessmentMovedUnderTheLock(h, { assessmentId: fixture.assessmentId, toRequestId: elsewhere }, () => closeRound(h, h.identities.analyst, fixture.assessmentId, 1));
  assert.equal(close.moved, true, "THE_CLOSE_WAS_NOT_MOVED");
  assert.equal((await refusal(close.result, 409)).reason, "ASSESSMENT_CHANGED");
  assert.deepEqual(await persistence(h, fixture), open1, "A_REFUSED_CLOSE_WROTE");
});
