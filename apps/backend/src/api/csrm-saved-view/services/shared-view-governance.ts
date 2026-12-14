import { isEligiblePerson } from "../../../csrm/people/eligible-person";
import type { ChangeAction } from "../../../csrm/configuration/change-entry";
import { isRegisteredSourceServiceUser } from "../../../iam/identity/source-principal";
import { APPLICATION_SLUGS } from "../../../platform/application-slugs";
import { HUMAN_SECURITY_ANALYST_ROLE_NAME } from "../../../policies/csrm-authorization";
import {
  readConfigurationChangeRows,
  readSubjectsChangeInstants,
  writeConfigurationChanges,
  type ChangeLogStrapi,
  type ConfigurationChangeInput,
} from "../../csrm-configuration-change/services/change-log";
import {
  assertNameFree,
  assertRoomForAnother,
  compareText,
  instant,
  isRecord,
  isSavedViewKey,
  ownViews,
  parseName,
  SAVED_VIEW_UID,
  SavedViewError,
  viewIdOf,
  views,
  withOwnerLocks,
  type SavedViewLockContext,
  type SavedViewStrapi,
} from "./saved-views";

/*
 * Phase 22 (22-13; D-20, D-03 group 7, D-12; docs/contract-gaps/phase-22-lists-risk-types-and-asset-owner.md "Shared View
 * Governance"; 22-UI-SPEC §8): the Admin's governance of the analysts' shared register views, over their definitions'
 * metadata only. The Admin lists every shared view with its owner's status and hands a view to a new owner; nothing here
 * reads a risk or opens the register, and sharing stays the owner's act (18 D-09; `savedViewSharePolicy`).
 *
 * The lock order (ruling 20; C-B5; 18 BB-01): an act reads the view unlocked to learn its owner, then takes the owner
 * locks of every owner it touches (the current owner and, for a transfer, the new owner) through `withOwnerLocks`, in
 * ascending documentId order, then locks the view row (`forUpdate`, the saved-view table alone) and reads it again. An
 * owner changed since the unlocked read, a stale `expectedUpdatedAt` or a view no longer shared is 409
 * SHARED_VIEW_CHANGED with nothing written. A transfer checks the new owner's name uniqueness and 50-view limit under
 * the new owner's lock, so it serialises with the owners' own writes. Each act and its change row (area
 * `shared-views`, written by the change log's one writer) land in one transaction or not at all.
 */

type RecordValue = Record<string, unknown>;

type RowLockQuery = {
  select: (columns: string[]) => unknown;
  where: (where: RecordValue) => unknown;
  forUpdate: () => unknown;
  transacting: (trx: unknown) => unknown;
  execute: <T>() => Promise<T>;
};

export type SharedViewGovernanceStrapi = SavedViewStrapi & {
  db: SavedViewStrapi["db"] & ChangeLogStrapi["db"] & { queryBuilder: (uid: string) => RowLockQuery };
  documents: (uid: string) => unknown;
};

/** The Admin as the policy admitted them under the Admin scope: the resolved IdamBox User. */
export type SharedViewGovernanceActor = { readonly documentId: string };

export type SharedViewOwner = {
  documentId: string;
  displayName: string;
  accountStatus: "active" | "inactive";
  holdsSecurityAnalyst: boolean;
};

/** One shared view as the Admin reads it (SharedViewGovernanceItem in the specification). */
export type SharedViewGovernanceItem = {
  id: string;
  viewKey: string;
  name: string;
  owner: SharedViewOwner;
  ownerNeedsReplacing: boolean;
  sharedAt: string | null;
  updatedAt: string;
};

export type SharedViewPagination = { page: number; pageSize: number; pageCount: number; total: number };
export type SharedViewList = { data: SharedViewGovernanceItem[]; meta: { pagination: SharedViewPagination } };
export type SharedViewActResult = { data: SharedViewGovernanceItem; meta: { changeId: string | null } };

const IDAMBOX_USER_UID = "api::idambox-user.idambox-user";
const SHARED = "analysts";
const PERSONAL = "personal";
const LIST_BATCH = 500;
const PAGE_SIZES = Object.freeze([10, 25, 50, 100] as const);
const DEFAULT_PAGE_SIZE = 25;
const PAGE_MAX = 1_000_000;
const ID_MAX_LENGTH = 255;

