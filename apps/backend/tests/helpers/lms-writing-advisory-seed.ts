import type { Core, UID } from "@strapi/strapi";

/*
 * Test-only seeding of a submission's advisory state. Ordinary Document Service and database writes can no longer set
 * aiDraft*, aiRequestedAt or aiDraftJob (only the feedback service's single-use capability can), so fixtures that need
 * a pre-existing advisory state write it with raw SQL below the guards, through model metadata. This is a fixture
 * convenience, not a product path; privileged raw SQL is outside the guards by design.
 */
const SUBMISSION = "api::lms-writing-submission.lms-writing-submission";
export type AdvisorySeed = {
  aiDraftFeedback?: string | null; aiDraftCorrection?: string | null; aiDraftRubric?: string | null;
  aiRequestedAt?: Date | string | null; aiDraftJob?: number | null;
};

export async function seedWritingAdvisoryState(strapi: Core.Strapi, submissionDocumentId: string, values: AdvisorySeed): Promise<void> {
  const meta = strapi.db.metadata.get(SUBMISSION as UID.ContentType) as unknown as {
    tableName: string; attributes: Record<string, { columnName?: string; joinTable?: { name: string; joinColumn: { name: string }; inverseJoinColumn: { name: string } } }>;
  };
  const connection = strapi.db.connection;
  const row = await connection(meta.tableName).where(meta.attributes.documentId.columnName!, submissionDocumentId).first("id") as { id: number } | undefined;
  if (!row) throw new Error("Advisory seed: submission not found");
  const columns: Record<string, unknown> = {};
  for (const field of ["aiDraftFeedback", "aiDraftCorrection", "aiDraftRubric", "aiRequestedAt"] as const) {
    if (values[field] === undefined) continue;
    const value = values[field];
    columns[meta.attributes[field].columnName!] = value instanceof Date ? value.toISOString() : value;
  }
  if (Object.keys(columns).length) await connection(meta.tableName).where({ id: row.id }).update(columns);
  if (values.aiDraftJob !== undefined) {
    const join = meta.attributes.aiDraftJob.joinTable;
    if (!join) throw new Error("Advisory seed: aiDraftJob metadata missing");
    await connection(join.name).where(join.joinColumn.name, row.id).delete();
    if (values.aiDraftJob !== null) await connection(join.name).insert({ [join.joinColumn.name]: row.id, [join.inverseJoinColumn.name]: values.aiDraftJob });
  }
}
