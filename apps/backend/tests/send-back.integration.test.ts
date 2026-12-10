import assert from "node:assert/strict";
import test, { after } from "node:test";

import { withAssessmentMovedUnderTheLock } from "./helpers/assessment-move";
import { decideForReleaseAndClose, startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 17.2 sending an assessment back on a mounted Strapi (D-11, D-13, D-18, D-19, D-20, D-22; ASSESS-26 criteria 1
 * and 5; SC1 and SC5; docs/contract-gaps/phase-17.2-contest-points.md "Sending Back and Readiness"). While an
 * acceptance round is open, a current risk owner or executive approver with an open contest point of their own in it
 * sends the assessment back: in one transaction under the assessment's lock the round closes `returned` with the
 * sender, their parts, the time and the optional message, through the closing path recall shares. No decision, no
 * acceptance state and no review fact is written; closing the round is what reopens editing. Every refusal leaves
 * persistence deep-equal.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const RISK_UID = "api::csrm-risk.csrm-risk";
const ROUND_UID = "api::csrm-assessment-round.csrm-assessment-round";
const DECISION_UID = "api::csrm-risk-decision.csrm-risk-decision";
const NOTIFICATION_UID = "api::csrm-notification.csrm-notification";
const POINT_UID = "api::csrm-contest-point.csrm-contest-point";
const ENTRY_UID = "api::csrm-contest-point.csrm-contest-entry";

type Json = Record<string, unknown>;
type Documents = {
  findOne: (input: Json) => Promise<Json | null>;
  findMany: (input: Json) => Promise<Json[]>;
};
type Harness = AuthorizationHttpHarness;
type Fixture = { requestId: string; assessmentId: string; riskIds: string[]; riskNumbers: string[] };
type Reply = { status: number; data: Json | null; reason: string | null; details: Json | null; text: string };

const documents = (backend: unknown, uid: string): Documents => (backend as { documents: (uid: string) => Documents }).documents(uid);

function json(method: string, body?: unknown): RequestInit {
  return body === undefined ? { method } : { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}

function relationId(value: unknown): string | null {
  return typeof value === "object" && value !== null && typeof (value as Json).documentId === "string" ? (value as Json).documentId as string : null;
}

function iso(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  return new Date(value as string).toISOString();
}

async function send(h: Harness, identity: string, method: string, path: string, body?: unknown): Promise<Reply> {
  const response = await h.request({ path, identity, init: json(method, body) });
  const text = await response.text();
  let parsed: { data?: Json | null; error?: { details?: Json } } | null = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }
  const details = parsed?.error?.details ?? null;
  return { status: response.status, data: parsed?.data ?? null, reason: typeof details?.reason === "string" ? details.reason : null, details, text };
}

function refused(reply: Reply, status: number, reason: string | null, label: string): void {
  assert.equal(reply.status, status, `${label}: ${reply.status} ${reply.text}`);
  assert.equal(reply.data, null, `${label}_DATA: ${reply.text}`);
  if (reason !== null) assert.equal(reply.reason, reason, `${label}: ${reply.text}`);
}

function ok(reply: Reply, status: number, label: string): Json {
  assert.equal(reply.status, status, `${label}: ${reply.status} ${reply.text}`);
  assert.ok(reply.data, `${label}_NO_DATA`);
  return reply.data;
}

const base = (assessmentId: string) => `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}`;
const returnPath = (assessmentId: string, roundNumber: number | string) => `${base(assessmentId)}/acceptance_rounds/${roundNumber}/return`;
const pointsPath = (assessmentId: string) => `${base(assessmentId)}/contest_points`;

const SEND_BACK_MESSAGE = "Point 1 needs the plan owner changed.";
const OWNER_POINT_REASON = "Payroll Operations, not IT, must implement the signing with the bank's tool";

let sequence = 0;

/*
 * An assessment of its own on Jane's request, assigned to Bob, reviewed before submission (2026-11-09) and ready to
 * submit, with two active Moderate Risks owned by the risk owner (so Jane, the Requestor, owns and approves none), each
 * with a recommended Accept and a treatment plan and no executive approver. `risks` adds or overrides fields, and a
 * third entry adds a third Risk.
 */
async function readyFixture(h: Harness, options: { risks?: Json[] } = {}): Promise<Fixture> {
  sequence += 1;
  const number = String(sequence).padStart(3, "0");
  const requestId = await h.createFixtureDocument(REQUEST_UID, {
    requestNumber: `REQ-RETURN-${number}`, title: `Send-back request ${number}`, requestStatus: "under-review",
    requestor: h.users.owner, assignedAnalyst: h.users.analyst,
  });
  const assessmentId = await h.createFixtureDocument(ASSESSMENT_UID, {
    assessmentNumber: `ASM-2026-RET${number}`, assessmentStatus: "in-review", assessmentRequest: requestId,
    summary: "The send-back fixture's summary", overallRating: "Moderate", overallRiskRationale: "Two moderate risks, within appetite",
    reviewedBy: h.users.analyst, reviewedAt: "2026-11-09T00:00:00.000Z",
  });
  const riskIds: string[] = [];
  const riskNumbers: string[] = [];
  for (let index = 0; index < Math.max(2, options.risks?.length ?? 0); index += 1) {
    const riskNumber = `RSK-RET-${number}-${index + 1}`;
    riskIds.push(await h.createRiskRegisterFixture(assessmentId, {
      riskNumber, riskStatement: `Send-back fixture risk ${number}-${index + 1}`,
      issueStatement: `Issue ${index + 1}`, residualRatingRationale: `Residual rationale ${index + 1}`,
      inherentLikelihood: "Likely", highestInherentConsequence: "Major", inherentRating: "High",
      residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRating: "Moderate",
      riskOwner: h.users.riskOwner, treatmentAction: "Accept", treatmentPlan: `Accept the residual risk within appetite (${index + 1}).`,
      ...options.risks?.[index],
    }));
    riskNumbers.push(riskNumber);
  }
  return { requestId, assessmentId, riskIds, riskNumbers };
}

/* The fixture with acceptance round 1 opened by its assigned analyst. */
async function openRoundFixture(h: Harness, options: { risks?: Json[] } = {}): Promise<Fixture> {
  const fixture = await readyFixture(h, options);
  const reply = await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/acceptance_rounds`, {});
  assert.equal(reply.status, 201, `SUBMIT: ${reply.status} ${reply.text}`);
  return fixture;
}

async function raise(h: Harness, identity: string, fixture: Fixture, target: Json, reason: string, roundNumber = 1): Promise<Reply> {
  return send(h, identity, "POST", pointsPath(fixture.assessmentId), { roundNumber, target, reason });
}

async function raised(h: Harness, identity: string, fixture: Fixture, target: Json, reason: string, roundNumber = 1): Promise<Json> {
  return ok(await raise(h, identity, fixture, target, reason, roundNumber), 201, "RAISE");
}

/* The risk owner's point 1 on the first risk's treatment plan. */
async function ownerPoint(h: Harness, fixture: Fixture): Promise<Json> {
  return raised(h, h.identities.riskOwner, fixture, { kind: "risk-field", riskId: fixture.riskIds[0], field: "treatmentPlan" }, OWNER_POINT_REASON);
}

async function sendBack(h: Harness, identity: string, fixture: Fixture, roundNumber: number | string = 1, body: unknown = { message: SEND_BACK_MESSAGE }): Promise<Reply> {
  return send(h, identity, "POST", returnPath(fixture.assessmentId, roundNumber), body);
}

/* The risk owner decides both their risks Accept in round 1, through "Record decisions". */
async function ownerDecidesBoth(h: Harness, fixture: Fixture): Promise<void> {
  const items = fixture.riskIds.map((riskId) => ({ riskId, roundNumber: 1, act: "decide", choice: "Accept", rationale: "Within appetite for this quarter." }));
  ok(await send(h, h.identities.riskOwner, "POST", `${base(fixture.assessmentId)}/risk_decisions`, { items }), 200, "OWNER_DECIDES");
}

/* The assessment's acceptance rounds, oldest first, as stored. */
async function acceptanceRoundsOf(h: Harness, assessmentId: string): Promise<Json[]> {
  const rows = await h.withBackendFixture(async (backend) => documents(backend, ROUND_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentId } }, kind: { $eq: "acceptance" } },
    populate: { openedBy: { fields: ["documentId"] }, closedBy: { fields: ["documentId"] } },
    sort: ["number:asc"],
  }));
  return rows.map((row) => ({ ...row, openedBy: relationId(row.openedBy), closedBy: relationId(row.closedBy) }));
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
async function acceptanceStatesOf(h: Harness, riskIds: readonly string[]): Promise<unknown[]> {
  return h.withBackendFixture(async (backend) => {
    const states: unknown[] = [];
    for (const riskId of riskIds) states.push((await documents(backend, RISK_UID).findOne({ documentId: riskId, fields: ["acceptanceState"] }))?.acceptanceState ?? null);
    return states;
  });
}

/* Every notification stored about the request, oldest first. */
async function notificationsOn(h: Harness, requestId: string): Promise<Json[]> {
  const rows = await h.withBackendFixture(async (backend) => documents(backend, NOTIFICATION_UID).findMany({
    filters: { assessmentRequest: { documentId: { $eq: requestId } } },
    populate: { recipient: { fields: ["documentId"] } },
    sort: ["id:asc"],
  }));
  return rows.map((row) => ({ kind: row.kind, recipient: relationId(row.recipient), part: row.recipientPart, facts: row.facts, read: row.readAt !== null && row.readAt !== undefined }));
}

/* The assessment's points and their entries, oldest first. */
async function pointsOf(h: Harness, assessmentId: string): Promise<Json[]> {
  return h.withBackendFixture(async (backend) => {
    const points = await documents(backend, POINT_UID).findMany({
      filters: { assessment: { documentId: { $eq: assessmentId } } },
      populate: { raisedBy: { fields: ["documentId"] }, round: { fields: ["number"] } },
      sort: ["number:asc"],
    });
    const out: Json[] = [];
    for (const point of points) {
      const entries = await documents(backend, ENTRY_UID).findMany({ filters: { point: { documentId: { $eq: point.documentId as string } } }, sort: ["sequence:asc"] });
      out.push({ ...point, raisedBy: relationId(point.raisedBy), round: (point.round as Json | null)?.number ?? null, entries });
    }
    return out;
  });
}

/* The review facts and the editing facts of the assessment as stored. */
async function storedAssessment(h: Harness, assessmentId: string): Promise<Json> {
  return h.withBackendFixture(async (backend) => {
    const assessment = await documents(backend, ASSESSMENT_UID).findOne({ documentId: assessmentId, populate: { reviewedBy: { fields: ["documentId"] } } });
    assert.ok(assessment, "SEND_BACK_FIXTURE_MISSING");
    return { ...assessment, reviewedBy: relationId(assessment.reviewedBy) };
  });
}

/* Everything a refused send back could change. */
async function persistence(h: Harness, fixture: Fixture): Promise<unknown[]> {
  return h.snapshot([
    () => storedAssessment(h, fixture.assessmentId),
    () => h.getRequest(fixture.requestId),
    ...fixture.riskIds.map((riskId) => () => h.getRisk(riskId)),
    () => acceptanceStatesOf(h, fixture.riskIds),
    () => acceptanceRoundsOf(h, fixture.assessmentId),
    () => decisionRowsOf(h, fixture.assessmentId),
    () => pointsOf(h, fixture.assessmentId),
    () => notificationsOn(h, fixture.requestId),
  ]);
}

async function refusedUnchanged(h: Harness, fixture: Fixture, act: () => Promise<Reply>, status: number, reason: string | null, label: string): Promise<Reply> {
  const before = await persistence(h, fixture);
  const reply = await act();
  refused(reply, status, reason, label);
  assert.deepEqual(await persistence(h, fixture), before, `${label}_PERSISTENCE`);
  return reply;
}

/* The review's currency as the analyst detail serves it (record 1's currency, 17.1 D-09). */
async function reviewState(h: Harness, assessmentId: string): Promise<string> {
  const detail = ok(await send(h, h.identities.analyst, "GET", base(assessmentId)), 200, "ANALYST_DETAIL");
  return (detail.review as Json).state as string;
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Task 1: the risk owner sends round 1 back, and the assessment reopens
 * ------------------------------------------------------------------------------------------------------------------- */

test("the risk owner with an open point sends round 1 back with a message: the round is returned by them in their part, no decision or state changes, the review reads reviewed-before-recall until the first accepted edit withdraws it, and every reader sees the returned round (D-11, D-13; ASSESS-26 criterion 1; SC1)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  await ownerDecidesBoth(h, fixture);
  const point = await ownerPoint(h, fixture);
  assert.equal(point.number, 1, "POINT_ONE");
  const rows = await decisionRowsOf(h, fixture.assessmentId);
  const states = await acceptanceStatesOf(h, fixture.riskIds);
  assert.equal(rows.length, 2, "TWO_DECISIONS");
  assert.equal(await reviewState(h, fixture.assessmentId), "current", "REVIEW_CURRENT_IN_THE_ROUND");

  const round = ok(await sendBack(h, h.identities.riskOwner, fixture), 200, "SEND_BACK");
  assert.deepEqual([round.number, round.outcome, round.outcomeReason, relationId(round.closedBy), round.closedByParts],
    [1, "returned", SEND_BACK_MESSAGE, h.users.riskOwner, ["risk-owner"]], "THE_RETURNED_ROUND");
  assert.equal(typeof (round.closedBy as Json).displayName, "string", "CLOSED_BY_NAMED");
  assert.ok(typeof round.closedAt === "string" && Number.isFinite(Date.parse(round.closedAt)), "RETURN_CLOSED_AT");
  const [stored] = await acceptanceRoundsOf(h, fixture.assessmentId);
  assert.deepEqual([stored.outcome, stored.outcomeReason, stored.closedBy, iso(stored.closedAt), stored.closedByParts],
    ["returned", SEND_BACK_MESSAGE, h.users.riskOwner, round.closedAt, { schemaVersion: 1, parts: ["risk-owner"] }], "THE_STORED_ROUND");
  assert.deepEqual(await decisionRowsOf(h, fixture.assessmentId), rows, "A_RETURN_WROTE_A_DECISION");
  assert.deepEqual(await acceptanceStatesOf(h, fixture.riskIds), states, "A_RETURN_CHANGED_A_STATE");
  // The round-1 requests to decide are read on the path recall shares (D-18).
  const requested = (await notificationsOn(h, fixture.requestId)).filter((row) => row.kind === "acceptance-requested");
  assert.ok(requested.length > 0 && requested.every((row) => row.read), "A_ROUND_ONE_REQUEST_WAS_NOT_READ");

  // Closing the round reopens editing; the review, recorded before the round closed, reads reviewed-before-recall.
  assert.equal(await reviewState(h, fixture.assessmentId), "reviewed-before-recall", "REVIEW_AFTER_THE_RETURN");
  const saved = await send(h, h.identities.analyst, "PATCH", base(fixture.assessmentId), { summary: "Edited after the send back" });
  assert.equal(saved.status, 200, `SAVE_AFTER_RETURN: ${saved.text}`);
  assert.equal(await reviewState(h, fixture.assessmentId), "withdrawn", "REVIEW_AFTER_THE_FIRST_EDIT");

  // Jane and the analyst read the returned round, with the sender's parts.
  for (const [label, identity] of [["JANE", h.identities.owner], ["ANALYST", h.identities.analyst], ["RISK_OWNER", h.identities.riskOwner]] as const) {
    const view = ok(await send(h, identity, "GET", `${base(fixture.assessmentId)}/acceptance_rounds`), 200, `${label}_READ`);
    const [returned] = view.rounds as Json[];
    assert.deepEqual([returned.number, returned.outcome, returned.outcomeReason, returned.closedByParts, relationId(returned.closedBy)],
      [1, "returned", SEND_BACK_MESSAGE, ["risk-owner"], h.users.riskOwner], `${label}_SEES_THE_RETURN`);
  }
});

test("a send back takes a message of 2,000 characters whole, and no message at all (ruling 13; D-11)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  await ownerPoint(h, fixture);
  const long = "m".repeat(2_000);
  const round = ok(await sendBack(h, h.identities.riskOwner, fixture, 1, { message: `  ${long}  ` }), 200, "SEND_BACK_2000");
  assert.equal(round.outcomeReason, long, "THE_2000_MESSAGE_SERVED");
  const view = ok(await send(h, h.identities.owner, "GET", `${base(fixture.assessmentId)}/acceptance_rounds`), 200, "READ_2000");
  assert.equal(((view.rounds as Json[])[0].outcomeReason as string).length, 2_000, "THE_2000_MESSAGE_READ_BACK_WHOLE");
  const [stored] = await acceptanceRoundsOf(h, fixture.assessmentId);
  assert.equal(stored.outcomeReason, long, "THE_2000_MESSAGE_STORED_WHOLE");

  const silent = await openRoundFixture(h);
  await ownerPoint(h, silent);
  const unworded = ok(await sendBack(h, h.identities.riskOwner, silent, 1, {}), 200, "SEND_BACK_NO_MESSAGE");
  assert.deepEqual([unworded.outcome, unworded.outcomeReason], ["returned", null], "NO_MESSAGE_IS_NULL");
  const blank = await openRoundFixture(h);
  await ownerPoint(h, blank);
  assert.equal(ok(await sendBack(h, h.identities.riskOwner, blank, 1, { message: "   " }), 200, "SEND_BACK_BLANK").outcomeReason, null, "BLANK_IS_NULL");
});

test("R2: a send-back message holding NUL, BEL or ESC is 400 with persistence deep-equal and the round still open; CRLF is stored as LF (BC-02; ruling 41)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  await ownerPoint(h, fixture);
  for (const [label, control] of [["NUL", "\u0000"], ["BEL", "\u0007"], ["ESC", "\u001b"]] as const) {
    await refusedUnchanged(h, fixture, () => sendBack(h, h.identities.riskOwner, fixture, 1, { message: `Point 1 needs${control} the plan owner changed.` }), 400, null, `MESSAGE_${label}`);
  }
  const round = ok(await sendBack(h, h.identities.riskOwner, fixture, 1, { message: "Point 1 needs\r\nthe plan owner changed." }), 200, "SEND_BACK_CRLF");
  assert.equal(round.outcomeReason, "Point 1 needs\nthe plan owner changed.", "MESSAGE_CRLF_STORED_AS_LF");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Task 2: who cannot send back, on what grounds, and the one transaction under the lock
 * ------------------------------------------------------------------------------------------------------------------- */

test("sending back refuses the Requestor who owns and approves no risk 403 SEND_BACK_NOT_PERMITTED, the analyst 403 NOT_A_PARTICIPANT, the service identity 403 and Maya 404, each with persistence deep-equal (D-11, D-19; SC5)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  // Jane holds an open point of her own: the grounds are not what refuses her.
  await raised(h, h.identities.owner, fixture, { kind: "assessment-field", field: "summary" }, "Which bank tool does the summary mean?");
  await ownerPoint(h, fixture);
  await refusedUnchanged(h, fixture, () => sendBack(h, h.identities.owner, fixture), 403, "SEND_BACK_NOT_PERMITTED", "JANE_SEND_BACK");
  await refusedUnchanged(h, fixture, () => sendBack(h, h.identities.analyst, fixture), 403, "NOT_A_PARTICIPANT", "ANALYST_SEND_BACK");
  await refusedUnchanged(h, fixture, () => sendBack(h, h.identities.secondAnalyst, fixture), 403, "NOT_A_PARTICIPANT", "SECOND_ANALYST_SEND_BACK");
  // The policy refuses the service identity before the handler, in the contest points' sentence (authorization-policy).
  await refusedUnchanged(h, fixture, () => sendBack(h, h.identities.serviceAnalystAgent, fixture), 403, null, "SERVICE_SEND_BACK");
  const maya = await refusedUnchanged(h, fixture, () => sendBack(h, h.identities.otherRequestor, fixture), 404, null, "MAYA_SEND_BACK");
  assert.ok(!maya.text.includes(fixture.riskNumbers[0]) && !maya.text.includes(OWNER_POINT_REASON), "MAYA_DISCLOSED");
  // The round is still open, and the risk owner, whose point is open, still sends it back.
  assert.equal(ok(await sendBack(h, h.identities.riskOwner, fixture), 200, "OWNER_STILL_SENDS_BACK").outcome, "returned");
});

test("sending back is refused 409 SEND_BACK_NEEDS_OPEN_POINT without an open point of the sender's own, ACCEPTANCE_ROUND_CHANGED for another round, 400 for a 2,001-character message or a malformed body, ACCEPTANCE_ROUND_NOT_OPEN after a recall and ASSESSMENT_NOT_MUTABLE after release, each with persistence deep-equal (D-11, D-19; ruling 13)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  await ownerPoint(h, fixture);
  ok(await send(h, h.identities.analyst, "POST", `${pointsPath(fixture.assessmentId)}/1/answers`, { outcome: "kept", body: "The plan owner is right as assessed.", expectedSequence: 0 }), 201, "ANSWER_KEPT");
  // The risk owner's only point was answered kept: no open point of theirs is left in the round.
  await refusedUnchanged(h, fixture, () => sendBack(h, h.identities.riskOwner, fixture), 409, "SEND_BACK_NEEDS_OPEN_POINT", "ANSWERED_ONLY");
  // Another participant's open point does not count.
  await raised(h, h.identities.owner, fixture, { kind: "assessment-field", field: "summary" }, "Jane's own open point");
  await refusedUnchanged(h, fixture, () => sendBack(h, h.identities.riskOwner, fixture), 409, "SEND_BACK_NEEDS_OPEN_POINT", "ONLY_JANES_OPEN");
  // With an open point of their own: a round number that is not the open round's, and every malformed request.
  await raised(h, h.identities.riskOwner, fixture, { kind: "risk", riskId: fixture.riskIds[1] }, "A follow-up on the second risk");
  await refusedUnchanged(h, fixture, () => sendBack(h, h.identities.riskOwner, fixture, 2), 409, "ACCEPTANCE_ROUND_CHANGED", "ROUND_TWO");
  await refusedUnchanged(h, fixture, () => sendBack(h, h.identities.riskOwner, fixture, 1, { message: "m".repeat(2_001) }), 400, null, "MESSAGE_2001");
  await refusedUnchanged(h, fixture, () => sendBack(h, h.identities.riskOwner, fixture, 1, { message: SEND_BACK_MESSAGE, roundNumber: 1 }), 400, null, "EXTRA_KEY");
  await refusedUnchanged(h, fixture, () => sendBack(h, h.identities.riskOwner, fixture, 1, { message: 7 }), 400, null, "MESSAGE_NOT_TEXT");
  await refusedUnchanged(h, fixture, () => sendBack(h, h.identities.riskOwner, fixture, "one"), 400, null, "ROUND_NOT_A_NUMBER");
  await refusedUnchanged(h, fixture, () => sendBack(h, h.identities.riskOwner, fixture, 0), 400, null, "ROUND_ZERO");
  // After a recall no acceptance round is open.
  ok(await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/acceptance_rounds/1/recall`, { reason: "Reworking before the owners decide" }), 200, "RECALL");
  await refusedUnchanged(h, fixture, () => sendBack(h, h.identities.riskOwner, fixture), 409, "ACCEPTANCE_ROUND_NOT_OPEN", "AFTER_RECALL");

  // After release and close the assessment is read-only to everyone who may send back, ahead of the round checks.
  const released = await readyFixture(h);
  const tokens = await decideForReleaseAndClose(h, { assessmentDocumentId: released.assessmentId, analyst: h.identities.analyst, deciders: [{ identity: h.identities.riskOwner, documentId: h.users.riskOwner }] });
  await raised(h, h.identities.riskOwner, released, { kind: "risk-field", riskId: released.riskIds[0], field: "treatmentPlan" }, OWNER_POINT_REASON, tokens.roundNumber);
  ok(await send(h, h.identities.analyst, "POST", `${pointsPath(released.assessmentId)}/1/answers`, { outcome: "kept", body: "Kept as assessed.", expectedSequence: 0 }), 201, "ANSWER_BEFORE_RELEASE");
  ok(await send(h, h.identities.analyst, "POST", `${base(released.assessmentId)}/release`, tokens), 200, "RELEASE_AND_CLOSE");
  await refusedUnchanged(h, released, () => sendBack(h, h.identities.riskOwner, released, tokens.roundNumber), 409, "ASSESSMENT_NOT_MUTABLE", "AFTER_RELEASE");
  await refusedUnchanged(h, released, () => sendBack(h, h.identities.owner, released, tokens.roundNumber), 403, "SEND_BACK_NOT_PERMITTED", "JANE_AFTER_RELEASE");
  await refusedUnchanged(h, released, () => sendBack(h, h.identities.analyst, released, tokens.roundNumber), 403, "NOT_A_PARTICIPANT", "ANALYST_AFTER_RELEASE");
});

