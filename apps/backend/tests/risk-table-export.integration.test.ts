import assert from "node:assert/strict";
import test, { after } from "node:test";

import { captureSecurityEvents } from "./helpers/attachment-http";
import { readExportCsv, readExportWorkbook } from "./helpers/export-files";
import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 18 (18-09; D-24, D-25, D-29; 19 D-13, D-15; F-W8; docs/contract-gaps/phase-18-bulk-risk-changes-and-import.md "The
 * Risk Table Export") on a mounted Strapi: a human Security Analyst writes the risk table's current view to CSV or XLSX
 * at any stage, through Phase 19's pipeline: the analyst read's risks, the view's columns, filters, sort, search and
 * show, each marker column loaded from its named source, one export.completed line; no one else may.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const ROUND_UID = "api::csrm-assessment-round.csrm-assessment-round";
const RESPONSE_UID = "api::csrm-round-response.csrm-round-response";
const ITEM_UID = "api::csrm-response-item.csrm-response-item";
const POINT_UID = "api::csrm-contest-point.csrm-contest-point";
const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

type Json = Record<string, unknown>;
type Harness = AuthorizationHttpHarness;

let sequence = 0;

/*
 * An assessment of its own on Jane's request, assigned to Bob, with risks A (a statement that looks like a formula, every
 * marker), B (no marker) and C (withdrawn). `assessment` adds or overrides fields.
 */
async function exportFixture(h: Harness, options: { assessment?: Json } = {}): Promise<{
  assessmentId: string; assessmentNumber: string; riskA: string; riskB: string; riskC: string; numberA: string; numberB: string; numberC: string;
}> {
  sequence += 1;
  const number = String(sequence).padStart(3, "0");
  const requestId = await h.createFixtureDocument(REQUEST_UID, {
    requestNumber: `REQ-EXPORT-${number}`, title: `Risk export request ${number}`, requestStatus: "under-review",
    requestor: h.users.owner, assignedAnalyst: h.users.analyst,
  });
  const assessmentNumber = `ASM-2026-EXP${number}`;
  const assessmentId = await h.createFixtureDocument(ASSESSMENT_UID, { assessmentNumber, assessmentStatus: "in-review", assessmentRequest: requestId, ...options.assessment });
  const [numberA, numberB, numberC] = ["A", "B", "C"].map((letter) => `RSK-EXP-${number}-${letter}`);
  const riskA = await h.createRiskRegisterFixture(assessmentId, {
    riskNumber: numberA, riskStatement: "=SUM(1,2) payroll exports leave the tenant", residualLikelihood: "Likely", highestResidualConsequence: "Major", residualRating: "High",
    aiProvenance: { schemaVersion: 1, runId: `run-export-${number}`, proposalKey: `risk-${number}`, fields: { riskStatement: { state: "proposed" } }, uncitedClaims: [], suggestions: [], adjustments: [] },
  });
  const riskB = await h.createRiskRegisterFixture(assessmentId, { riskNumber: numberB, riskStatement: `Export risk ${number} B` });
  const riskC = await h.createRiskRegisterFixture(assessmentId, { riskNumber: numberC, riskStatement: `Export risk ${number} C` });
  await h.setRiskWithdrawalFactsFixture(riskC, { withdrawnAt: "2026-11-20T03:00:00.000Z", withdrawnBy: h.users.analyst, withdrawalReason: "Duplicate of A" });
  return { assessmentId, assessmentNumber, riskA, riskB, riskC, numberA, numberB, numberC };
}

/* Risk A's markers: one open contest point raised by the risk owner, and two undecided items of a submitted response. */
async function markRiskA(h: Harness, fixture: { assessmentId: string; riskA: string }): Promise<void> {
  await h.createFixtureDocument(POINT_UID as never, {
    assessment: fixture.assessmentId, number: 1, raisedBy: h.users.riskOwner, raisedAt: "2026-11-20T04:00:00.000Z",
    targetKind: "risk", risk: fixture.riskA, targetSnapshot: {}, reason: "The rating reads too high for a tested backup.", status: "open",
  });
  const round = await h.createFixtureDocument(ROUND_UID, { assessment: fixture.assessmentId, kind: "response", number: 1, openedAt: "2026-11-19T01:00:00.000Z", openedBy: h.users.analyst, closedAt: "2026-11-19T05:00:00.000Z", closedBy: h.users.analyst });
  const response = await h.createFixtureDocument(RESPONSE_UID as never, { round, assessment: fixture.assessmentId, responder: h.users.riskOwner, status: "submitted", submittedAt: "2026-11-19T04:00:00.000Z" });
  for (const position of [1, 2]) {
    await h.createFixtureDocument(ITEM_UID as never, {
      response, round, assessment: fixture.assessmentId, risk: fixture.riskA, position, kind: "proposed-owner",
      proposal: { schemaVersion: 1, ownerId: h.users.otherRequestor, reason: `Proposal ${position}` },
    });
  }
}

function exportPath(assessmentId: string): string {
  return `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/risks/export`;
}

const VIEW_COLUMNS = ["riskNumber", "riskStatement", "residualRating", "contestPoints", "responsesAwaitingDecision", "aiValuesToConfirm"];

function viewBody(overrides: Json = {}): Json {
  return { format: "xlsx", timeZone: "Australia/Sydney", columns: VIEW_COLUMNS, sort: [{ key: "riskNumber", direction: "asc" }], filters: [], show: "active", ...overrides };
}

async function exportView(h: Harness, assessmentId: string, body: unknown, identity = h.identities.analyst): Promise<Response> {
  return h.request({ path: exportPath(assessmentId), identity, init: { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } });
}

async function file(response: Response, label: string): Promise<Buffer> {
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.equal(response.status, 200, `${label}: ${bytes.toString("utf8").slice(0, 500)}`);
  return bytes;
}

test("Bob exports the view's columns, filters, sort and search to XLSX: the Risks sheet holds exactly the view, with Mitigation controls and About, and one export.completed line (D-24)", async () => {
  const h = await harnessPromise;
  const fixture = await exportFixture(h);
  const body = viewBody({ filters: [{ key: "residualRating", kind: "oneOf", value: ["High"] }], search: "payroll", viewName: "High payroll risks" });
  const { result, events } = await captureSecurityEvents(() => exportView(h, fixture.assessmentId, body));
  assert.equal(result.headers.get("content-type"), XLSX_TYPE, "CONTENT_TYPE");
  assert.match(String(result.headers.get("content-disposition")), new RegExp(`${fixture.assessmentNumber.toLowerCase()}-risks-\\d{4}-\\d{2}-\\d{2}\\.xlsx`), "FILE_NAME");
  const sheets = await readExportWorkbook(await file(result, "XLSX"));
  assert.deepEqual(sheets.slice(0, 2).map((sheet) => sheet.name), ["Risks", "Mitigation controls"], "SHEETS");
  assert.ok(sheets.length === 3 && /^About/.test(sheets[2].name), `ABOUT_SHEET ${sheets.map((sheet) => sheet.name).join(",")}`);
  const risks = sheets[0].rows;
  assert.deepEqual(risks[0], ["Risk number", "Risk statement", "Residual rating", "Contest points", "Responses awaiting a decision", "AI proposed"], "VIEW_COLUMNS");
  assert.deepEqual(risks.slice(1).map((row) => row[0]), [fixture.numberA], "VIEW_ROWS");
  const exported = events.filter(({ event }) => event.event === "export.completed");
  assert.equal(exported.length, 1, `NOT_ONE_EXPORT_LINE ${JSON.stringify(events.map(({ event }) => event.event))}`);
  assert.equal(exported[0].event.view, "assessment-risks", "LINE_VIEW");
  assert.equal(exported[0].event.rowCount, 1, "LINE_ROW_COUNT");
  assert.deepEqual(exported[0].event.subject, { kind: "risk-assessment", documentId: fixture.assessmentId }, "LINE_SUBJECT");
  assert.equal(JSON.stringify(exported[0].event).includes("payroll exports leave"), false, "LINE_LEAKS_A_CELL");
});

test("a CSV holds only the risks with a BOM, and a statement starting = is neutralised (D-24; 19 D-11)", async () => {
  const h = await harnessPromise;
  const fixture = await exportFixture(h);
  const bytes = await file(await exportView(h, fixture.assessmentId, viewBody({ format: "csv" })), "CSV");
  assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf], "NO_BOM");
  const records = readExportCsv(bytes);
  assert.deepEqual(records[0], ["Risk number", "Risk statement", "Residual rating", "Contest points", "Responses awaiting a decision", "AI proposed"], "CSV_HEADER");
  assert.deepEqual(records.slice(1).map((row) => row[0]), [fixture.numberA, fixture.numberB], "CSV_ROWS");
  assert.notEqual(records[1][1].charAt(0), "=", "FORMULA_NOT_NEUTRALISED");
  assert.ok(records[1][1].includes("=SUM(1,2) payroll exports leave the tenant"), `STATEMENT ${records[1][1]}`);
});

