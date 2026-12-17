import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { RISK_WRITABLE_FIELDS } from "../src/api/csrm-assessment/services/assessment-workflow";
import { importColumns, riskImportColumns } from "../src/csrm/exports/export-vocabulary";
import {
  assertNoRiskImportDrift,
  buildRiskImportErrorReport,
  buildRiskImportTemplate,
  classifyRiskImport,
  issueRiskImportPreview,
  issueRiskImportResult,
  matchRiskImportHeaders,
  parseRiskImportTable,
  readRiskImportFile,
  RISK_IMPORT_EXAMPLE_KEY,
  RISK_IMPORT_SHEET_NAMES,
  RISK_IMPORT_TABLES,
  RiskImportError,
  riskImportChanges,
  riskImportChangesBody,
  riskImportPreviewForCommit,
  riskImportPreviewForReport,
  riskImportResultFor,
  type RiskImportAssessment,
  type RiskImportRow,
} from "../src/csrm/risk-table/risk-import";
import { parseRiskChangesBody } from "../src/csrm/risk-table/risk-changes-body";
import { RISK_CHANGES_CONTROL_FIELDS } from "../src/csrm/risk-table/risk-changes";
import { publishedRiskScale } from "../src/csrm/risk-scale";
import type { ConvertLookups, LookupResult } from "../src/csrm/spreadsheets/value-convert";
import { ImportFileRefusal } from "../src/csrm/spreadsheets/import-file";
import { writeWorkbook } from "../src/platform/spreadsheets/xlsx-writer";
import { readExportCsv, readExportWorkbook, readSheetXml } from "./helpers/export-files";
import { buildCsvBytes } from "./helpers/spreadsheet-fixtures";

/*
 * Phase 18 (18-08; D-19, D-20, D-22, D-23; 19 D-26 to D-33; F-W5, F-W8): an assessment's risks file, end to end and
 * without HTTP (the 19-04 precedent): Phase 19's reader and header matching, 18-02's converters and 18-06's rating rule,
 * each row classified create, update, unchanged or rejected with its changes from old to new, and the valid rows turned
 * into the one bulk body 18-07's core takes.
 */

const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const NONE: LookupResult = { kind: "none" };
const PEOPLE: Readonly<Record<string, LookupResult>> = {
  "Jane Citizen": { kind: "match", id: "user-jane", label: "Jane Citizen" },
  "Sam Lee": { kind: "match", id: "user-sam", label: "Sam Lee" },
};
const LOOKUPS: ConvertLookups = {
  person: (name) => PEOPLE[name] ?? NONE,
  record: (kind, name) => (kind === "risk-type" && name === "Fraud" ? { kind: "match", id: "type-fraud", label: "Fraud" } : NONE),
  control: (number) => (number === "CTL-02"
    ? { kind: "match", id: "control-2", label: "CTL-02 · Backups" }
    : number === "CTL-03" ? { kind: "match", id: "control-3", label: "CTL-03 · Logging" } : NONE),
};

function assessment(): RiskImportAssessment {
  return {
    assessmentNumber: "RA-2026-000001",
    riskCount: 3,
    risks: [
      {
        documentId: "risk-1",
        riskNumber: "RSK-2026-000001",
        withdrawn: false,
        updatedAt: "2026-11-20T01:00:00.000Z",
        values: {
          riskStatement: "Payroll data exposed",
          residualLikelihood: "Possible",
          highestResidualConsequence: "Moderate",
          residualRating: "Moderate",
          residualRatingOverrideReason: null,
          targetDate: "2026-12-31",
          treatmentOwner: "user-sam",
        },
        controls: [{
          controlId: "control-2",
          implementationId: "impl-2",
          updatedAt: "2026-11-20T01:30:00.000Z",
          values: { controlStatus: "Planned", effectivenessRating: "Not Assessed", controlOwner: { documentId: "user-sam" }, evidence: null, implementationDueDate: "2026-12-01" },
        }],
      },
      {
        documentId: "risk-2",
        riskNumber: "RSK-2026-000002",
        withdrawn: false,
        updatedAt: "2026-11-20T02:00:00.000Z",
        values: {
          riskStatement: "Backups untested",
          residualLikelihood: "Unlikely",
          highestResidualConsequence: "Major",
          residualRating: "Moderate",
          targetDate: "2026-11-30",
          treatmentOwner: { documentId: "user-jane" },
        },
        controls: [],
      },
      {
        documentId: "risk-3",
        riskNumber: "RSK-2026-000003",
        withdrawn: true,
        updatedAt: "2026-11-20T03:00:00.000Z",
        values: { riskStatement: "Old risk" },
        controls: [],
      },
    ],
  };
}

const HEADER = "risk number,Risk statement,Residual likelihood,Residual consequence,Target date,Treatment owner";

function risksCsv(): Buffer {
  return buildCsvBytes([
    HEADER,
    `${RISK_IMPORT_EXAMPLE_KEY},Example risk statement,Rare,Insignificant,30/11/2026,Example treatment owner`,
    "RSK-2026-000001,Payroll data exposed to contractors,likely,4,,",
    ",Supplier portal unpatched,Possible,Minor,30/11/2026,Jane Citizen",
    "RSK-2026-000099,Unknown,,,,",
    "RSK-2026-000003,Withdrawn,,,,",
    "RSK-2026-000002,Backups untested,Unlikely,Major,30/11/2026,Jane Citizen",
  ]);
}

async function readRisks(bytes = risksCsv(), fileName = "risks.csv", mimeType = "text/csv") {
  return readRiskImportFile({ table: "risks", bytes, fileName, mimeType, assessment: assessment(), lookups: LOOKUPS });
}

function row(rows: readonly RiskImportRow[], rowNumber: number): RiskImportRow {
  const found = rows.find((entry) => entry.rowNumber === rowNumber);
  assert.ok(found, `row ${rowNumber}`);
  return found;
}