test("the executive approver named on a High risk sends back with an open point on that risk: the round is returned in the executive-approver part (D-11, D-22)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h, { risks: [{ residualLikelihood: "Likely", highestResidualConsequence: "Major", residualRating: "High", executiveApprover: h.users.executiveApprover }] });
  await raised(h, h.identities.executiveApprover, fixture, { kind: "risk", riskId: fixture.riskIds[0] }, "The residual rating understates the payroll exposure");
  const round = ok(await sendBack(h, h.identities.executiveApprover, fixture, 1, { message: "The High risk needs its rating revisited." }), 200, "APPROVER_SEND_BACK");
  assert.deepEqual([round.outcome, relationId(round.closedBy), round.closedByParts, round.outcomeReason],
    ["returned", h.users.executiveApprover, ["executive-approver"], "The High risk needs its rating revisited."], "THE_APPROVER'S_RETURN");
  const [stored] = await acceptanceRoundsOf(h, fixture.assessmentId);
  assert.deepEqual(stored.closedByParts, { schemaVersion: 1, parts: ["executive-approver"] }, "THE_APPROVER'S_STORED_PARTS");
});

/* Runs `action` while the round's Document Service update writes the close and then throws: a step after the close fails. */
async function withFailureAfterTheClose<T>(h: Harness, action: () => Promise<T>): Promise<{ result: T; closes: number }> {
  return h.withBackendFixture(async (backend) => {
    const service = (backend as unknown as { documents: (uid: string) => { update: (input: never) => Promise<Json> } }).documents(ROUND_UID);
    const original = service.update;
    let closes = 0;
    service.update = (async (input: never) => {
      await original.call(service, input);
      closes += 1;
      throw new Error("forced failure after the round close: infrastructure detail");
    }) as never;
    try {
      return { result: await action(), closes };
    } finally {
      service.update = original;
    }
  });
}

