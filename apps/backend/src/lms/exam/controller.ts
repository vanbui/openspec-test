import type { Core } from "@strapi/strapi";
import type { ExamContext } from "../../policies/lms-exam-token";
import { serveOnlineTests } from "../attempts/start-save";
import { submitOnlineTestAttempt } from "../attempts/submit-result";
import { projectForCaller } from "../scope/projection";
import { validateLmsInput, validateLmsValue } from "../http/schemas";
import { recheckExamAdmission, type ExamOperation } from "./admission";
import { examFailure } from "./token-service";

const TEST = "api::lms-online-test.lms-online-test";
const ATTEMPT = "api::lms-online-test-attempt.lms-online-test-attempt";
const populate = { module: { populate: { lmsClass: true } }, subjectLevel: true, passages: { populate: { images: true } },
  questions: { orderBy: [{ order: "asc" as const }, { documentId: "asc" as const }], populate: {
    images: true, passage: { populate: { images: true } }, options: { populate: { image: true } },
  } } };

export async function serveExam(host: Core.Strapi, ctx: ExamContext, operation: ExamOperation) {
  const admission = ctx.state.lmsExamAdmission;
  if (!admission || admission.operation !== operation) return examFailure(404);
  const rawBody = ctx.request?.body;
  const body = operation === "get-exam-session" && rawBody && typeof rawBody === "object" && !Array.isArray(rawBody)
    && Object.keys(rawBody).length === 0 ? undefined : rawBody;
  validateLmsInput(`lms/${operation}`, { params: Object.fromEntries(Object.entries(ctx.params ?? {}).filter(([key]) => !/^\d+$/.test(key))),
    query: ctx.query, querystring: ctx.querystring, body });
  const decision = { branches: ["student"] as const, callerDocumentId: admission.studentDocumentId };
  try {
    if (operation === "get-exam-session") return await host.db.transaction(async ({ trx }) => {
      const { token, attempt } = await recheckExamAdmission(host, trx, admission, admission.studentDocumentId, admission.testDocumentId);
      const test = await host.db.query(TEST).findOne({ where: { documentId: admission.testDocumentId }, populate });
      if (!test) return examFailure(404);
      const saved = attempt ? await host.db.query(ATTEMPT).findOne({ where: { id: attempt.id }, populate: {
        student: true, onlineTest: true, answers: { populate: { question: true } },
      } }) : null;
      const response = { data: { test: projectForCaller("online-test-player", test, decision),
        attempt: saved ? projectForCaller("online-test-start", saved, decision) : null,
        expiresAt: new Date(String(token.expiresAt)).toISOString() } };
      validateLmsValue({ $ref: "#/components/schemas/LmsExamSessionResponse" }, response);
      return response;
    });
    const attempt = operation === "start-exam-attempt" ? null : await host.db.query(ATTEMPT).findOne({ where: {
      student: { documentId: admission.studentDocumentId }, onlineTest: { documentId: admission.testDocumentId },
    } }) as { documentId: string } | null;
    if (operation !== "start-exam-attempt" && !attempt) return examFailure(404);
    const input = { state: {}, params: { testId: admission.testDocumentId, ...(attempt ? { attemptId: attempt.documentId } : {}) },
      query: {}, request: { body } };
    if (operation === "submit-exam-attempt") {
      const result = await submitOnlineTestAttempt(host, input, admission);
      const response = { data: { attemptStatus: "SUBMITTED", submittedAt: result.data.submittedAt } };
      validateLmsValue({ $ref: "#/components/schemas/LmsExamSubmitResponse" }, response);
      return response;
    }
    const response = await serveOnlineTests(host, input, operation === "start-exam-attempt" ? "start-online-test-attempt" : "save-online-test-attempt", admission);
    validateLmsValue({ $ref: `#/components/schemas/${operation === "start-exam-attempt" ? "LmsStartOnlineTestAttemptResponse" : "LmsSaveOnlineTestAttemptResponse"}` }, response);
    return response;
  } catch (error) {
    // Domain access/completion refusals cannot distinguish an unusable link.
    if ([403, 404].includes((error as { status?: number }).status ?? 0)) return examFailure(404);
    throw error;
  }
}
