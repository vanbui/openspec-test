import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { ADMINISTRATION_CSV_CONTRACTS } from "../src/api/csrm-administration/services/csv-import";
import { RISK_REGISTER_STATES } from "../src/api/csrm-risk/services/risk-register-query";
import { registeredExportViews } from "../src/csrm/exports/export-views";
import { AGEING_BANDS } from "../src/csrm/insights/insight-constants";
import { REQUEST_STAGES } from "../src/csrm/stage-history/stage-derivation";
import {
  EXPORT_VOCABULARY,
  exportLabel,
  exportTableColumns,
  exportViewColumns,
  IMPORT_COLUMN_KINDS,
  importColumns,
  parseExportVocabulary,
  RISK_IMPORT_COLUMN_KINDS,
  RISK_IMPORT_KINDS,
  riskImportColumns,
} from "../src/csrm/exports/export-vocabulary";

/*
 * The one export vocabulary (19-04; D-06, D-07, D-31, D-33). Strapi validates it at load; these tests pin its shape:
 * the 12 list views, the released assessment's tables, the four reports, the four import collections mirroring the
 * administration CSV contracts field for field, and the ten label families. The web's copy and its label parity are
 * proven in apps/csrm/src/features/exports/export-vocabulary.test.ts.
 */

// Emitted to `.tmp/tests-dist/tests`, so three parents up is the Strapi application.
const vocabularyPath = path.resolve(__dirname, "..", "..", "..", "src", "csrm", "exports", "export-vocabulary.json");
const raw = JSON.parse(readFileSync(vocabularyPath, "utf8")) as Record<string, unknown>;

const LIST_VIEWS = [
  "risk-register", "requests", "questionnaires", "alerts", "risk-assessments", "my-requests", "my-questionnaires",
  "my-risk-assessments", "risk-types", "controls", "information-systems", "information-assets",
  // 20-09 (ruling 17; 20-UI-SPEC pilot amendment 5): the owner list's nine approved headers.
  "my-risks",
  // 22-12 (D-07, D-12; decision 12): the access review exports, role holders and the change log.
  "role-holders", "change-log",
] as const;
/*
 * Phase 18 (18-08; F-W5): the risk table's one view (D-24) and the assessment's two risk import kinds (D-23) join the
 * vocabulary, each pin moved deliberately: 19 D-29 made this vocabulary the interface later phases extend.
 */
const RISK_TABLE_VIEWS = ["assessment-risks"] as const;
const RISK_IMPORTS = ["assessment-risks", "assessment-mitigation-controls"] as const;
const REFERENCE_VIEWS = { "risk-types": ["applicableControls"], controls: [], "information-systems": ["owner"], "information-assets": ["owner"] } as const;
/*
 * Phase 22 (22-08; D-21; 22-UI-SPEC §4.3): the Information Assets export names the owner directly after Name, a read-only
 * column (owners are not importable), so its import columns are the view's columns without it, in the same order.
 */
const READ_ONLY_POSITIONS: Readonly<Record<string, Readonly<Record<string, number>>>> = { "information-assets": { owner: 1 } };
const FAMILIES = [
  "requestStatus", "questionnaireStatus", "assessmentStatus", "treatmentStatus", "treatmentDueState", "riskStage", "riskState",
  "requestHolder", "alertKind", "alertUrgency", "stage",
  // Phase 17.1 (17.1-09; D-53): the review and acceptance values, labelled as the one status mapping labels them.
  "review", "peerApproval", "decisionState", "viewerDecisionState",
  // Phase 20 (20-16; pilot amendments 9 and 10): the decision review words and the part labels.
  "decisionReview", "riskPart",
  // Phase 21 (21-07; ruling 12; F-W10; 21-UI-SPEC §1 and pilot amendments 7 and 10): the queue export's Stage and Time in
  // stage chips, worded as the web's requestStageLabel and ageBandLabel.
  "requestStage", "ageBand",
  // Phase 21 (21-14; F-W10; 21-UI-SPEC §1 and pilot amendment 7): the AI run outcomes the failed-runs table writes,
  // worded as the web's aiRunOutcomeLabel.
  "aiRunOutcome",
] as const;
// Phase 21 (21-08; D-19; F-W10): the cycle-times report exports through Phase 19's report export.
// Phase 21 (21-11; D-19; F-W10): the residual-rating trend, appended after cycle-times as REPORT_KEYS is.
// Phase 21 (21-14; D-19; F-W10): the AI assistance report, appended after risk-trend as REPORT_KEYS is.
const REPORT_KEYS = ["risk-exposure", "treatment-performance", "assessment-throughput", "control-effectiveness", "cycle-times", "risk-trend", "ai-assistance"] as const;
const COLUMN_KEY = /^[a-zA-Z][a-zA-Z0-9]{0,63}$/;

