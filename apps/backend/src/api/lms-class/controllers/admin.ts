import { serveAdminExport } from "../../../lms/admin/exports/service";
import { setAdminClassTutors, SET_CLASS_TUTORS, type ClassTutorsInput } from "../../../lms/admin/classes/service";
import { writeAdminClass, CREATE_CLASS, UPDATE_CLASS, type ClassWriteInput } from "../../../lms/admin/classes/service";
import { admittedAdminActor } from "../../../lms/audit/admin-context";
import { validateLmsInput } from "../../../lms/http/schemas";
import type { AcademicContext } from "../../../lms/http/academic";
import { serveClassRead } from "../../../lms/admin/classes/reads";
async function write(ctx: AcademicContext, create: boolean) {
  const actor = admittedAdminActor(strapi, ctx.state, create ? CREATE_CLASS : UPDATE_CLASS);
  const valid = validateLmsInput(`lms/admin-${create ? "create" : "update"}-class`, { params: create ? undefined : { classId: ctx.params?.classId },
    query: ctx.query, querystring: ctx.querystring, body: ctx.request?.body });
  const result = await writeAdminClass(strapi, actor, create ? undefined : String(ctx.params?.classId), (valid.body as { data: ClassWriteInput }).data);
  if (create) ctx.status = 201;
  return result;
}
export default {
  exportRoster: (ctx: Parameters<typeof serveAdminExport>[1]) => serveAdminExport(strapi, ctx, "roster"),
  exportGradebook: (ctx: Parameters<typeof serveAdminExport>[1]) => serveAdminExport(strapi, ctx, "gradebook"),
  exportResults: (ctx: Parameters<typeof serveAdminExport>[1]) => serveAdminExport(strapi, ctx, "results"),
  setClassTutors: async (ctx: AcademicContext) => {
    const actor = admittedAdminActor(strapi, ctx.state, SET_CLASS_TUTORS);
    const valid = validateLmsInput("lms/admin-set-class-tutors", { params: { classId: ctx.params?.classId }, query: ctx.query, querystring: ctx.querystring, body: ctx.request?.body });
    return setAdminClassTutors(strapi, actor, String(ctx.params?.classId), (valid.body as { data: ClassTutorsInput }).data);
  },
  createClass: (ctx: AcademicContext) => write(ctx, true),
  updateClass: (ctx: AcademicContext) => write(ctx, false),
  listClasses: (ctx: AcademicContext) => serveClassRead(strapi, ctx),
  getClass: (ctx: AcademicContext) => serveClassRead(strapi, ctx, "get-class"),
  getRoster: (ctx: AcademicContext) => serveClassRead(strapi, ctx, "get-roster"),
  getReferences: (ctx: AcademicContext) => serveClassRead(strapi, ctx, true),
};
