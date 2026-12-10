import type { Core } from "@strapi/strapi";

/** SCIM logs its closed request event at the boundary; raw URLs can contain person data. */
export default function scimRequestLogger(config: Record<string, unknown>, { strapi }: { strapi: Core.Strapi }) {
  const logger = strapi.middleware("strapi::logger")(config, { strapi });
  if (typeof logger !== "function") throw new Error("The installed request logger is required.");
  return async (context: Parameters<typeof logger>[0], next: () => Promise<unknown>): Promise<void> => {
    // The closed exam-media read refuses query credentials; do not echo them through the raw URL logger.
    // Apply private response headers even when the app gate, router or transport refuses the request.
    if (/^\/api\/v1\/lms\/exam\/files(?:\/|$)/i.test(context.path)) {
      context.set("Cache-Control", "no-store"); context.set("X-Content-Type-Options", "nosniff");
      try { await next(); }
      finally { context.set("Cache-Control", "no-store"); context.set("X-Content-Type-Options", "nosniff"); }
      return;
    }
    if (context.path === "/scim/v2" || context.path.startsWith("/scim/v2/")) {
      await next();
      return;
    }
    await logger(context, next);
  };
}
