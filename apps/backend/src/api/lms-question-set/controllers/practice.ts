import type { AcademicContext } from "../../../lms/http/academic";
import { servePractice } from "../../../lms/practice/operations";

export default {
  createPracticeAttempt: (ctx: AcademicContext) => servePractice(strapi, ctx, "create-practice-attempt"),
  materializeQuestionSet: (ctx: AcademicContext) => servePractice(strapi, ctx, "materialize-question-set"),
  listQuestionSets: (ctx: AcademicContext) => servePractice(strapi, ctx, "list-question-sets"),
  getPractice: (ctx: AcademicContext) => servePractice(strapi, ctx, "get-practice"),
  listPracticeTopics: (ctx: AcademicContext) => servePractice(strapi, ctx, "list-practice-topics"),
};
