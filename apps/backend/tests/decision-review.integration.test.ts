import assert from "node:assert/strict";
import test, { after } from "node:test";

import { seedReleasedTrackedAssessment, startAuthorizationHttpHarness, type AuthorizationHttpHarness, type ReleasedTrackedAssessment } from "./helpers/strapi-http-harness";

/*
 * 20-08 (D-17, D-19, D-21): the decision review. The Accept risk is Moderate, so its reviewer is the risk owner persona;
 * Jane and Bob read it without being its reviewer.
 */

type Json = Record<string, unknown>;
type Harness = AuthorizationHttpHarness;

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const RISK_UID = "api::csrm-risk.csrm-risk";
const HISTORY_UID = "api::csrm-risk-history-event.csrm-risk-history-event";
const DECISION_UID = "api::csrm-risk-decision.csrm-risk-decision";

type Reply = { status: number; body: Json; text: string };
async function send(h: Harness, identity: string, riskId: string, body: unknown): Promise<Reply> {
  const response = await h.request({ path: `/api/v1/risks/${riskId}/decision_reviews`, identity, init: { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } });
  const text = await response.text();
  let parsed: Json = {};
  try { parsed = text ? JSON.parse(text) as Json : {}; } catch { parsed = {}; }
  return { status: response.status, body: parsed, text };
}
const reasonOf = (reply: Reply) => ((reply.body.error as Json | undefined)?.details as Json | undefined)?.reason;
function expectRefusal(reply: Reply, status: number, reason: string | undefined, label: string): void {
  assert.equal(reply.status, status, `${label}: ${reply.status} ${reply.text.slice(0, 300)}`);
  assert.equal(reasonOf(reply), reason, `${label}_REASON`);
}
async function setRisk(h: Harness, id: string, data: Json): Promise<void> {
  await h.withBackendFixture(async (backend) => (backend.documents(RISK_UID as never) as unknown as { update: (q: Json) => Promise<unknown> }).update({ documentId: id, data }));
}
function utcDate(offsetDays: number): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offsetDays)).toISOString().slice(0, 10);
}

/**
 * BX-11: the next review date worked out here, not by the production function: `months` calendar months after today,
 * clamped to the month's last day (12 for Low and Moderate, 6 for High, 3 for Critical; 17.1 D-58's appetite).
 */
function monthsAfterToday(months: number): string {
  const now = new Date();
  const target = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(now.getUTCDate(), last));
  return target.toISOString().slice(0, 10);
}

type Docs = { findOne: (q: Json) => Promise<Json | null>; findMany: (q: Json) => Promise<Json[]> };
const docs = (h: Harness, uid: string) => h.withBackendFixture(async (backend) => backend.documents(uid as never) as unknown as Docs);
const onRisk = (riskId: string) => ({ filters: { risk: { documentId: { $eq: riskId } } } });

async function storedRisk(h: Harness, id: string): Promise<Json> {
  const risk = await (await docs(h, RISK_UID)).findOne({ documentId: id });
  assert.ok(risk, "RISK_GONE");
  return risk;
}
async function reviewRows(h: Harness, riskId: string): Promise<Json[]> {
  return (await docs(h, HISTORY_UID)).findMany({ filters: { risk: { documentId: { $eq: riskId } }, kind: { $eq: "decision-reviewed" } }, sort: ["id:asc"] });
}
async function decisionRows(h: Harness, riskId: string): Promise<Json[]> {
  return (await docs(h, DECISION_UID)).findMany({ ...onRisk(riskId), sort: ["id:asc"] });
}
async function registerRow(h: Harness, assessmentId: string, riskId: string): Promise<Json> {
  const response = await h.request({ path: `/api/v1/risks?${new URLSearchParams({ assessment: assessmentId, pageSize: "50", sort: "riskNumber:asc" })}`, identity: h.identities.analyst });
  const text = await response.text();
  assert.equal(response.status, 200, `REGISTER ${text.slice(0, 300)}`);
  const row = ((JSON.parse(text) as Json).data as Json[]).find((entry) => entry.documentId === riskId);
  assert.ok(row, "REGISTER_ROW");
  return row;
}
async function ownerRead(h: Harness, identity: string, riskId: string): Promise<Reply> {
  const response = await h.request({ path: `/api/v1/my_risks/${riskId}`, identity });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) as Json : {}, text };
}

