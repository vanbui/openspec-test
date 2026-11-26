/*
 * The risk table's views on the web (18-UI-SPEC §5.1, §5.2; D-08, D-09; X-10, X-59): the mirror of Strapi's one
 * filter-and-sort definition (apps/backend/src/csrm/risk-table/risk-table-view.ts, 18-02), the rows it reads, the
 * built-in views and the address grammar. The semantics are Strapi's line for line, so the view the analyst sees is the
 * view the export writes: every comparison is plain code-unit order after `normalize("NFC")` and `toLowerCase()`, with
 * no collator and no locale. A parity test over the backend's tests/fixtures/risk-table-parity.json holds them equal
 * (19 D-29). Pure and zod-free: the Risks page applies it on the server for the first render, and the grid loads it on
 * demand for every change after that, so the grid's first load carries none of it (E-1, E-6).
 *
 * A view never grants data (T-18-41): it only orders and narrows the rows the read returned, and every stored or
 * addressed definition reads fail safe (unknown keys, kinds and out-of-bound entries drop; the rest stands).
 */

import { DEFAULT_COLUMN_KEYS, formatTableDate, type RiskTableColumn, type RiskTableFacts, type RiskTableLookups, type RiskTableRow } from './risk-table-columns';
import { readServedScale, type ScaleKind, type ServedScale } from './risk-scale-domain';

export const RISK_TABLE_VIEW_SCHEMA_VERSION = 1;
export const RISK_TABLE_VIEW_KEY = 'assessment-risks';
export const RISK_TABLE_FILTER_KINDS = Object.freeze(['contains', 'oneOf', 'dateRange', 'isEmpty', 'present'] as const);
export type RiskTableFilterKind = typeof RISK_TABLE_FILTER_KINDS[number];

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
export const OFF_SCALE_TAG = '__off_scale__';

export type RiskTableCell = {
  readonly text: string | null;
  readonly sortKey: number | string | null;
  readonly date?: string;
  readonly tags?: readonly string[];
  readonly present?: boolean;
};

/** A risk as the view reads it: Strapi's RiskTableRow (18-02), so the parity fixture's rows read as they are. */
export type RiskTableViewRow = {
  readonly id: string;
  readonly riskNumber: string | null;
  readonly withdrawn: boolean;
  readonly values: Readonly<Record<string, RiskTableCell>>;
  readonly people: readonly string[];
};

export type RiskTableViewColumn = { readonly key: string; readonly width?: number };
export type RiskTableSortDirection = 'asc' | 'desc';
export type RiskTableSort = { readonly key: string; readonly direction: RiskTableSortDirection };
export type RiskTableDateRange = { readonly from?: string; readonly to?: string };
export type RiskTableFilter =
  | { readonly key: string; readonly kind: 'contains'; readonly value: string }
  | { readonly key: string; readonly kind: 'oneOf'; readonly value: readonly string[] }
  | { readonly key: string; readonly kind: 'dateRange'; readonly value: RiskTableDateRange }
  | { readonly key: string; readonly kind: 'isEmpty' }
  | { readonly key: string; readonly kind: 'present' };

export type RiskTableViewDefinition = {
  readonly schemaVersion: 1;
  readonly columns: readonly RiskTableViewColumn[];
  readonly sort: readonly RiskTableSort[];
  readonly filters: readonly RiskTableFilter[];
};

export type RiskTableShow = 'active' | 'withdrawn';

export type RiskTableViewInput = {
  readonly definition: RiskTableViewDefinition | null;
  readonly search?: string;
  readonly show: RiskTableShow;
};

/* ---- The filter-and-sort module: Strapi's, line for line ---- */

const EMPTY_CELL: RiskTableCell = { text: null, sortKey: null };

/** The one fold every comparison uses: NFC, then `toLowerCase()`. */
function fold(value: string): string {
  return value.normalize('NFC').toLowerCase();
}

function cellOf(row: RiskTableViewRow, key: string): RiskTableCell {
  return Object.prototype.hasOwnProperty.call(row.values, key) ? row.values[key]! : EMPTY_CELL;
}

function matchesFilter(row: RiskTableViewRow, filter: RiskTableFilter): boolean {
  const cell = cellOf(row, filter.key);
  switch (filter.kind) {
    case 'contains':
      return cell.text !== null && fold(cell.text).includes(fold(filter.value));
    case 'oneOf': {
      const candidates = cell.tags ?? (cell.text === null ? [] : [cell.text]);
      return candidates.some((candidate) => filter.value.includes(candidate));
    }
    case 'dateRange':
      if (typeof cell.date !== 'string') return false;
      if (filter.value.from !== undefined && cell.date < filter.value.from) return false;
      if (filter.value.to !== undefined && cell.date > filter.value.to) return false;
      return true;
    case 'isEmpty':
      return cell.text === null;
    case 'present':
      return cell.present === true;
  }
}

function matchesSearch(row: RiskTableViewRow, query: string): boolean {
  const texts = [row.riskNumber, cellOf(row, 'riskStatement').text, cellOf(row, 'riskCause').text, ...row.people];
  return texts.some((text) => typeof text === 'string' && fold(text).includes(query));
}

function compareText(left: string, right: string): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

