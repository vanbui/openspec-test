import assert from "node:assert/strict";
import test, { after } from "node:test";

import { RISK_IMPORT_EXAMPLE_KEY } from "../src/csrm/risk-table/risk-import";
import { captureSecurityEvents } from "./helpers/attachment-http";
import { readExportCsv } from "./helpers/export-files";
import { buildCsvBytes, buildXlsxBytes } from "./helpers/spreadsheet-fixtures";
import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 18 (18-09; D-02, D-23, D-25, D-29; docs/contract-gaps/phase-18-bulk-risk-changes-and-import.md "Import of an
 * Assessment's Risks and Mitigation Controls"; phase-19-import-tolerance.md, its Phase 18 amendment; ruling 11) on a
 * mounted Strapi: a human Security Analyst previews a spreadsheet of an assessment's risks or mitigation controls, then
 * commits the valid rows all together through 18-07's bulk core with source `import` and one batch id, logged once as
 * `import.committed`, and a standing review is withdrawn naming the first changed risk as `import-committed`.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const REVIEWED_AT = "2026-11-07T09:00:00.000Z";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const TOKEN = /^sha256:[a-f0-9]{64}$/;

type Json = Record<string, unknown>;
type Harness = AuthorizationHttpHarness;
type Table = "risks" | "mitigation_controls";

let sequence = 0;

/*
 * An assessment of its own, in review on Jane's request and assigned to the harness analyst (Bob), with two risks of its
 * own: A and B. `request` and `assessment` add or override fields.
 */
async function importFixture(h: Harness, options: { request?: Json; assessment?: Json } = {}): Promise<{
  requestId: string; assessmentId: string; assessmentNumber: string; riskA: string; riskB: string; numberA: string; numberB: string;
}> {
  sequence += 1;
  const number = String(sequence).padStart(3, "0");
  const requestId = await h.createFixtureDocument(REQUEST_UID, {
    requestNumber: `REQ-IMPORT-${number}`, title: `Risk import request ${number}`, requestStatus: "under-review",
    requestor: h.users.owner, assignedAnalyst: h.users.analyst, ...options.request,
  });
  const assessmentNumber = `ASM-2026-IMP${number}`;
  const assessmentId = await h.createFixtureDocument(ASSESSMENT_UID, {
    assessmentNumber, assessmentStatus: "in-review", assessmentRequest: requestId, ...options.assessment,
  });
  const numberA = `RSK-IMP-${number}-A`;
  const numberB = `RSK-IMP-${number}-B`;
  const riskA = await h.createRiskRegisterFixture(assessmentId, { riskNumber: numberA, riskStatement: `Import risk ${number} A` });
  const riskB = await h.createRiskRegisterFixture(assessmentId, { riskNumber: numberB, riskStatement: `Import risk ${number} B` });
  return { requestId, assessmentId, assessmentNumber, riskA, riskB, numberA, numberB };
}

function importPath(assessmentId: string, table: Table, step: "preview" | "commit" | "template" | "error_report"): string {
  return `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/risk_imports/${table}/${step}`;
}

async function preview(h: Harness, assessmentId: string, bytes: Buffer, identity = h.identities.analyst, table: Table = "risks", fileName = "risks.csv"): Promise<Response> {
  return h.request({ path: importPath(assessmentId, table, "preview"), identity, init: { method: "POST", body: h.createCsvMultipart({ filename: fileName, bytes }) } });
}

async function commit(h: Harness, assessmentId: string, bytes: Buffer, digest: string, identity = h.identities.analyst, table: Table = "risks", fileName = "risks.csv"): Promise<Response> {
  return h.request({ path: importPath(assessmentId, table, "commit"), identity, init: { method: "POST", body: h.createCsvMultipart({ filename: fileName, bytes, digest, confirmed: true }) } });
}

async function ok(response: Response, label: string): Promise<Json> {
  const text = await response.text();
  assert.equal(response.status, 200, `${label}: ${text}`);
  return JSON.parse(text) as Json;
}

async function stored(h: Harness, riskId: string): Promise<Json> {
  const risk = await h.getRisk(riskId);
  assert.ok(risk, `RISK_MISSING_${riskId}`);
  return risk;
}

/* Risks A and B updated, unchanged, one new risk and one unknown number: one row of each state. */
function fourStatesCsv(fixture: { numberA: string; numberB: string }, statementB: string): Buffer {
  return buildCsvBytes([
    "Risk number,Risk statement,Comments",
    `${RISK_IMPORT_EXAMPLE_KEY},Example risk statement,Example comments`,
    `${fixture.numberA},,Reviewed in the import workshop`,
    ",Supplier portal unpatched,Raised by the import",
    `${fixture.numberB},${statementB},`,
    "RSK-NOT-IN-THIS-ASSESSMENT,Unknown,",
  ]);
}

test("a Security Analyst's preview shows one update, one create, one unchanged and one rejected row, each with its changes (D-23)", async () => {
  const h = await harnessPromise;
  const fixture = await importFixture(h);
  const bytes = fourStatesCsv(fixture, String((await stored(h, fixture.riskB)).riskStatement));
  const body = await ok(await preview(h, fixture.assessmentId, bytes), "PREVIEW");
  const data = body.data as Json;
  assert.match(String(data.previewDigest), TOKEN, "PREVIEW_DIGEST");
  assert.equal(data.fileName, "risks.csv", "FILE_NAME");
  assert.equal(data.table, "risks", "TABLE");
  assert.deepEqual(data.summary, { create: 1, update: 1, unchanged: 1, rejected: 1 }, "SUMMARY");
  assert.ok((data.notes as string[]).includes("example-row"), "EXAMPLE_ROW_NOT_NOTED");
  const rows = data.rows as Json[];
  assert.deepEqual(rows.map((row) => [row.rowNumber, row.state]), [[3, "update"], [4, "create"], [5, "unchanged"], [6, "rejected"]], "ROW_STATES");
  assert.equal(rows[0].riskId, fixture.riskA, "UPDATE_TARGET");
  assert.equal(rows[0].riskNumber, fixture.numberA, "UPDATE_NUMBER");
  assert.deepEqual(rows[0].changes, [{ field: "comments", label: "Comments", old: null, new: "Reviewed in the import workshop" }], "UPDATE_CHANGES");
  assert.deepEqual((rows[1].changes as Json[]).map((change) => [change.field, change.new]), [["riskStatement", "Supplier portal unpatched"], ["comments", "Raised by the import"]], "CREATE_CHANGES");
  assert.deepEqual((rows[3].issues as Json[]).map((issue) => issue.code), ["RISK_NOT_ACTIVE"], "REJECTED_REASON");
  for (const row of rows) {
    assert.equal("riskUpdatedAt" in row, false, "PREVIEW_SERVES_THE_RECORD_FACTS");
  }
  // A preview writes nothing.
  assert.equal(await h.countRisksForAssessment(fixture.assessmentId), 2, "PREVIEW_WROTE");
});

test("a commit applies the valid rows as one act with source import and one batch id, and logs one import.committed line (D-23; ruling 11)", async () => {
  const h = await harnessPromise;
  const fixture = await importFixture(h);
  const bytes = fourStatesCsv(fixture, String((await stored(h, fixture.riskB)).riskStatement));
  const previewed = (await ok(await preview(h, fixture.assessmentId, bytes), "PREVIEW")).data as Json;
  const { result, events } = await captureSecurityEvents(() => commit(h, fixture.assessmentId, bytes, String(previewed.previewDigest)));
  const data = (await ok(result, "COMMIT")).data as Json;
  assert.match(String(data.resultToken), TOKEN, "RESULT_TOKEN");
  assert.match(String(data.batchId), UUID, "BATCH_ID");
  assert.deepEqual(data.counts, { created: 1, updated: 1, unchanged: 1, rejected: 1 }, "COUNTS");

  assert.equal((await stored(h, fixture.riskA)).comments, "Reviewed in the import workshop", "UPDATE_NOT_APPLIED");
  assert.equal(await h.countRisksForAssessment(fixture.assessmentId), 3, "CREATE_NOT_APPLIED");
  const risks = await h.listRisksForAssessment(fixture.assessmentId);
  const created = risks.find((risk) => risk.riskStatement === "Supplier portal unpatched");
  assert.ok(created, "CREATED_RISK_MISSING");
  assert.equal(created.comments, "Raised by the import", "CREATED_RISK_COMMENTS");

  // One act: the update and the create, each with source `import` and the one batch id, by the analyst.
  const rows = [...await h.riskHistoryRowsFixture(fixture.riskA), ...await h.riskHistoryRowsFixture(String(created.documentId))];
  assert.deepEqual(rows.map((row) => [row.kind, row.sourceKind, row.batchId, row.actor]), [
    ["updated", "import", data.batchId, h.users.analyst],
    ["created", "import", data.batchId, h.users.analyst],
  ], "NOT_ONE_IMPORT_ACT");
  assert.deepEqual(await h.riskHistoryRowsFixture(fixture.riskB), [], "UNCHANGED_ROW_WRITTEN");

  const committed = events.filter(({ event }) => event.event === "import.committed");
  assert.equal(committed.length, 1, `NOT_ONE_IMPORT_LINE ${JSON.stringify(events.map(({ event }) => event.event))}`);
  const line = committed[0].event;
  assert.equal(line.collection, "assessment-risks", "LINE_COLLECTION");
  assert.equal(line.fileName, "risks.csv", "LINE_FILE_NAME");
  assert.equal(line.format, "csv", "LINE_FORMAT");
  assert.match(String(line.sha256), /^[0-9a-f]{64}$/, "LINE_DIGEST");
  assert.deepEqual(line.subject, { kind: "risk-assessment", documentId: fixture.assessmentId }, "LINE_SUBJECT");
  assert.deepEqual({ ...(line.counts as Json) }, { created: 1, updated: 1, unchanged: 1, rejected: 1, ambiguous: 0, skipped: 0 }, "LINE_COUNTS");
  assert.equal((line.actor as Json).documentId, h.users.analyst, "LINE_ACTOR");
  // Never a cell value.
  assert.equal(JSON.stringify(line).includes("Supplier portal unpatched"), false, "LINE_LEAKS_A_CELL");
});

test("a committing import withdraws a standing review once, naming its first changed risk as import-committed (ruling 11; T-18-68)", async () => {
  const h = await harnessPromise;
  const fixture = await importFixture(h);
  await h.setReviewFactsFixture(fixture.assessmentId, { reviewedByDocumentId: h.users.analyst, reviewedAt: REVIEWED_AT });
  const bytes = fourStatesCsv(fixture, String((await stored(h, fixture.riskB)).riskStatement));
  const previewed = (await ok(await preview(h, fixture.assessmentId, bytes), "PREVIEW")).data as Json;
  await ok(await commit(h, fixture.assessmentId, bytes, String(previewed.previewDigest)), "COMMIT_AFTER_REVIEW");
  const assessment = await h.getAssessment(fixture.assessmentId);
  assert.ok(assessment, "ASSESSMENT_MISSING");
  assert.equal(typeof assessment.reviewWithdrawnAt, "string", "REVIEW_NOT_WITHDRAWN");
  const entries = ((assessment.reviewLog as Json | null)?.entries ?? []) as Json[];
  assert.equal(entries.length, 1, "NOT_ONE_LOG_ENTRY");
  assert.deepEqual({ ...entries[0], at: undefined }, {
    action: "withdrawn", by: h.users.analyst, at: undefined,
    edit: { target: "risk", riskId: fixture.riskA, riskNumber: fixture.numberA, kind: "import-committed" },
  }, "WITHDRAWN_ENTRY");
});

test("a commit that changes nothing withdraws nothing and writes no history row (D-23; ruling 11)", async () => {
  const h = await harnessPromise;
  const fixture = await importFixture(h);
  await h.setReviewFactsFixture(fixture.assessmentId, { reviewedByDocumentId: h.users.analyst, reviewedAt: REVIEWED_AT });
  const statementB = String((await stored(h, fixture.riskB)).riskStatement);
  const bytes = buildCsvBytes(["Risk number,Risk statement", `${fixture.numberB},${statementB}`]);
  const previewed = (await ok(await preview(h, fixture.assessmentId, bytes), "PREVIEW")).data as Json;
  assert.deepEqual(previewed.summary, { create: 0, update: 0, unchanged: 1, rejected: 0 }, "SUMMARY");
  const data = (await ok(await commit(h, fixture.assessmentId, bytes, String(previewed.previewDigest)), "COMMIT")).data as Json;
  assert.deepEqual(data.counts, { created: 0, updated: 0, unchanged: 1, rejected: 0 }, "COUNTS");
  const assessment = await h.getAssessment(fixture.assessmentId);
  assert.equal(assessment?.reviewWithdrawnAt ?? null, null, "REVIEW_WITHDRAWN");
  assert.deepEqual(await h.riskHistoryRowsFixture(fixture.riskB), [], "HISTORY_WRITTEN");
});

test("a human Security Analyst imports, and so does a second human Security Analyst on the same assessment: preview, commit, template and error report (D-25; F-W7)", async () => {
  const h = await harnessPromise;
  const fixture = await importFixture(h);
  // Bob imports first.
  const first = buildCsvBytes(["Risk number,Comments", `${fixture.numberA},Bob's import`]);
  const bobPreview = (await ok(await preview(h, fixture.assessmentId, first, h.identities.analyst), "BOB_PREVIEW")).data as Json;
  await ok(await commit(h, fixture.assessmentId, first, String(bobPreview.previewDigest), h.identities.analyst), "BOB_COMMIT");

  // The second human analyst previews, commits, downloads a template and an error report on Bob's assessment.
  const second = buildCsvBytes(["Risk number,Comments", `${fixture.numberB},The second analyst's import`, "RSK-NOT-HERE,Unknown"]);
  const previewed = (await ok(await preview(h, fixture.assessmentId, second, h.identities.secondAnalyst), "SECOND_PREVIEW")).data as Json;
  const data = (await ok(await commit(h, fixture.assessmentId, second, String(previewed.previewDigest), h.identities.secondAnalyst), "SECOND_COMMIT")).data as Json;
  assert.deepEqual(data.counts, { created: 0, updated: 1, unchanged: 0, rejected: 1 }, "SECOND_COUNTS");
  assert.equal((await stored(h, fixture.riskB)).comments, "The second analyst's import", "SECOND_ANALYST_NOT_APPLIED");
  const rows = await h.riskHistoryRowsFixture(fixture.riskB);
  assert.equal(rows[rows.length - 1].actor, h.users.secondAnalyst, "SECOND_ANALYST_NOT_THE_ACTOR");
  assert.equal(rows[rows.length - 1].sourceKind, "import", "SECOND_ANALYST_SOURCE");

  for (const identity of [h.identities.analyst, h.identities.secondAnalyst]) {
    const template = await h.request({ path: `${importPath(fixture.assessmentId, "risks", "template")}?format=csv`, identity });
    assert.equal(template.status, 200, `TEMPLATE ${identity}`);
    assert.match(String(template.headers.get("content-disposition")), /risks-import-template\.csv/, "TEMPLATE_FILE_NAME");
  }
  const report = await h.request({
    path: importPath(fixture.assessmentId, "risks", "error_report"),
    identity: h.identities.secondAnalyst,
    init: { method: "POST", body: h.createCsvMultipart({ filename: "risks.csv", bytes: second, resultToken: String(data.resultToken) }) },
  });
  const text = await report.text();
  assert.equal(report.status, 200, `SECOND_ERROR_REPORT ${text}`);
  assert.equal(report.headers.get("x-csrm-row-count"), "1", "ERROR_REPORT_ROW_COUNT");
  assert.ok(text.includes("RSK-NOT-HERE"), "ERROR_REPORT_ROW");
});

/* The error report's multipart request, at Review (`digest`) or at Results (`resultToken`). */
function errorReport(h: Harness, assessmentId: string, bytes: Buffer, record: { digest: string } | { resultToken: string }, identity = h.identities.analyst): Promise<Response> {
  return h.request({ path: importPath(assessmentId, "risks", "error_report"), identity, init: { method: "POST", body: h.createCsvMultipart({ filename: "risks.csv", bytes, ...record }) } });
}

/*
 * Code review TS-11 (18-REVIEW.md; T-18-28 "Records bound to actor, assessment and table"): the second human analyst
 * holding Bob's preview digest or result token is refused the error report as expired, deep-equal, and neither refusal
 * reads or uses up Bob's records: his own reports still answer.
 */
test("another analyst's error report with Bob's preview digest or result token is 409 IMPORT_REVIEW_EXPIRED, deep-equal, and Bob's records still answer him (TS-11; T-18-28)", async () => {
  const h = await harnessPromise;
  const fixture = await importFixture(h);
  const ids = [fixture.riskA, fixture.riskB];
  const bytes = buildCsvBytes(["Risk number,Comments", `${fixture.numberA},Bob's import`, "RSK-NOT-HERE,Unknown"]);
  const digest = String(((await ok(await preview(h, fixture.assessmentId, bytes), "BOB_PREVIEW")).data as Json).previewDigest);
  await refusedWith(h, fixture.assessmentId, ids, () => errorReport(h, fixture.assessmentId, bytes, { digest }, h.identities.secondAnalyst), 409, "IMPORT_REVIEW_EXPIRED", "SECOND_ANALYST_REPORT_WITH_BOBS_DIGEST");
  const atReview = await errorReport(h, fixture.assessmentId, bytes, { digest });
  assert.equal(atReview.status, 200, `BOBS_REPORT_AT_REVIEW ${await atReview.text()}`);
  const resultToken = String(((await ok(await commit(h, fixture.assessmentId, bytes, digest), "BOB_COMMIT")).data as Json).resultToken);
  await refusedWith(h, fixture.assessmentId, ids, () => errorReport(h, fixture.assessmentId, bytes, { resultToken }, h.identities.secondAnalyst), 409, "IMPORT_REVIEW_EXPIRED", "SECOND_ANALYST_REPORT_WITH_BOBS_RESULT");
  const atResults = await errorReport(h, fixture.assessmentId, bytes, { resultToken });
  const text = await atResults.text();
  assert.equal(atResults.status, 200, `BOBS_REPORT_AT_RESULTS ${text}`);
  assert.equal(atResults.headers.get("x-csrm-row-count"), "1", "BOBS_REPORT_AT_RESULTS_ROWS");
});

/*
 * Code review TS-08 (18-REVIEW.md): acceptance-rounds.integration's NOT_LOCKED_ROUTES says an import's error report
 * "writes nothing". Here an analyst's report at Review and at Results leaves the assessment, its risks, their history and
 * implementations deep-equal, and the report at Review uses no preview up: the commit that follows still applies.
 */
test("an analyst's error report at Review and at Results writes nothing, deep-equal, and uses no preview up (TS-08)", async () => {
  const h = await harnessPromise;
  const fixture = await importFixture(h);
  const ids = [fixture.riskA, fixture.riskB];
  const bytes = buildCsvBytes(["Risk number,Comments", `${fixture.numberA},Reported then imported`, "RSK-NOT-HERE,Unknown"]);
  const digest = String(((await ok(await preview(h, fixture.assessmentId, bytes), "PREVIEW")).data as Json).previewDigest);
  const reported = async (record: { digest: string } | { resultToken: string }, label: string) => {
    const before = await importPersistence(h, fixture.assessmentId, ids);
    const response = await errorReport(h, fixture.assessmentId, bytes, record);
    const text = await response.text();
    assert.equal(response.status, 200, `${label} ${text}`);
    assert.ok(text.includes("RSK-NOT-HERE"), `${label}_ROW`);
    assert.deepEqual(await importPersistence(h, fixture.assessmentId, ids), before, `${label}_CHANGED_PERSISTENCE`);
  };
  await reported({ digest }, "REPORT_AT_REVIEW");
  const data = (await ok(await commit(h, fixture.assessmentId, bytes, digest), "COMMIT_AFTER_THE_REPORT")).data as Json;
  assert.deepEqual(data.counts, { created: 0, updated: 1, unchanged: 0, rejected: 1 }, "COMMIT_AFTER_THE_REPORT_COUNTS");
  await reported({ resultToken: String(data.resultToken) }, "REPORT_AT_RESULTS");
});

test("an imported residual rating that departs from the derived one without a reason is a rejected row, never written (D-22; the assumption-delta invariant)", async () => {
  const h = await harnessPromise;
  const fixture = await importFixture(h);
  const bytes = buildCsvBytes([
    "Risk number,Residual likelihood,Highest residual consequence,Residual rating",
    `${fixture.numberA},Likely,Major,Low`,
  ]);
  const previewed = (await ok(await preview(h, fixture.assessmentId, bytes), "PREVIEW")).data as Json;
  const rows = previewed.rows as Json[];
  assert.equal(rows[0].state, "rejected", "OVERRIDE_WITHOUT_REASON_ADMITTED");
  assert.deepEqual((rows[0].issues as Json[]).map((issue) => issue.code), ["RATING_OVERRIDE_REASON_REQUIRED"], "OVERRIDE_REASON");
  const before = await stored(h, fixture.riskA);
  const data = (await ok(await commit(h, fixture.assessmentId, bytes, String(previewed.previewDigest)), "COMMIT")).data as Json;
  assert.deepEqual(data.counts, { created: 0, updated: 0, unchanged: 0, rejected: 1 }, "COUNTS");
  const after = await stored(h, fixture.riskA);
  assert.equal(after.residualRating ?? null, before.residualRating ?? null, "OVERRIDE_WRITTEN");
  assert.deepEqual(await h.riskHistoryRowsFixture(fixture.riskA), [], "HISTORY_WRITTEN");
});

/*
 * Task 2 (D-23, D-25; 17.1 D-23; T-18-25, T-18-28): every refusal of an import is decided before any write, so a refused
 * preview or commit leaves every risk, history row, control implementation and the assessment's review facts deep-equal.
 */
const ROUND_UID = "api::csrm-assessment-round.csrm-assessment-round";
const CONTROL_UID = "api::csrm-control.csrm-control";

/* What a refused import must leave as it was: the assessment, its risks, their history and control implementations. */
function importPersistence(h: Harness, assessmentId: string, riskIds: readonly string[]): Promise<unknown[]> {
  return h.snapshot([
    () => h.getAssessment(assessmentId),
    () => h.countRisksForAssessment(assessmentId),
    () => h.listRisksForAssessment(assessmentId),
    ...riskIds.map((riskId) => () => h.riskHistoryRowsFixture(riskId)),
    ...riskIds.map((riskId) => () => h.countControlImplementationsForRisk(riskId)),
  ]);
}

async function refusedWith(h: Harness, assessmentId: string, riskIds: readonly string[], send: () => Promise<Response>, status: number, reason: string | null, label: string): Promise<Json> {
  const before = await importPersistence(h, assessmentId, riskIds);
  const response = await send();
  const text = await response.text();
  assert.equal(response.status, status, `${label}_STATUS ${text}`);
  const payload = text ? JSON.parse(text) as Json : {};
  const details = ((payload.error as Json | undefined)?.details ?? {}) as Json;
  if (reason !== null) assert.equal(details.reason, reason, `${label}_REASON ${text}`);
  assert.deepEqual(await importPersistence(h, assessmentId, riskIds), before, `${label}_CHANGED_PERSISTENCE`);
  return details;
}

const oneUpdate = (fixture: { numberA: string }) => buildCsvBytes(["Risk number,Comments", `${fixture.numberA},A refused import`]);

test("only a human Security Analyst may import: at all four operations every other caller is refused, deep-equal (D-25; T-18-28)", async () => {
  const h = await harnessPromise;
  const fixture = await importFixture(h);
  const bytes = oneUpdate(fixture);
  const digest = String(((await ok(await preview(h, fixture.assessmentId, bytes), "BOB_PREVIEW")).data as Json).previewDigest);
  const sends = (identity: string | undefined, omitApiToken = false) => [
    ["PREVIEW", () => h.request({ path: importPath(fixture.assessmentId, "risks", "preview"), identity, omitApiToken, init: { method: "POST", body: h.createCsvMultipart({ filename: "risks.csv", bytes }) } })],
    ["COMMIT", () => h.request({ path: importPath(fixture.assessmentId, "risks", "commit"), identity, omitApiToken, init: { method: "POST", body: h.createCsvMultipart({ filename: "risks.csv", bytes, digest, confirmed: true }) } })],
    ["TEMPLATE", () => h.request({ path: `${importPath(fixture.assessmentId, "risks", "template")}?format=csv`, identity, omitApiToken })],
    ["ERROR_REPORT", () => h.request({ path: importPath(fixture.assessmentId, "risks", "error_report"), identity, omitApiToken, init: { method: "POST", body: h.createCsvMultipart({ filename: "risks.csv", bytes, digest }) } })],
  ] as const;
  for (const [label, identity] of [
    ["OWNER", h.identities.owner],
    ["OTHER_REQUESTOR", h.identities.otherRequestor],
    ["RISK_OWNER", h.identities.riskOwner],
    ["SERVICE_AGENT", h.identities.serviceAnalystAgent],
    ["ANALYST_AGENT", h.identities.analystAgent],
    ["NO_IDENTITY", undefined],
  ] as const) {
    for (const [operation, send] of sends(identity)) await refusedWith(h, fixture.assessmentId, [fixture.riskA, fixture.riskB], send, 403, null, `${label}_${operation}`);
  }
  // No bearer token at all: the keycloak family's 401.
  for (const [operation, send] of sends(h.identities.analyst, true)) await refusedWith(h, fixture.assessmentId, [fixture.riskA, fixture.riskB], send, 401, null, `NO_TOKEN_${operation}`);
  // Bob's preview is still his to commit: nothing above used it up.
  await ok(await commit(h, fixture.assessmentId, bytes, digest), "BOB_COMMIT_AFTER_REFUSALS");
});

test("a released assessment, an open response round and an open acceptance round refuse the preview and the commit like a save, deep-equal (D-23; 17.1 D-23)", async () => {
  const h = await harnessPromise;
  const lock = {
    released: async (assessmentId: string) => h.updateFixtureDocument(ASSESSMENT_UID, assessmentId, { assessmentStatus: "approved", approvedBy: h.users.analyst, approvalDate: "2026-11-18T09:00:00.000Z" }),
    response: async (assessmentId: string) => { await h.createFixtureDocument(ROUND_UID, { assessment: assessmentId, kind: "response", number: 1, openedAt: "2026-11-19T01:00:00.000Z", openedBy: h.users.analyst }); },
    acceptance: async (assessmentId: string) => { await h.createFixtureDocument(ROUND_UID, { assessment: assessmentId, kind: "acceptance", number: 1, openedAt: "2026-11-19T02:00:00.000Z", openedBy: h.users.analyst }); },
  };
  for (const [label, apply, reason] of [
    ["RELEASED", lock.released, "ASSESSMENT_NOT_MUTABLE"],
    ["RESPONSE_ROUND", lock.response, "RESPONSE_ROUND_OPEN"],
    ["ACCEPTANCE_ROUND", lock.acceptance, "ACCEPTANCE_ROUND_OPEN"],
  ] as const) {
    const fixture = await importFixture(h);
    const bytes = oneUpdate(fixture);
    // A preview taken while the assessment could change, then the lock, then the commit.
    const digest = String(((await ok(await preview(h, fixture.assessmentId, bytes), `${label}_PREVIEW_BEFORE`)).data as Json).previewDigest);
    // Code review TS-07: the mitigation_controls segment runs the same handlers, so it is refused by the same guard: a
    // new control on risk A, previewed as a create before the lock.
    const controlNumber = `CTL-LOCK-${String(sequence).padStart(3, "0")}`;
    await h.createFixtureDocument(CONTROL_UID, { controlType: "Preventive", framework: "Mounted test framework", frameworkVersion: "1", controlNumber, name: `Lock control ${controlNumber}`, description: "Lock control" });
    const controls = buildCsvBytes(["Risk number,Control number,Control status", `${fixture.numberA},${controlNumber},Planned`]);
    const controlsBefore = ((await ok(await preview(h, fixture.assessmentId, controls, h.identities.analyst, "mitigation_controls", "controls.csv"), `${label}_CONTROLS_PREVIEW_BEFORE`)).data as Json);
    assert.deepEqual((controlsBefore.rows as Json[]).map((row) => row.state), ["create"], `${label}_CONTROLS_PREVIEW_BEFORE_ROWS`);
    await apply(fixture.assessmentId);
    const ids = [fixture.riskA, fixture.riskB];
    await refusedWith(h, fixture.assessmentId, ids, () => preview(h, fixture.assessmentId, bytes), 409, reason, `${label}_PREVIEW`);
    await refusedWith(h, fixture.assessmentId, ids, () => commit(h, fixture.assessmentId, bytes, digest), 409, reason, `${label}_COMMIT`);
    await refusedWith(h, fixture.assessmentId, ids, () => preview(h, fixture.assessmentId, controls, h.identities.analyst, "mitigation_controls", "controls.csv"), 409, reason, `${label}_CONTROLS_PREVIEW`);
    await refusedWith(h, fixture.assessmentId, ids, () => commit(h, fixture.assessmentId, controls, String(controlsBefore.previewDigest), h.identities.analyst, "mitigation_controls", "controls.csv"), 409, reason, `${label}_CONTROLS_COMMIT`);
  }
});

test("another analyst's preview is expired for them, and a different file is IMPORT_PREVIEW_CHANGED, deep-equal (D-23; G-6 decision 3; T-18-28)", async () => {
  const h = await harnessPromise;
  const fixture = await importFixture(h);
  const bytes = oneUpdate(fixture);
  const ids = [fixture.riskA, fixture.riskB];
  const digest = String(((await ok(await preview(h, fixture.assessmentId, bytes), "BOB_PREVIEW")).data as Json).previewDigest);
  await refusedWith(h, fixture.assessmentId, ids, () => commit(h, fixture.assessmentId, bytes, digest, h.identities.secondAnalyst), 409, "IMPORT_REVIEW_EXPIRED", "SECOND_ANALYST_WITH_BOBS_DIGEST");
  const other = buildCsvBytes(["Risk number,Comments", `${fixture.numberA},A different file`]);
  await refusedWith(h, fixture.assessmentId, ids, () => commit(h, fixture.assessmentId, other, digest), 409, "IMPORT_PREVIEW_CHANGED", "DIFFERENT_FILE");
  // Neither refusal used Bob's preview up; once used, it is expired.
  await ok(await commit(h, fixture.assessmentId, bytes, digest), "BOB_COMMIT");
  await refusedWith(h, fixture.assessmentId, ids, () => commit(h, fixture.assessmentId, bytes, digest), 409, "IMPORT_REVIEW_EXPIRED", "USED_TWICE");
  // Unconfirmed: Phase 19's confirmation refusal.
  const fresh = String(((await ok(await preview(h, fixture.assessmentId, bytes), "BOB_PREVIEW_AGAIN")).data as Json).previewDigest);
  await refusedWith(h, fixture.assessmentId, ids, () => h.request({
    path: importPath(fixture.assessmentId, "risks", "commit"), identity: h.identities.analyst,
    init: { method: "POST", body: h.createCsvMultipart({ filename: "risks.csv", bytes, digest: fresh }) },
  }), 400, "INVALID_IMPORT_CONFIRMATION", "UNCONFIRMED");
});

test("a target risk saved or withdrawn after the preview refuses the whole commit as RISK_IMPORT_DRIFTED naming it, deep-equal (D-23; T-18-25)", async () => {
  const h = await harnessPromise;
  const fixture = await importFixture(h);
  const bytes = buildCsvBytes(["Risk number,Comments", `${fixture.numberA},Bob's import of A`, `${fixture.numberB},Bob's import of B`]);
  const ids = [fixture.riskA, fixture.riskB];
  const digest = String(((await ok(await preview(h, fixture.assessmentId, bytes), "BOB_PREVIEW")).data as Json).previewDigest);
  // The second human analyst saves risk B through the single risk update after Bob's preview.
  const patched = await h.request({ path: `/api/v1/risks/${encodeURIComponent(fixture.riskB)}`, identity: h.identities.secondAnalyst, init: { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ riskStatement: "The second analyst's statement" }) } });
  assert.equal(patched.status, 200, `SECOND_ANALYST_PATCH ${await patched.text()}`);
  const details = await refusedWith(h, fixture.assessmentId, ids, () => commit(h, fixture.assessmentId, bytes, digest), 409, "RISK_IMPORT_DRIFTED", "DRIFTED");
  assert.deepEqual(details.driftedRiskNumbers, [fixture.numberB], "DRIFTED_NUMBERS");

  // A target withdrawn after a fresh preview drifts too.
  const fresh = String(((await ok(await preview(h, fixture.assessmentId, bytes), "BOB_PREVIEW_AGAIN")).data as Json).previewDigest);
  await h.setRiskWithdrawalFactsFixture(fixture.riskA, { withdrawnAt: "2026-11-21T03:00:00.000Z", withdrawnBy: h.users.analyst, withdrawalReason: "Duplicate of B" });
  const withdrawn = await refusedWith(h, fixture.assessmentId, ids, () => commit(h, fixture.assessmentId, bytes, fresh), 409, "RISK_IMPORT_DRIFTED", "WITHDRAWN");
  assert.deepEqual(withdrawn.driftedRiskNumbers, [fixture.numberA], "WITHDRAWN_NUMBERS");
});

