import { enrolmentAction } from "../../../lms/admin/enrolments/reads";
import { assignAdminPlacement, completeAdminPlacement, revokeAdminPlacement, sendAdminPlacementLink } from "../../../lms/admin/placement/service";
import { placementAssignmentDto } from "../../../lms/admin/placement/reads";
import { admittedAdminActor } from "../../../lms/audit/admin-context";
import { validateLmsInput } from "../../../lms/http/schemas";
import type { AcademicContext } from "../../../lms/http/academic";
import { servePlacementRead } from "../../../lms/admin/placement/reads";
export default {
  revokePlacement: async (ctx: AcademicContext) => {
    const actor = admittedAdminActor(strapi, ctx.state, "POST:/api/v1/lms/admin/placement_assignments/{assignmentId}/revoke");
    const valid = validateLmsInput("lms/admin-revoke-placement", { params: { assignmentId: ctx.params?.assignmentId }, query: ctx.query, querystring: ctx.querystring, body: ctx.request?.body });
    const id = String(ctx.params?.assignmentId);
    await revokeAdminPlacement(strapi, actor, id, (valid.body as { data: Parameters<typeof revokeAdminPlacement>[3] }).data);
    return { data: await placementAssignmentDto(strapi, id) };
  },
  completePlacement: async (ctx: AcademicContext) => {
    const actor = admittedAdminActor(strapi, ctx.state, "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/placement_complete");
    const valid = validateLmsInput("lms/admin-complete-placement", { params: { enrolmentId: ctx.params?.enrolmentId }, query: ctx.query, querystring: ctx.querystring, body: ctx.request?.body });
    const body = (valid.body as { data: Parameters<typeof completeAdminPlacement>[3] }).data;
    const id = String(ctx.params?.enrolmentId);
    await completeAdminPlacement(strapi, actor, id, body);
    return enrolmentAction(strapi, id, body.requestId, undefined, actor);
  },
  sendExamLink: async (ctx: AcademicContext) => {
    const actor = admittedAdminActor(strapi, ctx.state, "POST:/api/v1/lms/admin/placement_assignments/{assignmentId}/exam_link");
    const valid = validateLmsInput("lms/admin-send-exam-link", { params: { assignmentId: ctx.params?.assignmentId }, query: ctx.query, querystring: ctx.querystring, body: ctx.request?.body });
    return sendAdminPlacementLink(strapi, actor, String(ctx.params?.assignmentId), (valid.body as { data: Parameters<typeof sendAdminPlacementLink>[3] }).data);
  },
  assignPlacement: async (ctx: AcademicContext) => {
    const actor = admittedAdminActor(strapi, ctx.state, "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/placement_assignments");
    const valid = validateLmsInput("lms/admin-assign-placement", { params: { enrolmentId: ctx.params?.enrolmentId }, query: ctx.query, querystring: ctx.querystring, body: ctx.request?.body });
    const result = await assignAdminPlacement(strapi, actor, String(ctx.params?.enrolmentId), (valid.body as { data: Parameters<typeof assignAdminPlacement>[3] }).data);
    return { data: await placementAssignmentDto(strapi, String(result.outcome.assignmentId)) };
  },

  listPlacementTests: (ctx: AcademicContext) => servePlacementRead(strapi, ctx, false),
  listPlacementAssignments: (ctx: AcademicContext) => servePlacementRead(strapi, ctx, true),
};
