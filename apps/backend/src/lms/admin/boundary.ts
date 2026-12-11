import type { Core } from "@strapi/strapi";
import { isApplicationEnabled } from "../../platform/application-config";

// The offline exam (08-09) and test assignment (08-04, 08-10) admin paths. Online-test authoring keeps its own 08-08 boundary.
const LMS_ADMIN_PATH = /^\/lms\/(?:(?:offline-exams|module-test-assignments|test-assignments)(?:\/|$)|enrolments\/[^/]+\/password-setup\/?$)/i;

/**
 * Retired assignment and learner-history paths always refuse. While LMS is off retained routes are not registered; paths could otherwise reach another router (405) or the
 * admin fallback. Answer 404 before any body is read. Registered whatever the flag; the path test runs first, so other
 * applications pay one anchored regex match per request.
 */
export function registerLmsAdminPathBoundary(host: Core.Strapi): void {
  host.server.use(async (ctx, next) => {
    if (/^\/lms\/test-assignments(?:\/|$)/i.test(ctx.path) || /^\/lms\/learners\/[^/]+\/history\/?$/i.test(ctx.path) || (LMS_ADMIN_PATH.test(ctx.path) && !isApplicationEnabled("lms"))) {
      ctx.status = 404;
      ctx.body = { data: null, error: { status: 404, name: "NotFoundError", message: "Not found.", details: {} } };
      ctx.req.resume();
      return;
    }
    await next();
  });
}

/** Content Manager lists, counters and relation selectors use the same pre-pagination MODULE predicate. */
export function registerModuleContentManagerBoundary(host: Core.Strapi): void {
  const TEST = "api::lms-online-test.lms-online-test", ASSIGNMENT = "api::lms-online-test-assignment.lms-online-test-assignment";
  const children = [ASSIGNMENT, "api::lms-online-test-question.lms-online-test-question", "api::lms-online-test-passage.lms-online-test-passage"];
  const predicate = (uid: string) => uid === TEST ? { testType: "MODULE" } : children.includes(uid) ? { onlineTest: { testType: "MODULE" } } : null;
  host.server.use(async (ctx, next) => {
    const match = /^\/content-manager\/(collection-types|relations)\/([^/]+)(?:\/([^/]+))?(?:\/([^/]+))?\/?$/.exec(ctx.path);
    if (!match) return next();
    const [, surface, uid, id, field] = match;
    let target = uid;
    if (surface === "relations") {
      const attributes = host.contentTypes[uid as keyof typeof host.contentTypes]?.attributes as Record<string, { target?: string }> | undefined;
      const attribute = attributes?.[field ?? id ?? ""];
      target = attribute?.target ?? "";
    }
    const filter = predicate(target);
    if (!filter) return next();
    const refuse = () => { ctx.status = 404; ctx.body = { data: null, error: { status: 404, name: "NotFoundError", message: "Not found.", details: {} } }; };
    if (!isApplicationEnabled("lms")) { refuse(); return; }
    if (surface === "collection-types" && id) {
      const row = await host.db.query(uid as never).findOne({ where: { documentId: id, ...filter }, select: ["id"] });
      if (!row) { refuse(); return; }
    }
    if (ctx.method === "GET") ctx.query = { ...ctx.query, filters: { $and: [ctx.query.filters ?? {}, filter] } };
    await next();
  });
}
