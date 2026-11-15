import { createHash } from "node:crypto";
import type { Core } from "@strapi/strapi";
import { assertJobRecord, JOB_UID } from "./contracts";

type DatabaseHost = Pick<Core.Strapi, "db">;
const USER_UID = "api::idambox-user.idambox-user";
const fields = ["id", "application", "type", "dedupeKey", "scopedDedupeKey", "payload", "payloadVersion", "status",
  "attempts", "maxAttempts", "generation", "nextAttemptAt", "leaseOwner", "leaseExpiresAt", "completedAt",
  "lastErrorCode", "userDocumentId"] as const;
type PhysicalIndex = { table: string; columns: string[]; unique: boolean; name: string };
type ObservedIndex = { name: string; columns: string[]; unique: boolean; complete: boolean };

function column(strapi: DatabaseHost, uid: string, attribute: string): string {
  const value = strapi.db.metadata.get(uid).attributes[attribute];
  if (!value || !("columnName" in value) || !value.columnName) throw new Error("JOB_DATABASE_COLUMN_METADATA_MISSING");
  return value.columnName;
}
function physicalIndex(table: string, columns: string[], unique: boolean): PhysicalIndex {
  const digest = createHash("sha256").update(JSON.stringify([table, columns, unique])).digest("hex").slice(0, 24);
  return { table, columns, unique, name: `job_${unique ? "unique" : "index"}_${digest}` };
}

/** All persisted identifiers, including relation links, come from the synced runtime metadata. */
export function jobDatabaseLayout(strapi: DatabaseHost) {
  const table = strapi.db.metadata.get(JOB_UID).tableName;
  const columns = Object.fromEntries(fields.map((field) => [field, column(strapi, JOB_UID, field)])) as Record<typeof fields[number], string>;
  const attribute = strapi.db.metadata.get(JOB_UID).attributes.idamboxUser;
  if (attribute?.type !== "relation" || !("joinTable" in attribute) || !attribute.joinTable
    || !("inverseJoinColumn" in attribute.joinTable)) throw new Error("JOB_DATABASE_RELATION_METADATA_MISSING");
  const link = attribute.joinTable;
  return {
    table, columns, link, userTable: strapi.db.metadata.get(USER_UID).tableName,
    userId: column(strapi, USER_UID, "id"), userDocumentId: column(strapi, USER_UID, "documentId"),
    indexes: [
      physicalIndex(table, [columns.scopedDedupeKey], true),
      physicalIndex(link.name, [link.joinColumn.name], true),
      physicalIndex(table, [columns.application, columns.status, columns.nextAttemptAt, columns.id], false),
      physicalIndex(table, [columns.status, columns.leaseExpiresAt], false),
      physicalIndex(table, [columns.userDocumentId], false),
    ],
  };
}

// The pinned schema inspector omits PostgreSQL id columns and index order and SQLite partial predicates.
// Inspect the catalogs directly so a partial, invalid, expression or differently ordered index is never accepted.
async function indexesOn(strapi: DatabaseHost, table: string): Promise<ObservedIndex[]> {
  const connection = strapi.db.connection;
  if (strapi.db.dialect.client === "sqlite") {
    const indexes = await connection.raw("PRAGMA index_list(??)", [table]) as { name: string; unique: number; partial: number }[];
    return Promise.all(indexes.map(async (index) => {
      const info = await connection.raw("PRAGMA index_xinfo(??)", [index.name]) as { name: string | null; key: number; coll: string }[];
      const keys = info.filter((entry) => entry.key === 1);
      return { name: index.name, columns: keys.map((entry) => entry.name ?? ""), unique: Boolean(index.unique),
        complete: !index.partial && keys.every((entry) => entry.name !== null && entry.coll === "BINARY") };
    }));
  }
  if (strapi.db.dialect.client !== "postgres") throw new Error("JOB_DATABASE_DIALECT_UNSUPPORTED");
  const result = await connection.raw(`
    SELECT i.relname AS name, ix.indisunique AS "unique",
      (ix.indisvalid AND ix.indisready AND ix.indpred IS NULL AND ix.indexprs IS NULL
        AND ix.indnatts = ix.indnkeyatts) AS complete,
      ARRAY(SELECT a.attname::text FROM unnest(ix.indkey) WITH ORDINALITY AS k(num, ord)
        JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = k.num ORDER BY k.ord) AS columns
    FROM pg_index ix JOIN pg_class t ON t.oid = ix.indrelid
      JOIN pg_class i ON i.oid = ix.indexrelid JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = ? AND t.relname = ?`, [strapi.db.getSchemaName() || "public", table]) as { rows: ObservedIndex[] };
  return result.rows;
}
function equivalent(observed: ObservedIndex, expected: PhysicalIndex): boolean {
  return observed.complete && observed.unique === expected.unique && observed.columns.length === expected.columns.length
    && observed.columns.every((name, index) => name === expected.columns[index]);
}
async function hasIndex(strapi: DatabaseHost, expected: PhysicalIndex): Promise<boolean> {
  const indexes = await indexesOn(strapi, expected.table);
  if (indexes.some((index) => index.name === expected.name && !equivalent(index, expected))) {
    throw new Error("JOB_DATABASE_INDEX_CONFLICT");
  }
  return indexes.some((index) => equivalent(index, expected));
}

