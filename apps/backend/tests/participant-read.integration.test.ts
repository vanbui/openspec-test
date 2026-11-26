import assert from "node:assert/strict";
import test, { after } from "node:test";
import { isRiskBeingPrepared } from "../src/api/csrm-assessment/services/assessment-scope";
import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 17 the participant read on a mounted Strapi (D-22 to D-27; ASSESS-22 criteria 1, 2 and 4; ASSESS-11 criteria 1
 * and 3; docs/contract-gaps/phase-17-participant-read.md "Participants and the Gate", "Refusals", "The Participant
 * Projection" and "Routes"). From the gate fact on, the Requestor (Jane) and every current owner of a non-withdrawn Risk
 * (the risk owner) read the whole assessment through the existing detail, risks and control-implementation routes, at
 * every stage, as the participant projection. Everyone else (Maya, an owner before the gate, a former owner, an owner of
 * withdrawn Risks only, anyone naming a missing record) gets the missing record's 404, with persistence unchanged. A
 * legacy assessment (no gate) is read only by its Requestor, once released. The gate pair is written directly: rounds
 * open it from 17-09.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const RISK_UID = "api::csrm-risk.csrm-risk";
const USER_UID = "api::idambox-user.idambox-user";
const ROUND_UID = "api::csrm-assessment-round.csrm-assessment-round";

type Json = Record<string, unknown>;
type Documents = { findOne: (input: Json) => Promise<Json | null> };

/** The participant projection's closed key list (D-25): the released detail's fields and the participant facts. */
const PARTICIPANT_DETAIL_KEYS = [
  // Phase 17.1 (17.1-09; D-47 as amended): the acceptance round summary, the review disclosure and the pending acts.
  "acceptanceRound", "review", "viewerPendingActCount",
  // Phase 17.2 (17.2-07; D-04, D-16): the raise form's vocabulary, the contest counts, the latest closed round and the acts.
  "contestTargetVocabulary", "contestPoints", "latestRoundOutcome", "viewerContestActs",
  "actor", "aiAssisted", "approvalDate", "approvedBy", "assessmentDate", "assessmentNumber", "assessmentRequest",
  "assessmentStatus", "assignedAnalystName", "documentId", "generatedDate", "nextReviewDate", "overallControlEffectiveness",
  "overallRating", "overallRiskRationale", "ownRiskIds", "parts", "recommendationsSummary", "releasedAt", "releasedByName",
  "request", "requestorName", "responseRound", "reviewedBy", "stage", "summary",
] as const;
const PARTICIPANT_REQUEST_KEYS = [
  "assessmentType", "businessCriticality", "businessUnit", "description", "division", "informationAssets",
  "informationSystems", "requestNumber", "title",
] as const;
/** What participants never read (D-26): analyst-only facts, the questionnaire, notes, attachments and the gate itself. */
const NEVER_PROJECTED = [
  "questionnaire", "notes", "attachments", "releaseReadiness", "aiProvenance", "generation", "generatedBy", "ownerLabels",
  "risks", "comments", "escalationDetails", "released", "sharedWithParticipantsAt", "sharedWithParticipantsBy",
] as const;

let sequence = 0;

function relationId(value: unknown): string | null {
  return typeof value === "object" && value !== null && typeof (value as { documentId?: unknown }).documentId === "string"
    ? (value as { documentId: string }).documentId
    : null;
}

async function displayNameOf(h: AuthorizationHttpHarness, userDocumentId: string): Promise<string> {
  return h.withBackendFixture(async (backend) => {
    const user = await (backend as unknown as { documents: (uid: string) => Documents }).documents(USER_UID).findOne({ documentId: userDocumentId, fields: ["displayName"] });
    return String(user?.displayName ?? "");
  });
}

/*
 * Jane's request, drafted by Bob through 12-06's deterministic job and assigned to Bob, with every drafted Risk's
 * owner cleared and then the first Risk named to the risk owner through 17-05's nomination.
 */
async function participantAssessment(h: AuthorizationHttpHarness, label: string): Promise<{ requestId: string; assessmentId: string; riskIds: string[] }> {
  sequence += 1;
  const fixture = await h.seedUatALikeRequest(`PARTICIPANT-${label}-${sequence}`);
  const { assessmentId } = await h.runAssessmentDraftJobFixture(fixture.questionnaireId, h.users.analyst);
  await h.updateFixtureDocument(REQUEST_UID, fixture.requestId, { assignedAnalyst: h.users.analyst, assignedBy: h.users.analyst, assignedAt: new Date().toISOString() });
  const assessment = await h.getAssessment(assessmentId);
  const riskIds = ((assessment?.risks as Json[] | undefined) ?? []).map((risk) => String(risk.documentId));
  assert.ok(riskIds.length >= 2, "PARTICIPANT_DRAFT_NEEDS_TWO_RISKS");
  for (const riskId of riskIds) await h.updateFixtureDocument(RISK_UID, riskId, { riskOwner: null });
  await nominate(h, assessmentId, [{ riskId: riskIds[0], ownerId: h.users.riskOwner }]);
  return { requestId: fixture.requestId, assessmentId, riskIds };
}

async function nominate(h: AuthorizationHttpHarness, assessmentId: string, owners: Array<{ riskId: string; ownerId: string | null }>): Promise<void> {
  const response = await h.request({
    path: `/api/v1/risk_assessments/${assessmentId}/risk_owners`,
    identity: h.identities.analyst,
    init: { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ owners }) },
  });
  assert.equal(response.status, 200, await response.text());
}

async function openGate(h: AuthorizationHttpHarness, assessmentId: string): Promise<void> {
  await h.updateFixtureDocument(ASSESSMENT_UID, assessmentId, { sharedWithParticipantsAt: new Date().toISOString(), sharedWithParticipantsBy: h.users.analyst });
}

/* The release facts the release transition writes, set directly: the assessment approved with its dates and approver. */
async function releaseDirectly(h: AuthorizationHttpHarness, requestId: string, assessmentId: string): Promise<void> {
  const at = "2026-11-06T02:00:00.000Z";
  await h.updateFixtureDocument(ASSESSMENT_UID, assessmentId, { assessmentStatus: "approved", approvalDate: at, assessmentDate: at, approvedBy: h.users.analyst });
  await h.setRequestStatusFixture(requestId, "approved");
}

async function readDetail(h: AuthorizationHttpHarness, identity: string, assessmentId: string): Promise<Response> {
  return h.request({ path: `/api/v1/risk_assessments/${assessmentId}`, identity });
}

async function detailOf(h: AuthorizationHttpHarness, identity: string, assessmentId: string): Promise<Json> {
  const response = await readDetail(h, identity, assessmentId);
  assert.equal(response.status, 200, await response.clone().text());
  return (await response.json() as { data: Json }).data;
}

