/*
 * The bulk change body (Phase 18 D-13; docs/contract-gaps/phase-18-bulk-risk-changes-and-import.md "The Bulk Change
 * Operation" and "Bounds"; research Answer 3), parsed closed before any database read:
 *
 *   { updates: [{ riskId, fields, bases? }], creates: [{ key, fields }], controls: [{ riskId | newRowKey, controlId, fields?, bases? }] }
 *
 * - The bounds refuse with 400 RISK_CHANGES_TOO_LARGE: at most 1,000 updates plus creates, 1,000 control entries per
 *   call and 50 per row (T-18-05). They are counted before any entry is read.
 * - A duplicate riskId or key, or a key outside 1 to 64 characters, is 400 RISK_CHANGES_INVALID with every such cell
 *   (the record's "Bounds" table, which wins over the plan's text where they differ).
 * - Any other shape error is 400 with no reason: an unknown top-level or entry key, an array that is not one, an id that
 *   is not a string of 1 to 64 characters, a field or base outside the writable fields, a control entry naming both or
 *   neither of riskId and newRowKey, or a newRowKey naming no create. A base may name a field the row does not change
 *   (the stage's rating and reason beside a changed likelihood; "Per-Cell Compare-and-Set").
 *
 * Values are not validated here: the bulk core runs the one closed parser per row. Pure: no Strapi, no service.
 */

export const RISK_CHANGES_MAX_ENTRIES = 1000;
export const RISK_CHANGES_MAX_CONTROLS_PER_ROW = 50;
export const RISK_CHANGES_MAX_CONTROLS = 1000;
export const RISK_CHANGES_KEY_MAX_LENGTH = 64;

/** The closed cell reasons of RISK_CHANGES_INVALID's `details.cells` (18-01's list; 17.1's and 17's executed names). */
export const RISK_CELL_REASONS = Object.freeze([
  "SCALE_VALUE_INVALID",
  "RATING_SCALE_VALUES_REQUIRED",
  "RATING_OVERRIDE_REASON_REQUIRED",
  "DATE_INVALID",
  "VALUE_REQUIRED",
  "VALUE_TOO_LONG",
  "VALUE_NOT_ALLOWED",
  "RECORD_NOT_FOUND",
  "OWNER_NOT_ELIGIBLE",
  "OWNER_IS_ASSIGNED_ANALYST",
  "EXECUTIVE_APPROVER_NOT_ELIGIBLE",
  "EXECUTIVE_APPROVER_NOT_NEEDED",
  "DECISION_FIELD_NOT_WRITABLE",
  "CONTROL_ALREADY_ON_RISK",
] as const);

export type RiskCellReason = typeof RISK_CELL_REASONS[number];

/** One invalid cell: its existing risk or new row, its field and its closed reason. */
export type RiskCellError = {
  readonly riskId?: string;
  readonly newRowKey?: string;
  readonly field: string;
  readonly reason: RiskCellReason;
};

export type RiskChangeValues = Readonly<Record<string, unknown>>;

export type RiskUpdateEntry = { readonly riskId: string; readonly fields: RiskChangeValues; readonly bases: RiskChangeValues };
export type RiskCreateEntry = { readonly key: string; readonly fields: RiskChangeValues };
export type RiskControlTarget = { readonly kind: "risk"; readonly riskId: string } | { readonly kind: "new-row"; readonly newRowKey: string };
export type RiskControlEntry = {
  readonly target: RiskControlTarget;
  readonly controlId: string;
  readonly fields: RiskChangeValues;
  readonly bases: RiskChangeValues;
};

export type ParsedRiskChanges = {
  readonly updates: RiskUpdateEntry[];
  readonly creates: RiskCreateEntry[];
  readonly controls: RiskControlEntry[];
};

export type RiskChangesBodyReason = "RISK_CHANGES_TOO_LARGE" | "RISK_CHANGES_INVALID";

export class RiskChangesBodyError extends Error {
  readonly status = 400;
  readonly reason: RiskChangesBodyReason | null;
  readonly cells: RiskCellError[];

  constructor(message: string, reason: RiskChangesBodyReason | null = null, cells: RiskCellError[] = []) {
    super(message);
    this.name = "RiskChangesBodyError";
    this.reason = reason;
    this.cells = cells;
  }
}

export type RiskChangesBodyOptions = {
  /** The analyst's writable risk fields (`RISK_WRITABLE_FIELDS`, with the two override reasons). */
  readonly writableFields: readonly string[];
  /** A control implementation's writable fields. */
  readonly controlFields: readonly string[];
};

const SHAPE_INVALID = "CSRM risk changes are invalid.";
const TOO_LARGE = "CSRM risk changes are too large.";
const CELLS_INVALID = "CSRM risk changes have invalid cells.";
const BODY_KEYS = ["updates", "creates", "controls"] as const;

function isPlainRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function shapeError(): never {
  throw new RiskChangesBodyError(SHAPE_INVALID);
}

function onlyKeys(record: Readonly<Record<string, unknown>>, allowed: readonly string[]): void {
  for (const key of Object.keys(record)) if (!allowed.includes(key)) shapeError();
}