test("a forced failure after the round's close leaves the round open and nothing written, answers the bare 500, and the retry returns it (D-11; T-17.2-16)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  await ownerDecidesBoth(h, fixture);
  await ownerPoint(h, fixture);
  const before = await persistence(h, fixture);
  const failed = await withFailureAfterTheClose(h, () => sendBack(h, h.identities.riskOwner, fixture));
  assert.equal(failed.closes, 1, "THE_CLOSE_WAS_NOT_WRITTEN_BEFORE_THE_FAILURE");
  assert.equal(failed.result.status, 500, `FORCED_FAILURE: ${failed.result.status} ${failed.result.text}`);
  assert.doesNotMatch(failed.result.text, /infrastructure detail/u, "THE_FAILURE_DETAIL_LEAKED");
  assert.deepEqual(await persistence(h, fixture), before, "A_PARTIAL_SEND_BACK_PERSISTED");
  const [round] = await acceptanceRoundsOf(h, fixture.assessmentId);
  assert.deepEqual([round.closedAt ?? null, round.outcome ?? null], [null, null], "THE_ROUND_IS_STILL_OPEN");
  assert.equal(ok(await sendBack(h, h.identities.riskOwner, fixture), 200, "RETRY").outcome, "returned", "THE_RETRY_RETURNS_IT");
});

