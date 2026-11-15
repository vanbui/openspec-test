import assert from "node:assert/strict";

import { answerKey, studentTestKey } from "../src/lms/model/attempt";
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
const ASSIGNMENT = "api::lms-online-test-assignment.lms-online-test-assignment";
const TOKEN = "api::lms-exam-attempt-token.lms-exam-attempt-token";

// The runtime boundary deliberately receives malformed and relation-delta inputs too.
type Row = { id?: number; documentId: string; [attribute: string]: unknown };
type Documents = {
  create: (input: { data: Record<string, unknown> }) => Promise<Row>;
  update: (input: { documentId: string; data: Record<string, unknown> }) => Promise<Row | null>;
  delete: (input: { documentId: string }) => Promise<unknown>;
  findOne: (input: { documentId: string; populate?: Record<string, boolean> }) => Promise<Row | null>;
};

export function hasCode(code: string) {
  return (error: unknown) => {
    assert.ok(error instanceof Error);
    assert.match(error.message, new RegExp(`^${code}:`));
    assert.equal((error as Error & { details: { code: string } }).details.code, code);
    return true;
  };
}

export async function attemptFixture(strapi: { documents: (uid: never) => unknown }) {
  const docs = (uid: string) => strapi.documents(uid as never) as unknown as Documents;
  const subject = await docs(SUBJECT).create({ data: { name: "Maths" } });
  const level = await docs(LEVEL).create({ data: { name: "Grade 6", value: 6 } });
  const subjectLevel = await docs(SUBJECT_LEVEL).create({ data: { subject: subject.documentId, level: level.documentId } });
  const period = await docs(ACADEMIC_PERIOD).create({ data: { year: 2026, periodType: "TERM", sequence: 4 } });
  const lmsClass = await docs(CLASS).create({ data: { className: "Maths 6A", subjectLevel: subjectLevel.documentId, academicPeriod: period.documentId } });
  const lesson = await docs(MODULE).create({ data: { title: "Term test", orderIndex: 1, moduleType: "TEST", lmsClass: lmsClass.documentId } });
  const testA = await docs(TEST).create({ data: { title: "Test A", module: lesson.documentId } });
  const testB = await docs(TEST).create({ data: { title: "Test B", module: lesson.documentId } });
  const options = [{ text: "1", isCorrect: true }, { text: "2", isCorrect: false }];
  const question = (onlineTest: string, order: number) => docs(QUESTION).create({ data: { body: `Q${order}`, order, options, onlineTest } });
  const [qA1, qA2, qB1] = [await question(testA.documentId, 1), await question(testA.documentId, 2), await question(testB.documentId, 1)];
  const user = (name: string) => docs(USER).create({ data: { username: name, email: `${name}@lms.test`, displayName: name, accountStatus: "active", protected: false } });
  const student = await user("attempt-student");
  const other = await user("attempt-other");
  return { docs, testA, testB, qA1, qA2, qB1, student, other };
}

