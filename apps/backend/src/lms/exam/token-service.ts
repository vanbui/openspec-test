import { createHash, randomBytes } from "node:crypto";
import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";
import { isApplicationEnabled } from "../../platform/application-config";
import { createMailer, type Mailer } from "../../platform/mailer/service";
import { readExamConfig, type ExamConfig } from "./config";
import { runExamWrite } from "./capability";

export const EXAM_TOKEN_UID = "api::lms-exam-attempt-token.lms-exam-attempt-token";
export const EXAM_ASSIGNMENT_UID = "api::lms-online-test-assignment.lms-online-test-assignment";
const ATTEMPT = "api::lms-online-test-attempt.lms-online-test-attempt";
type Row = { id: number; documentId: string; [key: string]: unknown };
export type ExamAdmission = Readonly<{
  studentDocumentId: string; assignmentDocumentId: string; testDocumentId: string; tokenId: number;
}>;
const populate = { student: true, onlineTest: { populate: { module: { populate: { lmsClass: true } }, subjectLevel: true } } };
export function examFailure(status: 400 | 404 | 409 | 503): never {
  const message = { 400: "Invalid exam request.", 404: "Exam link unavailable.", 409: "The assignment is revoked.", 503: "Exam link service unavailable." }[status];
  const name = { 400: "ValidationError", 404: "NotFoundError", 409: "ConflictError", 503: "ServiceUnavailableError" }[status];
  throw Object.assign(new Error(message), { status, name, expose: true });
}
export const newExamToken = (): string => randomBytes(32).toString("base64url");
export const hashExamToken = (token: string): string => createHash("sha256").update(token, "utf8").digest("hex");
export function isExamToken(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value) && Buffer.from(value, "base64url").toString("base64url") === value;
}

/** Lock and re-read after the wait. SQLite reserves its writer before the first deciding read. */
export async function lockExamAssignment(host: Core.Strapi, trx: Knex.Transaction, documentId: string): Promise<Row> {
  const table = host.db.metadata.get(EXAM_ASSIGNMENT_UID).tableName;
  if (host.db.dialect.client === "sqlite") await trx(table).whereRaw("1 = 0").update({ id: trx.ref("id") });
  const initial = await host.db.query(EXAM_ASSIGNMENT_UID).findOne({ where: { documentId } }) as Row | null;
  if (!initial) return examFailure(404);
  if (host.db.dialect.client === "postgres") await trx(table).where({ id: initial.id }).forUpdate().first("id");
  else await trx(table).where({ id: initial.id }).update({ id: trx.ref("id") });
  const row = await host.db.query(EXAM_ASSIGNMENT_UID).findOne({ where: { id: initial.id }, populate }) as Row | null;
  if (!row || row.documentId !== documentId) return examFailure(404);
  return row;
}

function usableAssignment(row: Row, now: Date): { student: Row; test: Row } | null {
  const student = row.student as Row | null, test = row.onlineTest as Row | null;
  if (row.revokedAt || !student?.documentId || !test?.documentId || test.deliveryMode !== "ONLINE"
    || (test.startDate && Date.parse(String(test.startDate)) > now.getTime())
    || (test.endDate && Date.parse(String(test.endDate)) <= now.getTime())) return null;
  const module = test.module as Row | null;
  if (test.testType === "MODULE" && (!module?.documentId || !(module.lmsClass as Row | null)?.documentId || test.subjectLevel)) return null;
  if (test.testType === "ENTRANCE" && (module || !(test.subjectLevel as Row | null)?.documentId)) return null;
  if (!["MODULE", "ENTRANCE"].includes(String(test.testType))) return null;
  return { student, test };
}

export async function expireExamToken(host: Core.Strapi, trx: Knex.Transaction, assignmentId: number, tokenId: number, now: Date): Promise<void> {
  await runExamWrite({ host, trx, assignmentId, targetId: tokenId, purpose: "token-expire" }, { expiresAt: now.toISOString() },
    data => host.db.query(EXAM_TOKEN_UID).update({ where: { id: tokenId }, data }));
}

