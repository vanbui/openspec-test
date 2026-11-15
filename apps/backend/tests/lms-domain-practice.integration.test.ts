import assert from "node:assert/strict";

import { applyPracticeMastery, questionSetItemKey, questionSetKey } from "../src/lms/model/practice";
import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";

const LEVEL = "api::lms-level.lms-level";
const SUBJECT = "api::lms-subject.lms-subject";
const SUBJECT_LEVEL = "api::lms-subject-level.lms-subject-level";
const ACADEMIC_PERIOD = "api::lms-academic-period.lms-academic-period";
const CLASS = "api::lms-class.lms-class";
const MODULE = "api::lms-module.lms-module";
const TEST = "api::lms-online-test.lms-online-test";
const QUESTION = "api::lms-online-test-question.lms-online-test-question";
const ATTEMPT = "api::lms-online-test-attempt.lms-online-test-attempt";
const ANSWER = "api::lms-online-test-answer.lms-online-test-answer";
const USER = "api::idambox-user.idambox-user";
const SET = "api::lms-question-set.lms-question-set";
const ITEM = "api::lms-question-set-item.lms-question-set-item";
const PRACTICE = "api::lms-question-attempt.lms-question-attempt";

// The runtime boundary deliberately receives malformed and relation-delta inputs too.
type Row = { id?: number; documentId: string; [attribute: string]: unknown };
type Documents = {
  create: (input: { data: Record<string, unknown> }) => Promise<Row>;
  update: (input: { documentId: string; data: Record<string, unknown> }) => Promise<Row | null>;
  delete: (input: { documentId: string }) => Promise<unknown>;
  findOne: (input: { documentId: string; populate?: Record<string, unknown> }) => Promise<Row | null>;
};

export function hasCode(code: string) {
  return (error: unknown) => {
    assert.ok(error instanceof Error);
    assert.match(error.message, new RegExp(`^${code}:`));
    assert.equal((error as Error & { details: { code: string } }).details.code, code);
    return true;
  };
}

export async function practiceFixture(strapi: { documents: (uid: never) => unknown }) {
  const docs = (uid: string) => strapi.documents(uid as never) as unknown as Documents;
  const subject = await docs(SUBJECT).create({ data: { name: "Maths" } });
  const level = await docs(LEVEL).create({ data: { name: "Grade 6", value: 6 } });
  const level7 = await docs(LEVEL).create({ data: { name: "Grade 7", value: 7 } });
  const subjectLevel = await docs(SUBJECT_LEVEL).create({ data: { subject: subject.documentId, level: level.documentId } });
  const otherSubjectLevel = await docs(SUBJECT_LEVEL).create({ data: { subject: subject.documentId, level: level7.documentId } });
  const period = await docs(ACADEMIC_PERIOD).create({ data: { year: 2026, periodType: "TERM", sequence: 4 } });
  const lmsClass = await docs(CLASS).create({ data: { className: "Maths 6A", subjectLevel: subjectLevel.documentId, academicPeriod: period.documentId } });
  const lesson = await docs(MODULE).create({ data: { title: "Term test", orderIndex: 1, moduleType: "TEST", lmsClass: lmsClass.documentId } });
  const test = await docs(TEST).create({ data: { title: "Test A", module: lesson.documentId } });
  const options = [{ text: "1", isCorrect: true }, { text: "2", isCorrect: false }];
  const question = (order: number) => docs(QUESTION).create({ data: { body: `Q${order}`, order, options, onlineTest: test.documentId } });
  const [q1, q2, q3] = [await question(1), await question(2), await question(3)];
  const user = (name: string) => docs(USER).create({ data: { username: name, email: `${name}@lms.test`, displayName: name, accountStatus: "active", protected: false } });
  const student = await user("practice-student");
  const other = await user("practice-other");
  // A submitted test answer each, to serve as an item's source answer.
  const answerOf = async (who: Row, q: Row) => {
    const attempt = await docs(ATTEMPT).create({ data: { student: who.documentId, onlineTest: test.documentId } });
    return docs(ANSWER).create({ data: { attempt: attempt.documentId, question: q.documentId, selectedOptionIndices: [1], selectedOptionTexts: ["2"] } });
  };
  const studentAnswer = await answerOf(student, q1);
  const otherAnswer = await answerOf(other, q1);
  return { docs, subjectLevel, otherSubjectLevel, q1, q2, q3, student, other, studentAnswer, otherAnswer };
}

