import type { SecurityEventLogger } from "../audit/security-event-log";
import { ExportQueryError } from "../exports/export-errors";
import type { ExportCellValue } from "../exports/export-views";
import { exportLabel, exportTableColumns, exportViewColumns, type ExportColumn } from "../exports/export-vocabulary";
import { runFixedTableExport, type ExportActor, type ExportFile, type ExportTable } from "../exports/run-export";
import { readScaleValue, type ScaleKind } from "../risk-scale";
import {
  applyRiskTableView,
  OFF_SCALE_TAG,
  parseRiskTableViewDefinition,
  RISK_TABLE_CONTAINS_MAX_LENGTH,
  RISK_TABLE_VIEW_MAX_COLUMNS,
  RISK_TABLE_VIEW_SCHEMA_VERSION,
  serialiseRiskTableViewDefinition,
  type RiskTableCell,
  type RiskTableFilter,
  type RiskTableViewRow,
  type RiskTableShow,
  type RiskTableViewDefinition,
} from "@idambox/risk-table-view";

/*
 * The risk table's current-view export (Phase 18 D-24; docs/contract-gaps/phase-18-bulk-risk-changes-and-import.md "The
 * Risk Table Export"; phase-19-exports-and-export-log.md, its Phase 18 amendment), through Phase 19's runFixedTableExport
 * unchanged: the analyst read's risks, the view's filters, sort, search and show applied by 18-02's one module (the one
 * the web table runs), the chosen columns in order. CSV holds the risks; XLSX the sheets Risks, Mitigation controls and
 * About this export. Phase 19's typed cells, neutraliser, row cap, file name and one export line apply unchanged.
 *
 * Every column names one source (F-W8), and this module loads nothing: 18-09's export operation reads the analyst
 * projection and loads the markers beside it.
 * - Each field column: the analyst risk detail's field of the same name (RISK_DETAIL_FIELDS, with the executive
 *   approver): scale levels and ratings through readScaleValue, a value off the scale tagged OFF_SCALE_TAG; people and
 *   linked records by the names the caller loads (`markers.people`, `markers.records`).
 * - `mitigationControls`: 18-06's `controlImplementations`, `{control number} · {title}` per control.
 * - `decision`: the risk's `acceptanceState` (17.1). `status`: its `withdrawal` (Phase 16).
 * - `contestPoints`: the risk's entry in the assessment's `ContestFacts.byRisk`, open and answered (`markers.contestByRisk`).
 * - `responsesAwaitingDecision`: the undecided response items on the risk, by loadResponseDecisionFacts's filter grouped
 *   by risk (`markers.undecidedResponsesByRisk`).
 * - `aiValuesToConfirm`: `aiProvenance.outstanding`. `notOnScale`: a stored likelihood, consequence or rating that
 *   readScaleValue reads as off the scale (D-21), as the grid counts it; a rating overridden without a reason is
 *   readiness's "Ratings follow the scale", not "Not on the scale" (18-REVIEW BI-05).
 *
 * Pure: no Strapi.
 */

/** A control implementation of a risk as the analyst read serves it (spec RiskControlSummary; 18-06). */
export type RiskControlSummary = {
  readonly documentId: string;
  readonly controlNumber: string | null;
  readonly title: string | null;
  readonly status: string | null;
};

/** One risk of the analyst read (spec AnalystRiskDetail), its relations by documentId. */
export type RiskTableProjection = Readonly<Record<string, unknown>> & {
  readonly documentId: string;
  readonly riskNumber: string | null;
  readonly withdrawal?: unknown;
  readonly acceptanceState?: string | null;
  readonly aiProvenance?: { readonly outstanding?: number } | null;
  readonly controlImplementations?: readonly RiskControlSummary[];
};

/** What the caller loads beside the analyst read, by risk or record documentId. */
export type RiskTableExportMarkers = {
  /** ContestFacts.byRisk (17.2), by riskId. */
  readonly contestByRisk: Readonly<Record<string, { readonly open: number; readonly answered: number }>>;
  /** The undecided response items per risk (loadResponseDecisionFacts's filter, grouped by risk). */
  readonly undecidedResponsesByRisk: Readonly<Record<string, number>>;
  /** The display names of the people the risks name. */
  readonly people: Readonly<Record<string, string>>;
  /** The names of the Risk Types, Information Systems and Information Assets the risks link. */
  readonly records: Readonly<Record<string, string>>;
};

