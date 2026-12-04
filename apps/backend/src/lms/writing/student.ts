import type { Core, UID } from "@strapi/strapi";
import type { Knex } from "knex";
import type { AcademicContext } from "../http/academic";
import { validateLmsInput } from "../http/schemas";
import { lmsScopeDecision } from "../../policies/lms-record-scope";
import { appendLmsEvent } from "../audit/event-log";
import { strapiScopeReader } from "../scope/membership";
import { lmsOperationDescriptor } from "../scope/operations";
import { decideLmsScope } from "../scope/predicates";
import { projectForCaller } from "../scope/projection";

const USER = "api::idambox-user.idambox-user";
const CLASS = "api::lms-class.lms-class";
const MODULE = "api::lms-module.lms-module";
const HOMEWORK = "api::lms-writing-homework.lms-writing-homework";
const SUBMISSION = "api::lms-writing-submission.lms-writing-submission";
type Row = { id: number; documentId: string; [key: string]: unknown };
type Action = "create" | "update" | "submit";
const chainPopulate = { module: { populate: { lmsClass: true } } };
const submissionPopulate = { student: true, writingHomework: { populate: {
  ...chainPopulate, promptImage: true, criteria: { populate: { tiers: true } },
} } };
const denied = (): never => {
  throw Object.assign(new Error("LMS record access is denied."), { status: 403, name: "ForbiddenError", expose: true });
};
const relation = (row: Row | null, field: string) => row?.[field] as Row | null | undefined;
const validRow = (row: Row | null | undefined): row is Row => !!row && /^[a-z0-9]{24}$/.test(row.documentId);

/** Lock rows in owner/parent/child order before the deciding reads, matching parent-side relation writes. */
async function lockRow(host: Core.Strapi, trx: Knex.Transaction, uid: string, row: Row) {
  const table = host.db.metadata.get(uid as UID.ContentType).tableName;
  if (host.db.dialect.client === "postgres") {
    const lock = trx(table).where({ id: row.id }).first("id");
    if (uid === USER) lock.forNoKeyUpdate();
    else lock.forUpdate();
    await lock;
  } else {
    // Reserve SQLite's writer before any deciding read without changing any stored value or timestamp.
    await trx(table).where({ id: row.id }).update({ id: trx.ref("id") });
  }
}

/** Relation-only database writes may skip the entity UPDATE; lock their existing link rows as well. */
async function lockLinks(host: Core.Strapi, trx: Knex.Transaction, uid: string, row: Row, attribute: string) {
  if (host.db.dialect.client !== "postgres") return;
  const metadata = host.db.metadata.get(uid as UID.ContentType).attributes[attribute] as {
    joinTable?: { name: string; joinColumn: { name: string } };
  };
  const join = metadata.joinTable;
  if (!join) throw new Error("LMS_WRITING_RELATION_METADATA_MISSING");
  await trx(join.name).where(join.joinColumn.name, row.id).forUpdate().select("*");
}

