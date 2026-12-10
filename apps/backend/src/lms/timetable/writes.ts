import type { Core, UID } from "@strapi/strapi";
import { withTrustedSessionChange } from "../model/timetable";
import { addDays, centreDay, centreInstant, isoWeekday } from "./centre-time";
import { CLASS, SESSION, iso, type Row } from "./sessions";
import { lockRecord } from "../enrolment/lifecycle";
import type { AdminActor } from "../audit/admin-context";
import { requireAdminRequestMutation } from "../audit/replay";

/** Domain planning and guarded persistence for the served Admin timetable operations. */
const CAMPUS = "api::lms-campus.lms-campus" as UID.ContentType;
const ID = /^[a-z0-9]{24}$/;
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;
const MAX_GENERATED = 200;

export class TimetableAdminError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) { super(message); }
}
const refuse = (status: number, code: string, message: string): never => { throw new TimetableAdminError(status, code, message); };

export type Place = { campusId: string | null; room: string | null; onlineLink: string | null };
function text(value: unknown, max: number, required: boolean, label: string): string | null {
  if (value === undefined || value === null || value === "") return required ? refuse(400, "field-required", `${label} is required.`) : null;
  if (typeof value !== "string" || value.trim().length === 0 || value.length > max) return refuse(400, "field-invalid", `${label} must be 1 to ${max} characters.`);
  return value.trim();
}
export function generationPlace(body: Record<string, unknown>): Place {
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

async function readSession(host: Core.Strapi, sessionId: string): Promise<Row> {
  if (!ID.test(sessionId)) refuse(400, "request-shape", "Invalid request.");
  const row = await host.db.query(SESSION).findOne({ where: { documentId: sessionId }, populate: { lmsClass: true, campus: true } }) as Row | null;
  return row ?? refuse(404, "not-found", "Session not found.");
}
const placeData = (where: Place) => ({ campus: where.campusId, room: where.room, onlineLink: where.onlineLink });

/** Every centre day on the weekday from `first` to `last`, at the centre start time (pure; the seed uses it too). */
export function weeklyDates(first: string, last: string, input: { weekday: number; startTime: string; durationMinutes: number }) {
  if (!Number.isInteger(input.weekday) || input.weekday < 1 || input.weekday > 7
    || !Number.isInteger(input.durationMinutes) || input.durationMinutes < 1 || input.durationMinutes > 480) refuse(400, "field-invalid", "Invalid weekly pattern.");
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

export type GenerationPattern = { weekday: number; startTime: string; durationMinutes: number };
/** Shared persistence only: the authenticated adapter enters a transaction before planning under the class lock.
 * This grants no authority to change an existing session; creation retains the Phase 19 model rules.
 */
export async function persistGeneratedSessions(host: Core.Strapi, actor: AdminActor, classId: string, pattern: GenerationPattern, where: Place) {
  await requireAdminRequestMutation(host, actor);
  if (!await lockRecord(host, CLASS, classId)) return refuse(404, "not-found", "Class not found.");
  const plan = await planSessions(host, classId, pattern);
  const createdIds: string[] = [];
  for (const date of plan.dates.filter(entry => !entry.existing)) {
    const row = await host.documents(SESSION).create({ data: { lmsClass: classId, startsAt: date.startsAt, endsAt: date.endsAt, ...placeData(where) } } as never);
    createdIds.push(row.documentId);
  }
  return { plan, createdIds, skipped: plan.dates.length - createdIds.length };
}

/** People are locked by admission; classes precede sessions, matching trial booking. Reread after waiting. */
export async function lockedChangeSession(host: Core.Strapi, id: string): Promise<Row> {
  const initial = await readSession(host, id);
  const classId = (initial.lmsClass as Row | null)?.documentId;
  if (!classId || !await lockRecord(host, CLASS, classId) || !await lockRecord(host, SESSION, id)) return refuse(404, "not-found", "Session not found.");
  const fresh = await readSession(host, id);
  if ((fresh.lmsClass as Row | null)?.documentId !== classId) return refuse(409, "session-changed", "Reload the session.");
  return fresh;
}

export type SessionChangeKind = "cancel" | "move" | "make-up";
/** Shared locked writer. The adapter owns the surrounding transaction and appends its events before commit. */
type SessionChangeResult = { row: Row; eventType: "SESSION_CANCELLED" | "SESSION_MOVED" | "SESSION_MAKE_UP"; payload: Record<string, unknown> };
export async function persistSessionChange(host: Core.Strapi, actor: AdminActor, session: Row,
  kind: SessionChangeKind, body: Record<string, unknown>): Promise<SessionChangeResult> {
  await requireAdminRequestMutation(host, actor);
  if (!host.db.inTransaction()) throw new Error("LMS_SESSION_TRANSACTION_REQUIRED");
  if (typeof body.changeNote !== "string" || body.changeNote.length > 200) return refuse(400, "field-invalid", "The change note is at most 200 characters.");
  const note = body.changeNote.trim();
  if (kind !== "make-up" && session.status !== "SCHEDULED") return refuse(409, "not-scheduled", "Only a scheduled session can be changed.");
  const updatedAt = new Date(Math.max(Date.now(), Date.parse(String(session.updatedAt)) + 1)).toISOString();
  if (kind === "cancel") {
    const row = await withTrustedSessionChange(host, session.documentId, () => host.documents(SESSION).update({ documentId: session.documentId,
      data: { status: "CANCELLED", changeNote: note, updatedAt } } as never)) as unknown as Row;
    return { row: { ...row, lmsClass: session.lmsClass }, eventType: "SESSION_CANCELLED" as const, payload: { before: { status: session.status, startsAt: iso(session.startsAt) }, after: { status: "CANCELLED" } } };
  }
  const startsAt = instant(body.startsAt, "The start"), endsAt = instant(body.endsAt, "The end");
  if (endsAt.getTime() <= startsAt.getTime() || endsAt.getTime() - startsAt.getTime() > 480 * 60000) return refuse(400, "field-invalid", "A session ends after its start and lasts at most 480 minutes.");
  const where = generationPlace({ campusId: (session.campus as Row | null)?.documentId, room: session.room, onlineLink: session.onlineLink,
    ...body, ...(body.onlineLink !== undefined && body.campusId === undefined ? { campusId: null, room: null } : {}) });
  if (where.campusId && !await host.db.query(CAMPUS).findOne({ where: { documentId: where.campusId } })) return refuse(404, "not-found", "Campus not found.");
  // An outstanding trial keeps its matching campus and its future scheduled date. Cancellation explicitly closes
  // the meeting, leaving the supervised booking to its existing outcome workflow; no attendance is fabricated.
  if (kind === "move" && await host.db.query("api::lms-enrolment.lms-enrolment").findOne({ where: {
    trialSession: { documentId: session.documentId }, lifecycleStatus: "TRIAL", trialOutcome: null } })
    && (startsAt.getTime() <= Date.now() || where.campusId !== (session.campus as Row | null)?.documentId)) return refuse(409, "INVALID_TRIAL_SESSION", "A booked trial keeps its campus and future time.");
  const data = { startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(), changeNote: note, ...placeData(where) };
  if (kind === "move") {
    const row = await withTrustedSessionChange(host, session.documentId, () => host.documents(SESSION).update({ documentId: session.documentId,
      data: { ...data, originalStartsAt: iso(session.originalStartsAt) ?? iso(session.startsAt), updatedAt } } as never)) as unknown as Row;
    return { row: { ...row, lmsClass: session.lmsClass }, eventType: "SESSION_MOVED" as const,
      payload: { before: { startsAt: iso(session.startsAt), endsAt: iso(session.endsAt) }, after: { startsAt: data.startsAt, endsAt: data.endsAt } } };
  }
  const row = await withTrustedSessionChange(host, session.documentId, () => host.documents(SESSION).create({ data: {
    ...data, lmsClass: (session.lmsClass as Row).documentId, kind: "MAKE_UP", makeUpFor: session.documentId } } as never)) as unknown as Row;
  return { row: { ...row, lmsClass: session.lmsClass }, eventType: "SESSION_MAKE_UP" as const,
    payload: { before: { startsAt: iso(session.startsAt) }, after: { startsAt: data.startsAt, endsAt: data.endsAt } } };
}

