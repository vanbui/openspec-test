import { getAdminSessionRoll, correctAdminSessionRoll, ADMIN_GET_ROLL, ADMIN_CORRECT_ROLL, type CorrectRollInput } from "../../../lms/admin/timetable/roll";
import { changeAdminSession, SESSION_CHANGES, type ChangeInput, generateAdminSessions, GENERATE_SESSIONS, type GenerateInput } from "../../../lms/admin/timetable/service";
import { admittedAdminActor } from "../../../lms/audit/admin-context";
import { validateLmsInput } from "../../../lms/http/schemas";
import type { AcademicContext } from "../../../lms/http/academic";

import { serveAdminSessions } from "../../../lms/admin/timetable/reads";

const change = (ctx: AcademicContext, kind: keyof typeof SESSION_CHANGES) => {
  const descriptor = SESSION_CHANGES[kind];
  const actor = admittedAdminActor(strapi, ctx.state, descriptor.operation);
  const valid = validateLmsInput(descriptor.schema, { params: { sessionId: ctx.params?.sessionId }, query: ctx.query,
    querystring: ctx.querystring, body: ctx.request?.body });
  return changeAdminSession(strapi, actor, String(ctx.params?.sessionId), kind, (valid.body as { data: ChangeInput }).data);
};
export default {
  getSessionRoll: (ctx: AcademicContext) => {
    const actor = admittedAdminActor(strapi, ctx.state, ADMIN_GET_ROLL);
    validateLmsInput("lms/admin-get-session-roll", { params: { sessionId: ctx.params?.sessionId }, query: ctx.query, querystring: ctx.querystring });
    return getAdminSessionRoll(strapi, actor, String(ctx.params?.sessionId));
  },
  correctSessionRoll: (ctx: AcademicContext) => {
    const actor = admittedAdminActor(strapi, ctx.state, ADMIN_CORRECT_ROLL);
    const valid = validateLmsInput("lms/admin-correct-session-roll", { params: { sessionId: ctx.params?.sessionId }, query: ctx.query, querystring: ctx.querystring, body: ctx.request?.body });
    return correctAdminSessionRoll(strapi, actor, String(ctx.params?.sessionId), (valid.body as { data: CorrectRollInput }).data);
  },
  cancelSession: (ctx: AcademicContext) => change(ctx, "cancel"),
  moveSession: (ctx: AcademicContext) => change(ctx, "move"),
  bookMakeUp: (ctx: AcademicContext) => change(ctx, "make-up"),
  listSessions: (ctx: AcademicContext) => serveAdminSessions(strapi, ctx),
  generateSessions: (ctx: AcademicContext) => {
    const actor = admittedAdminActor(strapi, ctx.state, GENERATE_SESSIONS);
    const valid = validateLmsInput("lms/admin-generate-sessions", { params: { classId: ctx.params?.classId },
      query: ctx.query, querystring: ctx.querystring, body: ctx.request?.body });
    return generateAdminSessions(strapi, actor, String(ctx.params?.classId), (valid.body as { data: GenerateInput }).data);
  },
};
