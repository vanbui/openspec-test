import type { AcademicContext } from "../../../lms/http/academic";
import { serveOnlineTests } from "../../../lms/attempts/start-save";

import { readOnlineTestOutcome, submitOnlineTestAttempt } from "../../../lms/attempts/submit-result";

import { serveTestCohort } from "../../../lms/progress/aggregates";

import { serveStudentTestDetail } from "../../../lms/attempts/student-detail";
import { serveTestInsights } from "../../../lms/tutor/insights";

export default {
  getOnlineTest: (ctx: AcademicContext) => serveStudentTestDetail(strapi, ctx),
  getTestScoreStats: (ctx: AcademicContext) => serveTestCohort(strapi, ctx, "get-test-score-stats"),
  getTestKpCohort: (ctx: AcademicContext) => serveTestCohort(strapi, ctx, "get-test-kp-cohort"),
  getTestInsights: (ctx: AcademicContext) => serveTestInsights(strapi, ctx),
  getOnlineTestResult: (ctx: AcademicContext) => readOnlineTestOutcome(strapi, ctx, "get-online-test-result"),
  previewOnlineTest: (ctx: AcademicContext) => readOnlineTestOutcome(strapi, ctx, "preview-online-test"),
  submitOnlineTestAttempt: (ctx: AcademicContext) => submitOnlineTestAttempt(strapi, ctx),
  listOnlineTests: (ctx: AcademicContext) => serveOnlineTests(strapi, ctx, "list-online-tests"),
  startOnlineTestAttempt: (ctx: AcademicContext) => serveOnlineTests(strapi, ctx, "start-online-test-attempt"),
  saveOnlineTestAttempt: (ctx: AcademicContext) => serveOnlineTests(strapi, ctx, "save-online-test-attempt"),
};
