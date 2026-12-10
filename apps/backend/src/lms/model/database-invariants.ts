import type { Core } from "@strapi/strapi";
import { createHash } from "node:crypto";

type DatabaseHost = Pick<Core.Strapi, "db" | "contentTypes">;
// `link`: the key sits on a relation link table, on the column that references the related row (record 03-10).
type Key = { uid: string; attributes: readonly string[]; name: string; nullable?: boolean; link?: boolean };
type PhysicalKey = { table: string; columns: string[]; name: string; nullable?: boolean };
type ObservedIndex = { name: string; columns: string[]; unique: boolean; complete: boolean };

// Each family adds its approved keys here; persisted identifiers always come from metadata.
export const LMS_DATABASE_KEYS: readonly Key[] = [
  { uid: "api::lms-level.lms-level", attributes: ["name"], name: "lms_levels_name_uq" },
  { uid: "api::lms-level.lms-level", attributes: ["value"], name: "lms_levels_value_uq" },
  { uid: "api::lms-subject.lms-subject", attributes: ["name"], name: "lms_subjects_name_uq" },
  { uid: "api::lms-subject-level.lms-subject-level", attributes: ["uniqueKey"], name: "lms_subject_levels_unique_key_uq" },
  { uid: "api::lms-academic-period.lms-academic-period", attributes: ["year", "periodType", "sequence"], name: "lms_academic_periods_identity_uq" },
  { uid: "api::lms-campus.lms-campus", attributes: ["code"], name: "lms_campuses_code_uq", nullable: true },
  { uid: "api::lms-strand.lms-strand", attributes: ["uniqueKey"], name: "lms_strands_unique_key_uq" },
  { uid: "api::lms-knowledge-point.lms-knowledge-point", attributes: ["code"], name: "lms_knowledge_points_code_uq" },
  { uid: "api::lms-online-test-attempt.lms-online-test-attempt", attributes: ["studentTestKey"], name: "lms_online_test_attempts_student_test_key_uq" },
  { uid: "api::lms-online-test-answer.lms-online-test-answer", attributes: ["answerKey"], name: "lms_online_test_answers_answer_key_uq" },
  { uid: "api::lms-online-test-assignment.lms-online-test-assignment", attributes: ["studentTestKey"], name: "lms_online_test_assignments_student_test_key_uq" },
  { uid: "api::lms-exam-attempt-token.lms-exam-attempt-token", attributes: ["tokenHash"], name: "lms_exam_attempt_tokens_token_hash_uq" },
  { uid: "api::lms-question-set.lms-question-set", attributes: ["setKey"], name: "lms_question_sets_set_key_uq" },
  { uid: "api::lms-question-set-item.lms-question-set-item", attributes: ["itemKey"], name: "lms_question_set_items_item_key_uq" },
  { uid: "api::lms-question-attempt.lms-question-attempt", attributes: ["requestKey"], name: "lms_question_attempts_request_key_uq" },
  { uid: "api::lms-learner-profile.lms-learner-profile", attributes: ["idamboxUser"], name: "lms_learner_profiles_user_uq", link: true },
  { uid: "api::lms-event-log.lms-event-log", attributes: ["dedupeKey"], name: "lms_event_logs_dedupe_key_uq" },
  { uid: "api::lms-public-rate-limit-bucket.lms-public-rate-limit-bucket", attributes: ["bucketKey"], name: "lms_public_rate_limit_buckets_bucket_key_uq" },
];

function violation(): never { throw new Error("LMS_DATABASE_INVARIANT_VIOLATION"); }