/* Everything a read could change: the assessment with its request and Risks, and each Risk. */
async function persistence(h: AuthorizationHttpHarness, assessmentId: string, riskIds: readonly string[]): Promise<unknown[]> {
  return h.snapshot([() => h.getAssessment(assessmentId), ...riskIds.map((riskId) => () => h.getRisk(riskId))]);
}

/** A documentId no assessment has: the refusals are compared with its 404 (TE-11). */
const MISSING_ASSESSMENT_ID = "missing-assessment-document-id";

/**
 * The missing record's 404 (D-24), with persistence deep-equal: the body is the one a fabricated id gets, so a refusal
 * that told the caller the record exists (a reason, a different message) fails here (TE-11).
 */
async function assertRefused(h: AuthorizationHttpHarness, identity: string, assessmentId: string, riskIds: readonly string[], label: string): Promise<void> {
  const before = await persistence(h, assessmentId, riskIds);
  const response = await readDetail(h, identity, assessmentId);
  assert.equal(response.status, 404, `${label}: ${await response.clone().text()}`);
  const body = await response.json() as { data: unknown; error: { message: string } };
  assert.equal(body.data, null, label);
  assert.equal(body.error.message, "CSRM assessment was not found.", label);
  const missing = await readDetail(h, identity, MISSING_ASSESSMENT_ID);
  assert.equal(missing.status, 404, `${label}_MISSING_STATUS`);
  assert.deepEqual(body, await missing.json(), `${label}_NOT_THE_MISSING_RECORDS_BODY`);
  assert.deepEqual(await persistence(h, assessmentId, riskIds), before, `${label}_PERSISTENCE_CHANGED`);
}

function assertParticipantProjection(detail: Json, label: string): void {
  assert.equal(detail.actor, "participant", `${label}_ACTOR`);
  assert.deepEqual(Object.keys(detail).sort(), [...PARTICIPANT_DETAIL_KEYS].sort(), `${label}_KEYS`);
  for (const key of NEVER_PROJECTED) assert.equal(key in detail, false, `${label}_DISCLOSED_${key}`);
  const request = detail.request as Json;
  assert.deepEqual(Object.keys(request).sort(), [...PARTICIPANT_REQUEST_KEYS].sort(), `${label}_REQUEST_KEYS`);
  for (const key of NEVER_PROJECTED) assert.equal(key in request, false, `${label}_REQUEST_DISCLOSED_${key}`);
  assert.ok(Array.isArray(request.informationSystems) && request.informationSystems.every((name) => typeof name === "string"), `${label}_SYSTEMS_BY_NAME`);
  assert.ok(Array.isArray(request.informationAssets) && request.informationAssets.every((name) => typeof name === "string"), `${label}_ASSETS_BY_NAME`);
  const text = JSON.stringify(detail);
  for (const marker of ["sharedWithParticipants", "aiProvenance", "proposalKey", "escalationDetails"]) {
    assert.equal(text.includes(marker), false, `${label}_TEXT_DISCLOSED_${marker}`);
  }
  // 17-09 (D-25, D-37): the open or else the latest round, with the viewer's own response status; null before any round.
  const round = detail.responseRound as Json | null;
  if (round !== null) {
    assert.deepEqual(Object.keys(round).sort(), ["closedAt", "message", "number", "openedAt", "openedByName", "yourResponseStatus"], `${label}_ROUND_KEYS`);
  }
}

test("participants read the whole assessment from the gate on, through the existing detail route, and nobody else does", async () => {
  const h = await harnessPromise;
  const { requestId, assessmentId, riskIds } = await participantAssessment(h, "DETAIL");

  // Before the gate the nominated owner, the Requestor and Maya all read nothing (D-23, D-24).
  await assertRefused(h, h.identities.riskOwner, assessmentId, riskIds, "OWNER_BEFORE_GATE");
  await assertRefused(h, h.identities.owner, assessmentId, riskIds, "REQUESTOR_BEFORE_GATE");
  await assertRefused(h, h.identities.otherRequestor, assessmentId, riskIds, "MAYA_BEFORE_GATE");

  await openGate(h, assessmentId);
  const [jane, bob] = [await displayNameOf(h, h.users.owner), await displayNameOf(h, h.users.analyst)];

  const owner = await detailOf(h, h.identities.riskOwner, assessmentId);
  assertParticipantProjection(owner, "OWNER");
  assert.equal(owner.documentId, assessmentId);
  assert.equal(owner.stage, "with-security-analyst", "OWNER_STAGE");
  assert.deepEqual(owner.parts, ["risk-owner"], "OWNER_PARTS");
  assert.deepEqual(owner.ownRiskIds, [riskIds[0]], "OWNER_RISKS");
  assert.equal(owner.requestorName, jane, "OWNER_SEES_REQUESTOR_NAME");
  assert.equal(owner.assignedAnalystName, bob, "OWNER_SEES_ANALYST_NAME");
  assert.equal(owner.releasedAt, null, "OWNER_RELEASED_AT_BEFORE_RELEASE");
  assert.equal(owner.releasedByName, null, "OWNER_RELEASED_BY_BEFORE_RELEASE");
  assert.equal((owner.request as Json).requestNumber, (owner.assessmentRequest as Json).requestNumber, "OWNER_REQUEST_SUMMARY");

  const requestor = await detailOf(h, h.identities.owner, assessmentId);
  assertParticipantProjection(requestor, "REQUESTOR");
  assert.deepEqual(requestor.parts, ["requestor"], "REQUESTOR_PARTS");
  assert.deepEqual(requestor.ownRiskIds, [], "REQUESTOR_RISKS");
  assert.equal(requestor.stage, "with-security-analyst", "REQUESTOR_STAGE");

  // The analyst keeps the analyst detail (D-27).
  assert.equal((await detailOf(h, h.identities.analyst, assessmentId)).actor, "analyst", "ANALYST_DETAIL");

  // Maya, and anyone naming a missing record, get the missing record's 404 after the gate too.
  await assertRefused(h, h.identities.otherRequestor, assessmentId, riskIds, "MAYA_AFTER_GATE");
  const missing = await readDetail(h, h.identities.riskOwner, MISSING_ASSESSMENT_ID);
  assert.equal(missing.status, 404, "MISSING_RECORD");
  assert.deepEqual(await missing.json(), { data: null, error: { status: 404, name: "NotFoundError", message: "CSRM assessment was not found.", details: {} } }, "MISSING_RECORD_BODY");

  // A round opens: the stage follows the open round (D-06).
  await h.createFixtureDocument(ROUND_UID, { assessment: assessmentId, kind: "response", number: 1, openedAt: new Date().toISOString(), openedBy: h.users.analyst });
  assert.equal((await detailOf(h, h.identities.riskOwner, assessmentId)).stage, "released-for-response", "OWNER_STAGE_ROUND_OPEN");

  // After release every participant still reads, with the release facts, and Maya still does not.
  await releaseDirectly(h, requestId, assessmentId);
  const released = await detailOf(h, h.identities.riskOwner, assessmentId);
  assertParticipantProjection(released, "OWNER_RELEASED");
  assert.equal(released.stage, "released", "OWNER_STAGE_RELEASED");
  assert.equal(released.releasedAt, "2026-11-06T02:00:00.000Z", "OWNER_RELEASED_AT");
  assert.equal(released.releasedByName, bob, "OWNER_RELEASED_BY");
  assert.equal((await detailOf(h, h.identities.owner, assessmentId)).stage, "released", "REQUESTOR_STAGE_RELEASED");
  await assertRefused(h, h.identities.otherRequestor, assessmentId, riskIds, "MAYA_AFTER_RELEASE");
});