test("creates past the assessment's 1,000 risks refuse the preview, and the commit when the room went after the preview, with ASSESSMENT_RISK_LIMIT, deep-equal (D-23; T-18-20)", async () => {
  const h = await harnessPromise;
  const fixture = await importFixture(h);
  for (let index = 0; index < 997; index += 1) {
    await h.createRiskRegisterFixture(fixture.assessmentId, { riskNumber: `RSK-IMPFULL-${String(sequence).padStart(3, "0")}-${String(index).padStart(4, "0")}`, riskStatement: `Filler ${index}` });
  }
  assert.equal(await h.countRisksForAssessment(fixture.assessmentId), 999, "NOT_999");
  const ids = [fixture.riskA, fixture.riskB];
  const oneCreate = buildCsvBytes(["Risk number,Risk statement", ",The thousandth risk"]);
  const digest = String(((await ok(await preview(h, fixture.assessmentId, oneCreate), "ROOM_FOR_ONE")).data as Json).previewDigest);
  const twoCreates = buildCsvBytes(["Risk number,Risk statement", ",One", ",Two"]);
  await refusedWith(h, fixture.assessmentId, ids, () => preview(h, fixture.assessmentId, twoCreates), 409, "ASSESSMENT_RISK_LIMIT", "PREVIEW_PAST_CAP");
  await h.createRiskRegisterFixture(fixture.assessmentId, { riskNumber: `RSK-IMPFULL-${String(sequence).padStart(3, "0")}-LAST`, riskStatement: "Filler last" });
  await refusedWith(h, fixture.assessmentId, ids, () => commit(h, fixture.assessmentId, oneCreate, digest), 409, "ASSESSMENT_RISK_LIMIT", "COMMIT_PAST_CAP");
});

