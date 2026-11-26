import assert from "node:assert/strict";
import test, { after } from "node:test";

import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 17.2 contest notifications on a mounted Strapi (D-11, D-17, D-18; NOTIFY-04 criteria 1 to 3; SC4;
 * docs/contract-gaps/phase-17.2-contest-points.md "Notifications" and phase-19.1-notifications.md's Phase 17.2
 * amendment). Four kinds go through Phase 19.1's service in each act's own transaction, one per recipient and never to
 * the actor, the service identity or an inactive user: a raise tells the assigned analyst, an answer the raiser every
 * time, a reply the raiser, the assigned analyst and every analyst who answered, and a send back the assigned analyst
 * and every other participant. Facts hold ids and numbers only; each notification is worded and linked at read time,
 * read when its reader acts on the point, and readable only while its reader may read the assessment.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const NOTIFICATION_UID = "api::csrm-notification.csrm-notification";

type Json = Record<string, unknown>;
type Documents = { findMany: (input: Json) => Promise<Json[]> };
type Harness = AuthorizationHttpHarness;
type Fixture = { requestId: string; assessmentId: string; assessmentNumber: string; requestTitle: string; riskIds: string[] };
type Reply = { status: number; data: Json | null; meta: Json | null; text: string };
type StoredNotification = { id: string; kind: string; recipient: string | null; part: string; facts: Json; read: boolean };

const documents = (backend: unknown, uid: string): Documents => (backend as { documents: (uid: string) => Documents }).documents(uid);

function json(method: string, body?: unknown): RequestInit {
  return body === undefined ? { method } : { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}

function relationId(value: unknown): string | null {
  return typeof value === "object" && value !== null && typeof (value as Json).documentId === "string" ? (value as Json).documentId as string : null;
}

async function send(h: Harness, identity: string, method: string, path: string, body?: unknown): Promise<Reply> {
  const response = await h.request({ path, identity, init: json(method, body) });
  const text = await response.text();
  let parsed: { data?: Json | null; meta?: Json } | null = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }
  return { status: response.status, data: parsed?.data ?? null, meta: parsed?.meta ?? null, text };
}

function ok(reply: Reply, status: number, label: string): Json {
  assert.equal(reply.status, status, `${label}: ${reply.status} ${reply.text}`);
  assert.ok(reply.data, `${label}_NO_DATA`);
  return reply.data;
}

const base = (assessmentId: string) => `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}`;
const pointsPath = (assessmentId: string) => `${base(assessmentId)}/contest_points`;
const pointPath = (assessmentId: string, pointNumber: number) => `${pointsPath(assessmentId)}/${pointNumber}`;

let sequence = 0;

/*
 * An assessment of its own on Jane's request, assigned to Bob, reviewed and ready to submit, with two active Moderate
 * Risks owned by the risk owner (so Jane, the Requestor, owns none), each with a recommended Accept, a treatment plan
 * and no executive approver; then acceptance round 1 opened by Bob.
 */
async function openRoundFixture(h: Harness): Promise<Fixture> {
  sequence += 1;
  const number = String(sequence).padStart(3, "0");
  const requestTitle = `Contest notification request ${number}`;
  const assessmentNumber = `ASM-2026-CNT${number}`;
  const requestId = await h.createFixtureDocument(REQUEST_UID, {
    requestNumber: `REQ-CNOTE-${number}`, title: requestTitle, requestStatus: "under-review",
    requestor: h.users.owner, assignedAnalyst: h.users.analyst,
  });
  const assessmentId = await h.createFixtureDocument(ASSESSMENT_UID, {
    assessmentNumber, assessmentStatus: "in-review", assessmentRequest: requestId,
    summary: "The contest notification fixture's summary", overallRating: "Moderate", overallRiskRationale: "Two moderate risks, within appetite",
    reviewedBy: h.users.analyst, reviewedAt: "2026-11-09T00:00:00.000Z",
  });
  const riskIds: string[] = [];
  for (let index = 0; index < 2; index += 1) {
    riskIds.push(await h.createRiskRegisterFixture(assessmentId, {
      riskNumber: `RSK-CNT-${number}-${index + 1}`, riskStatement: `Contest notification fixture risk ${number}-${index + 1}`,
      issueStatement: `Issue ${index + 1}`, residualRatingRationale: `Residual rationale ${index + 1}`,
      inherentLikelihood: "Likely", highestInherentConsequence: "Major", inherentRating: "High",
      residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRating: "Moderate",
      riskOwner: h.users.riskOwner, treatmentAction: "Accept", treatmentPlan: `Accept the residual risk within appetite (${index + 1}).`,
    }));
  }
  const submitted = await send(h, h.identities.analyst, "POST", `${base(assessmentId)}/acceptance_rounds`, {});
  assert.equal(submitted.status, 201, `SUBMIT: ${submitted.status} ${submitted.text}`);
  return { requestId, assessmentId, assessmentNumber, requestTitle, riskIds };
}

