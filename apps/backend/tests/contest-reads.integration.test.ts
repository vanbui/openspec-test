import assert from "node:assert/strict";
import test, { after } from "node:test";

import { captureSecurityEvents, readExportCsv, readExportWorkbook, type CapturedSecurityEvent } from "./helpers/export-files";
import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 17.2's reads on a mounted Strapi (D-04, D-10, D-13, D-14, D-16, D-19; COLLAB-04 criterion 3; ASSESS-26
 * criterion 3; SC3; 17.2-PLAN-CHECK rulings 7, 15, 16 and 21; docs/contract-gaps/phase-17.2-contest-points.md "What
 * Participants and Analysts Read" and "Comparisons and History"). The participant detail carries the per-target contest
 * counts, who returned the latest round and what the viewer may do, each act from the decision the write calls; the
 * analyst detail carries the open counts, the answer permission and, for an analyst who takes part, the same acts; the
 * acceptance read compares each void and changed standing act with the risk now; the lists carry the counts and the
 * analyst list and its export the two closed filters. Jane Doe is the Requestor, the harness's risk owner and executive
 * approver take part, Bob Doe is the assigned Security Analyst, the second Security Analyst (Sam) is the analyst named
 * in a part or assigned elsewhere, and Maya, the other Requestor, takes part in nothing here.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const CONTROL_UID = "api::csrm-control.csrm-control";
const IMPLEMENTATION_UID = "api::csrm-control-implementation.csrm-control-implementation";

type Json = Record<string, unknown>;
type Harness = AuthorizationHttpHarness;
type Fixture = { requestId: string; assessmentId: string; assessmentNumber: string; riskIds: string[]; riskNumbers: string[] };
type Reply = { status: number; data: Json | null; reason: string | null; text: string };

function json(method: string, body?: unknown): RequestInit {
  return body === undefined ? { method } : { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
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
  return { status: response.status, data: parsed?.data ?? null, reason: typeof details?.reason === "string" ? details.reason : null, text };
}

function ok(reply: Reply, status: number, label: string): Json {
  assert.equal(reply.status, status, `${label}: ${reply.status} ${reply.text.slice(0, 800)}`);
  assert.ok(reply.data, `${label}_NO_DATA`);
  return reply.data;
}

const base = (assessmentId: string) => `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}`;
const pointsPath = (assessmentId: string) => `${base(assessmentId)}/contest_points`;

const SEND_BACK_MESSAGE = "Point 1 needs the plan owner changed before I can accept.";

let sequence = 0;

/*
 * An assessment of its own on a request (Jane's unless `request` overrides it), assigned to Bob, reviewed and ready to
 * submit, with two active Moderate Risks owned by the risk owner unless `risks` overrides them, each with a recommended
 * Accept and a treatment plan. `prepare` runs before submission.
 */
async function readyFixture(h: Harness, options: { request?: Json; risks?: Json[] } = {}): Promise<Fixture> {
  sequence += 1;
  const number = String(sequence).padStart(3, "0");
  const assessmentNumber = `ASM-2026-CRD${number}`;
  const requestId = await h.createFixtureDocument(REQUEST_UID, {
    requestNumber: `REQ-CRD-${number}`, title: `Contest reads request ${number}`, requestStatus: "under-review",
    requestor: h.users.owner, assignedAnalyst: h.users.analyst, ...options.request,
  });
  const assessmentId = await h.createFixtureDocument(ASSESSMENT_UID, {
    assessmentNumber, assessmentStatus: "in-review", assessmentRequest: requestId,
    summary: `Contest reads summary ${number}`, overallRating: "Moderate", overallRiskRationale: "Two moderate risks, within appetite",
    reviewedBy: h.users.analyst, reviewedAt: new Date(Date.now() - 60_000).toISOString(),
  });
  const riskIds: string[] = [];
  const riskNumbers: string[] = [];
  for (let index = 0; index < Math.max(2, options.risks?.length ?? 0); index += 1) {
    const riskNumber = `RSK-CRD-${number}-${index + 1}`;
    riskIds.push(await h.createRiskRegisterFixture(assessmentId, {
      riskNumber, riskStatement: `Contest reads risk ${number}-${index + 1}`,
      issueStatement: `Issue ${index + 1}`, residualRatingRationale: `Residual rationale ${index + 1}`,
      inherentLikelihood: "Likely", highestInherentConsequence: "Major", inherentRating: "High",
      residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRating: "Moderate",
      riskOwner: h.users.riskOwner, treatmentAction: "Accept", treatmentPlan: `Accept the residual risk within appetite (${index + 1}).`,
      ...options.risks?.[index],
    }));
    riskNumbers.push(riskNumber);
  }
  return { requestId, assessmentId, assessmentNumber, riskIds, riskNumbers };
}

async function submit(h: Harness, fixture: Fixture, label = "SUBMIT"): Promise<void> {
  const reply = await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/acceptance_rounds`, {});
  assert.equal(reply.status, 201, `${label}: ${reply.status} ${reply.text}`);
}

async function openRoundFixture(h: Harness, options: { request?: Json; risks?: Json[] } = {}, prepare?: (fixture: Fixture) => Promise<void>): Promise<Fixture> {
  const fixture = await readyFixture(h, options);
  if (prepare) await prepare(fixture);
  await submit(h, fixture);
  return fixture;
}

async function raised(h: Harness, identity: string, fixture: Fixture, target: Json, reason: string, roundNumber = 1): Promise<Json> {
  return ok(await send(h, identity, "POST", pointsPath(fixture.assessmentId), { roundNumber, target, reason }), 201, "RAISE");
}

async function answered(h: Harness, fixture: Fixture, pointNumber: number, expectedSequence = 0): Promise<void> {
  ok(await send(h, h.identities.analyst, "POST", `${pointsPath(fixture.assessmentId)}/${pointNumber}/answers`, { outcome: "kept", body: "Kept: the recorded value stands.", expectedSequence }), 201, `ANSWER_${pointNumber}`);
}

async function recall(h: Harness, fixture: Fixture, roundNumber = 1): Promise<void> {
  const reply = await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/acceptance_rounds/${roundNumber}/recall`, { reason: "Reworking after the contest points" });
  assert.equal(reply.status, 200, `RECALL: ${reply.status} ${reply.text}`);
}