const QUERY_INVALID = "CSRM shared view query is invalid.";
const BODY_INVALID = "CSRM shared view change is invalid.";
const NOT_FOUND = "CSRM shared view was not found.";
const CHANGED = "CSRM shared view changed since it was read.";
const NOT_ELIGIBLE = "CSRM shared views are owned only by an active Security Analyst.";

/** The rows whose newest instant is the moment a view was last shared (`sharedAt`). */
const SHARING_ACTIONS: readonly ChangeAction[] = Object.freeze(["shared", "sharing-restored"]);

/** The owner as the governance read needs them: their status and roles, never an email or a username. */
const GOVERNED_OWNER_POPULATE = {
  owner: {
    fields: ["documentId", "displayName", "accountStatus"],
    populate: { roles: { fields: ["name"], populate: { application: { fields: ["slug"] } } } },
  },
} as const;

const invalid = () => new SavedViewError(400, BODY_INVALID, "SAVED_VIEW_INVALID");
const notFound = () => new SavedViewError(404, NOT_FOUND);
const changed = () => new SavedViewError(409, CHANGED, "SHARED_VIEW_CHANGED");
const notEligible = () => new SavedViewError(409, NOT_ELIGIBLE, "VIEW_OWNER_NOT_ELIGIBLE");

type RoleRecord = { name?: unknown; application?: { slug?: unknown } | null };

function rolesOf(user: RecordValue): RoleRecord[] {
  return Array.isArray(user.roles) ? (user.roles as unknown[]).filter(isRecord) as RoleRecord[] : [];
}

/** Whether `roles` hold CSRM's human Security Analyst role (never the Security Analyst Agent; G-1). */
function holdsHumanSecurityAnalystRole(roles: readonly RoleRecord[]): boolean {
  return roles.some((role) => role.name === HUMAN_SECURITY_ANALYST_ROLE_NAME && isRecord(role.application) && role.application.slug === APPLICATION_SLUGS.CSRM);
}

/**
 * Who may own a shared register view (D-20; T-22-33): an eligible person (active, never the Security Analyst Agent or a
 * registered source service; the shared predicate of src/csrm/people/eligible-person.ts) who holds CSRM's human
 * Security Analyst role. Fails closed on a missing or malformed status or role list.
 */
export function isEligibleViewOwner(user: { accountStatus?: unknown; roles?: unknown; registeredSourceService?: boolean } | null | undefined): boolean {
  if (!user || !Array.isArray(user.roles)) return false;
  const roles = (user.roles as unknown[]).filter(isRecord) as RoleRecord[];
  return isEligiblePerson({ accountStatus: user.accountStatus, roles, registeredSourceService: user.registeredSourceService }) && holdsHumanSecurityAnalystRole(roles);
}

function governedOwnerOf(row: RecordValue): { owner: SharedViewOwner; record: RecordValue } | null {
  const owner = row.owner;
  if (!isRecord(owner) || typeof owner.documentId !== "string" || owner.documentId.length === 0) return null;
  return {
    owner: {
      documentId: owner.documentId,
      displayName: typeof owner.displayName === "string" ? owner.displayName : "",
      accountStatus: owner.accountStatus === "active" ? "active" : "inactive",
      holdsSecurityAnalyst: holdsHumanSecurityAnalystRole(rolesOf(owner)),
    },
    record: owner,
  };
}

/** A stored row as the Admin reads it, before `sharedAt`; null for a row without a readable key, name or owner. */
function itemOf(row: unknown): Omit<SharedViewGovernanceItem, "sharedAt"> | null {
  if (!isRecord(row) || typeof row.documentId !== "string" || !isSavedViewKey(row.viewKey) || typeof row.name !== "string") return null;
  const governed = governedOwnerOf(row);
  if (governed === null) return null;
  return {
    id: row.documentId,
    viewKey: row.viewKey,
    name: row.name,
    owner: governed.owner,
    // A registered source service never holds the human Security Analyst role, so the role and status decide here.
    ownerNeedsReplacing: !isEligibleViewOwner({ accountStatus: governed.record.accountStatus, roles: governed.record.roles }),
    updatedAt: instant(row.updatedAt),
  };
}