test("a former owner and an owner of withdrawn Risks only lose the read at once (participation is current; G-11)", async () => {
  const h = await harnessPromise;
  const former = await participantAssessment(h, "FORMER");
  await openGate(h, former.assessmentId);
  assertParticipantProjection(await detailOf(h, h.identities.riskOwner, former.assessmentId), "OWNER_BEFORE_RENOMINATION");
  await nominate(h, former.assessmentId, [{ riskId: former.riskIds[0], ownerId: h.users.owner }]);
  await assertRefused(h, h.identities.riskOwner, former.assessmentId, former.riskIds, "FORMER_OWNER");

  const withdrawn = await participantAssessment(h, "WITHDRAWN");
  await openGate(h, withdrawn.assessmentId);
  await h.setRiskWithdrawalFactsFixture(withdrawn.riskIds[0], { withdrawnAt: new Date().toISOString(), withdrawnBy: h.users.analyst, withdrawalReason: "Proposed under the wrong Risk Type" });
  assert.equal(relationId((await h.getRisk(withdrawn.riskIds[0]))?.riskOwner), h.users.riskOwner, "WITHDRAWN_RISK_KEEPS_ITS_OWNER");
  await assertRefused(h, h.identities.riskOwner, withdrawn.assessmentId, withdrawn.riskIds, "WITHDRAWN_ONLY_OWNER");
  // The Requestor still reads: withdrawal never takes the Requestor's part away.
  assert.deepEqual((await detailOf(h, h.identities.owner, withdrawn.assessmentId)).parts, ["requestor"], "REQUESTOR_AFTER_WITHDRAWAL");
});

test("a legacy assessment (no gate) is read only by its Requestor, once released, and not by an owner named on it (D-23)", async () => {
  const h = await harnessPromise;
  sequence += 1;
  const requestId = await h.createAssessmentRequestFixture({ requestNumber: `PARTICIPANT-LEGACY-${sequence}`, title: `Participant legacy request ${sequence}`, requestStatus: "under-review", requestor: "owner" });
  const assessmentId = await h.createAssessmentFixture({ assessmentNumber: `ASM-2026-PLEG${String(sequence).padStart(2, "0")}`, assessmentStatus: "in-review", assessmentRequest: requestId, summary: "Participant legacy assessment" });
  const riskId = await h.createRiskRegisterFixture(assessmentId, { riskNumber: `RSK-2026-PLEG${String(sequence).padStart(2, "0")}`, riskStatement: "Legacy risk", riskOwner: h.users.riskOwner });

  await assertRefused(h, h.identities.owner, assessmentId, [riskId], "LEGACY_REQUESTOR_UNRELEASED");
  await assertRefused(h, h.identities.riskOwner, assessmentId, [riskId], "LEGACY_OWNER_UNRELEASED");
  await releaseDirectly(h, requestId, assessmentId);

  const jane = await detailOf(h, h.identities.owner, assessmentId);
  assertParticipantProjection(jane, "LEGACY_REQUESTOR");
  assert.equal(jane.stage, "released", "LEGACY_STAGE");
  assert.deepEqual(jane.parts, ["requestor"], "LEGACY_PARTS");
  await assertRefused(h, h.identities.riskOwner, assessmentId, [riskId], "LEGACY_OWNER_RELEASED");
  await assertRefused(h, h.identities.otherRequestor, assessmentId, [riskId], "LEGACY_MAYA_RELEASED");
});

/* Task 2 (D-24 to D-26): the risks and control-implementation reads follow the same predicate, with the mask. */

/** ParticipantRiskListItem's closed keys (W9): AssessmentRiskListItem's, five more facts and the mask. */
const PARTICIPANT_RISK_KEYS = [
  // Phase 17.1 (17.1-09; D-47 as amended): the decision block and the analyst's recommendation.
  "acceptanceState", "authority", "decisions", "executiveApprover", "recommendation", "viewerActs",
  "beingPrepared", "documentId", "highestInherentConsequence", "highestResidualConsequence", "informationAssetImpacted",
  "informationSystemImpacted", "inherentLikelihood", "inherentRating", "inherentRatingRationale", "issueStatement",
  "potentialImpact", "residualLikelihood", "residualRating", "residualRatingRationale", "riskCause", "riskNumber", "riskOwner",
  "riskStatement", "targetDate", "treatmentAction", "treatmentOwner", "treatmentPlan", "treatmentStatus",
  // Phase 18 (18-06; D-22; the Phase 18 amendment to phase-17-participant-read.md): why a rating departs from the matrix.
  "inherentRatingOverrideReason", "residualRatingOverrideReason",
] as const;

async function readJson(h: AuthorizationHttpHarness, identity: string, path: string): Promise<{ status: number; body: { data: unknown; error?: { message: string } } }> {
  const response = await h.request({ path, identity });
  return { status: response.status, body: await response.json() as { data: unknown; error?: { message: string } } };
}

/**
 * The missing record's 404 on a risks or control-implementation read, with persistence deep-equal: the body is the one
 * the same route gives a fabricated id in place of every real id in the path (TE-11).
 */
async function assertRouteRefused(h: AuthorizationHttpHarness, identity: string, path: string, message: string, assessmentId: string, riskIds: readonly string[], label: string): Promise<void> {
  const before = await persistence(h, assessmentId, riskIds);
  const { status, body } = await readJson(h, identity, path);
  assert.equal(status, 404, `${label}: ${JSON.stringify(body)}`);
  assert.equal(body.data, null, label);
  assert.equal(body.error?.message, message, label);
  // A path that already names no fixture id is the fabricated case itself.
  const fabricated = [assessmentId, ...riskIds].reduce((current, id) => current.split(id).join(MISSING_ASSESSMENT_ID), path);
  if (fabricated !== path) {
    const missing = await readJson(h, identity, fabricated);
    assert.equal(missing.status, 404, `${label}_MISSING_STATUS`);
    assert.deepEqual(body, missing.body, `${label}_NOT_THE_MISSING_RECORDS_BODY`);
  }
  assert.deepEqual(await persistence(h, assessmentId, riskIds), before, `${label}_PERSISTENCE_CHANGED`);
}

