import type { Core } from "@strapi/strapi";
import { admittedFunctionApiGrants } from "../../platform/function-api-gate";
import { lmsScopeDecision } from "../../policies/lms-record-scope";
import { resolveLmsMembership } from "../scope/membership";
import type { AcademicContext } from "./academic";
import { validateLmsInput } from "./schemas";

const OPERATION = "GET:/api/v1/lms/me/membership";
export type MembershipContext = AcademicContext & {
  request?: { body?: unknown; headers?: Record<string, string | string[] | undefined> };
  set?: (name: string, value: string) => void;
};
const deny = (): never => {
  throw Object.assign(new Error("LMS record access is denied."), { status: 403, name: "ForbiddenError", expose: true });
};

/** Computed self read: the private gate and scope decisions must still match this caller. */
export async function serveMembership(host: Core.Strapi, ctx: MembershipContext) {
  ctx.set?.("Cache-Control", "private, no-store");
  ctx.set?.("Pragma", "no-cache");
  const grants = admittedFunctionApiGrants(ctx.state, "lms", OPERATION);
  const scope = lmsScopeDecision(ctx.state);
  const identity = ctx.state.idamboxUser as { documentId?: unknown } | undefined;
  if (!grants || grants.registeredSourceService || !scope || scope.operation !== OPERATION
    || scope.resource !== "membership" || !scope.branches.length || scope.projection !== null
    || Object.keys(scope.params).length || typeof identity?.documentId !== "string") return deny();

  const raw = ctx.request?.body;
  const headers = ctx.request?.headers;
  const hasBody = headers?.["transfer-encoding"] !== undefined
    || (headers?.["content-length"] !== undefined && headers["content-length"] !== "0");
  // Strapi supplies {} for an absent body. A presented body, even {}, is refused.
  const body = !hasBody && raw && typeof raw === "object" && !Array.isArray(raw)
    && Object.keys(raw).length === 0 ? undefined : raw;
  const params = ctx.params && typeof ctx.params === "object"
    ? Object.fromEntries(Object.entries(ctx.params).filter(([key]) => !/^\d+$/.test(key))) : ctx.params;
  validateLmsInput("getLmsMeMembership", { params, query: ctx.query, querystring: ctx.querystring,
    body: hasBody ? (raw ?? {}) : body });
  try {
    const membership = await resolveLmsMembership(host, { documentId: identity.documentId });
    return { data: { hasStudentEnrolment: membership.studentClassIds.size > 0 } };
  } catch {
    throw Object.assign(new Error("LMS membership is unavailable."), { status: 503, name: "ServiceUnavailableError", expose: true });
  }
}
