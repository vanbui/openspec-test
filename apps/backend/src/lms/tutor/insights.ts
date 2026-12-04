import type { Core, UID } from "@strapi/strapi";
import { ownTestState } from "../attempts/start-save";
import type { AcademicContext } from "../http/academic";
import { admitTutorRead, fail, person, type Row } from "./gradebook";

const TEST = "api::lms-online-test.lms-online-test" as UID.ContentType;
const ATTEMPT = "api::lms-online-test-attempt.lms-online-test-attempt" as UID.ContentType;
const ANSWER = "api::lms-online-test-answer.lms-online-test-answer" as UID.ContentType;
const STEM_LIMIT = 200;
const list = (row: Row | undefined, key: string) => (row && Array.isArray(row[key]) ? row[key] : []) as Row[];
const byText = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

/** Plain text from the authored question body, at most 200 characters. */
export function plainStem(body: unknown): string {
  const text = String(body ?? "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]*>/g, " ")
    .replace(/[#*_`>~|]/g, "")
    .replace(/\s+/g, " ").trim();
  return text.length <= STEM_LIMIT ? text : `${text.slice(0, STEM_LIMIT - 1).trimEnd()}…`;
}
const round = (value: number) => Math.round(value * 100) / 100;
const median = (values: readonly number[]) => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b), middle = Math.floor(sorted.length / 2);
  return round(sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2);
};

/** GET /api/v1/lms/online_tests/{testId}/insights (lms/get-test-insights). */
export async function serveTestInsights(host: Core.Strapi, ctx: AcademicContext) {
  const operation = "GET:/api/v1/lms/online_tests/{testId}/insights";
  const { input, caller, membership, params } = await admitTutorRead(host, ctx, "lms/get-test-insights", operation);
  const { classId } = input.query as { classId?: string };
  const test = await host.db.query(TEST).findOne({ where: { documentId: params.testId },
    populate: { module: { populate: { lmsClass: { populate: { students: true } } } }, questions: { populate: { knowledgePoints: true } } } }) as Row | null;
  const lmsClass = (test?.module as Row | undefined)?.lmsClass as Row | undefined;
  // A MODULE test has one class; it must be the caller's, and match classId when one is given.
  if (!test || test.testType !== "MODULE" || !lmsClass || !membership.tutorClassIds.has(lmsClass.documentId)
    || (classId !== undefined && classId !== lmsClass.documentId)) return fail(404);
  // Owner-first: the calling Tutor is never one of their own Students here.
  const students = list(lmsClass, "students").filter(row => /^[a-z0-9]{24}$/.test(row.documentId) && row.documentId !== caller);
  const studentIds = students.map(row => row.documentId);
  const attempts = studentIds.length ? await host.db.query(ATTEMPT).findMany({
    where: { onlineTest: { documentId: test.documentId }, student: { documentId: { $in: studentIds } } }, populate: { student: true } }) as Row[] : [];
  const now = new Date();
  const byStudent = new Map<string, Row[]>();
  for (const attempt of attempts) {
    const id = (attempt.student as Row | undefined)?.documentId;
    if (id) byStudent.set(id, [...(byStudent.get(id) ?? []), attempt]);
  }
  const rows = students.map(student => {
    // As in the gradebook: one attempt is the rule; with more, a submitted one wins, then the latest.
    const own = [...(byStudent.get(student.documentId) ?? [])].sort((a, b) => (b.attemptStatus === "SUBMITTED" ? 1 : 0) - (a.attemptStatus === "SUBMITTED" ? 1 : 0)
      || String(b.submittedAt ?? b.startedAt ?? "").localeCompare(String(a.submittedAt ?? a.startedAt ?? "")) || byText(b.documentId, a.documentId));
    const state = ownTestState(test, own.slice(0, 1), now);
    return { student: person(student), state: state.state,
      score: state.state === "SUBMITTED" ? state.score : null, submittedAt: state.state === "SUBMITTED" ? state.submittedAt : null,
      attemptId: state.state === "SUBMITTED" ? state.attemptId : null };
  });
  const submitted = rows.filter(row => row.state === "SUBMITTED");
  const scores = submitted.map(row => row.score).filter((value): value is number => typeof value === "number");
  const distribution = Array.from({ length: 10 }, (_, index) => ({ from: index * 10, to: index * 10 + 10, count: 0 }));
  for (const score of scores) distribution[Math.min(9, Math.floor(score / 10))].count++;
  const questions = [...list(test, "questions")].sort((a, b) =>
    ((typeof a.order === "number" ? a.order : Number.MAX_SAFE_INTEGER) - (typeof b.order === "number" ? b.order : Number.MAX_SAFE_INTEGER))
    || byText(a.documentId, b.documentId));
  const submittedIds = submitted.map(row => row.attemptId).filter((value): value is string => typeof value === "string");
  const answers = submittedIds.length ? await host.db.query(ANSWER).findMany({
    where: { attempt: { documentId: { $in: submittedIds } } }, populate: { attempt: true, question: true } }) as Row[] : [];
  const answered = new Map<string, Row>();
  for (const answer of answers) answered.set(`${(answer.attempt as Row | undefined)?.documentId}:${(answer.question as Row | undefined)?.documentId}`, answer);
  const maxPoints = questions.length ? questions.reduce((sum, question) => sum + (typeof question.points === "number" ? question.points : 1), 0) : null;
  return { data: {
    test: { documentId: test.documentId, title: String(test.title ?? ""), class: { documentId: lmsClass.documentId, name: String(lmsClass.className ?? "") },
      questionCount: questions.length, maxPoints },
    summary: { submitted: submitted.length, notSubmitted: rows.length - submitted.length,
      meanScore: scores.length ? round(scores.reduce((sum, value) => sum + value, 0) / scores.length) : null, medianScore: median(scores) },
    distribution,
    // The Students who struggled come first; no score last.
    students: [...rows].sort((a, b) => (a.score === null ? 1 : 0) - (b.score === null ? 1 : 0) || (a.score ?? 0) - (b.score ?? 0)
      || byText(a.student.displayName, b.student.displayName) || byText(a.student.documentId, b.student.documentId))
      .map(({ attemptId: _attemptId, ...row }) => row),
    questions: questions.map((question, index) => {
      let correct = 0, incorrect = 0, unanswered = 0;
      for (const attemptId of submittedIds) {
        const answer = answered.get(`${attemptId}:${question.documentId}`);
        const selected = Array.isArray(answer?.selectedOptionIndices) && answer.selectedOptionIndices.length > 0;
        if (!answer || !selected) unanswered++;
        else if (answer.isCorrect === true) correct++;
        else incorrect++;
      }
      return { questionId: question.documentId, order: index + 1, stem: plainStem(question.body),
        knowledgePoints: list(question, "knowledgePoints").map(point => ({ title: String(point.title ?? ""), code: typeof point.code === "string" ? point.code : null })),
        correct, incorrect, unanswered };
    }),
  } };
}
