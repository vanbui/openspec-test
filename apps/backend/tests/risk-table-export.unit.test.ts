import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { ExportQueryError, ExportRefusalError } from "../src/csrm/exports/export-errors";
import { EXPORT_ROW_CAP } from "../src/csrm/exports/run-export";
import { exportViewColumns } from "../src/csrm/exports/export-vocabulary";
import {
  buildRiskTableExport,
  parseRiskTableExportBody,
  riskTableRowFromProjection,
  type RiskTableExportBody,
  type RiskTableExportMarkers,
  type RiskTableProjection,
} from "../src/csrm/risk-table/risk-table-export";
import { OFF_SCALE_TAG } from "../src/csrm/risk-table/risk-table-view";
import { readExportCsv, readExportWorkbook } from "./helpers/export-files";

/*
 * Phase 18 (18-08; D-24; 19 D-07 to D-11, D-17, D-18; F-W8): the risk table's current view written through Phase 19's
 * runFixedTableExport unchanged, with fake projections and markers and no HTTP (the 19-04 precedent): the chosen
 * columns in order, the view's filters, sort, search and show by 18-02's module, the Risks, Mitigation controls and
 * About sheets, typed cells, the neutraliser, the cap, the file name and the one export.completed line. Every column
 * names its source in the analyst read or a marker its caller loads.
 */

const OFFERED = exportViewColumns("assessment-risks").map((column) => column.key);
const NOW = new Date(Date.UTC(2026, 10, 20, 14, 0));
const ACTOR = { documentId: "analyst-1", displayName: "Sam Analyst" };
const ASSESSMENT = { documentId: "assessment-1", assessmentNumber: "RA-2026-000001" };

function projection(overrides: Partial<RiskTableProjection> & { documentId: string; riskNumber: string }): RiskTableProjection {
  return {
    riskStatement: null, residualLikelihood: null, highestResidualConsequence: null, residualRating: null, residualRatingOverrideReason: null,
    targetDate: null, riskOwner: null, treatmentOwner: null, executiveApprover: null, riskType: null, withdrawal: null, acceptanceState: null,
    aiProvenance: null, controlImplementations: [],
    ...overrides,
  };
}

function risks(): RiskTableProjection[] {
  return [
    projection({
      documentId: "risk-1", riskNumber: "RSK-2026-000001", riskStatement: "Access reviews missing", residualLikelihood: "Likely", highestResidualConsequence: "Major",
      residualRating: "High", targetDate: "2026-11-30", riskOwner: "user-jane", riskType: "type-fraud", acceptanceState: "awaiting-owner",
      aiProvenance: { outstanding: 2 },
      controlImplementations: [{ documentId: "impl-1", controlNumber: "CTL-01", title: "Access reviews", status: "Planned" }, { documentId: "impl-2", controlNumber: "CTL-02", title: "Backups", status: "Implemented" }],
    }),
    projection({
      documentId: "risk-2", riskNumber: "RSK-2026-000002", riskStatement: "=Access shared between staff", residualLikelihood: "Almost certain",
      highestResidualConsequence: "Severe", residualRating: "Critical", targetDate: "2026-12-15",
      controlImplementations: [{ documentId: "impl-3", controlNumber: "CTL-03", title: "Logging", status: "Existing" }],
    }),
    projection({ documentId: "risk-3", riskNumber: "RSK-2026-000003", riskStatement: "Backups untested", residualRating: "High" }),
    projection({ documentId: "risk-4", riskNumber: "RSK-2026-000004", riskStatement: "Access logs kept briefly", residualLikelihood: "Possible", highestResidualConsequence: "Minor", residualRating: "Moderate" }),
    projection({
      documentId: "risk-5", riskNumber: "RSK-2026-000005", riskStatement: "Access withdrawn", residualRating: "High",
      withdrawal: { withdrawnAt: "2026-11-01T00:00:00.000Z", reason: "Duplicate" },
    }),
    projection({ documentId: "risk-6", riskNumber: "RSK-2026-000006", riskStatement: "Off-scale access", residualLikelihood: "Medium", residualRating: "Extreme" }),
  ];
}

const MARKERS: RiskTableExportMarkers = {
  contestByRisk: { "risk-1": { open: 1, answered: 2 }, "risk-2": { open: 0, answered: 0 } },
  undecidedResponsesByRisk: { "risk-1": 3 },
  people: { "user-jane": "Jane Citizen" },
  records: { "type-fraud": "Fraud" },
};

function body(overrides: Record<string, unknown> = {}): RiskTableExportBody {
  return parseRiskTableExportBody({
    format: "xlsx",
    timeZone: "Australia/Sydney",
    columns: ["riskNumber", "riskStatement", "residualRating", "targetDate"],
    sort: [{ key: "residualRating", direction: "desc" }],
    filters: [{ key: "residualRating", kind: "oneOf", value: ["High", "Critical"] }],
    show: "active",
    search: "access",
    viewName: "Treatment plan",
    ...overrides,
  }, { offeredKeys: OFFERED });
}

