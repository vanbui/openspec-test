import type { AcademicContext } from "../../../lms/http/academic";
import { serveStudentWriting } from "../../../lms/writing/student";
import { serveWritingReads } from "../../../lms/writing/reads";

export default {
  createWritingSubmission: (ctx: AcademicContext) => serveStudentWriting(strapi, ctx, "create"),
  updateWritingSubmission: (ctx: AcademicContext) => serveStudentWriting(strapi, ctx, "update"),
  submitWritingSubmission: (ctx: AcademicContext) => serveStudentWriting(strapi, ctx, "submit"),
  listWritingSubmissions: (ctx: AcademicContext) => serveWritingReads(strapi, ctx, "list-writing-submissions"),
  getWritingSubmission: (ctx: AcademicContext) => serveWritingReads(strapi, ctx, "get-writing-submission"),
};
