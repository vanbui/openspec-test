import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import test, { after } from "node:test";

import { CSRM_ANALYST_INSIGHT_OPERATIONS } from "../src/api/csrm-analyst-insight/operations";
import {
  HUMAN_ANALYST_ONLY_OPERATIONS as POLICY_HUMAN_ANALYST_ONLY_OPERATIONS,
  SERVICE_IDENTITY_REFUSED_OPERATIONS as POLICY_SERVICE_IDENTITY_REFUSED_OPERATIONS,
} from "../src/policies/csrm-authorization";
import {
  FIXTURE_TITLE_PATTERN,
  HUMAN_ANALYST_ONLY_OPERATIONS,
  SERVICE_IDENTITY_REFUSED_OPERATIONS,
  LEAK_PATTERN,
  MATRIX_ACTORS,
  MATRIX_SAVED_VIEW_DEFINITION,
  MATRIX_SHARED_VIEW_NAME,
  MISSING_TOKEN_STATUS_BY_FAMILY,
  matrixRows,
  tokenFamilyOf,
  type MatrixActor,
  type MatrixFixtures,
  type MatrixProbe,
  type MatrixRow,
  type MatrixVariant,
} from "./fixtures/authorization-matrix";
import { citedTestBody, provenanceFailures, type ProbeProvenance } from "./helpers/matrix-provenance";
import { seedReleasedTrackedAssessment, startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";
import { notify } from "../src/api/csrm-notification/services/notification-service";

/*
 * Phase 8 D-16, D-17 and the server half of D-18: every served operation of the
 * mounted Strapi is stated and proven for six callers, keyed to the checked-in
 * inventory docs/references/served-operations.json, so a route without a stated
 * outcome fails the suite. Denials are proven to leave persistence unchanged and
 * to disclose no record, and the "My" rows prove owner scoping for every actor.
 *
 * AUTHORIZATION_MATRIX_OBSERVE=1 records each observed status instead of
 * asserting it and prints the observations when the harness closes (D-51: the
 * missing-token status per family was recorded from such a run). It runs only
 * through `pnpm --filter @idambox/backend authorization-matrix:observe`: the
 * everyday test script refuses it, CI refuses it here, and an observing run
 * still fails when any status differs from its row (SR-07).
 */

// Tests compile into `.tmp/tests-dist/tests`; three parents resolve apps/backend, two more the repository root.
const strapiDir = path.resolve(__dirname, "..", "..", "..");
const repositoryDir = path.resolve(strapiDir, "..", "..");
const testsDir = path.join(strapiDir, "tests");

type InventoryServedRow = {
  method: string;
  path: string;
  catalogueUrl: string;
  authStrategies: string[] | null;
  policyOperation: string | null;
};
type InventoryPluginRow = { method: string; path: string; plugin: string };
type Inventory = { served: InventoryServedRow[]; pluginRoutes: InventoryPluginRow[] };

const inventory = JSON.parse(
  readFileSync(path.join(repositoryDir, "docs", "references", "served-operations.json"), "utf8"),
) as Inventory;
const servedByOperation = new Map(inventory.served.map((row) => [row.catalogueUrl, row]));
const pluginOperations = new Set(inventory.pluginRoutes.map((row) => `${row.method}:${row.path}`));

const OBSERVE = process.env.AUTHORIZATION_MATRIX_OBSERVE === "1";
if (OBSERVE && process.env.CI) {
  throw new Error("MAINTENANCE_SWITCH_UNDER_CI: AUTHORIZATION_MATRIX_OBSERVE turns the matrix into a recorder and never runs in CI");
}
type Observation = { operation: string; actor: MatrixActor; expected: number; observed: number };
const observations: Observation[] = [];

// Strapi holds one instance per process, so the LMS rows run in a child process of this file that skips the CSRM harness.
const LMS_MATRIX_CHILD = process.env.AUTHORIZATION_MATRIX_LMS_CHILD === "1";
// The child reports on its own stdout, so it must not inherit the parent runner's test context.
const { NODE_TEST_CONTEXT: _parentTestContext, ...launchEnvironment } = process.env;
const harnessPromise = LMS_MATRIX_CHILD ? new Promise<AuthorizationHttpHarness>(() => undefined) : startAuthorizationHttpHarness();
if (!LMS_MATRIX_CHILD) after(async () => {
  const mismatches = observations.filter((observation) => observation.expected !== observation.observed);
  if (OBSERVE) console.log(`MATRIX_OBSERVATIONS ${JSON.stringify({ requests: observations.length, mismatches })}`);
  await (await harnessPromise).close();
  // Observing records every status, but a status that differs from its row still fails the run.
  assert.deepEqual(mismatches, [], `MATRIX_OBSERVED_MISMATCHES: ${mismatches.length} observed statuses differ from their rows`);
});

/*
 * IN-204: the AI proposal decision row's target, a draft assessment on Jane's request whose one Risk holds a readable
 * AI record. Its run is real and its history empty, so a decision a guard failed to refuse would be recorded and seen.
 * The decision operation reads only the run's history, so the run is the simplest one the harness records.
 */
async function seedAiDecisionFixture(harness: AuthorizationHttpHarness): Promise<MatrixFixtures["aiDecision"]> {
  const request = await harness.createAssessmentRequestFixture({ requestNumber: "MATRIX-AI-DECISIONS", title: "Matrix AI decisions", requestStatus: "risk-assessment-drafted", requestor: "owner" });
  const { context } = await harness.buildAssessmentContextFixture({ operation: "questionnaire-generation", requestId: request });
  const run = await harness.createAiRunFixture({ operation: "questionnaire-generation", initiatedBy: harness.users.analyst,
    providerName: "deterministic-questionnaire-generation", providerVersion: "2", assessmentRequest: request, contextSummary: context.summary });
  const assessment = await harness.createFixtureDocument("api::csrm-assessment.csrm-assessment", { assessmentNumber: "ASM-2026-MXAI01", assessmentStatus: "draft", assessmentRequest: request });
  const risk = await harness.createRiskRegisterFixture(assessment, { riskNumber: "RSK-2026-MXAI01", issueStatement: "Matrix AI issue", riskStatement: "Matrix AI risk", aiProvenance: {
    schemaVersion: 1, runId: run, proposalKey: "risk-1", uncitedClaims: [], suggestions: [], adjustments: [],
    fields: { riskStatement: { state: "accepted", sources: [], by: harness.users.analyst, at: "2026-10-01T00:00:00.000Z" }, issueStatement: { state: "proposed", sources: [] } },
  } });
  return { assessment, risk, run };
}

/* Phase 15 (15-09): Jane's released, submitted UAT-A-like questionnaire, for the questionnaire AI rows. */
async function seedQuestionnaireAiFixture(harness: AuthorizationHttpHarness): Promise<MatrixFixtures["questionnaireAi"]> {
  const { requestId, questionnaireId } = await harness.seedUatALikeRequest("MATRIX-AI-PROPOSALS");
  const questionnaire = await harness.getQuestionnaire(questionnaireId);
  const optional = ((questionnaire?.questions ?? []) as Array<Record<string, unknown>>).find((question) => question.questionText === "Other recovery notes?");
  if (!optional) throw new Error("MATRIX_AI_OPTIONAL_QUESTION_MISSING");
  return { request: requestId, questionnaire: questionnaireId, optionalQuestion: String(optional.documentId) };
}

/* Phase 16 (16-05): a draft assessment on Jane's request with one active Risk, for the curation rows. */
async function seedCurationFixture(harness: AuthorizationHttpHarness): Promise<MatrixFixtures["curation"]> {
  const request = await harness.createAssessmentRequestFixture({ requestNumber: "MATRIX-CURATION", title: "Matrix curation", requestStatus: "risk-assessment-drafted", requestor: "owner" });
  const assessment = await harness.createFixtureDocument("api::csrm-assessment.csrm-assessment", { assessmentNumber: "ASM-2026-MXCUR1", assessmentStatus: "draft", assessmentRequest: request });
  const risk = await harness.createRiskRegisterFixture(assessment, { riskNumber: "RSK-2026-MXCUR1", riskStatement: "Matrix curation risk" });
  return { assessment, risk };
}

/*
 * Phase 16 (16-09): a draft assessment on Jane's request with one active Risk and one "Suggest more risks" job that
 * failed (its provider refused once), for the risk AI proposal rows: the job read reads it and the retry row names it.
 */
type CompiledRiskProposalWorkflow = {
  startRiskSuggestions: (input: { strapi: unknown; assessmentId: string; body?: unknown; viewer: { documentId: string; humanAnalyst: boolean } }) => Promise<Record<string, unknown>>;
  settledRiskProposalJob: (strapi: unknown, jobId: string) => Promise<Record<string, unknown> | null>;
};
async function seedRiskAiProposalsFixture(harness: AuthorizationHttpHarness): Promise<MatrixFixtures["riskAiProposals"]> {
  const request = await harness.createAssessmentRequestFixture({ requestNumber: "MATRIX-RISK-AI", title: "Matrix risk AI proposals", requestStatus: "risk-assessment-drafted", requestor: "owner" });
  const assessment = await harness.createFixtureDocument("api::csrm-assessment.csrm-assessment", { assessmentNumber: "ASM-2026-MXRAI1", assessmentStatus: "draft", assessmentRequest: request });
  const risk = await harness.createRiskRegisterFixture(assessment, { riskNumber: "RSK-2026-MXRAI1", riskStatement: "Matrix risk AI proposal risk", riskCause: "Matrix cause" });
  const failedJob = await harness.withBackendFixture(async (backend) => {
    const workflow = require(path.join(strapiDir, "dist", "src", "csrm", "ai", "risk-proposals", "risk-proposal-workflow.js")) as CompiledRiskProposalWorkflow;
    const provider = (require(path.join(strapiDir, "dist", "src", "csrm", "ai", "risk-proposals", "deterministic-risk-proposal-provider.js")) as { deterministicRiskProposalProvider: { suggest: (...args: unknown[]) => Promise<unknown> } }).deterministicRiskProposalProvider;
    const original = provider.suggest;
    provider.suggest = async () => { throw new Error("matrix fixture provider failure"); };
    try {
      const started = await workflow.startRiskSuggestions({ strapi: backend, assessmentId: assessment, viewer: { documentId: harness.users.analyst, humanAnalyst: true } });
      const job = await workflow.settledRiskProposalJob(backend, String(started.jobId));
      if (job?.status !== "failed") throw new Error(`MATRIX_RISK_AI_JOB_DID_NOT_FAIL_${String(job?.status)}`);
      return String(started.jobId);
    } finally {
      provider.suggest = original;
    }
  });
  return { assessment, risk, failedJob };
}

/* WR-203: a request of Jane's holding one real note of hers, for the rows that name a note. */
async function seedNotesFixture(harness: AuthorizationHttpHarness): Promise<MatrixFixtures["notes"]> {
  const request = await harness.createAssessmentRequestFixture({
    requestNumber: "MATRIX-NOTES", title: "Matrix notes request", requestStatus: "submitted", requestor: "owner", submittedDate: "2026-10-01T00:00:00.000Z",
  });
  const [note] = await harness.seedRequestNotes(request, [
    { part: "requestor", sequence: 1, postedAt: "2026-10-02T00:00:00.000Z", body: "Matrix note on the request.", changesAiInputs: false },
  ]);
  return { request, note };
}

/* 14-06 (D-16, D-18): a draft of Jane's that only the attachment rows touch; 14-07 (D-23) adds one clean file to it. */
async function seedAttachmentsFixture(harness: AuthorizationHttpHarness): Promise<MatrixFixtures["attachments"]> {
  const draft = await harness.createAssessmentRequestFixture({
    requestNumber: "MATRIX-ATTACHMENTS", title: "Matrix attachments draft", requestStatus: "draft", requestor: "owner",
  });
  // 14-07 (D-23): one clean file with real stored bytes, for the download row.
  const [attachment] = await harness.seedRequestAttachments(draft, 1);
  assert.ok(attachment, "MATRIX_ATTACHMENT_FIXTURE_MISSING");
  return { draft, attachment };
}

/*
 * Phase 19.1 (19.1-04): one note-added notification told to Jane about the notes request, written through notify inside
 * a transaction as every notification is, for the mark row.
 */
async function seedNotificationsFixture(harness: AuthorizationHttpHarness, notes: MatrixFixtures["notes"]): Promise<MatrixFixtures["notifications"]> {
  const note = { documentId: notes.note, sequence: 1, authorPart: "security-analyst" as const };
  const written = await harness.withBackendFixture((backend) => backend.db.transaction(() => notify(backend as never, {
    kind: "note-added", actorDocumentId: harness.users.analyst, requestDocumentId: notes.request, note, at: new Date("2026-10-02T00:00:00.000Z"),
  })));
  assert.equal(written.length, 1, "MATRIX_NOTIFICATION_FIXTURE_NOT_WRITTEN");
  const [owner] = await harness.getNotifications(harness.users.owner);
  assert.ok(owner, "MATRIX_NOTIFICATION_FIXTURE_MISSING");
  return { owner: String(owner.documentId) };
}

/*
 * Phase 17 review TE-02 (D-26, CONTEXT N5): a released questionnaire with one question on the participant fixture's
 * request, for the questionnaire reads' participant variants.
 */
async function seedParticipantQuestionnaireFixture(harness: AuthorizationHttpHarness, participant: MatrixFixtures["participant"]): Promise<MatrixFixtures["participantQuestionnaire"]> {
  const { questionnaire, question } = await harness.createQuestionnaireLifecycleFixture({ requestDocumentId: participant.request, released: true, answerState: "draft" });
  assert.ok(question, "MATRIX_PARTICIPANT_QUESTION_MISSING");
  return { questionnaire, question };
}

/*
 * Phase 17.1 (17.1-08; D-31, D-68): Jane's request assigned to Bob, its assessment shared with its participants and
 * acceptance round 1 open (rows written directly, as the participant fixture's are), with one Moderate Risk owned by the
 * risk owner and awaiting them, for the decision row.
 */
async function seedAcceptanceFixture(harness: AuthorizationHttpHarness): Promise<MatrixFixtures["acceptance"]> {
  const at = "2026-11-09T01:00:00.000Z";
  const request = await harness.createFixtureDocument("api::csrm-assessment-request.csrm-assessment-request", {
    requestNumber: "MATRIX-ACCEPTANCE-001", title: "Matrix acceptance request", requestStatus: "under-review", requestor: harness.users.owner,
    assignedAnalyst: harness.users.analyst, assignedBy: harness.users.analyst, assignedAt: at,
  });
  const assessment = await harness.createFixtureDocument("api::csrm-assessment.csrm-assessment", {
    assessmentNumber: "ASM-2026-MATACC", assessmentStatus: "in-review", summary: "Matrix acceptance assessment", assessmentRequest: request,
    sharedWithParticipantsAt: at, sharedWithParticipantsBy: harness.users.analyst,
  });
  await harness.createFixtureDocument("api::csrm-assessment-round.csrm-assessment-round", {
    assessment, kind: "acceptance", number: 1, openedAt: at, openedBy: harness.users.analyst,
  });
  const risk = await harness.createRiskRegisterFixture(assessment, {
    riskNumber: "RSK-2026-MATACC1", riskStatement: "Matrix acceptance risk", residualLikelihood: "Possible", highestResidualConsequence: "Moderate",
    residualRating: "Moderate", riskOwner: harness.users.riskOwner, treatmentAction: "Accept", treatmentPlan: "Accept within appetite.",
    acceptanceState: "awaiting-owner",
  });
  // Phase 17.2 (17.2-04; D-22): the risk owner's contest point on the Risk's treatment plan, raised through the API so its
  // snapshot is the risk owner's projection: the contest rows' subject.
  const raised = await harness.request({
    path: `/api/v1/risk_assessments/${encodeURIComponent(assessment)}/contest_points`,
    identity: harness.identities.riskOwner,
    init: { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({
      roundNumber: 1, target: { kind: "risk-field", riskId: risk, field: "treatmentPlan" }, reason: "Matrix contest point: the risk owner's own challenge.",
    }) },
  });
  const raisedText = await raised.text();
  assert.equal(raised.status, 201, `MATRIX_CONTEST_FIXTURE: ${raisedText.slice(0, 300)}`);
  const point = (JSON.parse(raisedText) as { data: { number: number } }).data.number;
  return { request, assessment, risk, point };
}

/* Phase 18 (18-10; D-09): one view of Bob's shared with the analysts, written directly, for the saved-view rows. */
async function seedSavedViewsFixture(harness: AuthorizationHttpHarness): Promise<MatrixFixtures["savedViews"]> {
  const shared = await harness.createFixtureDocument("api::csrm-saved-view.csrm-saved-view", {
    owner: harness.users.analyst, viewKey: "assessment-risks", name: MATRIX_SHARED_VIEW_NAME, visibility: "analysts", definition: MATRIX_SAVED_VIEW_DEFINITION,
  });
  return { shared };
}

let fixturesPromise: Promise<MatrixFixtures> | null = null;
/** Every fixture bundle the rows reference, seeded once and sequentially so SQLite sees one writer. */
function fixtures(): Promise<MatrixFixtures> {
  fixturesPromise ??= (async () => {
    const harness = await harnessPromise;
    const workflow = await harness.seedRequestWorkflowFixtures();
    const questionnaires = await harness.seedQuestionnaireWorkflowFixtures();
    const governance = await harness.seedQuestionnaireGovernanceFixtures();
    const assessments = await harness.seedAssessmentWorkflowFixtures();
    // Phase 17 (17-07): seeded once, after the assessment workflow fixtures.
    const participant = await harness.seedParticipantFixtures();
    const participantQuestionnaire = await seedParticipantQuestionnaireFixture(harness, participant);
    const administration = await harness.seedAdministrationFixtures();
    const aiDecision = await seedAiDecisionFixture(harness);
    const notes = await seedNotesFixture(harness);
    const attachments = await seedAttachmentsFixture(harness);
    const questionnaireAi = await seedQuestionnaireAiFixture(harness);
    const curation = await seedCurationFixture(harness);
    const riskAiProposals = await seedRiskAiProposalsFixture(harness);
    const notifications = await seedNotificationsFixture(harness, notes);
    const acceptance = await seedAcceptanceFixture(harness);
    const savedViews = await seedSavedViewsFixture(harness);
    // Phase 20 (20-06): a released Treat risk with Jane as treatment owner, for the treatment act rows.
    const released = await seedReleasedTrackedAssessment(harness, { label: "matrix tracking" });
    // Phase 20 (20-07): one evidence file of Jane's on that risk, written directly, for the download and removal rows.
    const evidence = await harness.withBackendFixture(async (backend) => String((await (backend.documents("api::csrm-treatment-evidence.csrm-treatment-evidence" as never) as unknown as { create: (q: unknown) => Promise<{ documentId: string }> }).create({
      data: { risk: released.treatRiskId, assessment: released.assessmentId, fileName: "matrix-evidence.txt", fileType: "txt", byteSize: 17, sha256: "0".repeat(64),
        uploadedBy: harness.users.owner, uploaderPart: "treatment-owner", uploadedAt: "2026-11-29T00:00:00.000Z", scanStatus: "clean", scanAttempts: 0 },
    })).documentId));
    const tracking = { assessment: released.assessmentId, risk: released.treatRiskId, evidence, acceptRisk: released.acceptRiskId, controlImplementation: released.controlImplementationId, riskNumbers: [released.treatRiskNumber, released.acceptRiskNumber] };
    return { harness, users: harness.users, requests: harness.requests, workflow, questionnaires, governance, assessments, administration, aiDecision, notes, attachments, questionnaireAi, curation, riskAiProposals, notifications, participant, participantQuestionnaire, acceptance, savedViews, tracking };
  })();
  return fixturesPromise;
}

function isSuccess(status: number): boolean {
  return status >= 200 && status < 300;
}

function probesOf(row: MatrixRow): Array<[label: string, probe: MatrixProbe]> {
  return [["", row], ...(row.variants ?? []).map((variant): [string, MatrixProbe] => [` (${variant.label})`, variant])];
}

function expectedStatus(row: MatrixRow, probe: MatrixProbe, actor: MatrixActor): number {
  if (actor !== "noToken") return probe.expect[actor];
  if (probe.expect.noToken !== undefined) return probe.expect.noToken;
  const served = servedByOperation.get(row.operation);
  assert.ok(served && !row.plugin, `MATRIX_NO_TOKEN_UNRECORDED_${row.operation}`);
  return MISSING_TOKEN_STATUS_BY_FAMILY[tokenFamilyOf(served.authStrategies)];
}

function callerOf(harness: AuthorizationHttpHarness, actor: MatrixActor): { identity?: string; omitApiToken?: boolean } {
  switch (actor) {
    case "owner": return { identity: harness.identities.owner };
    case "other": return { identity: harness.identities.otherRequestor };
    // Phase 17 (D-75): the risk owner who is not the Requestor.
    case "riskOwner": return { identity: harness.identities.riskOwner };
    case "analyst": return { identity: harness.identities.analyst };
    case "serviceAgent": return { identity: harness.identities.serviceAnalystAgent };
    case "noIdentity": return {};
    case "noToken": return { identity: harness.identities.analyst, omitApiToken: true };
    // Phase 22 (22-04; D-02, D-05): the Admin, the eighth caller.
    case "admin": return { identity: harness.identities.admin };
  }
}

test("every served operation has exactly one matrix row and every row names a served operation or a mounted plugin route", () => {
  const failures: string[] = [];
  const servedRows = matrixRows.filter((row) => !row.plugin && !row.unmounted);
  const pluginRows = matrixRows.filter((row) => row.plugin && !row.unmounted);
  // 14-04 (D-08): a plugin route the application unmounts keeps its row, and the inventory must not list it. Phase 16
  // (D-16): so does an application path no router serves (the Risk deletes), which the served rows must not list.
  for (const row of matrixRows.filter((candidate) => candidate.unmounted)) {
    if (row.plugin ? pluginOperations.has(row.operation) : servedByOperation.has(row.operation)) failures.push(`MATRIX_UNMOUNTED_ROW_STILL_MOUNTED_${row.operation}`);
    if (Object.values(row.expect).some(isSuccess)) failures.push(`MATRIX_UNMOUNTED_ROW_ALLOWS_A_CALLER_${row.operation}`);
  }
  for (const operation of servedByOperation.keys()) {
    const count = servedRows.filter((row) => row.operation === operation).length;
    if (count === 0) failures.push(`MATRIX_ROW_MISSING_${operation}`);
    if (count > 1) failures.push(`MATRIX_ROW_DUPLICATE_${operation}`);
  }
  for (const row of servedRows) {
    if (!servedByOperation.has(row.operation)) failures.push(`MATRIX_ROW_UNSERVED_${row.operation}`);
  }
  for (const operation of pluginOperations) {
    const count = pluginRows.filter((row) => row.operation === operation).length;
    if (count === 0) failures.push(`MATRIX_PLUGIN_ROW_MISSING_${operation}`);
    if (count > 1) failures.push(`MATRIX_PLUGIN_ROW_DUPLICATE_${operation}`);
  }
  for (const row of pluginRows) {
    if (!pluginOperations.has(row.operation)) failures.push(`MATRIX_PLUGIN_ROW_UNMOUNTED_${row.operation}`);
  }
  assert.deepEqual(failures, [], `MATRIX_INCOMPLETE\n${failures.join("\n")}`);
  assert.equal(servedRows.length, inventory.served.length, "MATRIX_SERVED_ROW_COUNT");
  assert.equal(pluginRows.length, inventory.pluginRoutes.length, "MATRIX_PLUGIN_ROW_COUNT");
});

/** The body of the test a `<file> › <test title>` citation names, or null when the file or the test is missing. */
function readCitedTest(citation: string): string | null {
  const [file, title] = citation.split(" › ");
  if (!file || !title) return null;
  const filePath = path.join(testsDir, file);
  return existsSync(filePath) ? citedTestBody(readFileSync(filePath, "utf8"), title) : null;
}

test("every success the matrix does not issue cites, for its actor, a mounted test that sends a request as that actor", () => {
  const probes: ProbeProvenance[] = matrixRows.flatMap((row) => probesOf(row).map(([label, probe]) => ({
    label: `${row.operation}${label}`,
    allowedActors: MATRIX_ACTORS.filter((actor) => isSuccess(expectedStatus(row, probe, actor))),
    exercisesAllowed: Boolean(probe.exercisesAllowed),
    provenBy: probe.provenBy ?? {},
    seeAlso: probe.seeAlso ?? [],
  })));
  const failures = provenanceFailures(probes, readCitedTest);
  assert.deepEqual(failures, [], failures.join("\n"));
});

test("every human-analyst-only operation is served and its row denies the owner, the other Requestor and the service agent", () => {
  const policySource = readFileSync(path.join(strapiDir, "src", "policies", "csrm-authorization.ts"), "utf8");
  assert.ok(policySource.includes("...ANALYST_INSIGHT_OPERATIONS,"), "HUMAN_ANALYST_GUARD_INSIGHTS_NOT_SPREAD");
  const insightOperations = new Set<string>(Object.values(CSRM_ANALYST_INSIGHT_OPERATIONS));
  // 19-05 raised it from 31 (the register export); 19-07 to 33, 19-08 to 35, 19-09 to 36, 19-10 to 37 and 19-14 to 41;
  // 17-05 to 42 (risk owner nomination); 17-09 to 44 (opening and closing a response round); 17-13 to 45 (the
  // response decisions); 17-14 to 46 (residual reassessment); 17.1-05 to 48 (mark reviewed and its undo) and to 51
  // (peer approval); 17.1-06 to 52 (executive approver naming); 17.1-07 to 53 (submitting the final assessment) and to 54
  // (recalling an acceptance round); 17.2-04 to 55 (answering a contest point); 18-07 to 56 (saving risk table changes);
  // 18-09 to 60 (importing risk table rows) and to 61 (exporting the risk table view); 18-10 to 65 (managing saved views).
  // 20-08 to 66 (closing a released risk) and to 69 (reopening it, its residual review and control delivery).
  // 20-12 to 70 (an information system's usage) and to 73 (the asset, control and Risk Type usage reads).
  // 21-12 to 74 (the Risk register heat map).
  // 22-04 to 66 (the four reference exports and four usage reads move to the Administration read scope, granted to the human Security Analyst and the Admin).
  // 22-14 to 68 (the two starts without AI).
  assert.equal(HUMAN_ANALYST_ONLY_OPERATIONS.length, 68 + insightOperations.size, "HUMAN_ANALYST_ONLY_COUNT");
  for (const operation of HUMAN_ANALYST_ONLY_OPERATIONS) {
    if (!insightOperations.has(operation)) {
      assert.ok(policySource.includes(`"${operation}"`), `HUMAN_ANALYST_GUARD_LITERAL_MISSING_${operation}`);
    }
    // The inventory and the matrix key a catalogue URL with its query stripped (an export's `?format={format}`).
    const servedKey = operation.split("?")[0];
    assert.ok(servedByOperation.has(servedKey), `HUMAN_ANALYST_ONLY_OPERATION_UNSERVED_${operation}`);
    const row = matrixRows.find((candidate) => candidate.operation === servedKey);
    assert.ok(row, `HUMAN_ANALYST_ONLY_ROW_MISSING_${operation}`);
    assert.equal(row.expect.serviceAgent, 403, `HUMAN_ANALYST_ONLY_AGENT_NOT_DENIED_${operation}`);
    assert.equal(row.expect.owner, 403, `HUMAN_ANALYST_ONLY_OWNER_NOT_DENIED_${operation}`);
    assert.equal(row.expect.other, 403, `HUMAN_ANALYST_ONLY_OTHER_NOT_DENIED_${operation}`);
    assert.equal(row.expect.riskOwner, 403, `HUMAN_ANALYST_ONLY_RISK_OWNER_NOT_DENIED_${operation}`);
    // Phase 22 (22-04; D-05): the Admin holds no Security Analyst grant.
    assert.equal(row.expect.admin, 403, `HUMAN_ANALYST_ONLY_ADMIN_NOT_DENIED_${operation}`);
  }
});

/*
 * BE2-03 (Phase 19 code review): the matrix's hand-copied mirrors are exactly the policy's sets, so a member added to
 * the policy without a mirror row (or left in the mirror after the policy drops it) fails here, and every member's row
 * is checked by the tests that iterate the mirrors.
 */
test("the matrix's refusal-set mirrors equal the policy's sets", () => {
  assert.deepEqual([...SERVICE_IDENTITY_REFUSED_OPERATIONS].sort(), [...POLICY_SERVICE_IDENTITY_REFUSED_OPERATIONS].sort(), "SERVICE_IDENTITY_MIRROR_DRIFT");
  assert.deepEqual([...HUMAN_ANALYST_ONLY_OPERATIONS].sort(), [...POLICY_HUMAN_ANALYST_ONLY_OPERATIONS].sort(), "HUMAN_ANALYST_ONLY_MIRROR_DRIFT");
});

/*
 * Phase 19 (D-13, G-1): the service identity is refused every SERVICE_IDENTITY_REFUSED_OPERATIONS member whatever it
 * holds. The mirror names each policy literal, which must still be in the policy source; each is served and its row
 * denies the service agent, looked up as the inventory keys it (the query stripped).
 */
test("every service identity refused operation is served and its row denies the service agent", () => {
  const policySource = readFileSync(path.join(strapiDir, "src", "policies", "csrm-authorization.ts"), "utf8");
  assert.ok(policySource.includes("export const SERVICE_IDENTITY_REFUSED_OPERATIONS"), "SERVICE_IDENTITY_SET_NOT_EXPORTED");
  assert.ok(SERVICE_IDENTITY_REFUSED_OPERATIONS.length >= 1, "SERVICE_IDENTITY_MIRROR_EMPTY");
  for (const operation of SERVICE_IDENTITY_REFUSED_OPERATIONS) {
    assert.ok(policySource.includes(`"${operation}"`), `SERVICE_IDENTITY_GUARD_LITERAL_MISSING_${operation}`);
    const servedKey = operation.split("?")[0];
    assert.ok(servedByOperation.has(servedKey), `SERVICE_IDENTITY_REFUSED_OPERATION_UNSERVED_${operation}`);
    const row = matrixRows.find((candidate) => candidate.operation === servedKey);
    assert.ok(row, `SERVICE_IDENTITY_REFUSED_ROW_MISSING_${operation}`);
    assert.equal(row.expect.serviceAgent, 403, `SERVICE_IDENTITY_REFUSED_AGENT_NOT_DENIED_${operation}`);
  }
});

async function probe(f: MatrixFixtures, row: MatrixRow, label: string, candidate: MatrixProbe): Promise<void> {
  for (const actor of MATRIX_ACTORS) {
    const expected = expectedStatus(row, candidate, actor);
    // A denial is always safe to issue; a success is issued only when the row may make it.
    if (isSuccess(expected) && !candidate.exercisesAllowed) continue;
    const { path: requestPath, init } = candidate.request(f, actor);
    const method = (init?.method ?? "GET").toUpperCase();
    const tag = `${row.operation}${label}_${actor}`;
    const guarded = method !== "GET" && !isSuccess(expected) && row.persistence !== undefined;
    const before = guarded && row.persistence ? await row.persistence(f) : null;

    const response = await f.harness.request({
      path: requestPath,
      ...callerOf(f.harness, actor),
      init: { redirect: "manual", ...init },
    });
    const text = await response.text();
    if (OBSERVE) {
      observations.push({ operation: `${row.operation}${label}`, actor, expected, observed: response.status });
    } else {
      assert.equal(response.status, expected, `MATRIX_STATUS_${tag}: ${text.slice(0, 300)}`);
    }
    if (!isSuccess(response.status)) {
      assert.doesNotMatch(text, LEAK_PATTERN, `MATRIX_DENIAL_LEAKED_INTERNALS_${tag}`);
      assert.doesNotMatch(text, FIXTURE_TITLE_PATTERN, `MATRIX_DENIAL_LEAKED_FIXTURE_${tag}`);
    }
    // A variant names its own record's secrets beside the row's (TE-02).
    const variantSecrets = candidate === row ? [] : (candidate as MatrixVariant).mustNotDisclose?.(f, actor) ?? [];
    for (const secret of [...(row.mustNotDisclose?.(f, actor) ?? []), ...variantSecrets]) {
      assert.ok(!text.includes(secret), `MATRIX_DISCLOSED_${tag}: ${secret}`);
    }
    if (row.ownedRecordTotal && isSuccess(response.status)) {
      // D-17 for a count-only summary: an owner-scoped total is zero for an actor who owns nothing.
      // A "My" list carries the same total in its pagination (Phase 11 D-03).
      const body = JSON.parse(text) as { data?: unknown; meta?: { pagination?: { total?: unknown } } };
      const total = Array.isArray(body.data) ? body.meta?.pagination?.total : (body.data as { total?: unknown } | undefined)?.total;
      if (row.ownedRecordTotal(actor) === "none") {
        assert.equal(total, 0, `MATRIX_SUMMARY_NOT_OWNER_SCOPED_${tag}: ${text.slice(0, 300)}`);
      } else {
        assert.ok(typeof total === "number" && total > 0, `MATRIX_SUMMARY_OWN_RECORDS_MISSING_${tag}: ${text.slice(0, 300)}`);
      }
    }
    if (before && row.persistence && !isSuccess(response.status)) {
      assert.deepEqual(await row.persistence(f), before, `MATRIX_DENIAL_MUTATED_${tag}`);
    }
  }
}

if (!LMS_MATRIX_CHILD) for (const row of matrixRows) {
  test(`${row.operation} answers each actor as stated${row.plugin ? " (plugin route, observed)" : ""}`, async () => {
    const f = await fixtures();
    for (const [label, candidate] of probesOf(row)) await probe(f, row, label, candidate);
  });
}


const LMS_MATRIX_TITLE = "LMS membership additive matrix: Student, Tutor, cross-application, anonymous and disabled callers";
if (!LMS_MATRIX_CHILD) test(`${LMS_MATRIX_TITLE} (isolated process)`, { timeout: 660_000 }, () => {
  const child = spawnSync(process.execPath, ["--test", "--test-timeout=600000", `--test-name-pattern=^${LMS_MATRIX_TITLE}$`, __filename],
    { env: { ...launchEnvironment, AUTHORIZATION_MATRIX_LMS_CHILD: "1" }, encoding: "utf8", timeout: 630_000, maxBuffer: 64 * 1024 * 1024 });
  assert.equal(child.status, 0, `LMS_MATRIX_CHILD_FAILED\n${child.stdout}\n${child.stderr}`);
  assert.match(child.stdout, /ℹ pass 1\b/);
});

if (LMS_MATRIX_CHILD) test(LMS_MATRIX_TITLE, { timeout: 600_000 }, async () => {
  const { approvedMembership, bootLmsEndpointRuntime } = await import("./helpers/lms-endpoint-runtime");
  const runtime = await bootLmsEndpointRuntime("authz_lms_membership");
  try {
    const student = await runtime.subjectFor("lms.student.one@idambox.com");
    const tutor = await runtime.subjectFor("lms.tutor@idambox.com");
    const dual = await runtime.subjectFor("lms.tutor.analyst@idambox.com");
    const rows = [
      { actor: "Student", token: await runtime.token(student), status: 200, enrolled: true },
      { actor: "Tutor", token: await runtime.token(tutor), status: 200, enrolled: false },
      { actor: "dual LMS", token: await runtime.token(dual), status: 200, enrolled: false },
      { actor: "cross-application", token: await runtime.token(dual, "csrm"), status: 403 },
      { actor: "anonymous", token: undefined, status: 401 },
    ];
    const call = (token?: string) => runtime.request(approvedMembership.wirePath,
      { headers: token ? { authorization: `Bearer ${token}` } : {} });
    for (const row of rows) {
      const response = await call(row.token);
      assert.equal(response.status, row.status, row.actor);
      const body = await response.json() as { data?: unknown };
      if (row.status === 200) assert.deepEqual(body, { data: { hasStudentEnrolment: row.enrolled } }, row.actor);
      else assert.equal(body.data ?? null, null, row.actor);
    }
    const person = await runtime.strapi.db.query("api::idambox-user.idambox-user").findOne({ where: { email: "lms.student.one@idambox.com" } });
    assert.ok(person);
    await runtime.strapi.documents("api::idambox-user.idambox-user").update({ documentId: person.documentId, data: { accountStatus: "inactive" } });
    assert.equal((await call(rows[0].token)).status, 403);
    const saved = process.env.IDAMBOX_APP_LMS_ENABLED;
    try { process.env.IDAMBOX_APP_LMS_ENABLED = "false"; assert.equal((await call(rows[1].token)).status, 403); }
    finally { if (saved === undefined) delete process.env.IDAMBOX_APP_LMS_ENABLED; else process.env.IDAMBOX_APP_LMS_ENABLED = saved; }
  } finally { await runtime.close(); }
});