test("an XLSX with Risks and Mitigation controls sheets imports the controls table from its named sheet: a new control is Planned and an existing one updates (D-23; F-W8)", async () => {
  const h = await harnessPromise;
  const fixture = await importFixture(h);
  const suffix = String(sequence).padStart(3, "0");
  const control = { controlType: "Preventive", framework: "Mounted test framework", frameworkVersion: "1" };
  const existing = await h.createFixtureDocument(CONTROL_UID, { ...control, controlNumber: `CTL-IMP-${suffix}-1`, name: "Backup restore testing", description: "Backup restore testing" });
  await h.createFixtureDocument(CONTROL_UID, { ...control, controlNumber: `CTL-IMP-${suffix}-2`, name: "Privileged access review", description: "Privileged access review" });
  const implementation = await h.createRiskRegisterMitigationFixture(fixture.riskA, existing, "Planned");
  const bytes = buildXlsxBytes([
    { name: "Risks", rows: [["Risk number", "Comments"], [fixture.numberA, "Not this sheet"]] },
    { name: "Mitigation controls", rows: [
      ["Risk number", "Control number", "Control status"],
      [fixture.numberA, `CTL-IMP-${suffix}-1`, "Implemented"],
      [fixture.numberA, `CTL-IMP-${suffix}-2`, ""],
    ] },
  ]);
  const send = (step: "preview" | "commit", digest?: string) => h.request({
    path: importPath(fixture.assessmentId, "mitigation_controls", step), identity: h.identities.analyst,
    init: { method: "POST", body: h.createXlsxMultipart({ filename: "controls.xlsx", bytes, ...(digest ? { digest, confirmed: true } : {}) }) },
  });
  const previewed = (await ok(await send("preview"), "CONTROLS_PREVIEW")).data as Json;
  assert.equal(previewed.table, "mitigation_controls", "TABLE");
  assert.deepEqual((previewed.rows as Json[]).map((row) => [row.rowNumber, row.state, row.controlNumber]), [[2, "update", `CTL-IMP-${suffix}-1`], [3, "create", `CTL-IMP-${suffix}-2`]], "CONTROL_ROWS");
  const data = (await ok(await send("commit", String(previewed.previewDigest)), "CONTROLS_COMMIT")).data as Json;
  assert.deepEqual(data.counts, { created: 1, updated: 1, unchanged: 0, rejected: 0 }, "CONTROL_COUNTS");
  assert.equal((await h.getControlImplementation(implementation))?.controlStatus, "Implemented", "EXISTING_NOT_UPDATED");
  assert.equal(await h.countControlImplementationsForRisk(fixture.riskA), 2, "NEW_IMPLEMENTATION_MISSING");
  assert.equal((await stored(h, fixture.riskA)).comments ?? null, null, "RISKS_SHEET_READ");
  const rows = await h.riskHistoryRowsFixture(fixture.riskA);
  assert.ok(rows.length >= 2 && rows.every((row) => row.sourceKind === "import" && row.batchId === data.batchId), `CONTROL_HISTORY ${JSON.stringify(rows.map((row) => [row.kind, row.sourceKind]))}`);
});