/** One sort key: empties last, numbers before text, both whatever the direction; then the direction. */
function compareSortKeys(left: number | string | null, right: number | string | null, direction: RiskTableSortDirection): number {
  if (left === null || right === null) return left === right ? 0 : left === null ? 1 : -1;
  const leftNumber = typeof left === 'number';
  if (leftNumber !== (typeof right === 'number')) return leftNumber ? -1 : 1;
  const order = typeof left === 'number' ? left - (right as number) : compareText(fold(left), fold(right as string));
  const signed = direction === 'desc' ? -order : order;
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
  const withdrawn = input.show === 'withdrawn';
  const query = fold((input.search ?? '').trim());
  const filters = input.definition?.filters ?? [];
  const sort = input.definition?.sort ?? [];
  const kept = rows.filter((row) => row.withdrawn === withdrawn
    && (query === '' || matchesSearch(row, query))
    && filters.every((filter) => matchesFilter(row, filter)));
  return kept.sort((left, right) => {
    for (const key of sort) {
      const order = compareSortKeys(cellOf(left, key.key).sortKey, cellOf(right, key.key).sortKey, key.direction);
      if (order !== 0) return order;
    }
    return compareRiskNumbers(left, right);
  });
}

function isPlainRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

const CALENDAR_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== 'string') return false;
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
    if (!isPlainRecord(entry) || typeof entry.key !== 'string' || !offered.has(entry.key) || seen.has(entry.key)) continue;
    seen.add(entry.key);
    const width = entry.width;
    const validWidth = typeof width === 'number' && Number.isInteger(width) && width >= RISK_TABLE_COLUMN_WIDTH_MIN && width <= RISK_TABLE_COLUMN_WIDTH_MAX;
    columns.push(validWidth ? { key: entry.key, width } : { key: entry.key });
  }
  return columns;
}

function parseSort(raw: readonly unknown[], offered: ReadonlySet<string>): RiskTableSort[] {
  const sort: RiskTableSort[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    if (sort.length === RISK_TABLE_VIEW_MAX_SORT) break;
    if (!isPlainRecord(entry) || typeof entry.key !== 'string' || !offered.has(entry.key) || seen.has(entry.key)) continue;
    if (entry.direction !== 'asc' && entry.direction !== 'desc') continue;
    seen.add(entry.key);
    sort.push({ key: entry.key, direction: entry.direction });
  }
  return sort;
}

function parseFilter(entry: Readonly<Record<string, unknown>>, key: string): RiskTableFilter | null {
  const value = entry.value;
  switch (entry.kind) {
    case 'contains':
      return typeof value === 'string' && value.length >= 1 && value.length <= RISK_TABLE_CONTAINS_MAX_LENGTH ? { key, kind: 'contains', value } : null;
    case 'oneOf':
      return Array.isArray(value) && value.length >= 1 && value.length <= RISK_TABLE_ONE_OF_MAX_VALUES && value.every((item) => typeof item === 'string')
        ? { key, kind: 'oneOf', value: [...value] as string[] }
        : null;
    case 'dateRange': {
      if (!isPlainRecord(value)) return null;
      const from = value.from;
      const to = value.to;
      if ((from !== undefined && !isCalendarDate(from)) || (to !== undefined && !isCalendarDate(to)) || (from === undefined && to === undefined)) return null;
      return { key, kind: 'dateRange', value: { ...(from !== undefined ? { from } : {}), ...(to !== undefined ? { to } : {}) } };
    }
    case 'isEmpty':
      return { key, kind: 'isEmpty' };
    case 'present':
      return { key, kind: 'present' };
    default:
      return null;
  }
}

function parseFilters(raw: readonly unknown[], offered: ReadonlySet<string>): RiskTableFilter[] {
  const filters: RiskTableFilter[] = [];
  for (const entry of raw) {
    if (filters.length === RISK_TABLE_VIEW_MAX_FILTERS) break;
    if (!isPlainRecord(entry) || typeof entry.key !== 'string' || !offered.has(entry.key)) continue;
    const filter = parseFilter(entry, entry.key);
    if (filter) filters.push(filter);
  }
  return filters;
}

/**
 * A stored, sent or addressed view definition, read fail safe (T-18-03, T-18-41): every unknown, no-longer-offered or
 * out-of-bound entry dropped, or null for a non-object, an unknown `schemaVersion`, more than 16,384 serialised bytes, a
 * `columns`, `sort` or `filters` that is not an array, or no column left.
 */