test("the vocabulary file parses, and the loaded vocabulary is the file", () => {
  assert.equal(EXPORT_VOCABULARY.schemaVersion, 1);
  assert.deepEqual(parseExportVocabulary(raw), EXPORT_VOCABULARY);
});

test("a malformed vocabulary is refused at load", () => {
  const copy = () => JSON.parse(JSON.stringify(raw)) as { views: Record<string, { columns: Array<Record<string, unknown>> }>; labels: Record<string, unknown> };
  const unknownFamily = copy();
  unknownFamily.views["risk-register"].columns[4].family = "noSuchFamily";
  assert.throws(() => parseExportVocabulary(unknownFamily), /invalid/);
  const repeated = copy();
  repeated.views["risk-register"].columns[1].key = "riskNumber";
  assert.throws(() => parseExportVocabulary(repeated), /repeats a key/);
  const noVisible = copy();
  for (const column of noVisible.views["risk-register"].columns) column.visible = false;
  assert.throws(() => parseExportVocabulary(noVisible), /no visible column/);
  assert.throws(() => parseExportVocabulary({ ...raw, schemaVersion: 2 }), /schemaVersion/);
});

test("the vocabulary defines the 12 list views, each with a visible column first and unique, well-formed keys", () => {
  // Moved by 18-08 (19 D-29; Phase 18 D-24): the 12 list views plus the risk table's current view.
  assert.deepEqual(Object.keys(EXPORT_VOCABULARY.views).sort(), [...LIST_VIEWS, ...RISK_TABLE_VIEWS].sort());
  for (const key of LIST_VIEWS) {
    const columns = exportViewColumns(key);
    assert.ok(columns.length > 0 && columns[0].visible, `${key} starts with a visible column`);
    assert.equal(new Set(columns.map((column) => column.key)).size, columns.length, `${key} keys are unique`);
    for (const column of columns) {
      assert.match(column.key, COLUMN_KEY, `${key}.${column.key}`);
      assert.ok(column.label.trim().length > 0, `${key}.${column.key} has a label`);
      if (column.type === "label") assert.ok(column.family && column.family in EXPORT_VOCABULARY.labels, `${key}.${column.key} names a family`);
    }
    assert.equal(EXPORT_VOCABULARY.views[key].slug, key, `${key}'s file slug is its key (19-UI-SPEC §3.2)`);
  }
});

test("every registered view has an extractor for each of its columns and no extractor without a column", () => {
  const registered = registeredExportViews();
  assert.ok(registered.some((view) => view.key === "risk-register"));
  for (const view of registered) {
    assert.deepEqual([...view.extractors].sort(), exportViewColumns(view.key).map((column) => column.key).sort(), view.key);
  }
});

test("the register's visible columns are its eight on-screen columns, then the export-only ones", () => {
  const columns = exportViewColumns("risk-register");
  assert.deepEqual(columns.filter((column) => column.visible).map((column) => column.label), [
    "Risk number", "Statement", "Inherent rating", "Residual rating", "Treatment status", "Treatment owner", "Target date", "Related assessment",
  ]);
  assert.deepEqual(columns.filter((column) => !column.visible).map((column) => column.key), [
    "stage", "accepted", "treatmentDueState", "requestTitle", "assessmentType", "riskOwner", "riskType", "treatmentAction", "treatmentPlan",
    "informationSystem", "informationAsset", "treatmentResolveDate", "riskState",
    // Phase 20 (20-10; F-B8; 20-UI-SPEC §6.1): appended after the last column, all hidden.
    "division", "businessUnit", "treatmentProgress", "resolveDate", "reviewBy", "closedOn", "decidedBy",
    // Phase 20 (20-16; pilot amendment 10): directly after Decided by, hidden.
    "authority", "decisionReview",
  ]);
});

