import type { ExamContext } from "../../../policies/lms-exam-token";
import { serveExam } from "../../../lms/exam/controller";

export default {
  session: (ctx: ExamContext) => serveExam(strapi, ctx, "get-exam-session"),
  start: (ctx: ExamContext) => serveExam(strapi, ctx, "start-exam-attempt"),
  save: (ctx: ExamContext) => serveExam(strapi, ctx, "save-exam-attempt"),
  submit: (ctx: ExamContext) => serveExam(strapi, ctx, "submit-exam-attempt"),
};
