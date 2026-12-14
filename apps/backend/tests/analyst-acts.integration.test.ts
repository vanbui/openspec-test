import assert from "node:assert/strict";
import path from "node:path";
import test, { after } from "node:test";

import { seedReleasedTrackedAssessment, startAuthorizationHttpHarness, type AuthorizationHttpHarness, type ReleasedTrackedAssessment } from "./helpers/strapi-http-harness";

/*
 * 20-08 (D-14 to D-16, D-19, D-21): the human Security Analyst's acts on a released risk: close and reopen, the residual
 * review and control delivery. Bob (the analyst) acts; Jane, the risk owner and Maya hold no analyst grant.
 */

type Json = Record<string, unknown>;
type Harness = AuthorizationHttpHarness;

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const RISK_UID = "api::csrm-risk.csrm-risk";
const HISTORY_UID = "api::csrm-risk-history-event.csrm-risk-history-event";

type Reply = { status: number; body: Json; text: string };

async function send(h: Harness, identity: string, method: string, pathname: string, body?: unknown): Promise<Reply> {
  const response = await h.request({ path: pathname, identity, init: { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) } });
  const text = await response.text();
  let parsed: Json = {};
  try { parsed = text ? JSON.parse(text) as Json : {}; } catch { parsed = {}; }
  return { status: response.status, body: parsed, text };
}

const reasonOf = (reply: Reply) => ((reply.body.error as Json | undefined)?.details as Json | undefined)?.reason;
const dataOf = (reply: Reply) => reply.body.data as Json;
function expectStatus(reply: Reply, status: number, label: string): void { assert.equal(reply.status, status, `${label}: ${reply.status} ${reply.text.slice(0, 400)}`); }
function expectRefusal(reply: Reply, status: number, reason: string | undefined, label: string): void {
  expectStatus(reply, status, label);
  assert.equal(reasonOf(reply), reason, `${label}_REASON ${reply.text.slice(0, 300)}`);
}

async function stored(h: Harness, uid: string, id: string): Promise<Json> {
  return h.withBackendFixture(async (backend) => (backend.documents(uid as never) as unknown as { findOne: (q: Json) => Promise<Json> }).findOne({ documentId: id }));
}
async function setRisk(h: Harness, id: string, data: Json): Promise<void> {
  await h.withBackendFixture(async (backend) => (backend.documents(RISK_UID as never) as unknown as { update: (q: Json) => Promise<unknown> }).update({ documentId: id, data }));
}
async function kinds(h: Harness, riskId: string): Promise<string[]> {
  const rows = await h.withBackendFixture(async (backend) => (backend.documents(HISTORY_UID as never) as unknown as { findMany: (q: Json) => Promise<Json[]> })
    .findMany({ filters: { risk: { documentId: { $eq: riskId } } }, sort: ["occurredAt:asc", "id:asc"] }));
  return rows.map((row) => String(row.kind));
}

function utcDate(offsetDays: number): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offsetDays)).toISOString().slice(0, 10);
}

let counter = 0;
function fixture(h: Harness, options: { treatmentOwner?: string } = {}): Promise<ReleasedTrackedAssessment> {
  counter += 1;
  return seedReleasedTrackedAssessment(h, { label: `analyst ${counter}`, ...options });
}

