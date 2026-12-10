import { changeAdminTutorRole, GRANT_TUTOR, REVOKE_TUTOR, type TutorRoleInput } from "../../../lms/admin/people/tutor-role";
import { serveAdminFamily, writeAdminFamily, LINK_GUARDIAN, REVOKE_GUARDIAN, RECORD_CONSENT, type FamilyInput } from "../../../lms/admin/people/family";
import type { AcademicContext } from "../../../lms/http/academic";
import { serveAdminAudit } from "../../../lms/audit/reads";
import { admittedAdminActor } from "../../../lms/audit/admin-context";
import { servePeopleRead, adminPerson, learnerUserIds, personDetail, USER, personPopulate } from "../../../lms/admin/people/reads";
import { UPDATE_PROFILE, updateAdminLearnerProfile, type ProfileInput } from "../../../lms/admin/people/profile";
import { validateLmsInput } from "../../../lms/http/schemas";
import type { LmsRow } from "../../../lms/model/rules";

const familyWrite = (ctx: AcademicContext, operation: string, name: string, key: string) => {
  const actor = admittedAdminActor(strapi, ctx.state, operation);
  const valid = validateLmsInput(`lms/admin-${name}`, { params: { [key]: ctx.params?.[key] }, query: ctx.query, querystring: ctx.querystring, body: ctx.request?.body });
  return writeAdminFamily(strapi, actor, String(ctx.params?.[key]), (valid.body as { data: FamilyInput }).data);
};
const tutorWrite = async (ctx: AcademicContext, operation: string) => {
  const actor = admittedAdminActor(strapi, ctx.state, operation);
  const id = String(ctx.params?.personId);
  const valid = validateLmsInput(`lms/admin-${operation === GRANT_TUTOR ? "grant" : "revoke"}-tutor`, { params: { personId: id }, query: ctx.query, querystring: ctx.querystring, body: ctx.request?.body });
  await changeAdminTutorRole(strapi, actor, id, (valid.body as { data: TutorRoleInput }).data);
  const row = await strapi.db.query(USER).findOne({ where: { documentId: id }, populate: personPopulate }) as LmsRow;
  return { data: adminPerson(row, (await learnerUserIds(strapi, [id])).has(id)) };
};
export default {
  grantTutor: (ctx: AcademicContext) => tutorWrite(ctx, GRANT_TUTOR),
  revokeTutor: (ctx: AcademicContext) => tutorWrite(ctx, REVOKE_TUTOR),
  getFamily: (ctx: AcademicContext) => serveAdminFamily(strapi, ctx),
  linkGuardian: (ctx: AcademicContext) => familyWrite(ctx, LINK_GUARDIAN, "link-guardian", "personId"),
  revokeGuardian: (ctx: AcademicContext) => familyWrite(ctx, REVOKE_GUARDIAN, "revoke-guardian", "linkId"),
  recordConsent: (ctx: AcademicContext) => familyWrite(ctx, RECORD_CONSENT, "record-consent", "personId"),
  getLearnerHistory: (ctx: AcademicContext) => serveAdminAudit(strapi, ctx, true),
  listPeople: (ctx: AcademicContext) => servePeopleRead(strapi, ctx),
  getPerson: (ctx: AcademicContext) => servePeopleRead(strapi, ctx, true),
  updateLearnerProfile: async (ctx: AcademicContext) => {
    const actor = admittedAdminActor(strapi, ctx.state, UPDATE_PROFILE);
    const valid = validateLmsInput("lms/admin-update-learner-profile", { params: { personId: ctx.params?.personId }, query: ctx.query, querystring: ctx.querystring, body: ctx.request?.body });
    const id = String(ctx.params?.personId);
    await updateAdminLearnerProfile(strapi, actor, id, (valid.body as { data: ProfileInput }).data);
    const row = await strapi.db.query(USER).findOne({ where: { documentId: id }, populate: personPopulate }) as LmsRow;
    return { data: await personDetail(strapi, row) };
  },
};
