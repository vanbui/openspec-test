import type { Core } from "@strapi/strapi";
import { appendLearnerRecordOpened } from "../family/access-events";
import { consentGiven } from "../family/consents";
import { admittedFunctionApiGrants } from "../../platform/function-api-gate";
import type { AcademicContext } from "../http/academic";
import { lmsStableOrder, validateLmsInput } from "../http/schemas";
import { lmsScopeDecision } from "../../policies/lms-record-scope";
import { composeLmsFilter } from "../scope/filters";
import { resolveLmsMembership, strapiScopeReader } from "../scope/membership";
import { lmsOperationDescriptor } from "../scope/operations";
import { decideLmsScope } from "../scope/predicates";
import { projectForCaller } from "../scope/projection";

type Action = "list-writing-homeworks" | "get-writing-homework" | "get-writing-homework-feed"
  | "list-writing-submissions" | "get-writing-submission";
type Row = { documentId: string; [key: string]: unknown };
const denied = (): never => {
  throw Object.assign(new Error("LMS record access is denied."), { status: 403, name: "ForbiddenError", expose: true });
};
const notFound = (): never => {
  throw Object.assign(new Error("LMS record not found."), { status: 404, name: "NotFoundError", expose: true });
};
const badRequest = (): never => {
  throw Object.assign(new Error("Invalid LMS input: query"), { status: 400, name: "ValidationError", expose: true });
};
const homeworkPopulate = { promptImage: true, criteria: { populate: { tiers: true } } };
// lms-phase-17-tutor-workspace item 3: the queue views and Tutor-only narrowing and ordering.
type QueueValue = "awaiting-marking" | "to-mark" | "ready-to-publish" | "published";
const UNRELEASED = { $or: [{ published: false }, { published: { $null: true } }, { releasedAt: { $null: true } }] };
const QUEUE_FILTERS: Readonly<Record<QueueValue, readonly object[]>> = {
  // Explicit null-safe complement of the release gate; SQL NOT would lose missing release timestamps.
  "awaiting-marking": [UNRELEASED],
  "to-mark": [UNRELEASED, { markedAt: { $null: true } }],
  "ready-to-publish": [UNRELEASED, { markedAt: { $notNull: true } }],
  published: [{ published: true }, { releasedAt: { $notNull: true } }],
};
const QUEUE_ORDER: Readonly<Record<string, Record<string, unknown>>> = {
  "submitted-asc": { submittedAt: "asc" }, "submitted-desc": { submittedAt: "desc" },
  "due-asc": { writingHomework: { dueDate: "asc" } }, "due-desc": { writingHomework: { dueDate: "desc" } },
};