test("the two tables, their URL segments and their sheet names", () => {
  assert.deepEqual([...RISK_IMPORT_TABLES], ["risks", "mitigation-controls"]);
  assert.equal(parseRiskImportTable("risks"), "risks");
  assert.equal(parseRiskImportTable("mitigation_controls"), "mitigation-controls");
  for (const segment of ["mitigation-controls", "Risks", "controls", "", undefined, 1]) {
    assert.throws(() => parseRiskImportTable(segment), (error: unknown) => error instanceof RiskImportError && error.status === 404, String(segment));
  }
  assert.deepEqual(RISK_IMPORT_SHEET_NAMES, { risks: "Risks", "mitigation-controls": "Mitigation controls" });
});

test("a risks CSV classifies each row: the example skipped, an update, a create, two rejections and an unchanged row", async () => {
  const preview = await readRisks();
  assert.equal(preview.table, "risks");
  assert.deepEqual(preview.rows.map((entry) => [entry.rowNumber, entry.state]), [
    [3, "update"], [4, "create"], [5, "rejected"], [6, "rejected"], [7, "unchanged"],
  ]);
  assert.deepEqual(preview.counts, { create: 1, update: 1, unchanged: 1, rejected: 2 });
  assert.deepEqual(preview.notes, ["example-row"]);
  assert.deepEqual(preview.warnings, []);
  assert.match(preview.fileDigest, /^[a-f0-9]{64}$/);

  const unknown = row(preview.rows, 5);
  assert.deepEqual(unknown.issues, [{ column: "Risk number", code: "RISK_NOT_ACTIVE", message: "RSK-2026-000099 isn’t an active risk in RA-2026-000001." }]);
  assert.deepEqual(unknown.changes, []);
  const withdrawn = row(preview.rows, 6);
  assert.deepEqual(withdrawn.issues, [{ column: "Risk number", code: "RISK_NOT_ACTIVE", message: "RSK-2026-000003 isn’t an active risk in RA-2026-000001." }]);
  assert.equal(row(preview.rows, 7).riskId, "risk-2");
  assert.deepEqual(row(preview.rows, 7).changes, []);
});

test("an update lists each field change from old to new, the derived rating with it, converted before the preview shows it", async () => {
  const update = row((await readRisks()).rows, 3);
  assert.equal(update.riskNumber, "RSK-2026-000001");
  assert.equal(update.riskId, "risk-1");
  assert.equal(update.riskUpdatedAt, "2026-11-20T01:00:00.000Z");
  assert.deepEqual(update.issues, []);
  assert.deepEqual(update.changes, [
    { field: "riskStatement", label: "Risk statement", old: "Payroll data exposed", new: "Payroll data exposed to contractors" },
    { field: "residualLikelihood", label: "Residual likelihood", old: "Possible", new: "Likely" },
    { field: "highestResidualConsequence", label: "Highest residual consequence", old: "Moderate", new: "Major" },
    { field: "residualRating", label: "Residual rating", old: "Moderate", new: "High" },
  ]);
  const create = row((await readRisks()).rows, 4);
  assert.equal(create.riskNumber, null);
  assert.equal(create.riskId, null);
  assert.deepEqual(create.changes.map((change) => [change.field, change.old, change.new]), [
    ["riskStatement", null, "Supplier portal unpatched"],
    ["residualLikelihood", null, "Possible"],
    ["highestResidualConsequence", null, "Minor"],
    ["targetDate", null, "2026-11-30"],
    ["treatmentOwner", null, "user-jane"],
    ["residualRating", null, "Moderate"],
  ]);
});

/*
 * The Phase 18 code review amendment R3 (BI-02; record 3, "names beside ids in the import preview"): a relation or date
 * field's change carries `oldText` and `newText` beside `old` and `new`, for the person reviewing: a person's display
 * name, a record's name, a date as dd/mm/yyyy, null for an empty side. `old` and `new` stay what the commit writes, any
 * other field carries neither, and the preview record keeps neither.
 */
test("18-REVIEW BI-02 (R3): a relation or date change names its people, records and dates beside the ids, and the preview record keeps the ids alone", async () => {
  const base = assessment();
  const named: RiskImportAssessment = {
    ...base,
    risks: base.risks.map((risk) => (risk.documentId === "risk-1"
      ? { ...risk, values: { ...risk.values, treatmentOwner: { documentId: "user-sam", displayName: "Sam Lee" } } }
      : risk)),
  };
  const bytes = buildCsvBytes([
    "Risk number,Risk statement,Target date,Treatment owner,Risk type",
    "RSK-2026-000001,Payroll data exposed,15/01/2027,Jane Citizen,Fraud",
    ",Supplier portal unpatched,30/11/2026,Jane Citizen,",
  ]);
  const preview = await readRiskImportFile({ table: "risks", bytes, fileName: "risks.csv", mimeType: "text/csv", assessment: named, lookups: LOOKUPS });
  const [update, create] = preview.rows;
  assert.equal(update.state, "update");
  assert.deepEqual(update.changes, [
    { field: "targetDate", label: "Target date", old: "2026-12-31", new: "2027-01-15", oldText: "31/12/2026", newText: "15/01/2027" },
    { field: "treatmentOwner", label: "Treatment owner", old: "user-sam", new: "user-jane", oldText: "Sam Lee", newText: "Jane Citizen" },
    { field: "riskType", label: "Risk type", old: null, new: "type-fraud", oldText: null, newText: "Fraud" },
  ], "UPDATE_TEXTS");
  assert.equal(create.state, "create");
  assert.deepEqual(create.changes.find((change) => change.field === "treatmentOwner"), { field: "treatmentOwner", label: "Treatment owner", old: null, new: "user-jane", oldText: null, newText: "Jane Citizen" }, "CREATE_OWNER_TEXT");
  assert.deepEqual(create.changes.find((change) => change.field === "targetDate"), { field: "targetDate", label: "Target date", old: null, new: "2026-11-30", oldText: null, newText: "30/11/2026" }, "CREATE_DATE_TEXT");
  assert.deepEqual(create.changes.find((change) => change.field === "riskStatement"), { field: "riskStatement", label: "Risk statement", old: null, new: "Supplier portal unpatched" }, "TEXT_FIELD_HAS_NO_TEXTS");

  const token = issueRiskImportPreview({ actorDocumentId: ANALYST, assessmentDocumentId: ASSESSMENT, table: "risks", fileDigest: preview.fileDigest, format: preview.format, rows: preview.rows }, T0);
  const record = riskImportPreviewForCommit(token, ANALYST, ASSESSMENT, "risks", preview.fileDigest, T0 + 1);
  assert.deepEqual(record.rows[0].changes.map((change) => Object.keys(change)), [["field", "label", "old", "new"], ["field", "label", "old", "new"], ["field", "label", "old", "new"]], "THE_RECORD_KEPT_A_TEXT");
});

