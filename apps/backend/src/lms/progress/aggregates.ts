import type { Core } from "@strapi/strapi";
import { lmsScopeDecision } from "../../policies/lms-record-scope";
import { admittedFunctionApiGrants } from "../../platform/function-api-gate";
import type { AcademicContext } from "../http/academic";
import { lmsStableOrder, validateLmsInput } from "../http/schemas";
import { resolveLmsMembership, strapiScopeReader } from "../scope/membership";
import { tutorReadsTest } from "../scope/predicates";
import { composeLmsFilter } from "../scope/filters";
import { projectForCaller } from "../scope/projection";
import type { LmsMembership } from "../scope/membership";

const ATTEMPT = "api::lms-online-test-attempt.lms-online-test-attempt";
const PRACTICE_ATTEMPT = "api::lms-question-attempt.lms-question-attempt";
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
  answers: { populate: { attempt: true, question: { populate: { onlineTest: true } }, knowledgePoints: {
    select: ["documentId", "title", "code"], populate: { subjectLevel: { populate: { subject: { select: ["documentId", "name"] } } } },
  } } },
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

type KnowledgePointName = { title: string; code: string | null; subject: { documentId: string; name: string } | null };
/** lms-phase-15-response-shapes: reference data only (title, code, subject name); never description or work. */
function knowledgePointName(point: Row): KnowledgePointName {
  const subject = relation(relation(point, "subjectLevel"), "subject");
  return { title: typeof point.title === "string" ? point.title : "", code: typeof point.code === "string" ? point.code : null,
    subject: valid(subject) && typeof subject.name === "string" ? { documentId: subject.documentId, name: subject.name } : null };
}

