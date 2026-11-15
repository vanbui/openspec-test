import { recheckExamAdmission, type ExamRequestAdmission } from "../exam/admission";
import { examFailure, expireExamToken } from "../exam/token-service";
import type { Core, UID } from "@strapi/strapi";
import type { Knex } from "knex";
import { gradeAnswers, type GradeableQuestion } from "@idambox/online-test-grading";
import type { AcademicContext } from "../http/academic";
import { validateLmsInput } from "../http/schemas";
import { lmsScopeDecision } from "../../policies/lms-record-scope";
import { resolveLmsMembership, strapiScopeReader } from "../scope/membership";
import { lmsOperationDescriptor } from "../scope/operations";
import { decideLmsScope } from "../scope/predicates";
import { projectForCaller } from "../scope/projection";
import { appendLmsEvent } from "../audit/event-log";
import { lockTestDefinitions } from "./definition-lock";

const USER = "api::idambox-user.idambox-user";
const CLASS = "api::lms-class.lms-class";
const MODULE = "api::lms-module.lms-module";
const TEST = "api::lms-online-test.lms-online-test";
const ATTEMPT = "api::lms-online-test-attempt.lms-online-test-attempt";
const ANSWER = "api::lms-online-test-answer.lms-online-test-answer";
const ASSIGNMENT = "api::lms-online-test-assignment.lms-online-test-assignment";
const SUBMIT = "POST:/api/v1/lms/online_tests/{testId}/attempts/{attemptId}/submit";
type Row = { id: number; documentId: string; [key: string]: unknown };
const chain = { module: { populate: { lmsClass: true } }, subjectLevel: true };
const attemptPopulate = { student: true, onlineTest: true, answers: { populate: { question: true } } };
const relation = (row: Row | null, field: string) => row?.[field] as Row | null | undefined;
const valid = (row: Row | null | undefined): row is Row => !!row && /^[a-z0-9]{24}$/.test(row.documentId);
const denied = (): never => {
  throw Object.assign(new Error("LMS record access is denied."), { status: 403, name: "ForbiddenError", expose: true });
};

async function lockRow(host: Core.Strapi, trx: Knex.Transaction, uid: UID.ContentType, row: Row) {
  const table = host.db.metadata.get(uid).tableName;
  if (host.db.dialect.client === "postgres") {
    const lock = trx(table).where({ id: row.id }).first("id");
    if (uid === USER) lock.forNoKeyUpdate();
    else lock.forUpdate();
    await lock;
  } else await trx(table).where({ id: row.id }).update({ id: trx.ref("id") });
}

async function lockLinks(host: Core.Strapi, trx: Knex.Transaction, uid: UID.ContentType, row: Row, field: string) {
  if (host.db.dialect.client !== "postgres") return;
  const join = (host.db.metadata.get(uid).attributes[field] as {
    joinTable?: { name: string; joinColumn: { name: string } };
  }).joinTable;
  if (!join) throw new Error("LMS_ATTEMPT_RELATION_METADATA_MISSING");
  await trx(join.name).where(join.joinColumn.name, row.id).forUpdate().select("*");
}

