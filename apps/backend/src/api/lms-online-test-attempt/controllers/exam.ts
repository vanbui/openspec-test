import type { ExamContext } from "../../../policies/lms-exam-token";
import { serveExam } from "../../../lms/exam/controller";

import { serveExamFile, type ExamFileContext } from "../../../lms/exam/files";

export default {
  file: (ctx: ExamFileContext) => serveExamFile(strapi, ctx),
  session: (ctx: ExamContext) => serveExam(strapi, ctx, "get-exam-session"),
  start: (ctx: ExamContext) => serveExam(strapi, ctx, "start-exam-attempt"),
  save: (ctx: ExamContext) => serveExam(strapi, ctx, "save-exam-attempt"),
  submit: (ctx: ExamContext) => serveExam(strapi, ctx, "submit-exam-attempt"),
};
