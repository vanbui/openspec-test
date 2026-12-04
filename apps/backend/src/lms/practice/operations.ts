import type { Core, UID } from "@strapi/strapi";
import type { Knex } from "knex";
import type { AcademicContext } from "../http/academic";
import { lmsStableOrder, validateLmsInput } from "../http/schemas";
import { lmsScopeDecision } from "../../policies/lms-record-scope";
import { strapiScopeReader } from "../scope/membership";
import { materializeTarget } from "../scope/predicates";
import { projectForCaller } from "../scope/projection";
import { questionSetKey, questionSetItemKey, practiceRequestKey, isPracticeRequestId } from "../model/practice";
import { lockTestDefinitions } from "../attempts/definition-lock";
import { BANK_SELECTION_LIMIT, currentPracticeScope, eligibleBankQuestions, enrolledSubjectLevels, itemInScope,
  questionTopics, type PracticeScope } from "./eligibility";

const USER = "api::idambox-user.idambox-user";
const CLASS = "api::lms-class.lms-class";
const MODULE = "api::lms-module.lms-module";
const TEST = "api::lms-online-test.lms-online-test";
const ATTEMPT = "api::lms-online-test-attempt.lms-online-test-attempt";
const ASSIGNMENT = "api::lms-online-test-assignment.lms-online-test-assignment";
const SET = "api::lms-question-set.lms-question-set";
const ITEM = "api::lms-question-set-item.lms-question-set-item";
const MATERIALIZE = "POST:/api/v1/lms/question_sets/materialize";
const LIST = "GET:/api/v1/lms/question_sets";
const PRACTICE = "GET:/api/v1/lms/practice/{subjectId}";
const CREATE = "POST:/api/v1/lms/practice/{subjectId}/attempts";
const QUESTION = "api::lms-online-test-question.lms-online-test-question";
const PRACTICE_ATTEMPT = "api::lms-question-attempt.lms-question-attempt";
const KNOWLEDGE_POINT = "api::lms-knowledge-point.lms-knowledge-point";
const TOPICS = "GET:/api/v1/lms/practice/{subjectId}/topics";
type Action = "create-practice-attempt" | "materialize-question-set" | "list-question-sets" | "get-practice" | "list-practice-topics";
type Row = { id: number; documentId: string; [key: string]: unknown };
const relation = (row: Row | null | undefined, field: string) => row?.[field] as Row | null | undefined;
const valid = (row: Row | null | undefined): row is Row => !!row && /^[a-z0-9]{24}$/.test(row.documentId);
const denied = (): never => {
  throw Object.assign(new Error("LMS record access is denied."), { status: 403, name: "ForbiddenError", expose: true });
};
const subjectPopulate = { subject: true, level: true };
const testPopulate = { subjectLevel: { populate: subjectPopulate }, module: { populate: {
  lmsClass: { populate: { subjectLevel: { populate: subjectPopulate } } },
} } };
const questionPopulate = {
  onlineTest: { populate: testPopulate }, images: true, options: { populate: { image: true } },
  passage: { populate: { onlineTest: true, images: true } }, knowledgePoints: { populate: { subjectLevel: true } },
};
const setPopulate = {
  owner: true, subjectLevel: { populate: subjectPopulate }, items: { populate: {
    questionSet: true, question: { populate: questionPopulate }, sourceAnswer: { populate: {
      question: true, attempt: { populate: { student: true, onlineTest: true } },
    } },
  } },
};

/** The only two test parent chains; an ambiguous or incomplete subject chain is never practice content. */
function testSubjectLevel(test: Row | null | undefined): Row | null {
  if (!valid(test)) return null;
  let subjectLevel: Row | null | undefined;
  if (test.testType === "MODULE") {
    const module = relation(test, "module"), lmsClass = relation(module, "lmsClass");
    if (test.subjectLevel || !valid(module) || !valid(lmsClass)) return null;
    subjectLevel = relation(lmsClass, "subjectLevel");
  } else if (test.testType === "ENTRANCE" && !test.module) subjectLevel = relation(test, "subjectLevel");
  if (!valid(subjectLevel) || !valid(relation(subjectLevel, "subject")) || !valid(relation(subjectLevel, "level"))) return null;
  return subjectLevel;
}

