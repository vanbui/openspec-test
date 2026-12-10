import { assertNoSelfAdministration, requireAdminActor, type AdminActor } from "../audit/admin-context";
import { createHash, randomBytes } from "node:crypto";
import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";
import { isApplicationEnabled } from "../../platform/application-config";
import { createMailer, type Mailer } from "../../platform/mailer/service";
import { readExamConfig, type ExamConfig } from "./config";
import { requireAdminRequestMutation } from "../audit/replay";
import { runExamWrite } from "./capability";

export const EXAM_TOKEN_UID = "api::lms-exam-attempt-token.lms-exam-attempt-token";
export const EXAM_ASSIGNMENT_UID = "api::lms-online-test-assignment.lms-online-test-assignment";
const ATTEMPT = "api::lms-online-test-attempt.lms-online-test-attempt";
type Row = { id: number; documentId: string; [key: string]: unknown };
export type ExamAdmission = Readonly<{
  studentDocumentId: string; assignmentDocumentId: string; testDocumentId: string; tokenId: number;
}>;
const populate = { student: true, onlineTest: { populate: { module: { populate: { lmsClass: true } }, subjectLevel: true } } };
export const EXAM_SUBMITTED_MESSAGE = "The student has already submitted this test.";
export const EXAM_NOT_ONLINE_MESSAGE = "Only online tests can be sent as exam links.";
export const EXAM_ENDED_MESSAGE = "This test has ended.";
export const EXAM_OPENS_AFTER_EXPIRY_MESSAGE = "This test opens after the link would expire. Send it closer to the start date.";
export function examFailure(status: 400 | 404 | 409 | 503, explicitMessage?: string): never {
  const message = explicitMessage ?? { 400: "Invalid exam request.", 404: "Exam link unavailable.", 409: "The assignment is revoked.", 503: "Exam link service unavailable." }[status];
  const name = { 400: "ValidationError", 404: "NotFoundError", 409: "ConflictError", 503: "ServiceUnavailableError" }[status];
  throw Object.assign(new Error(message), { status, name, expose: true });
}
export const newExamToken = (): string => randomBytes(32).toString("base64url");
export const hashExamToken = (token: string): string => createHash("sha256").update(token, "utf8").digest("hex");
export function isExamToken(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value) && Buffer.from(value, "base64url").toString("base64url") === value;
}

/** Lock and re-read after the wait. SQLite reserves its writer before the first deciding read. */
export async function lockExamAssignment(host: Core.Strapi, trx: Knex.Transaction, documentId: string, includeEnrolment = false): Promise<Row> {
  const table = host.db.metadata.get(EXAM_ASSIGNMENT_UID).tableName;
  if (host.db.dialect.client === "sqlite") await trx(table).whereRaw("1 = 0").update({ id: trx.ref("id") });
  const initial = await host.db.query(EXAM_ASSIGNMENT_UID).findOne({ where: { documentId } }) as Row | null;
  if (!initial) return examFailure(404);
  if (host.db.dialect.client === "postgres") await trx(table).where({ id: initial.id }).forUpdate().first("id");
  else await trx(table).where({ id: initial.id }).update({ id: trx.ref("id") });
  const row = await host.db.query(EXAM_ASSIGNMENT_UID).findOne({ where: { id: initial.id }, populate: includeEnrolment ? { ...populate, enrolment: true } : populate }) as Row | null;
  if (!row || row.documentId !== documentId) return examFailure(404);
  return row;
}