test("Bob closes a released risk with a reason and reopens it, and a reopened overdue treatment reads Overdue again (D-15)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const close = (identity: string) => send(h, identity, "POST", `/api/v1/risks/${f.treatRiskId}/close`, { reason: "The system is decommissioned.", base: { closureDate: null } });
  for (const [identity, label] of [[h.identities.owner, "JANE"], [h.identities.riskOwner, "RISK_OWNER"], [h.identities.otherRequestor, "MAYA"], [h.identities.serviceAnalystAgent, "SERVICE"]] as const) {
    expectStatus(await close(identity), 403, `${label}_CLOSES`);
  }
  const closed = await close(h.identities.analyst);
  expectStatus(closed, 200, "BOB_CLOSES");
  assert.deepEqual(((dataOf(closed).closure as Json).closedOn), utcDate(0), "CLOSED_ON");
  assert.equal(((dataOf(closed).closure as Json).closedBy as Json).documentId, h.users.analyst, "CLOSED_BY");
  expectRefusal(await close(h.identities.analyst), 409, "RISK_CLOSED", "CLOSE_AGAIN");
  await setRisk(h, f.treatRiskId, { treatmentResolveDate: utcDate(-5), treatmentProgress: "In Progress" });
  const reopened = await send(h, h.identities.analyst, "POST", `/api/v1/risks/${f.treatRiskId}/reopen`, { reason: "Not decommissioned after all.", base: { closureDate: utcDate(0) } });
  expectStatus(reopened, 200, "REOPEN");
  assert.equal(dataOf(reopened).closure, null, "REOPEN_CLEARS");
  assert.equal(((dataOf(reopened).tracking as Json).status), "Overdue", "REOPENED_OVERDUE");
  expectRefusal(await send(h, h.identities.analyst, "POST", `/api/v1/risks/${f.treatRiskId}/reopen`, { reason: "Again", base: { closureDate: utcDate(0) } }), 409, "RISK_NOT_CLOSED", "REOPEN_OPEN");
  const history = await kinds(h, f.treatRiskId);
  assert.ok(history.includes("risk-closed") && history.includes("risk-reopened") && history.includes("status-derived"), `ROWS ${history.join(",")}`);
  const bobOwns = await fixture(h, { treatmentOwner: h.users.analyst });
  expectRefusal(await send(h, h.identities.analyst, "POST", `/api/v1/risks/${bobOwns.treatRiskId}/close`, { reason: "Mine", base: { closureDate: null } }), 409, "ACTOR_IS_TREATMENT_OWNER", "BOB_HOLDS_A_PART");
});

test("Bob records a residual review through the one rating rule, and a rating below Critical ends the exception (D-14)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  await setRisk(h, f.treatRiskId, { isExempted: true, exemptionReviewDate: "2027-06-30T00:00:00.000Z" });
  const before = await stored(h, RISK_UID, f.treatRiskId);
  const base = { residualLikelihood: before.residualLikelihood ?? null, highestResidualConsequence: before.highestResidualConsequence ?? null, residualRating: before.residualRating ?? null };
  expectRefusal(await send(h, h.identities.analyst, "POST", `/api/v1/risks/${f.treatRiskId}/residual_reviews`, { residualLikelihood: "Sometimes", highestResidualConsequence: "Moderate", residualRatingRationale: "Bad scale", base }), 400, "SCALE_VALUE_INVALID", "BAD_SCALE");
  expectStatus(await send(h, h.identities.analyst, "POST", `/api/v1/risks/${f.treatRiskId}/residual_reviews`, { residualLikelihood: "Possible", highestResidualConsequence: "Moderate", base }), 400, "NO_RATIONALE");
  const reviewed = await send(h, h.identities.analyst, "POST", `/api/v1/risks/${f.treatRiskId}/residual_reviews`, { residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRatingRationale: "Restore tested quarterly.", controlEffectiveness: "Effective", base });
  expectStatus(reviewed, 200, "REVIEWED");
  const residual = dataOf(reviewed).residual as Json;
  assert.equal(residual.likelihood, "Possible", "LIKELIHOOD");
  assert.equal(residual.rating, "Moderate", "DERIVED_RATING");
  assert.equal(residual.rationale, "Restore tested quarterly.", "RATIONALE");
  assert.deepEqual(dataOf(reviewed).exception, { isExempted: false, exemptionReviewDate: null }, "EXCEPTION_ENDED");
  assert.ok((await kinds(h, f.treatRiskId)).includes("residual-reviewed"), "ROW");
  expectRefusal(await send(h, h.identities.analyst, "POST", `/api/v1/risks/${f.treatRiskId}/residual_reviews`, { residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRatingRationale: "Stale", base }), 409, "TREATMENT_CHANGED", "STALE");
});