test("the error report of a preview with two rejected rows holds them with an Issues column; corrected, the file imports them (D-23; 19 D-32)", async () => {
  const h = await harnessPromise;
  const fixture = await importFixture(h);
  const header = "Risk number,Risk statement,Residual likelihood";
  const bytes = buildCsvBytes([header, `${fixture.numberA},,Often`, ",,Possible", `${fixture.numberB},,Likely`]);
  const previewed = (await ok(await preview(h, fixture.assessmentId, bytes), "PREVIEW")).data as Json;
  assert.deepEqual((previewed.rows as Json[]).map((row) => row.state), ["rejected", "rejected", "update"], "PREVIEW_STATES");
  const report = await h.request({
    path: importPath(fixture.assessmentId, "risks", "error_report"), identity: h.identities.analyst,
    init: { method: "POST", body: h.createCsvMultipart({ filename: "risks.csv", bytes, digest: String(previewed.previewDigest) }) },
  });
  const reportBytes = Buffer.from(await report.arrayBuffer());
  assert.equal(report.status, 200, `ERROR_REPORT ${reportBytes.toString("utf8")}`);
  assert.equal(report.headers.get("x-csrm-row-count"), "2", "ERROR_REPORT_ROW_COUNT");
  assert.match(String(report.headers.get("content-disposition")), new RegExp(`${fixture.assessmentNumber.toLowerCase()}-risks-import-issues-\\d{4}-\\d{2}-\\d{2}\\.csv`), "ERROR_REPORT_NAME");
  const records = readExportCsv(reportBytes);
  assert.deepEqual(records[0], [...header.split(","), "Issues"], "ERROR_REPORT_HEADER");
  assert.equal(records.length, 3, "ERROR_REPORT_ROWS");
  assert.deepEqual(records[1].slice(0, 3), [fixture.numberA, "", "Often"], "ERROR_REPORT_ROW_2_CELLS");
  assert.match(records[1][3], /^Row 2: /, "ERROR_REPORT_ROW_2_ISSUES");
  assert.deepEqual(records[2].slice(0, 3), ["", "", "Possible"], "ERROR_REPORT_ROW_3_CELLS");
  assert.match(records[2][3], /^Row 3: /, "ERROR_REPORT_ROW_3_ISSUES");

  // The analyst corrects the two rows in the report and imports it.
  const corrected = buildCsvBytes([header, `${fixture.numberA},,Possible`, ",The corrected new risk,Possible"]);
  const again = (await ok(await preview(h, fixture.assessmentId, corrected), "CORRECTED_PREVIEW")).data as Json;
  assert.deepEqual(again.summary, { create: 1, update: 1, unchanged: 0, rejected: 0 }, "CORRECTED_SUMMARY");
  await ok(await commit(h, fixture.assessmentId, corrected, String(again.previewDigest)), "CORRECTED_COMMIT");
  assert.equal((await stored(h, fixture.riskA)).residualLikelihood, "Possible", "CORRECTION_NOT_APPLIED");
  assert.equal(await h.countRisksForAssessment(fixture.assessmentId), 3, "CORRECTED_CREATE_NOT_APPLIED");
});

