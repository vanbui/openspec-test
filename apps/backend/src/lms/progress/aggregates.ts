import type { Core } from "@strapi/strapi";
import { lmsScopeDecision } from "../../policies/lms-record-scope";
import { admittedFunctionApiGrants } from "../../platform/function-api-gate";
import type { AcademicContext } from "../http/academic";
import { lmsStableOrder, validateLmsInput } from "../http/schemas";
import { resolveLmsMembership, strapiScopeReader } from "../scope/membership";
import { tutorReadsTest } from "../scope/predicates";
import { composeLmsFilter } from "../scope/filters";

const ATTEMPT = "api::lms-online-test-attempt.lms-online-test-attempt";
type Row = { documentId: string; [key: string]: unknown };
type Action = "get-mastery" | "get-score-trend" | "get-subject-level-stats";
type Filters = { subjectId?: string; levelId?: string; from?: string; to?: string };
const paths: Record<Action, string> = {
  "get-mastery": "mastery", "get-score-trend": "score_trend", "get-subject-level-stats": "subject_level_stats",
};
const valid = (row: Row | null): row is Row => !!row && /^[a-z0-9]{24}$/.test(row.documentId);
const relation = (row: Row | null, field: string): Row | null => {
  const value = row?.[field];
  return value && typeof value === "object" && !Array.isArray(value) ? value as Row : null;
};
const rows = (value: unknown): Row[] => Array.isArray(value) ? value : [];
const subjectPopulate = { subject: true, level: true };
const populate = {
  onlineTest: { populate: {
    subjectLevel: true,
    module: { populate: { lmsClass: { populate: { subjectLevel: { populate: subjectPopulate } } } } },
    questions: true,
  } },
  answers: { populate: { attempt: true, question: { populate: { onlineTest: true } }, knowledgePoints: true } },
};

function subjectLevel(attempt: Row): Row | null {
  const test = relation(attempt, "onlineTest"), module = relation(test, "module"), lmsClass = relation(module, "lmsClass");
  const pair = relation(lmsClass, "subjectLevel");
  return valid(test) && test.testType === "MODULE" && !test.subjectLevel && valid(module) && valid(lmsClass)
    && valid(pair) && valid(relation(pair, "subject")) && valid(relation(pair, "level")) ? pair : null;
}

function eligibleWhere(filters: Filters) {
  return {
    attemptStatus: "SUBMITTED",
    ...(filters.from || filters.to ? { submittedAt: {
      ...(filters.from ? { $gte: new Date(filters.from).toISOString() } : {}),
      ...(filters.to ? { $lte: new Date(filters.to).toISOString() } : {}),
    } } : {}),
    onlineTest: { testType: "MODULE", module: { lmsClass: { subjectLevel: {
      ...(filters.subjectId ? { subject: { documentId: filters.subjectId } } : {}),
      ...(filters.levelId ? { level: { documentId: filters.levelId } } : {}),
    } } } },
  };
}

function mastery(attempts: Row[]) {
  const groups = new Map<string, { knowledgePointId: string; correct: number; total: number }>();
  for (const attempt of attempts) {
    const testId = relation(attempt, "onlineTest")!.documentId;
    for (const answer of rows(attempt.answers)) {
      const question = relation(answer, "question");
      if (!valid(answer) || !valid(question) || relation(answer, "attempt")?.documentId !== attempt.documentId
        || relation(question, "onlineTest")?.documentId !== testId) continue;
      for (const point of rows(answer.knowledgePoints).filter(valid)) {
        const group = groups.get(point.documentId) ?? { knowledgePointId: point.documentId, correct: 0, total: 0 };
        // Source kp-mastery/combined helpers count each answer–KP link, even an ungraded answer, once.
        group.total++;
        if (answer.isCorrect === true) group.correct++;
        groups.set(point.documentId, group);
      }
    }
  }
  return [...groups.values()].sort((a, b) => a.knowledgePointId.localeCompare(b.knowledgePointId))
    .map(group => ({ ...group, mastery: group.total === 0 ? null : group.correct / group.total }));
}

function scorePoint(attempt: Row) {
  const totalPoints = rows(relation(attempt, "onlineTest")?.questions)
    .reduce((total, question) => total + Number(question.points ?? 1), 0);
  // Stored scores are percentages. Do not regrade answers or weight the mean by available test points.
  return { date: attempt.submittedAt instanceof Date ? attempt.submittedAt.toISOString() : String(attempt.submittedAt),
    score: totalPoints === 0 ? null : Number(attempt.score), totalPoints };
}

