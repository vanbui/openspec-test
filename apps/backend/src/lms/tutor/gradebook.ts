import type { Core, UID } from "@strapi/strapi";
import { admittedFunctionApiGrants } from "../../platform/function-api-gate";
import { lmsScopeDecision } from "../../policies/lms-record-scope";
import { ownTestState } from "../attempts/start-save";
import type { AcademicContext } from "../http/academic";
import { validateLmsInput } from "../http/schemas";
import { resolveLmsMembership, type LmsMembership } from "../scope/membership";

/*
 * lms-phase-17-tutor-workspace items 1 and 2: the Tutor's class gradebook and Student page. Cells are computed per
 * request from current records and never stored. Drafts read NOT_SUBMITTED; no submission text, answers or attempt
 * identifiers leave this module.
 */
export type Row = { id: number; documentId: string; [key: string]: unknown };
export type GradebookColumn = { columnId: string; kind: "WRITING_HOMEWORK" | "ONLINE_TEST" | "OFFLINE_TEST"; title: string;
  moduleId: string; dueAt: string | null; maxPoints: number | null };
export type GradebookCell =
  | { columnId: string; state: "NOT_SUBMITTED" | "NOT_STARTED" | "IN_PROGRESS" | "MISSED" | "OFFLINE" }
  | { columnId: string; state: "TO_MARK" | "READY_TO_PUBLISH"; submissionId: string; submittedAt: string | null }
  | { columnId: string; state: "PUBLISHED"; submissionId: string; finalScore: number | null; releasedAt: string | null }
  | { columnId: string; state: "SUBMITTED"; score: number | null; submittedAt: string | null };
type Column = GradebookColumn & { endDate?: unknown; source: Row };

const CLASS = "api::lms-class.lms-class" as UID.ContentType;
const SUBMISSION = "api::lms-writing-submission.lms-writing-submission" as UID.ContentType;
const ATTEMPT = "api::lms-online-test-attempt.lms-online-test-attempt" as UID.ContentType;
const ID = /^[a-z0-9]{24}$/;

export const fail = (status: 403 | 404 | 422 | 503): never => {
  const name = { 403: "ForbiddenError", 404: "NotFoundError", 422: "UnprocessableEntityError", 503: "ServiceUnavailableError" }[status];
  throw Object.assign(new Error(status === 404 ? "LMS record was not found." : status === 422 ? "LMS request is too large." : "LMS record access is denied."),
    { status, name, expose: true });
};
const iso = (value: unknown): string | null => {
  const parsed = value instanceof Date ? value.getTime() : typeof value === "string" ? Date.parse(value) : Number.NaN;
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
};
const rel = (row: Row, key: string) => row[key] as Row | undefined;
const list = (row: Row, key: string) => (Array.isArray(row[key]) ? row[key] : []) as Row[];
const byText = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
/** Newest first by submittedAt (then startedAt), with documentId as the stable tie-break. */
const latest = (rows: readonly Row[]) => [...rows].sort((a, b) =>
  byText(String(iso(b.submittedAt) ?? iso(b.startedAt) ?? ""), String(iso(a.submittedAt) ?? iso(a.startedAt) ?? "")) || byText(b.documentId, a.documentId));

/**
 * Admission for the Tutor-only reads: the record-scope policy decided this operation on the Tutor branch, and the
 * caller holds the operation through an explicit LMS Tutor role (never a registered source service).
 */
export async function admitTutorRead(host: Core.Strapi, ctx: AcademicContext, operationId: string, operation: string) {
  const params = ctx.params && typeof ctx.params === "object"
    ? Object.fromEntries(Object.entries(ctx.params).filter(([key]) => !/^\d+$/.test(key))) : ctx.params;
  const raw = ctx.request?.body;
  const body = raw && typeof raw === "object" && !Array.isArray(raw) && Object.keys(raw).length === 0 ? undefined : raw;
  const input = validateLmsInput(operationId, { params, query: ctx.query, querystring: ctx.querystring, body });
  const admitted = lmsScopeDecision(ctx.state);
  const grants = admittedFunctionApiGrants(ctx.state, "lms", operation);
  if (!admitted || admitted.operation !== operation || !admitted.projection || !admitted.branches.includes("tutor")
    || !grants || grants.registeredSourceService || !grants.explicitRoles.some(role => role.name === "Tutor"
      && role.functions?.some(fn => fn.functionApis?.some(api => api.url === operation)))) return fail(403);
  const caller = admitted.projection.decision.callerDocumentId;
  const membership = await resolveLmsMembership(host, { documentId: caller });
  return { input, caller, membership, params: admitted.params as Record<string, string> };
}