/*
 * Code review TS-05 (c): the order is proven, not inferred from timestamps. The harness's SQLite serialises every
 * transaction, so this seam (in this file only) parks the first act inside its lock, at its first count of the points,
 * sends the second act, proves it waits for the first, then lets the first go. Each order is run once, and its outcome is
 * the serialised one: no point is ever raised in a returned round.
 */
type ParkSeam = { reached: Promise<void>; release: () => void };

/* The first `operation` on `uid` after this call waits for `release`; every other one runs at once. */
async function withParkedRead<T>(h: Harness, uid: string, operation: "count" | "findMany", work: (seam: ParkSeam) => Promise<T>): Promise<T> {
  return h.withBackendFixture(async (backend) => {
    const service = (backend as unknown as { documents: (uid: string) => Record<string, (input: never) => Promise<unknown>> }).documents(uid);
    const original = service[operation];
    let arrive: () => void = () => undefined;
    let release: () => void = () => undefined;
    const reached = new Promise<void>((resolve) => { arrive = resolve; });
    const gate = new Promise<void>((resolve) => { release = resolve; });
    let armed = true;
    service[operation] = (async (input: never) => {
      if (armed) {
        armed = false;
        arrive();
        await gate;
      }
      return original.call(service, input);
    }) as never;
    try {
      return await work({ reached, release });
    } finally {
      release();
      service[operation] = original;
    }
  });
}

/* Parks `first` at its first count of the points, sends `second` while it waits, proves `second` waits, returns both. */
async function race(h: Harness, first: () => Promise<Reply>, second: () => Promise<Reply>, label: string): Promise<{ first: Reply; second: Reply; order: string[] }> {
  return withParkedRead(h, POINT_UID, "count", async (seam) => {
    const order: string[] = [];
    const one = first().then((reply) => { order.push("first"); return reply; });
    const early = one.then((reply) => { throw new Error(`${label}_FIRST_SETTLED_BEFORE_IT_WAS_PARKED: ${reply.status} ${reply.text}`); });
    early.catch(() => undefined);
    await Promise.race([seam.reached, early]);
    const two = second().then((reply) => { order.push("second"); return reply; });
    let settled = false;
    two.then(() => { settled = true; }, () => { settled = true; });
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    assert.equal(settled, false, `${label}_THE_SECOND_ACT_DID_NOT_WAIT_FOR_THE_FIRST'S_LOCK`);
    seam.release();
    const [firstReply, secondReply] = await Promise.all([one, two]);
    return { first: firstReply, second: secondReply, order };
  });
}

