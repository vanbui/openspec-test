import type { Core, UID } from "@strapi/strapi";
import { lmsScopeDecision } from "../../policies/lms-record-scope";
import type { GateState } from "../../platform/function-api-gate";
import { LMS_CLASS_UID, LMS_MODULE_UID } from "../model/class";
import { LMS_LEARNER_PROFILE_UID } from "../model/people";
import { composeLmsFilter } from "../scope/filters";
import { resolveLmsMembership, strapiScopeReader } from "../scope/membership";
import { lmsOperationDescriptor } from "../scope/operations";
import { decideLmsScope } from "../scope/predicates";
import { projectForCaller } from "../scope/projection";
import { lmsStableOrder, validateLmsInput } from "./schemas";

export type AcademicContext = {
  state: GateState; params?: Record<string, unknown>; query?: unknown; querystring?: string;
  request?: { body?: unknown };
  /** The HTTP status a service sets explicitly (the writing feedback request answers 202 or 200). */
  status?: number;
};
type Action = "get-profile" | "update-profile" | "list-classes" | "get-class" | "list-modules" | "get-module";
type Row = { documentId: string; [key: string]: unknown };
const fail = (status: number): never => {
  throw Object.assign(new Error(status === 404 ? "LMS record was not found." : "LMS record access is denied."),
    { status, name: status === 404 ? "NotFoundError" : "ForbiddenError", expose: true });
};

// Explicit relation paths feed the shared constructors; no client-controlled population reaches the database.
const modulePopulate = {
  lmsClass: true,
  materials: { populate: { pdf: true } },
  classRecordings: { populate: { videoFile: true } },
  homeworkVideos: { populate: { videoFile: true } },
  writingHomeworks: { populate: { promptImage: true, criteria: { populate: { tiers: true } } } },
  onlineTests: true,
};
const classPopulate = {
  coverImage: true, subjectLevel: { populate: { subject: true, level: true } }, academicPeriod: true,
  modules: { populate: modulePopulate }, students: true,
};
const profilePopulate = { idamboxUser: true, campus: true };

/** Execute only the six academic operations, using the production policy's private admission decision. */
export async function serveAcademic(host: Core.Strapi, ctx: AcademicContext, action: Action) {
  // The body middleware supplies an empty object even on bodyless GET requests.
  const rawBody = ctx.request?.body;
  const body = action !== "update-profile" && rawBody && typeof rawBody === "object"
    && !Array.isArray(rawBody) && Object.keys(rawBody).length === 0 ? undefined : rawBody;
  // The router adds positional captures ("0") beside the named route parameters; only named ones are input.
  const params = ctx.params && typeof ctx.params === "object"
    ? Object.fromEntries(Object.entries(ctx.params).filter(([key]) => !/^\d+$/.test(key))) : ctx.params;
  const input = validateLmsInput(`lms/${action}`, {
    params, query: ctx.query, querystring: ctx.querystring, body,
  });
  const profile = action.endsWith("profile");
  const module = action.endsWith("module") || action.endsWith("modules");
  const collection = action.startsWith("list-");
  const operation = `${action === "update-profile" ? "PUT" : "GET"}:/api/v1/lms/${profile ? "me/profile"
    : module ? `modules${collection ? "" : "/{moduleId}"}` : `classes${collection ? "" : "/{classId}"}`}`;
  const admitted = lmsScopeDecision(ctx.state);
  if (!admitted || admitted.operation !== operation || !admitted.projection) return fail(403);
  const caller = admitted.projection.decision.callerDocumentId;
  const uid = profile ? LMS_LEARNER_PROFILE_UID : module ? LMS_MODULE_UID : LMS_CLASS_UID;
  const populate = profile ? profilePopulate : module ? modulePopulate : classPopulate;
  const query = host.db.query(uid as UID.ContentType);

  if (profile) {
    const readOwn = () => query.findOne({ where: { idamboxUser: { documentId: caller } }, populate }) as Promise<Row | null>;
    const project = (row: Row) => projectForCaller("learner-profile", row, admitted.projection!.decision);
    if (action === "get-profile") {
      const row = await readOwn();
      return { data: row ? project(row) : fail(404) };
    }
    const writable = lmsOperationDescriptor(operation)?.writable;
    if (!writable) return fail(403);
    const body = input.body as { data: Record<string, unknown> };
    const data = Object.fromEntries(Object.entries(body.data).filter(([key]) => writable.includes(key)));
    // Re-read ownership inside the write transaction. Document Service invokes all model write invariants.
    return host.db.transaction(async () => {
      const current = await readOwn();
      if (!current) return fail(404);
      await host.documents(LMS_LEARNER_PROFILE_UID).update({ documentId: current.documentId, data });
      const updated = await readOwn();
      if (!updated || updated.documentId !== current.documentId) return fail(403);
      return { data: project(updated) };
    });
  }

  // Re-evaluate each row's branches, so a Tutor of one class gets no Tutor projection in another class.
  const membership = await resolveLmsMembership(host, { documentId: caller });
  const reader = strapiScopeReader(host);
  const detailOperation = `GET:/api/v1/lms/${module ? "modules/{moduleId}" : "classes/{classId}"}`;
  const descriptor = lmsOperationDescriptor(detailOperation)!;
  const project = async (row: Row) => {
    const outcome = await decideLmsScope(descriptor, admitted.branches, {
      membership, reader, params: { [module ? "moduleId" : "classId"]: row.documentId }, body: null, now: new Date(),
    });
    if (!outcome) return fail(403);
    return projectForCaller(module ? "module" : "class", row, { branches: outcome.branches, callerDocumentId: caller });
  };
  if (!collection) {
    const row = await query.findOne({ where: { documentId: admitted.params[module ? "moduleId" : "classId"] }, populate }) as Row | null;
    return { data: row ? await project(row) : fail(403) };
  }
  if (!admitted.filter) return fail(403);
  const { page, pageSize, classId } = input.query as { page: number; pageSize: number; classId?: string };
  const where = composeLmsFilter(admitted.filter, classId ? { lmsClass: { documentId: classId } } : undefined);
  const total = await query.count({ where });
  const offset = (page - 1) * pageSize;
  const rows = Number.isSafeInteger(offset) && offset < total
    ? await query.findMany({ where, populate, orderBy: lmsStableOrder(), offset, limit: pageSize }) as Row[] : [];
  return { data: await Promise.all(rows.map(project)), meta: { pagination: { page, pageSize, pageCount: Math.ceil(total / pageSize), total } } };
}
