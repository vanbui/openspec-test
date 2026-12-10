import { isDeepStrictEqual } from "node:util";

import { exportViewColumns } from "../../../csrm/exports/export-vocabulary";
import {
  parseRiskTableViewDefinition,
  RISK_TABLE_CONTAINS_MAX_LENGTH,
  RISK_TABLE_VIEW_KEYS,
  RISK_TABLE_VIEW_MAX_BYTES,
  serialiseRiskTableViewDefinition,
  type RiskTableViewDefinition,
  type RiskTableViewKey,
} from "../../../csrm/risk-table/risk-table-view";
import type { ConflictReason } from "../../../csrm/conflict-reasons";
import { writeConfigurationChanges } from "../../csrm-configuration-change/services/change-log";
import {
  FILTER_AND_SORT_KEYS,
  parseRiskRegisterExportQuery,
  RISK_REGISTER_SORT_FIELDS,
} from "../../csrm-risk/services/risk-register-query";

/*
 * Phase 18 (D-09; docs/contract-gaps/phase-18-saved-views.md): the saved views service, the only writer of
 * csrm_saved_views. Ownership is enforced here against the resolved IdamBox User the policy admitted, never a body
 * field: the owner is always the actor, another analyst's personal view (or an unknown id) is not found, so personal
 * views are never enumerable, and only the owner changes or deletes a view. A definition is stored only in its
 * canonical serialisation after the closed parser (18-02) accepts it, and read fail safe: keys the table no longer
 * offers drop, and an unreadable definition reads as none. A view never grants data: nothing here reads a risk, and no
 * authorisation, readiness or lifecycle decision reads a view.
 */

export const SAVED_VIEW_UID = "api::csrm-saved-view.csrm-saved-view";
export const SAVED_VIEW_NAME_MAX_LENGTH = 80;
export const SAVED_VIEWS_PER_OWNER_AND_KEY = 50;
export const SAVED_VIEW_DEFINITION_MAX_BYTES = RISK_TABLE_VIEW_MAX_BYTES;
export const SAVED_VIEW_VISIBILITIES = Object.freeze(["personal", "analysts"] as const);
export type SavedViewVisibility = typeof SAVED_VIEW_VISIBILITIES[number];

/*
 * The most shared views of other analysts one list returns (executor decision, pending the pilot's confirmation): 50
 * per owner and key bounds each person; this bounds the team, newest first, so a list is never an unbounded read.
 */
export const SAVED_VIEW_SHARED_LIST_MAX = 1_000;

const NOT_FOUND = "CSRM saved view was not found.";
const INVALID = "CSRM saved view is invalid.";
const NOT_OWNER = "CSRM saved views are changed and deleted only by their owner.";
const SHARE_REFUSED = "CSRM saved view sharing is not permitted.";
const NAME_TAKEN = "CSRM saved view name is already used for this table.";
const LIMIT = "CSRM saved view limit is reached for this table.";

/** The caller as the policy admitted them: the resolved IdamBox User and whether the human analyst grant admitted them. */
export type SavedViewActor = { readonly documentId: string; readonly humanAnalyst: boolean };

export type SavedViewOwner = { documentId: string; displayName: string };

/** One view as the API returns it (SavedView in the specification). */
export type SavedViewProjection = {
  id: string;
  viewKey: RiskTableViewKey;
  name: string;
  visibility: SavedViewVisibility;
  owner: SavedViewOwner;
  mine: boolean;
  definition: RiskTableViewDefinition | null;
  updatedAt: string;
};

export class SavedViewError extends Error {
  readonly status: 400 | 403 | 404 | 409;
  readonly reason: ConflictReason | null;
  constructor(status: 400 | 403 | 404 | 409, message: string, reason: ConflictReason | null = null) {
    super(message);
    this.name = "SavedViewError";
    this.status = status;
    this.reason = reason;
  }
}

type RecordValue = Record<string, unknown>;

type SavedViewDocuments = {
  findMany: (query: RecordValue) => Promise<unknown[]>;
  findOne: (query: RecordValue) => Promise<unknown>;
  create: (query: RecordValue) => Promise<unknown>;
  update: (query: RecordValue) => Promise<unknown>;
  delete: (query: RecordValue) => Promise<unknown>;
};

