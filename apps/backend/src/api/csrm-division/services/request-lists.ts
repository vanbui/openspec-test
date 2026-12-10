import { randomUUID } from "node:crypto";

import type { ConflictReason } from "../../../csrm/conflict-reasons";
import {
  findLabelClash,
  listLabelKey,
  movePosition,
  normaliseListLabel,
  reinstateDivisionCascade,
  retireDivisionCascade,
  LIST_LABEL_MAX_LENGTH,
  type BusinessUnitEntry,
  type DivisionEntry,
  type ListEntry,
} from "../../../csrm/configuration/request-lists";
import type { ChangeValue } from "../../../csrm/configuration/change-entry";
import { writeConfigurationChanges, type ChangeLogStrapi, type ConfigurationChangeInput } from "../../csrm-configuration-change/services/change-log";

/*
 * Phase 22 (22-10; D-19, D-12; 22-UI-SPEC §7 and orchestrator amendment 1; docs/contract-gaps/
 * phase-22-lists-risk-types-and-asset-owner.md): the Admin's two-level list, divisions and each division's business
 * units, and the request form's read of it. 22-02's pure module holds the rules (labels, clashes, positions, the
 * cascade, the request field rule); this service reads and writes the stored entries.
 *
 * Every act runs in one transaction, serialized in this process with the other list acts, with its division row locked
 * `forUpdate` (a unit act locks the unit's division; a new division locks every division row). The act and its change
 * rows (22-05's one writer) commit together or not at all. A list act never takes a request's lock, and a request write
 * reads the lists without any lock before its own request lock, so no lock cycle is possible (lane B, B-W7). Requests
 * store division and business unit as strings and are never rewritten here: a label is renamed only while no request
 * uses it (LIST_LABEL_IN_USE), counted inside the rename's transaction under the division lock.
 */

export const DIVISION_UID = "api::csrm-division.csrm-division";
export const BUSINESS_UNIT_UID = "api::csrm-business-unit.csrm-business-unit";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";

/** A business unit as the Admin reads it. */
export type RequestListBusinessUnit = {
  id: string;
  label: string;
  position: number;
  isActive: boolean;
  retiredWithDivision: boolean;
  usedOn: number;
};

/** A division as the Admin reads it, with its units. */
export type RequestListDivision = {
  id: string;
  label: string;
  position: number;
  isActive: boolean;
  usedOn: number;
  businessUnits: RequestListBusinessUnit[];
};

/** A division as the request form reads it. */
export type RequestFormDivision = {
  id: string;
  label: string;
  isActive: boolean;
  businessUnits: Array<{ id: string; label: string; isActive: boolean }>;
};

/** One problem with a refused list act (22-05's ConfigurationProblem shape and codes). */
export type RequestListProblem = { path: string; code: "required" | "too-long" | "not-allowed" | "not-integer" | "out-of-range" };

export type RequestListActor = { readonly documentId: string };

export const REQUEST_LIST_INVALID = "CSRM request list change is invalid.";
export const REQUEST_LIST_NOT_FOUND = "CSRM request list entry was not found.";
export const REQUEST_LIST_LABEL_TAKEN = "CSRM request list already holds this label.";
export const REQUEST_LIST_LABEL_IN_USE = "CSRM request list label is in use and cannot be renamed.";

/** A refused list act: its status, safe message, closed reason and details. */
export class RequestListError extends Error {
  readonly status: 400 | 404 | 409;
  readonly reason: ConflictReason | null;
  readonly details: { problems?: RequestListProblem[]; usedOn?: number };

  constructor(status: 400 | 404 | 409, message: string, reason: ConflictReason | null, details: { problems?: RequestListProblem[]; usedOn?: number } = {}) {
    super(message);
    this.name = "RequestListError";
    this.status = status;
    this.reason = reason;
    this.details = details;
  }
}

type RecordValue = Record<string, unknown>;

type RowQuery = {
  findOne: (query: RecordValue) => Promise<RecordValue | null>;
  findMany: (query: RecordValue) => Promise<RecordValue[]>;
};

type QueryBuilder = {
  select: (columns: string[]) => unknown;
  where: (where: RecordValue) => unknown;
  forUpdate: () => unknown;
  transacting: (trx: unknown) => unknown;
  execute: <T>() => Promise<T>;
};

