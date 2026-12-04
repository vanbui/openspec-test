import assert from "node:assert/strict";
import path from "node:path";
import test, { after } from "node:test";

import { DECISION_SCOPE_POPULATE } from "../src/api/csrm-assessment/services/acceptance-rounds";
import { assertAcceptanceStateMatchesRows } from "../src/api/csrm-assessment/services/risk-decisions";
import { DECISION_FINGERPRINT_VERSION, decisionFingerprint, decisionSnapshot } from "../src/csrm/decision-fingerprint";
import { addUtcMonths, utcToday } from "../src/csrm/insights/utc-date";
import csrmAuthorization from "../src/policies/csrm-authorization";
import { withAssessmentMovedUnderTheLock } from "./helpers/assessment-move";
import { scanDecisionWrites, sourceFilesUnder } from "./helpers/decision-write-scan";
import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 17.1 risk decisions on a mounted Strapi (D-26 to D-36, D-39, D-54, D-55; ASSESS-20 criteria 1 to 3 and 5;
 * SC4, SC6; docs/contract-gaps/phase-17.1-acceptance-rounds-and-decisions.md "Authority and the Appetite", "Decisions",
 * "Notifications" and "Write Discipline"). While an acceptance round is open, only the person named on a risk decides
 * it, within the authority its residual rating needs, in one all-or-nothing batch; each act is one immutable row, the
 * risk's decision state is written with its rows, and every refusal leaves persistence deep-equal.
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
};
type Harness = AuthorizationHttpHarness;
type Fixture = { requestId: string; assessmentId: string; riskIds: string[] };
type Reply = { status: number; data: Json | null; reason: string | null; details: Json | null; error: Json | null; text: string };
type Rating = "Low" | "Moderate" | "High" | "Critical";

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
  const parsed = (text ? JSON.parse(text) : null) as { data?: Json | null; error?: Json & { details?: Json } } | null;
  const details = parsed?.error?.details ?? null;
  return {
    status: response.status,
    data: parsed?.data ?? null,
    reason: typeof details?.reason === "string" ? details.reason : null,
    details,
    error: parsed?.error ?? null,
    text,
  };
}

function refused(reply: Reply, status: number, reason: string | null, label: string): void {
  assert.equal(reply.status, status, `${label}: ${reply.status} ${reply.text}`);
  if (reason !== null) assert.equal(reply.reason, reason, `${label}: ${reply.text}`);
}

const decisionsPath = (assessmentId: string) => `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/risk_decisions`;
const roundsPath = (assessmentId: string) => `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/acceptance_rounds`;

async function decide(h: Harness, identity: string, assessmentId: string, items: Json[]): Promise<Reply> {
  return send(h, identity, "POST", decisionsPath(assessmentId), { items });
}

/* D-33 (research Pattern 1): every risk's stored acceptanceState equals the one derivation over its rows. */
async function assertStateMatchesRows(h: Harness, assessmentId: string, label: string): Promise<void> {
  assert.deepEqual(await h.withBackendFixture((backend) => assertAcceptanceStateMatchesRows(backend as never, assessmentId)), [], `THE_STORED_STATE_DRIFTED_${label}`);
}

/* Every recorded batch, whatever its act (decide, propose, approve, a revision or a repeat), leaves the state equal. */
async function decided(h: Harness, identity: string, assessmentId: string, items: Json[]): Promise<Json> {
  const reply = await decide(h, identity, assessmentId, items);
  assert.equal(reply.status, 200, `DECIDE: ${reply.status} ${reply.text}`);
  assert.ok(reply.data, "DECIDE_NO_DATA");
  await assertStateMatchesRows(h, assessmentId, "AFTER_A_BATCH");
  return reply.data;
}

const today = () => utcToday(new Date());

/*
 * Code review TS-12: a review date the server stamped, as the row's own UTC date plus `months`. The server takes it from
 * the act's instant, so the expectation is read from the row's recordedAt, never the test's clock (a run that crosses
 * UTC midnight between the act and the assertion would otherwise disagree).
 */
const reviewDateOf = (row: Json, months: number): string => addUtcMonths(utcToday(new Date(String(row.recordedAt))), months);

/* The residual fields that give each rating. */
const RESIDUAL: Readonly<Record<Rating, Json>> = {
  Low: { residualLikelihood: "Rare", highestResidualConsequence: "Minor", residualRating: "Low" },
  Moderate: { residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRating: "Moderate" },
  High: { residualLikelihood: "Likely", highestResidualConsequence: "Major", residualRating: "High" },
  Critical: { residualLikelihood: "Almost certain", highestResidualConsequence: "Severe", residualRating: "Critical" },
};

let sequence = 0;

type RiskSpec = { owner: string; rating?: Rating; approver?: string; extra?: Json };

/*
 * An assessment of its own on Jane's request, assigned to Bob, in review and reviewed, with one active risk per spec
 * (each with a recommendation), then acceptance round 1 opened: through "Submit final assessment" when `submit` (so the
 * deciders are told as in production), otherwise written directly with the gate and each risk awaiting its owner (the
 * High and Critical fixtures, whose submission would need a peer approval). Written directly, `roundNumber` n opens
 * round n after n - 1 recalled rounds, and `open: false` shares the assessment with no round open.
 */
async function openFixture(h: Harness, specs: RiskSpec[], options: { submit?: boolean; open?: boolean; roundNumber?: number } = {}): Promise<Fixture> {
  sequence += 1;
  const number = String(sequence).padStart(3, "0");
  const submit = options.submit ?? true;
  const requestId = await h.createFixtureDocument(REQUEST_UID, {
    requestNumber: `REQ-DECIDE-${number}`, title: `Decision request ${number}`, requestStatus: "under-review",
    requestor: h.users.owner, assignedAnalyst: h.users.analyst,
  });
  const assessmentId = await h.createFixtureDocument(ASSESSMENT_UID, {
    assessmentNumber: `ASM-2026-DEC${number}`, assessmentStatus: "in-review", assessmentRequest: requestId,
    summary: "The decision fixture's summary", overallRating: "Moderate", overallRiskRationale: "Within appetite",
    reviewedBy: h.users.analyst, reviewedAt: "2026-11-09T00:00:00.000Z",
    ...(submit ? {} : { sharedWithParticipantsAt: "2026-11-09T00:01:00.000Z", sharedWithParticipantsBy: h.users.analyst }),
  });
  const riskIds: string[] = [];
  for (const [index, spec] of specs.entries()) {
    riskIds.push(await h.createRiskRegisterFixture(assessmentId, {
      riskNumber: `RSK-DEC-${number}-${index + 1}`, riskStatement: `Decision fixture risk ${number}-${index + 1}`,
      issueStatement: `Issue ${index + 1}`, residualRatingRationale: `Residual rationale ${index + 1}`,
      inherentLikelihood: "Likely", highestInherentConsequence: "Major", inherentRating: "High",
      ...RESIDUAL[spec.rating ?? "Moderate"],
      riskOwner: spec.owner, treatmentAction: "Treat", treatmentPlan: "Apply the recommended treatment.",
      ...(spec.approver === undefined ? {} : { executiveApprover: spec.approver }),
      ...(submit ? {} : { acceptanceState: "awaiting-owner" }),
      ...spec.extra,
    }));
  }
  if (submit) {
    const reply = await send(h, h.identities.analyst, "POST", roundsPath(assessmentId), {});
    assert.equal(reply.status, 201, `SUBMIT: ${reply.status} ${reply.text}`);
  } else if (options.open !== false) {
    const last = options.roundNumber ?? 1;
    for (let round = 1; round <= last; round += 1) {
      const minute = String(round).padStart(2, "0");
      await h.createFixtureDocument(ROUND_UID, {
        assessment: assessmentId, kind: "acceptance", number: round, openedAt: `2026-11-09T00:${minute}:00.000Z`, openedBy: h.users.analyst,
        ...(round < last ? { closedAt: `2026-11-09T00:${minute}:30.000Z`, closedBy: h.users.analyst, outcome: "recalled", outcomeReason: "Fixture recall" } : {}),
      });
    }
  }
  return { requestId, assessmentId, riskIds };
}