test("participants list the active Risks with the participant fields, a Risk being prepared masked, and its controls empty", async () => {
  const h = await harnessPromise;
  const { assessmentId, riskIds } = await participantAssessment(h, "RISKS");
  const { aggregate } = await h.seedAssessmentWorkflowFixtures();
  // The owner's Risk is confirmed by the analyst (no AI value left to review); the next keeps the draft's AI proposals.
  await h.updateFixtureDocument(RISK_UID, riskIds[0], { aiProvenance: null, issueStatement: "Payroll access is broader than required.", comments: "Analyst working note", escalationDetails: "Analyst escalation" });
  const ownerImplementation = await h.createRiskRegisterMitigationFixture(riskIds[0], aggregate.control, "Planned", { evidence: "Participant evidence" });
  await h.createRiskRegisterMitigationFixture(riskIds[1], aggregate.control, "Planned", { evidence: "Not yet reviewed" });
  sequence += 1;
  const withdrawnId = await h.createRiskRegisterFixture(assessmentId, { riskNumber: `RSK-2026-PRW${String(sequence).padStart(3, "0")}`, riskStatement: "Withdrawn participant risk", riskOwner: h.users.riskOwner });
  await h.setRiskWithdrawalFactsFixture(withdrawnId, { withdrawnAt: new Date().toISOString(), withdrawnBy: h.users.analyst, withdrawalReason: "Proposed under the wrong Risk Type" });
  const everyRisk = [...riskIds, withdrawnId];
  const risksPath = `/api/v1/risk_assessments/${assessmentId}/risks`;
  const controlsPath = (riskId: string) => `/api/v1/risks/${riskId}/control_implementations`;

  // Before the gate the owner, the Requestor and Maya read neither route (D-23, D-24).
  for (const [label, identity] of [["OWNER", h.identities.riskOwner], ["REQUESTOR", h.identities.owner], ["MAYA", h.identities.otherRequestor]] as const) {
    await assertRouteRefused(h, identity, risksPath, "CSRM assessment was not found.", assessmentId, everyRisk, `${label}_RISKS_BEFORE_GATE`);
    await assertRouteRefused(h, identity, controlsPath(riskIds[0]), "CSRM Risk was not found.", assessmentId, everyRisk, `${label}_CONTROLS_BEFORE_GATE`);
  }

  await openGate(h, assessmentId);
  for (const [label, identity] of [["OWNER", h.identities.riskOwner], ["REQUESTOR", h.identities.owner]] as const) {
    const { status, body } = await readJson(h, identity, risksPath);
    assert.equal(status, 200, `${label}_RISKS: ${JSON.stringify(body)}`);
    const items = body.data as Json[];
    assert.deepEqual(items.map((item) => item.documentId).sort(), [...riskIds].sort(), `${label}_RISKS_NOT_THE_ACTIVE_RISKS`);
    for (const item of items) assert.deepEqual(Object.keys(item).sort(), [...PARTICIPANT_RISK_KEYS].sort(), `${label}_RISK_KEYS`);
    const [confirmed, prepared] = [items.find((item) => item.documentId === riskIds[0])!, items.find((item) => item.documentId === riskIds[1])!];
    assert.equal(confirmed.beingPrepared, false, `${label}_CONFIRMED_RISK_MASKED`);
    assert.equal(confirmed.issueStatement, "Payroll access is broader than required.", `${label}_ISSUE_STATEMENT`);
    assert.equal(relationId(confirmed.riskOwner), h.users.riskOwner, `${label}_OWNER_NAMED`);
    assert.equal(prepared.beingPrepared, true, `${label}_PREPARED_RISK_NOT_MASKED`);
    for (const [key, value] of Object.entries(prepared)) {
      // Phase 17.1 (17.1-09): a risk being prepared lists no decision and offers no act.
      if (["decisions", "viewerActs"].includes(key)) assert.deepEqual(value, [], `${label}_MASK_DISCLOSED_${key}`);
      else if (!["documentId", "riskNumber", "beingPrepared"].includes(key)) assert.equal(value, null, `${label}_MASK_DISCLOSED_${key}`);
    }
    const text = JSON.stringify(items);
    for (const marker of ["Analyst working note", "Analyst escalation", "aiProvenance", "proposalKey", "withdrawal"]) {
      assert.equal(text.includes(marker), false, `${label}_RISKS_DISCLOSED_${marker}`);
    }

    const owned = await readJson(h, identity, controlsPath(riskIds[0]));
    assert.equal(owned.status, 200, `${label}_CONTROLS`);
    assert.deepEqual((owned.body.data as Json[]).map((implementation) => implementation.documentId), [ownerImplementation], `${label}_CONTROLS_NOT_THE_RISKS`);
    const masked = await readJson(h, identity, controlsPath(riskIds[1]));
    assert.equal(masked.status, 200, `${label}_MASKED_CONTROLS`);
    assert.deepEqual(masked.body.data, [], `${label}_MASKED_RISK_CONTROLS_DISCLOSED`);
    await assertRouteRefused(h, identity, controlsPath(withdrawnId), "CSRM Risk was not found.", assessmentId, everyRisk, `${label}_WITHDRAWN_CONTROLS`);
  }
  await assertRouteRefused(h, h.identities.riskOwner, controlsPath("missing-risk-document-id"), "CSRM Risk was not found.", assessmentId, everyRisk, "MISSING_RISK_CONTROLS");

  // Maya reads neither route after the gate; the analyst keeps the analyst list, withdrawn Risks' controls included.
  await assertRouteRefused(h, h.identities.otherRequestor, risksPath, "CSRM assessment was not found.", assessmentId, everyRisk, "MAYA_RISKS_AFTER_GATE");
  await assertRouteRefused(h, h.identities.otherRequestor, controlsPath(riskIds[0]), "CSRM Risk was not found.", assessmentId, everyRisk, "MAYA_CONTROLS_AFTER_GATE");
  const analyst = await readJson(h, h.identities.analyst, risksPath);
  assert.equal(analyst.status, 200, "ANALYST_RISKS");
  for (const item of analyst.body.data as Json[]) assert.equal("beingPrepared" in item, false, "ANALYST_ITEM_IS_A_PARTICIPANT_ITEM");
  assert.equal((await readJson(h, h.identities.analyst, controlsPath(withdrawnId))).status, 200, "ANALYST_WITHDRAWN_CONTROLS");

  // A former owner loses both reads at once.
  await nominate(h, assessmentId, [{ riskId: riskIds[0], ownerId: h.users.owner }]);
  await assertRouteRefused(h, h.identities.riskOwner, risksPath, "CSRM assessment was not found.", assessmentId, everyRisk, "FORMER_OWNER_RISKS");
  await assertRouteRefused(h, h.identities.riskOwner, controlsPath(riskIds[0]), "CSRM Risk was not found.", assessmentId, everyRisk, "FORMER_OWNER_CONTROLS");
});

