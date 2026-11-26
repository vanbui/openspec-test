import assert from "node:assert/strict";
import path from "node:path";
import test, { after } from "node:test";

import { ContestPointError, withdrawContestPoint } from "../src/api/csrm-contest-point/services/contest-points";
import { deriveContestPointStatus, type ContestEntryKind } from "../src/csrm/contest-point-status";
import { decideForReleaseAndClose, startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 17.2 contest points on a mounted Strapi (D-04 to D-10, D-14, D-16, D-19, D-20, D-22; COLLAB-04 criteria 1 to 3
 * and 5; ASSESS-26 criterion 2; SC1, SC2 and SC5; docs/contract-gaps/phase-17.2-contest-points.md "Raising, Replies,
 * Answers, Resolving and Withdrawing", "Statuses, the Thread and Undo" and "Write Discipline"). While an acceptance
 * round is open, a current participant raises a point on anything they can read; everyone taking part and the human
 * Security Analysts read and reply; a human Security Analyst who may act answers it; only its raiser resolves or
 * withdraws it. Every refusal leaves persistence deep-equal, and every write runs under the assessment's lock alone.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const ROUND_UID = "api::csrm-assessment-round.csrm-assessment-round";
const POINT_UID = "api::csrm-contest-point.csrm-contest-point";
const ENTRY_UID = "api::csrm-contest-point.csrm-contest-entry";

type Json = Record<string, unknown>;
type Documents = {
  findOne: (input: Json) => Promise<Json | null>;
  findMany: (input: Json) => Promise<Json[]>;
};
type Harness = AuthorizationHttpHarness;
type Fixture = { requestId: string; assessmentId: string; riskIds: string[]; riskNumbers: string[]; withdrawnRiskId: string };
type Reply = { status: number; data: Json | null; meta: Json | null; reason: string | null; details: Json | null; message: string | null; text: string };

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
  let parsed: { data?: Json | null; meta?: Json; error?: { message?: string; details?: Json } } | null = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }
  const details = parsed?.error?.details ?? null;
  return {
    status: response.status,
    data: parsed?.data ?? null,
    meta: parsed?.meta ?? null,
    reason: typeof details?.reason === "string" ? details.reason : null,
    details,
    message: typeof parsed?.error?.message === "string" ? parsed.error.message : null,
    text,
  };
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
const pointsPath = (assessmentId: string) => `${base(assessmentId)}/contest_points`;
const pointPath = (assessmentId: string, pointNumber: number) => `${pointsPath(assessmentId)}/${pointNumber}`;

const OWNER_TREATMENT_REASON = "Payroll Operations, not IT, must implement signing with the bank's tool";

let sequence = 0;

/*
 * An assessment of its own on Jane's request, assigned to Bob, reviewed and ready to submit, with two active Moderate
 * Risks owned by the risk owner (so Jane, the Requestor, owns none) and a third Risk withdrawn before submission. Each
 * Risk carries a recommended Accept and a treatment plan; none has an executive approver.
 */
async function readyFixture(h: Harness, options: { request?: Json } = {}): Promise<Fixture> {
  sequence += 1;
  const number = String(sequence).padStart(3, "0");
  const requestId = await h.createFixtureDocument(REQUEST_UID, {
    requestNumber: `REQ-CONTEST-${number}`, title: `Contest request ${number}`, requestStatus: "under-review",
    requestor: h.users.owner, assignedAnalyst: h.users.analyst, ...options.request,
  });
  const assessmentId = await h.createFixtureDocument(ASSESSMENT_UID, {
    assessmentNumber: `ASM-2026-CON${number}`, assessmentStatus: "in-review", assessmentRequest: requestId,
    summary: "The contest fixture's summary", overallRating: "Moderate", overallRiskRationale: "Two moderate risks, within appetite",
    reviewedBy: h.users.analyst, reviewedAt: "2026-11-09T00:00:00.000Z",
  });
  const riskIds: string[] = [];
  const riskNumbers: string[] = [];
  for (let index = 0; index < 3; index += 1) {
    const riskNumber = `RSK-CON-${number}-${index + 1}`;
    riskIds.push(await h.createRiskRegisterFixture(assessmentId, {
      riskNumber, riskStatement: `Contest fixture risk ${number}-${index + 1}`,
      issueStatement: `Issue ${index + 1}`, residualRatingRationale: `Residual rationale ${index + 1}`,
      inherentLikelihood: "Likely", highestInherentConsequence: "Major", inherentRating: "High",
      residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRating: "Moderate",
      riskOwner: h.users.riskOwner, treatmentAction: "Accept", treatmentPlan: `Accept the residual risk within appetite (${index + 1}).`,
    }));
    riskNumbers.push(riskNumber);
  }
  const withdrawnRiskId = riskIds.pop() as string;
  riskNumbers.pop();
  await h.setRiskWithdrawalFactsFixture(withdrawnRiskId, { withdrawnAt: "2026-11-08T00:00:00.000Z", withdrawnBy: h.users.analyst, withdrawalReason: "Out of scope" });
  return { requestId, assessmentId, riskIds, riskNumbers, withdrawnRiskId };
}

/* The assessment with acceptance round 1 opened by its assigned analyst, after `prepare` adds what a case needs. */
async function openRoundFixture(h: Harness, options: { request?: Json } = {}, prepare?: (fixture: Fixture) => Promise<void>): Promise<Fixture> {
  const fixture = await readyFixture(h, options);
  if (prepare) await prepare(fixture);
  const reply = await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/acceptance_rounds`, {});
  assert.equal(reply.status, 201, `SUBMIT: ${reply.status} ${reply.text}`);
  return fixture;
}

async function recall(h: Harness, fixture: Fixture, roundNumber = 1): Promise<void> {
  const reply = await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/acceptance_rounds/${roundNumber}/recall`, { reason: "Reworking after the contest points" });
  assert.equal(reply.status, 200, `RECALL: ${reply.status} ${reply.text}`);
}

async function raise(h: Harness, identity: string, fixture: Fixture, target: Json, reason: string, roundNumber = 1): Promise<Reply> {
  return send(h, identity, "POST", pointsPath(fixture.assessmentId), { roundNumber, target, reason });
}

async function raised(h: Harness, identity: string, fixture: Fixture, target: Json, reason: string, roundNumber = 1): Promise<Json> {
  return ok(await raise(h, identity, fixture, target, reason, roundNumber), 201, "RAISE");
}

/* The assessment's points, oldest first, each relation as its documentId, and every entry of them in sequence order. */
async function storedPoints(h: Harness, assessmentId: string): Promise<Json[]> {
  return h.withBackendFixture(async (backend) => {
    const points = await documents(backend, POINT_UID).findMany({
      filters: { assessment: { documentId: { $eq: assessmentId } } },
      populate: { raisedBy: { fields: ["documentId"] }, round: { fields: ["number"] }, risk: { fields: ["documentId"] }, controlImplementation: { fields: ["documentId"] }, followsUp: { fields: ["number"] } },
      sort: ["number:asc"],
    });
    const out: Json[] = [];
    for (const point of points) {
      const entries = await documents(backend, ENTRY_UID).findMany({
        filters: { point: { documentId: { $eq: point.documentId as string } } },
        populate: { author: { fields: ["documentId"] } },
        sort: ["sequence:asc"],
      });
      out.push({
        ...point,
        raisedBy: relationId(point.raisedBy),
        round: (point.round as Json | null)?.number ?? null,
        risk: relationId(point.risk),
        controlImplementation: relationId(point.controlImplementation),
        followsUp: (point.followsUp as Json | null)?.number ?? null,
        entries: entries.map((entry) => ({ ...entry, author: relationId(entry.author) })),
      });
    }
    return out;
  });
}

/* Everything a refused contest act could change: the points and entries, the assessment, its rounds and its request. */
async function persistence(h: Harness, fixture: Fixture): Promise<unknown[]> {
  return h.snapshot([
    () => storedPoints(h, fixture.assessmentId),
    () => h.withBackendFixture(async (backend) => documents(backend, ASSESSMENT_UID).findOne({ documentId: fixture.assessmentId })),
    () => h.withBackendFixture(async (backend) => documents(backend, ROUND_UID).findMany({ filters: { assessment: { documentId: { $eq: fixture.assessmentId } } }, sort: ["id:asc"] })),
    () => h.getRequest(fixture.requestId),
    ...fixture.riskIds.map((riskId) => () => h.getRisk(riskId)),
  ]);
}

async function refusedUnchanged(h: Harness, fixture: Fixture, act: () => Promise<Reply>, status: number, reason: string | null, label: string): Promise<Reply> {
  const before = await persistence(h, fixture);
  const reply = await act();
  refused(reply, status, reason, label);
  assert.deepEqual(await persistence(h, fixture), before, `${label}_PERSISTENCE`);
  return reply;
}

/* After every act, the cached status equals the fold over the point's entries read back (D-05). */
async function assertCachedStatuses(h: Harness, assessmentId: string): Promise<void> {
  for (const point of await storedPoints(h, assessmentId)) {
    const entries = (point.entries as Json[]).map((entry) => ({ sequence: entry.sequence as number, kind: entry.kind as ContestEntryKind }));
    assert.equal(point.status, deriveContestPointStatus(entries), `CACHED_STATUS_${String(point.number)}`);
  }
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Task 1: raising a contest point in an open acceptance round
 * ------------------------------------------------------------------------------------------------------------------- */

test("a risk owner raises a contest point on their risk's treatment plan and on the overall rating in an open round, numbered and snapshotted (D-04, D-06; SC1)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  const [riskId] = fixture.riskIds;
  const first = await raised(h, h.identities.riskOwner, fixture, { kind: "risk-field", riskId, field: "treatmentPlan" }, OWNER_TREATMENT_REASON);
  assert.equal(first.number, 1, "FIRST_NUMBER");
  assert.equal(first.status, "open", "FIRST_STATUS");
  assert.deepEqual(first.raiserParts, ["risk-owner"], "FIRST_PARTS");
  assert.equal(first.reason, OWNER_TREATMENT_REASON, "FIRST_REASON");
  assert.equal(first.roundNumber, 1, "FIRST_ROUND");
  assert.equal(first.leftAssessment, false, "FIRST_LEFT");
  assert.equal(typeof (first.raisedBy as Json).name, "string", "FIRST_RAISED_BY");
  const target = first.target as Json;
  assert.equal(target.kind, "risk-field");
  assert.equal(target.field, "treatmentPlan");
  assert.equal(target.key, `risk:${riskId}:treatmentPlan`);
  assert.equal(target.label, `${fixture.riskNumbers[0]} · Treatment plan`, "FIRST_LABEL");
  assert.equal(target.riskId, riskId);
  assert.equal(target.riskNumber, fixture.riskNumbers[0]);
  const snapshot = first.snapshot as Json;
  assert.deepEqual(snapshot.fields, [{ key: "treatmentPlan", value: "Accept the residual risk within appetite (1)." }], "FIRST_SNAPSHOT_FIELDS");
  assert.deepEqual((first.thread as Json).entries, [], "FIRST_THREAD");
  assert.equal((first.thread as Json).earlierCount, 0, "FIRST_EARLIER");
  const acts = first.viewerActs as Json;
  assert.equal((acts.withdraw as Json).allowed, true, "FIRST_WITHDRAW_ALLOWED");
  assert.equal((acts.resolve as Json).allowed, false, "FIRST_RESOLVE_REFUSED");
  assert.equal((acts.resolve as Json).reason, "CONTEST_POINT_NOT_ANSWERED", "FIRST_RESOLVE_REASON");
  assert.equal((acts.answer as Json).allowed, false, "FIRST_ANSWER_REFUSED");

  const second = await raised(h, h.identities.riskOwner, fixture, { kind: "assessment-field", field: "overallRating" }, "The overall rating ignores the second risk");
  assert.equal(second.number, 2, "SECOND_NUMBER");
  assert.equal((second.target as Json).label, "Assessment details · Overall rating", "SECOND_LABEL");
  assert.deepEqual((second.snapshot as Json).fields, [
    { key: "overallRating", value: "Moderate" },
    { key: "overallRiskRationale", value: "Two moderate risks, within appetite" },
  ], "SECOND_SNAPSHOT_FIELDS");

  const stored = await storedPoints(h, fixture.assessmentId);
  assert.equal(stored.length, 2, "STORED_COUNT");
  assert.equal(stored[0].raisedBy, h.users.riskOwner, "STORED_RAISER");
  assert.equal(stored[0].round, 1, "STORED_ROUND");
  assert.equal(stored[0].risk, riskId, "STORED_RISK");
  assert.equal(stored[0].targetKind, "risk-field");
  assert.equal(stored[0].targetField, "treatmentPlan");
  assert.equal(stored[0].status, "open");
  assert.deepEqual(stored[0].entries, [], "STORED_NO_ENTRIES");
  // The snapshot holds only what the raiser's projection showed: the covered key and nothing else of the risk.
  const storedSnapshot = stored[0].targetSnapshot as Json;
  assert.deepEqual(Object.keys(storedSnapshot).sort(), ["fieldSetVersion", "fields", "schemaVersion", "target"], "STORED_SNAPSHOT_KEYS");
  assert.ok(!JSON.stringify(storedSnapshot).includes("Residual rationale"), "STORED_SNAPSHOT_HOLDS_AN_UNCOVERED_FIELD");
  await assertCachedStatuses(h, fixture.assessmentId);
});

test("the Requestor who owns no risk raises on a risk owned by the risk owner (D-06)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  const point = await raised(h, h.identities.owner, fixture, { kind: "risk", riskId: fixture.riskIds[1] }, "Which bank tool is meant for this risk?");
  assert.equal(point.number, 1);
  assert.deepEqual(point.raiserParts, ["requestor"], "REQUESTOR_PARTS");
  assert.equal((point.target as Json).label, fixture.riskNumbers[1], "WHOLE_RISK_LABEL");
  assert.deepEqual(((point.snapshot as Json).fields as Json[]).map((field) => field.key).includes("treatmentPlan"), true, "WHOLE_RISK_SNAPSHOT");
});