function logger() {
  const lines: { level: string; event: Record<string, unknown> }[] = [];
  const capture = (level: string) => (message: string) => {
    lines.push({ level, event: JSON.parse(message.slice(message.indexOf("{"))) as Record<string, unknown> });
  };
  return { log: { info: capture("info"), warn: capture("warn") }, lines };
}

async function exportOf(input: { body?: RiskTableExportBody; risks?: RiskTableProjection[] } = {}) {
  const { log, lines } = logger();
  const file = await buildRiskTableExport({ assessment: ASSESSMENT, risks: input.risks ?? risks(), markers: MARKERS, body: input.body ?? body(), actor: ACTOR, now: NOW, log });
  return { file, lines };
}

function texts(rows: readonly (readonly unknown[])[]): unknown[][] {
  return rows.map((row) => row.map((cell) => (cell instanceof Date ? cell.toISOString().slice(0, 10) : cell)));
}

test("the XLSX holds exactly the view's risks in its order and columns, their controls, and an About sheet naming the view", async () => {
  const { file, lines } = await exportOf();
  assert.equal(file.fileName, "ra-2026-000001-risks-2026-11-21.xlsx");
  assert.equal(file.format, "xlsx");
  const sheets = await readExportWorkbook(file.bytes);
  assert.deepEqual(sheets.map((sheet) => sheet.name), ["Risks", "Mitigation controls", "About this export"]);
  assert.deepEqual(texts(sheets[0].rows), [
    ["Risk number", "Risk statement", "Residual rating", "Target date"],
    ["RSK-2026-000002", "'=Access shared between staff", "Critical", "2026-12-15"],
    ["RSK-2026-000001", "Access reviews missing", "High", "2026-11-30"],
  ]);
  assert.ok(sheets[0].rows[1][3] instanceof Date, "a target date is a typed date cell");
  assert.deepEqual(texts(sheets[1].rows), [
    ["Risk number", "Control number", "Control", "Control status"],
    ["RSK-2026-000002", "CTL-03", "Logging", "Existing"],
    ["RSK-2026-000001", "CTL-01", "Access reviews", "Planned"],
    ["RSK-2026-000001", "CTL-02", "Backups", "Implemented"],
  ]);
  const about = new Map(sheets[2].rows.slice(1).map((row) => [row[0], row[1]]));
  const view = String(about.get("View"));
  assert.equal(view.split("\n")[0], "Treatment plan");
  assert.ok(view.includes("Residual rating: High, Critical"), view);
  assert.ok(view.includes("Search: “access”"), view);
  assert.ok(view.includes("Status: Open"), view);
  assert.equal(about.get("Rows"), 5);
  assert.deepEqual(lines.map((line) => [line.level, line.event.event, line.event.view, line.event.rowCount, line.event.outcome]), [["info", "export.completed", "assessment-risks", 5, "exported"]]);
  assert.deepEqual(lines[0].event.subject, { kind: "risk-assessment", documentId: "assessment-1" });

  const unnamed = await exportOf({ body: body({ viewName: undefined, filters: [], search: undefined }) });
  const unnamedAbout = new Map((await readExportWorkbook(unnamed.file.bytes))[2].rows.slice(1).map((row) => [row[0], row[1]]));
  assert.equal(String(unnamedAbout.get("View")).split("\n")[0], "Unsaved view");
});

// 19's rule (19-UI-SPEC §3.1; csv-writer.ts, unchanged): a CSV writes a calendar date as ISO YYYY-MM-DD, which sorts and
// re-imports unambiguously; the plan's "30/11/2026 text" is not what Phase 19's pipeline writes.
test("CSV writes only the risks with a BOM, neutralised, its dates as 19's ISO text", async () => {
  const { file, lines } = await exportOf({ body: body({ format: "csv" }) });
  assert.equal(file.fileName, "ra-2026-000001-risks-2026-11-21.csv");
  assert.deepEqual(readExportCsv(file.bytes), [
    ["Risk number", "Risk statement", "Residual rating", "Target date"],
    ["RSK-2026-000002", "'=Access shared between staff", "Critical", "2026-12-15"],
    ["RSK-2026-000001", "Access reviews missing", "High", "2026-11-30"],
  ]);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].event.rowCount, 2);
  assert.equal(lines[0].event.table, "risks");
});