test("each marker column reads its source: A's open contest point, two undecided response items and one AI value to confirm; B's are empty (F-W8)", async () => {
  const h = await harnessPromise;
  const fixture = await exportFixture(h);
  await markRiskA(h, fixture);
  const records = readExportCsv(await file(await exportView(h, fixture.assessmentId, viewBody({ format: "csv" })), "MARKERS"));
  const byNumber = new Map(records.slice(1).map((row) => [row[0], row]));
  assert.deepEqual(byNumber.get(fixture.numberA)?.slice(3), ["1", "2", "1"], "RISK_A_MARKERS");
  assert.deepEqual(byNumber.get(fixture.numberB)?.slice(3), ["", "", ""], "RISK_B_MARKERS");
});

test("analysts export at any stage: a released assessment, one with an acceptance round open, withdrawn risks only under show withdrawn, and the second human analyst (D-24; 19 D-15; F-W7)", async () => {
  const h = await harnessPromise;
  const released = await exportFixture(h, { assessment: { assessmentStatus: "approved", approvedBy: h.users.analyst, approvalDate: "2026-11-18T09:00:00.000Z" } });
  await file(await exportView(h, released.assessmentId, viewBody(), h.identities.analyst), "RELEASED");
  const accepting = await exportFixture(h);
  await h.createFixtureDocument(ROUND_UID, { assessment: accepting.assessmentId, kind: "acceptance", number: 1, openedAt: "2026-11-19T02:00:00.000Z", openedBy: h.users.analyst });
  await file(await exportView(h, accepting.assessmentId, viewBody()), "ACCEPTANCE_ROUND_OPEN");

  const withdrawn = readExportCsv(await file(await exportView(h, accepting.assessmentId, viewBody({ format: "csv", show: "withdrawn", columns: ["riskNumber", "status"] })), "WITHDRAWN"));
  assert.deepEqual(withdrawn.slice(1).map((row) => row[0]), [accepting.numberC], "WITHDRAWN_ONLY_UNDER_THE_FILTER");
  const active = readExportCsv(await file(await exportView(h, accepting.assessmentId, viewBody({ format: "csv", columns: ["riskNumber"] })), "ACTIVE"));
  assert.equal(active.slice(1).some((row) => row[0] === accepting.numberC), false, "WITHDRAWN_IN_THE_ACTIVE_VIEW");

  const second = readExportCsv(await file(await exportView(h, accepting.assessmentId, viewBody({ format: "csv", columns: ["riskNumber"] }), h.identities.secondAnalyst), "SECOND_ANALYST"));
  assert.deepEqual(second.slice(1).map((row) => row[0]), [accepting.numberA, accepting.numberB], "SECOND_ANALYST_ROWS");
});