const maxWritingPoints = (homework: Row): number | null => {
  const criteria = list(homework, "criteria");
  if (!criteria.length) return null;
  let total = 0;
  for (const criterion of criteria) {
    const tiers = (Array.isArray(criterion.tiers) ? criterion.tiers : []) as { points?: unknown }[];
    const points = tiers.map(tier => tier.points).filter((value): value is number => typeof value === "number" && Number.isFinite(value));
    if (!points.length) return null;
    total += Math.max(...points);
  }
  return total;
};
const maxTestPoints = (test: Row): number | null => {
  const questions = list(test, "questions");
  if (!questions.length) return null;
  return questions.reduce((sum, question) => sum + (typeof question.points === "number" ? question.points : 1), 0);
};

/** One class with its students and the columns of its homework and MODULE tests, in module then due order. */
export async function readClassColumns(host: Core.Strapi, classDocumentId: string) {
  const lmsClass = await host.db.query(CLASS).findOne({
    where: { documentId: classDocumentId },
    populate: { students: true, subjectLevel: { populate: { subject: true, level: true } }, modules: { populate: {
      writingHomeworks: { populate: { criteria: { populate: { tiers: true } } } },
      onlineTests: { populate: { questions: true } },
    } } },
  }) as Row | null;
  if (!lmsClass || typeof lmsClass.className !== "string") return fail(404);
  const modules = [...list(lmsClass, "modules")].sort((a, b) =>
    (Number(a.orderIndex) - Number(b.orderIndex)) || byText(a.documentId, b.documentId));
  const columns: Column[] = [];
  for (const module of modules) {
    const items: Column[] = [
      ...list(module, "writingHomeworks").map(homework => ({ columnId: homework.documentId, kind: "WRITING_HOMEWORK" as const,
        title: String(homework.title ?? ""), moduleId: module.documentId, dueAt: iso(homework.dueDate), maxPoints: maxWritingPoints(homework), source: homework })),
      ...list(module, "onlineTests").filter(test => test.testType === "MODULE").map(test => ({ columnId: test.documentId,
        kind: test.deliveryMode === "OFFLINE" ? "OFFLINE_TEST" as const : "ONLINE_TEST" as const, title: String(test.title ?? ""),
        moduleId: module.documentId, dueAt: iso(test.dueDate), maxPoints: maxTestPoints(test), endDate: test.endDate, source: test })),
    ];
    // Within a module: due date (undated last), then title, then documentId.
    items.sort((a, b) => (a.dueAt === b.dueAt ? 0 : a.dueAt === null ? 1 : b.dueAt === null ? -1 : byText(a.dueAt, b.dueAt))
      || byText(a.title, b.title) || byText(a.columnId, b.columnId));
    columns.push(...items);
  }
  const students = list(lmsClass, "students").filter(person => ID.test(person.documentId))
    .sort((a, b) => byText(String(a.displayName ?? ""), String(b.displayName ?? "")) || byText(a.documentId, b.documentId));
  return { lmsClass, columns, students };
}

