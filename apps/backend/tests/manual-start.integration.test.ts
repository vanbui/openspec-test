import assert from "node:assert/strict";
import path from "node:path";
import test, { after, afterEach } from "node:test";

import { createInsightAiRun } from "./helpers/insight-fixtures";
import { startAuthorizationHttpHarness, stageRows, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 22 (22-14; G-20; D-22, D-23; rulings 6, 17 and 21; docs/contract-gaps/phase-22-manual-start.md): when the Admin's
 * AI data policy refuses generation, or generation failed, the request's assigned analyst starts the work by hand. A
 * questionnaire start writes an empty questionnaire with the internal governance entry `started-without-ai` and no AI
 * fact; it changes neither the request's status nor its stage (P22-E1 item 6). Each refusal names its rule; a start
 * while generation is allowed, running or done is MANUAL_START_NOT_AVAILABLE with `details.because`. Every test leaves
 * the configuration as a fresh boot reads it (no setting row, no change row, the mounted store emptied).
 */
const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

type Harness = AuthorizationHttpHarness;
type Json = Record<string, any>;
type Reply = { status: number; text: string; body: Json };

// Tests compile into `.tmp/tests-dist/tests`; three parents resolve apps/backend, whose `dist` Strapi mounts.
const backendDir = path.resolve(__dirname, "..", "..", "..");
const mounted = (...parts: string[]) => require(path.join(backendDir, "dist", "src", ...parts));

const SETTING_UID = "api::csrm-configuration-setting.csrm-configuration-setting";
const CHANGE_UID = "api::csrm-configuration-change.csrm-configuration-change";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const ASSET_UID = "api::csrm-information-asset.csrm-information-asset";
const AI_POLICY = "/api/v1/configuration_settings/ai-data-policy";

type Rows = { deleteMany: (query: Json) => Promise<unknown> };
const rowsOf = (backend: unknown, uid: string) => (backend as { db: { query: (uid: string) => Rows } }).db.query(uid);

/* The Admin's ceiling, when a test records one, is gone before the next test: no setting row, no change row. */
afterEach(async () => {
  const h = await harnessPromise;
  await h.withBackendFixture(async (backend) => {
    await rowsOf(backend, CHANGE_UID).deleteMany({ where: {} });
    await rowsOf(backend, SETTING_UID).deleteMany({ where: {} });
  });
  (mounted("csrm", "configuration", "configuration-store.js") as { resetConfigurationStore: () => void }).resetConfigurationStore();
});

function init(method: string, body?: unknown): RequestInit {
  return body === undefined ? { method } : { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}

async function call(h: Harness, identity: string, method: string, requestPath: string, body?: unknown): Promise<Reply> {
  const response = await h.request({ path: requestPath, identity, init: init(method, body) });
  const text = await response.text();
  let parsed: Json = {};
  try {
    parsed = text ? JSON.parse(text) as Json : {};
  } catch {
    parsed = {};
  }
  return { status: response.status, text, body: parsed };
}

function expectStatus(reply: Reply, status: number, label: string): void {
  assert.equal(reply.status, status, `${label}: ${reply.status} ${reply.text.slice(0, 600)}`);
}

/** The Admin records the AI data policy from its current read, with a reason. */
async function recordCeiling(h: Harness, ceiling: string | null): Promise<void> {
  const current = (await call(h, h.identities.admin, "GET", AI_POLICY)).body.data;
  const reply = await call(h, h.identities.admin, "PUT", AI_POLICY, {
    value: { schemaVersion: 1, ceiling, unclassifiedDefault: "Internal" },
    expectedVersion: current.version,
    reason: "Risk Committee 2026-12-07: AI data policy",
  });
  expectStatus(reply, 200, "THE_ADMIN_RECORDS_THE_CEILING");
}

let sequence = 0;

/** Jane's submitted request, holding one asset of `classification` (none when null), assigned to `assignee` (Bob by default). */
async function submittedRequest(h: Harness, classification: string | null, options: { assignee?: string | null; requestor?: string } = {}): Promise<{ requestId: string; requestNumber: string }> {
  sequence += 1;
  const requestNumber = `MANUAL-START-${String(sequence).padStart(3, "0")}`;
  const assets = classification === null
    ? []
    : [await h.createFixtureDocument(ASSET_UID, { name: `Manual start asset ${sequence}`, dataClassification: classification })];
  const assignee = options.assignee === undefined ? h.users.analyst : options.assignee;
  const requestId = await h.createFixtureDocument(REQUEST_UID, {
    requestNumber,
    title: `Manual start ${sequence}`,
    requestStatus: "submitted",
    submittedDate: "2026-12-01T00:00:00.000Z",
    requestor: options.requestor ?? h.users.owner,
    informationAssets: assets,
    ...(assignee === null ? {} : { assignedAnalyst: assignee }),
  });
  return { requestId, requestNumber };
}

const startQuestionnairePath = (requestId: string) => `/api/v1/assessment_requests/${encodeURIComponent(requestId)}/start_questionnaire_without_ai`;
const questionnairePath = (questionnaireId: string, act = "") => `/api/v1/questionnaires/${encodeURIComponent(questionnaireId)}${act}`;

function governanceLogOf(questionnaire: Json | null): Json[] {
  return Array.isArray(questionnaire?.governanceLog) ? questionnaire.governanceLog as Json[] : [];
}

/* -------------------------------------------------------------------------------------------------------------------
 * The questionnaire start (Task 1)
 * ----------------------------------------------------------------------------------------------------------------- */

test("Bob, the assignee, starts a questionnaire without AI after the Admin's ceiling refuses generation: an empty questionnaire with the internal started-without-ai entry, no run, no stage row and the request still submitted (G-20; D-22, D-23; P22-E1 item 6)", async () => {
  const h = await harnessPromise;
  const { requestId, requestNumber } = await submittedRequest(h, "Restricted");
  await recordCeiling(h, "Internal");

  const refused = await call(h, h.identities.analyst, "POST", `/api/v1/assessment_requests/${requestId}/generate_questionnaire`);
  expectStatus(refused, 409, "GENERATION_REFUSED");
  assert.equal(refused.body.error.details.reason, "AI_CLASSIFICATION_ABOVE_CEILING", "THE_POLICY_REFUSES");

  const requestBefore = await h.getRequest(requestId);
  const rowsBefore = await stageRows(h, requestId);
  const startedAt = Date.now();
  const started = await call(h, h.identities.analyst, "POST", startQuestionnairePath(requestId), {});
  expectStatus(started, 201, "STARTED");
  const summary = started.body.data as Json;
  assert.deepEqual(Object.keys(summary).sort(), ["documentId", "generatedBy", "generatedDate", "questionnaireNumber", "title"], "THE_SUMMARY_KEYS");
  assert.equal(summary.title, `Security questionnaire for ${requestNumber}`, "THE_DEFAULT_TITLE");
  assert.equal(summary.generatedDate, null, "NO_GENERATION_DATE");
  assert.equal(summary.generatedBy, null, "NOBODY_GENERATED_IT");

  const stored = await h.getQuestionnaire(summary.documentId);
  assert.ok(stored, "STORED");
  assert.deepEqual(stored?.questions, [], "NO_QUESTIONS");
  assert.equal(stored?.generatedDate ?? null, null, "NO_STORED_GENERATION_DATE");
  assert.equal(stored?.providerName ?? null, null, "NO_PROVIDER");
  const log = governanceLogOf(stored);
  assert.equal(log.length, 1, "ONE_GOVERNANCE_ENTRY");
  const { at, ...entry } = log[0];
  assert.deepEqual(entry, { schemaVersion: 1, kind: "started-without-ai", by: h.users.analyst, reason: "AI_CLASSIFICATION_ABOVE_CEILING" }, "THE_ENTRY");
  assert.ok(Date.parse(at) >= startedAt - 1_000 && Date.parse(at) <= Date.now(), "THE_ENTRY_IS_THE_START'S_INSTANT");

  const requestAfter = await h.getRequest(requestId);
  assert.equal(requestAfter?.requestStatus, "submitted", "THE_REQUEST_STAYS_SUBMITTED");
  assert.equal(requestAfter?.requestStatus, requestBefore?.requestStatus, "NO_REQUEST_STATUS_WRITTEN");
  assert.deepEqual(await h.listAiRunsForRequest(requestId), [], "NO_AI_RUN");
  assert.deepEqual(await stageRows(h, requestId), rowsBefore, "NO_STAGE_ROW");

  // No served governance projection carries the internal kind: the analyst's read and its revision timeline.
  const analystRead = await call(h, h.identities.analyst, "GET", questionnairePath(summary.documentId));
  expectStatus(analystRead, 200, "THE_ANALYST_READS_IT");
  assert.equal(analystRead.text.includes("started-without-ai"), false, "THE_ANALYST_READ_CARRIES_THE_INTERNAL_KIND");

  // The request moves to questionnaire-in-progress only at Jane's first answer save, as for a generated questionnaire.
  const added = await call(h, h.identities.analyst, "POST", questionnairePath(summary.documentId, "/questions"), {
    questionText: "Which payroll processor holds the payment file?", answerType: "Long text", required: false,
    section: { key: "payment", title: "Payment processing", order: 1 }, order: 1,
  });
  expectStatus(added, 200, "BOB_ADDS_A_QUESTION");
  // 22-25 (G-20; 22-14 Pitfall 4): the governance result's events are a served projection too.
  assert.equal(added.text.includes("started-without-ai"), false, "THE_GOVERNANCE_RESULT_CARRIES_THE_INTERNAL_KIND");
  expectStatus(await call(h, h.identities.analyst, "POST", questionnairePath(summary.documentId, "/release")), 200, "BOB_RELEASES");
  assert.equal((await h.getRequest(requestId))?.requestStatus, "submitted", "STILL_SUBMITTED_AT_RELEASE");
  const janeRead = await call(h, h.identities.owner, "GET", questionnairePath(summary.documentId));
  expectStatus(janeRead, 200, "JANE_READS_IT");
  assert.equal(janeRead.text.includes("started-without-ai"), false, "JANE'S_READ_CARRIES_THE_INTERNAL_KIND");
  const released = await h.getQuestionnaire(summary.documentId);
  const questionKey = String(((released?.questions as Json[])[0].options as Json).questionKey);
  expectStatus(await call(h, h.identities.owner, "PATCH", questionnairePath(summary.documentId, "/answers"), { answers: [{ questionKey, value: "Payroll Services Ltd" }] }), 200, "JANE_SAVES");
  assert.equal((await h.getRequest(requestId))?.requestStatus, "questionnaire-in-progress", "THE_FIRST_SAVE_MOVES_THE_REQUEST");
});

test("a second start is MANUAL_START_NOT_AVAILABLE because record-exists, and nothing changes (D-22)", async () => {
  const h = await harnessPromise;
  const { requestId } = await submittedRequest(h, "Restricted");
  await recordCeiling(h, "Internal");
  expectStatus(await call(h, h.identities.analyst, "POST", startQuestionnairePath(requestId), {}), 201, "FIRST_START");
  const request = await h.getRequest(requestId);
  const questionnaireId = String((request?.questionnaire as Json | null)?.documentId ?? "");
  const before = await h.getQuestionnaire(questionnaireId);

  const again = await call(h, h.identities.analyst, "POST", startQuestionnairePath(requestId), {});
  expectStatus(again, 409, "record-exists");
  assert.deepEqual(again.body.error.details, { reason: "MANUAL_START_NOT_AVAILABLE", because: "record-exists" }, "record-exists");
  assert.deepEqual(await h.getQuestionnaire(questionnaireId), before, "THE_QUESTIONNAIRE_UNCHANGED");
  assert.deepEqual(await h.getRequest(requestId), request, "THE_REQUEST_UNCHANGED");
});

test("with generation allowed and no failed run the start is MANUAL_START_NOT_AVAILABLE because generation-allowed: no start by choice (D-22)", async () => {
  const h = await harnessPromise;
  const { requestId } = await submittedRequest(h, "Internal");
  const before = await h.getRequest(requestId);
  const reply = await call(h, h.identities.analyst, "POST", startQuestionnairePath(requestId), {});
  expectStatus(reply, 409, "generation-allowed");
  assert.deepEqual(reply.body.error.details, { reason: "MANUAL_START_NOT_AVAILABLE", because: "generation-allowed" }, "generation-allowed");
  assert.deepEqual(await h.getRequest(requestId), before, "NOTHING_WRITTEN");
  assert.deepEqual(await h.listAiRunsForRequest(requestId), [], "NO_AI_RUN");
});

test("while a generation job runs for the request the start is MANUAL_START_NOT_AVAILABLE because job-running (D-22; T-22-38)", async () => {
  const h = await harnessPromise;
  const { requestId } = await submittedRequest(h, "Internal");
  await h.withHeldQuestionnaireGeneration(requestId, async () => {
    const before = await h.getRequest(requestId);
    const reply = await call(h, h.identities.analyst, "POST", startQuestionnairePath(requestId), {});
    expectStatus(reply, 409, "job-running");
    assert.deepEqual(reply.body.error.details, { reason: "MANUAL_START_NOT_AVAILABLE", because: "job-running" }, "job-running");
    assert.deepEqual(await h.getRequest(requestId), before, "NOTHING_WRITTEN");
  });
});

test("a body other than {} is 400 and writes nothing", async () => {
  const h = await harnessPromise;
  const { requestId } = await submittedRequest(h, "Restricted");
  await recordCeiling(h, "Internal");
  const before = await h.getRequest(requestId);
  const reply = await call(h, h.identities.analyst, "POST", startQuestionnairePath(requestId), { title: "My questionnaire" });
  expectStatus(reply, 400, "A_BODY_IS_REFUSED");
  assert.deepEqual(await h.getRequest(requestId), before, "NOTHING_WRITTEN");
});

/* -------------------------------------------------------------------------------------------------------------------
 * The draft start (Task 2)
 * ----------------------------------------------------------------------------------------------------------------- */

const ASSESSMENT_FIELDS_WITHHELD_BY_AI = ["summary", "overallRating", "overallRiskRationale", "recommendationsSummary"];
const startDraftPath = (questionnaireId: string) => `/api/v1/questionnaires/${encodeURIComponent(questionnaireId)}/start_assessment_without_ai`;
const generateDraftPath = (questionnaireId: string) => `/api/v1/questionnaires/${encodeURIComponent(questionnaireId)}/generate_assessment`;

/** Jane's UAT-A-like request with every answer submitted (questionnaire-in-progress), assigned to Bob. */
async function answeredRequest(h: Harness, label: string): Promise<{ requestId: string; questionnaireId: string }> {
  sequence += 1;
  const seeded = await h.seedUatALikeRequest(`MANUAL-DRAFT-${label}-${String(sequence).padStart(3, "0")}`);
  await h.updateFixtureDocument(REQUEST_UID, seeded.requestId, { assignedAnalyst: h.users.analyst });
  return seeded;
}

/** The request's latest assessment-draft run, written as the provider's run would leave it. */
async function draftRun(h: Harness, fixture: { requestId: string; questionnaireId: string }, status: "failed" | "interrupted" | "running" | "completed"): Promise<string> {
  return createInsightAiRun(h, {
    operation: "assessment-draft", status, startedAt: new Date(), requestDocumentId: fixture.requestId, questionnaireDocumentId: fixture.questionnaireId,
    jobId: `manual-start-${status}`, attempt: 1,
    ...(status === "failed" ? { failureCode: "AI_PROVIDER_FAILED", failureMessage: "The provider did not answer." } : {}),
    ...(status === "completed" || status === "failed" || status === "interrupted" ? { completedAt: new Date() } : {}),
  } as Parameters<typeof createInsightAiRun>[1]);
}

async function waitForDraftJob(h: Harness, jobId: string, status: string): Promise<Json> {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const reply = await call(h, h.identities.analyst, "GET", `/api/v1/assessment_draft_jobs/${encodeURIComponent(jobId)}`);
    if (reply.status === 200 && reply.body.data?.status === status) return reply.body.data as Json;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`DRAFT_JOB_NOT_${status}`);
}

test("Bob, the assignee, starts an assessment draft without AI after the latest draft run failed: an empty draft with the manual start member, the request risk-assessment-drafted, no new run and no stage row (G-20; D-22, D-23; ruling 21)", async () => {
  const h = await harnessPromise;
  const fixture = await answeredRequest(h, "FAILED");
  await draftRun(h, fixture, "failed");
  const runsBefore = await h.listAiRunsForRequest(fixture.requestId);
  const rowsBefore = await stageRows(h, fixture.requestId);
  const startedAt = Date.now();

  const started = await call(h, h.identities.analyst, "POST", startDraftPath(fixture.questionnaireId), {});
  expectStatus(started, 201, "STARTED");
  const data = started.body.data as Json;
  assert.deepEqual(Object.keys(data).sort(), ["assessmentNumber", "assessmentStatus", "documentId"], "THE_SUMMARY_KEYS");
  assert.equal(data.assessmentStatus, "draft", "A_DRAFT");

  const stored = await h.getAssessment(data.documentId) as Json | null;
  assert.ok(stored, "STORED");
  assert.equal(stored?.assessmentStatus, "draft", "STORED_A_DRAFT");
  for (const field of [...ASSESSMENT_FIELDS_WITHHELD_BY_AI, "generatedDate", "providerName"]) assert.equal(stored?.[field] ?? null, null, `NO_${field}`);
  assert.deepEqual(Array.isArray(stored?.risks) ? stored.risks : [], [], "NO_RISKS");
  const provenance = (mounted("api", "csrm-assessment", "services", "ai-provenance.js") as { parseAssessmentAiProvenance: (value: unknown) => Json | null }).parseAssessmentAiProvenance(stored?.aiProvenance);
  assert.ok(provenance, "THE_PROVENANCE_PARSES");
  const { at, ...start } = provenance?.start as Json;
  assert.deepEqual(start, { origin: "manual", by: h.users.analyst, reason: "GENERATION_FAILED" }, "THE_START");
  assert.ok(Date.parse(at) >= startedAt - 1_000 && Date.parse(at) <= Date.now(), "THE_START'S_INSTANT");
  assert.deepEqual(stored?.aiProvenance, { schemaVersion: 2, start: provenance?.start }, "THE_STORED_ENVELOPE");

  const request = await h.getRequest(fixture.requestId);
  assert.equal(request?.requestStatus, "risk-assessment-drafted", "THE_REQUEST_IS_DRAFTED");
  assert.equal((request?.assessment as Json | null)?.documentId, data.documentId, "THE_REQUEST_HOLDS_THE_DRAFT");
  assert.deepEqual(await h.listAiRunsForRequest(fixture.requestId), runsBefore, "NO_NEW_RUN");
  assert.deepEqual(await stageRows(h, fixture.requestId), rowsBefore, "NO_STAGE_ROW");

  // The started draft asks for no review of AI proposals, and the Requestor's read withholds none of its fields.
  const workflow = mounted("api", "csrm-assessment", "services", "assessment-workflow.js") as {
    validateReleaseReadiness: (value: unknown) => { missing: string[] };
    aiValuesAwaitingReview: (value: unknown, scope: "assessment" | "risk") => boolean;
  };
  assert.equal(workflow.validateReleaseReadiness(stored).missing.includes("aiProposalsReviewed"), false, "AI_REVIEW_OUTSTANDING");
  assert.equal(workflow.aiValuesAwaitingReview(stored, "assessment"), false, "AI_VALUES_AWAITING_REVIEW");
  const scope = mounted("api", "csrm-assessment", "services", "assessment-scope.js") as { unconfirmedAssessmentFields: (document: unknown, stage: string) => ReadonlySet<string> };
  assert.deepEqual([...scope.unconfirmedAssessmentFields(stored, "released-for-response")], [], "THE_REQUESTOR'S_READ_WITHHOLDS_A_FIELD");

  // Bob writes the draft by hand; its provenance stays the start, unchanged.
  const saved = await call(h, h.identities.analyst, "PATCH", `/api/v1/risk_assessments/${encodeURIComponent(data.documentId)}`, { summary: "Payroll file transfer to an external processor." });
  expectStatus(saved, 200, "BOB_SAVES_THE_SUMMARY");
  const afterSave = await h.getAssessment(data.documentId) as Json | null;
  assert.equal(afterSave?.summary, "Payroll file transfer to an external processor.", "THE_SUMMARY_SAVED");
  assert.deepEqual(afterSave?.aiProvenance, stored?.aiProvenance, "THE_ENVELOPE_CHANGED");
});

test("an interrupted latest draft run gives GENERATION_INTERRUPTED, and the Admin's ceiling AI_CLASSIFICATION_ABOVE_CEILING (D-22, D-23)", async () => {
  const h = await harnessPromise;
  const interrupted = await answeredRequest(h, "INTERRUPTED");
  await draftRun(h, interrupted, "interrupted");
  const first = await call(h, h.identities.analyst, "POST", startDraftPath(interrupted.questionnaireId), {});
  expectStatus(first, 201, "STARTED_AFTER_AN_INTERRUPTION");
  const stored = await h.getAssessment(String(first.body.data.documentId)) as Json | null;
  assert.equal((stored?.aiProvenance as Json).start.reason, "GENERATION_INTERRUPTED", "GENERATION_INTERRUPTED");

  const refused = await answeredRequest(h, "CEILING");
  await recordCeiling(h, "Public");
  const second = await call(h, h.identities.analyst, "POST", startDraftPath(refused.questionnaireId), {});
  expectStatus(second, 201, "STARTED_UNDER_THE_CEILING");
  const ceiling = await h.getAssessment(String(second.body.data.documentId)) as Json | null;
  assert.equal((ceiling?.aiProvenance as Json).start.reason, "AI_CLASSIFICATION_ABOVE_CEILING", "AI_CLASSIFICATION_ABOVE_CEILING");
});

test("a draft job that failed with CONTEXT_TOO_LARGE, which writes no run, offers the start with CONTEXT_TOO_LARGE (D-22; Phase 14 D-33)", async () => {
  const h = await harnessPromise;
  const at = "2026-10-01T00:00:00.000Z";
  const assets: string[] = [];
  for (let index = 0; index < 101; index += 1) {
    assets.push(await h.createFixtureDocument(ASSET_UID, { name: `Manual start context asset ${index}`, dataClassification: "Internal" }));
  }
  sequence += 1;
  const requestId = await h.createFixtureDocument(REQUEST_UID, {
    requestNumber: `MANUAL-START-CONTEXT-${sequence}`, title: "Manual start context bound", requestStatus: "questionnaire-in-progress",
    requestor: h.users.owner, assignedAnalyst: h.users.analyst, informationAssets: assets,
  });
  const questionnaireId = await h.createFixtureDocument("api::csrm-questionnaire.csrm-questionnaire", {
    questionnaireNumber: `QUES-MANUAL-START-CONTEXT-${sequence}`, title: "Manual start context questionnaire", assessmentRequest: requestId,
    releasedAt: at, releasedBy: h.users.analyst, governanceLog: [{ schemaVersion: 1, kind: "released", at, by: h.users.analyst }],
  });
  await h.createFixtureDocument("api::csrm-question.csrm-question", {
    questionText: "Describe the service.", answerType: "Text", questionnaire: questionnaireId,
    options: { schemaVersion: 1, questionKey: "service", section: { key: "context", title: "Context", order: 1 }, order: 1, required: true },
    answer: { schemaVersion: 1, value: "A payroll service", state: "submitted", updatedAt: at, submittedAt: at },
  });
  const queued = await call(h, h.identities.analyst, "POST", generateDraftPath(questionnaireId));
  expectStatus(queued, 202, "QUEUED");
  const job = await waitForDraftJob(h, String(queued.body.data.jobId), "failed");
  assert.equal(job.failureCode, "CONTEXT_TOO_LARGE", "THE_JOB_FAILED_TOO_LARGE");
  assert.deepEqual(await h.listAiRunsForRequest(requestId), [], "NO_RUN");

  const started = await call(h, h.identities.analyst, "POST", startDraftPath(questionnaireId), {});
  expectStatus(started, 201, "STARTED");
  const stored = await h.getAssessment(String(started.body.data.documentId)) as Json | null;
  assert.equal((stored?.aiProvenance as Json).start.reason, "CONTEXT_TOO_LARGE", "CONTEXT_TOO_LARGE");
  assert.deepEqual(await h.listAiRunsForRequest(requestId), [], "STILL_NO_RUN");
});

test("with draft generation allowed and no failed run the draft start is MANUAL_START_NOT_AVAILABLE because generation-allowed; a completed run does not offer it either (D-22)", async () => {
  const h = await harnessPromise;
  const fixture = await answeredRequest(h, "ALLOWED");
  const before = await h.getRequest(fixture.requestId);
  const reply = await call(h, h.identities.analyst, "POST", startDraftPath(fixture.questionnaireId), {});
  expectStatus(reply, 409, "generation-allowed");
  assert.deepEqual(reply.body.error.details, { reason: "MANUAL_START_NOT_AVAILABLE", because: "generation-allowed" }, "generation-allowed");
  await draftRun(h, fixture, "failed");
  await draftRun(h, fixture, "completed");
  const again = await call(h, h.identities.analyst, "POST", startDraftPath(fixture.questionnaireId), {});
  expectStatus(again, 409, "A_LATER_COMPLETED_RUN");
  assert.equal(again.body.error.details.because, "generation-allowed", "THE_LATEST_RUN_DECIDES");
  assert.deepEqual(await h.getRequest(fixture.requestId), before, "NOTHING_WRITTEN");
});

test("while a draft job runs for the questionnaire the start is MANUAL_START_NOT_AVAILABLE because job-running, and after the draft exists because record-exists (D-22; T-22-38)", async () => {
  const h = await harnessPromise;
  const fixture = await answeredRequest(h, "RUNNING");
  let jobId = "";
  await h.withHeldAssessmentDraftProvider(async (reached) => {
    const queued = await call(h, h.identities.analyst, "POST", generateDraftPath(fixture.questionnaireId));
    expectStatus(queued, 202, "QUEUED");
    jobId = String(queued.body.data.jobId);
    await reached;
    const reply = await call(h, h.identities.analyst, "POST", startDraftPath(fixture.questionnaireId), {});
    expectStatus(reply, 409, "job-running");
    assert.deepEqual(reply.body.error.details, { reason: "MANUAL_START_NOT_AVAILABLE", because: "job-running" }, "job-running");
  });
  await waitForDraftJob(h, jobId, "completed");
  const exists = await call(h, h.identities.analyst, "POST", startDraftPath(fixture.questionnaireId), {});
  expectStatus(exists, 409, "record-exists");
  assert.deepEqual(exists.body.error.details, { reason: "MANUAL_START_NOT_AVAILABLE", because: "record-exists" }, "record-exists");
});

test("before the answers are submitted the draft start is refused by draft generation's own lifecycle rule, and a body other than {} is 400 (D-22)", async () => {
  const h = await harnessPromise;
  const fixture = await answeredRequest(h, "UNSUBMITTED");
  expectStatus(await call(h, h.identities.owner, "POST", questionnairePath(fixture.questionnaireId, "/revert_to_draft"), { reason: "Correct the payment file answer." }), 200, "JANE_RETURNS_HER_ANSWERS");
  await draftRun(h, fixture, "failed");
  const before = await h.getRequest(fixture.requestId);
  const reply = await call(h, h.identities.analyst, "POST", startDraftPath(fixture.questionnaireId), {});
  expectStatus(reply, 409, "NOT_SUBMITTED");
  assert.equal(reply.body.error.details?.reason, "QUESTIONNAIRE_NOT_SUBMITTED", "THE_LIFECYCLE_RULE_COMES_FIRST");
  const body = await call(h, h.identities.analyst, "POST", startDraftPath(fixture.questionnaireId), { reason: "GENERATION_FAILED" });
  expectStatus(body, 400, "A_BODY_IS_REFUSED");
  assert.deepEqual(await h.getRequest(fixture.requestId), before, "NOTHING_WRITTEN");
});

/* -------------------------------------------------------------------------------------------------------------------
 * Who may start (Task 3): the request's assigned analyst alone, in 13's order, and every refusal changes nothing
 * ----------------------------------------------------------------------------------------------------------------- */

/** Everything a start could write for the request: the request, its questionnaire and assessment, runs and stage rows. */
async function startSnapshot(h: Harness, requestId: string): Promise<unknown> {
  const request = await h.getRequest(requestId);
  const questionnaireId = (request?.questionnaire as Json | null)?.documentId;
  const assessmentId = (request?.assessment as Json | null)?.documentId;
  return {
    request,
    questionnaire: typeof questionnaireId === "string" ? await h.getQuestionnaire(questionnaireId) : null,
    assessment: typeof assessmentId === "string" ? await h.getAssessment(assessmentId) : null,
    runs: await h.listAiRunsForRequest(requestId),
    rows: await stageRows(h, requestId),
  };
}

async function expectRefusal(h: Harness, identity: string, path: string, requestId: string, status: number, reason: string | null, label: string): Promise<void> {
  const before = await startSnapshot(h, requestId);
  const reply = await call(h, identity, "POST", path, {});
  expectStatus(reply, status, label);
  if (reason !== null) assert.equal(reply.body.error?.details?.reason, reason, `${label}: ${reason}`);
  assert.equal(reply.body.data ?? null, null, `${label}: A_REFUSAL_SERVED_DATA`);
  assert.deepEqual(await startSnapshot(h, requestId), before, `${label}: A_REFUSAL_WROTE`);
}

test("only the assignee starts a questionnaire without AI: Sam NOT_ASSIGNED_ANALYST, nobody assigned REQUEST_UNASSIGNED, Bob's own request OWN_REQUEST before MANUAL_START_NOT_AVAILABLE, and the Admin, Jane and the service identity 403, each writing nothing (G-1; 13 D-10; D-22)", async () => {
  const h = await harnessPromise;
  await recordCeiling(h, "Internal");
  const assigned = await submittedRequest(h, "Restricted");
  await expectRefusal(h, h.identities.secondAnalyst, startQuestionnairePath(assigned.requestId), assigned.requestId, 403, "NOT_ASSIGNED_ANALYST", "SAM");
  for (const [identity, label] of [[h.identities.admin, "ADMIN"], [h.identities.owner, "JANE"], [h.identities.serviceAnalystAgent, "SERVICE"], [h.identities.analystAgent, "AGENT"]] as const) {
    await expectRefusal(h, identity, startQuestionnairePath(assigned.requestId), assigned.requestId, 403, null, label);
  }
  const unassigned = await submittedRequest(h, "Restricted", { assignee: null });
  await expectRefusal(h, h.identities.analyst, startQuestionnairePath(unassigned.requestId), unassigned.requestId, 409, "REQUEST_UNASSIGNED", "UNASSIGNED");
  const bobs = await submittedRequest(h, "Restricted", { requestor: h.users.analyst });
  await expectRefusal(h, h.identities.analyst, startQuestionnairePath(bobs.requestId), bobs.requestId, 403, "OWN_REQUEST", "OWN_REQUEST");
  // Generation is allowed for an Internal request, so MANUAL_START_NOT_AVAILABLE also applies: OWN_REQUEST comes first.
  const bobsAllowed = await submittedRequest(h, "Internal", { requestor: h.users.analyst });
  await expectRefusal(h, h.identities.analyst, startQuestionnairePath(bobsAllowed.requestId), bobsAllowed.requestId, 403, "OWN_REQUEST", "OWN_REQUEST_FIRST");
  // The assignee still starts it.
  expectStatus(await call(h, h.identities.analyst, "POST", startQuestionnairePath(assigned.requestId), {}), 201, "BOB_STARTS");
});

test("only the assignee starts a draft without AI: Sam NOT_ASSIGNED_ANALYST, Bob's own request OWN_REQUEST, nobody assigned REQUEST_UNASSIGNED, and the Admin, Jane and the service identity 403, each writing nothing (G-1; 13 D-10; D-22)", async () => {
  const h = await harnessPromise;
  const fixture = await answeredRequest(h, "WHO");
  await draftRun(h, fixture, "failed");
  await expectRefusal(h, h.identities.secondAnalyst, startDraftPath(fixture.questionnaireId), fixture.requestId, 403, "NOT_ASSIGNED_ANALYST", "SAM");
  for (const [identity, label] of [[h.identities.admin, "ADMIN"], [h.identities.owner, "JANE"], [h.identities.serviceAnalystAgent, "SERVICE"], [h.identities.analystAgent, "AGENT"]] as const) {
    await expectRefusal(h, identity, startDraftPath(fixture.questionnaireId), fixture.requestId, 403, null, label);
  }
  await h.updateFixtureDocument(REQUEST_UID, fixture.requestId, { requestor: h.users.analyst });
  await expectRefusal(h, h.identities.analyst, startDraftPath(fixture.questionnaireId), fixture.requestId, 403, "OWN_REQUEST", "OWN_REQUEST");
  await h.updateFixtureDocument(REQUEST_UID, fixture.requestId, { requestor: h.users.owner });
  await h.updateFixtureDocument(REQUEST_UID, fixture.requestId, { assignedAnalyst: null });
  await expectRefusal(h, h.identities.analyst, startDraftPath(fixture.questionnaireId), fixture.requestId, 409, "REQUEST_UNASSIGNED", "UNASSIGNED");
  await h.updateFixtureDocument(REQUEST_UID, fixture.requestId, { assignedAnalyst: h.users.analyst });
  expectStatus(await call(h, h.identities.analyst, "POST", startDraftPath(fixture.questionnaireId), {}), 201, "BOB_STARTS");
});

test("Jane's reads of the records started without AI say no AI assisted them and carry no generation facts (12 D-23; INT-06)", async () => {
  const h = await harnessPromise;
  const { requestId } = await submittedRequest(h, "Restricted");
  await recordCeiling(h, "Internal");
  const started = await call(h, h.identities.analyst, "POST", startQuestionnairePath(requestId), {});
  expectStatus(started, 201, "STARTED");
  const questionnaireId = String(started.body.data.documentId);
  expectStatus(await call(h, h.identities.analyst, "POST", questionnairePath(questionnaireId, "/questions"), {
    questionText: "Which payroll processor holds the payment file?", answerType: "Long text", required: false,
    section: { key: "payment", title: "Payment processing", order: 1 }, order: 1,
  }), 200, "BOB_ADDS_A_QUESTION");
  expectStatus(await call(h, h.identities.analyst, "POST", questionnairePath(questionnaireId, "/release")), 200, "BOB_RELEASES");
  const janeRead = await call(h, h.identities.owner, "GET", questionnairePath(questionnaireId));
  expectStatus(janeRead, 200, "JANE_READS_IT");
  assert.equal(janeRead.body.data.aiAssisted, false, "JANE'S_QUESTIONNAIRE_READS_AS_AI_ASSISTED");
  assert.equal("generation" in janeRead.body.data, false, "JANE'S_QUESTIONNAIRE_CARRIES_GENERATION_FACTS");

  const fixture = await answeredRequest(h, "JANE-READS");
  await draftRun(h, fixture, "failed");
  const draft = await call(h, h.identities.analyst, "POST", startDraftPath(fixture.questionnaireId), {});
  expectStatus(draft, 201, "DRAFT_STARTED");
  const stored = await h.getAssessment(String(draft.body.data.documentId));
  const scope = mounted("api", "csrm-assessment", "services", "assessment-scope.js") as {
    projectReleasedAssessmentDetail: (document: unknown) => Json;
    projectAssessmentGenerationFacts: (document: unknown) => Json | null;
  };
  const released = scope.projectReleasedAssessmentDetail(stored);
  assert.equal(released.aiAssisted, false, "JANE'S_ASSESSMENT_READS_AS_AI_ASSISTED");
  assert.equal(released.generatedBy, undefined, "JANE'S_ASSESSMENT_NAMES_WHO_GENERATED_IT");
  // 22-15 (D-23): the analyst's facts say how the draft began, with every AI fact null; Jane's projection never does.
  const analystFacts = scope.projectAssessmentGenerationFacts(stored);
  assert.equal(analystFacts?.generatedAt, null, "THE_DRAFT_HAS_A_GENERATION_DATE");
  // The ceiling recorded above still stands, so the draft's recorded reason is the ceiling, which outranks the failed run.
  assert.equal((analystFacts?.manualStart as Json | null)?.reason, "AI_CLASSIFICATION_ABOVE_CEILING", "THE_DRAFT'S_MANUAL_ORIGIN");
  assert.equal(JSON.stringify(released).includes("manualStart"), false, "JANE'S_PROJECTION_CARRIES_THE_MANUAL_ORIGIN");
});

/* -------------------------------------------------------------------------------------------------------------------
 * 22-15 Task 1 (D-03 item 8; D-22; 22-UI-SPEC §11.1): the jobs read tells each analyst whether a start without AI is
 * available, why, whether they may start it, what blocks them and who the assignee is, so the cards derive nothing.
 * ----------------------------------------------------------------------------------------------------------------- */

const generationJobsPath = (requestId: string) => `/api/v1/assessment_requests/${encodeURIComponent(requestId)}/generation_jobs`;

/** The jobs read's manual start block, as `identity` reads it. */
async function manualStartOf(h: Harness, identity: string, requestId: string, label: string): Promise<Json> {
  const reply = await call(h, identity, "GET", generationJobsPath(requestId));
  expectStatus(reply, 200, label);
  const aiPolicy = reply.body.data?.aiPolicy as Json | undefined;
  assert.ok(aiPolicy && "manualStart" in aiPolicy, `${label}: THE_POLICY_HAS_NO_MANUAL_START`);
  return aiPolicy.manualStart as Json;
}

test("the jobs read tells Bob, the assignee, that he can start the questionnaire without AI under the Admin's ceiling, and tells Sam who can (D-03 item 8; D-22)", async () => {
  const h = await harnessPromise;
  const { requestId } = await submittedRequest(h, "Restricted");
  await recordCeiling(h, "Internal");
  const bob = { documentId: h.users.analyst, displayName: "Bob Doe" };

  assert.deepEqual(await manualStartOf(h, h.identities.analyst, requestId, "BOB"), {
    questionnaire: { available: true, reason: "AI_CLASSIFICATION_ABOVE_CEILING", viewerMayStart: true, blockedBy: null, assignee: bob },
    assessmentDraft: null,
  }, "BOB_MAY_START");
  assert.deepEqual(await manualStartOf(h, h.identities.secondAnalyst, requestId, "SAM"), {
    questionnaire: { available: true, reason: "AI_CLASSIFICATION_ABOVE_CEILING", viewerMayStart: false, blockedBy: "NOT_ASSIGNED_ANALYST", assignee: bob },
    assessmentDraft: null,
  }, "SAM_IS_TOLD_WHO_CAN");

  const unassigned = await submittedRequest(h, "Restricted", { assignee: null });
  assert.deepEqual(await manualStartOf(h, h.identities.analyst, unassigned.requestId, "UNASSIGNED"), {
    questionnaire: { available: true, reason: "AI_CLASSIFICATION_ABOVE_CEILING", viewerMayStart: false, blockedBy: "REQUEST_UNASSIGNED", assignee: null },
    assessmentDraft: null,
  }, "NOBODY_IS_ASSIGNED");

  const bobs = await submittedRequest(h, "Restricted", { requestor: h.users.analyst });
  assert.deepEqual(await manualStartOf(h, h.identities.analyst, bobs.requestId, "OWN_REQUEST"), {
    questionnaire: { available: true, reason: "AI_CLASSIFICATION_ABOVE_CEILING", viewerMayStart: false, blockedBy: "OWN_REQUEST", assignee: bob },
    assessmentDraft: null,
  }, "BOB'S_OWN_REQUEST");

  // Once the questionnaire exists the start is no longer available, for anyone.
  expectStatus(await call(h, h.identities.analyst, "POST", startQuestionnairePath(requestId), {}), 201, "BOB_STARTS");
  assert.deepEqual(await manualStartOf(h, h.identities.analyst, requestId, "STARTED"), {
    questionnaire: { available: false, reason: null, viewerMayStart: false, blockedBy: null, assignee: bob },
    assessmentDraft: null,
  }, "THE_RECORD_EXISTS");
});

test("with generation allowed the jobs read offers no start without AI, and the draft's state appears only at its own lifecycle point (D-22)", async () => {
  const h = await harnessPromise;
  const bob = { documentId: h.users.analyst, displayName: "Bob Doe" };
  const allowed = await submittedRequest(h, "Internal");
  assert.deepEqual(await manualStartOf(h, h.identities.analyst, allowed.requestId, "ALLOWED"), {
    questionnaire: { available: false, reason: null, viewerMayStart: false, blockedBy: null, assignee: bob },
    assessmentDraft: null,
  }, "GENERATION_ALLOWED");

  const fixture = await answeredRequest(h, "JOBS-READ");
  assert.deepEqual(await manualStartOf(h, h.identities.analyst, fixture.requestId, "DRAFT_ALLOWED"), {
    questionnaire: null,
    assessmentDraft: { available: false, reason: null, viewerMayStart: false, blockedBy: null, assignee: bob },
  }, "DRAFT_GENERATION_ALLOWED");
  await draftRun(h, fixture, "failed");
  assert.deepEqual(await manualStartOf(h, h.identities.analyst, fixture.requestId, "DRAFT_FAILED"), {
    questionnaire: null,
    assessmentDraft: { available: true, reason: "GENERATION_FAILED", viewerMayStart: true, blockedBy: null, assignee: bob },
  }, "THE_DRAFT_RUN_FAILED");
  assert.deepEqual((await manualStartOf(h, h.identities.secondAnalyst, fixture.requestId, "DRAFT_SAM")).assessmentDraft,
    { available: true, reason: "GENERATION_FAILED", viewerMayStart: false, blockedBy: "NOT_ASSIGNED_ANALYST", assignee: bob }, "SAM_IS_TOLD_WHO_CAN_START_THE_DRAFT");
  expectStatus(await call(h, h.identities.analyst, "POST", startDraftPath(fixture.questionnaireId), {}), 201, "BOB_STARTS_THE_DRAFT");
  assert.deepEqual((await manualStartOf(h, h.identities.analyst, fixture.requestId, "DRAFT_STARTED")).assessmentDraft,
    { available: false, reason: null, viewerMayStart: false, blockedBy: null, assignee: bob }, "THE_DRAFT_EXISTS");
});

/* -------------------------------------------------------------------------------------------------------------------
 * 22-15 Task 2 (D-23; X-80; T-22-39): the analyst's questionnaire and assessment reads say how a record began; the
 * Requestor's and participants' views say nothing about it, and nothing about AI.
 * ----------------------------------------------------------------------------------------------------------------- */

const AI_FACTS_NULL = { generatedAt: null, generatedBy: null, providerName: null, providerVersion: null, runId: null, aiInputsChanged: null };

async function waitForQuestionnaireJob(h: Harness, jobId: string, status: string): Promise<Json> {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const reply = await call(h, h.identities.analyst, "GET", `/api/v1/questionnaire_generation_jobs/${encodeURIComponent(jobId)}`);
    if (reply.status === 200 && reply.body.data?.status === status) return reply.body.data as Json;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`QUESTIONNAIRE_JOB_NOT_${status}`);
}

