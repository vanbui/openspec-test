import assert from "node:assert/strict";
import test, { after } from "node:test";

import { decisionRowFactsOf, DECISION_SCOPE_POPULATE, loadDecisionRows } from "../src/api/csrm-assessment/services/acceptance-rounds";
import { validDecisionOf } from "../src/csrm/acceptance/decision-sequence";
import { mapDecisionToRiskFields } from "../src/csrm/acceptance/release-mapping";
import { decisionFingerprint } from "../src/csrm/decision-fingerprint";
import { assessmentReleasedLead } from "../src/api/csrm-notification/services/notification-projection";
import { addUtcMonths, utcToday } from "../src/csrm/insights/utc-date";
import { DEFAULT_RISK_APPETITE, isRiskRating } from "../src/csrm/risk-scale";
import { withAssessmentMovedUnderTheLock, withChangeUnderTheLock } from "./helpers/assessment-move";
import { releaseThroughAcceptance, startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 17.1 release and close on a mounted Strapi (D-41 to D-44, D-46, D-54, D-55; G-13; ASSESS-25 criteria 1, 2 and 4;
 * ASSESS-20 criterion 4; SC5; docs/contract-gaps/phase-17.1-release-and-close.md "Release and Close" and "The Decision's
 * Reach"). The existing release operation, in place: only the assigned analyst, with the round and the newest decision
 * they saw, once every active risk has a valid decision, releases the assessment and closes its request in one
 * transaction; each risk takes its decision, the next review date follows the earliest decision and every participant
 * is told. Every refusal names its closed reason and leaves persistence deep-equal.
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
type Reply = { status: number; data: Json | null; reason: string | null; details: Json | null; text: string };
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
  return { status: response.status, data: parsed?.data ?? null, reason: typeof details?.reason === "string" ? details.reason : null, details, text };
}

const base = (assessmentId: string) => `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}`;
const releasePath = (assessmentId: string) => `${base(assessmentId)}/release`;
const today = () => utcToday(new Date());

/*
 * Code review TS-12: a review date the server stamped at a decision, as the row's own UTC date plus `months`, read from
 * its recordedAt rather than the test's clock, so a run that crosses UTC midnight after the decision still agrees.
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
 * An assessment of its own on Jane's request, assigned to Bob, in review, with one active risk per spec (each with a
 * Treat recommendation), reviewed unless `reviewed: false`, and submitted through "Submit final assessment" when
 * `submit` (the default), so its deciders are asked as in production.
 */
async function readyFixture(h: Harness, specs: RiskSpec[], options: { submit?: boolean; reviewed?: boolean; assessment?: Json } = {}): Promise<Fixture> {
  sequence += 1;
  const number = String(sequence).padStart(3, "0");
  const requestId = await h.createFixtureDocument(REQUEST_UID, {
    requestNumber: `REQ-CLOSE-${number}`, title: `Release and close request ${number}`, requestStatus: "under-review",
    requestor: h.users.owner, assignedAnalyst: h.users.analyst,
  });
  const assessmentId = await h.createFixtureDocument(ASSESSMENT_UID, {
    assessmentNumber: `ASM-2026-CLS${number}`, assessmentStatus: "in-review", assessmentRequest: requestId,
    summary: "The release fixture's summary", overallRating: "Moderate", overallRiskRationale: "Within appetite",
    ...(options.reviewed === false ? {} : { reviewedBy: h.users.analyst, reviewedAt: new Date(Date.now() - 60_000).toISOString() }),
    ...options.assessment,
  });
  const riskIds: string[] = [];
  for (const [index, spec] of specs.entries()) {
    riskIds.push(await h.createRiskRegisterFixture(assessmentId, {
      riskNumber: `RSK-CLS-${number}-${index + 1}`, riskStatement: `Release fixture risk ${number}-${index + 1}`,
      issueStatement: `Issue ${index + 1}`, residualRatingRationale: `Residual rationale ${index + 1}`,
      inherentLikelihood: "Likely", highestInherentConsequence: "Major", inherentRating: "High",
      ...RESIDUAL[spec.rating ?? "Moderate"],
      riskOwner: spec.owner, treatmentAction: "Treat", treatmentPlan: "Apply the recommended treatment.",
      ...(spec.approver === undefined ? {} : { executiveApprover: spec.approver }),
      ...spec.extra,
    }));
  }
  if (options.submit ?? true) {
    const reply = await send(h, h.identities.analyst, "POST", `${base(assessmentId)}/acceptance_rounds`, {});
    assert.equal(reply.status, 201, `SUBMIT: ${reply.status} ${reply.text}`);
  }
  return { requestId, assessmentId, riskIds };
}

async function decide(h: Harness, identity: string, assessmentId: string, items: Json[]): Promise<Json> {
  const reply = await send(h, identity, "POST", `${base(assessmentId)}/risk_decisions`, { items });
  assert.equal(reply.status, 200, `DECIDE: ${reply.status} ${reply.text}`);
  return reply.data as Json;
}

const accept = (riskId: string, extra: Json = {}): Json => ({ riskId, roundNumber: 1, act: "decide", choice: "Accept", rationale: "Within appetite: retain it.", ...extra });

/* The analyst detail as the assignee reads it. */
async function analystDetail(h: Harness, assessmentId: string): Promise<Json> {
  const reply = await send(h, h.identities.analyst, "GET", base(assessmentId));
  assert.equal(reply.status, 200, `ANALYST_DETAIL: ${reply.status} ${reply.text}`);
  return reply.data as Json;
}

/* The round and newest decision the analyst detail serves: the body the web sends. */
async function tokensOf(h: Harness, assessmentId: string): Promise<{ roundNumber: number; lastDecisionId: string }> {
  const round = (await analystDetail(h, assessmentId)).acceptanceRound as Json;
  const current = round.current as Json | null;
  assert.ok(current, "NO_OPEN_ROUND_SERVED");
  assert.equal(typeof round.lastDecisionId, "string", "NO_LAST_DECISION_SERVED");
  return { roundNumber: current.number as number, lastDecisionId: round.lastDecisionId as string };
}

async function release(h: Harness, identity: string, assessmentId: string, body: unknown): Promise<Reply> {
  return send(h, identity, "POST", releasePath(assessmentId), body);
}

/* The assessment's active risks as the decision scope reads them, by id. */
async function scopeRisks(h: Harness, riskIds: readonly string[]): Promise<Map<string, Json>> {
  return h.withBackendFixture(async (backend) => {
    const held = new Map<string, Json>();
    for (const riskId of riskIds) {
      const risk = await documents(backend, RISK_UID).findOne({ documentId: riskId, populate: DECISION_SCOPE_POPULATE });
      assert.ok(risk, `SCOPE_RISK_MISSING_${riskId}`);
      held.set(riskId, risk);
    }
    return held;
  });
}

/*
 * The assumption-delta invariant (17.1-01): what each risk's JDL treatment fields must read after release, computed from
 * its decision rows and the risk as it stood when it was decided (the decision fingerprint covers the recommendation
 * release overwrites, so the expectation is taken before release).
 */
async function expectedReleaseFields(h: Harness, fixture: Fixture): Promise<Map<string, Json>> {
  const risks = await scopeRisks(h, fixture.riskIds);
  const rows = (await h.withBackendFixture((backend) => loadDecisionRows(backend as never, fixture.assessmentId))).map(decisionRowFactsOf);
  const expected = new Map<string, Json>();
  for (const [riskId, risk] of risks) {
    assert.ok(isRiskRating(risk.residualRating), `RATING_${riskId}`);
    const valid = validDecisionOf({ rating: risk.residualRating, rows: rows.filter((row) => row.riskId === riskId), currentFingerprint: (version) => decisionFingerprint(risk, version), appetite: DEFAULT_RISK_APPETITE });
    assert.ok(valid, `NO_VALID_DECISION_${riskId}`);
    const row = valid.decision.row;
    // 22-07: this file's rounds open under the code defaults (no setting is stored here), so the expectation reads them.
    expected.set(riskId, mapDecisionToRiskFields({
      rating: risk.residualRating,
      appetite: DEFAULT_RISK_APPETITE,
      decision: {
        choice: valid.decision.choice === "Accept" ? "Accept" : "Treat",
        rationale: typeof row.rationale === "string" ? row.rationale : null,
        treatmentPlan: typeof row.treatmentPlan === "string" ? row.treatmentPlan : null,
        treatmentOwnerId: relationId(row.treatmentOwner),
        treatmentResolveDate: typeof row.treatmentResolveDate === "string" ? row.treatmentResolveDate : null,
        reviewDate: valid.reviewDate,
      },
    }) as unknown as Json);
  }
  return expected;
}

/* Each risk's treatment and exception fields as stored, relations as documentIds. */
async function releasedFieldsOf(h: Harness, riskId: string): Promise<Json> {
  const risk = await h.withBackendFixture((backend) => documents(backend, RISK_UID).findOne({ documentId: riskId, populate: { treatmentOwner: { fields: ["documentId"] } } }));
  assert.ok(risk, `RISK_MISSING_${riskId}`);
  const instant = (value: unknown) => (value === null || value === undefined ? null : new Date(String(value)).toISOString());
  return {
    treatmentAction: risk.treatmentAction ?? null,
    treatmentPlan: risk.treatmentPlan ?? null,
    treatmentOwner: relationId(risk.treatmentOwner),
    treatmentResolveDate: risk.treatmentResolveDate ?? null,
    treatmentStatus: risk.treatmentStatus ?? null,
    isExempted: risk.isExempted ?? null,
    exemptionReviewDate: instant(risk.exemptionReviewDate),
  };
}

async function assertInvariant(h: Harness, fixture: Fixture, expected: Map<string, Json>, label: string): Promise<void> {
  for (const [riskId, fields] of expected) {
    assert.deepEqual(await releasedFieldsOf(h, riskId), fields, `THE_RELEASED_FIELDS_ARE_NOT_THE_DECISION_${label}_${riskId}`);
  }
}

/* Every notification stored about the request, as kind, recipient, part and read state, oldest first. */
async function notificationsOn(h: Harness, requestId: string): Promise<Json[]> {
  const rows = await h.withBackendFixture(async (backend) => documents(backend, NOTIFICATION_UID).findMany({
    filters: { assessmentRequest: { documentId: { $eq: requestId } } },
    populate: { recipient: { fields: ["documentId"] } },
    sort: ["id:asc"],
  }));
  return rows.map((row) => ({ kind: row.kind, recipient: relationId(row.recipient), part: row.recipientPart, read: row.readAt !== null && row.readAt !== undefined }));
}

async function decisionRowsOf(h: Harness, assessmentId: string): Promise<Json[]> {
  return h.withBackendFixture(async (backend) => documents(backend, DECISION_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentId } } },
    populate: { risk: { fields: ["documentId"] }, round: { fields: ["number"] } },
    sort: ["id:asc"],
  }));
}

