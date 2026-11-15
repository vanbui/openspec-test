import type { AcademicContext } from "../../../lms/http/academic";
import { serveProgress } from "../../../lms/progress/aggregates";

export default {
  getMastery: (ctx: AcademicContext) => serveProgress(strapi, ctx, "get-mastery"),
  getScoreTrend: (ctx: AcademicContext) => serveProgress(strapi, ctx, "get-score-trend"),
  getSubjectLevelStats: (ctx: AcademicContext) => serveProgress(strapi, ctx, "get-subject-level-stats"),
};
