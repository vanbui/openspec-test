import type { Core } from "@strapi/strapi";
import { isApplicationEnabled } from "../../platform/application-config";

// The offline exam (08-09) and test assignment (08-04, 08-10) admin paths. Online-test authoring keeps its own 08-08 boundary.
const LMS_ADMIN_PATH = /^\/lms\/(?:(?:offline-exams|test-assignments)(?:\/|$)|enrolments\/[^/]+\/password-setup\/?$)/i;

/**
 * While LMS is off these routes are not registered, and the path would otherwise reach another router (405) or the
 * admin fallback. Answer 404 before any body is read. Registered whatever the flag; the path test runs first, so other
 * applications pay one anchored regex match per request.
 */
export function registerLmsAdminPathBoundary(host: Core.Strapi): void {
  host.server.use(async (ctx, next) => {
    if (LMS_ADMIN_PATH.test(ctx.path) && !isApplicationEnabled("lms")) {
      ctx.status = 404;
      ctx.body = { data: null, error: { status: 404, name: "NotFoundError", message: "Not found.", details: {} } };
      ctx.req.resume();
      return;
    }
    await next();
  });
}
