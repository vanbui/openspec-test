import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";

import { APPLICATION_SLUGS } from "./application-slugs";

/*
 * Role ownership invariants (records 1, 2, 3 and 5; docs/contract-gaps/lms-role-application.md and siblings).
 *
 * Inactive until the complete approved schema is registered: Role.application, Role.birthright,
 * Role.birthrightApplicationKey and IdamBoxUser.grantsGeneration. A partial registration fails closed. Every check
 * runs inside the identity write transaction that registerIdentityWrites already opens, and before a deciding read
 * the affected Applications are locked in ascending documentId order (PostgreSQL FOR UPDATE; SQLite already holds
 * the database write lock).
 */

const ROLE = "api::role.role";
const FUNCTION = "api::function.function";
const APPLICATION = "api::application.application";
const USER = "api::idambox-user.idambox-user";

export const ROLE_REFUSALS = Object.freeze({
  required: "IDAMBOX_ROLE_APPLICATION_REQUIRED",
  mismatch: "IDAMBOX_ROLE_APPLICATION_MISMATCH",
  inUse: "IDAMBOX_APPLICATION_IN_USE",
  conflict: "IDAMBOX_ROLE_BIRTHRIGHT_CONFLICT",
  forbiddenApplication: "IDAMBOX_ROLE_BIRTHRIGHT_FORBIDDEN_APPLICATION",
  keyMismatch: "IDAMBOX_ROLE_BIRTHRIGHT_KEY_MISMATCH",
  partialSchema: "IDAMBOX_ROLE_OWNERSHIP_SCHEMA_PARTIAL",
  generation: "IAM_IDENTITY_FORBIDDEN",
});

export class RoleInvariantError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = "RoleInvariantError";
  }
}

type MetadataHost = Pick<Core.Strapi, "db">;
type AttributeMap = Record<string, unknown>;

function attributes(strapi: MetadataHost, uid: string): AttributeMap {
  return (strapi.db.metadata.get(uid)?.attributes ?? {}) as AttributeMap;
}

/** `legacy` before 01-05h, `complete` once every approved attribute is registered; anything between fails closed. */
export function roleOwnershipSchema(strapi: MetadataHost): "legacy" | "complete" {
  const role = attributes(strapi, ROLE);
  const present = [
    "application" in role, "birthright" in role, "birthrightApplicationKey" in role, "grantsGeneration" in attributes(strapi, USER),
  ];
  if (present.every(Boolean)) return "complete";
  if (!present.some(Boolean)) return "legacy";
  throw new RoleInvariantError(ROLE_REFUSALS.partialSchema);
}

// ---------------------------------------------------------------------------------------------------------------
// Physical layout, discovered from metadata.

type JoinTable = { name: string; joinColumn: { name: string; referencedColumn: string }; inverseJoinColumn: { name: string; referencedColumn: string } };
type UniqueColumn = { table: string; column: string; index: string };

function columnName(strapi: MetadataHost, uid: string, attribute: string): string {
  const value = attributes(strapi, uid)[attribute] as { columnName?: string } | undefined;
  if (!value?.columnName) throw new Error("IDAMBOX_ROLE_DATABASE_METADATA_MISSING");
  return value.columnName;
}

function joinTable(strapi: MetadataHost, uid: string, attribute: string): JoinTable {
  const value = attributes(strapi, uid)[attribute] as { type?: string; joinTable?: JoinTable } | undefined;
  if (value?.type !== "relation" || !value.joinTable?.inverseJoinColumn) throw new Error("IDAMBOX_ROLE_DATABASE_METADATA_MISSING");
  return value.joinTable;
}

function uniqueColumn(table: string, column: string): UniqueColumn {
  // Bounded identifiers fit PostgreSQL's 63-byte limit, as the IAM invariants do.
  const digest = createHash("sha256").update(JSON.stringify([table, column])).digest("hex").slice(0, 24);
  return { table, column, index: `idambox_unique_${digest}` };
}