/** Each view's newest `shared` or `sharing-restored` row's instant, or null when none is recorded (shared before Phase 22). */
async function sharedAtOf(strapi: SharedViewGovernanceStrapi, ids: readonly string[]): Promise<Map<string, string>> {
  const rows = await readSubjectsChangeInstants(strapi, { subjectType: "shared-view", subjectRefs: ids, actions: SHARING_ACTIONS });
  const newest = new Map<string, string>();
  for (const row of rows) if (!newest.has(row.subjectRef)) newest.set(row.subjectRef, instant(row.createdAt));
  return newest;
}

async function withSharedAt(strapi: SharedViewGovernanceStrapi, items: ReadonlyArray<Omit<SharedViewGovernanceItem, "sharedAt">>): Promise<SharedViewGovernanceItem[]> {
  const sharedAt = await sharedAtOf(strapi, items.map((item) => item.id));
  return items.map((item) => ({ ...item, sharedAt: sharedAt.get(item.id) ?? null }));
}

function byKeyOwnerName(left: Omit<SharedViewGovernanceItem, "sharedAt">, right: Omit<SharedViewGovernanceItem, "sharedAt">): number {
  if (left.viewKey !== right.viewKey) return left.viewKey < right.viewKey ? -1 : 1;
  return compareText(left.owner.displayName, right.owner.displayName)
    || (left.owner.documentId < right.owner.documentId ? -1 : left.owner.documentId > right.owner.documentId ? 1 : 0)
    || compareText(left.name, right.name)
    || (left.id < right.id ? -1 : left.id > right.id ? 1 : 0);
}

type ListQuery = { ownerNeedsReplacing: boolean | null; page: number; pageSize: number };

const LIST_KEYS: ReadonlySet<string> = new Set(["ownerNeedsReplacing", "page", "pageSize"]);

function integerOf(value: unknown): number | null {
  return typeof value === "string" && /^[0-9]{1,7}$/u.test(value) ? Number(value) : null;
}

/** The list's closed query: `ownerNeedsReplacing` (`true` or `false`), `page` and `pageSize`; anything else is 400. */
export function parseSharedViewsQuery(query: unknown): ListQuery {
  const value = query === undefined || query === null ? {} : query;
  if (!isRecord(value) || !Object.keys(value).every((key) => LIST_KEYS.has(key))) throw new SavedViewError(400, QUERY_INVALID);
  let ownerNeedsReplacing: boolean | null = null;
  if (value.ownerNeedsReplacing !== undefined) {
    if (value.ownerNeedsReplacing !== "true" && value.ownerNeedsReplacing !== "false") throw new SavedViewError(400, QUERY_INVALID);
    ownerNeedsReplacing = value.ownerNeedsReplacing === "true";
  }
  const page = value.page === undefined ? 1 : integerOf(value.page);
  if (page === null || page < 1 || page > PAGE_MAX) throw new SavedViewError(400, QUERY_INVALID);
  const pageSize = value.pageSize === undefined ? DEFAULT_PAGE_SIZE : integerOf(value.pageSize);
  if (pageSize === null || !(PAGE_SIZES as readonly number[]).includes(pageSize)) throw new SavedViewError(400, QUERY_INVALID);
  return { ownerNeedsReplacing, page, pageSize };
}

/**
 * Every view shared with the analysts, across view keys, by view key, then owner, then name (D-20): with its owner's
 * status, whether the owner needs replacing (inactive, or no longer a human Security Analyst), when it was last shared
 * and when it last changed. Personal views are never read here. Never writes.
 */