test("Bob's questionnaire read of a questionnaire started without AI carries generation.manualStart, by Bob with the start's instant and reason, every AI fact null; a generated one carries manualStart null (D-23; X-80)", async () => {
  const h = await harnessPromise;
  const { requestId } = await submittedRequest(h, "Restricted");
  await recordCeiling(h, "Internal");
  const started = await call(h, h.identities.analyst, "POST", startQuestionnairePath(requestId), {});
  expectStatus(started, 201, "STARTED");
  const questionnaireId = String(started.body.data.documentId);
  const entry = governanceLogOf(await h.getQuestionnaire(questionnaireId))[0];

  const read = await call(h, h.identities.analyst, "GET", questionnairePath(questionnaireId));
  expectStatus(read, 200, "BOB_READS_IT");
  assert.equal(read.body.data.aiAssisted, false, "NOT_AI_ASSISTED");
  const { openProposals, ...generation } = read.body.data.generation as Json;
  assert.deepEqual(generation, {
    ...AI_FACTS_NULL,
    manualStart: { by: { documentId: h.users.analyst, displayName: "Bob Doe" }, at: entry.at, reason: "AI_CLASSIFICATION_ABOVE_CEILING" },
  }, "THE_MANUAL_ORIGIN");
  assert.equal(openProposals, 0, "NO_OPEN_PROPOSALS");
  assert.equal(read.text.includes("started-without-ai"), false, "THE_READ_CARRIES_THE_INTERNAL_KIND");

  // A questionnaire generated through the provider reads as before, with no manual origin.
  const generatedRequest = await submittedRequest(h, "Internal");
  const queued = await call(h, h.identities.analyst, "POST", `/api/v1/assessment_requests/${encodeURIComponent(generatedRequest.requestId)}/generate_questionnaire`);
  expectStatus(queued, 202, "QUEUED");
  const job = await waitForQuestionnaireJob(h, String(queued.body.data.jobId), "completed");
  const generatedId = String((job.questionnaire as Json).documentId);
  const generatedRead = await call(h, h.identities.analyst, "GET", questionnairePath(generatedId));
  expectStatus(generatedRead, 200, "BOB_READS_THE_GENERATED_ONE");
  const generatedFacts = generatedRead.body.data.generation as Json;
  assert.equal(typeof generatedFacts.generatedAt, "string", "GENERATED");
  assert.equal(generatedFacts.manualStart, null, "A_GENERATED_QUESTIONNAIRE_HAS_NO_MANUAL_ORIGIN");
  assert.equal(generatedRead.body.data.aiAssisted, true, "AI_ASSISTED");
});