async function raised(h: Harness, identity: string, fixture: Fixture, target: Json, reason: string, roundNumber = 1): Promise<Json> {
  return ok(await send(h, identity, "POST", pointsPath(fixture.assessmentId), { roundNumber, target, reason }), 201, "RAISE");
}

/* Every notification stored about the request, oldest first, each relation as its documentId. */
async function notificationsOn(h: Harness, requestId: string): Promise<StoredNotification[]> {
  const rows = await h.withBackendFixture(async (backend) => documents(backend, NOTIFICATION_UID).findMany({
    filters: { assessmentRequest: { documentId: { $eq: requestId } } },
    populate: { recipient: { fields: ["documentId"] } },
    sort: ["id:asc"],
  }));
  return rows.map((row) => ({
    id: String(row.documentId),
    kind: String(row.kind),
    recipient: relationId(row.recipient),
    part: String(row.recipientPart),
    facts: (typeof row.facts === "string" ? JSON.parse(row.facts) : row.facts) as Json,
    read: row.readAt !== null && row.readAt !== undefined,
  }));
}

/* The stored notifications of `kinds`, as `[kind, recipient, part]`, oldest first. */
function toldOf(rows: readonly StoredNotification[], kinds: readonly string[]): Array<[string, string | null, string]> {
  return rows.filter((row) => kinds.includes(row.kind)).map((row) => [row.kind, row.recipient, row.part]);
}

/* The caller's own first page of notifications, as the list operation words and links them. */
async function listOf(h: Harness, identity: string): Promise<{ items: Json[]; unread: number; total: number }> {
  const reply = await send(h, identity, "GET", "/api/v1/notifications?pageSize=50");
  assert.equal(reply.status, 200, `LIST: ${reply.status} ${reply.text}`);
  const meta = reply.meta as { unread: number; pagination: { total: number } };
  return { items: reply.data as unknown as Json[], unread: meta.unread, total: meta.pagination.total };
}

const CONTEST_KINDS = ["contest-point-raised", "contest-point-answered", "contest-point-replied", "assessment-returned"] as const;
const TREATMENT_REASON = "Payroll Operations, not IT, must implement signing with the bank's tool";

/* ---------------------------------------------------------------------------------------------------------------------
 * Task 1: a raised point tells the assigned analyst
 * ------------------------------------------------------------------------------------------------------------------- */

