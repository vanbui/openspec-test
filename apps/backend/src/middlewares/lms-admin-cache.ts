type Context = { path: string; set(name: string, value: string): void };

/** Wrap errors as well as admitted responses, before authentication or route policies run. */
export default () => async (ctx: Context, next: () => Promise<unknown>) => {
  const admin = ctx.path === "/api/v1/lms/admin" || ctx.path.startsWith("/api/v1/lms/admin/");
  if (admin) ctx.set("Cache-Control", "private, no-store");
  try { await next(); }
  finally { if (admin) ctx.set("Cache-Control", "private, no-store"); }
};
