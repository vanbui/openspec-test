import type { Core } from "@strapi/strapi";
import type { AcademicContext } from "../../http/academic";
import { validateLmsInput } from "../../http/schemas";
import { lmsScopeDecision } from "../../../policies/lms-record-scope";

export const ADMIN_ENROLMENTS_OPERATION = "GET:/api/v1/lms/admin/enrolments";
const ENROLMENT = "api::lms-enrolment.lms-enrolment";
const fail = (status: number, message: string): never => {
  throw Object.assign(new Error(message), { status, expose: true,
    name: status === 404 ? "NotFoundError" : status === 400 ? "ValidationError" : "ForbiddenError" });
};
type Query = { page: number; pageSize: number; status?: string; campusId?: string; q?: string;
  lifecycleStatus?: string; classId?: string; academicPeriodId?: string; contactPending?: boolean };
type Row = { documentId: string; firstName: string; lastName: string; enrolmentStatus: string;
  campus?: { documentId: string; name: string } | null;
  provisionedUser?: { documentId: string; displayName: string } | null; updatedAt: string | Date;
  lifecycleStatus?: string | null; lifecycleChangedAt?: string | Date | null; pendingContacts?: unknown;
  academicPeriod?: { documentId: string; name?: string | null; year: number; periodType: string; sequence: number } | null;
  subjectLevel?: { documentId: string; displayName?: string | null; subject?: { name: string }; level?: { name: string } } | null; lmsClass?: { documentId: string; className: string } | null };

/** Private JSON stays server-side; filter its cardinality before both the count and the page. */
export async function contactPendingIds(host: Core.Strapi, pending: boolean): Promise<number[]> {
  const meta = host.db.metadata.get(ENROLMENT);
  const column = (name: string) => {
    const definition = meta.attributes[name] as { columnName?: string } | undefined;
    if (!definition?.columnName) throw new Error("LMS_DATABASE_INVARIANT_VIOLATION");
    return definition.columnName;
  };
  const length = host.db.dialect.client === "postgres" ? "jsonb_array_length" : "json_array_length";
  const id = column("id");
  const rows = await host.db.getConnection(meta.tableName).select(id)
    .whereRaw(`COALESCE(${length}(??), 0) ${pending ? ">" : "="} 0`, [column("pendingContacts")]) as Record<string, number>[];
  return rows.map(row => row[id]);
}