test("Bob's assessment read of a draft started without AI carries generation.manualStart with GENERATION_FAILED; a generated draft carries manualStart null (D-23; X-80)", async () => {
  const h = await harnessPromise;
  const fixture = await answeredRequest(h, "FACTS");
  await draftRun(h, fixture, "failed");
  const started = await call(h, h.identities.analyst, "POST", startDraftPath(fixture.questionnaireId), {});
  expectStatus(started, 201, "STARTED");
  const assessmentId = String(started.body.data.documentId);
  const stored = await h.getAssessment(assessmentId) as Json | null;
  const start = (stored?.aiProvenance as Json).start as Json;

  const read = await call(h, h.identities.analyst, "GET", `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}`);
  expectStatus(read, 200, "BOB_READS_IT");
  assert.deepEqual(read.body.data.generation, {
    ...AI_FACTS_NULL,
    manualStart: { by: { documentId: h.users.analyst, displayName: "Bob Doe" }, at: start.at, reason: "GENERATION_FAILED" },
  }, "THE_MANUAL_ORIGIN");

  const generated = await answeredRequest(h, "FACTS-GENERATED");
  const queued = await call(h, h.identities.analyst, "POST", generateDraftPath(generated.questionnaireId));
  expectStatus(queued, 202, "QUEUED");
  const job = await waitForDraftJob(h, String(queued.body.data.jobId), "completed");
  const generatedRead = await call(h, h.identities.analyst, "GET", `/api/v1/risk_assessments/${encodeURIComponent(String(job.assessmentId))}`);
  expectStatus(generatedRead, 200, "BOB_READS_THE_GENERATED_DRAFT");
  const generatedFacts = generatedRead.body.data.generation as Json;
  assert.equal(typeof generatedFacts.generatedAt, "string", "GENERATED");
  assert.equal(generatedFacts.manualStart, null, "A_GENERATED_DRAFT_HAS_NO_MANUAL_ORIGIN");
});