export function parseViewDefinition(raw: unknown, offeredKeys: readonly string[]): RiskTableViewDefinition | null {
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

function canonicalFilter(filter: RiskTableFilter): Record<string, unknown> {
  switch (filter.kind) {
    case 'contains':
    case 'oneOf':
      return { key: filter.key, kind: filter.kind, value: filter.value };
    case 'dateRange':
      return {
        key: filter.key,
        kind: filter.kind,
        value: { ...(filter.value.from !== undefined ? { from: filter.value.from } : {}), ...(filter.value.to !== undefined ? { to: filter.value.to } : {}) },
      };
    default:
      return { key: filter.key, kind: filter.kind };
  }
}

/** The canonical definition Strapi stores: fixed key order, absent optional values omitted. */
export function canonicalViewDefinition(definition: RiskTableViewDefinition): RiskTableViewDefinition {
  return {
    schemaVersion: definition.schemaVersion,
    columns: definition.columns.map((column) => (column.width === undefined ? { key: column.key } : { key: column.key, width: column.width })),
    sort: definition.sort.map((entry) => ({ key: entry.key, direction: entry.direction })),
    filters: definition.filters.map(canonicalFilter) as unknown as RiskTableFilter[],
  };
}

/** The canonical serialisation: Strapi's, so a definition the web writes reads back as itself (the record's "On write, strict"). */
export function serialiseViewDefinition(definition: RiskTableViewDefinition): string {
  return JSON.stringify(canonicalViewDefinition(definition));
}

/* ---- The rows the view reads: Strapi's riskTableRowFromProjection (18-09's export), from the web's read ---- */

const SCALE_FIELDS: Readonly<Record<string, ScaleKind>> = Object.freeze({
  inherentLikelihood: 'likelihood',
  highestInherentConsequence: 'consequence',
  inherentRating: 'rating',
  residualLikelihood: 'likelihood',
  highestResidualConsequence: 'consequence',
  residualRating: 'rating',
});
const PEOPLE_FIELDS: readonly string[] = Object.freeze(['riskOwner', 'treatmentOwner', 'executiveApprover']);
const RECORD_FIELDS: readonly string[] = Object.freeze(['riskType', 'informationSystemImpacted', 'informationAssetImpacted']);
const DATE_FIELDS: readonly string[] = Object.freeze(['targetDate', 'treatmentResolveDate', 'identifiedDate', 'closureDate', 'exemptionReviewDate', 'riskCommunicationDate']);
const TEXT_FIELDS: readonly string[] = Object.freeze([
  'riskStatement', 'riskCategory', 'treatmentAction', 'treatmentPlan', 'treatmentStatus', 'dataClassification', 'issueStatement',
  'riskSubCategory', 'riskCause', 'potentialImpact', 'inherentRatingRationale', 'inherentRatingOverrideReason', 'residualRatingRationale',
  'residualRatingOverrideReason', 'controlEffectiveness', 'riskVelocity', 'escalationDetails', 'comments',
]);
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})/;
const ABSENT: RiskTableCell = Object.freeze({ text: null, sortKey: null, present: false });

/** 17.1 §1's decision states and Phase 16's risk states, as the export's vocabulary reads them. */
export const DECISION_STATE_LABELS: Readonly<Record<string, string>> = Object.freeze({
  'awaiting-owner': 'Awaiting risk owner',
  'awaiting-executive': 'Awaiting executive approver',
  decided: 'Decided',
});
export const RISK_STATE_LABELS: Readonly<Record<string, string>> = Object.freeze({ open: 'Open', withdrawn: 'Withdrawn' });

function textCell(value: unknown): RiskTableCell {
  if (typeof value !== 'string' || value.trim() === '') return EMPTY_CELL;
  return { text: value, sortKey: value };
}

function scaleCell(scale: ServedScale | null, kind: ScaleKind, value: unknown): RiskTableCell {
  if (typeof value !== 'string' || value.trim() === '') return EMPTY_CELL;
  const reading = scale ? readServedScale(scale, kind, value) : { state: 'off-scale' as const, raw: value };
  if (reading.state === 'empty') return EMPTY_CELL;
  if (reading.state === 'on-scale') return { text: reading.label, sortKey: reading.score, tags: [reading.label] };
  return { text: reading.raw, sortKey: reading.raw, tags: [OFF_SCALE_TAG] };
}

function dateCell(value: unknown): RiskTableCell {
  const match = typeof value === 'string' ? ISO_DATE.exec(value) : null;
  if (!match) return EMPTY_CELL;
  const iso = `${match[1]}-${match[2]}-${match[3]}`;
  return { text: `${match[3]}/${match[2]}/${match[1]}`, sortKey: iso, date: iso };
}

function relationId(value: unknown): string | null {
  if (typeof value === 'string' && value !== '') return value;
  if (isPlainRecord(value) && typeof value.documentId === 'string' && value.documentId !== '') return value.documentId;
  return null;
}

function namedCell(names: Readonly<Record<string, string>> | undefined, value: unknown): RiskTableCell {
  const id = relationId(value);
  const name = id !== null && names && Object.prototype.hasOwnProperty.call(names, id) ? names[id] : null;
  return name ? { text: name, sortKey: name } : EMPTY_CELL;
}

function countCell(count: number | undefined): RiskTableCell {
  return typeof count === 'number' && Number.isSafeInteger(count) && count > 0 ? { text: String(count), sortKey: count, present: true } : ABSENT;
}

type ControlSummary = { controlNumber?: string | null; title?: string | null };

function controlsCell(value: unknown): RiskTableCell {
  const controls = Array.isArray(value) ? (value as ControlSummary[]) : [];
  const names = controls.map((control) => [control.controlNumber, control.title].filter((part): part is string => typeof part === 'string' && part !== '').join(' · ')).filter((name) => name !== '');
  return controls.length > 0 ? { text: names.length > 0 ? names.join('; ') : null, sortKey: controls.length, present: true } : ABSENT;
}

