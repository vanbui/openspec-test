import { createHash, randomBytes } from "node:crypto";

import { MAX_ASSESSMENT_RISKS } from "../../api/csrm-assessment/services/assessment-scope";
import { localCalendarDate, parseExportTimeZone, type ExportTimeZone } from "../exports/export-time";
import { riskImportColumns, type RiskImportColumnSpec, type RiskImportKind, type RiskImportSpec } from "../exports/export-vocabulary";
import { exportFileName } from "../exports/send-export";
import { publishedRiskScale, RATING_STAGES, ratingsFollowScale, resolveRatingWrite, type RatingWriteRefusal } from "../risk-scale";
import { writeCsv, type CsvCell } from "../../platform/spreadsheets/csv-writer";
import { headerKey, matchHeaders, type HeaderMatch, type ImportNoteCode } from "../spreadsheets/header-match";
import {
  IMPORT_MAX_RECORD_BYTES,
  ImportFileRefusal,
  readImportFile,
  type ImportCell,
  type ImportFile,
  type ImportFileFormat,
  type ImportRow,
} from "../spreadsheets/import-file";
import { sanitizeSpreadsheetCell, stripNeutraliserMark } from "../../platform/spreadsheets/neutralise";
import { convertCell, type ConvertLookups, type ImportMode, type ImportValueColumn, type ImportValueKind, type LookupResult } from "../spreadsheets/value-convert";
import { writeWorkbook, XLSX_CELL_MAX_LENGTH, type SheetCell } from "../../platform/spreadsheets/xlsx-writer";
import { normaliseBaseValue } from "./compare-and-set";
import {
  RISK_CHANGES_MAX_CONTROLS,
  RISK_CHANGES_MAX_CONTROLS_PER_ROW,
  type ParsedRiskChanges,
  type RiskChangeValues,
  type RiskControlEntry,
  type RiskCreateEntry,
  type RiskUpdateEntry,
} from "./risk-changes-body";

/*
 * An assessment's risk import (Phase 18 D-23; docs/contract-gaps/phase-18-bulk-risk-changes-and-import.md "Import of an
 * Assessment's Risks and Mitigation Controls"; phase-19-import-tolerance.md, its Phase 18 amendment): Phase 19's
 * machinery for one assessment's two tables, proven without HTTP (the 19-04 precedent). 18-09 serves it.
 *
 * - **Reading.** Phase 19's reader, bounds and refusals (readImportFile), the XLSX sheet named for the table, else its
 *   first sheet; headers by label, API name or alias (matchHeaders) against the vocabulary's two risk import kinds.
 * - **Values.** Each cell through 18-02's converters (convertCell, the import's source), and each rating stage through
 *   18-06's one rule (resolveRatingWrite), so the preview shows a value exactly as the commit will write it.
 * - **Rows.** `create`, `update`, `unchanged` or `rejected`, each update with its field changes from old to new. A risk
 *   is matched by its number, never by its name, so Phase 19's `similar` and `ambiguous` do not arise.
 * - **The commit body.** The valid rows become one ParsedRiskChanges for 18-07's bulk core (riskImportChanges), each
 *   update's preview old values as its bases, so a cell another analyst changed since the preview is a conflict.
 * - **Records.** Strapi keeps each preview, bound to the actor, the assessment and the table, with the file's digest and
 *   each target's `updatedAt` (19-13's record for these tables); a commit whose targets changed since is refused as
 *   drifted (assertNoRiskImportDrift). The commit's result is kept the same way, for the error report at Results.
 * - **Files.** Templates from the vocabulary, with the published scale in the XLSX Notes sheet, and error reports
 *   rebuilt from the upload and Strapi's own record, never from client-supplied issues (19-14's rules).
 *
 * Pure: no Strapi. The caller loads the assessment's risks and the lookups, and maps RiskImportError to its response.
 */

export const RISK_IMPORT_TABLES = Object.freeze(["risks", "mitigation-controls"] as const);
export type RiskImportTable = (typeof RISK_IMPORT_TABLES)[number];

/** The URL segment of each table (`/risk_imports/{table}/…`); any other segment is 404. */
const TABLE_SEGMENTS: Readonly<Record<string, RiskImportTable>> = Object.freeze({ risks: "risks", mitigation_controls: "mitigation-controls" });

/** The XLSX sheet each table is read from (else the first sheet) and its template writes. */
export const RISK_IMPORT_SHEET_NAMES: Readonly<Record<RiskImportTable, string>> = Object.freeze({ risks: "Risks", "mitigation-controls": "Mitigation controls" });

/** Each table's import kind in the export vocabulary. */
export const RISK_IMPORT_VOCABULARY_KINDS: Readonly<Record<RiskImportTable, RiskImportKind>> = Object.freeze({
  risks: "assessment-risks",
  "mitigation-controls": "assessment-mitigation-controls",
});

/** The template's example row's Risk number, which the import skips (19 D-28). */
export const RISK_IMPORT_EXAMPLE_KEY = "Example (CSRM skips this row)";

export const RISK_IMPORT_ROW_STATES = Object.freeze(["create", "update", "unchanged", "rejected"] as const);
export type RiskImportRowState = (typeof RISK_IMPORT_ROW_STATES)[number];

/** The most issues a row carries, and the longest message, as Phase 19's rows (CSV_MAX_ISSUES_PER_ROW). */
const MAX_ISSUES_PER_ROW = 20;
const MAX_MESSAGE_LENGTH = 500;
const RISK_LIMIT = "CSRM assessment Risk limit is exceeded.";

/** A refusal of the whole import, with its status and closed reason, for 18-09 to serve. */
export class RiskImportError extends Error {
  constructor(
    public readonly status: 400 | 404 | 409,
    message: string,
    public readonly reason: string | null = null,
    public readonly details?: Readonly<Record<string, unknown>>,
  ) {
    super(message);
    this.name = "RiskImportError";
  }
}

/** The table a URL segment names (`risks` or `mitigation_controls`); any other segment is 404. */
export function parseRiskImportTable(segment: unknown): RiskImportTable {
  if (typeof segment === "string" && Object.prototype.hasOwnProperty.call(TABLE_SEGMENTS, segment)) return TABLE_SEGMENTS[segment];
  throw new RiskImportError(404, "CSRM risk import table is not available.");
}

/** A value as the preview shows it and the commit writes it: text, a flag, a documentId, or null for an emptied field. */
export type RiskImportValue = string | boolean | null;

/** One control implementation of a risk, as the caller loaded it. */
export type RiskImportControlState = {
  readonly controlId: string;
  readonly implementationId: string;
  readonly updatedAt: string | null;
  readonly values: Readonly<Record<string, unknown>>;
};

/** One risk of the assessment, as the caller loaded it: its stored values with relations by documentId. */
export type RiskImportRiskState = {
  readonly documentId: string;
  readonly riskNumber: string | null;
  readonly withdrawn: boolean;
  readonly updatedAt: string | null;
  readonly values: Readonly<Record<string, unknown>>;
  readonly controls: readonly RiskImportControlState[];
};

export type RiskImportAssessment = {
  readonly assessmentNumber: string;
  /** The risks the assessment holds now, which the 1,000-risk cap counts. */
  readonly riskCount: number;
  readonly risks: readonly RiskImportRiskState[];
  /** Phase 22 (22-09; D-18): the retired Risk Types, which a row may keep on a risk that holds one but never newly choose. */
  readonly retiredRiskTypeIds?: ReadonlySet<string>;
};

export type RiskImportIssue = { readonly column: string | null; readonly code: string; readonly message: string };
/**
 * One field's change. `old` and `new` are the values the commit writes. The Phase 18 code review amendment R3 (BI-02):
 * a relation or date field's change also carries `oldText` and `newText`, the reviewer's reading of each side (a
 * person's display name, a record's name, a date as dd/mm/yyyy, null for an empty side), served by the preview only:
 * the preview record, its digest binding and the commit never keep them.
 */