/** Computed aggregates have no record projector: the admitted own-progress filter is their ownership boundary. */
export async function serveProgress(host: Core.Strapi, ctx: AcademicContext, action: Action) {
  const rawBody = ctx.request?.body;
  const body = rawBody && typeof rawBody === "object" && !Array.isArray(rawBody) && Object.keys(rawBody).length === 0 ? undefined : rawBody;
  const params = ctx.params && Object.fromEntries(Object.entries(ctx.params).filter(([key]) => !/^\d+$/.test(key)));
  const input = validateLmsInput(`lms/${action}`, { params, query: ctx.query, querystring: ctx.querystring, body });
  const operation = `GET:/api/v1/lms/progress/${paths[action]}`;
  const admitted = lmsScopeDecision(ctx.state);
  if (!admitted || admitted.operation !== operation || admitted.resource !== "progress" || !admitted.filter
    || !admitted.branches.includes("student") || !admittedFunctionApiGrants(ctx.state, "lms", operation)) {
    throw Object.assign(new Error("LMS record access is denied."), { status: 403, name: "ForbiddenError", expose: true });
  }
  const filters = input.query as Filters;
  const where = composeLmsFilter(admitted.filter, eligibleWhere(filters));
  const query = host.db.query(ATTEMPT);
  if (action === "get-mastery") {
    const attempts = await query.findMany({ where, populate, orderBy: lmsStableOrder() }) as Row[];
    return { data: mastery(attempts.filter(attempt => subjectLevel(attempt) !== null)) };
  }
  const scoredWhere = { $and: [where, { score: { $notNull: true } }] };
  if (action === "get-score-trend") {
    const attempts = await query.findMany({ where: scoredWhere, populate, orderBy: lmsStableOrder([{ submittedAt: "asc" }]) }) as Row[];
    return { data: attempts.filter(attempt => subjectLevel(attempt) !== null).map(scorePoint) };
  }
  // Source subject-level statistics select the latest eligible subject-level when none is specified.
  // Resolve that level from owned, already filtered work, then narrow in the database before the mean/count.
  const candidates = await query.findMany({ where: scoredWhere, populate,
    orderBy: lmsStableOrder([{ submittedAt: "desc" }]) }) as Row[];
  const pair = candidates.map(subjectLevel).find(valid);
  const subjectId = filters.subjectId ?? relation(pair ?? null, "subject")?.documentId;
  const levelId = filters.levelId ?? relation(pair ?? null, "level")?.documentId;
  if (!pair) return { data: { ...(subjectId ? { subjectId } : {}), ...(levelId ? { levelId } : {}), count: 0, meanScore: null } };
  const attempts = await query.findMany({ where: { $and: [scoredWhere,
    { onlineTest: { module: { lmsClass: { subjectLevel: { documentId: pair.documentId } } } } }] },
    populate, orderBy: lmsStableOrder() }) as Row[];
  const scores = attempts.filter(attempt => subjectLevel(attempt)?.documentId === pair.documentId)
    .map(scorePoint).flatMap(point => point.score === null ? [] : [point.score]);
  return { data: { subjectId, levelId, count: scores.length,
    meanScore: scores.length === 0 ? null : Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length * 100) / 100 } };
}

/** Tutor-only computed summaries; Student ownership and entrance assignments never widen this cohort. */
export async function serveTestCohort(host: Core.Strapi, ctx: AcademicContext, action: "get-test-score-stats" | "get-test-kp-cohort") {
  const rawBody = ctx.request?.body;
  const body = rawBody && typeof rawBody === "object" && !Array.isArray(rawBody) && Object.keys(rawBody).length === 0 ? undefined : rawBody;
  const params = ctx.params && Object.fromEntries(Object.entries(ctx.params).filter(([key]) => !/^\d+$/.test(key)));
  const input = validateLmsInput(`lms/${action}`, { params, query: ctx.query, querystring: ctx.querystring, body });
  const operation = `GET:/api/v1/lms/online_tests/{testId}/${action === "get-test-score-stats" ? "score_stats" : "kp_cohort"}`;
  const admitted = lmsScopeDecision(ctx.state);
  const deny = (): never => {
    throw Object.assign(new Error("LMS record access is denied."), { status: 403, name: "ForbiddenError", expose: true });
  };
  if (!admitted || admitted.operation !== operation || admitted.resource !== "online-test" || !admitted.projection
    || !admitted.branches.includes("tutor") || !admittedFunctionApiGrants(ctx.state, "lms", operation)) return deny();
  const membership = await resolveLmsMembership(host, { documentId: admitted.projection.decision.callerDocumentId });
  const reader = strapiScopeReader(host);
  const testId = admitted.params.testId;
  if (!await tutorReadsTest({ membership, reader }, testId)) return deny();

  // The cohort is the current Students of the test's own class, and only while that class is explicitly linked
  // to this Tutor; members of the Tutor's other linked classes never enter it. Resolved before any attempt is read.
  const test = await host.db.query("api::lms-online-test.lms-online-test").findOne({
    where: { documentId: testId }, populate: { module: { populate: { lmsClass: { populate: { students: { select: ["documentId"] } } } } } },
  }) as Row | null;
  const ownClass = relation(relation(test, "module"), "lmsClass");
  if (!valid(ownClass) || !membership.tutorClassIds.has(ownClass.documentId)) return deny();
  const studentIds = [...new Set(rows(ownClass.students).filter(valid).map(student => student.documentId))];
  const filters = input.query as Filters;
  const where = composeLmsFilter({ student: { documentId: { $in: studentIds } } }, {
    $and: [eligibleWhere(filters), { onlineTest: { documentId: testId } },
      ...(action === "get-test-score-stats" ? [{ score: { $notNull: true } }] : [])],
  });
  const attempts = (await host.db.query(ATTEMPT).findMany({ where, populate, orderBy: lmsStableOrder() }) as Row[])
    .filter(attempt => subjectLevel(attempt) !== null);
  if (action === "get-test-kp-cohort") return { data: mastery(attempts) };
  // Source score-stats: one scored submitted attempt per observation, unweighted mean rounded to two decimals.
  // The approved progress contract makes zero-point observations ineligible for score ratios.
  const scores = attempts.map(scorePoint).flatMap(point => point.score === null ? [] : [point.score]).sort((a, b) => a - b);
  return { data: [{ count: scores.length,
    meanScore: scores.length ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length * 100) / 100 : null,
    minScore: scores.length ? scores[0] : null, maxScore: scores.length ? scores[scores.length - 1] : null,
  }] };
}