test("withdrawn risks are exported only with show withdrawn", async () => {
  const { file } = await exportOf({ body: body({ format: "csv", show: "withdrawn", filters: [], search: undefined, columns: ["riskNumber", "status"] }) });
  assert.deepEqual(readExportCsv(file.bytes), [["Risk number", "Status"], ["RSK-2026-000005", "Withdrawn"]]);
  const active = await exportOf({ body: body({ format: "csv", filters: [], search: undefined, columns: ["riskNumber"], sort: [] }) });
  assert.deepEqual(readExportCsv(active.file.bytes).slice(1).map((row) => row[0]), ["RSK-2026-000001", "RSK-2026-000002", "RSK-2026-000003", "RSK-2026-000004", "RSK-2026-000006"]);
});

test("the body is closed: an unknown column key, filter kind or key, a repeated column, or a bad show is 400, never dropped", () => {
  const refused = (overrides: Record<string, unknown>) => assert.throws(() => body(overrides), ExportQueryError, JSON.stringify(overrides));
  refused({ columns: ["riskNumber", "noSuchColumn"] });
  refused({ columns: [] });
  refused({ columns: ["riskNumber", "riskNumber"] });
  refused({ columns: Array.from({ length: 61 }, (_, index) => OFFERED[index % OFFERED.length]) });
  refused({ filters: [{ key: "residualRating", kind: "between", value: ["High"] }] });
  refused({ filters: [{ key: "noSuchColumn", kind: "isEmpty" }] });
  refused({ sort: [{ key: "residualRating", direction: "sideways" }] });
  refused({ show: "all" });
  refused({ format: "pdf" });
  refused({ extra: true });
  refused({ search: 3 });
  assert.throws(() => parseRiskTableExportBody({ format: "csv" }, { offeredKeys: OFFERED }), ExportQueryError);
  assert.throws(() => parseRiskTableExportBody(null, { offeredKeys: OFFERED }), ExportQueryError);
  // A key the caller does not offer (an exception field before release) is refused too.
  assert.throws(() => parseRiskTableExportBody({ format: "csv", columns: ["riskNumber", "isExempted"], sort: [], filters: [], show: "active" }, { offeredKeys: OFFERED.filter((key) => key !== "isExempted") }), ExportQueryError);
  const parsed = body();
  assert.deepEqual(parsed.columns, ["riskNumber", "riskStatement", "residualRating", "targetDate"]);
  assert.equal(parsed.viewName, "Treatment plan");
});

/*
 * Execution ruling E-9 (18-10's finding): RiskTableExportRequest bounds each oneOf value to 1 to 200 characters, as it bounds
 * `contains` and the search, so a value outside them is the same 400 as every other invalid body, never exported.
 */
test("a oneOf filter value outside the contract's 1 to 200 characters is 400, as every other invalid body is", () => {
  const oneOf = (value: string[]) => ({ filters: [{ key: "riskStatement", kind: "oneOf", value }] });
  assert.throws(() => body(oneOf(["x".repeat(201)])), ExportQueryError);
  assert.throws(() => body(oneOf(["High", "x".repeat(201)])), ExportQueryError);
  assert.throws(() => body(oneOf([""])), ExportQueryError);
  assert.deepEqual(body(oneOf(["x".repeat(200), "y"])).definition.filters, [{ key: "riskStatement", kind: "oneOf", value: ["x".repeat(200), "y"] }]);
});

test("more rows than EXPORT_ROW_CAP is refused as Phase 19 refuses, with one export.refused line", async () => {
  const many = Array.from({ length: EXPORT_ROW_CAP + 1 }, (_, index) => projection({ documentId: `risk-${index}`, riskNumber: `RSK-2026-${String(index).padStart(6, "0")}` }));
  const { log, lines } = logger();
  await assert.rejects(
    buildRiskTableExport({ assessment: ASSESSMENT, risks: many, markers: MARKERS, body: body({ format: "csv", filters: [], search: undefined, sort: [] }), actor: ACTOR, now: NOW, log }),
    (error: unknown) => error instanceof ExportRefusalError && error.reason === "EXPORT_ROW_LIMIT",
  );
  assert.deepEqual(lines.map((line) => [line.event.event, line.event.reason]), [["export.refused", "EXPORT_ROW_LIMIT"]]);
});

test("each computed column reads its named source: contest points and responses from the markers, AI values from aiProvenance", async () => {
  const columns = ["riskNumber", "contestPoints", "responsesAwaitingDecision", "aiValuesToConfirm", "notOnScale", "decision", "mitigationControls", "riskOwner", "riskType", "status"];
  const { file } = await exportOf({ body: body({ format: "csv", columns, filters: [], search: undefined, sort: [] }) });
  const rows = readExportCsv(file.bytes);
  assert.deepEqual(rows[0], ["Risk number", "Contest points", "Responses awaiting a decision", "AI proposed", "Not on the scale", "Decision", "Mitigation controls", "Risk owner", "Risk type", "Status"]);
  assert.deepEqual(rows[1], ["RSK-2026-000001", "3", "3", "2", "", "Awaiting risk owner", "CTL-01 · Access reviews; CTL-02 · Backups", "Jane Citizen", "Fraud", "Open"]);
  assert.deepEqual(rows[2], ["RSK-2026-000002", "", "", "", "", "", "CTL-03 · Logging", "", "", "Open"]);
  // A rating on the scale with no likelihood or consequence is not off the scale (readScaleValue, D-21).
  assert.deepEqual(rows[3].slice(0, 5), ["RSK-2026-000003", "", "", "", ""]);
  assert.deepEqual(rows[5].slice(0, 5), ["RSK-2026-000006", "", "", "", "Yes"]);
});

