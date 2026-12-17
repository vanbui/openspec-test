/*
 * The risk table's one filter-and-sort definition and its view-definition envelope (docs/contract-gaps/phase-18-saved-views.md,
 * "The View Definition"). CSRM's web table applies it in the browser and on the server, and Strapi applies it to the export and
 * checks saved views with it, so the view that an analyst sees is the view that the export writes. Every comparison is plain
 * code-unit order after `normalize("NFC")` and `toLowerCase()`: no collator and no locale, because Node and the browser must agree.
 * Pure: it imports nothing.
 *
 * - `show`: `active` keeps the rows not withdrawn; `withdrawn` keeps only withdrawn rows (Phase 16 D-08, X-27).
 * - `search`: trimmed and folded, a substring of the risk number, the statement's or the cause's text, or any person.
 * - Filters, all of which must match: `contains` (the folded text holds the folded value), `oneOf` (any of the cell's
 *   tags, else its text, equals a listed value; `OFF_SCALE_TAG` stands for a stored value not on the scale), `dateRange`
 *   (the cell's `YYYY-MM-DD` date within the inclusive bounds), `isEmpty` (a null text) and `present`.
 * - Sort keys apply in order: an empty key last in either direction, numbers before text in either direction (so a
 *   scale column orders by score and a value off the scale follows the scale), then the direction; ties by risk number
 *   ascending (a new row without one last), then by id.
 * - A stored definition reads fail safe: unknown or no-longer-offered keys, unknown kinds and out-of-bound entries drop
 *   and the rest stands; an unknown `schemaVersion`, more than 16,384 serialised bytes, or a definition left with no
 *   column, reads as no view.
 */

export const RISK_TABLE_VIEW_SCHEMA_VERSION = 1;
/* Phase 20 (20-10; D-23): the Risk register's views, whose filters and sort the register's own closed parser reads. */
export const RISK_TABLE_VIEW_KEYS = Object.freeze(["assessment-risks", "risk-register"] as const);
export type RiskTableViewKey = typeof RISK_TABLE_VIEW_KEYS[number];
export const RISK_TABLE_FILTER_KINDS = Object.freeze(["contains", "oneOf", "dateRange", "isEmpty", "present"] as const);

/** The record's bounds (18-01): 1 to 60 columns, 0 to 3 sort keys, 0 to 30 filters, 16,384 bytes serialised. */
export const RISK_TABLE_VIEW_MAX_BYTES = 16_384;
export const RISK_TABLE_VIEW_MAX_COLUMNS = 60;
export const RISK_TABLE_VIEW_MAX_SORT = 3;
export const RISK_TABLE_VIEW_MAX_FILTERS = 30;
export const RISK_TABLE_CONTAINS_MAX_LENGTH = 200;
export const RISK_TABLE_ONE_OF_MAX_VALUES = 50;
/** Column widths in pixels, X-61's `6rem` to `28rem`. */
export const RISK_TABLE_COLUMN_WIDTH_MIN = 96;
export const RISK_TABLE_COLUMN_WIDTH_MAX = 448;

/** The tag of a stored likelihood, consequence or rating that is not on the scale (D-21). */
export const OFF_SCALE_TAG = "__off_scale__";

export type RiskTableCell = {
  readonly text: string | null;
  readonly sortKey: number | string | null;
  readonly date?: string;
  readonly tags?: readonly string[];
  readonly present?: boolean;
};

export type RiskTableViewRow = {
  readonly id: string;
  readonly riskNumber: string | null;
  readonly withdrawn: boolean;
  readonly values: Readonly<Record<string, RiskTableCell>>;
  readonly people: readonly string[];
};

export type RiskTableViewColumn = { readonly key: string; readonly width?: number };
export type RiskTableSortDirection = "asc" | "desc";
export type RiskTableSort = { readonly key: string; readonly direction: RiskTableSortDirection };
export type RiskTableDateRange = { readonly from?: string; readonly to?: string };
export type RiskTableFilter =
  | { readonly key: string; readonly kind: "contains"; readonly value: string }
  | { readonly key: string; readonly kind: "oneOf"; readonly value: readonly string[] }
  | { readonly key: string; readonly kind: "dateRange"; readonly value: RiskTableDateRange }
  | { readonly key: string; readonly kind: "isEmpty" }
  | { readonly key: string; readonly kind: "present" };

export type RiskTableViewDefinition = {
  readonly schemaVersion: 1;
  readonly columns: readonly RiskTableViewColumn[];
  readonly sort: readonly RiskTableSort[];
  readonly filters: readonly RiskTableFilter[];
};

export type RiskTableShow = "active" | "withdrawn";

export type RiskTableViewInput = {
  readonly definition: RiskTableViewDefinition | null;
  readonly search?: string;
  readonly show: RiskTableShow;
};