test("the risk owner raises point 1: Bob, the assigned analyst, gets one contest-point-raised with ids-only facts, the named sentence and #point-1 on the analyst page; nobody else is told (D-17, D-18; NOTIFY-04 criteria 1 and 2)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  const before = await notificationsOn(h, fixture.requestId);
  const point = await raised(h, h.identities.riskOwner, fixture, { kind: "risk-field", riskId: fixture.riskIds[0], field: "treatmentPlan" }, TREATMENT_REASON);
  assert.equal(point.number, 1, "THE_FIRST_POINT");
  const label = String((point.target as Json).label);
  assert.ok(label.length > 0, "THE_POINT_HAS_ITS_TARGET_LABEL");

  const after = (await notificationsOn(h, fixture.requestId)).slice(before.length);
  assert.deepEqual(toldOf(after, CONTEST_KINDS), [["contest-point-raised", h.users.analyst, "security-analyst"]], "ONE_RAISE_NOTIFICATION_FOR_BOB");
  assert.deepEqual(after.find((row) => row.kind === "contest-point-raised")?.facts, {
    schemaVersion: 1, actorDocumentId: h.users.riskOwner, roundNumber: 1, pointNumber: 1,
  }, "IDS_AND_NUMBERS_ONLY");
  for (const user of [h.users.riskOwner, h.users.owner, h.users.secondAnalyst, h.users.serviceAnalystAgent, h.users.otherRequestor]) {
    assert.equal(after.some((row) => row.recipient === user), false, `TOLD_${user}`);
  }

  const bob = await listOf(h, h.identities.analyst);
  const item = bob.items.find((candidate) => candidate.kind === "contest-point-raised" && String(candidate.destination).includes(encodeURIComponent(fixture.assessmentId)));
  assert.ok(item, "BOB_READS_THE_RAISE");
  const record = `${fixture.assessmentNumber} · ${fixture.requestTitle}`;
  assert.equal(item.sentence, `Risk Owner raised contest point 1 on ${label}: ${record}`, "THE_NAMED_SENTENCE");
  assert.equal(item.destination, `/app/review/assessments/${encodeURIComponent(fixture.assessmentId)}#point-1`, "THE_POINT_ON_THE_ANALYST_PAGE");
  assert.equal(item.readAt, null, "UNREAD");
  for (const identity of [h.identities.riskOwner, h.identities.owner, h.identities.secondAnalyst]) {
    const list = await listOf(h, identity);
    assert.equal(list.items.some((candidate) => candidate.kind === "contest-point-raised" && String(candidate.destination).includes(encodeURIComponent(fixture.assessmentId))), false, `LISTED_FOR_${identity}`);
  }
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Task 2: answers and replies tell the people waiting, and each act reads what it answers
 * ------------------------------------------------------------------------------------------------------------------- */

async function answer(h: Harness, identity: string, fixture: Fixture, pointNumber: number, outcome: "changed" | "kept", expectedSequence: number): Promise<Json> {
  return ok(await send(h, identity, "POST", `${pointPath(fixture.assessmentId, pointNumber)}/answers`, {
    outcome, body: outcome === "kept" ? "The plan stands: IT implements the signing." : "Payroll Operations now implements the signing.", expectedSequence,
  }), 201, `ANSWER_${pointNumber}`);
}

async function reply(h: Harness, identity: string, fixture: Fixture, pointNumber: number, body: string, expectedSequence: number): Promise<Json> {
  return ok(await send(h, identity, "POST", `${pointPath(fixture.assessmentId, pointNumber)}/replies`, { body, expectedSequence }), 201, `REPLY_${pointNumber}`);
}

/* The IdamBox User's display name as stored. */
async function displayNameOf(h: Harness, userDocumentId: string): Promise<string> {
  const [user] = await h.withBackendFixture(async (backend) => documents(backend, "api::idambox-user.idambox-user").findMany({
    filters: { documentId: { $eq: userDocumentId } }, fields: ["displayName"], limit: 1,
  }));
  return String(user?.displayName ?? "");
}

/* The stored rows of `kind` told to `recipient` whose facts name `pointNumber`. */
function aboutPoint(rows: readonly StoredNotification[], kind: string, recipient: string, pointNumber: number): StoredNotification[] {
  return rows.filter((row) => row.kind === kind && row.recipient === recipient && row.facts?.pointNumber === pointNumber);
}

const ownerTarget = (fixture: Fixture, index: number, field = "treatmentPlan") => ({ kind: "risk-field", riskId: fixture.riskIds[index], field });

test("Bob answers point 2 kept: the risk owner is told part-named with the outcome and no analyst name, at #point-2 on the participant page, and Bob's raise for point 2 alone is read; a second answer tells the owner again (D-17, D-18)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  await raised(h, h.identities.riskOwner, fixture, ownerTarget(fixture, 0), TREATMENT_REASON);
  await raised(h, h.identities.riskOwner, fixture, ownerTarget(fixture, 1), "The second plan has the same owner problem");
  await answer(h, h.identities.analyst, fixture, 2, "kept", 0);

  let rows = await notificationsOn(h, fixture.requestId);
  const answered = aboutPoint(rows, "contest-point-answered", h.users.riskOwner, 2);
  assert.equal(answered.length, 1, "ONE_ANSWER_NOTIFICATION");
  assert.equal(answered[0].part, "risk-owner", "IN_THE_RAISER'S_PART");
  assert.deepEqual(answered[0].facts, { schemaVersion: 1, actorDocumentId: h.users.analyst, pointNumber: 2, entrySequence: 1, answerOutcome: "kept" }, "IDS_AND_NUMBERS_ONLY");
  assert.deepEqual(toldOf(rows, ["contest-point-answered"]), [["contest-point-answered", h.users.riskOwner, "risk-owner"]], "ONLY_THE_RAISER_IS_TOLD");
  assert.deepEqual(aboutPoint(rows, "contest-point-raised", h.users.analyst, 2).map((row) => row.read), [true], "BOB'S_RAISE_OF_POINT_2_READ");
  assert.deepEqual(aboutPoint(rows, "contest-point-raised", h.users.analyst, 1).map((row) => row.read), [false], "BOB'S_RAISE_OF_POINT_1_UNREAD");

  const owner = await listOf(h, h.identities.riskOwner);
  const item = owner.items.find((candidate) => candidate.kind === "contest-point-answered" && String(candidate.destination).includes(encodeURIComponent(fixture.assessmentId)));
  assert.ok(item, "THE_OWNER_READS_THE_ANSWER");
  assert.equal(item.sentence, `A Security Analyst answered your contest point 2 (Kept): ${fixture.assessmentNumber} · ${fixture.requestTitle}`, "PART_NAMED");
  assert.doesNotMatch(String(item.sentence), /Bob/u, "THE_ANALYST_IS_NAMED_TO_A_PARTICIPANT");
  assert.equal(item.destination, `/app/assessments/${encodeURIComponent(fixture.assessmentId)}#point-2`, "THE_POINT_ON_THE_PARTICIPANT_PAGE");

  await answer(h, h.identities.analyst, fixture, 2, "kept", 1);
  rows = await notificationsOn(h, fixture.requestId);
  assert.equal(aboutPoint(rows, "contest-point-answered", h.users.riskOwner, 2).length, 2, "TOLD_AGAIN_ON_THE_SECOND_ANSWER");
});