type SavedViewTransaction = { raw: (sql: string, bindings: readonly unknown[]) => Promise<unknown> };

export type SavedViewStrapi = {
  documents: (uid: string) => unknown;
  db: {
    dialect: { client: string };
    transaction: <T>(work: (context: { trx: SavedViewTransaction }) => Promise<T>) => Promise<T>;
    /** The change log's writer refuses outside a transaction (22-05). */
    inTransaction: () => boolean;
    query: (uid: string) => unknown;
  };
};

/*
 * The owner's write lock (18-PLAN-CHECK E-10; 18-REVIEW BB-01): a transaction-scoped PostgreSQL advisory lock keyed on
 * the owner, so the name and count checks and the write they guard are one step across processes. It names no table:
 * iam's IdamBox User row, iam's identity lock and every foreign-key check on the owner are untouched, and iam's write
 * guard has nothing to read. PostgreSQL releases it at commit or rollback; a hash collision between two owners only
 * adds serialisation. PostgreSQL only: the raw statement is kept off SQLite by the dialect check below, and SQLite runs
 * one write transaction at a time.
 */
const OWNER_LOCK_SQL = "SELECT pg_advisory_xact_lock(hashtextextended('csrm.saved-view-owner:' || ?, 0))";

const ownerQueues = new WeakMap<object, Map<string, Promise<void>>>();

/** The transaction a locked write runs in: its raw statements, and the handle a row lock binds with `.transacting`. */
export type SavedViewLockContext = { trx: SavedViewTransaction };

/*
 * The owners' view writes, one at a time (the assessment mutations' pattern, assessment-workflow.ts): queued in this
 * process, then one transaction whose first statements take each owner's advisory lock, so the name and count checks and
 * the write they guard are one step in every process. Another owner's writes never wait.
 *
 * Phase 22 (22-13; ruling 20; C-B5): an act may touch more than one owner (a shared view's transfer touches its owner
 * and the new owner). Every touched owner is locked in one fixed order, ascending by documentId, once each: their queue
 * slots are taken together in that order, then the advisory locks are the transaction's first statements in that order,
 * so two acts over the same owners never wait on each other in a cycle. With one owner this is Phase 18's lock exactly.
 */
export async function withOwnerLocks<T>(
  strapi: SavedViewStrapi,
  ownerDocumentIds: readonly string[],
  work: (context: SavedViewLockContext) => Promise<T>,
): Promise<T> {
  const owners = [...new Set(ownerDocumentIds)].sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
  if (owners.length === 0 || owners.some((owner) => typeof owner !== "string" || owner.length === 0)) {
    throw new Error("CSRM saved view writes need at least one owner to lock.");
  }
  const key = strapi as object;
  const queues = ownerQueues.get(key) ?? new Map<string, Promise<void>>();
  ownerQueues.set(key, queues);
  const slots = owners.map((owner) => {
    const previous = queues.get(owner) ?? Promise.resolve();
    let release: (() => void) | undefined;
    const current = new Promise<void>((resolve) => { release = resolve; });
    queues.set(owner, current);
    return { owner, previous, current, release: () => release?.() };
  });
  try {
    for (const slot of slots) await slot.previous;
    return await strapi.db.transaction(async ({ trx }) => {
      if (strapi.db.dialect.client === "postgres") {
        for (const owner of owners) await trx.raw(OWNER_LOCK_SQL, [owner]);
      }
      return work({ trx });
    });
  } finally {
    for (const slot of slots) {
      slot.release();
      if (queues.get(slot.owner) === slot.current) queues.delete(slot.owner);
    }
  }
}

/** One owner's view writes: `withOwnerLocks` over that owner alone (Phase 18's lock). */
function withOwnerLock<T>(strapi: SavedViewStrapi, ownerDocumentId: string, work: (context: SavedViewLockContext) => Promise<T>): Promise<T> {
  return withOwnerLocks(strapi, [ownerDocumentId], work);
}

export function views(strapi: SavedViewStrapi): SavedViewDocuments {
  return strapi.documents(SAVED_VIEW_UID) as SavedViewDocuments;
}

export function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Only the owner's documentId and display name are read: never an email, a username or a role. */
export const OWNER_POPULATE = { owner: { fields: ["documentId", "displayName"] } } as const;

