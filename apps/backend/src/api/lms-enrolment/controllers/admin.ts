import { bookAdminTrial, completeAdminTrial, type TrialOutcome } from "../../../lms/enrolment/trials";
import { validateLmsInput } from "../../../lms/http/schemas";
import { recordFamilyContact, type ContactInput } from "../../../lms/enrolment/contacts";
import { resendAdminPasswordSetup } from "../../../lms/enrolment/password-setup";
import type { AcademicContext } from "../../../lms/http/academic";
import { admittedAdminActor } from "../../../lms/audit/admin-context";
import { approveAdminEnrolment, rejectAdminEnrolment, withdrawAdminEnrolment, placeAdminEnrolment, type PlaceInput, type WriteInput } from "../../../lms/enrolment/lifecycle";
import { enrolmentAction, serveEnrolmentDetail } from "../../../lms/admin/enrolments/reads";
import { serveAdminEnrolments } from "../../../lms/admin/enrolments/reads";
import { reenrolAdminEnrolment, transferAdminEnrolment, type SuccessorInput } from "../../../lms/enrolment/successors";

export default {
  reenrolEnrolment: async (ctx: AcademicContext) => {
    const actor = admittedAdminActor(strapi, ctx.state, "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/reenrol");
    const valid = validateLmsInput("lms/admin-reenrol-enrolment", { params: { enrolmentId: ctx.params?.enrolmentId }, query: ctx.query, querystring: ctx.querystring, body: ctx.request?.body });
    const body = (valid.body as { data: SuccessorInput }).data;
    const id = String(ctx.params?.enrolmentId);
    const result = await reenrolAdminEnrolment(strapi, actor, id, body);
    return enrolmentAction(strapi, id, body.requestId, undefined, actor, result.successorId);
  },
  transferEnrolment: async (ctx: AcademicContext) => {
    const actor = admittedAdminActor(strapi, ctx.state, "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/transfer");
    const valid = validateLmsInput("lms/admin-transfer-enrolment", { params: { enrolmentId: ctx.params?.enrolmentId }, query: ctx.query, querystring: ctx.querystring, body: ctx.request?.body });
    const body = (valid.body as { data: SuccessorInput }).data;
    const id = String(ctx.params?.enrolmentId);
    const result = await transferAdminEnrolment(strapi, actor, id, body);
    return enrolmentAction(strapi, id, body.requestId, undefined, actor, result.successorId);
  },
  withdrawEnrolment: async (ctx: AcademicContext) => {
    const actor = admittedAdminActor(strapi, ctx.state, "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/withdraw");
    const valid = validateLmsInput("lms/admin-withdraw-enrolment", { params: { enrolmentId: ctx.params?.enrolmentId }, query: ctx.query, querystring: ctx.querystring, body: ctx.request?.body });
    const body = (valid.body as { data: { expectedUpdatedAt: string; requestId: string; reason: string } }).data;
    const id = String(ctx.params?.enrolmentId);
    await withdrawAdminEnrolment(strapi, actor, id, body);
    return enrolmentAction(strapi, id, body.requestId, undefined, actor);
  },
  completeTrial: async (ctx: AcademicContext) => {
    const actor = admittedAdminActor(strapi, ctx.state, "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/trial_outcome");
    const valid = validateLmsInput("lms/admin-complete-trial", { params: { enrolmentId: ctx.params?.enrolmentId }, query: ctx.query, querystring: ctx.querystring, body: ctx.request?.body });
    const body = (valid.body as { data: { expectedUpdatedAt: string; requestId: string; reason: string; outcome: TrialOutcome } }).data;
    const id = String(ctx.params?.enrolmentId);
    await completeAdminTrial(strapi, actor, id, body);
    return enrolmentAction(strapi, id, body.requestId, undefined, actor);
  },
  bookTrial: async (ctx: AcademicContext) => {
    const actor = admittedAdminActor(strapi, ctx.state, "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/trial");
    const valid = validateLmsInput("lms/admin-book-trial", { params: { enrolmentId: ctx.params?.enrolmentId }, query: ctx.query, querystring: ctx.querystring, body: ctx.request?.body });
    const body = (valid.body as { data: { expectedUpdatedAt: string; requestId: string; reason: string; sessionId: string } }).data;
    const id = String(ctx.params?.enrolmentId);
    await bookAdminTrial(strapi, actor, id, body);
    return enrolmentAction(strapi, id, body.requestId, undefined, actor);
  },
  placeEnrolment: async (ctx: AcademicContext) => {
    const actor = admittedAdminActor(strapi, ctx.state, "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/place");
    const valid = validateLmsInput("lms/admin-place-enrolment", { params: { enrolmentId: ctx.params?.enrolmentId }, query: ctx.query, querystring: ctx.querystring, body: ctx.request?.body });
    const body = (valid.body as { data: PlaceInput }).data;
    const id = String(ctx.params?.enrolmentId);
    await placeAdminEnrolment(strapi, actor, id, body);
    return enrolmentAction(strapi, id, body.requestId, undefined, actor);
  },
  recordFamilyContact: async (ctx: AcademicContext) => {
    const actor = admittedAdminActor(strapi, ctx.state, "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/family_contact");
    const valid = validateLmsInput("lms/admin-record-family-contact", { params: { enrolmentId: ctx.params?.enrolmentId }, query: ctx.query, querystring: ctx.querystring, body: ctx.request?.body });
    const body = (valid.body as { data: ContactInput }).data;
    const id = String(ctx.params?.enrolmentId);
    await recordFamilyContact(strapi, actor, id, body);
    return enrolmentAction(strapi, id, body.requestId, undefined, actor);
  },
  resendPasswordSetup: async (ctx: AcademicContext) => {
    const actor = admittedAdminActor(strapi, ctx.state, "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/password_setup");
    const valid = validateLmsInput("lms/admin-resend-password-setup", { params: { enrolmentId: ctx.params?.enrolmentId }, query: ctx.query, querystring: ctx.querystring, body: ctx.request?.body });
    return { data: await resendAdminPasswordSetup(strapi, actor, String(ctx.params?.enrolmentId), (valid.body as { data: { expectedUpdatedAt: string; requestId: string } }).data) };
  },
  getEnrolment: (ctx: AcademicContext) => serveEnrolmentDetail(strapi, ctx),
  rejectEnrolment: async (ctx: AcademicContext) => {
    const actor = admittedAdminActor(strapi, ctx.state, "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/reject");
    const valid = validateLmsInput("lms/admin-reject-enrolment", { params: { enrolmentId: ctx.params?.enrolmentId }, query: ctx.query, querystring: ctx.querystring, body: ctx.request?.body });
    const body = (valid.body as { data: { expectedUpdatedAt: string; requestId: string; reason: string } }).data;
    const id = String(ctx.params?.enrolmentId);
    await rejectAdminEnrolment(strapi, actor, id, body);
    return enrolmentAction(strapi, id, body.requestId, undefined, actor);
  },
  approveEnrolment: async (ctx: AcademicContext) => {
    const actor = admittedAdminActor(strapi, ctx.state, "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/approve");
    const valid = validateLmsInput("lms/admin-approve-enrolment", { params: { enrolmentId: ctx.params?.enrolmentId }, query: ctx.query, querystring: ctx.querystring, body: ctx.request?.body });
    const body = (valid.body as { data: WriteInput }).data;
    const id = String(ctx.params?.enrolmentId);
    const result = await approveAdminEnrolment(strapi, actor, id, body);
    return enrolmentAction(strapi, id, body.requestId, result.passwordSetup, actor);
  },
  listEnrolments: (ctx: AcademicContext) => serveAdminEnrolments(strapi, ctx),
};