test("a raise and a send back at once are serialised, each order proven: a raise parked inside its lock lands before the round is returned; a send back parked inside its lock returns the round, and the raise is then 409 ACCEPTANCE_ROUND_NOT_OPEN; no point is ever raised in a returned round (D-05, D-11; T-17.2-16; TS-05)", async () => {
  const h = await harnessPromise;
  const janeRaise = (fixture: Fixture) => raise(h, h.identities.owner, fixture, { kind: "assessment-field", field: "summary" }, "Jane's point raised at the send back");

  // The raise first: it holds the lock, so the send back waits for it and then returns the round with both points in it.
  const raiseFirst = await openRoundFixture(h);
  await ownerPoint(h, raiseFirst);
  const raiseFirstRace = await race(h, () => janeRaise(raiseFirst), () => sendBack(h, h.identities.riskOwner, raiseFirst), "RAISE_FIRST");
  assert.deepEqual(raiseFirstRace.order, ["first", "second"], "RAISE_FIRST_ORDER");
  assert.equal(ok(raiseFirstRace.first, 201, "RAISE_FIRST_RAISE").number, 2, "RAISE_FIRST_POINT_NUMBER");
  assert.equal(ok(raiseFirstRace.second, 200, "RAISE_FIRST_SEND_BACK").outcome, "returned", "RAISE_FIRST_RETURNED");
  const [returnedAfter] = await acceptanceRoundsOf(h, raiseFirst.assessmentId);
  const pointsBefore = await pointsOf(h, raiseFirst.assessmentId);
  assert.deepEqual(pointsBefore.map((point) => [point.number, point.round]), [[1, 1], [2, 1]], "RAISE_FIRST_POINTS");
  for (const point of pointsBefore) {
    assert.ok(Date.parse(String(point.raisedAt)) <= Date.parse(String(returnedAfter.closedAt)), `RAISE_FIRST_RAISED_BEFORE_THE_CLOSE_${String(point.number)}`);
  }

  // The send back first: it holds the lock, so the raise waits, then finds the round returned and raises nothing.
  const sendBackFirst = await openRoundFixture(h);
  await ownerPoint(h, sendBackFirst);
  const returned = await race(h, () => sendBack(h, h.identities.riskOwner, sendBackFirst), () => janeRaise(sendBackFirst), "SEND_BACK_FIRST");
  assert.deepEqual(returned.order, ["first", "second"], "SEND_BACK_FIRST_ORDER");
  assert.equal(ok(returned.first, 200, "SEND_BACK_FIRST_SEND_BACK").outcome, "returned", "SEND_BACK_FIRST_RETURNED");
  refused(returned.second, 409, "ACCEPTANCE_ROUND_NOT_OPEN", "SEND_BACK_FIRST_RAISE");
  assert.deepEqual((await pointsOf(h, sendBackFirst.assessmentId)).map((point) => point.number), [1], "SEND_BACK_FIRST_NO_POINT_IN_A_RETURNED_ROUND");
});

test("a former risk owner renamed off their risks after raising gets the missing assessment's 404 on send back, the body a fabricated id's, with persistence deep-equal (TS-04; D-19; G-12)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  await ownerPoint(h, fixture);
  for (const riskId of fixture.riskIds) await h.setRiskOwnerFixture(riskId, h.users.executiveApprover);
  const reply = await refusedUnchanged(h, fixture, () => sendBack(h, h.identities.riskOwner, fixture), 404, null, "FORMER_OWNER_SEND_BACK");
  const fabricated = await send(h, h.identities.riskOwner, "POST", returnPath("e2emissingrecord00000000", 1), { message: SEND_BACK_MESSAGE });
  assert.deepEqual([reply.status, JSON.parse(reply.text)], [fabricated.status, JSON.parse(fabricated.text)], "FORMER_OWNER_SEND_BACK_READS_AS_MISSING");
  const [round] = await acceptanceRoundsOf(h, fixture.assessmentId);
  assert.deepEqual([round.closedAt ?? null, round.outcome ?? null], [null, null], "THE_ROUND_IS_STILL_OPEN");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Task 3: recall on the shared path, and round 2 after a return
 * ------------------------------------------------------------------------------------------------------------------- */

test("recall keeps its own 500-character bound on the shared path now that the round takes 2,000: 501 characters is 400 with the round still open and nothing written, 500 closes it recalled with all 500 stored and no sender's parts (ruling 13; 17.1 D-25)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  const recallPath = `${base(fixture.assessmentId)}/acceptance_rounds/1/recall`;
  await refusedUnchanged(h, fixture, () => send(h, h.identities.analyst, "POST", recallPath, { reason: "r".repeat(501) }), 400, null, "RECALL_501");
  const [open] = await acceptanceRoundsOf(h, fixture.assessmentId);
  assert.deepEqual([open.closedAt ?? null, open.outcome ?? null], [null, null], "THE_ROUND_STAYS_OPEN");
  const reason = "r".repeat(500);
  const round = ok(await send(h, h.identities.analyst, "POST", recallPath, { reason }), 200, "RECALL_500");
  assert.deepEqual([round.outcome, round.outcomeReason, round.closedByParts, relationId(round.closedBy)], ["recalled", reason, null, h.users.analyst], "THE_RECALLED_ROUND");
  const [stored] = await acceptanceRoundsOf(h, fixture.assessmentId);
  assert.deepEqual([stored.outcome, (stored.outcomeReason as string).length, stored.closedByParts ?? null], ["recalled", 500, null], "THE_STORED_RECALL");
  // The participants are told of the recall on the shared path, as 17.1 told them.
  const told = (await notificationsOn(h, fixture.requestId)).filter((row) => row.kind === "acceptance-round-recalled").map((row) => row.recipient);
  assert.deepEqual([...told].sort(), [h.users.owner, h.users.riskOwner].sort(), "EACH_PARTICIPANT_IS_TOLD_OF_THE_RECALL");
});

test("after the risk owner's return the analyst answers the point changed, edits the treated risk's plan, marks the assessment reviewed and submits: round 2 opens, the edited risk's decision is voided risk-changed in round 2, the unchanged risk's decision and Jane's stand (D-11, D-14; 17.1 D-38)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h, { risks: [{}, {}, { riskOwner: h.users.owner }] });
  const [editedRisk, unchangedRisk, janeRisk] = fixture.riskIds;
  const decide = (riskId: string) => ({ riskId, roundNumber: 1, act: "decide", choice: "Accept", rationale: "Within appetite for this quarter." });
  ok(await send(h, h.identities.riskOwner, "POST", `${base(fixture.assessmentId)}/risk_decisions`, { items: [decide(editedRisk), decide(unchangedRisk)] }), 200, "OWNER_DECIDES");
  ok(await send(h, h.identities.owner, "POST", `${base(fixture.assessmentId)}/risk_decisions`, { items: [decide(janeRisk)] }), 200, "JANE_DECIDES");
  const decided = (await decisionRowsOf(h, fixture.assessmentId)).filter((row) => row.act === "decide");
  const decisionOn = (riskId: string) => decided.find((row) => row.risk === riskId)?.documentId as string;
  assert.equal(decided.length, 3, "THREE_DECISIONS");
  await ownerPoint(h, fixture);
  assert.equal(ok(await sendBack(h, h.identities.riskOwner, fixture), 200, "SEND_BACK").outcome, "returned");

  const answered = ok(await send(h, h.identities.analyst, "POST", `${pointsPath(fixture.assessmentId)}/1/answers`, {
    outcome: "changed", body: "Payroll Operations now implements the signing with the bank's tool.", expectedSequence: 0,
  }), 201, "ANSWER_CHANGED");
  assert.equal(answered.answerOutcome, "changed");
  const edited = await send(h, h.identities.analyst, "PATCH", `/api/v1/risks/${editedRisk}`, { treatmentPlan: "Payroll Operations implements the signing with the bank's tool." });
  assert.equal(edited.status, 200, `RISK_EDIT: ${edited.text}`);
  ok(await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/review`, {}), 200, "MARK_REVIEWED");
  const round2 = ok(await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/acceptance_rounds`, {}), 201, "SUBMIT_ROUND_2");
  assert.equal(round2.number, 2, "ROUND_TWO_OPENS");

  const rows = await decisionRowsOf(h, fixture.assessmentId);
  const voids = rows.filter((row) => row.act === "void");
  assert.equal(voids.length, 1, "ONE_VOID_ROW");
  assert.deepEqual([voids[0].risk, voids[0].voids, voids[0].voidCause, voids[0].voidRoundNumber, voids[0].round],
    [editedRisk, [decisionOn(editedRisk)], "risk-changed", 2, 2], "THE_EDITED_RISK'S_DECISION_IS_VOIDED");
  assert.deepEqual(await acceptanceStatesOf(h, fixture.riskIds), ["awaiting-owner", "decided", "decided"], "ONLY_THE_EDITED_RISK_AWAITS_AGAIN");
  assert.deepEqual((await acceptanceRoundsOf(h, fixture.assessmentId)).map((round) => [round.number, round.outcome ?? null]), [[1, "returned"], [2, null]], "THE_ROUNDS");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * 17.2-06 Task 1: an unanswered point holds back Mark reviewed and submission (D-12; ASSESS-26 criterion 2; SC2)
 * ------------------------------------------------------------------------------------------------------------------- */