/** Each listed Student's cell for each column, from their current submissions and attempts. */
export async function readCells(host: Core.Strapi, columns: readonly Column[], studentIds: readonly string[], now: Date) {
  const writing = columns.filter(column => column.kind === "WRITING_HOMEWORK").map(column => column.columnId);
  const tests = columns.filter(column => column.kind !== "WRITING_HOMEWORK").map(column => column.columnId);
  const [submissions, attempts] = studentIds.length ? await Promise.all([
    writing.length ? host.db.query(SUBMISSION).findMany({ where: { student: { documentId: { $in: [...studentIds] } },
      writingHomework: { documentId: { $in: writing } } }, populate: { student: true, writingHomework: true } }) as Promise<Row[]> : [],
    tests.length ? host.db.query(ATTEMPT).findMany({ where: { student: { documentId: { $in: [...studentIds] } },
      onlineTest: { documentId: { $in: tests } } }, populate: { student: true, onlineTest: true } }) as Promise<Row[]> : [],
  ]) : [[], []];
  const key = (student: unknown, column: unknown) => `${(student as Row | undefined)?.documentId}:${(column as Row | undefined)?.documentId}`;
  const byWriting = new Map<string, Row[]>(), byTest = new Map<string, Row[]>();
  for (const row of submissions) { const k = key(row.student, row.writingHomework); byWriting.set(k, [...(byWriting.get(k) ?? []), row]); }
  for (const row of attempts) { const k = key(row.student, row.onlineTest); byTest.set(k, [...(byTest.get(k) ?? []), row]); }
  const cells = new Map<string, GradebookCell[]>();
  for (const studentId of studentIds) cells.set(studentId, columns.map(column => {
    const k = `${studentId}:${column.columnId}`;
    if (column.kind === "WRITING_HOMEWORK") {
      // A draft is the Student's private work: it reads as not submitted.
      // More than one submitted row for one Student and homework: the latest submission is the one the Tutor marks.
      const [row] = latest((byWriting.get(k) ?? []).filter(item => item.submissionStatus === "SUBMITTED"));
      if (!row) return { columnId: column.columnId, state: "NOT_SUBMITTED" as const };
      if (row.published === true && row.releasedAt) return { columnId: column.columnId, state: "PUBLISHED" as const, submissionId: row.documentId,
        finalScore: Number.isInteger(row.finalScore) ? row.finalScore as number : null, releasedAt: iso(row.releasedAt) };
      return { columnId: column.columnId, state: row.markedAt ? "READY_TO_PUBLISH" as const : "TO_MARK" as const,
        submissionId: row.documentId, submittedAt: iso(row.submittedAt) };
    }
    // One attempt per Student and test is the rule; with more, a submitted one wins, then the latest.
    const attempts = byTest.get(k) ?? [];
    const chosen = latest(attempts.filter(item => item.attemptStatus === "SUBMITTED")).slice(0, 1);
    const state = ownTestState(column.source, chosen.length ? chosen : latest(attempts).slice(0, 1), now);
    if (state.state === "SUBMITTED") return { columnId: column.columnId, state: "SUBMITTED" as const, score: state.score, submittedAt: state.submittedAt };
    // An offline test has no online player: only an imported, submitted result changes its state.
    if (column.kind === "OFFLINE_TEST") return { columnId: column.columnId, state: "OFFLINE" as const };
    return { columnId: column.columnId, state: state.state };
  }));
  return cells;
}

const publicColumn = ({ columnId, kind, title, moduleId, dueAt, maxPoints }: Column): GradebookColumn => ({ columnId, kind, title, moduleId, dueAt, maxPoints });
export const person = (row: Row) => ({ documentId: row.documentId, displayName: String(row.displayName ?? "") });
export const tutors = (membership: LmsMembership, classId: string) => membership.tutorClassIds.has(classId);

/** GET /api/v1/lms/classes/{classId}/gradebook (lms/get-class-gradebook). */
export async function serveClassGradebook(host: Core.Strapi, ctx: AcademicContext) {
  const operation = "GET:/api/v1/lms/classes/{classId}/gradebook";
  const { input, caller, membership, params } = await admitTutorRead(host, ctx, "lms/get-class-gradebook", operation);
  const classId = params.classId;
  // Membership is re-read for this request; the policy decision alone is not reused.
  if (!tutors(membership, classId)) return fail(404);
  const { page, pageSize, columnId } = input.query as { page: number; pageSize: number; columnId?: string };
  const { lmsClass, columns, students: everyone } = await readClassColumns(host, classId);
  // Owner-first: a Tutor never reads their own record through a Tutor read, even when also enrolled in the class.
  const students = everyone.filter(row => row.documentId !== caller);
  if (columnId !== undefined && !columns.some(column => column.columnId === columnId)) return fail(404);
  const total = students.length;
  const offset = (page - 1) * pageSize;
  const pageStudents = Number.isSafeInteger(offset) ? students.slice(offset, offset + pageSize) : [];
  const selected = columnId === undefined ? columns : columns.filter(column => column.columnId === columnId);
  const cells = await readCells(host, selected, pageStudents.map(row => row.documentId), new Date());
  return {
    data: {
      class: { documentId: lmsClass.documentId, name: String(lmsClass.className) },
      columns: columns.map(publicColumn),
      rows: pageStudents.map(row => ({ student: person(row), cells: cells.get(row.documentId) ?? [] })),
    },
    meta: { pagination: { page, pageSize, pageCount: Math.ceil(total / pageSize), total } },
  };
}
export { publicColumn };
export type { Column };