const own = <T,>(record: Readonly<Record<string, T>> | null | undefined, key: string): T | undefined =>
  record && Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined;

export type RiskTableRowContext = {
  /** The scale in use (D-20): levels and ratings read through it, a value off it tagged OFF_SCALE_TAG. */
  scale: ServedScale | null;
  /** The display names the read serves beside the rows: people and linked records by documentId. */
  lookups?: RiskTableLookups;
  /** The computed columns' facts (18-12): contest counts and undecided responses by risk. */
  facts?: RiskTableFacts;
};

/**
 * One risk of the analyst (or participant) read as the view reads it, every column from the source Strapi's export
 * reads (18-09's riskTableRowFromProjection): scale levels and ratings through the served scale, people and linked
 * records by the names the read serves, the computed columns' `present` markers, and the people the search reads. An
 * unsaved new row has no risk number, so it orders last.
 */
export function riskTableRowFromRisk(risk: RiskTableRow, context: RiskTableRowContext): RiskTableViewRow {
  const record = risk as unknown as Readonly<Record<string, unknown>>;
  const { scale, lookups = {}, facts = {} } = context;
  const values: Record<string, RiskTableCell> = {};
  for (const [key, kind] of Object.entries(SCALE_FIELDS)) values[key] = scaleCell(scale, kind, record[key]);
  for (const key of PEOPLE_FIELDS) values[key] = namedCell(lookups.people, record[key]);
  for (const key of RECORD_FIELDS) values[key] = namedCell(lookups.records, record[key]);
  for (const key of DATE_FIELDS) values[key] = dateCell(record[key]);
  for (const key of TEXT_FIELDS) values[key] = textCell(record[key]);
  values.isExempted = typeof record.isExempted === 'boolean' ? { text: record.isExempted ? 'Yes' : 'No', sortKey: record.isExempted ? 'Yes' : 'No' } : EMPTY_CELL;
  const riskNumber = typeof record.riskNumber === 'string' && record.riskNumber !== 'New' ? record.riskNumber : null;
  values.riskNumber = textCell(riskNumber);
  values.mitigationControls = controlsCell(record.controlImplementations);
  const decision = typeof record.acceptanceState === 'string' && record.acceptanceState !== '' ? record.acceptanceState : null;
  const decisionLabel = decision === null ? null : own(DECISION_STATE_LABELS, decision) ?? decision;
  values.decision = decisionLabel === null ? EMPTY_CELL : { text: decisionLabel, sortKey: decisionLabel, tags: [decision as string] };
  const contest = own(facts.contestByRisk, risk.documentId);
  values.contestPoints = countCell(contest ? contest.open + contest.answered : 0);
  values.responsesAwaitingDecision = countCell(own(facts.responsesAwaitingByRisk ?? undefined, risk.documentId) ?? 0);
  const provenance = record.aiProvenance as { outstanding?: number } | null | undefined;
  values.aiValuesToConfirm = countCell(provenance?.outstanding);
  const offScale = Object.keys(SCALE_FIELDS).some((key) => values[key]!.tags?.[0] === OFF_SCALE_TAG);
  values.notOnScale = offScale ? { text: 'Yes', sortKey: 1, present: true } : ABSENT;
  const withdrawn = record.withdrawal !== null && record.withdrawal !== undefined;
  const state = withdrawn ? 'withdrawn' : 'open';
  values.status = { text: RISK_STATE_LABELS[state]!, sortKey: RISK_STATE_LABELS[state]!, tags: [state] };
  const people = [...new Set(PEOPLE_FIELDS.map((field) => values[field]?.text).filter((name): name is string => typeof name === 'string'))];
  return { id: risk.documentId, riskNumber, withdrawn, values, people };
}

/* ---- The built-in views (§5.2): read-only, in code ---- */

export type BuiltInViewKey = 'standard' | 'treatment-plan' | 'ratings-review' | 'owners-and-dates' | 'acceptance';

export type BuiltInView = { readonly key: BuiltInViewKey; readonly id: `builtin:${BuiltInViewKey}`; readonly name: string; readonly definition: RiskTableViewDefinition };

function builtIn(key: BuiltInViewKey, name: string, columns: readonly string[], sort: readonly RiskTableSort[]): BuiltInView {
  return { key, id: `builtin:${key}`, name, definition: { schemaVersion: 1, columns: columns.map((column) => ({ key: column })), sort, filters: [] } };
}

/**
 * §5.2's built-in views, each with `Risk number` first. Their columns are the table's keys; a key the grid does not
 * offer (an executive approver the analyst read does not serve yet) drops when the view is read, as any view's does.
 */