type KnexQuery = PromiseLike<RecordValue[]> & {
  select: (columns: RecordValue) => KnexQuery;
  count: (alias: RecordValue) => KnexQuery;
  groupBy: (columns: string[]) => KnexQuery;
  transacting: (trx: unknown) => KnexQuery;
};

type ContentTypeMetadata = { tableName: string; attributes: Record<string, { columnName?: string } | undefined> };

export type RequestListsStrapi = ChangeLogStrapi & {
  db: ChangeLogStrapi["db"] & {
    transaction: <T>(work: (context: { trx: unknown }) => Promise<T>) => Promise<T>;
    queryBuilder: (uid: string) => QueryBuilder;
    connection: (table: string) => KnexQuery;
    metadata: { get: (uid: string) => ContentTypeMetadata };
  };
};

type DocumentService = {
  create: (query: { data: RecordValue }) => Promise<RecordValue>;
  update: (query: { documentId: string; data: RecordValue }) => Promise<RecordValue>;
};

/** A stored division with its units, as 22-02's rules read it (ids are documentIds), and its row id for the lock. */
type StoredDivision = DivisionEntry & { rowId: number };

function isPlainObject(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/* ---------------------------------------------------------------- reads */

function entryOf(row: RecordValue): { id: string; label: string; position: number; isActive: boolean } {
  return {
    id: String(row.documentId),
    label: typeof row.label === "string" ? row.label : "",
    position: Number.isInteger(row.position) ? row.position as number : Number(row.position ?? 0),
    // A stored null reads as active, as a Risk Type's does (22-09 decision 7).
    isActive: row.isActive !== false,
  };
}

/** Active entries by position (then id), then retired ones by label (then id): the order every read serves. */
function servedOrder<E extends { id: string; label: string; position: number; isActive: boolean }>(entries: readonly E[]): E[] {
  const byKey = (left: E, right: E) => {
    const a = listLabelKey(left.label);
    const b = listLabelKey(right.label);
    return a < b ? -1 : a > b ? 1 : left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
  };
  const active = entries.filter((entry) => entry.isActive).sort((left, right) => left.position - right.position || (left.id < right.id ? -1 : left.id > right.id ? 1 : 0));
  const retired = entries.filter((entry) => !entry.isActive).sort(byKey);
  return [...active, ...retired];
}

/** Every stored division with its units, in the served order; read inside the caller's transaction when it has one. */
async function loadDivisions(strapi: RequestListsStrapi): Promise<StoredDivision[]> {
  const divisionRows = await (strapi.db.query(DIVISION_UID) as RowQuery).findMany({ orderBy: { id: "asc" } });
  const unitRows = await (strapi.db.query(BUSINESS_UNIT_UID) as RowQuery).findMany({
    populate: { division: { select: ["documentId"] } },
    orderBy: { id: "asc" },
  });
  const unitsByDivision = new Map<string, BusinessUnitEntry[]>();
  for (const row of unitRows) {
    const owner = isPlainObject(row.division) && typeof row.division.documentId === "string" ? row.division.documentId : null;
    if (owner === null) continue;
    const unit: BusinessUnitEntry = { ...entryOf(row), retiredWithDivision: row.retiredWithDivision === true };
    unitsByDivision.set(owner, [...(unitsByDivision.get(owner) ?? []), unit]);
  }
  return servedOrder(divisionRows.map((row): StoredDivision => ({
    ...entryOf(row),
    rowId: Number(row.id),
    businessUnits: servedOrder(unitsByDivision.get(String(row.documentId)) ?? []),
  })));
}

type Usage = Map<string, { count: number; units: Map<string, number> }>;

/**
 * How many requests use each division and each business unit within its division, keyed by `listLabelKey` (trimmed,
 * inner whitespace collapsed, lower-cased), from one grouped read of the requests' two strings. Inside a transaction the
 * read is bound to it.
 */
async function requestUsage(strapi: RequestListsStrapi, trx?: unknown): Promise<Usage> {
  const metadata = strapi.db.metadata.get(REQUEST_UID);
  const divisionColumn = metadata.attributes.division?.columnName ?? "division";
  const unitColumn = metadata.attributes.businessUnit?.columnName ?? "business_unit";
  let query = strapi.db.connection(metadata.tableName)
    .select({ division: divisionColumn, businessUnit: unitColumn })
    .count({ uses: "*" })
    .groupBy([divisionColumn, unitColumn]);
  if (trx !== undefined) query = query.transacting(trx);
  const rows = await query;
  const usage: Usage = new Map();
  for (const row of rows) {
    if (typeof row.division !== "string" || row.division.trim() === "") continue;
    const uses = Number(row.uses);
    const key = listLabelKey(row.division);
    const entry = usage.get(key) ?? { count: 0, units: new Map<string, number>() };
    entry.count += uses;
    if (typeof row.businessUnit === "string" && row.businessUnit.trim() !== "") {
      const unitKey = listLabelKey(row.businessUnit);
      entry.units.set(unitKey, (entry.units.get(unitKey) ?? 0) + uses);
    }
    usage.set(key, entry);
  }
  return usage;
}

function divisionUsedOn(usage: Usage, label: string): number {
  return usage.get(listLabelKey(label))?.count ?? 0;
}

function unitUsedOn(usage: Usage, divisionLabel: string, unitLabel: string): number {
  return usage.get(listLabelKey(divisionLabel))?.units.get(listLabelKey(unitLabel)) ?? 0;
}

function adminView(division: StoredDivision, usage: Usage): RequestListDivision {
  return {
    id: division.id,
    label: division.label,
    position: division.position,
    isActive: division.isActive,
    usedOn: divisionUsedOn(usage, division.label),
    businessUnits: division.businessUnits.map((unit) => ({
      id: unit.id,
      label: unit.label,
      position: unit.position,
      isActive: unit.isActive,
      retiredWithDivision: unit.retiredWithDivision,
      usedOn: unitUsedOn(usage, division.label, unit.label),
    })),
  };
}

/** GET /api/v1/divisions: every division with its units, retired ones included, each with how many requests use it. */
export async function listRequestLists(strapi: RequestListsStrapi): Promise<RequestListDivision[]> {
  const [divisions, usage] = await Promise.all([loadDivisions(strapi), requestUsage(strapi)]);
  return divisions.map((division) => adminView(division, usage));
}

/** One division as the Admin reads it, after an act. */
async function readDivision(strapi: RequestListsStrapi, divisionId: string): Promise<RequestListDivision> {
  const [divisions, usage] = await Promise.all([loadDivisions(strapi), requestUsage(strapi)]);
  const division = divisions.find((entry) => entry.id === divisionId);
  if (division === undefined) throw new RequestListError(404, REQUEST_LIST_NOT_FOUND, null);
  return adminView(division, usage);
}

/**
 * The lists as 22-02's request field rule reads them, in the served order, retired entries included (the rule offers
 * only active ones). Read without any lock: a request create or update reads them before its own request lock.
 */
export async function requestFormLists(strapi: RequestListsStrapi): Promise<DivisionEntry[]> {
  return (await loadDivisions(strapi)).map((division) => ({
    id: division.id, label: division.label, position: division.position, isActive: division.isActive, businessUnits: division.businessUnits,
  }));
}

/** GET /api/v1/assessment_requests/form_metadata's data: each division and unit with whether it is active. */
export function requestFormMetadata(divisions: readonly DivisionEntry[]): { divisions: RequestFormDivision[] } {
  return {
    divisions: divisions.map((division) => ({
      id: division.id,
      label: division.label,
      isActive: division.isActive,
      businessUnits: division.businessUnits.map((unit) => ({ id: unit.id, label: unit.label, isActive: unit.isActive })),
    })),
  };
}

/* ---------------------------------------------------------------- bodies */

/** The closed `{ label }` body: any other key is not allowed; the label is required, at most 100 characters. */
function parseLabelBody(body: unknown): string {
  const record: RecordValue = isPlainObject(body) ? body : {};
  const problems: RequestListProblem[] = [];
  for (const name of Object.keys(record)) if (name !== "label") problems.push({ path: name, code: "not-allowed" });
  const label = normaliseListLabel(record.label);
  if (label === null) {
    const tooLong = typeof record.label === "string" && record.label.trim().replace(/\s+/g, " ").length > LIST_LABEL_MAX_LENGTH;
    problems.push({ path: "label", code: tooLong ? "too-long" : "required" });
  }
  if (problems.length > 0 || label === null) throw new RequestListError(400, REQUEST_LIST_INVALID, "CONFIGURATION_INVALID", { problems });
  return label;
}

function invalid(problems: RequestListProblem[]): RequestListError {
  return new RequestListError(400, REQUEST_LIST_INVALID, "CONFIGURATION_INVALID", { problems });
}

type UpdateBody = { kind: "label"; label: string } | { kind: "position"; position: number };

/**
 * The closed update body: exactly one of `{ label }` or `{ position }` (both or neither is refused at the body itself,
 * path ""); any other key is not allowed; a position is a non-negative integer (clamped to the end of the active list).
 */
function parseUpdateBody(body: unknown): UpdateBody {
  if (!isPlainObject(body)) throw invalid([{ path: "", code: "required" }]);
  const problems: RequestListProblem[] = [];
  for (const name of Object.keys(body)) if (name !== "label" && name !== "position") problems.push({ path: name, code: "not-allowed" });
  const hasLabel = Object.prototype.hasOwnProperty.call(body, "label");
  const hasPosition = Object.prototype.hasOwnProperty.call(body, "position");
  if (hasLabel && hasPosition) problems.push({ path: "", code: "not-allowed" });
  if (!hasLabel && !hasPosition) problems.push({ path: "", code: "required" });
  if (problems.length > 0) throw invalid(problems);
  if (hasLabel) return { kind: "label", label: parseLabelBody({ label: body.label }) };
  const position = body.position;
  if (typeof position !== "number" || !Number.isInteger(position)) throw invalid([{ path: "position", code: "not-integer" }]);
  if (position < 0) throw invalid([{ path: "position", code: "out-of-range" }]);
  return { kind: "position", position };
}

/** A retire or reinstate carries no body: `{}` or none; any key is not allowed. */
function parseEmptyBody(body: unknown): void {
  if (body === undefined || body === null) return;
  if (!isPlainObject(body)) throw invalid([{ path: "", code: "not-allowed" }]);
  const keys = Object.keys(body);
  if (keys.length > 0) throw invalid(keys.map((name) => ({ path: name, code: "not-allowed" as const })));
}

/* ---------------------------------------------------------------- the write discipline */

let queue: Promise<void> = Promise.resolve();

/** Runs one list act after every earlier one in this process has settled (each still locks its rows in the database). */
async function serialized<T>(action: () => Promise<T>): Promise<T> {
  const previous = queue;
  let release!: () => void;
  queue = new Promise<void>((resolve) => { release = resolve; });
  await previous.catch(() => undefined);
  try {
    return await action();
  } finally {
    release();
  }
}

/** Locks the division rows named (every one when `rowId` is null), bound to the transaction; SQLite ignores the lock. */
async function lockDivisions(strapi: RequestListsStrapi, trx: unknown, rowId: number | null): Promise<void> {
  const query = strapi.db.queryBuilder(DIVISION_UID);
  query.select(["id"]);
  if (rowId !== null) query.where({ id: rowId });
  query.forUpdate();
  query.transacting(trx);
  await query.execute<unknown>();
}

function documents(strapi: RequestListsStrapi, uid: string): DocumentService {
  return strapi.documents(uid) as DocumentService;
}

type ListChange = Omit<ConfigurationChangeInput, "origin" | "actorDocumentId" | "area">;

/** Writes an act's change rows, as the Admin's, inside the act's transaction (D-12). */
async function recordChanges(strapi: RequestListsStrapi, actor: RequestListActor, changes: readonly ListChange[]): Promise<void> {
  if (changes.length === 0) return;
  await writeConfigurationChanges(strapi, changes.map((change) => ({ ...change, area: "request-lists" as const, origin: "csrm" as const, actorDocumentId: actor.documentId })));
}

function field(name: string, before: ChangeValue, after: ChangeValue) {
  return { field: name, before, after };
}

/** The next position among a level's active entries: a new or reinstated entry joins the end. */
function nextPosition(entries: ReadonlyArray<{ isActive: boolean; position: number }>): number {
  return entries.filter((entry) => entry.isActive).length;
}

/* ---------------------------------------------------------------- acts */

/** POST /api/v1/divisions: the Admin adds a division at the end of the active list; 409 LIST_LABEL_TAKEN on a clash. */
export async function createDivision(strapi: RequestListsStrapi, input: { body: unknown; actor: RequestListActor }): Promise<RequestListDivision> {
  const label = parseLabelBody(input.body);
  const created = await serialized(() => strapi.db.transaction(async ({ trx }) => {
    await lockDivisions(strapi, trx, null);
    const divisions = await loadDivisions(strapi);
    if (findLabelClash(divisions, label) !== null) throw new RequestListError(409, REQUEST_LIST_LABEL_TAKEN, "LIST_LABEL_TAKEN");
    const position = nextPosition(divisions);
    const row = await documents(strapi, DIVISION_UID).create({ data: { label, position, isActive: true } });
    const id = String(row.documentId);
    await recordChanges(strapi, input.actor, [{
      subjectType: "division", subjectRef: id, subjectLabel: label, action: "created",
      fields: [field("label", null, label), field("position", null, position)],
    }]);
    return id;
  }));
  return readDivision(strapi, created);
}

/** The division a unit act names, by its documentId, or 404. */
function divisionNamed(divisions: readonly StoredDivision[], divisionId: unknown): StoredDivision {
  const division = typeof divisionId === "string" ? divisions.find((entry) => entry.id === divisionId) : undefined;
  if (division === undefined) throw new RequestListError(404, REQUEST_LIST_NOT_FOUND, null);
  return division;
}

/**
 * POST /api/v1/divisions/{divisionId}/business_units: the Admin adds a unit at the end of the division's active units; a
 * unit's label is unique within its division only. A retired division may take a unit: it is offered once the division
 * is reinstated.
 */
export async function createBusinessUnit(strapi: RequestListsStrapi, input: { divisionId: unknown; body: unknown; actor: RequestListActor }): Promise<RequestListDivision> {
  const label = parseLabelBody(input.body);
  const divisionId = await serialized(() => strapi.db.transaction(async ({ trx }) => {
    const known = divisionNamed(await loadDivisions(strapi), input.divisionId);
    await lockDivisions(strapi, trx, known.rowId);
    const division = divisionNamed(await loadDivisions(strapi), input.divisionId);
    if (findLabelClash(division.businessUnits, label) !== null) throw new RequestListError(409, REQUEST_LIST_LABEL_TAKEN, "LIST_LABEL_TAKEN");
    const position = nextPosition(division.businessUnits);
    const row = await documents(strapi, BUSINESS_UNIT_UID).create({ data: { label, position, isActive: true, retiredWithDivision: false, division: division.id } });
    await recordChanges(strapi, input.actor, [{
      subjectType: "business-unit", subjectRef: String(row.documentId), subjectLabel: label, action: "created",
      fields: [field("label", null, label), field("position", null, position), field("division", null, division.label)],
    }]);
    return division.id;
  }));
  return readDivision(strapi, divisionId);
}

/* ---------------------------------------------------------------- Task 2's acts */

function newBatchId(): string {
  return randomUUID();
}

/** Every change row of one act shares a batch id when the act writes more than one (a move, a cascade). */
function batched(changes: ListChange[]): ListChange[] {
  if (changes.length < 2) return changes;
  const batchId = newBatchId();
  return changes.map((change) => ({ ...change, batchId }));
}

/** Renumbers a level's active entries 0..n-1 in their order, writing only the entries whose position changed. */
async function renumberActive(strapi: RequestListsStrapi, uid: string, entries: readonly ListEntry[]): Promise<void> {
  const active = entries.filter((entry) => entry.isActive).sort((left, right) => left.position - right.position || (left.id < right.id ? -1 : left.id > right.id ? 1 : 0));
  for (const [position, entry] of active.entries()) {
    if (entry.position !== position) await documents(strapi, uid).update({ documentId: entry.id, data: { position } });
  }
}

/**
 * Moves one active entry to a position among its active siblings and writes a `moved` row for every entry whose position
 * changed, the moved entry's first, all in one batch. A retired entry has no position to move to (400 at `position`).
 */
async function moveEntry(
  strapi: RequestListsStrapi,
  uid: string,
  subjectType: "division" | "business-unit",
  siblings: readonly ListEntry[],
  entry: ListEntry,
  position: number,
): Promise<ListChange[]> {
  if (!entry.isActive) throw invalid([{ path: "position", code: "not-allowed" }]);
  const next = movePosition(siblings, entry.id, position);
  if (next === null) throw invalid([{ path: "position", code: "not-allowed" }]);
  const byId = new Map(siblings.map((sibling) => [sibling.id, sibling]));
  const changed = next
    .filter((target) => byId.get(target.id)?.position !== target.position)
    .sort((left, right) => (left.id === entry.id ? -1 : right.id === entry.id ? 1 : left.position - right.position));
  const changes: ListChange[] = [];
  for (const target of changed) {
    const sibling = byId.get(target.id)!;
    await documents(strapi, uid).update({ documentId: target.id, data: { position: target.position } });
    changes.push({ subjectType, subjectRef: target.id, subjectLabel: sibling.label, action: "moved", fields: [field("position", sibling.position, target.position)] });
  }
  return batched(changes);
}

/** The division that holds a unit, and the unit, by the unit's documentId; or 404. */
function unitNamed(divisions: readonly StoredDivision[], businessUnitId: unknown): { division: StoredDivision; unit: BusinessUnitEntry } {
  if (typeof businessUnitId === "string") {
    for (const division of divisions) {
      const unit = division.businessUnits.find((entry) => entry.id === businessUnitId);
      if (unit !== undefined) return { division, unit };
    }
  }
  throw new RequestListError(404, REQUEST_LIST_NOT_FOUND, null);
}

/**
 * PATCH /api/v1/divisions/{divisionId}: rename (`{ label }`) or move (`{ position }`) a division. A rename to the label
 * the entry holds is 200 with no row; any other rename of a division a request holds is 409 LIST_LABEL_IN_USE with
 * `usedOn`, counted inside the transaction, so no request is ever rewritten; a clash is 409 LIST_LABEL_TAKEN.
 */
export async function updateDivision(strapi: RequestListsStrapi, input: { divisionId: unknown; body: unknown; actor: RequestListActor }): Promise<RequestListDivision> {
  const update = parseUpdateBody(input.body);
  const divisionId = await serialized(() => strapi.db.transaction(async ({ trx }) => {
    divisionNamed(await loadDivisions(strapi), input.divisionId);
    // A move renumbers its siblings, and a rename checks every division for a clash: both lock every division row.
    await lockDivisions(strapi, trx, null);
    const divisions = await loadDivisions(strapi);
    const division = divisionNamed(divisions, input.divisionId);
    if (update.kind === "position") {
      await recordChanges(strapi, input.actor, await moveEntry(strapi, DIVISION_UID, "division", divisions, division, update.position));
      return division.id;
    }
    if (update.label === division.label) return division.id;
    if (findLabelClash(divisions, update.label, division.id) !== null) throw new RequestListError(409, REQUEST_LIST_LABEL_TAKEN, "LIST_LABEL_TAKEN");
    const usedOn = divisionUsedOn(await requestUsage(strapi, trx), division.label);
    if (usedOn > 0) throw new RequestListError(409, REQUEST_LIST_LABEL_IN_USE, "LIST_LABEL_IN_USE", { usedOn });
    await documents(strapi, DIVISION_UID).update({ documentId: division.id, data: { label: update.label } });
    await recordChanges(strapi, input.actor, [{
      subjectType: "division", subjectRef: division.id, subjectLabel: update.label, action: "renamed", fields: [field("label", division.label, update.label)],
    }]);
    return division.id;
  }));
  return readDivision(strapi, divisionId);
}

/**
 * POST /api/v1/divisions/{divisionId}/retire: the division and every active unit under it leave the request form; each
 * unit is marked `retiredWithDivision`, and the division's and the units' rows are one batch. The remaining active
 * divisions close the gap (positions only, no row). A division already retired is 200 with no row.
 */
export async function retireDivision(strapi: RequestListsStrapi, input: { divisionId: unknown; body: unknown; actor: RequestListActor }): Promise<RequestListDivision> {
  parseEmptyBody(input.body);
  const divisionId = await serialized(() => strapi.db.transaction(async ({ trx }) => {
    divisionNamed(await loadDivisions(strapi), input.divisionId);
    await lockDivisions(strapi, trx, null);
    const divisions = await loadDivisions(strapi);
    const division = divisionNamed(divisions, input.divisionId);
    if (!division.isActive) return division.id;
    await documents(strapi, DIVISION_UID).update({ documentId: division.id, data: { isActive: false } });
    const changes: ListChange[] = [{
      subjectType: "division", subjectRef: division.id, subjectLabel: division.label, action: "retired", fields: [field("isActive", true, false)],
    }];
    const cascade = new Set(retireDivisionCascade(division.businessUnits));
    for (const unit of division.businessUnits.filter((entry) => cascade.has(entry.id))) {
      await documents(strapi, BUSINESS_UNIT_UID).update({ documentId: unit.id, data: { isActive: false, retiredWithDivision: true } });
      changes.push({
        subjectType: "business-unit", subjectRef: unit.id, subjectLabel: unit.label, action: "retired",
        fields: [field("isActive", true, false), field("retiredWithDivision", false, true)],
      });
    }
    await renumberActive(strapi, DIVISION_UID, divisions.filter((entry) => entry.id !== division.id));
    await recordChanges(strapi, input.actor, batched(changes));
    return division.id;
  }));
  return readDivision(strapi, divisionId);
}

/**
 * POST /api/v1/divisions/{divisionId}/reinstate: the division joins the end of the active divisions, and the units
 * retired with it rejoin the end of its active units, unmarked; a unit retired on its own before stays retired. One
 * batch. A division already active is 200 with no row.
 */
export async function reinstateDivision(strapi: RequestListsStrapi, input: { divisionId: unknown; body: unknown; actor: RequestListActor }): Promise<RequestListDivision> {
  parseEmptyBody(input.body);
  const divisionId = await serialized(() => strapi.db.transaction(async ({ trx }) => {
    divisionNamed(await loadDivisions(strapi), input.divisionId);
    await lockDivisions(strapi, trx, null);
    const divisions = await loadDivisions(strapi);
    const division = divisionNamed(divisions, input.divisionId);
    if (division.isActive) return division.id;
    const position = nextPosition(divisions);
    await documents(strapi, DIVISION_UID).update({ documentId: division.id, data: { isActive: true, position } });
    const changes: ListChange[] = [{
      subjectType: "division", subjectRef: division.id, subjectLabel: division.label, action: "reinstated",
      fields: [field("isActive", false, true), field("position", division.position, position)],
    }];
    const cascade = new Set(reinstateDivisionCascade(division.businessUnits));
    let unitPosition = nextPosition(division.businessUnits);
    const returning = division.businessUnits
      .filter((entry) => cascade.has(entry.id))
      .sort((left, right) => left.position - right.position || (left.id < right.id ? -1 : left.id > right.id ? 1 : 0));
    for (const unit of returning) {
      await documents(strapi, BUSINESS_UNIT_UID).update({ documentId: unit.id, data: { isActive: true, retiredWithDivision: false, position: unitPosition } });
      changes.push({
        subjectType: "business-unit", subjectRef: unit.id, subjectLabel: unit.label, action: "reinstated",
        fields: [field("isActive", false, true), field("retiredWithDivision", true, false), field("position", unit.position, unitPosition)],
      });
      unitPosition += 1;
    }
    await recordChanges(strapi, input.actor, batched(changes));
    return division.id;
  }));
  return readDivision(strapi, divisionId);
}

/**
 * PATCH /api/v1/business_units/{businessUnitId}: rename or move a unit within its division, under the division's lock;
 * a unit a request holds (within its division) is 409 LIST_LABEL_IN_USE; a clash within the division is
 * LIST_LABEL_TAKEN. Answers the unit's division.
 */
export async function updateBusinessUnit(strapi: RequestListsStrapi, input: { businessUnitId: unknown; body: unknown; actor: RequestListActor }): Promise<RequestListDivision> {
  const update = parseUpdateBody(input.body);
  const divisionId = await serialized(() => strapi.db.transaction(async ({ trx }) => {
    const known = unitNamed(await loadDivisions(strapi), input.businessUnitId);
    await lockDivisions(strapi, trx, known.division.rowId);
    const { division, unit } = unitNamed(await loadDivisions(strapi), input.businessUnitId);
    if (update.kind === "position") {
      await recordChanges(strapi, input.actor, await moveEntry(strapi, BUSINESS_UNIT_UID, "business-unit", division.businessUnits, unit, update.position));
      return division.id;
    }
    if (update.label === unit.label) return division.id;
    if (findLabelClash(division.businessUnits, update.label, unit.id) !== null) throw new RequestListError(409, REQUEST_LIST_LABEL_TAKEN, "LIST_LABEL_TAKEN");
    const usedOn = unitUsedOn(await requestUsage(strapi, trx), division.label, unit.label);
    if (usedOn > 0) throw new RequestListError(409, REQUEST_LIST_LABEL_IN_USE, "LIST_LABEL_IN_USE", { usedOn });
    await documents(strapi, BUSINESS_UNIT_UID).update({ documentId: unit.id, data: { label: update.label } });
    await recordChanges(strapi, input.actor, [{
      subjectType: "business-unit", subjectRef: unit.id, subjectLabel: update.label, action: "renamed", fields: [field("label", unit.label, update.label)],
    }]);
    return division.id;
  }));
  return readDivision(strapi, divisionId);
}

/** POST /api/v1/business_units/{businessUnitId}/retire: the unit alone leaves the form (unmarked); a repeat is 200 with no row. */
export async function retireBusinessUnit(strapi: RequestListsStrapi, input: { businessUnitId: unknown; body: unknown; actor: RequestListActor }): Promise<RequestListDivision> {
  parseEmptyBody(input.body);
  const divisionId = await serialized(() => strapi.db.transaction(async ({ trx }) => {
    const known = unitNamed(await loadDivisions(strapi), input.businessUnitId);
    await lockDivisions(strapi, trx, known.division.rowId);
    const { division, unit } = unitNamed(await loadDivisions(strapi), input.businessUnitId);
    if (!unit.isActive) return division.id;
    await documents(strapi, BUSINESS_UNIT_UID).update({ documentId: unit.id, data: { isActive: false, retiredWithDivision: false } });
    await renumberActive(strapi, BUSINESS_UNIT_UID, division.businessUnits.filter((entry) => entry.id !== unit.id));
    await recordChanges(strapi, input.actor, [{
      subjectType: "business-unit", subjectRef: unit.id, subjectLabel: unit.label, action: "retired", fields: [field("isActive", true, false)],
    }]);
    return division.id;
  }));
  return readDivision(strapi, divisionId);
}

/**
 * POST /api/v1/business_units/{businessUnitId}/reinstate: the unit rejoins the end of its division's active units,
 * unmarked. Under a retired division it is offered once the division is reinstated. A repeat is 200 with no row.
 */
export async function reinstateBusinessUnit(strapi: RequestListsStrapi, input: { businessUnitId: unknown; body: unknown; actor: RequestListActor }): Promise<RequestListDivision> {
  parseEmptyBody(input.body);
  const divisionId = await serialized(() => strapi.db.transaction(async ({ trx }) => {
    const known = unitNamed(await loadDivisions(strapi), input.businessUnitId);
    await lockDivisions(strapi, trx, known.division.rowId);
    const { division, unit } = unitNamed(await loadDivisions(strapi), input.businessUnitId);
    if (unit.isActive) return division.id;
    const position = nextPosition(division.businessUnits);
    await documents(strapi, BUSINESS_UNIT_UID).update({ documentId: unit.id, data: { isActive: true, retiredWithDivision: false, position } });
    const fields = [field("isActive", false, true)];
    if (unit.retiredWithDivision) fields.push(field("retiredWithDivision", true, false));
    fields.push(field("position", unit.position, position));
    await recordChanges(strapi, input.actor, [{ subjectType: "business-unit", subjectRef: unit.id, subjectLabel: unit.label, action: "reinstated", fields }]);
    return division.id;
  }));
  return readDivision(strapi, divisionId);
}