test("only a human Security Analyst may export the risk table: every other caller is refused, an assessment outside the analyst's read is 404, no token is 401 (D-25; T-18-26, T-18-27)", async () => {
  const h = await harnessPromise;
  const fixture = await exportFixture(h);
  for (const [label, identity] of [
    ["OWNER", h.identities.owner],
    ["OTHER_REQUESTOR", h.identities.otherRequestor],
    ["RISK_OWNER", h.identities.riskOwner],
    ["SERVICE_AGENT", h.identities.serviceAnalystAgent],
    ["ANALYST_AGENT", h.identities.analystAgent],
    ["NO_IDENTITY", undefined],
  ] as const) {
    const { result, events } = await captureSecurityEvents(() => h.request({ path: exportPath(fixture.assessmentId), identity, init: { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(viewBody()) } }));
    const text = await result.text();
    assert.equal(result.status, 403, `${label}_STATUS ${text}`);
    assert.equal(text.includes(fixture.numberA), false, `${label}_DISCLOSED`);
    assert.equal(events.some(({ event }) => event.event === "export.completed"), false, `${label}_EXPORTED`);
  }
  const missing = await exportView(h, "no-such-assessment", viewBody());
  assert.equal(missing.status, 404, `NOT_FOUND ${await missing.text()}`);
  const tokenless = await h.request({ path: exportPath(fixture.assessmentId), identity: h.identities.analyst, omitApiToken: true, init: { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(viewBody()) } });
  assert.equal(tokenless.status, 401, "NO_TOKEN_STATUS");
  // The body is closed: an unknown key is 400, never dropped.
  const unknown = await exportView(h, fixture.assessmentId, viewBody({ rows: "all" }));
  assert.equal(unknown.status, 400, `UNKNOWN_KEY ${await unknown.text()}`);
});