/** Dedicated centre projection; legacy rows have no inferred placement or lifecycle. */
export async function serveAdminEnrolments(host: Core.Strapi, ctx: AcademicContext) {
  const admitted = lmsScopeDecision(ctx.state);
  if (admitted?.operation !== ADMIN_ENROLMENTS_OPERATION || !admitted.branches.includes("admin")) {
    return fail(403, "LMS record access is denied.");
  }
  const raw = ctx.request?.body;
  const body = raw && typeof raw === "object" && !Array.isArray(raw) && Object.keys(raw).length === 0 ? undefined : raw;
  const params = ctx.params && Object.fromEntries(Object.entries(ctx.params).filter(([key]) => !/^\d+$/.test(key)));
  const input = validateLmsInput("lms/admin-list-enrolments", { params, query: ctx.query, querystring: ctx.querystring, body });
  const query = input.query as Query;
  // Resolve against the exact content type before any collection reads, retaining uniform unknown-id semantics.
  for (const [key, uid] of [["campusId", "api::lms-campus.lms-campus"], ["classId", "api::lms-class.lms-class"],
    ["academicPeriodId", "api::lms-academic-period.lms-academic-period"]] as const) {
    if (query[key] && !await host.db.query(uid).findOne({ where: { documentId: query[key] }, select: ["documentId"] })) {
      return fail(404, "LMS record was not found.");
    }
  }
  const where = {
    ...(query.status ? { enrolmentStatus: query.status } : {}),
    ...(query.lifecycleStatus ? { lifecycleStatus: query.lifecycleStatus } : {}),
    ...(query.classId ? { lmsClass: { documentId: query.classId } } : {}),
    ...(query.academicPeriodId ? { academicPeriod: { documentId: query.academicPeriodId } } : {}),
    ...(query.contactPending !== undefined ? { id: { $in: await contactPendingIds(host, query.contactPending) } } : {}),
    ...(query.campusId ? { campus: { documentId: query.campusId } } : {}),
    ...(query.q ? { $or: [{ firstName: { $containsi: query.q } }, { lastName: { $containsi: query.q } }] } : {}),
  };
  const repository = host.db.query(ENROLMENT);
  const total = await repository.count({ where });
  const offset = (query.page - 1) * query.pageSize;
  const rows = offset < total ? await repository.findMany({ where, select: ["documentId", "firstName", "lastName", "enrolmentStatus", "updatedAt", "lifecycleStatus", "lifecycleChangedAt", "pendingContacts"],
    populate: { campus: { select: ["documentId", "name"] }, provisionedUser: { select: ["documentId", "displayName"] },
      academicPeriod: { select: ["documentId", "name", "year", "periodType", "sequence"] }, subjectLevel: { select: ["documentId", "displayName"], populate: { subject: { select: ["name"] }, level: { select: ["name"] } } }, lmsClass: { select: ["documentId", "className"] } },
    orderBy: [{ createdAt: "desc" }, { documentId: "desc" }], offset, limit: query.pageSize }) as Row[] : [];
  return {
    data: rows.map(row => ({ documentId: row.documentId, firstName: row.firstName, lastName: row.lastName,
      campus: row.campus ? { documentId: row.campus.documentId, name: row.campus.name } : null,
      enrolmentStatus: row.enrolmentStatus, lifecycleStatus: row.lifecycleStatus ?? null,
      academicPeriod: row.academicPeriod ? { documentId: row.academicPeriod.documentId, name: row.academicPeriod.name || `${row.academicPeriod.year} ${row.academicPeriod.periodType} ${row.academicPeriod.sequence}` } : null,
      subjectLevel: row.subjectLevel ? { documentId: row.subjectLevel.documentId, name: row.subjectLevel.displayName || [row.subjectLevel.subject?.name, row.subjectLevel.level?.name].filter(Boolean).join(" ") } : null,
      lmsClass: row.lmsClass ? { documentId: row.lmsClass.documentId, name: row.lmsClass.className } : null,
      provisionedUser: row.provisionedUser ? { documentId: row.provisionedUser.documentId, displayName: row.provisionedUser.displayName } : null,
      lifecycleChangedAt: row.lifecycleChangedAt == null ? null : new Date(row.lifecycleChangedAt).toISOString(),
      updatedAt: new Date(row.updatedAt).toISOString(), contactPending: Array.isArray(row.pendingContacts) && row.pendingContacts.length > 0 })),
    pagination: { page: query.page, pageSize: query.pageSize, total, hasMore: offset + rows.length < total },
  };
}

