import type { Core, UID } from "@strapi/strapi";
import type { Knex } from "knex";
import { effectiveRelationIds, persistedRelationIds } from "./effective-relations";
import { LMS_WRITE_ACTIONS, LmsDomainError, type LmsDocumentRule, type LmsRow, type LmsRuleContext } from "./rules";

/*
 * docs/contract-gaps/lms-phase-19-timetable-attendance.md items 1 and 2: the invariants of sessions and attendance.
 * One session per class per start and one attendance per session and Student are service checks, serialized on
 * PostgreSQL by a lock on the parent row (the relations live in link tables, so no single index can hold them).
 */
export const LMS_SESSION_UID = "api::lms-session.lms-session";
export const LMS_ATTENDANCE_UID = "api::lms-attendance.lms-attendance";
const CLASS = "api::lms-class.lms-class";
const CAMPUS = "api::lms-campus.lms-campus";

const CONTENT_ACTIONS = new Set(["create", "update", "clone"]);
/** Fields only a session change action (Strapi admin, decision 2 option A) may change after create. */
export const LMS_SESSION_PROTECTED_FIELDS = Object.freeze(["lmsClass", "status", "startsAt", "endsAt", "originalStartsAt", "kind", "makeUpFor"] as const);
const MAX_SESSION_MS = 8 * 60 * 60 * 1000;
const ABSENCE = new Set(["ABSENT", "EXCUSED"]);

/*
 * The trusted-change capability: a session documentId whose change action is in progress. Module-private, so no
 * request input can grant it; the change service holds it only for the duration of its own Document Service write.
 */
const trustedChanges = new WeakMap<object, Set<string>>();
export async function withTrustedSessionChange<T>(host: object, documentId: string, write: () => Promise<T>): Promise<T> {
  const active = trustedChanges.get(host) ?? new Set<string>();
  trustedChanges.set(host, active);
  if (active.has(documentId)) throw new LmsDomainError("LMS_SESSION_CHANGE_IN_PROGRESS", "This session is already changing.");
  active.add(documentId);
  try { return await write(); } finally { active.delete(documentId); }
}
const trusted = (host: object, documentId: string | undefined) => !!documentId && !!trustedChanges.get(host)?.has(documentId);

const value = (context: LmsRuleContext, current: LmsRow | null, field: string): unknown => {
  const next = context.params.data?.[field];
  return next === undefined ? current?.[field] : next;
};
const relation = (context: LmsRuleContext, current: LmsRow | null, attribute: string): string[] =>
  effectiveRelationIds(persistedRelationIds(current?.[attribute]), context.params.data?.[attribute]);
const instant = (input: unknown): number => {
  const time = input instanceof Date ? input.getTime() : typeof input === "string" ? Date.parse(input) : Number.NaN;
  return Number.isFinite(time) ? time : Number.NaN;
};
const invalid = (message: string): never => { throw new LmsDomainError("LMS_FIELD_INVALID", message); };

async function existing(context: LmsRuleContext, uid: string, documentId: string, populate?: Record<string, unknown>): Promise<LmsRow | null> {
  return await context.strapi.db.query(uid as UID.ContentType).findOne({ where: { documentId }, ...(populate ? { populate } : {}) }) as LmsRow | null;
}

function changedProtected(context: LmsRuleContext, current: LmsRow): boolean {
  const data = context.params.data ?? {};
  for (const field of LMS_SESSION_PROTECTED_FIELDS) {
    if (data[field] === undefined) continue;
    if (field === "lmsClass" || field === "makeUpFor") {
      const after = relation(context, current, field), before = persistedRelationIds(current[field]);
      if (after.length !== before.length || after.some(id => !before.includes(id))) return true;
    } else if (field === "startsAt" || field === "endsAt" || field === "originalStartsAt") {
      const after = data[field] === null ? Number.NaN : instant(data[field]), before = current[field] == null ? Number.NaN : instant(current[field]);
      if (!(Number.isNaN(after) && Number.isNaN(before)) && after !== before) return true;
    } else if (data[field] !== current[field]) return true;
  }
  return false;
}

