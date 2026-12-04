import type { Core } from "@strapi/strapi";
import { admittedFunctionApiGrants } from "../../platform/function-api-gate";
import { lmsScopeDecision, type LmsScopeDecision } from "../../policies/lms-record-scope";
import type { AcademicContext } from "../http/academic";
import { validateLmsInput } from "../http/schemas";
import { resolveLmsMembership } from "../scope/membership";

/*
 * docs/contract-gaps/lms-phase-20-families-consent.md items 6 to 9: the shared admission of every Parent operation.
 * The policy already took the Parent branch from the explicit Parent Role and checked the ACTIVE link; the service
 * re-checks both for this request, so a link revoked between the policy and the read still refuses.
 */
const MESSAGES: Record<number, string> = {
  400: "Invalid LMS input.", 403: "LMS record access is denied.", 404: "LMS record was not found.", 409: "These consents changed since you loaded them.",
};
const NAMES: Record<number, string> = { 400: "ValidationError", 403: "ForbiddenError", 404: "NotFoundError", 409: "ConflictError" };
export const familyFail = (status: 400 | 403 | 404 | 409, code?: string): never => {
  throw Object.assign(new Error(MESSAGES[status]), { status, name: NAMES[status], expose: true, ...(code ? { details: { code } } : {}) });
};

export type ParentAdmission = { input: ReturnType<typeof validateLmsInput>; caller: string; child: string | null; childStudentIds: ReadonlySet<string>; decision: LmsScopeDecision };

export async function admitParent(host: Core.Strapi, ctx: AcademicContext, operationId: string, operation: string): Promise<ParentAdmission> {
  const params = ctx.params && typeof ctx.params === "object" ? Object.fromEntries(Object.entries(ctx.params).filter(([key]) => !/^\d+$/.test(key))) : ctx.params;
  const raw = ctx.request?.body;
  const body = raw && typeof raw === "object" && !Array.isArray(raw) && Object.keys(raw).length === 0 && operation.startsWith("GET:") ? undefined : raw;
  const input = validateLmsInput(operationId, { params, query: ctx.query, querystring: ctx.querystring, body });
  const decision = lmsScopeDecision(ctx.state);
  const grants = admittedFunctionApiGrants(ctx.state, "lms", operation);
  const caller = (ctx.state as { idamboxUser?: { documentId?: unknown } }).idamboxUser?.documentId;
  if (!decision || decision.operation !== operation || !decision.branches.includes("parent") || !grants || grants.registeredSourceService
    || typeof caller !== "string" || !grants.explicitRoles.some(role => role.name === "Parent"
      && role.functions?.some(fn => fn.functionApis?.some(api => api.url === operation)))) return familyFail(403);
  const membership = await resolveLmsMembership(host, { documentId: caller }, { children: true });
  const child = typeof decision.params.studentId === "string" ? decision.params.studentId : null;
  const children = membership.childStudentIds ?? new Set<string>();
  if (child !== null && !children.has(child)) return familyFail(404);
  return { input, caller, child, childStudentIds: children, decision };
}