test("raising refuses a non-participant analyst 403 NOT_A_PARTICIPANT, the service identity 403 and an unrelated Requestor 404, each with persistence deep-equal (D-06, D-19)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  const target = { kind: "risk-field", riskId: fixture.riskIds[0], field: "treatmentPlan" };
  await refusedUnchanged(h, fixture, () => raise(h, h.identities.analyst, fixture, target, "An analyst's challenge"), 403, "NOT_A_PARTICIPANT", "ANALYST_RAISE");
  await refusedUnchanged(h, fixture, () => raise(h, h.identities.secondAnalyst, fixture, target, "Another analyst's challenge"), 403, "NOT_A_PARTICIPANT", "SECOND_ANALYST_RAISE");
  // The policy refuses the service identity before the handler, in the contest points' own sentence (authorization-policy).
  await refusedUnchanged(h, fixture, () => raise(h, h.identities.serviceAnalystAgent, fixture, target, "Automation's challenge"), 403, null, "SERVICE_RAISE");
  const maya = await refusedUnchanged(h, fixture, () => raise(h, h.identities.otherRequestor, fixture, target, "Maya's challenge"), 404, null, "MAYA_RAISE");
  assert.ok(!maya.text.includes(fixture.riskNumbers[0]), "MAYA_DISCLOSED");
  // TE-11 (17.2-15's journey probe): Maya's refusal reads exactly as a raise on an assessment id no record holds, so it
  // never reveals that the assessment exists.
  const fabricated = await send(h, h.identities.otherRequestor, "POST", pointsPath("e2emissingrecord00000000"), { roundNumber: 1, target, reason: "Maya's challenge" });
  assert.equal(fabricated.status, 404, "MAYA_RAISE_FABRICATED_STATUS");
  assert.deepEqual(JSON.parse(maya.text), JSON.parse(fabricated.text), "MAYA_RAISE_READS_AS_MISSING");
});

