import assert from "node:assert/strict";
import test, { after } from "node:test";

import { STAGE_CAUSE_ACTS, STAGE_CAUSES } from "../src/csrm/stage-history/stage-causes";
import { releaseThroughAcceptance, startAuthorizationHttpHarness, stageRows, type AuthorizationHttpHarness, type StageRow } from "./helpers/strapi-http-harness";

/*
 * Phase 21 (D-05, D-07, D-10, D-11, D-28; ruling 9, ruling 10; docs/contract-gaps/phase-21-stage-history.md, "The
 * Recorder, the Acts and the Lock Order"): every act that can change a request's stage records it, through the one
 * recorder, inside its own transaction and at its own instant. Each case drives one act through the API (the draft
 * persist through the harness's job fixture) and finds exactly the row that act's cause names; a refused or failed act
 * writes none. Every case lives on its own records, found by their own numbers.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

type Harness = AuthorizationHttpHarness;
type Json = Record<string, unknown>;
type Reply = { status: number; text: string; data: Json | null };

/** The causes a case below drove through its act; the coverage case compares them with STAGE_CAUSES. */
const casesRun = new Set<string>();

let sequence = 0;
function nextNumber(): string {
  sequence += 1;
  return String(sequence).padStart(3, "0");
}

function json(method: string, body?: unknown): RequestInit {
  return body === undefined ? { method } : { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}

async function call(h: Harness, identity: string, method: string, path: string, body?: unknown): Promise<Reply> {
  const response = await h.request({ path, identity, init: json(method, body) });
  const text = await response.text();
  let data: Json | null = null;
  try {
    data = text ? (JSON.parse(text) as { data?: Json | null }).data ?? null : null;
  } catch {
    data = null;
  }
  return { status: response.status, text, data };
}

function expectStatus(reply: Reply, status: number, label: string): void {
  assert.equal(reply.status, status, `${label}: ${reply.status} ${reply.text.slice(0, 600)}`);
}

function instantOf(value: unknown): number {
  const at = Date.parse(String(value));
  assert.ok(Number.isFinite(at), `NOT_AN_INSTANT_${String(value)}`);
  return at;
}

function shape(row: StageRow): Json {
  return { stage: row.stage, cause: row.cause, sequence: row.sequence, enteredBy: row.enteredBy, round: row.round };
}

/** A draft of Jane's, submitted by her through the request PUT: its first row is intake (21-03's act 1). */
async function janeSubmitted(h: Harness, label: string): Promise<string> {
  const number = nextNumber();
  const requestId = await h.createAssessmentRequestFixture({
    requestNumber: `STAGE-ACTS-${number}`,
    title: `Stage acts ${label} ${number}`,
    requestStatus: "draft",
    requestor: "owner",
  });
  expectStatus(await call(h, h.identities.owner, "PUT", `/api/csrm-assessment-requests/${requestId}`, { data: { requestStatus: "submitted" } }), 200, "JANE_SUBMITS");
  return requestId;
}

const questionnairePath = (questionnaireId: string, act: string) => `/api/v1/questionnaires/${encodeURIComponent(questionnaireId)}/${act}`;

async function release(h: Harness, identity: string, questionnaireId: string): Promise<Reply> {
  return call(h, identity, "POST", questionnairePath(questionnaireId, "release"));
}

async function returnToReview(h: Harness, questionnaireId: string): Promise<Reply> {
  return call(h, h.identities.analyst, "POST", questionnairePath(questionnaireId, "return_to_review"), { reason: "Ask about the payroll processor." });
}

/** The governance log's newest event, as stored. */
async function newestGovernanceEvent(h: Harness, questionnaireId: string): Promise<Json> {
  const questionnaire = await h.getQuestionnaire(questionnaireId);
  const log = Array.isArray(questionnaire?.governanceLog) ? questionnaire.governanceLog as Json[] : [];
  assert.ok(log.length > 0, "NO_GOVERNANCE_EVENT");
  return log[log.length - 1];
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Acts 3 and 4: the questionnaire's release and its return to review (F-I2: the request row, then the questionnaire row)
 * ------------------------------------------------------------------------------------------------------------------- */

test("Bob's release records the request's entry to the questionnaire stage at releasedAt; his return to review records intake and a re-release the questionnaire again (D-07)", async () => {
  const h = await harnessPromise;
  const requestId = await janeSubmitted(h, "released");
  const { questionnaire } = await h.createQuestionnaireLifecycleFixture({ requestDocumentId: requestId, released: false, answerState: "draft" });
  assert.deepEqual((await stageRows(h, requestId)).map(shape), [
    { stage: "intake", cause: "request-submitted", sequence: 1, enteredBy: h.users.owner, round: null },
  ], "SUBMITTED_ONLY");

  expectStatus(await release(h, h.identities.analyst, questionnaire), 200, "RELEASE");
  const released = await h.getQuestionnaire(questionnaire);
  let rows = await stageRows(h, requestId);
  assert.equal(rows.length, 2, "RELEASE_WRITES_ONE_ROW");
  assert.deepEqual(shape(rows[1]), { stage: "questionnaire", cause: "questionnaire-released", sequence: 2, enteredBy: h.users.analyst, round: null });
  assert.equal(instantOf(rows[1].enteredAt), instantOf(released?.releasedAt), "RELEASED_AT");
  casesRun.add("questionnaire-released");

  expectStatus(await returnToReview(h, questionnaire), 200, "RETURN_TO_REVIEW");
  const returned = await newestGovernanceEvent(h, questionnaire);
  assert.equal(returned.kind, "returned-to-review", "RETURN_EVENT");
  rows = await stageRows(h, requestId);
  assert.equal(rows.length, 3, "RETURN_WRITES_ONE_ROW");
  assert.deepEqual(shape(rows[2]), { stage: "intake", cause: "questionnaire-returned-to-review", sequence: 3, enteredBy: h.users.analyst, round: null });
  assert.equal(instantOf(rows[2].enteredAt), instantOf(returned.at), "RETURNED_AT");
  casesRun.add("questionnaire-returned-to-review");

  expectStatus(await release(h, h.identities.analyst, questionnaire), 200, "RE_RELEASE");
  rows = await stageRows(h, requestId);
  assert.deepEqual(rows.map((row) => [row.sequence, row.stage, row.cause]), [
    [1, "intake", "request-submitted"],
    [2, "questionnaire", "questionnaire-released"],
    [3, "intake", "questionnaire-returned-to-review"],
    [4, "questionnaire", "questionnaire-released"],
  ], "THE_HISTORY");
  assert.equal(instantOf(rows[3].enteredAt), instantOf((await h.getQuestionnaire(questionnaire))?.releasedAt), "RE_RELEASED_AT");
});

test("a release raced against a regeneration of the same request completes both without deadlock, and the history ends at the stage the facts say (D-07; 21-RESEARCH Pitfall 2; T-21-11)", async () => {
  const h = await harnessPromise;
  const number = nextNumber();
  const requestId = await h.createAssessmentRequestFixture({
    requestNumber: `STAGE-ACTS-${number}`, title: `Stage acts race ${number}`, requestStatus: "submitted",
    submittedDate: "2026-09-01T00:00:00.000Z", requestor: "owner",
  });
  const { questionnaireId } = await h.runQuestionnaireGenerationJobFixture(requestId, h.users.analyst);
  const [released, replaced] = await Promise.all([
    release(h, h.identities.analyst, questionnaireId),
    h.replaceQuestionnaireFixture(requestId),
  ]);
  assert.ok(released.status === 200 || released.status === 409, `RACED_RELEASE: ${released.status} ${released.text.slice(0, 400)}`);
  assert.ok(replaced.status === "completed" || typeof replaced.failureCode === "string", "RACED_REPLACEMENT");
  const questionnaire = await h.getQuestionnaire(questionnaireId);
  const rows = await stageRows(h, requestId);
  if (questionnaire?.releasedAt) {
    assert.deepEqual(rows.map((row) => [row.sequence, row.stage, row.cause]), [[1, "questionnaire", "questionnaire-released"]], "RACED_RELEASE_ROW");
  } else {
    assert.deepEqual(rows, [], "NO_RELEASE_NO_ROW");
  }
});

test("Maya's release is refused 403 and writes no row (D-07)", async () => {
  const h = await harnessPromise;
  const requestId = await janeSubmitted(h, "refused release");
  const { questionnaire } = await h.createQuestionnaireLifecycleFixture({ requestDocumentId: requestId, released: false, answerState: "draft" });
  const before = await stageRows(h, requestId);
  expectStatus(await release(h, h.identities.otherRequestor, questionnaire), 403, "MAYA_RELEASE");
  assert.equal((await h.getQuestionnaire(questionnaire))?.releasedAt ?? null, null, "NOT_RELEASED");
  assert.deepEqual(await stageRows(h, requestId), before, "NO_ROW");
});

/*
 * Phase 22 (22-14; ruling 21; P22-E1 item 6): the questionnaire start without AI is not a stage act. The questionnaire it
 * writes is unreleased and the request stays submitted, so the stage stays intake and no row is written.
 */
test("Bob's questionnaire start without AI is verified not to change the stage: the request stays at intake and no row is written (22-14; ruling 21)", async () => {
  const h = await harnessPromise;
  const requestId = await janeSubmitted(h, "manual questionnaire start");
  await h.updateFixtureDocument("api::csrm-assessment-request.csrm-assessment-request", requestId, { assignedAnalyst: h.users.analyst });
  const before = await stageRows(h, requestId);
  assert.deepEqual(before.map(shape), [{ stage: "intake", cause: "request-submitted", sequence: 1, enteredBy: h.users.owner, round: null }], "INTAKE");
  // The deployment ceiling Public refuses the request's default classification (Internal), so the start is available.
  const started = await h.withAiDataClassificationCeiling("Public", () => call(h, h.identities.analyst, "POST", `/api/v1/assessment_requests/${requestId}/start_questionnaire_without_ai`, {}));
  expectStatus(started, 201, "STARTED_WITHOUT_AI");
  assert.equal((await h.getRequest(requestId))?.requestStatus, "submitted", "STILL_SUBMITTED");
  assert.deepEqual(await stageRows(h, requestId), before, "NO_ROW");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Acts 5 to 7: the answers' submission and their return to draft, and the draft persist (ruling 10; F-B10)
 * ------------------------------------------------------------------------------------------------------------------- */

const STAGE_UID = "api::csrm-stage-transition.csrm-stage-transition";

/** Jane's UAT-A-like request: its questionnaire released and every answer submitted, so it stands at drafting. */
async function answeredRequest(h: Harness, label: string): Promise<{ requestId: string; questionnaireId: string }> {
  return h.seedUatALikeRequest(`STAGE-ACTS-${label}-${nextNumber()}`);
}

async function returnAnswersAsJane(h: Harness, questionnaireId: string): Promise<Reply> {
  return call(h, h.identities.owner, "POST", questionnairePath(questionnaireId, "revert_to_draft"), { reason: "Correct the payment file answer." });
}

async function submitAnswersAsJane(h: Harness, questionnaireId: string): Promise<Reply> {
  return call(h, h.identities.owner, "POST", questionnairePath(questionnaireId, "submit"));
}

/** Each question's answer state, by question key. */
async function answerStates(h: Harness, questionnaireId: string): Promise<Record<string, string | null>> {
  const questionnaire = await h.getQuestionnaire(questionnaireId);
  const questions = Array.isArray(questionnaire?.questions) ? questionnaire.questions as Json[] : [];
  return Object.fromEntries(questions.map((question) => [
    String((question.options as Json | null)?.questionKey),
    typeof (question.answer as Json | null)?.state === "string" ? String((question.answer as Json).state) : null,
  ]));
}

/** The newest submittedAt among the questionnaire's answers: the batch's one submission instant. */
async function submittedAtOf(h: Harness, questionnaireId: string): Promise<number> {
  const questionnaire = await h.getQuestionnaire(questionnaireId);
  const questions = Array.isArray(questionnaire?.questions) ? questionnaire.questions as Json[] : [];
  const instants = [...new Set(questions.map((question) => (question.answer as Json | null)?.submittedAt).filter((at) => typeof at === "string"))];
  assert.equal(instants.length, 1, "ONE_SUBMISSION_INSTANT");
  return instantOf(instants[0]);
}

test("Jane's return of her answers records the questionnaire stage at revertedAt, a partial save writes nothing, and her submission records drafting at the batch's instant (D-07)", async () => {
  const h = await harnessPromise;
  const { requestId, questionnaireId } = await answeredRequest(h, "ANSWERS");
  assert.deepEqual(await stageRows(h, requestId), [], "A_SEEDED_REQUEST_HAS_NO_HISTORY");

  expectStatus(await returnAnswersAsJane(h, questionnaireId), 200, "RETURN_ANSWERS");
  const reverted = await h.getQuestionnaire(questionnaireId);
  let rows = await stageRows(h, requestId);
  assert.deepEqual(rows.map(shape), [{ stage: "questionnaire", cause: "answers-returned-to-draft", sequence: 1, enteredBy: h.users.owner, round: null }]);
  assert.equal(instantOf(rows[0].enteredAt), instantOf(reverted?.revertedAt), "REVERTED_AT");
  casesRun.add("answers-returned-to-draft");

  expectStatus(await call(h, h.identities.owner, "PATCH", questionnairePath(questionnaireId, "answers"), { answers: [{ questionKey: "duties", value: "Full segregation of duties" }] }), 200, "PARTIAL_SAVE");
  assert.equal((await stageRows(h, requestId)).length, 1, "A_PARTIAL_SAVE_WRITES_NO_ROW");

  expectStatus(await submitAnswersAsJane(h, questionnaireId), 200, "SUBMIT_ANSWERS");
  rows = await stageRows(h, requestId);
  assert.equal(rows.length, 2, "SUBMISSION_WRITES_ONE_ROW");
  assert.deepEqual(shape(rows[1]), { stage: "drafting", cause: "answers-submitted", sequence: 2, enteredBy: h.users.owner, round: null });
  assert.equal(instantOf(rows[1].enteredAt), await submittedAtOf(h, questionnaireId), "SUBMITTED_AT");
  casesRun.add("answers-submitted");
});

test("a submission whose stage row cannot be written fails, and every answer stays a draft with no new row (D-07)", async () => {
  const h = await harnessPromise;
  const { requestId, questionnaireId } = await answeredRequest(h, "ANSWERS-FAIL");
  expectStatus(await returnAnswersAsJane(h, questionnaireId), 200, "RETURN_ANSWERS");
  const rowsBefore = await stageRows(h, requestId);
  const statesBefore = await answerStates(h, questionnaireId);
  assert.ok(Object.values(statesBefore).every((state) => state !== "submitted"), "ALL_DRAFT_BEFORE");
  const requestBefore = await h.getRequest(requestId);

  const failed = await h.withDocumentWriteFailure(STAGE_UID, "create", 1, () => submitAnswersAsJane(h, questionnaireId));
  expectStatus(failed, 500, "SUBMISSION_FAILED");
  assert.deepEqual(await answerStates(h, questionnaireId), statesBefore, "EVERY_ANSWER_STILL_A_DRAFT");
  assert.deepEqual(await h.getRequest(requestId), requestBefore, "REQUEST_UNCHANGED");
  assert.deepEqual(await stageRows(h, requestId), rowsBefore, "NO_NEW_ROW");
});

test("the draft persist on submitted answers leaves the stage at drafting and writes no row (ruling 10)", async () => {
  const h = await harnessPromise;
  const { requestId, questionnaireId } = await answeredRequest(h, "PERSIST");
  const { assessmentId } = await h.runAssessmentDraftJobFixture(questionnaireId, h.users.analyst);
  assert.ok(await h.getAssessment(assessmentId), "DRAFTED");
  assert.equal((await h.getRequest(requestId))?.requestStatus, "risk-assessment-drafted", "REQUEST_DRAFTED");
  assert.deepEqual(await stageRows(h, requestId), [], "NO_ROW");
});

test("the draft persist after Jane returned her answers while the job ran records drafting as assessment-drafted, by the initiating analyst at its commit, never before the return (ruling 10; F-B10; MD-01)", async () => {
  const h = await harnessPromise;
  const { requestId, questionnaireId } = await answeredRequest(h, "PERSIST-RETURNED");
  const { assessmentId } = await h.withAssessmentDraftProviderOutput(async (proposal) => {
    // The answers return to draft after the job read them and before it persists its draft, strictly after its start.
    await new Promise((resolve) => setTimeout(resolve, 25));
    expectStatus(await returnAnswersAsJane(h, questionnaireId), 200, "RETURN_WHILE_DRAFTING");
    return proposal;
  }, () => h.runAssessmentDraftJobFixture(questionnaireId, h.users.analyst));
  const assessment = await h.getAssessment(assessmentId);
  assert.ok(assessment, "DRAFTED");
  const rows = await stageRows(h, requestId);
  assert.deepEqual(rows.map(shape), [
    { stage: "questionnaire", cause: "answers-returned-to-draft", sequence: 1, enteredBy: h.users.owner, round: null },
    { stage: "drafting", cause: "assessment-drafted", sequence: 2, enteredBy: h.users.analyst, round: null },
  ]);
  // MD-01: the job's start stays the assessment's generatedDate; the stage row is stamped at the persist's commit, so it
  // never precedes the return that committed while the job ran, and the entries never decrease by sequence.
  assert.ok(instantOf(rows[1].enteredAt) >= instantOf(rows[0].enteredAt), "ENTERED_AT_NEVER_PRECEDES_THE_RETURN");
  assert.ok(instantOf(rows[1].enteredAt) > instantOf(assessment?.generatedDate), "STAMPED_AT_THE_COMMIT_NOT_THE_JOB_START");
  for (let index = 1; index < rows.length; index += 1) {
    assert.ok(instantOf(rows[index].enteredAt) >= instantOf(rows[index - 1].enteredAt), `NON_DECREASING_AT_SEQUENCE_${rows[index].sequence}`);
  }
  casesRun.add("assessment-drafted");
});

/*
 * Phase 22 (22-14; ruling 21; P22-E1 item 6): the draft start without AI is the fourteenth act. It records through the
 * recorder with the cause manual-start, after the request lock and at its own instant: on submitted answers, whose
 * history already ends at drafting, the stage stays drafting and no row is written; on a history that lags its facts at
 * questionnaire, it records drafting as manual-start, by the starting analyst.
 */
async function startDraftWithoutAi(h: Harness, questionnaireId: string): Promise<Reply> {
  // The deployment ceiling Public refuses the UAT-A-like request's classification, so the start is available.
  return h.withAiDataClassificationCeiling("Public", () => call(h, h.identities.analyst, "POST", questionnairePath(questionnaireId, "start_assessment_without_ai"), {}));
}

test("Bob's draft start without AI on submitted answers leaves the stage at drafting and writes no row; on a lagging history it records drafting as manual-start at the start's instant (22-14; ruling 21)", async () => {
  const h = await harnessPromise;
  const { requestId, questionnaireId } = await answeredRequest(h, "MANUAL-START");
  await h.updateFixtureDocument("api::csrm-assessment-request.csrm-assessment-request", requestId, { assignedAnalyst: h.users.analyst });
  expectStatus(await returnAnswersAsJane(h, questionnaireId), 200, "RETURN_ANSWERS");
  expectStatus(await submitAnswersAsJane(h, questionnaireId), 200, "SUBMIT_ANSWERS");
  const rowsBefore = await stageRows(h, requestId);
  assert.deepEqual(rowsBefore.map(shape).map((row) => row.stage), ["questionnaire", "drafting"], "DRAFTING");
  expectStatus(await startDraftWithoutAi(h, questionnaireId), 201, "STARTED");
  assert.equal((await h.getRequest(requestId))?.requestStatus, "risk-assessment-drafted", "REQUEST_DRAFTED");
  assert.deepEqual(await stageRows(h, requestId), rowsBefore, "NO_ROW");

  const lagging = await answeredRequest(h, "MANUAL-START-LAGGING");
  await h.updateFixtureDocument("api::csrm-assessment-request.csrm-assessment-request", lagging.requestId, { assignedAnalyst: h.users.analyst });
  await h.createFixtureDocument(STAGE_UID, {
    request: lagging.requestId, stage: "questionnaire", enteredAt: "2026-01-01T00:00:00.000Z", enteredBy: h.users.analyst,
    cause: "questionnaire-released", sequence: 1,
  });
  const startedAt = Date.now();
  expectStatus(await startDraftWithoutAi(h, lagging.questionnaireId), 201, "STARTED_ON_A_LAGGING_HISTORY");
  const rows = await stageRows(h, lagging.requestId);
  assert.deepEqual(rows.map(shape), [
    { stage: "questionnaire", cause: "questionnaire-released", sequence: 1, enteredBy: h.users.analyst, round: null },
    { stage: "drafting", cause: "manual-start", sequence: 2, enteredBy: h.users.analyst, round: null },
  ], "MANUAL_START_ROW");
  assert.ok(instantOf(rows[1].enteredAt) >= startedAt - 1_000 && instantOf(rows[1].enteredAt) <= Date.now(), "THE_START'S_INSTANT");
  casesRun.add("manual-start");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Acts 8 to 13: the response rounds, Submit final assessment, recall, send back, and release and close (D-05, D-10, D-11)
 * ------------------------------------------------------------------------------------------------------------------- */

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const RISK_UID = "api::csrm-risk.csrm-risk";
const ROUND_UID = "api::csrm-assessment-round.csrm-assessment-round";

type RoundFixture = { requestId: string; assessmentId: string; riskIds: string[] };
type StoredRound = { documentId: string; kind: string; number: number; openedAt: string; closedAt: string | null; outcome: string | null };

const assessmentPath = (assessmentId: string) => `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}`;

/** The assessment's rounds of one kind, oldest first, as stored. */
async function roundsOf(h: Harness, assessmentId: string, kind: "response" | "acceptance"): Promise<StoredRound[]> {
  const rows = await h.withBackendFixture(async (backend) => (backend as unknown as {
    documents: (uid: string) => { findMany: (query: Json) => Promise<Json[]> };
  }).documents(ROUND_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentId } }, kind: { $eq: kind } },
    sort: ["number:asc"],
  }));
  return rows.map((row) => ({
    documentId: String(row.documentId), kind: String(row.kind), number: Number(row.number),
    openedAt: new Date(String(row.openedAt)).toISOString(),
    closedAt: row.closedAt === null || row.closedAt === undefined ? null : new Date(String(row.closedAt)).toISOString(),
    outcome: typeof row.outcome === "string" ? row.outcome : null,
  }));
}

/*
 * Jane's UAT-A-like request, drafted by Bob through the job fixture and assigned to him, then made ready to release for
 * response, written directly (response-rounds.integration's fixture): the assessment reviewed with its summary, rating
 * and rationale, every drafted Risk complete with no AI provenance, the first owned by the risk owner and the rest by Jane.
 */
async function readyForResponse(h: Harness, label: string): Promise<RoundFixture> {
  const fixture = await answeredRequest(h, label);
  const { assessmentId } = await h.runAssessmentDraftJobFixture(fixture.questionnaireId, h.users.analyst);
  await h.updateFixtureDocument(REQUEST_UID, fixture.requestId, { assignedAnalyst: h.users.analyst, assignedBy: h.users.analyst, assignedAt: new Date().toISOString() });
  await h.setRequestStatusFixture(fixture.requestId, "under-review");
  const assessment = await h.getAssessment(assessmentId);
  const riskIds = ((assessment?.risks as Json[] | undefined) ?? []).map((risk) => String(risk.documentId));
  assert.ok(riskIds.length >= 2, "READY_FOR_RESPONSE_NEEDS_TWO_RISKS");
  await h.updateFixtureDocument(ASSESSMENT_UID, assessmentId, {
    assessmentStatus: "in-review", reviewedBy: h.users.analyst, aiProvenance: null,
    summary: "Payroll changes are reviewed before each pay run.", overallRating: "High", overallRiskRationale: "Material payroll exposure remains.",
  });
  for (const [index, riskId] of riskIds.entries()) {
    await h.updateFixtureDocument(RISK_UID, riskId, {
      aiProvenance: null,
      riskStatement: `Unsigned payment file ${index + 1} could be altered before the pay run.`,
      inherentLikelihood: "Likely", highestInherentConsequence: "Major", inherentRating: "High",
      residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRating: "Moderate",
      treatmentAction: "Accept", targetDate: "2027-08-30",
      riskOwner: index === 0 ? h.users.riskOwner : h.users.owner,
    });
  }
  return { requestId: fixture.requestId, assessmentId, riskIds };
}

/*
 * An assessment of its own on Jane's request, assigned to Bob, reviewed before submission and ready to submit, with two
 * active Moderate Risks owned by the risk owner, each with a recommended Accept and no executive approver
 * (send-back.integration's fixture). Its request has no history: it stands at drafting.
 */
async function readyForAcceptance(h: Harness): Promise<RoundFixture> {
  const number = nextNumber();
  const requestId = await h.createFixtureDocument(REQUEST_UID, {
    requestNumber: `REQ-STAGE-ACTS-${number}`, title: `Stage acts acceptance ${number}`, requestStatus: "under-review",
    requestor: h.users.owner, assignedAnalyst: h.users.analyst,
  });
  const assessmentId = await h.createFixtureDocument(ASSESSMENT_UID, {
    assessmentNumber: `ASM-2026-STG${number}`, assessmentStatus: "in-review", assessmentRequest: requestId,
    summary: "The stage acts fixture's summary", overallRating: "Moderate", overallRiskRationale: "Two moderate risks, within appetite",
    reviewedBy: h.users.analyst, reviewedAt: "2026-11-09T00:00:00.000Z",
  });
  const riskIds: string[] = [];
  for (let index = 0; index < 2; index += 1) {
    riskIds.push(await h.createRiskRegisterFixture(assessmentId, {
      riskNumber: `RSK-STG-${number}-${index + 1}`, riskStatement: `Stage acts fixture risk ${number}-${index + 1}`,
      issueStatement: `Issue ${index + 1}`, residualRatingRationale: `Residual rationale ${index + 1}`,
      inherentLikelihood: "Likely", highestInherentConsequence: "Major", inherentRating: "High",
      residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRating: "Moderate",
      riskOwner: h.users.riskOwner, treatmentAction: "Accept", treatmentPlan: `Accept the residual risk within appetite (${index + 1}).`,
    }));
  }
  return { requestId, assessmentId, riskIds };
}

async function openResponseRoundAsBob(h: Harness, assessmentId: string): Promise<Reply> {
  return call(h, h.identities.analyst, "POST", `${assessmentPath(assessmentId)}/response_rounds`, {});
}

async function submitFinalAsBob(h: Harness, assessmentId: string): Promise<Reply> {
  return call(h, h.identities.analyst, "POST", `${assessmentPath(assessmentId)}/acceptance_rounds`, {});
}

async function recallAsBob(h: Harness, assessmentId: string, roundNumber: number): Promise<Reply> {
  return call(h, h.identities.analyst, "POST", `${assessmentPath(assessmentId)}/acceptance_rounds/${roundNumber}/recall`, { reason: "A risk needs another look." });
}

test("Bob's response round 1 records the response stage at its openedAt and its close the rework stage at its closedAt, each with the round (D-05, D-10)", async () => {
  const h = await harnessPromise;
  const fixture = await readyForResponse(h, "RESPONSE");
  assert.deepEqual(await stageRows(h, fixture.requestId), [], "THE_PERSIST_ON_SUBMITTED_ANSWERS_WROTE_NO_ROW");

  expectStatus(await openResponseRoundAsBob(h, fixture.assessmentId), 201, "OPEN_ROUND_1");
  let [round] = await roundsOf(h, fixture.assessmentId, "response");
  let rows = await stageRows(h, fixture.requestId);
  assert.deepEqual(rows.map(shape), [{ stage: "response", cause: "response-round-opened", sequence: 1, enteredBy: h.users.analyst, round: round.documentId }]);
  assert.equal(rows[0].enteredAt, round.openedAt, "OPENED_AT");
  casesRun.add("response-round-opened");

  expectStatus(await call(h, h.identities.analyst, "POST", `${assessmentPath(fixture.assessmentId)}/response_rounds/1/close`, {}), 200, "CLOSE_ROUND_1");
  [round] = await roundsOf(h, fixture.assessmentId, "response");
  rows = await stageRows(h, fixture.requestId);
  assert.equal(rows.length, 2, "THE_CLOSE_WRITES_ONE_ROW");
  assert.deepEqual(shape(rows[1]), { stage: "rework", cause: "response-round-closed", sequence: 2, enteredBy: h.users.analyst, round: round.documentId });
  assert.equal(rows[1].enteredAt, round.closedAt, "CLOSED_AT");
  casesRun.add("response-round-closed");
});

test("a response round whose stage row cannot be written is not opened and leaves no row (D-07)", async () => {
  const h = await harnessPromise;
  const fixture = await readyForResponse(h, "RESPONSE-FAIL");
  const before = await h.snapshot([() => h.getAssessment(fixture.assessmentId), () => h.getRequest(fixture.requestId)]);
  const failed = await h.withDocumentWriteFailure(STAGE_UID, "create", 1, () => openResponseRoundAsBob(h, fixture.assessmentId));
  expectStatus(failed, 500, "OPEN_FAILED");
  assert.deepEqual(await roundsOf(h, fixture.assessmentId, "response"), [], "NO_ROUND");
  assert.deepEqual(await h.snapshot([() => h.getAssessment(fixture.assessmentId), () => h.getRequest(fixture.requestId)]), before, "NOTHING_CHANGED");
  assert.deepEqual(await stageRows(h, fixture.requestId), [], "NO_ROW");
});

test("Submit final assessment records acceptance at the round's openedAt, recall rework at its closedAt, a refused recall nothing, and the resubmission and release and close acceptance and released at approvalDate (D-05, D-10, D-11)", async () => {
  const h = await harnessPromise;
  const fixture = await readyForAcceptance(h);

  expectStatus(await submitFinalAsBob(h, fixture.assessmentId), 201, "SUBMIT_1");
  let [first] = await roundsOf(h, fixture.assessmentId, "acceptance");
  let rows = await stageRows(h, fixture.requestId);
  assert.deepEqual(rows.map(shape), [{ stage: "acceptance", cause: "final-assessment-submitted", sequence: 1, enteredBy: h.users.analyst, round: first.documentId }]);
  assert.equal(rows[0].enteredAt, first.openedAt, "SUBMITTED_AT_OPENED_AT");
  casesRun.add("final-assessment-submitted");

  expectStatus(await recallAsBob(h, fixture.assessmentId, 1), 200, "RECALL_1");
  [first] = await roundsOf(h, fixture.assessmentId, "acceptance");
  assert.equal(first.outcome, "recalled", "RECALLED");
  rows = await stageRows(h, fixture.requestId);
  assert.equal(rows.length, 2, "THE_RECALL_WRITES_ONE_ROW");
  assert.deepEqual(shape(rows[1]), { stage: "rework", cause: "acceptance-round-recalled", sequence: 2, enteredBy: h.users.analyst, round: first.documentId });
  assert.equal(rows[1].enteredAt, first.closedAt, "RECALLED_AT_CLOSED_AT");
  casesRun.add("acceptance-round-recalled");

  // A recall of a round that is not open is refused and writes nothing.
  expectStatus(await recallAsBob(h, fixture.assessmentId, 1), 409, "RECALL_A_CLOSED_ROUND");
  assert.deepEqual(await stageRows(h, fixture.requestId), rows, "A_REFUSED_RECALL_WRITES_NO_ROW");

  const released = await releaseThroughAcceptance(h, {
    assessmentDocumentId: fixture.assessmentId,
    analyst: h.identities.analyst,
    deciders: [{ identity: h.identities.riskOwner, documentId: h.users.riskOwner }],
  });
  const rounds = await roundsOf(h, fixture.assessmentId, "acceptance");
  assert.equal(rounds.length, 2, "TWO_ACCEPTANCE_ROUNDS");
  const second = rounds[1];
  assert.equal(second.outcome, "completed", "COMPLETED");
  rows = await stageRows(h, fixture.requestId);
  assert.deepEqual(rows.map((row) => [row.sequence, row.stage, row.cause, row.round]), [
    [1, "acceptance", "final-assessment-submitted", first.documentId],
    [2, "rework", "acceptance-round-recalled", first.documentId],
    [3, "acceptance", "final-assessment-submitted", second.documentId],
    [4, "released", "released-and-closed", second.documentId],
  ], "THE_HISTORY");
  assert.equal(rows[2].enteredAt, second.openedAt, "RESUBMITTED_AT_OPENED_AT");
  assert.equal(rows[3].enteredBy, h.users.analyst, "RELEASED_BY_BOB");
  assert.equal(instantOf(rows[3].enteredAt), instantOf(released.approvalDate), "RELEASED_AT_APPROVAL_DATE");
  casesRun.add("released-and-closed");
});

test("Riley's send back records rework as acceptance-round-returned, as Riley, at the round's closedAt (D-05, D-10; T-21-12)", async () => {
  const h = await harnessPromise;
  const fixture = await readyForAcceptance(h);
  expectStatus(await submitFinalAsBob(h, fixture.assessmentId), 201, "SUBMIT");
  expectStatus(await call(h, h.identities.riskOwner, "POST", `${assessmentPath(fixture.assessmentId)}/contest_points`, {
    roundNumber: 1, target: { kind: "risk-field", riskId: fixture.riskIds[0], field: "treatmentPlan" }, reason: "Payroll Operations must own the plan.",
  }), 201, "RILEY_RAISES");
  expectStatus(await call(h, h.identities.riskOwner, "POST", `${assessmentPath(fixture.assessmentId)}/acceptance_rounds/1/return`, { message: "Point 1 needs the plan owner changed." }), 200, "RILEY_SENDS_BACK");
  const [round] = await roundsOf(h, fixture.assessmentId, "acceptance");
  assert.equal(round.outcome, "returned", "RETURNED");
  const rows = await stageRows(h, fixture.requestId);
  assert.deepEqual(rows.map(shape), [
    { stage: "acceptance", cause: "final-assessment-submitted", sequence: 1, enteredBy: h.users.analyst, round: round.documentId },
    { stage: "rework", cause: "acceptance-round-returned", sequence: 2, enteredBy: h.users.riskOwner, round: round.documentId },
  ]);
  assert.equal(rows[1].enteredAt, round.closedAt, "RETURNED_AT_CLOSED_AT");
  casesRun.add("acceptance-round-returned");
});
/* ---------------------------------------------------------------------------------------------------------------------
 * Acts 1 and 2 (21-03's), driven here too so that the coverage below enumerates all fourteen
 * ------------------------------------------------------------------------------------------------------------------- */

test("Jane's submission records intake as request-submitted and her return to draft returned-to-draft at revertedAt (D-07; 21-03's acts 1 and 2)", async () => {
  const h = await harnessPromise;
  const requestId = await janeSubmitted(h, "request acts");
  const submitted = await h.getRequest(requestId);
  let rows = await stageRows(h, requestId);
  assert.deepEqual(rows.map(shape), [{ stage: "intake", cause: "request-submitted", sequence: 1, enteredBy: h.users.owner, round: null }]);
  assert.equal(instantOf(rows[0].enteredAt), instantOf(submitted?.submittedDate), "SUBMITTED_DATE");
  casesRun.add("request-submitted");

  expectStatus(await call(h, h.identities.owner, "POST", `/api/v1/assessment_requests/${requestId}/revert_to_draft`, { reason: "Clarify the business impact." }), 200, "RETURN_TO_DRAFT");
  const reverted = await h.getRequest(requestId);
  rows = await stageRows(h, requestId);
  assert.equal(rows.length, 2, "THE_RETURN_WRITES_ONE_ROW");
  assert.deepEqual(shape(rows[1]), { stage: "returned-to-draft", cause: "request-returned-to-draft", sequence: 2, enteredBy: h.users.owner, round: null });
  assert.equal(instantOf(rows[1].enteredAt), instantOf(reverted?.revertedAt), "REVERTED_AT");
  casesRun.add("request-returned-to-draft");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Coverage (D-07, D-28): every cause in STAGE_CAUSES was driven through the act STAGE_CAUSE_ACTS names, above
 * ------------------------------------------------------------------------------------------------------------------- */

test("coverage: the causes driven above are exactly the fourteen STAGE_CAUSES, one act each (D-07, D-28; 22-14)", () => {
  assert.equal(STAGE_CAUSES.length, 14, "FOURTEEN_CAUSES");
  assert.deepEqual(Object.keys(STAGE_CAUSE_ACTS).sort(), [...STAGE_CAUSES].sort(), "ONE_ACT_PER_CAUSE");
  assert.deepEqual(new Set(casesRun), new Set(STAGE_CAUSES), "EVERY_CAUSE_HAS_A_CASE");
});