function itemAgrees(item: Row, set: Row, caller: string): boolean {
  const question = relation(item, "question"), test = relation(question, "onlineTest");
  if (!valid(item) || !valid(question) || relation(item, "questionSet")?.documentId !== set.documentId
    || testSubjectLevel(test)?.documentId !== relation(set, "subjectLevel")?.documentId) return false;
  const passage = relation(question, "passage");
  if (passage && (!valid(passage) || relation(passage, "onlineTest")?.documentId !== test?.documentId)) return false;
  const source = relation(item, "sourceAnswer");
  if (!source) return true;
  const attempt = relation(source, "attempt");
  return valid(source) && valid(attempt) && attempt.attemptStatus === "SUBMITTED" && source.isCorrect === false
    && relation(attempt, "student")?.documentId === caller && relation(attempt, "onlineTest")?.documentId === test?.documentId
    && relation(source, "question")?.documentId === question.documentId;
}

const numberOrder = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? value : 0;
const dueTime = (item: Row) => item.nextReviewAt == null ? -Infinity : Date.parse(String(item.nextReviewAt));
const itemOrder = (left: Row, right: Row) => numberOrder(left.order) - numberOrder(right.order) || left.documentId.localeCompare(right.documentId);
const dueOrder = (left: Row, right: Row) => {
  const a = dueTime(left), b = dueTime(right);
  return (a === b ? 0 : a < b ? -1 : 1) || itemOrder(left, right);
};

/** Retained pure mistake-book filter: a missing grade is never a wrong answer. */
export function filterWrongAnswers(answers: readonly Row[]): Row[] {
  return answers.filter(answer => answer.isCorrect === false && valid(relation(answer, "question")));
}

/** Retained due rule: never reviewed, or review time at/before the single serve cutoff. */
export function duePracticeItems(items: readonly Row[], now: number): Row[] {
  return items.filter(item => dueTime(item) <= now).sort(dueOrder);
}

/** The safe question contract has no null media or passage: an empty relation is an empty list or is omitted. */
function safeQuestionShape(item: Row): Row {
  const question = relation(item, "question");
  if (!question) return item;
  const { passage, images, options, ...rest } = question;
  const shaped: Row = { ...rest, images: Array.isArray(images) ? images : [] } as Row;
  if (passage) shaped.passage = passage;
  if (Array.isArray(options)) shaped.options = (options as Row[]).map(({ image, ...option }) => (image ? { ...option, image } : option) as Row);
  return { ...item, question: shaped };
}

type SetView = { subjectId?: string; levelId?: string; knowledgePointId?: string; due?: boolean; practice?: boolean };
/**
 * The caller's view of one set: every item agrees with its set and is in scope now (item 2's renewed eligibility),
 * then the optional topic narrowing and the due filter apply. A narrowed or due view with no items is no set.
 */
function scopedSet(row: Row, caller: string, scope: PracticeScope, cutoff: Date, view: SetView = {}): Row | null {
  const subjectLevel = relation(row, "subjectLevel");
  if (!valid(row) || relation(row, "owner")?.documentId !== caller || !valid(subjectLevel)
    || !valid(relation(subjectLevel, "subject")) || !valid(relation(subjectLevel, "level"))
    || (view.subjectId && relation(subjectLevel, "subject")?.documentId !== view.subjectId)
    || (view.levelId && relation(subjectLevel, "level")?.documentId !== view.levelId)) return null;
  const agreed = ((row.items ?? []) as Row[]).filter(item => itemAgrees(item, row, caller) && itemInScope(item, row, scope, cutoff)
    && (!view.knowledgePointId || questionTopics(relation(item, "question")!, subjectLevel.documentId)
      .some(point => point.documentId === view.knowledgePointId)));
  const items = view.due ? duePracticeItems(agreed, cutoff.getTime()) : agreed.sort(itemOrder);
  // A practice view (due or all, any narrowing) shows no set that has no item in scope; the set list keeps its rows.
  if ((view.practice || view.due || view.knowledgePointId) && items.length === 0) return null;
  return { ...row, items: items.map(safeQuestionShape) };
}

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
  if (!join) throw new Error("LMS_PRACTICE_RELATION_METADATA_MISSING");
  await trx(join.name).where(join.joinColumn.name, row.id).forUpdate().select("*");
}