export type RiskImportChange = {
  readonly field: string;
  readonly label: string;
  readonly old: RiskImportValue;
  readonly new: RiskImportValue;
  readonly oldText?: string | null;
  readonly newText?: string | null;
};

/** What the preview record keeps of a row (D-23): its state, its target and that target's `updatedAt`, and its changes. */
export type RiskImportRecordRow = {
  readonly rowNumber: number;
  readonly state: RiskImportRowState;
  readonly riskId: string | null;
  readonly riskNumber: string | null;
  readonly riskUpdatedAt: string | null;
  readonly controlId: string | null;
  readonly implementationId: string | null;
  readonly implementationUpdatedAt: string | null;
  readonly changes: readonly RiskImportChange[];
};

/** One classified row: the record's part, the control number as typed, and the row's issues. */
export type RiskImportRow = RiskImportRecordRow & {
  readonly controlNumber: string | null;
  readonly issues: readonly RiskImportIssue[];
};

export type RiskImportNote = ImportNoteCode | "example-row";

export type RiskImportPreview = {
  readonly table: RiskImportTable;
  readonly rows: readonly RiskImportRow[];
  readonly counts: Readonly<Record<RiskImportRowState, number>>;
  /** Unknown headers as typed, ignored. */
  readonly warnings: readonly string[];
  readonly notes: readonly RiskImportNote[];
};

/** A table's import columns from the vocabulary. */
export function riskImportSpec(table: RiskImportTable): RiskImportSpec {
  return riskImportColumns(RISK_IMPORT_VOCABULARY_KINDS[table]);
}

/** A file's headers against a table's import columns: label, API name or alias; the Issues column and read-only columns noted. */
export function matchRiskImportHeaders(table: RiskImportTable, header: readonly string[]): HeaderMatch {
  const spec = riskImportSpec(table);
  return matchHeaders(header, spec.columns, { knownIgnored: { issuesHeader: "Issues", readOnlyLabels: spec.readOnlyLabels } });
}

type ConvertColumn = { readonly spec: RiskImportColumnSpec; readonly value: ImportValueColumn<ImportValueKind> };

function convertColumn(spec: RiskImportColumnSpec): ConvertColumn {
  const kind: ImportValueKind = spec.kind === "boolean" ? "flag" : spec.kind;
  return {
    spec,
    value: {
      field: spec.field,
      label: spec.label,
      kind,
      // A flag always holds Yes or No, so #CLEAR cannot empty it (Phase 19's rule, csv-import.ts). Nor can it empty
      // Risk statement: the save never empties a statement (risk-changes.ts), so the row is rejected at Review with
      // Phase 19's CLEAR_REQUIRED, and a blank cell still keeps the value (18-REVIEW BI-03).
      required: spec.required || kind === "flag" || spec.field === "riskStatement",
      maxLength: spec.maxLength,
      ...(spec.values ? { values: spec.values } : {}),
      ...(spec.recordKind ? { recordKind: spec.recordKind } : {}),
    },
  };
}

function issueOf(column: string | null, code: string, message: string): RiskImportIssue {
  return { column, code, message: message.slice(0, MAX_MESSAGE_LENGTH) };
}

/** A cell as text, for the example row's key (a workbook number is its text; a boolean TRUE or FALSE). */
function cellText(cell: ImportCell | undefined): string {
  if (cell === null || cell === undefined) return "";
  if (typeof cell === "boolean") return cell ? "TRUE" : "FALSE";
  return String(cell);
}

/** The key as typed, trimmed and in NFC: the comparison for the template's example row (19 D-28). */
function exampleKeyOf(value: string): string {
  return value.trim().normalize("NFC");
}

/** A risk number as it is matched: trimmed, NFC and upper case, so Excel's or a person's case never misses a risk. */
function numberKey(value: string): string {
  return value.trim().normalize("NFC").toUpperCase();
}

/** A stored or converted value as the preview shows it and the bases compare it (compare-and-set.ts's normalisation). */
function shown(value: unknown, field: string): RiskImportValue {
  const normalised = normaliseBaseValue(value, field);
  return typeof normalised === "number" ? String(normalised) : normalised;
}

function same(left: unknown, right: unknown, field: string): boolean {
  return normaliseBaseValue(left, field) === normaliseBaseValue(right, field);
}

/**
 * One converted cell: its value, an emptied field (null), nothing (a blank), or the row's issue. A person or record
 * value keeps the label its lookup matched (R3), which the import's lookup already reads.
 */
type CellReading = { readonly kind: "value"; readonly value: RiskImportValue; readonly label?: string } | { readonly kind: "blank" } | { readonly kind: "issue"; readonly issue: RiskImportIssue };

/* R3: the column kinds whose changes carry oldText and newText, and the bound each text is served within. */
const NAMED_TEXT_KINDS: ReadonlySet<string> = new Set(["person", "record"]);
const TEXT_KINDS: ReadonlySet<string> = new Set(["person", "record", "date"]);
const CHANGE_TEXT_MAX_LENGTH = 255;

function readCell(column: ConvertColumn, raw: ImportCell | undefined, mode: ImportMode, lookups: ConvertLookups): CellReading {
  // R3: the converter returns only the match's id, so the match's label is noted as the lookup answers.
  let matched: string | undefined;
  const noted = (found: LookupResult): LookupResult => {
    if (found.kind === "match") matched = found.label;
    return found;
  };
  const { person, record } = lookups;
  const recording: ConvertLookups = {
    ...lookups,
    ...(person ? { person: (name: string) => noted(person(name)) } : {}),
    ...(record ? { record: (kind: string, name: string) => noted(record(kind, name)) } : {}),
  };
  const converted = convertCell(raw ?? null, column.value, { mode, lookups: recording, source: "import" });
  if (converted.kind === "issue") return { kind: "issue", issue: issueOf(column.spec.label, converted.code, converted.message) };
  if (converted.kind === "blank") return { kind: "blank" };
  if (converted.kind === "clear") return { kind: "value", value: null };
  if (Array.isArray(converted.value)) throw new Error(`The risk import has no list column (${column.spec.field}).`);
  const label = matched !== undefined && NAMED_TEXT_KINDS.has(column.spec.kind) ? { label: matched } : {};
  return { kind: "value", value: converted.value as string | boolean, ...label };
}

/* R3: a YYYY-MM-DD date as the file, the export and the grid write it (dd/mm/yyyy), or null. */
function dateText(value: unknown): string | null {
  const match = typeof value === "string" ? /^(\d{4})-(\d{2})-(\d{2})/.exec(value) : null;
  return match ? `${match[3]}/${match[2]}/${match[1]}` : null;
}

/* R3: a stored relation's name (a person's displayName, a record's name), its id if the read held no name, or null. */
function storedRelationText(value: unknown, field: string, kind: string): string | null {
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    const name = (value as Record<string, unknown>)[kind === "person" ? "displayName" : "name"];
    if (typeof name === "string" && name !== "") return name.slice(0, CHANGE_TEXT_MAX_LENGTH);
  }
  const id = shown(value, field);
  return typeof id === "string" ? id.slice(0, CHANGE_TEXT_MAX_LENGTH) : null;
}

const RATING_MESSAGES: Readonly<Record<Exclude<RatingWriteRefusal, "RATING_OVERRIDE_REASON_REQUIRED" | "VALUE_TOO_LONG">, string>> = Object.freeze({
  SCALE_VALUE_INVALID: "Choose a level from the scale.",
  RATING_SCALE_VALUES_REQUIRED: "Set likelihood and consequence first.",
});

/** A cell's values for one row, read through the converters with the row's mode. */
type RowCells = { readonly incoming: Record<string, RiskImportValue>; readonly issues: RiskImportIssue[]; readonly texts: Record<string, string> };

/** The scale kinds the record's "Unchanged values are not re-checked" covers (18-REVIEW BI-04). */
const SCALE_KINDS: ReadonlySet<string> = new Set(["likelihood", "consequence", "rating"]);

