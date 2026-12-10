import type { Core } from "@strapi/strapi";
import type { AcademicContext } from "../http/academic";
import { validateLmsInput } from "../http/schemas";
import { lmsScopeDecision } from "../../policies/lms-record-scope";
import { admittedAdminActor, requireAdminActor } from "./admin-context";
import { ADMIN_CHANGE_FIELDS, LMS_EVENT_LOG_UID } from "./event-log";
import { appendLearnerRecordOpened } from "../family/access-events";

export const AUDIT_OPERATION = "GET:/api/v1/lms/admin/audit_events";
export const HISTORY_OPERATION = "GET:/api/v1/lms/admin/people/{personId}/history";
const USER = "api::idambox-user.idambox-user";
const PROFILE = "api::lms-learner-profile.lms-learner-profile";
const fail = (status: number): never => { throw Object.assign(new Error(status === 404 ? "LMS record was not found." : status === 400 ? "Invalid LMS input." : "LMS record access is denied."),
  { status, expose: true, name: status === 404 ? "NotFoundError" : status === 400 ? "ValidationError" : "ForbiddenError" }); };
type Row = { documentId: string; [key: string]: unknown };
type Query = { actorId?: string; action?: string; eventType?: string; targetType?: string; targetId?: string; studentId?: string;
  from?: string; to?: string; page: number; pageSize: number };
const ID = /^[a-z0-9]{24}$/;
const TARGET_TYPES = new Set(["enrolment", "learner-profile", "class", "session", "placement", "import-preview", "export", "event-log"]);
const text = (value: unknown, fallback: string) => typeof value === "string" && value.trim() ? value : fallback;
const scalarText = (value: unknown): string | null => value == null ? null
  : typeof value === "string" ? value.slice(0, 500) : typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value)) ? String(value) : null;

export function auditDateRange(query: Pick<Query, "from" | "to">, now = new Date()) {
  const to = query.to ? new Date(query.to) : now;
  const from = query.from ? new Date(query.from) : new Date(to.getTime() - 30 * 86400000);
  if (!Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime()) || from > to || to.getTime() - from.getTime() > 366 * 86400000) return fail(400);
  return { $gte: from.toISOString(), $lte: to.toISOString() };
}

/** Explicit scalar projection shared by audit and history; raw payload and private metadata never escape. */
export function projectAuditEvent(row: Row, student: { documentId: string; displayName: string } | null) {
  const payload = row.payload && typeof row.payload === "object" && !Array.isArray(row.payload) ? row.payload as Record<string, unknown> : {};
  const actor = row.actor as Row | null;
  const adminId = payload.adminUserId ?? payload.adminId;
  const before = payload.before && typeof payload.before === "object" && !Array.isArray(payload.before) ? payload.before as Record<string, unknown> : {};
  const after = payload.after && typeof payload.after === "object" && !Array.isArray(payload.after) ? payload.after as Record<string, unknown> : {};
  const changes = ADMIN_CHANGE_FIELDS.filter(field => field in before || field in after).filter(field =>
    [before[field], after[field]].every(value => value == null || ["string", "number", "boolean"].includes(typeof value)))
    .map(field => ({ field, before: scalarText(before[field]), after: scalarText(after[field]) }));
  const rawType = text(row.targetType, text(row.sourceType, "event-log")).replace(/^lms-/, "");
  const rawId = row.targetDocumentId ?? row.sourceDocumentId;
  const target = TARGET_TYPES.has(rawType) && typeof rawId === "string" && ID.test(rawId)
    ? { type: rawType, documentId: rawId } : { type: "event-log", documentId: row.documentId };
  const label = text(payload.targetLabel, `${target.type} ${target.documentId}`).slice(0, 200);
  const action = text(row.eventType, "UNKNOWN");
  return {
    documentId: row.documentId, occurredAt: new Date(row.occurredAt as string | Date).toISOString(),
    actor: { documentId: actor?.documentId ?? null, displayName: actor ? text(actor.displayName, "Archived person")
      : Number.isSafeInteger(adminId) ? `Strapi admin #${adminId}` : "System", role: text(row.actorRole, "System") },
    action, target: { ...target, label }, student,
    reason: typeof row.reason === "string" ? row.reason.slice(0, 500) : null,
    summary: `${action.replace(/_/g, " ").toLowerCase()}: ${label}`, changes,
    correlationId: typeof row.correlationId === "string" && /^[0-9a-f-]{36}$/i.test(row.correlationId) ? row.correlationId : null,
  };
}