async function sendBack(h: Harness, identity: string, fixture: Fixture, roundNumber = 1): Promise<Json> {
  return ok(await send(h, identity, "POST", `${base(fixture.assessmentId)}/acceptance_rounds/${roundNumber}/return`, { message: SEND_BACK_MESSAGE }), 200, "SEND_BACK");
}

async function participantDetail(h: Harness, identity: string, fixture: Fixture): Promise<Json> {
  return ok(await send(h, identity, "GET", base(fixture.assessmentId)), 200, `PARTICIPANT_DETAIL_${identity}`);
}

/*
 * Phase 22 (22-07; D-11): a risk names an executive approver only where its residual rating needs one under the appetite,
 * else submission lists executiveApproverNotNeeded, so a risk that names one is rated High (Likely by Major).
 */
const APPROVER_RATED: Json = { residualLikelihood: "Likely", highestResidualConsequence: "Major", residualRating: "High" };

const treatmentPlanOf = (fixture: Fixture, index: number): Json => ({ kind: "risk-field", riskId: fixture.riskIds[index], field: "treatmentPlan" });

/* ---------------------------------------------------------------------------------------------------------------------
 * Task 1: the participant reads the contest counts, who returned the round and what they may do
 * ------------------------------------------------------------------------------------------------------------------- */

test("the participant detail counts the points per target and per risk, and each viewer's raise and send back are the acts the writes would take (D-16; COLLAB-04 criterion 3)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  const r2 = fixture.riskIds[1];
  const before = await participantDetail(h, h.identities.riskOwner, fixture);
  assert.deepEqual(before.contestPoints, { counts: { open: 0, answered: 0, closed: 0 }, byTarget: [], byRisk: [] }, "NO_POINTS_YET");
  assert.equal(before.latestRoundOutcome, null, "NO_ROUND_CLOSED_YET");
  assert.deepEqual(before.viewerContestActs, { raise: { allowed: true }, sendBack: { allowed: false, reason: "SEND_BACK_NEEDS_OPEN_POINT", ownOpenPointCount: 0 } }, "OWNER_ACTS_BEFORE_A_POINT");

  await raised(h, h.identities.riskOwner, fixture, treatmentPlanOf(fixture, 1), "Payroll Operations must own the plan");
  await raised(h, h.identities.riskOwner, fixture, { kind: "assessment-field", field: "overallRating" }, "The overall rating ignores the second risk");
  await answered(h, fixture, 2);

  const owner = await participantDetail(h, h.identities.riskOwner, fixture);
  const facts = owner.contestPoints as Json;
  assert.deepEqual(facts.counts, { open: 1, answered: 1, closed: 0 }, "COUNTS");
  assert.deepEqual(facts.byTarget, [
    { key: `risk:${r2}:treatmentPlan`, open: 1, answered: 0, closed: 0 },
    { key: "assessment:overallRating", open: 0, answered: 1, closed: 0 },
  ], "BY_TARGET");
  assert.deepEqual(facts.byRisk, [{ riskId: r2, open: 1, answered: 0, closed: 0 }], "BY_RISK");
  assert.deepEqual(owner.viewerContestActs, { raise: { allowed: true }, sendBack: { allowed: true, ownOpenPointCount: 1 } }, "OWNER_ACTS");

  // Jane owns and approves no risk: she may raise, never send back. The counts are every viewer's.
  const jane = await participantDetail(h, h.identities.owner, fixture);
  assert.deepEqual(jane.contestPoints, facts, "JANE_SEES_THE_SAME_COUNTS");
  assert.deepEqual(jane.viewerContestActs, { raise: { allowed: true }, sendBack: { allowed: false, reason: "SEND_BACK_NOT_PERMITTED", ownOpenPointCount: 0 } }, "JANE_ACTS");
  // What the read offers is what the write takes: Jane's send back is refused with the read's reason.
  const refused = await send(h, h.identities.owner, "POST", `${base(fixture.assessmentId)}/acceptance_rounds/1/return`, {});
  assert.deepEqual([refused.status, refused.reason], [403, "SEND_BACK_NOT_PERMITTED"], "JANE_SEND_BACK_REFUSED_AS_READ");
  assert.equal(ok(await send(h, h.identities.owner, "POST", pointsPath(fixture.assessmentId), { roundNumber: 1, target: { kind: "assessment-field", field: "summary" }, reason: "Jane's point" }), 201, "JANE_RAISES").number, 3, "JANE_RAISES_AS_READ");

  // The served target vocabulary is the server's own: five assessment targets and fifteen risk targets.
  const vocabulary = owner.contestTargetVocabulary as { assessmentFields: Json[]; riskFields: Json[]; controlImplementationCovers: string[] };
  assert.deepEqual(vocabulary.assessmentFields.map((field) => field.key), ["summary", "overallRating", "overallControlEffectiveness", "recommendationsSummary", "nextReviewDate"], "ASSESSMENT_TARGETS");
  assert.deepEqual(vocabulary.assessmentFields.find((field) => field.key === "overallRating"), { key: "overallRating", label: "Overall rating", covers: ["overallRating", "overallRiskRationale"] }, "OVERALL_RATING_TARGET");
  assert.equal(vocabulary.riskFields.length, 15, "FIFTEEN_RISK_TARGETS");
  assert.equal(vocabulary.riskFields.find((field) => field.key === "residualRating")?.label, "Residual rating", "RESIDUAL_RATING_LABEL");
  assert.equal(vocabulary.riskFields.some((field) => field.key === "treatmentStatus"), false, "NO_TREATMENT_STATUS_TARGET");
  assert.deepEqual(vocabulary.controlImplementationCovers, ["control", "controlOwner", "controlStatus", "effectivenessRating", "evidence", "implementationDueDate", "implementedDate", "reviewDate"], "CONTROL_IMPLEMENTATION_COVERS");
  assert.deepEqual(jane.contestTargetVocabulary, owner.contestTargetVocabulary, "ONE_VOCABULARY");
});

test("a risk owner whose only point is answered may not send back, and the read says why (D-11, D-16)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  await raised(h, h.identities.riskOwner, fixture, treatmentPlanOf(fixture, 0), "The plan needs a named owner");
  await answered(h, fixture, 1);
  const owner = await participantDetail(h, h.identities.riskOwner, fixture);
  assert.deepEqual(owner.viewerContestActs, { raise: { allowed: true }, sendBack: { allowed: false, reason: "SEND_BACK_NEEDS_OPEN_POINT", ownOpenPointCount: 0 } }, "OWNER_ONLY_ANSWERED");
  const refused = await send(h, h.identities.riskOwner, "POST", `${base(fixture.assessmentId)}/acceptance_rounds/1/return`, {});
  assert.deepEqual([refused.status, refused.reason], [409, "SEND_BACK_NEEDS_OPEN_POINT"], "OWNER_SEND_BACK_REFUSED_AS_READ");
});