/* The analyst detail's submission readiness, as served. */
async function submissionReadinessOf(h: Harness, assessmentId: string): Promise<{ ready: boolean; requirements: Json[] }> {
  const detail = ok(await send(h, h.identities.analyst, "GET", base(assessmentId)), 200, "ANALYST_DETAIL");
  return detail.submissionReadiness as { ready: boolean; requirements: Json[] };
}

test("after a return with point 1 open and point 2 answered, Mark reviewed answers REVIEW_NOT_READY and submission SUBMISSION_NOT_READY with contestPointsAnswered until point 1 is answered; then only the review waits, and after Mark reviewed round 2 opens (D-12; ASSESS-26 criterion 2; SC2)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  const one = await ownerPoint(h, fixture);
  const two = await raised(h, h.identities.owner, fixture, { kind: "assessment-field", field: "summary" }, "Which bank tool does the summary mean?");
  assert.deepEqual([one.number, two.number], [1, 2], "TWO_POINTS");
  ok(await send(h, h.identities.analyst, "POST", `${pointsPath(fixture.assessmentId)}/2/answers`, { outcome: "kept", body: "The summary means the bank's own signing tool.", expectedSequence: 0 }), 201, "ANSWER_POINT_2");
  assert.equal(ok(await sendBack(h, h.identities.riskOwner, fixture), 200, "SEND_BACK").outcome, "returned");
  const targetLabel = (one.target as Json).label;
  assert.ok(typeof targetLabel === "string" && targetLabel.length > 0, "POINT_1_HAS_A_TARGET_LABEL");
  const contestPoints = [{ number: 1, targetLabel }];

  // The analyst detail lists the open point right before the review, and the answered one not at all.
  const readiness = await submissionReadinessOf(h, fixture.assessmentId);
  assert.equal(readiness.ready, false, "NOT_READY_WITH_AN_OPEN_POINT");
  const keys = readiness.requirements.map((requirement) => requirement.key);
  assert.equal(keys.indexOf("contestPointsAnswered") + 1, keys.indexOf("reviewCurrent"), "CONTEST_ITEM_RIGHT_BEFORE_REVIEW_CURRENT");
  assert.deepEqual(readiness.requirements.find((requirement) => requirement.key === "contestPointsAnswered"), {
    scope: "assessment", key: "contestPointsAnswered", label: "Every contest point answered", follows: null, state: "outstanding", destination: "contest-points", contestPoints,
  }, "THE_SERVED_CONTEST_ITEM");

  // Mark reviewed waits for the answer, and so does submission; neither writes anything.
  const review = await refusedUnchanged(h, fixture, () => send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/review`, {}), 409, "REVIEW_NOT_READY", "MARK_REVIEWED_WITH_AN_OPEN_POINT");
  assert.deepEqual(review.details?.outstanding, [{ scope: "assessment", key: "contestPointsAnswered", contestPoints }], "REVIEW_OUTSTANDING");
  const submit = await refusedUnchanged(h, fixture, () => send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/acceptance_rounds`, {}), 409, "SUBMISSION_NOT_READY", "SUBMIT_WITH_AN_OPEN_POINT");
  assert.deepEqual(submit.details?.outstanding, [{ scope: "assessment", key: "contestPointsAnswered", contestPoints }, { scope: "assessment", key: "reviewCurrent" }], "SUBMIT_OUTSTANDING");

  // The answer alone never makes the review current: the order is answer, mark reviewed, submit.
  ok(await send(h, h.identities.analyst, "POST", `${pointsPath(fixture.assessmentId)}/1/answers`, { outcome: "changed", body: "Payroll Operations now implements the signing.", expectedSequence: 0 }), 201, "ANSWER_POINT_1");
  const answered = await submissionReadinessOf(h, fixture.assessmentId);
  assert.deepEqual(answered.requirements.find((requirement) => requirement.key === "contestPointsAnswered"),
    { scope: "assessment", key: "contestPointsAnswered", label: "Every contest point answered", follows: null, state: "met", destination: "contest-points" }, "MET_ONCE_ANSWERED");
  const onlyReview = await refusedUnchanged(h, fixture, () => send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/acceptance_rounds`, {}), 409, "SUBMISSION_NOT_READY", "SUBMIT_BEFORE_MARK_REVIEWED");
  assert.deepEqual(onlyReview.details?.outstanding, [{ scope: "assessment", key: "reviewCurrent" }], "ONLY_THE_REVIEW_WAITS");
  ok(await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/review`, {}), 200, "MARK_REVIEWED");
  assert.equal(ok(await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/acceptance_rounds`, {}), 201, "SUBMIT_ROUND_2").number, 2, "ROUND_TWO_OPENS");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * 17.2-06 Task 2: release and close is refused while any contest point is open, re-checked in its transaction (D-12;
 * COLLAB-04 criterion 4; SC2; record 3's amended step 7)
 * ------------------------------------------------------------------------------------------------------------------- */

const releasePath = (assessmentId: string) => `${base(assessmentId)}/release`;

/* The analyst detail's release-and-close readiness, as served. */
async function releaseReadinessOf(h: Harness, assessmentId: string): Promise<{ ready: boolean; requirements: Json[] }> {
  const detail = ok(await send(h, h.identities.analyst, "GET", base(assessmentId)), 200, "ANALYST_DETAIL");
  return detail.releaseReadiness as { ready: boolean; requirements: Json[] };
}

/* The release-and-close tokens the analyst page reads: the open round and its newest decision. */
async function releaseTokensOf(h: Harness, assessmentId: string): Promise<{ roundNumber: number; lastDecisionId: string }> {
  const detail = ok(await send(h, h.identities.analyst, "GET", base(assessmentId)), 200, "ANALYST_DETAIL");
  const round = detail.acceptanceRound as Json;
  return { roundNumber: (round.current as Json).number as number, lastDecisionId: round.lastDecisionId as string };
}

const answerPoint = async (h: Harness, fixture: Fixture, number: number, outcome: "changed" | "kept", label: string): Promise<void> => {
  ok(await send(h, h.identities.analyst, "POST", `${pointsPath(fixture.assessmentId)}/${number}/answers`, { outcome, body: `Answered ${outcome} for point ${number}.`, expectedSequence: 0 }), 201, label);
};

test("with round 2 open and every risk decided, Jane's open point 3 refuses release and close 409 RELEASE_NOT_READY with details.contestPoints [{ number: 3 }] and persistence deep-equal; once it is answered kept and left unresolved, release and close succeeds (D-12; COLLAB-04 criterion 4; SC2)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  await ownerPoint(h, fixture);
  await raised(h, h.identities.owner, fixture, { kind: "assessment-field", field: "summary" }, "Which bank tool does the summary mean?");
  await answerPoint(h, fixture, 2, "kept", "ANSWER_POINT_2");
  assert.equal(ok(await sendBack(h, h.identities.riskOwner, fixture), 200, "SEND_BACK").outcome, "returned");
  await answerPoint(h, fixture, 1, "changed", "ANSWER_POINT_1");
  const tokens = await decideForReleaseAndClose(h, { assessmentDocumentId: fixture.assessmentId, analyst: h.identities.analyst, deciders: [{ identity: h.identities.riskOwner, documentId: h.users.riskOwner }] });
  assert.equal(tokens.roundNumber, 2, "ROUND_TWO_DECIDED");
  // Before the point, every requirement is met, the contest item among them.
  const ready = await releaseReadinessOf(h, fixture.assessmentId);
  assert.equal(ready.ready, true, "READY_BEFORE_THE_POINT");
  assert.deepEqual(ready.requirements.filter((requirement) => requirement.scope === "assessment").map((requirement) => [requirement.key, requirement.state]),
    [["acceptanceRoundOpen", "met"], ["noResponseRoundOpen", "met"], ["responsesDecided", "met"], ["noContestPointOpen", "met"]], "THE_RELEASE_ASSESSMENT_ROWS");

  const three = await raised(h, h.identities.owner, fixture, { kind: "assessment-field", field: "overallRating" }, "Is Moderate right for the payroll exposure?", 2);
  assert.equal(three.number, 3, "POINT_3");
  const blocked = await releaseReadinessOf(h, fixture.assessmentId);
  assert.equal(blocked.ready, false, "NOT_READY_WITH_POINT_3_OPEN");
  assert.deepEqual(blocked.requirements.find((requirement) => requirement.key === "noContestPointOpen"), {
    scope: "assessment", key: "noContestPointOpen", label: "No contest point open", follows: null, state: "outstanding", destination: "contest-points",
    contestPoints: [{ number: 3, targetLabel: (three.target as Json).label }],
  }, "THE_SERVED_RELEASE_CONTEST_ITEM");
  const refusal = await refusedUnchanged(h, fixture, () => send(h, h.identities.analyst, "POST", releasePath(fixture.assessmentId), tokens), 409, "RELEASE_NOT_READY", "RELEASE_WITH_POINT_3_OPEN");
  assert.deepEqual(refusal.details, { reason: "RELEASE_NOT_READY", outstanding: ["noContestPointOpen"], risks: [], contestPoints: [{ number: 3 }] }, "THE_RELEASE_REFUSAL");

  // An answered point that is not resolved never blocks.
  await answerPoint(h, fixture, 3, "kept", "ANSWER_POINT_3");
  assert.equal((await releaseReadinessOf(h, fixture.assessmentId)).ready, true, "READY_ONCE_ANSWERED");
  ok(await send(h, h.identities.analyst, "POST", releasePath(fixture.assessmentId), tokens), 200, "RELEASE_AND_CLOSE");
  assert.equal((await storedAssessment(h, fixture.assessmentId)).assessmentStatus, "approved", "RELEASED");
  const statuses = (await pointsOf(h, fixture.assessmentId)).map((point) => [point.number, point.status]);
  assert.deepEqual(statuses, [[1, "answered"], [2, "answered"], [3, "answered"]], "NO_POINT_WAS_RESOLVED");
});

test("a point left open from a recalled round blocks release and close in the next round until it is answered, and a stored point whose snapshot cannot be read blocks without failing the read (D-12; 17.2-02 decision 12)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  await ownerPoint(h, fixture);
  await answerPoint(h, fixture, 1, "kept", "ANSWER_POINT_1");
  ok(await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/acceptance_rounds/1/recall`, { reason: "Reworking before the owners decide" }), 200, "RECALL");
  const tokens = await decideForReleaseAndClose(h, { assessmentDocumentId: fixture.assessmentId, analyst: h.identities.analyst, deciders: [{ identity: h.identities.riskOwner, documentId: h.users.riskOwner }] });
  assert.equal(tokens.roundNumber, 2, "ROUND_TWO_DECIDED");

  // A point of recalled round 1 that is open in round 2: the stored state no act can reach, written as a fixture.
  const [round1] = await acceptanceRoundsOf(h, fixture.assessmentId);
  const [stored1] = await pointsOf(h, fixture.assessmentId);
  const point = (number: number, targetSnapshot: unknown) => h.createFixtureDocument(POINT_UID, {
    assessment: fixture.assessmentId, round: round1.documentId, number, raisedBy: h.users.riskOwner, raiserParts: stored1.raiserParts,
    raisedAt: stored1.raisedAt, targetKind: stored1.targetKind, targetField: stored1.targetField, risk: fixture.riskIds[0], targetSnapshot,
    reason: `A round 1 point left open (${number})`, status: "open",
  });
  await point(2, stored1.targetSnapshot);
  const label = (ok(await send(h, h.identities.analyst, "GET", `${pointsPath(fixture.assessmentId)}/2`), 200, "POINT_2_READ").target as Json).label;
  assert.ok(typeof label === "string" && label.length > 0, "POINT_2_LABEL");
  assert.deepEqual((await releaseReadinessOf(h, fixture.assessmentId)).requirements.find((requirement) => requirement.key === "noContestPointOpen"), {
    scope: "assessment", key: "noContestPointOpen", label: "No contest point open", follows: null, state: "outstanding", destination: "contest-points", contestPoints: [{ number: 2, targetLabel: label }],
  }, "THE_RECALLED_ROUND'S_POINT_IS_LISTED");
  const refusal = await refusedUnchanged(h, fixture, () => send(h, h.identities.analyst, "POST", releasePath(fixture.assessmentId), tokens), 409, "RELEASE_NOT_READY", "RELEASE_WITH_A_RECALLED_ROUND'S_POINT");
  assert.deepEqual(refusal.details?.contestPoints, [{ number: 2 }], "THE_RECALLED_ROUND'S_POINT_REFUSES");

  // Decision 12: a point whose stored snapshot the closed parser refuses blocks by number, and is left out of the list.
  await point(3, { schemaVersion: 99 });
  const unreadable = await releaseReadinessOf(h, fixture.assessmentId);
  assert.deepEqual(unreadable.requirements.find((requirement) => requirement.key === "noContestPointOpen")?.contestPoints, [{ number: 2, targetLabel: label }], "THE_UNREADABLE_POINT_IS_LEFT_OUT");
  const submission = (ok(await send(h, h.identities.analyst, "GET", base(fixture.assessmentId)), 200, "ANALYST_DETAIL_WITH_AN_UNREADABLE_POINT").submissionReadiness as Json).requirements as Json[];
  assert.equal(submission.find((requirement) => requirement.key === "contestPointsAnswered")?.state, "outstanding", "THE_UNREADABLE_POINT_BLOCKS_SUBMISSION");
  const both = await refusedUnchanged(h, fixture, () => send(h, h.identities.analyst, "POST", releasePath(fixture.assessmentId), tokens), 409, "RELEASE_NOT_READY", "RELEASE_WITH_AN_UNREADABLE_POINT");
  assert.deepEqual(both.details?.contestPoints, [{ number: 2 }, { number: 3 }], "THE_UNREADABLE_POINT_REFUSES_BY_NUMBER");
});