/*
 * 18-REVIEW BI-04 (the scale record's "Unchanged values are not re-checked"): on an update, a scale cell whose text,
 * trimmed and without the neutraliser's mark, equals the stored value as stored (trimmed) is not sent, so a re-imported
 * row keeping a legacy off-scale value is never refused for it.
 */
function unchangedScaleCell(column: ConvertColumn, raw: ImportCell | undefined, current: Readonly<Record<string, unknown>> | null): boolean {
  if (current === null || !SCALE_KINDS.has(column.spec.kind)) return false;
  const stored = normaliseBaseValue(current[column.spec.field], column.spec.field);
  return typeof stored === "string" && stripNeutraliserMark(cellText(raw).trim()).trim() === stored;
}

function readRowCells(row: ImportRow, mapping: readonly (ConvertColumn | null)[], skip: ReadonlySet<number>, mode: ImportMode, lookups: ConvertLookups, current: Readonly<Record<string, unknown>> | null = null): RowCells {
  const incoming: Record<string, RiskImportValue> = {};
  const issues: RiskImportIssue[] = [];
  const texts: Record<string, string> = {};
  mapping.forEach((column, index) => {
    if (!column || skip.has(index)) return;
    if (mode === "update" && unchangedScaleCell(column, row.cells[index], current)) return;
    const reading = readCell(column, row.cells[index], mode, lookups);
    if (reading.kind === "issue") issues.push(reading.issue);
    else if (reading.kind === "value") {
      incoming[column.spec.field] = reading.value;
      if (reading.label !== undefined) texts[column.spec.field] = reading.label;
    }
  });
  return { incoming, issues, texts };
}

/** The fields a row changes against `current`, in file column order: a value equal to the stored one is no change. */
function changedFields(incoming: Readonly<Record<string, RiskImportValue>>, current: Readonly<Record<string, unknown>>, creating: boolean): Record<string, RiskImportValue> {
  const changed: Record<string, RiskImportValue> = {};
  for (const [field, value] of Object.entries(incoming)) {
    if (creating ? value === null : same(value, current[field], field)) continue;
    changed[field] = value;
  }
  return changed;
}

/**
 * Each rating stage through 18-06's one rule (D-20, D-22), against the row's changes: a refusal is the row's issue; a
 * stage the row changes takes the rule's write (the derived rating, a dropped reason), so the preview shows what the
 * commit will write and the commit body carries it. Changes equal to the stored value drop out.
 */
function applyRatingRule(changed: Record<string, RiskImportValue>, current: Readonly<Record<string, unknown>>, labelOf: (field: string) => string, issues: RiskImportIssue[]): void {
  for (const stage of RATING_STAGES) {
    const resolution = resolveRatingWrite({ stage, current, incoming: changed });
    if (!resolution.ok) {
      const label = labelOf(resolution.field);
      if (resolution.reason === "RATING_OVERRIDE_REASON_REQUIRED") {
        const derived = ratingsFollowScale({ ...current, ...changed }).stages.find((entry) => entry.stage === stage)?.derived ?? null;
        issues.push(issueOf(label, resolution.reason, `Give a reason for overriding the derived rating (${derived ?? "not derived"}).`));
      } else if (resolution.reason === "VALUE_TOO_LONG") {
        issues.push(issueOf(label, resolution.reason, `${label} must be at most 500 characters.`));
      } else {
        issues.push(issueOf(label, resolution.reason, RATING_MESSAGES[resolution.reason]));
      }
      continue;
    }
    for (const [field, value] of Object.entries(resolution.write)) {
      if (same(value, current[field], field)) delete changed[field];
      else changed[field] = value;
    }
  }
}

function changesOf(
  changed: Readonly<Record<string, RiskImportValue>>,
  current: Readonly<Record<string, unknown>> | null,
  columns: { readonly labelOf: (field: string) => string; readonly kindOf: (field: string) => string | undefined },
  texts: Readonly<Record<string, string>>,
): RiskImportChange[] {
  return Object.entries(changed).map(([field, value]) => {
    const change = { field, label: columns.labelOf(field), old: current ? shown(current[field], field) : null, new: value };
    const kind = columns.kindOf(field);
    if (kind === undefined || !TEXT_KINDS.has(kind)) return change;
    // R3: each side's reading, null for an empty side.
    const named = texts[field] ?? (typeof value === "string" ? value : null);
    const newText = value === null ? null : kind === "date" ? dateText(value) : named === null ? null : named.slice(0, CHANGE_TEXT_MAX_LENGTH);
    const oldText = change.old === null ? null : kind === "date" ? dateText(change.old) : storedRelationText(current?.[field], field, kind);
    return { ...change, oldText, newText };
  });
}

type ClassifyInput = {
  readonly rows: readonly ImportRow[];
  readonly mapping: readonly (ConvertColumn | null)[];
  readonly headerMatch: HeaderMatch;
  readonly assessment: RiskImportAssessment;
  readonly lookups: ConvertLookups;
  readonly labelOf: (field: string) => string;
  /** R3: a column's kind, which decides whether its changes carry oldText and newText. */
  readonly kindOf: (field: string) => string | undefined;
};

function rejected(rowNumber: number, issues: readonly RiskImportIssue[], target: { riskId?: string | null; riskNumber?: string | null; controlNumber?: string | null } = {}): RiskImportRow {
  return {
    rowNumber, state: "rejected", riskId: target.riskId ?? null, riskNumber: target.riskNumber ?? null, riskUpdatedAt: null, controlId: null,
    implementationId: null, implementationUpdatedAt: null, controlNumber: target.controlNumber ?? null, changes: [], issues: issues.slice(0, MAX_ISSUES_PER_ROW),
  };
}

const TOO_LONG = "This row is too long to import. Shorten its values to under 64 KB.";
const RISK_TYPE_RETIRED_MESSAGE = "This Risk Type is retired, so it can't be newly chosen. Choose an active Risk Type.";

function notActive(value: string, assessment: RiskImportAssessment): string {
  return `${value} isn’t an active risk in ${assessment.assessmentNumber}.`;
}