/** The clear token exists only in this stack and the message passed to the platform mailer. */
export async function issueExamLink(host: Core.Strapi, assignmentDocumentId: string, adminId: number,
  options: { config?: ExamConfig; mailer?: Mailer; now?: () => Date } = {}) {
  if (!isApplicationEnabled("lms")) return examFailure(404);
  const config = options.config ?? readExamConfig();
  if (!config.publicUrl) return examFailure(503);
  const token = newExamToken();
  const issued = await host.db.transaction(async ({ trx }) => {
    const assignment = await lockExamAssignment(host, trx, assignmentDocumentId);
    if (assignment.revokedAt) return examFailure(409);
    const now = options.now?.() ?? new Date();
    const linked = usableAssignment(assignment, now);
    if (!linked) return examFailure(404);
    const unused = await host.db.query(EXAM_TOKEN_UID).findMany({ where: {
      assignment: { id: assignment.id }, usedAt: { $null: true }, expiresAt: { $gt: now.toISOString() },
    } }) as Row[];
    for (const row of unused) await expireExamToken(host, trx, assignment.id, row.id, now);
    const expiresAt = new Date(now.getTime() + config.ttlHours * 3600000).toISOString();
    await runExamWrite({ host, trx, assignmentId: assignment.id, purpose: "token-create" }, {
      documentId: randomBytes(12).toString("hex"), tokenHash: hashExamToken(token), expiresAt, usedAt: null, assignment: assignment.id,
    }, data => host.db.query(EXAM_TOKEN_UID).create({ data }));
    const sentAt = now.toISOString(), sendCount = Number(assignment.sendCount ?? 0) + 1;
    await runExamWrite({ host, trx, assignmentId: assignment.id, targetId: assignment.id, purpose: "assignment-send" },
      { sentAt, sendCount, lastSentBy: adminId }, data => host.db.query(EXAM_ASSIGNMENT_UID).update({ where: { id: assignment.id }, data }));
    return { sentAt, sendCount, expiresAt, email: String(linked.student.email ?? "") };
  });
  const link = `${config.publicUrl}/exam/${token}`;
  const mailer = options.mailer ?? createMailer();
  let delivered = false;
  try {
    delivered = (await mailer.send({ to: issued.email, subject: "Your IdamBox LMS test link",
      text: `Your test link: ${link}\nExpires: ${issued.expiresAt}`,
      html: `<p>Your test link: <a href="${link}">Open your test</a></p><p>Expires: ${issued.expiresAt}</p>`,
    }, { application: "lms" })).ok;
  } catch { /* Never propagate a transport exception that may contain the clear link. */ }
  if (!delivered) return examFailure(503);
  return { data: { sentAt: issued.sentAt, sendCount: issued.sendCount, expiresAt: issued.expiresAt } };
}

export async function revokeAssignment(host: Core.Strapi, assignmentDocumentId: string, adminId: number, clock: () => Date = () => new Date()) {
  if (!isApplicationEnabled("lms")) return examFailure(404);
  return host.db.transaction(async ({ trx }) => {
    const assignment = await lockExamAssignment(host, trx, assignmentDocumentId);
    if (assignment.revokedAt) return { data: { revokedAt: new Date(String(assignment.revokedAt)).toISOString() } };
    const now = clock(), revokedAt = now.toISOString();
    const tokens = await host.db.query(EXAM_TOKEN_UID).findMany({ where: { assignment: { id: assignment.id } } }) as Row[];
    for (const token of tokens) await expireExamToken(host, trx, assignment.id, token.id, now);
    await runExamWrite({ host, trx, assignmentId: assignment.id, targetId: assignment.id, purpose: "assignment-revoke" },
      { revokedAt, revokedBy: adminId }, data => host.db.query(EXAM_ASSIGNMENT_UID).update({ where: { id: assignment.id }, data }));
    return { data: { revokedAt } };
  });
}

/** Policy read only. Mutations must re-resolve after acquiring their locks. */
export async function resolveExamToken(host: Core.Strapi, token: unknown, now: Date = new Date()): Promise<ExamAdmission> {
  if (!isApplicationEnabled("lms") || !isExamToken(token)) return examFailure(404);
  const row = await host.db.query(EXAM_TOKEN_UID).findOne({ where: { tokenHash: hashExamToken(token) },
    populate: { assignment: { populate } } }) as Row | null;
  if (!row || !Number.isFinite(Date.parse(String(row.expiresAt))) || Date.parse(String(row.expiresAt)) <= now.getTime()) return examFailure(404);
  const assignment = row.assignment as Row | null;
  const linked = assignment && usableAssignment(assignment, now);
  if (!assignment || !linked) return examFailure(404);
  const attempt = await host.db.query(ATTEMPT).findOne({ where: {
    student: { id: linked.student.id }, onlineTest: { id: linked.test.id },
  } }) as Row | null;
  if (attempt && (attempt.attemptStatus !== "IN_PROGRESS" || attempt.attemptSource !== "ONLINE")) return examFailure(404);
  return Object.freeze({ studentDocumentId: linked.student.documentId, assignmentDocumentId: assignment.documentId,
    testDocumentId: linked.test.documentId, tokenId: row.id });
}
