import assert from "node:assert/strict";
import path from "node:path";
import test, { after } from "node:test";

import type { StageFacts, RequestStage } from "../src/csrm/stage-history/stage-derivation";
import { releaseThroughAcceptance, startAuthorizationHttpHarness, stageRows, type AuthorizationHttpHarness, type StageRow } from "./helpers/strapi-http-harness";

/*
 * Phase 21 (D-05, D-06, D-10, D-11, D-28; docs/contract-gaps/phase-21-stage-history.md, "The Recorder, the Acts and the
 * Lock Order"): the stage history as an oracle. Each path drives one request through the acts that move it, and after
 * every step the request's latest stage row equals deriveRequestStage over its facts as the running instance loads them
 * (loadStageFacts, from the mounted dist build). Every response and acceptance round's episode starts at its round's
 * openedAt and ends at its closedAt, the released row stands at approvalDate, and the participation gate is set exactly
 * when the assessment has a round. Each path lives on its own records.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const strapiDir = path.resolve(__dirname, "..", "..", "..");

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const RISK_UID = "api::csrm-risk.csrm-risk";
const ROUND_UID = "api::csrm-assessment-round.csrm-assessment-round";

type Harness = AuthorizationHttpHarness;
type Json = Record<string, unknown>;
type StoredRound = { documentId: string; kind: string; number: number; openedAt: string; closedAt: string | null };

/* The instance's own stage modules, loaded from its dist build as it loads them. */
function stageModules(): {
  loadStageFacts: (strapi: unknown, requestDocumentId: string) => Promise<StageFacts | null>;
  deriveRequestStage: (facts: StageFacts) => RequestStage | null;
} {
  const facts = require(path.join(strapiDir, "dist", "src", "csrm", "stage-history", "stage-facts.js")) as { loadStageFacts: (strapi: unknown, id: string) => Promise<StageFacts | null> };
  const derivation = require(path.join(strapiDir, "dist", "src", "csrm", "stage-history", "stage-derivation.js")) as { deriveRequestStage: (facts: StageFacts) => RequestStage | null };
  return { loadStageFacts: facts.loadStageFacts, deriveRequestStage: derivation.deriveRequestStage };
}

let sequence = 0;
function nextNumber(): string {
  sequence += 1;
  return String(sequence).padStart(3, "0");
}