export const RISK_TABLE_EXPORT_VIEW = "assessment-risks";
const FORMATS = ["csv", "xlsx"] as const;
const SHOWS: readonly RiskTableShow[] = ["active", "withdrawn"];
const BODY_KEYS: ReadonlySet<string> = new Set(["format", "timeZone", "columns", "sort", "filters", "show", "search", "viewName"]);
const VIEW_NAME_MAX_LENGTH = 100;
/** RiskTableExportRequest's bound on each oneOf value (execution ruling E-9): 1 to 200 characters, as `contains` is. */
const ONE_OF_VALUE_MAX_LENGTH = RISK_TABLE_CONTAINS_MAX_LENGTH;

/** The export's request, parsed closed. */
export type RiskTableExportBody = {
  readonly format: (typeof FORMATS)[number];
  readonly timeZone?: string;
  /** The chosen columns, in order. */
  readonly columns: readonly string[];
  /** The view's sort and filters (and the columns) in the saved-view definition's terms. */
  readonly definition: RiskTableViewDefinition;
  readonly show: RiskTableShow;
  readonly search?: string;
  readonly viewName?: string;
};

function isPlainRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function invalid(): never {
  throw new ExportQueryError();
}

/**
 * The body (D-24): `{ format, timeZone, columns, sort, filters, show, search?, viewName? }`, with 1 to 60 unique offered
 * columns and the sort and filters in the saved-view definition's terms, through 18-02's parser and refused rather than
 * dropped on write (its canonical form must be the body's own): 400 (ExportQueryError) for an unknown key, kind or column,
 * and for a oneOf value outside the contract's 1 to 200 characters, which 18-02's shared parser does not check (E-9).
 */
export function parseRiskTableExportBody(body: unknown, options: { readonly offeredKeys: readonly string[] }): RiskTableExportBody {
  if (!isPlainRecord(body) || Object.keys(body).some((key) => !BODY_KEYS.has(key))) invalid();
  const format = body.format;
  if (typeof format !== "string" || !(FORMATS as readonly string[]).includes(format)) invalid();
  if (body.timeZone !== undefined && typeof body.timeZone !== "string") invalid();
  const offered = new Set(options.offeredKeys);
  const columns = body.columns;
  if (!Array.isArray(columns) || columns.length < 1 || columns.length > RISK_TABLE_VIEW_MAX_COLUMNS) invalid();
  if (columns.some((key) => typeof key !== "string" || !offered.has(key)) || new Set(columns).size !== columns.length) invalid();
  if (!Array.isArray(body.sort) || !Array.isArray(body.filters)) invalid();
  const raw = { schemaVersion: RISK_TABLE_VIEW_SCHEMA_VERSION, columns: (columns as string[]).map((key) => ({ key })), sort: body.sort, filters: body.filters };
  const definition = parseRiskTableViewDefinition(raw, options.offeredKeys);
  if (!definition || serialiseRiskTableViewDefinition(definition) !== JSON.stringify(raw)) invalid();
  const valuesInBounds = definition.filters.every((filter) => filter.kind !== "oneOf"
    || filter.value.every((value) => value.length >= 1 && value.length <= ONE_OF_VALUE_MAX_LENGTH));
  if (!valuesInBounds) invalid();
  const show = body.show;
  if (typeof show !== "string" || !(SHOWS as readonly string[]).includes(show)) invalid();
  if (body.search !== undefined && (typeof body.search !== "string" || body.search.length > RISK_TABLE_CONTAINS_MAX_LENGTH)) invalid();
  const viewName = body.viewName;
  if (viewName !== undefined && (typeof viewName !== "string" || viewName.trim() === "" || viewName.length > VIEW_NAME_MAX_LENGTH)) invalid();
  return {
    format: format as RiskTableExportBody["format"],
    ...(typeof body.timeZone === "string" ? { timeZone: body.timeZone } : {}),
    columns: columns as string[],
    definition,
    show: show as RiskTableShow,
    ...(typeof body.search === "string" ? { search: body.search } : {}),
    ...(typeof viewName === "string" ? { viewName: viewName.trim() } : {}),
  };
}