/*
 * 22 verification gap 1 (P22-E3; D-14): the residual review ends a time-limited exception by the risk appetite in force,
 * never by a fixed rating. The Admin may give High the executive approver's exception (the authority only has to be
 * non-weakening), so a released High exception that a review keeps High stays an exception, and one the review takes to
 * a rating whose authority is not the exception ends.
 */
const SETTING_UID = "api::csrm-configuration-setting.csrm-configuration-setting";
const CHANGE_UID = "api::csrm-configuration-change.csrm-configuration-change";
const backendDir = path.resolve(__dirname, "..", "..", "..");

async function restoreConfiguration(h: Harness): Promise<void> {
  await h.withBackendFixture(async (backend) => {
    const rows = (uid: string) => (backend as unknown as { db: { query: (uid: string) => { deleteMany: (q: Json) => Promise<unknown> } } }).db.query(uid);
    await rows(CHANGE_UID).deleteMany({ where: {} });
    await rows(SETTING_UID).deleteMany({ where: {} });
  });
  (require(path.join(backendDir, "dist", "src", "csrm", "configuration", "configuration-store.js")) as { resetConfigurationStore: () => void }).resetConfigurationStore();
}

/** The Admin changes the risk appetite from its current read, with a reason. */
async function changeAppetite(h: Harness, change: (bands: Json) => void): Promise<void> {
  const settingPath = "/api/v1/configuration_settings/risk-appetite";
  const read = await send(h, h.identities.admin, "GET", settingPath);
  expectStatus(read, 200, "READ_APPETITE");
  const current = dataOf(read);
  const value = JSON.parse(JSON.stringify(current.value)) as Json;
  change(value.bands as Json);
  expectStatus(await send(h, h.identities.admin, "PUT", settingPath, { value, expectedVersion: current.version, reason: "Risk Committee 2026-12-13: High as an exception" }), 200, "CHANGE_APPETITE");
}

test("22 gap 1: under an appetite that gives High the executive approver's exception, a residual review that keeps High keeps the exception, and one to Moderate ends it (D-14; P22-E3)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const exemptUntil = "2027-06-30T00:00:00.000Z";
  await setRisk(h, f.treatRiskId, { isExempted: true, exemptionReviewDate: exemptUntil });
  const review = async (likelihood: string, consequence: string, rationale: string) => {
    const before = await stored(h, RISK_UID, f.treatRiskId);
    const base = { residualLikelihood: before.residualLikelihood ?? null, highestResidualConsequence: before.highestResidualConsequence ?? null, residualRating: before.residualRating ?? null };
    const reply = await send(h, h.identities.analyst, "POST", `/api/v1/risks/${f.treatRiskId}/residual_reviews`, { residualLikelihood: likelihood, highestResidualConsequence: consequence, residualRatingRationale: rationale, base });
    expectStatus(reply, 200, `REVIEW_${likelihood}_${consequence}`);
    return reply;
  };
  try {
    await changeAppetite(h, (bands) => { bands.High = { ...(bands.High as Json), authority: "executive-exception" }; });
    const kept = await review("Likely", "Major", "Restore still untested; the exception stands.");
    assert.equal((dataOf(kept).residual as Json).rating, "High", "STILL_HIGH");
    assert.deepEqual(dataOf(kept).exception, { isExempted: true, exemptionReviewDate: exemptUntil }, "THE_HIGH_EXCEPTION_ENDED");
    const storedKept = await stored(h, RISK_UID, f.treatRiskId);
    assert.equal(storedKept.isExempted, true, "THE_STORED_HIGH_EXCEPTION_ENDED");
    const lowered = await review("Possible", "Moderate", "Restore tested quarterly.");
    assert.equal((dataOf(lowered).residual as Json).rating, "Moderate", "NOW_MODERATE");
    assert.deepEqual(dataOf(lowered).exception, { isExempted: false, exemptionReviewDate: null }, "THE_MODERATE_REVIEW_KEPT_THE_EXCEPTION");
  } finally {
    await restoreConfiguration(h);
  }
});