test("a point left open from a recalled round blocks release until answered: answering both points lets release and close through (D-12)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  await ownerPoint(h, fixture);
  await answerPoint(h, fixture, 1, "kept", "ANSWER_POINT_1");
  ok(await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/acceptance_rounds/1/recall`, { reason: "Reworking before the owners decide" }), 200, "RECALL");
  const tokens = await decideForReleaseAndClose(h, { assessmentDocumentId: fixture.assessmentId, analyst: h.identities.analyst, deciders: [{ identity: h.identities.riskOwner, documentId: h.users.riskOwner }] });
  const [round1] = await acceptanceRoundsOf(h, fixture.assessmentId);
  const [stored1] = await pointsOf(h, fixture.assessmentId);
  await h.createFixtureDocument(POINT_UID, {
    assessment: fixture.assessmentId, round: round1.documentId, number: 2, raisedBy: h.users.riskOwner, raiserParts: stored1.raiserParts,
    raisedAt: stored1.raisedAt, targetKind: stored1.targetKind, targetField: stored1.targetField, risk: fixture.riskIds[0], targetSnapshot: stored1.targetSnapshot,
    reason: "A round 1 point left open", status: "open",
  });
  await refusedUnchanged(h, fixture, () => send(h, h.identities.analyst, "POST", releasePath(fixture.assessmentId), tokens), 409, "RELEASE_NOT_READY", "RELEASE_BEFORE_THE_ANSWER");
  await answerPoint(h, fixture, 2, "kept", "ANSWER_POINT_2");
  ok(await send(h, h.identities.analyst, "POST", releasePath(fixture.assessmentId), tokens), 200, "RELEASE_AFTER_THE_ANSWER");
  assert.equal((await storedAssessment(h, fixture.assessmentId)).assessmentStatus, "approved", "RELEASED_AFTER_THE_ANSWER");
});

/*
 * Both acts are sent at once and the outcome is asserted whichever runs first: the assessment's serialisation orders
 * them and release reads the points inside its transaction, so a point is never raised in a released assessment and no
 * assessment is released past an open point.
 */
test("a raise and a release and close sent at once are serialised: the release lands and the raise is 409 ASSESSMENT_NOT_MUTABLE, or the raise lands and the release is 409 RELEASE_NOT_READY (D-05, D-12; T-17.2-19)", async () => {
  const h = await harnessPromise;
  const fixture = await readyFixture(h);
  const tokens = await decideForReleaseAndClose(h, { assessmentDocumentId: fixture.assessmentId, analyst: h.identities.analyst, deciders: [{ identity: h.identities.riskOwner, documentId: h.users.riskOwner }] });
  const [raisedReply, releaseReply] = await Promise.all([
    raise(h, h.identities.owner, fixture, { kind: "assessment-field", field: "summary" }, "Jane's point raised at the release", tokens.roundNumber),
    send(h, h.identities.analyst, "POST", releasePath(fixture.assessmentId), tokens),
  ]);
  const points = await pointsOf(h, fixture.assessmentId);
  if (releaseReply.status === 200) {
    assert.equal(raisedReply.status, 409, `RACE_RAISE_AFTER_RELEASE: ${raisedReply.text}`);
    assert.equal(raisedReply.reason, "ASSESSMENT_NOT_MUTABLE", `RACE_RAISE_REASON: ${raisedReply.text}`);
    assert.equal(points.length, 0, "A_POINT_WAS_RAISED_IN_A_RELEASED_ASSESSMENT");
  } else {
    assert.equal(raisedReply.status, 201, `RACE_RAISE: ${raisedReply.status} ${raisedReply.text}`);
    assert.equal(releaseReply.status, 409, `RACE_RELEASE: ${releaseReply.status} ${releaseReply.text}`);
    assert.equal(releaseReply.reason, "RELEASE_NOT_READY", `RACE_RELEASE_REASON: ${releaseReply.text}`);
    assert.deepEqual(releaseReply.details?.contestPoints, [{ number: 1 }], "RACE_RELEASE_NAMES_THE_POINT");
    assert.equal(points.length, 1, "RACE_ONE_POINT");
    assert.equal((await storedAssessment(h, fixture.assessmentId)).assessmentStatus, "in-review", "RELEASED_PAST_AN_OPEN_POINT");
  }
});

/* ---------------------------------------------------------------------------------------------------------------------
 * BR-04 (17.2-REVIEW.md): an assessment whose request link is gone, a state only stored data reaches
 * ------------------------------------------------------------------------------------------------------------------- */

test("BR-04: on an assessment whose request link is gone, send back answers a caller who may not read it the missing assessment's 404 body and a human Security Analyst 409 ASSESSMENT_RECORD_UNAVAILABLE, never a 500, with persistence deep-equal", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  await ownerPoint(h, fixture);
  await h.withBackendFixture(async (backend) => {
    await (backend as unknown as { documents: (uid: string) => { update: (query: { documentId: string; data: Json }) => Promise<Json> } })
      .documents(ASSESSMENT_UID).update({ documentId: fixture.assessmentId, data: { assessmentRequest: null } });
  });
  for (const [who, identity] of [["RISK_OWNER", h.identities.riskOwner], ["MAYA", h.identities.otherRequestor], ["JANE", h.identities.owner]] as const) {
    const reply = await refusedUnchanged(h, fixture, () => sendBack(h, identity, fixture), 404, null, `${who}_SEND_BACK`);
    const fabricated = await send(h, identity, "POST", returnPath("e2emissingrecord00000000", 1), { message: SEND_BACK_MESSAGE });
    assert.equal(fabricated.status, 404, `${who}_FABRICATED_STATUS`);
    assert.deepEqual(JSON.parse(reply.text), JSON.parse(fabricated.text), `${who}_SEND_BACK_READS_AS_MISSING`);
  }
  await refusedUnchanged(h, fixture, () => sendBack(h, h.identities.analyst, fixture), 409, "ASSESSMENT_RECORD_UNAVAILABLE", "ANALYST_SEND_BACK");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Phase 21 ruling 9 (21-05; F-B9; R-08-37): send back takes the request's lock first, as every other act does
 * ------------------------------------------------------------------------------------------------------------------- */

test("ruling 9: send back asks for the request's lock before anything is written and does not settle while it is held; let in, it answers 200 with the round returned", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  await ownerPoint(h, fixture);
  // The harness holds the request lock's door (request-lock.js from the mounted dist build, as the running instance
  // loads it): the first call for this request waits there, holding nothing, until it is let in.
  await h.withHeldRequestLock(fixture.requestId, async (lock) => {
    let settled = false;
    const pending = sendBack(h, h.identities.riskOwner, fixture).finally(() => { settled = true; });
    const reached = await Promise.race([
      lock.atDoor.then(() => true),
      new Promise<boolean>((resolve) => { setTimeout(() => resolve(false), 15_000); }),
    ]);
    assert.equal(reached, true, "SEND_BACK_NEVER_ASKED_FOR_THE_REQUEST_LOCK");
    await new Promise((resolve) => { setTimeout(resolve, 300); });
    assert.equal(settled, false, "SEND_BACK_SETTLED_WHILE_THE_REQUEST_LOCK_WAS_HELD");
    const [waiting] = await acceptanceRoundsOf(h, fixture.assessmentId);
    assert.equal(waiting.closedAt ?? null, null, "THE_ROUND_CLOSED_BEFORE_THE_REQUEST_LOCK");
    lock.admitFirst();
    const reply = await pending;
    assert.equal(ok(reply, 200, "SEND_BACK_AFTER_THE_LOCK").outcome, "returned", "RETURNED_AFTER_THE_LOCK");
  });
  const [round] = await acceptanceRoundsOf(h, fixture.assessmentId);
  assert.deepEqual([round.outcome, round.closedBy], ["returned", h.users.riskOwner], "THE_ROUND_RETURNED_BY_THE_RISK_OWNER");
});

test("ruling 9: a send back while the assessment moves to another request under the lock is 409 ASSESSMENT_CHANGED with nothing written, and the move rolls back with it", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  await ownerPoint(h, fixture);
  sequence += 1;
  const elsewhere = await h.createFixtureDocument(REQUEST_UID, {
    requestNumber: `REQ-RETURN-MOVED-${sequence}`, title: `Send-back request elsewhere ${sequence}`, requestStatus: "under-review",
    requestor: h.users.owner, assignedAnalyst: h.users.analyst,
  });
  const before = await persistence(h, fixture);
  const moved = await withAssessmentMovedUnderTheLock(h, { assessmentId: fixture.assessmentId, toRequestId: elsewhere }, () => sendBack(h, h.identities.riskOwner, fixture));
  assert.equal(moved.moved, true, "THE_SEND_BACK_WAS_NOT_MOVED");
  refused(moved.result, 409, "ASSESSMENT_CHANGED", "MOVED_SEND_BACK");
  assert.deepEqual(await persistence(h, fixture), before, "A_MOVED_SEND_BACK_WROTE");
  assert.equal(relationId((await h.getAssessment(fixture.assessmentId))?.assessmentRequest), fixture.requestId, "THE_SEND_BACK'S_MOVE_WAS_NOT_ROLLED_BACK");
});
