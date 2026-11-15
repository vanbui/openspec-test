import type { Core } from "@strapi/strapi";
import { isApplicationEnabled } from "../../platform/application-config";
import { issueExamLink, revokeAssignment, examFailure } from "../exam/token-service";
import { registerAssignmentRoutes } from "./assignments/routes";

const actions = [
  { uid: "lms.exam-link.send", pluginName: "admin", section: "plugins", displayName: "Send LMS exam links", subCategory: "LMS" },
  { uid: "lms.test-assignment.manage", pluginName: "admin", section: "plugins", displayName: "Manage LMS test assignments", subCategory: "LMS" },
];
const pending = new WeakMap<Core.Strapi, Promise<{ error?: unknown }>>();
export function startLmsExamLinkActions(host: Core.Strapi): void {
  if (!isApplicationEnabled("lms")) return;
  pending.set(host, Promise.resolve(host.service("admin::permission").actionProvider.registerMany(actions))
    .then(() => ({}), (error: unknown) => ({ error })));
}
type Context = {
  state: { user?: { id: number }; session?: { id: string } }; params: Record<string, string>; query?: unknown; querystring?: string;
  request: { body?: unknown }; body?: unknown;
};

/** Validate transport input before any database operation; admin sessions and action policies remain mandatory. */
export function validateExamLinkAdminRequest(ctx: Context): { assignmentId: string; adminId: number } {
  if (!ctx.state.session?.id || !Number.isSafeInteger(ctx.state.user?.id) || ctx.state.user!.id <= 0) {
    throw Object.assign(new Error("An authenticated admin session is required."), { status: 401, name: "UnauthorizedError", expose: true });
  }
  const body = ctx.request.body;
  if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).length
    || !/^[a-z0-9]{24}$/.test(ctx.params.assignmentId ?? "")
    || Object.keys(ctx.params).some(key => key !== "assignmentId" && !/^\d+$/.test(key))
    || (ctx.querystring ?? "") !== "" || (ctx.query && Object.keys(ctx.query).length)) return examFailure(400);
  return { assignmentId: ctx.params.assignmentId, adminId: ctx.state.user!.id };
}

export async function registerLmsExamLinkRoutes(host: Core.Strapi): Promise<void> {
  if (!isApplicationEnabled("lms")) return;
  const registration = await pending.get(host);
  if (registration?.error) throw registration.error;
  const route = (path: string, action: string, operation: typeof issueExamLink | typeof revokeAssignment) => ({
    method: "POST", path, handler: async (ctx: Context) => {
      const input = validateExamLinkAdminRequest(ctx);
      ctx.body = await operation(host, input.assignmentId, input.adminId);
    }, config: { policies: [
      { name: "global::idambox-app-enabled", config: { application: "lms" } }, "admin::isAuthenticatedAdmin",
      { name: "admin::hasPermissions", config: { actions: [action] } },
    ], auth: { scope: [action] } },
  });
  host.server.routes({ type: "admin", prefix: "/lms", routes: [
    route("/test-assignments/:assignmentId/exam-link", "admin::lms.exam-link.send", issueExamLink),
    route("/test-assignments/:assignmentId/revoke", "admin::lms.test-assignment.manage", revokeAssignment),
  ] } as unknown as Parameters<Core.Strapi["server"]["routes"]>[0]);
  // 08-10: list and create share the manage action and the same registration.
  registerAssignmentRoutes(host);
}