test("replies tell the raiser, the assigned analyst and every analyst who answered, never the author; the raiser's reply reads their answer and replies for the point (D-17, D-18)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  await raised(h, h.identities.riskOwner, fixture, ownerTarget(fixture, 0), TREATMENT_REASON);
  const before = (await notificationsOn(h, fixture.requestId)).length;

  await reply(h, h.identities.owner, fixture, 1, "As the Requestor: I agree with the risk owner.", 0);
  let rows = (await notificationsOn(h, fixture.requestId)).slice(before);
  assert.deepEqual(toldOf(rows, ["contest-point-replied"]), [
    ["contest-point-replied", h.users.riskOwner, "risk-owner"],
    ["contest-point-replied", h.users.analyst, "security-analyst"],
  ], "JANE'S_REPLY_TELLS_THE_RAISER_AND_BOB");
  assert.deepEqual(rows.find((row) => row.kind === "contest-point-replied")?.facts, { schemaVersion: 1, actorDocumentId: h.users.owner, pointNumber: 1, entrySequence: 1 }, "IDS_AND_NUMBERS_ONLY");
  const bob = await listOf(h, h.identities.analyst);
  const bobReply = bob.items.find((candidate) => candidate.kind === "contest-point-replied" && String(candidate.destination).includes(encodeURIComponent(fixture.assessmentId)));
  const jane = await displayNameOf(h, h.users.owner);
  assert.ok(jane.trim().length > 0, "JANE_HAS_A_NAME");
  assert.equal(bobReply?.sentence, `${jane} replied to contest point 1: ${fixture.assessmentNumber} · ${fixture.requestTitle}`, "NAMED_TO_THE_ANALYST");
  assert.equal(bobReply?.destination, `/app/review/assessments/${encodeURIComponent(fixture.assessmentId)}#point-1`, "THE_POINT_ON_THE_ANALYST_PAGE");

  await answer(h, h.identities.secondAnalyst, fixture, 1, "kept", 1);
  await reply(h, h.identities.riskOwner, fixture, 1, "The bank's tool is Payroll's, so the plan owner must change.", 2);
  rows = (await notificationsOn(h, fixture.requestId)).slice(before);
  const ownerReply = rows.filter((row) => row.kind === "contest-point-replied" && row.facts.actorDocumentId === h.users.riskOwner);
  assert.deepEqual(ownerReply.map((row) => [row.recipient, row.part]), [
    [h.users.analyst, "security-analyst"],
    [h.users.secondAnalyst, "security-analyst"],
  ], "THE_OWNER'S_REPLY_TELLS_BOB_AND_THE_ANSWERER");
  assert.deepEqual(aboutPoint(rows, "contest-point-answered", h.users.riskOwner, 1).map((row) => row.read), [true], "THE_OWNER'S_ANSWER_READ");
  assert.deepEqual(aboutPoint(rows, "contest-point-replied", h.users.riskOwner, 1).map((row) => row.read), [true], "THE_OWNER'S_REPLY_READ");
  assert.equal(rows.some((row) => row.kind === "contest-point-replied" && row.recipient === row.facts.actorDocumentId), false, "AN_AUTHOR_WAS_TOLD");
  assert.equal(rows.some((row) => row.recipient === h.users.owner), false, "JANE_WAS_TOLD");
});