export function roleDatabaseLayout(strapi: MetadataHost) {
  const role = strapi.db.metadata.get(ROLE);
  const application = strapi.db.metadata.get(APPLICATION);
  const owner = joinTable(strapi, ROLE, "application");
  return {
    roleTable: role.tableName,
    roleId: columnName(strapi, ROLE, "id"),
    roleBirthright: columnName(strapi, ROLE, "birthright"),
    roleKey: columnName(strapi, ROLE, "birthrightApplicationKey"),
    applicationTable: application.tableName,
    applicationId: columnName(strapi, APPLICATION, "id"),
    applicationDocumentId: columnName(strapi, APPLICATION, "documentId"),
    owner,
    uniqueColumns: [
      uniqueColumn(application.tableName, columnName(strapi, APPLICATION, "slug")),
      uniqueColumn(role.tableName, columnName(strapi, ROLE, "birthrightApplicationKey")),
      uniqueColumn(owner.name, owner.joinColumn.name),
    ],
  };
}

async function hasUniqueColumn(strapi: MetadataHost, invariant: UniqueColumn): Promise<boolean> {
  const indexes = await strapi.db.dialect.schemaInspector.getIndexes(invariant.table);
  return indexes.some((index) => index.type === "unique" && index.columns.length === 1 && index.columns[0] === invariant.column);
}

async function assertConsistentRows(strapi: MetadataHost): Promise<void> {
  const layout = roleDatabaseLayout(strapi);
  const connection = (table: string) => strapi.db.getConnection(table);
  for (const invariant of layout.uniqueColumns) {
    const duplicate = await connection(invariant.table).select(invariant.column).whereNotNull(invariant.column)
      .groupBy(invariant.column).havingRaw("count(*) > 1").first();
    if (duplicate) throw new RoleInvariantError(invariant.column === layout.roleKey ? ROLE_REFUSALS.conflict : "IDAMBOX_DATABASE_DUPLICATE_ROW");
  }
  // Every Role's key equals its owner's documentId when it is a birthright, else NULL. NULL birthright counts as false.
  const rows = await connection(`${layout.roleTable} as role`)
    .leftJoin(`${layout.owner.name} as link`, `link.${layout.owner.joinColumn.name}`, `role.${layout.owner.joinColumn.referencedColumn}`)
    .leftJoin(`${layout.applicationTable} as app`, `app.${layout.owner.inverseJoinColumn.referencedColumn}`, `link.${layout.owner.inverseJoinColumn.name}`)
    .select(`role.${layout.roleId} as id`, `role.${layout.roleBirthright} as birthright`, `role.${layout.roleKey} as storedKey`,
      `app.${layout.applicationDocumentId} as owner`) as Array<{ id: number; birthright: unknown; storedKey: string | null; owner: string | null }>;
  for (const row of rows) {
    const expected = isTrue(row.birthright) ? row.owner ?? "__missing_owner__" : null;
    if ((row.storedKey ?? null) !== expected) throw new RoleInvariantError(ROLE_REFUSALS.keyMismatch);
  }
}

function isTrue(value: unknown): boolean {
  return value === true || value === 1 || value === "1" || value === "t" || value === "true";
}

/** After schema sync and the slug migration, before the ownership migration: indexes exist, rows are consistent. */
export async function ensureRoleDatabaseInvariants(strapi: MetadataHost): Promise<void> {
  if (roleOwnershipSchema(strapi) === "legacy") return;
  await assertConsistentRows(strapi);
  for (const invariant of roleDatabaseLayout(strapi).uniqueColumns) {
    if (await hasUniqueColumn(strapi, invariant)) continue;
    try {
      await strapi.db.getSchemaConnection().alterTable(invariant.table, (table) => {
        table.unique([invariant.column], { indexName: invariant.index });
      });
    } catch (error) {
      // A simultaneous boot may have created the same index. Any other failure stays fatal.
      if (!(await hasUniqueColumn(strapi, invariant))) throw error;
    }
  }
  await assertRoleDatabaseInvariants(strapi);
}