test("each import collection mirrors its administration CSV contract field for field, with a label and a format", () => {
  for (const [kind, contract] of Object.entries(ADMINISTRATION_CSV_CONTRACTS)) {
    const spec = importColumns(kind);
    assert.equal(spec.naturalKey, contract.naturalKey, kind);
    assert.equal(spec.exampleKey, kind === "controls" ? "EXAMPLE" : "Example (CSRM skips this row)", kind);
    assert.deepEqual(
      spec.columns.map((column) => ({ field: column.field, required: column.required, maxLength: column.maxLength, values: column.values, boolean: column.kind === "boolean" })),
      contract.columns.map((column) => {
        const source = column as { field: string; required?: true; maxLength: number; type?: "boolean"; values?: readonly string[] };
        return { field: source.field, required: source.required === true, maxLength: source.maxLength, values: source.values, boolean: source.type === "boolean" };
      }),
      kind,
    );
    for (const column of spec.columns) {
      assert.ok(column.label.trim().length > 0 && column.format.trim().length > 0, `${kind}.${column.field}`);
      assert.equal(column.kind === "enum", column.values !== undefined, `${kind}.${column.field} is an enumeration exactly when it has values`);
    }
  }
  // Moved by 18-08 (19 D-29; Phase 18 D-23): the four administration collections plus the assessment's two risk tables.
  assert.deepEqual(Object.keys(EXPORT_VOCABULARY.imports).sort(), [...Object.keys(ADMINISTRATION_CSV_CONTRACTS), ...RISK_IMPORTS].sort());
  assert.equal(importColumns("information-systems").columns.find((column) => column.field === "internetFacing")?.format, "Yes or No");
  assert.equal(importColumns("information-systems").columns.find((column) => column.field === "environment")?.format, "One of: Production, Non-production");
  assert.equal(importColumns("risk-types").columns[0].format, "Text, up to 255 characters");
});

test("each reference view's columns are its import columns, then its read-only list columns, all visible (D-33)", () => {
  for (const [kind, readOnly] of Object.entries(REFERENCE_VIEWS)) {
    const all = exportViewColumns(kind);
    const spec = importColumns(kind);
    const positioned = READ_ONLY_POSITIONS[kind] ?? {};
    for (const [key, index] of Object.entries(positioned)) assert.equal(all[index]?.key, key, `${kind}.${key} sits at ${index}`);
    const columns = all.filter((column) => !(column.key in positioned));
    assert.deepEqual(
      columns.slice(0, spec.columns.length).map((column) => [column.key, column.label]),
      spec.columns.map((column) => [column.field, column.label]),
      kind,
    );
    const readOnlyColumns = [...all.filter((column) => column.key in positioned), ...columns.slice(spec.columns.length)];
    assert.deepEqual(readOnlyColumns.map((column) => column.key), [...readOnly], kind);
    assert.deepEqual(spec.readOnlyLabels, readOnlyColumns.map((column) => column.label), kind);
    assert.ok(columns.every((column) => column.visible), `${kind} shows every column`);
    for (const column of spec.columns) {
      const exported = columns.find((entry) => entry.key === column.field);
      assert.equal(exported?.type, column.kind === "boolean" ? "flag" : "text", `${kind}.${column.field} exports as its import reads`);
    }
  }
});

test("22-08 the Risk Types file carries the Active column as an optional flag, and the assets file names the owner but never imports it (D-18, D-21)", () => {
  assert.deepEqual(importColumns("risk-types").columns.map((column) => column.field), ["name", "description", "isActive"]);
  assert.deepEqual(importColumns("risk-types").columns.find((column) => column.field === "isActive"),
    { field: "isActive", label: "Active", kind: "boolean", required: false, maxLength: 5, format: "Yes or No" });
  assert.deepEqual(exportViewColumns("risk-types").map((column) => [column.key, column.label, column.type]),
    [["name", "Name", "text"], ["description", "Description", "text"], ["isActive", "Active", "flag"], ["applicableControls", "Applicable controls", "number"]]);
  assert.deepEqual(exportViewColumns("information-assets").slice(0, 3).map((column) => [column.key, column.label, column.type]),
    [["name", "Name", "text"], ["owner", "Owner", "person"], ["description", "Description", "text"]]);
  assert.equal(importColumns("information-assets").columns.some((column) => column.field === "owner"), false);
  assert.deepEqual(importColumns("information-assets").readOnlyLabels, ["Owner"]);
  assert.deepEqual(ADMINISTRATION_CSV_CONTRACTS["risk-types"].columns.map((column) => column.field), ["name", "description", "isActive"]);
});