test("a Risk is being prepared while it holds an unconfirmed AI value or an open AI proposal, and fails closed (D-26)", () => {
  const field = { state: "proposed" as const };
  const envelope = (fields: Json) => ({ schemaVersion: 1, runId: "run-1", proposalKey: "proposal-1", fields, uncitedClaims: [], suggestions: [], adjustments: [] });
  const none = new Set<string>();
  assert.equal(isRiskBeingPrepared({ documentId: "risk-1", aiProvenance: null }, none), false, "NO_AI_MASKED");
  assert.equal(isRiskBeingPrepared({ documentId: "risk-1", aiProvenance: envelope({ riskStatement: field }) }, none), true, "PROPOSED_FIELD_NOT_MASKED");
  assert.equal(isRiskBeingPrepared({ documentId: "risk-1", aiProvenance: envelope({ riskStatement: { state: "accepted" }, treatmentPlan: { state: "edited" } }) }, none), false, "CONFIRMED_FIELDS_MASKED");
  assert.equal(isRiskBeingPrepared({ documentId: "risk-1", aiProvenance: null }, new Set(["risk-1"])), true, "OPEN_PROPOSAL_NOT_MASKED");
  assert.equal(isRiskBeingPrepared({ documentId: "risk-1", aiProvenance: null }, new Set(["risk-2"])), false, "ANOTHER_RISKS_PROPOSAL_MASKED");
  assert.equal(isRiskBeingPrepared({ documentId: "risk-1", aiProvenance: { schemaVersion: 9 } }, none), true, "UNREADABLE_PROVENANCE_NOT_MASKED");
});

/*
 * Task 3 (D-75): the matrix's seventh caller holds the Requestor birthright like any person. These are the successes
 * the matrix does not issue for the risk owner (a create, and the three My exports, which write a log line each).
 */
test("the risk owner holds the Requestor birthright: raises a request of their own and exports their own My lists (D-75)", async () => {
  const h = await harnessPromise;
  const before = await h.countRequestsForUser(h.users.riskOwner);
  const created = await h.request({
    path: "/api/csrm-assessment-requests",
    identity: h.identities.riskOwner,
    init: { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ data: { requestNumber: "PARTICIPANT-RISK-OWNER-001", title: "Risk owner request of their own", requestStatus: "draft" } }) },
  });
  assert.equal(created.status, 200, await created.clone().text());
  assert.equal(await h.countRequestsForUser(h.users.riskOwner), before + 1, "RISK_OWNER_REQUEST_NOT_THEIRS");
  for (const list of ["my_requests", "my_questionnaires", "my_risk_assessments"] as const) {
    const exported = await h.request({ path: `/api/v1/${list}/export?format=csv`, identity: h.identities.riskOwner });
    assert.equal(exported.status, 200, `RISK_OWNER_${list}_EXPORT: ${await exported.clone().text()}`);
    assert.match(exported.headers.get("content-type") ?? "", /csv/u, `RISK_OWNER_${list}_EXPORT_NOT_CSV`);
    const text = await exported.text();
    // The server numbers a new request itself, so the risk owner's own request is found by its title.
    if (list === "my_requests") assert.ok(text.includes("Risk owner request of their own"), "RISK_OWNER_OWN_REQUEST_NOT_EXPORTED");
    assert.equal(text.includes("Participant fixture"), false, `RISK_OWNER_${list}_EXPORTED_ANOTHER_PERSONS_RECORD`);
  }
});

/*
 * Plan 17-08 Task 1 (D-06, D-28; ASSESS-22 criterion 5; SC2, SC5): My risk assessments lists every assessment the viewer
 * takes part in and may read now, for every actor, through one repository over the participant SQL predicate, with the
 * stage, the viewer's parts, owned Risks, the round and whether a response is awaited; its closed filters give exact
 * totals, and the rating summary counts released participations. These tests run after the birthright test above, so
 * the shared participant fixture (gate set, round 1 open, the risk owner's response a draft, Jane's submitted) is
 * seeded only from here on.
 */

/**
 * MyRiskAssessmentSummary's closed keys: AssessmentSummary's but the analyst list's readyToReleaseAndClose, the stage, and
 * the My item's own facts, Phase 17.1's pending acts included (17.1-11).
 */
const MY_RISK_ASSESSMENT_KEYS = [
  "approvalDate", "assessmentNumber", "assessmentStatus", "awaitingYourResponse", "documentId", "generatedBy", "generatedDate",
  "highestResidualRating", "overallRating", "ownRiskCount", "parts", "pendingApproveCount", "pendingDecideCount", "requestTitle",
  "riskCount", "roundNumber", "roundOpenedAt", "stage", "summary", "yourResponseDraft",
  // Phase 17.2 (17.2-07; D-16; ruling 7): the point counts, the open round, the re-decides and the approver's risks.
  "acceptanceRound", "executiveApproverRiskCount", "openContestPointCount", "pendingRedecideCount", "viewerAnsweredPointCount",
] as const;

type ListPage = { status: number; rows: Json[]; total: number | null; body: unknown };

async function myList(h: AuthorizationHttpHarness, identity: string, query = ""): Promise<ListPage> {
  const response = await h.request({ path: `/api/v1/my_risk_assessments?pageSize=100${query ? `&${query}` : ""}`, identity });
  const body = await response.json() as { data?: unknown; meta?: { pagination?: { total?: unknown } } };
  const rows = Array.isArray(body.data) ? body.data as Json[] : [];
  const total = typeof body.meta?.pagination?.total === "number" ? body.meta.pagination.total : null;
  return { status: response.status, rows, total, body };
}

function rowOf(page: ListPage, assessmentId: string): Json | undefined {
  return page.rows.find((row) => row.documentId === assessmentId);
}

/* A legacy assessment (no gate) of a request `requestor` raised, released directly: its Requestor alone lists it. */
async function legacyReleased(h: AuthorizationHttpHarness, label: string, requestor: string): Promise<string> {
  sequence += 1;
  const suffix = `${label}${String(sequence).padStart(2, "0")}`;
  const requestId = await h.createFixtureDocument(REQUEST_UID, { requestNumber: `PARTICIPANT-MY-${suffix}`, title: `My list legacy request ${suffix}`, requestStatus: "under-review", requestor });
  const assessmentId = await h.createFixtureDocument(ASSESSMENT_UID, { assessmentNumber: `ASM-2026-MY${suffix}`, assessmentStatus: "in-review", assessmentRequest: requestId, summary: `My list legacy assessment ${suffix}`, overallRating: "Moderate" });
  await releaseDirectly(h, requestId, assessmentId);
  return assessmentId;
}