/** Submit only the last accepted selections against the persistently frozen definition. */
export async function submitOnlineTestAttempt(host: Core.Strapi, ctx: AcademicContext, exam?: ExamRequestAdmission) {
  const params = ctx.params && Object.fromEntries(Object.entries(ctx.params).filter(([key]) => !/^\d+$/.test(key)));
  const input = validateLmsInput("lms/submit-online-test-attempt", {
    params, query: ctx.query, querystring: ctx.querystring, body: ctx.request?.body,
  });
  if (exam && (exam.operation !== "submit-exam-attempt" || params?.testId !== exam.testDocumentId)) return examFailure(404);
  const admitted = exam ? { operation: SUBMIT, params: params as Record<string, string>, branches: ["student"],
    projection: { decision: { callerDocumentId: exam.studentDocumentId } } } : lmsScopeDecision(ctx.state);
  if (!admitted || admitted.operation !== SUBMIT || !admitted.projection || !admitted.branches.includes("student")) return denied();
  const caller = admitted.projection.decision.callerDocumentId;
  const reader = strapiScopeReader(host);
  return host.db.transaction(async ({ trx }: { trx: Knex.Transaction }) => {
    // Reserve SQLite's writer before deciding reads. PostgreSQL serializes attempt writes on the owner row.
    if (host.db.dialect.client === "sqlite") {
      const table = host.db.metadata.get(USER).tableName;
      await trx(table).where({ document_id: caller }).update({ id: trx.ref("id") });
    }
    const user = await reader.find(USER, caller);
    if (!valid(user)) return denied();
    await lockRow(host, trx, USER, user);
    const { testId, attemptId } = admitted.params;
    const initial = await reader.find(TEST, testId, chain);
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
    const current = await reader.find(TEST, testId, chain);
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
      tutorClassIds: new Set<string>(), entranceTestIds: new Set(assigned || examBinding ? [testId] : []) };
    const initialAttempt = await reader.find(ATTEMPT, attemptId, attemptPopulate);
    if (!valid(initialAttempt)) return denied();
    await lockRow(host, trx, ATTEMPT, initialAttempt);
    await lockLinks(host, trx, ATTEMPT, initialAttempt, "student");
    await lockLinks(host, trx, ATTEMPT, initialAttempt, "onlineTest");
    if (exam) await recheckExamAdmission(host, trx, exam, caller, testId);
    const attempt = await reader.find(ATTEMPT, attemptId, attemptPopulate);
    if (!attempt || relation(attempt, "student")?.documentId !== caller || relation(attempt, "onlineTest")?.documentId !== testId
      || attempt.attemptSource !== "ONLINE" || current.deliveryMode !== "ONLINE") return denied();
    const now = new Date();
    const scope = await decideLmsScope(lmsOperationDescriptor(SUBMIT)!, ["student"], {
      membership, reader, params: { testId, attemptId }, body: (input.body as { data: Record<string, unknown> }).data, now,
    });
    if (!scope) return denied();
    const project = (row: Row) => ({ data: projectForCaller("online-test-attempt",
      { ...row, score: Number(row.score) }, { branches: ["student"], callerDocumentId: caller }) });
    if (attempt.attemptStatus === "SUBMITTED") return project(attempt);
    if (attempt.attemptStatus !== "IN_PROGRESS" || !Number.isFinite(Date.parse(String(attempt.startedAt)))) return denied();
    // The definition lock also protects component option order and correctness. Numeric IDs stay internal.
    const definition = await reader.find(TEST, testId, { questions: {
      orderBy: [{ order: "asc" }, { documentId: "asc" }], populate: { options: true, knowledgePoints: true },
    } });
    if (!definition || !Array.isArray(definition.questions)) return denied();
    const questions = definition.questions as (Row & GradeableQuestion)[];
    const accepted = (attempt.answers ?? []) as Row[];
    const byQuestion = new Map<number, Row>();
    const selections = new Map<number, number[]>();
    for (const answer of accepted) {
      const question = relation(answer, "question");
      if (!question || !questions.some(row => row.id === question.id) || byQuestion.has(question.id)
        || !Array.isArray(answer.selectedOptionIndices)) return denied();
      byQuestion.set(question.id, answer);
      selections.set(question.id, answer.selectedOptionIndices as number[]);
    }
    const grading = gradeAnswers(questions.map(question => ({ id: question.id, points: question.points,
      options: question.options.map(option => ({ text: option.text, isCorrect: option.isCorrect })),
      knowledgePoints: question.knowledgePoints?.map(point => ({ id: point.id })),
    })), selections);
    for (const graded of grading.answers) {
      const question = questions.find(row => row.id === graded.questionId)!;
      const data = { selectedOptionIndices: graded.selectedOptionIndices, selectedOptionTexts: graded.selectedOptionTexts,
        correctOptionIndices: graded.correctOptionIndices, correctOptionTexts: graded.correctOptionTexts,
        isCorrect: graded.isCorrect, pointsAwarded: graded.pointsAwarded,
        // Relations are written by public documentId; the numeric grading ids never leave this function.
        knowledgePoints: graded.knowledgePointIds.map(id => (question.knowledgePoints as unknown as Row[]).find(point => point.id === id)!.documentId) };
      const prior = byQuestion.get(graded.questionId);
      if (prior) await host.documents(ANSWER).update({ documentId: prior.documentId, data });
      else await host.documents(ANSWER).create({ data: { ...data, attempt: attemptId, question: question.documentId } });
    }
    const submittedAt = now.toISOString();
    const elapsed = Math.max(0, Math.floor((now.getTime() - Date.parse(String(attempt.startedAt))) / 1000));
    const elapsedSeconds = typeof current.durationSeconds === "number" ? Math.min(elapsed, current.durationSeconds) : elapsed;
    await host.documents(ATTEMPT).update({ documentId: attemptId, data: {
      score: grading.score, attemptStatus: "SUBMITTED", submittedAt, elapsedSeconds,
    } });
    await appendLmsEvent(host, {
      eventType: "SUBMITTED", occurredAt: submittedAt, userDocumentId: caller, actorDocumentId: caller, actorRole: "Student",
      sourceType: "online-test-attempt", sourceId: attempt.id, sourceDocumentId: attemptId,
      dedupeKey: `online-test-attempt:${attemptId}:SUBMITTED`, payload: { attemptStatus: "SUBMITTED", score: grading.score },
    });
    if (examBinding && exam) await expireExamToken(host, trx, examBinding.assignment.id, exam.tokenId, now);
    const persisted = await reader.find(ATTEMPT, attemptId, attemptPopulate);
    if (!persisted) return denied();
    return project(persisted);
  });
}