test("the released assessment's three tables hold the planned columns", () => {
  assert.deepEqual(exportTableColumns("released-assessment", "summary").columns.map((column) => column.key), [
    "assessmentNumber", "requestNumber", "requestTitle", "releasedAt", "releasedBy", "overallRating", "overallControlEffectiveness", "summary",
    "overallRationale", "recommendations", "nextReviewDate",
  ]);
  // 19-10: no Risk Type column, because the released risks read does not disclose a Risk's type (D-21).
  assert.deepEqual(exportTableColumns("released-assessment", "risks").columns.map((column) => column.key), [
    // Phase 20 (ruling 11; 18-01's decision 4): each override's reason directly after its rating.
    "riskNumber", "riskStatement", "inherentRating", "inherentRatingOverrideReason", "residualRating", "residualRatingOverrideReason",
    "treatmentAction", "treatmentPlan", "riskOwner", "treatmentOwner", "targetDate", "treatmentStatus",
    // Phase 17.1 (17.1-12; D-51): each Risk's released decision, empty for a release before that flow.
    "decision", "decidedBy", "deciderPart", "decisionAuthority", "decisionApprovedBy", "decisionRationale", "decisionDate", "reviewBy",
    "timeLimitedException",
  ]);
  assert.deepEqual(exportTableColumns("released-assessment", "mitigation-controls").columns.map((column) => column.label), [
    "Risk", "Control number", "Control", "Status", "Effectiveness",
  ]);
  assert.deepEqual(
    ["summary", "risks", "mitigation-controls"].map((table) => exportTableColumns("released-assessment", table).heading),
    ["Summary", "Risks", "Mitigation controls"],
  );
});

test("each report has a slug, a heading and its tables, each with a slug", () => {
  assert.deepEqual(Object.keys(EXPORT_VOCABULARY.reports).sort(), [...REPORT_KEYS].sort());
  for (const key of REPORT_KEYS) {
    const report = EXPORT_VOCABULARY.reports[key];
    assert.equal(report.slug, `${key}-report`);
    assert.ok(report.tables.length > 0, key);
    for (const table of report.tables) assert.match(table.slug, /^[a-z0-9][a-z0-9-]*$/, `${key}.${table.key}`);
  }
});

test("the cycle-times report exports its four tables in page order, named and headed as the page names them (21-08; D-19)", () => {
  const report = EXPORT_VOCABULARY.reports["cycle-times"];
  assert.equal(report.heading, "Cycle times");
  assert.deepEqual(report.tables.map((table) => [table.key, table.heading, table.slug]), [
    ["time-in-each-stage", "Time in each stage", "time-in-each-stage"],
    ["slowest-items", "Slowest items", "slowest-items"],
    ["rounds", "Rounds", "rounds"],
    ["queue-ageing", "Queue ageing", "queue-ageing"],
  ]);
  assert.deepEqual(report.tables.map((table) => table.columns.map((column) => column.label)), [
    ["Stage", "Median (days)", "90th percentile (days)", "Episodes"],
    ["Stage", "Record", "Title", "Round", "Days", "Ended"],
    ["Measure", "Median", "90th percentile", "Sample"],
    ["Stage", "0 to 2 days", "3 to 5 days", "6 to 10 days", "Over 10 working days", "Not recorded", "Total"],
  ]);
  // The band headers are the ageBand family's words (21-07), so the table and the queue's chips read alike.
  assert.deepEqual(report.tables[3].columns.slice(1, 6).map((column) => column.label), AGEING_BANDS.map((band) => exportLabel("ageBand", band)));
});