/** Read the approved writing operations through admission, current scope and explicit projections. */
export async function serveWritingReads(host: Core.Strapi, ctx: AcademicContext, action: Action) {
  const rawBody = ctx.request?.body;
  const body = rawBody && typeof rawBody === "object" && !Array.isArray(rawBody)
    && Object.keys(rawBody).length === 0 ? undefined : rawBody;
  // Positional router captures are metadata, not named contract input.
  const params = ctx.params && typeof ctx.params === "object"
    ? Object.fromEntries(Object.entries(ctx.params).filter(([key]) => !/^\d+$/.test(key))) : ctx.params;
  const input = validateLmsInput(`lms/${action}`, { params, query: ctx.query, querystring: ctx.querystring, body });
  const submission = action.endsWith("submission") || action.endsWith("submissions");
  const feed = action === "get-writing-homework-feed";
  const collection = action.startsWith("list-") || feed;
  const resource = submission ? "writing-submission" : "writing-homework";
  const path = submission ? "writing_submissions" : "writing_homeworks";
  const key = submission ? "submissionId" : "homeworkId";
  const operation = `GET:/api/v1/lms/${path}${feed ? "/feed" : collection ? "" : `/{${key}}`}`;
  const admitted = lmsScopeDecision(ctx.state);
  if (!admitted || admitted.operation !== operation || !admitted.projection) return denied();
  const queueValue = action === "list-writing-submissions" ? input.query.queue as QueueValue | undefined : undefined;
  const queue = queueValue !== undefined && Object.prototype.hasOwnProperty.call(QUEUE_FILTERS, queueValue);
  const { homeworkId, studentId, sort } = input.query as { homeworkId?: string; studentId?: string; sort?: string };
  // Narrowing and ordering are queue-only, so a Student (who has no queue) is refused them.
  if (!queue && (homeworkId !== undefined || studentId !== undefined || sort !== undefined)) return badRequest();
  if (queue) {
    const grants = admittedFunctionApiGrants(ctx.state, "lms", operation);
    if (!admitted.branches.includes("tutor") || !grants || grants.registeredSourceService
      || !grants.explicitRoles.some(role => role.name === "Tutor"
        && role.functions?.some(fn => fn.functionApis?.some(api => api.url === operation)))) return denied();
  }
  // Queue mode never reuses the composed Student/Tutor union, even for enrolled Tutors.
  const branches = queue ? ["tutor" as const] : admitted.branches;
  const caller = admitted.projection.decision.callerDocumentId;
  const membership = await resolveLmsMembership(host, { documentId: caller });
  const reader = strapiScopeReader(host);
  const now = new Date();
  const detail = lmsOperationDescriptor(`GET:/api/v1/lms/${path}/{${key}}`)!;
  const project = async (row: Row) => {
    const outcome = await decideLmsScope(detail, branches, {
      membership, reader, params: { [key]: row.documentId }, body: null, now,
    });
    if (!outcome) return denied();
    const projected = projectForCaller(resource, row, { branches: outcome.branches, callerDocumentId: caller });
    // lms-phase-17-tutor-workspace item 5: a homework read never nests another person's submission, whichever branch
    // admitted it (the Tutor projection carries no submission or Student data).
    if (!submission && Array.isArray(projected.submissions)) {
      const own = (row.submissions as Row[] | undefined ?? []).filter(item => (item.student as Row | undefined)?.documentId === caller).map(item => item.documentId);
      projected.submissions = (projected.submissions as Row[]).filter(item => own.includes(item.documentId));
      if (!outcome.branches.includes("student")) delete projected.submissions;
    }
    // item 3: a Tutor row (the only projection with a student) carries its class.
    if (submission && collection && Object.prototype.hasOwnProperty.call(projected, "student")) {
      const homework = row.writingHomework as Row | undefined;
      const lmsClass = (homework?.module as Row | undefined)?.lmsClass as Row | undefined;
      if (!lmsClass || typeof lmsClass.className !== "string") return denied();
      return { ...projected, lmsClass: { documentId: lmsClass.documentId, name: lmsClass.className } };
    }
    return projected;
  };
  const query = host.db.query(submission ? "api::lms-writing-submission.lms-writing-submission" : "api::lms-writing-homework.lms-writing-homework");
  const populate = submission ? { student: true, writingHomework: { populate: { ...homeworkPopulate, module: { populate: { lmsClass: true } } } } }
    : { ...homeworkPopulate, submissions: { populate: { student: true, writingHomework: { populate: homeworkPopulate } } } };
  const scope = await decideLmsScope(lmsOperationDescriptor(collection ? operation : `GET:/api/v1/lms/${path}`)!,
    branches, { membership, reader, params: {}, body: null, now });
  if (!scope?.filter) return denied();
  const { classId, page, pageSize } = input.query as { classId?: string; page: number; pageSize: number };
  // A narrowing identifier outside the caller's tutored classes (or outside classId) is a missing record.
  const tutored = [...membership.tutorClassIds].filter(id => classId === undefined || id === classId);
  if (queue && homeworkId !== undefined && !await host.db.query("api::lms-writing-homework.lms-writing-homework").findOne({
    where: { documentId: homeworkId, module: { lmsClass: { documentId: { $in: tutored } } } } })) return notFound();
  if (queue && studentId !== undefined && (studentId === caller || !await host.db.query("api::lms-class.lms-class").findOne({
    where: { documentId: { $in: tutored }, students: { documentId: studentId } } }))) return notFound();
  // Require an intact parent chain, and intersect caller class filters before both count and page.
  const parent = { module: { lmsClass: { documentId: classId ?? { $notNull: true } } } };
  const where = composeLmsFilter(scope.filter, { $and: [submission ? { writingHomework: parent } : parent,
    ...(queue ? [
      { submissionStatus: "SUBMITTED" },
      ...QUEUE_FILTERS[queueValue!],
      { student: { documentId: { $ne: caller } } },
      ...(homeworkId !== undefined ? [{ writingHomework: { documentId: homeworkId } }] : []),
      ...(studentId !== undefined ? [{ student: { documentId: studentId } }] : []),
    ] : []),
    ...(collection ? [] : [{ documentId: admitted.params[key] }])] });
  if (!collection) {
    const row = await query.findOne({ where, populate }) as Row | null;
    if (!row) return { data: denied() };
    const projected = await project(row);
    // lms-phase-20-families-consent items 10 and 11: the Tutor projection (the only one with a student) carries the
    // learner's AI consent, and opening it is recorded in the learner's access history.
    const learner = (row.student as Row | undefined)?.documentId;
    if (submission && learner && Object.prototype.hasOwnProperty.call(projected, "student")) {
      await appendLearnerRecordOpened(host, { actorDocumentId: caller, actorRole: "Tutor", studentDocumentId: learner, resource: "writing-submission", operation: "lms/get-writing-submission" });
      return { data: { ...projected, aiConsent: await consentGiven(host, learner, "AI_MARKING") ? "GIVEN" : "NOT_GIVEN" } };
    }
    return { data: projected };
  }
  const total = await query.count({ where });
  const offset = (page - 1) * pageSize;
  const rows = Number.isSafeInteger(offset) && offset < total
    ? await query.findMany({ where, populate, orderBy: lmsStableOrder(sort ? [QUEUE_ORDER[sort] as Record<string, "asc" | "desc">] : []), offset, limit: pageSize }) as Row[] : [];
  return { data: await Promise.all(rows.map(project)), meta: { pagination: { page, pageSize, pageCount: Math.ceil(total / pageSize), total } } };
}