/* The row issues' codes of a preview's one data row. */
function rowIssueCodes(data: Json): unknown[] {
  return ((data.rows as Json[])[0].issues as Json[]).map((issue) => issue.code);
}

test("18-REVIEW BI-01: people, risk types and controls are matched by equality, never as a LIKE pattern, so _ and % widen no lookup (18-09 decisions 2 and 3)", async () => {
  const h = await harnessPromise;
  const fixture = await importFixture(h);
  const suffix = String(sequence).padStart(3, "0");
  await h.createUserFixture({ email: `john.wildcard.${suffix}@example.test`, username: `john-wildcard-${suffix}`, displayName: `John Wildcard ${suffix}`, accountStatus: "active", roles: ["Requestor"] });
  await h.withBackendFixture(async (backend) => {
    await (backend.documents as unknown as (uid: string) => { create: (input: Json) => Promise<unknown> })("api::csrm-risk-type.csrm-risk-type").create({ data: { name: `Fraud Wildcard ${suffix}` } });
  });
  const control = { controlType: "Preventive", framework: "Mounted test framework", frameworkVersion: "1" };
  await h.createFixtureDocument(CONTROL_UID, { ...control, controlNumber: `CTL-WILD-${suffix}`, name: "Wildcard control", description: "Wildcard control" });

  // A wildcard names no one and nothing: each cell is its row's issue, and nothing would be linked.
  const people = (await ok(await preview(h, fixture.assessmentId, buildCsvBytes(["Risk number,Risk owner", `${fixture.numberA},Jo_n Wildcard ${suffix}`])), "PERSON_WILDCARD")).data as Json;
  assert.deepEqual(rowIssueCodes(people), ["PERSON_NOT_FOUND"], "AN_UNDERSCORE_MATCHED_A_PERSON");
  const types = (await ok(await preview(h, fixture.assessmentId, buildCsvBytes(["Risk number,Risk type", `${fixture.numberA},Fra%d Wildcard ${suffix}`])), "TYPE_WILDCARD")).data as Json;
  assert.deepEqual(rowIssueCodes(types), ["RECORD_NOT_FOUND"], "A_PERCENT_MATCHED_A_RISK_TYPE");
  const controls = (await ok(await preview(h, fixture.assessmentId, buildCsvBytes(["Risk number,Control number,Control status", `${fixture.numberA},CTL_WILD_${suffix},Planned`]), h.identities.analyst, "mitigation_controls", "controls.csv"), "CONTROL_WILDCARD")).data as Json;
  assert.deepEqual(rowIssueCodes(controls), ["CONTROL_NOT_FOUND"], "AN_UNDERSCORE_MATCHED_A_CONTROL");

  // The exact names, in another case, still match: the lookups stay case-insensitive.
  const exact = (await ok(await preview(h, fixture.assessmentId, buildCsvBytes(["Risk number,Risk owner,Risk type", `${fixture.numberA},john wildcard ${suffix},FRAUD WILDCARD ${suffix}`])), "EXACT")).data as Json;
  assert.deepEqual((exact.rows as Json[]).map((row) => row.state), ["update"], `EXACT_NAMES_DID_NOT_MATCH ${JSON.stringify((exact.rows as Json[])[0].issues)}`);
  const exactControl = (await ok(await preview(h, fixture.assessmentId, buildCsvBytes(["Risk number,Control number,Control status", `${fixture.numberA},ctl-wild-${suffix},Planned`]), h.identities.analyst, "mitigation_controls", "controls.csv"), "EXACT_CONTROL")).data as Json;
  assert.deepEqual((exactControl.rows as Json[]).map((row) => row.state), ["create"], "THE_EXACT_CONTROL_DID_NOT_MATCH");
});