test("the risk-trend report exports its one table, open released risks by residual rating by month (21-11; D-19)", () => {
  const report = EXPORT_VOCABULARY.reports["risk-trend"];
  assert.equal(report.slug, "risk-trend-report");
  assert.equal(report.heading, "Risk trend");
  assert.deepEqual(report.tables.map((table) => [table.key, table.heading, table.slug]), [
    ["residual-trend", "Open released risks by residual rating", "open-released-risks-by-residual-rating"],
  ]);
  assert.deepEqual(report.tables[0].columns.map((column) => [column.key, column.label, column.type]), [
    ["month", "Month", "text"],
    ["critical", "Critical", "number"],
    ["high", "High", "number"],
    ["moderate", "Moderate", "number"],
    ["low", "Low", "number"],
    ["notRated", "Not rated", "number"],
    ["total", "Total", "number"],
  ]);
});

test("the ai-assistance report exports its four tables in page order, named and headed as the page names them (21-14; D-19)", () => {
  const report = EXPORT_VOCABULARY.reports["ai-assistance"];
  assert.equal(report.slug, "ai-assistance-report");
  assert.equal(report.heading, "AI assistance");
  assert.deepEqual(report.tables.map((table) => [table.key, table.heading, table.slug]), [
    ["failed-runs", "Failed in the last 7 days", "failed-in-the-last-7-days"],
    ["runs-per-month", "Runs per month", "runs-per-month"],
    ["runs-by-operation-and-provider", "Runs by operation and provider", "runs-by-operation-and-provider"],
    ["proposal-outcomes", "Proposal outcomes", "proposal-outcomes"],
  ]);
  assert.deepEqual(report.tables.map((table) => table.columns.map((column) => [column.label, column.type])), [
    [["Started", "instant"], ["Operation", "text"], ["Record", "text"], ["Started by", "text"], ["Attempt", "number"], ["Outcome", "text"], ["Failure", "text"]],
    [["Month", "text"], ["Runs", "number"], ["Failed or interrupted", "number"], ["Failure rate", "text"]],
    [["Operation", "text"], ["Provider", "text"], ["Completed", "number"], ["Failed", "number"], ["Interrupted", "number"], ["Failure rate", "text"]],
    [["Outcome", "text"], ["Runs", "number"]],
  ]);
  // G-3 (T-21-32): no table names a column of run content.
  for (const table of report.tables) {
    for (const column of table.columns) assert.doesNotMatch(`${column.key} ${column.label}`, /instruction|context|proposal|decision/i, `${table.key}.${column.key}`);
  }
});

test("the fifteen label families map stored values to the screen's words: approved reads Released, every Risk state has its label", () => {
  assert.deepEqual(Object.keys(EXPORT_VOCABULARY.labels).sort(), [...FAMILIES].sort());
  assert.equal(exportLabel("requestStatus", "approved"), "Released");
  assert.equal(exportLabel("assessmentStatus", "approved"), "Released");
  assert.deepEqual(EXPORT_VOCABULARY.labels.riskState, { open: "Open", closed: "Closed", withdrawn: "Withdrawn" });
  assert.deepEqual(Object.keys(EXPORT_VOCABULARY.labels.riskState), [...RISK_REGISTER_STATES]);
  assert.equal(exportLabel("requestStatus", "not-a-status"), "not-a-status", "an unmapped value is written as it is");
  assert.equal(exportLabel("noSuchFamily", "approved"), "approved");
  // Phase 21 (21-07): every request stage and every ageing band, in the server's closed lists' order.
  assert.deepEqual(EXPORT_VOCABULARY.labels.requestStage, {
    intake: "Intake", questionnaire: "Questionnaire", drafting: "Drafting", response: "Response round", rework: "Rework",
    acceptance: "Acceptance round", "returned-to-draft": "Returned to draft", released: "Released",
  });
  assert.deepEqual(Object.keys(EXPORT_VOCABULARY.labels.requestStage), [...REQUEST_STAGES]);
  assert.deepEqual(EXPORT_VOCABULARY.labels.ageBand, {
    "0-2": "0 to 2 days", "3-5": "3 to 5 days", "6-10": "6 to 10 days", "over-10": "Over 10 working days", "not-recorded": "Not recorded",
  });
  assert.deepEqual(Object.keys(EXPORT_VOCABULARY.labels.ageBand), [...AGEING_BANDS]);
  // Phase 21 (21-14): the AI run outcomes, as 21-UI-SPEC §1 words them.
  assert.deepEqual(EXPORT_VOCABULARY.labels.aiRunOutcome, { failed: "Failed", interrupted: "Interrupted", "completed-on-retry": "Completed on retry" });
});

