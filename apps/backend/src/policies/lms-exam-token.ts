import { validateLmsInput } from "../lms/http/schemas";
import type { Core } from "@strapi/strapi";
import { createPublicLimiter, type PublicRequest } from "../lms/public/limiter";
import { examFailure, hashExamToken, resolveExamToken } from "../lms/exam/token-service";
import type { ExamRequestAdmission, ExamOperation } from "../lms/exam/admission";

export const EXAM_OPERATIONS: Readonly<Record<string, ExamOperation>> = Object.freeze({
  "GET:/api/v1/lms/exam/session": "get-exam-session",
  "POST:/api/v1/lms/exam/attempt": "start-exam-attempt",
  "PUT:/api/v1/lms/exam/attempt": "save-exam-attempt",
  "POST:/api/v1/lms/exam/attempt/submit": "submit-exam-attempt",
});
/** Static segments retain the router's case/trailing-slash behavior; the raw id never folds case. */
export function examFilePath(path: unknown): boolean {
  const match = /^\/api\/v1\/lms\/exam\/files\/([^/]+)\/?$/i.exec(String(path ?? ""));
  return !!match && /^[a-z0-9]{24}$/.test(match[1]);
}
/** The router matches paths case-insensitively and with a trailing slash, so the lookup must too (08-REVIEW A-WR-02). */
export function examOperation(method: unknown, path: unknown): ExamOperation | undefined {
  if (String(method ?? "").toUpperCase() === "GET" && examFilePath(path)) return "get-exam-file";
  const key = `${String(method ?? "").toUpperCase()}:${String(path ?? "").toLowerCase().replace(/\/+$/, "")}`;
  return Object.prototype.hasOwnProperty.call(EXAM_OPERATIONS, key) ? EXAM_OPERATIONS[key] : undefined;
}
export type ExamContext = PublicRequest & {
  method: string; path: string; state: { lmsExamAdmission?: ExamRequestAdmission };
  params?: Record<string, unknown>; query?: unknown; querystring?: string; request?: { body?: unknown; headers?: Record<string, unknown> };
};
type ExamPolicyContext = {
  state: ExamContext["state"];
  request: NonNullable<ExamContext["request"]> & { method: string; path: string; get: PublicRequest["get"]; req?: PublicRequest["req"]; query?: unknown; querystring?: string };
  response: { set: PublicRequest["set"] };
};

export default async (ctx: ExamPolicyContext, _config: unknown, { strapi: host }: { strapi: Core.Strapi }) => {
  delete ctx.state.lmsExamAdmission;
  const operation = examOperation(ctx.request.method, ctx.request.path);
  if (!operation) return examFailure(404);
  if (operation === "get-exam-file") {
    ctx.response.set("Cache-Control", "no-store");
    ctx.response.set("X-Content-Type-Options", "nosniff");
    const length = ctx.request.get("content-length"), transfer = ctx.request.get("transfer-encoding");
    if ((length && length !== "0") || transfer) return examFailure(400);
    validateLmsInput("lms/get-exam-file", { params: { fileId: ctx.request.path.replace(/\/$/, "").split("/").at(-1) },
      query: ctx.request.query, querystring: ctx.request.querystring });
  }
  const header = ctx.request.get("x-lms-exam-token");
  const token = typeof header === "string" ? header : "";
  await createPublicLimiter(host).claimExam({ req: ctx.request.req,
    get: name => ctx.request.get(name), set: (name, value) => ctx.response.set(name, value) }, hashExamToken(token));
  if (typeof header !== "string" || Array.isArray(ctx.request?.headers?.["x-lms-exam-token"]) || token.includes(",")) return examFailure(400);
  const admission = await resolveExamToken(host, token);
  ctx.state.lmsExamAdmission = Object.freeze({ ...admission, operation });
  return true;
};