test("raising refuses a changed round, a recalled round, a field outside the vocabulary, a withdrawn risk, a missing executive approver, an overlong reason and the 21st point (D-04, D-06, D-19)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  const [riskId] = fixture.riskIds;
  const target = { kind: "risk-field", riskId, field: "treatmentPlan" };
  await refusedUnchanged(h, fixture, () => raise(h, h.identities.riskOwner, fixture, target, "Stale round", 2), 409, "ACCEPTANCE_ROUND_CHANGED", "ROUND_CHANGED");
  await refusedUnchanged(h, fixture, () => raise(h, h.identities.riskOwner, fixture, { kind: "risk-field", riskId, field: "comments" }, "Comments"), 400, null, "FIELD_OUTSIDE");
  await refusedUnchanged(h, fixture, () => raise(h, h.identities.riskOwner, fixture, { kind: "risk", riskId: fixture.withdrawnRiskId }, "Withdrawn"), 404, null, "WITHDRAWN_RISK");
  await refusedUnchanged(h, fixture, () => raise(h, h.identities.riskOwner, fixture, { kind: "risk-field", riskId, field: "executiveApprover" }, "No approver"), 400, null, "NO_EXECUTIVE_APPROVER");
  await refusedUnchanged(h, fixture, () => raise(h, h.identities.riskOwner, fixture, target, "x".repeat(2_001)), 400, null, "REASON_TOO_LONG");
  await refusedUnchanged(h, fixture, () => send(h, h.identities.riskOwner, "POST", pointsPath(fixture.assessmentId), { roundNumber: 1, target, reason: "Unknown key", number: 7 }), 400, null, "UNKNOWN_BODY_KEY");
  await refusedUnchanged(h, fixture, () => send(h, h.identities.riskOwner, "POST", pointsPath(fixture.assessmentId), { roundNumber: 1, target, reason: "Follows nothing", followsUpPointNumber: 9 }), 404, null, "FOLLOWS_UP_MISSING");
  // A 2,000-character reason is accepted whole.
  const long = await raised(h, h.identities.riskOwner, fixture, target, "y".repeat(2_000));
  assert.equal((long.reason as string).length, 2_000, "REASON_2000");
  // The per-person cap: 20 points by one person in a round, then 409 with the limit named.
  for (let index = 1; index < 20; index += 1) {
    await raised(h, h.identities.riskOwner, fixture, { kind: "assessment-field", field: "summary" }, `Point ${index + 1} on the summary`);
  }
  const capped = await refusedUnchanged(h, fixture, () => raise(h, h.identities.riskOwner, fixture, target, "The 21st point"), 409, "CONTEST_POINT_LIMIT", "PER_PERSON");
  assert.equal((capped.details as Json).limit, "per-person", "PER_PERSON_LIMIT");
  // Another participant still raises, numbered after the risk owner's 20.
  const jane = await raised(h, h.identities.owner, fixture, { kind: "assessment-field", field: "summary" }, "Jane's point", 1);
  assert.equal(jane.number, 21, "NUMBER_AFTER_CAP");
  const followUp = await raised(h, h.identities.owner, fixture, { kind: "assessment-field", field: "summary" }, "Following up point 21");
  assert.equal(followUp.followsUpNumber, null, "NO_FOLLOW_UP");
  const linked = ok(await send(h, h.identities.owner, "POST", pointsPath(fixture.assessmentId), { roundNumber: 1, target: { kind: "assessment-field", field: "summary" }, reason: "Follows 21", followsUpPointNumber: 21 }), 201, "FOLLOW_UP");
  assert.equal(linked.followsUpNumber, 21, "FOLLOW_UP_NUMBER");
  await recall(h, fixture);
  await refusedUnchanged(h, fixture, () => raise(h, h.identities.owner, fixture, target, "After the recall"), 409, "ACCEPTANCE_ROUND_NOT_OPEN", "ROUND_NOT_OPEN");
  await assertCachedStatuses(h, fixture.assessmentId);
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Task 2: the points list, one point with its thread and comparison, and replies
 * ------------------------------------------------------------------------------------------------------------------- */

/* Appends entries to a point directly (a fixture: the acts that write them are proven by their own cases) and sets its cached status. */
async function appendEntriesFixture(h: Harness, assessmentId: string, pointNumber: number, entries: Array<{ kind: ContestEntryKind; author: string; parts: string[]; body?: string | null; answerOutcome?: "changed" | "kept"; viaUndo?: boolean; postedAt?: string }>): Promise<void> {
  await h.withBackendFixture(async (backend) => {
    const store = backend as unknown as { documents: (uid: string) => { findMany: (query: Json) => Promise<Json[]>; create: (query: { data: Json }) => Promise<Json>; update: (query: { documentId: string; data: Json }) => Promise<Json> } };
    const [point] = await store.documents(POINT_UID).findMany({ filters: { assessment: { documentId: { $eq: assessmentId } }, number: { $eq: pointNumber } }, limit: 1 });
    assert.ok(point, "FIXTURE_POINT_MISSING");
    const existing = await store.documents(ENTRY_UID).findMany({ filters: { point: { documentId: { $eq: point.documentId as string } } }, sort: ["sequence:asc"] });
    let sequence = existing.length;
    const all = existing.map((entry) => ({ sequence: entry.sequence as number, kind: entry.kind as ContestEntryKind }));
    for (const entry of entries) {
      sequence += 1;
      await store.documents(ENTRY_UID).create({ data: {
        point: point.documentId, sequence, kind: entry.kind, author: entry.author, authorParts: entry.parts, body: entry.body ?? null,
        answerOutcome: entry.answerOutcome ?? null, viaUndo: entry.viaUndo ?? false, postedAt: entry.postedAt ?? new Date().toISOString(),
      } });
      all.push({ sequence, kind: entry.kind });
    }
    await store.documents(POINT_UID).update({ documentId: point.documentId as string, data: { status: deriveContestPointStatus(all) } });
  });
}

/* Points 1 (the risk owner's, open, on R1's treatment plan) and 2 (Jane's, answered kept, on the overall rating). */
async function twoPointsFixture(h: Harness): Promise<Fixture> {
  const fixture = await openRoundFixture(h);
  await raised(h, h.identities.riskOwner, fixture, { kind: "risk-field", riskId: fixture.riskIds[0], field: "treatmentPlan" }, OWNER_TREATMENT_REASON);
  await raised(h, h.identities.owner, fixture, { kind: "assessment-field", field: "overallRating" }, "The overall rating ignores the second risk");
  await appendEntriesFixture(h, fixture.assessmentId, 2, [{ kind: "answer", author: h.users.analyst, parts: ["security-analyst"], body: "The overall rating follows the highest residual rating", answerOutcome: "kept" }]);
  return fixture;
}

async function list(h: Harness, identity: string, fixture: Fixture, query = ""): Promise<Reply> {
  return send(h, identity, "GET", `${pointsPath(fixture.assessmentId)}${query}`);
}

test("participants and human analysts list the points open first with the counts by status, and the closed filters narrow it (D-05, D-16; COLLAB-04 criterion 3)", async () => {
  const h = await harnessPromise;
  const fixture = await twoPointsFixture(h);
  for (const identity of [h.identities.riskOwner, h.identities.owner, h.identities.analyst, h.identities.secondAnalyst]) {
    const reply = await list(h, identity, fixture);
    assert.equal(reply.status, 200, `LIST_${identity}: ${reply.text}`);
    const data = reply.data as unknown as Json[];
    assert.deepEqual(data.map((point) => [point.number, point.status]), [[1, "open"], [2, "answered"]], `LIST_ORDER_${identity}`);
    assert.deepEqual((reply.meta as Json).counts, { open: 1, answered: 1, closed: 0 }, `LIST_COUNTS_${identity}`);
    assert.deepEqual((reply.meta as Json).pagination, { page: 1, pageSize: 25, pageCount: 1, total: 2 }, `LIST_PAGINATION_${identity}`);
    assert.deepEqual(data[1].latestAnswer !== null && (data[1].latestAnswer as Json).outcome, "kept", `LIST_LATEST_ANSWER_${identity}`);
    assert.equal(data[0].replyCount, 0, `LIST_REPLIES_${identity}`);
    assert.equal("snapshot" in data[0], false, `LIST_HOLDS_A_SNAPSHOT_${identity}`);
  }
  const open = await list(h, h.identities.owner, fixture, "?status=open");
  assert.deepEqual((open.data as unknown as Json[]).map((point) => point.number), [1], "STATUS_OPEN");
  assert.deepEqual((open.meta as Json).counts, { open: 1, answered: 1, closed: 0 }, "STATUS_OPEN_COUNTS");
  const mine = await list(h, h.identities.owner, fixture, "?mine=true");
  assert.deepEqual((mine.data as unknown as Json[]).map((point) => point.number), [2], "MINE_JANE");
  const target = await list(h, h.identities.owner, fixture, `?target=${encodeURIComponent(`risk:${fixture.riskIds[0]}:treatmentPlan`)}`);
  assert.deepEqual((target.data as unknown as Json[]).map((point) => point.number), [1], "TARGET_FILTER");
  const risk = await list(h, h.identities.analyst, fixture, `?riskId=${encodeURIComponent(fixture.riskIds[0])}`);
  assert.deepEqual((risk.data as unknown as Json[]).map((point) => point.number), [1], "RISK_FILTER");
  const round = await list(h, h.identities.analyst, fixture, "?round=2");
  assert.deepEqual(round.data, [], "ROUND_FILTER");
  const page = await list(h, h.identities.analyst, fixture, "?page=2&pageSize=1");
  assert.deepEqual((page.data as unknown as Json[]).map((point) => point.number), [2], "PAGE_TWO");
  for (const query of ["?pageSize=101", "?pageSize=0", "?status=closed&status=open", "?status=pending", "?mine=false", "?round=0", "?unknown=1", "?page=x"]) {
    refused(await list(h, h.identities.owner, fixture, query), 400, null, `LIST_QUERY_${query}`);
  }
});

test("one point reads with its thread oldest first, its snapshot, its comparison and the viewer's acts from the write decisions (D-05, D-14, D-16; SC5)", async () => {
  const h = await harnessPromise;
  const fixture = await twoPointsFixture(h);
  await appendEntriesFixture(h, fixture.assessmentId, 1, [
    { kind: "reply", author: h.users.owner, parts: ["requestor"], body: "First reply" },
    { kind: "reply", author: h.users.analyst, parts: ["security-analyst"], body: "Second reply" },
    { kind: "reply", author: h.users.riskOwner, parts: ["risk-owner"], body: "Third reply" },
  ]);
  const owner = ok(await send(h, h.identities.riskOwner, "GET", pointPath(fixture.assessmentId, 1)), 200, "READ_RAISER");
  const thread = owner.thread as Json;
  assert.deepEqual((thread.entries as Json[]).map((entry) => [entry.sequence, entry.body, entry.authorParts]), [
    [1, "First reply", ["requestor"]], [2, "Second reply", ["security-analyst"]], [3, "Third reply", ["risk-owner"]],
  ], "THREAD_OLDEST_FIRST");
  assert.equal(thread.earlierCount, 0, "THREAD_EARLIER_NONE");
  assert.equal(owner.replyCount, 3, "READ_REPLY_COUNT");
  assert.deepEqual((owner.snapshot as Json).fields, [{ key: "treatmentPlan", value: "Accept the residual risk within appetite (1)." }], "READ_SNAPSHOT");
  const comparison = owner.comparison as Json;
  assert.deepEqual((comparison.fields as Json[]).map((field) => [field.key, field.state]), [["treatmentPlan", "unchanged"]], "READ_COMPARISON");
  assert.equal(comparison.nothingChanged, true, "READ_NOTHING_CHANGED");
  const raiserActs = owner.viewerActs as Json;
  assert.deepEqual(raiserActs.withdraw, { allowed: true }, "RAISER_WITHDRAW");
  assert.deepEqual(raiserActs.resolve, { allowed: false, reason: "CONTEST_POINT_NOT_ANSWERED" }, "RAISER_RESOLVE");
  assert.deepEqual(raiserActs.reply, { allowed: true }, "RAISER_REPLY");
  assert.deepEqual(raiserActs.answer, { allowed: false, outcomes: [] }, "RAISER_ANSWER");
  const paged = ok(await send(h, h.identities.riskOwner, "GET", `${pointPath(fixture.assessmentId, 1)}?entriesPageSize=2`), 200, "READ_PAGED");
  assert.deepEqual(((paged.thread as Json).entries as Json[]).map((entry) => entry.sequence), [2, 3], "PAGE_NEWEST_TWO");
  assert.equal((paged.thread as Json).earlierCount, 1, "PAGE_EARLIER_COUNT");
  const earlier = ok(await send(h, h.identities.riskOwner, "GET", `${pointPath(fixture.assessmentId, 1)}?entriesPageSize=2&entriesBefore=2`), 200, "READ_EARLIER");
  assert.deepEqual(((earlier.thread as Json).entries as Json[]).map((entry) => entry.sequence), [1], "PAGE_EARLIER");
  assert.equal((earlier.thread as Json).earlierCount, 0, "PAGE_EARLIER_NONE");
  const analyst = ok(await send(h, h.identities.analyst, "GET", pointPath(fixture.assessmentId, 1)), 200, "READ_ANALYST");
  const analystActs = analyst.viewerActs as Json;
  assert.deepEqual(analystActs.answer, { allowed: true, outcomes: ["kept"] }, "ANALYST_ANSWER_KEPT_ONLY");
  assert.deepEqual(analystActs.resolve, { allowed: false, reason: "NOT_A_PARTICIPANT" }, "ANALYST_RESOLVE");
  assert.deepEqual(analystActs.reply, { allowed: true }, "ANALYST_REPLY");
  const jane = ok(await send(h, h.identities.owner, "GET", pointPath(fixture.assessmentId, 1)), 200, "READ_JANE");
  assert.deepEqual((jane.viewerActs as Json).withdraw, { allowed: false, reason: "CONTEST_POINT_NOT_RAISER" }, "JANE_WITHDRAW");
  // BC-05: the read's undo verdict is built as the write builds it, so a participant who did not raise the point reads
  // the refusal the undo answers them.
  assert.deepEqual((jane.viewerActs as Json).undo, { allowed: false, reason: "CONTEST_POINT_NOT_RAISER" }, "JANE_UNDO");
  await refusedUnchanged(h, fixture, () => act(h, h.identities.owner, fixture, 1, "undo", { expectedSequence: 3 }), 403, "CONTEST_POINT_NOT_RAISER", "JANE_UNDO_WRITE");
  for (const query of ["?entriesPageSize=51", "?entriesPageSize=0", "?entriesBefore=0", "?other=1"]) {
    refused(await send(h, h.identities.owner, "GET", `${pointPath(fixture.assessmentId, 1)}${query}`), 400, null, `READ_QUERY_${query}`);
  }
  refused(await send(h, h.identities.owner, "GET", pointPath(fixture.assessmentId, 9)), 404, null, "READ_UNKNOWN_POINT");
  refused(await send(h, h.identities.owner, "GET", `${pointsPath(fixture.assessmentId)}/one`), 400, null, "READ_BAD_NUMBER");
});

test("Maya and a former participant get 404 and the service identity 403 on the list, a point and a reply, at every stage, with persistence deep-equal (D-19; SC5)", async () => {
  const h = await harnessPromise;
  const before = await readyFixture(h);
  refused(await list(h, h.identities.otherRequestor, before), 404, null, "MAYA_LIST_BEFORE_SUBMISSION");
  refused(await send(h, h.identities.otherRequestor, "GET", pointPath(before.assessmentId, 1)), 404, null, "MAYA_POINT_BEFORE_SUBMISSION");
  const fixture = await twoPointsFixture(h);
  const reply = { body: "Maya's reply", expectedSequence: 0 };
  for (const stage of ["round", "recalled"] as const) {
    if (stage === "recalled") await recall(h, fixture);
    const maya = await list(h, h.identities.otherRequestor, fixture);
    refused(maya, 404, null, `MAYA_LIST_${stage}`);
    assert.ok(!maya.text.includes(OWNER_TREATMENT_REASON), `MAYA_LIST_DISCLOSED_${stage}`);
    refused(await send(h, h.identities.otherRequestor, "GET", pointPath(fixture.assessmentId, 1)), 404, null, `MAYA_POINT_${stage}`);
    await refusedUnchanged(h, fixture, () => send(h, h.identities.otherRequestor, "POST", `${pointPath(fixture.assessmentId, 1)}/replies`, reply), 404, null, `MAYA_REPLY_${stage}`);
    refused(await list(h, h.identities.serviceAnalystAgent, fixture), 403, null, `SERVICE_LIST_${stage}`);
    refused(await send(h, h.identities.serviceAnalystAgent, "GET", pointPath(fixture.assessmentId, 1)), 403, null, `SERVICE_POINT_${stage}`);
    await refusedUnchanged(h, fixture, () => send(h, h.identities.serviceAnalystAgent, "POST", `${pointPath(fixture.assessmentId, 1)}/replies`, reply), 403, null, `SERVICE_REPLY_${stage}`);
  }
  // Between rounds, R1's owner is renamed: the former owner no longer takes part and reads nothing.
  await h.setRiskOwnerFixture(fixture.riskIds[0], h.users.executiveApprover);
  await h.setRiskOwnerFixture(fixture.riskIds[1], h.users.executiveApprover);
  refused(await list(h, h.identities.riskOwner, fixture), 404, null, "FORMER_LIST");
  refused(await send(h, h.identities.riskOwner, "GET", pointPath(fixture.assessmentId, 1)), 404, null, "FORMER_POINT");
  await refusedUnchanged(h, fixture, () => send(h, h.identities.riskOwner, "POST", `${pointPath(fixture.assessmentId, 1)}/replies`, reply), 404, null, "FORMER_REPLY");
  // The point stays, and the new owner reads it.
  assert.equal((ok(await send(h, h.identities.executiveApprover, "GET", pointPath(fixture.assessmentId, 1)), 200, "NEW_OWNER_READ")).reason, OWNER_TREATMENT_REASON);
});

test("participants and human analysts reply in their parts, round open or not; a stale sequence, a closed point, an overlong body and the 101st reply are refused (D-07, D-19)", async () => {
  const h = await harnessPromise;
  const fixture = await twoPointsFixture(h);
  const replies = `${pointPath(fixture.assessmentId, 1)}/replies`;
  const jane = ok(await send(h, h.identities.owner, "POST", replies, { body: "Which bank tool is meant?", expectedSequence: 0 }), 201, "JANE_REPLY");
  assert.equal(jane.sequence, 1, "JANE_SEQUENCE");
  assert.equal(jane.kind, "reply");
  assert.deepEqual(jane.authorParts, ["requestor"], "JANE_PARTS");
  assert.equal(jane.body, "Which bank tool is meant?");
  const bob = ok(await send(h, h.identities.analyst, "POST", replies, { body: "The bank's signing portal.", expectedSequence: 1 }), 201, "ANALYST_REPLY");
  assert.equal(bob.sequence, 2, "ANALYST_SEQUENCE");
  assert.deepEqual(bob.authorParts, ["security-analyst"], "ANALYST_PARTS");
  await refusedUnchanged(h, fixture, () => send(h, h.identities.riskOwner, "POST", replies, { body: "Stale", expectedSequence: 1 }), 409, "CONTEST_POINT_CHANGED", "STALE_SEQUENCE");
  await refusedUnchanged(h, fixture, () => send(h, h.identities.riskOwner, "POST", replies, { body: "z".repeat(5_001), expectedSequence: 2 }), 400, null, "REPLY_TOO_LONG");
  await refusedUnchanged(h, fixture, () => send(h, h.identities.riskOwner, "POST", replies, { body: "   ", expectedSequence: 2 }), 400, null, "REPLY_EMPTY");
  await refusedUnchanged(h, fixture, () => send(h, h.identities.riskOwner, "POST", replies, { body: "Extra", expectedSequence: 2, sequence: 3 }), 400, null, "REPLY_UNKNOWN_KEY");
  const longest = ok(await send(h, h.identities.riskOwner, "POST", replies, { body: "w".repeat(5_000), expectedSequence: 2 }), 201, "REPLY_5000");
  assert.equal((longest.body as string).length, 5_000);
  await recall(h, fixture);
  const afterRecall = ok(await send(h, h.identities.riskOwner, "POST", replies, { body: "Still unclear after the recall.", expectedSequence: 3 }), 201, "REPLY_AFTER_RECALL");
  assert.equal(afterRecall.sequence, 4);
  // The 101st reply: 96 more by fixture make 100, then the next is refused with its limit named.
  await appendEntriesFixture(h, fixture.assessmentId, 1, Array.from({ length: 96 }, (_, index) => ({ kind: "reply" as const, author: h.users.owner, parts: ["requestor"], body: `Fixture reply ${index + 1}` })));
  const capped = await refusedUnchanged(h, fixture, () => send(h, h.identities.owner, "POST", replies, { body: "The 101st reply", expectedSequence: 100 }), 409, "CONTEST_POINT_LIMIT", "REPLY_LIMIT");
  assert.equal((capped.details as Json).limit, "replies", "REPLY_LIMIT_NAMED");
  // A withdrawn point's thread is read-only.
  await appendEntriesFixture(h, fixture.assessmentId, 2, [{ kind: "withdrawn", author: h.users.owner, parts: ["requestor"] }]);
  await refusedUnchanged(h, fixture, () => send(h, h.identities.owner, "POST", `${pointPath(fixture.assessmentId, 2)}/replies`, { body: "After withdrawal", expectedSequence: 2 }), 409, "CONTEST_POINT_CLOSED", "REPLY_CLOSED");
  await assertCachedStatuses(h, fixture.assessmentId);
});

test("a requesting analyst replies in the requestor part (D-07; 19.1 D-08)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h, { request: { requestor: h.users.secondAnalyst } });
  await raised(h, h.identities.riskOwner, fixture, { kind: "risk", riskId: fixture.riskIds[0] }, "Requesting analyst fixture point");
  const reply = ok(await send(h, h.identities.secondAnalyst, "POST", `${pointPath(fixture.assessmentId, 1)}/replies`, { body: "As the requestor: agreed.", expectedSequence: 0 }), 201, "REQUESTING_ANALYST_REPLY");
  assert.deepEqual(reply.authorParts, ["requestor"], "REQUESTING_ANALYST_PARTS");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Task 3: the Security Analyst's answer, changed or kept
 * ------------------------------------------------------------------------------------------------------------------- */

const RISK_UID = "api::csrm-risk.csrm-risk";

/* Points 1 (the risk owner's, on R1's treatment plan) and 2 (Jane's, on the overall rating), both open. */
async function openPointsFixture(h: Harness, options: { request?: Json } = {}): Promise<Fixture> {
  const fixture = await openRoundFixture(h, options);
  await raised(h, h.identities.riskOwner, fixture, { kind: "risk-field", riskId: fixture.riskIds[0], field: "treatmentPlan" }, OWNER_TREATMENT_REASON);
  await raised(h, h.identities.owner, fixture, { kind: "assessment-field", field: "overallRating" }, "The overall rating ignores the second risk");
  return fixture;
}

async function answer(h: Harness, identity: string, fixture: Fixture, pointNumber: number, body: unknown): Promise<Reply> {
  return send(h, identity, "POST", `${pointPath(fixture.assessmentId, pointNumber)}/answers`, body);
}

/* The review facts an answer must leave as they are (an answer is not a content edit, D-08). */
async function reviewFacts(h: Harness, assessmentId: string): Promise<Json> {
  return h.withBackendFixture(async (backend) => {
    const assessment = await documents(backend, ASSESSMENT_UID).findOne({ documentId: assessmentId });
    assert.ok(assessment, "REVIEW_FACTS_MISSING");
    return { reviewedAt: assessment.reviewedAt ?? null, reviewWithdrawnAt: assessment.reviewWithdrawnAt ?? null, assessmentStatus: assessment.assessmentStatus };
  });
}

async function setExecutiveApproverFixture(h: Harness, riskId: string, approverId: string): Promise<void> {
  await h.withBackendFixture(async (backend) => {
    await (backend as unknown as { documents: (uid: string) => { update: (query: { documentId: string; data: Json }) => Promise<Json> } })
      .documents(RISK_UID).update({ documentId: riskId, data: { executiveApprover: approverId } });
  });
}

test("the assigned analyst answers kept while the round is open: the point reads answered, the review stands and no risk history is written (D-08; ASSESS-26 criterion 2; SC2)", async () => {
  const h = await harnessPromise;
  const fixture = await openPointsFixture(h);
  const reviewBefore = await reviewFacts(h, fixture.assessmentId);
  const historyBefore = await Promise.all(fixture.riskIds.map((riskId) => h.riskHistoryRowsFixture(riskId)));
  const kept = ok(await answer(h, h.identities.analyst, fixture, 2, { outcome: "kept", body: "The overall rating follows the highest residual rating", expectedSequence: 0 }), 201, "ANSWER_KEPT");
  assert.equal(kept.sequence, 1, "ANSWER_SEQUENCE");
  assert.equal(kept.kind, "answer");
  assert.equal(kept.answerOutcome, "kept");
  assert.deepEqual(kept.authorParts, ["security-analyst"], "ANSWER_PARTS");
  assert.equal(kept.replacedAt, null);
  const point = ok(await send(h, h.identities.owner, "GET", pointPath(fixture.assessmentId, 2)), 200, "READ_ANSWERED");
  assert.equal(point.status, "answered", "STATUS_ANSWERED");
  assert.equal((point.latestAnswer as Json).outcome, "kept", "LATEST_ANSWER");
  assert.deepEqual((point.viewerActs as Json).resolve, { allowed: true }, "RAISER_MAY_RESOLVE");
  assert.deepEqual(await reviewFacts(h, fixture.assessmentId), reviewBefore, "ANSWER_TOUCHED_THE_REVIEW");
  assert.deepEqual(await Promise.all(fixture.riskIds.map((riskId) => h.riskHistoryRowsFixture(riskId))), historyBefore, "ANSWER_WROTE_RISK_HISTORY");
  await refusedUnchanged(h, fixture, () => answer(h, h.identities.analyst, fixture, 1, { outcome: "changed", body: "Changed the plan", expectedSequence: 0 }), 409, "ACCEPTANCE_ROUND_OPEN", "CHANGED_WHILE_OPEN");
  await refusedUnchanged(h, fixture, () => answer(h, h.identities.analyst, fixture, 2, { outcome: "kept", body: "Stale", expectedSequence: 0 }), 409, "CONTEST_POINT_CHANGED", "ANSWER_STALE");
  await assertCachedStatuses(h, fixture.assessmentId);
});

test("after a recall the second analyst answers changed and the assigned analyst answers again kept: both answers stay and the earlier one is superseded (D-08)", async () => {
  const h = await harnessPromise;
  const fixture = await openPointsFixture(h);
  await recall(h, fixture);
  const changed = ok(await answer(h, h.identities.secondAnalyst, fixture, 1, { outcome: "changed", body: "Payroll Operations now implements the signing.", expectedSequence: 0 }), 201, "ANSWER_CHANGED");
  assert.equal(changed.answerOutcome, "changed");
  const again = ok(await answer(h, h.identities.analyst, fixture, 1, { outcome: "kept", body: "The plan stands as revised.", expectedSequence: 1 }), 201, "ANSWER_AGAIN");
  assert.equal(again.sequence, 2, "ANSWER_AGAIN_SEQUENCE");
  const point = ok(await send(h, h.identities.riskOwner, "GET", pointPath(fixture.assessmentId, 1)), 200, "READ_TWO_ANSWERS");
  assert.equal(point.status, "answered");
  const entries = (point.thread as Json).entries as Json[];
  assert.deepEqual(entries.map((entry) => [entry.sequence, entry.kind, entry.answerOutcome]), [[1, "answer", "changed"], [2, "answer", "kept"]], "BOTH_ANSWERS");
  assert.equal(entries[0].replacedAt, entries[1].postedAt, "EARLIER_ANSWER_REPLACED_AT");
  assert.equal(entries[1].replacedAt, null, "LATER_ANSWER_NOT_REPLACED");
  assert.equal((point.latestAnswer as Json).outcome, "kept", "LATEST_IS_THE_LATER");
  await assertCachedStatuses(h, fixture.assessmentId);
});

test("answering refuses a participant, the requesting analyst, a named owner or approver, the service identity, Maya and a malformed body, each with persistence deep-equal (D-08, D-19)", async () => {
  const h = await harnessPromise;
  const fixture = await openPointsFixture(h);
  const kept = { outcome: "kept", body: "Kept as assessed.", expectedSequence: 0 };
  await refusedUnchanged(h, fixture, () => answer(h, h.identities.riskOwner, fixture, 1, kept), 403, null, "PARTICIPANT_ANSWER");
  await refusedUnchanged(h, fixture, () => answer(h, h.identities.owner, fixture, 1, kept), 403, null, "JANE_ANSWER");
  await refusedUnchanged(h, fixture, () => answer(h, h.identities.serviceAnalystAgent, fixture, 1, kept), 403, null, "SERVICE_ANSWER");
  // Maya holds no grant: the policy refuses her before any record is read, so nothing is disclosed.
  await refusedUnchanged(h, fixture, () => answer(h, h.identities.otherRequestor, fixture, 1, kept), 403, null, "MAYA_ANSWER");
  await refusedUnchanged(h, fixture, () => answer(h, h.identities.analyst, fixture, 1, {}), 400, null, "EMPTY_BODY");
  await refusedUnchanged(h, fixture, () => answer(h, h.identities.analyst, fixture, 1, { ...kept, outcome: "maybe" }), 400, null, "OUTCOME_MAYBE");
  await refusedUnchanged(h, fixture, () => answer(h, h.identities.analyst, fixture, 1, { ...kept, body: "a".repeat(2_001) }), 400, null, "ANSWER_TOO_LONG");
  await refusedUnchanged(h, fixture, () => answer(h, h.identities.analyst, fixture, 9, kept), 404, null, "ANSWER_UNKNOWN_POINT");
  // An analyst named risk owner, then executive approver, of a Risk of the assessment (G-11).
  await h.setRiskOwnerFixture(fixture.riskIds[1], h.users.secondAnalyst);
  await refusedUnchanged(h, fixture, () => answer(h, h.identities.secondAnalyst, fixture, 1, kept), 409, "ACTOR_IS_RISK_OWNER", "NAMED_OWNER_ANSWER");
  await h.setRiskOwnerFixture(fixture.riskIds[1], h.users.riskOwner);
  await setExecutiveApproverFixture(h, fixture.riskIds[1], h.users.secondAnalyst);
  await refusedUnchanged(h, fixture, () => answer(h, h.identities.secondAnalyst, fixture, 1, kept), 409, "ACTOR_IS_EXECUTIVE_APPROVER", "NAMED_APPROVER_ANSWER");
  // The requesting analyst on their own request (G-1).
  const own = await openRoundFixture(h, { request: { requestor: h.users.secondAnalyst } });
  await raised(h, h.identities.riskOwner, own, { kind: "risk-field", riskId: own.riskIds[0], field: "treatmentPlan" }, OWNER_TREATMENT_REASON);
  await refusedUnchanged(h, own, () => answer(h, h.identities.secondAnalyst, own, 1, kept), 403, "OWN_REQUEST", "OWN_REQUEST_ANSWER");
  // The assigned analyst still answers.
  ok(await answer(h, h.identities.analyst, own, 1, kept), 201, "ASSIGNED_ANSWERS");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Task 4: the raiser's resolve, withdraw and undo, targets that leave the assessment, and release
 * ------------------------------------------------------------------------------------------------------------------- */

const CONTROL_UID = "api::csrm-control.csrm-control";
const IMPLEMENTATION_UID = "api::csrm-control-implementation.csrm-control-implementation";

async function act(h: Harness, identity: string, fixture: Fixture, pointNumber: number, which: "resolve" | "withdraw" | "undo", body: unknown): Promise<Reply> {
  return send(h, identity, "POST", `${pointPath(fixture.assessmentId, pointNumber)}/${which}`, body);
}

/* The service's clock seam: a withdrawal by the raise's Undo, as the risk owner, at `at`. */
async function withdrawAt(h: Harness, fixture: Fixture, pointNumber: number, at: Date): Promise<unknown> {
  return h.withBackendFixture(async (backend) => withdrawContestPoint({
    strapi: backend as never,
    assessmentDocumentId: fixture.assessmentId,
    pointNumber,
    caller: { documentId: h.users.riskOwner, identity: { documentId: h.users.riskOwner } },
    body: { expectedSequence: 0, viaUndo: true },
    now: () => at,
  }));
}

test("the raise's Undo withdraws an open point within two minutes and is refused at 121 seconds on the service's clock (D-06, D-09)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  for (let index = 0; index < 2; index += 1) {
    await raised(h, h.identities.riskOwner, fixture, { kind: "assessment-field", field: "summary" }, `Summary point ${index + 1}`);
  }
  const third = await raised(h, h.identities.riskOwner, fixture, { kind: "risk-field", riskId: fixture.riskIds[1], field: "riskStatement" }, "Raised by mistake");
  assert.equal(third.number, 3);
  assert.ok(typeof ((third.viewerActs as Json).undo as Json).until === "string", "RAISE_UNDO_OFFERED");
  const undone = ok(await act(h, h.identities.riskOwner, fixture, 3, "withdraw", { expectedSequence: 0, viaUndo: true }), 200, "RAISE_UNDO");
  assert.equal(undone.status, "withdrawn", "RAISE_UNDO_STATUS");
  const [entry] = (undone.thread as Json).entries as Json[];
  assert.deepEqual([entry.sequence, entry.kind, entry.viaUndo], [1, "withdrawn", true], "RAISE_UNDO_ENTRY");
  // Point 2, past the window on the injected clock.
  const stored = (await storedPoints(h, fixture.assessmentId)).find((point) => point.number === 2) as Json;
  const late = new Date(Date.parse(stored.raisedAt as string) + 121_000);
  const before = await persistence(h, fixture);
  await assert.rejects(withdrawAt(h, fixture, 2, late), (error: unknown) => error instanceof ContestPointError && error.status === 409 && error.reason === "UNDO_NOT_AVAILABLE", "UNDO_AT_121_SECONDS");
  assert.deepEqual(await persistence(h, fixture), before, "UNDO_AT_121_SECONDS_PERSISTENCE");
  // At exactly 120 seconds it is still inside the window.
  const edge = await withdrawAt(h, fixture, 2, new Date(Date.parse(stored.raisedAt as string) + 120_000)) as Json;
  assert.equal(edge.status, "withdrawn", "UNDO_AT_120_SECONDS");
  // The raise's Undo is the raiser's alone, and only on a point with no entry.
  await raised(h, h.identities.riskOwner, fixture, { kind: "assessment-field", field: "summary" }, "Point 4");
  await refusedUnchanged(h, fixture, () => act(h, h.identities.owner, fixture, 4, "withdraw", { expectedSequence: 0, viaUndo: true }), 403, "CONTEST_POINT_NOT_RAISER", "RAISE_UNDO_NOT_RAISER");
  await refusedUnchanged(h, fixture, () => act(h, h.identities.riskOwner, fixture, 1, "withdraw", { expectedSequence: 1, viaUndo: true }), 409, "UNDO_NOT_AVAILABLE", "RAISE_UNDO_NOT_ZERO");
  await refusedUnchanged(h, fixture, () => act(h, h.identities.riskOwner, fixture, 1, "resolve", { expectedSequence: 0, viaUndo: true }), 400, null, "RESOLVE_VIA_UNDO");
  await assertCachedStatuses(h, fixture.assessmentId);
});

test("only the raiser resolves an answered point and undoes it once; another participant, an analyst, an open point and a closed thread are refused (D-05, D-09, D-19; SC5)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  await raised(h, h.identities.riskOwner, fixture, { kind: "risk-field", riskId: fixture.riskIds[0], field: "treatmentPlan" }, OWNER_TREATMENT_REASON);
  await raised(h, h.identities.riskOwner, fixture, { kind: "assessment-field", field: "overallRating" }, "The overall rating ignores the second risk");
  ok(await answer(h, h.identities.analyst, fixture, 2, { outcome: "kept", body: "The overall rating follows the highest residual rating", expectedSequence: 0 }), 201, "ANSWER_POINT_2");
  await refusedUnchanged(h, fixture, () => act(h, h.identities.owner, fixture, 2, "resolve", { expectedSequence: 1 }), 403, "CONTEST_POINT_NOT_RAISER", "JANE_RESOLVES");
  await refusedUnchanged(h, fixture, () => act(h, h.identities.owner, fixture, 2, "withdraw", { expectedSequence: 1 }), 403, "CONTEST_POINT_NOT_RAISER", "JANE_WITHDRAWS");
  await refusedUnchanged(h, fixture, () => act(h, h.identities.analyst, fixture, 2, "resolve", { expectedSequence: 1 }), 403, "NOT_A_PARTICIPANT", "ANALYST_RESOLVES");
  await refusedUnchanged(h, fixture, () => act(h, h.identities.riskOwner, fixture, 1, "resolve", { expectedSequence: 0 }), 409, "CONTEST_POINT_NOT_ANSWERED", "RESOLVE_OPEN");
  await refusedUnchanged(h, fixture, () => act(h, h.identities.riskOwner, fixture, 2, "resolve", { expectedSequence: 0 }), 409, "CONTEST_POINT_CHANGED", "RESOLVE_STALE");
  await refusedUnchanged(h, fixture, () => act(h, h.identities.riskOwner, fixture, 2, "undo", { expectedSequence: 1 }), 409, "UNDO_NOT_AVAILABLE", "UNDO_AN_ANSWER");
  await refusedUnchanged(h, fixture, () => act(h, h.identities.riskOwner, fixture, 2, "resolve", { expectedSequence: "1" }), 400, null, "RESOLVE_BAD_BODY");
  const resolved = ok(await act(h, h.identities.riskOwner, fixture, 2, "resolve", { expectedSequence: 1 }), 200, "RESOLVE");
  assert.equal(resolved.status, "resolved", "RESOLVED");
  const resolution = ((resolved.thread as Json).entries as Json[]).at(-1) as Json;
  assert.deepEqual([resolution.sequence, resolution.kind, resolution.authorParts], [2, "resolved", ["risk-owner"]], "RESOLUTION_ENTRY");
  await refusedUnchanged(h, fixture, () => send(h, h.identities.owner, "POST", `${pointPath(fixture.assessmentId, 2)}/replies`, { body: "On a resolved point", expectedSequence: 2 }), 409, "CONTEST_POINT_CLOSED", "REPLY_ON_RESOLVED");
  await refusedUnchanged(h, fixture, () => act(h, h.identities.riskOwner, fixture, 2, "withdraw", { expectedSequence: 2 }), 409, "CONTEST_POINT_CLOSED", "WITHDRAW_RESOLVED");
  await refusedUnchanged(h, fixture, () => act(h, h.identities.owner, fixture, 2, "undo", { expectedSequence: 2 }), 403, "CONTEST_POINT_NOT_RAISER", "JANE_UNDOES");
  const reopened = ok(await act(h, h.identities.riskOwner, fixture, 2, "undo", { expectedSequence: 2 }), 200, "UNDO_RESOLUTION");
  assert.equal(reopened.status, "answered", "UNDO_RESTORES_ANSWERED");
  assert.equal((((reopened.thread as Json).entries as Json[]).at(-1) as Json).kind, "undo", "UNDO_ENTRY");
  await refusedUnchanged(h, fixture, () => act(h, h.identities.riskOwner, fixture, 2, "undo", { expectedSequence: 3 }), 409, "UNDO_NOT_AVAILABLE", "UNDO_AN_UNDO");
  // Withdraw from answered, round open or not, then its Undo.
  await recall(h, fixture);
  const withdrawn = ok(await act(h, h.identities.riskOwner, fixture, 2, "withdraw", { expectedSequence: 3 }), 200, "WITHDRAW_ANSWERED");
  assert.equal(withdrawn.status, "withdrawn");
  assert.equal((ok(await act(h, h.identities.riskOwner, fixture, 2, "undo", { expectedSequence: 4 }), 200, "UNDO_WITHDRAWAL")).status, "answered", "UNDO_WITHDRAWAL_RESTORES");
  const withdrawnOpen = ok(await act(h, h.identities.riskOwner, fixture, 1, "withdraw", { expectedSequence: 0 }), 200, "WITHDRAW_OPEN");
  assert.equal(withdrawnOpen.status, "withdrawn");
  await assertCachedStatuses(h, fixture.assessmentId);
});

test("a point on a removed control implementation or a withdrawn risk keeps its row, entries and snapshot and reads as no longer part of the assessment; a reinstated risk reads live again (D-10)", async () => {
  const h = await harnessPromise;
  sequence += 1;
  let implementation = "";
  const fixture = await openRoundFixture(h, {}, async (prepared) => {
    const control = await h.createFixtureDocument(CONTROL_UID, {
      controlNumber: `CTL-CON-${sequence}`, name: "Contest points control", description: "Contest points control", controlType: "Preventive", framework: "Mounted test framework", frameworkVersion: "1",
    });
    implementation = await h.createFixtureDocument(IMPLEMENTATION_UID, {
      control, risk: prepared.riskIds[0], controlStatus: "Implemented", controlOwner: h.users.riskOwner, effectivenessRating: "Effective", evidence: "Quarterly access review minutes.",
    });
  });
  const onImplementation = await raised(h, h.identities.riskOwner, fixture, { kind: "control-implementation", riskId: fixture.riskIds[0], controlImplementationId: implementation }, "The control is not implemented as recorded");
  assert.equal((onImplementation.target as Json).controlImplementationId, implementation);
  assert.equal((onImplementation.target as Json).controlName, "Contest points control");
  const onRisk = await raised(h, h.identities.owner, fixture, { kind: "risk", riskId: fixture.riskIds[1] }, "This risk is out of scope for payroll");
  ok(await send(h, h.identities.analyst, "POST", `${pointPath(fixture.assessmentId, 1)}/replies`, { body: "Which evidence is missing?", expectedSequence: 0 }), 201, "REPLY_ON_IMPLEMENTATION");
  await recall(h, fixture);
  const storedBefore = await storedPoints(h, fixture.assessmentId);
  const removed = await h.request({ path: `/api/v1/control_implementations/${encodeURIComponent(implementation)}`, identity: h.identities.analyst, init: { method: "DELETE" } });
  assert.equal(removed.status, 204, `REMOVE_IMPLEMENTATION: ${await removed.text()}`);
  const storedAfter = await storedPoints(h, fixture.assessmentId);
  assert.equal(storedAfter.length, storedBefore.length, "POINT_COUNT_AFTER_REMOVAL");
  assert.deepEqual(storedAfter.map((point) => (point.entries as Json[]).length), storedBefore.map((point) => (point.entries as Json[]).length), "ENTRY_COUNT_AFTER_REMOVAL");
  assert.equal(storedAfter[0].controlImplementation, null, "LINK_NULLED");
  assert.deepEqual(storedAfter[0].targetSnapshot, storedBefore[0].targetSnapshot, "SNAPSHOT_KEPT");
  for (const identity of [h.identities.riskOwner, h.identities.analyst]) {
    const point = ok(await send(h, identity, "GET", pointPath(fixture.assessmentId, 1)), 200, `READ_REMOVED_${identity}`);
    assert.equal(point.leftAssessment, true, `LEFT_${identity}`);
    assert.equal(point.comparison, null, `NO_COMPARISON_${identity}`);
    assert.equal((point.target as Json).label, (onImplementation.target as Json).label, `LABEL_KEPT_${identity}`);
    assert.deepEqual(point.snapshot, onImplementation.snapshot, `SNAPSHOT_SERVED_${identity}`);
    const listed = (ok(await list(h, identity, fixture), 200, `LIST_REMOVED_${identity}`) as unknown as Json[]).find((entry) => entry.number === 1) as Json;
    assert.equal(listed.leftAssessment, true, `LIST_LEFT_${identity}`);
  }
  // Withdraw the whole risk's Risk: the point stays visible to Jane with no withdrawal fact.
  const reason = "Withdrawn for the contest points test";
  const withdrawal = await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/risk_withdrawals`, { riskIds: [fixture.riskIds[1]], reason });
  assert.equal(withdrawal.status, 200, `WITHDRAW_RISK: ${withdrawal.text}`);
  const janeReply = await send(h, h.identities.owner, "GET", pointPath(fixture.assessmentId, onRisk.number as number));
  const jane = ok(janeReply, 200, "JANE_READS_WITHDRAWN");
  assert.equal(jane.leftAssessment, true, "WITHDRAWN_LEFT");
  assert.equal(jane.comparison, null, "WITHDRAWN_NO_COMPARISON");
  for (const key of ["withdrawnAt", "withdrawnBy", "withdrawalReason"]) assert.ok(!janeReply.text.includes(`"${key}"`), `WITHDRAWAL_KEY_SERVED_${key}`);
  assert.ok(!janeReply.text.includes(reason), "WITHDRAWAL_REASON_SERVED");
  const janeList = await list(h, h.identities.owner, fixture);
  assert.ok(!janeList.text.includes(reason) && !janeList.text.includes("withdrawalReason"), "WITHDRAWAL_IN_LIST");
  const reinstatement = await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/risk_reinstatements`, { riskIds: [fixture.riskIds[1]], reason: "Reinstated: in scope after all" });
  assert.equal(reinstatement.status, 200, `REINSTATE_RISK: ${reinstatement.text}`);
  const live = ok(await send(h, h.identities.owner, "GET", pointPath(fixture.assessmentId, onRisk.number as number)), 200, "JANE_READS_REINSTATED");
  assert.equal(live.leftAssessment, false, "REINSTATED_LIVE");
  assert.ok(live.comparison !== null, "REINSTATED_COMPARISON");
  await assertCachedStatuses(h, fixture.assessmentId);
});