test("the four administration imports keep Phase 19's three column kinds through importColumns; the two risk imports read through riskImportColumns", () => {
  assert.deepEqual([...IMPORT_COLUMN_KINDS], ["text", "boolean", "enum"]);
  assert.deepEqual([...RISK_IMPORT_KINDS], [...RISK_IMPORTS]);
  assert.deepEqual([...RISK_IMPORT_COLUMN_KINDS], ["text", "boolean", "enum", "date", "likelihood", "consequence", "rating", "person", "record", "controls"]);
  for (const kind of Object.keys(ADMINISTRATION_CSV_CONTRACTS)) {
    for (const column of importColumns(kind).columns) assert.ok((IMPORT_COLUMN_KINDS as readonly string[]).includes(column.kind), `${kind}.${column.field}`);
    assert.throws(() => riskImportColumns(kind), /no risk import/);
  }
  for (const kind of RISK_IMPORTS) {
    assert.throws(() => importColumns(kind), /no import/);
    const spec = riskImportColumns(kind);
    assert.equal(spec.naturalKey, "riskNumber");
    assert.equal(spec.exampleKey, "Example (CSRM skips this row)");
    for (const column of spec.columns) {
      assert.ok((RISK_IMPORT_COLUMN_KINDS as readonly string[]).includes(column.kind), `${kind}.${column.field}`);
      assert.ok(column.label.trim().length > 0 && column.format.trim().length > 0, `${kind}.${column.field}`);
      assert.equal(column.kind === "enum", column.values !== undefined, `${kind}.${column.field} is an enumeration exactly when it has values`);
      assert.equal(column.kind === "record", typeof column.recordKind === "string", `${kind}.${column.field} names its record kind exactly when it links a record`);
    }
  }
  // A wide kind, an alias or a record kind outside the two risk imports is refused at load (T-18-67).
  const widened = JSON.parse(JSON.stringify(raw)) as { imports: Record<string, { columns: Array<Record<string, unknown>> }> };
  widened.imports["risk-types"].columns[0].kind = "date";
  assert.throws(() => parseExportVocabulary(widened), /invalid/);
  const aliased = JSON.parse(JSON.stringify(raw)) as { imports: Record<string, { columns: Array<Record<string, unknown>> }> };
  aliased.imports.controls.columns[0].aliases = ["Number"];
  assert.throws(() => parseExportVocabulary(aliased), /invalid/);
});

test("the risk import columns are the Risk form's writable fields after Risk number, with their labels, kinds and aliases", () => {
  const risks = riskImportColumns("assessment-risks");
  assert.deepEqual(risks.columns.map((column) => column.field), [
    "riskNumber", "issueStatement", "riskStatement", "riskCategory", "riskSubCategory", "riskCause", "potentialImpact", "riskType", "riskOwner",
    "informationSystemImpacted", "informationAssetImpacted", "dataClassification", "inherentLikelihood", "highestInherentConsequence",
    "inherentRating", "inherentRatingRationale", "inherentRatingOverrideReason", "residualLikelihood", "highestResidualConsequence", "residualRating",
    "residualRatingRationale", "residualRatingOverrideReason", "controlEffectiveness", "riskVelocity", "identifiedDate", "targetDate", "closureDate",
    "comments", "riskCommunicationDate", "treatmentAction", "treatmentPlan", "treatmentOwner", "treatmentResolveDate", "treatmentStatus",
    "executiveApprover",
  ]);
  const byField = new Map(risks.columns.map((column) => [column.field, column]));
  assert.deepEqual(["residualLikelihood", "highestResidualConsequence", "residualRating", "targetDate", "treatmentOwner", "riskType"].map((field) => [byField.get(field)?.label, byField.get(field)?.kind]), [
    ["Residual likelihood", "likelihood"], ["Highest residual consequence", "consequence"], ["Residual rating", "rating"], ["Target date", "date"],
    ["Treatment owner", "person"], ["Risk type", "record"],
  ]);
  assert.equal(byField.get("riskType")?.recordKind, "risk-type");
  assert.equal(byField.get("informationSystemImpacted")?.recordKind, "information-system");
  assert.ok(byField.get("highestResidualConsequence")?.aliases?.includes("Residual consequence"));
  assert.ok(byField.get("treatmentAction")?.aliases?.includes("Recommended treatment"));
  assert.equal(byField.get("residualRatingOverrideReason")?.maxLength, 500);
  assert.deepEqual(risks.readOnlyLabels.slice(0, 7), ["Mitigation controls", "Decision", "Contest points", "Responses awaiting a decision", "AI proposed", "Not on the scale", "Status"]);
  const controls = riskImportColumns("assessment-mitigation-controls");
  assert.deepEqual(controls.columns.map((column) => [column.field, column.label, column.kind, column.required]), [
    ["riskNumber", "Risk number", "text", true], ["controlNumber", "Control number", "text", true], ["controlOwner", "Control owner", "person", false],
    ["controlStatus", "Control status", "enum", false], ["effectivenessRating", "Effectiveness rating", "enum", false], ["evidence", "Evidence", "text", false],
    ["implementationDueDate", "Implementation due date", "date", false], ["implementedDate", "Implemented date", "date", false], ["reviewDate", "Review date", "date", false],
  ]);
});