export async function listSharedViews(strapi: SharedViewGovernanceStrapi, query: unknown): Promise<SharedViewList> {
  const parsed = parseSharedViewsQuery(query);
  const items: Array<Omit<SharedViewGovernanceItem, "sharedAt">> = [];
  for (let start = 0; ; start += LIST_BATCH) {
    const batch = await views(strapi).findMany({ filters: { visibility: SHARED }, populate: GOVERNED_OWNER_POPULATE, sort: ["id:asc"], start, limit: LIST_BATCH });
    for (const row of batch) {
      const item = itemOf(row);
      if (item !== null && (parsed.ownerNeedsReplacing === null || item.ownerNeedsReplacing === parsed.ownerNeedsReplacing)) items.push(item);
    }
    if (batch.length < LIST_BATCH) break;
  }
  items.sort(byKeyOwnerName);
  const total = items.length;
  const page = items.slice((parsed.page - 1) * parsed.pageSize, parsed.page * parsed.pageSize);
  return {
    data: await withSharedAt(strapi, page),
    meta: { pagination: { page: parsed.page, pageSize: parsed.pageSize, pageCount: Math.ceil(total / parsed.pageSize), total } },
  };
}

function textOf(value: unknown): string | null {
  return typeof value === "string" && value.length >= 1 && value.length <= ID_MAX_LENGTH ? value : null;
}

/** An instant the page loaded the view at, as the list served it; anything that is not a date-time is invalid. */
function versionOf(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 64) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function onlyKeys(body: RecordValue, keys: readonly string[]): boolean {
  return Object.keys(body).every((key) => keys.includes(key));
}

type TransferRequest = { ownerId: string } & ({ expectedUpdatedAt: string; undoOf?: undefined } | { undoOf: string; expectedUpdatedAt?: undefined });

/** `{ ownerId, expectedUpdatedAt }`, or `{ ownerId, undoOf }` as the Undo of this Admin's latest transfer; else 400. */
function parseTransfer(body: unknown): TransferRequest {
  if (!isRecord(body) || !onlyKeys(body, ["ownerId", "expectedUpdatedAt", "undoOf"])) throw invalid();
  const ownerId = textOf(body.ownerId);
  if (ownerId === null || (body.expectedUpdatedAt === undefined) === (body.undoOf === undefined)) throw invalid();
  if (body.undoOf !== undefined) {
    const undoOf = textOf(body.undoOf);
    if (undoOf === null) throw invalid();
    return { ownerId, undoOf };
  }
  const expectedUpdatedAt = versionOf(body.expectedUpdatedAt);
  if (expectedUpdatedAt === null) throw invalid();
  return { ownerId, expectedUpdatedAt };
}

async function readView(strapi: SharedViewGovernanceStrapi, viewId: string): Promise<RecordValue | null> {
  const row = await views(strapi).findOne({ documentId: viewId, populate: GOVERNED_OWNER_POPULATE });
  return isRecord(row) && isSavedViewKey(row.viewKey) && typeof row.name === "string" && governedOwnerOf(row) !== null ? row : null;
}

/** The view row's lock, bound to the act's transaction: the saved-view table alone (release-baseline's `forUpdate` form). */
async function lockViewRow(strapi: SharedViewGovernanceStrapi, viewId: string, context: SavedViewLockContext): Promise<void> {
  const query = strapi.db.queryBuilder(SAVED_VIEW_UID);
  query.select(["id"]);
  query.where({ documentId: viewId });
  query.forUpdate();
  query.transacting(context.trx);
  await query.execute<unknown>();
}

/**
 * The view as it stands under the locks, or the refusal: gone is 404; an owner other than the one the unlocked read saw
 * is 409 SHARED_VIEW_CHANGED.
 */
async function lockedView(strapi: SharedViewGovernanceStrapi, viewId: string, ownerSeen: string, context: SavedViewLockContext): Promise<RecordValue> {
  await lockViewRow(strapi, viewId, context);
  const row = await readView(strapi, viewId);
  if (row === null) throw notFound();
  if (governedOwnerOf(row)?.owner.documentId !== ownerSeen) throw changed();
  return row;
}

/** A person as the transfer reads them: status, roles and name only; null when no IdamBox User has the id. */
async function personOf(strapi: SharedViewGovernanceStrapi, documentId: string): Promise<RecordValue | null> {
  const users = strapi.documents(IDAMBOX_USER_UID) as { findOne: (query: RecordValue) => Promise<unknown> };
  const user = await users.findOne({
    documentId,
    fields: ["documentId", "displayName", "accountStatus"],
    populate: { roles: { fields: ["name"], populate: { application: { fields: ["slug"] } } } },
  });
  return isRecord(user) && user.documentId === documentId ? user : null;
}