test("a residual rating that departs from the derived one without a reason rejects its row with RATING_OVERRIDE_REASON_REQUIRED", async () => {
  const bytes = buildCsvBytes(["Risk number,Residual likelihood,Residual consequence,Residual rating", "RSK-2026-000001,Likely,Major,Critical"]);
  const rejected = (await readRisks(bytes)).rows[0];
  assert.equal(rejected.state, "rejected");
  assert.deepEqual(rejected.issues, [{ column: "Residual rating", code: "RATING_OVERRIDE_REASON_REQUIRED", message: "Give a reason for overriding the derived rating (High)." }]);
  const reasoned = buildCsvBytes([
    "Risk number,Residual likelihood,Residual consequence,Residual rating,Reason for overriding the residual rating",
    "RSK-2026-000001,Likely,Major,Critical,Regulator scrutiny",
  ]);
  const accepted = (await readRisks(reasoned)).rows[0];
  assert.equal(accepted.state, "update");
  assert.deepEqual(accepted.changes.filter((change) => change.field.startsWith("residualRating")).map((change) => [change.field, change.new]), [
    ["residualRating", "Critical"], ["residualRatingOverrideReason", "Regulator scrutiny"],
  ]);
});

test("cells convert through 18-02's converters: an off-scale level, a bad date, an unknown person and a create without its statement", async () => {
  const bytes = buildCsvBytes([
    "Risk number,Risk statement,Residual likelihood,Target date,Treatment owner,Risk type",
    "RSK-2026-000001,,Sometimes,31/02/2026,Alex Nobody,Unknown type",
    ",,Likely,,,Fraud",
  ]);
  const [first, second] = (await readRisks(bytes)).rows;
  assert.equal(first.state, "rejected");
  assert.deepEqual(first.issues.map((issue) => [issue.column, issue.code, issue.message]), [
    ["Residual likelihood", "SCALE_VALUE_INVALID", "Choose a level from the scale."],
    ["Target date", "DATE_INVALID", "Enter a date as dd/mm/yyyy, for example 30/11/2026."],
    ["Treatment owner", "PERSON_NOT_FOUND", "No one eligible is called “Alex Nobody”."],
    ["Risk type", "RECORD_NOT_FOUND", "No risk type is called “Unknown type”."],
  ]);
  assert.equal(second.state, "rejected");
  assert.deepEqual(second.issues, [{ column: "Risk statement", code: "VALUE_REQUIRED", message: "Enter the risk statement." }]);
});

test("#CLEAR empties an optional field on an update, and a blank keeps it", async () => {
  const bytes = buildCsvBytes(["Risk number,Target date,Treatment owner", "RSK-2026-000001,#clear,"]);
  const update = (await readRisks(bytes)).rows[0];
  assert.equal(update.state, "update");
  assert.deepEqual(update.changes, [{ field: "targetDate", label: "Target date", old: "2026-12-31", new: null, oldText: "31/12/2026", newText: null }]);
});

test("18-REVIEW BI-04: an unchanged legacy off-scale value is not sent, so the row's real edit applies; a changed off-scale value is still refused", async () => {
  const base = assessment();
  const legacy: RiskImportAssessment = {
    ...base,
    risks: base.risks.map((risk) => (risk.documentId === "risk-1"
      ? { ...risk, values: { ...risk.values, residualLikelihood: "Med", residualRating: "Moderate" } }
      : risk)),
  };
  const read = (bytes: Buffer) => readRiskImportFile({ table: "risks", bytes, fileName: "risks.csv", mimeType: "text/csv", assessment: legacy, lookups: LOOKUPS });
  const unchanged = (await read(buildCsvBytes(["Risk number,Residual likelihood,Risk statement", "RSK-2026-000001,Med,New statement"]))).rows[0];
  assert.deepEqual(unchanged.issues, [], "THE_UNCHANGED_LEGACY_VALUE_WAS_RE-CHECKED");
  assert.equal(unchanged.state, "update");
  assert.deepEqual(unchanged.changes.map((change) => change.field), ["riskStatement"], "UNCHANGED_ROW_CHANGES");
  const padded = (await read(buildCsvBytes(["Risk number,Residual likelihood,Risk statement", "RSK-2026-000001, Med ,New statement"]))).rows[0];
  assert.equal(padded.state, "update", "A_PADDED_UNCHANGED_LEGACY_VALUE_WAS_RE-CHECKED");
  const changed = (await read(buildCsvBytes(["Risk number,Residual likelihood,Risk statement", "RSK-2026-000001,Medium,New statement"]))).rows[0];
  assert.equal(changed.state, "rejected");
  assert.deepEqual(changed.issues.map((issue) => issue.code), ["SCALE_VALUE_INVALID"], "A_CHANGED_OFF_SCALE_VALUE_WAS_ACCEPTED");
});

test("18-REVIEW BI-04: an unchanged legacy off-scale value that the export marked as text is not sent; the mark is not a change", async () => {
  // A stored legacy value starting with a formula trigger leaves the export with the neutraliser's mark ('-), and a
  // re-import of that cell, kept as it was, is the stored value: it is not re-checked, and the row's real edit applies.
  const base = assessment();
  const legacy: RiskImportAssessment = {
    ...base,
    risks: base.risks.map((risk) => (risk.documentId === "risk-1"
      ? { ...risk, values: { ...risk.values, residualLikelihood: "-", residualRating: "Moderate" } }
      : risk)),
  };
  const read = (bytes: Buffer) => readRiskImportFile({ table: "risks", bytes, fileName: "risks.csv", mimeType: "text/csv", assessment: legacy, lookups: LOOKUPS });
  const marked = (await read(buildCsvBytes(["Risk number,Residual likelihood,Risk statement", "RSK-2026-000001,'-,New statement"]))).rows[0];
  assert.deepEqual(marked.issues, [], "THE_MARKED_UNCHANGED_LEGACY_VALUE_WAS_RE-CHECKED");
  assert.equal(marked.state, "update");
  assert.deepEqual(marked.changes.map((change) => change.field), ["riskStatement"], "MARKED_UNCHANGED_ROW_CHANGES");
  const changed = (await read(buildCsvBytes(["Risk number,Residual likelihood,Risk statement", "RSK-2026-000001,'--,New statement"]))).rows[0];
  assert.equal(changed.state, "rejected");
  assert.deepEqual(changed.issues.map((issue) => issue.code), ["SCALE_VALUE_INVALID"], "A_CHANGED_MARKED_OFF_SCALE_VALUE_WAS_ACCEPTED");
});