function json(method: string, body?: unknown): RequestInit {
  return body === undefined ? { method } : { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}

async function act(h: Harness, identity: string, method: string, pathname: string, body: unknown, status: number, label: string): Promise<Json | null> {
  const response = await h.request({ path: pathname, identity, init: json(method, body) });
  const text = await response.text();
  assert.equal(response.status, status, `${label}: ${response.status} ${text.slice(0, 600)}`);
  return text ? (JSON.parse(text) as { data?: Json | null }).data ?? null : null;
}

function instantOf(value: unknown): number {
  const at = Date.parse(String(value));
  assert.ok(Number.isFinite(at), `NOT_AN_INSTANT_${String(value)}`);
  return at;
}

/** Every round of the assessment, oldest first by kind and number. */
async function roundsOf(h: Harness, assessmentId: string | null): Promise<StoredRound[]> {
  if (assessmentId === null) return [];
  const rows = await h.withBackendFixture(async (backend) => (backend as unknown as {
    documents: (uid: string) => { findMany: (query: Json) => Promise<Json[]> };
  }).documents(ROUND_UID).findMany({ filters: { assessment: { documentId: { $eq: assessmentId } } }, sort: ["kind:asc", "number:asc"] }));
  return rows.map((row) => ({
    documentId: String(row.documentId), kind: String(row.kind), number: Number(row.number),
    openedAt: new Date(String(row.openedAt)).toISOString(),
    closedAt: row.closedAt === null || row.closedAt === undefined ? null : new Date(String(row.closedAt)).toISOString(),
  }));
}

async function assessmentOf(h: Harness, requestId: string): Promise<string | null> {
  const request = await h.withBackendFixture(async (backend) => (backend as unknown as {
    documents: (uid: string) => { findOne: (query: Json) => Promise<Json | null> };
  }).documents(REQUEST_UID).findOne({ documentId: requestId, populate: { assessment: { fields: ["documentId"] } } }));
  const assessment = request?.assessment as Json | null | undefined;
  return typeof assessment?.documentId === "string" ? assessment.documentId : null;
}

/**
 * The oracle after one step: the latest row's stage is deriveRequestStage over the loaded facts, the rows are numbered
 * 1 to n, and the gate is set exactly when the assessment has a round. `unrecorded` names a step after which the request
 * has no row yet (a seeded record whose first act writes none, D-08), where the facts must derive that stage instead.
 */
async function oracle(h: Harness, requestId: string, label: string, unrecorded?: RequestStage): Promise<StageRow[]> {
  const { loadStageFacts, deriveRequestStage } = stageModules();
  const facts = await h.withBackendFixture((backend) => loadStageFacts(backend, requestId));
  assert.ok(facts, `${label}_NO_FACTS`);
  const derived = deriveRequestStage(facts);
  const rows = await stageRows(h, requestId);
  assert.deepEqual(rows.map((row) => row.sequence), rows.map((_, index) => index + 1), `${label}_SEQUENCE`);
  if (rows.length === 0) {
    assert.ok(unrecorded !== undefined, `${label}_NO_ROW`);
    assert.equal(derived, unrecorded, `${label}_UNRECORDED_STAGE`);
  } else {
    assert.equal(rows[rows.length - 1].stage, derived, `${label}_ORACLE`);
  }
  const rounds = await roundsOf(h, await assessmentOf(h, requestId));
  assert.equal(facts.gateSetAt !== null, rounds.length > 0, `${label}_GATE_IS_ANY_ROUND`);
  return rows;
}

/** D-05, D-10: each round's episode starts at its opening row, at openedAt, and ends at the next row, at closedAt. */
function assertEpisodesEqualRounds(rows: readonly StageRow[], rounds: readonly StoredRound[], label: string): void {
  for (const round of rounds) {
    const opening = rows.findIndex((row) => row.round === round.documentId && (row.stage === "response" || row.stage === "acceptance"));
    assert.ok(opening >= 0, `${label}_NO_EPISODE_${round.kind}_${round.number}`);
    assert.equal(rows[opening].stage, round.kind, `${label}_EPISODE_STAGE_${round.kind}_${round.number}`);
    assert.equal(rows[opening].enteredAt, round.openedAt, `${label}_EPISODE_START_${round.kind}_${round.number}`);
    assert.ok(round.closedAt !== null, `${label}_ROUND_OPEN_${round.kind}_${round.number}`);
    const closing = rows[opening + 1];
    assert.ok(closing, `${label}_EPISODE_NOT_ENDED_${round.kind}_${round.number}`);
    assert.equal(closing.round, round.documentId, `${label}_EPISODE_END_ROUND_${round.kind}_${round.number}`);
    assert.equal(closing.enteredAt, round.closedAt, `${label}_EPISODE_END_${round.kind}_${round.number}`);
  }
}

const questionnairePath = (questionnaireId: string, name: string) => `/api/v1/questionnaires/${encodeURIComponent(questionnaireId)}/${name}`;
const assessmentPath = (assessmentId: string) => `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}`;

test("oracle: a submission, its return to draft and resubmission, a release, its return to review and re-release, and the answers submitted, returned and submitted again (D-06, D-28)", async () => {
  const h = await harnessPromise;
  const number = nextNumber();
  const requestId = await h.createAssessmentRequestFixture({ requestNumber: `STAGE-ORACLE-${number}`, title: `Stage oracle front ${number}`, requestStatus: "draft", requestor: "owner" });
  const submit = () => act(h, h.identities.owner, "PUT", `/api/csrm-assessment-requests/${requestId}`, { data: { requestStatus: "submitted" } }, 200, "SUBMIT");
  await submit();
  await oracle(h, requestId, "SUBMITTED");
  await act(h, h.identities.owner, "POST", `/api/v1/assessment_requests/${requestId}/revert_to_draft`, { reason: "Clarify the business impact." }, 200, "RETURN_TO_DRAFT");
  await oracle(h, requestId, "RETURNED_TO_DRAFT");
  await submit();
  await oracle(h, requestId, "RESUBMITTED");

  const { questionnaire } = await h.createQuestionnaireLifecycleFixture({ requestDocumentId: requestId, released: false, answerState: "draft" });
  await oracle(h, requestId, "QUESTIONNAIRE_WRITTEN");
  await act(h, h.identities.analyst, "POST", questionnairePath(questionnaire, "release"), undefined, 200, "RELEASE");
  await oracle(h, requestId, "RELEASED");
  await act(h, h.identities.analyst, "POST", questionnairePath(questionnaire, "return_to_review"), { reason: "Ask about the processor." }, 200, "RETURN_TO_REVIEW");
  await oracle(h, requestId, "RETURNED_TO_REVIEW");
  await act(h, h.identities.analyst, "POST", questionnairePath(questionnaire, "release"), undefined, 200, "RE_RELEASE");
  await oracle(h, requestId, "RE_RELEASED");
  await act(h, h.identities.owner, "POST", questionnairePath(questionnaire, "submit"), undefined, 200, "ANSWERS_SUBMITTED");
  await oracle(h, requestId, "ANSWERS_SUBMITTED");
  await act(h, h.identities.owner, "POST", questionnairePath(questionnaire, "revert_to_draft"), { reason: "Correct the answer." }, 200, "ANSWERS_RETURNED");
  await oracle(h, requestId, "ANSWERS_RETURNED");
  await act(h, h.identities.owner, "POST", questionnairePath(questionnaire, "submit"), undefined, 200, "ANSWERS_RESUBMITTED");
  const rows = await oracle(h, requestId, "ANSWERS_RESUBMITTED");
  assert.deepEqual(rows.map((row) => row.stage), [
    "intake", "returned-to-draft", "intake", "questionnaire", "intake", "questionnaire", "drafting", "questionnaire", "drafting",
  ], "THE_FRONT_HISTORY");
});

test("oracle: the draft persist after the answers were returned while the job ran (ruling 10; F-B10)", async () => {
  const h = await harnessPromise;
  const { requestId, questionnaireId } = await h.seedUatALikeRequest(`STAGE-ORACLE-PERSIST-${nextNumber()}`);
  await oracle(h, requestId, "SEEDED", "drafting");
  await h.withAssessmentDraftProviderOutput(async (proposal) => {
    await act(h, h.identities.owner, "POST", questionnairePath(questionnaireId, "revert_to_draft"), { reason: "Correct the payment file answer." }, 200, "RETURN_WHILE_DRAFTING");
    await oracle(h, requestId, "RETURNED_WHILE_DRAFTING");
    return proposal;
  }, () => h.runAssessmentDraftJobFixture(questionnaireId, h.users.analyst));
  const rows = await oracle(h, requestId, "PERSISTED");
  assert.deepEqual(rows.map((row) => [row.stage, row.cause]), [["questionnaire", "answers-returned-to-draft"], ["drafting", "assessment-drafted"]], "THE_PERSIST_HISTORY");
});

test("oracle: a draft, a response round opened and closed, then submitted, decided and released and closed; each round's episode equals the round and the released row stands at approvalDate (D-05, D-10, D-11)", async () => {
  const h = await harnessPromise;
  const { requestId, questionnaireId } = await h.seedUatALikeRequest(`STAGE-ORACLE-ROUNDS-${nextNumber()}`);
  const { assessmentId } = await h.runAssessmentDraftJobFixture(questionnaireId, h.users.analyst);
  await oracle(h, requestId, "DRAFTED", "drafting");
  await h.updateFixtureDocument(REQUEST_UID, requestId, { assignedAnalyst: h.users.analyst, assignedBy: h.users.analyst, assignedAt: new Date().toISOString() });
  await h.setRequestStatusFixture(requestId, "under-review");
  const assessment = await h.getAssessment(assessmentId);
  const riskIds = ((assessment?.risks as Json[] | undefined) ?? []).map((risk) => String(risk.documentId));
  assert.ok(riskIds.length >= 2, "TWO_RISKS");
  await h.updateFixtureDocument(ASSESSMENT_UID, assessmentId, {
    assessmentStatus: "in-review", reviewedBy: h.users.analyst, aiProvenance: null,
    summary: "Payroll changes are reviewed before each pay run.", overallRating: "High", overallRiskRationale: "Material payroll exposure remains.",
  });
  for (const [index, riskId] of riskIds.entries()) {
    await h.updateFixtureDocument(RISK_UID, riskId, {
      aiProvenance: null, riskStatement: `Unsigned payment file ${index + 1} could be altered before the pay run.`,
      inherentLikelihood: "Likely", highestInherentConsequence: "Major", inherentRating: "High",
      residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRating: "Moderate",
      treatmentAction: "Accept", targetDate: "2027-08-30", riskOwner: index === 0 ? h.users.riskOwner : h.users.owner,
    });
  }
  await oracle(h, requestId, "READY", "drafting");

  await act(h, h.identities.analyst, "POST", `${assessmentPath(assessmentId)}/response_rounds`, {}, 201, "OPEN_RESPONSE");
  await oracle(h, requestId, "RESPONSE_OPEN");
  await act(h, h.identities.analyst, "POST", `${assessmentPath(assessmentId)}/response_rounds/1/close`, {}, 200, "CLOSE_RESPONSE");
  await oracle(h, requestId, "RESPONSE_CLOSED");

  for (const riskId of riskIds) await h.updateFixtureDocument(RISK_UID, riskId, { treatmentPlan: "Accept the residual risk within appetite." });
  await h.setReviewFactsFixture(assessmentId, { reviewedByDocumentId: h.users.analyst, reviewedAt: new Date().toISOString() });
  const released = await releaseThroughAcceptance(h, {
    assessmentDocumentId: assessmentId,
    analyst: h.identities.analyst,
    deciders: [{ identity: h.identities.riskOwner, documentId: h.users.riskOwner }, { identity: h.identities.owner, documentId: h.users.owner }],
  });
  const rows = await oracle(h, requestId, "RELEASED");
  assert.deepEqual(rows.map((row) => row.stage), ["response", "rework", "acceptance", "released"], "THE_ROUNDS_HISTORY");
  const rounds = await roundsOf(h, assessmentId);
  assert.deepEqual(rounds.map((round) => [round.kind, round.number]), [["acceptance", 1], ["response", 1]], "THE_ROUNDS");
  assertEpisodesEqualRounds(rows, rounds, "ROUNDS");
  assert.equal(instantOf(rows[3].enteredAt), instantOf(released.approvalDate), "RELEASED_AT_APPROVAL_DATE");
});

/* An assessment of its own on Jane's request, reviewed and ready to submit, its two Moderate Risks owned by the risk owner. */
async function readyForAcceptance(h: Harness): Promise<{ requestId: string; assessmentId: string; riskIds: string[] }> {
  const number = nextNumber();
  const requestId = await h.createFixtureDocument(REQUEST_UID, {
    requestNumber: `REQ-STAGE-ORACLE-${number}`, title: `Stage oracle acceptance ${number}`, requestStatus: "under-review",
    requestor: h.users.owner, assignedAnalyst: h.users.analyst,
  });
  const assessmentId = await h.createFixtureDocument(ASSESSMENT_UID, {
    assessmentNumber: `ASM-2026-ORC${number}`, assessmentStatus: "in-review", assessmentRequest: requestId,
    summary: "The stage oracle fixture's summary", overallRating: "Moderate", overallRiskRationale: "Two moderate risks, within appetite",
    reviewedBy: h.users.analyst, reviewedAt: "2026-11-09T00:00:00.000Z",
  });
  const riskIds: string[] = [];
  for (let index = 0; index < 2; index += 1) {
    riskIds.push(await h.createRiskRegisterFixture(assessmentId, {
      riskNumber: `RSK-ORC-${number}-${index + 1}`, riskStatement: `Stage oracle fixture risk ${number}-${index + 1}`,
      issueStatement: `Issue ${index + 1}`, residualRatingRationale: `Residual rationale ${index + 1}`,
      inherentLikelihood: "Likely", highestInherentConsequence: "Major", inherentRating: "High",
      residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRating: "Moderate",
      riskOwner: h.users.riskOwner, treatmentAction: "Accept", treatmentPlan: `Accept the residual risk within appetite (${index + 1}).`,
    }));
  }
  return { requestId, assessmentId, riskIds };
}

test("oracle: Submit final assessment, its recall, the resubmission and release and close (D-05, D-11)", async () => {
  const h = await harnessPromise;
  const fixture = await readyForAcceptance(h);
  await oracle(h, fixture.requestId, "READY", "drafting");
  await act(h, h.identities.analyst, "POST", `${assessmentPath(fixture.assessmentId)}/acceptance_rounds`, {}, 201, "SUBMIT");
  await oracle(h, fixture.requestId, "SUBMITTED");
  await act(h, h.identities.analyst, "POST", `${assessmentPath(fixture.assessmentId)}/acceptance_rounds/1/recall`, { reason: "A risk needs another look." }, 200, "RECALL");
  await oracle(h, fixture.requestId, "RECALLED");
  const released = await releaseThroughAcceptance(h, {
    assessmentDocumentId: fixture.assessmentId,
    analyst: h.identities.analyst,
    deciders: [{ identity: h.identities.riskOwner, documentId: h.users.riskOwner }],
  });
  const rows = await oracle(h, fixture.requestId, "RELEASED");
  assert.deepEqual(rows.map((row) => [row.stage, row.cause]), [
    ["acceptance", "final-assessment-submitted"], ["rework", "acceptance-round-recalled"],
    ["acceptance", "final-assessment-submitted"], ["released", "released-and-closed"],
  ], "THE_RECALL_HISTORY");
  const rounds = await roundsOf(h, fixture.assessmentId);
  assert.equal(rounds.length, 2, "TWO_ROUNDS");
  assertEpisodesEqualRounds(rows, rounds, "RECALL");
  assert.equal(rows[3].round, rounds[1].documentId, "RELEASED_WITH_THE_COMPLETED_ROUND");
  assert.equal(instantOf(rows[3].enteredAt), instantOf(released.approvalDate), "RELEASED_AT_APPROVAL_DATE");
});

test("oracle: Submit final assessment and Riley's send back (D-05, D-10)", async () => {
  const h = await harnessPromise;
  const fixture = await readyForAcceptance(h);
  await act(h, h.identities.analyst, "POST", `${assessmentPath(fixture.assessmentId)}/acceptance_rounds`, {}, 201, "SUBMIT");
  await oracle(h, fixture.requestId, "SUBMITTED");
  await act(h, h.identities.riskOwner, "POST", `${assessmentPath(fixture.assessmentId)}/contest_points`, {
    roundNumber: 1, target: { kind: "risk-field", riskId: fixture.riskIds[0], field: "treatmentPlan" }, reason: "Payroll Operations must own the plan.",
  }, 201, "RAISE");
  await oracle(h, fixture.requestId, "POINT_RAISED");
  await act(h, h.identities.riskOwner, "POST", `${assessmentPath(fixture.assessmentId)}/acceptance_rounds/1/return`, { message: "Point 1 needs the plan owner changed." }, 200, "SEND_BACK");
  const rows = await oracle(h, fixture.requestId, "SENT_BACK");
  assert.deepEqual(rows.map((row) => [row.stage, row.cause, row.enteredBy]), [
    ["acceptance", "final-assessment-submitted", h.users.analyst], ["rework", "acceptance-round-returned", h.users.riskOwner],
  ], "THE_SEND_BACK_HISTORY");
  assertEpisodesEqualRounds(rows, await roundsOf(h, fixture.assessmentId), "SEND_BACK");
});
