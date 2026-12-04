import type { Core, UID } from "@strapi/strapi";

/*
 * Practice eligibility (lms-phase-16-student-clarity item 2), renewed on every catalogue read, practice read,
 * selection, answer and replay. Bank content is questions of complete MODULE test chains in a class the Student is
 * enrolled in now, whose known endDate is strictly before the cutoff; entrance tests, live, future and unknown-close
 * tests, incomplete chains and another class's content are never bank content. An own submitted-mistake item keeps
 * its release rule but still needs its parent class (or a current entrance assignment) in scope now.
 */
const CLASS = "api::lms-class.lms-class";
const ASSIGNMENT = "api::lms-online-test-assignment.lms-online-test-assignment";
const QUESTION = "api::lms-online-test-question.lms-online-test-question";
export const BANK_SELECTION_LIMIT = 25;
type Row = { id: number; documentId: string; [key: string]: unknown };
const relation = (row: Row | null | undefined, field: string) => row?.[field] as Row | null | undefined;
const valid = (row: Row | null | undefined): row is Row => !!row && /^[a-z0-9]{24}$/.test(row.documentId);
const rows = (value: unknown): Row[] => Array.isArray(value) ? value as Row[] : [];

/** The caller's current enrolled classes (each with its complete subject-level) and unrevoked entrance assignments. */
export type PracticeScope = {
  caller: string;
  /** classId → enrolled class row, populated with subjectLevel { subject, level }. */
  classes: ReadonlyMap<string, Row>;
  entranceTestIds: ReadonlySet<string>;
};

/** Read through the query API, so it joins an ambient transaction (the shared resolver uses a separate connection). */
export async function currentPracticeScope(host: Core.Strapi, caller: string): Promise<PracticeScope> {
  const classes = await host.db.query(CLASS as UID.ContentType).findMany({
    where: { students: { documentId: caller } }, populate: { subjectLevel: { populate: { subject: true, level: true } } },
  }) as Row[];
  const assignments = await host.db.query(ASSIGNMENT as UID.ContentType).findMany({
    where: { student: { documentId: caller }, revokedAt: { $null: true } }, populate: { onlineTest: true },
  }) as Row[];
  return { caller,
    classes: new Map(classes.filter(row => valid(row) && completeLevel(relation(row, "subjectLevel"))).map(row => [row.documentId, row])),
    entranceTestIds: new Set(assignments.map(row => relation(row, "onlineTest"))
      .filter((test): test is Row => valid(test) && test.testType === "ENTRANCE").map(test => test.documentId)) };
}

export function completeLevel(level: Row | null | undefined): level is Row {
  return valid(level) && valid(relation(level, "subject")) && valid(relation(level, "level"));
}

/** Enrolled subject-levels, optionally narrowed to one subject and level; each appears once. */
export function enrolledSubjectLevels(scope: PracticeScope, subjectId?: string, levelId?: string): Row[] {
  const levels = new Map<string, Row>();
  for (const lmsClass of scope.classes.values()) {
    const level = relation(lmsClass, "subjectLevel")!;
    if (subjectId && relation(level, "subject")?.documentId !== subjectId) continue;
    if (levelId && relation(level, "level")?.documentId !== levelId) continue;
    levels.set(level.documentId, level);
  }
  return [...levels.values()];
}

const instant = (value: unknown) => value instanceof Date ? value.getTime() : typeof value === "string" ? Date.parse(value) : Number.NaN;
/** A known endDate strictly before the cutoff. */
export const closed = (test: Row | null | undefined, cutoff: Date) => {
  const end = instant(test?.endDate);
  return Number.isFinite(end) && end < cutoff.getTime();
};

/** The question's MODULE test chain ends in an enrolled class of this subject-level and the test has closed. */
export function bankQuestion(question: Row, scope: PracticeScope, subjectLevelId: string, cutoff: Date): boolean {
  const test = relation(question, "onlineTest"), module = relation(test, "module"), lmsClass = relation(module, "lmsClass");
  if (!valid(question) || !valid(test) || test.testType !== "MODULE" || test.subjectLevel || !valid(module) || !valid(lmsClass)
    || !scope.classes.has(lmsClass.documentId) || relation(lmsClass, "subjectLevel")?.documentId !== subjectLevelId
    || relation(scope.classes.get(lmsClass.documentId), "subjectLevel")?.documentId !== subjectLevelId || !closed(test, cutoff)) return false;
  const passage = relation(question, "passage");
  return !passage || (valid(passage) && relation(passage, "onlineTest")?.documentId === test.documentId);
}

/** Topics of a question that belong to the given subject-level; a mismatched topic is never counted or matched. */
export function questionTopics(question: Row, subjectLevelId: string): Row[] {
  return rows(question.knowledgePoints).filter(point => valid(point) && relation(point, "subjectLevel")?.documentId === subjectLevelId);
}

const order = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? value : 0;
export const authoredOrder = (left: Row, right: Row) => order(left.order) - order(right.order) || left.documentId.localeCompare(right.documentId);

/** Eligible bank questions of one enrolled subject-level (optionally one topic), in authored order then documentId. */
export async function eligibleBankQuestions(host: Core.Strapi, scope: PracticeScope, subjectLevelId: string,
  knowledgePointId: string | undefined, cutoff: Date, populate: Record<string, unknown>): Promise<Row[]> {
  const classIds = [...scope.classes.values()].filter(row => relation(row, "subjectLevel")?.documentId === subjectLevelId).map(row => row.documentId);
  if (!classIds.length) return [];
  const found = await host.db.query(QUESTION as UID.ContentType).findMany({
    where: { onlineTest: { testType: "MODULE", endDate: { $lt: cutoff.toISOString() }, module: { lmsClass: { documentId: { $in: classIds } } } },
      ...(knowledgePointId ? { knowledgePoints: { documentId: knowledgePointId } } : {}) },
    populate: { ...populate, knowledgePoints: { populate: { subjectLevel: true } } },
  }) as Row[];
  return found.filter(question => bankQuestion(question, scope, subjectLevelId, cutoff)
    && (!knowledgePointId || questionTopics(question, subjectLevelId).some(point => point.documentId === knowledgePointId)))
    .sort(authoredOrder);
}

/**
 * Renewed scope for one practice item already shown to agree with its set: a bank item (no source answer) must still
 * be bank content; a mistake item's MODULE class must still be enrolled, or its ENTRANCE assignment still current.
 */
export function itemInScope(item: Row, set: Row, scope: PracticeScope, cutoff: Date): boolean {
  const question = relation(item, "question"), test = relation(question, "onlineTest");
  const subjectLevelId = relation(set, "subjectLevel")?.documentId;
  if (!question || !valid(test) || !subjectLevelId) return false;
  if (!relation(item, "sourceAnswer")) return bankQuestion(question, scope, subjectLevelId, cutoff);
  if (test.testType === "MODULE") {
    const lmsClass = relation(relation(test, "module"), "lmsClass");
    return valid(lmsClass) && scope.classes.has(lmsClass.documentId);
  }
  return test.testType === "ENTRANCE" && scope.entranceTestIds.has(test.documentId);
}