/** Before schema sync: backfill old rows, then install the declared NOT NULL without losing relation links. */
export async function preparePracticeRequestKeys(strapi: DatabaseHost): Promise<void> {
  if (!["sqlite", "postgres"].includes(strapi.db.dialect.client)) throw new Error("LMS_DATABASE_DIALECT_UNSUPPORTED");
  const uid = "api::lms-question-attempt.lms-question-attempt";
  const table = strapi.db.metadata.get(uid).tableName;
  const schema = () => strapi.db.getSchemaConnection();
  if (!await schema().hasTable(table)) return; // Fresh databases get the exact declared schema in sync.
  const name = column(strapi, uid, "requestKey");
  const exists = await schema().hasColumn(table, name);
  await strapi.db.transaction(async ({ trx }) => {
    const rows = await strapi.db.query(uid).findMany({
      select: ["id", "documentId", ...(exists ? ["requestKey"] : [])],
      populate: { student: { select: ["documentId"] } },
    }) as { id: number; documentId: string; requestKey?: string | null; student?: { documentId?: string } | null }[];
    const seen = new Set<string>();
    const backfill: { id: number; key: string }[] = [];
    for (const row of rows) {
      let key = row.requestKey;
      if (key == null || key === "") {
        if (!row.student?.documentId || !row.documentId) return violation();
        key = createHash("sha256").update(JSON.stringify([row.student.documentId, "legacy", row.documentId])).digest("hex");
        backfill.push({ id: row.id, key });
      }
      if (!/^[a-f0-9]{64}$/.test(key) || seen.has(key)) return violation();
      seen.add(key);
    }
    // Validate every resulting key before any row or column is changed. DDL and backfill roll back together.
    if (!exists) await schema().alterTable(table, (builder) => { builder.string(name, 255).nullable(); }).transacting(trx);
    for (const row of backfill) await strapi.db.getConnection(table).transacting(trx).where({ id: row.id }).update({ [name]: row.key });
    if (strapi.db.dialect.client === "postgres" && (await strapi.db.getConnection(table).transacting(trx).columnInfo(name)).nullable !== false) {
      await schema().alterTable(table, (builder) => { builder.string(name, 255).notNullable().alter(); }).transacting(trx);
    }
  });
  // Schema sync never tightens an existing column. SQLite adds NOT NULL only by rebuilding the table, and a rebuild with
  // foreign keys on cascade-deletes the attempt's relation link rows; like Strapi's own schema update, rebuild with them
  // off (a pragma that is ignored inside a transaction), then refuse to boot on any dangling reference.
  if (strapi.db.dialect.client !== "sqlite" || (await strapi.db.getConnection(table).columnInfo(name)).nullable === false) return;
  await strapi.db.connection.raw("PRAGMA foreign_keys = OFF");
  try {
    await schema().alterTable(table, (builder) => { builder.string(name, 255).notNullable().alter(); });
  } finally {
    await strapi.db.connection.raw("PRAGMA foreign_keys = ON");
  }
  const links = Object.values(strapi.db.metadata.get(uid).attributes)
    .map((attribute) => (attribute as { joinTable?: { name: string } }).joinTable?.name).filter((link): link is string => !!link);
  for (const checked of [table, ...links]) {
    const dangling = await strapi.db.connection.raw("PRAGMA foreign_key_check(??)", [checked]) as unknown[];
    if (dangling.length > 0) return violation();
  }
}

function column(strapi: DatabaseHost, uid: string, attribute: string): string {
  const value = strapi.db.metadata.get(uid).attributes[attribute];
  if (!value || !("columnName" in value) || !value.columnName) return violation();
  return value.columnName;
}

/** The link table of a relation and its column that references the related row, from metadata only. */
function linkColumn(strapi: DatabaseHost, uid: string, attribute: string): { table: string; column: string } {
  const value = strapi.db.metadata.get(uid).attributes[attribute] as { joinTable?: { name?: string; inverseJoinColumn?: { name?: string } } } | undefined;
  const table = value?.joinTable?.name, name = value?.joinTable?.inverseJoinColumn?.name;
  if (!table || !name) return violation();
  return { table, column: name };
}

export function lmsDatabaseLayout(strapi: DatabaseHost): PhysicalKey[] {
  return LMS_DATABASE_KEYS.map((key) => {
    if (Buffer.byteLength(key.name, "utf8") > 63) return violation();
    if (key.link) {
      if (key.attributes.length !== 1) return violation();
      const link = linkColumn(strapi, key.uid, key.attributes[0]);
      return { table: link.table, columns: [link.column], name: key.name, nullable: key.nullable };
    }
    return { table: strapi.db.metadata.get(key.uid).tableName,
      columns: key.attributes.map((attribute) => column(strapi, key.uid, attribute)), name: key.name, nullable: key.nullable };
  });
}