const SCALE_FIELDS: Readonly<Record<string, ScaleKind>> = Object.freeze({
  inherentLikelihood: "likelihood",
  highestInherentConsequence: "consequence",
  inherentRating: "rating",
  residualLikelihood: "likelihood",
  highestResidualConsequence: "consequence",
  residualRating: "rating",
});
const PEOPLE_FIELDS: readonly string[] = Object.freeze(["riskOwner", "treatmentOwner", "executiveApprover"]);
const RECORD_FIELDS: readonly string[] = Object.freeze(["riskType", "informationSystemImpacted", "informationAssetImpacted"]);
const FLAG_FIELDS: readonly string[] = Object.freeze(["isExempted"]);
const COMPUTED: readonly string[] = Object.freeze(["riskNumber", "mitigationControls", "decision", "contestPoints", "responsesAwaitingDecision", "aiValuesToConfirm", "notOnScale", "status"]);

const EMPTY: RiskTableCell = Object.freeze({ text: null, sortKey: null });
const ABSENT: RiskTableCell = Object.freeze({ text: null, sortKey: null, present: false });
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})/;

function textCell(value: unknown): RiskTableCell {
  if (typeof value !== "string" || value.trim() === "") return EMPTY;
  return { text: value, sortKey: value };
}

function scaleCell(kind: ScaleKind, value: unknown): RiskTableCell {
  const reading = readScaleValue(kind, value);
  if (reading.state === "empty") return EMPTY;
  if (reading.state === "on-scale") return { text: reading.label, sortKey: reading.score, tags: [reading.label] };
  return { text: reading.raw, sortKey: reading.raw, tags: [OFF_SCALE_TAG] };
}

/** A calendar date (or a datetime's date): `dd/mm/yyyy` text, its ISO date as the sort key and the date filter's value. */
function dateCell(value: unknown): RiskTableCell {
  const match = typeof value === "string" ? ISO_DATE.exec(value) : null;
  if (!match) return EMPTY;
  const iso = `${match[1]}-${match[2]}-${match[3]}`;
  return { text: `${match[3]}/${match[2]}/${match[1]}`, sortKey: iso, date: iso };
}

function relationId(value: unknown): string | null {
  if (typeof value === "string" && value !== "") return value;
  if (isPlainRecord(value) && typeof value.documentId === "string" && value.documentId !== "") return value.documentId;
  return null;
}

function namedCell(names: Readonly<Record<string, string>>, value: unknown): RiskTableCell {
  const id = relationId(value);
  const name = id !== null && Object.prototype.hasOwnProperty.call(names, id) ? names[id] : null;
  return name ? { text: name, sortKey: name } : EMPTY;
}

function flagCell(value: unknown): RiskTableCell {
  return typeof value === "boolean" ? { text: value ? "Yes" : "No", sortKey: value ? "Yes" : "No" } : EMPTY;
}

function countCell(count: number | undefined): RiskTableCell {
  return typeof count === "number" && Number.isSafeInteger(count) && count > 0 ? { text: String(count), sortKey: count, present: true } : ABSENT;
}

function controlsCell(controls: readonly RiskControlSummary[]): RiskTableCell {
  const names = controls.map((control) => [control.controlNumber, control.title].filter((part): part is string => typeof part === "string" && part !== "").join(" · ")).filter((name) => name !== "");
  return controls.length > 0 ? { text: names.length > 0 ? names.join("; ") : null, sortKey: controls.length, present: true } : ABSENT;
}

function controlsOf(risk: RiskTableProjection): readonly RiskControlSummary[] {
  return Array.isArray(risk.controlImplementations) ? risk.controlImplementations : [];
}