function idOf(value: unknown): string {
  if (typeof value !== "string" || value.length === 0 || value.length > RISK_CHANGES_KEY_MAX_LENGTH) shapeError();
  return value;
}

function valuesOf(value: unknown, allowed: ReadonlySet<string>, optional: boolean): RiskChangeValues {
  if (value === undefined && optional) return {};
  if (!isPlainRecord(value)) shapeError();
  const values: Record<string, unknown> = {};
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) shapeError();
    values[key] = value[key];
  }
  return values;
}

function arrayOf(body: Readonly<Record<string, unknown>>, key: string): unknown[] {
  const value = body[key];
  if (value === undefined) return [];
  if (!Array.isArray(value)) shapeError();
  return value;
}

/** The bulk body, parsed closed and bounded (see the module comment); throws RiskChangesBodyError. */
export function parseRiskChangesBody(body: unknown, options: RiskChangesBodyOptions): ParsedRiskChanges {
  if (!isPlainRecord(body)) shapeError();
  onlyKeys(body, BODY_KEYS);
  const rawUpdates = arrayOf(body, "updates");
  const rawCreates = arrayOf(body, "creates");
  const rawControls = arrayOf(body, "controls");
  if (rawUpdates.length + rawCreates.length > RISK_CHANGES_MAX_ENTRIES) throw new RiskChangesBodyError(TOO_LARGE, "RISK_CHANGES_TOO_LARGE");
  if (rawControls.length > RISK_CHANGES_MAX_CONTROLS) throw new RiskChangesBodyError(TOO_LARGE, "RISK_CHANGES_TOO_LARGE");

  const writable = new Set(options.writableFields);
  const controlFields = new Set(options.controlFields);

  const updates = rawUpdates.map((entry): RiskUpdateEntry => {
    if (!isPlainRecord(entry)) shapeError();
    onlyKeys(entry, ["riskId", "fields", "bases"]);
    return { riskId: idOf(entry.riskId), fields: valuesOf(entry.fields, writable, false), bases: valuesOf(entry.bases, writable, true) };
  });

  const creates = rawCreates.map((entry): RiskCreateEntry => {
    if (!isPlainRecord(entry)) shapeError();
    onlyKeys(entry, ["key", "fields"]);
    if (typeof entry.key !== "string") shapeError();
    return { key: entry.key, fields: valuesOf(entry.fields, writable, false) };
  });
  const createKeys = new Set(creates.map((entry) => entry.key));

  const controls = rawControls.map((entry): RiskControlEntry => {
    if (!isPlainRecord(entry)) shapeError();
    onlyKeys(entry, ["riskId", "newRowKey", "controlId", "fields", "bases"]);
    const hasRisk = entry.riskId !== undefined;
    const hasNewRow = entry.newRowKey !== undefined;
    if (hasRisk === hasNewRow) shapeError();
    let target: RiskControlTarget;
    if (hasRisk) target = { kind: "risk", riskId: idOf(entry.riskId) };
    else {
      if (typeof entry.newRowKey !== "string" || !createKeys.has(entry.newRowKey)) shapeError();
      target = { kind: "new-row", newRowKey: entry.newRowKey };
    }
    return { target, controlId: idOf(entry.controlId), fields: valuesOf(entry.fields, controlFields, true), bases: valuesOf(entry.bases, controlFields, true) };
  });

  const perRow = new Map<string, number>();
  for (const entry of controls) {
    const row = entry.target.kind === "risk" ? `risk:${entry.target.riskId}` : `new:${entry.target.newRowKey}`;
    const count = (perRow.get(row) ?? 0) + 1;
    if (count > RISK_CHANGES_MAX_CONTROLS_PER_ROW) throw new RiskChangesBodyError(TOO_LARGE, "RISK_CHANGES_TOO_LARGE");
    perRow.set(row, count);
  }

  const cells: RiskCellError[] = [];
  const seenRisks = new Set<string>();
  const reportedRisks = new Set<string>();
  for (const entry of updates) {
    if (seenRisks.has(entry.riskId) && !reportedRisks.has(entry.riskId)) {
      cells.push({ riskId: entry.riskId, field: "riskId", reason: "VALUE_NOT_ALLOWED" });
      reportedRisks.add(entry.riskId);
    }
    seenRisks.add(entry.riskId);
  }
  const seenKeys = new Set<string>();
  const reportedKeys = new Set<string>();
  for (const entry of creates) {
    if (entry.key.length === 0) cells.push({ newRowKey: entry.key, field: "key", reason: "VALUE_REQUIRED" });
    else if (entry.key.length > RISK_CHANGES_KEY_MAX_LENGTH) cells.push({ newRowKey: entry.key, field: "key", reason: "VALUE_TOO_LONG" });
    else if (seenKeys.has(entry.key) && !reportedKeys.has(entry.key)) {
      cells.push({ newRowKey: entry.key, field: "key", reason: "VALUE_NOT_ALLOWED" });
      reportedKeys.add(entry.key);
    }
    seenKeys.add(entry.key);
  }
  if (cells.length > 0) throw new RiskChangesBodyError(CELLS_INVALID, "RISK_CHANGES_INVALID", cells);

  return { updates, creates, controls };
}