test("My risk assessments lists every participation with its part, stage and round, and Maya's never holds Jane's assessment (D-28; SC2, SC5)", async () => {
  const h = await harnessPromise;
  const f = await h.seedParticipantFixtures();
  const legacy = await legacyReleased(h, "JANE", h.users.owner);

  const owner = await myList(h, h.identities.riskOwner);
  assert.equal(owner.status, 200, JSON.stringify(owner.body));
  const ownerRow = rowOf(owner, f.assessment);
  assert.ok(ownerRow, "RISK_OWNER_MISSES_THE_SHARED_ASSESSMENT");
  assert.deepEqual(Object.keys(ownerRow).sort(), [...MY_RISK_ASSESSMENT_KEYS].sort(), "MY_ITEM_KEYS");
  assert.deepEqual({
    stage: ownerRow.stage, parts: ownerRow.parts, ownRiskCount: ownerRow.ownRiskCount, roundNumber: ownerRow.roundNumber,
    awaitingYourResponse: ownerRow.awaitingYourResponse, roundOpenedAt: ownerRow.roundOpenedAt, yourResponseDraft: ownerRow.yourResponseDraft,
  }, {
    // P2 is the risk owner's; the withdrawn P3 they also own is not counted (G-11).
    stage: "released-for-response", parts: ["risk-owner"], ownRiskCount: 1, roundNumber: 1,
    awaitingYourResponse: true, roundOpenedAt: "2026-11-06T01:01:00.000Z", yourResponseDraft: true,
  }, "RISK_OWNER_ROW");
  assert.equal(ownerRow.generatedBy, null, "MY_LIST_NAMES_THE_GENERATOR");
  assert.equal(ownerRow.requestTitle, "Participant fixture request", "MY_LIST_REQUEST_TITLE");
  assert.equal(rowOf(owner, legacy), undefined, "RISK_OWNER_LISTS_JANES_LEGACY_ASSESSMENT");

  const jane = await myList(h, h.identities.owner);
  const janeRow = rowOf(jane, f.assessment);
  assert.ok(janeRow, "JANE_MISSES_THE_SHARED_ASSESSMENT");
  assert.deepEqual({
    stage: janeRow.stage, parts: janeRow.parts, ownRiskCount: janeRow.ownRiskCount, roundNumber: janeRow.roundNumber,
    awaitingYourResponse: janeRow.awaitingYourResponse, roundOpenedAt: janeRow.roundOpenedAt, yourResponseDraft: janeRow.yourResponseDraft,
  }, {
    // Jane raised the request and owns P1; her response is submitted.
    stage: "released-for-response", parts: ["requestor", "risk-owner"], ownRiskCount: 1, roundNumber: 1,
    awaitingYourResponse: false, roundOpenedAt: "2026-11-06T01:01:00.000Z", yourResponseDraft: false,
  }, "JANE_ROW");
  // TS-05: the fixture's responses hold what opening the round writes, each responder's parts at that moment, so Jane's
  // submitted response reads the parts her row reads.
  const rounds = await h.request({ path: `/api/v1/risk_assessments/${f.assessment}/response_rounds`, identity: h.identities.analyst });
  assert.equal(rounds.status, 200, await rounds.clone().text());
  const roundViews = (await rounds.json() as { data: { rounds: Array<{ responses: Json[] }> } }).data.rounds;
  const janeResponse = roundViews.flatMap((round) => round.responses).find((response) => (response.responder as Json | undefined)?.documentId === h.users.owner);
  assert.ok(janeResponse, "JANE_FIXTURE_RESPONSE_NOT_READ");
  assert.deepEqual(janeResponse.parts, janeRow.parts, "JANE_FIXTURE_RESPONSE_PARTS_NOT_WHAT_OPENING_WRITES");
  const legacyRow = rowOf(jane, legacy);
  assert.ok(legacyRow, "JANE_MISSES_HER_LEGACY_RELEASE");
  assert.deepEqual(Object.keys(legacyRow).sort(), [...MY_RISK_ASSESSMENT_KEYS].sort(), "MY_LEGACY_ITEM_KEYS");
  assert.deepEqual({
    stage: legacyRow.stage, parts: legacyRow.parts, ownRiskCount: legacyRow.ownRiskCount, roundNumber: legacyRow.roundNumber,
    awaitingYourResponse: legacyRow.awaitingYourResponse, roundOpenedAt: legacyRow.roundOpenedAt, yourResponseDraft: legacyRow.yourResponseDraft,
  }, {
    stage: "released", parts: ["requestor"], ownRiskCount: 0, roundNumber: null,
    awaitingYourResponse: false, roundOpenedAt: null, yourResponseDraft: false,
  }, "LEGACY_ROW");

  // Maya takes part in neither, at any stage (D-24).
  const maya = await myList(h, h.identities.otherRequestor);
  assert.equal(maya.status, 200);
  assert.equal(rowOf(maya, f.assessment), undefined, "MAYA_LISTS_JANES_SHARED_ASSESSMENT");
  assert.equal(rowOf(maya, legacy), undefined, "MAYA_LISTS_JANES_LEGACY_ASSESSMENT");
  assert.doesNotMatch(JSON.stringify(maya.body), /Participant fixture|My list legacy/u, "MAYA_LIST_DISCLOSED");

  // An owner's list holds the assessment only from the gate: before it, neither the owner nor the Requestor lists it.
  const gated = await participantAssessment(h, "MYGATE");
  for (const [label, identity] of [["OWNER", h.identities.riskOwner], ["REQUESTOR", h.identities.owner], ["MAYA", h.identities.otherRequestor]] as const) {
    assert.equal(rowOf(await myList(h, identity), gated.assessmentId), undefined, `${label}_LISTS_BEFORE_THE_GATE`);
  }
  await openGate(h, gated.assessmentId);
  const shared = rowOf(await myList(h, h.identities.riskOwner), gated.assessmentId);
  assert.ok(shared, "OWNER_MISSES_THE_ASSESSMENT_AFTER_THE_GATE");
  assert.deepEqual([shared.stage, shared.parts, shared.roundNumber, shared.awaitingYourResponse, shared.roundOpenedAt, shared.yourResponseDraft],
    ["with-security-analyst", ["risk-owner"], null, false, null, false], "OWNER_ROW_AFTER_THE_GATE");
  assert.equal(rowOf(await myList(h, h.identities.otherRequestor), gated.assessmentId), undefined, "MAYA_LISTS_AFTER_THE_GATE");
});