test("after the risk owner sends round 1 back, every participant reads who returned it, in which part, when and why, and no act is offered until a round opens (D-11, D-13, D-16)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h);
  await raised(h, h.identities.riskOwner, fixture, treatmentPlanOf(fixture, 1), "Payroll Operations must own the plan");
  const round = await sendBack(h, h.identities.riskOwner, fixture);
  const closedBy = round.closedBy as Json;
  assert.ok(typeof closedBy?.displayName === "string" && (closedBy.displayName as string).length > 0, "SENDER_NAMED");
  for (const identity of [h.identities.owner, h.identities.riskOwner]) {
    const detail = await participantDetail(h, identity, fixture);
    assert.deepEqual(detail.latestRoundOutcome, {
      number: 1, outcome: "returned", closedAt: round.closedAt, closedByName: closedBy.displayName, closedByParts: ["risk-owner"], message: SEND_BACK_MESSAGE,
    }, `LATEST_OUTCOME_${identity}`);
    assert.deepEqual((detail.viewerContestActs as Json).raise, { allowed: false, reason: "ACCEPTANCE_ROUND_NOT_OPEN" }, `NO_RAISE_BETWEEN_ROUNDS_${identity}`);
    assert.equal(((detail.viewerContestActs as Json).sendBack as Json).allowed, false, `NO_SEND_BACK_BETWEEN_ROUNDS_${identity}`);
  }
  const refused = await send(h, h.identities.riskOwner, "POST", pointsPath(fixture.assessmentId), { roundNumber: 1, target: { kind: "assessment-field", field: "summary" }, reason: "Too late" });
  assert.deepEqual([refused.status, refused.reason], [409, "ACCEPTANCE_ROUND_NOT_OPEN"], "RAISE_REFUSED_AS_READ");
});

