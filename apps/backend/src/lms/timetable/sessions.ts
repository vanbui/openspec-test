import type { Core, UID } from "@strapi/strapi";
import { admittedFunctionApiGrants } from "../../platform/function-api-gate";
import { lmsScopeDecision, type LmsScopeDecision } from "../../policies/lms-record-scope";
import type { AcademicContext } from "../http/academic";
import { validateLmsInput } from "../http/schemas";
import { composeLmsFilter } from "../scope/filters";
import { resolveLmsMembership, type LmsMembership } from "../scope/membership";
import { addDays, centreInstant, daysBetween } from "./centre-time";

/*
 * docs/contract-gaps/lms-phase-19-timetable-attendance.md item 3 and the shared admission of items 3 to 6. Responses
 * are computed and pick their fields explicitly; record scope decides every branch before a service runs.
 */
export type Row = { id: number; documentId: string; [key: string]: unknown };
export const SESSION = "api::lms-session.lms-session" as UID.ContentType;
export const ATTENDANCE = "api::lms-attendance.lms-attendance" as UID.ContentType;
export const CLASS = "api::lms-class.lms-class" as UID.ContentType;
export const SESSION_POPULATE = { lmsClass: { populate: { subjectLevel: true } }, campus: true, makeUpFor: true } as const;
export const MAX_RANGE_DAYS = 42;

const MESSAGES: Record<number, string> = {
  400: "Invalid LMS input.", 403: "LMS record access is denied.", 404: "LMS record was not found.",
  409: "This roll can't be changed now.", 422: "LMS request can't be processed.",
};
const NAMES: Record<number, string> = { 400: "ValidationError", 403: "ForbiddenError", 404: "NotFoundError", 409: "ConflictError", 422: "UnprocessableEntityError" };
export const fail = (status: 400 | 403 | 404 | 409 | 422, code?: string): never => {
  throw Object.assign(new Error(MESSAGES[status]), { status, name: NAMES[status], expose: true, ...(code ? { details: { code } } : {}) });
};
export const iso = (value: unknown): string | null => {
  const time = value instanceof Date ? value.getTime() : typeof value === "string" ? Date.parse(value) : Number.NaN;
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
};
const text = (value: unknown): string | null => typeof value === "string" && value.length > 0 ? value : null;
const relation = (row: Row, key: string) => row[key] as Row | null | undefined;

export type Admission = { input: ReturnType<typeof validateLmsInput>; caller: string; membership: LmsMembership; decision: LmsScopeDecision };

/**
 * Re-checks the policy's decision for this operation and, for a Tutor-only operation, that an explicit LMS Tutor role
 * holds it (never a registered source service); membership is re-read for this request.
 */
export async function admitTimetable(host: Core.Strapi, ctx: AcademicContext, operationId: string, operation: string, tutorOnly = false): Promise<Admission> {
  const params = ctx.params && typeof ctx.params === "object" ? Object.fromEntries(Object.entries(ctx.params).filter(([key]) => !/^\d+$/.test(key))) : ctx.params;
  const raw = ctx.request?.body;
  const body = raw && typeof raw === "object" && !Array.isArray(raw) && Object.keys(raw).length === 0 && operation.startsWith("GET:") ? undefined : raw;
  const input = validateLmsInput(operationId, { params, query: ctx.query, querystring: ctx.querystring, body });
  const decision = lmsScopeDecision(ctx.state);
  const grants = admittedFunctionApiGrants(ctx.state, "lms", operation);
  const caller = (ctx.state as { idamboxUser?: { documentId?: unknown } }).idamboxUser?.documentId;
  if (!decision || decision.operation !== operation || !grants || grants.registeredSourceService || typeof caller !== "string") return fail(403);
  if (tutorOnly && (!decision.branches.includes("tutor") || !grants.explicitRoles.some(role => role.name === "Tutor"
    && role.functions?.some(fn => fn.functionApis?.some(api => api.url === operation))))) return fail(403);
  const membership = await resolveLmsMembership(host, { documentId: caller });
  return { input, caller, membership, decision };
}

/** The item 3 row: the online link only on SCHEDULED sessions. */
export function sessionRow(row: Row) {
  const lmsClass = relation(row, "lmsClass");
  const level = lmsClass ? relation(lmsClass, "subjectLevel") : null;
  const campus = relation(row, "campus");
  const scheduled = row.status === "SCHEDULED";
  return {
    documentId: row.documentId,
    class: { documentId: String(lmsClass?.documentId ?? ""), name: String(lmsClass?.className ?? ""), subjectLevelName: text(level?.displayName) },
    startsAt: iso(row.startsAt)!, endsAt: iso(row.endsAt)!,
    status: scheduled ? "SCHEDULED" as const : "CANCELLED" as const, kind: row.kind === "MAKE_UP" ? "MAKE_UP" as const : "REGULAR" as const,
    campus: campus ? { documentId: campus.documentId, name: String(campus.name ?? "") } : null,
    room: text(row.room), onlineLink: scheduled ? text(row.onlineLink) : null,
    makeUpForStartsAt: iso(relation(row, "makeUpFor")?.startsAt), originalStartsAt: iso(row.originalStartsAt), changeNote: text(row.changeNote),
  };
}

/** GET /api/v1/lms/sessions (lms/list-sessions). */
export async function serveListSessions(host: Core.Strapi, ctx: AcademicContext) {
  const { input, membership, decision } = await admitTimetable(host, ctx, "lms/list-sessions", "GET:/api/v1/lms/sessions");
  const { from, to, classId } = input.query as { from: string; to: string; classId?: string };
  const span = daysBetween(from, to);
  if (span < 0 || span > MAX_RANGE_DAYS) return fail(400);
  if (!decision.filter) return fail(403);
  if (classId !== undefined && !((decision.branches.includes("student") && membership.studentClassIds.has(classId))
    || (decision.branches.includes("tutor") && membership.tutorClassIds.has(classId)))) return fail(404);
  const window = { startsAt: { $gte: centreInstant(from).toISOString(), $lt: centreInstant(addDays(to, 1)).toISOString() } };
  const where = composeLmsFilter(decision.filter, { $and: [window, ...(classId ? [{ lmsClass: { documentId: classId } }] : [])] });
  const rows = await host.db.query(SESSION).findMany({ where, populate: SESSION_POPULATE, orderBy: [{ startsAt: "asc" }, { documentId: "asc" }] }) as Row[];
  return { data: rows.map(sessionRow) };
}
