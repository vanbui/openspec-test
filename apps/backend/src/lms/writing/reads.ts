import type { Core } from "@strapi/strapi";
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
const homeworkPopulate = { promptImage: true, criteria: { populate: { tiers: true } } };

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
  const queue = action === "list-writing-submissions" && input.query.queue === "awaiting-marking";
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
    return projectForCaller(resource, row, { branches: outcome.branches, callerDocumentId: caller });
  };
  const query = host.db.query(submission ? "api::lms-writing-submission.lms-writing-submission" : "api::lms-writing-homework.lms-writing-homework");
  const populate = submission ? { student: true, writingHomework: { populate: homeworkPopulate } }
    : { ...homeworkPopulate, submissions: { populate: { student: true, writingHomework: { populate: homeworkPopulate } } } };
  const scope = await decideLmsScope(lmsOperationDescriptor(collection ? operation : `GET:/api/v1/lms/${path}`)!,
    branches, { membership, reader, params: {}, body: null, now });
  if (!scope?.filter) return denied();
  const { classId, page, pageSize } = input.query as { classId?: string; page: number; pageSize: number };
  // Require an intact parent chain, and intersect caller class filters before both count and page.
  const parent = { module: { lmsClass: { documentId: classId ?? { $notNull: true } } } };
  const where = composeLmsFilter(scope.filter, { $and: [submission ? { writingHomework: parent } : parent,
    ...(queue ? [
      { submissionStatus: "SUBMITTED" },
      // Explicit null-safe complement of the release gate; SQL NOT would lose missing release timestamps.
      { $or: [{ published: false }, { published: { $null: true } }, { releasedAt: { $null: true } }] },
      { student: { documentId: { $ne: caller } } },
    ] : []),
    ...(collection ? [] : [{ documentId: admitted.params[key] }])] });
  if (!collection) {
    const row = await query.findOne({ where, populate }) as Row | null;
    return { data: row ? await project(row) : denied() };
  }
  const total = await query.count({ where });
  const offset = (page - 1) * pageSize;
  const rows = Number.isSafeInteger(offset) && offset < total
    ? await query.findMany({ where, populate, orderBy: lmsStableOrder(), offset, limit: pageSize }) as Row[] : [];
  return { data: await Promise.all(rows.map(project)), meta: { pagination: { page, pageSize, pageCount: Math.ceil(total / pageSize), total } } };
}