/** An exempted Critical risk (17.1 D-26): the Treat risk raised to Critical with an exception due in a day. */
async function exemptedCritical(h: Harness, f: ReleasedTrackedAssessment): Promise<string> {
  const due = utcDate(1);
  await setRisk(h, f.treatRiskId, { residualRating: "Critical", isExempted: true, exemptionReviewDate: `${due}T00:00:00.000Z`, decisionReviewDate: due });
  return due;
}

let counter = 0;
function fixture(h: Harness): Promise<ReleasedTrackedAssessment> {
  counter += 1;
  return seedReleasedTrackedAssessment(h, { label: `review ${counter}` });
}

test("the risk owner confirms a due acceptance and the review moves by the appetite's interval; not confirming records not-confirmed (D-17)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const due = utcDate(2);
  await setRisk(h, f.acceptRiskId, { decisionReviewDate: due });
  expectRefusal(await send(h, h.identities.analyst, f.acceptRiskId, { outcome: "confirmed", rationale: "Still within appetite.", base: { reviewDate: due } }), 403, "DECISION_NOT_PERMITTED", "BOB");
  expectRefusal(await send(h, h.identities.owner, f.acceptRiskId, { outcome: "confirmed", rationale: "Still within appetite.", base: { reviewDate: due } }), 403, "DECISION_NOT_PERMITTED", "JANE");
  expectRefusal(await send(h, h.identities.otherRequestor, f.acceptRiskId, { outcome: "confirmed", rationale: "x", base: { reviewDate: due } }), 404, undefined, "MAYA");
  expectRefusal(await send(h, h.identities.riskOwner, f.acceptRiskId, { outcome: "confirmed", rationale: "Stale", base: { reviewDate: utcDate(30) } }), 409, "TREATMENT_CHANGED", "STALE");
  const confirmed = await send(h, h.identities.riskOwner, f.acceptRiskId, { outcome: "confirmed", rationale: "Still within appetite.", base: { reviewDate: due } });
  assert.equal(confirmed.status, 200, `CONFIRM: ${confirmed.text.slice(0, 400)}`);
  const review = (confirmed.body.data as Json).decisionReview as Json;
  assert.equal(review.outcome, "confirmed", "OUTCOME");
  assert.equal(review.date, monthsAfterToday(12), "NEXT_DATE");
  const g = await fixture(h);
  await setRisk(h, g.acceptRiskId, { decisionReviewDate: utcDate(0) });
  const notConfirmed = await send(h, h.identities.riskOwner, g.acceptRiskId, { outcome: "not-confirmed", rationale: "The shared account is still in use.", base: { reviewDate: utcDate(0) } });
  assert.equal(notConfirmed.status, 200, `NOT_CONFIRM: ${notConfirmed.text.slice(0, 400)}`);
  assert.equal(((notConfirmed.body.data as Json).decisionReview as Json).state, "not-confirmed", "NOT_CONFIRMED_STATE");
});

test("a review not yet open is 409 REVIEW_NOT_DUE, a Treat risk 409 REVIEW_NOT_APPLICABLE and a closed risk 409 RISK_CLOSED (D-17)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const later = utcDate(200);
  await setRisk(h, f.acceptRiskId, { decisionReviewDate: later });
  expectRefusal(await send(h, h.identities.riskOwner, f.acceptRiskId, { outcome: "confirmed", rationale: "Early", base: { reviewDate: later } }), 409, "REVIEW_NOT_DUE", "NOT_DUE");
  // The High Treat risk's reviewer would be its executive approver, who finds no acceptance to review.
  expectRefusal(await send(h, h.identities.executiveApprover, f.treatRiskId, { outcome: "confirmed", rationale: "Treat", base: { reviewDate: null } }), 409, "REVIEW_NOT_APPLICABLE", "TREAT");
  await setRisk(h, f.acceptRiskId, { closureDate: utcDate(0), closureReason: "Closed" });
  expectRefusal(await send(h, h.identities.riskOwner, f.acceptRiskId, { outcome: "confirmed", rationale: "Closed", base: { reviewDate: later } }), 409, "RISK_CLOSED", "CLOSED");
});

