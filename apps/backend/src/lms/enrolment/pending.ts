import { createApplicant } from "./lead-write";
import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";
import { LMS_ENROLMENT_UID } from "../model/people";

const CAMPUS = "api::lms-campus.lms-campus";
export type PendingEnrolmentInput = {
  firstName: string; lastName: string; contactEmail: string; campus: string;
  contactPhone?: string; guardianName?: string; guardianEmail?: string; guardianPhone?: string;
  dateOfBirth?: string; yearLevel?: string; daySchool?: string; subjects?: string[];
};

const namePart = (value: unknown) => (typeof value === "string" ? value : "").trim().replace(/\s+/g, " ").toLocaleLowerCase("en");
/** The learner part of the duplicate key: trimmed, inner spaces collapsed, case-folded first and last name. */
export const learnerKey = (firstName: unknown, lastName: unknown) => `${namePart(firstName)}\u0000${namePart(lastName)}`;

/** Read-only single-lead duplicate eligibility, shared with imports. */
export function isPendingDuplicate(input: Pick<PendingEnrolmentInput, "firstName" | "lastName">,
  rows: { firstName?: unknown; lastName?: unknown }[]): boolean {
  return rows.some(row => learnerKey(row.firstName, row.lastName) === learnerKey(input.firstName, input.lastName));
}

/** Serialize duplicate detection on the existing campus without adding a lead identity key. */
export async function createPendingEnrolment(host: Core.Strapi, input: PendingEnrolmentInput): Promise<string | null> {
  return host.db.transaction(async ({ trx }: { trx: Knex.Transaction }) => {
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
    // lms-phase-15-enrolment-duplicate-rule (option A): a pending lead is a duplicate only for the same learner name
    // and contact email on the campus, so siblings who share one family email each keep their own lead (LUAT-003).
    const sameContact = await host.db.query(LMS_ENROLMENT_UID).findMany({ where: {
      enrolmentStatus: "PENDING", contactEmail: { $eqi: input.contactEmail }, campus: { documentId: input.campus },
    }, select: ["firstName", "lastName"] }) as { firstName?: unknown; lastName?: unknown }[];
    if (isPendingDuplicate(input, sameContact)) return null;
    // Document Service runs the ordinary pending-only people guards inside this transaction.
    const created = await createApplicant(host, {
      firstName: input.firstName, lastName: input.lastName, contactEmail: input.contactEmail,
      contactPhone: input.contactPhone, guardianName: input.guardianName,
      guardianEmail: input.guardianEmail, guardianPhone: input.guardianPhone,
      dateOfBirth: input.dateOfBirth, yearLevel: input.yearLevel, daySchool: input.daySchool, subjects: input.subjects,
      campus: input.campus, enrolmentStatus: "PENDING", lifecycleStatus: "APPLICANT",
    }) as { documentId: string };
    return created.documentId;
  });
}