test("Bob records a Planned control's delivery as Implemented; another move is 409 CONTROL_DELIVERY_NOT_ALLOWED (D-16)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const other = await fixture(h);
  const path = (risk: string, ci: string) => `/api/v1/risks/${risk}/control_implementations/${ci}/delivery`;
  const base = { controlStatus: "Planned", implementedDate: null, effectivenessRating: null, evidence: null, reviewDate: null };
  expectStatus(await send(h, h.identities.analyst, "PUT", path(f.treatRiskId, other.controlImplementationId), { controlStatus: "Implemented", base }), 404, "OTHER_RISKS_CONTROL");
  const delivered = await send(h, h.identities.analyst, "PUT", path(f.treatRiskId, f.controlImplementationId), { controlStatus: "Implemented", implementedDate: utcDate(-1), effectivenessRating: "Effective", evidence: "Restore test report", base });
  expectStatus(delivered, 200, "DELIVERED");
  const implementation = await stored(h, "api::csrm-control-implementation.csrm-control-implementation", f.controlImplementationId);
  assert.equal(implementation.controlStatus, "Implemented", "STORED_STATUS");
  assert.ok((await kinds(h, f.treatRiskId)).includes("control-implementation-updated"), "ROW");
  expectRefusal(await send(h, h.identities.analyst, "PUT", path(f.treatRiskId, f.controlImplementationId), { controlStatus: "Planned", base: { ...base, controlStatus: "Implemented", implementedDate: utcDate(-1), effectivenessRating: "Effective", evidence: "Restore test report" } }), 409, "CONTROL_DELIVERY_NOT_ALLOWED", "BACKWARDS");
});

test("BT-05: a risk withdrawn before its assessment's release takes no analyst act: 409 RISK_WITHDRAWN with nothing written, and the register detail offers none (D-05, D-15; Phase 16 D-13)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  await setRisk(h, f.treatRiskId, { withdrawnAt: "2026-09-01T09:00:00.000Z", withdrawalReason: "Recorded twice under another risk" });
  const before = { risk: await stored(h, RISK_UID, f.treatRiskId), rows: await kinds(h, f.treatRiskId) };
  expectRefusal(await send(h, h.identities.analyst, "POST", `/api/v1/risks/${f.treatRiskId}/close`, { reason: "Closing a withdrawn risk.", base: { closureDate: null } }), 409, "RISK_WITHDRAWN", "CLOSE_WITHDRAWN");
  const base = { residualLikelihood: before.risk.residualLikelihood ?? null, highestResidualConsequence: before.risk.highestResidualConsequence ?? null, residualRating: before.risk.residualRating ?? null };
  expectRefusal(await send(h, h.identities.analyst, "POST", `/api/v1/risks/${f.treatRiskId}/residual_reviews`, { residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRatingRationale: "Re-rating a withdrawn risk.", base }), 409, "RISK_WITHDRAWN", "REVIEW_WITHDRAWN");
  assert.deepEqual({ risk: await stored(h, RISK_UID, f.treatRiskId), rows: await kinds(h, f.treatRiskId) }, before, "WITHDRAWN_RISK_WRITTEN");
  const detail = await send(h, h.identities.analyst, "GET", `/api/v1/risks/${f.treatRiskId}`);
  expectStatus(detail, 200, "REGISTER_DETAIL");
  const acts = (dataOf(detail).allowedActs as string[] | undefined) ?? [];
  assert.deepEqual(acts.filter((act) => ["close-risk", "record-residual-review", "record-control-delivery"].includes(act)), [], `ANALYST_ACTS ${acts.join(",")}`);
});

/*
 * BX-02 (D-13, D-30; G-1, G-11): separation of duties and the state refusals of the four analyst acts, through the
 * mounted routes the controller builds its facts for, each leaving the risk, its control and its history as they were.
 */