test("18-REVIEW BI-03: a file with #CLEAR in one update's Risk statement previews that row rejected and commits the other, not a whole-import 400", async () => {
  const h = await harnessPromise;
  const fixture = await importFixture(h);
  const statementA = String((await stored(h, fixture.riskA)).riskStatement);
  const bytes = buildCsvBytes(["Risk number,Risk statement,Comments", `${fixture.numberA},#CLEAR,Cleared statement`, `${fixture.numberB},,Reviewed in the workshop`]);
  const previewed = (await ok(await preview(h, fixture.assessmentId, bytes), "PREVIEW")).data as Json;
  assert.deepEqual((previewed.rows as Json[]).map((row) => row.state), ["rejected", "update"], "THE_CLEARED_STATEMENT_PREVIEWED_AS_AN_UPDATE");
  assert.deepEqual(((previewed.rows as Json[])[0].issues as Json[]).map((issue) => issue.code), ["CLEAR_REQUIRED"], "CLEARED_STATEMENT_ISSUE");
  const committed = (await ok(await commit(h, fixture.assessmentId, bytes, String(previewed.previewDigest)), "COMMIT")).data as Json;
  assert.deepEqual(committed.counts, { created: 0, updated: 1, unchanged: 0, rejected: 1 }, "COMMIT_COUNTS");
  assert.equal((await stored(h, fixture.riskA)).riskStatement, statementA, "THE_STATEMENT_WAS_EMPTIED");
  assert.equal((await stored(h, fixture.riskB)).comments, "Reviewed in the workshop", "THE_VALID_ROW_WAS_NOT_APPLIED");
});