test("after release and close every contest write is 409 ASSESSMENT_NOT_MUTABLE for whoever may make it, the analyst who takes no part is still 403 NOT_A_PARTICIPANT, and the reads stay (D-05, D-19; ruling 17)", async () => {
  const h = await harnessPromise;
  const fixture = await readyFixture(h);
  const tokens = await decideForReleaseAndClose(h, { assessmentDocumentId: fixture.assessmentId, analyst: h.identities.analyst, deciders: [{ identity: h.identities.riskOwner, documentId: h.users.riskOwner }] });
  await raised(h, h.identities.riskOwner, fixture, { kind: "risk-field", riskId: fixture.riskIds[0], field: "treatmentPlan" }, OWNER_TREATMENT_REASON, tokens.roundNumber);
  await raised(h, h.identities.riskOwner, fixture, { kind: "assessment-field", field: "overallRating" }, "The overall rating ignores the second risk", tokens.roundNumber);
  for (const pointNumber of [1, 2]) {
    ok(await answer(h, h.identities.analyst, fixture, pointNumber, { outcome: "kept", body: "Kept as assessed.", expectedSequence: 0 }), 201, `ANSWER_BEFORE_RELEASE_${pointNumber}`);
  }
  const released = await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/release`, tokens);
  assert.equal(released.status, 200, `RELEASE_AND_CLOSE: ${released.text}`);
  const target = { kind: "risk-field", riskId: fixture.riskIds[0], field: "treatmentPlan" };
  await refusedUnchanged(h, fixture, () => raise(h, h.identities.riskOwner, fixture, target, "After release", tokens.roundNumber), 409, "ASSESSMENT_NOT_MUTABLE", "RAISE_AFTER_RELEASE");
  await refusedUnchanged(h, fixture, () => send(h, h.identities.owner, "POST", `${pointPath(fixture.assessmentId, 1)}/replies`, { body: "After release", expectedSequence: 1 }), 409, "ASSESSMENT_NOT_MUTABLE", "JANE_REPLY_AFTER_RELEASE");
  await refusedUnchanged(h, fixture, () => send(h, h.identities.analyst, "POST", `${pointPath(fixture.assessmentId, 1)}/replies`, { body: "After release", expectedSequence: 1 }), 409, "ASSESSMENT_NOT_MUTABLE", "ANALYST_REPLY_AFTER_RELEASE");
  await refusedUnchanged(h, fixture, () => answer(h, h.identities.analyst, fixture, 1, { outcome: "kept", body: "After release", expectedSequence: 1 }), 409, "ASSESSMENT_NOT_MUTABLE", "ANSWER_AFTER_RELEASE");
  await refusedUnchanged(h, fixture, () => act(h, h.identities.riskOwner, fixture, 1, "resolve", { expectedSequence: 1 }), 409, "ASSESSMENT_NOT_MUTABLE", "RESOLVE_AFTER_RELEASE");
  await refusedUnchanged(h, fixture, () => act(h, h.identities.riskOwner, fixture, 2, "withdraw", { expectedSequence: 1 }), 409, "ASSESSMENT_NOT_MUTABLE", "WITHDRAW_AFTER_RELEASE");
  await refusedUnchanged(h, fixture, () => act(h, h.identities.riskOwner, fixture, 1, "undo", { expectedSequence: 1 }), 409, "ASSESSMENT_NOT_MUTABLE", "UNDO_AFTER_RELEASE");
  // Participation before mutability (ruling 17): the analyst who takes no part is refused for what they are.
  await refusedUnchanged(h, fixture, () => raise(h, h.identities.analyst, fixture, target, "Analyst after release", tokens.roundNumber), 403, "NOT_A_PARTICIPANT", "ANALYST_RAISE_AFTER_RELEASE");
  await refusedUnchanged(h, fixture, () => act(h, h.identities.analyst, fixture, 1, "resolve", { expectedSequence: 1 }), 403, "NOT_A_PARTICIPANT", "ANALYST_RESOLVE_AFTER_RELEASE");
  await refusedUnchanged(h, fixture, () => act(h, h.identities.analyst, fixture, 2, "withdraw", { expectedSequence: 1 }), 403, "NOT_A_PARTICIPANT", "ANALYST_WITHDRAW_AFTER_RELEASE");
  await refusedUnchanged(h, fixture, () => act(h, h.identities.analyst, fixture, 1, "undo", { expectedSequence: 1 }), 403, "NOT_A_PARTICIPANT", "ANALYST_UNDO_AFTER_RELEASE");
  for (const identity of [h.identities.riskOwner, h.identities.owner, h.identities.analyst]) {
    const listed = await list(h, identity, fixture);
    assert.equal(listed.status, 200, `LIST_AFTER_RELEASE_${identity}`);
    const point = ok(await send(h, identity, "GET", pointPath(fixture.assessmentId, 1)), 200, `READ_AFTER_RELEASE_${identity}`);
    const acts = point.viewerActs as Json;
    for (const name of ["reply", "answer", "resolve", "withdraw", "undo"]) assert.equal((acts[name] as Json).allowed, false, `ACT_OFFERED_AFTER_RELEASE_${name}_${identity}`);
  }
  // BC-05: after release the read's undo verdict is the write's refusal for each reader.
  const undoReads: Array<[string, string, number, string]> = [
    ["RAISER", h.identities.riskOwner, 409, "ASSESSMENT_NOT_MUTABLE"],
    ["JANE", h.identities.owner, 403, "CONTEST_POINT_NOT_RAISER"],
    ["ANALYST", h.identities.analyst, 403, "NOT_A_PARTICIPANT"],
  ];
  for (const [who, identity, status, reason] of undoReads) {
    const point = ok(await send(h, identity, "GET", pointPath(fixture.assessmentId, 1)), 200, `UNDO_READ_AFTER_RELEASE_${who}`);
    assert.deepEqual((point.viewerActs as Json).undo, { allowed: false, reason }, `UNDO_VERDICT_AFTER_RELEASE_${who}`);
    await refusedUnchanged(h, fixture, () => act(h, identity, fixture, 1, "undo", { expectedSequence: 1 }), status, reason, `UNDO_WRITE_AFTER_RELEASE_${who}`);
  }
  await assertCachedStatuses(h, fixture.assessmentId);
});

/* ---------------------------------------------------------------------------------------------------------------------
 * R1 (BC-01, BR-03, BC-06; 17.2-PLAN-CHECK ruling 41; the record's amendment of 2026-11-18): the undo closes once the
 * assessment's review or round has moved on after the undone entry, inside the window too, on the real clock.
 * ------------------------------------------------------------------------------------------------------------------- */

const OVERALL_RATING_TARGET = { kind: "assessment-field", field: "overallRating" };

/* The risk owner's two open points: 1 on R1's treatment plan, 2 on the overall rating. */
async function ownerPointsFixture(h: Harness): Promise<Fixture> {
  const fixture = await openRoundFixture(h);
  await raised(h, h.identities.riskOwner, fixture, { kind: "risk-field", riskId: fixture.riskIds[0], field: "treatmentPlan" }, OWNER_TREATMENT_REASON);
  await raised(h, h.identities.riskOwner, fixture, OVERALL_RATING_TARGET, "The overall rating ignores the second risk");
  return fixture;
}

/* The raiser's read offers the Undo of the point's last act (the control: nothing has moved on yet). */
async function undoOffered(h: Harness, fixture: Fixture, pointNumber: number, label: string): Promise<void> {
  const point = ok(await send(h, h.identities.riskOwner, "GET", pointPath(fixture.assessmentId, pointNumber)), 200, `${label}_READ`);
  assert.equal(((point.viewerActs as Json).undo as Json).allowed, true, `${label}_UNDO_OFFERED`);
}

/* The raiser's read offers no Undo, and the undo itself is 409 UNDO_NOT_AVAILABLE with persistence deep-equal. */
async function undoClosed(h: Harness, fixture: Fixture, pointNumber: number, expectedSequence: number, label: string): Promise<void> {
  const point = ok(await send(h, h.identities.riskOwner, "GET", pointPath(fixture.assessmentId, pointNumber)), 200, `${label}_READ`);
  assert.deepEqual((point.viewerActs as Json).undo, { allowed: false, reason: "UNDO_NOT_AVAILABLE" }, `${label}_UNDO_OFFERED`);
  await refusedUnchanged(h, fixture, () => act(h, h.identities.riskOwner, fixture, pointNumber, "undo", { expectedSequence }), 409, "UNDO_NOT_AVAILABLE", label);
}

async function markReviewed(h: Harness, fixture: Fixture, label = "MARK_REVIEWED"): Promise<void> {
  ok(await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/review`, {}), 200, label);
}