test("Jane's questionnaire read and her participant assessment read of records started without AI say aiAssisted false and carry neither manualStart nor started-without-ai (12 D-23; INT-06 criterion 3; T-22-39)", async () => {
  const h = await harnessPromise;
  const { requestId } = await submittedRequest(h, "Restricted");
  await recordCeiling(h, "Internal");
  const started = await call(h, h.identities.analyst, "POST", startQuestionnairePath(requestId), {});
  expectStatus(started, 201, "STARTED");
  const questionnaireId = String(started.body.data.documentId);
  expectStatus(await call(h, h.identities.analyst, "POST", questionnairePath(questionnaireId, "/questions"), {
    questionText: "Which payroll processor holds the payment file?", answerType: "Long text", required: false,
    section: { key: "payment", title: "Payment processing", order: 1 }, order: 1,
  }), 200, "BOB_ADDS_A_QUESTION");
  expectStatus(await call(h, h.identities.analyst, "POST", questionnairePath(questionnaireId, "/release")), 200, "BOB_RELEASES");
  const janeQuestionnaire = await call(h, h.identities.owner, "GET", questionnairePath(questionnaireId));
  expectStatus(janeQuestionnaire, 200, "JANE_READS_THE_QUESTIONNAIRE");
  assert.equal(janeQuestionnaire.body.data.aiAssisted, false, "JANE'S_QUESTIONNAIRE_READS_AS_AI_ASSISTED");
  for (const word of ["manualStart", "started-without-ai"]) assert.equal(janeQuestionnaire.text.includes(word), false, `JANE'S_QUESTIONNAIRE_CARRIES_${word}`);

  const fixture = await answeredRequest(h, "FACTS-JANE");
  await draftRun(h, fixture, "failed");
  const draft = await call(h, h.identities.analyst, "POST", startDraftPath(fixture.questionnaireId), {});
  expectStatus(draft, 201, "DRAFT_STARTED");
  const assessmentId = String(draft.body.data.documentId);
  // The participant gate (Phase 17 D-22), written as rounds write it: Jane reads the draft as a participant from here.
  await h.updateFixtureDocument("api::csrm-assessment.csrm-assessment", assessmentId, { sharedWithParticipantsAt: new Date().toISOString(), sharedWithParticipantsBy: h.users.analyst });
  const janeAssessment = await call(h, h.identities.owner, "GET", `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}`);
  expectStatus(janeAssessment, 200, "JANE_READS_THE_DRAFT_AS_A_PARTICIPANT");
  assert.equal(janeAssessment.body.data.actor, "participant", "THE_PARTICIPANT_PROJECTION");
  assert.equal(janeAssessment.body.data.aiAssisted, false, "JANE'S_ASSESSMENT_READS_AS_AI_ASSISTED");
  for (const word of ["manualStart", "started-without-ai", "GENERATION_FAILED"]) assert.equal(janeAssessment.text.includes(word), false, `JANE'S_ASSESSMENT_CARRIES_${word}`);
});

