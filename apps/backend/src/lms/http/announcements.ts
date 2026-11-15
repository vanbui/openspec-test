import type { Core } from "@strapi/strapi";
import type { GateState } from "../../platform/function-api-gate";
import { lmsScopeDecision } from "../../policies/lms-record-scope";
import { composeLmsFilter } from "../scope/filters";
import { resolveLmsMembership, strapiScopeReader } from "../scope/membership";
import { lmsOperationDescriptor } from "../scope/operations";
import { decideLmsScope } from "../scope/predicates";
import { projectForCaller } from "../scope/projection";
import { lmsStableOrder, validateLmsInput } from "./schemas";

export type AnnouncementContext = {
  state: GateState; params?: Record<string, unknown>; query?: unknown; querystring?: string;
  request?: { body?: unknown };
};
type Row = { documentId: string; [key: string]: unknown };
const denied = (): never => {
  throw Object.assign(new Error("LMS record access is denied."), { status: 403, name: "ForbiddenError", expose: true });
};

/** Read only currently visible announcements through the policy's private admission decision. */
export async function serveAnnouncements(host: Core.Strapi, ctx: AnnouncementContext, action: "list-announcements" | "get-announcement") {
  const rawBody = ctx.request?.body;
  const body = rawBody && typeof rawBody === "object" && !Array.isArray(rawBody)
    && Object.keys(rawBody).length === 0 ? undefined : rawBody;
  // Router positional captures are routing metadata, not named contract input.
  const params = ctx.params && typeof ctx.params === "object"
    ? Object.fromEntries(Object.entries(ctx.params).filter(([key]) => !/^\d+$/.test(key))) : ctx.params;
  const input = validateLmsInput(`lms/${action}`, { params, query: ctx.query, querystring: ctx.querystring, body });
  const collection = action === "list-announcements";
  const operation = `GET:/api/v1/lms/announcements${collection ? "" : "/{announcementId}"}`;
  const admitted = lmsScopeDecision(ctx.state);
  if (!admitted || admitted.operation !== operation || !admitted.projection) return denied();
  const caller = admitted.projection.decision.callerDocumentId;
  const { classId, page, pageSize } = input.query as { classId?: string; page: number; pageSize: number };
  const current = await resolveLmsMembership(host, { documentId: caller });
  // A class filter narrows the authorized branch itself, including announcements linked to multiple classes.
  const narrow = (ids: ReadonlySet<string>) => new Set([...ids].filter(id => !classId || id === classId));
  const membership = { ...current, studentClassIds: narrow(current.studentClassIds), tutorClassIds: narrow(current.tutorClassIds) };
  const reader = strapiScopeReader(host);
  const now = new Date();
  const descriptor = lmsOperationDescriptor("GET:/api/v1/lms/announcements/{announcementId}")!;
  const project = async (row: Row) => {
    const outcome = await decideLmsScope(descriptor, admitted.branches, {
      membership, reader, params: { announcementId: row.documentId }, body: null, now,
    });
    if (!outcome) return denied();
    return projectForCaller("announcement", row, { branches: outcome.branches, callerDocumentId: caller });
  };
  const query = host.db.query("api::lms-announcement.lms-announcement");
  const populate = { image: true };
  const scope = await decideLmsScope(lmsOperationDescriptor("GET:/api/v1/lms/announcements")!, admitted.branches,
    { membership, reader, params: {}, body: null, now });
  if (!scope?.filter) return denied();
  const where = composeLmsFilter(scope.filter, collection ? undefined : { documentId: admitted.params.announcementId });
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