/** The view's newest change row (any area writes one subject's rows in order), with its actor; null when none. */
async function newestChangeOf(strapi: SharedViewGovernanceStrapi, viewId: string): Promise<RecordValue | null> {
  const [row] = await readConfigurationChangeRows(strapi, { subjectType: "shared-view", subjectRef: viewId }, 1);
  return isRecord(row) ? row : null;
}

/** One recorded field of a change row, as written. */
function fieldOf(row: RecordValue, field: string): { before: unknown; after: unknown } | null {
  const changes = isRecord(row.changes) ? row.changes : null;
  const fields = changes !== null && Array.isArray(changes.fields) ? (changes.fields as unknown[]).filter(isRecord) : [];
  const found = fields.find((entry) => entry.field === field);
  return found ? { before: found.before, after: found.after } : null;
}

function actorIdOf(row: RecordValue): string | null {
  return isRecord(row.actor) && typeof row.actor.documentId === "string" ? row.actor.documentId : null;
}

/** Whether `undoOf` names this Admin's own `action` row and it is the view's newest row: only then is the Undo exact. */
async function isUndoable(strapi: SharedViewGovernanceStrapi, viewId: string, undoOf: string, action: ChangeAction, actor: SharedViewGovernanceActor): Promise<RecordValue | null> {
  const newest = await newestChangeOf(strapi, viewId);
  if (newest === null || newest.documentId !== undoOf || newest.action !== action || actorIdOf(newest) !== actor.documentId) return null;
  return newest;
}

async function record(strapi: SharedViewGovernanceStrapi, entry: Omit<ConfigurationChangeInput, "area" | "subjectType" | "origin" | "actorDocumentId">, actor: SharedViewGovernanceActor): Promise<string> {
  const [changeId] = await writeConfigurationChanges(strapi, [{ ...entry, area: "shared-views", subjectType: "shared-view", origin: "csrm", actorDocumentId: actor.documentId }]);
  return changeId;
}

async function answer(strapi: SharedViewGovernanceStrapi, row: unknown, changeId: string | null): Promise<SharedViewActResult> {
  const item = itemOf(row);
  if (item === null) throw new Error("CSRM shared view could not be read back.");
  const [data] = await withSharedAt(strapi, [item]);
  return { data, meta: { changeId } };
}

/**
 * Hands a shared view to a new owner (D-20; T-22-33, T-22-34): `{ ownerId, expectedUpdatedAt }` to an active human
 * Security Analyst (else 409 VIEW_OWNER_NOT_ELIGIBLE), or `{ ownerId, undoOf }` back to the previous owner, only while
 * `undoOf` is this Admin's own `transferred` row, the view's newest, and names that owner (else 409 SHARED_VIEW_CHANGED),
 * and only while that owner is still eligible (else 409 VIEW_OWNER_NOT_ELIGIBLE, the forward transfer's own refusal;
 * 22-REVIEW-BACKEND LW-03). Under both owners' locks then the view row: the view stays shared and its definition
 * untouched; the new owner's name uniqueness (409 SAVED_VIEW_NAME_TAKEN) and 50-view limit (409 SAVED_VIEW_LIMIT) are
 * checked under the new owner's lock. One `transferred` row records the owner's display names and ids.
 */