async function checkSession(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (context.action === "delete") {
    if (!current) return;
    const id = current.documentId;
    const attendance = await context.strapi.db.query(LMS_ATTENDANCE_UID as UID.ContentType).findOne({ where: { session: { documentId: id } } });
    const makeUp = await context.strapi.db.query(LMS_SESSION_UID as UID.ContentType).findOne({ where: { makeUpFor: { documentId: id } } });
    if (attendance || makeUp) throw new LmsDomainError("LMS_DEPENDANTS_EXIST", "Attendance or a make-up session still references this session.");
    return;
  }
  if (!CONTENT_ACTIONS.has(context.action)) return;
  if (current && context.action === "update" && changedProtected(context, current) && !trusted(context.strapi, current.documentId)) {
    throw new LmsDomainError("LMS_SESSION_CHANGE_ACTION_REQUIRED", "Use Cancel, Move or Book make-up to change a session.");
  }
  if (!current && value(context, current, "originalStartsAt") != null) invalid("A new session has no original start.");
  const classes = relation(context, current, "lmsClass");
  if (classes.length !== 1 || !await existing(context, CLASS, classes[0])) throw new LmsDomainError("LMS_REQUIRED_RELATION", "A session needs its class.");
  const start = instant(value(context, current, "startsAt")), end = instant(value(context, current, "endsAt"));
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) invalid("A session ends after it starts.");
  if (end - start > MAX_SESSION_MS) invalid("A session lasts at most 8 hours.");
  const campuses = relation(context, current, "campus");
  if (campuses.length > 1 || (campuses.length === 1 && !await existing(context, CAMPUS, campuses[0]))) throw new LmsDomainError("LMS_REQUIRED_RELATION", "The campus is missing.");
  const link = value(context, current, "onlineLink");
  if (link != null && (typeof link !== "string" || !/^https:\/\/[^\s]+$/.test(link))) invalid("An online link starts with https://.");
  const hasLink = typeof link === "string" && link.length > 0;
  if (!campuses.length && !hasLink) invalid("A session needs a campus or an online link.");
  const room = value(context, current, "room");
  if (room != null && room !== "" && !campuses.length) invalid("A room needs a campus.");
  const kind = value(context, current, "kind") ?? "REGULAR";
  const makeUpFor = relation(context, current, "makeUpFor");
  if ((kind === "MAKE_UP") !== (makeUpFor.length === 1) || makeUpFor.length > 1) invalid("A make-up session names the one session it replaces.");
  if (makeUpFor.length === 1) {
    if (makeUpFor[0] === current?.documentId) invalid("A session cannot make up for itself.");
    const original = await existing(context, LMS_SESSION_UID, makeUpFor[0], { lmsClass: true });
    if (!original || persistedRelationIds(original.lmsClass)[0] !== classes[0]) invalid("A make-up session belongs to the same class.");
  }
  const clash = await context.strapi.db.query(LMS_SESSION_UID as UID.ContentType).findOne({ where: {
    lmsClass: { documentId: classes[0] }, startsAt: new Date(start).toISOString(),
    ...(current ? { documentId: { $ne: current.documentId } } : {}) } });
  if (clash) throw new LmsDomainError("LMS_DUPLICATE_KEY", "This class already has a session at that start.");
}