/** A failed unique insert must leave the transaction before rereading the winning key on PostgreSQL. */
function uniqueRace(error: unknown): boolean {
  const failure = error as { code?: string; details?: { code?: string }; cause?: unknown; original?: unknown } | null;
  return !!failure && (["23505", "SQLITE_CONSTRAINT_UNIQUE"].includes(failure.code ?? "")
    || failure.details?.code === "LMS_DUPLICATE_KEY"
    || (!!failure.cause && failure.cause !== error && uniqueRace(failure.cause))
    || (!!failure.original && failure.original !== error && uniqueRace(failure.original)));
}

async function materialize(host: Core.Strapi, caller: string, attemptId: string) {
  const reader = strapiScopeReader(host);
  for (let retry = 0; ; retry++) {
    try {
      return await host.db.transaction(async ({ trx }: { trx: Knex.Transaction }) => {
        // Reserve the SQLite writer before reads; serialize same-owner materialisations on both engines.
        if (host.db.dialect.client === "sqlite") {
          const table = host.db.metadata.get(USER).tableName;
          await trx(table).where({ document_id: caller }).update({ id: trx.ref("id") });
        }
        const user = await reader.find(USER, caller);
        if (!valid(user)) return denied();
        await lockRow(host, trx, USER, user);
        const initialAttempt = await reader.find(ATTEMPT, attemptId, { student: true, onlineTest: true });
        const testId = relation(initialAttempt, "onlineTest")?.documentId;
        if (!valid(initialAttempt) || !testId || initialAttempt.attemptStatus !== "SUBMITTED"
          || relation(initialAttempt, "student")?.documentId !== caller) return denied();
        const initialTest = await reader.find(TEST, testId, testPopulate);
        if (!valid(initialTest) || !testSubjectLevel(initialTest)) return denied();
        const module = relation(initialTest, "module"), lmsClass = relation(module, "lmsClass");
        if (module && lmsClass) {
          await lockRow(host, trx, CLASS, lmsClass);
          await lockRow(host, trx, MODULE, module);
          await lockLinks(host, trx, CLASS, lmsClass, "students");
          await lockLinks(host, trx, CLASS, lmsClass, "subjectLevel");
          await lockLinks(host, trx, MODULE, module, "lmsClass");
        }
        await lockTestDefinitions(host, trx, [initialTest.id]);
        await lockLinks(host, trx, TEST, initialTest, "module");
        await lockLinks(host, trx, TEST, initialTest, "subjectLevel");
        if (initialTest.testType === "ENTRANCE") {
          const assignment = await reader.findFirst(ASSIGNMENT, { student: { documentId: caller }, onlineTest: { documentId: testId }, revokedAt: { $null: true } });
          if (!valid(assignment)) return denied();
          await lockRow(host, trx, ASSIGNMENT, assignment);
          await lockLinks(host, trx, ASSIGNMENT, assignment, "student");
          await lockLinks(host, trx, ASSIGNMENT, assignment, "onlineTest");
        }
        await lockRow(host, trx, ATTEMPT, initialAttempt);
        await lockLinks(host, trx, ATTEMPT, initialAttempt, "student");
        await lockLinks(host, trx, ATTEMPT, initialAttempt, "onlineTest");
        const currentTest = await reader.find(TEST, testId, testPopulate);
        if (!currentTest || currentTest.testType !== initialTest.testType
          || relation(currentTest, "module")?.documentId !== module?.documentId
          || relation(relation(currentTest, "module"), "lmsClass")?.documentId !== lmsClass?.documentId
          || testSubjectLevel(currentTest)?.documentId !== testSubjectLevel(initialTest)?.documentId) return denied();
        // Query membership through the ambient transaction, avoiding the resolver's separate link-table connection.
        const member = lmsClass && await host.db.query(CLASS).findOne({ where: { documentId: lmsClass.documentId, students: { documentId: caller } } });
        const assigned = initialTest.testType === "ENTRANCE" && await reader.findFirst(ASSIGNMENT, {
          student: { documentId: caller }, onlineTest: { documentId: testId }, revokedAt: { $null: true },
        });
        const membership = { userDocumentId: caller, studentClassIds: new Set(member && lmsClass ? [lmsClass.documentId] : []),
          tutorClassIds: new Set<string>(), entranceTestIds: new Set(assigned ? [testId] : []), childStudentIds: new Set<string>() };
        const target = await materializeTarget({ membership, reader, params: {}, body: { attemptId }, now: new Date() });
        if (!target) return denied();
        const attempt = await reader.find(ATTEMPT, attemptId, { student: true, onlineTest: true, answers: { populate: {
          attempt: true, question: { populate: questionPopulate },
        } } });
        if (!attempt || relation(attempt, "onlineTest")?.documentId !== testId) return denied();
        const wrong = filterWrongAnswers((attempt.answers ?? []) as Row[]);
        // Validate every source before creating the first row, including imported/corrupt parent links.
        for (const answer of wrong) {
          const question = relation(answer, "question");
          if (!valid(answer) || !valid(question) || relation(answer, "attempt")?.documentId !== attemptId
            || relation(question, "onlineTest")?.documentId !== testId
            || testSubjectLevel(relation(question, "onlineTest"))?.documentId !== target.subjectLevelDocumentId) return denied();
        }
        const key = questionSetKey(caller, target.subjectLevelDocumentId);
        let set = await reader.findFirst(SET, { setKey: key }, { owner: true, subjectLevel: true });
        if (!set) {
          const created = await host.documents(SET).create({ data: { owner: caller,
            subjectLevel: target.subjectLevelDocumentId, name: "Practice" } });
          set = await reader.find(SET, created.documentId, { owner: true, subjectLevel: true });
        }
        if (!set || relation(set, "owner")?.documentId !== caller
          || relation(set, "subjectLevel")?.documentId !== target.subjectLevelDocumentId) return denied();
        let order = await host.db.query(ITEM).count({ where: { questionSet: { documentId: set.documentId } } });
        const addedAt = new Date().toISOString();
        for (const answer of wrong.sort((a, b) => itemOrder(relation(a, "question")!, relation(b, "question")!))) {
          const question = relation(answer, "question")!;
          const itemKey = questionSetItemKey(set.documentId, question.documentId);
          const existing = await reader.findFirst(ITEM, { itemKey }, { questionSet: true, question: true });
          if (existing) {
            if (relation(existing, "questionSet")?.documentId !== set.documentId || relation(existing, "question")?.documentId !== question.documentId) return denied();
          } else await host.documents(ITEM).create({ data: { questionSet: set.documentId, question: question.documentId,
            sourceAnswer: answer.documentId, order: order++, addedAt } });
        }
        const persisted = await reader.find(SET, set.documentId, setPopulate);
        const scoped = persisted && scopedSet(persisted, caller, await currentPracticeScope(host, caller), new Date());
        if (!scoped) return denied();
        return scoped;
      });
    } catch (error) {
      // Physical keys remain the authority even for a writer that did not acquire our owner lock.
      if (retry >= 2 || !uniqueRace(error)) throw error;
    }
  }
}