/** Explicit detail shared by action responses; private identity and delivery data never enter it. */
export async function enrolmentDetail(host: Core.Strapi, documentId: string) {
  const row = await host.db.query(ENROLMENT).findOne({ where: { documentId }, populate: { campus: true, academicPeriod: true,
    subjectLevel: { populate: ["subject", "level"] }, lmsClass: true, provisionedUser: { select: ["documentId", "displayName"] },
    familyEnrolment: true, predecessor: true, trialSession: true, placementAssignment: { populate: ["student", "onlineTest"] } } });
  if (!row) return fail(404, "LMS record was not found.");
  const reference = (value: Record<string, unknown> | null) => value ? { documentId: value.documentId,
    name: value.name || value.className || value.displayName || (value.year ? `${value.year} ${value.periodType} ${value.sequence}` :
      [(value.subject as { name?: string })?.name, (value.level as { name?: string })?.name].filter(Boolean).join(" ")) } : null;
  const instant = (value: unknown) => value ? new Date(String(value)).toISOString() : null;
  const attempt = row.placementAssignment && await host.db.query("api::lms-online-test-attempt.lms-online-test-attempt").findOne({ where: {
    student: { documentId: row.placementAssignment.student?.documentId }, onlineTest: { documentId: row.placementAssignment.onlineTest?.documentId } } });
  const contacts = Array.isArray(row.pendingContacts) ? row.pendingContacts as import("../../enrolment/contacts").Contact[] : [];
  return { documentId: row.documentId, firstName: row.firstName, lastName: row.lastName, campus: reference(row.campus),
    enrolmentStatus: row.enrolmentStatus, lifecycleStatus: row.lifecycleStatus ?? null, academicPeriod: reference(row.academicPeriod), subjectLevel: reference(row.subjectLevel), lmsClass: reference(row.lmsClass),
    provisionedUser: row.provisionedUser ? { documentId: row.provisionedUser.documentId, displayName: row.provisionedUser.displayName } : null,
    lifecycleChangedAt: instant(row.lifecycleChangedAt), updatedAt: instant(row.updatedAt)!, contactPending: contacts.length > 0,
    contactEmail: row.contactEmail, contactPhone: row.contactPhone ?? null, guardianName: row.guardianName ?? null, guardianEmail: row.guardianEmail ?? null, guardianPhone: row.guardianPhone ?? null,
    familyEnrolmentId: row.familyEnrolment?.documentId ?? null, dateOfBirth: row.dateOfBirth ?? null, yearLevel: row.yearLevel ?? null, daySchool: row.daySchool ?? null,
    requestedConsents: row.requestedConsents ?? null, childHasOwnEmail: row.childHasOwnEmail ?? null, predecessorId: row.predecessor?.documentId ?? null,
    trial: row.trialSession ? { sessionId: row.trialSession.documentId, outcome: row.trialOutcome ?? null } : null,
    placement: row.placementAssignment ? { assignmentId: row.placementAssignment.documentId, attemptStatus: attempt?.attemptStatus ?? "NONE" } : null,
    pendingContacts: contacts.map(item => ({ decisionEventId: item.decisionEventId, action: item.action, createdAt: item.createdAt, summary: item.summary, reason: item.reason,
      recipient: { name: item.recipient.name, phone: item.recipient.phone, email: item.recipient.email } })) };
}
export async function enrolmentAction(host: Core.Strapi, id: string, requestId: string, passwordSetup?: string, actor?: import("../../audit/admin-context").AdminActor, successorId?: string) {
  const eventType = actor && ({
    "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/placement_complete": "PLACEMENT_COMPLETED",
    "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/reenrol": "ENROLMENT_REENROLMENT_CREATED",
    "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/transfer": { $in: ["ENROLMENT_TRANSFERRED", "ENROLMENT_TRANSFER_RECEIVED"] },
    "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/withdraw": "ENROLMENT_WITHDRAWN",
    "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/trial": "ENROLMENT_TRIAL_BOOKED",
    "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/trial_outcome": "ENROLMENT_TRIAL_COMPLETED",
    "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/place": "ENROLMENT_PLACED",
    "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/approve": "ENROLMENT_APPROVED",
    "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/reject": "ENROLMENT_REJECTED",
    "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/family_contact": "FAMILY_CONTACT_RECORDED",
  } as Record<string, unknown>)[actor.operation];
  const targets = successorId ? { $in: [id, successorId] } : id;
  const events = await host.db.query("api::lms-event-log.lms-event-log").findMany({ where: { targetType: "enrolment", targetDocumentId: targets, correlationId: requestId, ...(actor ? { actor: { documentId: actor.documentId }, eventType } : {}) }, orderBy: [{ occurredAt: "asc" }, { documentId: "asc" }] });
  return { data: { enrolment: await enrolmentDetail(host, id), successor: successorId ? await enrolmentDetail(host, successorId) : null, eventIds: events.map(event => event.documentId), ...(passwordSetup ? { passwordSetup } : {}) } };
}

export async function serveEnrolmentDetail(host: Core.Strapi, ctx: AcademicContext) {
  const operation = "GET:/api/v1/lms/admin/enrolments/{enrolmentId}";
  const decision = lmsScopeDecision(ctx.state);
  if (decision?.operation !== operation || !decision.branches.includes("admin")) return fail(403, "LMS record access is denied.");
  const raw = ctx.request?.body;
  const valid = validateLmsInput("lms/admin-get-enrolment", { params: { enrolmentId: ctx.params?.enrolmentId }, query: ctx.query, querystring: ctx.querystring,
    body: raw && typeof raw === "object" && !Object.keys(raw).length ? undefined : raw });
  return { data: await enrolmentDetail(host, (valid.params as { enrolmentId: string }).enrolmentId) };
}
