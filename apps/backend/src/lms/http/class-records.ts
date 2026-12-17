import type { Core } from "@strapi/strapi";
import type { GateState } from "../../platform/function-api-gate";
import { lmsScopeDecision } from "../../policies/lms-record-scope";
import { composeLmsFilter } from "../scope/filters";
import { resolveLmsMembership, strapiScopeReader } from "../scope/membership";
import { lmsOperationDescriptor } from "../scope/operations";
import { decideLmsScope } from "../scope/predicates";
import { projectForCaller } from "../scope/projection";
import { lmsStableOrder, validateLmsInput } from "./schemas";

/** The two kinds of record that a class gives its members to read. */
const KINDS = {
  announcement: { uid: "api::lms-announcement.lms-announcement", path: "announcements", param: "announcementId", populate: { image: true } },
  material: { uid: "api::lms-material.lms-material", path: "materials", param: "materialId", populate: { pdf: true } },
} as const;
export type ClassRecordContext = {
  state: GateState; params?: Record<string, unknown>; query?: unknown; querystring?: string;
  request?: { body?: unknown };
};
type Row = { documentId: string; [key: string]: unknown };
const denied = (): never => {
  throw Object.assign(new Error("LMS record access is denied."), { status: 403, name: "ForbiddenError", expose: true });
};

/**
 * Read the announcements or materials that the caller's current classes show them, through the policy's private admission
 * decision. Each row is checked again before it is projected.
 */
export async function serveClassRecords(host: Core.Strapi, ctx: ClassRecordContext, kind: keyof typeof KINDS, read: "list" | "get") {
  const { uid, path, param, populate } = KINDS[kind];
  const collection = read === "list";
  const list = `GET:/api/v1/lms/${path}`, detail = `${list}/{${param}}`;
  const rawBody = ctx.request?.body;
  const body = rawBody && typeof rawBody === "object" && !Array.isArray(rawBody)
    && Object.keys(rawBody).length === 0 ? undefined : rawBody;
  // Router positional captures are routing metadata, not named contract input.
  const params = ctx.params && typeof ctx.params === "object"
    ? Object.fromEntries(Object.entries(ctx.params).filter(([key]) => !/^\d+$/.test(key))) : ctx.params;
  const input = validateLmsInput(`lms/${collection ? `list-${path}` : `get-${kind}`}`, { params, query: ctx.query, querystring: ctx.querystring, body });
  const admitted = lmsScopeDecision(ctx.state);
  if (!admitted || admitted.operation !== (collection ? list : detail) || !admitted.projection) return denied();
  const caller = admitted.projection.decision.callerDocumentId;
  const { classId, page, pageSize } = input.query as { classId?: string; page: number; pageSize: number };
  const current = await resolveLmsMembership(host, { documentId: caller });
  // A class filter narrows the authorized branch itself, so it also holds for an announcement in several classes.
  const narrow = (ids: ReadonlySet<string>) => new Set([...ids].filter(id => !classId || id === classId));
  const membership = { ...current, studentClassIds: narrow(current.studentClassIds), tutorClassIds: narrow(current.tutorClassIds) };
  const reader = strapiScopeReader(host);
  const now = new Date();
  const descriptor = lmsOperationDescriptor(detail)!;
  const project = async (row: Row) => {
    const outcome = await decideLmsScope(descriptor, admitted.branches, {
      membership, reader, params: { [param]: row.documentId }, body: null, now,
    });
    if (!outcome) return denied();
    return projectForCaller(kind, row, { branches: outcome.branches, callerDocumentId: caller });
  };
  const query = host.db.query(uid);
  const scope = await decideLmsScope(lmsOperationDescriptor(list)!, admitted.branches,
    { membership, reader, params: {}, body: null, now });
  if (!scope?.filter) return denied();
  const where = composeLmsFilter(scope.filter, collection ? undefined : { documentId: admitted.params[param] });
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