export async function assertRoleDatabaseInvariants(strapi: MetadataHost): Promise<void> {
  if (roleOwnershipSchema(strapi) === "legacy") return;
  await assertConsistentRows(strapi);
  for (const invariant of roleDatabaseLayout(strapi).uniqueColumns) {
    if (!(await hasUniqueColumn(strapi, invariant))) throw new Error("IDAMBOX_DATABASE_UNIQUE_INDEX_MISSING");
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Write guard, called by registerIdentityWrites inside its transaction for Role, Function, Application and user writes.

type Ref = { id: number; documentId: string; slug?: string };
type WriteContext = { uid: string; action: string; params: { documentId?: string; data?: Record<string, unknown> } };
type RoleRow = {
  id: number; documentId: string; birthright: boolean | null; birthrightApplicationKey: string | null; application: Ref | null;
  functions?: Array<{ documentId: string; application: Ref | null }>;
};
type MigrationScope = { kind: "roleOwnership"; roleDocumentId: string } | { kind: "generationBackfill"; userDocumentId: string };

const migration = new AsyncLocalStorage<MigrationScope>();

/** Ownership migration only: one Role write whose source-service pre-validation is deferred to after the write. */
export function runRoleOwnershipMigrationWrite<T>(roleDocumentId: string, work: () => Promise<T>): Promise<T> {
  return migration.run({ kind: "roleOwnership", roleDocumentId }, work);
}

/** Backfill only: exactly NULL -> 0 on one user, with no other field and no deactivation side effect. */
export function runGrantsGenerationBackfill<T>(userDocumentId: string, work: () => Promise<T>): Promise<T> {
  return migration.run({ kind: "generationBackfill", userDocumentId }, work);
}

export function isRoleOwnershipMigrationWrite(context: WriteContext): boolean {
  const active = migration.getStore();
  return active?.kind === "roleOwnership" && context.uid === ROLE && context.action === "update"
    && context.params.documentId === active.roleDocumentId
    && Object.keys(context.params.data ?? {}).every((key) => key === "application" || key === "birthright");
}

export function isGrantsGenerationBackfill(context: WriteContext, stored: { grantsGeneration?: unknown } | null): boolean {
  const active = migration.getStore();
  const data = context.params.data ?? {};
  return active?.kind === "generationBackfill" && context.uid === USER && context.action === "update"
    && context.params.documentId === active.userDocumentId && Object.keys(data).length === 1 && data.grantsGeneration === 0
    && stored !== null && stored.grantsGeneration == null;
}

/**
 * grantsGeneration is server-owned (record 5): absent on create takes the default 0, a supplied create value must be
 * 0, and an update may only repeat the stored value. Applies to every caller: admin, Content Manager, SCIM, internal.
 */
export function guardGrantsGenerationInput(strapi: MetadataHost, action: string, data: Record<string, unknown>,
  stored: { grantsGeneration?: unknown } | null): void {
  if (roleOwnershipSchema(strapi) === "legacy" || !("grantsGeneration" in data)) return;
  const value = data.grantsGeneration;
  if (action === "create" ? value !== 0 : value !== (stored?.grantsGeneration ?? null)) {
    throw new Error(ROLE_REFUSALS.generation);
  }
}

function applicationWhere(ref: unknown): Record<string, unknown> | null {
  if (typeof ref === "number" || (typeof ref === "string" && /^\d+$/.test(ref))) return { id: Number(ref) };
  if (typeof ref === "string" && ref) return { documentId: ref };
  if (typeof ref !== "object" || ref === null) return null;
  const value = ref as { id?: unknown; documentId?: unknown };
  if (typeof value.documentId === "string" && value.documentId) return { documentId: value.documentId };
  if (typeof value.id === "number" || (typeof value.id === "string" && /^\d+$/.test(value.id))) return { id: Number(value.id) };
  return null;
}

async function findApplication(strapi: Core.Strapi, ref: unknown): Promise<Ref> {
  const where = applicationWhere(ref);
  const row = where ? await strapi.db.query(APPLICATION).findOne({ where, select: ["id", "documentId", "slug"] }) as Ref | null : null;
  if (!row) throw new RoleInvariantError(ROLE_REFUSALS.required);
  return row;
}

/** The single owner a manyToOne relation input leaves, from every Document Service and Content Manager form. */
async function nextOwner(strapi: Core.Strapi, current: Ref | null, input: unknown): Promise<Ref | null> {
  if (input === undefined) return current;
  if (input === null) return null;
  if (Array.isArray(input)) {
    if (input.length > 1) throw new RoleInvariantError(ROLE_REFUSALS.required);
    return input.length ? findApplication(strapi, input[0]) : null;
  }
  if (typeof input !== "object") return findApplication(strapi, input);
  const relation = input as Record<string, unknown>;
  if ("id" in relation || "documentId" in relation) return findApplication(strapi, relation);
  if (Object.keys(relation).some((key) => !["set", "connect", "disconnect", "options"].includes(key))) {
    throw new RoleInvariantError(ROLE_REFUSALS.required);
  }
  const list = (value: unknown): unknown[] => (value === undefined || value === null ? [] : Array.isArray(value) ? value : [value]);
  if ("set" in relation) return nextOwner(strapi, null, list(relation.set));
  let owner = current;
  for (const ref of list(relation.disconnect)) {
    const target = await findApplication(strapi, ref);
    if (owner && target.documentId === owner.documentId) owner = null;
  }
  const connect = list(relation.connect);
  if (connect.length > 1) throw new RoleInvariantError(ROLE_REFUSALS.required);
  if (connect.length) owner = await findApplication(strapi, connect[0]);
  return owner;
}

async function lockApplications(strapi: Core.Strapi, trx: Knex.Transaction, documentIds: Array<string | undefined>): Promise<void> {
  const ids = [...new Set(documentIds.filter((id): id is string => typeof id === "string"))].sort();
  // SQLite: the identity transaction already holds the database write lock before any deciding read.
  if (!ids.length || strapi.db.dialect.client !== "postgres") return;
  const layout = roleDatabaseLayout(strapi);
  await trx(layout.applicationTable).select(layout.applicationId).whereIn(layout.applicationDocumentId, ids)
    .orderBy(layout.applicationDocumentId).forUpdate();
}

const OWNER = { select: ["id", "documentId", "slug"] };

function readRole(strapi: Core.Strapi, documentId: string): Promise<RoleRow | null> {
  return strapi.db.query(ROLE).findOne({
    where: { documentId },
    populate: { application: OWNER, functions: { select: ["documentId"], populate: { application: OWNER } } },
  }) as Promise<RoleRow | null>;
}

/** Before the write: lock, derive the birthright key into the write data, and refuse what can be refused up front. */
export async function guardRoleOwnershipWrite(strapi: Core.Strapi, trx: Knex.Transaction, context: WriteContext): Promise<void> {
  if (roleOwnershipSchema(strapi) === "legacy") return;
  const { uid, action, params } = context;
  if (uid === APPLICATION && action === "delete" && params.documentId) {
    await lockApplications(strapi, trx, [params.documentId]);
    const owned = await strapi.db.query(ROLE).count({ where: { application: { documentId: params.documentId } } });
    if (owned) throw new RoleInvariantError(ROLE_REFUSALS.inUse);
    return;
  }
  if (uid !== ROLE || !["create", "update"].includes(action)) return;
  const data = params.data ?? {};
  const before = action === "update" && params.documentId ? await readRole(strapi, params.documentId) : null;
  const owner = await nextOwner(strapi, before?.application ?? null, data.application);
  await lockApplications(strapi, trx, [before?.application?.documentId, owner?.documentId]);
  // No owner: refused after the write by verifyRoleOwnershipWrite (IDAMBOX_ROLE_APPLICATION_REQUIRED), once the IAM
  // boundary's own checks have had their say; nothing is derived for it.
  if (!owner) return;
  if ("birthright" in data && typeof data.birthright !== "boolean") throw new RoleInvariantError(ROLE_REFUSALS.required);
  const birthright = (data.birthright as boolean | undefined) ?? before?.birthright === true;
  if (birthright && owner.slug === APPLICATION_SLUGS.IAM) throw new RoleInvariantError(ROLE_REFUSALS.forbiddenApplication);
  const key = birthright ? owner.documentId : null;
  if ("birthrightApplicationKey" in data && (data.birthrightApplicationKey ?? null) !== key) {
    throw new RoleInvariantError(ROLE_REFUSALS.keyMismatch);
  }
  if (key) {
    const holder = await strapi.db.query(ROLE).findOne({ where: { birthrightApplicationKey: key }, select: ["documentId"] }) as { documentId: string } | null;
    if (holder && holder.documentId !== params.documentId) throw new RoleInvariantError(ROLE_REFUSALS.conflict);
  }
  data.birthright = birthright;
  data.birthrightApplicationKey = key;
  params.data = data;
}

/** After the write, in the same transaction: the written Role, and every Role a Function write touches, is consistent. */
export async function verifyRoleOwnershipWrite(strapi: Core.Strapi, context: WriteContext, result: unknown): Promise<void> {
  if (roleOwnershipSchema(strapi) === "legacy") return;
  const { uid, action } = context;
  const id = (result as { documentId?: string } | null)?.documentId ?? context.params.documentId;
  if (!id || action === "delete") return;
  let roles: RoleRow[];
  if (uid === ROLE) {
    const role = await readRole(strapi, id);
    roles = role ? [role] : [];
  } else if (uid === FUNCTION) {
    const linked = await strapi.db.query(ROLE).findMany({ where: { functions: { documentId: id } }, select: ["documentId"] }) as Array<{ documentId: string }>;
    roles = (await Promise.all(linked.map((role) => readRole(strapi, role.documentId)))).filter((role): role is RoleRow => role !== null);
  } else {
    return;
  }
  for (const role of roles) {
    const owner = role.application;
    if (!owner) throw new RoleInvariantError(ROLE_REFUSALS.required);
    if ((role.functions ?? []).some((fn) => fn.application?.documentId !== owner.documentId)) {
      throw new RoleInvariantError(ROLE_REFUSALS.mismatch);
    }
    const key = role.birthright === true ? owner.documentId : null;
    if ((role.birthrightApplicationKey ?? null) !== key) throw new RoleInvariantError(ROLE_REFUSALS.keyMismatch);
  }
}

/** A unique violation on the birthright key, raised by the database, becomes the stable conflict code. */
export function translateRoleWriteError(strapi: MetadataHost, error: unknown): unknown {
  if (error instanceof RoleInvariantError) return error;
  let column: string;
  try {
    if (roleOwnershipSchema(strapi) === "legacy") return error;
    column = roleDatabaseLayout(strapi).roleKey;
  } catch {
    return error;
  }
  const text = `${(error as { code?: unknown })?.code ?? ""} ${String((error as { message?: unknown })?.message ?? error)}`;
  return /unique|23505|SQLITE_CONSTRAINT/i.test(text) && text.includes(column) ? new RoleInvariantError(ROLE_REFUSALS.conflict) : error;
}

// ---------------------------------------------------------------------------------------------------------------
// The IAM service Role (records 1 and 2): once ownership is registered it must be owned by iam and never a birthright.

type MaybeMetadataHost = { db?: { metadata?: { get: (uid: string) => { attributes?: AttributeMap } | undefined } } };

/** Strapi runtimes always expose metadata; only test doubles without a database read as the legacy schema. */
function ownershipActive(strapi: unknown): boolean {
  const host = strapi as MaybeMetadataHost;
  if (!host.db?.metadata) return false;
  return roleOwnershipSchema(host as MetadataHost) === "complete";
}

/** Populate for a service Role read: its Functions' Applications, and its own owner once registered. */
export function serviceRolePopulate(strapi: unknown, functionPopulate: Record<string, unknown> = { application: true }) {
  return ownershipActive(strapi)
    ? { functions: { populate: functionPopulate }, application: true }
    : { functions: { populate: functionPopulate } };
}

const beforeOwnership = new AsyncLocalStorage<true>();

/**
 * Boot only, between the slug migration and the ownership migration: an existing database's service Role has no owner
 * yet, so source revalidation in that window accepts an unowned, non-birthright service Role. A Role owned by another
 * Application, or a birthright, is still refused. The ownership migration then revalidates with the full check.
 */
export function runBeforeRoleOwnership<T>(work: () => Promise<T>): Promise<T> {
  return beforeOwnership.run(true, work);
}

export function serviceRoleOwnedByIam(strapi: unknown, role: { application?: { slug?: string } | null; birthright?: unknown } | undefined): boolean {
  if (!ownershipActive(strapi)) return true;
  if (beforeOwnership.getStore() && role && role.application == null) return role.birthright !== true;
  return role?.application?.slug === APPLICATION_SLUGS.IAM && role.birthright === false;
}

// ---------------------------------------------------------------------------------------------------------------
// The disable bump (record 5): one more on every active-to-inactive transition, in the same user write.

export const GRANTS_GENERATION_MAX = 2147483647;

export function nextGrantsGeneration(stored: unknown): number {
  const current = stored ?? 0;
  if (typeof current !== "number" || !Number.isInteger(current) || current < 0) throw new Error(ROLE_REFUSALS.generation);
  if (current >= GRANTS_GENERATION_MAX) throw new RoleInvariantError("IDAMBOX_GRANTS_GENERATION_EXHAUSTED");
  return current + 1;
}

/** Sets the bumped generation into a user update that disables an active account; anything else is untouched. */
export function bumpGrantsGenerationOnDisable(strapi: MetadataHost, user: { accountStatus?: unknown; grantsGeneration?: unknown } | null,
  data: Record<string, unknown>): void {
  if (roleOwnershipSchema(strapi) === "legacy" || user?.accountStatus !== "active" || data.accountStatus !== "inactive") return;
  data.grantsGeneration = nextGrantsGeneration(user.grantsGeneration);
}