test("Bob's reply on point 1 reads his own unread replies for point 1 only, tells the raiser part-named without his name, and leaves point 2's notifications unread (D-18)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  await raised(h, h.identities.riskOwner, fixture, ownerTarget(fixture, 0), TREATMENT_REASON);
  await raised(h, h.identities.riskOwner, fixture, ownerTarget(fixture, 1), "The second plan has the same owner problem");
  await reply(h, h.identities.owner, fixture, 1, "Jane on point 1.", 0);
  await reply(h, h.identities.owner, fixture, 2, "Jane on point 2.", 0);
  await reply(h, h.identities.analyst, fixture, 1, "Which team runs the bank's tool today?", 1);

  const rows = await notificationsOn(h, fixture.requestId);
  assert.deepEqual(aboutPoint(rows, "contest-point-replied", h.users.analyst, 1).map((row) => row.read), [true], "BOB'S_REPLY_ON_POINT_1_READ");
  assert.deepEqual(aboutPoint(rows, "contest-point-replied", h.users.analyst, 2).map((row) => row.read), [false], "BOB'S_REPLY_ON_POINT_2_UNREAD");
  assert.deepEqual(aboutPoint(rows, "contest-point-raised", h.users.analyst, 2).map((row) => row.read), [false], "BOB'S_RAISE_OF_POINT_2_UNREAD");
  assert.deepEqual(aboutPoint(rows, "contest-point-raised", h.users.analyst, 1).map((row) => row.read), [false], "A_REPLY_READS_NO_RAISE");
  const owner = await listOf(h, h.identities.riskOwner);
  const fromBob = owner.items.filter((candidate) => candidate.kind === "contest-point-replied" && String(candidate.destination).includes(encodeURIComponent(fixture.assessmentId))
    && String(candidate.sentence).startsWith("A Security Analyst"));
  assert.equal(fromBob.length, 1, "THE_OWNER_IS_TOLD_OF_BOB'S_REPLY");
  assert.equal(fromBob[0].sentence, `A Security Analyst replied to contest point 1: ${fixture.assessmentNumber} · ${fixture.requestTitle}`, "NEVER_THE_ANALYST'S_NAME");
  assert.equal(fromBob[0].destination, `/app/assessments/${encodeURIComponent(fixture.assessmentId)}#point-1`, "THE_POINT_ON_THE_PARTICIPANT_PAGE");
});

test("the raise's Undo (viaUndo) reads Bob's raise of that point, and a resolution reads the raiser's answer; other points stay unread (D-06, D-09, D-18)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  await raised(h, h.identities.riskOwner, fixture, ownerTarget(fixture, 0), TREATMENT_REASON);
  await raised(h, h.identities.riskOwner, fixture, ownerTarget(fixture, 1), "The second plan has the same owner problem");
  await raised(h, h.identities.riskOwner, fixture, { kind: "assessment-field", field: "summary" }, "Raised by mistake");
  ok(await send(h, h.identities.riskOwner, "POST", `${pointPath(fixture.assessmentId, 3)}/withdraw`, { expectedSequence: 0, viaUndo: true }), 200, "UNDO_THE_RAISE");
  let rows = await notificationsOn(h, fixture.requestId);
  assert.deepEqual(aboutPoint(rows, "contest-point-raised", h.users.analyst, 3).map((row) => row.read), [true], "BOB'S_RAISE_OF_POINT_3_READ");
  assert.deepEqual([1, 2].map((point) => aboutPoint(rows, "contest-point-raised", h.users.analyst, point).map((row) => row.read)), [[false], [false]], "THE_OTHER_RAISES_UNREAD");

  await answer(h, h.identities.analyst, fixture, 1, "kept", 0);
  await answer(h, h.identities.analyst, fixture, 2, "kept", 0);
  ok(await send(h, h.identities.riskOwner, "POST", `${pointPath(fixture.assessmentId, 1)}/resolve`, { expectedSequence: 1 }), 200, "RESOLVE_POINT_1");
  rows = await notificationsOn(h, fixture.requestId);
  assert.deepEqual(aboutPoint(rows, "contest-point-answered", h.users.riskOwner, 1).map((row) => row.read), [true], "THE_ANSWER_OF_POINT_1_READ");
  assert.deepEqual(aboutPoint(rows, "contest-point-answered", h.users.riskOwner, 2).map((row) => row.read), [false], "THE_ANSWER_OF_POINT_2_UNREAD");
  ok(await send(h, h.identities.riskOwner, "POST", `${pointPath(fixture.assessmentId, 2)}/withdraw`, { expectedSequence: 1 }), 200, "WITHDRAW_POINT_2");
  rows = await notificationsOn(h, fixture.requestId);
  assert.deepEqual(aboutPoint(rows, "contest-point-answered", h.users.riskOwner, 2).map((row) => row.read), [true], "THE_WITHDRAWAL_READS_ITS_ANSWER");
  assert.deepEqual(aboutPoint(rows, "contest-point-raised", h.users.analyst, 2).map((row) => row.read), [true], "THE_WITHDRAWAL_READS_THE_RAISE");
});