/*
 * Phase 18 (D-09; decision 1, "shared register views"): who may share a view with the analysts. Today every human
 * Security Analyst may. Phase 22 may give this decision to the Admin by changing this function alone; every create and
 * update to `analysts` asks it.
 */
export function savedViewSharePolicy(actor: SavedViewActor): boolean {
  return actor.humanAnalyst === true;
}

/** The keys a view of `viewKey` may name: the table's columns, as the export vocabulary lists them (18-08). */
export function offeredKeysFor(viewKey: RiskTableViewKey): readonly string[] {
  return exportViewColumns(viewKey).map((column) => column.key);
}

export function isSavedViewKey(value: unknown): value is RiskTableViewKey {
  return typeof value === "string" && (RISK_TABLE_VIEW_KEYS as readonly string[]).includes(value);
}

function isVisibility(value: unknown): value is SavedViewVisibility {
  return typeof value === "string" && (SAVED_VIEW_VISIBILITIES as readonly string[]).includes(value);
}

/*
 * Phase 20 (20-10; D-23; docs/contract-gaps/phase-20-treatment-tracking.md): a `risk-register` definition keeps Phase
 * 18's envelope. Its columns are the register view's vocabulary columns; its one sort key is a register sort field; each
 * filter is `{ key, kind: "contains", value }` naming one register query parameter, and its value is accepted only when
 * the register's own closed parser accepts it. Read fail safe: an entry that does not parse drops, and the rest stands.
 */
const REGISTER_VIEW_FILTER_KEYS: ReadonlySet<string> = new Set(FILTER_AND_SORT_KEYS.filter((key) => key !== "sort"));

function parseRegisterViewDefinition(raw: unknown): RiskTableViewDefinition | null {
  if (!isRecord(raw)) return null;
  const envelope = parseRiskTableViewDefinition({ ...raw, sort: [], filters: [] }, { offeredKeys: offeredKeysFor("risk-register") });
  if (envelope === null || !Array.isArray(raw.sort) || !Array.isArray(raw.filters)) return null;
  const sort = raw.sort.slice(0, 1).filter((entry): entry is { key: string; direction: "asc" | "desc" } => isRecord(entry)
    && Object.keys(entry).length === 2 && typeof entry.key === "string" && (RISK_REGISTER_SORT_FIELDS as readonly string[]).includes(entry.key)
    && (entry.direction === "asc" || entry.direction === "desc"))
    .map((entry) => ({ key: entry.key, direction: entry.direction }));
  const seen = new Set<string>();
  const filters: Array<{ key: string; kind: "contains"; value: string }> = [];
  for (const entry of raw.filters) {
    if (!isRecord(entry) || Object.keys(entry).length !== 3 || entry.kind !== "contains" || typeof entry.key !== "string"
      || typeof entry.value !== "string" || !REGISTER_VIEW_FILTER_KEYS.has(entry.key) || seen.has(entry.key)) continue;
    try {
      parseRiskRegisterExportQuery({ [entry.key]: entry.value });
    } catch {
      continue;
    }
    seen.add(entry.key);
    filters.push({ key: entry.key, kind: "contains", value: entry.value });
  }
  return { ...envelope, sort, filters };
}

/** A stored definition read by its key's parser. */
function parseDefinitionFor(viewKey: RiskTableViewKey, raw: unknown): RiskTableViewDefinition | null {
  return viewKey === "risk-register"
    ? parseRegisterViewDefinition(raw)
    : parseRiskTableViewDefinition(raw, { offeredKeys: offeredKeysFor(viewKey) });
}

/** The comparison form of a name: trimmed, NFC, lower case (the uniqueness rule's "ignoring case"). */
export function nameKey(name: string): string {
  return name.trim().normalize("NFC").toLowerCase();
}

export function compareText(left: string, right: string): number {
  const a = nameKey(left);
  const b = nameKey(right);
  if (a !== b) return a < b ? -1 : 1;
  return left < right ? -1 : left > right ? 1 : 0;
}

/** A name trimmed to 1 to 80 characters, or null. */
export function parseName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim();
  return name.length >= 1 && name.length <= SAVED_VIEW_NAME_MAX_LENGTH ? name : null;
}

/** The most characters one listed value of a `oneOf` filter holds on write, as a `contains` value (the contract's bound). */
const FILTER_VALUE_MAX_LENGTH = RISK_TABLE_CONTAINS_MAX_LENGTH;

