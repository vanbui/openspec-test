import type { AcademicContext } from "../../../lms/http/academic";
import { serveGetChildConsents, serveRecordChildConsents } from "../../../lms/family/consents";
import { serveGetChildProgress, serveGetChildWork, serveListChildAttendance, serveListChildResults, serveListChildSessions, serveListChildren } from "../../../lms/family/reads";

export default {
  listChildren: (ctx: AcademicContext) => serveListChildren(strapi, ctx),
  listChildSessions: (ctx: AcademicContext) => serveListChildSessions(strapi, ctx),
  getChildWork: (ctx: AcademicContext) => serveGetChildWork(strapi, ctx),
  listChildResults: (ctx: AcademicContext) => serveListChildResults(strapi, ctx),
  listChildAttendance: (ctx: AcademicContext) => serveListChildAttendance(strapi, ctx),
  getChildProgress: (ctx: AcademicContext) => serveGetChildProgress(strapi, ctx),
  getChildConsents: (ctx: AcademicContext) => serveGetChildConsents(strapi, ctx),
  recordChildConsents: (ctx: AcademicContext) => serveRecordChildConsents(strapi, ctx),
};
