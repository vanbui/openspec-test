import type { Core } from "@strapi/strapi";
import { lifecycleFixture } from "./lms-admin-lifecycle-fixture";
import { auditActor } from "./lms-admin-admission";

/** All decided enrolment state is created through the admitted lifecycle services. */
export async function adminExamFixture(host: Core.Strapi) {
  const f = await lifecycleFixture(host);
  const service = f.load("lms/admin/placement/service") as typeof import("../../src/lms/admin/placement/service");
  const tokens = f.load("lms/exam/token-service") as typeof import("../../src/lms/exam/token-service");
  const actor = (person = f.admin) => auditActor(host, person.documentId, { context: f.load("lms/audit/admin-context"),
    gate: f.load("platform/function-api-gate"), scope: f.load("policies/lms-record-scope") }, tokens.PLACEMENT_SEND_OPERATION,
    undefined, { assignmentId: "a".repeat(24) });
  const make = async (learner?: { id: number }) => {
    let lead = await f.waitlist();
    if (learner) { await f.link(lead, "provisionedUser", learner); lead = await f.read(lead.documentId); }
    const exam = await f.create(service.TEST, { title: "Admin exam delivery", testType: "ENTRANCE", deliveryMode: "ONLINE", subjectLevel: f.subjectLevel.documentId });
    const question = await f.create("api::lms-online-test-question.lms-online-test-question", { onlineTest: exam.documentId, body: "Choose", order: 1, points: 1,
      answerMode: "SINGLE", options: [{ text: "One", isCorrect: true }, { text: "Two", isCorrect: false }] });
    const result = await service.assignAdminPlacement(host, await f.actor("placement_assignments"), lead.documentId, { ...f.input(lead), testId: exam.documentId });
    const assignment = await host.db.query(service.ASSIGNMENT).findOne({ where: { documentId: result.outcome.assignmentId } });
    return { lead: await f.read(lead.documentId), exam, question, assignment };
  };
  const input = (row: { updatedAt: string }) => { const { reason: _, ...body } = f.input(row); return body; };
  const decisionActor = (complete: boolean, person = f.admin) => auditActor(host, person.documentId, { context: f.load("lms/audit/admin-context"),
    gate: f.load("platform/function-api-gate"), scope: f.load("policies/lms-record-scope") }, complete ? service.COMPLETE_OPERATION : service.REVOKE_OPERATION,
    undefined, complete ? { enrolmentId: "a".repeat(24) } : { assignmentId: "a".repeat(24) });
  const issue = async (assignment: { documentId: string; updatedAt: string }) => {
    let clear = "";
    await service.sendAdminPlacementLink(host, await actor(), assignment.documentId, input(assignment), {
      config: { publicUrl: "https://lms.example.test", ttlHours: 48 },
      mailer: { send: async message => { clear = message.text.match(/\/exam\/([A-Za-z0-9_-]{43})/)![1]; return { ok: true, provider: "resend" }; } },
    });
    return clear;
  };
  const examAction = async (clear: string, operation: "start-exam-attempt" | "submit-exam-attempt") => {
    const admission = { ...await tokens.resolveExamToken(host, clear), operation };
    const controller = f.load("lms/exam/controller") as typeof import("../../src/lms/exam/controller");
    return controller.serveExam(host, { method: "POST", path: `/api/v1/lms/exam/${operation === "start-exam-attempt" ? "attempt" : "attempt/submit"}`, state: { lmsExamAdmission: admission }, params: {}, query: {}, request: { body: { data: {} } }, get: () => "", set: () => undefined }, operation);
  };
  const snapshot = async (enrolmentId: string, assignmentId: string) => ({
    lead: await f.read(enrolmentId), assignment: await host.db.query(service.ASSIGNMENT).findOne({ where: { documentId: assignmentId }, // The assignment's own columns and relation identities: the lead's own state is compared separately as `lead`.
    populate: { student: { select: ["documentId"] }, enrolment: { select: ["documentId"] }, onlineTest: { select: ["documentId"] } } }),
    tokens: await host.db.query(tokens.EXAM_TOKEN_UID).findMany({ where: { assignment: { documentId: assignmentId } }, orderBy: { id: "asc" } }),
    events: await host.db.query("api::lms-event-log.lms-event-log").findMany({ where: { targetDocumentId: { $in: [enrolmentId, assignmentId] } }, orderBy: { id: "asc" } }),
    attempts: await host.db.query("api::lms-online-test-attempt.lms-online-test-attempt").findMany({ where: { studentTestKey: (await host.db.query(service.ASSIGNMENT).findOne({ where: { documentId: assignmentId } })).studentTestKey }, populate: ["answers"] }),
  });
  // `lifecycleFixture` is the unwrapped fixture: its reference rows use fixed keys, so a runtime holding this one must share it.
  return { ...f, lifecycleFixture: f, decisionActor, issue, examAction, snapshot, lifecycleActor: f.actor, lifecycleInput: f.input, actor, service, tokens, make, input };
}