export const BUILT_IN_VIEWS: Readonly<Record<BuiltInViewKey, BuiltInView>> = Object.freeze({
  standard: builtIn('standard', 'Standard', DEFAULT_COLUMN_KEYS, [{ key: 'riskNumber', direction: 'asc' }]),
  'treatment-plan': builtIn('treatment-plan', 'Treatment plan', [
    'riskNumber', 'riskStatement', 'residualRating', 'treatmentAction', 'treatmentPlan', 'treatmentOwner', 'targetDate', 'treatmentResolveDate', 'treatmentStatus', 'mitigationControls',
  ], [{ key: 'residualRating', direction: 'desc' }]),
  'ratings-review': builtIn('ratings-review', 'Ratings review', [
    'riskNumber', 'riskStatement', 'inherentLikelihood', 'highestInherentConsequence', 'residualLikelihood', 'highestResidualConsequence',
    'inherentRating', 'residualRating', 'inherentRatingRationale', 'residualRatingRationale',
  ], [{ key: 'residualRating', direction: 'desc' }]),
  'owners-and-dates': builtIn('owners-and-dates', 'Owners and dates', [
    'riskNumber', 'riskStatement', 'riskOwner', 'executiveApprover', 'treatmentOwner', 'targetDate', 'treatmentResolveDate', 'treatmentStatus',
  ], [{ key: 'targetDate', direction: 'asc' }]),
  acceptance: builtIn('acceptance', 'Acceptance', [
    'riskNumber', 'riskStatement', 'residualRating', 'riskOwner', 'executiveApprover', 'treatmentAction', 'treatmentPlan', 'decision',
  ], [{ key: 'decision', direction: 'asc' }]),
});

export const STANDARD_VIEW_ID = BUILT_IN_VIEWS.standard.id;

/** A saved view as the web holds it (18-10's SavedView), its definition already read fail safe. */
export type SavedViewSummary = {
  readonly id: string;
  readonly name: string;
  readonly visibility: 'personal' | 'analysts';
  readonly owner: { readonly documentId: string; readonly displayName: string };
  readonly mine: boolean;
  readonly definition: RiskTableViewDefinition | null;
};

/** A served saved view (18-10's SavedView) as the table holds it, its definition read fail safe against the offered columns. */
export function savedViewSummary(view: {
  id: string;
  name: string;
  visibility: 'personal' | 'analysts';
  owner: { documentId: string; displayName: string };
  mine: boolean;
  definition: unknown;
}, offeredKeys: readonly string[]): SavedViewSummary {
  return {
    id: view.id,
    name: view.name,
    visibility: view.visibility,
    owner: { documentId: view.owner.documentId, displayName: view.owner.displayName },
    mine: view.mine,
    definition: view.definition ? parseViewDefinition(view.definition, offeredKeys) : null,
  };
}

/** A view the menu offers: a built-in or a saved one, with its definition read against the columns offered. */
export type ResolvedView = { readonly id: string; readonly name: string; readonly builtIn: boolean; readonly definition: RiskTableViewDefinition; readonly saved: SavedViewSummary | null };

/** The view an id names, read against the offered columns, or null when no such view is offered (a removed saved view). */
export function resolveView(id: string, views: readonly SavedViewSummary[], offeredKeys: readonly string[], options?: { readonly roundOpen?: boolean }): ResolvedView | null {
  const builtInKey = id.startsWith('builtin:') ? (id.slice('builtin:'.length) as BuiltInViewKey) : null;
  if (builtInKey !== null) {
    const view = own(BUILT_IN_VIEWS, builtInKey);
    const definition = view ? parseViewDefinition(view.definition, offeredKeys) : null;
    return view && definition ? withRoundView({ id: view.id, name: view.name, builtIn: true, definition, saved: null }, options?.roundOpen) : null;
  }
  const saved = views.find((view) => view.id === id);
  const definition = saved?.definition ? parseViewDefinition(saved.definition, offeredKeys) : null;
  return saved && definition ? { id: saved.id, name: saved.name, builtIn: false, definition, saved } : null;
}

/* ---- The address grammar (§5.1; X-10): q, show, view, sort, filter, and the cell, risk and changes links it keeps ---- */

/** The table's state the address holds, beside the view it names. */
export type RiskTableViewState = {
  /** `builtin:{key}` or a saved view's id. */
  readonly view: string;
  /** The working definition: the view's own, or the analyst's changes to it (`Modified`). */
  readonly definition: RiskTableViewDefinition;
  readonly search: string;
  readonly show: RiskTableShow;
};

export type RiskTableAddress = {
  /** Whether the address held any of the view's own parameters, or an arrival's `cell` or `changes` (18-17). */
  readonly addressed: boolean;
  readonly view: string | null;
  readonly search: string;
  readonly show: RiskTableShow;
  /** The address's sort and filters, or null where it names none (the view's own then apply). */
  readonly sort: readonly RiskTableSort[] | null;
  readonly filters: readonly RiskTableFilter[] | null;
  /** The cell, risk and changes links other plans open (18-15's `risk` opens a risk's sheet), kept as they came. */
  readonly keep: readonly (readonly [string, string])[];
};

const KEPT_PARAMETERS = ['cell', 'risk', 'changes'] as const;
const VIEW_ID = /^[A-Za-z0-9:_-]{1,255}$/;

function decodePart(part: string): string | null {
  try {
    return decodeURIComponent(part);
  } catch {
    return null;
  }
}