test("My risk assessments' part, stage and awaiting filters return exactly their rows with exact totals, and refuse anything else (D-28; T-17-22)", async () => {
  const h = await harnessPromise;
  const f = await h.seedParticipantFixtures();
  const legacy = await legacyReleased(h, "FLT", h.users.owner);

  for (const [label, identity] of [["OWNER", h.identities.riskOwner], ["JANE", h.identities.owner]] as const) {
    const all = await myList(h, identity);
    assert.equal(all.total, all.rows.length, `${label}_TOTAL_NOT_ITS_ROWS`);
    const cases: ReadonlyArray<readonly [string, (row: Json) => boolean]> = [
      ["filters[part]=risk-owner", (row) => (row.parts as string[]).includes("risk-owner")],
      ["filters[part]=requestor", (row) => (row.parts as string[]).includes("requestor")],
      ["filters[stage]=released-for-response", (row) => row.stage === "released-for-response"],
      ["filters[stage]=with-security-analyst", (row) => row.stage === "with-security-analyst"],
      ["filters[stage]=released", (row) => row.stage === "released"],
      ["filters[awaiting]=me", (row) => row.awaitingYourResponse === true],
      ["filters[part]=risk-owner&filters[stage]=released-for-response&filters[awaiting]=me", (row) => (row.parts as string[]).includes("risk-owner") && row.stage === "released-for-response" && row.awaitingYourResponse === true],
    ];
    for (const [query, holds] of cases) {
      const filtered = await myList(h, identity, query);
      assert.equal(filtered.status, 200, `${label}_${query}: ${JSON.stringify(filtered.body)}`);
      const expected = all.rows.filter(holds).map((row) => row.documentId);
      assert.deepEqual(filtered.rows.map((row) => row.documentId), expected, `${label}_${query}_ROWS`);
      assert.equal(filtered.total, expected.length, `${label}_${query}_TOTAL`);
    }
    // A one-row page still counts the whole filtered list.
    const paged = await h.request({ path: "/api/v1/my_risk_assessments?pageSize=1", identity });
    const pagedBody = await paged.json() as { data: unknown[]; meta: { pagination: { total: number } } };
    assert.equal(pagedBody.data.length, Math.min(1, all.rows.length), `${label}_PAGE_SIZE`);
    assert.equal(pagedBody.meta.pagination.total, all.rows.length, `${label}_PAGED_TOTAL`);
  }

  const awaited = await myList(h, h.identities.riskOwner, "filters[awaiting]=me");
  assert.ok(rowOf(awaited, f.assessment), "OWNER_AWAITED_RESPONSE_NOT_LISTED");
  assert.equal(rowOf(await myList(h, h.identities.owner, "filters[awaiting]=me"), f.assessment), undefined, "JANE_SUBMITTED_RESPONSE_LISTED_AS_AWAITED");
  assert.ok(rowOf(await myList(h, h.identities.owner, "filters[part]=requestor"), legacy), "JANE_REQUESTOR_PART_MISSES_LEGACY");
  assert.equal(rowOf(await myList(h, h.identities.owner, "filters[part]=risk-owner"), legacy), undefined, "JANE_RISK_OWNER_PART_LISTS_LEGACY");
  assert.ok(rowOf(await myList(h, h.identities.owner, "filters[part]=risk-owner"), f.assessment), "JANE_RISK_OWNER_PART_MISSES_P1");

  for (const query of [
    // Phase 17.1 (17.1-11) adds awaiting-acceptance, executive-approver, decision and any; these stay refused.
    "filters[stage]=not-shared", "filters[stage]=with-the-business", "filters[part]=peer-approver", "filters[awaiting]=you", "filters[peer]=me",
    "filters[awaiting]=", "filters[unknown]=x", "filters=released", "filters[stage][$eq]=released", "filters[stage]=released&filters[stage]=released-for-response",
  ]) {
    const refused = await h.request({ path: `/api/v1/my_risk_assessments?${query}`, identity: h.identities.riskOwner });
    assert.equal(refused.status, 400, `MY_FILTER_NOT_REFUSED_${query}`);
    assert.doesNotMatch(await refused.text(), /Participant fixture|SQL|stack/u, `MY_FILTER_REFUSAL_DISCLOSED_${query}`);
  }
});

test("Bob's My risk assessments holds only what he takes part in, the rating summary counts released participations, and the analyst list carries the stage (D-06, D-28)", async () => {
  const h = await harnessPromise;
  const f = await h.seedParticipantFixtures();
  sequence += 1;
  const bobRequest = await h.createFixtureDocument(REQUEST_UID, { requestNumber: `PARTICIPANT-MY-BOB-${sequence}`, title: `Bob's own request ${sequence}`, requestStatus: "under-review", requestor: h.users.analyst });
  const bobAssessment = await h.createFixtureDocument(ASSESSMENT_UID, { assessmentNumber: `ASM-2026-MYBOB${String(sequence).padStart(2, "0")}`, assessmentStatus: "in-review", assessmentRequest: bobRequest, summary: "Bob's own assessment", overallRating: "High" });
  await releaseDirectly(h, bobRequest, bobAssessment);

  const bob = await myList(h, h.identities.analyst);
  assert.equal(bob.status, 200, JSON.stringify(bob.body));
  const own = rowOf(bob, bobAssessment);
  assert.ok(own, "BOB_MISSES_HIS_OWN_REQUESTS_ASSESSMENT");
  assert.deepEqual([own.parts, own.stage], [["requestor"], "released"], "BOB_ROW");
  // Bob is the shared assessment's assigned analyst, not a participant: he analyses it, he does not take part in it.
  assert.equal(rowOf(bob, f.assessment), undefined, "BOB_LISTS_AN_ASSESSMENT_HE_ANALYSES");
  for (const row of bob.rows) assert.ok((row.parts as unknown[]).length > 0, `BOB_LISTS_A_NON_PARTICIPATION_${String(row.documentId)}`);

  // The rating summary counts the released participations, and nothing the viewer takes part in before release.
  for (const [label, identity] of [["JANE", h.identities.owner], ["OWNER", h.identities.riskOwner], ["BOB", h.identities.analyst], ["MAYA", h.identities.otherRequestor]] as const) {
    const released = (await myList(h, identity)).rows.filter((row) => row.stage === "released");
    const summary: Record<string, number> = { Low: 0, Moderate: 0, High: 0, Critical: 0, total: released.length };
    for (const row of released) if (typeof row.overallRating === "string" && row.overallRating in summary) summary[row.overallRating] += 1;
    const rating = await h.request({ path: "/api/v1/my_risk_assessments/rating_summary", identity });
    assert.equal(rating.status, 200, `${label}_RATING_SUMMARY`);
    assert.deepEqual((await rating.json() as { data: unknown }).data, summary, `${label}_RATING_SUMMARY_NOT_THE_RELEASED_PARTICIPATIONS`);
  }

  // The analyst list's items carry the stage (D-06).
  const analyst = await h.request({ path: "/api/v1/risk_assessments?q=ASM-2026-PART01&pageSize=100", identity: h.identities.analyst });
  assert.equal(analyst.status, 200);
  const analystRows = (await analyst.json() as { data: Json[] }).data;
  const analystRow = analystRows.find((row) => row.documentId === f.assessment);
  assert.ok(analystRow, "ANALYST_LIST_MISSES_THE_SHARED_ASSESSMENT");
  assert.equal(analystRow.stage, "released-for-response", "ANALYST_LIST_STAGE");
  const bobOwn = await h.request({ path: `/api/v1/risk_assessments?q=${encodeURIComponent(String(own.assessmentNumber))}`, identity: h.identities.analyst });
  assert.equal(((await bobOwn.json() as { data: Json[] }).data.find((row) => row.documentId === bobAssessment) ?? {}).stage, "released", "ANALYST_LIST_RELEASED_STAGE");
});

