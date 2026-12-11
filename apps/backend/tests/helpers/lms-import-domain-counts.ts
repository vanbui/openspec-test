import type { Core, UID } from "@strapi/strapi";

/** Read the actual domain store, including existing identities' Role and class membership links.
 * Private previews and IMPORT_PREVIEWED entries are outside this snapshot; committed
 * evidence and applicant predicates are counted without returning personal values.
 */
export async function importDomainCounts(host: Core.Strapi): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const uid of [
    "api::lms-enrolment.lms-enrolment", "api::idambox-user.idambox-user", "api::role.role",
    "api::lms-class.lms-class", "api::lms-family-enrolment.lms-family-enrolment",
    "api::lms-guardian-link.lms-guardian-link", "api::lms-learner-consent.lms-learner-consent",
    "api::lms-learner-profile.lms-learner-profile",
  ] as UID.ContentType[]) counts[uid] = await host.db.query(uid).count();
  const enrolments = host.db.query("api::lms-enrolment.lms-enrolment");
  const applicant = { enrolmentStatus: "PENDING", lifecycleStatus: "APPLICANT", provisionedUser: { id: { $null: true } } };
  counts["imports:pending-unprovisioned-applicants"] = await enrolments.count({ where: applicant });
  counts["imports:family-without-child-email"] = await enrolments.count({ where: {
    ...applicant, childHasOwnEmail: false, familyEnrolment: { id: { $notNull: true } },
  } });
  for (const targetType of ["enrolment", "class", "import-preview"]) {
    counts[`imports:committed:${targetType}`] = await host.db.query("api::lms-event-log.lms-event-log").count({
      where: { eventType: "IMPORT_COMMITTED", targetType },
    });
  }
  for (const [uid, fields] of [
    ["api::idambox-user.idambox-user", ["roles"]],
    ["api::lms-class.lms-class", ["students", "tutors"]],
  ] as const) {
    const metadata = host.db.metadata.get(uid);
    for (const field of fields) {
      const attribute = metadata.attributes[field] as { joinTable?: { name: string } };
      if (!attribute.joinTable) throw new Error(`Missing domain relation metadata: ${field}`);
      const row = await host.db.connection(attribute.joinTable.name).count({ total: "*" }).first();
      const total = Number(row?.total);
      if (!Number.isSafeInteger(total) || total < 0) throw new Error(`Invalid domain relation count: ${field}`);
      counts[`${uid}:${field}`] = total;
    }
  }
  return counts;
}