/*
 * 22-15 Task 3 (P22-E1 item 6, option (a); 22-UI-SPEC pilot amendment 11; INT-06; T-22-40b): the request read and
 * My requests call a questionnaire started without AI "Questionnaire started", never "Questionnaire generated", with the
 * sentences the pilot approved; once released, the step stays "Questionnaire started".
 */
test("a questionnaire started without AI reads Questionnaire started on Bob's and Jane's request reads and Jane's My requests, never Questionnaire generated (P22-E1 item 6; INT-06)", async () => {
  const h = await harnessPromise;
  const { requestId } = await submittedRequest(h, "Restricted");
  await recordCeiling(h, "Internal");
  const started = await call(h, h.identities.analyst, "POST", startQuestionnairePath(requestId), {});
  expectStatus(started, 201, "STARTED");
  const questionnaireId = String(started.body.data.documentId);
  const requestPath = `/api/csrm-assessment-requests/${encodeURIComponent(requestId)}`;
  const startedStep = { key: "questionnaire-started", label: "Questionnaire started" };

  const bob = await call(h, h.identities.analyst, "GET", requestPath);
  expectStatus(bob, 200, "BOB_READS_THE_REQUEST");
  const bobLifecycle = bob.body.data.lifecycle as Json;
  assert.equal(bobLifecycle.currentKey, "questionnaire-started", "BOB_STEP_KEY");
  assert.equal(bobLifecycle.currentLabel, "Questionnaire started", "BOB_STEP_LABEL");
  assert.equal((bobLifecycle.steps as Json[]).length, 10, "BOB_TEN_STEPS");
  assert.deepEqual((bobLifecycle.steps as Json[])[2], { ...startedStep, state: "current" }, "BOB_THIRD_STEP");
  assert.deepEqual(bobLifecycle.nextAction, {
    actor: "analyst", holder: "analyst", summary: "Add questions, then release the questionnaire.", href: `/app/review/questionnaires/${encodeURIComponent(questionnaireId)}`,
  }, "BOB_NEXT_ACTION");
  assert.equal(bob.text.includes("Questionnaire generated"), false, "BOB_READS_GENERATED");

  const jane = await call(h, h.identities.owner, "GET", requestPath);
  expectStatus(jane, 200, "JANE_READS_THE_REQUEST");
  const janeLifecycle = jane.body.data.lifecycle as Json;
  assert.equal(janeLifecycle.currentKey, "questionnaire-started", "JANE_STEP_KEY");
  assert.deepEqual((janeLifecycle.steps as Json[])[2], { ...startedStep, state: "current" }, "JANE_THIRD_STEP");
  assert.deepEqual(janeLifecycle.nextAction, { actor: "requestor", holder: "analyst", summary: "Bob Doe is preparing your questionnaire before sending it to you." }, "JANE_NEXT_ACTION");
  assert.equal(jane.text.includes("Questionnaire generated"), false, "JANE_READS_GENERATED");
  assert.equal(jane.text.includes("started-without-ai"), false, "JANE_READS_THE_INTERNAL_KIND");

  let item: Json | undefined;
  for (let page = 1; item === undefined && page <= 50; page += 1) {
    const list = await call(h, h.identities.owner, "GET", `/api/v1/my_requests?pageSize=50&page=${page}`);
    expectStatus(list, 200, "JANE_READS_MY_REQUESTS");
    item = (list.body.data as Json[]).find((row) => row.documentId === requestId);
    if ((list.body.meta as Json).pagination.pageCount <= page) break;
  }
  assert.ok(item, "JANE_MY_REQUESTS_ITEM_MISSING");
  assert.deepEqual(item.stage, startedStep, "JANE_MY_REQUESTS_STAGE");
  assert.equal(JSON.stringify(item).includes("Questionnaire generated"), false, "JANE_MY_REQUESTS_READS_GENERATED");

  expectStatus(await call(h, h.identities.analyst, "POST", questionnairePath(questionnaireId, "/questions"), {
    questionText: "Which payroll processor holds the payment file?", answerType: "Long text", required: false,
    section: { key: "payment", title: "Payment processing", order: 1 }, order: 1,
  }), 200, "BOB_ADDS_A_QUESTION");
  expectStatus(await call(h, h.identities.analyst, "POST", questionnairePath(questionnaireId, "/release")), 200, "BOB_RELEASES");
  const afterRelease = await call(h, h.identities.owner, "GET", requestPath);
  expectStatus(afterRelease, 200, "JANE_READS_IT_RELEASED");
  assert.equal(afterRelease.body.data.lifecycle.currentKey, "questionnaire-released", "RELEASED_STEP");
  assert.deepEqual(afterRelease.body.data.lifecycle.steps[2], { ...startedStep, state: "completed" }, "STARTED_STEP_COMPLETED");
  assert.equal(afterRelease.text.includes("Questionnaire generated"), false, "RELEASED_READS_GENERATED");
});