test("18-REVIEW BI-03: #CLEAR in Risk statement is rejected at Review as CLEAR_REQUIRED, since the save never empties a statement; a blank keeps it", async () => {
  const bytes = buildCsvBytes(["Risk number,Risk statement,Comments", "RSK-2026-000001,#CLEAR,Statement cleared"]);
  const cleared = (await readRisks(bytes)).rows[0];
  assert.equal(cleared.state, "rejected", "A_CLEARED_STATEMENT_PREVIEWED_AS_VALID");
  assert.deepEqual(cleared.issues, [{ column: "Risk statement", code: "CLEAR_REQUIRED", message: "Risk statement is required, so #CLEAR can’t empty it." }]);
  const blank = (await readRisks(buildCsvBytes(["Risk number,Risk statement,Comments", "RSK-2026-000001,,Statement kept"]))).rows[0];
  assert.equal(blank.state, "update");
  assert.deepEqual(blank.changes.map((change) => change.field), ["comments"], "A_BLANK_STATEMENT_DID_NOT_KEEP_THE_VALUE");
  const created = (await readRisks(buildCsvBytes(["Risk number,Risk statement", ",#CLEAR"]))).rows[0];
  assert.equal(created.state, "rejected");
  assert.deepEqual(created.issues.map((issue) => issue.code), ["CLEAR_REQUIRED"], "A_CREATE_WITH_A_CLEARED_STATEMENT_HAS_ONE_ISSUE");
});

test("a risk number twice in one file rejects both rows; a duplicate is never guessed", async () => {
  const bytes = buildCsvBytes(["Risk number,Risk statement", "RSK-2026-000001,One", "rsk-2026-000001 ,Two"]);
  const rows = (await readRisks(bytes)).rows;
  assert.deepEqual(rows.map((entry) => entry.state), ["rejected", "rejected"]);
  assert.deepEqual(rows[1].issues, [{ column: "Risk number", code: "DUPLICATE_CSV_KEY", message: "This risk number appears more than once in the file." }]);
});

test("creates beyond 1,000 less the assessment's risks refuse the whole preview with 409 ASSESSMENT_RISK_LIMIT", () => {
  const headerMatch = matchRiskImportHeaders("risks", ["Risk number", "Risk statement"]);
  const rows = [2, 3].map((rowNumber) => ({ rowNumber, cells: ["", `New ${rowNumber}`], byteLength: 10 }));
  const full = { ...assessment(), riskCount: 999 };
  assert.throws(
    () => classifyRiskImport({ table: "risks", rows, headerMatch, assessment: full, lookups: LOOKUPS }),
    (error: unknown) => error instanceof RiskImportError && error.status === 409 && error.reason === "ASSESSMENT_RISK_LIMIT",
  );
  assert.equal(classifyRiskImport({ table: "risks", rows: rows.slice(0, 1), headerMatch, assessment: full, lookups: LOOKUPS }).counts.create, 1);
});

test("unknown headers are warnings; the error report's Issues column and the export's read-only columns are notes", async () => {
  const bytes = buildCsvBytes(["Risk number,Colour,Issues,Decision,Risk statement", "RSK-2026-000001,Blue,Row 2: old,Decided,Payroll data exposed"]);
  const preview = await readRisks(bytes);
  assert.deepEqual(preview.warnings, ["Colour"]);
  assert.deepEqual(preview.notes, ["issues-column", "read-only-columns"]);
  assert.equal(preview.rows[0].state, "unchanged");
});

test("an XLSX file is read from its Risks sheet, else its first sheet", async () => {
  const bytes = await writeWorkbook([
    { name: "About", header: ["Item"], widths: [10], rows: [[{ kind: "text", value: "Not risks" }]] },
    {
      name: "Risks",
      header: ["Risk number", "Target date"],
      widths: [20, 14],
      rows: [[{ kind: "text", value: "RSK-2026-000001" }, { kind: "date", value: new Date(Date.UTC(2027, 0, 15)) }]],
    },
  ]);
  const preview = await readRisks(bytes, "risks.xlsx", XLSX_TYPE);
  assert.deepEqual(preview.rows.map((entry) => [entry.state, entry.changes]), [["update", [{ field: "targetDate", label: "Target date", old: "2026-12-31", new: "2027-01-15", oldText: "31/12/2026", newText: "15/01/2027" }]]]);
});

test("riskImportChanges turns the valid rows into one bulk body: each update with its preview old values as bases, each create keyed row-{n}", async () => {
  const preview = await readRisks();
  const changes = riskImportChanges({ table: "risks", rows: preview.rows });
  assert.deepEqual(changes.updates, [{
    riskId: "risk-1",
    fields: { riskStatement: "Payroll data exposed to contractors", residualLikelihood: "Likely", highestResidualConsequence: "Major", residualRating: "High" },
    bases: { riskStatement: "Payroll data exposed", residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRating: "Moderate" },
  }]);
  assert.deepEqual(changes.creates, [{
    key: "row-4",
    fields: { riskStatement: "Supplier portal unpatched", residualLikelihood: "Possible", highestResidualConsequence: "Minor", targetDate: "2026-11-30", treatmentOwner: "user-jane", residualRating: "Moderate" },
  }]);
  assert.deepEqual(changes.controls, []);
  // The wire form parses closed through 18-07's own body parser into exactly these changes.
  const body = riskImportChangesBody({ table: "risks", rows: preview.rows });
  assert.deepEqual(parseRiskChangesBody(body, { writableFields: RISK_WRITABLE_FIELDS, controlFields: RISK_CHANGES_CONTROL_FIELDS }), changes);
});

