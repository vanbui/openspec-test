import type { AcademicContext } from "../../../lms/http/academic";
import { serveWritingReads } from "../../../lms/writing/reads";

export default {
  listWritingHomeworks: (ctx: AcademicContext) => serveWritingReads(strapi, ctx, "list-writing-homeworks"),
  getWritingHomework: (ctx: AcademicContext) => serveWritingReads(strapi, ctx, "get-writing-homework"),
  getWritingHomeworkFeed: (ctx: AcademicContext) => serveWritingReads(strapi, ctx, "get-writing-homework-feed"),
};