function filterFromAddress(entry: string, offered: ReadonlySet<string>): RiskTableFilter | null {
  const first = entry.indexOf(':');
  if (first < 1) return null;
  const key = entry.slice(0, first);
  const rest = entry.slice(first + 1);
  const second = rest.indexOf(':');
  const kind = second < 0 ? rest : rest.slice(0, second);
  const raw = second < 0 ? null : rest.slice(second + 1);
  if (!offered.has(key)) return null;
  const value = (() => {
    if (kind === 'contains') return raw === null ? undefined : decodePart(raw);
    // 18-REVIEW WD-10: a value the export and the saved-view write refuse (empty, or over 200 characters) is dropped here.
    if (kind === 'oneOf') return raw === null ? undefined : raw.split('|').map(decodePart).filter((item) => item === null || (item.length >= 1 && item.length <= RISK_TABLE_CONTAINS_MAX_LENGTH));
    if (kind === 'dateRange') {
      const [from, to, extra] = (raw ?? '').split('..');
      if (extra !== undefined) return undefined;
      return { ...(from ? { from } : {}), ...(to ? { to } : {}) };
    }
    return undefined;
  })();
  if (Array.isArray(value) && value.some((item) => item === null)) return null;
  return parseFilter(value === undefined ? { kind } : { kind, value }, key);
}

/**
 * The table's state in an address, read fail safe (T-18-41): unknown parameters, keys, kinds and directions drop, and
 * the rest stands. `sort` is `key:asc,key:desc`; each `filter` is `{key}:{kind}:{value}`, a `oneOf`'s values joined by
 * `|`, a `dateRange` as `{from}..{to}`, every value URI-encoded; an empty `sort` or `filter` names none.
 */
export function viewFromSearchParams(params: URLSearchParams | string, offeredKeys: readonly string[]): RiskTableAddress {
  const search = typeof params === 'string' ? new URLSearchParams(params) : params;
  const offered = new Set(offeredKeys);
  const view = search.get('view');
  const sortText = search.get('sort');
  const sort = sortText === null ? null : parseSort(sortText.split(',').filter(Boolean).map((entry) => {
    const [key, direction] = entry.split(':');
    return { key, direction };
  }), offered);
  const filterTexts = search.getAll('filter');
  const filters = filterTexts.length === 0 ? null : filterTexts.flatMap((entry) => {
    if (entry === '') return [];
    const filter = filterFromAddress(entry, offered);
    return filter ? [filter] : [];
  }).slice(0, RISK_TABLE_VIEW_MAX_FILTERS);
  const keep = KEPT_PARAMETERS.flatMap((name) => {
    const value = search.get(name);
    return value === null ? [] : [[name, value] as const];
  });
  return {
    // An arrival's `cell` or `changes` opens the view it names (18-17), so the last view used never hides its cell or rows.
    addressed: ['q', 'show', 'view', 'sort', 'filter', 'cell', 'changes'].some((name) => search.has(name)),
    view: view !== null && VIEW_ID.test(view) ? view : null,
    search: (search.get('q') ?? '').slice(0, RISK_TABLE_CONTAINS_MAX_LENGTH),
    show: search.get('show') === 'withdrawn' ? 'withdrawn' : 'active',
    sort,
    filters,
    keep,
  };
}

function sortText(sort: readonly RiskTableSort[]): string {
  return sort.map((entry) => `${entry.key}:${entry.direction}`).join(',');
}

function filterText(filter: RiskTableFilter): string {
  switch (filter.kind) {
    case 'contains': return `${filter.key}:contains:${encodeURIComponent(filter.value)}`;
    case 'oneOf': return `${filter.key}:oneOf:${filter.value.map(encodeURIComponent).join('|')}`;
    case 'dateRange': return `${filter.key}:dateRange:${filter.value.from ?? ''}..${filter.value.to ?? ''}`;
    default: return `${filter.key}:${filter.kind}`;
  }
}

/**
 * The address of a state: `q` and `show` when set, `view` unless Standard, and `sort` and `filter` only where they
 * differ from the view's own (an empty one names none), then the kept links. A reload of it opens the same set.
 */
export function searchParamsFromView(state: RiskTableViewState, base: RiskTableViewDefinition | null, keep: RiskTableAddress['keep'] = []): string {
  const params = new URLSearchParams();
  if (state.search.trim() !== '') params.set('q', state.search);
  if (state.show === 'withdrawn') params.set('show', 'withdrawn');
  if (state.view !== STANDARD_VIEW_ID) params.set('view', state.view);
  const own = base ?? BUILT_IN_VIEWS.standard.definition;
  if (sortText(state.definition.sort) !== sortText(own.sort)) params.set('sort', sortText(state.definition.sort));
  const filters = state.definition.filters.map(filterText);
  if (filters.join('\n') !== own.filters.map(filterText).join('\n')) {
    if (filters.length === 0) params.append('filter', '');
    for (const filter of filters) params.append('filter', filter);
  }
  for (const [name, value] of keep) params.set(name, value);
  return params.toString();
}

/**
 * The state an address opens: the view it names (or Standard), with the address's sort and filters over the view's own,
 * and `missing` when it named a view that is no longer offered (X4's `That view is no longer available. Showing
 * Standard.`).
 */
