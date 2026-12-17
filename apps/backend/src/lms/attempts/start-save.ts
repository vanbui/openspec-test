import { recheckExamAdmission, redeemExamAdmission, type ExamRequestAdmission } from "../exam/admission";
import { examFailure } from "../exam/token-service";
import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";
import type { AcademicContext } from "../http/academic";
import { lmsStableOrder, validateLmsInput } from "../http/schemas";
import { lmsScopeDecision } from "../../policies/lms-record-scope";
import { composeLmsFilter } from "../scope/filters";
import { resolveLmsMembership, strapiScopeReader } from "../scope/membership";
import { lmsOperationDescriptor } from "../scope/operations";
import { decideLmsScope } from "../scope/predicates";
import { projectForCaller } from "../scope/projection";
import { studentTestKey } from "../model/attempt";
import { denied, lockAdmittedTest, lockRow, relation, testChain, valid, type Row } from "./admitted-test";

const TEST = "api::lms-online-test.lms-online-test";
const ATTEMPT = "api::lms-online-test-attempt.lms-online-test-attempt";
const ANSWER = "api::lms-online-test-answer.lms-online-test-answer";
const QUESTION = "api::lms-online-test-question.lms-online-test-question";
const LIST = "GET:/api/v1/lms/online_tests";
const START = "POST:/api/v1/lms/online_tests/{testId}/attempts";
const SAVE = "PUT:/api/v1/lms/online_tests/{testId}/attempts/{attemptId}";
const playerPopulate = {
  ...testChain, passages: { populate: { images: true } },
  questions: { orderBy: [{ order: "asc" }, { documentId: "asc" }], populate: {
    images: true, passage: { populate: { images: true } }, options: { populate: { image: true } },
  } },
};
const attemptPopulate = { student: true, onlineTest: true, answers: { populate: { question: true } } };
const completed = (): never => {
  throw Object.assign(new Error("This test attempt is already submitted."), { status: 409, name: "ConflictError", expose: true });
};

const unavailable = (): never => {
  throw Object.assign(new Error("Test state is unavailable."), { status: 503, name: "ServiceUnavailableError", expose: true });
};
const instant = (value: unknown) => {
  const parsed = value instanceof Date ? value.getTime() : typeof value === "string" ? Date.parse(value) : Number.NaN;
  return Number.isFinite(parsed) ? new Date(parsed) : null;
};

export type LmsOwnTestState =
  | { state: "NOT_STARTED" | "MISSED" }
  | { state: "IN_PROGRESS"; attemptId: string }
  | { state: "SUBMITTED"; attemptId: string; score: number | null; submittedAt: string | null };

/**
 * The caller's own state for one admitted test: SUBMITTED, then IN_PROGRESS; with no attempt, MISSED only when a
 * valid endDate is strictly before the cutoff (never from dueDate), otherwise NOT_STARTED. An expired in-progress
 * attempt stays IN_PROGRESS. More than one own attempt, or an unknown status, is corrupt and fails closed.
 */
export function ownTestState(test: Row, attempts: readonly Row[], cutoff: Date): LmsOwnTestState {
  if (attempts.length > 1) return unavailable();
  const [attempt] = attempts;
  if (attempt) {
    if (!valid(attempt)) return unavailable();
    if (attempt.attemptStatus === "SUBMITTED") {
      const score = typeof attempt.score === "number" && Number.isFinite(attempt.score) && attempt.score >= 0 && attempt.score <= 100 ? attempt.score : null;
      const submittedAt = instant(attempt.submittedAt);
      return { state: "SUBMITTED", attemptId: attempt.documentId, score, submittedAt: submittedAt ? submittedAt.toISOString() : null };
    }
    if (attempt.attemptStatus === "IN_PROGRESS") return { state: "IN_PROGRESS", attemptId: attempt.documentId };
    return unavailable();
  }
  const end = instant(test.endDate);
  return { state: end && end.getTime() < cutoff.getTime() ? "MISSED" : "NOT_STARTED" };
}