test("a point on a removed control implementation counts in the totals but marks no target and no risk (D-10)", async () => {
  const h = await harnessPromise;
  let implementation = "";
  const fixture = await openRoundFixture(h, {}, async (prepared) => {
    const control = await h.createFixtureDocument(CONTROL_UID, {
      controlNumber: `CTL-CRD-${sequence}`, name: "Contest reads control", description: "Contest reads control", controlType: "Preventive", framework: "Mounted test framework", frameworkVersion: "1",
    });
    implementation = await h.createFixtureDocument(IMPLEMENTATION_UID, {
      control, risk: prepared.riskIds[0], controlStatus: "Implemented", controlOwner: h.users.riskOwner, effectivenessRating: "Effective", evidence: "Quarterly access review minutes.",
    });
  });
  await raised(h, h.identities.riskOwner, fixture, { kind: "control-implementation", riskId: fixture.riskIds[0], controlImplementationId: implementation }, "The control is not implemented as recorded");
  const live = (await participantDetail(h, h.identities.riskOwner, fixture)).contestPoints as Json;
  assert.deepEqual(live.byTarget, [{ key: `control:${implementation}`, open: 1, answered: 0, closed: 0 }], "LIVE_CONTROL_TARGET");
  assert.deepEqual(live.byRisk, [{ riskId: fixture.riskIds[0], open: 1, answered: 0, closed: 0 }], "LIVE_ROLL_UP");
  await recall(h, fixture);
  const removed = await h.request({ path: `/api/v1/control_implementations/${encodeURIComponent(implementation)}`, identity: h.identities.analyst, init: { method: "DELETE" } });
  assert.equal(removed.status, 204, `REMOVE_IMPLEMENTATION: ${await removed.text()}`);
  for (const identity of [h.identities.riskOwner, h.identities.owner]) {
    const facts = (await participantDetail(h, identity, fixture)).contestPoints as Json;
    assert.deepEqual(facts, { counts: { open: 1, answered: 0, closed: 0 }, byTarget: [], byRisk: [] }, `LEFT_TARGET_UNMARKED_${identity}`);
  }
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Task 2: the analyst's counts, answer permission and contest acts, and what changed since each decision
 * ------------------------------------------------------------------------------------------------------------------- */

async function analystDetail(h: Harness, identity: string, fixture: Fixture): Promise<Json> {
  return ok(await send(h, identity, "GET", base(fixture.assessmentId)), 200, `ANALYST_DETAIL_${identity}`);
}

test("the analyst detail serves the requesting analyst's answer as refused OWN_REQUEST and their acts as the requestor's; the assigned analyst may answer and is offered no act (D-08, D-19; ruling 16)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h, { request: { requestor: h.users.secondAnalyst } });
  await raised(h, h.identities.riskOwner, fixture, treatmentPlanOf(fixture, 0), "The plan needs a named owner");
  const requesting = await analystDetail(h, h.identities.secondAnalyst, fixture);
  assert.deepEqual(requesting.viewerContestAnswer, { allowed: false, reason: "OWN_REQUEST" }, "REQUESTING_ANALYST_ANSWER");
  assert.deepEqual(requesting.viewerContestActs, { raise: { allowed: true }, sendBack: { allowed: false, reason: "SEND_BACK_NOT_PERMITTED", ownOpenPointCount: 0 } }, "REQUESTING_ANALYST_ACTS");
  const refused = await send(h, h.identities.secondAnalyst, "POST", `${pointsPath(fixture.assessmentId)}/1/answers`, { outcome: "kept", body: "Kept.", expectedSequence: 0 });
  assert.deepEqual([refused.status, refused.reason], [403, "OWN_REQUEST"], "REQUESTING_ANALYST_ANSWER_REFUSED_AS_READ");
  const assigned = await analystDetail(h, h.identities.analyst, fixture);
  assert.deepEqual(assigned.viewerContestAnswer, { allowed: true }, "ASSIGNED_ANALYST_ANSWER");
  assert.equal(assigned.viewerContestActs, null, "ASSIGNED_ANALYST_TAKES_NO_PART");
  // The open counts per target are the participant's.
  const participant = await participantDetail(h, h.identities.riskOwner, fixture);
  // 17.2-PLAN-CHECK ruling 31: the requesting analyst takes part, so reads the participant's raise vocabulary; the
  // assigned analyst takes none and reads it null, exactly as their acts.
  assert.deepEqual(requesting.contestTargetVocabulary, participant.contestTargetVocabulary, "REQUESTING_ANALYST_VOCABULARY");
  assert.equal(assigned.contestTargetVocabulary, null, "ASSIGNED_ANALYST_NO_VOCABULARY");
  assert.deepEqual(assigned.contestPoints, participant.contestPoints, "ANALYST_COUNTS_ARE_THE_PARTICIPANT'S");
  assert.deepEqual((assigned.contestPoints as Json).byTarget, [{ key: `risk:${fixture.riskIds[0]}:treatmentPlan`, open: 1, answered: 0, closed: 0 }], "ANALYST_BY_TARGET");
});

test("an analyst named risk owner reads the answer as refused ACTOR_IS_RISK_OWNER and the participant's acts: raise allowed, send back once their own point is open, and nothing once the round closes (D-19; ruling 16)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h, { risks: [{}, { riskOwner: h.users.secondAnalyst }] });
  const assigned = await analystDetail(h, h.identities.analyst, fixture);
  assert.equal(assigned.viewerContestActs, null, "ASSIGNED_ANALYST_TAKES_NO_PART");
  assert.equal(assigned.contestTargetVocabulary, null, "ASSIGNED_ANALYST_NO_VOCABULARY");
  const named = await analystDetail(h, h.identities.secondAnalyst, fixture);
  assert.deepEqual(named.viewerContestAnswer, { allowed: false, reason: "ACTOR_IS_RISK_OWNER" }, "NAMED_OWNER_ANSWER");
  assert.deepEqual(named.viewerContestActs, { raise: { allowed: true }, sendBack: { allowed: false, reason: "SEND_BACK_NEEDS_OPEN_POINT", ownOpenPointCount: 0 } }, "NAMED_OWNER_ACTS");
  // 17.2-PLAN-CHECK ruling 31: the analyst named risk owner reads the participant's own raise vocabulary.
  const ownerVocabulary = (await participantDetail(h, h.identities.riskOwner, fixture)).contestTargetVocabulary;
  assert.ok(ownerVocabulary, "PARTICIPANT_VOCABULARY");
  assert.deepEqual(named.contestTargetVocabulary, ownerVocabulary, "NAMED_OWNER_VOCABULARY");
  const premature = await send(h, h.identities.secondAnalyst, "POST", `${base(fixture.assessmentId)}/acceptance_rounds/1/return`, {});
  assert.deepEqual([premature.status, premature.reason], [409, "SEND_BACK_NEEDS_OPEN_POINT"], "NAMED_OWNER_SEND_BACK_REFUSED_AS_READ");
  await raised(h, h.identities.secondAnalyst, fixture, treatmentPlanOf(fixture, 1), "My own plan is not deliverable this quarter");
  const raisedRead = await analystDetail(h, h.identities.secondAnalyst, fixture);
  assert.deepEqual(raisedRead.viewerContestActs, { raise: { allowed: true }, sendBack: { allowed: true, ownOpenPointCount: 1 } }, "NAMED_OWNER_MAY_SEND_BACK");
  assert.deepEqual((raisedRead.contestPoints as Json).byRisk, [{ riskId: fixture.riskIds[1], open: 1, answered: 0, closed: 0 }], "NAMED_OWNER_COUNTS");
  assert.equal((await sendBack(h, h.identities.secondAnalyst, fixture)).outcome, "returned", "NAMED_OWNER_SENDS_BACK_AS_READ");
  const between = await analystDetail(h, h.identities.secondAnalyst, fixture);
  assert.deepEqual((between.viewerContestActs as Json).raise, { allowed: false, reason: "ACCEPTANCE_ROUND_NOT_OPEN" }, "NAMED_OWNER_NO_RAISE_BETWEEN_ROUNDS");
  const late = await send(h, h.identities.secondAnalyst, "POST", pointsPath(fixture.assessmentId), { roundNumber: 1, target: { kind: "assessment-field", field: "summary" }, reason: "Too late" });
  assert.deepEqual([late.status, late.reason], [409, "ACCEPTANCE_ROUND_NOT_OPEN"], "NAMED_OWNER_RAISE_REFUSED_AS_READ");
});

test("an analyst named executive approver reads the participant's raise vocabulary with their acts, and an analyst who takes no part reads neither (D-04, D-19; 17.2-PLAN-CHECK ruling 31)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h, { risks: [{}, { ...APPROVER_RATED, executiveApprover: h.users.secondAnalyst }] });
  const approver = await analystDetail(h, h.identities.secondAnalyst, fixture);
  assert.deepEqual(approver.viewerContestActs, { raise: { allowed: true }, sendBack: { allowed: false, reason: "SEND_BACK_NEEDS_OPEN_POINT", ownOpenPointCount: 0 } }, "NAMED_APPROVER_ACTS");
  assert.deepEqual(approver.viewerContestAnswer, { allowed: false, reason: "ACTOR_IS_EXECUTIVE_APPROVER" }, "NAMED_APPROVER_ANSWER");
  const participant = await participantDetail(h, h.identities.riskOwner, fixture);
  assert.ok(participant.contestTargetVocabulary, "PARTICIPANT_VOCABULARY");
  assert.deepEqual(approver.contestTargetVocabulary, participant.contestTargetVocabulary, "NAMED_APPROVER_VOCABULARY");
  // The vocabulary offers what the write takes: the approver raises on an assessment field it lists.
  const field = ((approver.contestTargetVocabulary as { assessmentFields: Json[] }).assessmentFields[0] as Json).key;
  assert.equal(ok(await send(h, h.identities.secondAnalyst, "POST", pointsPath(fixture.assessmentId), { roundNumber: 1, target: { kind: "assessment-field", field }, reason: "The summary leaves out the payroll interface" }), 201, "NAMED_APPROVER_RAISES_ON_A_FIELD").number, 1, "NAMED_APPROVER_POINT");
  const assigned = await analystDetail(h, h.identities.analyst, fixture);
  assert.equal(assigned.viewerContestActs, null, "ASSIGNED_ANALYST_TAKES_NO_PART");
  assert.equal(assigned.contestTargetVocabulary, null, "ASSIGNED_ANALYST_NO_VOCABULARY");
});