/* The assessment's decision rows, oldest first, each relation as its documentId. */
async function decisionRowsOf(h: Harness, assessmentId: string): Promise<Json[]> {
  const rows = await h.withBackendFixture(async (backend) => documents(backend, DECISION_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentId } } },
    populate: {
      risk: { fields: ["documentId"] }, round: { fields: ["number"] }, actor: { fields: ["documentId"] }, treatmentOwner: { fields: ["documentId"] },
      supersedes: { fields: ["documentId"] }, approves: { fields: ["documentId"] },
    },
    sort: ["id:asc"],
  }));
  return rows.map((row) => ({
    ...row,
    risk: relationId(row.risk), round: (row.round as Json | null)?.number ?? null, actor: relationId(row.actor), treatmentOwner: relationId(row.treatmentOwner),
    supersedes: relationId(row.supersedes), approves: relationId(row.approves),
  }));
}

/* Each risk's stored decision state, in the order given. */
async function acceptanceStatesOf(h: Harness, riskIds: readonly string[]): Promise<unknown[]> {
  return h.withBackendFixture(async (backend) => {
    const states: unknown[] = [];
    for (const riskId of riskIds) states.push((await documents(backend, RISK_UID).findOne({ documentId: riskId, fields: ["acceptanceState"] }))?.acceptanceState ?? null);
    return states;
  });
}