test("the risk table's view holds its column keys: every risk detail field, then the computed columns, with labels and cell types", () => {
  const columns = exportViewColumns("assessment-risks");
  const keys = columns.map((column) => column.key);
  assert.equal(keys[0], "riskNumber");
  for (const key of [
    "issueStatement", "riskStatement", "riskCategory", "riskSubCategory", "riskCause", "potentialImpact", "riskType", "riskOwner", "informationSystemImpacted",
    "informationAssetImpacted", "dataClassification", "inherentLikelihood", "highestInherentConsequence", "inherentRating", "inherentRatingRationale",
    "residualLikelihood", "highestResidualConsequence", "residualRating", "residualRatingRationale", "controlEffectiveness", "riskVelocity", "identifiedDate",
    "targetDate", "closureDate", "isExempted", "exemptionReviewDate", "escalationDetails", "comments", "riskCommunicationDate", "treatmentAction",
    "treatmentPlan", "treatmentOwner", "treatmentResolveDate", "treatmentStatus", "inherentRatingOverrideReason", "residualRatingOverrideReason",
    "executiveApprover", "mitigationControls", "decision", "contestPoints", "responsesAwaitingDecision", "aiValuesToConfirm", "notOnScale", "status",
  ]) assert.ok(keys.includes(key), key);
  const typeOf = (key: string) => columns.find((column) => column.key === key)?.type;
  assert.deepEqual(["targetDate", "residualRating", "residualLikelihood", "decision", "status"].map(typeOf), ["date", "text", "text", "label", "label"]);
  assert.ok(columns.length <= 60);
  assert.deepEqual(exportTableColumns("assessment-risks", "mitigation-controls").columns.map((column) => column.label), [
    "Risk number", "Control number", "Control", "Control status",
  ]);
});

/*
 * 20-23, the operator's first ruling carried from 20-21 (20-UI-SPEC §6.2; UI-D12): the treatment due state without a
 * resolve date reads `No resolve date`, as the register's filter, its chip and the web's one mapping read it.
 */
test("the treatment due state without a resolve date reads No resolve date", () => {
  assert.equal(EXPORT_VOCABULARY.labels.treatmentDueState["no-target-date"], "No resolve date");
  assert.equal(exportLabel("treatmentDueState", "no-target-date"), "No resolve date");
});

/*
 * 20-23, the operator's second ruling carried from 20-21 (20-UI-SPEC §10): the analyst's Risk assessments export writes
 * the list's columns as they show, the assessment type visible and the division and business unit offered hidden.
 */
test("the Risk assessments export adds the list's assessment type, with division and business unit hidden", () => {
  const columns = exportViewColumns("risk-assessments");
  assert.deepEqual(columns.filter((column) => column.visible).map((column) => column.key), [
    "assessmentNumber", "requestTitle", "status", "riskCount", "highestResidualRating", "draftInitiatedBy", "releasedAt", "assessmentType",
  ]);
  const byKey = new Map(columns.map((column) => [column.key, column]));
  assert.deepEqual(["assessmentType", "division", "businessUnit"].map((key) => [byKey.get(key)?.label, byKey.get(key)?.visible]), [
    ["Assessment type", true], ["Division", false], ["Business unit", false],
  ]);
});