async function acceptanceRead(h: Harness, identity: string, fixture: Fixture): Promise<{ rounds: Json[]; decisions: Json[] }> {
  return ok(await send(h, identity, "GET", `${base(fixture.assessmentId)}/acceptance_rounds`), 200, `ACCEPTANCE_READ_${identity}`) as { rounds: Json[]; decisions: Json[] };
}

function fieldOf(comparison: unknown, key: string): Json | undefined {
  return ((comparison as Json | null)?.fields as Json[] | undefined)?.find((field) => field.key === key);
}

function assertNoFingerprint(decisions: readonly Json[], label: string): void {
  for (const row of decisions) {
    const keys = Object.keys(row);
    assert.equal(keys.includes("fingerprint") || keys.includes("fingerprintVersion") || keys.includes("snapshot"), false, `${label}_ROW_KEYS ${keys.join(",")}`);
  }
}

test("between rounds the analyst's acceptance read compares the changed risk's standing act with the risk now; after round 2 opens its void row carries the same comparison for every participant, and the unchanged decision stands from round 1 (D-14; ASSESS-26 criterion 3; SC3)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h, { risks: [{}, {}, {}] });
  const [unchangedRisk, editedRisk, withdrawnRisk] = fixture.riskIds;
  const decide = (riskId: string) => ({ riskId, roundNumber: 1, act: "decide", choice: "Accept", rationale: "Within appetite for this quarter." });
  ok(await send(h, h.identities.riskOwner, "POST", `${base(fixture.assessmentId)}/risk_decisions`, { items: fixture.riskIds.map(decide) }), 200, "OWNER_DECIDES");
  const plannedBefore = "Accept the residual risk within appetite (2).";
  const plannedAfter = "Payroll Operations implements the signing with the bank's tool.";
  await raised(h, h.identities.riskOwner, fixture, treatmentPlanOf(fixture, 1), "Payroll Operations must own the plan");
  // In the round, nothing has changed: no row carries a comparison.
  const inRound = await acceptanceRead(h, h.identities.analyst, fixture);
  assert.deepEqual(inRound.decisions.map((row) => row.comparison), [null, null, null], "NOTHING_CHANGED_IN_THE_ROUND");
  await sendBack(h, h.identities.riskOwner, fixture);
  ok(await send(h, h.identities.analyst, "POST", `${pointsPath(fixture.assessmentId)}/1/answers`, { outcome: "changed", body: plannedAfter, expectedSequence: 0 }), 201, "ANSWER_CHANGED");
  const edited = await send(h, h.identities.analyst, "PATCH", `/api/v1/risks/${editedRisk}`, { treatmentPlan: plannedAfter });
  assert.equal(edited.status, 200, `RISK_EDIT: ${edited.text}`);

  // Between rounds: the edited risk's standing act is compared, the unchanged one is not.
  const between = await acceptanceRead(h, h.identities.analyst, fixture);
  const actOn = (read: { decisions: Json[] }, riskId: string, act = "decide") => read.decisions.find((row) => row.riskId === riskId && row.act === act);
  assert.deepEqual(fieldOf(actOn(between, editedRisk)?.comparison, "treatmentPlan"), { key: "treatmentPlan", state: "changed", before: plannedBefore, after: plannedAfter }, "CHANGED_ACT_COMPARED");
  assert.equal((actOn(between, editedRisk)?.comparison as Json).nothingChanged, false, "CHANGED_ACT_SOMETHING_CHANGED");
  assert.equal(fieldOf(actOn(between, editedRisk)?.comparison, "riskStatement")?.state, "unchanged", "OTHER_FIELDS_UNCHANGED");
  assert.equal(actOn(between, unchangedRisk)?.comparison, null, "UNCHANGED_ACT_NOT_COMPARED");
  assertNoFingerprint(between.decisions, "BETWEEN");

  // A risk withdrawn between rounds: its void row is the analyst's alone.
  const withdrawal = await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/risk_withdrawals`, { riskIds: [withdrawnRisk], reason: "Out of scope for this assessment" });
  assert.equal(withdrawal.status, 200, `WITHDRAW_RISK: ${withdrawal.text}`);
  ok(await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/review`, {}), 200, "MARK_REVIEWED");
  assert.equal(ok(await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/acceptance_rounds`, {}), 201, "SUBMIT_ROUND_2").number, 2, "ROUND_TWO_OPENS");

  const analyst = await acceptanceRead(h, h.identities.analyst, fixture);
  const voidOn = (read: { decisions: Json[] }, riskId: string) => read.decisions.find((row) => row.riskId === riskId && row.act === "void");
  const analystVoid = voidOn(analyst, editedRisk);
  assert.ok(analystVoid, "ANALYST_VOID_ROW");
  assert.equal(analystVoid.voidCause, "risk-changed", "VOID_CAUSE");
  assert.deepEqual(fieldOf(analystVoid.comparison, "treatmentPlan"), { key: "treatmentPlan", state: "changed", before: plannedBefore, after: plannedAfter }, "VOID_ROW_COMPARED");
  const withdrawnVoid = voidOn(analyst, withdrawnRisk);
  assert.ok(withdrawnVoid, "ANALYST_READS_THE_WITHDRAWAL_VOID");
  assert.equal(withdrawnVoid.voidCause, "risk-withdrawn", "WITHDRAWAL_VOID_CAUSE");
  assert.ok(withdrawnVoid.comparison !== null && typeof withdrawnVoid.comparison === "object", "ANALYST_READS_THE_WITHDRAWAL_COMPARISON");
  assertNoFingerprint(analyst.decisions, "ANALYST");
  for (const identity of [h.identities.riskOwner, h.identities.owner]) {
    const read = await acceptanceRead(h, identity, fixture);
    assert.deepEqual(voidOn(read, editedRisk)?.comparison, analystVoid.comparison, `ONE_COMPARISON_${identity}`);
    assert.equal(read.decisions.some((row) => row.riskId === withdrawnRisk), false, `NO_WITHDRAWN_RISK_ROW_${identity}`);
    assert.equal(actOn(read, unchangedRisk)?.comparison, null, `STANDING_UNCHANGED_${identity}`);
    assertNoFingerprint(read.decisions, `PARTICIPANT_${identity}`);
  }

  // The unchanged risk's decision stands from round 1; the voided risk's owner decides again from nothing standing.
  const risks = ok(await send(h, h.identities.riskOwner, "GET", `${base(fixture.assessmentId)}/risks`), 200, "OWNER_RISKS") as unknown as Json[];
  const actsOn = (riskId: string) => (risks.find((risk) => risk.documentId === riskId)?.viewerActs ?? []) as Json[];
  assert.deepEqual(actsOn(unchangedRisk).map((act) => [act.act, act.standsFromRound]), [["decide", 1]], "STANDS_FROM_ROUND_1");
  assert.deepEqual(actsOn(editedRisk).map((act) => [act.act, act.standsFromRound]), [["decide", null]], "DECIDE_AGAIN");
});

const SYSTEM_UID = "api::csrm-information-system.csrm-information-system";
const ASSET_UID = "api::csrm-information-asset.csrm-information-asset";

test("BR-02: after a risk's information system and asset change between rounds, its void row's comparison names the earlier system and asset by their names, for the analyst and every participant (D-14)", async () => {
  const h = await harnessPromise;
  const systemBefore = await h.createFixtureDocument(SYSTEM_UID, { name: `Payroll ledger (BR-02 ${sequence + 1})` });
  const systemAfter = await h.createFixtureDocument(SYSTEM_UID, { name: `Treasury gateway (BR-02 ${sequence + 1})` });
  const assetBefore = await h.createFixtureDocument(ASSET_UID, { name: `Employee bank details (BR-02 ${sequence + 1})` });
  const assetAfter = await h.createFixtureDocument(ASSET_UID, { name: `Supplier remittances (BR-02 ${sequence + 1})` });
  const names = {
    [systemBefore]: `Payroll ledger (BR-02 ${sequence + 1})`, [systemAfter]: `Treasury gateway (BR-02 ${sequence + 1})`,
    [assetBefore]: `Employee bank details (BR-02 ${sequence + 1})`, [assetAfter]: `Supplier remittances (BR-02 ${sequence + 1})`,
  };
  const fixture = await openRoundFixture(h, {
    request: { informationSystems: [systemBefore, systemAfter], informationAssets: [assetBefore, assetAfter] },
    risks: [{ informationSystemImpacted: systemBefore, informationAssetImpacted: assetBefore }, {}],
  });
  const [changedRisk] = fixture.riskIds;
  const decide = (riskId: string) => ({ riskId, roundNumber: 1, act: "decide", choice: "Accept", rationale: "Within appetite for this quarter." });
  ok(await send(h, h.identities.riskOwner, "POST", `${base(fixture.assessmentId)}/risk_decisions`, { items: fixture.riskIds.map(decide) }), 200, "OWNER_DECIDES");
  await raised(h, h.identities.riskOwner, fixture, treatmentPlanOf(fixture, 0), "The plan names the wrong system");
  await sendBack(h, h.identities.riskOwner, fixture);
  await answered(h, fixture, 1);
  const edited = await send(h, h.identities.analyst, "PATCH", `/api/v1/risks/${changedRisk}`, { informationSystemImpacted: systemAfter, informationAssetImpacted: assetAfter });
  assert.equal(edited.status, 200, `RISK_EDIT: ${edited.text}`);
  ok(await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/review`, {}), 200, "MARK_REVIEWED");
  await submit(h, fixture, "SUBMIT_ROUND_2");
  for (const identity of [h.identities.analyst, h.identities.riskOwner, h.identities.owner]) {
    const read = await acceptanceRead(h, identity, fixture);
    const voidRow = read.decisions.find((row) => row.riskId === changedRisk && row.act === "void");
    assert.ok(voidRow, `VOID_ROW_${identity}`);
    assert.deepEqual(fieldOf(voidRow.comparison, "informationSystemImpacted"), {
      key: "informationSystemImpacted", state: "changed",
      before: { documentId: systemBefore, label: names[systemBefore] }, after: { documentId: systemAfter, label: names[systemAfter] },
    }, `THE_EARLIER_SYSTEM_IS_NAMED_${identity}`);
    assert.deepEqual(fieldOf(voidRow.comparison, "informationAssetImpacted"), {
      key: "informationAssetImpacted", state: "changed",
      before: { documentId: assetBefore, label: names[assetBefore] }, after: { documentId: assetAfter, label: names[assetAfter] },
    }, `THE_EARLIER_ASSET_IS_NAMED_${identity}`);
  }
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Task 3: the list figures, and the analyst list's two filters on the list and its export
 * ------------------------------------------------------------------------------------------------------------------- */

