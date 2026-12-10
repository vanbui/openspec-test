import assert from "node:assert/strict";
import path from "node:path";
import { bootLmsEndpointRuntime } from "./lms-endpoint-runtime";
import { validateLmsValue } from "../../src/lms/http/schemas";

export type ExamRow = { id: number; documentId: string; [key: string]: unknown };
export const ASSIGNMENT = "api::lms-online-test-assignment.lms-online-test-assignment";
export const TOKEN = "api::lms-exam-attempt-token.lms-exam-attempt-token";
export const ATTEMPT = "api::lms-online-test-attempt.lms-online-test-attempt";
export const TEST = "api::lms-online-test.lms-online-test";
export function assertExamSafe(value: unknown): void {
  if (!value || typeof value !== "object") return;
  for (const [key, nested] of Object.entries(value)) {
    assert.equal(["score", "percentage", "explanation", "isCorrect", "pointsAwarded", "correctOptionIndices", "correctOptionTexts", "answerKey"].includes(key), false, `Leaked ${key}`);
    assertExamSafe(nested);
  }
}

export async function bootExamRuntime(label: string, dialect: "sqlite" | "postgres" = "sqlite") {
  const runtime = await bootLmsEndpointRuntime(label, { LMS_PUBLIC_URL: "https://lms.example.test", IDAMBOX_MAIL_PROVIDER: "stub",
    IDAMBOX_SEED_CSRM: "false", IDAMBOX_SEED_LMS_UAT: "false" }, { dialect });
  try {
    const host = runtime.strapi;
    const service = require(path.join(host.dirs.dist.root, "src/lms/exam/token-service.js")) as typeof import("../../src/lms/exam/token-service");
    const student = await host.db.query("api::idambox-user.idambox-user").findOne({ where: { email: "lms.student.two@idambox.com" } }) as ExamRow;
    const lmsClass = await host.db.query("api::lms-class.lms-class").findOne({ where: { className: "LMS Development Class A" }, populate: { subjectLevel: true } }) as ExamRow;
    const docs = (uid: string) => host.documents(uid as never) as unknown as {
      create: (input: { data: Record<string, unknown> }) => Promise<ExamRow>;
      update: (input: { documentId: string; data: Record<string, unknown> }) => Promise<ExamRow>;
    };
    const module = await docs("api::lms-module.lms-module").create({ data: { title: "Exam module", moduleType: "TEST", orderIndex: 1, lmsClass: lmsClass.documentId } });
    let count = 0;
    let placement: Awaited<ReturnType<typeof import("./lms-admin-exam-fixture").adminExamFixture>> | undefined;
    const placementAssignments = new Map<string, { documentId: string; updatedAt: string }>();
    const make = async (type: "MODULE" | "ENTRANCE" = "MODULE", durationSeconds: number | null = 3600) => {
      if (type === "ENTRANCE") {
        placement ??= await (await import("./lms-admin-exam-fixture")).adminExamFixture(host);
        const target = await placement.make();
        await docs(TEST).update({ documentId: target.exam.documentId, data: { durationSeconds } });
        placementAssignments.set(target.assignment.documentId, target.assignment);
        return { test: target.exam as ExamRow, question: target.question as ExamRow, assignment: target.assignment as ExamRow };
      }
      const test = await docs(TEST).create({ data: { title: `Link test ${++count}`, testType: type, deliveryMode: "ONLINE", durationSeconds,
        ...(type === "MODULE" ? { module: module.documentId } : { subjectLevel: (lmsClass.subjectLevel as ExamRow).documentId }) } });
      const question = await docs("api::lms-online-test-question.lms-online-test-question").create({ data: {
        onlineTest: test.documentId, body: "Choose one", order: 1, points: 2, answerMode: "SINGLE", explanation: "Private explanation",
        options: [{ text: "one", isCorrect: true }, { text: "two", isCorrect: false }],
      } });
      const assignment = await docs(ASSIGNMENT).create({ data: { student: student.documentId, onlineTest: test.documentId } });
      return { test, question, assignment };
    };
    const issue = async (assignmentId: string) => {
      const target = placementAssignments.get(assignmentId);
      if (target) return placement!.issue(target);
      let token = "";
      const mailer = { send: async (message: { text?: string }) => {
        token = message.text!.match(/\/exam\/([A-Za-z0-9_-]{43})/)![1]; return { ok: true, provider: "stub" };
      } } as unknown as NonNullable<Parameters<typeof service.issueExamLink>[3]>["mailer"];
      await service.issueExamLink(host, assignmentId, 1, { mailer });
      return token;
    };
    const request = (method: string, suffix: string, token?: string, body?: unknown, extra: Record<string, string> = {}) => runtime.request(`/api/v1/lms/exam${suffix}`, {
      method, headers: { ...(token === undefined ? {} : { "x-lms-exam-token": token }), ...extra,
        ...(body === undefined ? {} : { "content-type": "application/json" }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const ok = async (response: Response, schema: string) => {
      const body = await response.json(); assert.equal(response.status, 200, JSON.stringify(body));
      assertExamSafe(body); validateLmsValue({ $ref: `#/components/schemas/${schema}` }, body); return body as { data: Record<string, any> };
    };
    // One lifecycle fixture per runtime (fixed reference keys): ENTRANCE issuance and lifecycle cases share it.
    const lifecycle = async () => (placement ??= await (await import("./lms-admin-exam-fixture")).adminExamFixture(host)).lifecycleFixture;
    return { ...runtime, lifecycle, close: async () => { placement?.restore(); await runtime.close(); }, host, service, student, make, issue, request, httpRequest: runtime.request, ok, docs };
  } catch (error) { await runtime.close(); throw error; }
}