for (const enabled of ["true", "false"]) {
  bothEngines(`practice model with LMS ${enabled}`, async (dialect, t) => {
    const booted = await bootLmsDomainRuntime("domain_practice", { dialect, environment: { IDAMBOX_APP_LMS_ENABLED: enabled } });
    try {
      const strapi = booted.strapi;
      const { docs, subjectLevel, otherSubjectLevel, q1, q2, q3, student, other, studentAnswer, otherAnswer } = await practiceFixture(strapi as never);
      let setId = "";
      const itemIds: string[] = [];

      await t.test("keys derive from relations", async () => {
        const set = await docs(SET).create({ data: { name: "Fractions", owner: student.documentId, subjectLevel: subjectLevel.documentId } });
        setId = set.documentId;
        const storedSet = await strapi.db.query(SET as never).findOne({ where: { documentId: setId } }) as Row | null;
        assert.equal(storedSet?.setKey, questionSetKey(student.documentId, subjectLevel.documentId));
        for (const [question, order, sourceAnswer] of [[q1, 2, studentAnswer.documentId], [q2, 1, undefined]] as const) {
          const item = await docs(ITEM).create({ data: { questionSet: setId, question: question.documentId, order, sourceAnswer } });
          itemIds.push(item.documentId);
          const stored = await strapi.db.query(ITEM as never).findOne({ where: { documentId: item.documentId } }) as Row | null;
          assert.equal(stored?.itemKey, questionSetItemKey(setId, question.documentId));
          assert.equal(stored?.masteryStreak, 0);
        }
        await assert.rejects(docs(SET).create({ data: { owner: other.documentId, subjectLevel: subjectLevel.documentId, setKey: "forged" } }), hasCode("LMS_FORGED_KEY"));
        await assert.rejects(docs(ITEM).create({ data: { questionSet: setId, question: q3.documentId, itemKey: "forged" } }), hasCode("LMS_FORGED_KEY"));
        await assert.rejects(docs(SET).update({ documentId: setId, data: { owner: other.documentId } }), hasCode("LMS_IMMUTABLE_IDENTITY"));
        await assert.rejects(docs(SET).update({ documentId: setId, data: { subjectLevel: otherSubjectLevel.documentId } }), hasCode("LMS_IMMUTABLE_IDENTITY"));
        await assert.rejects(docs(ITEM).update({ documentId: itemIds[0], data: { question: q3.documentId } }), hasCode("LMS_IMMUTABLE_IDENTITY"));
        await assert.rejects(docs(SET).create({ data: { owner: student.documentId } }), hasCode("LMS_REQUIRED_RELATION"));
      });

      await t.test("a practice attempt against the set persists with a server-set time", async () => {
        const before = Date.now();
        const attempt = await docs(PRACTICE).create({ data: { student: student.documentId, question: q2.documentId, questionSet: setId, questionSetItem: itemIds[1],
          selectedOptionIndices: [0], selectedOptionTexts: ["1"], isCorrect: true } });
        const stored = await docs(PRACTICE).findOne({ documentId: attempt.documentId });
        assert.ok(new Date(stored?.attemptedAt as string).getTime() >= before - 1000);
        await assert.rejects(docs(PRACTICE).create({ data: { student: student.documentId, question: q2.documentId, attemptedAt: "2020-01-01T00:00:00.000Z" } }),
          hasCode("LMS_SERVER_OWNED_FIELD"));
        await assert.rejects(docs(PRACTICE).create({ data: { student: student.documentId, question: q2.documentId, masteryAppliedAt: "2020-01-01T00:00:00.000Z" } }),
          hasCode("LMS_SERVER_OWNED_FIELD"));
      });

      await t.test("an attempt outside a set is accepted for an existing student and question", async () => {
        const attempt = await docs(PRACTICE).create({ data: { student: other.documentId, question: q3.documentId, isCorrect: false } });
        assert.ok(attempt.documentId);
        await assert.rejects(docs(PRACTICE).create({ data: { question: q3.documentId } }), hasCode("LMS_REQUIRED_RELATION"));
      });

      await t.test("refuses a cross-owner attempt", async () => {
        await assert.rejects(docs(PRACTICE).create({ data: { student: other.documentId, question: q2.documentId, questionSet: setId, questionSetItem: itemIds[1] } }),
          hasCode("LMS_RELATION_MISMATCH"));
        // The item must belong to the set and ask the attempted question; set and item are given together.
        await assert.rejects(docs(PRACTICE).create({ data: { student: student.documentId, question: q1.documentId, questionSet: setId, questionSetItem: itemIds[1] } }),
          hasCode("LMS_RELATION_MISMATCH"));
        await assert.rejects(docs(PRACTICE).create({ data: { student: student.documentId, question: q2.documentId, questionSet: setId } }), hasCode("LMS_RELATION_MISMATCH"));
      });

      await t.test("refuses a sourceAnswer of another Student", async () => {
        await assert.rejects(docs(ITEM).create({ data: { questionSet: setId, question: q1.documentId, sourceAnswer: otherAnswer.documentId } }), hasCode("LMS_RELATION_MISMATCH"));
        // Same owner but another question.
        await assert.rejects(docs(ITEM).create({ data: { questionSet: setId, question: q3.documentId, sourceAnswer: studentAnswer.documentId } }), hasCode("LMS_RELATION_MISMATCH"));
      });

      await t.test("empty set is valid", async () => {
        const empty = await docs(SET).create({ data: { owner: other.documentId, subjectLevel: subjectLevel.documentId } });
        const stored = await docs(SET).findOne({ documentId: empty.documentId, populate: { items: true } });
        assert.deepEqual(stored?.items, []);
      });

      await t.test("items order is stable on ties", async () => {
        const set = await docs(SET).create({ data: { owner: student.documentId, subjectLevel: otherSubjectLevel.documentId } });
        const created: string[] = [];
        for (const question of [q3, q1, q2]) created.push((await docs(ITEM).create({ data: { questionSet: set.documentId, question: question.documentId, order: 1 } })).documentId);
        const rows = await strapi.db.query(ITEM as never).findMany({ where: { questionSet: { documentId: set.documentId } }, orderBy: [{ order: "asc" }, { id: "asc" }] }) as Row[];
        assert.deepEqual(rows.map((row) => row.documentId), created);
      });

      // Failure injection below the Document Service: an item write fails while the flag is set.
      let failItemWrites = false;
      strapi.db.lifecycles.subscribe({ models: [ITEM], beforeUpdate: () => { if (failItemWrites) throw new Error("injected mastery failure"); } });
      const itemState = async (documentId: string) => strapi.db.query(ITEM as never).findOne({ where: { documentId } }) as Promise<Row | null>;
      const practiceCount = () => strapi.db.query(PRACTICE as never).count({}) as Promise<number>;
      let masteryItem = "";
      let appliedAttempt = "";
      const practise = (isCorrect: boolean) => docs(PRACTICE).create({ data: { student: student.documentId, question: q3.documentId, questionSet: setId,
        questionSetItem: masteryItem, isCorrect } });

      await t.test("an attempt in a set applies its mastery in the create transaction", async () => {
        masteryItem = (await docs(ITEM).create({ data: { questionSet: setId, question: q3.documentId } })).documentId;
        const attempt = await practise(true);
        appliedAttempt = attempt.documentId;
        const stored = await strapi.db.query(PRACTICE as never).findOne({ where: { documentId: appliedAttempt } }) as Row | null;
        const item = await itemState(masteryItem);
        assert.equal(item?.masteryStreak, 1);
        assert.equal(item?.resolvedAt, null);
        assert.equal(new Date(item?.nextReviewAt as string).getTime(), new Date(stored?.attemptedAt as string).getTime() + 7 * 86_400_000);
        assert.ok(stored?.masteryAppliedAt);
      });

      await t.test("replaying the same attempt changes the item once", async () => {
        const before = await itemState(masteryItem);
        await applyPracticeMastery(strapi, appliedAttempt);
        assert.deepEqual(await itemState(masteryItem), before);
      });

      await t.test("a failed mastery update leaves neither the attempt nor a changed item", async () => {
        const [count, before] = [await practiceCount(), await itemState(masteryItem)];
        failItemWrites = true;
        try {
          await assert.rejects(practise(true), /injected mastery failure/);
        } finally {
          failItemWrites = false;
        }
        assert.equal(await practiceCount(), count);
        assert.deepEqual(await itemState(masteryItem), before);
      });

      await t.test("two concurrent attempts on one item both apply", async () => {
        const before = (await itemState(masteryItem))?.masteryStreak as number;
        // PostgreSQL's pool supplies independent transaction connections; SQLite writes are serialized.
        if (dialect === "postgres") await Promise.all([practise(true), practise(true)]);
        else { await practise(true); await practise(true); }
        const item = await itemState(masteryItem);
        assert.equal(item?.masteryStreak, before + 2);
        assert.ok(item?.resolvedAt);
        const wrong = await practise(false);
        const reset = await itemState(masteryItem);
        assert.equal(reset?.masteryStreak, 0);
        assert.equal(reset?.resolvedAt, null);
        const stored = await strapi.db.query(PRACTICE as never).findOne({ where: { documentId: wrong.documentId } }) as Row | null;
        assert.equal(new Date(reset?.nextReviewAt as string).getTime(), new Date(stored?.attemptedAt as string).getTime());
      });

      await t.test("bulk writes to sets, items and attempts are refused", async () => {
        for (const uid of [SET, ITEM, PRACTICE]) {
          const query = strapi.db.query(uid as never) as unknown as {
            updateMany: (input: { where: Record<string, unknown>; data: Record<string, unknown> }) => Promise<unknown>;
            deleteMany: (input: { where: Record<string, unknown> }) => Promise<unknown>;
            createMany: (input: { data: Record<string, unknown>[] }) => Promise<unknown>;
          };
          await assert.rejects(query.updateMany({ where: {}, data: {} }), /LMS_BULK_WRITE_FORBIDDEN/, uid);
          await assert.rejects(query.deleteMany({ where: {} }), /LMS_BULK_WRITE_FORBIDDEN/, uid);
          await assert.rejects(query.createMany({ data: [{}] }), /LMS_BULK_WRITE_FORBIDDEN/, uid);
        }
      });

      await t.test("sets with items, practised items and used questions cannot be deleted", async () => {
        await assert.rejects(docs(SET).delete({ documentId: setId }), hasCode("LMS_DEPENDANTS_EXIST"));
        await assert.rejects(docs(ITEM).delete({ documentId: itemIds[1] }), hasCode("LMS_DEPENDANTS_EXIST"));
        await assert.rejects(docs(QUESTION).delete({ documentId: q2.documentId }), hasCode("LMS_DEPENDANTS_EXIST"));
      });
    } finally {
      await booted.close();
    }
  });
}