test("a My item names its highest residual rating only once released, so a Risk being prepared never shows its proposed rating (BA-02; D-26)", async () => {
  const h = await harnessPromise;
  const gated = await participantAssessment(h, "MYRATING");
  for (const riskId of gated.riskIds) await h.updateFixtureDocument(RISK_UID, riskId, { residualRating: "Moderate" });
  // Between rounds an accepted AI suggestion can hold a proposed Critical residual rating; the Risks read masks it.
  await h.updateFixtureDocument(RISK_UID, gated.riskIds[1], { residualRating: "Critical" });
  await openGate(h, gated.assessmentId);
  for (const identity of [h.identities.riskOwner, h.identities.owner]) {
    const row = rowOf(await myList(h, identity), gated.assessmentId);
    assert.ok(row, `ROW_MISSING_${identity}`);
    assert.equal(row.stage, "with-security-analyst");
    assert.equal(row.highestResidualRating, null, `UNRELEASED_RATING_SHOWN_${identity}`);
  }
  // Once released, the rating is the assessment's own, as the list and the export show it.
  await releaseDirectly(h, gated.requestId, gated.assessmentId);
  const released = rowOf(await myList(h, h.identities.riskOwner), gated.assessmentId);
  assert.deepEqual([released?.stage, released?.highestResidualRating], ["released", "Critical"], "RELEASED_RATING");
});

/*
 * UL-01, the pilot's revised fix (2026-11-08): Home's rating chips open /app/assessments?overallRating={rating}, whose
 * total must equal the chip's figure (X-10). The figure counts released participations only, and a participant never
 * reads a rating before release (BA-02, UL-11), so the My overall rating filter matches released assessments only: an
 * unreleased participation whose stored rating matches is neither listed, nor counted, nor exported under it.
 */
test("My risk assessments' overall rating filter matches released participations only, in the list, its total and the export, and each rating's count is its filtered total (UL-01)", async () => {
  const h = await harnessPromise;
  const unreleased = await participantAssessment(h, "MYOVRU");
  const released = await participantAssessment(h, "MYOVRR");
  for (const { assessmentId } of [unreleased, released]) {
    await h.updateFixtureDocument(ASSESSMENT_UID, assessmentId, { overallRating: "Critical" });
    await openGate(h, assessmentId);
  }
  await releaseDirectly(h, released.requestId, released.assessmentId);
  const numberOf = async (assessmentId: string) => String((await h.getAssessment(assessmentId))?.assessmentNumber ?? "");
  const unreleasedNumber = await numberOf(unreleased.assessmentId);
  const releasedNumber = await numberOf(released.assessmentId);
  assert.ok(unreleasedNumber && releasedNumber && unreleasedNumber !== releasedNumber, "UL01_FIXTURE_NUMBERS");

  for (const [label, identity] of [["OWNER", h.identities.riskOwner], ["JANE", h.identities.owner]] as const) {
    // Both are the viewer's participations: the unfiltered list holds the unreleased one at its stage.
    const all = await myList(h, identity);
    assert.equal(rowOf(all, unreleased.assessmentId)?.stage, "with-security-analyst", `${label}_UNRELEASED_NOT_A_PARTICIPATION`);
    assert.equal(rowOf(all, released.assessmentId)?.stage, "released", `${label}_RELEASED_NOT_A_PARTICIPATION`);

    const critical = await myList(h, identity, "overallRating=Critical");
    assert.equal(critical.status, 200, `${label}_CRITICAL: ${JSON.stringify(critical.body)}`);
    assert.ok(rowOf(critical, released.assessmentId), `${label}_RELEASED_CRITICAL_NOT_LISTED`);
    assert.equal(rowOf(critical, unreleased.assessmentId), undefined, `${label}_UNRELEASED_CRITICAL_LISTED`);
    assert.deepEqual(critical.rows.filter((row) => row.stage !== "released").map((row) => row.documentId), [], `${label}_RATING_FILTER_LISTS_AN_UNRELEASED_ROW`);
    assert.equal(critical.total, critical.rows.length, `${label}_RATING_FILTER_TOTAL_COUNTS_AN_UNRELEASED_ROW`);

    const exported = await h.request({ path: "/api/v1/my_risk_assessments/export?format=csv&overallRating=Critical", identity });
    assert.equal(exported.status, 200, `${label}_EXPORT: ${await exported.clone().text()}`);
    const text = await exported.text();
    assert.ok(text.includes(releasedNumber), `${label}_RELEASED_CRITICAL_NOT_EXPORTED`);
    assert.equal(text.includes(unreleasedNumber), false, `${label}_UNRELEASED_CRITICAL_EXPORTED`);
  }

  // Each rating's figure on Home is its filtered list's total, for every viewer (X-10).
  for (const [label, identity] of [["JANE", h.identities.owner], ["OWNER", h.identities.riskOwner], ["BOB", h.identities.analyst], ["MAYA", h.identities.otherRequestor]] as const) {
    const response = await h.request({ path: "/api/v1/my_risk_assessments/rating_summary", identity });
    assert.equal(response.status, 200, `${label}_RATING_SUMMARY`);
    const summary = (await response.json() as { data: Record<string, number> }).data;
    for (const rating of ["Low", "Moderate", "High", "Critical"] as const) {
      const filtered = await myList(h, identity, `overallRating=${rating}`);
      assert.equal(filtered.status, 200, `${label}_${rating}_LIST`);
      assert.equal(filtered.total, summary[rating], `${label}_${rating}_COUNT_NOT_THE_FILTERED_TOTAL`);
    }
  }
});
