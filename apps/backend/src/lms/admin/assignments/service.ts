/* Ported by intent from the EdBright Portal source (apps/backend/src/admin/pages/test-assignments and its assignment API); retargeted to the lms-* model (Phase 8, D-20). */
import type { Core, UID } from "@strapi/strapi";
import { studentTestKey } from "../../model/attempt";

const ASSIGNMENT = "api::lms-online-test-assignment.lms-online-test-assignment" as UID.ContentType;
const TEST = "api::lms-online-test.lms-online-test" as UID.ContentType;
const USER = "api::idambox-user.idambox-user" as UID.ContentType;
const CLASS = "api::lms-class.lms-class" as UID.ContentType;
const ENROLMENT = "api::lms-enrolment.lms-enrolment" as UID.ContentType;
const ATTEMPT = "api::lms-online-test-attempt.lms-online-test-attempt" as UID.ContentType;
export const DOCUMENT_ID = /^[a-z0-9]{24}$/;
export const MAX_ASSIGN_PER_REQUEST = 100;

type Row = { id: number; documentId: string; [key: string]: unknown };

export function assignmentFailure(status: 400 | 404 | 409, message: string): never {
  throw Object.assign(new Error(message), { status, expose: true, name: status === 409 ? "ConflictError" : status === 404 ? "NotFoundError" : "ValidationError" });
}

export type AssignmentPerson = { documentId: string; displayName: string; email: string | null };
export type AssignmentTest = { documentId: string; title: string; testType: "MODULE" | "ENTRANCE"; target: string };
/** Delivery bookkeeping only. Token hashes, expiry, the sender and the revoker never leave the server (T-08-20). */
export type AssignmentRow = {
  documentId: string; student: AssignmentPerson; test: AssignmentTest; assignedAt: string | null; sentAt: string | null; sendCount: number;
  revokedAt: string | null; attempt: "NONE" | "IN_PROGRESS" | "SUBMITTED";
};

function person(row: Row | null | undefined): AssignmentPerson {
  const name = typeof row?.displayName === "string" && row.displayName ? row.displayName : [row?.firstName, row?.lastName].filter(Boolean).join(" ");
  return { documentId: String(row?.documentId ?? ""), displayName: name || String(row?.username ?? ""), email: typeof row?.email === "string" ? row.email : null };
}

const testPopulate = { module: { populate: { lmsClass: true } }, subjectLevel: { populate: { subject: true, level: true } } };

function describeTest(row: Row): AssignmentTest {
  const module = row.module as Row | null, level = row.subjectLevel as Row | null;
  const target = row.testType === "MODULE"
    ? `${String((module?.lmsClass as Row | null)?.className ?? "Class")} · ${String(module?.title ?? "Module")}`
    : `${String((level?.subject as Row | null)?.name ?? "Subject")} · ${String((level?.level as Row | null)?.name ?? "Level")}`;
  return { documentId: row.documentId, title: String(row.title ?? ""), testType: row.testType === "ENTRANCE" ? "ENTRANCE" : "MODULE", target };
}

/** An exam link can only ever be used for an online test with a valid target, so nothing else can be assigned. */
async function assignableTest(host: Core.Strapi, testDocumentId: string): Promise<Row> {
  const test = await host.db.query(TEST).findOne({ where: { documentId: testDocumentId }, populate: testPopulate }) as Row | null;
  if (!test) return assignmentFailure(404, "Test not found.");
  const module = test.module as Row | null;
  const valid = test.deliveryMode === "ONLINE" && (test.testType === "MODULE"
    ? !!(module?.lmsClass as Row | null)?.documentId && !test.subjectLevel
    : test.testType === "ENTRANCE" && !module && !!(test.subjectLevel as Row | null)?.documentId);
  if (!valid) return assignmentFailure(409, "Only an online module or entrance test with a valid target can be assigned.");
  return test;
}

/** Module tests: the class roster. Entrance tests: Students provisioned from an approved enrolment. */
async function eligibleStudents(host: Core.Strapi, test: Row): Promise<Row[]> {
  if (test.testType === "MODULE") {
    const lmsClass = await host.db.query(CLASS).findOne({ where: { documentId: ((test.module as Row).lmsClass as Row).documentId },
      populate: { students: true } }) as Row | null;
    return (lmsClass?.students as Row[] | undefined) ?? [];
  }
  const enrolments = await host.db.query(ENROLMENT).findMany({ where: { enrolmentStatus: "APPROVED", provisionedUser: { id: { $notNull: true } } },
    populate: { provisionedUser: true } }) as Row[];
  const users = new Map<string, Row>();
  for (const enrolment of enrolments) { const user = enrolment.provisionedUser as Row | null; if (user?.documentId) users.set(user.documentId, user); }
  return [...users.values()];
}

