import type { Core } from "@strapi/strapi";
import { isRegisteredSourceServiceUser } from "../../../iam/identity/source-principal";
import { assertNoSelfAdministration, requireAdminActor, type AdminActor } from "../../audit/admin-context";
import { appendLinkedAdminEvent, runAdminRequest } from "../../audit/replay";
import { checkVersion, lockRecord, refuse } from "../../enrolment/lifecycle";
import { validateLmsInput } from "../../http/schemas";
import { detachRevokedTutor, writeTutorRole } from "../../model/tutor-authority";
import type { LmsRow } from "../../model/rules";
import { USER, personPopulate } from "./reads";

export const GRANT_TUTOR = "POST:/api/v1/lms/admin/people/{personId}/tutor_role";
export const REVOKE_TUTOR = `${GRANT_TUTOR}/revoke`;
export type TutorRoleInput = { requestId: string; expectedUpdatedAt: string; reason: string };
const CLASS = "api::lms-class.lms-class", ROLE = "api::role.role";

/** Read-only eligibility shared by role administration and explicit Tutor assignment/import. */
export async function isAdministrableTutorPerson(host: Core.Strapi, person: LmsRow | null): Promise<boolean> {
  return !!person && person.accountStatus === "active" && !person.protected && !person.identitySource
    && person.sourceExternalId == null && person.sourceIdentityKey == null && !person.sourceDeletedAt
    && !await isRegisteredSourceServiceUser(host, person.documentId);
}

export async function changeAdminTutorRole(host: Core.Strapi, actor: AdminActor, id: string, body: TutorRoleInput) {
  if (![GRANT_TUTOR, REVOKE_TUTOR].includes(actor.operation)) return refuse(403, "ADMIN_OPERATION_REQUIRED", "Administrative admission is required.");
  await requireAdminActor(host, actor);
  const revoke = actor.operation === REVOKE_TUTOR;
  validateLmsInput(`lms/admin-${revoke ? "revoke" : "grant"}-tutor`, { params: { personId: id }, body: { data: body } });
  let user: LmsRow, role: LmsRow, classes: LmsRow[] = [];
  return runAdminRequest(host, actor, { requestId: body.requestId, body, target: { type: "person", documentId: id } }, {
    admit: async () => {
      if (!await lockRecord(host, USER, id)) return refuse(404, "NOT_FOUND", "LMS record was not found.");
      const stored = await host.db.query(USER).findOne({ where: { documentId: id }, populate: personPopulate }) as LmsRow | null;
      assertNoSelfAdministration(await requireAdminActor(host, actor), { personDocumentIds: [stored?.documentId] });
      if (!await isAdministrableTutorPerson(host, stored)) return refuse(409, "PERSON_INELIGIBLE", "This person's Roles cannot be administered here.");
      user = stored!;
      const roles = await host.db.query(ROLE).findMany({ where: { name: "Tutor", birthright: false, application: { slug: "lms" } } });
      if (roles.length !== 1) return refuse(409, "TUTOR_ROLE_UNAVAILABLE", "The explicit LMS Tutor Role is unavailable.");
      role = roles[0] as LmsRow;
      classes = revoke ? await host.db.query(CLASS).findMany({ where: { tutors: { documentId: id } }, orderBy: { documentId: "asc" } }) as LmsRow[] : [];
      for (const cls of classes) await lockRecord(host, CLASS, cls.documentId);
      // Deciding reads use this transaction; membership resolution reads outside it on SQLite.
      classes = revoke ? await host.db.query(CLASS).findMany({ where: { tutors: { documentId: id } }, orderBy: { documentId: "asc" } }) as LmsRow[] : [];
    },
    checkVersion: async () => checkVersion(user, body.expectedUpdatedAt),
    mutate: async () => {
      await writeTutorRole(host, actor, id, role.documentId, revoke);
      for (const cls of classes) await detachRevokedTutor(host, actor, id, cls.documentId);
      return { outcome: { documentId: id }, event: { eventType: revoke ? "TUTOR_ROLE_REVOKED" : "TUTOR_ROLE_GRANTED", targetType: "person", targetDocumentId: id,
        userDocumentId: id, reason: body.reason, payload: { resource: "person" } } };
    },
    afterAppend: async () => {
      for (const cls of classes) await appendLinkedAdminEvent(host, actor, { eventType: "CLASS_TUTORS_CHANGED", targetType: "class", targetDocumentId: cls.documentId,
        userDocumentId: id, reason: body.reason, payload: { before: { personId: id }, after: { personId: null } } }, `class-${cls.documentId}`);
    },
  });
}
