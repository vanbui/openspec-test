import type { Core } from "@strapi/strapi";
import { isApplicationEnabled } from "../../platform/application-config";
import { resendEnrolmentPasswordSetup } from "./password-setup";

type ResendContext = { state: { session?: { id: string } }; params: Record<string, string>; request: { body?: unknown }; body: unknown };

/**
 * lms-enrolment-approval-amendment-1: POST /lms/enrolments/:enrolmentId/password-setup. Admin session and RBAC with the
 * existing approve action; registered only with LMS on (the admin path boundary answers 404 otherwise); not in the
 * public contract, like the approval route.
 */
export function registerLmsPasswordSetupRoute(strapi: Core.Strapi): void {
  if (!isApplicationEnabled("lms")) return;
  const handler = async (ctx: ResendContext) => {
    if (!ctx.state.session?.id) {
      throw Object.assign(new Error("An authenticated admin session is required."), { status: 401, name: "UnauthorizedError", expose: true });
    }
    if (!isApplicationEnabled("lms")) throw Object.assign(new Error("Not found."), { status: 404, name: "NotFoundError", expose: true });
    const body = ctx.request.body;
    if (body !== undefined && body !== null && (typeof body !== "object" || Array.isArray(body)
      || Object.keys(body).some(key => key !== "data") || ((body as { data?: unknown }).data !== undefined
        && (typeof (body as { data?: unknown }).data !== "object" || (body as { data: object | null }).data === null
          || Object.keys((body as { data: object }).data).length)))) {
      throw Object.assign(new Error("Invalid request."), { status: 400, name: "ValidationError", expose: true });
    }
    ctx.body = { data: { passwordSetup: await resendEnrolmentPasswordSetup(strapi, ctx.params.enrolmentId) } };
  };
  const routes = { type: "admin", prefix: "/lms", routes: [{
    method: "POST", path: "/enrolments/:enrolmentId/password-setup", handler,
    config: {
      policies: [
        { name: "global::idambox-app-enabled", config: { application: "lms" } },
        "admin::isAuthenticatedAdmin",
        { name: "admin::hasPermissions", config: { actions: ["admin::lms.enrolment.approve"] } },
      ],
      auth: { scope: ["admin::lms.enrolment.approve"] },
    },
  }] };
  strapi.server.routes(routes as unknown as Parameters<Core.Strapi["server"]["routes"]>[0]);
}
