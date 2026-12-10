import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";
import { examFailure, EXAM_TOKEN_UID, lockExamAssignment, type ExamAdmission } from "./token-service";
import { runExamWrite } from "./capability";
import { redeemedWindowExpiresAt } from "./config";
import { isApplicationEnabled } from "../../platform/application-config";

export type ExamOperation = "get-exam-file" | "get-exam-session" | "start-exam-attempt" | "save-exam-attempt" | "submit-exam-attempt";
export type ExamRequestAdmission = ExamAdmission & { readonly operation: ExamOperation };
type Row = { id: number; documentId: string; [key: string]: unknown };

/** Recheck the exact token and assignment after every parent lock wait. */
export async function recheckExamAdmission(host: Core.Strapi, trx: Knex.Transaction, admission: ExamRequestAdmission,
  studentId: string, testId: string, now?: Date) {
  if (!isApplicationEnabled("lms") || admission.studentDocumentId !== studentId || admission.testDocumentId !== testId) return examFailure(404);
  const assignment = await lockExamAssignment(host, trx, admission.assignmentDocumentId);
  // An implicit clock must be sampled after the lock wait, never before it.
  now ??= new Date();
  const token = await host.db.query(EXAM_TOKEN_UID).findOne({ where: { id: admission.tokenId }, populate: { assignment: true } }) as Row | null;
  const student = assignment.student as Row | null, test = assignment.onlineTest as Row | null;
  if (!token || (token.assignment as Row | null)?.id !== assignment.id || assignment.revokedAt
    || student?.documentId !== studentId || test?.documentId !== testId || test.deliveryMode !== "ONLINE"
    || !Number.isFinite(Date.parse(String(token.expiresAt))) || Date.parse(String(token.expiresAt)) <= now.getTime()
    || (test.startDate && Date.parse(String(test.startDate)) > now.getTime())
    || (test.endDate && Date.parse(String(test.endDate)) <= now.getTime())) return examFailure(404);
  const module = test.module as Row | null;
  if (test.testType === "MODULE" ? (!module?.documentId || !(module.lmsClass as Row | null)?.documentId || test.subjectLevel)
    : test.testType !== "ENTRANCE" || module || !(test.subjectLevel as Row | null)?.documentId) return examFailure(404);
  const attempt = await host.db.query("api::lms-online-test-attempt.lms-online-test-attempt").findOne({
    where: { student: { documentId: studentId }, onlineTest: { documentId: testId } },
  }) as Row | null;
  if (attempt && (attempt.attemptSource !== "ONLINE" || attempt.attemptStatus !== "IN_PROGRESS")) return examFailure(404);
  return { assignment, token, test, attempt };
}

export async function redeemExamAdmission(host: Core.Strapi, trx: Knex.Transaction, admission: ExamRequestAdmission, now: Date) {
  const { assignment, token, test } = await recheckExamAdmission(host, trx, admission, admission.studentDocumentId, admission.testDocumentId, now);
  if (token.usedAt) return;
  await runExamWrite({ host, trx, assignmentId: assignment.id, targetId: token.id, purpose: "token-redeem" }, {
    usedAt: now.toISOString(), expiresAt: redeemedWindowExpiresAt(new Date(String(token.expiresAt)), now, test.durationSeconds as number | null).toISOString(),
  }, data => host.db.query(EXAM_TOKEN_UID).update({ where: { id: token.id }, data }));
}