test("18-REVIEW BI-08: a CSV whose first header starts PK is logged and recorded as the CSV the preview read, not as xlsx", async () => {
  const h = await harnessPromise;
  const fixture = await importFixture(h);
  const bytes = buildCsvBytes(["PKG notes,Risk number,Comments", `ignored,${fixture.numberA},Reviewed with a PK column`]);
  const previewed = (await ok(await preview(h, fixture.assessmentId, bytes), "PK_PREVIEW")).data as Json;
  assert.deepEqual((previewed.rows as Json[]).map((row) => row.state), ["update"], "PK_PREVIEW_ROWS");
  const { result, events } = await captureSecurityEvents(() => commit(h, fixture.assessmentId, bytes, String(previewed.previewDigest)));
  await ok(result, "PK_COMMIT");
  const line = events.filter(({ event }) => event.event === "import.committed").map(({ event }) => event)[0] as Json | undefined;
  assert.equal(line?.format, "csv", "A_CSV_STARTING_PK_WAS_LOGGED_AS_XLSX");
});

test("18-REVIEW BI-09: a commit for an assessment that does not exist answers the specification's 404 before the upload is read", async () => {
  const h = await harnessPromise;
  const bytes = buildCsvBytes(["Risk number,Comments", "RSK-NONE,Nothing"]);
  const response = await commit(h, "no-such-assessment-documentid", bytes, `sha256:${"0".repeat(64)}`);
  const text = await response.text();
  assert.equal(response.status, 404, `A_MISSING_ASSESSMENT_READ_AS_AN_EXPIRED_REVIEW ${text}`);
});

/*
 * Code review TS-05 (18-REVIEW.md; cross-cutting check 1, no existence oracle): at all four import operations a
 * well-formed fabricated assessment reads as the analyst detail's 404, and a caller without the grant reads the same 403
 * on the fixture's assessment as on a fabricated one, each deep-equal on persistence.
 */
const FABRICATED_ASSESSMENT_ID = "e2emissingrecord00000000";