type MasteryGroup = { knowledgePointId: string; correct: number; total: number; knowledgePoint: KnowledgePointName };
function mastery(attempts: Row[], practice: Row[] = []) {
  const groups = new Map<string, MasteryGroup>();
  const observe = (point: Row, correct: boolean) => {
    const group = groups.get(point.documentId) ?? { knowledgePointId: point.documentId, correct: 0, total: 0, knowledgePoint: knowledgePointName(point) };
    group.total++;
    if (correct) group.correct++;
    groups.set(point.documentId, group);
  };
  // lms-phase-16-student-clarity item 3: one committed own practice answer contributes once per distinct topic of
  // its question, and only topics of the practice set's own subject-level.
  for (const row of practice) {
    const pair = relation(relation(row, "questionSet"), "subjectLevel");
    const points = new Map(rows(relation(row, "question")?.knowledgePoints).filter(valid)
      .filter(point => relation(point, "subjectLevel")?.documentId === pair?.documentId).map(point => [point.documentId, point]));
    for (const point of points.values()) observe(point, row.isCorrect === true);
  }
  for (const attempt of attempts) {
    const testId = relation(attempt, "onlineTest")!.documentId;
    for (const answer of rows(attempt.answers)) {
      const question = relation(answer, "question");
      if (!valid(answer) || !valid(question) || relation(answer, "attempt")?.documentId !== attempt.documentId
        || relation(question, "onlineTest")?.documentId !== testId) continue;
      // Source kp-mastery/combined helpers count each answer–KP link, even an ungraded answer, once.
      const points = new Map(rows(answer.knowledgePoints).filter(valid).map(point => [point.documentId, point]));
      for (const point of points.values()) observe(point, answer.isCorrect === true);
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

/** lms-phase-16-student-clarity item 4: a trend point names its test and the enrolled class's subject-level. */
function namedScorePoint(attempt: Row, caller: string) {
  const test = relation(attempt, "onlineTest")!;
  return { ...scorePoint(attempt), test: { documentId: test.documentId, title: typeof test.title === "string" ? test.title : "" },
    subjectLevel: projectForCaller("subject-level", subjectLevel(attempt)!, { branches: ["student"], callerDocumentId: caller }) };
}
const instant = (value: unknown) => value instanceof Date ? value.getTime() : Date.parse(String(value));

/** Current scope (items 3 and 4): the attempt's complete MODULE chain ends in a class the caller is enrolled in now. */
const enrolled = (membership: LmsMembership) => (attempt: Row) => subjectLevel(attempt) !== null
  && membership.studentClassIds.has(relation(relation(relation(attempt, "onlineTest"), "module"), "lmsClass")!.documentId);

const practicePopulate = {
  student: true,
  questionSet: { populate: { owner: true, subjectLevel: { populate: subjectPopulate } } },
  questionSetItem: { populate: { questionSet: true, question: true } },
  question: { populate: {
    onlineTest: { populate: { subjectLevel: true, module: { populate: { lmsClass: { populate: { subjectLevel: true } } } } } },
    knowledgePoints: { select: ["documentId", "title", "code"], populate: { subjectLevel: { populate: { subject: { select: ["documentId", "name"] } } } } },
  } },
};

/**
 * Committed own practice answers whose whole chain agrees: own set and item, the question's test in a class the caller
 * is enrolled in now (MODULE) or under a current entrance assignment (ENTRANCE), and the set's subject-level equal to
 * the test's. A practice row is persisted once per request key, so a replayed request adds no observation.
 */
async function practiceObservations(host: Core.Strapi, caller: string, membership: LmsMembership, filters: Filters) {
  const where = { student: { documentId: caller },
    ...(filters.from || filters.to ? { attemptedAt: {
      ...(filters.from ? { $gte: new Date(filters.from).toISOString() } : {}),
      ...(filters.to ? { $lte: new Date(filters.to).toISOString() } : {}),
    } } : {}),
    ...(filters.subjectId || filters.levelId ? { questionSet: { subjectLevel: {
      ...(filters.subjectId ? { subject: { documentId: filters.subjectId } } : {}),
      ...(filters.levelId ? { level: { documentId: filters.levelId } } : {}),
    } } } : {}) };
  const found = await host.db.query(PRACTICE_ATTEMPT).findMany({ where, populate: practicePopulate, orderBy: lmsStableOrder() }) as Row[];
  return found.filter(row => {
    const set = relation(row, "questionSet"), item = relation(row, "questionSetItem"), question = relation(row, "question");
    const test = relation(question, "onlineTest"), pair = relation(set, "subjectLevel");
    if (!valid(row) || relation(row, "student")?.documentId !== caller || !valid(set) || relation(set, "owner")?.documentId !== caller
      || !valid(item) || relation(item, "questionSet")?.documentId !== set.documentId || !valid(question)
      || relation(item, "question")?.documentId !== question.documentId || !valid(pair) || !valid(test)
      || !Number.isFinite(instant(row.attemptedAt)) || typeof row.isCorrect !== "boolean") return false;
    if (test.testType === "MODULE") {
      const lmsClass = relation(relation(test, "module"), "lmsClass");
      return !test.subjectLevel && valid(lmsClass) && membership.studentClassIds.has(lmsClass.documentId)
        && relation(lmsClass, "subjectLevel")?.documentId === pair.documentId;
    }
    return test.testType === "ENTRANCE" && !test.module && membership.entranceTestIds.has(test.documentId)
      && relation(test, "subjectLevel")?.documentId === pair.documentId;
  });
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
  // Progress has no record projector: the caller is the owner the admitted own-progress filter already names.
  const owner = (admitted.filter as { student?: { documentId?: { $eq?: unknown } } }).student?.documentId?.$eq;
  const caller = typeof owner === "string" && /^[a-z0-9]{24}$/.test(owner) ? owner : null;
  if ((action === "get-mastery" || action === "get-score-trend") && !caller) {
    throw Object.assign(new Error("LMS record access is denied."), { status: 403, name: "ForbiddenError", expose: true });
  }
  if (action === "get-mastery") {
    const membership = await resolveLmsMembership(host, { documentId: caller! });
    const attempts = await query.findMany({ where, populate, orderBy: lmsStableOrder() }) as Row[];
    return { data: mastery(attempts.filter(enrolled(membership)), await practiceObservations(host, caller!, membership, filters)) };
  }
  const scoredWhere = { $and: [where, { score: { $notNull: true } }] };
  if (action === "get-score-trend") {
    const membership = await resolveLmsMembership(host, { documentId: caller! });
    const attempts = (await query.findMany({ where: scoredWhere, populate, orderBy: lmsStableOrder([{ submittedAt: "asc" }]) }) as Row[])
      .filter(enrolled(membership));
    // Chronological by submitted instant, then the test and attempt documentIds for a stable tie.
    attempts.sort((a, b) => instant(a.submittedAt) - instant(b.submittedAt)
      || relation(a, "onlineTest")!.documentId.localeCompare(relation(b, "onlineTest")!.documentId) || a.documentId.localeCompare(b.documentId));
    return { data: attempts.map(attempt => namedScorePoint(attempt, caller!)) };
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

/**
 * A linked child's mastery and score trend for a Parent (lms-phase-20-families-consent item 8), computed exactly as the
 * child's own reads compute them: the own-progress filter with the child as owner, and the child's own membership.
 */
export async function childProgress(host: Core.Strapi, child: string) {
  const where = composeLmsFilter({ student: { documentId: { $eq: child } } }, eligibleWhere({}));
  const membership = await resolveLmsMembership(host, { documentId: child });
  const query = host.db.query(ATTEMPT);
  const attempts = await query.findMany({ where, populate, orderBy: lmsStableOrder() }) as Row[];
  const masteryData = mastery(attempts.filter(enrolled(membership)), await practiceObservations(host, child, membership, {}));
  const scored = (await query.findMany({ where: { $and: [where, { score: { $notNull: true } }] }, populate,
    orderBy: lmsStableOrder([{ submittedAt: "asc" }]) }) as Row[]).filter(enrolled(membership));
  scored.sort((a, b) => instant(a.submittedAt) - instant(b.submittedAt)
    || relation(a, "onlineTest")!.documentId.localeCompare(relation(b, "onlineTest")!.documentId) || a.documentId.localeCompare(b.documentId));
  return { mastery: masteryData, scoreTrend: scored.map(attempt => namedScorePoint(attempt, child)) };
}
