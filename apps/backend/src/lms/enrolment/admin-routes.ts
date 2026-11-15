import type { Core } from "@strapi/strapi";
import { approveEnrolment } from "./approve";

type ApprovalContext = {
  state: { user: { id: number }; session?: { id: string } }; params: Record<string, string>; query: unknown; querystring: string;
  request: { body?: unknown }; body: unknown;
};

const pendingActions = new WeakMap<Core.Strapi, Promise<unknown>>();

/**
 * Started during the register lifecycle: the admin bootstrap deletes stored permissions whose action is unknown,
 * and it runs before the application bootstrap. pluginName "admin" makes the framework derive admin::lms.enrolment.approve.
 */
export function startLmsEnrolmentApprovalAction(strapi: Core.Strapi): void {
  const registered = strapi.service("admin::permission").actionProvider.registerMany([{
    uid: "lms.enrolment.approve", pluginName: "admin", section: "settings", displayName: "Approve LMS enrolment", category: "LMS",
  }]);
  // Surface a registration failure in bootstrap, never as an unhandled rejection.
  pendingActions.set(strapi, Promise.resolve(registered).then(() => undefined, (error: unknown) => ({ error })));
}

/** Admin session authentication and RBAC are separate from application bearer grants. */
export async function registerLmsEnrolmentApprovalRoute(strapi: Core.Strapi): Promise<void> {
  const registered = await pendingActions.get(strapi);
  // Without the declared action, admin::hasPermissions refuses every request: the route fails closed.
  if (registered && typeof registered === "object" && "error" in registered) throw registered.error;
  const directApprovalHandler = async (ctx: ApprovalContext) => {
    if (!ctx.state.session?.id) {
      throw Object.assign(new Error("An authenticated admin session is required."), { status: 401, name: "UnauthorizedError", expose: true });
    }
    ctx.body = await approveEnrolment(strapi, ctx.state.user.id, {
      params: ctx.params, query: ctx.query, querystring: ctx.querystring, body: ctx.request.body,
    });
  };
  const routes = { type: "admin", prefix: "/lms", routes: [{
    method: "POST", path: "/enrolments/:enrolmentId/approve", handler: directApprovalHandler,
    config: {
      policies: [
        { name: "global::idambox-app-enabled", config: { application: "lms" } },
        "admin::isAuthenticatedAdmin",
        { name: "admin::hasPermissions", config: { actions: ["admin::lms.enrolment.approve"] } },
      ],
      auth: { scope: ["admin::lms.enrolment.approve"] },
    },
  }] };
  // Runtime supplies route info; the installed declaration requires it on the input too.
  strapi.server.routes(routes as unknown as Parameters<Core.Strapi["server"]["routes"]>[0]);
}