const EMPTY_CELL: RiskTableCell = { text: null, sortKey: null };

/** The one fold every comparison uses: NFC, then `toLowerCase()`. */
function fold(value: string): string {
  return value.normalize("NFC").toLowerCase();
}

export function cellOf(row: RiskTableViewRow, key: string): RiskTableCell {
  return Object.prototype.hasOwnProperty.call(row.values, key) ? row.values[key]! : EMPTY_CELL;
}

function matchesFilter(row: RiskTableViewRow, filter: RiskTableFilter): boolean {
  const cell = cellOf(row, filter.key);
  switch (filter.kind) {
    case "contains":
      return cell.text !== null && fold(cell.text).includes(fold(filter.value));
    case "oneOf": {
      const candidates = cell.tags ?? (cell.text === null ? [] : [cell.text]);
      return candidates.some((candidate) => filter.value.includes(candidate));
    }
    case "dateRange":
      if (typeof cell.date !== "string") return false;
      if (filter.value.from !== undefined && cell.date < filter.value.from) return false;
      if (filter.value.to !== undefined && cell.date > filter.value.to) return false;
      return true;
    case "isEmpty":
      return cell.text === null;
    case "present":
      return cell.present === true;
  }
}

function matchesSearch(row: RiskTableViewRow, query: string): boolean {
  const texts = [row.riskNumber, cellOf(row, "riskStatement").text, cellOf(row, "riskCause").text, ...row.people];
  return texts.some((text) => typeof text === "string" && fold(text).includes(query));
}

export function compareText(left: string, right: string): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

/** One sort key: empties last, numbers before text, both whatever the direction; then the direction. */
export function compareSortKeys(left: number | string | null, right: number | string | null, direction: RiskTableSortDirection): number {
  if (left === null || right === null) return left === right ? 0 : left === null ? 1 : -1;
  const leftNumber = typeof left === "number";
  if (leftNumber !== (typeof right === "number")) return leftNumber ? -1 : 1;
  const order = typeof left === "number" ? left - (right as number) : compareText(fold(left), fold(right as string));
  const signed = direction === "desc" ? -order : order;
  return signed === 0 ? 0 : signed < 0 ? -1 : 1;
}

function compareRiskNumbers(left: RiskTableViewRow, right: RiskTableViewRow): number {
  if (left.riskNumber !== right.riskNumber) {
    if (left.riskNumber === null) return 1;
    if (right.riskNumber === null) return -1;
    return compareText(left.riskNumber, right.riskNumber);
  }
  return compareText(left.id, right.id);
}

/** The rows the table shows for a view, the search and the show, in order. The input is never changed. */
export function applyRiskTableView(rows: readonly RiskTableViewRow[], input: RiskTableViewInput): RiskTableViewRow[] {
  const withdrawn = input.show === "withdrawn";
  const query = fold((input.search ?? "").trim());
  const filters = input.definition?.filters ?? [];
  const sort = input.definition?.sort ?? [];
  const kept = rows.filter((row) => row.withdrawn === withdrawn
    && (query === "" || matchesSearch(row, query))
    && filters.every((filter) => matchesFilter(row, filter)));
  return kept.sort((left, right) => {
    for (const key of sort) {
      const order = compareSortKeys(cellOf(left, key.key).sortKey, cellOf(right, key.key).sortKey, key.direction);
      if (order !== 0) return order;
    }
    return compareRiskNumbers(left, right);
  });
}

export function isPlainRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

const CALENDAR_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = CALENDAR_DATE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]!;
  return day <= days;
}

function serialisedBytes(value: unknown): number | null {
  let text: string | undefined;
  try {
    text = JSON.stringify(value);
  } catch {
    return null;
  }
  return text === undefined ? null : new TextEncoder().encode(text).length;
}

function parseColumns(raw: readonly unknown[], offered: ReadonlySet<string>): RiskTableViewColumn[] {
  const columns: RiskTableViewColumn[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    if (columns.length === RISK_TABLE_VIEW_MAX_COLUMNS) break;
    if (!isPlainRecord(entry) || typeof entry.key !== "string" || !offered.has(entry.key) || seen.has(entry.key)) continue;
    seen.add(entry.key);
    const width = entry.width;
    const validWidth = typeof width === "number" && Number.isInteger(width) && width >= RISK_TABLE_COLUMN_WIDTH_MIN && width <= RISK_TABLE_COLUMN_WIDTH_MAX;
    columns.push(validWidth ? { key: entry.key, width } : { key: entry.key });
  }
  return columns;
}