test("WT-01: the owner read serves review-decision to the acceptance's reviewer once the review is open, and to nobody else (D-17; X-62)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  await setRisk(h, f.acceptRiskId, { decisionReviewDate: utcDate(2) });
  const reviewer = await ownerRead(h, h.identities.riskOwner, f.acceptRiskId);
  assert.equal(reviewer.status, 200, reviewer.text.slice(0, 300));
  assert.ok(((reviewer.body.data as Json).allowedActs as string[]).includes("review-decision"), `REVIEWER_ACTS ${JSON.stringify((reviewer.body.data as Json).allowedActs)}`);
  const treat = await ownerRead(h, h.identities.owner, f.treatRiskId);
  assert.equal(((treat.body.data as Json).allowedActs as string[]).includes("review-decision"), false, "JANE_REVIEWS_A_TREATMENT");
  await setRisk(h, f.acceptRiskId, { decisionReviewDate: utcDate(200) });
  const early = await ownerRead(h, h.identities.riskOwner, f.acceptRiskId);
  assert.equal(((early.body.data as Json).allowedActs as string[]).includes("review-decision"), false, "REVIEW_OFFERED_BEFORE_IT_OPENS");
});

test("the executive approver renews an exempted Critical risk's exception: both dates move, one decision-reviewed row with the rationale, the decision rows untouched (D-17, D-19; RISK-04)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const due = await exemptedCritical(h, f);
  const decisionsBefore = await decisionRows(h, f.treatRiskId);
  assert.ok(decisionsBefore.length > 0, "DECISION_ROWS_SEEDED");
  expectRefusal(await send(h, h.identities.riskOwner, f.treatRiskId, { outcome: "confirmed", rationale: "Not mine", base: { reviewDate: due } }), 403, "DECISION_NOT_PERMITTED", "RISK_OWNER_OF_CRITICAL");
  const renewed = await send(h, h.identities.executiveApprover, f.treatRiskId, { outcome: "confirmed", rationale: "The compensating control still holds.", base: { reviewDate: due } });
  assert.equal(renewed.status, 200, `RENEW: ${renewed.text.slice(0, 400)}`);
  const next = monthsAfterToday(3);
  const risk = await storedRisk(h, f.treatRiskId);
  assert.equal(String(risk.decisionReviewDate).slice(0, 10), next, "DECISION_REVIEW_DATE_MOVED");
  assert.equal(new Date(String(risk.exemptionReviewDate)).toISOString(), `${next}T00:00:00.000Z`, "EXEMPTION_REVIEW_DATE_MOVED");
  assert.equal(risk.decisionReviewOutcome, "confirmed", "OUTCOME");
  const rows = await reviewRows(h, f.treatRiskId);
  assert.equal(rows.length, 1, "ONE_DECISION_REVIEWED_ROW");
  assert.equal(rows[0].reason, "The compensating control still holds.", "ROW_RATIONALE");
  assert.equal(rows[0].sourceKind, "post-release", "ROW_SOURCE");
  const fields = ((rows[0].changes as Json).fields as Json[]);
  assert.deepEqual(fields.find((field) => field.field === "decisionReviewDate"), { field: "decisionReviewDate", from: due, to: next }, "ROW_DATES");
  assert.equal((rows[0].changes as Json).actorPart, "executive-approver", "ROW_PART");
  assert.deepEqual(await decisionRows(h, f.treatRiskId), decisionsBefore, "DECISION_ROWS_TOUCHED");
});

