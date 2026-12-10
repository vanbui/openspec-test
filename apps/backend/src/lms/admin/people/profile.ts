import type { Core } from "@strapi/strapi";
import { isRegisteredSourceServiceUser } from "../../../iam/identity/source-principal";
import { assertNoSelfAdministration, requireAdminActor, type AdminActor } from "../../audit/admin-context";
import { runAdminRequest } from "../../audit/replay";
import { checkVersion, lockRecord, refuse } from "../../enrolment/lifecycle";
import { validateLmsInput } from "../../http/schemas";
import type { LmsRow } from "../../model/rules";
import { USER, PROFILE, personPopulate, PROFILE_FIELDS } from "./reads";

export const UPDATE_PROFILE = "PUT:/api/v1/lms/admin/people/{personId}/learner_profile";
export type ProfileInput = { expectedUpdatedAt: string; requestId: string; profile: Partial<Record<typeof PROFILE_FIELDS[number] | "campusId", string>> };

/** No identity write authority is issued: only the stored profile's closed set of fields is updated. */
export async function updateAdminLearnerProfile(host: Core.Strapi, actor: AdminActor, id: string, body: ProfileInput) {
  if (actor.operation !== UPDATE_PROFILE) return refuse(403, "ADMIN_OPERATION_REQUIRED", "Administrative admission is required.");
  await requireAdminActor(host, actor);
  validateLmsInput("lms/admin-update-learner-profile", { params: { personId: id }, body: { data: body } });
  if (!body || !Object.keys(body).length || !body.profile || !Object.keys(body.profile).length) return refuse(400, "EMPTY_PROFILE", "Supply at least one learner profile field.");
  const target = await host.db.query(PROFILE).findOne({ where: { idamboxUser: { documentId: id } }, select: ["documentId"] });
  if (!target) return refuse(404, "NOT_FOUND", "LMS record was not found.");
  let profile: LmsRow;
  return runAdminRequest(host, actor, { requestId: body.requestId, body, target: { type: "learner-profile", documentId: target.documentId } }, {
    admit: async () => {
      if (!await lockRecord(host, USER, id)) return refuse(404, "NOT_FOUND", "LMS record was not found.");
      const user = await host.db.query(USER).findOne({ where: { documentId: id }, populate: personPopulate }) as LmsRow | null;
      assertNoSelfAdministration(await requireAdminActor(host, actor), { personDocumentIds: [user?.documentId] });
      if (!user || user.accountStatus !== "active" || user.protected || user.identitySource || user.sourceExternalId != null || user.sourceIdentityKey != null
        || user.sourceDeletedAt || await isRegisteredSourceServiceUser(host, id)) return refuse(409, "PERSON_INELIGIBLE", "This person's profile cannot be administered here.");
      const stored = await host.db.query(PROFILE).findOne({ where: { idamboxUser: { documentId: id } } }) as LmsRow | null;
      if (!stored || !await lockRecord(host, PROFILE, stored.documentId)) return refuse(404, "NOT_FOUND", "LMS record was not found.");
      const current = await host.db.query(PROFILE).findOne({ where: { documentId: stored.documentId, idamboxUser: { documentId: id } } }) as LmsRow | null;
      if (!current || current.documentId !== target.documentId) return refuse(404, "NOT_FOUND", "LMS record was not found.");
      profile = current;
      if (body.profile.campusId && !await host.db.query("api::lms-campus.lms-campus").findOne({ where: { documentId: body.profile.campusId } })) return refuse(404, "NOT_FOUND", "LMS record was not found.");
    },
    checkVersion: async () => checkVersion(profile, body.expectedUpdatedAt),
    mutate: async () => {
      const data: Record<string, unknown> = {};
      for (const key of PROFILE_FIELDS) if (body.profile[key] !== undefined) data[key] = body.profile[key];
      if (body.profile.campusId) data.campus = body.profile.campusId;
      data.updatedAt = new Date(Math.max(Date.now(), new Date(profile.updatedAt as string).getTime() + 1)).toISOString();
      await host.documents(PROFILE).update({ documentId: profile.documentId, data } as never);
      return { outcome: { documentId: profile.documentId }, event: { eventType: "LEARNER_PROFILE_UPDATED", targetType: "learner-profile", targetDocumentId: profile.documentId,
        userDocumentId: id, payload: { resource: "learner-profile" } } };
    },
  });
}
