import assert from "node:assert/strict";
import test, { after } from "node:test";

import { reviewFingerprints } from "../src/csrm/decision-fingerprint";
import { withAssessmentMovedUnderTheLock } from "./helpers/assessment-move";
import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 17.1 (D-05, D-08, D-09, D-56, D-57; SC1, SC2; docs/contract-gaps/phase-17.1-review-and-peer-approval.md
 * "Explicit Review", "Write Discipline" and "Bounds"): "Mark reviewed" is the request's assigned human Security
 * Analyst's act alone. It waits for every submission requirement but the review and the peer approval, records who
 * reviewed what and when in one transaction, changes no status, and is undone only with the reviewedAt it offered.
 * Every refusal leaves persistence deep-equal.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const FINGERPRINT = /^sha256:[0-9a-f]{64}$/;

type Json = Record<string, unknown>;
type Documents = { findOne: (input: Json) => Promise<Json | null>; update: (input: { documentId: string; data: Json }) => Promise<Json> };

function json(method: string, body: unknown): RequestInit {
  return { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}

function iso(value: unknown): string | null {
  return value === null || value === undefined ? null : new Date(value as string).toISOString();
}

function relationId(value: unknown): string | null {
  return value && typeof value === "object" && typeof (value as Json).documentId === "string" ? (value as Json).documentId as string : null;
}

function documents(backend: unknown, uid: string): Documents {
  return (backend as { documents: (uid: string) => Documents }).documents(uid);
}

type Reply = { status: number; data: Json | null; reason: string | null; details: Json | null; text: string };

async function send(harness: AuthorizationHttpHarness, identity: string, method: string, requestPath: string, body?: unknown): Promise<Reply> {
  const response = await harness.request({ path: requestPath, identity, init: body === undefined ? { method } : json(method, body) });
  const text = await response.text();
  const parsed = (text ? JSON.parse(text) : null) as { data?: Json | null; error?: { details?: Json } } | null;
  const details = parsed?.error?.details ?? null;
  return { status: response.status, data: parsed?.data ?? null, reason: typeof details?.reason === "string" ? details.reason : null, details, text };
}

function succeeded(reply: Reply, label: string): Json {
  assert.equal(reply.status, 200, `${label}: ${reply.status} ${reply.text}`);
  assert.ok(reply.data, `${label}: no data`);
  return reply.data;
}

function refused(reply: Reply, status: number, reason: string | null, label: string): void {
  assert.equal(reply.status, status, `${label}: ${reply.status} ${reply.text}`);
  if (reason !== null) assert.equal(reply.reason, reason, `${label}: ${reply.text}`);
}

const reviewPath = (assessmentId: string) => `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/review`;
const undoPath = (assessmentId: string) => `${reviewPath(assessmentId)}/undo`;

let sequence = 0;
/*
 * An assessment of its own, ready to be marked reviewed: in review on Jane's request, under review and assigned to the
 * harness analyst, with its summary, overall rating and rationale, and one active Moderate Risk owned by the risk owner
 * with a recommended treatment (no executive approver needed, no peer approval needed). `request`, `assessment` and
 * `risk` add or override fields; `risk: null` adds no Risk.
 */
async function readyFixture(
  harness: AuthorizationHttpHarness,
  options: { request?: Json; assessment?: Json; risk?: Json | null } = {},
): Promise<{ requestId: string; assessmentId: string; riskId: string | null; riskNumber: string | null }> {
  sequence += 1;
  const number = String(sequence).padStart(3, "0");
  const requestId = await harness.createFixtureDocument(REQUEST_UID, {
    requestNumber: `REQ-REVIEW-${number}`, title: `Review request ${number}`, requestStatus: "under-review",
    requestor: harness.users.owner, assignedAnalyst: harness.users.analyst, ...options.request,
  });
  const assessmentId = await harness.createFixtureDocument(ASSESSMENT_UID, {
    assessmentNumber: `ASM-2026-REV${number}`, assessmentStatus: "in-review", assessmentRequest: requestId,
    summary: "The review fixture's summary", overallRating: "Moderate", overallRiskRationale: "One moderate risk, within appetite",
    ...options.assessment,
  });
  if (options.risk === null) return { requestId, assessmentId, riskId: null, riskNumber: null };
  const riskNumber = `RSK-REVIEW-${number}`;
  const riskId = await harness.createRiskRegisterFixture(assessmentId, {
    riskNumber, riskStatement: `Review fixture risk ${number}`,
    inherentLikelihood: "Likely", highestInherentConsequence: "Major", inherentRating: "High",
    residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRating: "Moderate",
    riskOwner: harness.users.riskOwner, treatmentAction: "Accept", treatmentPlan: "Accept the residual risk within appetite.",
    ...options.risk,
  });
  return { requestId, assessmentId, riskId, riskNumber };
}

/* Every review and peer fact as stored, with the request's status and assignee: what a refusal must leave equal. */
async function stored(harness: AuthorizationHttpHarness, assessmentId: string): Promise<Json> {
  return harness.withBackendFixture(async (backend) => {
    const assessment = await documents(backend, ASSESSMENT_UID).findOne({
      documentId: assessmentId,
      populate: {
        reviewedBy: { fields: ["documentId"] }, reviewWithdrawnBy: { fields: ["documentId"] }, peerApprover: { fields: ["documentId"] },
        peerApprovedBy: { fields: ["documentId"] }, assessmentRequest: { fields: ["requestStatus"], populate: { assignedAnalyst: { fields: ["documentId"] } } },
      },
    });
    assert.ok(assessment, "REVIEW_FIXTURE_MISSING");
    const request = assessment.assessmentRequest as Json | null;
    return {
      assessmentStatus: assessment.assessmentStatus,
      requestStatus: request?.requestStatus,
      assignee: relationId(request?.assignedAnalyst),
      reviewedBy: relationId(assessment.reviewedBy),
      reviewedAt: iso(assessment.reviewedAt),
      reviewWithdrawnAt: iso(assessment.reviewWithdrawnAt),
      reviewWithdrawnBy: relationId(assessment.reviewWithdrawnBy),
      peerApprover: relationId(assessment.peerApprover),
      peerApprovalRequestedAt: iso(assessment.peerApprovalRequestedAt),
      peerApprovedBy: relationId(assessment.peerApprovedBy),
      peerApprovedAt: iso(assessment.peerApprovedAt),
      reviewLog: assessment.reviewLog ?? null,
      updatedAt: iso(assessment.updatedAt),
    };
  });
}

/* The review-scope fingerprints of the assessment now, read with every relation the scope names as a documentId. */
async function currentFingerprints(harness: AuthorizationHttpHarness, assessmentId: string): Promise<ReturnType<typeof reviewFingerprints>> {
  const id = { fields: ["documentId"] };
  return harness.withBackendFixture(async (backend) => {
    const assessment = await documents(backend, ASSESSMENT_UID).findOne({
      documentId: assessmentId,
      populate: {
        risks: {
          populate: {
            riskOwner: id, executiveApprover: id, treatmentOwner: id, riskType: id, informationSystemImpacted: id, informationAssetImpacted: id,
            controlImplementations: { populate: { control: id, controlOwner: id } },
          },
        },
      },
    });
    assert.ok(assessment, "REVIEW_FIXTURE_MISSING");
    return reviewFingerprints({ assessment, risks: Array.isArray(assessment.risks) ? assessment.risks as Json[] : [] });
  });
}

function byRiskId(left: { riskId: string }, right: { riskId: string }): number {
  return left.riskId < right.riskId ? -1 : left.riskId > right.riskId ? 1 : 0;
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Task 1: Mark reviewed and its Undo (D-05, D-08, D-09)
 * ------------------------------------------------------------------------------------------------------------------- */

test("the assigned analyst marks a ready assessment reviewed: the review facts and one reviewed entry with the review fingerprints, and no status changes (D-05, D-08)", async () => {
  const harness = await harnessPromise;
  const { assessmentId } = await readyFixture(harness);
  const before = await stored(harness, assessmentId);

  const review = succeeded(await send(harness, harness.identities.analyst, "POST", reviewPath(assessmentId), {}), "MARK_REVIEWED");
  assert.equal(review.state, "current", "THE_REVIEW_IS_NOT_CURRENT");
  assert.equal((review.reviewedBy as Json | null)?.documentId, harness.users.analyst, "THE_REVIEWER_IS_NOT_THE_ANALYST");
  assert.deepEqual(Object.keys(review.reviewedBy as Json).sort(), ["displayName", "documentId"], "THE_REVIEWER_IS_NOT_A_SUMMARY");
  assert.equal(review.withdrawal, null, "A_FRESH_REVIEW_IS_WITHDRAWN");
  assert.deepEqual(review.changed, { assessmentChanged: false, changedRiskNumbers: [], addedRiskNumbers: [], withdrawnRiskNumbers: [] }, "A_FRESH_REVIEW_SHOWS_CHANGES");
  assert.deepEqual((review.peerApproval as Json).state, "not-required", "A_MODERATE_ASSESSMENT_NEEDS_PEER_APPROVAL");
  assert.equal((review.peerApproval as Json).required, false);

  const after = await stored(harness, assessmentId);
  assert.equal(after.reviewedBy, harness.users.analyst, "THE_REVIEWER_WAS_NOT_STORED");
  assert.equal(after.reviewedAt, review.reviewedAt, "THE_REVIEW_TIME_WAS_NOT_STORED");
  assert.equal(after.reviewWithdrawnAt, null);
  assert.equal(after.reviewWithdrawnBy, null);
  assert.equal(after.assessmentStatus, before.assessmentStatus, "MARK_REVIEWED_MOVED_THE_ASSESSMENT");
  assert.equal(after.requestStatus, before.requestStatus, "MARK_REVIEWED_MOVED_THE_REQUEST");
  const log = after.reviewLog as { schemaVersion: number; entries: Array<Json> };
  assert.equal(log.schemaVersion, 1, "THE_LOG_IS_NOT_V1");
  assert.equal(log.entries.length, 1, "ONE_REVIEWED_ENTRY");
  const [entry] = log.entries;
  assert.deepEqual(Object.keys(entry).sort(), ["action", "at", "by", "sections"]);
  assert.equal(entry.action, "reviewed");
  assert.equal(entry.by, harness.users.analyst);
  assert.equal(iso(entry.at), review.reviewedAt, "THE_ENTRY_TIME_IS_NOT_THE_REVIEW_TIME");
  const sections = entry.sections as ReturnType<typeof reviewFingerprints>;
  assert.match(sections.assessment, FINGERPRINT);
  const current = await currentFingerprints(harness, assessmentId);
  assert.equal(sections.assessment, current.assessment, "THE_ASSESSMENT_FINGERPRINT_IS_NOT_THE_REVIEW_SCOPE");
  assert.deepEqual([...sections.risks].sort(byRiskId), [...current.risks].sort(byRiskId), "THE_RISK_FINGERPRINTS_ARE_NOT_THE_REVIEW_SCOPE");
  assert.equal(sections.risks.length, 1);
});

test("Mark reviewed waits for every submission requirement but the review and the peer approval: REVIEW_NOT_READY names a risk without an owner, and nothing is written (D-05)", async () => {
  const harness = await harnessPromise;
  const { assessmentId } = await readyFixture(harness);
  const unowned = await harness.createRiskRegisterFixture(assessmentId, {
    riskNumber: "RSK-REVIEW-UNOWNED", riskStatement: "A risk nobody owns yet",
    inherentLikelihood: "Likely", highestInherentConsequence: "Major", inherentRating: "High",
    residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRating: "Moderate",
    treatmentAction: "Accept", treatmentPlan: "Accept within appetite once owned.",
  });
  assert.ok(unowned);
  const before = await stored(harness, assessmentId);
  const reply = await send(harness, harness.identities.analyst, "POST", reviewPath(assessmentId), {});
  refused(reply, 409, "REVIEW_NOT_READY", "NOT_READY");
  assert.deepEqual(reply.details?.outstanding, [{ scope: "risk", key: "riskOwner", riskNumber: "RSK-REVIEW-UNOWNED" }], "THE_OUTSTANDING_ITEMS");
  assert.deepEqual(await stored(harness, assessmentId), before, "A_REFUSED_REVIEW_WROTE");

  // An assessment with no summary and no Risk names both, in the readiness order.
  const empty = await readyFixture(harness, { assessment: { summary: null }, risk: null });
  const bare = await send(harness, harness.identities.analyst, "POST", reviewPath(empty.assessmentId), {});
  refused(bare, 409, "REVIEW_NOT_READY", "EMPTY_NOT_READY");
  assert.deepEqual(bare.details?.outstanding, [{ scope: "assessment", key: "summary" }, { scope: "assessment", key: "risks" }], "THE_EMPTY_OUTSTANDING_ITEMS");
});

test("Mark reviewed and its Undo are refused, with nothing written, to another analyst, on an unassigned request, to the requesting analyst and to everyone without the grant (D-56, D-57; SC2)", async () => {
  const harness = await harnessPromise;
  const { assessmentId } = await readyFixture(harness);
  const before = await stored(harness, assessmentId);
  const token = { reviewedAt: "2026-11-07T09:00:00.000Z" };

  // Phase 13's assignee rule: someone else holds the request.
  refused(await send(harness, harness.identities.secondAnalyst, "POST", reviewPath(assessmentId), {}), 403, "NOT_ASSIGNED_ANALYST", "SECOND_ANALYST_MARKS");
  refused(await send(harness, harness.identities.secondAnalyst, "POST", undoPath(assessmentId), token), 403, "NOT_ASSIGNED_ANALYST", "SECOND_ANALYST_UNDOES");
  // By grant: the Requestor, the risk owner, the executive approver identity, Maya and the service identity.
  for (const [label, identity] of [
    ["OWNER", harness.identities.owner], ["RISK_OWNER", harness.identities.riskOwner], ["EXECUTIVE_APPROVER", harness.identities.executiveApprover],
    ["OTHER_REQUESTOR", harness.identities.otherRequestor], ["SERVICE_AGENT", harness.identities.serviceAnalystAgent],
  ] as const) {
    refused(await send(harness, identity, "POST", reviewPath(assessmentId), {}), 403, null, `${label}_MARKS`);
    refused(await send(harness, identity, "POST", undoPath(assessmentId), token), 403, null, `${label}_UNDOES`);
  }
  // A closed body: Mark reviewed takes none, the Undo exactly its reviewedAt.
  refused(await send(harness, harness.identities.analyst, "POST", reviewPath(assessmentId), { reviewedAt: token.reviewedAt }), 400, null, "MARK_WITH_A_BODY");
  refused(await send(harness, harness.identities.analyst, "POST", undoPath(assessmentId), {}), 400, null, "UNDO_WITHOUT_A_TOKEN");
  refused(await send(harness, harness.identities.analyst, "POST", undoPath(assessmentId), { ...token, extra: true }), 400, null, "UNDO_WITH_AN_UNKNOWN_KEY");
  refused(await send(harness, harness.identities.analyst, "POST", undoPath(assessmentId), { reviewedAt: "yesterday" }), 400, null, "UNDO_WITH_A_MALFORMED_TOKEN");
  assert.deepEqual(await stored(harness, assessmentId), before, "A_REFUSAL_WROTE");

  // Nobody holds the request.
  const unassigned = await readyFixture(harness, { request: { assignedAnalyst: null } });
  const unassignedBefore = await stored(harness, unassigned.assessmentId);
  refused(await send(harness, harness.identities.analyst, "POST", reviewPath(unassigned.assessmentId), {}), 409, "REQUEST_UNASSIGNED", "UNASSIGNED_MARKS");
  assert.deepEqual(await stored(harness, unassigned.assessmentId), unassignedBefore, "AN_UNASSIGNED_REFUSAL_WROTE");

  // G-1 (D-57): an analyst who raised the request is its Requestor, never its reviewer.
  const own = await readyFixture(harness, { request: { requestor: harness.users.secondAnalyst } });
  const ownBefore = await stored(harness, own.assessmentId);
  refused(await send(harness, harness.identities.secondAnalyst, "POST", reviewPath(own.assessmentId), {}), 403, "OWN_REQUEST", "REQUESTING_ANALYST_MARKS");
  refused(await send(harness, harness.identities.secondAnalyst, "POST", undoPath(own.assessmentId), token), 403, "OWN_REQUEST", "REQUESTING_ANALYST_UNDOES");
  assert.deepEqual(await stored(harness, own.assessmentId), ownBefore, "AN_OWN_REQUEST_REFUSAL_WROTE");

  // A released assessment takes no review.
  const released = await readyFixture(harness, {
    request: { requestStatus: "approved" },
    assessment: { assessmentStatus: "approved", approvedBy: harness.users.analyst, approvalDate: "2026-11-01T09:00:00.000Z" },
  });
  const releasedBefore = await stored(harness, released.assessmentId);
  refused(await send(harness, harness.identities.analyst, "POST", reviewPath(released.assessmentId), {}), 409, "ASSESSMENT_NOT_MUTABLE", "RELEASED_MARKS");
  assert.deepEqual(await stored(harness, released.assessmentId), releasedBefore, "A_RELEASED_REFUSAL_WROTE");
});

test("the reviewer's Undo with the stored reviewedAt withdraws the review and appends undone; an older or repeated Undo is REVIEW_NOT_CURRENT (D-05; G-4)", async () => {
  const harness = await harnessPromise;
  const { assessmentId } = await readyFixture(harness);
  const review = succeeded(await send(harness, harness.identities.analyst, "POST", reviewPath(assessmentId), {}), "MARK_REVIEWED");
  const reviewedAt = review.reviewedAt as string;

  // An Undo for an older review never withdraws this one.
  const older = new Date(new Date(reviewedAt).getTime() - 60_000).toISOString();
  const before = await stored(harness, assessmentId);
  refused(await send(harness, harness.identities.analyst, "POST", undoPath(assessmentId), { reviewedAt: older }), 409, "REVIEW_NOT_CURRENT", "OLDER_UNDO");
  assert.deepEqual(await stored(harness, assessmentId), before, "AN_OLDER_UNDO_WROTE");

  const undone = succeeded(await send(harness, harness.identities.analyst, "POST", undoPath(assessmentId), { reviewedAt }), "UNDO");
  assert.equal(undone.state, "withdrawn", "THE_UNDO_DID_NOT_WITHDRAW_THE_REVIEW");
  const withdrawal = undone.withdrawal as Json;
  assert.equal((withdrawal.by as Json).documentId, harness.users.analyst, "THE_WITHDRAWAL_DOES_NOT_NAME_THE_REVIEWER");
  assert.equal(withdrawal.edit, null, "AN_UNDO_NAMES_AN_EDIT");
  const after = await stored(harness, assessmentId);
  assert.equal(after.reviewedAt, reviewedAt, "THE_UNDO_MOVED_THE_REVIEW_TIME");
  assert.equal(after.reviewWithdrawnBy, harness.users.analyst);
  assert.equal(after.reviewWithdrawnAt, withdrawal.at);
  assert.equal(after.assessmentStatus, before.assessmentStatus, "THE_UNDO_MOVED_THE_ASSESSMENT");
  assert.equal(after.requestStatus, before.requestStatus, "THE_UNDO_MOVED_THE_REQUEST");
  const entries = (after.reviewLog as { entries: Json[] }).entries;
  assert.deepEqual(entries.map((entry) => entry.action), ["reviewed", "undone"], "THE_UNDONE_ENTRY");
  assert.equal(entries[1].by, harness.users.analyst);
  assert.deepEqual(Object.keys(entries[1]).sort(), ["action", "at", "by"]);

  // The review is already withdrawn: the same Undo again is stale.
  const settled = await stored(harness, assessmentId);
  refused(await send(harness, harness.identities.analyst, "POST", undoPath(assessmentId), { reviewedAt }), 409, "REVIEW_NOT_CURRENT", "REPEATED_UNDO");
  assert.deepEqual(await stored(harness, assessmentId), settled, "A_REPEATED_UNDO_WROTE");
});

test("an edit after Mark reviewed withdraws it, and marking again records a second reviewed entry (D-06, D-08)", async () => {
  const harness = await harnessPromise;
  const { assessmentId } = await readyFixture(harness);
  succeeded(await send(harness, harness.identities.analyst, "POST", reviewPath(assessmentId), {}), "FIRST_REVIEW");
  const edit = await harness.request({
    path: `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}`, identity: harness.identities.analyst,
    init: json("PATCH", { summary: "Edited after the review" }),
  });
  assert.equal(edit.status, 200, await edit.text());
  const withdrawn = await stored(harness, assessmentId);
  assert.equal(typeof withdrawn.reviewWithdrawnAt, "string", "THE_EDIT_DID_NOT_WITHDRAW_THE_REVIEW");

  const again = succeeded(await send(harness, harness.identities.analyst, "POST", reviewPath(assessmentId), {}), "SECOND_REVIEW");
  assert.equal(again.state, "current");
  const after = await stored(harness, assessmentId);
  assert.equal(after.reviewWithdrawnAt, null, "MARK_REVIEWED_DID_NOT_CLEAR_THE_WITHDRAWAL");
  assert.equal(after.reviewWithdrawnBy, null);
  const entries = (after.reviewLog as { entries: Json[] }).entries;
  assert.deepEqual(entries.map((entry) => entry.action), ["reviewed", "withdrawn", "reviewed"], "THE_SECOND_REVIEWED_ENTRY");
  assert.notEqual((entries[0].sections as Json).assessment, (entries[2].sections as Json).assessment, "THE_SECOND_REVIEW_FINGERPRINTS_THE_OLD_SUMMARY");
});

test("Mark reviewed at the review log's cap is refused with HISTORY_UNAVAILABLE and nothing written (record 1, Bounds; ruling 2)", async () => {
  const harness = await harnessPromise;
  const { assessmentId } = await readyFixture(harness);
  const at = "2026-11-07T09:00:00.000Z";
  const entries = Array.from({ length: 1000 }, () => ({ action: "undone", by: harness.users.analyst, at }));
  await harness.withBackendFixture(async (backend) => {
    await documents(backend, ASSESSMENT_UID).update({ documentId: assessmentId, data: { reviewLog: { schemaVersion: 1, entries } } });
  });
  const before = await stored(harness, assessmentId);
  refused(await send(harness, harness.identities.analyst, "POST", reviewPath(assessmentId), {}), 409, "HISTORY_UNAVAILABLE", "MARK_AT_THE_CAP");
  assert.deepEqual(await stored(harness, assessmentId), before, "A_REVIEW_AT_THE_CAP_WROTE");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Task 2: peer approval (D-11 to D-14, D-54, D-55, D-56)
 * ------------------------------------------------------------------------------------------------------------------- */

const NOTIFICATION_UID = "api::csrm-notification.csrm-notification";
const peerApproversPath = (assessmentId: string) => `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/peer_approvers`;
const peerApproverPath = (assessmentId: string) => `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/peer_approver`;
const peerApprovalPath = (assessmentId: string) => `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/peer_approval`;

/* A Critical residual risk, so the review policy's default (critical) needs a peer approval, with its executive approver. */
function criticalRisk(harness: AuthorizationHttpHarness, overrides: Json = {}): Json {
  return {
    // 18-06 (D-29): Almost certain × Major derives Critical on both stages, so the risk follows the scale.
    inherentLikelihood: "Almost certain", highestInherentConsequence: "Major", inherentRating: "Critical",
    residualLikelihood: "Almost certain", highestResidualConsequence: "Major", residualRating: "Critical",
    executiveApprover: harness.users.executiveApprover, ...overrides,
  };
}

let analystSequence = 0;
/* An active (or inactive) human Security Analyst of its own, callable through its own harness identity. */
async function analystUser(harness: AuthorizationHttpHarness, label: string, accountStatus: "active" | "inactive" = "active"): Promise<{ id: string; identity: string }> {
  analystSequence += 1;
  const number = String(analystSequence).padStart(3, "0");
  const id = await harness.createUserFixture({
    email: `peer.${label}.${number}@review.test`, username: `peer-${label}-${number}`, displayName: `Peer ${label} ${number}`, accountStatus, roles: ["Security Analyst"],
  });
  const identity = `peer-${label}-${number}`;
  harness.registerTestIdentity(identity, id);
  return { id, identity };
}

/* The kind's notifications of `recipient` about the assessment, as stored. */
async function notificationsOf(harness: AuthorizationHttpHarness, recipient: string, assessmentId: string, kind: string): Promise<Json[]> {
  return (await harness.getNotifications(recipient)).filter((row) => row.kind === kind && relationId(row.assessment) === assessmentId);
}

/* Every notification about the assessment: what a refused peer act must leave equal. */
async function assessmentNotifications(harness: AuthorizationHttpHarness, assessmentId: string): Promise<unknown> {
  return harness.withBackendFixture(async (backend) => (backend as unknown as { documents: (uid: string) => { findMany: (input: Json) => Promise<Json[]> } })
    .documents(NOTIFICATION_UID).findMany({
      filters: { assessment: { documentId: { $eq: assessmentId } } },
      fields: ["kind", "recipientPart", "readAt", "notifiedAt"],
      populate: { recipient: { fields: ["documentId"] } },
      sort: ["id:asc"],
    }));
}

async function frozen(harness: AuthorizationHttpHarness, assessmentId: string): Promise<unknown[]> {
  return [await stored(harness, assessmentId), await assessmentNotifications(harness, assessmentId)];
}

/* A reviewed Critical assessment: the fixture, marked reviewed by the assigned analyst; `options` as readyFixture's. */
async function reviewedCritical(harness: AuthorizationHttpHarness, options: { request?: Json; risk?: Json } = {}): Promise<{ assessmentId: string; riskId: string; riskNumber: string; review: Json }> {
  const fixture = await readyFixture(harness, { request: options.request, risk: criticalRisk(harness, options.risk) });
  const review = succeeded(await send(harness, harness.identities.analyst, "POST", reviewPath(fixture.assessmentId), {}), "MARK_CRITICAL_REVIEWED");
  return { assessmentId: fixture.assessmentId, riskId: fixture.riskId as string, riskNumber: fixture.riskNumber as string, review };
}

/* The review block as the server projects it now, read outside any act. */
async function projected(harness: AuthorizationHttpHarness, assessmentId: string): Promise<Json> {
  const { loadReviewState } = await import("../src/api/csrm-assessment/services/assessment-review");
  return harness.withBackendFixture(async (backend) => loadReviewState(backend as never, assessmentId) as unknown as Json);
}

test("the eligible-colleague read lists active human Security Analysts only, never the assignee, the reviewer, the requesting analyst, a named risk owner or executive approver of the assessment, an inactive user or the service identity, as documentId and displayName (D-13; SC2)", async () => {
  const harness = await harnessPromise;
  const requesting = await analystUser(harness, "requestor");
  const owning = await analystUser(harness, "owner");
  const approving = await analystUser(harness, "approver");
  const reviewer = await analystUser(harness, "reviewer");
  const { assessmentId } = await readyFixture(harness, {
    request: { requestor: requesting.id }, risk: criticalRisk(harness, { riskOwner: owning.id, executiveApprover: approving.id }),
  });
  await harness.setReviewFactsFixture(assessmentId, { reviewedByDocumentId: reviewer.id, reviewedAt: "2026-11-07T09:00:00.000Z" });

  const reply = await send(harness, harness.identities.analyst, "GET", peerApproversPath(assessmentId));
  assert.equal(reply.status, 200, reply.text);
  const people = reply.data as unknown as Json[];
  assert.ok(Array.isArray(people) && people.length <= 50, "THE_READ_IS_NOT_BOUNDED");
  for (const person of people) assert.deepEqual(Object.keys(person).sort(), ["displayName", "documentId"], "A_PERSON_CARRIES_MORE_THAN_A_SUMMARY");
  const ids = people.map((person) => person.documentId);
  assert.ok(ids.includes(harness.users.secondAnalyst), "THE_SECOND_ANALYST_IS_NOT_LISTED");
  for (const [label, id] of [
    ["ASSIGNEE", harness.users.analyst], ["REVIEWER", reviewer.id], ["REQUESTING_ANALYST", requesting.id], ["ANALYST_RISK_OWNER", owning.id],
    ["ANALYST_EXECUTIVE_APPROVER", approving.id], ["INACTIVE_ANALYST", harness.users.inactiveAnalyst], ["SERVICE_IDENTITY", harness.users.serviceAnalystAgent],
    ["JANE", harness.users.owner], ["EXECUTIVE_APPROVER", harness.users.executiveApprover], ["RISK_OWNER", harness.users.riskOwner],
  ] as const) {
    assert.equal(ids.includes(id), false, `THE_${label}_IS_LISTED`);
  }

  // `q` searches by name, 1 to 100 characters after trimming; any other query key is refused.
  const searched = await send(harness, harness.identities.analyst, "GET", `${peerApproversPath(assessmentId)}?q=${encodeURIComponent("  second ")}`);
  assert.equal(searched.status, 200, searched.text);
  const found = searched.data as unknown as Json[];
  assert.ok(found.some((person) => person.documentId === harness.users.secondAnalyst), "THE_SEARCH_MISSED_THE_SECOND_ANALYST");
  assert.ok(found.every((person) => String(person.displayName).toLowerCase().includes("second")), "THE_SEARCH_IS_NOT_BY_NAME");
  refused(await send(harness, harness.identities.analyst, "GET", `${peerApproversPath(assessmentId)}?q=${"x".repeat(101)}`), 400, null, "A_LONG_SEARCH");
  refused(await send(harness, harness.identities.analyst, "GET", `${peerApproversPath(assessmentId)}?q=${encodeURIComponent("   ")}`), 400, null, "A_BLANK_SEARCH");
  refused(await send(harness, harness.identities.analyst, "GET", `${peerApproversPath(assessmentId)}?page=2`), 400, null, "AN_UNKNOWN_QUERY_KEY");

  // Human Security Analysts only; the requesting analyst is refused by record.
  for (const [label, identity] of [
    ["OWNER", harness.identities.owner], ["RISK_OWNER", harness.identities.riskOwner], ["OTHER_REQUESTOR", harness.identities.otherRequestor],
    ["SERVICE_AGENT", harness.identities.serviceAnalystAgent],
  ] as const) {
    refused(await send(harness, identity, "GET", peerApproversPath(assessmentId)), 403, null, `${label}_READS`);
  }
  refused(await send(harness, requesting.identity, "GET", peerApproversPath(assessmentId)), 403, "OWN_REQUEST", "REQUESTING_ANALYST_READS");
});

test("the assigned analyst asks a named eligible colleague after a current review on a Critical assessment: the ask is stored and the colleague told once; a stale view, an ineligible colleague and an assessment needing no approval are refused with nothing written (D-11 to D-13, D-54)", async () => {
  const harness = await harnessPromise;
  const { assessmentId, riskNumber, review } = await reviewedCritical(harness);
  assert.deepEqual(review.peerApproval, {
    state: "not-asked", required: true, reason: { threshold: "critical", riskNumbers: [riskNumber] }, approver: null, requestedAt: null, approvedAt: null, approvedBy: null,
  }, "THE_CRITICAL_REVIEW_DOES_NOT_NEED_PEER_APPROVAL");

  const asked = succeeded(await send(harness, harness.identities.analyst, "PUT", peerApproverPath(assessmentId), { approverId: harness.users.secondAnalyst, expectedApproverId: null }), "ASK");
  const peer = asked.peerApproval as Json;
  assert.equal(peer.state, "asked", "THE_ASK_IS_NOT_STANDING");
  assert.equal((peer.approver as Json).documentId, harness.users.secondAnalyst);
  assert.equal(typeof peer.requestedAt, "string");
  const after = await stored(harness, assessmentId);
  assert.equal(after.peerApprover, harness.users.secondAnalyst, "THE_ASK_WAS_NOT_STORED");
  assert.equal(after.peerApprovalRequestedAt, peer.requestedAt);
  const entries = (after.reviewLog as { entries: Json[] }).entries;
  assert.deepEqual(entries.map((entry) => entry.action), ["reviewed", "peer-approval-requested"], "THE_ASK_ENTRY");
  assert.deepEqual({ ...entries[1], at: iso(entries[1].at) }, { action: "peer-approval-requested", by: harness.users.analyst, at: peer.requestedAt, approverId: harness.users.secondAnalyst });
  const told = await notificationsOf(harness, harness.users.secondAnalyst, assessmentId, "peer-approval-requested");
  assert.equal(told.length, 1, "THE_COLLEAGUE_WAS_NOT_TOLD_ONCE");
  assert.equal(told[0].readAt ?? null, null);
  assert.equal(told[0].recipientPart, "security-analyst");
  assert.deepEqual(await notificationsOf(harness, harness.users.analyst, assessmentId, "peer-approval-requested"), [], "THE_ACTOR_WAS_TOLD");

  // A stale view, an ineligible colleague, another analyst and a malformed body: refused, nothing written.
  const third = await analystUser(harness, "third");
  const before = await frozen(harness, assessmentId);
  refused(await send(harness, harness.identities.analyst, "PUT", peerApproverPath(assessmentId), { approverId: third.id, expectedApproverId: null }), 409, "REVIEW_NOT_CURRENT", "STALE_ASK");
  for (const [label, id] of [
    ["ASSIGNEE", harness.users.analyst], ["RISK_OWNER", harness.users.riskOwner], ["INACTIVE_ANALYST", harness.users.inactiveAnalyst],
    ["SERVICE_IDENTITY", harness.users.serviceAnalystAgent], ["JANE", harness.users.owner], ["UNKNOWN", "no-such-user"],
  ] as const) {
    refused(await send(harness, harness.identities.analyst, "PUT", peerApproverPath(assessmentId), { approverId: id, expectedApproverId: harness.users.secondAnalyst }), 409, "PEER_APPROVER_NOT_ELIGIBLE", `ASK_${label}`);
  }
  refused(await send(harness, harness.identities.secondAnalyst, "PUT", peerApproverPath(assessmentId), { approverId: third.id, expectedApproverId: harness.users.secondAnalyst }), 403, "NOT_ASSIGNED_ANALYST", "ANOTHER_ANALYST_ASKS");
  for (const [label, identity] of [["OWNER", harness.identities.owner], ["SERVICE_AGENT", harness.identities.serviceAnalystAgent]] as const) {
    refused(await send(harness, identity, "PUT", peerApproverPath(assessmentId), { approverId: third.id, expectedApproverId: harness.users.secondAnalyst }), 403, null, `${label}_ASKS`);
  }
  refused(await send(harness, harness.identities.analyst, "PUT", peerApproverPath(assessmentId), { approverId: third.id }), 400, null, "ASK_WITHOUT_ITS_TOKEN");
  refused(await send(harness, harness.identities.analyst, "PUT", peerApproverPath(assessmentId), { approverId: 7, expectedApproverId: null }), 400, null, "ASK_WITH_A_MALFORMED_ID");
  assert.deepEqual(await frozen(harness, assessmentId), before, "A_REFUSED_ASK_WROTE");

  // Asking another colleague replaces the ask: the first colleague's request is read, the second is told.
  const replaced = succeeded(await send(harness, harness.identities.analyst, "PUT", peerApproverPath(assessmentId), { approverId: third.id, expectedApproverId: harness.users.secondAnalyst }), "REPLACE");
  assert.equal(((replaced.peerApproval as Json).approver as Json).documentId, third.id);
  const former = await notificationsOf(harness, harness.users.secondAnalyst, assessmentId, "peer-approval-requested");
  assert.equal(former.length, 1);
  assert.equal(typeof former[0].readAt, "string", "THE_REPLACED_COLLEAGUE_STILL_WAITS");
  const next = await notificationsOf(harness, third.id, assessmentId, "peer-approval-requested");
  assert.equal(next.length, 1, "THE_NEW_COLLEAGUE_WAS_NOT_TOLD");
  assert.equal(next[0].readAt ?? null, null);

  // The ask's Undo names nobody: the ask is cleared and the colleague's request read.
  const cleared = succeeded(await send(harness, harness.identities.analyst, "PUT", peerApproverPath(assessmentId), { approverId: null, expectedApproverId: third.id }), "UNDO_ASK");
  assert.equal((cleared.peerApproval as Json).state, "not-asked");
  assert.equal((cleared.peerApproval as Json).approver, null);
  assert.equal((await stored(harness, assessmentId)).peerApprover, null, "THE_UNDO_KEPT_THE_ASK");
  assert.equal(typeof (await notificationsOf(harness, third.id, assessmentId, "peer-approval-requested"))[0].readAt, "string", "THE_UNASKED_COLLEAGUE_STILL_WAITS");

  // With no Critical risk the policy needs no approval: asking is REVIEW_NOT_READY with the peerApproval key.
  const moderate = await readyFixture(harness);
  succeeded(await send(harness, harness.identities.analyst, "POST", reviewPath(moderate.assessmentId), {}), "MARK_MODERATE");
  const moderateBefore = await frozen(harness, moderate.assessmentId);
  const needless = await send(harness, harness.identities.analyst, "PUT", peerApproverPath(moderate.assessmentId), { approverId: harness.users.secondAnalyst, expectedApproverId: null });
  refused(needless, 409, "REVIEW_NOT_READY", "NEEDLESS_ASK");
  assert.deepEqual(needless.details?.outstanding, [{ scope: "assessment", key: "peerApproval" }], "THE_NEEDLESS_ASK_KEY");
  assert.deepEqual(await frozen(harness, moderate.assessmentId), moderateBefore, "A_NEEDLESS_ASK_WROTE");
});

test("only the named colleague approves the current review: the approval is stored, the assignee told and the colleague's ask read; the assignee, the requesting analyst, anyone not named and a stale review are refused with nothing written (D-14, D-54, D-55; ruling 1)", async () => {
  const harness = await harnessPromise;
  const { assessmentId, review } = await reviewedCritical(harness);
  const reviewedAt = review.reviewedAt as string;
  succeeded(await send(harness, harness.identities.analyst, "PUT", peerApproverPath(assessmentId), { approverId: harness.users.secondAnalyst, expectedApproverId: null }), "ASK");
  const third = await analystUser(harness, "unnamed");

  const before = await frozen(harness, assessmentId);
  // The pilot's G-6 ruling 1: anyone but the named colleague, the assignee included, is forbidden.
  refused(await send(harness, harness.identities.analyst, "POST", peerApprovalPath(assessmentId), { reviewedAt }), 403, "NOT_PEER_APPROVER", "ASSIGNEE_APPROVES");
  refused(await send(harness, third.identity, "POST", peerApprovalPath(assessmentId), { reviewedAt }), 403, "NOT_PEER_APPROVER", "UNNAMED_ANALYST_APPROVES");
  for (const [label, identity] of [
    ["OWNER", harness.identities.owner], ["RISK_OWNER", harness.identities.riskOwner], ["EXECUTIVE_APPROVER", harness.identities.executiveApprover],
    ["OTHER_REQUESTOR", harness.identities.otherRequestor], ["SERVICE_AGENT", harness.identities.serviceAnalystAgent],
  ] as const) {
    refused(await send(harness, identity, "POST", peerApprovalPath(assessmentId), { reviewedAt }), 403, null, `${label}_APPROVES`);
  }
  const older = new Date(new Date(reviewedAt).getTime() - 60_000).toISOString();
  refused(await send(harness, harness.identities.secondAnalyst, "POST", peerApprovalPath(assessmentId), { reviewedAt: older }), 409, "REVIEW_NOT_CURRENT", "STALE_APPROVAL");
  refused(await send(harness, harness.identities.secondAnalyst, "POST", peerApprovalPath(assessmentId), {}), 400, null, "APPROVAL_WITHOUT_ITS_TOKEN");
  assert.deepEqual(await frozen(harness, assessmentId), before, "A_REFUSED_APPROVAL_WROTE");

  const approved = succeeded(await send(harness, harness.identities.secondAnalyst, "POST", peerApprovalPath(assessmentId), { reviewedAt }), "APPROVE");
  const peer = approved.peerApproval as Json;
  assert.equal(peer.state, "approved", "THE_APPROVAL_DOES_NOT_COUNT");
  assert.equal((peer.approvedBy as Json).documentId, harness.users.secondAnalyst);
  const after = await stored(harness, assessmentId);
  assert.equal(after.peerApprovedBy, harness.users.secondAnalyst, "THE_APPROVAL_WAS_NOT_STORED");
  assert.equal(after.peerApprovedAt, peer.approvedAt);
  const entries = (after.reviewLog as { entries: Json[] }).entries;
  assert.deepEqual(entries.map((entry) => entry.action), ["reviewed", "peer-approval-requested", "peer-approval-given"], "THE_APPROVAL_ENTRY");
  assert.equal(entries[2].by, harness.users.secondAnalyst);
  const given = await notificationsOf(harness, harness.users.analyst, assessmentId, "peer-approval-given");
  assert.equal(given.length, 1, "THE_ASSIGNEE_WAS_NOT_TOLD_ONCE");
  assert.equal(given[0].recipientPart, "security-analyst");
  assert.deepEqual(await notificationsOf(harness, harness.users.secondAnalyst, assessmentId, "peer-approval-given"), [], "THE_APPROVER_WAS_TOLD");
  const ask = await notificationsOf(harness, harness.users.secondAnalyst, assessmentId, "peer-approval-requested");
  assert.equal(typeof ask[0]?.readAt, "string", "THE_COLLEAGUE'S_ASK_WAS_NOT_READ");
  assert.equal(after.assessmentStatus, "in-review", "THE_APPROVAL_MOVED_THE_ASSESSMENT");

  // G-1: on a request a Security Analyst raised, they are its Requestor and never its peer approver.
  const own = await reviewedCritical(harness, { request: { requestor: harness.users.secondAnalyst } });
  const ownBefore = await frozen(harness, own.assessmentId);
  refused(await send(harness, harness.identities.secondAnalyst, "POST", peerApprovalPath(own.assessmentId), { reviewedAt: own.review.reviewedAt }), 403, "OWN_REQUEST", "REQUESTING_ANALYST_APPROVES");
  refused(await send(harness, harness.identities.secondAnalyst, "PUT", peerApproverPath(own.assessmentId), { approverId: third.id, expectedApproverId: null }), 403, "OWN_REQUEST", "REQUESTING_ANALYST_ASKS");
  assert.deepEqual(await frozen(harness, own.assessmentId), ownBefore, "AN_OWN_REQUEST_REFUSAL_WROTE");
});

/*
 * Phase 17.1 code review BW-04: "Mark reviewed" on a review that is already current (from a stale second tab, or a
 * double submit) records nothing new, so it never discards a standing ask or a given approval of that review: it answers
 * the review block as it stands, and writes nothing.
 */
test("Mark reviewed on a current review writes nothing and keeps the standing ask and the given peer approval, answering the review block as it stands (BW-04; D-05, D-12, D-14)", async () => {
  const harness = await harnessPromise;
  const asked = await reviewedCritical(harness);
  succeeded(await send(harness, harness.identities.analyst, "PUT", peerApproverPath(asked.assessmentId), { approverId: harness.users.secondAnalyst, expectedApproverId: null }), "ASK");
  const askedBefore = await frozen(harness, asked.assessmentId);
  const askedAgain = succeeded(await send(harness, harness.identities.analyst, "POST", reviewPath(asked.assessmentId), {}), "MARK_REVIEWED_WHILE_ASKED");
  assert.deepEqual([askedAgain.state, askedAgain.reviewedAt, (askedAgain.peerApproval as Json).state], ["current", asked.review.reviewedAt, "asked"], "THE_REPEAT_DROPPED_THE_ASK");
  assert.deepEqual(await frozen(harness, asked.assessmentId), askedBefore, "THE_REPEAT_WROTE_WHILE_ASKED");

  const { assessmentId, review } = await reviewedCritical(harness);
  succeeded(await send(harness, harness.identities.analyst, "PUT", peerApproverPath(assessmentId), { approverId: harness.users.secondAnalyst, expectedApproverId: null }), "ASK_AGAIN");
  succeeded(await send(harness, harness.identities.secondAnalyst, "POST", peerApprovalPath(assessmentId), { reviewedAt: review.reviewedAt }), "APPROVE");
  const before = await frozen(harness, assessmentId);
  const again = succeeded(await send(harness, harness.identities.analyst, "POST", reviewPath(assessmentId), {}), "MARK_REVIEWED_WHILE_APPROVED");
  assert.deepEqual([again.state, again.reviewedAt, (again.peerApproval as Json).state], ["current", review.reviewedAt, "approved"], "THE_REPEAT_VOIDED_THE_APPROVAL");
  assert.deepEqual(await frozen(harness, assessmentId), before, "THE_REPEAT_WROTE_WHILE_APPROVED");
  assert.equal((await projected(harness, assessmentId) as { peerApproval: Json }).peerApproval.state, "approved", "THE_APPROVAL_NO_LONGER_COUNTS");
});

test("a colleague who becomes a risk owner of the assessment after being asked is refused PEER_APPROVER_NOT_ELIGIBLE at approval, with nothing written (D-13, D-56; Pitfall 9)", async () => {
  const harness = await harnessPromise;
  const colleague = await analystUser(harness, "colleague");
  const { assessmentId, riskId, review } = await reviewedCritical(harness);
  succeeded(await send(harness, harness.identities.analyst, "PUT", peerApproverPath(assessmentId), { approverId: colleague.id, expectedApproverId: null }), "ASK");
  // A direct write, outside every content path, so the review stays current and only the eligibility changes.
  await harness.updateFixtureDocument("api::csrm-risk.csrm-risk", riskId, { riskOwner: colleague.id });
  const before = await frozen(harness, assessmentId);
  refused(await send(harness, colleague.identity, "POST", peerApprovalPath(assessmentId), { reviewedAt: review.reviewedAt }), 409, "PEER_APPROVER_NOT_ELIGIBLE", "OWNER_COLLEAGUE_APPROVES");
  assert.deepEqual(await frozen(harness, assessmentId), before, "AN_INELIGIBLE_APPROVAL_WROTE");
});

test("an edit withdraws the review and with it the approval: the colleague's unread ask is read, and a fresh review needs a fresh ask (D-08, D-14, D-55)", async () => {
  const harness = await harnessPromise;
  const edit = async (assessmentId: string, summary: string) => {
    const response = await harness.request({ path: `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}`, identity: harness.identities.analyst, init: json("PATCH", { summary }) });
    assert.equal(response.status, 200, await response.text());
  };

  // Asked, not approved: the edit reads the colleague's ask.
  const asked = await reviewedCritical(harness);
  succeeded(await send(harness, harness.identities.analyst, "PUT", peerApproverPath(asked.assessmentId), { approverId: harness.users.secondAnalyst, expectedApproverId: null }), "ASK");
  await edit(asked.assessmentId, "Edited while the colleague was asked");
  const ask = await notificationsOf(harness, harness.users.secondAnalyst, asked.assessmentId, "peer-approval-requested");
  assert.equal(typeof ask[0]?.readAt, "string", "THE_WITHDRAWN_REVIEW'S_ASK_STILL_WAITS");
  const askedView = await projected(harness, asked.assessmentId);
  assert.equal(askedView.state, "withdrawn");
  assert.equal((askedView.peerApproval as Json).state, "not-asked", "AN_ASK_SURVIVED_ITS_REVIEW");

  // Approved: the edit leaves the approval stored but no longer counting.
  const { assessmentId, review } = await reviewedCritical(harness);
  succeeded(await send(harness, harness.identities.analyst, "PUT", peerApproverPath(assessmentId), { approverId: harness.users.secondAnalyst, expectedApproverId: null }), "ASK_AGAIN");
  succeeded(await send(harness, harness.identities.secondAnalyst, "POST", peerApprovalPath(assessmentId), { reviewedAt: review.reviewedAt }), "APPROVE");
  await edit(assessmentId, "Edited after the approval");
  const view = await projected(harness, assessmentId);
  assert.equal(view.state, "withdrawn");
  assert.notEqual((view.peerApproval as Json).state, "approved", "AN_APPROVAL_SURVIVED_ITS_REVIEW");
  assert.equal((await stored(harness, assessmentId)).peerApprovedBy, harness.users.secondAnalyst, "THE_EDIT_ERASED_THE_APPROVAL_FACT");

  // A fresh review needs a fresh ask and a fresh approval of that review.
  const fresh = succeeded(await send(harness, harness.identities.analyst, "POST", reviewPath(assessmentId), {}), "FRESH_REVIEW");
  assert.equal((fresh.peerApproval as Json).state, "not-asked", "THE_OLD_ASK_COUNTS_FOR_THE_FRESH_REVIEW");
  refused(await send(harness, harness.identities.secondAnalyst, "POST", peerApprovalPath(assessmentId), { reviewedAt: fresh.reviewedAt }), 409, "REVIEW_NOT_CURRENT", "APPROVAL_WITHOUT_A_FRESH_ASK");
  const reasked = succeeded(await send(harness, harness.identities.analyst, "PUT", peerApproverPath(assessmentId), { approverId: harness.users.secondAnalyst, expectedApproverId: harness.users.secondAnalyst }), "FRESH_ASK");
  assert.equal((reasked.peerApproval as Json).state, "asked");
  assert.equal((await notificationsOf(harness, harness.users.secondAnalyst, assessmentId, "peer-approval-requested")).length, 2, "THE_FRESH_ASK_WAS_NOT_TOLD");
  const reapproved = succeeded(await send(harness, harness.identities.secondAnalyst, "POST", peerApprovalPath(assessmentId), { reviewedAt: fresh.reviewedAt }), "FRESH_APPROVAL");
  assert.equal((reapproved.peerApproval as Json).state, "approved");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Code review TS-02, TS-05: the review acts under the lock and under a race
 * ------------------------------------------------------------------------------------------------------------------- */

test("Mark reviewed, its Undo, the ask and the approval while the assessment moves to another request under the lock are each 409 ASSESSMENT_CHANGED with nothing written, and the move rolls back with them (TS-02; Phase 17.1 decision 17)", async () => {
  const harness = await harnessPromise;
  sequence += 1;
  const elsewhere = await harness.createFixtureDocument(REQUEST_UID, {
    requestNumber: `REQ-REVIEW-MOVED-${sequence}`, title: `Review request elsewhere ${sequence}`, requestStatus: "under-review",
    requestor: harness.users.owner, assignedAnalyst: harness.users.analyst,
  });
  const fixture = await readyFixture(harness, { risk: criticalRisk(harness) });
  const movedCase = async (label: string, act: () => Promise<Reply>): Promise<void> => {
    const before = await frozen(harness, fixture.assessmentId);
    const moved = await withAssessmentMovedUnderTheLock(harness, { assessmentId: fixture.assessmentId, toRequestId: elsewhere }, act);
    assert.equal(moved.moved, true, `${label}_WAS_NOT_MOVED`);
    refused(moved.result, 409, "ASSESSMENT_CHANGED", `MOVED_${label}`);
    assert.deepEqual(await frozen(harness, fixture.assessmentId), before, `A_MOVED_${label}_WROTE`);
    const request = await harness.withBackendFixture(async (backend) => documents(backend, ASSESSMENT_UID).findOne({ documentId: fixture.assessmentId, populate: { assessmentRequest: { fields: ["documentId"] } } }));
    assert.equal(relationId(request?.assessmentRequest), fixture.requestId, `THE_${label}_MOVE_WAS_NOT_ROLLED_BACK`);
  };
  await movedCase("MARK_REVIEWED", () => send(harness, harness.identities.analyst, "POST", reviewPath(fixture.assessmentId), {}));
  const review = succeeded(await send(harness, harness.identities.analyst, "POST", reviewPath(fixture.assessmentId), {}), "MARK_REVIEWED");
  await movedCase("UNDO", () => send(harness, harness.identities.analyst, "POST", undoPath(fixture.assessmentId), { reviewedAt: review.reviewedAt }));
  const ask = { approverId: harness.users.secondAnalyst, expectedApproverId: null };
  await movedCase("ASK", () => send(harness, harness.identities.analyst, "PUT", peerApproverPath(fixture.assessmentId), ask));
  succeeded(await send(harness, harness.identities.analyst, "PUT", peerApproverPath(fixture.assessmentId), ask), "ASK");
  await movedCase("APPROVAL", () => send(harness, harness.identities.secondAnalyst, "POST", peerApprovalPath(fixture.assessmentId), { reviewedAt: review.reviewedAt }));
  succeeded(await send(harness, harness.identities.secondAnalyst, "POST", peerApprovalPath(fixture.assessmentId), { reviewedAt: review.reviewedAt }), "APPROVAL");
});

/*
 * TS-05 (record 1: every review act is taken under the assessment's serialisation and row lock). Both calls are sent at
 * once and the outcome is asserted whichever runs first, so the test is deterministic on correct code; the request
 * lock's queue, the assessment's serialisation queue and the harness's single SQLite writer each order them.
 */
test("two Mark reviewed calls sent at once record one review: both answer 200 and the log holds one reviewed entry, never a torn log (TS-05; D-05, BW-04)", async () => {
  const harness = await harnessPromise;
  const { assessmentId } = await readyFixture(harness);
  const request = { path: reviewPath(assessmentId), identity: harness.identities.analyst, init: json("POST", {}) };
  const pair = await harness.simultaneousRequests([request, request]);
  const statuses = await Promise.all(pair.map(async (response) => { await response.text(); return response.status; }));
  assert.deepEqual(statuses, [200, 200], "REVIEW_RACE_STATUSES");
  const facts = await stored(harness, assessmentId);
  const entries = ((facts.reviewLog as Json | null)?.entries as Json[] | undefined) ?? [];
  assert.deepEqual(entries.map((entry) => [entry.action, entry.by]), [["reviewed", harness.users.analyst]], "ONE_REVIEWED_ENTRY");
  assert.equal(iso(entries[0].at), facts.reviewedAt, "THE_ENTRY_IS_THE_STORED_REVIEW");
});
