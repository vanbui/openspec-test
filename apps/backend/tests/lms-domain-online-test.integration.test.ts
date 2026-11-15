import assert from "node:assert/strict";

import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";

const LEVEL = "api::lms-level.lms-level";
const SUBJECT = "api::lms-subject.lms-subject";
const SUBJECT_LEVEL = "api::lms-subject-level.lms-subject-level";
const ACADEMIC_PERIOD = "api::lms-academic-period.lms-academic-period";
const CLASS = "api::lms-class.lms-class";
const MODULE = "api::lms-module.lms-module";
const TEST = "api::lms-online-test.lms-online-test";
const PASSAGE = "api::lms-online-test-passage.lms-online-test-passage";
const QUESTION = "api::lms-online-test-question.lms-online-test-question";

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

export const LONG_MARKDOWN = [
  "# Reading: the water cycle",
  "",
  "Water evaporates when $T > 100^{\\circ}\\mathrm{C}$ at sea level, and condenses as it cools.",
  "",
  "$$\\sum_{i=1}^{n} x_i = \\frac{n(n+1)}{2}$$",
  "",
  "- Tabs\tand trailing spaces   ",
  "- Unicode: café, naïve, 数学, emoji 🌧️",
  "\r\nWindows line ending above, backslashes \\\\ and `code`.",
  ...Array.from({ length: 200 }, (_, index) => `Line ${index + 1}: ${"lorem ipsum ".repeat(5)}`),
].join("\n");

