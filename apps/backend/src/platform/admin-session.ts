import type { Core } from "@strapi/strapi";

type AdminSessions = (origin: "admin") => {
  validateAccessToken(token: string): { isValid: boolean; payload?: { sessionId?: unknown; userId?: unknown } };
  isSessionActive(sessionId: unknown): Promise<boolean>;
};

/**
 * Whether an Authorization header carries an active Strapi administrator session, checked as Strapi's admin strategy checks
 * it (@strapi/admin strategies/admin): one Bearer access token valid for the admin session manager, an active session, and an
 * active admin user. A body parser runs before any route's authentication, so the Media Library's upload middlewares ask here
 * first (F1, v1.0 milestone audit; platform D-11). The route's own admin authentication still decides the request.
 */
export async function isAdminSession(strapi: Core.Strapi, authorization: string): Promise<boolean> {
  const parts = authorization.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== "bearer") return false;
  const sessions = (strapi as unknown as { sessionManager?: AdminSessions }).sessionManager;
  if (typeof sessions !== "function") return false;
  try {
    const result = sessions("admin").validateAccessToken(parts[1]);
    if (!result?.isValid || !result.payload) return false;
    if (!(await sessions("admin").isSessionActive(result.payload.sessionId))) return false;
    const raw = result.payload.userId;
    const numeric = Number(raw);
    const id = Number.isFinite(numeric) && String(numeric) === raw ? numeric : raw;
    const user = await strapi.db.query("admin::user").findOne({ where: { id } }) as { isActive?: unknown } | null;
    return user?.isActive === true;
  } catch {
    return false;
  }
}