test("a row whose facts fail to parse stays unread after a point-scoped read, while its point's readable row is read (D-18; research Pitfall 6)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  await raised(h, h.identities.riskOwner, fixture, ownerTarget(fixture, 0), TREATMENT_REASON);
  await reply(h, h.identities.owner, fixture, 1, "Jane on point 1.", 0);
  const unparseable = await h.withBackendFixture(async (backend) => {
    const created = await (backend as unknown as { documents: (uid: string) => { create: (input: Json) => Promise<Json> } }).documents(NOTIFICATION_UID).create({ data: {
      recipient: h.users.analyst, recipientPart: "security-analyst", kind: "contest-point-replied", assessmentRequest: fixture.requestId, assessment: fixture.assessmentId,
      facts: { schemaVersion: 1, actorDocumentId: h.users.owner, pointNumber: "1", entrySequence: 1 }, notifiedAt: new Date().toISOString(),
    } });
    return String(created.documentId);
  });
  await reply(h, h.identities.analyst, fixture, 1, "Which team runs the bank's tool today?", 1);
  const rows = await notificationsOn(h, fixture.requestId);
  assert.deepEqual(aboutPoint(rows, "contest-point-replied", h.users.analyst, 1).map((row) => row.read), [true], "THE_READABLE_ROW_READ");
  assert.equal(rows.find((row) => row.id === unparseable)?.read, false, "THE_UNPARSEABLE_ROW_WAS_READ");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Task 3: a return tells the analyst and every other participant in its one transaction, and readability holds
 * ------------------------------------------------------------------------------------------------------------------- */

const RISK_UID = "api::csrm-risk.csrm-risk";
const ROUND_UID = "api::csrm-assessment-round.csrm-assessment-round";
const SEND_BACK_MESSAGE = "Point 1 needs the plan owner changed.";
const ROUND_READ_KINDS = ["acceptance-requested", "decision-voided", "executive-approval-requested"] as const;

async function sendBack(h: Harness, fixture: Fixture, roundNumber = 1): Promise<Reply> {
  return send(h, h.identities.riskOwner, "POST", `${base(fixture.assessmentId)}/acceptance_rounds/${roundNumber}/return`, { message: SEND_BACK_MESSAGE });
}

/* The assessment's acceptance rounds, oldest first, as stored. */
async function acceptanceRoundsOf(h: Harness, assessmentId: string): Promise<Json[]> {
  return h.withBackendFixture(async (backend) => documents(backend, ROUND_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentId } }, kind: { $eq: "acceptance" } },
    sort: ["number:asc"],
  }));
}

/* The caller's contest items about the fixture's assessment, and their unread count as the summary reads it. */
async function contestItemsOf(h: Harness, identity: string, fixture: Fixture): Promise<{ items: Json[]; unread: number; listUnread: number }> {
  const list = await listOf(h, identity);
  const summary = await send(h, identity, "GET", "/api/v1/notifications/summary");
  assert.equal(summary.status, 200, `SUMMARY: ${summary.text}`);
  const items = list.items.filter((item) => (CONTEST_KINDS as readonly string[]).includes(String(item.kind)) && String(item.destination).includes(encodeURIComponent(fixture.assessmentId)));
  return { items, unread: Number((summary.data as Json).unread), listUnread: list.unread };
}