export function stateFromAddress(address: RiskTableAddress, views: readonly SavedViewSummary[], offeredKeys: readonly string[]): { state: RiskTableViewState; base: ResolvedView; missing: boolean } {
  const named = address.view === null ? null : resolveView(address.view, views, offeredKeys);
  const base = named ?? resolveView(STANDARD_VIEW_ID, views, offeredKeys)!;
  const definition = { ...base.definition, sort: address.sort ?? base.definition.sort, filters: address.filters ?? base.definition.filters };
  return { state: { view: base.id, definition, search: address.search, show: address.show }, base, missing: address.view !== null && named === null };
}

/**
 * §7.1 (18-18): while a response or acceptance round is open the Decision column joins the Standard view's default
 * columns, so the first render shows it and `Reset to view` keeps it; a saved or other built-in view keeps its own.
 */
export function withRoundDefaults<T extends { state: RiskTableViewState; base: ResolvedView }>(opened: T, roundOpen: boolean): T {
  if (!roundOpen || opened.base.id !== STANDARD_VIEW_ID) return opened;
  return { ...opened, base: { ...opened.base, definition: withDecision(opened.base.definition) }, state: { ...opened.state, definition: withDecision(opened.state.definition) } };
}

const withDecision = (definition: RiskTableViewDefinition): RiskTableViewDefinition => (definition.columns.some((column) => column.key === 'decision')
  ? definition
  : { ...definition, columns: [...definition.columns, { key: 'decision' }] });

/**
 * WR-02 (§7.1 :442): while a round is open, Standard holds the Decision column wherever the table resolves it: the views
 * menu, a deleted or missing view, the phone's View choice and a remembered view, as the page's first render does.
 */
export function withRoundView(view: ResolvedView, roundOpen: boolean | undefined): ResolvedView {
  return roundOpen && view.id === STANDARD_VIEW_ID ? { ...view, definition: withDecision(view.definition) } : view;
}

/** Whether the working definition differs from the view's own: its columns, widths, sort or filters (`Modified`). */
export function viewModified(definition: RiskTableViewDefinition, base: RiskTableViewDefinition): boolean {
  return serialiseViewDefinition(definition) !== serialiseViewDefinition(base);
}

/* ---- Changes to the working definition (the column menu, the chooser, the resize separator) ---- */

/** Sorts by one column, or with `add` adds it after the others (Shift: numbered secondary sorts), at most three. */
export function sortBy(definition: RiskTableViewDefinition, key: string, direction: RiskTableSortDirection, add: boolean): RiskTableViewDefinition {
  if (!add) return { ...definition, sort: [{ key, direction }] };
  const others = definition.sort.filter((entry) => entry.key !== key);
  const at = definition.sort.findIndex((entry) => entry.key === key);
  const sort = at < 0 ? [...others, { key, direction }] : definition.sort.map((entry) => (entry.key === key ? { key, direction } : entry));
  return { ...definition, sort: sort.slice(-RISK_TABLE_VIEW_MAX_SORT) };
}

/** A header's sort button: ascending first, then descending; Shift adds it to the sort (§5.1). */
export function toggleSort(definition: RiskTableViewDefinition, key: string, add: boolean): RiskTableViewDefinition {
  const current = definition.sort.find((entry) => entry.key === key);
  const direction: RiskTableSortDirection = current?.direction === 'asc' ? 'desc' : 'asc';
  return sortBy(definition, key, direction, add);
}

/** One filter per column: the new one replaces the column's, or null removes it. */
export function withFilter(definition: RiskTableViewDefinition, key: string, filter: RiskTableFilter | null): RiskTableViewDefinition {
  const others = definition.filters.filter((entry) => entry.key !== key);
  return { ...definition, filters: filter ? [...others, filter].slice(0, RISK_TABLE_VIEW_MAX_FILTERS) : others };
}

export function withoutFilters(definition: RiskTableViewDefinition): RiskTableViewDefinition {
  return { ...definition, filters: [] };
}

/** The columns shown, in order, with their widths kept; `Risk number` stays first and shown (D-07). */
export function withColumns(definition: RiskTableViewDefinition, order: readonly string[], visible: readonly string[]): RiskTableViewDefinition {
  const widths = new Map(definition.columns.map((column) => [column.key, column.width]));
  const shown = new Set(visible);
  const keys = ['riskNumber', ...order.filter((key) => key !== 'riskNumber' && shown.has(key))];
  return { ...definition, columns: keys.map((key) => (widths.get(key) === undefined ? { key } : { key, width: widths.get(key)! })) };
}

export function hideColumn(definition: RiskTableViewDefinition, key: string): RiskTableViewDefinition {
  if (key === 'riskNumber') return definition;
  return { ...definition, columns: definition.columns.filter((column) => column.key !== key) };
}

/** A column's width in pixels, clamped to X-61's `6rem` to `28rem`. */
export function clampWidth(width: number): number {
  return Math.min(RISK_TABLE_COLUMN_WIDTH_MAX, Math.max(RISK_TABLE_COLUMN_WIDTH_MIN, Math.round(width)));
}

export function withWidth(definition: RiskTableViewDefinition, key: string, width: number): RiskTableViewDefinition {
  return { ...definition, columns: definition.columns.map((column) => (column.key === key ? { key, width: clampWidth(width) } : column)) };
}

/* ---- What the toolbar shows: the chips and the checklist's values ---- */