/** Approved player operations; every projection stays in the Student branch. */
export async function serveOnlineTests(host: Core.Strapi, ctx: AcademicContext, action: "list-online-tests" | "start-online-test-attempt" | "save-online-test-attempt", exam?: ExamRequestAdmission) {
  const listing = action === "list-online-tests";
  const saving = action === "save-online-test-attempt";
  const rawBody = ctx.request?.body;
  const body = listing && rawBody && typeof rawBody === "object" && !Array.isArray(rawBody)
    && Object.keys(rawBody).length === 0 ? undefined : rawBody;
  const params = ctx.params && Object.fromEntries(Object.entries(ctx.params).filter(([key]) => !/^\d+$/.test(key)));
  const input = validateLmsInput(`lms/${action}`, { params, query: ctx.query, querystring: ctx.querystring, body });
  const operation = listing ? LIST : saving ? SAVE : START;
  if (exam && (listing || exam.operation !== (saving ? "save-exam-attempt" : "start-exam-attempt")
    || params?.testId !== exam.testDocumentId)) return examFailure(404);
  const admitted = exam ? { operation, params: params as Record<string, string>, branches: ["student"],
    projection: { decision: { callerDocumentId: exam.studentDocumentId } } } : lmsScopeDecision(ctx.state);
  if (!admitted || admitted.operation !== operation || !admitted.projection || !admitted.branches.includes("student")) return denied();
  const caller = admitted.projection.decision.callerDocumentId;
  const decision = { branches: ["student"] as const, callerDocumentId: caller };
  const reader = strapiScopeReader(host);
  if (listing) {
    const membership = await resolveLmsMembership(host, { documentId: caller });
    // One server cutoff decides both the admitted collection and every row's MISSED boundary.
    const cutoff = new Date();
    const scope = await decideLmsScope(lmsOperationDescriptor(LIST)!, ["student"], { membership, reader, params: {}, body: null, now: cutoff });
    if (!scope?.filter) return denied();
    const where = composeLmsFilter(scope.filter);
    const { page, pageSize } = input.query as { page: number; pageSize: number };
    const query = host.db.query(TEST);
    const total = await query.count({ where });
    const offset = (page - 1) * pageSize;
    const rows = Number.isSafeInteger(offset) && offset < total
      ? await query.findMany({ where, populate: playerPopulate, orderBy: lmsStableOrder(), offset, limit: pageSize }) as Row[] : [];
    // Join only the admitted page's tests to the caller's own attempts (approved Phase 16 item 1); a read never writes.
    const ids = rows.map(row => row.documentId);
    const attempts = ids.length ? await host.db.query(ATTEMPT).findMany({
      where: { student: { documentId: caller }, onlineTest: { documentId: { $in: ids } } },
      populate: { student: true, onlineTest: true } }) as Row[] : [];
    return { data: rows.map(row => ({ ...projectForCaller("online-test-player", row, decision),
      ownAttempt: ownTestState(row, attempts.filter(attempt => relation(attempt, "onlineTest")?.documentId === row.documentId
        && relation(attempt, "student")?.documentId === caller), cutoff) })),
      meta: { pagination: { page, pageSize, pageCount: Math.ceil(total / pageSize), total } } };
  }

  return host.db.transaction(async ({ trx }: { trx: Knex.Transaction }) => {
    const testId = admitted.params.testId;
    const { current, membership } = await lockAdmittedTest(host, trx, { caller, testId, exam });
    if (saving) {
      const attemptId = admitted.params.attemptId;
      const initialAttempt = await reader.find(ATTEMPT, attemptId, attemptPopulate);
      if (!valid(initialAttempt)) return denied();
      await lockRow(host, trx, ATTEMPT, initialAttempt);
      if (exam) await recheckExamAdmission(host, trx, exam, caller, testId);
      const attempt = await reader.find(ATTEMPT, attemptId, attemptPopulate);
      if (!attempt || relation(attempt, "student")?.documentId !== caller || relation(attempt, "onlineTest")?.documentId !== testId
        || attempt.attemptSource !== "ONLINE" || current.deliveryMode !== "ONLINE") return denied();
      if (attempt.attemptStatus === "SUBMITTED") return completed();
      const now = new Date();
      const data = (input.body as { data: { answers: { questionId: string; selectedOptionIndices: number[] }[] } }).data;
      const scope = await decideLmsScope(lmsOperationDescriptor(SAVE)!, ["student"], {
        membership, reader, params: { testId, attemptId }, body: data, now,
      });
      if (!scope || !Number.isFinite(Date.parse(String(attempt.startedAt)))) return denied();
      const elapsedMilliseconds = Math.max(0, now.getTime() - Date.parse(String(attempt.startedAt)));
      const duration = current.durationSeconds;
      if (typeof duration === "number" && elapsedMilliseconds > duration * 1000) {
        throw Object.assign(new Error("This test attempt has expired."), { status: 409, name: "ConflictError", expose: true });
      }
      const elapsed = Math.floor(elapsedMilliseconds / 1000);
      const elapsedSeconds = typeof duration === "number" ? Math.min(elapsed, duration) : elapsed;
      const answers = data.answers;
      const seen = new Set<string>();
      const replacements = [];
      for (const answer of answers) {
        if (seen.has(answer.questionId)) return denied();
        seen.add(answer.questionId);
        const question = await reader.find(QUESTION, answer.questionId, { onlineTest: true, options: true });
        if (!question || relation(question, "onlineTest")?.documentId !== testId || !Array.isArray(question.options)) return denied();
        const options = question.options as { text: string }[];
        if (answer.selectedOptionIndices.some(index => index >= options.length)) return denied();
        replacements.push({ attempt: attemptId, question: answer.questionId,
          selectedOptionIndices: answer.selectedOptionIndices,
          selectedOptionTexts: answer.selectedOptionIndices.map(index => options[index].text) });
      }
      // Validate the entire replacement before deleting anything; all writes share the attempt transaction.
      for (const answer of (attempt.answers ?? []) as Row[]) {
        await host.documents(ANSWER).delete({ documentId: answer.documentId });
      }
      for (const data of replacements) await host.documents(ANSWER).create({ data });
      await host.documents(ATTEMPT).update({ documentId: attemptId, data: { elapsedSeconds, lastResumedAt: now.toISOString() } });
      const persisted = await reader.find(ATTEMPT, attemptId, attemptPopulate);
      if (!persisted) return denied();
      return { data: projectForCaller("online-test-attempt", persisted, decision) };
    }
    const now = new Date();
    const scope = await decideLmsScope(lmsOperationDescriptor(START)!, ["student"], {
      membership, reader, params: { testId }, body: {}, now,
    });
    if (!scope || current.deliveryMode !== "ONLINE") return denied();
    const key = studentTestKey(caller, testId);
    const existing = await reader.findFirst(ATTEMPT, { studentTestKey: key }, attemptPopulate);
    let targetId: string;
    if (existing) {
      await lockRow(host, trx, ATTEMPT, existing);
      if (exam) await recheckExamAdmission(host, trx, exam, caller, testId);
      const attempt = await reader.find(ATTEMPT, existing.documentId, attemptPopulate);
      if (!attempt || relation(attempt, "student")?.documentId !== caller || relation(attempt, "onlineTest")?.documentId !== testId
        || attempt.attemptSource !== "ONLINE") return denied();
      if (attempt.attemptStatus === "SUBMITTED") return completed();
      if (attempt.attemptStatus !== "IN_PROGRESS" || !Number.isFinite(Date.parse(String(attempt.startedAt)))) return denied();
      const elapsed = Math.max(0, Math.floor((now.getTime() - Date.parse(String(attempt.startedAt))) / 1000));
      const elapsedSeconds = typeof current.durationSeconds === "number" ? Math.min(elapsed, current.durationSeconds) : elapsed;
      targetId = attempt.documentId;
      await host.documents(ATTEMPT).update({ documentId: targetId, data: { elapsedSeconds, lastResumedAt: now.toISOString() } });
    } else {
      const startedAt = now.toISOString();
      // Document Service applies the persistent definition freeze and derives the unique owner/test key.
      const attempt = await host.documents(ATTEMPT).create({ data: { student: caller, onlineTest: testId,
        attemptStatus: "IN_PROGRESS", attemptSource: "ONLINE", startedAt, lastResumedAt: startedAt, elapsedSeconds: 0 } });
      targetId = attempt.documentId;
    }
    if (exam) await redeemExamAdmission(host, trx, exam, now);
    const persisted = await reader.find(ATTEMPT, targetId, attemptPopulate);
    if (!persisted) return denied();
    return { data: projectForCaller("online-test-start", persisted, decision) };
  });
}