/** The risks table: matched by risk number; a blank number creates (its statement required). */
function classifyRisks(input: ClassifyInput): RiskImportRow[] {
  const { assessment, mapping, lookups, labelOf } = input;
  const byNumber = new Map<string, RiskImportRiskState>();
  for (const risk of assessment.risks) if (risk.riskNumber) byNumber.set(numberKey(risk.riskNumber), risk);
  const keyIndex = input.headerMatch.mapping.indexOf("riskNumber");
  const keyColumn = keyIndex >= 0 ? mapping[keyIndex] : null;

  const rows = input.rows.map((row): RiskImportRow => {
    if (row.byteLength > IMPORT_MAX_RECORD_BYTES) return rejected(row.rowNumber, [issueOf(null, "VALUE_TOO_LONG", TOO_LONG)]);
    let typedNumber: string | null = null;
    if (keyColumn) {
      const key = readCell(keyColumn, row.cells[keyIndex], "update", lookups);
      if (key.kind === "issue") return rejected(row.rowNumber, [key.issue]);
      if (key.kind === "value" && typeof key.value === "string") typedNumber = key.value;
      // #CLEAR is no risk number: it names no risk, and never creates one.
      if (key.kind === "value" && key.value === null) typedNumber = cellText(row.cells[keyIndex]).trim();
    }
    const risk = typedNumber === null ? null : byNumber.get(numberKey(typedNumber)) ?? null;
    if (typedNumber !== null && (!risk || risk.withdrawn)) {
      return rejected(row.rowNumber, [issueOf(labelOf("riskNumber"), "RISK_NOT_ACTIVE", notActive(typedNumber, assessment))], { riskNumber: typedNumber });
    }
    const creating = risk === null;
    const current: Readonly<Record<string, unknown>> = risk ? risk.values : {};
    const { incoming, issues, texts } = readRowCells(row, mapping, new Set(keyIndex >= 0 ? [keyIndex] : []), creating ? "create" : "update", lookups, creating ? null : current);
    const statementIssue = issues.some((issue) => issue.column === labelOf("riskStatement"));
    if (creating && !statementIssue && (typeof incoming.riskStatement !== "string" || incoming.riskStatement.trim() === "")) {
      issues.push(issueOf(labelOf("riskStatement"), "VALUE_REQUIRED", "Enter the risk statement."));
    }
    const target = { riskId: risk?.documentId ?? null, riskNumber: risk?.riskNumber ?? null };
    if (issues.length > 0) return rejected(row.rowNumber, issues, target);
    const changed = changedFields(incoming, current, creating);
    // Phase 22 (22-09; D-18; ruling 12): a retired Risk Type is no new choice; a row that leaves a held one unchanged applies.
    if (typeof changed.riskType === "string" && assessment.retiredRiskTypeIds?.has(changed.riskType)) {
      issues.push(issueOf(labelOf("riskType"), "RISK_TYPE_RETIRED", RISK_TYPE_RETIRED_MESSAGE));
    }
    applyRatingRule(changed, current, labelOf, issues);
    if (issues.length > 0) return rejected(row.rowNumber, issues, target);
    const changes = changesOf(changed, creating ? null : current, input, texts);
    return {
      rowNumber: row.rowNumber,
      state: creating ? "create" : changes.length > 0 ? "update" : "unchanged",
      riskId: target.riskId,
      riskNumber: target.riskNumber,
      riskUpdatedAt: risk?.updatedAt ?? null,
      controlId: null,
      implementationId: null,
      implementationUpdatedAt: null,
      controlNumber: null,
      changes,
      issues: [],
    };
  });

  // One risk twice in a file is never guessed between: every row naming it is rejected (Phase 19's DUPLICATE_CSV_KEY).
  const typed = (row: ImportRow): string | null => {
    if (keyIndex < 0) return null;
    const text = cellText(row.cells[keyIndex]).trim();
    return text === "" ? null : numberKey(text);
  };
  const counts = new Map<string, number>();
  for (const row of input.rows) {
    const key = typed(row);
    if (key !== null) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return rows.map((row, index) => {
    const key = typed(input.rows[index]);
    if (key === null || (counts.get(key) ?? 0) < 2) return row;
    const duplicate = issueOf(labelOf("riskNumber"), "DUPLICATE_CSV_KEY", "This risk number appears more than once in the file.");
    return rejected(row.rowNumber, [...row.issues, duplicate], { riskId: row.riskId, riskNumber: row.riskNumber });
  });
}

/**
 * The mitigation-controls table: matched by risk number and control number, both required. A control the risk already
 * implements updates (or is unchanged); any other library control is created on the risk. No row removes one.
 */
function classifyControls(input: ClassifyInput): RiskImportRow[] {
  const { assessment, mapping, lookups, labelOf } = input;
  const byNumber = new Map<string, RiskImportRiskState>();
  for (const risk of assessment.risks) if (risk.riskNumber) byNumber.set(numberKey(risk.riskNumber), risk);
  const riskIndex = input.headerMatch.mapping.indexOf("riskNumber");
  const controlIndex = input.headerMatch.mapping.indexOf("controlNumber");
  const keys = new Set([riskIndex, controlIndex].filter((index) => index >= 0));
  const control = lookups.control;
  if (typeof control !== "function") throw new Error("The mitigation control import needs the control lookup.");

  const typedKey = (row: ImportRow, index: number, issues: RiskImportIssue[]): string | null => {
    const column = index >= 0 ? mapping[index] : null;
    if (!column) return null;
    const reading = readCell(column, row.cells[index], "update", lookups);
    if (reading.kind === "issue") issues.push(reading.issue);
    if (reading.kind !== "value") return null;
    // #CLEAR is no key: it names nothing, and never creates.
    return typeof reading.value === "string" ? reading.value : cellText(row.cells[index]).trim() || null;
  };

  const rows = input.rows.map((row): RiskImportRow => {
    if (row.byteLength > IMPORT_MAX_RECORD_BYTES) return rejected(row.rowNumber, [issueOf(null, "VALUE_TOO_LONG", TOO_LONG)]);
    const keyIssues: RiskImportIssue[] = [];
    const riskNumber = typedKey(row, riskIndex, keyIssues);
    const controlNumber = typedKey(row, controlIndex, keyIssues);
    for (const [field, typed] of [["riskNumber", riskNumber], ["controlNumber", controlNumber]] as const) {
      if (typed === null && !keyIssues.some((issue) => issue.column === labelOf(field))) keyIssues.push(issueOf(labelOf(field), "VALUE_REQUIRED", `Enter a value for ${labelOf(field)}.`));
    }
    const typed = { riskNumber, controlNumber };
    if (keyIssues.length > 0 || riskNumber === null || controlNumber === null) return rejected(row.rowNumber, keyIssues, typed);
    const risk = byNumber.get(numberKey(riskNumber)) ?? null;
    if (!risk || risk.withdrawn) return rejected(row.rowNumber, [issueOf(labelOf("riskNumber"), "RISK_NOT_ACTIVE", notActive(riskNumber, assessment))], typed);
    const target = { riskId: risk.documentId, riskNumber: risk.riskNumber, controlNumber };
    const found = control(controlNumber);
    if (found.kind !== "match") return rejected(row.rowNumber, [issueOf(labelOf("controlNumber"), "CONTROL_NOT_FOUND", `${controlNumber} isn’t a control in the library.`)], target);
    const existing = risk.controls.find((implementation) => implementation.controlId === found.id) ?? null;
    const current: Readonly<Record<string, unknown>> = existing ? existing.values : {};
    const { incoming, issues, texts } = readRowCells(row, mapping, keys, existing ? "update" : "create", lookups);
    if (issues.length > 0) return rejected(row.rowNumber, issues, target);
    const changes = changesOf(changedFields(incoming, current, existing === null), existing ? current : null, input, texts);
    return {
      rowNumber: row.rowNumber,
      state: existing === null ? "create" : changes.length > 0 ? "update" : "unchanged",
      riskId: risk.documentId,
      riskNumber: risk.riskNumber,
      riskUpdatedAt: risk.updatedAt,
      controlId: found.id,
      implementationId: existing?.implementationId ?? null,
      implementationUpdatedAt: existing?.updatedAt ?? null,
      controlNumber,
      changes,
      issues: [],
    };
  });

  // One control of one risk twice in a file is never guessed between: every row naming the pair is rejected.
  const pairOf = (row: RiskImportRow): string | null => (row.riskNumber && row.controlNumber ? `${numberKey(row.riskNumber)}\u0000${numberKey(row.controlNumber)}` : null);
  const counts = new Map<string, number>();
  for (const row of rows) {
    const pair = pairOf(row);
    if (pair !== null) counts.set(pair, (counts.get(pair) ?? 0) + 1);
  }
  return rows.map((row) => {
    const pair = pairOf(row);
    if (pair === null || (counts.get(pair) ?? 0) < 2) return row;
    const duplicate = issueOf(labelOf("controlNumber"), "DUPLICATE_CSV_KEY", "This control number appears more than once in the file.");
    return rejected(row.rowNumber, [...row.issues, duplicate], { riskId: row.riskId, riskNumber: row.riskNumber, controlNumber: row.controlNumber });
  });
}

/**
 * Classifies the rows of a file the reader has read (D-23): the template's example row is skipped with a note, each
 * row becomes create, update, unchanged or rejected, and creates beyond 1,000 less the assessment's risks refuse the
 * whole preview with 409 ASSESSMENT_RISK_LIMIT. A file left with no rows is IMPORT_NO_ROWS.
 */
export function classifyRiskImport(input: {
  readonly table: RiskImportTable;
  readonly rows: readonly ImportRow[];
  readonly headerMatch: HeaderMatch;
  readonly assessment: RiskImportAssessment;
  readonly lookups: ConvertLookups;
}): RiskImportPreview {
  const spec = riskImportSpec(input.table);
  const columns = new Map(spec.columns.map((column) => [column.field, convertColumn(column)]));
  const labels = new Map(spec.columns.map((column) => [column.field, column.label]));
  const labelOf = (field: string): string => labels.get(field) ?? field;
  const kinds = new Map<string, string>(spec.columns.map((column) => [column.field, column.kind]));
  const kindOf = (field: string): string | undefined => kinds.get(field);
  const mapping = input.headerMatch.mapping.map((field) => (field === null ? null : columns.get(field) ?? null));
  const keyIndex = input.headerMatch.mapping.indexOf(spec.naturalKey);
  const exampleKey = exampleKeyOf(spec.exampleKey);
  const records = input.rows.filter((row) => keyIndex < 0 || exampleKeyOf(cellText(row.cells[keyIndex])) !== exampleKey);
  if (records.length === 0) throw new ImportFileRefusal("IMPORT_NO_ROWS");
  const notes: RiskImportNote[] = [...input.headerMatch.notes];
  if (records.length < input.rows.length) notes.push("example-row");

  const classify: ClassifyInput = { rows: records, mapping, headerMatch: input.headerMatch, assessment: input.assessment, lookups: input.lookups, labelOf, kindOf };
  const rows = input.table === "risks" ? classifyRisks(classify) : classifyControls(classify);

  const counts = Object.fromEntries(RISK_IMPORT_ROW_STATES.map((state) => [state, rows.filter((row) => row.state === state).length])) as Record<RiskImportRowState, number>;
  if (input.table === "risks" && counts.create > MAX_ASSESSMENT_RISKS - input.assessment.riskCount) {
    throw new RiskImportError(409, RISK_LIMIT, "ASSESSMENT_RISK_LIMIT", { limit: MAX_ASSESSMENT_RISKS, creates: counts.create });
  }
  if (input.table === "mitigation-controls") {
    // The bulk core's bounds (T-18-05), refused at the preview rather than at the commit, so nothing is reviewed in vain.
    const applied = rows.filter((row) => row.state === "create" || row.state === "update");
    const perRisk = new Map<string, number>();
    for (const row of applied) perRisk.set(String(row.riskId), (perRisk.get(String(row.riskId)) ?? 0) + 1);
    if (applied.length > RISK_CHANGES_MAX_CONTROLS || [...perRisk.values()].some((count) => count > RISK_CHANGES_MAX_CONTROLS_PER_ROW)) {
      throw new RiskImportError(400, "CSRM risk changes are too large.", "RISK_CHANGES_TOO_LARGE");
    }
  }
  return { table: input.table, rows, counts, warnings: input.headerMatch.warnings, notes };
}

/**
 * Reads and classifies an upload for one table: Phase 19's reader (the XLSX sheet named for the table, else the
 * first), the table's headers, the rows. ImportFileRefusal when the file cannot be read; `fileDigest` is the SHA-256
 * of the bytes, which the preview record keeps and the commit and error report compare.
 */
export async function readRiskImportFile(input: {
  readonly table: RiskImportTable;
  readonly bytes: Uint8Array;
  readonly fileName: string;
  readonly mimeType?: string | null;
  readonly assessment: RiskImportAssessment;
  /*
   * 18-REVIEW BI-07: the lookups the cells name, or the loader the preview reads them with once the file and its
   * header match are known, so the classification stays pure and the workflow and the tests take the same path.
   */
  readonly lookups: ConvertLookups | ((file: ImportFile, mapping: HeaderMatch["mapping"]) => Promise<ConvertLookups>);
}): Promise<RiskImportPreview & { readonly format: ImportFileFormat; readonly fileDigest: string }> {
  const file = await readImportFile({ bytes: input.bytes, fileName: input.fileName, mimeType: input.mimeType ?? null, sheetName: RISK_IMPORT_SHEET_NAMES[input.table] });
  const headerMatch = matchRiskImportHeaders(input.table, file.header);
  const lookups = typeof input.lookups === "function" ? await input.lookups(file, headerMatch.mapping) : input.lookups;
  const preview = classifyRiskImport({ table: input.table, rows: file.rows, headerMatch, assessment: input.assessment, lookups });
  return { ...preview, format: file.format, fileDigest: createHash("sha256").update(input.bytes).digest("hex") };
}

function valuesOf(changes: readonly RiskImportChange[], side: "old" | "new"): RiskChangeValues {
  return Object.fromEntries(changes.map((change) => [change.field, change[side]]));
}

/**
 * The commit's body for 18-07's bulk core (D-23): each update with its changed fields and their preview old values as
 * bases, each create keyed `row-{n}` (its file row), each control entry by its risk; rejected and unchanged rows are
 * never applied.
 */
export function riskImportChanges(record: { readonly table: RiskImportTable; readonly rows: readonly RiskImportRecordRow[] }): ParsedRiskChanges {
  const updates: RiskUpdateEntry[] = [];
  const creates: RiskCreateEntry[] = [];
  const controls: RiskControlEntry[] = [];
  for (const row of record.rows) {
    if (row.state !== "update" && row.state !== "create") continue;
    if (record.table === "mitigation-controls") {
      if (row.riskId === null || row.controlId === null) continue;
      controls.push({
        target: { kind: "risk", riskId: row.riskId },
        controlId: row.controlId,
        fields: valuesOf(row.changes, "new"),
        bases: row.state === "update" ? valuesOf(row.changes, "old") : {},
      });
    } else if (row.state === "update" && row.riskId !== null) {
      updates.push({ riskId: row.riskId, fields: valuesOf(row.changes, "new"), bases: valuesOf(row.changes, "old") });
    } else if (row.state === "create") {
      creates.push({ key: `row-${row.rowNumber}`, fields: valuesOf(row.changes, "new") });
    }
  }
  return { updates, creates, controls };
}

/** riskImportChanges in the bulk operation's wire form, which saveRiskChanges parses closed (risk-changes-body.ts). */
export function riskImportChangesBody(record: { readonly table: RiskImportTable; readonly rows: readonly RiskImportRecordRow[] }): Record<string, unknown> {
  const changes = riskImportChanges(record);
  return {
    updates: changes.updates.map((entry) => ({ riskId: entry.riskId, fields: entry.fields, bases: entry.bases })),
    creates: changes.creates.map((entry) => ({ key: entry.key, fields: entry.fields })),
    controls: changes.controls.map((entry) => ({
      ...(entry.target.kind === "risk" ? { riskId: entry.target.riskId } : { newRowKey: entry.target.newRowKey }),
      controlId: entry.controlId,
      fields: entry.fields,
      bases: entry.bases,
    })),
  };
}


// The preview and result records (D-23; phase-19-import-tolerance.md, its Phase 18 amendment "The preview record").

/** A record lives five minutes, and is single use at the commit (19-13). */
export const RISK_IMPORT_RECORD_TTL_MS = 300_000;
const MAX_RECORDS = 256;
const MAX_RECORDS_PER_SCOPE = 16;
/**
 * The most a preview record keeps, as JSON text: more is refused at the preview (IMPORT_WORKBOOK_TOO_LARGE), which keeps
 * the 256-record store's memory bounded (T-18-24; Phase 19 bounds its retained issue data at 1 MiB, and a risk record
 * also keeps each change's old and new value).
 */
const MAX_RETAINED_LENGTH = 8 * 1_048_576;
/*
 * 18-REVIEW BI-06: the bounds count UTF-8 bytes (Buffer.byteLength), and the preview and result stores share one budget
 * of 64 MiB: a new record first evicts the records nearest their expiry, across both stores, until it fits, so the two
 * stores never hold more than the budget whatever the record count.
 */
const MAX_RETAINED_BYTES_TOTAL = 64 * 1_048_576;
const retainedBytes = new WeakMap<object, number>();

function bytesOf(value: unknown): number {
  return Buffer.byteLength(JSON.stringify(value), "utf8");
}

/** Evicts the records nearest their expiry, across both stores, until `incoming` more bytes fit the budget. */
function fitBudget(incoming: number): void {
  const stores: Array<Map<string, RecordScope & { readonly expiresAt: number }>> = [previewRecords, resultRecords];
  let total = 0;
  for (const store of stores) for (const record of store.values()) total += retainedBytes.get(record) ?? 0;
  while (total + incoming > MAX_RETAINED_BYTES_TOTAL) {
    let oldest: { store: Map<string, RecordScope & { readonly expiresAt: number }>; token: string; expiresAt: number; bytes: number } | null = null;
    for (const store of stores) {
      for (const [token, record] of store) {
        if (!oldest || record.expiresAt < oldest.expiresAt) oldest = { store, token, expiresAt: record.expiresAt, bytes: retainedBytes.get(record) ?? 0 };
      }
    }
    if (!oldest) break;
    oldest.store.delete(oldest.token);
    total -= oldest.bytes;
  }
}
const RECORD_TOKEN = /^sha256:[a-f0-9]{64}$/;
const EXPIRED = "This review has expired. Choose the file again to check it.";

type RecordScope = { readonly actorDocumentId: string; readonly assessmentDocumentId: string; readonly table: RiskImportTable };

/** A preview record's row: its state, its targets with their `updatedAt`, its changes and its issues. */
export type RiskImportRecordedRow = RiskImportRecordRow & { readonly issues: readonly RiskImportIssue[] };

export type RiskImportRecord = RecordScope & {
  readonly fileDigest: string;
  /** 18-REVIEW BI-08: the format the reader decided at the preview, so the commit records and logs the same one. */
  readonly format: ImportFileFormat;
  readonly expiresAt: number;
  readonly rows: readonly RiskImportRecordedRow[];
};

export type RiskImportOutcome = "created" | "updated" | "unchanged" | "rejected";
export type RiskImportResultRow = { readonly rowNumber: number; readonly outcome: RiskImportOutcome; readonly issues: readonly RiskImportIssue[] };

export type RiskImportResultRecord = RecordScope & {
  readonly fileDigest: string;
  readonly fileName: string;
  readonly format: ImportFileFormat;
  readonly expiresAt: number;
  readonly rows: readonly RiskImportResultRow[];
};

const previewRecords = new Map<string, RiskImportRecord>();
const resultRecords = new Map<string, RiskImportResultRecord>();

function sameScope(record: RecordScope, actorDocumentId: string, assessmentDocumentId: string, table: RiskImportTable): boolean {
  return record.actorDocumentId === actorDocumentId && record.assessmentDocumentId === assessmentDocumentId && record.table === table;
}

/** Drops a store's expired records, then the oldest of the scope's and the store's beyond their caps. */
function makeRoom<T extends RecordScope & { readonly expiresAt: number }>(store: Map<string, T>, scope: RecordScope, now: number): void {
  for (const [token, record] of store) if (record.expiresAt <= now) store.delete(token);
  const scoped = [...store.entries()].filter(([, record]) => sameScope(record, scope.actorDocumentId, scope.assessmentDocumentId, scope.table)).map(([token]) => token);
  while (scoped.length >= MAX_RECORDS_PER_SCOPE) store.delete(scoped.shift()!);
  while (store.size >= MAX_RECORDS) {
    const oldest = store.keys().next().value as string | undefined;
    if (oldest === undefined) break;
    store.delete(oldest);
  }
}

/** An opaque token: `sha256:` and 64 lowercase hexadecimal characters of 32 random bytes, unused in its store. */
function newToken(store: ReadonlyMap<string, unknown>): string {
  let token: string;
  do token = `sha256:${randomBytes(32).toString("hex")}`;
  while (store.has(token));
  return token;
}

function reviewExpired(): never {
  throw new RiskImportError(409, EXPIRED, "IMPORT_REVIEW_EXPIRED");
}

/** A record of `token` for this scope, or null when it is unknown, another's or expired (an expired one is dropped). */
function liveRecord<T extends RecordScope & { readonly expiresAt: number }>(store: Map<string, T>, token: unknown, scope: RecordScope, now: number): T | null {
  if (typeof token !== "string" || !RECORD_TOKEN.test(token)) return null;
  const record = store.get(token);
  if (!record) return null;
  if (record.expiresAt <= now) {
    store.delete(token);
    return null;
  }
  return sameScope(record, scope.actorDocumentId, scope.assessmentDocumentId, scope.table) ? record : null;
}

/**
 * Keeps a preview, bound to the actor, the assessment and the table, with the file's digest and per row its state,
 * targets, their `updatedAt`, changes and issues, and returns its token (five minutes; 256 records, 16 per scope).
 */
export function issueRiskImportPreview(
  input: RecordScope & { readonly fileDigest: string; readonly format: ImportFileFormat; readonly rows: readonly RiskImportRow[] },
  now: number = Date.now(),
): string {
  const rows: RiskImportRecordedRow[] = input.rows.map((row) => ({
    rowNumber: row.rowNumber,
    state: row.state,
    riskId: row.riskId,
    riskNumber: row.riskNumber,
    riskUpdatedAt: row.riskUpdatedAt,
    controlId: row.controlId,
    implementationId: row.implementationId,
    implementationUpdatedAt: row.implementationUpdatedAt,
    // R3: the record keeps what the commit writes; the texts are the preview's alone.
    changes: row.changes.map(({ oldText: _oldText, newText: _newText, ...change }) => change),
    issues: row.issues,
  }));
  const bytes = bytesOf(rows);
  if (bytes > MAX_RETAINED_LENGTH) throw new ImportFileRefusal("IMPORT_WORKBOOK_TOO_LARGE");
  const scope = { actorDocumentId: input.actorDocumentId, assessmentDocumentId: input.assessmentDocumentId, table: input.table };
  makeRoom(previewRecords, scope, now);
  fitBudget(bytes);
  const token = newToken(previewRecords);
  const record: RiskImportRecord = { ...scope, fileDigest: input.fileDigest, format: input.format, expiresAt: now + RISK_IMPORT_RECORD_TTL_MS, rows };
  retainedBytes.set(record, bytes);
  previewRecords.set(token, record);
  return token;
}

/**
 * The commit's preview record, used up: an absent, expired or another actor's, assessment's or table's token is 409
 * IMPORT_REVIEW_EXPIRED; a file whose digest differs from the previewed one is IMPORT_PREVIEW_CHANGED, with the 409
 * Phase 19 serves it (the pilot's G-6 decision 3), and uses nothing up.
 */
export function riskImportPreviewForCommit(
  token: unknown,
  actorDocumentId: string,
  assessmentDocumentId: string,
  table: RiskImportTable,
  fileDigest: string,
  now: number = Date.now(),
): RiskImportRecord {
  for (const [key, record] of previewRecords) if (record.expiresAt <= now) previewRecords.delete(key);
  const record = liveRecord(previewRecords, token, { actorDocumentId, assessmentDocumentId, table }, now) ?? reviewExpired();
  if (record.fileDigest !== fileDigest) throw new RiskImportError(409, "The selected file no longer matches the reviewed preview.", "IMPORT_PREVIEW_CHANGED");
  previewRecords.delete(token as string);
  return record;
}

/** The live preview record of `token` for this scope, read without using it up (the error report at Review); else null. */
export function riskImportPreviewForReport(
  token: unknown,
  actorDocumentId: string,
  assessmentDocumentId: string,
  table: RiskImportTable,
  now: number = Date.now(),
): RiskImportRecord | null {
  return liveRecord(previewRecords, token, { actorDocumentId, assessmentDocumentId, table }, now);
}

/** Keeps a commit's outcome per row, bound as its preview was, and returns its resultToken (19-13's result record). */
export function issueRiskImportResult(input: Omit<RiskImportResultRecord, "expiresAt">, now: number = Date.now()): string {
  const scope = { actorDocumentId: input.actorDocumentId, assessmentDocumentId: input.assessmentDocumentId, table: input.table };
  makeRoom(resultRecords, scope, now);
  const record: RiskImportResultRecord = { ...input, expiresAt: now + RISK_IMPORT_RECORD_TTL_MS };
  const bytes = bytesOf(record.rows);
  fitBudget(bytes);
  const token = newToken(resultRecords);
  retainedBytes.set(record, bytes);
  resultRecords.set(token, record);
  return token;
}

/** The result record of `token` for this scope, or null when it is unknown, another's or expired. */
export function riskImportResultFor(
  token: unknown,
  actorDocumentId: string,
  assessmentDocumentId: string,
  table: RiskImportTable,
  now: number = Date.now(),
): RiskImportResultRecord | null {
  return liveRecord(resultRecords, token, { actorDocumentId, assessmentDocumentId, table }, now);
}

/**
 * Drift (D-23; T-18-25): the commit, under the assessment's lock, refuses with 409 RISK_IMPORT_DRIFTED and
 * `details.driftedRiskNumbers` when a row it would apply targets a risk that is gone, withdrawn or saved since the
 * preview (its `updatedAt`), or a control implementation that changed, went, or (for a create) appeared since.
 * Unchanged and rejected rows are never applied, so their risks' later saves are no drift.
 */
export function assertNoRiskImportDrift(
  record: { readonly table: RiskImportTable; readonly rows: readonly RiskImportRecordRow[] },
  current: Pick<RiskImportAssessment, "risks">,
): void {
  const risks = new Map(current.risks.map((risk) => [risk.documentId, risk]));
  const drifted = new Set<string>();
  for (const row of record.rows) {
    if ((row.state !== "update" && row.state !== "create") || row.riskId === null) continue;
    const risk = risks.get(row.riskId);
    const name = row.riskNumber ?? risk?.riskNumber ?? row.riskId;
    if (!risk || risk.withdrawn || risk.updatedAt !== row.riskUpdatedAt) {
      drifted.add(name);
      continue;
    }
    if (record.table !== "mitigation-controls" || row.controlId === null) continue;
    const implementation = risk.controls.find((entry) => entry.controlId === row.controlId);
    const moved = row.implementationId === null
      ? implementation !== undefined
      : !implementation || implementation.implementationId !== row.implementationId || implementation.updatedAt !== row.implementationUpdatedAt;
    if (moved) drifted.add(name);
  }
  if (drifted.size > 0) {
    throw new RiskImportError(409, "CSRM risk import targets changed after its preview.", "RISK_IMPORT_DRIFTED", { driftedRiskNumbers: [...drifted].sort() });
  }
}

// Templates (19-14's rules; 19-UI-SPEC §3.4) and error reports (19-14; D-32, D-11), per table.

/** A generated file: its name, its format and its bytes. */
export type RiskImportFile = { readonly fileName: string; readonly format: ImportFileFormat; readonly bytes: Buffer };

/** Each table's file slug: `{slug}-import-template`, and `{assessment number}-{slug}-import-issues`. */
const TABLE_SLUGS: Readonly<Record<RiskImportTable, string>> = Object.freeze({ risks: "risks", "mitigation-controls": "mitigation-controls" });

/** Each table's record noun, as the template's sentences name one (the JDL entity). */
const SINGULAR: Readonly<Record<RiskImportTable, string>> = Object.freeze({ risks: "Risk", "mitigation-controls": "Control Implementation" });

const TEMPLATE_NOTES_HEADER = ["Column", "Also accepted as", "Required", "Format and allowed values", "A blank cell"] as const;

/** 19-UI-SPEC §3.4's six rules, `{singular}` filled per table. */
function templateRules(singular: string): readonly string[] {
  return [
    "Yes/No columns accept Yes, No, Y, N, TRUE or FALSE.",
    `#CLEAR on its own empties an optional value when a row updates an existing ${singular}.`,
    "Row 2 is an example. CSRM skips it, so you can keep it or delete it.",
    "Columns CSRM doesn’t recognise are ignored, and the import tells you which.",
    "A cell showing an Excel error, such as #DIV/0!, imports as blank.",
    "Keep this file as an Excel workbook (.xlsx). Excel removes leading zeros (0042) and changes date-like text when it opens a CSV.",
  ];
}

/** What a blank cell does in a column: the key's own rule for the risks table, else Phase 19's. */
function blankCellNote(table: RiskImportTable, column: RiskImportColumnSpec): string {
  const singular = SINGULAR[table];
  if (column.required) return "Not allowed. A row without a value here isn’t imported.";
  if (table === "risks" && column.field === "riskNumber") return "A blank risk number creates a risk.";
  if (table === "risks" && column.field === "riskStatement") return `Keeps the current value when a row updates an existing ${singular}; a row that creates a ${singular} isn’t imported without it.`;
  const created = column.kind === "boolean" ? `a new ${singular} gets No` : `a new ${singular} leaves it empty`;
  return `Keeps the current value when a row updates an existing ${singular}; ${created}.`;
}

/** The example row's value of a column: the reserved key, the first allowed value or scale level, or example text. */
function exampleValue(column: RiskImportColumnSpec, spec: RiskImportSpec): string {
  if (column.field === spec.naturalKey) return spec.exampleKey;
  if (column.kind === "enum") return column.values?.[0] ?? "";
  if (column.kind === "boolean") return "Yes";
  if (column.kind === "likelihood") return "Rare";
  if (column.kind === "consequence") return "Insignificant";
  if (column.kind === "rating") return "Low";
  if (column.kind === "date") return "30/11/2026";
  return `Example ${column.label.toLocaleLowerCase("en-AU")}`;
}

/** The consequence areas' names in the published scale's descriptions (phase-18-risk-scales-and-rating-override.md). */
const CONSEQUENCE_AREAS = [
  ["financial", "Financial"], ["operational", "Operational"], ["regulatoryLegal", "Regulatory and legal"],
  ["reputational", "Reputational"], ["privacy", "Privacy"], ["safety", "Safety"],
] as const;

/** The Notes sheet's scale rows (D-23; the record's "The Published Scale"), from publishedRiskScale(), the one source. */
function scaleRows(): SheetCell[][] {
  const scale = publishedRiskScale();
  const text = (value: string): SheetCell => ({ kind: "text", value });
  const number = (value: number): SheetCell => ({ kind: "number", value });
  const blank = (count: number): SheetCell[] => Array.from({ length: count }, () => null);
  return [
    blank(5),
    [text("Likelihood"), text("Score"), text("Description"), ...blank(2)],
    ...scale.likelihoods.map((level) => [text(level.label), number(level.score), text(level.description), ...blank(2)]),
    blank(5),
    [text("Consequence"), text("Score"), text("Description"), ...blank(2)],
    ...scale.consequences.map((level) => [
      text(level.label),
      number(level.score),
      text(CONSEQUENCE_AREAS.map(([key, name]) => `${name}: ${level.descriptions[key]}`).join("\n")),
      ...blank(2),
    ]),
    blank(5),
    [text("Rating"), text("Score"), ...blank(3)],
    ...scale.bands.map((band) => [text(band.rating), text(`${band.minScore} to ${band.maxScore}`), ...blank(3)]),
  ];
}

/**
 * A table's import template (D-23; 19 D-31): the import labels in vocabulary order and one example row CSRM skips, every
 * cell a text cell (`@` in a workbook) through the writers' neutraliser; an XLSX names its first sheet for the table and
 * adds the Notes sheet: each column's rules, 19-UI-SPEC §3.4's six rules and, for the risks table, the published scale.
 * Not an export of records, so no event is written.
 */
export async function buildRiskImportTemplate(table: RiskImportTable, format: ImportFileFormat): Promise<RiskImportFile> {
  const spec = riskImportSpec(table);
  const header = spec.columns.map((column) => column.label);
  const example = spec.columns.map((column) => exampleValue(column, spec));
  const fileName = `${TABLE_SLUGS[table]}-import-template.${format}`;
  if (format === "csv") return { fileName, format, bytes: writeCsv({ header, rows: [example.map((value) => ({ kind: "text", value }))] }) };
  const text = (value: string): SheetCell => (value === "" ? null : { kind: "text", value });
  const notes: SheetCell[][] = [
    ...spec.columns.map((column) => [
      column.label,
      [column.field, ...(column.aliases ?? [])].join(", "),
      column.required ? "Required" : "Optional",
      column.format,
      blankCellNote(table, column),
    ].map(text)),
    TEMPLATE_NOTES_HEADER.map(() => null),
    ...templateRules(SINGULAR[table]).map((rule) => [text(rule), ...TEMPLATE_NOTES_HEADER.slice(1).map(() => null)]),
    ...(table === "risks" ? scaleRows() : []),
  ];
  const bytes = await writeWorkbook([
    { name: RISK_IMPORT_SHEET_NAMES[table], header, rows: [example.map(text)], widths: spec.columns.map((column) => (column.maxLength > 255 ? 48 : 24)) },
    { name: "Notes", header: [...TEMPLATE_NOTES_HEADER], rows: notes, widths: [30, 32, 12, 64, 64] },
  ]);
  return { fileName, format, bytes };
}

/** The suffix an xlsx error report adds to a cell it cuts (Phase 19's, the review amendment of 2026-10-17, BE1-02). */
const CUT_SUFFIX = " [cut: longer than Excel allows]";

function fitXlsxText(text: string): string {
  if (sanitizeSpreadsheetCell(text).length <= XLSX_CELL_MAX_LENGTH) return text;
  const mark = sanitizeSpreadsheetCell(text).length - text.length;
  let kept = text.slice(0, XLSX_CELL_MAX_LENGTH - mark - CUT_SUFFIX.length);
  if (/[\uD800-\uDBFF]$/u.test(kept)) kept = kept.slice(0, -1);
  return `${kept}${CUT_SUFFIX}`;
}

/** An uploaded cell as the writers take it: text without the neutraliser's mark (the writer adds it back), numbers as numbers. */
function reportCell(cell: ImportCell | undefined): SheetCell {
  if (cell === null || cell === undefined || cell === "") return null;
  if (typeof cell === "number") return { kind: "number", value: cell };
  if (typeof cell === "boolean") return { kind: "text", value: cell ? "TRUE" : "FALSE" };
  return { kind: "text", value: stripNeutraliserMark(cell) };
}

function csvCell(cell: SheetCell): CsvCell {
  if (cell === null) return null;
  if (cell.kind === "number") return { kind: "number", value: cell.value };
  if (cell.kind === "text") return { kind: "text", value: cell.value };
  return { kind: "date", isoDate: cell.value.toISOString().slice(0, 10) };
}

function invalidErrorReport(): never {
  throw new RiskImportError(400, "Choose the reviewed file again, with its review or its result.", "INVALID_IMPORT_ERROR_REPORT");
}

/** An assessment number as a file name's slug: lower case, every other character a hyphen. */
function fileSlug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "") || "assessment";
}