test("the risk owner sends round 1 back: Bob is told at #review-and-submit and Jane at #acceptance-round, both naming the sender; the sender is not told; every round request is read in the same transaction (D-11, D-17, D-18)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  await raised(h, h.identities.riskOwner, fixture, ownerTarget(fixture, 0), TREATMENT_REASON);
  const before = await notificationsOn(h, fixture.requestId);
  assert.ok(before.some((row) => row.kind === "acceptance-requested" && !row.read), "THE_ROUND_ASKED_SOMEONE");
  assert.equal(ok(await sendBack(h, fixture), 200, "SEND_BACK").outcome, "returned");

  const rows = await notificationsOn(h, fixture.requestId);
  assert.deepEqual(toldOf(rows, ["assessment-returned"]), [
    ["assessment-returned", h.users.analyst, "security-analyst"],
    ["assessment-returned", h.users.owner, "requestor"],
  ], "BOB_AND_JANE_ARE_TOLD_THE_SENDER_IS_NOT");
  assert.deepEqual(rows.find((row) => row.kind === "assessment-returned")?.facts, { schemaVersion: 1, actorDocumentId: h.users.riskOwner, roundNumber: 1 }, "IDS_AND_NUMBERS_ONLY");
  assert.deepEqual(rows.filter((row) => (ROUND_READ_KINDS as readonly string[]).includes(row.kind) && !row.read), [], "EVERY_ROUND_REQUEST_READ");

  const record = `${fixture.assessmentNumber} · ${fixture.requestTitle}`;
  const bob = (await contestItemsOf(h, h.identities.analyst, fixture)).items.find((item) => item.kind === "assessment-returned");
  assert.equal(bob?.sentence, `Risk Owner sent the assessment back in acceptance round 1: ${record}`, "NAMED_TO_BOB");
  assert.equal(bob?.destination, `/app/review/assessments/${encodeURIComponent(fixture.assessmentId)}#review-and-submit`, "BOB'S_REVIEW_AND_SUBMIT");
  const jane = (await contestItemsOf(h, h.identities.owner, fixture)).items.find((item) => item.kind === "assessment-returned");
  assert.equal(jane?.sentence, `Risk Owner sent the assessment back in acceptance round 1: ${record}`, "NAMED_TO_JANE");
  assert.equal(jane?.destination, `/app/assessments/${encodeURIComponent(fixture.assessmentId)}#acceptance-round`, "JANE'S_ACCEPTANCE_ROUND");
  assert.equal((await contestItemsOf(h, h.identities.riskOwner, fixture)).items.some((item) => item.kind === "assessment-returned"), false, "THE_SENDER_READS_A_RETURN");
});

test("a forced failure after the return's notifications leaves no assessment-returned row, no read change and the round open; the retry writes them once (D-11; T-17.2-30)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  await raised(h, h.identities.riskOwner, fixture, ownerTarget(fixture, 0), TREATMENT_REASON);
  const before = await notificationsOn(h, fixture.requestId);
  const failed = await h.withBackendFixture(async (backend) => {
    const service = (backend as unknown as { documents: (uid: string) => { create: (input: { data: Json }) => Promise<Json> } }).documents(NOTIFICATION_UID);
    const original = service.create;
    let returned = 0;
    service.create = (async (input: { data: Json }) => {
      const created = await original.call(service, input);
      if (input.data.kind === "assessment-returned") {
        returned += 1;
        throw new Error("forced failure after the return's notifications: infrastructure detail");
      }
      return created;
    }) as never;
    try {
      return { reply: await sendBack(h, fixture), returned };
    } finally {
      service.create = original;
    }
  });
  assert.ok(failed.returned >= 1, "NO_RETURN_NOTIFICATION_WAS_WRITTEN_BEFORE_THE_FAILURE");
  assert.equal(failed.reply.status, 500, `FORCED_FAILURE: ${failed.reply.status} ${failed.reply.text}`);
  assert.doesNotMatch(failed.reply.text, /infrastructure detail/u, "THE_FAILURE_DETAIL_LEAKED");
  assert.deepEqual(await notificationsOn(h, fixture.requestId), before, "A_PARTIAL_RETURN_PERSISTED");
  const [round] = await acceptanceRoundsOf(h, fixture.assessmentId);
  assert.deepEqual([round.closedAt ?? null, round.outcome ?? null], [null, null], "THE_ROUND_IS_STILL_OPEN");
  assert.equal(ok(await sendBack(h, fixture), 200, "RETRY").outcome, "returned", "THE_RETRY_RETURNS_IT");
  assert.equal(toldOf(await notificationsOn(h, fixture.requestId), ["assessment-returned"]).length, 2, "THE_RETRY_TELLS_ONCE");
});

