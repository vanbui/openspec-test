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
export type ExamContext = PublicRequest & {
  method: string; path: string; state: { lmsExamAdmission?: ExamRequestAdmission };
  params?: Record<string, unknown>; query?: unknown; querystring?: string; request?: { body?: unknown; headers?: Record<string, unknown> };
};
type ExamPolicyContext = {
  state: ExamContext["state"];
  request: NonNullable<ExamContext["request"]> & { method: string; path: string; get: PublicRequest["get"]; req?: PublicRequest["req"] };
  response: { set: PublicRequest["set"] };
};

export default async (ctx: ExamPolicyContext, _config: unknown, { strapi: host }: { strapi: Core.Strapi }) => {
  delete ctx.state.lmsExamAdmission;
  const operation = EXAM_OPERATIONS[`${ctx.request.method}:${ctx.request.path}`];
  if (!operation) return examFailure(404);
  const header = ctx.request.get("x-lms-exam-token");
  const token = typeof header === "string" ? header : "";
  await createPublicLimiter(host).claimExam({ req: ctx.request.req,
    get: name => ctx.request.get(name), set: (name, value) => ctx.response.set(name, value) }, hashExamToken(token));
  if (typeof header !== "string" || Array.isArray(ctx.request?.headers?.["x-lms-exam-token"]) || token.includes(",")) return examFailure(400);
  const admission = await resolveExamToken(host, token);
  ctx.state.lmsExamAdmission = Object.freeze({ ...admission, operation });
  return true;
};