test("R1: withdraw, recall, Mark reviewed, then the undo inside the window: no Undo is offered and the undo is 409 UNDO_NOT_AVAILABLE with persistence deep-equal (BC-01, BR-03; ruling 41)", async () => {
  const h = await harnessPromise;
  const fixture = await ownerPointsFixture(h);
  assert.equal((ok(await act(h, h.identities.riskOwner, fixture, 2, "withdraw", { expectedSequence: 0 }), 200, "WITHDRAW_OPEN")).status, "withdrawn");
  await undoOffered(h, fixture, 2, "BEFORE_THE_RECALL");
  await recall(h, fixture);
  await undoClosed(h, fixture, 2, 1, "UNDO_AFTER_THE_RECALL");
  ok(await answer(h, h.identities.analyst, fixture, 1, { outcome: "kept", body: "Kept as assessed.", expectedSequence: 0 }), 201, "ANSWER_POINT_1");
  await markReviewed(h, fixture);
  await undoClosed(h, fixture, 2, 1, "UNDO_AFTER_THE_RECALL_AND_THE_REVIEW");
  await assertCachedStatuses(h, fixture.assessmentId);
});

test("R1: withdraw, send back, Mark reviewed, then the undo inside the window: no Undo is offered and the undo is 409 UNDO_NOT_AVAILABLE with persistence deep-equal (BC-01, BR-03; ruling 41)", async () => {
  const h = await harnessPromise;
  const fixture = await ownerPointsFixture(h);
  ok(await act(h, h.identities.riskOwner, fixture, 2, "withdraw", { expectedSequence: 0 }), 200, "WITHDRAW_OPEN");
  await undoOffered(h, fixture, 2, "BEFORE_THE_SEND_BACK");
  ok(await send(h, h.identities.riskOwner, "POST", `${base(fixture.assessmentId)}/acceptance_rounds/1/return`, { message: "Point 1 needs the plan owner changed." }), 200, "SEND_BACK");
  await undoClosed(h, fixture, 2, 1, "UNDO_AFTER_THE_SEND_BACK");
  ok(await answer(h, h.identities.analyst, fixture, 1, { outcome: "kept", body: "Kept as assessed.", expectedSequence: 0 }), 201, "ANSWER_POINT_1");
  await markReviewed(h, fixture);
  await undoClosed(h, fixture, 2, 1, "UNDO_AFTER_THE_SEND_BACK_AND_THE_REVIEW");
  await assertCachedStatuses(h, fixture.assessmentId);
});