export async function serveAdminAudit(host: Core.Strapi, ctx: AcademicContext, history = false) {
  const operation = history ? HISTORY_OPERATION : AUDIT_OPERATION;
  const admitted = lmsScopeDecision(ctx.state);
  if (admitted?.operation !== operation || !admitted.branches.includes("admin")) return fail(403);
  const actor = admittedAdminActor(host, ctx.state, operation);
  await requireAdminActor(host, actor);
  const params = ctx.params && Object.fromEntries(Object.entries(ctx.params).filter(([key]) => !/^\d+$/.test(key)));
  if (history && (typeof params?.personId !== "string" || !ID.test(params.personId))) return fail(404);
  const raw = ctx.request?.body;
  const body = raw && typeof raw === "object" && !Array.isArray(raw) && Object.keys(raw).length === 0 ? undefined : raw;
  const valid = validateLmsInput(history ? "lms/admin-get-learner-history" : "lms/admin-list-audit-events",
    { params, query: ctx.query, querystring: ctx.querystring, body });
  const query = valid.query as Query;
  const occurredAt = auditDateRange(query);
  const studentId = history ? (valid.params as { personId: string }).personId : query.studentId;
  let learner: { documentId: string; displayName: string } | null = null;
  if (studentId) {
    const profile = await host.db.query(PROFILE).findOne({ where: { idamboxUser: { documentId: studentId } },
      select: ["documentId"], populate: { idamboxUser: { select: ["documentId", "displayName"] } } });
    if (!profile?.idamboxUser) return fail(404);
    learner = { documentId: profile.idamboxUser.documentId, displayName: profile.idamboxUser.displayName };
  }
  if (query.actorId && !await host.db.query(LMS_EVENT_LOG_UID).findOne({ where: { actor: { documentId: query.actorId } }, select: ["documentId"] })) return fail(404);
  let subjectFilter = {};
  if (history && learner) {
    const enrolments = await host.db.query("api::lms-enrolment.lms-enrolment").findMany({ where: { provisionedUser: { documentId: learner.documentId } }, select: ["documentId"] });
    subjectFilter = { $or: [{ userDocumentId: learner.documentId }, { targetType: "enrolment", targetDocumentId: { $in: enrolments.map(row => row.documentId) } },
      { sourceType: "enrolment", sourceDocumentId: { $in: enrolments.map(row => row.documentId) } }] };
    await appendLearnerRecordOpened(host, { actorDocumentId: actor.documentId, actorRole: "LMS Administrator", studentDocumentId: learner.documentId,
      resource: "learner-history", operation: "admin-get-learner-history" });
  } else if (studentId) subjectFilter = { userDocumentId: studentId };
  const where = { ...subjectFilter, occurredAt, ...(query.actorId ? { actor: { documentId: query.actorId } } : {}),
    ...(query.action || query.eventType ? { eventType: query.action ?? query.eventType } : {}),
    ...(query.targetType ? { targetType: query.targetType } : {}), ...(query.targetId ? { targetDocumentId: query.targetId } : {}) };
  const events = host.db.query(LMS_EVENT_LOG_UID);
  const total = await events.count({ where });
  const offset = (query.page - 1) * query.pageSize;
  // Page before resolving learner labels. No result/work/target relations are populated.
  const rows = offset < total ? await events.findMany({ where, select: ["documentId", "occurredAt", "eventType", "actorRole", "sourceType", "sourceDocumentId", "targetType",
    "targetDocumentId", "userDocumentId", "payload", "reason", "correlationId"], populate: { actor: { select: ["documentId", "displayName"] } },
    orderBy: [{ occurredAt: "desc" }, { documentId: "desc" }], offset, limit: query.pageSize }) as Row[] : [];
  const labels = new Map<string, { documentId: string; displayName: string } | null>();
  if (learner) labels.set(learner.documentId, learner);
  for (const row of rows) {
    const id = row.userDocumentId;
    if (typeof id === "string" && !labels.has(id)) {
      const stored = await host.db.query(USER).findOne({ where: { documentId: id }, select: ["documentId", "displayName"] });
      labels.set(id, stored ? { documentId: stored.documentId, displayName: stored.displayName } : null);
    }
  }
  return { data: rows.map(row => projectAuditEvent(row, typeof row.userDocumentId === "string" ? labels.get(row.userDocumentId) ?? null : null)),
    pagination: { page: query.page, pageSize: query.pageSize, total, hasMore: offset + rows.length < total } };
}
