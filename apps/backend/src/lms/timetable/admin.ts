import type { Core, UID } from "@strapi/strapi";
import { isApplicationEnabled } from "../../platform/application-config";
import { appendLmsEvent } from "../audit/event-log";
import { LmsDomainError } from "../model/rules";
import { withTrustedSessionChange } from "../model/timetable";
import { addDays, centreDay, centreInstant, isoWeekday } from "./centre-time";
import { CLASS, SESSION, iso, type Row } from "./sessions";

/*
 * docs/contract-gaps/lms-phase-19-timetable-attendance.md item 8 under decision 2 option A
 * (docs/contract-gaps/lms-phase-19-schedule-maintenance.md): centre staff generate a class's sessions and cancel,
 * move or book make-ups in Strapi admin. Registered only when LMS is enabled; every handler rechecks the flag, the
 * admin session and the exact action. Each change writes one audit event per affected class member.
 */
export const GENERATE_ACTION = "admin::lms.sessions.generate";
export const CHANGE_ACTION = "admin::lms.sessions.change";
const ACTIONS = [
  { uid: "lms.sessions.generate", displayName: "Generate LMS sessions" },
  { uid: "lms.sessions.change", displayName: "Change LMS sessions" },
].map(action => ({ ...action, pluginName: "admin", section: "plugins", subCategory: "LMS" }));
const CAMPUS = "api::lms-campus.lms-campus" as UID.ContentType;
const ID = /^[a-z0-9]{24}$/;
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;
const MAX_GENERATED = 200;

type AdminContext = {
  state: { user?: { id: number }; session?: { id: string }; userAbility?: { can: (action: string) => boolean } };
  params: Record<string, string>; query?: Record<string, unknown>; querystring?: string; request: { body?: unknown }; status?: number; body?: unknown;
};
export class TimetableAdminError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) { super(message); }
}
const refuse = (status: number, code: string, message: string): never => { throw new TimetableAdminError(status, code, message); };

const pending = new WeakMap<Core.Strapi, Promise<{ error?: unknown }>>();
export function startLmsTimetableActions(host: Core.Strapi): void {
  if (!isApplicationEnabled("lms")) return;
  pending.set(host, Promise.resolve(host.service("admin::permission").actionProvider.registerMany(ACTIONS)).then(() => ({}), (error: unknown) => ({ error })));
}

type Place = { campusId: string | null; room: string | null; onlineLink: string | null };
const object = (value: unknown): Record<string, unknown> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : refuse(400, "request-shape", "Invalid request.");
function only(body: Record<string, unknown>, keys: readonly string[]): void {
  if (Object.keys(body).some(key => !keys.includes(key))) refuse(400, "request-shape", "Invalid request.");
}
function text(value: unknown, max: number, required: boolean, label: string): string | null {
  if (value === undefined || value === null || value === "") return required ? refuse(400, "field-required", `${label} is required.`) : null;
  if (typeof value !== "string" || value.trim().length === 0 || value.length > max) return refuse(400, "field-invalid", `${label} must be 1 to ${max} characters.`);
  return value.trim();
}
function place(body: Record<string, unknown>): Place {
  const campusId = body.campusId === undefined || body.campusId === null || body.campusId === "" ? null
    : typeof body.campusId === "string" && ID.test(body.campusId) ? body.campusId : refuse(400, "field-invalid", "Choose a campus.");
  const room = text(body.room, 100, false, "Room");
  const onlineLink = text(body.onlineLink, 500, false, "Online link");
  if (onlineLink && !/^https:\/\/\S+$/.test(onlineLink)) refuse(400, "field-invalid", "An online link starts with https://.");
  if (!campusId && !onlineLink) refuse(400, "field-required", "Choose a campus or give an online link.");
  if (room && !campusId) refuse(400, "field-invalid", "A room needs a campus.");
  return { campusId, room, onlineLink };
}
function instant(value: unknown, label: string): Date {
  const parsed = typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? new Date(value) : null;
  return parsed && Number.isFinite(parsed.getTime()) ? parsed : refuse(400, "field-invalid", `${label} must be a date and time.`);
}

async function members(host: Core.Strapi, classId: string): Promise<string[]> {
  const row = await host.db.query(CLASS).findOne({ where: { documentId: classId }, populate: { students: true, tutors: true } }) as Row | null;
  return [...new Set([...(row?.students as Row[] ?? []), ...(row?.tutors as Row[] ?? [])].map(person => person.documentId))];
}
/** One event per affected Student and Tutor of the class, so Phase 21's notifications have someone to tell. */
async function audit(host: Core.Strapi, eventType: string, session: Row, adminId: number, payload: Record<string, unknown>, at: string): Promise<void> {
  const classId = (session.lmsClass as Row | undefined)?.documentId;
  if (!classId) return;
  for (const person of await members(host, classId)) {
    await appendLmsEvent(host, { eventType, occurredAt: at, userDocumentId: person, actorRole: "Admin", sourceType: "session", sourceId: session.id,
      sourceDocumentId: session.documentId, dedupeKey: `session:${session.documentId}:${eventType}:${at}:${person}`, payload: { adminId, ...payload } });
  }
}
async function readSession(host: Core.Strapi, sessionId: string): Promise<Row> {
  if (!ID.test(sessionId)) refuse(400, "request-shape", "Invalid request.");
  const row = await host.db.query(SESSION).findOne({ where: { documentId: sessionId }, populate: { lmsClass: true, campus: true } }) as Row | null;
  return row ?? refuse(404, "not-found", "Session not found.");
}
const placeData = (where: Place) => ({ campus: where.campusId, room: where.room, onlineLink: where.onlineLink });

