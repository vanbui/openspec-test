import type { Core } from "@strapi/strapi";
import type { AcademicContext } from "../../http/academic";
import { admittedAdminActor, requireAdminActor } from "../../audit/admin-context";
import { validateLmsInput } from "../../http/schemas";
import { refuse } from "../../enrolment/lifecycle";
import { ref } from "../classes/reads";
import type { LmsRow } from "../../model/rules";
import { roundedResultScore } from "../../attempts/result-score";
import { ASSIGNMENT, TEST } from "./service";

const safeTest = { testType: "ENTRANCE", deliveryMode: "ONLINE", module: { id: { $null: true } }, subjectLevel: { documentId: { $notNull: true } } };
const testPopulate = { subjectLevel: { populate: ["subject", "level"] } };
const testDto = (row: LmsRow) => ({ documentId: row.documentId, title: String(row.title ?? ""), subjectLevel: ref(row.subjectLevel as LmsRow) });
export async function placementAssignmentDto(host: Core.Strapi, id: string) {
  const row = await host.db.query(ASSIGNMENT).findOne({ where: { documentId: id, onlineTest: safeTest },
    populate: { student: true, enrolment: true, onlineTest: { populate: testPopulate } } }) as LmsRow | null;
  if (!row || !row.student || ![null, undefined, "ENTRANCE", "PLACEMENT"].includes(row.purpose as never)) return refuse(404, "NOT_FOUND", "LMS record was not found.");
  const user = row.student as LmsRow;
  const attempt = await host.db.query("api::lms-online-test-attempt.lms-online-test-attempt").findOne({ where: { studentTestKey: row.studentTestKey }, select: ["attemptStatus", "score", "submittedAt"] });
  const score = roundedResultScore(attempt?.score);
  const submittedTime = attempt?.submittedAt instanceof Date ? attempt.submittedAt.getTime()
    : typeof attempt?.submittedAt === "string" ? Date.parse(attempt.submittedAt) : Number.NaN;
  const result = attempt?.attemptStatus === "SUBMITTED" && score !== null && Number.isFinite(submittedTime)
    && (!row.revokedAt || submittedTime <= new Date(String(row.revokedAt)).getTime())
    ? { score, maxScore: 100 as const, submittedAt: new Date(submittedTime).toISOString() } : null;
  return { documentId: row.documentId, result, enrolmentId: (row.enrolment as LmsRow | null)?.documentId ?? null,
    student: { documentId: user.documentId, displayName: String(user.displayName ?? "") }, test: testDto(row.onlineTest as LmsRow),
    purpose: row.purpose ?? "ENTRANCE", assignedAt: new Date(String(row.assignedAt)).toISOString(), sentAt: row.sentAt ?? null,
    sendCount: Number(row.sendCount ?? 0), revokedAt: row.revokedAt ?? null, attempt: attempt?.attemptStatus === "SUBMITTED" ? "SUBMITTED" : attempt ? "IN_PROGRESS" : "NONE",
    updatedAt: new Date(String(row.updatedAt)).toISOString() };
}
export async function servePlacementRead(host: Core.Strapi, ctx: AcademicContext, assignments: boolean) {
  const suffix = assignments ? "placement_assignments" : "placement_tests";
  await requireAdminActor(host, admittedAdminActor(host, ctx.state, `GET:/api/v1/lms/admin/${suffix}`));
  for (const field of assignments ? ["enrolmentId", "testId"] : ["subjectLevelId"]) {
    const id = (ctx.query as Record<string, unknown> | undefined)?.[field];
    if (typeof id === "string" && !/^[a-z0-9]{24}$/.test(id)) return refuse(404, "NOT_FOUND", "LMS record was not found.");
  }
  const raw = ctx.request?.body;
  const valid = validateLmsInput(`lms/admin-list-${assignments ? "placement-assignments" : "placement-tests"}`, {
    query: ctx.query, querystring: ctx.querystring, body: raw && typeof raw === "object" && !Object.keys(raw).length ? undefined : raw });
  const q = valid.query as { page: number; pageSize: number; subjectLevelId?: string; enrolmentId?: string; testId?: string };
  for (const [id, uid] of [[q.subjectLevelId, "api::lms-subject-level.lms-subject-level"], [q.enrolmentId, "api::lms-enrolment.lms-enrolment"], [q.testId, TEST]]) {
    if (id && !await host.db.query(uid as never).findOne({ where: { documentId: id, ...(uid === TEST ? safeTest : {}) } })) return refuse(404, "NOT_FOUND", "LMS record was not found.");
  }
  const where = assignments ? { onlineTest: { ...safeTest, ...(q.testId ? { documentId: q.testId } : {}) }, student: { documentId: { $notNull: true } },
    ...(q.enrolmentId ? { enrolment: { documentId: q.enrolmentId } } : {}), $or: [{ purpose: null }, { purpose: { $in: ["ENTRANCE", "PLACEMENT"] } }] }
    : { ...safeTest, ...(q.subjectLevelId ? { subjectLevel: { documentId: q.subjectLevelId } } : {}) };
  const query = host.db.query(assignments ? ASSIGNMENT : TEST);
  const total = await query.count({ where });
  const rows = await query.findMany({ where, populate: assignments ? [] : testPopulate, orderBy: [{ documentId: "asc" }], offset: (q.page - 1) * q.pageSize, limit: q.pageSize }) as LmsRow[];
  const data = assignments ? await Promise.all(rows.map(row => placementAssignmentDto(host, row.documentId))) : rows.map(testDto);
  return { data, pagination: { page: q.page, pageSize: q.pageSize, total, hasMore: q.page * q.pageSize < total } };
}