async function attemptState(host: Core.Strapi, studentDocumentId: string, testDocumentId: string): Promise<AssignmentRow["attempt"]> {
  const attempt = await host.db.query(ATTEMPT).findOne({ where: { studentTestKey: studentTestKey(studentDocumentId, testDocumentId) }, select: ["attemptStatus"] }) as Row | null;
  return attempt?.attemptStatus === "SUBMITTED" ? "SUBMITTED" : attempt ? "IN_PROGRESS" : "NONE";
}

export async function listAssignments(host: Core.Strapi, filter: { testDocumentId?: string; studentDocumentId?: string }, page: number, pageSize: number) {
  const where = filter.testDocumentId ? { onlineTest: { documentId: filter.testDocumentId } } : { student: { documentId: filter.studentDocumentId } };
  const [rows, total] = await Promise.all([
    host.db.query(ASSIGNMENT).findMany({ where, orderBy: [{ assignedAt: "desc" }, { id: "desc" }], offset: (page - 1) * pageSize, limit: pageSize,
      populate: { student: true, onlineTest: { populate: testPopulate } } }) as Promise<Row[]>,
    host.db.query(ASSIGNMENT).count({ where }),
  ]);
  const data: AssignmentRow[] = [];
  for (const row of rows) {
    const student = row.student as Row | null, test = row.onlineTest as Row | null;
    if (!student || !test) continue;
    data.push({ documentId: row.documentId, student: person(student), test: describeTest(test), assignedAt: (row.assignedAt as string | null) ?? null,
      sentAt: (row.sentAt as string | null) ?? null, sendCount: Number(row.sendCount ?? 0), revokedAt: (row.revokedAt as string | null) ?? null,
      attempt: await attemptState(host, student.documentId, test.documentId) });
  }
  let context: { test: AssignmentTest; candidates: AssignmentPerson[] } | { student: AssignmentPerson } | null = null;
  if (filter.testDocumentId) {
    const test = await host.db.query(TEST).findOne({ where: { documentId: filter.testDocumentId }, populate: testPopulate }) as Row | null;
    if (!test) return assignmentFailure(404, "Test not found.");
    const assigned = new Set((await host.db.query(ASSIGNMENT).findMany({ where, populate: { student: { select: ["documentId"] } } }) as Row[])
      .map(row => (row.student as Row | null)?.documentId));
    let candidates: AssignmentPerson[] = [];
    try { candidates = (await eligibleStudents(host, await assignableTest(host, test.documentId))).filter(row => !assigned.has(row.documentId)).map(person); }
    catch (error) {
      // 08-REVIEW B-WR-08: only the expected refusal means "no candidates"; anything else is a real failure.
      const status = (error as { status?: unknown } | null)?.status;
      if (status !== 404 && status !== 409) throw error;
      candidates = [];
    }
    context = { test: describeTest(test), candidates: candidates.sort((a, b) => a.displayName.localeCompare(b.displayName)) };
  } else {
    const student = await host.db.query(USER).findOne({ where: { documentId: filter.studentDocumentId } }) as Row | null;
    if (!student) return assignmentFailure(404, "Student not found.");
    context = { student: person(student) };
  }
  return { data, pagination: { page, pageSize, total, hasMore: page * pageSize < total }, context };
}

/**
 * Assign one test to Students, all or nothing. Each assignment goes through the Document Service, so the derived
 * studentTestKey, server-owned delivery fields and immutability rules hold; an existing assignment is a conflict.
 */
export async function createAssignments(host: Core.Strapi, testDocumentId: string, studentDocumentIds: readonly string[]) {
  return host.db.transaction(async () => {
    const test = await assignableTest(host, testDocumentId);
    const eligible = new Set((await eligibleStudents(host, test)).map(row => row.documentId));
    for (const student of studentDocumentIds) {
      if (!eligible.has(student)) {
        assignmentFailure(409, test.testType === "MODULE" ? "Every Student must belong to the test's class." : "Every Student must come from an approved enrolment.");
      }
      if (await host.db.query(ASSIGNMENT).findOne({ where: { studentTestKey: studentTestKey(student, test.documentId) }, select: ["id"] })) {
        assignmentFailure(409, "A Student already has an assignment for this test.");
      }
    }
    const created: string[] = [];
    for (const student of studentDocumentIds) {
      const row = await host.documents(ASSIGNMENT).create({ data: { student, onlineTest: test.documentId } } as never) as { documentId: string };
      created.push(row.documentId);
    }
    return { created: created.length, assignmentDocumentIds: created };
  });
}
