/*
 * Phase 22 (D-12; docs/contract-gaps/phase-22-configuration-and-change-log.md "The change log"): the change log's
 * vocabularies, its value bound and the closed reading of a stored row. One writer (22-05's
 * `writeConfigurationChanges`) builds rows from these; every read reads each row here. The change log never hides a
 * row (the pilot's ruling P22-E1 item 2): a departed person's change reads under the row's `actorLabel` snapshot, and a
 * row this module cannot read is reported in its place with its problems (logged once by the caller), never shown
 * half-read and never dropped silently. No Strapi import.
 */

export const CHANGE_AREAS = Object.freeze([
  "configuration",
  "request-lists",
  "risk-types",
  "controls",
  "information-systems",
  "information-assets",
  "shared-views",
  "role-assignment",
] as const);
export type ChangeArea = (typeof CHANGE_AREAS)[number];

export const CHANGE_SUBJECT_TYPES = Object.freeze([
  "setting",
  "division",
  "business-unit",
  "risk-type",
  "control",
  "information-system",
  "information-asset",
  "shared-view",
  "user",
] as const);
export type ChangeSubjectType = (typeof CHANGE_SUBJECT_TYPES)[number];

export const CHANGE_ACTIONS = Object.freeze([
  "created",
  "updated",
  "renamed",
  "moved",
  "retired",
  "reinstated",
  "imported",
  "shared",
  "unshared",
  "sharing-restored",
  "transferred",
  "roles-changed",
  "deleted",
] as const);
export type ChangeAction = (typeof CHANGE_ACTIONS)[number];

export const CHANGE_ORIGINS = Object.freeze(["csrm", "identity-platform", "system"] as const);
export type ChangeOrigin = (typeof CHANGE_ORIGINS)[number];

export const CHANGE_SYSTEM_SOURCES = Object.freeze(["seed", "unattributed"] as const);
export type ChangeSystemSource = (typeof CHANGE_SYSTEM_SOURCES)[number];

export const CHANGE_VALUE_MAX_LENGTH = 1000;
export const CHANGES_SCHEMA_VERSION = 1;

const ELLIPSIS = "…";
const LIST_SEPARATOR = ", ";

export type ChangeValue = string | number | boolean | null | string[];
export type ChangeField = { field: string; before: ChangeValue; after: ChangeValue; truncated?: true };
export type ChangesEnvelope = { schemaVersion: 1; fields: ChangeField[] };

export type ChangeOperator = { id: number | string; name: string; email: string | null };
export type ChangedBy =
  | { kind: "person"; documentId: string | null; displayName: string }
  | { kind: "identity-platform"; operator: ChangeOperator }
  | { kind: "system"; source: ChangeSystemSource };

/**
 * What can make a stored row unreadable, in the order `readChangeRow` reports them (P22-E1 item 2). `subject` covers
 * `subjectRef` and `subjectLabel`; `changedBy` is a known origin without its facts (a `csrm` row with neither a live
 * actor nor a usable `actorLabel`, an `identity-platform` row without its operator, a `system` row without a known
 * source). An unknown origin reports `origin` alone.
 */
export const CHANGE_ROW_PROBLEMS = Object.freeze([
  "id",
  "createdAt",
  "area",
  "subjectType",
  "action",
  "origin",
  "subject",
  "reason",
  "batchId",
  "changes",
  "changedBy",
] as const);
export type ChangeRowProblem = (typeof CHANGE_ROW_PROBLEMS)[number];

/** A stored row read closed (22-12 adds `subjectExists` per page). */
export type ConfigurationChangeEntry = {
  id: string;
  createdAt: string;
  area: ChangeArea;
  subjectType: ChangeSubjectType;
  subjectRef: string;
  subjectLabel: string;
  action: ChangeAction;
  fields: ChangeField[];
  reason: string | null;
  changedBy: ChangedBy;
  batchId: string | null;
};

/** Text cut to at most `room` UTF-16 code units, never ending on half a surrogate pair. */
function cut(text: string, room: number): string {
  let end = Math.max(0, room);
  if (end > 0 && end < text.length) {
    const code = text.charCodeAt(end - 1);
    if (code >= 0xd800 && code <= 0xdbff) end -= 1;
  }
  return text.slice(0, end);
}

