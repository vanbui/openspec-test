/*
 * Per-cell compare-and-set (Phase 18 D-14; docs/contract-gaps/phase-18-bulk-risk-changes-and-import.md "Per-Cell
 * Compare-and-Set"; research Answer 3). Each changed cell carries the value the editor changed it from, as a full value
 * normalised as stored (16-RESEARCH Pitfall 10, as `normaliseHistoryValue` reads values): text trimmed, blank text as
 * null, relations by documentId, dates as their `YYYY-MM-DD` calendar date. Only the bases sent are compared, so edits
 * to different cells of one risk merge; derived ratings are never sent as bases by the table and derive at apply time.
 * Pure: no Strapi, no service.
 */

/**
 * The fields compared by calendar date. The plan names `targetDate`, `treatmentResolveDate` and `exemptionReviewDate`
 * (a datetime the table edits as a date); the risk's and the control implementation's other date fields read the same
 * way, so a base sent for them compares as Phase 16's history records them.
 */
export const DATE_FIELDS: readonly string[] = Object.freeze([
  "targetDate",
  "treatmentResolveDate",
  "exemptionReviewDate",
  "identifiedDate",
  "closureDate",
  "riskCommunicationDate",
  "implementationDueDate",
  "implementedDate",
  "reviewDate",
]);

export type RiskBaseValue = string | number | boolean | null;

/** One stale cell: the base the editor sent and the value stored now, both normalised. */
export type RiskCellConflict = {
  readonly field: string;
  readonly base: RiskBaseValue;
  readonly current: RiskBaseValue;
};

const DATE_PREFIX = /^\d{4}-\d{2}-\d{2}/;

function isPlainRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value) && !(value instanceof Date);
}

/** A stable text for a value that is none of the stored kinds, so two such values compare by content. */
function stableText(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableText).join(",")}]`;
  if (isPlainRecord(value)) {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableText(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/**
 * A base or stored value as the comparison reads it: `undefined`, null and blank text as null; text trimmed; a relation
 * object as its `documentId`; for a field in DATE_FIELDS, a date or datetime as its `YYYY-MM-DD` calendar date; a
 * boolean or finite number as it is.
 */
export function normaliseBaseValue(value: unknown, field?: string): RiskBaseValue {
  if (value === null || value === undefined) return null;
  const isDateField = field !== undefined && DATE_FIELDS.includes(field);
  if (value instanceof Date) {
    if (!Number.isFinite(value.getTime())) return null;
    const iso = value.toISOString();
    return isDateField ? iso.slice(0, 10) : iso;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "") return null;
    return isDateField && DATE_PREFIX.test(trimmed) ? trimmed.slice(0, 10) : trimmed;
  }
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (isPlainRecord(value) && typeof value.documentId === "string") return normaliseBaseValue(value.documentId);
  return `\u0000${stableText(value)}`;
}

/** Every field of `bases`, and only those, whose base differs from the stored value after normalising both. */
export function compareCellBases(input: {
  readonly current: Readonly<Record<string, unknown>>;
  readonly bases: Readonly<Record<string, unknown>>;
}): RiskCellConflict[] {
  const conflicts: RiskCellConflict[] = [];
  for (const field of Object.keys(input.bases)) {
    const base = normaliseBaseValue(input.bases[field], field);
    const current = normaliseBaseValue(Object.prototype.hasOwnProperty.call(input.current, field) ? input.current[field] : undefined, field);
    if (base !== current) conflicts.push({ field, base, current });
  }
  return conflicts;
}