for (const enabled of ["true", "false"]) {
  bothEngines(`attempt model with LMS ${enabled}`, async (dialect, t) => {
    const booted = await bootLmsDomainRuntime("domain_attempt", { dialect, environment: { IDAMBOX_APP_LMS_ENABLED: enabled } });
    try {
      const strapi = booted.strapi;
      const { docs, testA, testB, qA1, qA2, qB1, student, other } = await attemptFixture(strapi as never);
      let attemptId = "";

      await t.test("derives studentTestKey", async () => {
        const attempt = await docs(ATTEMPT).create({ data: { student: student.documentId, onlineTest: testA.documentId, startedAt: "2026-06-01T09:00:00.000Z" } });
        attemptId = attempt.documentId;
        const stored = await docs(ATTEMPT).findOne({ documentId: attemptId });
        assert.equal(stored?.studentTestKey, studentTestKey(student.documentId, testA.documentId));
        assert.equal(stored?.attemptStatus, "IN_PROGRESS");
        assert.equal(stored?.attemptSource, "ONLINE");
        assert.equal(stored?.elapsedSeconds, 0);
      });

      await t.test("derives answerKey", async () => {
        for (const question of [qA1, qA2]) {
          const answer = await docs(ANSWER).create({ data: { attempt: attemptId, question: question.documentId, selectedOptionIndices: [0], selectedOptionTexts: ["1"] } });
          const stored = await docs(ANSWER).findOne({ documentId: answer.documentId });
          assert.equal(stored?.answerKey, answerKey(attemptId, question.documentId));
          assert.deepEqual(stored?.selectedOptionIndices, [0]);
        }
        const fromAttempt = await docs(ATTEMPT).findOne({ documentId: attemptId, populate: { answers: true } });
        assert.equal((fromAttempt?.answers as Row[]).length, 2);
      });

      await t.test("refuses a forged key", async () => {
        await assert.rejects(docs(ATTEMPT).create({ data: { student: other.documentId, onlineTest: testA.documentId, studentTestKey: "forged" } }), hasCode("LMS_FORGED_KEY"));
        await assert.rejects(docs(ATTEMPT).update({ documentId: attemptId, data: { studentTestKey: "forged" } }), hasCode("LMS_FORGED_KEY"));
        await assert.rejects(docs(ANSWER).create({ data: { attempt: attemptId, question: qA1.documentId, answerKey: `${attemptId}:other` } }), hasCode("LMS_FORGED_KEY"));
      });

      await t.test("refuses an answer to another test's question", async () => {
        await assert.rejects(docs(ANSWER).create({ data: { attempt: attemptId, question: qB1.documentId } }), hasCode("LMS_RELATION_MISMATCH"));
      });

      await t.test("refuses changes to student, test, attempt or question after create", async () => {
        await assert.rejects(docs(ATTEMPT).update({ documentId: attemptId, data: { student: other.documentId } }), hasCode("LMS_IMMUTABLE_IDENTITY"));
        await assert.rejects(docs(ATTEMPT).update({ documentId: attemptId, data: { onlineTest: testB.documentId } }), hasCode("LMS_IMMUTABLE_IDENTITY"));
        await assert.rejects(docs(ATTEMPT).update({ documentId: attemptId, data: { attemptSource: "OMR" } }), hasCode("LMS_IMMUTABLE_IDENTITY"));
        const fromAttempt = await docs(ATTEMPT).findOne({ documentId: attemptId, populate: { answers: true } });
        const answerId = (fromAttempt?.answers as Row[])[0].documentId;
        await assert.rejects(docs(ANSWER).update({ documentId: answerId, data: { question: qA2.documentId } }), hasCode("LMS_IMMUTABLE_IDENTITY"));
        const second = await docs(ATTEMPT).create({ data: { student: other.documentId, onlineTest: testA.documentId } });
        await assert.rejects(docs(ANSWER).update({ documentId: answerId, data: { attempt: second.documentId } }), hasCode("LMS_IMMUTABLE_IDENTITY"));
      });

      await t.test("keeps a decimal score", async () => {
        await docs(ATTEMPT).update({ documentId: attemptId, data: { score: 17.25, attemptStatus: "SUBMITTED", submittedAt: "2026-06-01T09:40:00.000Z" } });
        const stored = await docs(ATTEMPT).findOne({ documentId: attemptId });
        assert.equal(Number(stored?.score), 17.25);
      });

      await t.test("a test or attempt with children cannot be deleted", async () => {
        await assert.rejects(docs(ATTEMPT).delete({ documentId: attemptId }), hasCode("LMS_DEPENDANTS_EXIST"));
        await assert.rejects(docs(TEST).update({ documentId: testB.documentId, data: { title: "Still B" } }).then(() => docs(TEST).delete({ documentId: testA.documentId })),
          hasCode("LMS_DEPENDANTS_EXIST"));
      });

      let assignmentId = "";
      await t.test("derives the assignment key", async () => {
        const before = Date.now();
        const assignment = await docs(ASSIGNMENT).create({ data: { student: student.documentId, onlineTest: testB.documentId } });
        assignmentId = assignment.documentId;
        const stored = await docs(ASSIGNMENT).findOne({ documentId: assignmentId });
        assert.equal(stored?.studentTestKey, studentTestKey(student.documentId, testB.documentId));
        assert.ok(new Date(stored?.assignedAt as string).getTime() >= before - 1000);
        assert.equal(stored?.sendCount, 0);
        await assert.rejects(docs(ASSIGNMENT).create({ data: { student: other.documentId, onlineTest: testB.documentId, studentTestKey: "forged" } }), hasCode("LMS_FORGED_KEY"));
        await assert.rejects(docs(ASSIGNMENT).update({ documentId: assignmentId, data: { student: other.documentId } }), hasCode("LMS_IMMUTABLE_IDENTITY"));
        await assert.rejects(docs(TEST).delete({ documentId: testB.documentId }), hasCode("LMS_DEPENDANTS_EXIST"));
      });

      await t.test("refuses server-owned assignment bookkeeping on Document Service input", async () => {
        for (const data of [{ sendCount: 1 }, { sentAt: "2026-06-02T00:00:00.000Z" }, { lastSentBy: 1 }, { revokedAt: "2026-06-02T00:00:00.000Z" }, { revokedBy: 1 },
          { assignedAt: "2020-01-01T00:00:00.000Z" }]) {
          await assert.rejects(docs(ASSIGNMENT).update({ documentId: assignmentId, data }), hasCode("LMS_SERVER_OWNED_FIELD"), JSON.stringify(data));
        }
        await assert.rejects(docs(ASSIGNMENT).create({ data: { student: other.documentId, onlineTest: testA.documentId, assignedAt: "2020-01-01T00:00:00.000Z" } }),
          hasCode("LMS_SERVER_OWNED_FIELD"));
        await docs(ASSIGNMENT).update({ documentId: assignmentId, data: { sendCount: 0, revokedAt: null } });
      });

      const tokenHash = "0123456789abcdef".repeat(4);
      await t.test("the token schema holds only a hash, expiry, use time and assignment", () => {
        const attributes = Object.keys((strapi.contentTypes[TOKEN as never] as unknown as { attributes: Record<string, unknown> }).attributes)
          .filter((name) => !["id", "documentId", "createdAt", "updatedAt", "publishedAt", "createdBy", "updatedBy", "locale", "localizations"].includes(name));
        assert.deepEqual(attributes.sort(), ["assignment", "expiresAt", "tokenHash", "usedAt"]);
      });

      await t.test("refuses token writes through the Document Service", async () => {
        await assert.rejects(docs(TOKEN).create({ data: { tokenHash, expiresAt: "2026-07-01T00:00:00.000Z", assignment: assignmentId } }), hasCode("LMS_EXAM_TOKEN_WRITE_FORBIDDEN"));
      });

      await t.test("a raw fixture token reads back, and Document Service updates and deletes of it are refused", async () => {
        const table = strapi.db.metadata.get(TOKEN as never).tableName;
        await strapi.db.connection(table).insert({ document_id: "fixture-token-1", token_hash: tokenHash, expires_at: new Date("2026-07-01T00:00:00.000Z"),
          created_at: new Date(), updated_at: new Date(), published_at: new Date() });
        const stored = await strapi.db.query(TOKEN as never).findOne({ where: { documentId: "fixture-token-1" } }) as Row | null;
        assert.equal(stored?.tokenHash, tokenHash);
        await assert.rejects(docs(TOKEN).update({ documentId: "fixture-token-1", data: { usedAt: "2026-06-03T00:00:00.000Z" } }), hasCode("LMS_EXAM_TOKEN_WRITE_FORBIDDEN"));
        await assert.rejects(docs(TOKEN).delete({ documentId: "fixture-token-1" }), hasCode("LMS_EXAM_TOKEN_WRITE_FORBIDDEN"));
      });

      await t.test("refuses bulk token writes", async () => {
        const query = strapi.db.query(TOKEN as never) as unknown as {
          updateMany: (input: { where: Record<string, unknown>; data: Record<string, unknown> }) => Promise<unknown>;
          deleteMany: (input: { where: Record<string, unknown> }) => Promise<unknown>;
          createMany: (input: { data: Record<string, unknown>[] }) => Promise<unknown>;
        };
        await assert.rejects(query.updateMany({ where: { documentId: "fixture-token-1" }, data: { usedAt: new Date() } }), hasCode("LMS_EXAM_TOKEN_WRITE_FORBIDDEN"));
        await assert.rejects(query.deleteMany({ where: { documentId: "fixture-token-1" } }), hasCode("LMS_EXAM_TOKEN_WRITE_FORBIDDEN"));
        await assert.rejects(query.createMany({ data: [{ tokenHash: "f".repeat(64), expiresAt: new Date() }] }));
        const stored = await strapi.db.query(TOKEN as never).findOne({ where: { documentId: "fixture-token-1" } }) as Row | null;
        assert.equal(stored?.usedAt, null);
      });
    } finally {
      await booted.close();
    }
  });
}