/**
 * Explicit bank selection (item 2): at most 25 eligible questions of one enrolled subject-level, optionally one of its
 * topics, in authored order then documentId. The same selection reuses the set and item keys, so a retry adds nothing
 * and keeps review history; with no eligible question the scoped set is returned empty. Never reached by a GET.
 */
async function materializeSelection(host: Core.Strapi, caller: string, subjectLevelId: string, knowledgePointId?: string) {
  const reader = strapiScopeReader(host);
  for (let retry = 0; ; retry++) {
    try {
      return await host.db.transaction(async ({ trx }: { trx: Knex.Transaction }) => {
        if (host.db.dialect.client === "sqlite") {
          await trx(host.db.metadata.get(USER).tableName).where({ document_id: caller }).update({ id: trx.ref("id") });
        }
        const user = await reader.find(USER, caller);
        if (!valid(user)) return denied();
        await lockRow(host, trx, USER, user);
        const scope = await currentPracticeScope(host, caller);
        if (!enrolledSubjectLevels(scope).some(level => level.documentId === subjectLevelId)) return denied();
        if (knowledgePointId) {
          const point = await reader.find(KNOWLEDGE_POINT, knowledgePointId, { subjectLevel: true });
          if (!valid(point) || relation(point, "subjectLevel")?.documentId !== subjectLevelId) return denied();
        }
        const cutoff = new Date();
        const selected = (await eligibleBankQuestions(host, scope, subjectLevelId, knowledgePointId, cutoff, questionPopulate))
          .slice(0, BANK_SELECTION_LIMIT);
        const tests = [...new Set(selected.map(question => relation(question, "onlineTest")!.id))];
        if (tests.length) await lockTestDefinitions(host, trx, tests);
        const key = questionSetKey(caller, subjectLevelId);
        let set = await reader.findFirst(SET, { setKey: key }, { owner: true, subjectLevel: true });
        if (!set) {
          const created = await host.documents(SET).create({ data: { owner: caller, subjectLevel: subjectLevelId, name: "Practice" } });
          set = await reader.find(SET, created.documentId, { owner: true, subjectLevel: true });
        }
        if (!set || relation(set, "owner")?.documentId !== caller || relation(set, "subjectLevel")?.documentId !== subjectLevelId) return denied();
        let order = await host.db.query(ITEM).count({ where: { questionSet: { documentId: set.documentId } } });
        const addedAt = cutoff.toISOString();
        for (const question of selected) {
          const itemKey = questionSetItemKey(set.documentId, question.documentId);
          const existing = await reader.findFirst(ITEM, { itemKey }, { questionSet: true, question: true });
          if (existing) {
            if (relation(existing, "questionSet")?.documentId !== set.documentId || relation(existing, "question")?.documentId !== question.documentId) return denied();
          } else await host.documents(ITEM).create({ data: { questionSet: set.documentId, question: question.documentId, order: order++, addedAt } });
        }
        const persisted = await reader.find(SET, set.documentId, setPopulate);
        const scoped = persisted && scopedSet(persisted, caller, scope, cutoff);
        if (!scoped) return denied();
        return scoped;
      });
    } catch (error) {
      if (retry >= 2 || !uniqueRace(error)) throw error;
    }
  }
}