async function roundsOf(h: Harness, assessmentId: string): Promise<Json[]> {
  return h.withBackendFixture(async (backend) => documents(backend, ROUND_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentId } } },
    populate: { closedBy: { fields: ["documentId"] } },
    sort: ["number:asc"],
  }));
}

async function historyOf(h: Harness, riskId: string): Promise<Json[]> {
  return h.riskHistoryRowsFixture(riskId) as Promise<Json[]>;
}

/* Everything a refused release could change. */
async function persistence(h: Harness, fixture: Fixture): Promise<unknown[]> {
  return h.snapshot([
    () => h.getAssessment(fixture.assessmentId),
    () => h.getRequest(fixture.requestId),
    ...fixture.riskIds.map((riskId) => () => h.getRisk(riskId)),
    ...fixture.riskIds.map((riskId) => () => historyOf(h, riskId)),
    () => roundsOf(h, fixture.assessmentId),
    () => decisionRowsOf(h, fixture.assessmentId),
    () => notificationsOn(h, fixture.requestId),
  ]);
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Task 1: release and close, end to end
 * ------------------------------------------------------------------------------------------------------------------- */

test("with every risk of round 1 decided (Accept on a Moderate risk, Treat on a Low one), the assignee releases with the round and the newest decision: the assessment is approved, the request closed, the round completed, each risk takes its decision with one history event of source decision, the next review date is the earliest decision's, every participant is told with the closed lead and the analyst's decision-recorded is read (D-42, D-43, D-54, D-55; G-13)", async () => {
  const h = await harnessPromise;
  const fixture = await readyFixture(h, [{ owner: h.users.riskOwner }, { owner: h.users.riskOwner, rating: "Low" }]);
  const [moderate, low] = fixture.riskIds;
  const resolveDate = addUtcMonths(today(), 3);
  await decide(h, h.identities.riskOwner, fixture.assessmentId, [
    accept(moderate),
    { riskId: low, roundNumber: 1, act: "decide", choice: "Treat", treatmentPlan: "  Patch the gateway and monitor it.  ", treatmentOwnerId: h.users.owner, treatmentResolveDate: resolveDate },
  ]);
  const expected = await expectedReleaseFields(h, fixture);
  const tokens = await tokensOf(h, fixture.assessmentId);
  const actions = (await analystDetail(h, fixture.assessmentId)).actions as Json[];
  assert.deepEqual(actions.find((entry) => entry.action === "release-and-close"), { action: "release-and-close", allowed: true, reason: null }, "THE_DETAIL_OFFERS_RELEASE_AND_CLOSE");

  const before = Date.now();
  const reply = await release(h, h.identities.analyst, fixture.assessmentId, tokens);
  assert.equal(reply.status, 200, `RELEASE: ${reply.status} ${reply.text}`);
  assert.equal(reply.data?.assessmentStatus, "approved", "THE_RESPONSE_IS_THE_RELEASED_ASSESSMENT");

  const assessment = await h.withBackendFixture((backend) => documents(backend, ASSESSMENT_UID).findOne({
    documentId: fixture.assessmentId, populate: { approvedBy: { fields: ["documentId"] }, assessmentRequest: { fields: ["documentId", "requestStatus"] } },
  }));
  assert.ok(assessment, "ASSESSMENT_MISSING");
  assert.equal(assessment.assessmentStatus, "approved", "APPROVED");
  assert.equal(relationId(assessment.approvedBy), h.users.analyst, "APPROVED_BY_THE_ANALYST");
  for (const field of ["approvalDate", "assessmentDate"]) {
    const at = Date.parse(String(assessment[field]));
    assert.ok(Number.isFinite(at) && at >= before - 1000, `${field.toUpperCase()}_IS_NOW`);
  }
  assert.equal((assessment.assessmentRequest as Json).requestStatus, "closed", "THE_REQUEST_IS_CLOSED");
  const [firstRow] = await decisionRowsOf(h, fixture.assessmentId);
  assert.equal(String(assessment.nextReviewDate).slice(0, 10), reviewDateOf(firstRow, 12), "THE_NEXT_REVIEW_DATE_IS_THE_EARLIEST_DECISION'S");

  const [round] = await roundsOf(h, fixture.assessmentId);
  assert.equal(round.outcome, "completed", "THE_ROUND_IS_COMPLETED");
  assert.equal(relationId(round.closedBy), h.users.analyst, "CLOSED_BY_THE_ANALYST");
  assert.ok(Number.isFinite(Date.parse(String(round.closedAt))), "CLOSED_AT");

  assert.deepEqual(await releasedFieldsOf(h, moderate), {
    treatmentAction: "Accept", treatmentPlan: "Within appetite: retain it.", treatmentOwner: null, treatmentResolveDate: null, treatmentStatus: null,
    isExempted: false, exemptionReviewDate: null,
  }, "THE_ACCEPT_RISK");
  assert.deepEqual(await releasedFieldsOf(h, low), {
    treatmentAction: "Treat", treatmentPlan: "Patch the gateway and monitor it.", treatmentOwner: h.users.owner, treatmentResolveDate: resolveDate,
    treatmentStatus: "Not Started", isExempted: false, exemptionReviewDate: null,
  }, "THE_TREAT_RISK");
  await assertInvariant(h, fixture, expected, "TASK_1");
  for (const riskId of fixture.riskIds) {
    const events = (await historyOf(h, riskId)).filter((row) => row.sourceKind === "decision");
    assert.equal(events.length, 1, `ONE_DECISION_HISTORY_EVENT_${riskId}`);
    assert.equal(events[0].kind, "updated", `THE_EVENT_IS_AN_UPDATE_${riskId}`);
  }

  const told = await notificationsOn(h, fixture.requestId);
  const released = told.filter((note) => note.kind === "assessment-released");
  assert.deepEqual(released.map((note) => [note.recipient, note.part]).sort(), [[h.users.owner, "requestor"], [h.users.riskOwner, "risk-owner"]].sort(), "EVERY_PARTICIPANT_IS_TOLD_ONCE");
  assert.deepEqual(told.filter((note) => note.kind === "decision-recorded").map((note) => [note.recipient, note.read]), [[h.users.analyst, true]], "THE_ANALYST'S_DECISION_RECORDED_IS_READ");
  // The sentence is worded at read time from the request's status: closed reads the closed lead (record 2,
  // "Notifications"). The notification list shows it once the released predicate admits a closed request (17.1-12).
  assert.deepEqual(assessmentReleasedLead((await h.getRequest(fixture.requestId))?.requestStatus), {
    partNamed: "A Security Analyst released a risk assessment and closed its request",
    recordLevel: "Risk assessment released and request closed",
  }, "THE_CLOSED_LEAD");
});

test("the next review date: an earlier date the analyst set wins over the decisions' review dates, and a later one gives way to them (G-13)", async () => {
  const h = await harnessPromise;
  const earlier = addUtcMonths(today(), 1);
  const later = addUtcMonths(today(), 30);
  for (const analystDate of [earlier, later]) {
    const fixture = await readyFixture(h, [{ owner: h.users.riskOwner }], { assessment: { nextReviewDate: analystDate } });
    await decide(h, h.identities.riskOwner, fixture.assessmentId, [accept(fixture.riskIds[0])]);
    const [row] = await decisionRowsOf(h, fixture.assessmentId);
    const expected = analystDate === earlier ? earlier : reviewDateOf(row, 12);
    const reply = await release(h, h.identities.analyst, fixture.assessmentId, await tokensOf(h, fixture.assessmentId));
    assert.equal(reply.status, 200, `RELEASE_${analystDate}: ${reply.status} ${reply.text}`);
    assert.equal(String((await h.getAssessment(fixture.assessmentId))?.nextReviewDate).slice(0, 10), expected, `NEXT_REVIEW_DATE_${analystDate}`);
  }
});

test("releaseThroughAcceptance takes an unreviewed assessment with a Critical risk through review, peer approval, submission, the owner's proposal and the executive approver's exception to a closed request: the risk is exempted to its review date's UTC midnight and every participant, the executive approver included, is told (D-43, D-44)", async () => {
  const h = await harnessPromise;
  const fixture = await readyFixture(h, [{ owner: h.users.riskOwner, rating: "Critical", approver: h.users.executiveApprover }], { submit: false, reviewed: false });
  const [critical] = fixture.riskIds;
  const released = await releaseThroughAcceptance(h, {
    assessmentDocumentId: fixture.assessmentId,
    analyst: h.identities.analyst,
    deciders: [{ identity: h.identities.riskOwner, documentId: h.users.riskOwner }, { identity: h.identities.executiveApprover, documentId: h.users.executiveApprover }],
  });
  assert.equal(released.assessmentStatus, "approved", "RELEASED");
  assert.equal((await h.getRequest(fixture.requestId))?.requestStatus, "closed", "THE_REQUEST_IS_CLOSED");

  const rows = await decisionRowsOf(h, fixture.assessmentId);
  const executiveDecide = rows.find((row) => row.act === "decide" && row.part === "executive-approver");
  assert.ok(executiveDecide, "THE_EXECUTIVE_DECIDED");
  const reviewDate = String(executiveDecide.reviewDate).slice(0, 10);
  assert.equal(reviewDate, reviewDateOf(executiveDecide, 3), "A_CRITICAL_RISK_IS_REVIEWED_IN_THREE_MONTHS");
  const fields = await releasedFieldsOf(h, critical);
  assert.deepEqual(fields, {
    treatmentAction: "Accept", treatmentPlan: "Within appetite: retained at release and close.", treatmentOwner: null, treatmentResolveDate: null,
    treatmentStatus: null, isExempted: true, exemptionReviewDate: `${reviewDate}T00:00:00.000Z`,
  }, "THE_EXCEPTION");
  assert.equal(String((await h.getAssessment(fixture.assessmentId))?.nextReviewDate).slice(0, 10), reviewDate, "THE_NEXT_REVIEW_DATE");
  const told = (await notificationsOn(h, fixture.requestId)).filter((note) => note.kind === "assessment-released");
  assert.deepEqual(told.map((note) => [note.recipient, note.part]).sort(), [
    [h.users.owner, "requestor"], [h.users.riskOwner, "risk-owner"], [h.users.executiveApprover, "executive-approver"],
  ].sort(), "EVERY_PARTICIPANT_IS_TOLD");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Task 2: the refusals and their reasons, the race tokens, the forced failure, the exception fields and immutability
 * ------------------------------------------------------------------------------------------------------------------- */

/* A 409 or 403 of release and close: its status and closed reason, and nothing written. */
async function refusedUnchanged(h: Harness, fixture: Fixture, identity: string, body: unknown, status: number, reason: string, label: string): Promise<Reply> {
  const before = await persistence(h, fixture);
  const reply = await release(h, identity, fixture.assessmentId, body);
  assert.equal(reply.status, status, `${label}: ${reply.status} ${reply.text}`);
  assert.equal(reply.reason, reason, `${label}_REASON: ${reply.text}`);
  assert.deepEqual(await persistence(h, fixture), before, `${label}_WROTE_SOMETHING`);
  return reply;
}

test("RELEASE_NOT_READY names who each undecided risk waits on, and the acceptance round when none is open; an old round number is ACCEPTANCE_ROUND_CHANGED and a decision older than a later revision DECISION_CHANGED; each writes nothing (D-41, D-42; Pitfall 26; T-17.1-38)", async () => {
  const h = await harnessPromise;
  // One risk decided, one awaiting its owner.
  const waiting = await readyFixture(h, [{ owner: h.users.riskOwner }, { owner: h.users.riskOwner }]);
  await decide(h, h.identities.riskOwner, waiting.assessmentId, [accept(waiting.riskIds[0])]);
  const notReady = await refusedUnchanged(h, waiting, h.identities.analyst, await tokensOf(h, waiting.assessmentId), 409, "RELEASE_NOT_READY", "AWAITING_THE_OWNER");
  const second = await h.getRisk(waiting.riskIds[1]);
  assert.deepEqual(notReady.details, {
    reason: "RELEASE_NOT_READY", outstanding: [],
    risks: [{ riskId: waiting.riskIds[1], riskNumber: second?.riskNumber, waitingOn: ["Risk Owner"] }],
  }, "THE_WAITING_RISK");
  const actions = (await analystDetail(h, waiting.assessmentId)).actions as Json[];
  assert.deepEqual(actions.find((entry) => entry.action === "release-and-close"), { action: "release-and-close", allowed: false, reason: "RELEASE_NOT_READY" }, "THE_DETAIL_AGREES");

  // No acceptance round open.
  const unopened = await readyFixture(h, [{ owner: h.users.riskOwner }], { submit: false });
  const noRound = await refusedUnchanged(h, unopened, h.identities.analyst, { roundNumber: 1, lastDecisionId: "no-such-decision" }, 409, "RELEASE_NOT_READY", "NO_ROUND_OPEN");
  assert.deepEqual(noRound.details, { reason: "RELEASE_NOT_READY", outstanding: ["acceptanceRoundOpen"], risks: [] }, "THE_ROUND_IS_OUTSTANDING");

  // Round 1 recalled and round 2 open: the old number is refused.
  const recalled = await readyFixture(h, [{ owner: h.users.riskOwner }]);
  const recall = await send(h, h.identities.analyst, "POST", `${base(recalled.assessmentId)}/acceptance_rounds/1/recall`, { reason: "A risk needs another look." });
  assert.equal(recall.status, 200, `RECALL: ${recall.status} ${recall.text}`);
  assert.equal((await send(h, h.identities.analyst, "POST", `${base(recalled.assessmentId)}/review`, {})).status, 200, "REVIEW_AGAIN");
  assert.equal((await send(h, h.identities.analyst, "POST", `${base(recalled.assessmentId)}/acceptance_rounds`, {})).status, 201, "ROUND_2");
  await decide(h, h.identities.riskOwner, recalled.assessmentId, [accept(recalled.riskIds[0], { roundNumber: 2 })]);
  const current = await tokensOf(h, recalled.assessmentId);
  assert.equal(current.roundNumber, 2, "ROUND_2_IS_SERVED");
  await refusedUnchanged(h, recalled, h.identities.analyst, { ...current, roundNumber: 1 }, 409, "ACCEPTANCE_ROUND_CHANGED", "AN_OLD_ROUND");

  // A revision recorded after the analyst's page loaded.
  const revised = await readyFixture(h, [{ owner: h.users.riskOwner }]);
  await decide(h, h.identities.riskOwner, revised.assessmentId, [accept(revised.riskIds[0])]);
  const seen = await tokensOf(h, revised.assessmentId);
  await decide(h, h.identities.riskOwner, revised.assessmentId, [accept(revised.riskIds[0], { rationale: "Within appetite after a second look.", revisesDecisionId: seen.lastDecisionId })]);
  await refusedUnchanged(h, revised, h.identities.analyst, seen, 409, "DECISION_CHANGED", "A_LATER_REVISION");
  const fresh = await release(h, h.identities.analyst, revised.assessmentId, await tokensOf(h, revised.assessmentId));
  assert.equal(fresh.status, 200, `THE_FRESH_TOKENS_RELEASE: ${fresh.status} ${fresh.text}`);
  assert.equal((await releasedFieldsOf(h, revised.riskIds[0])).treatmentPlan, "Within appetite after a second look.", "THE_REVISION_IS_RELEASED");
});

/*
 * Code review BW-01 (17.1-PLAN-CHECK ruling 40; record 3's amendment of 2026-11-15): a recall that voids nothing (an edit
 * to an assessment field only, G-15) opens a round that holds no decision row, its risks decided by their earlier acts.
 * The detail serves `lastDecisionId: null`, and release and close takes that null as the token: null passes only while
 * the open round holds no decision row, and a string only when it is that round's newest row.
 */
async function recalledWithNothingVoided(h: Harness): Promise<{ fixture: Fixture; roundOneRowId: string }> {
  const fixture = await readyFixture(h, [{ owner: h.users.riskOwner }]);
  await decide(h, h.identities.riskOwner, fixture.assessmentId, [accept(fixture.riskIds[0])]);
  const roundOne = await tokensOf(h, fixture.assessmentId);
  const recall = await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/acceptance_rounds/1/recall`, { reason: "The summary needs another look." });
  assert.equal(recall.status, 200, `RECALL: ${recall.status} ${recall.text}`);
  const edit = await send(h, h.identities.analyst, "PATCH", base(fixture.assessmentId), { summary: "Only the summary changed." });
  assert.equal(edit.status, 200, `ASSESSMENT_EDIT: ${edit.status} ${edit.text}`);
  assert.equal((await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/review`, {})).status, 200, "REVIEW_AGAIN");
  assert.equal((await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/acceptance_rounds`, {})).status, 201, "ROUND_2");
  const rows = await decisionRowsOf(h, fixture.assessmentId);
  assert.deepEqual(rows.map((row) => [row.act, (row.round as Json | null)?.number]), [["decide", 1]], "THE_RESUBMISSION_VOIDED_NOTHING");
  return { fixture, roundOneRowId: roundOne.lastDecisionId };
}

test("code review BW-01: after a recall that voids nothing (an assessment-level edit only) and a resubmission, round 2 holds no decision row, the detail serves lastDecisionId null with release and close allowed, and release and close with null closes the request with the round-1 decision released; the round-1 row's id as the token is a stale string, DECISION_CHANGED with nothing written (ruling 40; record 3 amendment 2026-11-15)", async () => {
  const h = await harnessPromise;
  const { fixture, roundOneRowId } = await recalledWithNothingVoided(h);
  const detail = await analystDetail(h, fixture.assessmentId);
  const round = detail.acceptanceRound as Json;
  assert.deepEqual([(round.current as Json | null)?.number, round.lastDecisionId], [2, null], "ROUND_2_SERVES_A_NULL_TOKEN");
  assert.deepEqual((detail.actions as Json[]).find((entry) => entry.action === "release-and-close"), { action: "release-and-close", allowed: true, reason: null }, "THE_DETAIL_OFFERS_RELEASE_AND_CLOSE");
  const expected = await expectedReleaseFields(h, fixture);

  await refusedUnchanged(h, fixture, h.identities.analyst, { roundNumber: 2, lastDecisionId: roundOneRowId }, 409, "DECISION_CHANGED", "A_STALE_STRING");
  await refusedUnchanged(h, fixture, h.identities.analyst, { roundNumber: 2, lastDecisionId: "no-such-decision" }, 409, "DECISION_CHANGED", "AN_UNKNOWN_STRING");

  const reply = await release(h, h.identities.analyst, fixture.assessmentId, { roundNumber: 2, lastDecisionId: null });
  assert.equal(reply.status, 200, `RELEASE_WITH_NULL: ${reply.status} ${reply.text}`);
  assert.equal(reply.data?.assessmentStatus, "approved", "THE_RESPONSE_IS_THE_RELEASED_ASSESSMENT");
  assert.equal((await h.getRequest(fixture.requestId))?.requestStatus, "closed", "THE_REQUEST_IS_CLOSED");
  const rounds = await roundsOf(h, fixture.assessmentId);
  assert.deepEqual(rounds.map((entry) => [entry.number, entry.outcome]), [[1, "recalled"], [2, "completed"]], "ROUND_2_IS_COMPLETED");
  await assertInvariant(h, fixture, expected, "BW_01");
  assert.equal((await releasedFieldsOf(h, fixture.riskIds[0])).treatmentAction, "Accept", "THE_ROUND_1_DECISION_IS_RELEASED");
});

test("code review BW-01: null is refused once the open round holds a decision row, DECISION_CHANGED with nothing written, both in a first round with a decision and when a decider revises in a round that held none; the fresh string then releases (ruling 40; record 3 amendment 2026-11-15)", async () => {
  const h = await harnessPromise;
  const decided = await readyFixture(h, [{ owner: h.users.riskOwner }]);
  await decide(h, h.identities.riskOwner, decided.assessmentId, [accept(decided.riskIds[0])]);
  await refusedUnchanged(h, decided, h.identities.analyst, { roundNumber: 1, lastDecisionId: null }, 409, "DECISION_CHANGED", "NULL_WITH_A_ROW");

  // The last-revision race stays closed: the analyst saw a round with no row, and a decider revised during the confirmation.
  const { fixture, roundOneRowId } = await recalledWithNothingVoided(h);
  assert.equal(((await analystDetail(h, fixture.assessmentId)).acceptanceRound as Json).lastDecisionId, null, "ROUND_2_SERVES_A_NULL_TOKEN");
  await decide(h, h.identities.riskOwner, fixture.assessmentId, [accept(fixture.riskIds[0], { roundNumber: 2, rationale: "Within appetite after the recall.", revisesDecisionId: roundOneRowId })]);
  await refusedUnchanged(h, fixture, h.identities.analyst, { roundNumber: 2, lastDecisionId: null }, 409, "DECISION_CHANGED", "NULL_AFTER_A_REVISION");
  const fresh = await release(h, h.identities.analyst, fixture.assessmentId, await tokensOf(h, fixture.assessmentId));
  assert.equal(fresh.status, 200, `THE_FRESH_STRING_RELEASES: ${fresh.status} ${fresh.text}`);
  assert.equal((await releasedFieldsOf(h, fixture.riskIds[0])).treatmentPlan, "Within appetite after the recall.", "THE_REVISION_IS_RELEASED");
});

test("a decided risk whose decision-scope content changed after its decision (a direct document write) no longer has a valid decision: RELEASE_NOT_READY, nothing written (D-41; Pitfall 26)", async () => {
  const h = await harnessPromise;
  const fixture = await readyFixture(h, [{ owner: h.users.riskOwner }]);
  await decide(h, h.identities.riskOwner, fixture.assessmentId, [accept(fixture.riskIds[0])]);
  const tokens = await tokensOf(h, fixture.assessmentId);
  await h.updateFixtureDocument(RISK_UID, fixture.riskIds[0], { riskStatement: "Changed behind the decision's back" });
  const reply = await refusedUnchanged(h, fixture, h.identities.analyst, tokens, 409, "RELEASE_NOT_READY", "THE_FINGERPRINT_MOVED");
  assert.deepEqual((reply.details?.risks as Json[]).map((risk) => [risk.riskId, risk.waitingOn]), [[fixture.riskIds[0], ["Risk Owner"]]], "THE_CHANGED_RISK_WAITS");
});

test("W-1 through the API: a request moved out of review is ASSESSMENT_CHANGED and an assessment that lost its request ASSESSMENT_RECORD_UNAVAILABLE, each writing nothing; a confirming re-read that misses the release is RELEASE_NOT_CONFIRMED; no 409 of the operation answers without a reason (X8, decision 6)", async () => {
  const h = await harnessPromise;
  const moved = await readyFixture(h, [{ owner: h.users.riskOwner }]);
  await decide(h, h.identities.riskOwner, moved.assessmentId, [accept(moved.riskIds[0])]);
  const movedTokens = await tokensOf(h, moved.assessmentId);
  await h.setRequestStatusFixture(moved.requestId, "risk-assessment-drafted");
  await refusedUnchanged(h, moved, h.identities.analyst, movedTokens, 409, "ASSESSMENT_CHANGED", "THE_REQUEST_LEFT_REVIEW");

  const orphan = await readyFixture(h, [{ owner: h.users.riskOwner }]);
  await decide(h, h.identities.riskOwner, orphan.assessmentId, [accept(orphan.riskIds[0])]);
  const orphanTokens = await tokensOf(h, orphan.assessmentId);
  await h.updateFixtureDocument(ASSESSMENT_UID, orphan.assessmentId, { assessmentRequest: null });
  await refusedUnchanged(h, orphan, h.identities.analyst, orphanTokens, 409, "ASSESSMENT_RECORD_UNAVAILABLE", "THE_REQUEST_IS_GONE");

  // The confirming re-read, after the transaction, is stubbed to read the assessment without its approval date.
  const unconfirmed = await readyFixture(h, [{ owner: h.users.riskOwner }]);
  await decide(h, h.identities.riskOwner, unconfirmed.assessmentId, [accept(unconfirmed.riskIds[0])]);
  const tokens = await tokensOf(h, unconfirmed.assessmentId);
  const reply = await h.withBackendFixture(async (backend) => {
    const service = (backend as unknown as { documents: (uid: string) => Documents }).documents(ASSESSMENT_UID);
    const original = service.findOne;
    service.findOne = async (query: Json) => {
      const found = await original.call(service, query);
      return found && found.assessmentStatus === "approved" && query.populate !== undefined && "approvedBy" in (query.populate as Json)
        ? { ...found, approvalDate: null }
        : found;
    };
    try {
      return await release(h, h.identities.analyst, unconfirmed.assessmentId, tokens);
    } finally {
      service.findOne = original;
    }
  });
  assert.equal(reply.status, 409, `UNCONFIRMED: ${reply.status} ${reply.text}`);
  assert.equal(reply.reason, "RELEASE_NOT_CONFIRMED", `UNCONFIRMED_REASON: ${reply.text}`);
  // The re-read follows the commit: the release itself is whole, so the page's refresh shows where the request stands.
  assert.equal((await h.getRequest(unconfirmed.requestId))?.requestStatus, "closed", "THE_RELEASE_IS_WHOLE_BEHIND_THE_STUB");
  assert.equal((await h.getAssessment(unconfirmed.assessmentId))?.assessmentStatus, "approved", "THE_ASSESSMENT_IS_APPROVED_BEHIND_THE_STUB");
});

test("every caller but the assignee is refused: the second analyst 403 NOT_ASSIGNED_ANALYST, the requesting analyst 403 OWN_REQUEST, an unassigned request 409 REQUEST_UNASSIGNED, and Jane, the risk owner and the service identity 403 by grant, each with persistence deep-equal (D-42; T-17.1-37)", async () => {
  const h = await harnessPromise;
  const fixture = await readyFixture(h, [{ owner: h.users.riskOwner }]);
  await decide(h, h.identities.riskOwner, fixture.assessmentId, [accept(fixture.riskIds[0])]);
  const tokens = await tokensOf(h, fixture.assessmentId);
  await refusedUnchanged(h, fixture, h.identities.secondAnalyst, tokens, 403, "NOT_ASSIGNED_ANALYST", "THE_SECOND_ANALYST");
  for (const identity of [h.identities.owner, h.identities.riskOwner, h.identities.serviceAnalystAgent]) {
    const before = await persistence(h, fixture);
    const reply = await release(h, identity, fixture.assessmentId, tokens);
    assert.equal(reply.status, 403, `BY_GRANT_${identity}: ${reply.status} ${reply.text}`);
    assert.deepEqual(await persistence(h, fixture), before, `BY_GRANT_${identity}_WROTE_SOMETHING`);
  }
  // The request raised by the second analyst: their own request.
  await h.updateFixtureDocument(REQUEST_UID, fixture.requestId, { requestor: h.users.secondAnalyst });
  await refusedUnchanged(h, fixture, h.identities.secondAnalyst, tokens, 403, "OWN_REQUEST", "THE_REQUESTING_ANALYST");
  await h.updateFixtureDocument(REQUEST_UID, fixture.requestId, { requestor: h.users.owner, assignedAnalyst: null });
  await refusedUnchanged(h, fixture, h.identities.analyst, tokens, 409, "REQUEST_UNASSIGNED", "NOBODY_HOLDS_THE_REQUEST");
  await h.updateFixtureDocument(REQUEST_UID, fixture.requestId, { assignedAnalyst: h.users.analyst });
  assert.equal((await release(h, h.identities.analyst, fixture.assessmentId, tokens)).status, 200, "THE_ASSIGNEE_RELEASES");
});

test("the assignee named on a risk of the assessment does not release it: named before the call, the assignee rule refuses 403 NOT_ASSIGNED_ANALYST and the detail's action agrees; named between the pre-lock checks and the locked read, release and close's own G-11 check refuses 409 ACTOR_IS_RISK_OWNER or ACTOR_IS_EXECUTIVE_APPROVER and the naming rolls back; each writes nothing, and unnamed the same tokens release (TS-01; G-11; record 3 step 3)", async () => {
  const h = await harnessPromise;
  const fixture = await readyFixture(h, [{ owner: h.users.riskOwner }]);
  const [riskId] = fixture.riskIds;
  await decide(h, h.identities.riskOwner, fixture.assessmentId, [accept(riskId)]);
  const tokens = await tokensOf(h, fixture.assessmentId);
  // D-24 hands the round to whoever holds the request, and that analyst may be named on a risk (here written directly).
  for (const [label, named, unnamed, reason] of [
    ["OWNER", { riskOwner: h.users.analyst }, { riskOwner: h.users.riskOwner }, "ACTOR_IS_RISK_OWNER"],
    ["APPROVER", { executiveApprover: h.users.analyst }, { executiveApprover: null }, "ACTOR_IS_EXECUTIVE_APPROVER"],
  ] as const) {
    await h.updateFixtureDocument(RISK_UID, riskId, named);
    await refusedUnchanged(h, fixture, h.identities.analyst, tokens, 403, "NOT_ASSIGNED_ANALYST", `NAMED_BEFORE_THE_CALL_${label}`);
    const actions = (await analystDetail(h, fixture.assessmentId)).actions as Json[];
    assert.deepEqual(actions.find((entry) => entry.action === "release-and-close"), { action: "release-and-close", allowed: false, reason: "NOT_ASSIGNED_ANALYST" }, `THE_DETAIL_AGREES_${label}`);
    await h.updateFixtureDocument(RISK_UID, riskId, unnamed);

    // The pre-lock checks pass, and the naming lands just before the locked read: only release and close's G-11 sees it.
    const before = await persistence(h, fixture);
    const late = await withChangeUnderTheLock(h, { assessmentId: fixture.assessmentId, change: async (write) => { await write(RISK_UID, riskId, named); } },
      () => release(h, h.identities.analyst, fixture.assessmentId, tokens));
    assert.equal(late.changed, true, `NAMED_UNDER_THE_LOCK_${label}_DID_NOT_RUN`);
    assert.equal(late.result.status, 409, `NAMED_UNDER_THE_LOCK_${label}: ${late.result.status} ${late.result.text}`);
    assert.equal(late.result.reason, reason, `NAMED_UNDER_THE_LOCK_${label}_REASON: ${late.result.text}`);
    assert.deepEqual(await persistence(h, fixture), before, `NAMED_UNDER_THE_LOCK_${label}_WROTE_SOMETHING`);
  }
  const reply = await release(h, h.identities.analyst, fixture.assessmentId, tokens);
  assert.equal(reply.status, 200, `UNNAMED_AGAIN: ${reply.status} ${reply.text}`);
});

test("release and close while the assessment moves to another request under the lock is 409 ASSESSMENT_CHANGED with nothing written, and the move rolls back with it (TS-02; Phase 17.1 decision 17)", async () => {
  const h = await harnessPromise;
  const fixture = await readyFixture(h, [{ owner: h.users.riskOwner }]);
  await decide(h, h.identities.riskOwner, fixture.assessmentId, [accept(fixture.riskIds[0])]);
  const tokens = await tokensOf(h, fixture.assessmentId);
  sequence += 1;
  const elsewhere = await h.createFixtureDocument(REQUEST_UID, {
    requestNumber: `REQ-CLOSE-MOVED-${sequence}`, title: `Release and close elsewhere ${sequence}`, requestStatus: "under-review",
    requestor: h.users.owner, assignedAnalyst: h.users.analyst,
  });
  const before = await persistence(h, fixture);
  const moved = await withAssessmentMovedUnderTheLock(h, { assessmentId: fixture.assessmentId, toRequestId: elsewhere }, () => release(h, h.identities.analyst, fixture.assessmentId, tokens));
  assert.equal(moved.moved, true, "THE_RELEASE_WAS_NOT_MOVED");
  assert.equal(moved.result.status, 409, `MOVED: ${moved.result.status} ${moved.result.text}`);
  assert.equal(moved.result.reason, "ASSESSMENT_CHANGED", `MOVED_REASON: ${moved.result.text}`);
  assert.deepEqual(await persistence(h, fixture), before, "A_MOVED_RELEASE_WROTE");
  assert.equal(relationId((await h.getAssessment(fixture.assessmentId))?.assessmentRequest), fixture.requestId, "THE_MOVE_WAS_NOT_ROLLED_BACK");
  assert.equal((await release(h, h.identities.analyst, fixture.assessmentId, tokens)).status, 200, "THE_UNMOVED_RELEASE");
});

test("a malformed body is 400 and writes nothing: no body, a missing token, an extra key, a round below 1, a fractional round, or a decision id that is blank, too long or neither a string nor null (record 3, \"The body\", and its amendment of 2026-11-15: the key stays required)", async () => {
  const h = await harnessPromise;
  const fixture = await readyFixture(h, [{ owner: h.users.riskOwner }]);
  await decide(h, h.identities.riskOwner, fixture.assessmentId, [accept(fixture.riskIds[0])]);
  const tokens = await tokensOf(h, fixture.assessmentId);
  const before = await persistence(h, fixture);
  for (const body of [undefined, {}, { roundNumber: tokens.roundNumber }, { lastDecisionId: tokens.lastDecisionId }, { ...tokens, extra: true },
    { ...tokens, roundNumber: 0 }, { ...tokens, roundNumber: 1.5 }, { ...tokens, roundNumber: "1" }, { ...tokens, lastDecisionId: "" },
    { ...tokens, lastDecisionId: "d".repeat(256) }, { ...tokens, lastDecisionId: 7 }, { ...tokens, lastDecisionId: false }, [tokens]]) {
    const reply = await release(h, h.identities.analyst, fixture.assessmentId, body);
    assert.equal(reply.status, 400, `BODY_${JSON.stringify(body)}: ${reply.status} ${reply.text}`);
  }
  assert.deepEqual(await persistence(h, fixture), before, "A_MALFORMED_BODY_WROTE_SOMETHING");
});

test("a forced failure at the release's last write (the last participant's notification) leaves the assessment, request, round, risks, history, decision rows and notifications deep-equal (D-42; Pitfall 16; T-17.1-39)", async () => {
  const h = await harnessPromise;
  const fixture = await readyFixture(h, [{ owner: h.users.riskOwner }, { owner: h.users.riskOwner, rating: "Low" }]);
  await decide(h, h.identities.riskOwner, fixture.assessmentId, [accept(fixture.riskIds[0]), accept(fixture.riskIds[1])]);
  const tokens = await tokensOf(h, fixture.assessmentId);
  const before = await persistence(h, fixture);
  // Jane and the risk owner are told, in that order: the second notification is the transaction's last write.
  const failed = await h.withDocumentWriteFailure(NOTIFICATION_UID, "create", 2, () => release(h, h.identities.analyst, fixture.assessmentId, tokens));
  assert.equal(failed.status, 500, `FORCED_FAILURE: ${failed.status} ${failed.text}`);
  assert.doesNotMatch(failed.text, /infrastructure detail/u, "THE_FAILURE_DETAIL_LEAKED");
  assert.deepEqual(await persistence(h, fixture), before, "A_PARTIAL_RELEASE_PERSISTED");
  assert.equal((await release(h, h.identities.analyst, fixture.assessmentId, tokens)).status, 200, "THE_RETRY_RELEASES");
});

test("before release an analyst's risk update naming isExempted or exemptionReviewDate, and a create giving either, is 409 DECISION_FIELD_NOT_WRITABLE with nothing written, while the treatment action stays writable as the recommendation (D-44; T-17.1-41)", async () => {
  const h = await harnessPromise;
  const fixture = await readyFixture(h, [{ owner: h.users.riskOwner }], { submit: false });
  const [riskId] = fixture.riskIds;
  for (const body of [{ isExempted: true }, { isExempted: false }, { exemptionReviewDate: "2027-06-01T00:00:00.000Z" }, { exemptionReviewDate: null }, { treatmentAction: "Accept", isExempted: true }]) {
    const before = await persistence(h, fixture);
    const reply = await send(h, h.identities.analyst, "PATCH", `/api/v1/risks/${encodeURIComponent(riskId)}`, body);
    assert.equal(reply.status, 409, `UPDATE_${JSON.stringify(body)}: ${reply.status} ${reply.text}`);
    assert.equal(reply.reason, "DECISION_FIELD_NOT_WRITABLE", `UPDATE_REASON_${JSON.stringify(body)}`);
    assert.deepEqual(await persistence(h, fixture), before, `UPDATE_WROTE_${JSON.stringify(body)}`);
  }
  const count = await h.countRisksForAssessment(fixture.assessmentId);
  const create = await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/risks`, { riskStatement: "An analyst's exempted risk", isExempted: true });
  assert.equal(create.status, 409, `CREATE: ${create.status} ${create.text}`);
  assert.equal(create.reason, "DECISION_FIELD_NOT_WRITABLE", "CREATE_REASON");
  assert.equal(await h.countRisksForAssessment(fixture.assessmentId), count, "THE_CREATE_WROTE_A_RISK");
  const empty = await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/risks`, { riskStatement: "A risk with the editor's empty exemption", isExempted: null, exemptionReviewDate: null });
  assert.equal(empty.status, 201, `CREATE_WITH_NULLS: ${empty.status} ${empty.text}`);
  const recommendation = await send(h, h.identities.analyst, "PATCH", `/api/v1/risks/${encodeURIComponent(riskId)}`, { treatmentAction: "Accept", treatmentPlan: "Retain within appetite." });
  assert.equal(recommendation.status, 200, `THE_RECOMMENDATION_IS_WRITABLE: ${recommendation.status} ${recommendation.text}`);
});

test("after release and close the record is immutable: an assessment edit, a risk edit, a decision, a revision and a second release each answer 409 ASSESSMENT_NOT_MUTABLE and write nothing (D-44, D-46; Phase 4)", async () => {
  const h = await harnessPromise;
  const fixture = await readyFixture(h, [{ owner: h.users.riskOwner }]);
  await decide(h, h.identities.riskOwner, fixture.assessmentId, [accept(fixture.riskIds[0])]);
  const tokens = await tokensOf(h, fixture.assessmentId);
  assert.equal((await release(h, h.identities.analyst, fixture.assessmentId, tokens)).status, 200, "RELEASED");
  const [riskId] = fixture.riskIds;
  const attempts: Array<[string, string, string, string, unknown]> = [
    ["ASSESSMENT_EDIT", h.identities.analyst, "PATCH", base(fixture.assessmentId), { summary: "After release" }],
    ["RISK_EDIT", h.identities.analyst, "PATCH", `/api/v1/risks/${encodeURIComponent(riskId)}`, { riskStatement: "After release" }],
    ["DECISION", h.identities.riskOwner, "POST", `${base(fixture.assessmentId)}/risk_decisions`, { items: [accept(riskId, { rationale: "A new decision after release." })] }],
    ["REVISION", h.identities.riskOwner, "POST", `${base(fixture.assessmentId)}/risk_decisions`, { items: [accept(riskId, { rationale: "A revision after release.", revisesDecisionId: tokens.lastDecisionId })] }],
    ["SECOND_RELEASE", h.identities.analyst, "POST", releasePath(fixture.assessmentId), tokens],
  ];
  for (const [label, identity, method, path, body] of attempts) {
    const before = await persistence(h, fixture);
    const reply = await send(h, identity, method, path, body);
    assert.equal(reply.status, 409, `${label}: ${reply.status} ${reply.text}`);
    assert.equal(reply.reason, "ASSESSMENT_NOT_MUTABLE", `${label}_REASON: ${reply.text}`);
    assert.deepEqual(await persistence(h, fixture), before, `${label}_WROTE_SOMETHING`);
  }
});