/** Every centre day on the weekday from `first` to `last`, at the centre start time (pure; the seed uses it too). */
export function weeklyDates(first: string, last: string, input: { weekday: number; startTime: string; durationMinutes: number }) {
  const [, hours, minutes] = TIME.exec(input.startTime) ?? refuse(400, "field-invalid", "Give the start time as HH:MM.");
  const dates: { day: string; startsAt: string; endsAt: string }[] = [];
  for (let day = addDays(first, (input.weekday - isoWeekday(first) + 7) % 7); day <= last; day = addDays(day, 7)) {
    const start = centreInstant(day, Number(hours), Number(minutes));
    dates.push({ day, startsAt: start.toISOString(), endsAt: new Date(start.getTime() + input.durationMinutes * 60000).toISOString() });
    if (dates.length > MAX_GENERATED) return refuse(422, "too-many-sessions", `A term gives at most ${MAX_GENERATED} sessions.`);
  }
  return dates;
}

/** The dates a weekly pattern gives inside the class's term and its own dates, in centre time. */
export async function planSessions(host: Core.Strapi, classId: string, input: { weekday: number; startTime: string; durationMinutes: number }) {
  const lmsClass = await host.db.query(CLASS).findOne({ where: { documentId: classId }, populate: { academicPeriod: true } }) as Row | null;
  if (!lmsClass) return refuse(404, "not-found", "Class not found.");
  const period = lmsClass.academicPeriod as Row | null;
  const bounds = [iso(period?.startDate), iso(lmsClass.startDate)].filter((value): value is string => !!value).map(value => centreDay(new Date(value))).sort();
  const ends = [iso(period?.endDate), iso(lmsClass.endDate)].filter((value): value is string => !!value).map(value => centreDay(new Date(value))).sort();
  if (!bounds.length || !ends.length) return refuse(409, "term-dates-missing", "The class and its term need start and end dates.");
  const first = bounds.at(-1)!, last = ends[0];
  const existing = await host.db.query(SESSION).findMany({ where: { lmsClass: { documentId: classId } }, select: ["startsAt"] }) as Row[];
  const taken = new Set(existing.map(row => iso(row.startsAt)));
  const dates = weeklyDates(first, last, input).map(date => ({ ...date, existing: taken.has(date.startsAt) }));
  return { classId, className: String(lmsClass.className ?? ""), dates };
}

export async function generateSessions(host: Core.Strapi, ctx: AdminContext) {
  const body = object(ctx.request.body);
  only(body, ["weekday", "startTime", "durationMinutes", "campusId", "room", "onlineLink", "preview"]);
  const classId = ctx.params.classId;
  if (!ID.test(classId ?? "")) refuse(400, "request-shape", "Invalid request.");
  const weekday = body.weekday, durationMinutes = body.durationMinutes, startTime = body.startTime;
  if (!Number.isInteger(weekday) || (weekday as number) < 1 || (weekday as number) > 7) refuse(400, "field-invalid", "Choose a weekday.");
  if (typeof startTime !== "string" || !TIME.test(startTime)) refuse(400, "field-invalid", "Give the start time as HH:MM.");
  if (!Number.isInteger(durationMinutes) || (durationMinutes as number) < 15 || (durationMinutes as number) > 480) refuse(400, "field-invalid", "A session lasts 15 to 480 minutes.");
  if (body.preview !== undefined && typeof body.preview !== "boolean") refuse(400, "field-invalid", "Invalid request.");
  const where = place(body);
  if (where.campusId && !await host.db.query(CAMPUS).findOne({ where: { documentId: where.campusId } })) refuse(400, "field-invalid", "Choose a campus.");
  const plan = await planSessions(host, classId, { weekday: weekday as number, startTime: startTime as string, durationMinutes: durationMinutes as number });
  if (body.preview === true) return { ...plan, created: 0 };
  const created = await host.db.transaction(async () => {
    let count = 0;
    for (const date of plan.dates.filter(entry => !entry.existing)) {
      await host.documents(SESSION).create({ data: { lmsClass: classId, startsAt: date.startsAt, endsAt: date.endsAt, ...placeData(where) } } as never);
      count++;
    }
    return count;
  });
  return { ...plan, created };
}