for (const enabled of ["false", "true"]) {
  bothEngines(`online test model with LMS ${enabled}`, async (dialect, t) => {
    const booted = await bootLmsDomainRuntime("domain_online_test", { dialect, environment: { IDAMBOX_APP_LMS_ENABLED: enabled } });
    try {
      const strapi = booted.strapi;
      const docs = (uid: string) => strapi.documents(uid as never) as unknown as Documents;
      const subject = await docs(SUBJECT).create({ data: { name: "Reading" } });
      const level = await docs(LEVEL).create({ data: { name: "Grade 4", value: 4 } });
      const subjectLevel = await docs(SUBJECT_LEVEL).create({ data: { subject: subject.documentId, level: level.documentId } });
      const period = await docs(ACADEMIC_PERIOD).create({ data: { year: 2026, periodType: "TERM", sequence: 3 } });
      const lmsClass = await docs(CLASS).create({ data: { className: "Reading 4A", subjectLevel: subjectLevel.documentId, academicPeriod: period.documentId } });
      const lesson = await docs(MODULE).create({ data: { title: "Test week", orderIndex: 1, moduleType: "TEST", assessmentType: "TERM", lmsClass: lmsClass.documentId } });
      let moduleTestId = "";

      await t.test(`boots with LMS ${enabled === "true" ? "enabled" : "disabled"} and math-markdown fields registered`, () => {
        assert.equal(process.env.IDAMBOX_APP_LMS_ENABLED, enabled);
        const fields = strapi.get("custom-fields") as unknown as { get: (uid: string) => { type: string } | undefined };
        for (const uid of ["global::math-markdown", "global::math-markdown-inline"]) assert.equal(fields.get(uid)?.type, "text", uid);
        for (const [uid, table] of [[TEST, "lms_online_tests"], [PASSAGE, "lms_online_test_passages"]] as const) {
          assert.equal(strapi.db.metadata.get(uid as never).tableName, table);
        }
      });

      await t.test("a module test and an entrance test persist", async () => {
        const moduleTest = await docs(TEST).create({ data: { title: "Term test", module: lesson.documentId, durationSeconds: 1800 } });
        moduleTestId = moduleTest.documentId;
        const entrance = await docs(TEST).create({ data: { title: "Placement", testType: "ENTRANCE", subjectLevel: subjectLevel.documentId } });
        const storedModule = await docs(TEST).findOne({ documentId: moduleTestId, populate: { module: true } });
        assert.equal(storedModule?.testType, "MODULE");
        assert.equal(storedModule?.deliveryMode, "ONLINE");
        assert.equal((storedModule?.module as Row).documentId, lesson.documentId);
        const storedEntrance = await docs(TEST).findOne({ documentId: entrance.documentId, populate: { subjectLevel: true, module: true } });
        assert.equal((storedEntrance?.subjectLevel as Row).documentId, subjectLevel.documentId);
        assert.equal(storedEntrance?.module, null);
        const fromModule = await docs(MODULE).findOne({ documentId: lesson.documentId, populate: { onlineTests: true } });
        assert.deepEqual((fromModule?.onlineTests as Row[]).map((row) => row.documentId), [moduleTestId]);
      });

      await t.test("target rule: a MODULE test needs a module and an ENTRANCE test a subject-level, never both", async () => {
        await assert.rejects(docs(TEST).create({ data: { module: lesson.documentId, subjectLevel: subjectLevel.documentId } }), hasCode("LMS_REQUIRED_RELATION"));
        await assert.rejects(docs(TEST).create({ data: { testType: "ENTRANCE", subjectLevel: subjectLevel.documentId, module: lesson.documentId } }),
          hasCode("LMS_REQUIRED_RELATION"));
        await assert.rejects(docs(TEST).create({ data: { title: "No module" } }), hasCode("LMS_REQUIRED_RELATION"));
        await assert.rejects(docs(TEST).create({ data: { testType: "ENTRANCE" } }), hasCode("LMS_REQUIRED_RELATION"));
        await assert.rejects(docs(TEST).update({ documentId: moduleTestId, data: { module: null } }), hasCode("LMS_REQUIRED_RELATION"));
      });

      await t.test("a long multi-line math-markdown passage round-trips byte-identical", async () => {
        const row = await docs(PASSAGE).create({ data: { body: LONG_MARKDOWN, onlineTest: moduleTestId } });
        const stored = await docs(PASSAGE).findOne({ documentId: row.documentId, populate: { onlineTest: true } });
        assert.equal(stored?.body, LONG_MARKDOWN);
        assert.equal(Buffer.compare(Buffer.from(String(stored?.body)), Buffer.from(LONG_MARKDOWN)), 0);
        assert.equal((stored?.onlineTest as Row).documentId, moduleTestId);
        await assert.rejects(docs(PASSAGE).create({ data: { body: "Orphan" } }), hasCode("LMS_REQUIRED_RELATION"));
      });

      await t.test("both LMS components resolve", () => {
        for (const uid of ["lms.rubric-tier", "lms.test-option"]) assert.ok(strapi.components[uid as never], uid);
        const option = strapi.components["lms.test-option" as never] as unknown as { attributes: Record<string, { type: string; customField?: string }> };
        assert.equal(option.attributes.text.customField, "global::math-markdown-inline");
      });

      await t.test("a question with three options round-trips with option order, text and isCorrect preserved", async () => {
        const options = [
          { text: "$\\frac{1}{2}$", isCorrect: false }, { text: "**0.5** exactly", isCorrect: true }, { text: "Neither", isCorrect: false },
        ];
        const question = await docs(QUESTION).create({ data: { body: LONG_MARKDOWN, explanation: "Halves.", answerMode: "SINGLE", order: 1, options, onlineTest: moduleTestId } });
        const stored = await docs(QUESTION).findOne({ documentId: question.documentId, populate: { options: true, onlineTest: true } });
        assert.deepEqual((stored?.options as Row[]).map(({ text, isCorrect }) => ({ text, isCorrect })), options);
        assert.equal(stored?.body, LONG_MARKDOWN);
        assert.equal(stored?.points, 1);
        const fromTest = await docs(TEST).findOne({ documentId: moduleTestId, populate: { questions: true } });
        assert.deepEqual((fromTest?.questions as Row[]).map((row) => row.documentId), [question.documentId]);
      });

      await t.test("partial question updates are checked against the persisted options and answer mode", async () => {
        const two = [{ text: "A", isCorrect: true }, { text: "B", isCorrect: true }, { text: "C", isCorrect: false }];
        const question = await docs(QUESTION).create({ data: { answerMode: "MULTIPLE", options: two, onlineTest: moduleTestId } });
        await assert.rejects(docs(QUESTION).update({ documentId: question.documentId, data: { answerMode: "SINGLE" } }), hasCode("LMS_FIELD_INVALID"));
        await assert.rejects(docs(QUESTION).update({ documentId: question.documentId, data: { options: [{ text: "A", isCorrect: false }] } }), hasCode("LMS_FIELD_INVALID"));
        await assert.rejects(docs(QUESTION).create({ data: { answerMode: "SINGLE", options: [], onlineTest: moduleTestId } }), hasCode("LMS_FIELD_INVALID"));
        await docs(QUESTION).update({ documentId: question.documentId, data: { options: [{ text: "A", isCorrect: true }] } });
        const stored = await docs(QUESTION).findOne({ documentId: question.documentId, populate: { options: true } });
        assert.equal(stored?.answerMode, "MULTIPLE");
        assert.equal((stored?.options as Row[]).length, 1);
      });

      await t.test("a passage of another test is refused, and type and delivery are fixed once questions exist", async () => {
        const entrance = await docs(TEST).create({ data: { testType: "ENTRANCE", subjectLevel: subjectLevel.documentId } });
        const foreign = await docs(PASSAGE).create({ data: { body: "Other", onlineTest: entrance.documentId } });
        await assert.rejects(docs(QUESTION).create({ data: { options: [{ text: "x", isCorrect: true }], onlineTest: moduleTestId, passage: foreign.documentId } }),
          hasCode("LMS_RELATION_MISMATCH"));
        await assert.rejects(docs(TEST).update({ documentId: moduleTestId, data: { deliveryMode: "OFFLINE" } }), hasCode("LMS_IMMUTABLE_IDENTITY"));
        await assert.rejects(docs(TEST).update({ documentId: moduleTestId, data: { durationSeconds: 0 } }), hasCode("LMS_FIELD_INVALID"));
        await docs(TEST).update({ documentId: moduleTestId, data: { durationSeconds: null } });
        await docs(TEST).update({ documentId: entrance.documentId, data: { deliveryMode: "OFFLINE" } });
        assert.equal((await docs(TEST).findOne({ documentId: entrance.documentId }))?.deliveryMode, "OFFLINE");
        await assert.rejects(docs(TEST).delete({ documentId: entrance.documentId }), hasCode("LMS_DEPENDANTS_EXIST"));
        await docs(PASSAGE).delete({ documentId: foreign.documentId });
        await docs(TEST).delete({ documentId: entrance.documentId });
      });

      await t.test("tests with questions and passages used by questions cannot be deleted, including bulk deletes", async () => {
        const used = await docs(PASSAGE).create({ data: { body: "Shared", onlineTest: moduleTestId } });
        await docs(QUESTION).create({ data: { options: [{ text: "x", isCorrect: true }], onlineTest: moduleTestId, passage: used.documentId } });
        await assert.rejects(docs(PASSAGE).delete({ documentId: used.documentId }), hasCode("LMS_DEPENDANTS_EXIST"));
        await assert.rejects(docs(TEST).delete({ documentId: moduleTestId }), hasCode("LMS_DEPENDANTS_EXIST"));
        await assert.rejects(docs(MODULE).delete({ documentId: lesson.documentId }), hasCode("LMS_DEPENDANTS_EXIST"));
        const query = (uid: string) => strapi.db.query(uid as never) as unknown as { deleteMany: (input: { where: Record<string, unknown> }) => Promise<unknown> };
        await assert.rejects(query(TEST).deleteMany({ where: { documentId: moduleTestId } }), hasCode("LMS_DEPENDANTS_EXIST"));
        await assert.rejects(query(PASSAGE).deleteMany({ where: { documentId: used.documentId } }), hasCode("LMS_DEPENDANTS_EXIST"));
        assert.ok(await docs(TEST).findOne({ documentId: moduleTestId }));
      });
    } finally {
      await booted.close();
    }
  });
}
