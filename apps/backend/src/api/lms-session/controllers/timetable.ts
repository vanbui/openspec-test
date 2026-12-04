import type { AcademicContext } from "../../../lms/http/academic";
import { serveListOwnAttendance } from "../../../lms/timetable/attendance";
import { serveGetSessionRoll, serveRecordSessionRoll } from "../../../lms/timetable/roll";
import { serveListSessions } from "../../../lms/timetable/sessions";

export default {
  listSessions: (ctx: AcademicContext) => serveListSessions(strapi, ctx),
  getSessionRoll: (ctx: AcademicContext) => serveGetSessionRoll(strapi, ctx),
  recordSessionRoll: (ctx: AcademicContext) => serveRecordSessionRoll(strapi, ctx),
  listOwnAttendance: (ctx: AcademicContext) => serveListOwnAttendance(strapi, ctx),
};