/*
 * Code review TS-05 (18-REVIEW.md; cross-cutting check 1, no existence oracle): the export's 404 probe with a
 * well-formed fabricated assessment, whose body is the analyst detail's 404, and a non-grant caller's 403 that reads the
 * same on the fixture's assessment as on a fabricated one.
 */
const FABRICATED_ASSESSMENT_ID = "e2emissingrecord00000000";

async function reply(response: Response): Promise<[number, unknown]> {
  const text = await response.text();
  return [response.status, text ? JSON.parse(text) : null];
}

test("18-REVIEW TS-05: a fabricated assessment's export is the analyst detail's 404, and a non-grant caller's 403 is the same on a fabricated assessment", async () => {
  const h = await harnessPromise;
  const fixture = await exportFixture(h);
  const missing = await reply(await h.request({ path: `/api/v1/risk_assessments/${FABRICATED_ASSESSMENT_ID}`, identity: h.identities.analyst }));
  assert.equal(missing[0], 404, "ANALYST_DETAIL_OF_A_FABRICATED_ASSESSMENT");
  assert.deepEqual(await reply(await exportView(h, FABRICATED_ASSESSMENT_ID, viewBody())), missing, "FABRICATED_EXPORT_IS_NOT_THE_DETAIL_404");
  for (const [label, identity] of [["OWNER", h.identities.owner], ["OTHER_REQUESTOR", h.identities.otherRequestor], ["SERVICE_AGENT", h.identities.serviceAnalystAgent]] as const) {
    const real = await reply(await exportView(h, fixture.assessmentId, viewBody(), identity));
    assert.equal(real[0], 403, `${label}_REAL_STATUS`);
    assert.deepEqual(await reply(await exportView(h, FABRICATED_ASSESSMENT_ID, viewBody(), identity)), real, `${label}_403_DIFFERS_ON_A_FABRICATED_ASSESSMENT`);
  }
});

/*
 * Code review TS-08 (18-REVIEW.md): acceptance-rounds.integration's NOT_LOCKED_ROUTES says the export "writes no
 * analyst content". With an acceptance round open, an analyst's XLSX and CSV exports leave the assessment, its risks,
 * their history and control implementations, and its rounds deep-equal.
 */
test("18-REVIEW TS-08: an analyst's export with an acceptance round open writes no analyst content, deep-equal", async () => {
  const h = await harnessPromise;
  const fixture = await exportFixture(h);
  await markRiskA(h, fixture);
  await h.createFixtureDocument(ROUND_UID, { assessment: fixture.assessmentId, kind: "acceptance", number: 2, openedAt: "2026-11-21T02:00:00.000Z", openedBy: h.users.analyst });
  const riskIds = [fixture.riskA, fixture.riskB, fixture.riskC];
  const rounds = () => h.withBackendFixture(async (backend) => (backend.documents as unknown as (uid: string) => { findMany: (input: Json) => Promise<Json[]> })(ROUND_UID)
    .findMany({ filters: { assessment: { documentId: { $eq: fixture.assessmentId } } }, sort: ["id:asc"] }));
  const persistence = () => h.snapshot([
    () => h.getAssessment(fixture.assessmentId),
    () => h.listRisksForAssessment(fixture.assessmentId),
    ...riskIds.map((riskId) => () => h.riskHistoryRowsFixture(riskId)),
    ...riskIds.map((riskId) => () => h.countControlImplementationsForRisk(riskId)),
    rounds,
  ]);
  const before = await persistence();
  await file(await exportView(h, fixture.assessmentId, viewBody()), "XLSX_DURING_THE_ROUND");
  await file(await exportView(h, fixture.assessmentId, viewBody({ format: "csv", show: "withdrawn", columns: ["riskNumber", "status"] })), "CSV_DURING_THE_ROUND");
  assert.deepEqual(await persistence(), before, "THE_EXPORT_WROTE_ANALYST_CONTENT");
});