/**
 * A change value bounded to 1,000 characters: text longer than that ends with `…` at 1,000; a list whose items,
 * joined with `, `, exceed 1,000 keeps its leading items and ends with `…`. Numbers, booleans and null pass.
 */
export function boundChangeValue(value: ChangeValue): { value: ChangeValue; truncated: boolean } {
  if (typeof value === "string") {
    if (value.length <= CHANGE_VALUE_MAX_LENGTH) return { value, truncated: false };
    return { value: `${cut(value, CHANGE_VALUE_MAX_LENGTH - ELLIPSIS.length)}${ELLIPSIS}`, truncated: true };
  }
  if (Array.isArray(value)) {
    if (value.join(LIST_SEPARATOR).length <= CHANGE_VALUE_MAX_LENGTH) return { value: [...value], truncated: false };
    const kept: string[] = [];
    let used = 0;
    for (const item of value) {
      const separator = kept.length === 0 ? 0 : LIST_SEPARATOR.length;
      const room = CHANGE_VALUE_MAX_LENGTH - ELLIPSIS.length - used - separator;
      if (item.length <= room) {
        kept.push(item);
        used += separator + item.length;
        continue;
      }
      if (room > 0) kept.push(`${cut(item, room)}${ELLIPSIS}`);
      else if (kept.length > 0) kept[kept.length - 1] = `${kept[kept.length - 1]}${ELLIPSIS}`;
      else kept.push(ELLIPSIS);
      break;
    }
    return { value: kept, truncated: true };
  }
  return { value, truncated: false };
}

/** The stored `changes` envelope, each value bounded (`truncated: true` on a field when either value was cut). */
export function buildChangesEnvelope(fields: ReadonlyArray<{ field: string; before: ChangeValue; after: ChangeValue }>): ChangesEnvelope {
  return {
    schemaVersion: CHANGES_SCHEMA_VERSION,
    fields: fields.map((entry) => {
      const before = boundChangeValue(entry.before);
      const after = boundChangeValue(entry.after);
      return before.truncated || after.truncated
        ? { field: entry.field, before: before.value, after: after.value, truncated: true }
        : { field: entry.field, before: before.value, after: after.value };
    }),
  };
}

type Plain = Record<string, unknown>;