/** The closed bodies (the record's operations table): a create and a change name nothing else, the owner never. */
const CREATE_KEYS: ReadonlySet<string> = new Set(["viewKey", "name", "visibility", "definition"]);
const CHANGE_KEYS: ReadonlySet<string> = new Set(["name", "visibility", "definition"]);

function onlyKeys(body: RecordValue, keys: ReadonlySet<string>): boolean {
  return Object.keys(body).every((key) => keys.has(key));
}

/**
 * On write, strict (the record's "On write, strict"): the definition the closed parser reads, only when it reads back as
 * itself. Anything the fail-safe read would drop (an unknown or duplicate key, kind or field, a bound exceeded) or a
 * listed value outside 1 to 200 characters makes the definition invalid, and nothing is stored.
 */
function parseDefinitionForWrite(viewKey: RiskTableViewKey, raw: unknown): RiskTableViewDefinition | null {
  const definition = parseDefinitionFor(viewKey, raw);
  if (definition === null || !isDeepStrictEqual(storedDefinition(definition), raw)) return null;
  const valuesInBounds = definition.filters.every((filter) => filter.kind !== "oneOf"
    || filter.value.every((value) => value.length >= 1 && value.length <= FILTER_VALUE_MAX_LENGTH));
  return valuesInBounds ? definition : null;
}

/** The stored form: the canonical serialisation, read back as the JSON the column holds. */
function storedDefinition(definition: RiskTableViewDefinition): RecordValue {
  return JSON.parse(serialiseRiskTableViewDefinition(definition)) as RecordValue;
}

export function ownerOf(row: RecordValue): SavedViewOwner | null {
  const owner = row.owner;
  if (!isRecord(owner) || typeof owner.documentId !== "string" || owner.documentId.length === 0) return null;
  return { documentId: owner.documentId, displayName: typeof owner.displayName === "string" ? owner.displayName : "" };
}

export function instant(value: unknown): string {
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? String(value) : date.toISOString();
}

/** One stored row as the API returns it, read fail safe; null for a row with no readable owner or key. */
function project(row: unknown, actor: SavedViewActor): SavedViewProjection | null {
  if (!isRecord(row) || typeof row.documentId !== "string" || !isSavedViewKey(row.viewKey) || !isVisibility(row.visibility)) return null;
  const owner = ownerOf(row);
  if (owner === null || typeof row.name !== "string") return null;
  return {
    id: row.documentId,
    viewKey: row.viewKey,
    name: row.name,
    visibility: row.visibility,
    owner,
    mine: owner.documentId === actor.documentId,
    definition: parseDefinitionFor(row.viewKey, row.definition),
    updatedAt: instant(row.updatedAt),
  };
}

export async function ownViews(strapi: SavedViewStrapi, ownerDocumentId: string, viewKey: RiskTableViewKey): Promise<RecordValue[]> {
  const rows = await views(strapi).findMany({
    filters: { viewKey, owner: { documentId: ownerDocumentId } },
    populate: OWNER_POPULATE,
    limit: SAVED_VIEWS_PER_OWNER_AND_KEY + 1,
  });
  return rows.filter(isRecord);
}

/**
 * The actor's views of `viewKey` by name, then the views other analysts share, by owner then name (D-09). Another
 * analyst's personal view is never read.
 */
export async function listSavedViews(strapi: SavedViewStrapi, input: { actor: SavedViewActor; viewKey: RiskTableViewKey }): Promise<SavedViewProjection[]> {
  const { actor, viewKey } = input;
  const own = (await ownViews(strapi, actor.documentId, viewKey))
    .map((row) => project(row, actor))
    .filter((view): view is SavedViewProjection => view !== null && view.mine)
    .sort((left, right) => compareText(left.name, right.name) || (left.id < right.id ? -1 : 1));
  const sharedRows = await views(strapi).findMany({
    filters: { viewKey, visibility: "analysts", owner: { documentId: { $ne: actor.documentId } } },
    populate: OWNER_POPULATE,
    sort: ["updatedAt:desc", "id:desc"],
    limit: SAVED_VIEW_SHARED_LIST_MAX,
  });
  const shared = sharedRows
    .map((row) => project(row, actor))
    .filter((view): view is SavedViewProjection => view !== null && !view.mine && view.visibility === "analysts")
    .sort((left, right) => compareText(left.owner.displayName, right.owner.displayName)
      || (left.owner.documentId < right.owner.documentId ? -1 : left.owner.documentId > right.owner.documentId ? 1 : 0)
      || compareText(left.name, right.name)
      || (left.id < right.id ? -1 : 1));
  return [...own, ...shared];
}