/** Read operations recheck current scope without reserving a database writer. */
export async function readOnlineTestOutcome(host: Core.Strapi, ctx: AcademicContext, action: "get-online-test-result" | "preview-online-test") {
  const preview = action === "preview-online-test";
  const operation = `GET:/api/v1/lms/online_tests/{testId}/${preview ? "preview" : "result"}`;
  const params = ctx.params && Object.fromEntries(Object.entries(ctx.params).filter(([key]) => !/^\d+$/.test(key)));
  const rawBody = ctx.request?.body;
  const body = rawBody && typeof rawBody === "object" && !Array.isArray(rawBody) && Object.keys(rawBody).length === 0 ? undefined : rawBody;
  validateLmsInput(`lms/${action}`, { params, query: ctx.query, querystring: ctx.querystring, body });
  const admitted = lmsScopeDecision(ctx.state);
  const branch = preview ? "tutor" : "student";
  if (!admitted || admitted.operation !== operation || !admitted.projection || !admitted.branches.includes(branch)) return denied();
  const caller = admitted.projection.decision.callerDocumentId;
  const reader = strapiScopeReader(host);
  const membership = await resolveLmsMembership(host, { documentId: caller });
  const scope = await decideLmsScope(lmsOperationDescriptor(operation)!, [branch], {
    membership, reader, params: admitted.params, body: null, now: new Date(),
  });
  if (!scope) return denied();
  const testId = admitted.params.testId;
  const decision = { branches: [branch] as ("student" | "tutor")[], callerDocumentId: caller };
  if (preview) {
    const test = await reader.find(TEST, testId, { ...chain, passages: { populate: { images: true } },
      questions: { orderBy: [{ order: "asc" }, { documentId: "asc" }], populate: {
        images: true, passage: { populate: { images: true } }, options: { populate: { image: true } },
      } },
    });
    const module = relation(test, "module"), lmsClass = relation(module ?? null, "lmsClass");
    if (!test || test.testType !== "MODULE" || test.subjectLevel || !valid(module) || !valid(lmsClass)
      || !membership.tutorClassIds.has(lmsClass.documentId)) return denied();
    return { data: projectForCaller("online-test-preview", test, decision) };
  }
  const attempt = await reader.findFirst(ATTEMPT, {
    student: { documentId: caller }, onlineTest: { documentId: testId }, attemptStatus: "SUBMITTED",
  }, { student: true, onlineTest: true, answers: {
    orderBy: [{ documentId: "asc" }], populate: { question: { populate: { onlineTest: true } }, knowledgePoints: true },
  } });
  if (!attempt || attempt.attemptStatus !== "SUBMITTED" || relation(attempt, "student")?.documentId !== caller
    || relation(attempt, "onlineTest")?.documentId !== testId) return denied();
  for (const answer of (attempt.answers ?? []) as Row[]) {
    const question = relation(answer, "question");
    if (!valid(question) || relation(question, "onlineTest")?.documentId !== testId) return denied();
  }
  return { data: projectForCaller("online-test-result", { ...attempt, score: Number(attempt.score) }, decision) };
}