/**
 * The topic catalogue (item 2): every topic of the caller's enrolled subject-levels of one subject, including topics
 * with no eligible question, each with its count of distinct eligible bank questions. Title then documentId order is
 * applied before pagination. It returns no question, answer key or history, and writes nothing.
 */
async function listPracticeTopics(host: Core.Strapi, caller: string, subjectId: string, query: { levelId?: string; page: number; pageSize: number }) {
  const scope = await currentPracticeScope(host, caller);
  const cutoff = new Date();
  const levels = enrolledSubjectLevels(scope, subjectId, query.levelId);
  const topics: Row[] = [];
  for (const level of levels) {
    const counts = new Map<string, Set<string>>();
    for (const question of await eligibleBankQuestions(host, scope, level.documentId, undefined, cutoff, { onlineTest: { populate: testPopulate },
      passage: { populate: { onlineTest: true } } })) {
      for (const point of questionTopics(question, level.documentId)) {
        counts.set(point.documentId, (counts.get(point.documentId) ?? new Set()).add(question.documentId));
      }
    }
    const points = await host.db.query(KNOWLEDGE_POINT).findMany({ where: { subjectLevel: { documentId: level.documentId } },
      select: ["documentId", "title", "code"] }) as Row[];
    for (const point of points.filter(valid)) topics.push({ id: 0, documentId: point.documentId, title: typeof point.title === "string" ? point.title : "",
      code: typeof point.code === "string" ? point.code : null, subjectLevel: level, questionCount: counts.get(point.documentId)?.size ?? 0 });
  }
  topics.sort((a, b) => String(a.title).localeCompare(String(b.title)) || a.documentId.localeCompare(b.documentId));
  const { page, pageSize } = query;
  const offset = (page - 1) * pageSize;
  const selected = Number.isSafeInteger(offset) ? topics.slice(offset, offset + pageSize) : [];
  const decision = { branches: ["student"] as const, callerDocumentId: caller };
  return { data: selected.map(topic => ({ knowledgePointId: topic.documentId, title: topic.title, code: topic.code,
    subjectLevel: projectForCaller("subject-level", topic.subjectLevel, decision), questionCount: topic.questionCount })),
    meta: { pagination: { page, pageSize, pageCount: Math.ceil(topics.length / pageSize), total: topics.length } } };
}

/**
 * The submit postcondition (lms-phase-16-student-clarity item 6): the caller's own submitted attempt's stored wrong
 * answers become practice items, reusing the set/item keys so a retry or a later manual repair adds nothing twice.
 * Called inside the submit transaction, which this joins; it takes the same locks in the same order.
 */
export async function materializeMistakes(host: Core.Strapi, caller: string, attemptId: string) {
  return materialize(host, caller, attemptId);
}