test("WR-02: an exception's renewal records its exemption review date's move on the decision-reviewed row, so the history reads Exception renewed (D-17, D-19)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const due = await exemptedCritical(h, f);
  const renewed = await send(h, h.identities.executiveApprover, f.treatRiskId, { outcome: "confirmed", rationale: "Still needed.", base: { reviewDate: due } });
  assert.equal(renewed.status, 200, `RENEW: ${renewed.text.slice(0, 400)}`);
  const [row] = await reviewRows(h, f.treatRiskId);
  const fields = ((row.changes as Json).fields as Json[]);
  assert.deepEqual(fields.find((field) => field.field === "exemptionReviewDate"), { field: "exemptionReviewDate", from: `${due}T00:00:00.000Z`, to: `${monthsAfterToday(3)}T00:00:00.000Z` }, `ROW_EXEMPTION ${JSON.stringify(fields)}`);
  const served = await h.request({ path: `/api/v1/my_risks/${f.treatRiskId}/history`, identity: h.identities.executiveApprover });
  const page = JSON.parse(await served.text()) as Json;
  const event = (page.data as Json[]).find((entry) => entry.kind === "decision-reviewed") as Json;
  assert.ok(((event.changes as Json).fields as Json[]).some((field) => field.field === "exemptionReviewDate"), "SERVED_ROW_EXEMPTION");
  // An acceptance's confirmation records no exemption date.
  const g = await fixture(h);
  await setRisk(h, g.acceptRiskId, { decisionReviewDate: utcDate(0) });
  assert.equal((await send(h, h.identities.riskOwner, g.acceptRiskId, { outcome: "confirmed", rationale: "Within appetite.", base: { reviewDate: utcDate(0) } })).status, 200, "CONFIRM_ACCEPTANCE");
  const [acceptance] = await reviewRows(h, g.acceptRiskId);
  assert.equal(((acceptance.changes as Json).fields as Json[]).some((field) => field.field === "exemptionReviewDate"), false, "ACCEPTANCE_ROW_EXEMPTION");
});

test("not confirming an acceptance ends the accepted marker in the register, and the risk's people's history reads the row (D-17; Phase 11 D-41)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  await setRisk(h, f.acceptRiskId, { decisionReviewDate: utcDate(0) });
  assert.equal((await registerRow(h, f.assessmentId, f.acceptRiskId)).accepted, true, "ACCEPTED_BEFORE");
  const decisionsBefore = await decisionRows(h, f.acceptRiskId);
  const refused = await send(h, h.identities.riskOwner, f.acceptRiskId, { outcome: "not-confirmed", rationale: "The shared account is still in use.", base: { reviewDate: utcDate(0) } });
  assert.equal(refused.status, 200, `NOT_CONFIRM: ${refused.text.slice(0, 400)}`);
  assert.equal((await registerRow(h, f.assessmentId, f.acceptRiskId)).accepted, false, "STILL_ACCEPTED");
  const [row] = await reviewRows(h, f.acceptRiskId);
  assert.equal(row.reason, "The shared account is still in use.", "ROW_REASON");
  assert.deepEqual(((row.changes as Json).fields as Json[]).find((field) => field.field === "decisionReviewOutcome"), { field: "decisionReviewOutcome", from: null, to: "not-confirmed" }, "ROW_OUTCOME");
  assert.deepEqual(await decisionRows(h, f.acceptRiskId), decisionsBefore, "DECISION_ROWS_TOUCHED");
});

/*
 * BX-02 (D-17, D-19; G-11): the reviewer of an acceptance follows its current rating through the route, a missing
 * reviewer is REVIEW_AUTHORITY_MISSING to the risk's people, and a risk not yet released is RISK_NOT_RELEASED. Every
 * refusal leaves the risk and its rows as they were.
 */
async function reviewState(h: Harness, riskId: string): Promise<unknown> {
  return { risk: await storedRisk(h, riskId), rows: await reviewRows(h, riskId), decisions: await decisionRows(h, riskId) };
}