/** Catalog definitions exclude partial, expression, invalid and differently ordered indexes. */
export async function lmsDatabaseIndexes(strapi: DatabaseHost, table: string): Promise<ObservedIndex[]> {
  const connection = strapi.db.connection;
  if (strapi.db.dialect.client === "sqlite") {
    const catalog = await connection.raw("SELECT name, sql FROM sqlite_master WHERE type = 'index' AND tbl_name = ?", [table]) as { name: string; sql: string | null }[];
    const indexes = await connection.raw("PRAGMA index_list(??)", [table]) as { name: string; unique: number; partial: number }[];
    return Promise.all(indexes.map(async (index) => {
      const info = await connection.raw("PRAGMA index_xinfo(??)", [index.name]) as { name: string | null; key: number; coll: string; desc: number }[];
      const keys = info.filter((entry) => entry.key === 1);
      return { name: index.name, columns: keys.map((entry) => entry.name ?? ""), unique: Boolean(index.unique),
        complete: catalog.some((entry) => entry.name === index.name) && !index.partial
          && keys.every((entry) => entry.name !== null && entry.coll === "BINARY" && !entry.desc) };
    }));
  }
  if (strapi.db.dialect.client !== "postgres") throw new Error("LMS_DATABASE_DIALECT_UNSUPPORTED");
  const result = await connection.raw(`
    SELECT i.relname AS name, ix.indisunique AS "unique",
      (ix.indisvalid AND ix.indisready AND ix.indpred IS NULL AND ix.indexprs IS NULL
        AND ix.indnatts = ix.indnkeyatts AND NOT EXISTS (SELECT 1 FROM unnest(ix.indoption) o WHERE o <> 0)) AS complete,
      ARRAY(SELECT a.attname::text FROM unnest(ix.indkey) WITH ORDINALITY AS k(num, ord)
        JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = k.num ORDER BY k.ord) AS columns
    FROM pg_index ix JOIN pg_class t ON t.oid = ix.indrelid
      JOIN pg_class i ON i.oid = ix.indexrelid JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = ? AND t.relname = ?`, [strapi.db.getSchemaName() || "public", table]) as { rows: ObservedIndex[] };
  return result.rows;
}

async function hasNamedKey(strapi: DatabaseHost, key: PhysicalKey): Promise<boolean> {
  const index = (await lmsDatabaseIndexes(strapi, key.table)).find((entry) => entry.name === key.name);
  if (!index) return false;
  if (!index.complete || !index.unique || index.columns.length !== key.columns.length
    || index.columns.some((value, position) => value !== key.columns[position])) return violation();
  return true;
}

function concurrentIndexCreation(error: unknown): boolean {
  const failure = error as { code?: string; message?: string } | null;
  return failure?.code === "42P07" || failure?.code === "23505"
    || (failure?.code === "SQLITE_ERROR" && /index .* already exists/.test(failure.message ?? ""));
}

/** Every boot mode, before seeds. Corruption is refused without altering or repairing rows. */
export async function ensureLmsDatabaseInvariants(strapi: DatabaseHost): Promise<void> {
  const eventUid = "api::lms-event-log.lms-event-log";
  const events = strapi.db.metadata.get(eventUid);
  const subjectId = column(strapi, eventUid, "userId"), subjectDocument = column(strapi, eventUid, "userDocumentId");
  if (await strapi.db.getConnection(events.tableName).where(builder => {
    builder.where(group => group.whereNull(subjectId).whereNotNull(subjectDocument))
      .orWhere(group => group.whereNotNull(subjectId).whereNull(subjectDocument));
  }).first()) return violation();
  const keys = lmsDatabaseLayout(strapi);
  for (const key of keys) {
    const query = () => strapi.db.getConnection(key.table);
    if (!key.nullable && await query().where((builder) => {
      for (const name of key.columns) builder.orWhereNull(name);
    }).first()) return violation();
    if (await query().select(key.columns).where((builder) => {
      for (const name of key.columns) builder.whereNotNull(name);
    }).groupBy(key.columns).havingRaw("count(*) > 1").first()) return violation();
  }
  for (const [uid, model] of Object.entries(strapi.contentTypes)) {
    if (!uid.startsWith("api::lms-")) continue;
    for (const [attribute, definition] of Object.entries(model.attributes)) {
      const declared = definition as { column?: { notNullable?: boolean } };
      if (!declared.column?.notNullable) continue;
      const info = await strapi.db.getConnection(strapi.db.metadata.get(uid).tableName).columnInfo(column(strapi, uid, attribute));
      if (!info || info.nullable !== false) return violation();
    }
  }
  // Check all named definitions before creating anything, so a conflicting name fails closed.
  for (const key of keys) await hasNamedKey(strapi, key);
  for (const key of keys) {
    if (await hasNamedKey(strapi, key)) continue;
    try {
      await strapi.db.getSchemaConnection().alterTable(key.table, (table) => table.unique(key.columns, { indexName: key.name }));
    } catch (error) {
      if (!concurrentIndexCreation(error) || !await hasNamedKey(strapi, key)) throw error;
    }
    if (!await hasNamedKey(strapi, key)) return violation();
  }
}