type ListPage = { status: number; rows: Json[]; total: number | null; text: string };

async function listPage(h: Harness, identity: string, path: string, query: string): Promise<ListPage> {
  const response = await h.request({ path: `${path}?pageSize=100${query ? `&${query}` : ""}`, identity });
  const text = await response.text();
  let body: { data?: unknown; meta?: { pagination?: { total?: unknown } } } = {};
  try {
    body = JSON.parse(text);
  } catch {
    body = {};
  }
  return {
    status: response.status,
    rows: Array.isArray(body.data) ? body.data as Json[] : [],
    total: typeof body.meta?.pagination?.total === "number" ? body.meta.pagination.total : null,
    text,
  };
}

const myList = (h: Harness, identity: string, query = "") => listPage(h, identity, "/api/v1/my_risk_assessments", query);
const analystList = (h: Harness, identity: string, query = "") => listPage(h, identity, "/api/v1/risk_assessments", query);
const rowOf = (page: ListPage, assessmentId: string): Json | undefined => page.rows.find((row) => row.documentId === assessmentId);
const numbersOf = (page: ListPage): string[] => page.rows.map((row) => String(row.assessmentNumber)).sort();

test("My risk assessments counts the open points and the viewer's answered ones; an answered point never awaits the viewer; ruling 7's round, re-decide and approver counts are served (D-16; ruling 7)", async () => {
  const h = await harnessPromise;
  const fixture = await openRoundFixture(h, { risks: [{}, { ...APPROVER_RATED, executiveApprover: h.users.executiveApprover }] });
  await raised(h, h.identities.riskOwner, fixture, treatmentPlanOf(fixture, 0), "Payroll Operations must own the plan");
  await raised(h, h.identities.owner, fixture, { kind: "assessment-field", field: "summary" }, "The summary names the wrong system");
  await answered(h, fixture, 2);
  const openedAt = (await acceptanceRead(h, h.identities.analyst, fixture)).rounds[0].openedAt;

  const owner = rowOf(await myList(h, h.identities.riskOwner), fixture.assessmentId);
  assert.ok(owner, "OWNER_LISTS_IT");
  assert.deepEqual([owner.openContestPointCount, owner.viewerAnsweredPointCount], [1, 0], "OWNER_POINT_COUNTS");
  assert.deepEqual(owner.acceptanceRound, { number: 1, submittedAt: openedAt }, "OWNER_OPEN_ROUND");
  assert.deepEqual([owner.pendingRedecideCount, owner.executiveApproverRiskCount], [0, 0], "OWNER_RULING_7_COUNTS");
  const jane = rowOf(await myList(h, h.identities.owner), fixture.assessmentId);
  assert.deepEqual([jane?.openContestPointCount, jane?.viewerAnsweredPointCount], [1, 1], "JANE_POINT_COUNTS");
  // Jane decides nothing: her answered point is no reason to wait on her (resolving is optional).
  assert.equal(rowOf(await myList(h, h.identities.owner, "filters[awaiting]=any"), fixture.assessmentId), undefined, "AN_ANSWERED_POINT_NEVER_AWAITS");
  const approver = rowOf(await myList(h, h.identities.executiveApprover), fixture.assessmentId);
  assert.equal(approver?.executiveApproverRiskCount, 1, "APPROVER_RISK_COUNT");
  assert.equal(rowOf(await myList(h, h.identities.otherRequestor), fixture.assessmentId), undefined, "MAYA_NEVER_LISTS_IT");

  // The owner decides both, sends the round back, and the analyst reworks the first risk: no round, nothing to re-decide.
  const decide = (riskId: string) => ({ riskId, roundNumber: 1, act: "decide", choice: "Accept", rationale: "Within appetite for this quarter." });
  ok(await send(h, h.identities.riskOwner, "POST", `${base(fixture.assessmentId)}/risk_decisions`, { items: fixture.riskIds.map(decide) }), 200, "OWNER_DECIDES");
  await sendBack(h, h.identities.riskOwner, fixture);
  const between = rowOf(await myList(h, h.identities.riskOwner), fixture.assessmentId);
  assert.deepEqual([between?.acceptanceRound, between?.pendingRedecideCount], [null, 0], "NO_ROUND_NO_REDECIDE");
  ok(await send(h, h.identities.analyst, "POST", `${pointsPath(fixture.assessmentId)}/1/answers`, { outcome: "changed", body: "Payroll Operations owns the plan now.", expectedSequence: 0 }), 201, "ANSWER_CHANGED");
  const edited = await send(h, h.identities.analyst, "PATCH", `/api/v1/risks/${fixture.riskIds[0]}`, { treatmentPlan: "Payroll Operations implements the signing." });
  assert.equal(edited.status, 200, `RISK_EDIT: ${edited.text}`);
  ok(await send(h, h.identities.analyst, "POST", `${base(fixture.assessmentId)}/review`, {}), 200, "MARK_REVIEWED");
  await submit(h, fixture, "SUBMIT_ROUND_2");
  const round2 = rowOf(await myList(h, h.identities.riskOwner), fixture.assessmentId);
  assert.equal((round2?.acceptanceRound as Json | undefined)?.number, 2, "ROUND_2_OPEN");
  assert.deepEqual([round2?.pendingDecideCount, round2?.pendingRedecideCount], [1, 1], "DECIDE_AGAIN_ON_THE_EDITED_RISK");
});