test("BX-02: a High acceptance is reviewed by its executive approver alone, refused to the risk owner, and with an inactive approver is 409 REVIEW_AUTHORITY_MISSING (D-17)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const due = utcDate(2);
  await setRisk(h, f.acceptRiskId, { residualRating: "High", executiveApprover: h.users.inactiveAnalyst, decisionReviewDate: due });
  const body = { outcome: "confirmed", rationale: "Still within the approved exception.", base: { reviewDate: due } };
  const inactive = await reviewState(h, f.acceptRiskId);
  expectRefusal(await send(h, h.identities.riskOwner, f.acceptRiskId, body), 409, "REVIEW_AUTHORITY_MISSING", "INACTIVE_APPROVER");
  assert.deepEqual(await reviewState(h, f.acceptRiskId), inactive, "INACTIVE_APPROVER_REFUSAL_WROTE");
  await setRisk(h, f.acceptRiskId, { executiveApprover: null });
  const none = await reviewState(h, f.acceptRiskId);
  expectRefusal(await send(h, h.identities.riskOwner, f.acceptRiskId, body), 409, "REVIEW_AUTHORITY_MISSING", "NO_APPROVER");
  assert.deepEqual(await reviewState(h, f.acceptRiskId), none, "NO_APPROVER_REFUSAL_WROTE");
  await setRisk(h, f.acceptRiskId, { executiveApprover: h.users.executiveApprover });
  const ready = await reviewState(h, f.acceptRiskId);
  expectRefusal(await send(h, h.identities.riskOwner, f.acceptRiskId, body), 403, "DECISION_NOT_PERMITTED", "RISK_OWNER_OF_HIGH");
  assert.deepEqual(await reviewState(h, f.acceptRiskId), ready, "RISK_OWNER_REFUSAL_WROTE");
  const confirmed = await send(h, h.identities.executiveApprover, f.acceptRiskId, body);
  assert.equal(confirmed.status, 200, `APPROVER_CONFIRMS: ${confirmed.text.slice(0, 400)}`);
  assert.equal(((confirmed.body.data as Json).decisionReview as Json).date, monthsAfterToday(6), "HIGH_NEXT_DATE");
  const rows = await reviewRows(h, f.acceptRiskId);
  assert.equal(rows.length, 1, "ONE_REVIEW_ROW");
  assert.equal(rows[0].reason, "Still within the approved exception.", "REVIEW_ROW_RATIONALE");
});

test("BX-02: a decision review on a risk not yet released is 409 RISK_NOT_RELEASED to its reviewer (D-17; 17.1 D-23)", async () => {
  const h = await harnessPromise;
  const request = await h.createFixtureDocument("api::csrm-assessment-request.csrm-assessment-request", { requestNumber: "REQ-DR-DRAFT-1", title: "Unreleased", requestStatus: "under-review", requestor: h.users.owner, assignedAnalyst: h.users.analyst });
  const assessment = await h.createFixtureDocument("api::csrm-assessment.csrm-assessment", { assessmentNumber: "ASM-2026-DRDRAFT1", assessmentStatus: "in-review", assessmentRequest: request, sharedWithParticipantsAt: new Date().toISOString(), sharedWithParticipantsBy: h.users.analyst });
  const due = utcDate(2);
  const riskId = await h.createRiskRegisterFixture(assessment, { riskNumber: "RSK-DR-DRAFT-1", riskStatement: "Unreleased", treatmentAction: "Accept", residualRating: "Moderate", riskOwner: h.users.riskOwner, decisionReviewDate: due });
  const before = await reviewState(h, riskId);
  expectRefusal(await send(h, h.identities.riskOwner, riskId, { outcome: "confirmed", rationale: "Too early.", base: { reviewDate: due } }), 409, "RISK_NOT_RELEASED", "UNRELEASED");
  assert.deepEqual(await reviewState(h, riskId), before, "UNRELEASED_REFUSAL_WROTE");
});