type AnalystCall = [label: string, method: string, path: (f: ReleasedTrackedAssessment) => string, body: (f: ReleasedTrackedAssessment, risk: Json) => Json];
const ANALYST_ACTS: AnalystCall[] = [
  ["CLOSE", "POST", (f) => `/api/v1/risks/${f.treatRiskId}/close`, () => ({ reason: "Closing to check the refusal.", base: { closureDate: null } })],
  ["RESIDUAL_REVIEW", "POST", (f) => `/api/v1/risks/${f.treatRiskId}/residual_reviews`, (_f, risk) => ({
    residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRatingRationale: "Re-rated to check the refusal.",
    base: { residualLikelihood: risk.residualLikelihood ?? null, highestResidualConsequence: risk.highestResidualConsequence ?? null, residualRating: risk.residualRating ?? null },
  })],
  ["DELIVERY", "PUT", (f) => `/api/v1/risks/${f.treatRiskId}/control_implementations/${f.controlImplementationId}/delivery`, () => ({
    controlStatus: "Implemented", implementedDate: utcDate(-1), effectivenessRating: "Effective", evidence: "Restore test report",
    base: { controlStatus: "Planned", implementedDate: null, effectivenessRating: null, evidence: null, reviewDate: null },
  })],
];

async function persisted(h: Harness, f: ReleasedTrackedAssessment): Promise<unknown> {
  return {
    risk: await stored(h, RISK_UID, f.treatRiskId),
    control: await stored(h, "api::csrm-control-implementation.csrm-control-implementation", f.controlImplementationId),
    rows: await kinds(h, f.treatRiskId),
  };
}

async function expectEveryAnalystActRefused(h: Harness, f: ReleasedTrackedAssessment, status: number, reason: string, label: string): Promise<void> {
  const before = await persisted(h, f);
  const risk = await stored(h, RISK_UID, f.treatRiskId);
  for (const [act, method, path, body] of ANALYST_ACTS) {
    expectRefusal(await send(h, h.identities.analyst, method, path(f), body(f, risk)), status, reason, `${label}_${act}`);
  }
  if (risk.closureDate) {
    expectRefusal(await send(h, h.identities.analyst, "POST", `/api/v1/risks/${f.treatRiskId}/reopen`, { reason: "Reopening to check the refusal.", base: { closureDate: risk.closureDate } }), status, reason, `${label}_REOPEN`);
  }
  assert.deepEqual(await persisted(h, f), before, `${label}_REFUSAL_WROTE`);
}

test("BX-02: Bob who raised the request is 403 OWN_REQUEST on every analyst act, open or closed (G-1)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  await h.updateFixtureDocument("api::csrm-assessment-request.csrm-assessment-request", f.requestId, { requestor: h.users.analyst });
  await expectEveryAnalystActRefused(h, f, 403, "OWN_REQUEST", "OWN_REQUEST_OPEN");
  await setRisk(h, f.treatRiskId, { closureDate: utcDate(0), closureReason: "Closed for the test" });
  await expectEveryAnalystActRefused(h, f, 403, "OWN_REQUEST", "OWN_REQUEST_CLOSED");
});

test("BX-02: Bob as the risk owner, then as the executive approver, is 409 ACTOR_IS_RISK_OWNER and ACTOR_IS_EXECUTIVE_APPROVER on every analyst act (G-11)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  await setRisk(h, f.treatRiskId, { riskOwner: h.users.analyst });
  await expectEveryAnalystActRefused(h, f, 409, "ACTOR_IS_RISK_OWNER", "RISK_OWNER");
  await setRisk(h, f.treatRiskId, { riskOwner: h.users.riskOwner, executiveApprover: h.users.analyst });
  await expectEveryAnalystActRefused(h, f, 409, "ACTOR_IS_EXECUTIVE_APPROVER", "EXECUTIVE_APPROVER");
  await setRisk(h, f.treatRiskId, { executiveApprover: h.users.executiveApprover, closureDate: utcDate(0), closureReason: "Closed for the test", riskOwner: h.users.analyst });
  await expectEveryAnalystActRefused(h, f, 409, "ACTOR_IS_RISK_OWNER", "RISK_OWNER_CLOSED");
});