function usableAssignment(row: Row, now: Date, { ignoreStart = false } = {}): { student: Row; test: Row } | null {
  const student = row.student as Row | null, test = row.onlineTest as Row | null;
  if (row.revokedAt || !student?.documentId || !test?.documentId || test.deliveryMode !== "ONLINE"
    || (!ignoreStart && test.startDate && Date.parse(String(test.startDate)) > now.getTime())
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

export const PLACEMENT_SEND_OPERATION = "POST:/api/v1/lms/admin/placement_assignments/{assignmentId}/exam_link";
export type ExamSendOptions = { config?: ExamConfig; mailer?: Mailer; now?: () => Date };
/** Legacy authoring admission is deliberately disjoint from enrolment-bound placement. */
export function assertLegacyExamPurpose(assignment: { [key: string]: unknown; purpose?: unknown; enrolment?: unknown }): void {
  if ((assignment.onlineTest as Row | null)?.testType !== "MODULE" || assignment.purpose || assignment.enrolment) return examFailure(404);
}

/** The clear token exists only in this closure and the message passed to the platform mailer. */
async function prepareExamLink(host: Core.Strapi, assignmentDocumentId: string, adminId: number | AdminActor,
  options: ExamSendOptions = {}) {
  if (!isApplicationEnabled("lms")) return examFailure(404);
  const config = options.config ?? readExamConfig();
  if (!config.publicUrl) return examFailure(503);
  const token = newExamToken();
  const issued = await host.db.transaction(async ({ trx }) => {
    const assignment = await lockExamAssignment(host, trx, assignmentDocumentId, true);
    if (typeof adminId === "number") assertLegacyExamPurpose(assignment);
    else {
      if (adminId.operation !== PLACEMENT_SEND_OPERATION) return examFailure(404);
      await requireAdminRequestMutation(host, adminId);
      if (assignment.purpose !== "PLACEMENT" || !(assignment.enrolment as Row | null)?.documentId
        || (assignment.onlineTest as Row | null)?.testType !== "ENTRANCE") return examFailure(404);
    }
    if (assignment.revokedAt) return examFailure(409);
    const now = options.now?.() ?? new Date();
    // Placement sends serialize on the assignment. Replays bypass issuance entirely.
    if (typeof adminId !== "number" && assignment.sentAt && now.getTime() - Date.parse(String(assignment.sentAt)) < 60_000) {
      throw Object.assign(new Error("Wait before sending another exam link."), { status: 429, name: "RateLimitError", expose: true });
    }
    // 08-REVIEW A-WR-04: the admin route is not bound by the public uniform 404, so known refusals say why.
    // Issue does not wait for the window to open (redemption still checks it), unless the link would expire first.
    const test = assignment.onlineTest as Row | null;
    if (test?.documentId) {
      if (test.deliveryMode !== "ONLINE") return examFailure(409, EXAM_NOT_ONLINE_MESSAGE);
      if (test.endDate && Date.parse(String(test.endDate)) <= now.getTime()) return examFailure(409, EXAM_ENDED_MESSAGE);
      if (test.startDate && Date.parse(String(test.startDate)) >= now.getTime() + config.ttlHours * 3600000) {
        return examFailure(409, EXAM_OPENS_AFTER_EXPIRY_MESSAGE);
      }
    }
    const linked = usableAssignment(assignment, now, { ignoreStart: true });
    if (!linked) return examFailure(404);
    // Amendment 1: a send after submission is refused before any write, so nothing is committed and no mail is sent.
    const attempt = await host.db.query(ATTEMPT).findOne({ where: {
      student: { id: linked.student.id }, onlineTest: { id: linked.test.id },
    } }) as Row | null;
    if (attempt?.attemptStatus === "SUBMITTED") return examFailure(409, EXAM_SUBMITTED_MESSAGE);
    // Amendment 1: every live link of the assignment dies, redeemed or not; the new link resumes the same attempt.
    const live = await host.db.query(EXAM_TOKEN_UID).findMany({ where: {
      assignment: { id: assignment.id }, expiresAt: { $gt: now.toISOString() },
    } }) as Row[];
    for (const row of live) await expireExamToken(host, trx, assignment.id, row.id, now);
    const expiresAt = new Date(now.getTime() + config.ttlHours * 3600000).toISOString();
    await runExamWrite({ host, trx, assignmentId: assignment.id, purpose: "token-create" }, {
      documentId: randomBytes(12).toString("hex"), tokenHash: hashExamToken(token), expiresAt, usedAt: null, assignment: assignment.id,
    }, data => host.db.query(EXAM_TOKEN_UID).create({ data }));
    const sentAt = now.toISOString(), sendCount = Number(assignment.sendCount ?? 0) + 1;
    await runExamWrite({ host, trx, assignmentId: assignment.id, targetId: assignment.id,
      purpose: typeof adminId === "number" ? "assignment-send" : "assignment-placement-send" },
      typeof adminId === "number" ? { sentAt, sendCount, lastSentBy: adminId }
        : { sentAt, sendCount },
      data => host.db.query(EXAM_ASSIGNMENT_UID).update({ where: { id: assignment.id }, data }));
    // A link sent before the window opens says when it opens; until then the page shows the uniform refusal (P8-11).
    const start = linked.test.startDate ? Date.parse(String(linked.test.startDate)) : NaN;
    const opensAt = Number.isFinite(start) && start > now.getTime() ? new Date(start).toISOString() : null;
    return { sentAt, sendCount, expiresAt, opensAt, email: String(linked.student.email ?? "") };
  });
  return { sentAt: issued.sentAt, sendCount: issued.sendCount, expiresAt: issued.expiresAt,
    deliver: async () => {
      const link = `${config.publicUrl}/exam/${token}`;
      try {
        return await (options.mailer ?? createMailer()).send({ to: issued.email, subject: "Your IdamBox LMS test link",
          text: `Your test link: ${link}${issued.opensAt ? `\nOpens: ${issued.opensAt}` : ""}\nExpires: ${issued.expiresAt}`,
          html: `<p>Your test link: <a href="${link}">Open your test</a></p>${issued.opensAt ? `<p>Opens: ${issued.opensAt}</p>` : ""}<p>Expires: ${issued.expiresAt}</p>`,
        }, { application: "lms" });
      } catch { return null; /* A transport exception may contain the clear link. */ }
    } };
}

export async function preparePlacementExamLink(host: Core.Strapi, assignmentId: string, actor: AdminActor, options: ExamSendOptions = {}) {
  await requireAdminRequestMutation(host, actor);
  return prepareExamLink(host, assignmentId, actor, options);
}

/** Existing Strapi-admin callers retain their safe response and transport semantics. */
export async function issueExamLink(host: Core.Strapi, assignmentId: string, adminId: number, options: ExamSendOptions = {}) {
  const issued = await prepareExamLink(host, assignmentId, adminId, options);
  if (!(await issued.deliver())?.ok) return examFailure(503);
  return { data: { sentAt: issued.sentAt, sendCount: issued.sendCount, expiresAt: issued.expiresAt } };
}

export async function revokeAssignment(host: Core.Strapi, assignmentDocumentId: string, adminId: number, clock: () => Date = () => new Date()) {
  if (!isApplicationEnabled("lms")) return examFailure(404);
  return host.db.transaction(async ({ trx }) => {
    const assignment = await lockExamAssignment(host, trx, assignmentDocumentId, true);
    assertLegacyExamPurpose(assignment);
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


/** Refuse mismatched associations instead of revoking another row's or a MODULE capability. */
export function assertPlacementCleanupBinding(assignment: Row, enrolmentId: string, learnerId: string): void {
  const test = assignment.onlineTest as Row | null;
  if ((assignment.enrolment as Row | null)?.documentId !== enrolmentId || assignment.purpose !== "PLACEMENT"
    || (assignment.student as Row | null)?.documentId !== learnerId || test?.testType !== "ENTRANCE" || test.deliveryMode !== "ONLINE") {
    throw Object.assign(new Error("The placement association has changed. Reload the enrolment."), { status: 409, code: "PLACEMENT_ASSOCIATION_CHANGED", expose: true, name: "ConflictError", details: { code: "PLACEMENT_ASSOCIATION_CHANGED" } });
  }
}

/** Joins the domain transaction and the same assignment lock used by token redemption and submission. */
export async function revokeEnrolmentPlacement(host: Core.Strapi, actor: AdminActor, enrolmentId: string, assignmentId: string): Promise<boolean> {
  const storedActor = await requireAdminActor(host, actor);
  if (!host.db.inTransaction() || !["POST:/api/v1/lms/admin/enrolments/{enrolmentId}/withdraw",
    "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/transfer"].includes(actor.operation)) throw new Error("LMS_PLACEMENT_CLEANUP_FORBIDDEN");
  const lead = await host.db.query("api::lms-enrolment.lms-enrolment").findOne({ where: { documentId: enrolmentId }, populate: ["provisionedUser", "placementAssignment"] });
  if (lead?.enrolmentStatus !== "APPROVED" || !lead.provisionedUser || lead.placementAssignment?.documentId !== assignmentId) throw new Error("LMS_PLACEMENT_CLEANUP_BINDING_REQUIRED");
  assertNoSelfAdministration(storedActor, { personDocumentIds: [lead.provisionedUser.documentId], applicantEmail: lead.contactEmail });
  const trx = (await host.db.transaction()).get();
  const assignment = await lockExamAssignment(host, trx, assignmentId, true);
  assertPlacementCleanupBinding(assignment, enrolmentId, lead.provisionedUser.documentId);
  const test = assignment.onlineTest as Row;
  const attempt = await host.db.query(ATTEMPT).findOne({ where: { student: { documentId: lead.provisionedUser.documentId }, onlineTest: { documentId: test.documentId } } });
  if (attempt?.attemptStatus === "SUBMITTED") return false;
  const now = new Date();
  const tokens = await host.db.query(EXAM_TOKEN_UID).findMany({ where: { assignment: { id: assignment.id }, expiresAt: { $gt: now.toISOString() } } }) as Row[];
  for (const token of tokens) await expireExamToken(host, trx, assignment.id, token.id, now);
  if (!assignment.revokedAt) {
    // Legacy revokedBy is a Strapi-admin id. The administrative event records the IdamBox actor instead.
    await runExamWrite({ host, trx, assignmentId: assignment.id, targetId: assignment.id, purpose: "assignment-withdraw" },
      { revokedAt: now.toISOString() }, data => host.db.query(EXAM_ASSIGNMENT_UID).update({ where: { id: assignment.id }, data }));
  }
  return true;
}