export type FilterChip = { readonly key: string; readonly label: string };

function chipDate(iso: string): string {
  return formatTableDate(iso) ?? iso;
}

/** A filter in words, as its chip reads it: `{column header}: {value}` (§5.1), with X-3 dates. */
export function filterChipLabel(filter: RiskTableFilter, headerOf: (key: string) => string): string {
  const value = (() => {
    switch (filter.kind) {
      case 'oneOf':
        return filter.value.map((entry) => {
          if (entry === OFF_SCALE_TAG) return 'Not on the scale';
          if (filter.key === 'decision') return own(DECISION_STATE_LABELS, entry) ?? entry;
          if (filter.key === 'status') return own(RISK_STATE_LABELS, entry) ?? entry;
          return entry;
        }).join(', ');
      case 'contains':
        return `“${filter.value}”`;
      case 'dateRange':
        return [filter.value.from ? `From ${chipDate(filter.value.from)}` : null, filter.value.to ? `To ${chipDate(filter.value.to)}` : null].filter(Boolean).join(' ');
      case 'isEmpty':
        return 'Is empty';
      case 'present':
        return 'Yes';
    }
  })();
  return `${headerOf(filter.key)}: ${value}`;
}

export function filterChips(definition: RiskTableViewDefinition, columns: readonly Pick<RiskTableColumn, 'key' | 'header'>[]): FilterChip[] {
  const headers = new Map(columns.map((column) => [column.key, column.header]));
  return definition.filters.map((filter) => ({ key: filter.key, label: filterChipLabel(filter, (key) => headers.get(key) ?? key) }));
}

export type ChecklistOption = { readonly value: string; readonly label: string };

/**
 * The checklist a column's filter offers (§5.1): its closed vocabulary where it has one, else the values its rows hold,
 * scale values by score with `Not on the scale` last, everything else in code-unit order.
 */
export function checklistOptions(rows: readonly RiskTableViewRow[], key: string, vocabulary?: readonly string[]): ChecklistOption[] {
  const seen = new Map<string, number | string>();
  let offScale = false;
  for (const row of rows) {
    const cell = cellOf(row, key);
    const values = cell.tags ?? (cell.text === null ? [] : [cell.text]);
    for (const value of values) {
      if (value === OFF_SCALE_TAG) offScale = true;
      else if (!seen.has(value)) seen.set(value, cell.sortKey ?? value);
    }
  }
  if (key === 'decision') return Object.entries(DECISION_STATE_LABELS).map(([value, label]) => ({ value, label }));
  const listed = vocabulary
    ? vocabulary.map((value) => ({ value, label: value }))
    : [...seen.entries()].sort((left, right) => compareSortKeys(left[1], right[1], 'asc') || compareText(left[0], right[0])).map(([value]) => ({ value, label: value }));
  return offScale ? [...listed, { value: OFF_SCALE_TAG, label: 'Not on the scale' }] : listed;
}

/** The kind of filter a column's popover offers (§5.1), from its grid kind. */
export function filterKindOf(kind: RiskTableColumn['kind']): 'contains' | 'oneOf' | 'dateRange' | 'isEmpty' {
  if (kind === 'date') return 'dateRange';
  if (kind === 'text' || kind === 'longText' || kind === 'identifier') return 'contains';
  if (kind === 'controls') return 'isEmpty';
  return 'oneOf';
}

/** The view's presentation for the first render, computed where the rows are (the Risks page, on the server). */
export type RiskTableViewPresentation = {
  readonly state: RiskTableViewState;
  /** The view's own definition, against which `Modified` is read. */
  readonly base: RiskTableViewDefinition;
  readonly name: string;
  /** The ids of the rows the state shows, in order. */
  readonly order: readonly string[];
  readonly chips: readonly FilterChip[];
  readonly modified: boolean;
  /** The address named a view that is no longer offered: X4's line shows once. */
  readonly missing: boolean;
  readonly keep: RiskTableAddress['keep'];
  /** The address named a view, a sort, filters, a search, the show, a cell or the changed rows, so no remembered view replaces it. */
  readonly addressed: boolean;
  /** WR-02 (§7.1): a round is open, so every Standard the table resolves later holds the Decision column too. */
  readonly roundDefaults?: boolean;
};

/** The presentation of a state over the rows, for the server's first render and the grid's later ones alike. */
export function presentView(input: {
  rows: readonly RiskTableViewRow[];
  state: RiskTableViewState;
  base: ResolvedView;
  columns: readonly Pick<RiskTableColumn, 'key' | 'header'>[];
  missing?: boolean;
  keep?: RiskTableAddress['keep'];
  addressed?: boolean;
  roundDefaults?: boolean;
}): RiskTableViewPresentation {
  const { rows, state, base, columns } = input;
  return {
    state,
    base: base.definition,
    name: base.name,
    order: applyRiskTableView(rows, state).map((row) => row.id),
    chips: filterChips(state.definition, columns),
    modified: viewModified(state.definition, base.definition),
    missing: input.missing ?? false,
    keep: input.keep ?? [],
    addressed: input.addressed ?? false,
    ...(input.roundDefaults ? { roundDefaults: true } : {}),
  };
}
