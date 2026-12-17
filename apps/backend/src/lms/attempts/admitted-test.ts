import type { Core, UID } from "@strapi/strapi";
import type { Knex } from "knex";
import { recheckExamAdmission, type ExamRequestAdmission } from "../exam/admission";
import { strapiScopeReader } from "../scope/membership";
import { lockTestDefinitions } from "./definition-lock";

const USER = "api::idambox-user.idambox-user";
const CLASS = "api::lms-class.lms-class";
const MODULE = "api::lms-module.lms-module";
const TEST = "api::lms-online-test.lms-online-test";
const ASSIGNMENT = "api::lms-online-test-assignment.lms-online-test-assignment";
export type Row = { id: number; documentId: string; [key: string]: unknown };
export const testChain = { module: { populate: { lmsClass: true } }, subjectLevel: true };
export const relation = (row: Row | null, field: string) => row?.[field] as Row | null | undefined;
export const valid = (row: Row | null | undefined): row is Row => !!row && /^[a-z0-9]{24}$/.test(row.documentId);
export const denied = (): never => {
  throw Object.assign(new Error("LMS record access is denied."), { status: 403, name: "ForbiddenError", expose: true });
};

export async function lockRow(host: Core.Strapi, trx: Knex.Transaction, uid: UID.ContentType, row: Row) {
  const table = host.db.metadata.get(uid).tableName;
  if (host.db.dialect.client === "postgres") {
    const lock = trx(table).where({ id: row.id }).first("id");
    if (uid === USER) lock.forNoKeyUpdate();
    else lock.forUpdate();
    await lock;
  } else await trx(table).where({ id: row.id }).update({ id: trx.ref("id") });
}

export async function lockLinks(host: Core.Strapi, trx: Knex.Transaction, uid: UID.ContentType, row: Row, field: string) {
  if (host.db.dialect.client !== "postgres") return;
  const join = (host.db.metadata.get(uid).attributes[field] as {
    joinTable?: { name: string; joinColumn: { name: string } };
  }).joinTable;
  if (!join) throw new Error("LMS_ATTEMPT_RELATION_METADATA_MISSING");
  await trx(join.name).where(join.joinColumn.name, row.id).forUpdate().select("*");
}

/**
 * Lock what decides whether the caller may work on a test (the caller, the test, its class and module or its assignment),
 * then read it again and refuse if it changed. Starting, saving and submitting an attempt all begin with it, in one lock
 * order, inside the transaction that writes the attempt.
 */
export async function lockAdmittedTest(host: Core.Strapi, trx: Knex.Transaction,
  { caller, testId, exam }: { caller: string; testId: string; exam?: ExamRequestAdmission }) {
  // Its own reader, built here, so the user-write check can see that it only reads.
  const reader = strapiScopeReader(host);
  // Reserve SQLite's writer before deciding reads. PostgreSQL serializes attempt writes on the owner row.
  if (host.db.dialect.client === "sqlite") {
    const table = host.db.metadata.get(USER).tableName;
    await trx(table).where({ document_id: caller }).update({ id: trx.ref("id") });
  }
  const user = await reader.find(USER, caller);
  if (!valid(user)) return denied();
  await lockRow(host, trx, USER, user);
  const initial = await reader.find(TEST, testId, testChain);
  if (!valid(initial)) return denied();
  const module = relation(initial, "module"), lmsClass = relation(module ?? null, "lmsClass");
  if (initial.testType === "MODULE") {
    if (!valid(module) || !valid(lmsClass) || initial.subjectLevel) return denied();
    await lockRow(host, trx, CLASS, lmsClass);
    await lockRow(host, trx, MODULE, module);
    await lockLinks(host, trx, CLASS, lmsClass, "students");
    await lockLinks(host, trx, MODULE, module, "lmsClass");
  } else if (initial.testType !== "ENTRANCE" || module || !valid(relation(initial, "subjectLevel"))) return denied();
  await lockTestDefinitions(host, trx, [initial.id]);
  await lockLinks(host, trx, TEST, initial, "module");
  await lockLinks(host, trx, TEST, initial, "subjectLevel");
  if (initial.testType === "ENTRANCE" && !exam) {
    const assignment = await reader.findFirst(ASSIGNMENT, { student: { documentId: caller }, onlineTest: { documentId: testId }, revokedAt: { $null: true } });
    if (!valid(assignment)) return denied();
    await lockRow(host, trx, ASSIGNMENT, assignment);
    await lockLinks(host, trx, ASSIGNMENT, assignment, "student");
    await lockLinks(host, trx, ASSIGNMENT, assignment, "onlineTest");
  }
  // Every mutable parent and membership is read again after all lock waits.
  const current = await reader.find(TEST, testId, testChain);
  const currentModule = relation(current, "module");
  if (!current || current.testType !== initial.testType
    || (currentModule?.documentId ?? null) !== (module?.documentId ?? null)
    || (relation(currentModule ?? null, "lmsClass")?.documentId ?? null) !== (lmsClass?.documentId ?? null)
    || (relation(current, "subjectLevel")?.documentId ?? null) !== (relation(initial, "subjectLevel")?.documentId ?? null)) return denied();
  const examBinding = exam ? await recheckExamAdmission(host, trx, exam, caller, testId) : null;
  // Read membership through the transaction-bound query API: the shared resolver reads link tables on a
  // separate connection, which a single-connection SQLite pool cannot provide while this transaction is open.
  const member = lmsClass ? await host.db.query(CLASS).findOne({
    where: { documentId: lmsClass.documentId, students: { documentId: caller } }, select: ["documentId"] }) : null;
  const assigned = initial.testType === "ENTRANCE" ? await reader.findFirst(ASSIGNMENT, {
    student: { documentId: caller }, onlineTest: { documentId: testId }, revokedAt: { $null: true } }) : null;
  if (!examBinding && (initial.testType === "MODULE" ? !member : !valid(assigned))) return denied();
  const membership = { userDocumentId: caller, studentClassIds: new Set((member || examBinding) && lmsClass ? [lmsClass.documentId] : []),
    tutorClassIds: new Set<string>(), entranceTestIds: new Set(assigned || examBinding ? [testId] : []), childStudentIds: new Set<string>() };
  return { current, membership, examBinding };
}