test("BX-02: a closed risk's residual review and control delivery are 409 RISK_CLOSED (D-14, D-16)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  expectStatus(await send(h, h.identities.analyst, "POST", `/api/v1/risks/${f.treatRiskId}/close`, { reason: "The system is decommissioned.", base: { closureDate: null } }), 200, "CLOSE");
  const before = await persisted(h, f);
  const risk = await stored(h, RISK_UID, f.treatRiskId);
  for (const [act, method, path, body] of ANALYST_ACTS.filter(([act]) => act !== "CLOSE")) {
    expectRefusal(await send(h, h.identities.analyst, method, path(f), body(f, risk)), 409, "RISK_CLOSED", `CLOSED_${act}`);
  }
  assert.deepEqual(await persisted(h, f), before, "CLOSED_REFUSAL_WROTE");
});

test("BX-02: on a risk not yet released every analyst act is 409 RISK_NOT_RELEASED, the ground the round lock's exemption stands on (D-15; 17.1 D-23)", async () => {
  const h = await harnessPromise;
  const request = await h.createFixtureDocument("api::csrm-assessment-request.csrm-assessment-request", { requestNumber: "REQ-AA-DRAFT-1", title: "Unreleased", requestStatus: "under-review", requestor: h.users.owner, assignedAnalyst: h.users.analyst });
  const assessmentId = await h.createFixtureDocument("api::csrm-assessment.csrm-assessment", { assessmentNumber: "ASM-2026-AADRAFT1", assessmentStatus: "in-review", assessmentRequest: request });
  const library = await h.seedUatALikeFixture();
  const treatRiskId = await h.createRiskRegisterFixture(assessmentId, {
    riskNumber: "RSK-AA-DRAFT-1", riskStatement: "Unreleased", treatmentAction: "Treat", riskOwner: h.users.riskOwner,
    residualLikelihood: "Likely", highestResidualConsequence: "Major", residualRating: "High",
  });
  const controlImplementationId = await h.createRiskRegisterMitigationFixture(treatRiskId, library.controlIds[0], "Planned");
  const f = { requestId: request, assessmentId, treatRiskId, controlImplementationId } as unknown as ReleasedTrackedAssessment;
  await expectEveryAnalystActRefused(h, f, 409, "RISK_NOT_RELEASED", "UNRELEASED");
  await setRisk(h, treatRiskId, { closureDate: utcDate(0), closureReason: "Closed for the test" });
  await expectEveryAnalystActRefused(h, f, 409, "RISK_NOT_RELEASED", "UNRELEASED_CLOSED");
});

/*
 * Phase 20 security audit (T-20-49, residual R-5): a close names its reason. A body without one, or with an empty or
 * blank one, is the body's 400, and nothing is written: the risk stays open and no history row is added.
 */
test("Bob's close without a reason, or with an empty or blank one, is 400 and writes nothing (D-15; T-20-49)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const before = await stored(h, RISK_UID, f.treatRiskId);
  const rowsBefore = await kinds(h, f.treatRiskId);
  const base = { closureDate: null };
  for (const [label, body] of [
    ["NO_REASON", { base }],
    ["NULL_REASON", { reason: null, base }],
    ["EMPTY_REASON", { reason: "", base }],
    ["BLANK_REASON", { reason: "   \n\t ", base }],
    ["NUMBER_REASON", { reason: 42, base }],
  ] as const) {
    expectStatus(await send(h, h.identities.analyst, "POST", `/api/v1/risks/${f.treatRiskId}/close`, body), 400, `CLOSE_${label}`);
  }
  const after = await stored(h, RISK_UID, f.treatRiskId);
  assert.equal(after.closureDate ?? null, null, "CLOSED_WITHOUT_A_REASON");
  assert.equal(after.closedBy ?? null, before.closedBy ?? null, "CLOSER_WRITTEN");
  assert.deepEqual(await kinds(h, f.treatRiskId), rowsBefore, "HISTORY_WRITTEN");
  // The same risk closes once a reason is given, so the refusals above were the reason's.
  expectStatus(await send(h, h.identities.analyst, "POST", `/api/v1/risks/${f.treatRiskId}/close`, { reason: "Decommissioned.", base }), 200, "CLOSE_WITH_A_REASON");
});