const ISSUES_HEADER_KEY = headerKey("Issues");
const DEFAULT_ISSUE = "This row can’t be imported as it is.";

/**
 * The error report (D-23; 19 D-32): rebuilt from the uploaded file and Strapi's own record of it for the same actor,
 * assessment and table, the preview record at Review (`previewDigest`) or the result record at Results (`resultToken`),
 * exactly one. The file must be the one the record holds (its SHA-256). It holds the header as typed, then every row
 * not imported, its cells as typed through the writers' neutraliser, and a last `Issues` column of `Row {n}: …`
 * messages joined by `; `; an earlier report's Issues column is replaced, never repeated. The format follows the
 * upload. Not an export of records, so no event is written.
 */
export async function buildRiskImportErrorReport(input: {
  readonly table: RiskImportTable;
  readonly actorDocumentId: string;
  readonly assessmentDocumentId: string;
  readonly assessmentNumber: string;
  readonly upload: { readonly bytes: Uint8Array; readonly fileName: string; readonly mimeType?: string | null };
  readonly previewDigest?: unknown;
  readonly resultToken?: unknown;
  readonly timeZone?: unknown;
  readonly now?: Date;
}): Promise<RiskImportFile & { readonly rowCount: number }> {
  const atReview = input.previewDigest !== undefined;
  if (atReview === (input.resultToken !== undefined)) invalidErrorReport();
  const token = atReview ? input.previewDigest : input.resultToken;
  if (typeof token !== "string" || !RECORD_TOKEN.test(token)) invalidErrorReport();
  let zone: ExportTimeZone;
  try {
    zone = parseExportTimeZone(input.timeZone);
  } catch {
    invalidErrorReport();
  }
  const scope = { actorDocumentId: input.actorDocumentId, assessmentDocumentId: input.assessmentDocumentId, table: input.table };
  const reported = new Map<number, readonly RiskImportIssue[]>();
  let fileDigest: string;
  if (atReview) {
    const record = riskImportPreviewForReport(token, scope.actorDocumentId, scope.assessmentDocumentId, scope.table) ?? reviewExpired();
    fileDigest = record.fileDigest;
    for (const row of record.rows) if (row.state === "rejected") reported.set(row.rowNumber, row.issues);
  } else {
    const record = liveRecord(resultRecords, token, scope, Date.now()) ?? reviewExpired();
    fileDigest = record.fileDigest;
    for (const row of record.rows) if (row.outcome === "rejected") reported.set(row.rowNumber, row.issues);
  }
  if (createHash("sha256").update(input.upload.bytes).digest("hex") !== fileDigest) {
    throw new RiskImportError(400, "The selected file doesn’t match the reviewed file.", "INVALID_IMPORT_FILE");
  }

  const file = await readImportFile({ bytes: input.upload.bytes, fileName: input.upload.fileName, mimeType: input.upload.mimeType ?? null, sheetName: RISK_IMPORT_SHEET_NAMES[input.table] });
  const rows = file.rows.filter((row) => reported.has(row.rowNumber));
  const width = Math.max(file.header.length, ...rows.map((row) => row.cells.length));
  const kept = Array.from({ length: width }, (_, index) => index).filter((index) => headerKey(file.header[index] ?? "") !== ISSUES_HEADER_KEY || index >= file.header.length);
  // The raw label: the writer marks a header once (Phase 19's BE1-05).
  const header = [...kept.map((index) => stripNeutraliserMark(file.header[index] ?? "")), "Issues"];
  const body = rows.map((row): SheetCell[] => {
    const issues = reported.get(row.rowNumber) ?? [];
    const messages = issues.length > 0 ? issues.map((issue) => issue.message) : [DEFAULT_ISSUE];
    return [...kept.map((index) => reportCell(row.cells[index])), { kind: "text", value: messages.map((message) => `Row ${row.rowNumber}: ${message}`).join("; ") }];
  });

  const format = file.format;
  const localDate = localCalendarDate(input.now ?? new Date(), zone.zone).iso;
  const fileName = exportFileName({ slug: `${fileSlug(input.assessmentNumber)}-${TABLE_SLUGS[input.table]}-import-issues`, localDate, format });
  const bytes = format === "csv"
    ? writeCsv({ header, rows: body.map((row) => row.map(csvCell)) })
    : await writeWorkbook([{
      name: `${RISK_IMPORT_SHEET_NAMES[input.table]} issues`,
      header: header.map(fitXlsxText),
      rows: body.map((row) => row.map((cell) => (cell !== null && cell.kind === "text" ? { kind: "text" as const, value: fitXlsxText(cell.value) } : cell))),
      widths: [...kept.map(() => 24), 80],
    }]);
  return { fileName, format, bytes, rowCount: rows.length };
}