test("Phase 19's administration import is untouched: its four kinds read through importColumns with its three column kinds", () => {
  for (const kind of ["risk-types", "controls", "information-systems", "information-assets"]) {
    for (const column of importColumns(kind).columns) assert.ok(["text", "boolean", "enum"].includes(column.kind), `${kind}.${column.field}`);
  }
});

test("the import module names Phase 19's reader and header matching, 18-02's converters and 18-06's rule, and nothing of Strapi's", () => {
  const source = readFileSync(path.resolve(__dirname, "..", "..", "..", "src", "csrm", "risk-table", "risk-import.ts"), "utf8");
  for (const name of ["readImportFile", "matchHeaders", "convertCell", "resolveRatingWrite"]) assert.ok(source.includes(name), name);
  assert.doesNotMatch(source, /from\s+["']@strapi/);
});

// Task 2 (D-23): the mitigation-controls table, the preview and result records, drift, templates and error reports.

const ANALYST = "analyst-1";
const ASSESSMENT = "assessment-1";
const T0 = Date.UTC(2026, 10, 21, 1, 0, 0);

function controlsCsv(): Buffer {
  return buildCsvBytes([
    "Risk number,Control number,Control status,Implementation due date",
    `${RISK_IMPORT_EXAMPLE_KEY},Example control number,Planned,30/11/2026`,
    "RSK-2026-000001,CTL-02,Implemented,",
    "RSK-2026-000001,CTL-03,Planned,15/01/2027",
    "RSK-2026-000001,CTL-99,Planned,",
    "RSK-2026-000003,CTL-02,,",
    "RSK-2026-000002,CTL-02,,",
    ",CTL-02,,",
  ]);
}

async function readControls(bytes = controlsCsv()) {
  return readRiskImportFile({ table: "mitigation-controls", bytes, fileName: "controls.csv", mimeType: "text/csv", assessment: assessment(), lookups: LOOKUPS });
}

function expired(run: () => unknown, reason = "IMPORT_REVIEW_EXPIRED"): void {
  assert.throws(run, (error: unknown) => error instanceof RiskImportError && error.status === 409 && error.reason === reason, reason);
}

test("mitigation-control rows: an existing implementation updates, a control not on the risk is created, an unknown control is rejected", async () => {
  const preview = await readControls();
  assert.equal(preview.table, "mitigation-controls");
  assert.deepEqual(preview.notes, ["example-row"]);
  assert.deepEqual(preview.rows.map((entry) => [entry.rowNumber, entry.state, entry.riskNumber, entry.controlNumber]), [
    [3, "update", "RSK-2026-000001", "CTL-02"],
    [4, "create", "RSK-2026-000001", "CTL-03"],
    [5, "rejected", "RSK-2026-000001", "CTL-99"],
    [6, "rejected", "RSK-2026-000003", "CTL-02"],
    [7, "create", "RSK-2026-000002", "CTL-02"],
    [8, "rejected", null, "CTL-02"],
  ]);
  assert.deepEqual(preview.counts, { create: 2, update: 1, unchanged: 0, rejected: 3 });
  const update = row(preview.rows, 3);
  assert.deepEqual([update.riskId, update.controlId, update.implementationId, update.implementationUpdatedAt], ["risk-1", "control-2", "impl-2", "2026-11-20T01:30:00.000Z"]);
  assert.deepEqual(update.changes, [{ field: "controlStatus", label: "Control status", old: "Planned", new: "Implemented" }]);
  assert.deepEqual(row(preview.rows, 4).changes.map((change) => [change.field, change.old, change.new]), [["controlStatus", null, "Planned"], ["implementationDueDate", null, "2027-01-15"]]);
  assert.deepEqual(row(preview.rows, 5).issues, [{ column: "Control number", code: "CONTROL_NOT_FOUND", message: "CTL-99 isn’t a control in the library." }]);
  assert.deepEqual(row(preview.rows, 6).issues, [{ column: "Risk number", code: "RISK_NOT_ACTIVE", message: "RSK-2026-000003 isn’t an active risk in RA-2026-000001." }]);
  assert.deepEqual(row(preview.rows, 8).issues, [{ column: "Risk number", code: "VALUE_REQUIRED", message: "Enter a value for Risk number." }]);
});

test("the controls table's bulk body adds and updates controls and never removes one", async () => {
  const preview = await readControls();
  const changes = riskImportChanges({ table: "mitigation-controls", rows: preview.rows });
  assert.deepEqual(changes.updates, []);
  assert.deepEqual(changes.creates, []);
  assert.deepEqual(changes.controls, [
    { target: { kind: "risk", riskId: "risk-1" }, controlId: "control-2", fields: { controlStatus: "Implemented" }, bases: { controlStatus: "Planned" } },
    { target: { kind: "risk", riskId: "risk-1" }, controlId: "control-3", fields: { controlStatus: "Planned", implementationDueDate: "2027-01-15" }, bases: {} },
    { target: { kind: "risk", riskId: "risk-2" }, controlId: "control-2", fields: {}, bases: {} },
  ]);
  const body = riskImportChangesBody({ table: "mitigation-controls", rows: preview.rows });
  assert.deepEqual(parseRiskChangesBody(body, { writableFields: RISK_WRITABLE_FIELDS, controlFields: RISK_CHANGES_CONTROL_FIELDS }), changes);
  // #CLEAR empties a control's field; no cell, and no absent row, ever removes the implementation itself.
  const cleared = await readControls(buildCsvBytes(["Risk number,Control number,Implementation due date", "RSK-2026-000001,CTL-02,#CLEAR"]));
  assert.deepEqual(cleared.rows[0].changes, [{ field: "implementationDueDate", label: "Implementation due date", old: "2026-12-01", new: null, oldText: "01/12/2026", newText: null }]);
  const unchanged = await readControls(buildCsvBytes(["Risk number,Control number,Control status", "RSK-2026-000001,CTL-02,planned"]));
  assert.equal(unchanged.rows[0].state, "unchanged");
});

test("a preview record is bound to the actor, the assessment and the table, lives five minutes and is used once", async () => {
  const preview = await readRisks();
  const issue = () => issueRiskImportPreview({ actorDocumentId: ANALYST, assessmentDocumentId: ASSESSMENT, table: "risks", fileDigest: preview.fileDigest, format: preview.format, rows: preview.rows }, T0);
  const token = issue();
  assert.match(token, /^sha256:[a-f0-9]{64}$/);
  expired(() => riskImportPreviewForCommit(token, "analyst-2", ASSESSMENT, "risks", preview.fileDigest, T0 + 1));
  expired(() => riskImportPreviewForCommit(token, ANALYST, "assessment-2", "risks", preview.fileDigest, T0 + 1));
  expired(() => riskImportPreviewForCommit(token, ANALYST, ASSESSMENT, "mitigation-controls", preview.fileDigest, T0 + 1));
  expired(() => riskImportPreviewForCommit("sha256:" + "0".repeat(64), ANALYST, ASSESSMENT, "risks", preview.fileDigest, T0 + 1));
  expired(() => riskImportPreviewForCommit("not-a-token", ANALYST, ASSESSMENT, "risks", preview.fileDigest, T0 + 1));
  // A different file is IMPORT_PREVIEW_CHANGED, with Phase 19's 409 (the pilot's G-6 decision 3), and uses nothing up.
  expired(() => riskImportPreviewForCommit(token, ANALYST, ASSESSMENT, "risks", "f".repeat(64), T0 + 1), "IMPORT_PREVIEW_CHANGED");
  assert.ok(riskImportPreviewForReport(token, ANALYST, ASSESSMENT, "risks", T0 + 2));
  // Code review TS-11 (T-18-28): the error report's read of the record is bound as the commit's is.
  assert.equal(riskImportPreviewForReport(token, "analyst-2", ASSESSMENT, "risks", T0 + 2), null, "TS11_REPORT_READ_ANOTHER_ACTORS_PREVIEW");
  assert.equal(riskImportPreviewForReport(token, ANALYST, "assessment-2", "risks", T0 + 2), null, "TS11_REPORT_READ_ANOTHER_ASSESSMENTS_PREVIEW");
  assert.equal(riskImportPreviewForReport(token, ANALYST, ASSESSMENT, "mitigation-controls", T0 + 2), null, "TS11_REPORT_READ_ANOTHER_TABLES_PREVIEW");
  const record = riskImportPreviewForCommit(token, ANALYST, ASSESSMENT, "risks", preview.fileDigest, T0 + 299_999);
  assert.deepEqual(record.rows.map((entry) => [entry.rowNumber, entry.state, entry.riskId, entry.riskUpdatedAt]), [
    [3, "update", "risk-1", "2026-11-20T01:00:00.000Z"], [4, "create", null, null], [5, "rejected", null, null], [6, "rejected", null, null], [7, "unchanged", "risk-2", "2026-11-20T02:00:00.000Z"],
  ]);
  assert.deepEqual(riskImportChanges(record), riskImportChanges({ table: "risks", rows: preview.rows }));
  expired(() => riskImportPreviewForCommit(token, ANALYST, ASSESSMENT, "risks", preview.fileDigest, T0 + 299_999));
  const late = issue();
  expired(() => riskImportPreviewForCommit(late, ANALYST, ASSESSMENT, "risks", preview.fileDigest, T0 + 300_000));
  assert.equal(riskImportPreviewForReport(late, ANALYST, ASSESSMENT, "risks", T0 + 300_000), null);
});

test("a 17th preview for the same actor, assessment and table evicts the oldest; another scope keeps its own", async () => {
  const preview = await readRisks();
  const issueFor = (actorDocumentId: string, table: "risks" | "mitigation-controls") =>
    issueRiskImportPreview({ actorDocumentId, assessmentDocumentId: ASSESSMENT, table, fileDigest: preview.fileDigest, format: preview.format, rows: preview.rows }, T0);
  const other = issueFor("analyst-eviction", "mitigation-controls");
  const tokens = Array.from({ length: 17 }, () => issueFor("analyst-eviction", "risks"));
  assert.equal(riskImportPreviewForReport(tokens[0], "analyst-eviction", ASSESSMENT, "risks", T0 + 1), null);
  for (const token of tokens.slice(1)) assert.ok(riskImportPreviewForReport(token, "analyst-eviction", ASSESSMENT, "risks", T0 + 1));
  assert.ok(riskImportPreviewForReport(other, "analyst-eviction", ASSESSMENT, "mitigation-controls", T0 + 1));
});

test("drift: a target risk saved or withdrawn since the preview refuses the commit with 409 RISK_IMPORT_DRIFTED and its number", async () => {
  const preview = await readRisks();
  const record = { table: "risks" as const, rows: preview.rows };
  assert.doesNotThrow(() => assertNoRiskImportDrift(record, assessment()));
  const saved = assessment();
  const risks = saved.risks.map((risk) => (risk.documentId === "risk-1" ? { ...risk, updatedAt: "2026-11-21T00:59:00.000Z" } : risk));
  const drift = (current: RiskImportAssessment, numbers: string[], checked: Parameters<typeof assertNoRiskImportDrift>[0] = record) => assert.throws(() => assertNoRiskImportDrift(checked, current), (error: unknown) =>
    error instanceof RiskImportError && error.status === 409 && error.reason === "RISK_IMPORT_DRIFTED"
    && JSON.stringify(error.details?.driftedRiskNumbers) === JSON.stringify(numbers));
  drift({ ...saved, risks }, ["RSK-2026-000001"]);
  drift({ ...saved, risks: saved.risks.map((risk) => (risk.documentId === "risk-1" ? { ...risk, withdrawn: true } : risk)) }, ["RSK-2026-000001"]);
  drift({ ...saved, risks: saved.risks.filter((risk) => risk.documentId !== "risk-1") }, ["RSK-2026-000001"]);
  // An unchanged row is never applied, so its risk's later save is no drift; a changed implementation is.
  assert.doesNotThrow(() => assertNoRiskImportDrift(record, { ...saved, risks: saved.risks.map((risk) => (risk.documentId === "risk-2" ? { ...risk, updatedAt: "2026-11-21T00:00:00.000Z" } : risk)) }));
  const controls = { table: "mitigation-controls" as const, rows: (await readControls()).rows };
  assert.doesNotThrow(() => assertNoRiskImportDrift(controls, assessment()));
  const moved = assessment();
  drift({ ...moved, risks: moved.risks.map((risk) => (risk.documentId === "risk-1" ? { ...risk, controls: risk.controls.map((control) => ({ ...control, updatedAt: "2026-11-21T00:00:00.000Z" })) } : risk)) }, ["RSK-2026-000001"], controls);
  // The risks table checks no implementation: a control's later save is no drift for a risk row.
  assert.doesNotThrow(() => assertNoRiskImportDrift(record, { ...moved, risks: moved.risks.map((risk) => (risk.documentId === "risk-1" ? { ...risk, controls: [] } : risk)) }));
  // A control created on the risk since the preview (by another analyst) is drift for the row that would create it.
  drift({ ...moved, risks: moved.risks.map((risk) => (risk.documentId === "risk-2" ? { ...risk, controls: [{ controlId: "control-2", implementationId: "impl-9", updatedAt: null, values: {} }] } : risk)) }, ["RSK-2026-000002"], controls);
});

function sheetText(rows: readonly (readonly unknown[])[]): string[][] {
  return rows.map((cells) => cells.map((cell) => (cell === null || cell === undefined ? "" : String(cell))));
}

/** The style indexes whose number format is text (`@`), and the style of every cell of a sheet's row. */
function textStyledRow(bytes: Uint8Array, sheetPart: string, rowNumber: number): boolean {
  const styles = readSheetXml(bytes, "xl/styles.xml");
  const textFormats = new Set([...styles.matchAll(/<numFmt numFmtId="(\d+)" formatCode="@"\/>/g)].map((match) => match[1]));
  const xfs = styles.slice(styles.indexOf("<cellXfs")).split("<xf").slice(1).map((xf) => /numFmtId="(\d+)"/.exec(xf)?.[1] ?? "");
  const sheet = readSheetXml(bytes, sheetPart);
  const cells = [...sheet.matchAll(new RegExp(`<c r="[A-Z]+${rowNumber}"[^>]*?s="(\\d+)"`, "g"))].map((match) => Number(match[1]));
  return cells.length > 0 && cells.every((style) => textFormats.has(xfs[style]));
}

test("the risks XLSX template: Risks then Notes, the import labels, an example row CSRM skips, text cells, and the scale in Notes", async () => {
  const template = await buildRiskImportTemplate("risks", "xlsx");
  assert.equal(template.fileName, "risks-import-template.xlsx");
  assert.equal(template.format, "xlsx");
  const sheets = await readExportWorkbook(template.bytes);
  assert.deepEqual(sheets.map((sheet) => sheet.name), ["Risks", "Notes"]);
  const spec = riskImportColumns("assessment-risks");
  const [header, example, ...rest] = sheetText(sheets[0].rows);
  assert.deepEqual(header, spec.columns.map((column) => column.label));
  assert.equal(rest.length, 0);
  assert.equal(example[0], RISK_IMPORT_EXAMPLE_KEY);
  assert.equal(example[header.indexOf("Residual likelihood")], "Rare");
  assert.equal(example[header.indexOf("Target date")], "30/11/2026");
  assert.ok(textStyledRow(template.bytes, "xl/worksheets/sheet1.xml", 2), "every example cell is a text cell (@)");

  const notes = sheetText(sheets[1].rows);
  assert.deepEqual(notes[0], ["Column", "Also accepted as", "Required", "Format and allowed values", "A blank cell"]);
  const columnRows = notes.slice(1, 1 + spec.columns.length);
  assert.deepEqual(columnRows.map((entry) => entry[0]), spec.columns.map((column) => column.label));
  assert.equal(columnRows.find((entry) => entry[0] === "Highest residual consequence")?.[1], "highestResidualConsequence, Residual consequence");
  assert.equal(columnRows.find((entry) => entry[0] === "Residual likelihood")?.[3], "One of: Rare, Unlikely, Possible, Likely, Almost certain");
  assert.ok(columnRows.every((entry) => entry[4].length > 0));
  // Then the scale, as publishedRiskScale() publishes it: each level with its score and description, and the bands.
  const scale = publishedRiskScale();
  const flat = notes.map((entry) => entry.join("|"));
  for (const level of scale.likelihoods) assert.ok(flat.includes(`${level.label}|${level.score}|${level.description}||`), level.label);
  for (const level of scale.consequences) {
    const description = [
      `Financial: ${level.descriptions.financial}`, `Operational: ${level.descriptions.operational}`, `Regulatory and legal: ${level.descriptions.regulatoryLegal}`,
      `Reputational: ${level.descriptions.reputational}`, `Privacy: ${level.descriptions.privacy}`, `Safety: ${level.descriptions.safety}`,
    ].join("\n");
    assert.ok(flat.includes(`${level.label}|${level.score}|${description}||`), level.label);
  }
  assert.equal(scale.bands.length, 4);
  for (const band of scale.bands) assert.ok(flat.includes(`${band.rating}|${band.minScore} to ${band.maxScore}|||`), band.rating);

  const csv = await buildRiskImportTemplate("risks", "csv");
  assert.equal(csv.fileName, "risks-import-template.csv");
  assert.deepEqual(readExportCsv(csv.bytes), [header, example]);
  const controls = await readExportWorkbook((await buildRiskImportTemplate("mitigation-controls", "xlsx")).bytes);
  assert.deepEqual(controls.map((sheet) => sheet.name), ["Mitigation controls", "Notes"]);
  assert.equal((await buildRiskImportTemplate("mitigation-controls", "csv")).fileName, "mitigation-controls-import-template.csv");
});

test("the error report holds the header as typed, every rejected row verbatim and neutralised, and an Issues column", async () => {
  const bytes = buildCsvBytes([
    "risk number,Risk statement,Residual likelihood,Issues",
    "RSK-2026-000001,Payroll data exposed,Possible,Row 2: an earlier report",
    "RSK-2026-000099,=HYPERLINK(1),Sometimes,",
    ",,Likely,",
  ]);
  const preview = await readRisks(bytes);
  const token = issueRiskImportPreview({ actorDocumentId: "analyst-report", assessmentDocumentId: ASSESSMENT, table: "risks", fileDigest: preview.fileDigest, format: preview.format, rows: preview.rows });
  const upload = { bytes, fileName: "risks.csv", mimeType: "text/csv" };
  const base = { table: "risks" as const, actorDocumentId: "analyst-report", assessmentDocumentId: ASSESSMENT, assessmentNumber: "RA-2026-000001", upload };
  const report = await buildRiskImportErrorReport({ ...base, previewDigest: token, timeZone: "Australia/Sydney", now: new Date(Date.UTC(2026, 10, 20, 14, 0)) });
  assert.equal(report.fileName, "ra-2026-000001-risks-import-issues-2026-11-21.csv");
  assert.equal(report.rowCount, 2);
  assert.deepEqual(readExportCsv(report.bytes), [
    ["risk number", "Risk statement", "Residual likelihood", "Issues"],
    ["RSK-2026-000099", "'=HYPERLINK(1)", "Sometimes", "Row 3: RSK-2026-000099 isn’t an active risk in RA-2026-000001."],
    ["", "", "Likely", "Row 4: Enter the risk statement."],
  ]);
  // The record is Strapi's own: a different file, both or neither token, a bad token or zone, and an expired record refuse.
  const refused = (input: Parameters<typeof buildRiskImportErrorReport>[0], status: number, reason: string) =>
    assert.rejects(buildRiskImportErrorReport(input), (error: unknown) => error instanceof RiskImportError && error.status === status && error.reason === reason, reason);
  await refused({ ...base, upload: { ...upload, bytes: buildCsvBytes(["Risk number", "RSK-2026-000001"]) }, previewDigest: token }, 400, "INVALID_IMPORT_FILE");
  await refused({ ...base }, 400, "INVALID_IMPORT_ERROR_REPORT");
  await refused({ ...base, previewDigest: token, resultToken: token }, 400, "INVALID_IMPORT_ERROR_REPORT");
  await refused({ ...base, previewDigest: "token" }, 400, "INVALID_IMPORT_ERROR_REPORT");
  await refused({ ...base, previewDigest: token, timeZone: "Mars/Olympus" }, 400, "INVALID_IMPORT_ERROR_REPORT");
  await refused({ ...base, actorDocumentId: "analyst-2", previewDigest: token }, 409, "IMPORT_REVIEW_EXPIRED");

  // At Results the report holds the rows the commit did not apply, from the result record.
  const result = issueRiskImportResult({
    actorDocumentId: "analyst-report", assessmentDocumentId: ASSESSMENT, table: "risks", fileDigest: preview.fileDigest, fileName: "risks.csv", format: "csv",
    rows: preview.rows.map((entry) => ({ rowNumber: entry.rowNumber, outcome: entry.state === "rejected" ? "rejected" as const : "unchanged" as const, issues: entry.issues })),
  });
  assert.ok(riskImportResultFor(result, "analyst-report", ASSESSMENT, "risks"));
  assert.equal(riskImportResultFor(result, "analyst-report", ASSESSMENT, "mitigation-controls"), null);
  // Code review TS-11 (T-18-28): the result record is bound to its actor and assessment too, and the report at Results
  // refuses another analyst's or another assessment's use of it as expired, reading nothing.
  assert.equal(riskImportResultFor(result, "analyst-2", ASSESSMENT, "risks"), null, "TS11_RESULT_READ_BY_ANOTHER_ACTOR");
  assert.equal(riskImportResultFor(result, "analyst-report", "assessment-2", "risks"), null, "TS11_RESULT_READ_FOR_ANOTHER_ASSESSMENT");
  await refused({ ...base, actorDocumentId: "analyst-2", resultToken: result }, 409, "IMPORT_REVIEW_EXPIRED");
  await refused({ ...base, assessmentDocumentId: "assessment-2", resultToken: result }, 409, "IMPORT_REVIEW_EXPIRED");
  const atResults = await buildRiskImportErrorReport({ ...base, resultToken: result });
  assert.equal(atResults.rowCount, 2);
  const workbook = await buildRiskImportErrorReport({ ...base, upload: { bytes: await writeWorkbook([{ name: "Risks", header: ["Risk number"], widths: [20], rows: [[{ kind: "text", value: "RSK-2026-000099" }]] }]), fileName: "risks.xlsx", mimeType: XLSX_TYPE }, previewDigest: token })
    .catch((error: unknown) => error);
  assert.ok(workbook instanceof RiskImportError && workbook.reason === "INVALID_IMPORT_FILE", "a workbook that is not the reviewed file is refused");
});

test("18-REVIEW BI-06: a preview record's bound counts UTF-8 bytes, and both record stores share one byte budget that evicts the oldest first", async () => {
  const preview = await readRisks();
  const withText = (text: string) => preview.rows.map((row, index) => (index === 0
    ? { ...row, changes: [{ field: "comments", label: "Comments", old: null, new: text }] }
    : row));
  // About 4.3 million UTF-16 units, but over 8 MiB as UTF-8: refused as the bound says, in bytes.
  assert.throws(
    () => issueRiskImportPreview({ actorDocumentId: ANALYST, assessmentDocumentId: "assessment-bytes", table: "risks", fileDigest: preview.fileDigest, format: preview.format, rows: withText("é".repeat(4_300_000)) }, T0),
    (error: unknown) => error instanceof ImportFileRefusal && error.reason === "IMPORT_WORKBOOK_TOO_LARGE",
    "A_RECORD_OVER_8_MIB_OF_UTF8_WAS_KEPT",
  );
  // Eleven records of about 6 MiB each, for eleven assessments: the oldest leave so the stores stay within 64 MiB.
  const big = withText("x".repeat(6 * 1_048_576));
  const tokens = Array.from({ length: 11 }, (_, index) => issueRiskImportPreview(
    { actorDocumentId: ANALYST, assessmentDocumentId: `assessment-budget-${index}`, table: "risks", fileDigest: preview.fileDigest, format: preview.format, rows: big },
    T0 + index,
  ));
  assert.equal(riskImportPreviewForReport(tokens[0], ANALYST, "assessment-budget-0", "risks", T0 + 11), null, "THE_OLDEST_RECORD_OUTLIVED_THE_BYTE_BUDGET");
  assert.notEqual(riskImportPreviewForReport(tokens[10], ANALYST, "assessment-budget-10", "risks", T0 + 11), null, "THE_NEWEST_RECORD_WAS_EVICTED");
});