/* The risk as the decision scope reads it. */
async function scopeRisk(h: Harness, riskId: string): Promise<Json> {
  const risk = await h.withBackendFixture(async (backend) => documents(backend, RISK_UID).findOne({ documentId: riskId, populate: DECISION_SCOPE_POPULATE }));
  assert.ok(risk, "SCOPE_RISK_MISSING");
  return risk;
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

/* Everything a refused decision could change. */
async function persistence(h: Harness, fixture: Fixture): Promise<unknown[]> {
  return h.snapshot([
    () => h.getAssessment(fixture.assessmentId),
    ...fixture.riskIds.map((riskId) => () => h.getRisk(riskId)),
    () => acceptanceStatesOf(h, fixture.riskIds),
    () => decisionRowsOf(h, fixture.assessmentId),
    () => notificationsOn(h, fixture.requestId),
  ]);
}

const accept = (riskId: string, extra: Json = {}): Json => ({ riskId, roundNumber: 1, act: "decide", choice: "Accept", rationale: "Within appetite: retain it.", ...extra });

/* ---------------------------------------------------------------------------------------------------------------------
 * Task 1: a risk owner decides a Moderate risk end to end
 * ------------------------------------------------------------------------------------------------------------------- */

test("with round 1 open, the risk owner accepts their Moderate risk and treats their other one: each is one row with its authority, review date, fingerprint and snapshot, the state is decided, the analyst is told and a repeat is unchanged (D-27, D-28, D-32 to D-36, D-54)", async () => {
  const h = await harnessPromise;
  const fixture = await openFixture(h, [{ owner: h.users.riskOwner }, { owner: h.users.riskOwner }]);
  const [first, second] = fixture.riskIds;

  const accepted = await decided(h, h.identities.riskOwner, fixture.assessmentId, [accept(first)]);
  assert.deepEqual(Object.keys(accepted).sort(), ["applied", "unchanged"], "RESULT_KEYS");
  assert.equal((accepted.applied as Json[]).length, 1, "ONE_APPLIED");
  const [applied] = accepted.applied as Json[];
  assert.deepEqual({ ...applied, decisionId: typeof applied.decisionId }, { riskId: first, decisionId: "string", act: "decide", revision: 1, acceptanceState: "decided" });
  assert.deepEqual(accepted.unchanged, [], "NOTHING_UNCHANGED");

  const [row] = await decisionRowsOf(h, fixture.assessmentId);
  const risk = await scopeRisk(h, first);
  assert.equal(row.documentId, applied.decisionId, "THE_ROW_IS_THE_APPLIED_DECISION");
  assert.deepEqual({
    risk: row.risk, round: row.round, actor: row.actor, part: row.part, act: row.act, choice: row.choice, rationale: row.rationale, comment: row.comment ?? null,
    treatmentPlan: row.treatmentPlan ?? null, treatmentOwner: row.treatmentOwner, treatmentResolveDate: row.treatmentResolveDate ?? null, reviewDate: row.reviewDate,
    residualRating: row.residualRating, authority: row.authority, revision: row.revision, supersedes: row.supersedes, approves: row.approves,
    fingerprintVersion: row.fingerprintVersion,
  }, {
    risk: first, round: 1, actor: h.users.riskOwner, part: "risk-owner", act: "decide", choice: "Accept", rationale: "Within appetite: retain it.", comment: null,
    treatmentPlan: null, treatmentOwner: null, treatmentResolveDate: null, reviewDate: reviewDateOf(row, 12),
    residualRating: "Moderate", authority: "risk-owner", revision: 1, supersedes: null, approves: null, fingerprintVersion: DECISION_FINGERPRINT_VERSION,
  }, "THE_ROW");
  assert.match(String(row.fingerprint), /^sha256:[0-9a-f]{64}$/u, "THE_FINGERPRINT_FORM");
  assert.equal(row.fingerprint, decisionFingerprint(risk), "THE_FINGERPRINT_IS_THE_RISK'S");
  assert.deepEqual(row.snapshot, decisionSnapshot(risk), "THE_SNAPSHOT_IS_THE_RISK'S");
  assert.ok(Number.isFinite(Date.parse(String(row.recordedAt))), "RECORDED_AT");
  assert.deepEqual(await acceptanceStatesOf(h, fixture.riskIds), ["decided", "awaiting-owner"], "THE_STATES_AFTER_ACCEPT");

  let told = await notificationsOn(h, fixture.requestId);
  assert.deepEqual(told.filter((note) => note.kind === "decision-recorded"), [{
    kind: "decision-recorded", recipient: h.users.analyst, part: "security-analyst", read: false,
    facts: { schemaVersion: 1, actorDocumentId: h.users.riskOwner, roundNumber: 1, actCount: 1, allDecided: false },
  }], "THE_ANALYST_IS_TOLD_ONCE");
  assert.deepEqual(told.filter((note) => note.recipient === h.users.riskOwner).map((note) => [note.kind, note.read]), [["acceptance-requested", true]], "THE_OWNER'S_REQUEST_IS_READ");

  // Treat on the other risk, Jane the treatment owner, resolved next quarter: the completing act, so a review date too.
  const resolveDate = addUtcMonths(today(), 3);
  const treated = await decided(h, h.identities.riskOwner, fixture.assessmentId, [{
    riskId: second, roundNumber: 1, act: "decide", choice: "Treat", treatmentPlan: "  Patch the gateway and monitor it.  ", treatmentOwnerId: h.users.owner,
    treatmentResolveDate: resolveDate,
  }]);
  assert.deepEqual((treated.applied as Json[]).map((entry) => [entry.riskId, entry.act, entry.revision, entry.acceptanceState]), [[second, "decide", 1, "decided"]]);
  const treatRow = (await decisionRowsOf(h, fixture.assessmentId))[1];
  assert.deepEqual([treatRow.choice, treatRow.treatmentPlan, treatRow.treatmentOwner, treatRow.treatmentResolveDate, treatRow.rationale ?? null, treatRow.reviewDate],
    ["Treat", "Patch the gateway and monitor it.", h.users.owner, resolveDate, null, reviewDateOf(treatRow, 12)], "THE_TREAT_ROW");
  assert.deepEqual(await acceptanceStatesOf(h, fixture.riskIds), ["decided", "decided"], "EVERY_RISK_DECIDED");
  told = await notificationsOn(h, fixture.requestId);
  assert.deepEqual(told.filter((note) => note.kind === "decision-recorded").map((note) => note.facts), [
    { schemaVersion: 1, actorDocumentId: h.users.riskOwner, roundNumber: 1, actCount: 1, allDecided: false },
    { schemaVersion: 1, actorDocumentId: h.users.riskOwner, roundNumber: 1, actCount: 1, allDecided: true },
  ], "THE_SECOND_BATCH_LEAVES_EVERY_RISK_DECIDED");

  // The same item again: unchanged, no row, no notification.
  const before = await persistence(h, fixture);
  const repeated = await decided(h, h.identities.riskOwner, fixture.assessmentId, [accept(first)]);
  assert.deepEqual(repeated, { applied: [], unchanged: [{ riskId: first, decisionId: applied.decisionId }] }, "THE_REPEAT_IS_UNCHANGED");
  assert.deepEqual(await persistence(h, fixture), before, "A_REPEAT_WROTE");
});

test("a refused batch names its item: Accept on one risk and a Moderate proposal on the other is 409 DECISION_NOT_AVAILABLE for the second, because not-this-rating, in the closed refusal shape, and nothing is written (new decision 23; D-34)", async () => {
  const h = await harnessPromise;
  const fixture = await openFixture(h, [{ owner: h.users.riskOwner }, { owner: h.users.riskOwner }]);
  const [first, second] = fixture.riskIds;
  const before = await persistence(h, fixture);
  const reply = await decide(h, h.identities.riskOwner, fixture.assessmentId, [accept(first), accept(second, { act: "propose" })]);
  refused(reply, 409, "DECISION_NOT_AVAILABLE", "A_PROPOSAL_ON_A_MODERATE_RISK");
  assert.deepEqual(reply.details, { reason: "DECISION_NOT_AVAILABLE", riskId: second, because: "not-this-rating" }, "THE_REFUSAL_NAMES_ITS_ITEM");
  assert.deepEqual(Object.keys(reply.error ?? {}).sort(), ["details", "message", "name", "status"], "THE_CLOSED_ERROR_SHAPE");
  assert.deepEqual(await persistence(h, fixture), before, "A_REFUSED_BATCH_WROTE");
});

test("the recorded decisions appear in the acceptance read for the risk owner, Jane and the analyst (D-22, D-47)", async () => {
  const h = await harnessPromise;
  const fixture = await openFixture(h, [{ owner: h.users.riskOwner }, { owner: h.users.owner }]);
  const ownerAct = await decided(h, h.identities.riskOwner, fixture.assessmentId, [accept(fixture.riskIds[0])]);
  const janeAct = await decided(h, h.identities.owner, fixture.assessmentId, [accept(fixture.riskIds[1])]);
  const ids = [ownerAct, janeAct].map((result) => (result.applied as Json[])[0].decisionId);
  for (const identity of [h.identities.riskOwner, h.identities.owner, h.identities.analyst]) {
    const read = await send(h, identity, "GET", roundsPath(fixture.assessmentId));
    assert.equal(read.status, 200, `READ_${identity}: ${read.text}`);
    assert.deepEqual(((read.data as Json).decisions as Json[]).map((row) => row.id), ids, `THE_DECISIONS_READ_BY_${identity}`);
  }
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Task 2: only the named person decides
 * ------------------------------------------------------------------------------------------------------------------- */

type PolicyConfig = Parameters<typeof csrmAuthorization>[1];
type MountedRouter = { routes: Array<{ method: string; path: string; config?: { policies?: unknown[] } }> };

/*
 * Strapi answers a policy refusal over HTTP with its generic body, so the exact sentence is read by running the mounted
 * route's own policy configuration through the policy, against this database's grants (acceptance-rounds' way).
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

const treat = (riskId: string, owner: string, extra: Json = {}): Json => ({
  riskId, roundNumber: 1, act: "decide", choice: "Treat", treatmentPlan: "Fix it this quarter.", treatmentOwnerId: owner, treatmentResolveDate: addUtcMonths(today(), 3), ...extra,
});

test("Maya, another Requestor, is 404 for the whole batch before submission, during the round and after a recall, and a missing risk is 404, each writing nothing (D-31; Phase 17 D-24)", async () => {
  const h = await harnessPromise;
  const unsubmitted = await openFixture(h, [{ owner: h.users.riskOwner }], { submit: false, open: false });
  let before = await persistence(h, unsubmitted);
  refused(await decide(h, h.identities.otherRequestor, unsubmitted.assessmentId, [accept(unsubmitted.riskIds[0])]), 404, null, "MAYA_BEFORE_SUBMISSION");
  assert.deepEqual(await persistence(h, unsubmitted), before, "MAYA_BEFORE_SUBMISSION_WROTE");

  const fixture = await openFixture(h, [{ owner: h.users.riskOwner }]);
  before = await persistence(h, fixture);
  refused(await decide(h, h.identities.otherRequestor, fixture.assessmentId, [accept(fixture.riskIds[0])]), 404, null, "MAYA_DURING_THE_ROUND");
  refused(await decide(h, h.identities.riskOwner, fixture.assessmentId, [accept(fixture.riskIds[0]), accept("no-such-risk")]), 404, null, "A_MISSING_RISK");
  assert.deepEqual(await persistence(h, fixture), before, "A_404_WROTE");

  const recall = await send(h, h.identities.analyst, "POST", `${roundsPath(fixture.assessmentId)}/1/recall`, { reason: "Recalled to rework a risk." });
  assert.equal(recall.status, 200, `RECALL: ${recall.text}`);
  before = await persistence(h, fixture);
  refused(await decide(h, h.identities.otherRequestor, fixture.assessmentId, [accept(fixture.riskIds[0])]), 404, null, "MAYA_AFTER_A_RECALL");
  assert.deepEqual(await persistence(h, fixture), before, "MAYA_AFTER_A_RECALL_WROTE");
});

test("the service identity is 403 in risk acceptance's sentence; the assigned analyst is 403 NOT_A_PARTICIPANT; an analyst, the Requestor and a risk owner deciding a risk they are not named on are 403 DECISION_NOT_PERMITTED; nothing is written (D-31; SC6)", async () => {
  const h = await harnessPromise;
  const fixture = await openFixture(h, [{ owner: h.users.riskOwner }, { owner: h.users.owner }, { owner: h.users.secondAnalyst }]);
  const [ownerRisk, janeRisk, analystRisk] = fixture.riskIds;
  const before = await persistence(h, fixture);
  const automation = await decide(h, h.identities.serviceAnalystAgent, fixture.assessmentId, [accept(ownerRisk)]);
  refused(automation, 403, null, "THE_SERVICE_IDENTITY");
  assert.equal(await policySentence(h, "POST", "/v1/risk_assessments/:assessmentId/risk_decisions", h.users.serviceAnalystAgent),
    "CSRM risk acceptance is refused to automation identities.", "THE_AUTOMATION_SENTENCE");
  for (const user of [h.users.analyst, h.users.secondAnalyst, h.users.owner, h.users.riskOwner, h.users.otherRequestor]) {
    assert.equal(await policySentence(h, "POST", "/v1/risk_assessments/:assessmentId/risk_decisions", user), null, `THE_POLICY_REFUSED_${user}`);
  }
  refused(await decide(h, h.identities.analyst, fixture.assessmentId, [accept(ownerRisk)]), 403, "NOT_A_PARTICIPANT", "THE_ASSIGNED_ANALYST");
  refused(await decide(h, h.identities.secondAnalyst, fixture.assessmentId, [accept(ownerRisk)]), 403, "DECISION_NOT_PERMITTED", "AN_ANALYST_NAMED_ON_ANOTHER_RISK");
  refused(await decide(h, h.identities.owner, fixture.assessmentId, [accept(ownerRisk)]), 403, "DECISION_NOT_PERMITTED", "THE_REQUESTOR_ON_THE_OWNER'S_RISK");
  refused(await decide(h, h.identities.riskOwner, fixture.assessmentId, [accept(janeRisk)]), 403, "DECISION_NOT_PERMITTED", "THE_OWNER_ON_JANE'S_RISK");
  refused(await decide(h, h.identities.riskOwner, fixture.assessmentId, [accept(ownerRisk), accept(analystRisk)]), 403, "DECISION_NOT_PERMITTED", "A_BATCH_WITH_ONE_RISK_NOT_THEIRS");
  assert.deepEqual(await persistence(h, fixture), before, "A_403_WROTE");
  // The analyst named as a risk owner decides their own risk.
  await decided(h, h.identities.secondAnalyst, fixture.assessmentId, [accept(analystRisk)]);
});

test("no round open is ACCEPTANCE_ROUND_NOT_OPEN, round 1 while round 2 is open ACCEPTANCE_ROUND_CHANGED, and a withdrawn risk RISK_WITHDRAWN, each naming its risk and writing nothing (D-34; D-39)", async () => {
  const h = await harnessPromise;
  const closed = await openFixture(h, [{ owner: h.users.riskOwner }], { submit: false, open: false });
  let before = await persistence(h, closed);
  let reply = await decide(h, h.identities.riskOwner, closed.assessmentId, [accept(closed.riskIds[0])]);
  refused(reply, 409, "ACCEPTANCE_ROUND_NOT_OPEN", "NO_ROUND_OPEN");
  assert.deepEqual(reply.details, { reason: "ACCEPTANCE_ROUND_NOT_OPEN", riskId: closed.riskIds[0] });
  assert.deepEqual(await persistence(h, closed), before, "NO_ROUND_WROTE");

  const second = await openFixture(h, [{ owner: h.users.riskOwner }], { submit: false, roundNumber: 2 });
  before = await persistence(h, second);
  reply = await decide(h, h.identities.riskOwner, second.assessmentId, [accept(second.riskIds[0])]);
  refused(reply, 409, "ACCEPTANCE_ROUND_CHANGED", "A_STALE_ROUND");
  assert.deepEqual(reply.details, { reason: "ACCEPTANCE_ROUND_CHANGED", riskId: second.riskIds[0] });
  assert.deepEqual(await persistence(h, second), before, "A_STALE_ROUND_WROTE");
  await decided(h, h.identities.riskOwner, second.assessmentId, [accept(second.riskIds[0], { roundNumber: 2 })]);

  const withdrawn = await openFixture(h, [
    { owner: h.users.riskOwner },
    { owner: h.users.riskOwner, extra: { withdrawnAt: "2026-11-08T00:00:00.000Z", withdrawnBy: h.users.analyst, withdrawalReason: "Fixture withdrawal" } },
  ], { submit: false });
  before = await persistence(h, withdrawn);
  reply = await decide(h, h.identities.riskOwner, withdrawn.assessmentId, [accept(withdrawn.riskIds[1])]);
  refused(reply, 409, "RISK_WITHDRAWN", "A_WITHDRAWN_RISK");
  assert.deepEqual(reply.details, { reason: "RISK_WITHDRAWN", riskId: withdrawn.riskIds[1] });
  assert.deepEqual(await persistence(h, withdrawn), before, "A_WITHDRAWN_RISK_WROTE");
  // Code review BW-11 (Phase 16 D-08): a participant never learns that a withdrawn risk they are not named on exists, so
  // Jane, a participant named on neither risk, gets the missing record's 404 for the whole batch, not a 403 that
  // confirms it; a risk that never existed reads the same. The named owner keeps RISK_WITHDRAWN (above).
  for (const [label, riskId] of [["WITHDRAWN_NOT_NAMED", withdrawn.riskIds[1]], ["MISSING", "no-such-risk"]] as const) {
    reply = await decide(h, h.identities.owner, withdrawn.assessmentId, [accept(riskId)]);
    assert.equal(reply.status, 404, `${label}: ${reply.status} ${reply.text}`);
    assert.deepEqual(await persistence(h, withdrawn), before, `${label}_WROTE`);
  }
  refused(await decide(h, h.identities.owner, withdrawn.assessmentId, [accept(withdrawn.riskIds[0])]), 403, "DECISION_NOT_PERMITTED", "ACTIVE_NOT_NAMED");
});

test("Accept on a risk with a Planned control implementation is ACCEPT_NOT_AVAILABLE and Treat on it is recorded; a batch with one valid and one refused item records nothing (D-27, D-34)", async () => {
  const h = await harnessPromise;
  const fixture = await openFixture(h, [{ owner: h.users.riskOwner }, { owner: h.users.riskOwner }], { submit: false });
  const [plain, planned] = fixture.riskIds;
  sequence += 1;
  const control = await h.createFixtureDocument("api::csrm-control.csrm-control", {
    controlNumber: `DECIDE-CTRL-${sequence}`, name: "Decision fixture control", description: "Decision fixture control", controlType: "Preventive", framework: "Mounted test framework", frameworkVersion: "1",
  });
  await h.createFixtureDocument("api::csrm-control-implementation.csrm-control-implementation", {
    control, risk: planned, controlStatus: "Planned", controlOwner: h.users.riskOwner, effectivenessRating: "Not Assessed", implementationDueDate: "2026-12-01",
  });
  const before = await persistence(h, fixture);
  let reply = await decide(h, h.identities.riskOwner, fixture.assessmentId, [accept(planned)]);
  refused(reply, 409, "ACCEPT_NOT_AVAILABLE", "ACCEPT_WITH_A_PLANNED_CONTROL");
  assert.deepEqual(reply.details, { reason: "ACCEPT_NOT_AVAILABLE", riskId: planned });
  reply = await decide(h, h.identities.riskOwner, fixture.assessmentId, [accept(plain), accept(planned)]);
  refused(reply, 409, "ACCEPT_NOT_AVAILABLE", "ONE_VALID_AND_ONE_REFUSED");
  assert.deepEqual(await persistence(h, fixture), before, "A_PARTIAL_BATCH_WROTE");
  const treated = await decided(h, h.identities.riskOwner, fixture.assessmentId, [treat(planned, h.users.riskOwner)]);
  assert.deepEqual((treated.applied as Json[]).map((entry) => [entry.riskId, entry.acceptanceState]), [[planned, "decided"]], "TREAT_ON_IT_IS_RECORDED");
});

test("the field rules: Accept without a rationale, Treat without a plan or a treatment owner, or resolved today or after five years is 400, as are no items, 201 items, a risk twice, an unknown key and a non-array items (TS-06; T-17.1-33); an inactive or automation treatment owner is 409 OWNER_NOT_ELIGIBLE; nothing is written (D-27, D-28; ASSESS-23)", async () => {
  const h = await harnessPromise;
  const fixture = await openFixture(h, [{ owner: h.users.riskOwner }], { submit: false });
  const [riskId] = fixture.riskIds;
  const before = await persistence(h, fixture);
  const horizon = addUtcMonths(today(), 60);
  const late = new Date(`${horizon}T00:00:00.000Z`);
  late.setUTCDate(late.getUTCDate() + 1);
  const cases: Array<[string, Json]> = [
    ["ACCEPT_WITHOUT_A_RATIONALE", accept(riskId, { rationale: "   " })],
    ["TREAT_WITHOUT_A_PLAN", treat(riskId, h.users.riskOwner, { treatmentPlan: null })],
    ["TREAT_WITHOUT_AN_OWNER", treat(riskId, h.users.riskOwner, { treatmentOwnerId: null })],
    ["RESOLVED_TODAY", treat(riskId, h.users.riskOwner, { treatmentResolveDate: today() })],
    ["RESOLVED_AFTER_FIVE_YEARS", treat(riskId, h.users.riskOwner, { treatmentResolveDate: late.toISOString().slice(0, 10) })],
    ["A_LONG_RATIONALE", accept(riskId, { rationale: "x".repeat(2001) })],
    ["ACCEPT_WITH_A_PLAN", accept(riskId, { treatmentPlan: "A plan" })],
    ["AN_UNKNOWN_KEY", accept(riskId, { reviewDate: "2027-01-01" })],
  ];
  for (const [label, item] of cases) refused(await decide(h, h.identities.riskOwner, fixture.assessmentId, [item]), 400, null, label);
  // Code review TS-06 (T-17.1-33): the batch's own bounds and one item per risk, each the batch's 400.
  const bodies: Array<[string, unknown]> = [
    ["NO_ITEMS", { items: [] }],
    ["TWO_HUNDRED_AND_ONE_ITEMS", { items: Array.from({ length: 201 }, (_, index) => accept(`${riskId}-${index}`)) }],
    ["A_RISK_TWICE", { items: [accept(riskId), accept(riskId, { rationale: "Within appetite, for another reason." })] }],
    ["AN_UNKNOWN_TOP_LEVEL_KEY", { items: [accept(riskId)], extra: true }],
    ["ITEMS_NOT_AN_ARRAY", { items: {} }],
  ];
  for (const [label, body] of bodies) refused(await send(h, h.identities.riskOwner, "POST", decisionsPath(fixture.assessmentId), body), 400, null, label);
  for (const [label, owner] of [["AN_INACTIVE_OWNER", h.users.inactiveAnalyst], ["THE_SERVICE_IDENTITY_AS_OWNER", h.users.serviceAnalystAgent]] as const) {
    const reply = await decide(h, h.identities.riskOwner, fixture.assessmentId, [treat(riskId, owner)]);
    refused(reply, 409, "OWNER_NOT_ELIGIBLE", label);
    assert.deepEqual(reply.details, { reason: "OWNER_NOT_ELIGIBLE", riskId }, label);
  }
  assert.deepEqual(await persistence(h, fixture), before, "A_FIELD_REFUSAL_WROTE");
  // The horizon itself is allowed.
  await decided(h, h.identities.riskOwner, fixture.assessmentId, [treat(riskId, h.users.owner, { treatmentResolveDate: horizon })]);
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Task 3: High and Critical, executive approvers as participants, and revisions
 * ------------------------------------------------------------------------------------------------------------------- */

const detailPath = (assessmentId: string) => `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}`;

/* The caller's notification sentences about the assessment, newest first, as the list words them. */
async function sentencesOf(h: Harness, identity: string, assessmentId: string): Promise<string[]> {
  const reply = await send(h, identity, "GET", "/api/v1/notifications?pageSize=50");
  assert.equal(reply.status, 200, `NOTIFICATIONS: ${reply.text}`);
  const listed = JSON.parse(reply.text) as { data: Json[] };
  const assessmentNumber = (await h.getAssessment(assessmentId) as Json | null)?.assessmentNumber;
  assert.ok(typeof assessmentNumber === "string", "ASSESSMENT_NUMBER");
  return listed.data.filter((row) => row.recordNumber === assessmentNumber).map((row) => String(row.sentence));
}

/* Each act is one row: the rows of one risk, oldest first. */
async function rowsOfRisk(h: Harness, assessmentId: string, riskId: string): Promise<Json[]> {
  return (await decisionRowsOf(h, assessmentId)).filter((row) => row.risk === riskId);
}

test("executive approvers are participants: named on a High risk they read the detail with part executive-approver while the stage is awaiting acceptance, Jane reads all three parts, an approver not named is 404, and after a recall the stage is with the Security Analyst (D-18, D-47)", async () => {
  const h = await harnessPromise;
  const fixture = await openFixture(h, [
    { owner: h.users.riskOwner, rating: "High", approver: h.users.executiveApprover },
    { owner: h.users.owner },
    { owner: h.users.riskOwner, rating: "High", approver: h.users.owner },
  ], { submit: false });
  const approverRead = await send(h, h.identities.executiveApprover, "GET", detailPath(fixture.assessmentId));
  assert.equal(approverRead.status, 200, `APPROVER_DETAIL: ${approverRead.text}`);
  assert.deepEqual([approverRead.data?.parts, approverRead.data?.stage], [["executive-approver"], "awaiting-acceptance"], "THE_APPROVER'S_PARTICIPATION");
  const janeRead = await send(h, h.identities.owner, "GET", detailPath(fixture.assessmentId));
  assert.equal(janeRead.status, 200, `JANE_DETAIL: ${janeRead.text}`);
  assert.deepEqual(janeRead.data?.parts, ["requestor", "risk-owner", "executive-approver"], "JANE'S_THREE_PARTS");

  const unnamed = await openFixture(h, [{ owner: h.users.riskOwner, rating: "High", approver: h.users.owner }], { submit: false });
  refused(await send(h, h.identities.executiveApprover, "GET", detailPath(unnamed.assessmentId)), 404, null, "AN_APPROVER_NOT_NAMED");

  const recall = await send(h, h.identities.analyst, "POST", `${roundsPath(fixture.assessmentId)}/1/recall`, { reason: "Recalled to rework a risk." });
  assert.equal(recall.status, 200, `RECALL: ${recall.text}`);
  const afterRecall = await send(h, h.identities.executiveApprover, "GET", detailPath(fixture.assessmentId));
  assert.equal(afterRecall.data?.stage, "with-security-analyst", "THE_STAGE_AFTER_A_RECALL");
});

test("High: the approver cannot approve before the owner decides (owner-has-not-decided); the owner's Treat awaits the executive, who is asked; an approval with a choice is 400; the approval of that decision completes it with a six-month review date (D-29, D-36, D-54)", async () => {
  const h = await harnessPromise;
  const fixture = await openFixture(h, [{ owner: h.users.riskOwner, rating: "High", approver: h.users.executiveApprover }], { submit: false });
  const [riskId] = fixture.riskIds;
  const early = await decide(h, h.identities.executiveApprover, fixture.assessmentId, [{ riskId, roundNumber: 1, act: "approve", approvesDecisionId: "no-decision-yet" }]);
  refused(early, 409, "DECISION_NOT_AVAILABLE", "APPROVE_BEFORE_THE_OWNER");
  assert.deepEqual(early.details, { reason: "DECISION_NOT_AVAILABLE", riskId, because: "owner-has-not-decided" });

  const ownerAct = await decided(h, h.identities.riskOwner, fixture.assessmentId, [treat(riskId, h.users.riskOwner)]);
  const [owned] = ownerAct.applied as Json[];
  assert.equal(owned.acceptanceState, "awaiting-executive", "THE_OWNER'S_DECISION_AWAITS_THE_EXECUTIVE");
  const [decideRow] = await rowsOfRisk(h, fixture.assessmentId, riskId);
  assert.deepEqual([decideRow.authority, decideRow.reviewDate ?? null], ["risk-owner-with-executive-approval", null], "NO_REVIEW_DATE_BEFORE_THE_APPROVAL");
  let told = await notificationsOn(h, fixture.requestId);
  assert.deepEqual(told.filter((note) => note.kind === "executive-approval-requested"), [{
    kind: "executive-approval-requested", recipient: h.users.executiveApprover, part: "executive-approver", read: false,
    facts: { schemaVersion: 1, actorDocumentId: h.users.riskOwner, roundNumber: 1, decisionId: owned.decisionId },
  }], "THE_APPROVER_IS_ASKED");
  assert.ok((await sentencesOf(h, h.identities.executiveApprover, fixture.assessmentId)).some((sentence) => sentence.startsWith("Risk Owner recorded a decision for your approval: ")), "THE_APPROVAL_SENTENCE");

  refused(await decide(h, h.identities.executiveApprover, fixture.assessmentId, [{ riskId, roundNumber: 1, act: "approve", approvesDecisionId: owned.decisionId, choice: "Accept" }]), 400, null, "AN_APPROVAL_WITH_A_CHOICE");
  const approval = await decided(h, h.identities.executiveApprover, fixture.assessmentId, [{ riskId, roundNumber: 1, act: "approve", approvesDecisionId: owned.decisionId, comment: "Agreed." }]);
  assert.deepEqual((approval.applied as Json[]).map((entry) => [entry.act, entry.acceptanceState]), [["approve", "decided"]], "THE_APPROVAL_DECIDES");
  const approveRow = (await rowsOfRisk(h, fixture.assessmentId, riskId))[1];
  assert.deepEqual([approveRow.part, approveRow.act, approveRow.approves, approveRow.comment, approveRow.choice ?? null, approveRow.authority, approveRow.reviewDate],
    ["executive-approver", "approve", owned.decisionId, "Agreed.", null, "risk-owner-with-executive-approval", reviewDateOf(approveRow, 6)], "THE_APPROVE_ROW");
  told = await notificationsOn(h, fixture.requestId);
  assert.deepEqual(told.filter((note) => note.recipient === h.users.executiveApprover).map((note) => [note.kind, note.read]), [["executive-approval-requested", true]], "APPROVING_READS_THE_REQUEST");
});

test("a repeat is unchanged only for the caller's own standing act: the High owner restating the executive approver's approval is 409 DECISION_NOT_AVAILABLE not-this-rating, and nothing is written (BW-03; D-31, D-34)", async () => {
  const h = await harnessPromise;
  const fixture = await openFixture(h, [{ owner: h.users.riskOwner, rating: "High", approver: h.users.executiveApprover }], { submit: false });
  const [riskId] = fixture.riskIds;
  const [owned] = (await decided(h, h.identities.riskOwner, fixture.assessmentId, [treat(riskId, h.users.riskOwner)])).applied as Json[];
  const approval = { riskId, roundNumber: 1, act: "approve", approvesDecisionId: owned.decisionId, comment: "Agreed." };
  await decided(h, h.identities.executiveApprover, fixture.assessmentId, [approval]);
  const before = await persistence(h, fixture);
  const restated = await decide(h, h.identities.riskOwner, fixture.assessmentId, [approval]);
  refused(restated, 409, "DECISION_NOT_AVAILABLE", "THE_OWNER_RESTATES_THE_APPROVAL");
  assert.deepEqual(restated.details, { reason: "DECISION_NOT_AVAILABLE", riskId, because: "not-this-rating" }, "THE_OWNER_RESTATES_THE_APPROVAL_DETAILS");
  assert.deepEqual(await persistence(h, fixture), before, "THE_REFUSED_RESTATEMENT_WROTE");
  // The approver's own repeat stays unchanged (D-34).
  const repeat = await decided(h, h.identities.executiveApprover, fixture.assessmentId, [approval]);
  assert.deepEqual([(repeat.applied as Json[]).length, (repeat.unchanged as Json[]).length], [0, 1], "THE_APPROVER'S_REPEAT_IS_UNCHANGED");
});

test("High revision: the owner's revision is revision 2 superseding the decide, awaits the executive again, reads only that risk's earlier request and asks again; approving the superseded decision, or deciding without revisesDecisionId, is DECISION_CHANGED (D-29, D-35, D-55)", async () => {
  const h = await harnessPromise;
  const fixture = await openFixture(h, [
    { owner: h.users.riskOwner, rating: "High", approver: h.users.executiveApprover },
    { owner: h.users.riskOwner, rating: "High", approver: h.users.executiveApprover },
  ], { submit: false });
  const [riskId, otherId] = fixture.riskIds;
  const first = ((await decided(h, h.identities.riskOwner, fixture.assessmentId, [treat(riskId, h.users.riskOwner), treat(otherId, h.users.riskOwner)])).applied as Json[]);
  const [d1, other] = first.map((entry) => entry.decisionId as string);

  const before = await persistence(h, fixture);
  const stale = await decide(h, h.identities.riskOwner, fixture.assessmentId, [accept(riskId)]);
  refused(stale, 409, "DECISION_CHANGED", "A_DECIDE_WITHOUT_REVISES_DECISION_ID");
  assert.deepEqual(stale.details, { reason: "DECISION_CHANGED", riskId });
  assert.deepEqual(await persistence(h, fixture), before, "A_STALE_DECIDE_WROTE");

  const revised = ((await decided(h, h.identities.riskOwner, fixture.assessmentId, [accept(riskId, { revisesDecisionId: d1 })])).applied as Json[])[0];
  assert.deepEqual([revised.act, revised.revision, revised.acceptanceState], ["decide", 2, "awaiting-executive"], "THE_REVISION");
  const rows = await rowsOfRisk(h, fixture.assessmentId, riskId);
  assert.deepEqual(rows.map((row) => [row.documentId, row.revision, row.supersedes, row.choice]), [[d1, 1, null, "Treat"], [revised.decisionId, 2, d1, "Accept"]], "A_NEW_ROW_SUPERSEDES_THE_DECIDE");
  const asked = (await notificationsOn(h, fixture.requestId)).filter((note) => note.kind === "executive-approval-requested");
  assert.deepEqual(asked.map((note) => [(note.facts as Json).decisionId, note.read]), [[d1, true], [other, false], [revised.decisionId, false]], "ONLY_THAT_RISK'S_REQUEST_IS_READ");

  const superseded = await decide(h, h.identities.executiveApprover, fixture.assessmentId, [{ riskId, roundNumber: 1, act: "approve", approvesDecisionId: d1 }]);
  refused(superseded, 409, "DECISION_CHANGED", "APPROVING_THE_SUPERSEDED_DECISION");
  const approved = await decided(h, h.identities.executiveApprover, fixture.assessmentId, [{ riskId, roundNumber: 1, act: "approve", approvesDecisionId: revised.decisionId }]);
  assert.equal((approved.applied as Json[])[0].acceptanceState, "decided", "THE_REVISION_IS_APPROVED");

  // An owner's revision after the approval supersedes it: the risk awaits the executive again.
  const third = ((await decided(h, h.identities.riskOwner, fixture.assessmentId, [accept(riskId, { revisesDecisionId: revised.decisionId, rationale: "Retained after review." })])).applied as Json[])[0];
  assert.deepEqual([third.revision, third.acceptanceState], [3, "awaiting-executive"], "A_REVISION_SUPERSEDES_THE_APPROVAL");
  assert.deepEqual(await acceptanceStatesOf(h, [riskId]), ["awaiting-executive"]);
});

test("Critical: the approver cannot decide before a proposal (owner-proposal-missing), the owner cannot decide (not-this-rating); the owner proposes, the approver decides as a three-month exception with a rationale, the proposal then closes (executive-has-decided) and the approver may revise (D-30, D-35, D-36)", async () => {
  const h = await harnessPromise;
  const fixture = await openFixture(h, [{ owner: h.users.riskOwner, rating: "Critical", approver: h.users.executiveApprover }], { submit: false });
  const [riskId] = fixture.riskIds;
  let reply = await decide(h, h.identities.executiveApprover, fixture.assessmentId, [accept(riskId)]);
  refused(reply, 409, "DECISION_NOT_AVAILABLE", "DECIDE_BEFORE_A_PROPOSAL");
  assert.deepEqual(reply.details, { reason: "DECISION_NOT_AVAILABLE", riskId, because: "owner-proposal-missing" });
  reply = await decide(h, h.identities.riskOwner, fixture.assessmentId, [accept(riskId)]);
  assert.deepEqual(reply.details, { reason: "DECISION_NOT_AVAILABLE", riskId, because: "not-this-rating" }, "THE_OWNER_DECIDING_A_CRITICAL_RISK");

  const proposal = ((await decided(h, h.identities.riskOwner, fixture.assessmentId, [treat(riskId, h.users.riskOwner, { act: "propose" })])).applied as Json[])[0];
  assert.deepEqual([proposal.act, proposal.acceptanceState], ["propose", "awaiting-executive"], "THE_PROPOSAL");
  assert.ok((await sentencesOf(h, h.identities.executiveApprover, fixture.assessmentId)).some((sentence) => sentence.startsWith("Risk Owner proposed a decision for you to decide: ")), "THE_PROPOSAL_SENTENCE");

  refused(await decide(h, h.identities.executiveApprover, fixture.assessmentId, [accept(riskId, { rationale: null })]), 400, null, "AN_EXCEPTION_ACCEPT_WITHOUT_A_RATIONALE");
  refused(await decide(h, h.identities.executiveApprover, fixture.assessmentId, [treat(riskId, h.users.riskOwner)]), 400, null, "AN_EXCEPTION_TREAT_WITHOUT_A_RATIONALE");
  const exception = ((await decided(h, h.identities.executiveApprover, fixture.assessmentId, [accept(riskId, { rationale: "Treatment is not practicable this year." })])).applied as Json[])[0];
  assert.deepEqual([exception.act, exception.acceptanceState], ["decide", "decided"], "THE_EXCEPTION_DECIDES");
  const exceptionRow = (await rowsOfRisk(h, fixture.assessmentId, riskId))[1];
  assert.deepEqual([exceptionRow.part, exceptionRow.authority, exceptionRow.reviewDate, exceptionRow.choice], ["executive-approver", "executive-exception", reviewDateOf(exceptionRow, 3), "Accept"], "THE_EXCEPTION_ROW");

  reply = await decide(h, h.identities.riskOwner, fixture.assessmentId, [treat(riskId, h.users.riskOwner, { act: "propose", revisesDecisionId: proposal.decisionId, treatmentPlan: "A different plan." })]);
  refused(reply, 409, "DECISION_NOT_AVAILABLE", "A_PROPOSAL_AFTER_THE_EXCEPTION");
  assert.deepEqual(reply.details, { reason: "DECISION_NOT_AVAILABLE", riskId, because: "executive-has-decided" });
  const revisedException = ((await decided(h, h.identities.executiveApprover, fixture.assessmentId, [treat(riskId, h.users.riskOwner, { rationale: "Treat it after all.", revisesDecisionId: exception.decisionId })])).applied as Json[])[0];
  assert.deepEqual([revisedException.revision, revisedException.acceptanceState], [2, "decided"], "THE_APPROVER_REVISES");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Task 4: withdrawal voids, the stored state on every path, and no write path to a decision row
 * ------------------------------------------------------------------------------------------------------------------- */

test("after a recall, withdrawing a risk with a standing decision writes one void row (risk-withdrawn, no round), clears its state and tells nobody; the analyst reads the void and Jane neither it nor the risk; round 2 voids the changed risk and sets the reinstated one awaiting its owner, the state equal to the rows throughout (D-33, D-38, D-39)", async () => {
  const h = await harnessPromise;
  const fixture = await openFixture(h, [{ owner: h.users.riskOwner }, { owner: h.users.riskOwner }]);
  const [withdrawn, changed] = fixture.riskIds;
  const acts = (await decided(h, h.identities.riskOwner, fixture.assessmentId, [accept(withdrawn), accept(changed)])).applied as Json[];
  const [withdrawnAct, changedAct] = acts.map((entry) => entry.decisionId as string);
  const recall = await send(h, h.identities.analyst, "POST", `${roundsPath(fixture.assessmentId)}/1/recall`, { reason: "Recalled to rework the risks." });
  assert.equal(recall.status, 200, `RECALL: ${recall.text}`);
  await assertStateMatchesRows(h, fixture.assessmentId, "AFTER_THE_RECALL");

  const toldBefore = await notificationsOn(h, fixture.requestId);
  const withdrawal = await send(h, h.identities.analyst, "POST", `/api/v1/risk_assessments/${encodeURIComponent(fixture.assessmentId)}/risk_withdrawals`, { riskIds: [withdrawn], reason: "A duplicate of another risk" });
  assert.equal(withdrawal.status, 200, `WITHDRAW: ${withdrawal.text}`);
  const voids = (await rowsOfRisk(h, fixture.assessmentId, withdrawn)).filter((row) => row.act === "void");
  assert.equal(voids.length, 1, "ONE_VOID_ROW");
  assert.deepEqual([voids[0].voidCause, voids[0].round, voids[0].actor, voids[0].voids, voids[0].part ?? null, voids[0].voidRoundNumber ?? null],
    ["risk-withdrawn", null, h.users.analyst, [withdrawnAct], null, null], "THE_WITHDRAWAL_VOID");
  assert.deepEqual(await acceptanceStatesOf(h, [withdrawn, changed]), [null, "decided"], "THE_WITHDRAWN_RISK'S_STATE_IS_CLEARED");
  assert.deepEqual(await notificationsOn(h, fixture.requestId), toldBefore, "A_WITHDRAWAL_TOLD_SOMEONE");
  await assertStateMatchesRows(h, fixture.assessmentId, "AFTER_THE_WITHDRAWAL");

  const analystRead = await send(h, h.identities.analyst, "GET", roundsPath(fixture.assessmentId));
  assert.ok(((analystRead.data as Json).decisions as Json[]).some((row) => row.act === "void" && row.voidCause === "risk-withdrawn" && row.riskId === withdrawn), "THE_ANALYST_SEES_THE_VOID");
  const janeRead = await send(h, h.identities.owner, "GET", roundsPath(fixture.assessmentId));
  assert.equal(janeRead.status, 200, `JANE_READ: ${janeRead.text}`);
  assert.deepEqual(((janeRead.data as Json).decisions as Json[]).filter((row) => row.riskId === withdrawn || row.voidCause === "risk-withdrawn"), [], "JANE_SEES_THE_WITHDRAWN_RISK");

  // Reinstated, and the other risk changed: round 2 voids the changed risk's decision and both await their owner.
  const reinstated = await send(h, h.identities.analyst, "POST", `/api/v1/risk_assessments/${encodeURIComponent(fixture.assessmentId)}/risk_reinstatements`, { riskIds: [withdrawn], reason: "Not a duplicate after all" });
  assert.equal(reinstated.status, 200, `REINSTATE: ${reinstated.text}`);
  assert.deepEqual(await acceptanceStatesOf(h, [withdrawn]), [null], "A_REINSTATEMENT_WROTE_A_STATE");
  assert.equal((await rowsOfRisk(h, fixture.assessmentId, withdrawn)).length, 2, "A_REINSTATEMENT_WROTE_A_ROW");
  await assertStateMatchesRows(h, fixture.assessmentId, "AFTER_THE_REINSTATEMENT");
  // BW-02 (D-39): once reinstated, a participant reads neither the withdrawal's void nor the act it voided, in the
  // acceptance read or in the participant risk list, so the voided act never reads as standing.
  const servedIdsOn = async (identity: string): Promise<{ read: unknown[]; list: unknown[] }> => {
    const read = await send(h, identity, "GET", roundsPath(fixture.assessmentId));
    assert.equal(read.status, 200, `${identity}_READ: ${read.text}`);
    const list = await send(h, identity, "GET", `/api/v1/risk_assessments/${encodeURIComponent(fixture.assessmentId)}/risks`);
    assert.equal(list.status, 200, `${identity}_LIST: ${list.text}`);
    const item = (list.data as unknown as Json[]).find((risk) => risk.documentId === withdrawn);
    assert.ok(item, `${identity}_LIST_LACKS_THE_REINSTATED_RISK`);
    return {
      read: ((read.data as Json).decisions as Json[]).filter((row) => row.riskId === withdrawn).map((row) => row.id),
      list: ((item.decisions as Json[] | undefined) ?? []).map((row) => row.id),
    };
  };
  for (const identity of [h.identities.owner, h.identities.riskOwner]) {
    assert.deepEqual(await servedIdsOn(identity), { read: [], list: [] }, `${identity}_SEES_THE_WITHDRAWAL_VOIDED_ACT`);
  }
  const edited = await send(h, h.identities.analyst, "PATCH", `/api/v1/risks/${changed}`, { residualRatingRationale: "Compensating controls were reassessed." });
  assert.equal(edited.status, 200, `RISK_EDIT: ${edited.text}`);
  assert.equal((await send(h, h.identities.analyst, "POST", `/api/v1/risk_assessments/${encodeURIComponent(fixture.assessmentId)}/review`, {})).status, 200, "REVIEWED_AGAIN");
  const round2 = await send(h, h.identities.analyst, "POST", roundsPath(fixture.assessmentId), {});
  assert.equal(round2.status, 201, `SUBMIT_ROUND_2: ${round2.text}`);
  assert.deepEqual(await acceptanceStatesOf(h, [withdrawn, changed]), ["awaiting-owner", "awaiting-owner"], "BOTH_AWAIT_THEIR_OWNER");
  const changedVoids = (await rowsOfRisk(h, fixture.assessmentId, changed)).filter((row) => row.act === "void");
  assert.deepEqual(changedVoids.map((row) => [row.voidCause, row.round, row.voids]), [["risk-changed", 2, [changedAct]]], "ROUND_2_VOIDS_THE_CHANGED_RISK");
  await assertStateMatchesRows(h, fixture.assessmentId, "AFTER_ROUND_2_WITH_VOIDS");

  // Round 2's decision on the reinstated risk is a first act again, and every state still matches.
  const again = ((await decided(h, h.identities.riskOwner, fixture.assessmentId, [accept(withdrawn, { roundNumber: 2 })])).applied as Json[])[0];
  assert.deepEqual([again.revision, again.acceptanceState], [1, "decided"], "THE_REINSTATED_RISK_IS_DECIDED_AGAIN");
  // BW-02: the participants' trail on the reinstated risk is round 2's act alone, never two "Decided" entries.
  for (const identity of [h.identities.owner, h.identities.riskOwner]) {
    assert.deepEqual(await servedIdsOn(identity), { read: [again.decisionId], list: [again.decisionId] }, `${identity}_TRAIL_AFTER_ROUND_2`);
  }
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Code review TS-02, TS-04, TS-05: the decision batch under the lock, under a forced failure and under a race
 * ------------------------------------------------------------------------------------------------------------------- */

/* A request of its own, under review and assigned to Bob, to move an assessment to under the lock. */
async function elsewhereRequest(h: Harness, label: string): Promise<string> {
  sequence += 1;
  return h.createFixtureDocument(REQUEST_UID, {
    requestNumber: `REQ-DECIDE-${label}-${sequence}`, title: `Decision request elsewhere ${sequence}`, requestStatus: "under-review",
    requestor: h.users.owner, assignedAnalyst: h.users.analyst,
  });
}

test("a decision batch while the assessment moves to another request under the lock is 409 ASSESSMENT_CHANGED with nothing written, and the move rolls back with it (TS-02; Phase 17.1 decision 17)", async () => {
  const h = await harnessPromise;
  const fixture = await openFixture(h, [{ owner: h.users.riskOwner }]);
  const elsewhere = await elsewhereRequest(h, "MOVED");
  const before = await persistence(h, fixture);
  const moved = await withAssessmentMovedUnderTheLock(h, { assessmentId: fixture.assessmentId, toRequestId: elsewhere },
    () => decide(h, h.identities.riskOwner, fixture.assessmentId, [accept(fixture.riskIds[0])]));
  assert.equal(moved.moved, true, "THE_DECISION_WAS_NOT_MOVED");
  refused(moved.result, 409, "ASSESSMENT_CHANGED", "MOVED");
  assert.deepEqual(await persistence(h, fixture), before, "A_MOVED_DECISION_WROTE");
  assert.equal(relationId((await h.getAssessment(fixture.assessmentId))?.assessmentRequest), fixture.requestId, "THE_MOVE_WAS_NOT_ROLLED_BACK");
  await decided(h, h.identities.riskOwner, fixture.assessmentId, [accept(fixture.riskIds[0])]);
});

test("a forced failure at a decision batch's second row leaves every row, state and notification as it was: the 500 is the bare envelope and the retry records both (TS-04; record 2 \"Write Discipline\"; Pitfall 16)", async () => {
  const h = await harnessPromise;
  const fixture = await openFixture(h, [{ owner: h.users.riskOwner }, { owner: h.users.riskOwner }]);
  const items = fixture.riskIds.map((riskId) => accept(riskId));
  const before = await persistence(h, fixture);
  const failed = await h.withDocumentWriteFailure(DECISION_UID, "create", 2, () => decide(h, h.identities.riskOwner, fixture.assessmentId, items));
  assert.equal(failed.status, 500, `FORCED_FAILURE: ${failed.status} ${failed.text}`);
  assert.doesNotMatch(failed.text, /infrastructure detail/u, "THE_FAILURE_DETAIL_LEAKED");
  assert.deepEqual(await persistence(h, fixture), before, "A_PARTIAL_BATCH_PERSISTED");
  await assertStateMatchesRows(h, fixture.assessmentId, "AFTER_THE_FORCED_FAILURE");
  const retried = await decided(h, h.identities.riskOwner, fixture.assessmentId, items);
  assert.deepEqual((retried.applied as Json[]).map((entry) => [entry.riskId, entry.acceptanceState]), fixture.riskIds.map((riskId) => [riskId, "decided"]), "THE_RETRY_RECORDS_BOTH");
  assert.equal((await decisionRowsOf(h, fixture.assessmentId)).length, 2, "TWO_ROWS_AFTER_THE_RETRY");
});

/*
 * TS-05 (records 1 and 2: every round write and decision row is taken under the assessment's serialisation and row
 * lock). The two batches are sent at once and the outcome is asserted whichever runs first, so the test is
 * deterministic on correct code. It cannot force the interleaving a missing lock would allow: the request lock's
 * in-process queue and the assessment's serialisation queue each order the acts, and the harness's SQLite has one
 * writer, so removing one serialiser alone does not make the race observable here.
 */
test("two identical decision batches sent at once on one risk are serialised: both answer 200, one applied and one unchanged, and one row is written (TS-05; D-34)", async () => {
  const h = await harnessPromise;
  const fixture = await openFixture(h, [{ owner: h.users.riskOwner }]);
  const [riskId] = fixture.riskIds;
  const request = { path: decisionsPath(fixture.assessmentId), identity: h.identities.riskOwner, init: json("POST", { items: [accept(riskId)] }) };
  const pair = await h.simultaneousRequests([request, request]);
  const bodies = await Promise.all(pair.map(async (response) => ({ status: response.status, body: JSON.parse(await response.text()) as { data?: Json } })));
  assert.deepEqual(bodies.map((reply) => reply.status), [200, 200], `RACE_STATUSES: ${JSON.stringify(bodies)}`);
  const counts = bodies.map((reply) => [(reply.body.data?.applied as Json[]).length, (reply.body.data?.unchanged as Json[]).length]).sort();
  assert.deepEqual(counts, [[0, 1], [1, 0]], "ONE_APPLIED_AND_ONE_UNCHANGED");
  assert.equal((await rowsOfRisk(h, fixture.assessmentId, riskId)).length, 1, "ONE_ROW");
  assert.deepEqual(await acceptanceStatesOf(h, [riskId]), ["decided"], "THE_STATE");
  await assertStateMatchesRows(h, fixture.assessmentId, "AFTER_THE_RACE");
});

test("no code path updates or deletes a decision row: apps/backend/src writes csrm-risk-decision only through create (D-32, D-35; record 2 \"Write Discipline\")", () => {
  // Code review TS-07: the scan reaches a write through a held decision service, a function returning it and a chained
  // knex query on the table (decision-write-scan.unit.test.ts proves each form), and pins every file that names the
  // content type with the operations it calls there, so a new file or a new operation fails here first.
  const scanned = scanDecisionWrites(sourceFilesUnder(path.resolve(process.cwd(), "src")));
  assert.deepEqual(scanned.offending, [], "A_DECISION_ROW_UPDATE_OR_DELETE");
  // The scan is not vacuous: submission's voids, the decision operation and the withdrawal void are found writing rows,
  // and the acceptance read, the notification sentence and the Register's risk detail reading them.
  assert.deepEqual(scanned.operations, {
    // 21-06 (d3e4bdf17): the round measures read decision rows through knex joins, with no Document Service operation and no write.
    [path.join("api", "csrm-analyst-insight", "services", "cycle-times-repository.ts")]: [],
    [path.join("api", "csrm-assessment", "services", "acceptance-rounds.ts")]: ["create", "findMany"],
    // 17.2-08: the history reads decision rows through its knex joins, with no Document Service operation and no write.
    [path.join("api", "csrm-assessment", "services", "assessment-history.ts")]: [],
    [path.join("api", "csrm-assessment", "services", "risk-decisions.ts")]: ["create"],
    [path.join("api", "csrm-notification", "services", "notification-decision-context.ts")]: ["findMany"],
    [path.join("api", "csrm-risk", "services", "risk-register.ts")]: ["findMany"],
    // Phase 20 (20-14; ruling 10): the history fixture writes its one completing decision once, by create, and never updates it.
    [path.join("bootstrap", "seed-treatment-reminders.ts")]: ["create", "findMany"],
    // Phase 20 (20-08; D-17): the analyst acts read the completing act's review date and whether any decision row exists.
    // 20-review BT-06 (b95811ee): the run reads when a decision became pending, the latest decision row in its round, by findMany.
    [path.join("csrm", "reminders", "reminder-run.ts")]: ["findMany"],
    // dd34b66b (My risks in bounded queries): completingActFactsByRisk reads the same rows for a batch of risks, by findMany.
    [path.join("csrm", "treatment", "analyst-acts.ts")]: ["count", "findFirst", "findMany"],
    // Phase 20 (20-08): the decision review's SQL reads decision rows through raw SQL, with no Document Service operation.
    [path.join("csrm", "treatment", "decision-review.ts")]: [],
  }, "THE_FILES_NAMING_THE_DECISION_CONTENT_TYPE_AND_THEIR_OPERATIONS");
});