function isPlainObject(value: unknown): value is Plain {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function closedTo(record: Plain, allowed: readonly string[]): boolean {
  return Object.keys(record).every((key) => allowed.includes(key));
}

function isMember<T extends string>(values: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (values as readonly string[]).includes(value);
}

function isChangeValue(value: unknown): value is ChangeValue {
  if (value === null || typeof value === "string" || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function nonEmptyText(value: unknown): value is string {
  return typeof value === "string" && value !== "";
}

function readFields(changes: unknown): ChangeField[] | null {
  if (!isPlainObject(changes) || !closedTo(changes, ["schemaVersion", "fields"])) return null;
  if (changes.schemaVersion !== CHANGES_SCHEMA_VERSION || !Array.isArray(changes.fields)) return null;
  const fields: ChangeField[] = [];
  for (const entry of changes.fields as unknown[]) {
    if (!isPlainObject(entry) || !closedTo(entry, ["field", "before", "after", "truncated"])) return null;
    if (!nonEmptyText(entry.field) || !isChangeValue(entry.before) || !isChangeValue(entry.after)) return null;
    if (entry.truncated !== undefined && typeof entry.truncated !== "boolean") return null;
    const before = Array.isArray(entry.before) ? [...entry.before] : entry.before;
    const after = Array.isArray(entry.after) ? [...entry.after] : entry.after;
    fields.push(entry.truncated === true ? { field: entry.field, before, after, truncated: true } : { field: entry.field, before, after });
  }
  return fields;
}

function readInstant(value: unknown): string | null {
  const date = value instanceof Date ? value : typeof value === "string" ? new Date(value) : null;
  return date === null || Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function usableLabel(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

/**
 * Who made a stored change: the person (origin `csrm`, from the populated `actor`, or, when the actor link is gone, a
 * departed person with a null `documentId` under the row's `actorLabel` snapshot), the identity platform's operator
 * (`originDetail.operator`), or the system with its source. Null when the row does not carry its origin's facts.
 */
export function projectChangedBy(row: unknown): ChangedBy | null {
  if (!isPlainObject(row)) return null;
  const detail = isPlainObject(row.originDetail) ? row.originDetail : null;
  switch (row.origin) {
    case "csrm": {
      const actor = isPlainObject(row.actor) ? row.actor : null;
      if (actor !== null && nonEmptyText(actor.documentId) && typeof actor.displayName === "string") {
        return { kind: "person", documentId: actor.documentId, displayName: actor.displayName };
      }
      return usableLabel(row.actorLabel) ? { kind: "person", documentId: null, displayName: row.actorLabel } : null;
    }
    case "identity-platform": {
      const operator = detail !== null && isPlainObject(detail.operator) ? detail.operator : null;
      if (operator === null) return null;
      const id = operator.id;
      if (!((typeof id === "number" && Number.isFinite(id)) || nonEmptyText(id)) || typeof operator.name !== "string") return null;
      const email = operator.email === undefined || operator.email === null ? null : operator.email;
      if (email !== null && typeof email !== "string") return null;
      return { kind: "identity-platform", operator: { id, name: operator.name, email } };
    }
    case "system": {
      const source = detail === null ? undefined : detail.source;
      return isMember(CHANGE_SYSTEM_SOURCES, source) ? { kind: "system", source } : null;
    }
    default:
      return null;
  }
}

export type ChangeRowRead =
  | { readable: true; entry: ConfigurationChangeEntry }
  | { readable: false; id: string | null; createdAt: string | null; problems: ChangeRowProblem[] };

/**
 * A stored row read closed (P22-E1 item 2): either the whole entry, or the row's `documentId` and `createdAt` (each
 * null when unreadable) with every problem found, in `CHANGE_ROW_PROBLEMS` order. Never throws; anything that is not a
 * plain object reads as an empty row. The entry's `id` is the row's `documentId`.
 */
export function readChangeRow(row: unknown): ChangeRowRead {
  const record: Plain = isPlainObject(row) ? row : {};
  const id = nonEmptyText(record.documentId) ? record.documentId : null;
  const createdAt = readInstant(record.createdAt);
  const problems: ChangeRowProblem[] = [];
  if (id === null) problems.push("id");
  if (createdAt === null) problems.push("createdAt");
  const area = isMember(CHANGE_AREAS, record.area) ? record.area : null;
  if (area === null) problems.push("area");
  const subjectType = isMember(CHANGE_SUBJECT_TYPES, record.subjectType) ? record.subjectType : null;
  if (subjectType === null) problems.push("subjectType");
  const action = isMember(CHANGE_ACTIONS, record.action) ? record.action : null;
  if (action === null) problems.push("action");
  const originKnown = isMember(CHANGE_ORIGINS, record.origin);
  if (!originKnown) problems.push("origin");
  const subjectRef = typeof record.subjectRef === "string" ? record.subjectRef : null;
  const subjectLabel = typeof record.subjectLabel === "string" ? record.subjectLabel : null;
  if (subjectRef === null || subjectLabel === null) problems.push("subject");
  if (record.reason !== undefined && record.reason !== null && typeof record.reason !== "string") problems.push("reason");
  if (record.batchId !== undefined && record.batchId !== null && typeof record.batchId !== "string") problems.push("batchId");
  const fields = readFields(record.changes);
  if (fields === null) problems.push("changes");
  const changedBy = originKnown ? projectChangedBy(record) : null;
  if (originKnown && changedBy === null) problems.push("changedBy");
  if (
    problems.length > 0 ||
    id === null ||
    createdAt === null ||
    area === null ||
    subjectType === null ||
    action === null ||
    subjectRef === null ||
    subjectLabel === null ||
    fields === null ||
    changedBy === null
  ) {
    return { readable: false, id, createdAt, problems };
  }
  return {
    readable: true,
    entry: {
      id,
      createdAt,
      area,
      subjectType,
      subjectRef,
      subjectLabel,
      action,
      fields,
      reason: typeof record.reason === "string" ? record.reason : null,
      changedBy,
      batchId: typeof record.batchId === "string" ? record.batchId : null,
    },
  };
}

/** The whole entry, or null when the row is unreadable (for callers that need a whole entry; `readChangeRow` reports why). */
export function parseChangeRow(row: unknown): ConfigurationChangeEntry | null {
  const read = readChangeRow(row);
  return read.readable ? read.entry : null;
}