async function checkAttendance(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (!CONTENT_ACTIONS.has(context.action)) return;
  const sessions = relation(context, current, "session"), students = relation(context, current, "student");
  if (sessions.length !== 1 || students.length !== 1) throw new LmsDomainError("LMS_REQUIRED_RELATION", "Attendance needs its session and Student.");
  if (current && (sessions[0] !== persistedRelationIds(current.session)[0] || students[0] !== persistedRelationIds(current.student)[0])) {
    throw new LmsDomainError("LMS_IMMUTABLE_IDENTITY", "Attendance cannot move to another session or Student.");
  }
  const session = await existing(context, LMS_SESSION_UID, sessions[0], { lmsClass: { populate: { students: true, tutors: true } } });
  const lmsClass = session?.lmsClass as LmsRow | undefined;
  if (!session || !lmsClass) throw new LmsDomainError("LMS_REQUIRED_RELATION", "The session is missing.");
  if (!persistedRelationIds(lmsClass.students).includes(students[0])) invalid("Attendance is recorded for a Student of the class.");
  const recorders = relation(context, current, "recordedBy");
  if (recorders.length > 1 || (recorders.length === 1 && (!persistedRelationIds(lmsClass.tutors).includes(recorders[0]) || recorders[0] === students[0]))) {
    invalid("Attendance is recorded by a Tutor of the class.");
  }
  const status = value(context, current, "status"), reason = value(context, current, "absenceReason");
  if (typeof status !== "string") invalid("Attendance needs a status.");
  if (ABSENCE.has(status as string) ? reason == null : reason != null) invalid("An absence reason goes with Absent or Excused only.");
  if (Number.isNaN(instant(value(context, current, "recordedAt")))) invalid("Attendance needs its recorded time.");
  if (!current) {
    const other = await context.strapi.db.query(LMS_ATTENDANCE_UID as UID.ContentType).findOne({ where: {
      session: { documentId: sessions[0] }, student: { documentId: students[0] } } });
    if (other) throw new LmsDomainError("LMS_DUPLICATE_KEY", "This Student already has attendance for this session.");
  }
}

/** Class side: a class with sessions cannot be deleted. */
async function guardClassSessions(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (context.action !== "delete" || !current) return;
  if (await context.strapi.db.query(LMS_SESSION_UID as UID.ContentType).findOne({ where: { lmsClass: { documentId: current.documentId } } })) {
    throw new LmsDomainError("LMS_DEPENDANTS_EXIST", "Sessions still belong to this class.");
  }
}
/** Campus and person side: neither can be deleted while a session or attendance references it. */
async function guardCampusSessions(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (context.action !== "delete" || !current) return;
  if (await context.strapi.db.query(LMS_SESSION_UID as UID.ContentType).findOne({ where: { campus: { documentId: current.documentId } } })) {
    throw new LmsDomainError("LMS_DEPENDANTS_EXIST", "Sessions still use this campus.");
  }
}

export const timetableRules: readonly LmsDocumentRule[] = [
  { uid: LMS_SESSION_UID, actions: LMS_WRITE_ACTIONS, check: checkSession },
  { uid: LMS_ATTENDANCE_UID, actions: LMS_WRITE_ACTIONS, check: checkAttendance },
  { uid: CLASS, actions: LMS_WRITE_ACTIONS, check: guardClassSessions },
  { uid: CAMPUS, actions: LMS_WRITE_ACTIONS, check: guardCampusSessions },
];

/**
 * Serialize session and attendance creates per parent on PostgreSQL (FOR NO KEY UPDATE on the class or session row),
 * so the one-per-start and one-per-Student checks cannot race. Registered ahead of the rule middleware, it opens the
 * transaction the rule and the write join. SQLite serializes writers already.
 */
export function registerTimetableSerialization(strapi: Core.Strapi): void {
  const parents: Record<string, { attribute: string; uid: string }> = {
    [LMS_SESSION_UID]: { attribute: "lmsClass", uid: CLASS },
    [LMS_ATTENDANCE_UID]: { attribute: "session", uid: LMS_SESSION_UID },
  };
  strapi.documents.use(async (context, next) => {
    const parent = parents[context.uid];
    if (!parent || !["create", "update"].includes(context.action)) return next();
    return strapi.db.transaction(async ({ trx }: { trx: Knex.Transaction }) => {
      if (strapi.db.dialect.client === "postgres") {
        let ids: string[] = [];
        // Malformed relation input is refused by the rule; it only skips the lock here.
        try { ids = effectiveRelationIds([], (context.params as { data?: Record<string, unknown> }).data?.[parent.attribute]); } catch { ids = []; }
        const meta = strapi.db.metadata.get(parent.uid as UID.ContentType);
        const documentId = meta.attributes.documentId as { columnName?: string } | undefined;
        if (!documentId?.columnName) throw new Error("LMS_DATABASE_INVARIANT_VIOLATION");
        if (ids.length === 1) await strapi.db.getConnection(meta.tableName).transacting(trx).where(documentId.columnName, ids[0]).forNoKeyUpdate().select("id");
      }
      return next();
    });
  });
}