const invalid = () => new SavedViewError(400, INVALID, "SAVED_VIEW_INVALID");
const notFound = () => new SavedViewError(404, NOT_FOUND);

/** A view id as the route names it: a documentId of 1 to 255 characters, else not found. */
export function viewIdOf(value: unknown): string {
  if (typeof value !== "string" || value.length === 0 || value.length > 255) throw notFound();
  return value;
}

/**
 * Saves a new view of the actor's (D-09): the name trimmed to 1 to 80 characters, `personal` unless `analysts` is asked
 * for and the share policy allows it, and the definition the closed parser reads, stored in its canonical form.
 */
export async function createSavedView(strapi: SavedViewStrapi, input: { actor: SavedViewActor; body: unknown }): Promise<SavedViewProjection> {
  const { actor, body } = input;
  if (!isRecord(body) || !onlyKeys(body, CREATE_KEYS)) throw invalid();
  const viewKey = body.viewKey;
  if (!isSavedViewKey(viewKey)) throw invalid();
  const name = parseName(body.name);
  const visibility = body.visibility === undefined ? "personal" : body.visibility;
  if (name === null || !isVisibility(visibility)) throw invalid();
  const definition = parseDefinitionForWrite(viewKey, body.definition);
  if (definition === null) throw invalid();
  if (visibility === "analysts" && !savedViewSharePolicy(actor)) throw new SavedViewError(403, SHARE_REFUSED);
  return withOwnerLock(strapi, actor.documentId, async () => {
    const own = await ownViews(strapi, actor.documentId, viewKey);
    assertNameFree(own, name, null);
    assertRoomForAnother(own);
    const created = await views(strapi).create({
      data: { owner: actor.documentId, viewKey, name, visibility, definition: storedDefinition(definition) },
      populate: OWNER_POPULATE,
    });
    const view = project(created, actor);
    if (view === null) throw new Error("CSRM saved view could not be read back.");
    if (view.visibility === "analysts") await recordSharing(strapi, actor, { documentId: view.id, name: view.name }, "shared", { before: null, after: "analysts" });
    return view;
  });
}

/*
 * Phase 22 (22-13; D-12, D-20; 18 D-09): the owner's own sharing of a view is recorded, so a view's sharing time is known
 * (the Admin's `sharedAt`) and every change to the shared set is in the change log. A create with `analysts`, and a change
 * of `visibility`, write a `shared` or `unshared` row; deleting a shared view writes `deleted`; a personal view's create,
 * rename, change or delete writes nothing. The owner is the actor, and the row is written through the change log's one
 * writer inside the owner's lock transaction, so the view's change and its row land together or not at all. Who may
 * share is unchanged (`savedViewSharePolicy`).
 */
async function recordSharing(
  strapi: SavedViewStrapi,
  actor: SavedViewActor,
  view: { documentId: string; name: string },
  action: "shared" | "unshared" | "deleted",
  visibility: { before: SavedViewVisibility | null; after: SavedViewVisibility | null },
): Promise<void> {
  await writeConfigurationChanges(strapi, [{
    area: "shared-views",
    subjectType: "shared-view",
    subjectRef: view.documentId,
    subjectLabel: view.name,
    action,
    fields: [{ field: "visibility", before: visibility.before, after: visibility.after }],
    origin: "csrm",
    actorDocumentId: actor.documentId,
  }]);
}

/** 409 SAVED_VIEW_LIMIT when the owner already keeps the most views of the table one person may (`own` is that list). */
export function assertRoomForAnother(own: readonly RecordValue[]): void {
  if (own.length >= SAVED_VIEWS_PER_OWNER_AND_KEY) throw new SavedViewError(409, LIMIT, "SAVED_VIEW_LIMIT");
}