export async function transferSharedView(
  strapi: SharedViewGovernanceStrapi,
  input: { actor: SharedViewGovernanceActor; viewId: unknown; body: unknown },
): Promise<SharedViewActResult> {
  const viewId = viewIdOf(input.viewId);
  const request = parseTransfer(input.body);
  const seen = await readView(strapi, viewId);
  if (seen === null || seen.visibility !== SHARED) throw notFound();
  const ownerSeen = governedOwnerOf(seen)!.owner;
  if (request.ownerId === ownerSeen.documentId) throw invalid();
  return withOwnerLocks(strapi, [ownerSeen.documentId, request.ownerId], async (context) => {
    const row = await lockedView(strapi, viewId, ownerSeen.documentId, context);
    if (row.visibility !== SHARED) throw changed();
    const current = governedOwnerOf(row)!.owner;
    if (request.undoOf !== undefined) {
      const undone = await isUndoable(strapi, viewId, request.undoOf, "transferred", input.actor);
      const ids = undone === null ? null : fieldOf(undone, "ownerId");
      if (ids === null || ids.before !== request.ownerId || ids.after !== current.documentId) throw changed();
    } else if (instant(row.updatedAt) !== request.expectedUpdatedAt) {
      throw changed();
    }
    const person = await personOf(strapi, request.ownerId);
    if (person === null) throw notEligible();
    const registeredSourceService = await isRegisteredSourceServiceUser(strapi as never, request.ownerId);
    if (!isEligibleViewOwner({ accountStatus: person.accountStatus, roles: person.roles, registeredSourceService })) throw notEligible();
    const viewKey = row.viewKey as Parameters<typeof ownViews>[2];
    const name = String(row.name);
    const own = await ownViews(strapi, request.ownerId, viewKey);
    assertNameFree(own, name, viewId);
    assertRoomForAnother(own);
    const updated = await views(strapi).update({ documentId: viewId, data: { owner: request.ownerId }, populate: GOVERNED_OWNER_POPULATE });
    const newName = typeof person.displayName === "string" ? person.displayName : "";
    const changeId = await record(strapi, {
      subjectRef: viewId,
      subjectLabel: name,
      action: "transferred",
      fields: [
        { field: "owner", before: current.displayName, after: newName },
        { field: "ownerId", before: current.documentId, after: request.ownerId },
      ],
    }, input.actor);
    return answer(strapi, updated, changeId);
  });
}

type RenameRequest = { name: string; expectedUpdatedAt: string };

/** `{ name, expectedUpdatedAt }`: the name trimmed to 1 to 80 characters (18's bound); else 400. */
function parseRename(body: unknown): RenameRequest {
  if (!isRecord(body) || !onlyKeys(body, ["name", "expectedUpdatedAt"])) throw invalid();
  const name = parseName(body.name);
  const expectedUpdatedAt = versionOf(body.expectedUpdatedAt);
  if (name === null || expectedUpdatedAt === null) throw invalid();
  return { name, expectedUpdatedAt };
}

/** `{ expectedUpdatedAt }`; else 400. */
function parseUnshare(body: unknown): { expectedUpdatedAt: string } {
  if (!isRecord(body) || !onlyKeys(body, ["expectedUpdatedAt"])) throw invalid();
  const expectedUpdatedAt = versionOf(body.expectedUpdatedAt);
  if (expectedUpdatedAt === null) throw invalid();
  return { expectedUpdatedAt };
}

/** `{ undoOf }`; else 400. */
function parseRestore(body: unknown): { undoOf: string } {
  if (!isRecord(body) || !onlyKeys(body, ["undoOf"])) throw invalid();
  const undoOf = textOf(body.undoOf);
  if (undoOf === null) throw invalid();
  return { undoOf };
}

/**
 * A shared view as the act's locks find it: read unlocked to learn the owner (gone or not shared is 404), then, under the
 * owner's lock and the view row's, read again; a stale `expectedUpdatedAt`, another owner or a view no longer shared is
 * 409 SHARED_VIEW_CHANGED.
 */
async function withSharedViewLocked<T>(
  strapi: SharedViewGovernanceStrapi,
  viewId: string,
  expectedUpdatedAt: string,
  work: (row: RecordValue, owner: SharedViewOwner) => Promise<T>,
): Promise<T> {
  const seen = await readView(strapi, viewId);
  if (seen === null || seen.visibility !== SHARED) throw notFound();
  const ownerSeen = governedOwnerOf(seen)!.owner;
  return withOwnerLocks(strapi, [ownerSeen.documentId], async (context) => {
    const row = await lockedView(strapi, viewId, ownerSeen.documentId, context);
    if (row.visibility !== SHARED || instant(row.updatedAt) !== expectedUpdatedAt) throw changed();
    return work(row, governedOwnerOf(row)!.owner);
  });
}