test("18-REVIEW TS-05: a fabricated assessment is the analyst detail's 404 at all four import operations, and a non-grant caller's 403 is the same on a fabricated assessment, deep-equal", async () => {
  const h = await harnessPromise;
  const fixture = await importFixture(h);
  const ids = [fixture.riskA, fixture.riskB];
  const bytes = oneUpdate(fixture);
  const digest = String(((await ok(await preview(h, fixture.assessmentId, bytes), "BOB_PREVIEW")).data as Json).previewDigest);
  const operations = (assessmentId: string, identity: string) => [
    ["PREVIEW", () => preview(h, assessmentId, bytes, identity)],
    ["COMMIT", () => commit(h, assessmentId, bytes, digest, identity)],
    ["TEMPLATE", () => h.request({ path: `${importPath(assessmentId, "risks", "template")}?format=csv`, identity })],
    ["ERROR_REPORT", () => errorReport(h, assessmentId, bytes, { digest }, identity)],
  ] as const;
  const reply = async (send: () => Promise<Response>, label: string): Promise<[number, unknown]> => {
    const before = await importPersistence(h, fixture.assessmentId, ids);
    const response = await send();
    const text = await response.text();
    assert.deepEqual(await importPersistence(h, fixture.assessmentId, ids), before, `${label}_CHANGED_PERSISTENCE`);
    return [response.status, text ? JSON.parse(text) : null];
  };
  const detail = await h.request({ path: `/api/v1/risk_assessments/${FABRICATED_ASSESSMENT_ID}`, identity: h.identities.analyst });
  const missing: [number, unknown] = [detail.status, JSON.parse(await detail.text())];
  assert.equal(missing[0], 404, "ANALYST_DETAIL_OF_A_FABRICATED_ASSESSMENT");
  for (const [operation, send] of operations(FABRICATED_ASSESSMENT_ID, h.identities.analyst)) {
    assert.deepEqual(await reply(send, `FABRICATED_${operation}`), missing, `FABRICATED_ASSESSMENT_${operation}_IS_NOT_THE_DETAIL_404`);
  }
  for (const [label, identity] of [["OWNER", h.identities.owner], ["OTHER_REQUESTOR", h.identities.otherRequestor], ["SERVICE_AGENT", h.identities.serviceAnalystAgent]] as const) {
    const fabricated = operations(FABRICATED_ASSESSMENT_ID, identity);
    for (const [index, [operation, send]] of operations(fixture.assessmentId, identity).entries()) {
      const real = await reply(send, `${label}_${operation}_REAL`);
      assert.equal(real[0], 403, `${label}_${operation}_REAL_STATUS`);
      assert.deepEqual(await reply(fabricated[index][1], `${label}_${operation}_FABRICATED`), real, `${label}_${operation}_403_DIFFERS_ON_A_FABRICATED_ASSESSMENT`);
    }
  }
  // Bob's preview is still his: nothing above used it up.
  await ok(await commit(h, fixture.assessmentId, bytes, digest), "BOB_COMMIT_AFTER_THE_PROBES");
});

/*
 * Code review TS-03 (18-REVIEW.md; T-18-25, drift "decided under the lock"): an import commit racing a save, on 17.2's
 * withParkedRead pattern, in this file only. The first act is parked at the transaction its request lock opens
 * (withRequestLock, told apart by name on the stack: the document service opens one for every read), after it holds the
 * lock's queue and before it holds SQLite's one connection, so the second act's reads outside the lock run against the
 * state before the first act's writes, and it must wait at the lock. Drift decided outside the lock would pass.
 */
type ParkSeam = { reached: Promise<void>; release: () => void };

/* The first strapi.db.transaction that `lock` opens after this call waits for `release`; every other one runs at once. */
async function withParkedLock<T>(h: Harness, lock: string, work: (seam: ParkSeam) => Promise<T>): Promise<T> {
  return h.withBackendFixture(async (backend) => {
    const db = (backend as unknown as { db: Record<string, unknown> }).db;
    const own = Object.prototype.hasOwnProperty.call(db, "transaction");
    const original = db.transaction as (...args: unknown[]) => Promise<unknown>;
    let arrive: () => void = () => undefined;
    let release: () => void = () => undefined;
    const reached = new Promise<void>((resolve) => { arrive = resolve; });
    const gate = new Promise<void>((resolve) => { release = resolve; });
    let armed = true;
    db.transaction = function parkedTransaction(...args: unknown[]) {
      if (armed && (new Error().stack ?? "").includes(`at ${lock} (`)) {
        armed = false;
        arrive();
        return gate.then(() => original.apply(db, args));
      }
      return original.apply(db, args);
    };
    try {
      return await work({ reached, release });
    } finally {
      release();
      if (own) db.transaction = original;
      else delete db.transaction;
    }
  });
}

/* Whether `pending` is still unsettled after `ms`: the second act waits for the first act's lock. */
async function stillWaiting(pending: Promise<unknown>, ms = 1_500): Promise<boolean> {
  let settled = false;
  pending.then(() => { settled = true; }, () => { settled = true; });
  await new Promise((resolve) => setTimeout(resolve, ms));
  return !settled;
}

test("18-REVIEW TS-03: a save and Bob's import commit of the same risk at once: the save lands, the commit waits at the lock and is 409 RISK_IMPORT_DRIFTED naming the risk, deep-equal after the save (T-18-25)", async () => {
  const h = await harnessPromise;
  const fixture = await importFixture(h);
  const ids = [fixture.riskA, fixture.riskB];
  const bytes = oneUpdate(fixture);
  const digest = String(((await ok(await preview(h, fixture.assessmentId, bytes), "BOB_PREVIEW")).data as Json).previewDigest);
  const save = () => h.request({ path: `/api/v1/risk_assessments/${encodeURIComponent(fixture.assessmentId)}/risk_changes`, identity: h.identities.secondAnalyst,
    init: { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ updates: [{ riskId: fixture.riskA, fields: { comments: "The second analyst's save" } }] }) } });
  const [saved, committed] = await withParkedLock(h, "withRequestLock", async (seam) => {
    const one = save();
    const early = one.then((reply) => { throw new Error(`SAVE_SETTLED_BEFORE_IT_WAS_PARKED: ${reply.status}`); });
    early.catch(() => undefined);
    await Promise.race([seam.reached, early]);
    const two = commit(h, fixture.assessmentId, bytes, digest);
    assert.ok(await stillWaiting(two), "THE_COMMIT_DID_NOT_WAIT_FOR_THE_SAVE'S_LOCK");
    seam.release();
    return Promise.all([one, two]);
  });
  await ok(saved, "THE_SAVE");
  const afterTheSave = await importPersistence(h, fixture.assessmentId, ids);
  const text = await committed.text();
  assert.equal(committed.status, 409, `THE_COMMIT_STATUS ${text}`);
  const details = ((JSON.parse(text) as Json).error as Json).details as Json;
  assert.equal(details.reason, "RISK_IMPORT_DRIFTED", `THE_COMMIT_REASON ${text}`);
  assert.deepEqual(details.driftedRiskNumbers, [fixture.numberA], "DRIFTED_NUMBERS");
  assert.equal((await stored(h, fixture.riskA)).comments, "The second analyst's save", "THE_COMMIT_OVERWROTE_THE_SAVE");
  assert.deepEqual(await importPersistence(h, fixture.assessmentId, ids), afterTheSave, "THE_COMMIT_CHANGED_PERSISTENCE");
});