export function parseSort(raw: readonly unknown[], offered: ReadonlySet<string>): RiskTableSort[] {
  const sort: RiskTableSort[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    if (sort.length === RISK_TABLE_VIEW_MAX_SORT) break;
    if (!isPlainRecord(entry) || typeof entry.key !== "string" || !offered.has(entry.key) || seen.has(entry.key)) continue;
    if (entry.direction !== "asc" && entry.direction !== "desc") continue;
    seen.add(entry.key);
    sort.push({ key: entry.key, direction: entry.direction });
  }
  return sort;
}

export function parseFilter(entry: Readonly<Record<string, unknown>>, key: string): RiskTableFilter | null {
  const value = entry.value;
  switch (entry.kind) {
    case "contains":
      return typeof value === "string" && value.length >= 1 && value.length <= RISK_TABLE_CONTAINS_MAX_LENGTH ? { key, kind: "contains", value } : null;
    case "oneOf":
      return Array.isArray(value) && value.length >= 1 && value.length <= RISK_TABLE_ONE_OF_MAX_VALUES && value.every((item) => typeof item === "string")
        ? { key, kind: "oneOf", value: [...value] as string[] }
        : null;
    case "dateRange": {
      if (!isPlainRecord(value)) return null;
      const from = value.from;
      const to = value.to;
      if ((from !== undefined && !isCalendarDate(from)) || (to !== undefined && !isCalendarDate(to)) || (from === undefined && to === undefined)) return null;
      return { key, kind: "dateRange", value: { ...(from !== undefined ? { from } : {}), ...(to !== undefined ? { to } : {}) } };
    }
    case "isEmpty":
      return { key, kind: "isEmpty" };
    case "present":
      return { key, kind: "present" };
    default:
      return null;
  }
}

function parseFilters(raw: readonly unknown[], offered: ReadonlySet<string>): RiskTableFilter[] {
  const filters: RiskTableFilter[] = [];
  for (const entry of raw) {
    if (filters.length === RISK_TABLE_VIEW_MAX_FILTERS) break;
    if (!isPlainRecord(entry) || typeof entry.key !== "string" || !offered.has(entry.key)) continue;
    const filter = parseFilter(entry, entry.key);
    if (filter) filters.push(filter);
  }
  return filters;
}

/**
 * A stored or sent view definition, read fail safe (T-18-03): the definition with every unknown, no-longer-offered or
 * out-of-bound entry dropped, or null for a non-object, an unknown `schemaVersion`, more than 16,384 serialised bytes,
 * a `columns`, `sort` or `filters` that is not an array, or no column left. A view never grants data: it only orders
 * and narrows the rows the read returned. A writer refuses a definition whose canonical serialisation differs from its
 * own (the record's "On write, strict").
 */
export function parseRiskTableViewDefinition(raw: unknown, offeredKeys: readonly string[]): RiskTableViewDefinition | null {
  if (!isPlainRecord(raw)) return null;
  const bytes = serialisedBytes(raw);
  if (bytes === null || bytes > RISK_TABLE_VIEW_MAX_BYTES) return null;
  if (raw.schemaVersion !== RISK_TABLE_VIEW_SCHEMA_VERSION) return null;
  if (!Array.isArray(raw.columns) || !Array.isArray(raw.sort) || !Array.isArray(raw.filters)) return null;
  const offered = new Set(offeredKeys);
  const columns = parseColumns(raw.columns, offered);
  if (columns.length === 0) return null;
  return { schemaVersion: RISK_TABLE_VIEW_SCHEMA_VERSION, columns, sort: parseSort(raw.sort, offered), filters: parseFilters(raw.filters, offered) };
}

/** The canonical definition: fixed key order, absent optional values omitted. */
export function canonicalRiskTableViewDefinition(definition: RiskTableViewDefinition): RiskTableViewDefinition {
  return {
    schemaVersion: definition.schemaVersion,
    columns: definition.columns.map((column) => (column.width === undefined ? { key: column.key } : { key: column.key, width: column.width })),
    sort: definition.sort.map((entry) => ({ key: entry.key, direction: entry.direction })),
    filters: definition.filters.map((filter): RiskTableFilter => {
      switch (filter.kind) {
        case "contains":
          return { key: filter.key, kind: filter.kind, value: filter.value };
        case "oneOf":
          return { key: filter.key, kind: filter.kind, value: filter.value };
        case "dateRange":
          return {
            key: filter.key,
            kind: filter.kind,
            value: { ...(filter.value.from !== undefined ? { from: filter.value.from } : {}), ...(filter.value.to !== undefined ? { to: filter.value.to } : {}) },
          };
        default:
          return { key: filter.key, kind: filter.kind };
      }
    }),
  };
}

/** The canonical serialisation. A definition that a writer sends must equal its own. */
export function serialiseRiskTableViewDefinition(definition: RiskTableViewDefinition): string {
  return JSON.stringify(canonicalRiskTableViewDefinition(definition));
}
