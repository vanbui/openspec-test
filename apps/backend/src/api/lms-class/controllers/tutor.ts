import type { AcademicContext } from "../../../lms/http/academic";
import { serveClassGradebook } from "../../../lms/tutor/gradebook";
import { serveTutoredStudent } from "../../../lms/tutor/student";

export default {
  getClassGradebook: (ctx: AcademicContext) => serveClassGradebook(strapi, ctx),
  getTutoredStudent: (ctx: AcademicContext) => serveTutoredStudent(strapi, ctx),
};
