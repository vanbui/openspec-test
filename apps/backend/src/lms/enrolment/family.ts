import { createApplicant } from "./lead-write";
import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";
import { LMS_FAMILY_ENROLMENT_UID } from "../model/family";
import { LMS_ENROLMENT_UID } from "../model/people";
import { learnerKey } from "./pending";

/*
 * docs/contract-gaps/lms-phase-20-families-consent.md item 4: one family, one to six children, one transaction under the
 * campus row lock. Each child becomes its own PENDING enrolment; an exact repeat of a pending child (learner name plus
 * date of birth on the campus, decision 9's Phase 20 revisit) adds nothing. The caller's acknowledgment is uniform.
 */
const CAMPUS = "api::lms-campus.lms-campus";
const SUBJECT = "api::lms-subject.lms-subject";
export type FamilyChildInput = {
  firstName: string; lastName: string; email?: string; dateOfBirth: string; yearLevel: string; daySchool?: string;
  subjects?: string[]; consents: { AI_MARKING: boolean; MEDIA: boolean; COMMUNICATION: boolean };
};
export type FamilyEnrolmentInput = {
  guardian: { firstName: string; lastName: string; email: string; phone?: string; relationship: "PARENT" | "GUARDIAN" | "CARER" };
  campus: string; privacyNoticeVersion: string; children: FamilyChildInput[];
};

const invalid = (field: string): never => {
  throw Object.assign(new Error(`Invalid LMS input: ${field}`), { status: 400, name: "ValidationError", expose: true });
};
const centreToday = (now: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
/** Whole years between a date of birth and a centre calendar day, both YYYY-MM-DD. */
export function ageOn(dateOfBirth: string, today: string): number {
  const [by, bm, bd] = dateOfBirth.split("-").map(Number), [ty, tm, td] = today.split("-").map(Number);
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}

/** Pure child eligibility shared by single CSV leads and the family service. */
export function validateFamilyChildEligibility(child: Pick<FamilyChildInput, "dateOfBirth" | "firstName" | "lastName">,
  now = new Date(), index = 0): void {
  const today = centreToday(now);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(child.dateOfBirth) || Number.isNaN(Date.parse(`${child.dateOfBirth}T00:00:00Z`)) || child.dateOfBirth >= today) invalid(`body.data.children.${index}.dateOfBirth`);
  const age = ageOn(child.dateOfBirth, today);
  if (age < 3 || age > 25) invalid(`body.data.children.${index}.dateOfBirth`);
  if (!child.firstName.trim() || !child.lastName.trim()) invalid(`body.data.children.${index}.firstName`);
}

/** Pure service eligibility; preserves public-family behavior and issues no write authority. */
export function validateFamilyEligibility(input: FamilyEnrolmentInput, now = new Date()): void {
  // The approved bounds, checked here as well as in the schema: one to six children.
  if (!Array.isArray(input.children) || input.children.length < 1 || input.children.length > 6) invalid("body.data.children");
  input.children.forEach((child, index) => validateFamilyChildEligibility(child, now, index));
  if (!input.guardian.firstName.trim() || !input.guardian.lastName.trim()) invalid("body.data.guardian.firstName");
}
export const familyLearnerKey = (firstName: unknown, lastName: unknown, dob: unknown) => `${learnerKey(firstName, lastName)}\u0000${dob}`;

export async function createFamilyEnrolment(host: Core.Strapi, input: FamilyEnrolmentInput, now = new Date()): Promise<{ familyId: string | null; documentIds: string[] }> {
  validateFamilyEligibility(input, now);
  const subjects = [...new Set(input.children.flatMap(child => child.subjects ?? []))];
  return host.db.transaction(async ({ trx }: { trx: Knex.Transaction }) => {
    const meta = host.db.metadata.get(CAMPUS);
    const documentId = meta.attributes.documentId as { columnName: string };
    // The first statement takes SQLite's writer lock; PostgreSQL locks the campus row until commit (as createPendingEnrolment).
    const locked = await host.db.getConnection(meta.tableName).transacting(trx).where(documentId.columnName, input.campus)
      .update({ [documentId.columnName]: trx.ref(documentId.columnName) });
    if (!locked || !await host.db.query(CAMPUS).findOne({ where: { documentId: input.campus } })) invalid("body.data.campus");
    if (subjects.length && await host.db.query(SUBJECT).count({ where: { documentId: { $in: subjects } } }) !== subjects.length) invalid("body.data.children.subjects");
    const pending = await host.db.query(LMS_ENROLMENT_UID).findMany({ where: { enrolmentStatus: "PENDING", campus: { documentId: input.campus } },
      select: ["firstName", "lastName", "dateOfBirth"] }) as { firstName?: unknown; lastName?: unknown; dateOfBirth?: unknown }[];
    const known = new Set(pending.filter(row => typeof row.dateOfBirth === "string").map(row => familyLearnerKey(row.firstName, row.lastName, row.dateOfBirth)));
    const fresh: FamilyChildInput[] = [];
    for (const child of input.children) {
      const key = familyLearnerKey(child.firstName, child.lastName, child.dateOfBirth);
      if (known.has(key)) continue;
      known.add(key);
      fresh.push(child);
    }
    if (!fresh.length) return { familyId: null, documentIds: [] };
    const family = await host.documents(LMS_FAMILY_ENROLMENT_UID as never).create({ data: {
      guardianFirstName: input.guardian.firstName.trim(), guardianLastName: input.guardian.lastName.trim(), guardianEmail: input.guardian.email,
      guardianPhone: input.guardian.phone?.trim(), relationship: input.guardian.relationship, campus: input.campus,
      privacyNoticeVersion: input.privacyNoticeVersion, submittedAt: now.toISOString(),
    } } as never) as unknown as { documentId: string };
    const guardianName = `${input.guardian.firstName.trim()} ${input.guardian.lastName.trim()}`;
    const documentIds: string[] = [];
    for (const child of fresh) {
      const created = await createApplicant(host, {
        firstName: child.firstName.trim(), lastName: child.lastName.trim(), contactEmail: child.email ?? input.guardian.email,
        contactPhone: input.guardian.phone?.trim(), guardianName, guardianEmail: input.guardian.email, guardianPhone: input.guardian.phone?.trim(),
        campus: input.campus, enrolmentStatus: "PENDING", lifecycleStatus: "APPLICANT", familyEnrolment: family.documentId, dateOfBirth: child.dateOfBirth, yearLevel: child.yearLevel,
        daySchool: child.daySchool?.trim() || undefined, subjects: child.subjects ?? [], requestedConsents: { ...child.consents }, childHasOwnEmail: child.email !== undefined,
      }) as { documentId: string };
      documentIds.push(created.documentId);
    }
    return { familyId: family.documentId, documentIds };
  });
}