/**
 * Renames a shared view (D-20; 22-UI-SPEC §8): `{ name, expectedUpdatedAt }`, the name unique for its owner and table
 * ignoring case (409 SAVED_VIEW_NAME_TAKEN), under the owner's lock then the view row. One `renamed` row records the
 * names; a rename to the name the view already has answers the view and writes nothing (`changeId` null).
 */
export async function renameSharedView(
  strapi: SharedViewGovernanceStrapi,
  input: { actor: SharedViewGovernanceActor; viewId: unknown; body: unknown },
): Promise<SharedViewActResult> {
  const viewId = viewIdOf(input.viewId);
  const request = parseRename(input.body);
  return withSharedViewLocked(strapi, viewId, request.expectedUpdatedAt, async (row, owner) => {
    const before = String(row.name);
    if (before === request.name) return answer(strapi, row, null);
    assertNameFree(await ownViews(strapi, owner.documentId, row.viewKey as Parameters<typeof ownViews>[2]), request.name, viewId);
    const updated = await views(strapi).update({ documentId: viewId, data: { name: request.name }, populate: GOVERNED_OWNER_POPULATE });
    const changeId = await record(strapi, { subjectRef: viewId, subjectLabel: request.name, action: "renamed", fields: [{ field: "name", before, after: request.name }] }, input.actor);
    return answer(strapi, updated, changeId);
  });
}

/**
 * Stops sharing a view (D-20): `{ expectedUpdatedAt }`; it returns to its owner as `personal`, gone from every other
 * analyst's list. One `unshared` row records it; its id is the Undo's `undoOf`.
 */
export async function unshareSharedView(
  strapi: SharedViewGovernanceStrapi,
  input: { actor: SharedViewGovernanceActor; viewId: unknown; body: unknown },
): Promise<SharedViewActResult> {
  const viewId = viewIdOf(input.viewId);
  const request = parseUnshare(input.body);
  return withSharedViewLocked(strapi, viewId, request.expectedUpdatedAt, async (row) => {
    const updated = await views(strapi).update({ documentId: viewId, data: { visibility: PERSONAL }, populate: GOVERNED_OWNER_POPULATE });
    const changeId = await record(strapi, { subjectRef: viewId, subjectLabel: String(row.name), action: "unshared", fields: [{ field: "visibility", before: SHARED, after: PERSONAL }] }, input.actor);
    return answer(strapi, updated, changeId);
  });
}

/**
 * Shares a view again as the exact Undo of this Admin's unshare (D-20): `{ undoOf }`, only while the view is still its
 * owner's `personal` view and `undoOf` is this Admin's own `unshared` row, the view's newest (else 409
 * SHARED_VIEW_CHANGED). A view that is gone is 404. One `sharing-restored` row records it, and gives `sharedAt`.
 */
export async function restoreSharedViewSharing(
  strapi: SharedViewGovernanceStrapi,
  input: { actor: SharedViewGovernanceActor; viewId: unknown; body: unknown },
): Promise<SharedViewActResult> {
  const viewId = viewIdOf(input.viewId);
  const request = parseRestore(input.body);
  const seen = await readView(strapi, viewId);
  if (seen === null) throw notFound();
  if (seen.visibility !== PERSONAL) throw changed();
  const ownerSeen = governedOwnerOf(seen)!.owner;
  return withOwnerLocks(strapi, [ownerSeen.documentId], async (context) => {
    const row = await lockedView(strapi, viewId, ownerSeen.documentId, context);
    if (row.visibility !== PERSONAL || await isUndoable(strapi, viewId, request.undoOf, "unshared", input.actor) === null) throw changed();
    const updated = await views(strapi).update({ documentId: viewId, data: { visibility: SHARED }, populate: GOVERNED_OWNER_POPULATE });
    const changeId = await record(strapi, { subjectRef: viewId, subjectLabel: String(row.name), action: "sharing-restored", fields: [{ field: "visibility", before: PERSONAL, after: SHARED }] }, input.actor);
    return answer(strapi, updated, changeId);
  });
}