test("the analyst list counts each item's open points and narrows by filters[assigned]=me and filters[contestPoints]=open, closed and enforced in Strapi; a Requestor is refused (D-16; X-10; ruling 15)", async () => {
  const h = await harnessPromise;
  const token = `CRDLIST${sequence + 1}`;
  const bobs = await openRoundFixture(h, { request: { title: `Contest lists ${token} Bob` } });
  await raised(h, h.identities.riskOwner, bobs, treatmentPlanOf(bobs, 0), "Payroll Operations must own the plan");
  const sams = await readyFixture(h, { request: { title: `Contest lists ${token} Sam`, assignedAnalyst: h.users.secondAnalyst } });
  const scope = `q=${token}`;

  const both = await analystList(h, h.identities.analyst, scope);
  assert.deepEqual(numbersOf(both), [bobs.assessmentNumber, sams.assessmentNumber].sort(), "BOTH_LISTED_UNFILTERED");
  assert.deepEqual([rowOf(both, bobs.assessmentId)?.openContestPointCount, rowOf(both, sams.assessmentId)?.openContestPointCount], [1, 0], "OPEN_COUNTS");
  assert.deepEqual(numbersOf(await analystList(h, h.identities.secondAnalyst, scope)), numbersOf(both), "SAM_LISTS_BOTH_UNFILTERED");

  for (const [identity, mine] of [[h.identities.analyst, bobs], [h.identities.secondAnalyst, sams]] as const) {
    const assigned = await analystList(h, identity, `${scope}&filters[assigned]=me`);
    assert.deepEqual([assigned.status, numbersOf(assigned), assigned.total], [200, [mine.assessmentNumber], 1], `ASSIGNED_TO_${identity}`);
  }
  const open = await analystList(h, h.identities.secondAnalyst, `${scope}&filters[contestPoints]=open`);
  assert.deepEqual([numbersOf(open), open.total], [[bobs.assessmentNumber], 1], "OPEN_POINTS_ONLY");
  assert.deepEqual(numbersOf(await analystList(h, h.identities.secondAnalyst, `${scope}&filters[assigned]=me&filters[contestPoints]=open`)), [], "SAMS_HAS_NO_OPEN_POINT");
  // The analyst Home's figure: the total of the list it opens, every item with an open point and assigned to the viewer.
  const home = await analystList(h, h.identities.analyst, "filters[assigned]=me&filters[contestPoints]=open");
  assert.equal(home.status, 200, `HOME_LIST: ${home.text.slice(0, 300)}`);
  assert.equal(home.total, home.rows.length, "HOME_TOTAL_IS_ITS_ROWS");
  assert.ok(rowOf(home, bobs.assessmentId), "HOME_LIST_HOLDS_BOBS");
  assert.ok(home.rows.every((row) => Number(row.openContestPointCount) > 0), "HOME_LIST_ONLY_OPEN_POINTS");
  // filters[peer]=me still resolves beside the new members.
  const peer = await analystList(h, h.identities.analyst, `${scope}&filters[peer]=me&filters[assigned]=me&filters[contestPoints]=open`);
  assert.deepEqual([peer.status, peer.total], [200, 0], "PEER_STILL_RESOLVES");

  for (const query of ["filters[assigned]=you", "filters[assigned]=unassigned", "filters[assigned]=me&filters[assigned]=me", "filters[assigned][$eq]=me",
    "filters[contestPoints]=closed", "filters[contestPoints]=open&filters[contestPoints]=open", "filters[contestPoints][$eq]=open"]) {
    for (const path of ["/api/v1/risk_assessments", "/api/v1/risk_assessments/export?format=csv"]) {
      const refused = await h.request({ path: `${path}${path.includes("?") ? "&" : "?"}${query}`, identity: h.identities.analyst });
      assert.equal(refused.status, 400, `FILTER_NOT_REFUSED_${path}_${query}`);
    }
  }
  for (const query of ["", "filters[assigned]=me", "filters[contestPoints]=open"]) {
    assert.equal((await analystList(h, h.identities.owner, query)).status, 403, `REQUESTOR_LIST_${query}`);
  }
});