/** 18-02's row of one risk of the analyst read, every column from its one named source (see the module comment). */
export function riskTableRowFromProjection(risk: RiskTableProjection, context: { readonly markers: RiskTableExportMarkers }): RiskTableViewRow {
  const { markers } = context;
  const withdrawn = risk.withdrawal !== null && risk.withdrawal !== undefined;
  const values: Record<string, RiskTableCell> = {};
  for (const column of exportViewColumns(RISK_TABLE_EXPORT_VIEW)) {
    const key = column.key;
    if (COMPUTED.includes(key)) continue;
    const value = risk[key];
    if (Object.prototype.hasOwnProperty.call(SCALE_FIELDS, key)) values[key] = scaleCell(SCALE_FIELDS[key], value);
    else if (PEOPLE_FIELDS.includes(key)) values[key] = namedCell(markers.people, value);
    else if (RECORD_FIELDS.includes(key)) values[key] = namedCell(markers.records, value);
    else if (FLAG_FIELDS.includes(key)) values[key] = flagCell(value);
    else if (column.type === "date") values[key] = dateCell(value);
    else values[key] = textCell(value);
  }
  values.riskNumber = textCell(risk.riskNumber);
  values.mitigationControls = controlsCell(controlsOf(risk));
  const decision = typeof risk.acceptanceState === "string" && risk.acceptanceState !== "" ? risk.acceptanceState : null;
  values.decision = decision === null ? EMPTY : { text: exportLabel("decisionState", decision), sortKey: exportLabel("decisionState", decision), tags: [decision] };
  const contest = Object.prototype.hasOwnProperty.call(markers.contestByRisk, risk.documentId) ? markers.contestByRisk[risk.documentId] : undefined;
  values.contestPoints = countCell(contest ? contest.open + contest.answered : 0);
  values.responsesAwaitingDecision = countCell(Object.prototype.hasOwnProperty.call(markers.undecidedResponsesByRisk, risk.documentId) ? markers.undecidedResponsesByRisk[risk.documentId] : 0);
  values.aiValuesToConfirm = countCell(risk.aiProvenance?.outstanding);
  const offScale = Object.entries(SCALE_FIELDS).some(([key, kind]) => readScaleValue(kind, risk[key]).state === "off-scale");
  values.notOnScale = offScale ? { text: "Yes", sortKey: 1, present: true } : ABSENT;
  const state = withdrawn ? "withdrawn" : "open";
  values.status = { text: exportLabel("riskState", state), sortKey: exportLabel("riskState", state), tags: [state] };
  const people = [...new Set(PEOPLE_FIELDS.map((field) => values[field]?.text).filter((name): name is string => typeof name === "string"))];
  return { id: risk.documentId, riskNumber: risk.riskNumber, withdrawn, values, people };
}

/** One cell of the view as its column's type writes it (Phase 19's typed cells). */
function exportValue(row: RiskTableViewRow, column: ExportColumn): ExportCellValue {
  const cell = Object.prototype.hasOwnProperty.call(row.values, column.key) ? row.values[column.key] : EMPTY;
  switch (column.type) {
    case "date":
    case "instant":
      return cell.date ?? null;
    case "number":
      return typeof cell.sortKey === "number" ? cell.sortKey : null;
    case "flag":
      if (cell.present !== undefined) return cell.present ? true : null;
      return cell.text === "Yes" ? true : cell.text === "No" ? false : null;
    default:
      return cell.text;
  }
}