test("riskTableRowFromProjection builds 18-02's row: scale cells tagged by readScaleValue, off-scale as OFF_SCALE_TAG, people named", () => {
  const [first] = risks();
  const row = riskTableRowFromProjection(first, { markers: MARKERS });
  assert.equal(row.id, "risk-1");
  assert.equal(row.withdrawn, false);
  assert.deepEqual(row.values.residualRating, { text: "High", sortKey: 3, tags: ["High"] });
  assert.deepEqual(row.values.residualLikelihood, { text: "Likely", sortKey: 4, tags: ["Likely"] });
  assert.deepEqual(row.values.targetDate, { text: "30/11/2026", sortKey: "2026-11-30", date: "2026-11-30" });
  assert.deepEqual(row.values.contestPoints, { text: "3", sortKey: 3, present: true });
  assert.deepEqual(row.people, ["Jane Citizen"]);
  const offScale = riskTableRowFromProjection(risks()[5], { markers: MARKERS });
  assert.deepEqual(offScale.values.residualRating, { text: "Extreme", sortKey: "Extreme", tags: [OFF_SCALE_TAG] });
  assert.equal(offScale.values.notOnScale.present, true);
  const none = riskTableRowFromProjection(risks()[1], { markers: MARKERS });
  assert.deepEqual(none.values.contestPoints, { text: null, sortKey: null, present: false });
});

test("18-REVIEW BI-05: Not on the scale counts off-scale values only, as the grid does; a rating overridden without a reason is not off the scale (D-21)", async () => {
  const overridden = projection({
    documentId: "risk-7", riskNumber: "RSK-2026-000007", riskStatement: "Access overridden without a reason",
    residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRating: "Critical",
  });
  assert.equal(riskTableRowFromProjection(overridden, { markers: MARKERS }).values.notOnScale.present, false, "AN_OVERRIDE_WITHOUT_A_REASON_READ_AS_OFF_THE_SCALE");
  const { file } = await exportOf({
    risks: [...risks(), overridden],
    body: body({ format: "csv", columns: ["riskNumber", "notOnScale"], filters: [{ key: "notOnScale", kind: "present" }], search: undefined, sort: [] }),
  });
  assert.deepEqual(readExportCsv(file.bytes).slice(1).map((row) => row[0]), ["RSK-2026-000006"], "THE_NOT_ON_THE_SCALE_VIEW_EXPORTED_A_ROW_THE_GRID_DOES_NOT_LIST");
});

/*
 * 18-REVIEW WD-08: Strapi's row projection equals the web's on one input. Each `projections` case of the shared fixture
 * (the web's risk-table-view test reads it too) is an analyst-read risk; here it is named by the names its populated
 * relations carry (the fixture's `names`, as namesOf reads them), and gives exactly the cells the case pins.
 */
test("18-REVIEW WD-08: riskTableRowFromProjection gives every projections case of the shared parity fixture", () => {
  const fixture = JSON.parse(readFileSync(path.resolve(__dirname, "../../../tests/fixtures/risk-table-parity.json"), "utf8")) as {
    projections: {
      names: { people: Record<string, string>; records: Record<string, string> };
      facts: { contestByRisk: Record<string, { open: number; answered: number }>; responsesAwaitingByRisk: Record<string, number> };
      cases: { name: string; risk: RiskTableProjection; expected: { id: string; riskNumber: string; withdrawn: boolean; values: Record<string, unknown>; people: string[] } }[];
    };
  };
  const { names, facts, cases } = fixture.projections;
  assert.ok(cases.length >= 4, "PROJECTION_CASES");
  const markers: RiskTableExportMarkers = { people: names.people, records: names.records, contestByRisk: facts.contestByRisk, undecidedResponsesByRisk: facts.responsesAwaitingByRisk };
  for (const projectionCase of cases) {
    const row = riskTableRowFromProjection(projectionCase.risk, { markers });
    const { values, ...identity } = projectionCase.expected;
    assert.deepEqual({ id: row.id, riskNumber: row.riskNumber, withdrawn: row.withdrawn, people: row.people }, identity, `${projectionCase.name}: IDENTITY`);
    for (const [key, cell] of Object.entries(values)) assert.deepEqual(row.values[key], cell, `${projectionCase.name}: ${key}`);
  }
});