export async function changeSession(host: Core.Strapi, ctx: AdminContext, kind: "cancel" | "move" | "make-up") {
  const body = object(ctx.request.body);
  only(body, kind === "cancel" ? ["changeNote"] : ["startsAt", "endsAt", "changeNote", "campusId", "room", "onlineLink"]);
  const adminId = ctx.state.user?.id ?? 0;
  const note = text(body.changeNote, 200, true, "The change note")!;
  const session = await readSession(host, ctx.params.sessionId);
  const at = new Date().toISOString();
  if (kind === "cancel") {
    if (session.status !== "SCHEDULED") refuse(409, "not-scheduled", "Only a scheduled session can be cancelled.");
    await withTrustedSessionChange(host, session.documentId, () => host.documents(SESSION).update({ documentId: session.documentId, data: { status: "CANCELLED", changeNote: note } } as never));
    await audit(host, "SESSION_CANCELLED", session, adminId, { startsAt: iso(session.startsAt), changeNote: note }, at);
    return { sessionId: session.documentId, status: "CANCELLED" };
  }
  const startsAt = instant(body.startsAt, "The start"), endsAt = instant(body.endsAt, "The end");
  const where = place(body.campusId === undefined && body.onlineLink === undefined
    ? { campusId: (session.campus as Row | null)?.documentId ?? null, room: session.room ?? null, onlineLink: session.onlineLink ?? null } : body);
  if (kind === "move") {
    if (session.status !== "SCHEDULED") refuse(409, "not-scheduled", "Only a scheduled session can be moved.");
    const original = iso(session.originalStartsAt) ?? iso(session.startsAt);
    await withTrustedSessionChange(host, session.documentId, () => host.documents(SESSION).update({ documentId: session.documentId, data: {
      startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(), originalStartsAt: original, changeNote: note, ...placeData(where) } } as never));
    await audit(host, "SESSION_MOVED", session, adminId, { from: iso(session.startsAt), to: startsAt.toISOString(), changeNote: note }, at);
    return { sessionId: session.documentId, startsAt: startsAt.toISOString(), originalStartsAt: original };
  }
  const classId = (session.lmsClass as Row).documentId;
  const created = await host.documents(SESSION).create({ data: { lmsClass: classId, startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(),
    kind: "MAKE_UP", makeUpFor: session.documentId, changeNote: note, ...placeData(where) } } as never) as unknown as Row;
  await audit(host, "SESSION_MAKE_UP", { ...created, lmsClass: session.lmsClass }, adminId, { makeUpFor: session.documentId, startsAt: startsAt.toISOString(), changeNote: note }, at);
  return { sessionId: created.documentId, makeUpFor: session.documentId };
}

/** Registered only when LMS is enabled; every handler rechecks the flag, the session and the exact action. */
export async function registerLmsTimetableRoutes(host: Core.Strapi): Promise<void> {
  if (!isApplicationEnabled("lms")) return;
  const registration = await pending.get(host);
  if (registration?.error) throw registration.error;
  const route = (method: string, path: string, action: string, operation: (ctx: AdminContext) => Promise<unknown>) => ({ method, path,
    handler: async (ctx: AdminContext) => {
      const fail = (status: number, code: string, message: string) => {
        ctx.status = status;
        ctx.body = { data: null, error: { status, name: status === 409 ? "ConflictError" : status === 403 ? "ForbiddenError" : status === 404 ? "NotFoundError" : "ValidationError", message, details: { code } } };
      };
      if (!isApplicationEnabled("lms")) return fail(404, "not-found", "Not found.");
      if (!ctx.state.session?.id || !Number.isSafeInteger(ctx.state.user?.id)) return fail(401, "unauthenticated", "An authenticated admin session is required.");
      if (!ctx.state.userAbility?.can(action)) return fail(403, "forbidden", "Forbidden.");
      if ((ctx.querystring ?? "") !== "" || Object.keys(ctx.query ?? {}).length) return fail(400, "request-shape", "Invalid request.");
      try { ctx.body = { data: await operation(ctx) }; }
      catch (error) {
        if (error instanceof TimetableAdminError) return fail(error.status, error.code, error.message);
        if (error instanceof LmsDomainError || (error as { name?: string })?.name === "ValidationError") return fail(400, "invalid", (error as Error).message.replace(/^LMS_[A-Z_]+: /, ""));
        throw error;
      }
    }, config: { policies: [{ name: "global::idambox-app-enabled", config: { application: "lms" } }, "admin::isAuthenticatedAdmin",
      { name: "admin::hasPermissions", config: { actions: [action] } }], auth: { scope: [action] } } });
  host.server.routes({ type: "admin", prefix: "/lms", routes: [
    route("POST", "/classes/:classId/sessions/generate", GENERATE_ACTION, ctx => generateSessions(host, ctx)),
    route("POST", "/sessions/:sessionId/cancel", CHANGE_ACTION, ctx => changeSession(host, ctx, "cancel")),
    route("POST", "/sessions/:sessionId/move", CHANGE_ACTION, ctx => changeSession(host, ctx, "move")),
    route("POST", "/sessions/:sessionId/make-up", CHANGE_ACTION, ctx => changeSession(host, ctx, "make-up")),
  ] } as unknown as Parameters<Core.Strapi["server"]["routes"]>[0]);
}