function dayFirst(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

/** A filter in words, as its chip reads it: `{column header}: {value}` (18-UI-SPEC §5.1). */
function filterInWords(filter: RiskTableFilter, labelOf: (key: string) => string): string {
  const value = (() => {
    switch (filter.kind) {
      case "oneOf":
        return filter.value.map((entry) => {
          if (entry === OFF_SCALE_TAG) return "Not on the scale";
          if (filter.key === "decision") return exportLabel("decisionState", entry);
          if (filter.key === "status") return exportLabel("riskState", entry);
          return entry;
        }).join(", ");
      case "contains":
        return `“${filter.value}”`;
      case "dateRange":
        return [filter.value.from ? `From ${dayFirst(filter.value.from)}` : null, filter.value.to ? `To ${dayFirst(filter.value.to)}` : null].filter(Boolean).join(" ");
      case "isEmpty":
        return "Is empty";
      case "present":
        return "Yes";
    }
  })();
  return `${labelOf(filter.key)}: ${value}`;
}

/**
 * The About sheet's View (D-24): the view's name (`Unsaved view` without one), then its filters, search and show in
 * words, one per line. Phase 19's fixed-table About writes its heading as the View, and its pipeline is unchanged.
 */
function aboutView(body: RiskTableExportBody, labelOf: (key: string) => string): string {
  const lines = [body.viewName ?? "Unsaved view", ...body.definition.filters.map((filter) => filterInWords(filter, labelOf))];
  const search = body.search?.trim();
  if (search) lines.push(`Search: “${search}”`);
  lines.push(`${labelOf("status")}: ${exportLabel("riskState", body.show === "withdrawn" ? "withdrawn" : "open")}`);
  return lines.join("\n");
}

function fileSlug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "") || "assessment";
}

/**
 * Writes the view (D-24): applyRiskTableView over the analyst read's rows, then runFixedTableExport with the Risks table
 * (the chosen columns in order) and, in XLSX, the Mitigation controls of the exported risks, the file
 * `{assessment number}-risks-{local date}` and the About sheet naming the view. Withdrawn risks appear only with
 * `show: "withdrawn"`. Refusals are Phase 19's (the cap, a cell too long), each with its one export line.
 */
export async function buildRiskTableExport(input: {
  readonly assessment: { readonly documentId: string; readonly assessmentNumber: string };
  readonly risks: readonly RiskTableProjection[];
  readonly markers: RiskTableExportMarkers;
  readonly body: RiskTableExportBody;
  readonly actor: ExportActor;
  readonly now: Date;
  readonly log: SecurityEventLogger;
}): Promise<ExportFile> {
  const vocabulary = new Map(exportViewColumns(RISK_TABLE_EXPORT_VIEW).map((column) => [column.key, column]));
  const labelOf = (key: string): string => vocabulary.get(key)?.label ?? key;
  const byId = new Map(input.risks.map((risk) => [risk.documentId, risk]));
  const rows = applyRiskTableView(input.risks.map((risk) => riskTableRowFromProjection(risk, { markers: input.markers })), {
    definition: input.body.definition,
    show: input.body.show,
    ...(input.body.search !== undefined ? { search: input.body.search } : {}),
  });
  const chosen = input.body.columns.map((key) => vocabulary.get(key) ?? invalid());
  const slug = `${fileSlug(input.assessment.assessmentNumber)}-risks`;
  const risksTable: ExportTable = {
    key: "risks",
    heading: "Risks",
    slug,
    columns: chosen.map((column) => ({ key: column.key, label: column.label, type: column.type, ...(column.family ? { family: column.family } : {}) })),
    rows: rows.map((row) => Object.fromEntries(chosen.map((column) => [column.key, exportValue(row, column)]))),
  };
  const controls = exportTableColumns(RISK_TABLE_EXPORT_VIEW, "mitigation-controls");
  const controlsTable: ExportTable = {
    key: "mitigation-controls",
    heading: controls.heading,
    slug: `${fileSlug(input.assessment.assessmentNumber)}-mitigation-controls`,
    columns: controls.columns,
    rows: rows.flatMap((row) => controlsOf(byId.get(row.id) ?? { documentId: row.id, riskNumber: row.riskNumber }).map((control) => ({
      riskNumber: row.riskNumber,
      controlNumber: control.controlNumber,
      control: control.title,
      controlStatus: control.status,
    }))),
  };
  return runFixedTableExport({
    viewKey: RISK_TABLE_EXPORT_VIEW,
    slug,
    heading: aboutView(input.body, labelOf),
    tables: [risksTable, controlsTable],
    format: input.body.format,
    table: input.body.format === "csv" ? "risks" : undefined,
    timeZone: input.body.timeZone,
    actor: input.actor,
    now: input.now,
    log: input.log,
    subject: { kind: "risk-assessment", documentId: input.assessment.documentId },
  });
}
