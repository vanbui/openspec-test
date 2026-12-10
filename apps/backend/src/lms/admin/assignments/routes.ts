import type { Core } from "@strapi/strapi";
import { isApplicationEnabled } from "../../../platform/application-config";
import { LmsDomainError } from "../../model/rules";
import { DOCUMENT_ID, MAX_ASSIGN_PER_REQUEST, assignmentFailure, createAssignments, listAssignments } from "./service";

const MANAGE = "admin::lms.test-assignment.manage";
export type AssignmentContext = {
  state: { session?: { id: string }; userAbility?: { can: (action: string) => boolean } };
  query?: Record<string, unknown>; request: { body?: unknown; files?: Record<string, unknown> }; body?: unknown;
};

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) assignmentFailure(400, "Invalid request.");
  return value as Record<string, unknown>;
}

function integer(raw: unknown, fallback: number, max: number): number {
  if (raw === undefined) return fallback;
  if (typeof raw !== "string" || !/^[1-9][0-9]*$/.test(raw) || Number(raw) > max) assignmentFailure(400, "Invalid pagination.");
  return Number(raw);
}

/** Registered only with LMS enabled, next to the 08-04 send and revoke routes; every handler rechecks the gate. */
export function registerAssignmentRoutes(host: Core.Strapi): void {
  if (!isApplicationEnabled("lms")) return;
  const route = (method: string, operation: (ctx: AssignmentContext) => Promise<unknown>) => ({ method, path: "/module-test-assignments",
    handler: async (ctx: AssignmentContext) => {
      if (!isApplicationEnabled("lms")) assignmentFailure(404, "Not found.");
      if (!ctx.state.session?.id) throw Object.assign(new Error("An authenticated admin session is required."), { status: 401, expose: true, name: "UnauthorizedError" });
      if (!ctx.state.userAbility?.can(MANAGE)) throw Object.assign(new Error("Forbidden."), { status: 403, expose: true, name: "ForbiddenError" });
      try { ctx.body = await operation(ctx); }
      catch (error) {
        if (error instanceof LmsDomainError) assignmentFailure(error.code === "LMS_FORGED_KEY" || /UNIQUE|DUPLICATE/i.test(error.code) ? 409 : 400, error.message);
        if (/unique/i.test(String((error as { message?: unknown })?.message ?? ""))) assignmentFailure(409, "A Student already has an assignment for this test.");
        throw error;
      }
    }, config: { policies: [{ name: "global::idambox-app-enabled", config: { application: "lms" } }, "admin::isAuthenticatedAdmin",
      { name: "admin::hasPermissions", config: { actions: [MANAGE] } }], auth: { scope: [MANAGE] } } });
  host.server.routes({ type: "admin", prefix: "/lms", routes: [
    route("GET", async ctx => {
      const query = ctx.query ?? {};
      if (Object.keys(query).some(key => !["testDocumentId", "studentDocumentId", "page", "pageSize"].includes(key))) assignmentFailure(400, "Invalid query.");
      const test = query.testDocumentId, student = query.studentDocumentId;
      if ((test === undefined) === (student === undefined)) assignmentFailure(400, "Filter by exactly one test or one Student.");
      const id = test ?? student;
      if (typeof id !== "string" || !DOCUMENT_ID.test(id)) assignmentFailure(400, "Invalid identity.");
      return listAssignments(host, test !== undefined ? { testDocumentId: id } : { studentDocumentId: id }, integer(query.page, 1, 100000), integer(query.pageSize, 25, 100));
    }),
    route("POST", async ctx => {
      if (Object.keys(ctx.query ?? {}).length) assignmentFailure(400, "Invalid query.");
      const body = record(ctx.request.body);
      if (Object.keys(body).some(key => key !== "data")) assignmentFailure(400, "Invalid request.");
      const data = record(body.data);
      if (Object.keys(data).sort().join(",") !== "studentDocumentIds,testDocumentId") assignmentFailure(400, "Invalid request.");
      const ids = data.studentDocumentIds;
      if (typeof data.testDocumentId !== "string" || !DOCUMENT_ID.test(data.testDocumentId) || !Array.isArray(ids) || ids.length < 1
        || ids.length > MAX_ASSIGN_PER_REQUEST || ids.some(id => typeof id !== "string" || !DOCUMENT_ID.test(id)) || new Set(ids).size !== ids.length) {
        assignmentFailure(400, `Choose one test and one to ${MAX_ASSIGN_PER_REQUEST} different Students.`);
      }
      return { data: await createAssignments(host, data.testDocumentId, ids as string[]) };
    }),
  ] } as unknown as Parameters<Core.Strapi["server"]["routes"]>[0]);
}