test("Bob's next submission reads every unread assessment-returned on the assessment, Jane's included, in its transaction (D-18)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  await raised(h, h.identities.riskOwner, fixture, ownerTarget(fixture, 0), TREATMENT_REASON);
  ok(await sendBack(h, fixture), 200, "SEND_BACK");
  let rows = await notificationsOn(h, fixture.requestId);
  assert.deepEqual(rows.filter((row) => row.kind === "assessment-returned").map((row) => row.read), [false, false], "BOTH_RETURNS_UNREAD");
  await answer(h, h.identities.analyst, fixture, 1, "changed", 0);
  ok(await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/review`, {}), 200, "MARK_REVIEWED");
  assert.equal(ok(await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/acceptance_rounds`, {}), 201, "SUBMIT_ROUND_2").number, 2, "ROUND_TWO_OPENS");
  rows = await notificationsOn(h, fixture.requestId);
  assert.deepEqual(rows.filter((row) => row.kind === "assessment-returned").map((row) => [row.recipient, row.read]), [
    [h.users.analyst, true],
    [h.users.owner, true],
  ], "EVERY_RETURN_READ_BY_THE_SUBMISSION");
});

test("Maya never sees a contest notification, even one addressed to her; a risk owner who stops taking part between rounds loses their contest notifications from the list and the count (D-18; NOTIFY-04 criterion 2; T-17.2-28)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  await raised(h, h.identities.riskOwner, fixture, ownerTarget(fixture, 0), TREATMENT_REASON);
  await reply(h, h.identities.analyst, fixture, 1, "Which team runs the bank's tool today?", 0);
  ok(await sendBack(h, fixture), 200, "SEND_BACK");
  await answer(h, h.identities.analyst, fixture, 1, "kept", 1);
  // TS-11: Maya's own count before the planted rows, so the count after them is compared with hers, not with itself.
  const mayaBefore = await contestItemsOf(h, h.identities.otherRequestor, fixture);
  // A contest row stored for Maya in each participant part, as a fault could write it: readability still hides it.
  await h.withBackendFixture(async (backend) => {
    const service = (backend as unknown as { documents: (uid: string) => { create: (input: Json) => Promise<Json> } }).documents(NOTIFICATION_UID);
    for (const [kind, part, facts] of [
      ["contest-point-answered", "requestor", { schemaVersion: 1, actorDocumentId: h.users.analyst, pointNumber: 1, entrySequence: 2, answerOutcome: "kept" }],
      ["contest-point-replied", "risk-owner", { schemaVersion: 1, actorDocumentId: h.users.analyst, pointNumber: 1, entrySequence: 1 }],
      ["assessment-returned", "executive-approver", { schemaVersion: 1, actorDocumentId: h.users.riskOwner, roundNumber: 1 }],
    ] as const) {
      await service.create({ data: {
        recipient: h.users.otherRequestor, recipientPart: part, kind, assessmentRequest: fixture.requestId, assessment: fixture.assessmentId, facts, notifiedAt: new Date().toISOString(),
      } });
    }
  });
  const maya = await contestItemsOf(h, h.identities.otherRequestor, fixture);
  assert.deepEqual(maya.items, [], "MAYA_READS_A_CONTEST_NOTIFICATION");
  assert.equal(maya.unread, maya.listUnread, "MAYA'S_COUNT_IS_HER_LIST'S");
  assert.equal(maya.unread, mayaBefore.unread, "MAYA'S_COUNT_HOLDS_A_PLANTED_ROW");

  const owner = await contestItemsOf(h, h.identities.riskOwner, fixture);
  assert.ok(owner.items.length >= 2, `THE_OWNER_READS_THE_ANSWER_AND_THE_REPLY: ${owner.items.length}`);
  for (const riskId of fixture.riskIds) await h.updateFixtureDocument(RISK_UID as never, riskId, { riskOwner: h.users.executiveApprover });
  const former = await contestItemsOf(h, h.identities.riskOwner, fixture);
  assert.deepEqual(former.items, [], "A_FORMER_PARTICIPANT_READS_A_CONTEST_NOTIFICATION");
  assert.equal(former.unread, former.listUnread, "THE_FORMER_OWNER'S_COUNT_IS_THEIR_LIST'S");
  const unreadContest = owner.items.filter((item) => item.readAt === null).length;
  assert.ok(owner.unread - former.unread >= unreadContest, `THE_COUNT_DROPPED_BY_THE_CONTEST_ROWS: ${owner.unread} -> ${former.unread}`);
});