async function assertConsistentRows(strapi: DatabaseHost): Promise<void> {
  const layout = jobDatabaseLayout(strapi);
  const query = (table: string) => strapi.db.getConnection(table);
  if (await query(layout.table).select(layout.columns.scopedDedupeKey).groupBy(layout.columns.scopedDedupeKey).havingRaw("count(*) > 1").first()) {
    throw new Error("JOB_DATABASE_DUPLICATE_SCOPED_KEY");
  }
  const tuple = [layout.columns.application, layout.columns.type, layout.columns.dedupeKey];
  if (await query(layout.table).select(tuple).groupBy(tuple).havingRaw("count(*) > 1").first()) {
    throw new Error("JOB_DATABASE_DUPLICATE_SCOPED_TUPLE");
  }
  const link = layout.link;
  if (await query(link.name).select(link.joinColumn.name).groupBy(link.joinColumn.name).havingRaw("count(*) > 1").first()) {
    throw new Error("JOB_DATABASE_USER_MISMATCH");
  }
  // An orphaned link is corruption even when no job row can lead a join to it.
  const orphan = await query(`${link.name} as binding`)
    .leftJoin(`${layout.table} as work`, `work.${link.joinColumn.referencedColumn}`, `binding.${link.joinColumn.name}`)
    .leftJoin(`${layout.userTable} as person`, `person.${link.inverseJoinColumn.referencedColumn}`, `binding.${link.inverseJoinColumn.name}`)
    .where((builder) => builder.whereNull(`work.${layout.columns.id}`).orWhereNull(`person.${layout.userId}`))
    .select(`binding.${link.joinColumn.name}`).first();
  if (orphan) throw new Error("JOB_DATABASE_USER_MISMATCH");
  // Read bounded pages without loading private payloads for the entire queue into memory.
  let after: number | undefined;
  for (;;) {
    const selection = Object.fromEntries(fields.map((field) => [field, `work.${layout.columns[field]}`]));
    const page = query(`${layout.table} as work`)
      .leftJoin(`${link.name} as binding`, `binding.${link.joinColumn.name}`, `work.${link.joinColumn.referencedColumn}`)
      .leftJoin(`${layout.userTable} as person`, `person.${link.inverseJoinColumn.referencedColumn}`, `binding.${link.inverseJoinColumn.name}`)
      .select({ ...selection, linkedUserDocumentId: `person.${layout.userDocumentId}` });
    if (after !== undefined) page.where(`work.${layout.columns.id}`, ">", after);
    const rows: Record<string, unknown>[] = await page.orderBy(`work.${layout.columns.id}`).limit(250);
    if (!rows.length) break;
    for (const row of rows) {
      // SQLite exposes serialized JSON; PostgreSQL already decodes jsonb.
      if (strapi.db.dialect.client === "sqlite" && typeof row.payload === "string") {
        try { row.payload = JSON.parse(row.payload); } catch { throw new Error("JOB_INVALID_RECORD"); }
      }
      assertJobRecord(row);
      const linked = row as typeof row & { linkedUserDocumentId?: unknown; id?: unknown };
      if ((row.userDocumentId ?? null) !== (linked.linkedUserDocumentId ?? null)) throw new Error("JOB_DATABASE_USER_MISMATCH");
      if (typeof linked.id !== "number" || !Number.isSafeInteger(linked.id) || linked.id < 1 || (after !== undefined && linked.id <= after)) throw new Error("JOB_INVALID_RECORD");
      after = linked.id;
    }
  }
  // A legacy one-to-one index on the target or stable key would prevent independent jobs for a user.
  for (const [table, columnName] of [[layout.table, layout.columns.userDocumentId], [link.name, link.inverseJoinColumn.name]]) {
    if ((await indexesOn(strapi, table)).some((index) => index.unique && index.columns.length === 1 && index.columns[0] === columnName)) {
      throw new Error("JOB_DATABASE_UNEXPECTED_UNIQUENESS");
    }
  }
}

export async function assertJobDatabaseInvariants(strapi: DatabaseHost): Promise<void> {
  await assertConsistentRows(strapi);
  for (const index of jobDatabaseLayout(strapi).indexes) {
    if (!(await hasIndex(strapi, index))) throw new Error("JOB_DATABASE_INDEX_MISSING");
  }
}
function indexAlreadyExists(error: unknown): boolean {
  const failure = error as { code?: unknown; message?: unknown } | null;
  return failure?.code === "42P07" || failure?.code === "23505"
    || (failure?.code === "SQLITE_ERROR" && typeof failure.message === "string" && /index .* already exists/.test(failure.message));
}

/** Every boot mode, after schema sync and before seeds or dispatch. Never repairs persisted rows. */
export async function ensureJobDatabaseInvariants(strapi: DatabaseHost): Promise<void> {
  await assertConsistentRows(strapi);
  for (const index of jobDatabaseLayout(strapi).indexes) {
    if (await hasIndex(strapi, index)) continue;
    try {
      await strapi.db.getSchemaConnection().alterTable(index.table, (table) => {
        if (index.unique) table.unique(index.columns, { indexName: index.name });
        else table.index(index.columns, index.name);
      });
    } catch (error) {
      // Only a competing creator followed by verified equivalent catalog state is acceptable.
      if (!indexAlreadyExists(error) || !(await hasIndex(strapi, index))) throw new Error("JOB_DATABASE_INDEX_CREATION_FAILED");
    }
  }
  await assertJobDatabaseInvariants(strapi);
}
