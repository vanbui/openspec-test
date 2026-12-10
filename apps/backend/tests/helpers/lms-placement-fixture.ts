import { randomBytes } from "node:crypto";
import type { Core } from "@strapi/strapi";
import type { lifecycleFixture } from "./lms-admin-lifecycle-fixture";

type Fixture = Awaited<ReturnType<typeof lifecycleFixture>>;
export async function placementFixture(host: Core.Strapi, f: Fixture, lead: { id: number; documentId: string; provisionedUser: { documentId: string } }, options: { linked?: boolean; type?: "MODULE" | "ENTRANCE"; submitted?: boolean; inProgress?: boolean } = {}) {
  const type = options.type ?? "ENTRANCE";
  const module = type === "MODULE" ? await f.create("api::lms-module.lms-module", { title: "Retained module", moduleType: "TEST", orderIndex: 1, lmsClass: f.cls.documentId }) : null;
  const test = await f.create("api::lms-online-test.lms-online-test", { title: "Placement fixture", testType: type, deliveryMode: "ONLINE", durationSeconds: 3600,
    ...(module ? { module: module.documentId } : { subjectLevel: f.subjectLevel.documentId }) });
  const question = await f.create("api::lms-online-test-question.lms-online-test-question", { onlineTest: test.documentId, body: "Choose one", order: 1, points: 2, answerMode: "SINGLE", options: [{ text: "One", isCorrect: true }, { text: "Two", isCorrect: false }] });
  const assignment = await f.create("api::lms-online-test-assignment.lms-online-test-assignment", { student: lead.provisionedUser.documentId, onlineTest: test.documentId });
  if (options.linked !== false) {
    await f.inject("api::lms-online-test-assignment.lms-online-test-assignment", assignment, { purpose: "PLACEMENT" });
    const attr = host.db.metadata.get("api::lms-online-test-assignment.lms-online-test-assignment").attributes.enrolment as unknown as { joinTable: { name: string; joinColumn: { name: string }; inverseJoinColumn: { name: string } } };
    await host.db.getConnection(attr.joinTable.name).insert({ [attr.joinTable.joinColumn.name]: assignment.id, [attr.joinTable.inverseJoinColumn.name]: lead.id });
    await f.link(lead, "placementAssignment", assignment);
    await f.inject(f.LEAD, lead, { lifecycleStatus: "PLACEMENT" });
  }
  const service = f.load("lms/exam/token-service") as typeof import("../../src/lms/exam/token-service");
  const capability = f.load("lms/exam/capability") as typeof import("../../src/lms/exam/capability");
  const clear = service.newExamToken();
  await host.db.transaction(async ({ trx }) => capability.runExamWrite({ host, trx, assignmentId: assignment.id, purpose: "token-create" }, {
    documentId: randomBytes(12).toString("hex"), tokenHash: service.hashExamToken(clear), expiresAt: new Date(Date.now() + 3600_000).toISOString(), usedAt: null, assignment: assignment.id,
  }, data => host.db.query(service.EXAM_TOKEN_UID).create({ data })));
  let attempt: { id: number; documentId: string } | undefined;
  if (options.submitted || options.inProgress) {
    attempt = await f.create("api::lms-online-test-attempt.lms-online-test-attempt", { student: lead.provisionedUser.documentId, onlineTest: test.documentId, attemptSource: "ONLINE", startedAt: new Date().toISOString() });
    if (options.submitted) await f.inject("api::lms-online-test-attempt.lms-online-test-attempt", attempt, { attemptStatus: "SUBMITTED", submittedAt: new Date().toISOString(), score: 2 });
  }
  return { test, question, assignment, clear, attempt, service, token: () => host.db.query(service.EXAM_TOKEN_UID).findOne({ where: { tokenHash: service.hashExamToken(clear) } }),
    storedAssignment: () => host.db.query(service.EXAM_ASSIGNMENT_UID).findOne({ where: { documentId: assignment.documentId } }) };
}