test("R1: after a recall, withdraw then Mark reviewed: the review alone closes the undo (BC-01, BR-03; ruling 41)", async () => {
  const h = await harnessPromise;
  const fixture = await ownerPointsFixture(h);
  await recall(h, fixture);
  ok(await act(h, h.identities.riskOwner, fixture, 2, "withdraw", { expectedSequence: 0 }), 200, "WITHDRAW_AFTER_THE_RECALL");
  ok(await answer(h, h.identities.analyst, fixture, 1, { outcome: "kept", body: "Kept as assessed.", expectedSequence: 0 }), 201, "ANSWER_POINT_1");
  // A recall before the withdrawal and an answer are not the review or a round moving on after it.
  await undoOffered(h, fixture, 2, "BEFORE_THE_REVIEW");
  await markReviewed(h, fixture);
  await undoClosed(h, fixture, 2, 1, "UNDO_AFTER_THE_REVIEW");
  await assertCachedStatuses(h, fixture.assessmentId);
});

test("R1: after a recall and Mark reviewed, withdraw then submit round 2: the round's opening alone closes the undo (BC-01, BR-03; ruling 41)", async () => {
  const h = await harnessPromise;
  const fixture = await ownerPointsFixture(h);
  await recall(h, fixture);
  for (const pointNumber of [1, 2]) {
    ok(await answer(h, h.identities.analyst, fixture, pointNumber, { outcome: "kept", body: "Kept as assessed.", expectedSequence: 0 }), 201, `ANSWER_POINT_${pointNumber}`);
  }
  await markReviewed(h, fixture);
  ok(await act(h, h.identities.riskOwner, fixture, 2, "withdraw", { expectedSequence: 1 }), 200, "WITHDRAW_ANSWERED");
  // A review recorded before the withdrawal does not close its undo.
  await undoOffered(h, fixture, 2, "BEFORE_THE_SUBMISSION");
  assert.equal((ok(await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/acceptance_rounds`, {}), 201, "SUBMIT_ROUND_2")).number, 2, "ROUND_2_OPENS");
  await undoClosed(h, fixture, 2, 2, "UNDO_AFTER_THE_SUBMISSION");
  await assertCachedStatuses(h, fixture.assessmentId);
});

test("R1: after Mark reviewed on a Critical risk, withdraw then ask a second Security Analyst to approve: the ask alone closes the undo (ruling 41's widening)", async () => {
  const h = await harnessPromise;
  const fixture = await ownerPointsFixture(h);
  await recall(h, fixture);
  // R1 becomes Critical with its executive approver in the store, so the review policy asks for a peer approval.
  await h.withBackendFixture(async (backend) => {
    await (backend as unknown as { documents: (uid: string) => { update: (query: { documentId: string; data: Json }) => Promise<Json> } })
      .documents(RISK_UID).update({ documentId: fixture.riskIds[0], data: {
        // 18-06 (D-29): Almost certain × Major derives Critical on both stages, so the risk follows the scale.
        inherentLikelihood: "Almost certain", highestInherentConsequence: "Major", inherentRating: "Critical",
        residualLikelihood: "Almost certain", highestResidualConsequence: "Major", residualRating: "Critical", executiveApprover: h.users.executiveApprover,
      } });
  });
  for (const pointNumber of [1, 2]) {
    ok(await answer(h, h.identities.analyst, fixture, pointNumber, { outcome: "kept", body: "Kept as assessed.", expectedSequence: 0 }), 201, `ANSWER_POINT_${pointNumber}`);
  }
  await markReviewed(h, fixture);
  ok(await act(h, h.identities.riskOwner, fixture, 2, "withdraw", { expectedSequence: 1 }), 200, "WITHDRAW_ANSWERED");
  await undoOffered(h, fixture, 2, "BEFORE_THE_ASK");
  ok(await send(h, h.identities.analyst, "PUT", `${base(fixture.assessmentId)}/peer_approver`, { approverId: h.users.secondAnalyst, expectedApproverId: null }), 200, "ASK_PEER");
  await undoClosed(h, fixture, 2, 2, "UNDO_AFTER_THE_ASK");
  await assertCachedStatuses(h, fixture.assessmentId);
});

test("R1 (BC-06): the raise's Undo is never itself undone: /undo after it is 409 UNDO_NOT_AVAILABLE inside the window and no Undo is offered (ruling 41)", async () => {
  const h = await harnessPromise;
  const fixture = await ownerPointsFixture(h);
  const undone = ok(await act(h, h.identities.riskOwner, fixture, 2, "withdraw", { expectedSequence: 0, viaUndo: true }), 200, "RAISE_UNDO");
  assert.equal(undone.status, "withdrawn", "RAISE_UNDONE");
  await undoClosed(h, fixture, 2, 1, "UNDO_OF_THE_RAISE_UNDO");
  await assertCachedStatuses(h, fixture.assessmentId);
});

/* ---------------------------------------------------------------------------------------------------------------------
 * R2 (BC-02; 17.2-PLAN-CHECK ruling 41; the record's amendment of 2026-11-18): contest text refuses C0 controls
 * ------------------------------------------------------------------------------------------------------------------- */

test("R2: a reply, a raise's reason and an answer holding NUL, BEL or ESC are 400 with persistence deep-equal; CRLF is stored as LF (BC-02)", async () => {
  const h = await harnessPromise;
  const fixture = await ownerPointsFixture(h);
  const replies = `${pointPath(fixture.assessmentId, 1)}/replies`;
  for (const [label, control] of [["NUL", "\u0000"], ["BEL", "\u0007"], ["ESC", "\u001b"]] as const) {
    await refusedUnchanged(h, fixture, () => send(h, h.identities.owner, "POST", replies, { body: `Which bank tool${control} is meant?`, expectedSequence: 0 }), 400, null, `REPLY_${label}`);
    await refusedUnchanged(h, fixture, () => raise(h, h.identities.riskOwner, fixture, OVERALL_RATING_TARGET, `The rating${control} is wrong`), 400, null, `REASON_${label}`);
    await refusedUnchanged(h, fixture, () => answer(h, h.identities.analyst, fixture, 1, { outcome: "kept", body: `Kept${control}`, expectedSequence: 0 }), 400, null, `ANSWER_${label}`);
  }
  const posted = ok(await send(h, h.identities.owner, "POST", replies, { body: "Which bank tool\r\nis meant?\tPlease say.", expectedSequence: 0 }), 201, "REPLY_CRLF");
  assert.equal(posted.body, "Which bank tool\nis meant?\tPlease say.", "REPLY_CRLF_STORED_AS_LF");
  await assertCachedStatuses(h, fixture.assessmentId);
});

/* ---------------------------------------------------------------------------------------------------------------------
 * BC-04 (17.2-REVIEW.md): an assessment whose request link is gone, a state only stored data reaches
 * ------------------------------------------------------------------------------------------------------------------- */

const FABRICATED_ASSESSMENT_ID = "e2emissingrecord00000000";

/* Removes the assessment's request link directly in the store. */
async function removeRequestLinkFixture(h: Harness, assessmentId: string): Promise<void> {
  await h.withBackendFixture(async (backend) => {
    await (backend as unknown as { documents: (uid: string) => { update: (query: { documentId: string; data: Json }) => Promise<Json> } })
      .documents(ASSESSMENT_UID).update({ documentId: assessmentId, data: { assessmentRequest: null } });
  });
}

test("BC-04: on an assessment whose request link is gone, a caller who is not a human Security Analyst gets the missing assessment's 404 body on every contest write, never a 500, with persistence deep-equal", async () => {
  const h = await harnessPromise;
  const fixture = await ownerPointsFixture(h);
  await removeRequestLinkFixture(h, fixture.assessmentId);
  const writes: Array<[string, (assessmentId: string) => [string, Json]]> = [
    ["RAISE", (assessmentId) => [pointsPath(assessmentId), { roundNumber: 1, target: OVERALL_RATING_TARGET, reason: "The rating is wrong" }]],
    ["REPLY", (assessmentId) => [`${pointPath(assessmentId, 1)}/replies`, { body: "Which bank tool is meant?", expectedSequence: 0 }]],
    ["RESOLVE", (assessmentId) => [`${pointPath(assessmentId, 1)}/resolve`, { expectedSequence: 0 }]],
    ["WITHDRAW", (assessmentId) => [`${pointPath(assessmentId, 1)}/withdraw`, { expectedSequence: 0 }]],
    ["RAISE_UNDO", (assessmentId) => [`${pointPath(assessmentId, 1)}/withdraw`, { expectedSequence: 0, viaUndo: true }]],
    // An undo's expectedSequence starts at 1 (a 0 is a malformed body, 400 before any record is read).
    ["UNDO", (assessmentId) => [`${pointPath(assessmentId, 1)}/undo`, { expectedSequence: 1 }]],
  ];
  for (const [who, identity] of [["MAYA", h.identities.otherRequestor], ["RISK_OWNER", h.identities.riskOwner], ["JANE", h.identities.owner]] as const) {
    for (const [label, write] of writes) {
      const [path, body] = write(fixture.assessmentId);
      const reply = await refusedUnchanged(h, fixture, () => send(h, identity, "POST", path, body), 404, null, `${who}_${label}`);
      const [fabricatedPath, fabricatedBody] = write(FABRICATED_ASSESSMENT_ID);
      const fabricated = await send(h, identity, "POST", fabricatedPath, fabricatedBody);
      assert.equal(fabricated.status, 404, `${who}_${label}_FABRICATED_STATUS`);
      assert.deepEqual(JSON.parse(reply.text), JSON.parse(fabricated.text), `${who}_${label}_READS_AS_MISSING`);
    }
  }
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Code review BC-03 and TS-03 (17.2-REVIEW.md; TE-11; ruling 39 decision 1): every contest operation, send back and the
 * history refuse an unrelated Requestor exactly as an assessment id no record holds, at every stage, so no route reveals
 * that the assessment exists. B1's BC-04 case covers an assessment whose request link is gone; these cover real ones.
 * ------------------------------------------------------------------------------------------------------------------- */

type ParityOperation = { label: string; method: "GET" | "POST"; path: (assessmentId: string) => string; body?: Json };

/* The eight point operations, the raise's Undo, send back and the history, on `pointNumber` and `roundNumber`. */
function parityOperations(pointNumber: number, roundNumber: number): ParityOperation[] {
  const point = (assessmentId: string) => pointPath(assessmentId, pointNumber);
  return [
    { label: "LIST", method: "GET", path: pointsPath },
    { label: "READ", method: "GET", path: point },
    { label: "RAISE", method: "POST", path: pointsPath, body: { roundNumber, target: OVERALL_RATING_TARGET, reason: "Maya's challenge" } },
    { label: "REPLY", method: "POST", path: (id) => `${point(id)}/replies`, body: { body: "Maya's reply", expectedSequence: 0 } },
    { label: "ANSWER", method: "POST", path: (id) => `${point(id)}/answers`, body: { outcome: "kept", body: "Maya's answer", expectedSequence: 0 } },
    { label: "RESOLVE", method: "POST", path: (id) => `${point(id)}/resolve`, body: { expectedSequence: 1 } },
    { label: "WITHDRAW", method: "POST", path: (id) => `${point(id)}/withdraw`, body: { expectedSequence: 0 } },
    { label: "RAISE_UNDO", method: "POST", path: (id) => `${point(id)}/withdraw`, body: { expectedSequence: 0, viaUndo: true } },
    { label: "UNDO", method: "POST", path: (id) => `${point(id)}/undo`, body: { expectedSequence: 1 } },
    { label: "SEND_BACK", method: "POST", path: (id) => `${base(id)}/acceptance_rounds/${roundNumber}/return`, body: { message: "Maya's send back" } },
    { label: "HISTORY", method: "GET", path: (id) => `${base(id)}/history` },
  ];
}

/*
 * The parity helper: each operation as `identity` on the real assessment and on a fabricated id, with equal status,
 * deep-equal parsed bodies and persistence deep-equal. The policy refuses the answer before any record is read (no
 * Requestor holds its grant), so it is 403 on both; everything else is the missing assessment's 404.
 */
async function assertRefusedAsMissing(h: Harness, identity: string, who: string, fixture: Fixture, pointNumber: number, roundNumber: number, stage: string): Promise<void> {
  for (const operation of parityOperations(pointNumber, roundNumber)) {
    const label = `${who}_${operation.label}_${stage}`;
    const before = await persistence(h, fixture);
    const real = await send(h, identity, operation.method, operation.path(fixture.assessmentId), operation.body);
    const fabricated = await send(h, identity, operation.method, operation.path(FABRICATED_ASSESSMENT_ID), operation.body);
    assert.equal(real.status, operation.label === "ANSWER" ? 403 : 404, `${label}: ${real.status} ${real.text}`);
    assert.equal(real.status, fabricated.status, `${label}_STATUS_DIFFERS_FROM_A_FABRICATED_ID: ${fabricated.text}`);
    assert.deepEqual(JSON.parse(real.text), JSON.parse(fabricated.text), `${label}_READS_AS_MISSING`);
    assert.deepEqual(await persistence(h, fixture), before, `${label}_PERSISTENCE`);
  }
}

/* A released and closed assessment with two answered points of the risk owner's, and the round it was released in. */
async function releasedFixture(h: Harness): Promise<{ fixture: Fixture; roundNumber: number }> {
  const fixture = await readyFixture(h);
  const tokens = await decideForReleaseAndClose(h, { assessmentDocumentId: fixture.assessmentId, analyst: h.identities.analyst, deciders: [{ identity: h.identities.riskOwner, documentId: h.users.riskOwner }] });
  await raised(h, h.identities.riskOwner, fixture, { kind: "risk-field", riskId: fixture.riskIds[0], field: "treatmentPlan" }, OWNER_TREATMENT_REASON, tokens.roundNumber);
  ok(await answer(h, h.identities.analyst, fixture, 1, { outcome: "kept", body: "Kept as assessed.", expectedSequence: 0 }), 201, "ANSWER_BEFORE_RELEASE");
  const released = await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/release`, tokens);
  assert.equal(released.status, 200, `RELEASE_AND_CLOSE: ${released.text}`);
  return { fixture, roundNumber: tokens.roundNumber };
}

test("every contest operation, the raise's Undo, send back and the history refuse Maya exactly as a fabricated assessment id, before submission, during the round and after release, and again once she holds an open point on her own contested assessment (BC-03, TS-03; TE-11; ruling 39 decision 1)", async () => {
  const h = await harnessPromise;
  const before = await readyFixture(h);
  const round = await twoPointsFixture(h);
  const released = await releasedFixture(h);
  const stages: Array<[string, Fixture, number]> = [["BEFORE_SUBMISSION", before, 1], ["ROUND", round, 1], ["RELEASED", released.fixture, released.roundNumber]];
  for (const [stage, fixture, roundNumber] of stages) await assertRefusedAsMissing(h, h.identities.otherRequestor, "MAYA", fixture, 1, roundNumber, stage);
  // A second Requestor who takes part in a contest of her own: Maya's own request, its round open and her open point 1.
  const own = await openRoundFixture(h, { request: { requestor: h.users.otherRequestor } });
  const mine = await raised(h, h.identities.otherRequestor, own, OVERALL_RATING_TARGET, "Maya's own point");
  assert.deepEqual([mine.number, mine.status, mine.raiserParts], [1, "open", ["requestor"]], "MAYA'S_OWN_POINT");
  ok(await send(h, h.identities.otherRequestor, "GET", pointPath(own.assessmentId, 1)), 200, "MAYA_READS_HER_OWN_POINT");
  for (const [stage, fixture, roundNumber] of stages) await assertRefusedAsMissing(h, h.identities.otherRequestor, "MAYA_WITH_HER_OWN_POINT", fixture, 1, roundNumber, stage);
  await assertCachedStatuses(h, round.assessmentId);
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Code review TS-04 (17.2-REVIEW.md): a former participant, renamed off their risks after raising, reads every act of
 * the raiser's, and the raise, exactly as a missing assessment, with persistence deep-equal. Send back's former risk
 * owner is in send-back.integration.test.ts.
 * ------------------------------------------------------------------------------------------------------------------- */

test("a former raiser renamed off their risks after raising gets the missing assessment's 404 on resolve, withdraw, undo, the raise's Undo and raise, with persistence deep-equal (TS-04; D-19; G-12)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  // Point 1 answered (for resolve), point 2 open (for withdraw and the raise's Undo), point 3 withdrawn (for undo).
  await raised(h, h.identities.riskOwner, fixture, { kind: "risk-field", riskId: fixture.riskIds[0], field: "treatmentPlan" }, OWNER_TREATMENT_REASON);
  await raised(h, h.identities.riskOwner, fixture, OVERALL_RATING_TARGET, "The overall rating ignores the second risk");
  await raised(h, h.identities.riskOwner, fixture, { kind: "assessment-field", field: "summary" }, "The summary misses the bank's tool");
  ok(await answer(h, h.identities.analyst, fixture, 1, { outcome: "kept", body: "Kept as assessed.", expectedSequence: 0 }), 201, "ANSWER_POINT_1");
  ok(await act(h, h.identities.riskOwner, fixture, 3, "withdraw", { expectedSequence: 0 }), 200, "WITHDRAW_POINT_3");
  // The controls: before the rename, the raiser is offered each act.
  const offered = ok(await send(h, h.identities.riskOwner, "GET", pointPath(fixture.assessmentId, 3)), 200, "READ_BEFORE_THE_RENAME");
  assert.equal(((offered.viewerActs as Json).undo as Json).allowed, true, "UNDO_OFFERED_BEFORE_THE_RENAME");
  for (const riskId of fixture.riskIds) await h.setRiskOwnerFixture(riskId, h.users.executiveApprover);
  const acts: Array<[string, (assessmentId: string) => string, Json]> = [
    ["RESOLVE", (id) => `${pointPath(id, 1)}/resolve`, { expectedSequence: 1 }],
    ["WITHDRAW", (id) => `${pointPath(id, 2)}/withdraw`, { expectedSequence: 0 }],
    ["RAISE_UNDO", (id) => `${pointPath(id, 2)}/withdraw`, { expectedSequence: 0, viaUndo: true }],
    ["UNDO", (id) => `${pointPath(id, 3)}/undo`, { expectedSequence: 1 }],
    ["RAISE", (id) => pointsPath(id), { roundNumber: 1, target: OVERALL_RATING_TARGET, reason: "Raised after leaving" }],
  ];
  for (const [label, path, body] of acts) {
    const reply = await refusedUnchanged(h, fixture, () => send(h, h.identities.riskOwner, "POST", path(fixture.assessmentId), body), 404, null, `FORMER_RAISER_${label}`);
    const fabricated = await send(h, h.identities.riskOwner, "POST", path(FABRICATED_ASSESSMENT_ID), body);
    assert.deepEqual([reply.status, JSON.parse(reply.text)], [fabricated.status, JSON.parse(fabricated.text)], `FORMER_RAISER_${label}_READS_AS_MISSING`);
  }
  await assertCachedStatuses(h, fixture.assessmentId);
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Code review TS-05 (b) (17.2-REVIEW.md): the races, made observable. The harness's SQLite serialises every transaction,
 * so two requests sent together prove only the serialised outcome. This seam (in this file only) parks the first act
 * inside its lock, at its first read of the points, sends the second act, proves it waits, then lets the first go.
 * ------------------------------------------------------------------------------------------------------------------- */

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

/* Whether `pending` is still unsettled after `ms`: the second act waits for the first act's lock. */
async function stillWaiting(pending: Promise<unknown>, ms = 1_500): Promise<boolean> {
  let settled = false;
  pending.then(() => { settled = true; }, () => { settled = true; });
  await new Promise((resolve) => setTimeout(resolve, ms));
  return !settled;
}

/* Parks `first` at `operation` on the points, sends `second` while it waits, proves `second` waits, and returns both replies. */
async function race(h: Harness, operation: "count" | "findMany", first: () => Promise<Reply>, second: () => Promise<Reply>, label: string): Promise<[Reply, Reply]> {
  return withParkedRead(h, POINT_UID, operation, async (seam) => {
    const one = first();
    const early = one.then((reply) => { throw new Error(`${label}_FIRST_SETTLED_BEFORE_IT_WAS_PARKED: ${reply.status} ${reply.text}`); });
    early.catch(() => undefined);
    await Promise.race([seam.reached, early]);
    const two = second();
    assert.ok(await stillWaiting(two), `${label}_THE_SECOND_ACT_DID_NOT_WAIT_FOR_THE_FIRST'S_LOCK`);
    seam.release();
    return Promise.all([one, two]);
  });
}

async function entriesOf(h: Harness, fixture: Fixture, pointNumber: number): Promise<Json[]> {
  return ((await storedPoints(h, fixture.assessmentId)).find((point) => point.number === pointNumber)?.entries ?? []) as Json[];
}

test("two answers to one point at once: the first lands and the second waits, then is 409 CONTEST_POINT_CHANGED, with one entry (TS-05; D-08)", async () => {
  const h = await harnessPromise;
  const fixture = await openPointsFixture(h);
  const kept = { outcome: "kept", body: "Kept as assessed.", expectedSequence: 0 };
  const [first, second] = await race(h, "findMany",
    () => answer(h, h.identities.analyst, fixture, 1, kept),
    () => answer(h, h.identities.secondAnalyst, fixture, 1, { ...kept, body: "Kept by the second analyst." }), "TWO_ANSWERS");
  assert.equal(ok(first, 201, "FIRST_ANSWER").sequence, 1, "FIRST_ANSWER_SEQUENCE");
  refused(second, 409, "CONTEST_POINT_CHANGED", "SECOND_ANSWER");
  assert.deepEqual((await entriesOf(h, fixture, 1)).map((entry) => [entry.sequence, entry.kind, entry.author]), [[1, "answer", h.users.analyst]], "ONE_ENTRY");
  await assertCachedStatuses(h, fixture.assessmentId);
});

test("a raise at the cap by two requests at once: the 20th lands, the other waits and is 409 CONTEST_POINT_LIMIT per-person, and the numbers stay 1 to 20 (TS-05; D-06)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  for (let index = 1; index <= 19; index += 1) await raised(h, h.identities.riskOwner, fixture, { kind: "assessment-field", field: "summary" }, `Point ${index} on the summary`);
  const [first, second] = await race(h, "count",
    () => raise(h, h.identities.riskOwner, fixture, OVERALL_RATING_TARGET, "The 20th point"),
    () => raise(h, h.identities.riskOwner, fixture, OVERALL_RATING_TARGET, "The 21st point"), "RAISE_AT_THE_CAP");
  assert.equal(ok(first, 201, "THE_20TH").number, 20, "THE_20TH_NUMBER");
  refused(second, 409, "CONTEST_POINT_LIMIT", "THE_21ST");
  assert.equal((second.details as Json).limit, "per-person", "THE_21ST_LIMIT");
  assert.deepEqual((await storedPoints(h, fixture.assessmentId)).map((point) => point.number), Array.from({ length: 20 }, (_, index) => index + 1), "TWENTY_POINTS_NUMBERED_ONCE");
});

test("send back against the answer of the sender's only open point, each order: the answer first makes send back 409 SEND_BACK_NEEDS_OPEN_POINT; send back first returns the round and the answer still lands (TS-05; D-11)", async () => {
  const h = await harnessPromise;
  const kept = { outcome: "kept", body: "Kept as assessed.", expectedSequence: 0 };
  const sendBack = (fixture: Fixture) => send(h, h.identities.riskOwner, "POST", `${base(fixture.assessmentId)}/acceptance_rounds/1/return`, { message: "Point 1 needs the plan owner changed." });
  const roundOf = async (fixture: Fixture) => h.withBackendFixture(async (backend) => documents(backend, ROUND_UID).findMany({ filters: { assessment: { documentId: { $eq: fixture.assessmentId } } }, sort: ["number:asc"] }));

  const answerFirst = await openRoundFixture(h);
  await raised(h, h.identities.riskOwner, answerFirst, { kind: "risk-field", riskId: answerFirst.riskIds[0], field: "treatmentPlan" }, OWNER_TREATMENT_REASON);
  const [answered, refusedBack] = await race(h, "findMany", () => answer(h, h.identities.analyst, answerFirst, 1, kept), () => sendBack(answerFirst), "ANSWER_FIRST");
  ok(answered, 201, "ANSWER_FIRST_ANSWER");
  refused(refusedBack, 409, "SEND_BACK_NEEDS_OPEN_POINT", "ANSWER_FIRST_SEND_BACK");
  const [stillOpen] = await roundOf(answerFirst);
  assert.deepEqual([stillOpen.closedAt ?? null, stillOpen.outcome ?? null], [null, null], "ANSWER_FIRST_ROUND_STAYS_OPEN");

  const sendBackFirst = await openRoundFixture(h);
  await raised(h, h.identities.riskOwner, sendBackFirst, { kind: "risk-field", riskId: sendBackFirst.riskIds[0], field: "treatmentPlan" }, OWNER_TREATMENT_REASON);
  const [returned, answeredAfter] = await race(h, "count", () => sendBack(sendBackFirst), () => answer(h, h.identities.analyst, sendBackFirst, 1, kept), "SEND_BACK_FIRST");
  assert.equal(ok(returned, 200, "SEND_BACK_FIRST_SEND_BACK").outcome, "returned", "SEND_BACK_FIRST_RETURNED");
  ok(answeredAfter, 201, "SEND_BACK_FIRST_ANSWER");
  const [closed] = await roundOf(sendBackFirst);
  assert.equal(closed.outcome, "returned", "SEND_BACK_FIRST_ROUND_RETURNED");
  await assertCachedStatuses(h, answerFirst.assessmentId);
  await assertCachedStatuses(h, sendBackFirst.assessmentId);
});

test("resolve against a reply with the same expectedSequence, each order: the resolution first makes the reply 409 CONTEST_POINT_CLOSED; the reply first makes the resolution 409 CONTEST_POINT_CHANGED (TS-05; D-07, D-09)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  for (const reason of ["Point 1 on the treatment plan", "Point 2 on the treatment plan"]) {
    await raised(h, h.identities.riskOwner, fixture, { kind: "risk-field", riskId: fixture.riskIds[0], field: "treatmentPlan" }, reason);
  }
  for (const pointNumber of [1, 2]) ok(await answer(h, h.identities.analyst, fixture, pointNumber, { outcome: "kept", body: "Kept as assessed.", expectedSequence: 0 }), 201, `ANSWER_${pointNumber}`);
  const reply = (pointNumber: number) => send(h, h.identities.owner, "POST", `${pointPath(fixture.assessmentId, pointNumber)}/replies`, { body: "Which bank tool is meant?", expectedSequence: 1 });
  const [resolved, lateReply] = await race(h, "findMany", () => act(h, h.identities.riskOwner, fixture, 1, "resolve", { expectedSequence: 1 }), () => reply(1), "RESOLVE_FIRST");
  assert.equal(ok(resolved, 200, "RESOLVE_FIRST_RESOLVE").status, "resolved");
  refused(lateReply, 409, "CONTEST_POINT_CLOSED", "RESOLVE_FIRST_REPLY");
  const [replied, lateResolve] = await race(h, "findMany", () => reply(2), () => act(h, h.identities.riskOwner, fixture, 2, "resolve", { expectedSequence: 1 }), "REPLY_FIRST");
  assert.equal(ok(replied, 201, "REPLY_FIRST_REPLY").sequence, 2);
  refused(lateResolve, 409, "CONTEST_POINT_CHANGED", "REPLY_FIRST_RESOLVE");
  assert.deepEqual((await entriesOf(h, fixture, 1)).map((entry) => entry.kind), ["answer", "resolved"], "POINT_1_ENTRIES");
  assert.deepEqual((await entriesOf(h, fixture, 2)).map((entry) => entry.kind), ["answer", "reply"], "POINT_2_ENTRIES");
  await assertCachedStatuses(h, fixture.assessmentId);
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Code review TS-06 (17.2-REVIEW.md; Write Discipline; T-17.2-16): a failure forced after each write of an act leaves
 * nothing written, answers the bare 500, and a retry lands once.
 * ------------------------------------------------------------------------------------------------------------------- */

const NOTIFICATION_UID = "api::csrm-notification.csrm-notification";

/* The request's notifications, every stored field with the recipient's documentId, read state included. */
async function notificationRows(h: Harness, requestId: string): Promise<Json[]> {
  const rows = await h.withBackendFixture(async (backend) => documents(backend, NOTIFICATION_UID).findMany({
    filters: { assessmentRequest: { documentId: { $eq: requestId } } },
    populate: { recipient: { fields: ["documentId"] } },
    sort: ["id:asc"],
  }));
  return rows.map((row) => ({ ...row, recipient: relationId(row.recipient) }));
}

/* Everything an act could write: the points and entries, the assessment, its rounds, request and risks, and the notifications. */
async function actPersistence(h: Harness, fixture: Fixture): Promise<unknown[]> {
  return [await persistence(h, fixture), await notificationRows(h, fixture.requestId)];
}

/* Performs the `n`th `operation` on `uid`, then throws (send back's withFailureAfterTheClose form); counts the writes made. */
async function withFailureAfterWrite<T>(h: Harness, uid: string, operation: "create" | "update", n: number, action: () => Promise<T>): Promise<{ result: T; writes: number }> {
  return h.withBackendFixture(async (backend) => {
    const service = (backend as unknown as { documents: (uid: string) => Record<string, (input: never) => Promise<unknown>> }).documents(uid);
    const original = service[operation];
    let writes = 0;
    service[operation] = (async (input: never) => {
      const written = await original.call(service, input);
      writes += 1;
      if (writes === n) throw new Error(`forced failure after ${uid} ${operation}: infrastructure detail`);
      return written;
    }) as never;
    try {
      return { result: await action(), writes };
    } finally {
      service[operation] = original;
    }
  });
}

/* Throws at the `n`th `operation` read on `uid`: a failure after every write the act made before that read. */
async function withFailureAtRead<T>(h: Harness, uid: string, operation: "findMany", n: number, action: () => Promise<T>): Promise<{ result: T; reads: number }> {
  return h.withBackendFixture(async (backend) => {
    const service = (backend as unknown as { documents: (uid: string) => Record<string, (input: never) => Promise<unknown>> }).documents(uid);
    const original = service[operation];
    let reads = 0;
    service[operation] = (async (input: never) => {
      reads += 1;
      if (reads === n) throw new Error(`forced failure at ${uid} ${operation}: infrastructure detail`);
      return original.call(service, input);
    }) as never;
    try {
      return { result: await action(), reads };
    } finally {
      service[operation] = original;
    }
  });
}

type ForcedFailure = { position: string; force: (action: () => Promise<Reply>) => Promise<Reply> };

/* The harness's own failure at the `n`th write, and this file's failure after one. */
const failAt = (h: Harness, uid: string, operation: "create" | "update", position: string): ForcedFailure =>
  ({ position, force: (action) => h.withDocumentWriteFailure(uid, operation, 1, action) });
const failAfter = (h: Harness, uid: string, operation: "create" | "update", position: string): ForcedFailure =>
  ({ position, force: async (action) => {
    const forced = await withFailureAfterWrite(h, uid, operation, 1, action);
    assert.equal(forced.writes, 1, `${position}_THE_WRITE_WAS_NOT_MADE_BEFORE_THE_FAILURE`);
    return forced.result;
  } });
const failAtRead = (h: Harness, uid: string, position: string): ForcedFailure =>
  ({ position, force: async (action) => (await withFailureAtRead(h, uid, "findMany", 1, action)).result });

/* Each failure leaves persistence deep-equal and the cached statuses true, answers a bare 500; then the retry lands once. */
async function assertAtomic(h: Harness, fixture: Fixture, label: string, failures: readonly ForcedFailure[], action: () => Promise<Reply>, landed: number): Promise<Reply> {
  for (const failure of failures) {
    const before = await actPersistence(h, fixture);
    const reply = await failure.force(action);
    assert.equal(reply.status, 500, `${label}_${failure.position}: ${reply.status} ${reply.text}`);
    assert.equal(reply.data, null, `${label}_${failure.position}_DATA`);
    assert.doesNotMatch(reply.text, /infrastructure detail|forced failure|csrm-|SQLITE|knex/iu, `${label}_${failure.position}_DETAIL_LEAKED: ${reply.text}`);
    assert.deepEqual(await actPersistence(h, fixture), before, `${label}_${failure.position}_PERSISTED`);
    await assertCachedStatuses(h, fixture.assessmentId);
  }
  const entriesBefore = (await storedPoints(h, fixture.assessmentId)).reduce((sum, point) => sum + (point.entries as Json[]).length, 0);
  const pointsBefore = (await storedPoints(h, fixture.assessmentId)).length;
  const retried = await action();
  assert.equal(retried.status, landed, `${label}_RETRY: ${retried.status} ${retried.text}`);
  const after = await storedPoints(h, fixture.assessmentId);
  const grown = label === "RAISE" ? after.length - pointsBefore : after.reduce((sum, point) => sum + (point.entries as Json[]).length, 0) - entriesBefore;
  assert.equal(grown, 1, `${label}_RETRY_LANDED_ONCE`);
  await assertCachedStatuses(h, fixture.assessmentId);
  return retried;
}

test("a forced failure after the point, an entry, its cached status, its notification or its read-state change leaves nothing written for raise, reply, answer, resolve, withdraw and undo; each answers the bare 500 and its retry lands once (TS-06; Write Discipline; T-17.2-16)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  // Raise: the point, then the assigned analyst's notification.
  await assertAtomic(h, fixture, "RAISE", [
    failAt(h, NOTIFICATION_UID, "create", "AFTER_THE_POINT"),
    failAfter(h, NOTIFICATION_UID, "create", "AFTER_THE_NOTIFICATION"),
  ], () => raise(h, h.identities.riskOwner, fixture, { kind: "risk-field", riskId: fixture.riskIds[0], field: "treatmentPlan" }, OWNER_TREATMENT_REASON), 201);
  for (const reason of ["Point 2 on the overall rating", "Point 3 on the overall rating", "Point 4 on the overall rating"]) {
    await raised(h, h.identities.riskOwner, fixture, OVERALL_RATING_TARGET, reason);
  }
  // Reply and answer: the entry, the cached status, then the notification (the raiser, and the analysts it tells).
  const replyOrAnswer = (position: string) => [
    failAt(h, POINT_UID, "update", `${position}_AFTER_THE_ENTRY`),
    failAt(h, NOTIFICATION_UID, "create", `${position}_AFTER_THE_STATUS`),
    failAfter(h, NOTIFICATION_UID, "create", `${position}_AFTER_THE_NOTIFICATION`),
  ];
  await assertAtomic(h, fixture, "REPLY", replyOrAnswer("REPLY"), () => send(h, h.identities.owner, "POST", `${pointPath(fixture.assessmentId, 1)}/replies`, { body: "Which bank tool is meant?", expectedSequence: 0 }), 201);
  await assertAtomic(h, fixture, "ANSWER", replyOrAnswer("ANSWER"), () => answer(h, h.identities.analyst, fixture, 2, { outcome: "kept", body: "Kept as assessed.", expectedSequence: 0 }), 201);
  // Resolve, withdraw and undo tell nobody: the entry, the cached status, then the read-state change, after which the
  // act reads the risks for its projection.
  const closingAct = (position: string) => [
    failAt(h, POINT_UID, "update", `${position}_AFTER_THE_ENTRY`),
    failAfter(h, POINT_UID, "update", `${position}_AFTER_THE_STATUS`),
    failAtRead(h, RISK_UID, `${position}_AFTER_THE_READ_STATE`),
  ];
  await assertAtomic(h, fixture, "RESOLVE", closingAct("RESOLVE"), () => act(h, h.identities.riskOwner, fixture, 2, "resolve", { expectedSequence: 1 }), 200);
  await assertAtomic(h, fixture, "WITHDRAW", closingAct("WITHDRAW"), () => act(h, h.identities.riskOwner, fixture, 3, "withdraw", { expectedSequence: 0 }), 200);
  await assertAtomic(h, fixture, "UNDO", closingAct("UNDO"), () => act(h, h.identities.riskOwner, fixture, 3, "undo", { expectedSequence: 1 }), 200);
  assert.deepEqual((await storedPoints(h, fixture.assessmentId)).map((point) => [point.number, point.status, (point.entries as Json[]).map((entry) => entry.kind)]), [
    [1, "open", ["reply"]], [2, "resolved", ["answer", "resolved"]], [3, "open", ["withdrawn", "undo"]], [4, "open", []],
  ], "EACH_ACT_LANDED_ONCE");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Code review TS-07 (17.2-REVIEW.md; the record's "Refusals at raise"): a target is scoped to the raiser's projection of
 * this assessment, and a point on a risk now being prepared discloses nothing of what is masked.
 * ------------------------------------------------------------------------------------------------------------------- */

test("Jane raising on another assessment's risk, a field of it, its control implementation, or a follow-up that exists only there gets 404 with persistence deep-equal on both assessments (TS-07; D-04)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  sequence += 1;
  let implementation = "";
  // A second contested assessment, on Maya's request, with a control implementation on its first risk and a point 1.
  const other = await openRoundFixture(h, { request: { requestor: h.users.otherRequestor } }, async (prepared) => {
    const control = await h.createFixtureDocument(CONTROL_UID, {
      controlNumber: `CTL-CON-X${sequence}`, name: "Another assessment's control", description: "Another assessment's control", controlType: "Preventive", framework: "Mounted test framework", frameworkVersion: "1",
    });
    implementation = await h.createFixtureDocument(IMPLEMENTATION_UID, {
      control, risk: prepared.riskIds[0], controlStatus: "Implemented", controlOwner: h.users.riskOwner, effectivenessRating: "Effective", evidence: "Another assessment's evidence.",
    });
  });
  await raised(h, h.identities.riskOwner, other, { kind: "control-implementation", riskId: other.riskIds[0], controlImplementationId: implementation }, "Point 1 of the other assessment");
  const both = async () => [await persistence(h, fixture), await persistence(h, other)];
  const raises: Array<[string, Json]> = [
    ["ITS_RISK", { roundNumber: 1, target: { kind: "risk", riskId: other.riskIds[0] }, reason: "On another assessment's risk" }],
    ["ITS_RISK_FIELD", { roundNumber: 1, target: { kind: "risk-field", riskId: other.riskIds[0], field: "treatmentPlan" }, reason: "On another assessment's plan" }],
    ["ITS_CONTROL_IMPLEMENTATION", { roundNumber: 1, target: { kind: "control-implementation", riskId: other.riskIds[0], controlImplementationId: implementation }, reason: "On another assessment's control" }],
    ["ITS_CONTROL_UNDER_THIS_RISK", { roundNumber: 1, target: { kind: "control-implementation", riskId: fixture.riskIds[0], controlImplementationId: implementation }, reason: "Another assessment's control under this risk" }],
    ["A_FOLLOW_UP_ONLY_THERE", { roundNumber: 1, target: OVERALL_RATING_TARGET, reason: "Following up point 1 there", followsUpPointNumber: 1 }],
  ];
  for (const [label, body] of raises) {
    const before = await both();
    const reply = await send(h, h.identities.owner, "POST", pointsPath(fixture.assessmentId), body);
    refused(reply, 404, null, `JANE_${label}`);
    assert.ok(!reply.text.includes("Another assessment") && !reply.text.includes(other.riskNumbers[0]), `JANE_${label}_DISCLOSED`);
    assert.deepEqual(await both(), before, `JANE_${label}_PERSISTENCE`);
  }
  // The control: Jane raises on this assessment's own risk.
  ok(await raise(h, h.identities.owner, fixture, { kind: "risk", riskId: fixture.riskIds[0] }, "On this assessment's risk"), 201, "JANE_ON_THIS_RISK");
});

type CompiledRiskProposals = { settledRiskProposalJob: (strapi: unknown, jobId: string) => Promise<Json | null> };
const RUN_UID = "api::csrm-ai-run.csrm-ai-run";
const STRAPI_DIR = path.resolve(__dirname, "..", "..", "..");

test("a point whose risk is now being prepared (an open AI risk proposal) discloses nothing masked: Jane's point read, list and history hold neither the risk's live values nor the proposal's, and the comparison is null (TS-07; Phase 17 D-26)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  const [riskId] = fixture.riskIds;
  const point = await raised(h, h.identities.owner, fixture, { kind: "risk", riskId }, "Which bank tool is meant for this risk?");
  await recall(h, fixture);
  // Between rounds the analyst revises the risk: the control, Jane's comparison names the change.
  const LIVE = "Payroll Operations signs every batch with the bank's token (revised, unshared)";
  await h.updateFixtureDocument(RISK_UID as never, riskId, { treatmentPlan: LIVE });
  const revised = ok(await send(h, h.identities.owner, "GET", pointPath(fixture.assessmentId, point.number as number)), 200, "JANE_READS_THE_REVISION");
  assert.ok(JSON.stringify(revised.comparison).includes(LIVE), "THE_CONTROL_COMPARISON_DOES_NOT_NAME_THE_REVISION");
  // The analyst opens a risk proposal on the risk: its rewrite job, with one undecided change on it.
  const started = await send(h, h.identities.analyst, "POST", `/api/v1/risks/${encodeURIComponent(riskId)}/rewrite`, {});
  assert.equal(started.status, 202, `REWRITE_NOT_STARTED: ${started.text}`);
  const workflow = require(path.join(STRAPI_DIR, "dist", "src", "csrm", "ai", "risk-proposals", "risk-proposal-workflow.js")) as CompiledRiskProposals;
  const jobId = String((started.data as Json).jobId);
  assert.ok(await h.withBackendFixture((backend) => workflow.settledRiskProposalJob(backend, jobId)), "REWRITE_JOB_NOT_FOUND");
  const job = ok(await send(h, h.identities.analyst, "GET", `/api/v1/risk_proposal_jobs/${jobId}`), 200, "REWRITE_JOB");
  assert.equal(job.status, "completed", `REWRITE_JOB_${String(job.failureCode)}`);
  const run = await h.withBackendFixture(async (backend) => documents(backend, RUN_UID).findOne({ documentId: String(job.runId) }));
  assert.ok(run, "REWRITE_RUN_NOT_FOUND");
  const PROPOSED = "An AI-proposed statement nobody has reviewed";
  const current = await h.getRisk(riskId);
  await h.updateFixtureDocument(RUN_UID as never, String(run.documentId), {
    proposal: { schemaVersion: 1, operation: "risk-rewrite", outcome: "items", adjustments: [], items: [{
      key: "u-risk-statement", kind: "change", riskDocumentId: riskId, fields: ["riskStatement"],
      base: { riskStatement: current?.riskStatement }, proposed: { riskStatement: PROPOSED },
    }] },
    decisions: [],
  });
  // The risk now reads as being prepared to Jane (the participant risk read masks it).
  const risks = ok(await send(h, h.identities.owner, "GET", `${base(fixture.assessmentId)}/risks`), 200, "JANE_READS_THE_RISKS") as unknown as Json[];
  assert.equal(risks.find((risk) => risk.documentId === riskId)?.beingPrepared, true, "THE_RISK_IS_NOT_BEING_PREPARED");
  const masked = await send(h, h.identities.owner, "GET", pointPath(fixture.assessmentId, point.number as number));
  const read = ok(masked, 200, "JANE_READS_THE_POINT");
  assert.equal(read.comparison, null, "THE_COMPARISON_OF_A_RISK_BEING_PREPARED");
  assert.deepEqual(read.snapshot, point.snapshot, "THE_SNAPSHOT_SHE_SAW_STAYS");
  const listed = await list(h, h.identities.owner, fixture);
  assert.equal(listed.status, 200, `JANE_LISTS: ${listed.text}`);
  const history = await send(h, h.identities.owner, "GET", `${base(fixture.assessmentId)}/history?rounds=all`);
  assert.equal(history.status, 200, `JANE_READS_THE_HISTORY: ${history.text}`);
  for (const [label, reply] of [["POINT", masked], ["LIST", listed], ["HISTORY", history]] as const) {
    assert.ok(!reply.text.includes(LIVE), `${label}_DISCLOSES_THE_LIVE_VALUE`);
    assert.ok(!reply.text.includes(PROPOSED), `${label}_DISCLOSES_THE_PROPOSAL`);
  }
});