/** Three admitted Student mutations. No request field supplies ownership, lifecycle or release authority. */
export async function serveStudentWriting(host: Core.Strapi, ctx: AcademicContext, action: Action) {
  const params = ctx.params && Object.fromEntries(Object.entries(ctx.params).filter(([key]) => !/^\d+$/.test(key)));
  const input = validateLmsInput(`lms/${action}-writing-submission`, {
    params, query: ctx.query, querystring: ctx.querystring, body: ctx.request?.body,
  });
  const operation = `${action === "update" ? "PUT" : "POST"}:/api/v1/lms/writing_submissions${action === "create" ? ""
    : `/{submissionId}${action === "submit" ? "/submit" : ""}`}`;
  const admitted = lmsScopeDecision(ctx.state);
  if (!admitted || admitted.operation !== operation || !admitted.projection || !admitted.branches.includes("student")) return denied();
  const caller = admitted.projection.decision.callerDocumentId;
  const data = (input.body as { data: { homeworkId?: string; submissionText?: string } }).data;
  const submissionId = admitted.params.submissionId;
  const reader = strapiScopeReader(host);

  return host.db.transaction(async ({ trx }: { trx: Knex.Transaction }) => {
    if (host.db.dialect.client === "sqlite") {
      const table = host.db.metadata.get(USER).tableName;
      await trx(table).where({ document_id: caller }).update({ id: trx.ref("id") });
    }
    const user = await reader.find(USER, caller);
    if (!validRow(user)) return denied();
    await lockRow(host, trx, USER, user);
    const initial = action === "create" ? null : await reader.find(SUBMISSION, submissionId, submissionPopulate);
    if (action !== "create" && (!validRow(initial) || relation(initial, "student")?.documentId !== caller)) return denied();
    const homeworkId = action === "create" ? data.homeworkId! : relation(initial, "writingHomework")?.documentId;
    if (!homeworkId) return denied();
    const homework = await reader.find(HOMEWORK, homeworkId, chainPopulate);
    const module = relation(homework, "module"), lmsClass = relation(module ?? null, "lmsClass");
    if (!validRow(homework) || !validRow(module) || !validRow(lmsClass)) return denied();
    await lockRow(host, trx, CLASS, lmsClass);
    await lockRow(host, trx, MODULE, module);
    await lockRow(host, trx, HOMEWORK, homework);
    if (initial) await lockRow(host, trx, SUBMISSION, initial);
    await lockLinks(host, trx, CLASS, lmsClass, "students");
    await lockLinks(host, trx, MODULE, module, "lmsClass");
    await lockLinks(host, trx, HOMEWORK, homework, "module");
    if (initial) {
      await lockLinks(host, trx, SUBMISSION, initial, "student");
      await lockLinks(host, trx, SUBMISSION, initial, "writingHomework");
    }
    // Re-read the entire chain after all waits; a moved parent never inherits the old class's permission.
    const currentHomework = await reader.find(HOMEWORK, homeworkId, chainPopulate);
    const currentModule = relation(currentHomework, "module");
    if (currentModule?.documentId !== module.documentId || relation(currentModule, "lmsClass")?.documentId !== lmsClass.documentId) return denied();
    const member = await host.db.query(CLASS).findOne({ where: { documentId: lmsClass.documentId, students: { documentId: caller } } });
    if (!member) return denied();
    const current = initial ? await reader.find(SUBMISSION, initial.documentId, submissionPopulate) : null;
    if (initial && (!current || relation(current, "student")?.documentId !== caller
      || relation(current, "writingHomework")?.documentId !== homeworkId)) return denied();
    const outcome = await decideLmsScope(lmsOperationDescriptor(operation)!, ["student"], {
      membership: { userDocumentId: caller, studentClassIds: new Set([lmsClass.documentId]), tutorClassIds: new Set(), entranceTestIds: new Set(), childStudentIds: new Set() },
      reader, params: admitted.params, body: data, now: new Date(),
    });
    if (!outcome) return denied();
    const project = (row: Row) => ({ data: projectForCaller("writing-submission", row, { branches: ["student"], callerDocumentId: caller }) });
    // Completed retry returns the original stored result, without a write or another audit append.
    if (action === "submit" && current?.submissionStatus === "SUBMITTED") return project(current);
    const documents = host.documents(SUBMISSION);
    let targetId: string;
    if (action === "create") {
      const created = await documents.create({ data: { student: caller, writingHomework: homeworkId,
        submissionText: data.submissionText ?? "", submissionStatus: "DRAFT", published: false } });
      targetId = created.documentId;
    } else {
      if (!current || current.submissionStatus !== "DRAFT") return denied();
      targetId = current.documentId;
      const submittedAt = new Date().toISOString();
      await documents.update({ documentId: targetId, data: action === "update" ? { submissionText: data.submissionText! }
        : { submissionStatus: "SUBMITTED", submittedAt } });
      if (action === "submit") await appendLmsEvent(host, {
        eventType: "SUBMITTED", occurredAt: submittedAt, userDocumentId: caller, actorDocumentId: caller, actorRole: "Student",
        sourceType: "writing-submission", sourceId: current.id, sourceDocumentId: targetId,
        dedupeKey: `writing-submission:${targetId}:SUBMITTED`, payload: { submissionStatus: "SUBMITTED" },
      });
    }
    const persisted = await reader.find(SUBMISSION, targetId, submissionPopulate);
    if (!persisted) return denied();
    return project(persisted);
  });
}
