import type { Core } from "@strapi/strapi";
import { admittedAdminActor, requireAdminActor } from "../../audit/admin-context";
import type { AcademicContext } from "../../http/academic";
import { validateLmsInput } from "../../http/schemas";
import { addDays, centreInstant, daysBetween } from "../../timetable/centre-time";
import { fail, MAX_RANGE_DAYS, SESSION, SESSION_POPULATE, sessionRow, type Row } from "../../timetable/sessions";

/** Admin versions belong to the session itself; the shared Phase 19 DTO stays unchanged. */
export function adminSessionRow(row: Row) {
  return { ...sessionRow(row), updatedAt: new Date(row.updatedAt as string | number | Date).toISOString() };
}

/** A centre-wide read has its own exact Admin Function; it does not widen the Student/Tutor session descriptor. */
export async function serveAdminSessions(host: Core.Strapi, ctx: AcademicContext) {
  const actor = admittedAdminActor(host, ctx.state, "GET:/api/v1/lms/admin/sessions");
  await requireAdminActor(host, actor);
  const raw = ctx.request?.body;
  const input = validateLmsInput("lms/admin-list-sessions", { query: ctx.query, querystring: ctx.querystring,
    body: raw && typeof raw === "object" && !Object.keys(raw).length ? undefined : raw });
  const { from, to, classId, campusId } = input.query as { from: string; to: string; classId?: string; campusId?: string };
  const span = daysBetween(from, to);
  if (span < 0 || span > MAX_RANGE_DAYS) return fail(400);
  if (classId && !await host.db.query("api::lms-class.lms-class").findOne({ where: { documentId: classId }, select: ["id"] })) return fail(404);
  if (campusId && !await host.db.query("api::lms-campus.lms-campus").findOne({ where: { documentId: campusId }, select: ["id"] })) return fail(404);
  const rows = await host.db.query(SESSION).findMany({ where: { startsAt: { $gte: centreInstant(from).toISOString(), $lt: centreInstant(addDays(to, 1)).toISOString() },
    ...(classId ? { lmsClass: { documentId: classId } } : {}), ...(campusId ? { campus: { documentId: campusId } } : {}) },
    populate: SESSION_POPULATE, orderBy: [{ startsAt: "asc" }, { documentId: "asc" }] }) as Row[];
  return { data: { sessions: rows.map(adminSessionRow) } };
}
