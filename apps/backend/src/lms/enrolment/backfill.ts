import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";
import { assertDecisionLifecycle, assertEnrolmentAssociations } from "../model/enrolment-lifecycle";
import { persistedRelationIds } from "../model/effective-relations";
import { LmsDomainError, type LmsRow } from "../model/rules";

const ENROLMENT = "api::lms-enrolment.lms-enrolment";
type Outcome = "APPLICANT" | "REJECTED" | "ENROLLED" | "REVIEW" | "UNCHANGED";
export type EnrolmentBackfillCounts = Record<Outcome, number>;

/** Membership, email, approval time and a lone current class are never historical placement evidence. */
export function enrolmentBackfillOutcome(row: Record<string, unknown>, recordedPlacement = false): Outcome {
  assertDecisionLifecycle(row.enrolmentStatus, row.lifecycleStatus);
  if (row.lifecycleStatus != null) return "UNCHANGED";
  if (row.enrolmentStatus === "PENDING" && !row.provisionedUser) return "APPLICANT";
  if (row.enrolmentStatus === "REJECTED" && !row.provisionedUser) return "REJECTED";
  if (row.enrolmentStatus === "APPROVED" && row.provisionedUser && recordedPlacement) return "ENROLLED";
  return "REVIEW";
}

function layout(host: Core.Strapi) {
  const meta = host.db.metadata.get(ENROLMENT);
  const column = (name: string) => {
    const field = meta.attributes[name] as { columnName?: string } | undefined;
    if (!field?.columnName) throw new Error("LMS_DATABASE_INVARIANT_VIOLATION");
    return field.columnName;
  };
  return { table: meta.tableName, id: column("id"), documentId: column("documentId"), lifecycle: column("lifecycleStatus") };
}

async function review(host: Core.Strapi) {
  const rows = await host.db.query(ENROLMENT).findMany({ populate: true, orderBy: { id: "asc" } }) as LmsRow[];
  const counts: EnrolmentBackfillCounts = { APPLICANT: 0, REJECTED: 0, ENROLLED: 0, REVIEW: 0, UNCHANGED: 0 };
  const changes: { id: number; lifecycleStatus: "APPLICANT" | "REJECTED" | "ENROLLED" }[] = [];
  const placementKey = (row: LmsRow) => [row.provisionedUser, row.lmsClass, row.academicPeriod].map(value => persistedRelationIds(value)[0] ?? "").join(":");
  const tuples = new Map<string, number>();
  for (const row of rows) {
    if (!row.provisionedUser || !row.lmsClass || !row.academicPeriod || row.enrolmentStatus === "REJECTED" || ["WITHDRAWN", "TRANSFERRED", "REJECTED"].includes(String(row.lifecycleStatus))) continue;
    const key = placementKey(row); tuples.set(key, (tuples.get(key) ?? 0) + 1);
  }
  for (const row of rows) {
    // Only an already recorded placement tuple can establish an enrolled history. Pre-21 approval never stored
    // that tuple. It is intentionally not reconstructed from class.students, events' actor ids or contact details.
    let recordedPlacement = false;
    if (row.lifecycleStatus == null && row.enrolmentStatus === "APPROVED" && row.lmsClass && row.academicPeriod && row.subjectLevel && row.provisionedUser && tuples.get(placementKey(row)) === 1) {
      try {
        await assertEnrolmentAssociations(host, { ...row, lifecycleStatus: "ENROLLED" }, row);
        const classId = persistedRelationIds(row.lmsClass)[0], learner = persistedRelationIds(row.provisionedUser)[0];
        recordedPlacement = !!await host.db.query("api::lms-class.lms-class").findOne({ where: { documentId: classId, students: { documentId: learner } } });
      } catch (error) {
        if (!(error instanceof LmsDomainError)) throw error;
        recordedPlacement = false;
      }
    }
    const outcome = enrolmentBackfillOutcome(row, recordedPlacement);
    counts[outcome]++;
    if (outcome !== "REVIEW" && outcome !== "UNCHANGED") changes.push({ id: row.id, lifecycleStatus: outcome });
  }
  return { counts, changes };
}

/** Read-only counts for reviewing a synthetic upgrade before applying it; returns no personal data. */
export async function inspectLmsEnrolmentBackfill(host: Core.Strapi): Promise<EnrolmentBackfillCounts> {
  return (await review(host)).counts;
}

/** Every boot mode, after additive schema sync/integrity checks and before seeds, routes or workers are used. */
export async function backfillLmsEnrolments(host: Core.Strapi): Promise<EnrolmentBackfillCounts> {
  const fields = layout(host);
  return host.db.transaction(async ({ trx }: { trx: Knex.Transaction }) => {
    // Reserve SQLite's writer before deciding reads. PostgreSQL serializes concurrent boots on the candidates.
    const candidates = () => host.db.getConnection(fields.table).transacting(trx).whereNull(fields.lifecycle);
    if (host.db.dialect.client === "postgres") await candidates().orderBy(fields.id).forUpdate().select(fields.id);
    else await candidates().update({ [fields.documentId]: trx.ref(fields.documentId) });
    if (host.db.dialect.client === "postgres") {
      const leads = await host.db.query(ENROLMENT).findMany({ where: { lifecycleStatus: null }, populate: ["provisionedUser", "lmsClass"] }) as LmsRow[];
      // Same parent order as future lifecycle services: learners, then classes, deterministic within each set.
      for (const [field, uid] of [["provisionedUser", "api::idambox-user.idambox-user"], ["lmsClass", "api::lms-class.lms-class"]] as const) {
        const ids = [...new Set(leads.flatMap(row => persistedRelationIds(row[field])))].sort();
        if (!ids.length) continue;
        const meta = host.db.metadata.get(uid);
        const column = (meta.attributes.documentId as { columnName: string }).columnName;
        await host.db.getConnection(meta.tableName).transacting(trx).whereIn(column, ids).orderBy(column).forNoKeyUpdate().select(column);
      }
    }
    const { counts, changes } = await review(host);
    host.log.info(`lms.enrolment_backfill: reviewed ${JSON.stringify(counts)}`);
    for (const change of changes) {
      // Metadata-bound migration only: no updatedAt, invented time/contact/predecessor/event, identity or membership.
      await candidates().where(fields.id, change.id).update({ [fields.lifecycle]: change.lifecycleStatus });
    }
    return counts;
  });
}
