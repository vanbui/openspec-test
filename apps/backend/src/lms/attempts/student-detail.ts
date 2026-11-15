import type { Core } from "@strapi/strapi";
import { admittedFunctionApiGrants } from "../../platform/function-api-gate";
import { lmsScopeDecision } from "../../policies/lms-record-scope";
import type { MembershipContext } from "../http/membership";
import { validateLmsInput, validateLmsValue } from "../http/schemas";
import { composeLmsFilter, LMS_FILTER_RULES, openWindow } from "../scope/filters";
import { resolveLmsMembership, strapiScopeReader } from "../scope/membership";
import { studentReadsTest, type LmsScopeInput } from "../scope/predicates";
import { projectForCaller } from "../scope/projection";

const OPERATION = "GET:/api/v1/lms/online_tests/{testId}";
const TEST = "api::lms-online-test.lms-online-test";
const fail = (status: 403 | 503): never => {
  throw Object.assign(new Error(status === 403 ? "LMS record access is denied." : "LMS test definition is unavailable."),
    { status, name: status === 403 ? "ForbiddenError" : "ServiceUnavailableError", expose: true });
};
const populate = {
  module: { populate: { lmsClass: true } }, subjectLevel: true,
  passages: { orderBy: [{ documentId: "asc" }], populate: { images: true } },
  questions: { orderBy: [{ order: "asc" }, { documentId: "asc" }], populate: {
    images: true, passage: { populate: { images: true } }, options: { populate: { image: true } },
  } },
};
const reference = (value: unknown): boolean => !!value && typeof value === "object"
  && /^[a-z0-9]{24}$/.test(String((value as { documentId?: unknown }).documentId ?? ""));

/** Purely reads the existing Student player projection; never touches attempts or answers. */
export async function readStudentTestDefinition(input: Pick<LmsScopeInput, "membership" | "reader" | "now">, testId: string) {
  validateLmsInput("lms/get-online-test", { params: { testId } });
  if (!await studentReadsTest(input, testId)) return fail(403);
  const filter = LMS_FILTER_RULES["student-tests"]({ ...input, params: {} });
  const row = await input.reader.findFirst(TEST, composeLmsFilter(filter, {
    $and: [{ documentId: testId }, { deliveryMode: "ONLINE" }, openWindow(input.now)],
  }), populate);
  if (!row || row.documentId !== testId || row.deliveryMode !== "ONLINE") return fail(403);
  // The definition must have exactly one valid parent, as attempt start requires.
  if (row.testType === "MODULE") {
    const module = row.module as { lmsClass?: unknown } | null;
    if (!reference(module) || !reference(module?.lmsClass) || row.subjectLevel) return fail(403);
  } else if (row.testType !== "ENTRANCE" || row.module || !reference(row.subjectLevel)) return fail(403);
  if (!Array.isArray(row.questions) || !Array.isArray(row.passages)) return fail(503);
  const response = { data: projectForCaller("online-test-player", row, {
    branches: ["student"], callerDocumentId: input.membership.userDocumentId,
  }) };
  try { validateLmsValue({ $ref: "#/components/schemas/LmsGetOnlineTestResponse" }, response); }
  catch { return fail(503); }
  return response;
}

/** The policy admission is request-local; membership and assignment are resolved again before reading. */
export async function serveStudentTestDetail(host: Core.Strapi, ctx: MembershipContext) {
  ctx.set?.("Cache-Control", "private, no-store");
  ctx.set?.("Pragma", "no-cache");
  const grants = admittedFunctionApiGrants(ctx.state, "lms", OPERATION);
  const admitted = lmsScopeDecision(ctx.state);
  const caller = admitted?.projection?.decision.callerDocumentId;
  if (!grants || grants.registeredSourceService || !admitted || admitted.operation !== OPERATION
    || admitted.resource !== "online-test" || !admitted.branches.includes("student") || !caller
    || (ctx.state.idamboxUser as { documentId?: unknown } | undefined)?.documentId !== caller) return fail(403);
  const raw = ctx.request?.body, headers = ctx.request?.headers;
  const hasBody = headers?.["transfer-encoding"] !== undefined
    || (headers?.["content-length"] !== undefined && headers["content-length"] !== "0");
  const body = !hasBody && raw && typeof raw === "object" && !Array.isArray(raw)
    && Object.keys(raw).length === 0 ? undefined : raw;
  const params = ctx.params && Object.fromEntries(Object.entries(ctx.params).filter(([key]) => !/^\d+$/.test(key)));
  const input = validateLmsInput("lms/get-online-test", { params, query: ctx.query, querystring: ctx.querystring,
    body: hasBody ? (raw ?? {}) : body });
  const testId = (input.params as { testId: string }).testId;
  if (admitted.params.testId !== testId) return fail(403);
  const membership = await resolveLmsMembership(host, { documentId: caller });
  return readStudentTestDefinition({ membership, reader: strapiScopeReader(host), now: new Date() }, testId);
}