type PracticeInput = { questionSetId: string; itemId: string; questionId: string; selectedOptionIndices: number[]; requestId: string };
const attemptPopulate = { student: true, question: true, questionSet: true, questionSetItem: true };
const canonicalIndices = (indices: number[]) => [...new Set(indices)].sort((a, b) => a - b);

function replay(attempt: Row, caller: string, data: PracticeInput): Row {
  if (relation(attempt, "student")?.documentId !== caller
    || relation(attempt, "question")?.documentId !== data.questionId
    || relation(attempt, "questionSet")?.documentId !== data.questionSetId
    || relation(attempt, "questionSetItem")?.documentId !== data.itemId
    || JSON.stringify(canonicalIndices(attempt.selectedOptionIndices as number[])) !== JSON.stringify(data.selectedOptionIndices)) {
    throw Object.assign(new Error("The practice request identifier was already used with different answers."),
      { status: 409, name: "ConflictError", expose: true });
  }
  return attempt;
}

async function createPracticeAttempt(host: Core.Strapi, caller: string, subjectId: string, input: PracticeInput) {
  const reader = strapiScopeReader(host);
  if (!isPracticeRequestId(input.requestId)) return denied();
  const data = { ...input, selectedOptionIndices: canonicalIndices(input.selectedOptionIndices) };
  const requestKey = practiceRequestKey(caller, data.requestId);
  for (let retry = 0; ; retry++) {
    try {
      return await host.db.transaction(async ({ trx }: { trx: Knex.Transaction }) => {
        // Reserve the SQLite writer before reads; same-owner requests serialize on either engine.
        if (host.db.dialect.client === "sqlite") {
          await trx(host.db.metadata.get(USER).tableName).where({ document_id: caller }).update({ id: trx.ref("id") });
        }
        const user = await reader.find(USER, caller);
        if (!valid(user)) return denied();
        await lockRow(host, trx, USER, user);
        const initial = await reader.find(QUESTION, data.questionId, questionPopulate);
        const test = relation(initial, "onlineTest");
        if (!valid(initial) || !valid(test) || !testSubjectLevel(test)) return denied();
        await lockTestDefinitions(host, trx, [test.id]);
        // Recheck the whole parent chain inside the write transaction, after definition locks.
        const set = await reader.find(SET, data.questionSetId, { owner: true, subjectLevel: { populate: subjectPopulate } });
        const item = await reader.find(ITEM, data.itemId, { questionSet: true, question: { populate: questionPopulate },
          sourceAnswer: { populate: { question: true, attempt: { populate: { student: true, onlineTest: true } } } } });
        // Item 2: renewed eligibility precedes the replay lookup, so a removed enrolment refuses even a replay.
        const scope = await currentPracticeScope(host, caller);
        if (!set || !item || !scopedSet({ ...set, items: [] }, caller, scope, new Date(), { subjectId })
          || !itemAgrees(item, set, caller) || !itemInScope(item, set, scope, new Date())
          || relation(item, "question")?.documentId !== data.questionId) return denied();
        const existing = await reader.findFirst(PRACTICE_ATTEMPT, { requestKey }, attemptPopulate);
        if (existing) return replay(existing, caller, data);
        const question = relation(item, "question")!;
        const options = question.options as { text: string; isCorrect: boolean }[];
        if (!Array.isArray(options) || data.selectedOptionIndices.some(index => index >= options.length)) {
          throw Object.assign(new Error("A selected option does not exist."), { status: 400, name: "ValidationError", expose: true });
        }
        const correct = options.flatMap((option, index) => option.isCorrect === true ? [index] : []);
        // The document middleware owns attemptedAt and the entire transactional mastery application.
        const attemptData = {
          student: caller, question: data.questionId, questionSet: data.questionSetId, questionSetItem: data.itemId,
          requestKey, selectedOptionIndices: data.selectedOptionIndices,
          selectedOptionTexts: data.selectedOptionIndices.map(index => options[index].text),
          isCorrect: JSON.stringify(correct) === JSON.stringify(data.selectedOptionIndices),
        };
        // The model supplies the required timestamp; its private requestKey is absent from generated public inputs.
        const documents = host.documents(PRACTICE_ATTEMPT) as unknown as {
          create(input: { data: typeof attemptData }): Promise<{ documentId: string }>;
        };
        const created = await documents.create({ data: attemptData });
        const persisted = await reader.find(PRACTICE_ATTEMPT, created.documentId, attemptPopulate);
        if (!persisted) throw new Error("LMS_PRACTICE_ATTEMPT_MISSING");
        return persisted;
      });
    } catch (error) {
      // A PostgreSQL unique violation aborts its transaction; reread only after leaving it.
      if (!uniqueRace(error)) throw error;
      const winner = await reader.findFirst(PRACTICE_ATTEMPT, { requestKey }, attemptPopulate);
      if (winner) return replay(winner, caller, data);
      if (retry >= 2) throw error;
    }
  }
}