async function withSecurityEvents<T>(h: Harness, action: () => Promise<T>): Promise<{ result: T; events: readonly CapturedSecurityEvent[] }> {
  const capture = await h.withBackendFixture(async (backend) => captureSecurityEvents(backend));
  try {
    return { result: await action(), events: capture.events() };
  } finally {
    capture.restore();
  }
}

const exportEventsOf = (events: readonly CapturedSecurityEvent[]) => events.filter(({ event }) => typeof event.event === "string" && String(event.event).startsWith("export."));

test("the list's export takes both filters as the list does: each narrows it to the list's rows, both together too, the same values are refused, a Requestor is refused, and the file and its log line name them (ruling 21)", async () => {
  const h = await harnessPromise;
  const token = `CRDEXPORT${sequence + 1}`;
  const bobs = await openRoundFixture(h, { request: { title: `Contest export ${token} Bob` } });
  await raised(h, h.identities.riskOwner, bobs, treatmentPlanOf(bobs, 0), "Payroll Operations must own the plan");
  const sams = await readyFixture(h, { request: { title: `Contest export ${token} Sam`, assignedAnalyst: h.users.secondAnalyst } });
  const scope = `q=${token}`;
  const csvNumbers = (bytes: Uint8Array): string[] => readExportCsv(bytes).slice(1).flatMap((row) => row.filter((cell) => /^ASM-2026-CRD/u.test(cell))).sort();

  const cases: Array<[string, string]> = [
    [h.identities.analyst, `${scope}&filters[assigned]=me`],
    [h.identities.secondAnalyst, `${scope}&filters[assigned]=me`],
    [h.identities.secondAnalyst, `${scope}&filters[contestPoints]=open`],
    [h.identities.analyst, `${scope}&filters[assigned]=me&filters[contestPoints]=open`],
    [h.identities.secondAnalyst, `${scope}&filters[assigned]=me&filters[contestPoints]=open`],
    [h.identities.analyst, `${scope}&filters[peer]=me&filters[assigned]=me&filters[contestPoints]=open`],
  ];
  for (const [identity, query] of cases) {
    const list = await analystList(h, identity, query);
    const exported = await h.request({ path: `/api/v1/risk_assessments/export?format=csv&${query}`, identity });
    assert.equal(exported.status, 200, `EXPORT_${identity}_${query}: ${await exported.clone().text()}`);
    assert.equal(Number(exported.headers.get("x-csrm-row-count")), list.total, `EXPORT_ROWS_ARE_THE_LIST_${identity}_${query}`);
    assert.deepEqual(csvNumbers(new Uint8Array(await exported.arrayBuffer())), numbersOf(list), `EXPORT_HOLDS_THE_LIST_${identity}_${query}`);
  }
  assert.deepEqual(numbersOf(await analystList(h, h.identities.analyst, `${scope}&filters[assigned]=me&filters[contestPoints]=open`)), [bobs.assessmentNumber], "BOTH_FILTERS_NARROW");
  assert.deepEqual(numbersOf(await analystList(h, h.identities.secondAnalyst, `${scope}&filters[assigned]=me`)), [sams.assessmentNumber], "SAMS_ASSIGNED");

  const { result: xlsx, events } = await withSecurityEvents(h, () => h.request({ path: `/api/v1/risk_assessments/export?format=xlsx&${scope}&filters[assigned]=me&filters[contestPoints]=open`, identity: h.identities.analyst }));
  assert.equal(xlsx.status, 200, "XLSX_EXPORT");
  const sheets = await readExportWorkbook(new Uint8Array(await xlsx.arrayBuffer()));
  const about = sheets.find((sheet) => sheet.name === "About this export");
  assert.ok(about, "ABOUT_SHEET");
  const filters = String(new Map(about.rows.map((row) => [String(row[0]), row[1]])).get("Filters"));
  assert.ok(filters.includes("Assigned to: Me") && filters.includes("Contest points: Open"), `ABOUT_FILTERS: ${filters}`);
  const lines = exportEventsOf(events);
  assert.equal(lines.length, 1, `ONE_EXPORT_LINE: ${JSON.stringify(lines)}`);
  assert.deepEqual(lines[0].event.filters, { assigned: "me", contestPoints: "open" }, "EXPORT_LINE_FILTERS");

  const { events: refusedEvents } = await withSecurityEvents(h, async () => {
    // Jane is refused as today, in today's words: the unfiltered export's refusal.
    const today = await h.request({ path: "/api/v1/risk_assessments/export?format=csv", identity: h.identities.owner });
    assert.equal(today.status, 403, "REQUESTOR_EXPORT_TODAY");
    const todayBody = await today.json() as { data?: unknown; error?: Json };
    for (const query of ["filters[assigned]=me", "filters[contestPoints]=open"]) {
      const refused = await h.request({ path: `/api/v1/risk_assessments/export?format=csv&${query}`, identity: h.identities.owner });
      assert.equal(refused.status, 403, `REQUESTOR_EXPORT_${query}`);
      const body = await refused.json() as { data?: unknown; error?: Json };
      assert.deepEqual([body.data, body.error], [null, todayBody.error], `REQUESTOR_EXPORT_WORDS_${query}`);
    }
  });
  assert.deepEqual(exportEventsOf(refusedEvents), [], "REQUESTOR_EXPORT_WRITES_NO_EXPORT_LINE");
});
