import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";
import { LMS_ENROLMENT_UID } from "../model/people";

const CAMPUS = "api::lms-campus.lms-campus";
export type PendingEnrolmentInput = {
  firstName: string; lastName: string; contactEmail: string; campus: string;
  contactPhone?: string; guardianName?: string; guardianEmail?: string; guardianPhone?: string;
};

/** Serialize duplicate detection on the existing campus without adding a lead identity key. */
export async function createPendingEnrolment(host: Core.Strapi, input: PendingEnrolmentInput): Promise<void> {
  await host.db.transaction(async ({ trx }: { trx: Knex.Transaction }) => {
    const meta = host.db.metadata.get(CAMPUS);
    const documentId = meta.attributes.documentId as { columnName: string };
    // This is the first database statement: SQLite takes its writer lock before any read.
    // PostgreSQL's update locks the same campus row until the lead transaction commits.
    const locked = await host.db.getConnection(meta.tableName).transacting(trx)
      .where(documentId.columnName, input.campus)
      .update({ [documentId.columnName]: trx.ref(documentId.columnName) });
    // Every existing campus is selectable under the reviewed public selection model.
    if (!locked || !await host.db.query(CAMPUS).findOne({ where: { documentId: input.campus } })) {
      throw Object.assign(new Error("Invalid LMS input: body.data.campus"), { status: 400, name: "ValidationError", expose: true });
    }
    const existing = await host.db.query(LMS_ENROLMENT_UID).findOne({ where: {
      enrolmentStatus: "PENDING", contactEmail: input.contactEmail, campus: { documentId: input.campus },
    } });
    if (existing) return;
    // Document Service runs the ordinary pending-only people guards inside this transaction.
    await host.documents(LMS_ENROLMENT_UID).create({ data: {
      firstName: input.firstName, lastName: input.lastName, contactEmail: input.contactEmail,
      contactPhone: input.contactPhone, guardianName: input.guardianName,
      guardianEmail: input.guardianEmail, guardianPhone: input.guardianPhone,
      campus: input.campus, enrolmentStatus: "PENDING",
    } });
  });
}