/** Serve only the approved practice operations, gated by their admitted Student decision. */
export async function servePractice(host: Core.Strapi, ctx: AcademicContext, action: Action) {
  const writing = action === "materialize-question-set" || action === "create-practice-attempt";
  const rawBody = ctx.request?.body;
  const body = !writing && rawBody && typeof rawBody === "object" && !Array.isArray(rawBody)
    && Object.keys(rawBody).length === 0 ? undefined : rawBody;
  const params = ctx.params && Object.fromEntries(Object.entries(ctx.params).filter(([key]) => !/^\d+$/.test(key)));
  const input = validateLmsInput(`lms/${action}`, { params, query: ctx.query, querystring: ctx.querystring, body });
  const operation = action === "create-practice-attempt" ? CREATE : action === "materialize-question-set" ? MATERIALIZE
    : action === "get-practice" ? PRACTICE : action === "list-practice-topics" ? TOPICS : LIST;
  const admitted = lmsScopeDecision(ctx.state);
  if (!admitted || admitted.operation !== operation || !admitted.projection || !admitted.branches.includes("student")) return denied();
  const caller = admitted.projection.decision.callerDocumentId;
  const reader = strapiScopeReader(host);
  const decision = { branches: ["student"] as const, callerDocumentId: caller };
  if (action === "create-practice-attempt") {
    const data = (input.body as { data: PracticeInput }).data;
    const attempt = await createPracticeAttempt(host, caller, admitted.params.subjectId, data);
    // lms-phase-15-response-shapes: the answered question's explanation, only in the response to the Student's own
    // stored answer. The practice read keeps withholding it; online tests and exams are unchanged.
    const explanation = relation(attempt, "question")?.explanation;
    return { data: { ...projectForCaller("question-attempt", attempt, decision),
      explanation: typeof explanation === "string" && explanation.trim() !== "" ? explanation : null } };
  }
  if (action === "materialize-question-set") {
    const data = (input.body as { data: { attemptId: string } | { subjectLevelId: string; knowledgePointId?: string } }).data;
    const set = "attemptId" in data ? await materialize(host, caller, data.attemptId)
      : await materializeSelection(host, caller, data.subjectLevelId, data.knowledgePointId);
    return { data: projectForCaller("question-set", set, decision) };
  }
  if (action === "list-practice-topics") {
    return listPracticeTopics(host, caller, admitted.params.subjectId, input.query as { levelId?: string; page: number; pageSize: number });
  }
  const subjectId = action === "get-practice" ? admitted.params.subjectId : undefined;
  const where = { owner: { documentId: caller }, ...(subjectId ? { subjectLevel: { subject: { documentId: subjectId } } } : {}) };
  const rows = await host.db.query(SET).findMany({ where, populate: setPopulate, orderBy: lmsStableOrder() }) as Row[];
  const filters = input.query as { knowledgePointId?: string; levelId?: string; review?: "due" | "all" };
  const view: SetView = action === "get-practice" ? { subjectId, levelId: filters.levelId, knowledgePointId: filters.knowledgePointId,
    due: (filters.review ?? "due") === "due", practice: true } : {};
  const scope = await currentPracticeScope(host, caller);
  // Apply complete-chain validation and renewed scope before both the count and the page; reads never create rows.
  const scoped = rows.map(row => scopedSet(row, caller, scope, new Date(), view)).filter((row): row is Row => !!row);
  const { page, pageSize } = input.query as { page: number; pageSize: number };
  const total = scoped.length, offset = (page - 1) * pageSize;
  const selected = Number.isSafeInteger(offset) ? scoped.slice(offset, offset + pageSize) : [];
  return { data: selected.map(row => projectForCaller("question-set", row, decision)),
    meta: { pagination: { page, pageSize, pageCount: Math.ceil(total / pageSize), total } } };
}
