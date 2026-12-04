import { getWritingSubmissionCounts, requestWritingFeedback, getLatestWritingFeedback } from "../../../lms/writing/feedback-jobs";
import type { AcademicContext } from "../../../lms/http/academic";
import { amendWritingMark, publishWritingMark, updateWritingMarking, resetWritingSubmission } from "../../../lms/writing/transitions";

export default {
  getWritingSubmissionCounts: (ctx: AcademicContext) => getWritingSubmissionCounts(strapi, ctx),
  requestWritingFeedback: (ctx: AcademicContext) => requestWritingFeedback(strapi, ctx),
  getLatestWritingFeedback: (ctx: AcademicContext) => getLatestWritingFeedback(strapi, ctx),
  resetWritingSubmission: (ctx: AcademicContext) => resetWritingSubmission(strapi, ctx),
  updateWritingMarking: (ctx: AcademicContext) => updateWritingMarking(strapi, ctx),
  publishWritingMark: (ctx: AcademicContext) => publishWritingMark(strapi, ctx),
  amendWritingMark: (ctx: AcademicContext) => amendWritingMark(strapi, ctx),
};
