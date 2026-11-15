import type { Core } from "@strapi/strapi";
import { lmsStableOrder, validateLmsInput } from "../../../lms/http/schemas";
import { createPublicLimiter, type PublicRequest } from "../../../lms/public/limiter";

type SelectionContext = PublicRequest & { params?: Record<string, unknown>; query?: unknown; querystring?: string; request?: { body?: unknown } };

async function list(host: Core.Strapi, ctx: SelectionContext, campuses: boolean) {
  const rawBody = ctx.request?.body;
  const body = rawBody && typeof rawBody === "object" && !Array.isArray(rawBody)
    && Object.keys(rawBody).length === 0 ? undefined : rawBody;
  const params = ctx.params ? Object.fromEntries(Object.entries(ctx.params).filter(([key]) => !/^\d+$/.test(key))) : undefined;
  const input = validateLmsInput(campuses ? "lms/list-public-campuses" : "lms/list-public-classes", {
    params, query: ctx.query, querystring: ctx.querystring, body,
  });
  // Configuration errors fail clearly on first use and never fall through to a selection query.
  let limiter: ReturnType<typeof createPublicLimiter>;
  try { limiter = createPublicLimiter(host); }
  catch {
    throw Object.assign(new Error("Public LMS limiter configuration is unavailable; check LMS_PUBLIC_RATE_LIMIT_SECRET and trusted peers."),
      { status: 503, name: "ServiceUnavailableError", expose: true });
  }
  await limiter.claimRead(ctx);
  if (campuses) {
    const { page, pageSize } = input.query as { page: number; pageSize: number };
    const query = host.db.query("api::lms-campus.lms-campus");
    const total = await query.count({});
    const offset = (page - 1) * pageSize;
    const rows = Number.isSafeInteger(offset) && offset < total ? await query.findMany({
      select: ["documentId", "name"], orderBy: lmsStableOrder(), offset, limit: pageSize,
    }) as { documentId: string; name: string }[] : [];
    return { data: rows.map(({ documentId, name }) => ({ documentId, name })),
      meta: { pagination: { page, pageSize, pageCount: Math.ceil(total / pageSize), total } } };
  }
  // The reviewed class model has neither a campus relation nor a selectable/status flag.
  // Match legacy label availability; a campus filter cannot establish a class-campus relationship.
  if ((input.query as { campus?: string }).campus) return { data: [] };
  const rows = await host.db.query("api::lms-class.lms-class").findMany({
    select: ["documentId", "className"], orderBy: lmsStableOrder(),
  }) as { documentId: string; className: string }[];
  return { data: rows.map(({ documentId, className }) => ({ documentId, className })) };
}

export default {
  listPublicCampuses: (ctx: SelectionContext) => list(strapi, ctx, true),
  listPublicClasses: (ctx: SelectionContext) => list(strapi, ctx, false),
};
