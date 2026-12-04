import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";
import type { AcademicContext } from "../http/academic";
import { validateLmsInput } from "../http/schemas";
import { admittedFunctionApiGrants } from "../../platform/function-api-gate";
import { jobDatabaseNow } from "../../platform/jobs/store";
import { jobDatabaseLayout } from "../../platform/jobs/database-invariants";
import { lmsScopeDecision } from "../../policies/lms-record-scope";
import { resolveLmsMembership, strapiScopeReader } from "../scope/membership";
import { decideLmsScope } from "../scope/predicates";
import { lmsOperationDescriptor } from "../scope/operations";
import { composeLmsFilter } from "../scope/filters";
import { projectForCaller } from "../scope/projection";
import type { LmsRow } from "../model/rules";
import { requestWritingFeedbackIntent, utcInstant } from "./feedback-intent";

const SUBMISSION = "api::lms-writing-submission.lms-writing-submission";
const denied = (): never => {
  throw Object.assign(new Error("LMS record access is denied."), { status: 403, name: "ForbiddenError", expose: true });
};

/** Reset holds the submission lock before cancelling its linked job in the same transaction.
 * The terminal state and cleared lease invalidate every prior worker authority, including a late completion.
 */
export async function fenceWritingFeedbackJob(host: Core.Strapi, trx: Knex.Transaction, linked: LmsRow | null) {
  if (!linked) return;
  const { table, columns: c } = jobDatabaseLayout(host);
  const query = trx(table).where(c.id, linked.id).where(c.application, "lms").first(c.id);
  if (host.db.dialect.client === "postgres") query.forUpdate();
  if (!await query) return denied();
  await trx(table).where(c.id, linked.id).where(c.application, "lms").whereIn(c.status, ["pending", "processing"])
    .update({ [c.status]: "cancelled", [c.leaseOwner]: null, [c.leaseExpiresAt]: null, [c.completedAt]: jobDatabaseNow(host, trx) });
}

type Action = "get-writing-submission-counts" | "request-writing-feedback" | "get-latest-writing-feedback";
async function serve(host: Core.Strapi, ctx: AcademicContext, action: Action) {
  const counts = action === "get-writing-submission-counts";
  const request = action === "request-writing-feedback";
  const operation = `${request ? "POST" : "GET"}:/api/v1/lms/writing_submissions/${counts ? "counts"
    : `{submissionId}/ai_feedback_jobs${request ? "" : "/latest"}`}`;
  const params = ctx.params && Object.fromEntries(Object.entries(ctx.params).filter(([key]) => !/^\d+$/.test(key)));
  const raw = ctx.request?.body;
  const body = !request && raw && typeof raw === "object" && !Array.isArray(raw) && !Object.keys(raw).length ? undefined : raw;
  const input = validateLmsInput(`lms/${action}`, { params, body, query: ctx.query, querystring: ctx.querystring });
  const admitted = lmsScopeDecision(ctx.state);
  const grants = admittedFunctionApiGrants(ctx.state, "lms", operation);
  if (!admitted || admitted.operation !== operation || !admitted.projection || !admitted.branches.includes("tutor")
    || !grants || grants.registeredSourceService || !grants.explicitRoles.some(role => role.name === "Tutor"
      && role.functions?.some(fn => fn.functionApis?.some(api => api.url === operation)))) return denied();
  const membership = await resolveLmsMembership(host, { documentId: admitted.projection.decision.callerDocumentId });
  const scope = await decideLmsScope(lmsOperationDescriptor(operation)!, ["tutor"], {
    membership, reader: strapiScopeReader(host), params: admitted.params, body: null, now: new Date(),
  });
  if (!scope) return denied();
  const query = host.db.query(SUBMISSION);
  if (counts) {
    if (!scope.filter) return denied();
    const { classId } = input.query as { classId?: string };
    const where = composeLmsFilter(scope.filter, { submissionStatus: "SUBMITTED", writingHomework: {
      module: { lmsClass: { documentId: classId ?? { $notNull: true } } },
    } });
    // All aggregates use the same membership and complete-parent filter.
    const isReleased = { published: true, releasedAt: { $notNull: true } };
    const submitted = await query.count({ where });
    const released = await query.count({ where: composeLmsFilter(where, isReleased) });
    // lms-phase-15-response-shapes: unreleased work splits on saved marking, so toMark + readyToPublish = unreleased.
    const marked = composeLmsFilter(where, { markedAt: { $notNull: true } });
    const readyToPublish = await query.count({ where: marked }) - await query.count({ where: composeLmsFilter(marked, isReleased) });
    const unreleased = submitted - released;
    return { data: { submitted, unreleased, released, toMark: unreleased - readyToPublish, readyToPublish } };
  }
  // Re-read through the current Tutor class filter rather than trusting an earlier entity decision.
  const row = await query.findOne({ where: { documentId: admitted.params.submissionId,
    writingHomework: { module: { lmsClass: { documentId: { $in: [...membership.tutorClassIds] } } } } },
    populate: { aiDraftJob: true },
  }) as LmsRow | null;
  if (!row) return denied();
  if (request) {
    const { retryOfJobId } = (input.body as { data: { retryOfJobId?: string } }).data;
    const result = await requestWritingFeedbackIntent(host, { submissionDocumentId: row.documentId,
      actorDocumentId: admitted.projection.decision.callerDocumentId, ...(retryOfJobId === undefined ? {} : { retryOfJobId }) });
    // 202 only after a new intent committed; 200 reconciles the current one. The body is the same safe summary.
    ctx.status = result.status;
    return { data: result.data };
  }
  const job = row.aiDraftJob as LmsRow | null;
  if (job && job.application !== "lms") return denied();
  if (!job) return { data: null };
  const projected = projectForCaller("job", job, admitted.projection.decision) as Record<string, unknown>;
  // Server UTC strings on both engines; completedAt stays null while the job is active.
  return { data: { ...projected, createdAt: utcInstant(projected.createdAt) ?? undefined, completedAt: utcInstant(projected.completedAt) } };
}

export const getWritingSubmissionCounts = (host: Core.Strapi, ctx: AcademicContext) => serve(host, ctx, "get-writing-submission-counts");
export const requestWritingFeedback = (host: Core.Strapi, ctx: AcademicContext) => serve(host, ctx, "request-writing-feedback");
export const getLatestWritingFeedback = (host: Core.Strapi, ctx: AcademicContext) => serve(host, ctx, "get-latest-writing-feedback");
