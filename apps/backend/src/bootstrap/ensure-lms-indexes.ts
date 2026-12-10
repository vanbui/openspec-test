import type { Core, UID } from "@strapi/strapi";

type IndexHost = Pick<Core.Strapi, "db">;
export type LmsQueryIndex = { uid: string; attributes: readonly string[]; name: string; retainedQuery: string; link?: boolean };

/*
 * PostgreSQL-only optional query indexes (record lms-domain-invariants-indexes, D-24): each serves a retained query,
 * written beside it. Tables and columns come from metadata. No other source index is ported.
 */
export const LMS_QUERY_INDEXES: readonly LmsQueryIndex[] = Object.freeze([
  { uid: "api::lms-writing-submission.lms-writing-submission", attributes: ["submittedAt"], name: "lms_writing_submissions_submitted_at_idx",
    retainedQuery: "Marking queue ordering: submitted work oldest first for tutored classes (registry rows 17, 30)" },
  { uid: "api::lms-writing-homework.lms-writing-homework", attributes: ["startDate", "endDate"], name: "lms_writing_homeworks_window_idx",
    retainedQuery: "Current homework feed (row 13)" },
  { uid: "api::lms-class.lms-class", attributes: ["startDate", "endDate"], name: "lms_classes_window_idx", retainedQuery: "Active member classes (row 4)" },
  { uid: "api::lms-module.lms-module", attributes: ["startDate", "endDate"], name: "lms_modules_window_idx", retainedQuery: "Current member modules (class detail)" },
  { uid: "api::lms-announcement.lms-announcement", attributes: ["startDate", "endDate"], name: "lms_announcements_window_idx", retainedQuery: "Visible announcement windows (row 6)" },
  { uid: "api::lms-question-set-item.lms-question-set-item", attributes: ["nextReviewAt"], name: "lms_question_set_items_next_review_at_idx",
    retainedQuery: "Due practice review (row 25)" },
  { uid: "api::lms-enrolment.lms-enrolment", attributes: ["enrolmentStatus", "lifecycleStatus", "createdAt"], name: "lms_enrolments_queue_idx",
    retainedQuery: "Phase 21 enrolment decision/lifecycle queue, newest first" },
  { uid: "api::lms-import-preview.lms-import-preview", attributes: ["status", "expiresAt"], name: "lms_import_previews_expiry_idx",
    retainedQuery: "Phase 21 preview expiry and cleanup" },
  { uid: "api::lms-import-preview.lms-import-preview", attributes: ["actor"], link: true, name: "lms_import_previews_owner_idx",
    retainedQuery: "Phase 21 preview owner lookup before expiry check" },
  { uid: "api::lms-event-log.lms-event-log", attributes: ["targetType", "targetDocumentId", "occurredAt"], name: "lms_event_logs_target_time_idx",
    retainedQuery: "Phase 21 administrative audit by target and time" },
].map((entry) => Object.freeze(entry)));

function mismatch(): never {
  throw new Error("LMS_INDEX_DEFINITION_MISMATCH");
}

/** The physical table and columns of an index entry, from metadata only. */
export function lmsQueryIndexLayout(strapi: IndexHost, entry: LmsQueryIndex): { table: string; columns: string[] } {
  const meta = strapi.db.metadata.get(entry.uid as UID.ContentType);
  if (entry.link) {
    if (entry.attributes.length !== 1) return mismatch();
    const definition = meta.attributes[entry.attributes[0]] as { joinTable?: { name?: string; joinColumn?: { name?: string }; inverseJoinColumn?: { name?: string } } } | undefined;
    const join = definition?.joinTable;
    if (!join?.name || !join.inverseJoinColumn?.name || !join.joinColumn?.name) return mismatch();
    return { table: join.name, columns: [join.inverseJoinColumn.name, join.joinColumn.name] };
  }
  const columns = entry.attributes.map((attribute) => {
    const definition = meta.attributes[attribute] as { columnName?: string } | undefined;
    if (!definition?.columnName) return mismatch();
    return definition.columnName;
  });
  return { table: meta.tableName, columns };
}

type CatalogIndex = { table: string; unique: boolean; plain: boolean; columns: string[] };

async function catalogIndex(strapi: IndexHost, schema: string, name: string): Promise<CatalogIndex | null> {
  const result = await strapi.db.connection.raw(`
    SELECT t.relname AS "table", ix.indisunique AS "unique",
      (ix.indisvalid AND ix.indisready AND ix.indpred IS NULL AND ix.indexprs IS NULL AND ix.indnatts = ix.indnkeyatts
        AND NOT EXISTS (SELECT 1 FROM unnest(ix.indoption) o WHERE o <> 0)) AS plain,
      ARRAY(SELECT a.attname::text FROM unnest(ix.indkey) WITH ORDINALITY AS k(num, ord)
        JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = k.num ORDER BY k.ord) AS columns
    FROM pg_index ix JOIN pg_class i ON i.oid = ix.indexrelid JOIN pg_class t ON t.oid = ix.indrelid
      JOIN pg_namespace n ON n.oid = i.relnamespace
    WHERE n.nspname = ? AND i.relname = ?`, [schema, name]) as { rows: CatalogIndex[] };
  return result.rows[0] ?? null;
}

function matches(index: CatalogIndex, table: string, columns: readonly string[]): boolean {
  return index.table === table && !index.unique && index.plain && index.columns.length === columns.length
    && index.columns.every((column, position) => column === columns[position]);
}

/**
 * Ensure every retained query index on PostgreSQL; issue no SQL at all on any other dialect. An existing index of an
 * approved name is accepted only when its catalog definition matches, otherwise the boot is refused and the index is
 * left in place. A concurrent boot that created the index first is accepted after re-reading its definition.
 */
export async function ensureLmsIndexes(strapi: IndexHost, indexes: readonly LmsQueryIndex[] = LMS_QUERY_INDEXES): Promise<void> {
  if (strapi.db.dialect.client !== "postgres") return;
  const schema = strapi.db.getSchemaName() || "public";
  const layouts = indexes.map((entry) => ({ entry, ...lmsQueryIndexLayout(strapi, entry) }));
  // Check every existing definition first, so a conflicting name refuses before anything is created.
  for (const { entry, table, columns } of layouts) {
    const existing = await catalogIndex(strapi, schema, entry.name);
    if (existing && !matches(existing, table, columns)) mismatch();
  }
  for (const { entry, table, columns } of layouts) {
    if (await catalogIndex(strapi, schema, entry.name)) continue;
    try {
      await strapi.db.connection.raw(`CREATE INDEX ?? ON ??.?? (${columns.map(() => "??").join(", ")})`, [entry.name, schema, table, ...columns]);
    } catch (error) {
      const code = (error as { code?: string } | null)?.code;
      // 42P07 duplicate relation, 23505 the catalog's unique name key: a concurrent boot won the race.
      if (code !== "42P07" && code !== "23505") throw error;
    }
    const created = await catalogIndex(strapi, schema, entry.name);
    if (!created || !matches(created, table, columns)) mismatch();
  }
}