/** 409 SAVED_VIEW_NAME_TAKEN when another of the owner's views of the table has the name, ignoring case. */
export function assertNameFree(own: readonly RecordValue[], name: string, exceptDocumentId: string | null): void {
  const wanted = nameKey(name);
  if (own.some((row) => row.documentId !== exceptDocumentId && typeof row.name === "string" && nameKey(row.name) === wanted)) {
    throw new SavedViewError(409, NAME_TAKEN, "SAVED_VIEW_NAME_TAKEN");
  }
}

/**
 * The stored view the actor may change: their own. Another analyst's view shared with the analysts is 403
 * NOT_VIEW_OWNER (the actor can read it); another's personal view, or an unknown id, is not found, with the same answer,
 * so personal views are never enumerable.
 */
async function viewToChange(strapi: SavedViewStrapi, actor: SavedViewActor, viewId: string): Promise<RecordValue> {
  const row = await views(strapi).findOne({ documentId: viewId, populate: OWNER_POPULATE });
  if (!isRecord(row) || !isSavedViewKey(row.viewKey)) throw notFound();
  if (ownerOf(row)?.documentId === actor.documentId) return row;
  if (row.visibility === "analysts") throw new SavedViewError(403, NOT_OWNER, "NOT_VIEW_OWNER");
  throw notFound();
}

/** The fields a change sets, each under a new view's rules, or 400 SAVED_VIEW_INVALID; 403 for a refused share. */
function changeOf(row: RecordValue, viewKey: RiskTableViewKey, body: unknown, actor: SavedViewActor): RecordValue {
  if (!isRecord(body) || !onlyKeys(body, CHANGE_KEYS)) throw invalid();
  const data: RecordValue = {};
  if (body.name !== undefined) {
    const name = parseName(body.name);
    if (name === null) throw invalid();
    data.name = name;
  }
  if (body.visibility !== undefined) {
    if (!isVisibility(body.visibility)) throw invalid();
    if (body.visibility === "analysts" && row.visibility !== "analysts" && !savedViewSharePolicy(actor)) throw new SavedViewError(403, SHARE_REFUSED);
    data.visibility = body.visibility;
  }
  if (body.definition !== undefined) {
    const definition = parseDefinitionForWrite(viewKey, body.definition);
    if (definition === null) throw invalid();
    data.definition = storedDefinition(definition);
  }
  if (Object.keys(data).length === 0) throw invalid();
  return data;
}

/** Renames, re-shares or changes the actor's own view: any of `name`, `visibility` and `definition`, at least one. */
export async function updateSavedView(strapi: SavedViewStrapi, input: { actor: SavedViewActor; viewId: unknown; body: unknown }): Promise<SavedViewProjection> {
  const { actor, body } = input;
  const viewId = viewIdOf(input.viewId);
  return withOwnerLock(strapi, actor.documentId, async () => {
    const row = await viewToChange(strapi, actor, viewId);
    const viewKey = row.viewKey as RiskTableViewKey;
    const data = changeOf(row, viewKey, body, actor);
    if (typeof data.name === "string") assertNameFree(await ownViews(strapi, actor.documentId, viewKey), data.name, viewId);
    const updated = await views(strapi).update({ documentId: viewId, data, populate: OWNER_POPULATE });
    const view = project(updated, actor);
    if (view === null) throw new Error("CSRM saved view could not be read back.");
    if (isVisibility(data.visibility) && isVisibility(row.visibility) && data.visibility !== row.visibility) {
      await recordSharing(strapi, actor, { documentId: view.id, name: view.name }, data.visibility === "analysts" ? "shared" : "unshared", { before: row.visibility, after: data.visibility });
    }
    return view;
  });
}

/** Deletes the actor's own view: the row goes (the web's Undo re-creates it under a new id). */
export async function deleteSavedView(strapi: SavedViewStrapi, input: { actor: SavedViewActor; viewId: unknown }): Promise<void> {
  const viewId = viewIdOf(input.viewId);
  await withOwnerLock(strapi, input.actor.documentId, async () => {
    const row = await viewToChange(strapi, input.actor, viewId);
    await views(strapi).delete({ documentId: viewId });
    if (row.visibility === "analysts") {
      await recordSharing(strapi, input.actor, { documentId: viewId, name: String(row.name) }, "deleted", { before: "analysts", after: null });
    }
  });
}
