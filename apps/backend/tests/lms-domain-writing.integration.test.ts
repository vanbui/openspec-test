import assert from "node:assert/strict";

import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";

const LEVEL = "api::lms-level.lms-level";
const SUBJECT = "api::lms-subject.lms-subject";
const SUBJECT_LEVEL = "api::lms-subject-level.lms-subject-level";
const ACADEMIC_PERIOD = "api::lms-academic-period.lms-academic-period";
const CLASS = "api::lms-class.lms-class";
const MODULE = "api::lms-module.lms-module";
const HOMEWORK = "api::lms-writing-homework.lms-writing-homework";
const SUBMISSION = "api::lms-writing-submission.lms-writing-submission";
const USER = "api::idambox-user.idambox-user";
const CRITERION = "api::lms-criterion.lms-criterion";
const SETTINGS = "api::lms-writing-ai-settings.lms-writing-ai-settings";

// The runtime boundary deliberately receives malformed and relation-delta inputs too.
type Row = { id?: number; documentId: string; [attribute: string]: unknown };
type Documents = {
  create: (input: { data: Record<string, unknown> }) => Promise<Row>;
  update: (input: { documentId: string; data: Record<string, unknown> }) => Promise<Row | null>;
  delete: (input: { documentId: string }) => Promise<unknown>;
  findOne: (input: { documentId: string; populate?: Record<string, boolean> }) => Promise<Row | null>;
};
type Query = { updateMany: (input: { where: Record<string, unknown>; data: Record<string, unknown> }) => Promise<unknown> };

export function hasCode(code: string) {
  return (error: unknown) => {
    assert.ok(error instanceof Error);
    assert.match(error.message, new RegExp(`^${code}:`));
    assert.equal((error as Error & { details: { code: string } }).details.code, code);
    return true;
  };
}

const RELEASE_FIELDS = ["published", "releasedAt", "finalScore", "tutorFeedback", "updatedAt"] as const;

for (const enabled of ["true", "false"]) {
  bothEngines(`writing model with LMS ${enabled}`, async (dialect, t) => {
    const booted = await bootLmsDomainRuntime("domain_writing", { dialect, environment: { IDAMBOX_APP_LMS_ENABLED: enabled } });
    try {
      const strapi = booted.strapi;
      const docs = (uid: string) => strapi.documents(uid as never) as unknown as Documents;
      const subject = await docs(SUBJECT).create({ data: { name: "English" } });
      const level = await docs(LEVEL).create({ data: { name: "Grade 5", value: 5 } });
      const subjectLevel = await docs(SUBJECT_LEVEL).create({ data: { subject: subject.documentId, level: level.documentId } });
      const period = await docs(ACADEMIC_PERIOD).create({ data: { year: 2026, periodType: "TERM", sequence: 2 } });
      const lmsClass = await docs(CLASS).create({ data: { className: "English 5A", subjectLevel: subjectLevel.documentId, academicPeriod: period.documentId } });
      const lesson = await docs(MODULE).create({ data: { title: "Narratives", orderIndex: 1, lmsClass: lmsClass.documentId } });
      const newUser = (name: string) => docs(USER).create({ data: {
        username: name, email: `${name}@lms.test`, displayName: name, accountStatus: "active", protected: false,
      } });
      const student = await newUser("writing-student");
      const tutor = await newUser("writing-tutor");
      const homework = await docs(HOMEWORK).create({ data: { title: "A day at the beach", promptText: "Write a narrative.", module: lesson.documentId } });
      let submissionId = "";
      const snapshot = async () => {
        const row = await docs(SUBMISSION).findOne({ documentId: submissionId, populate: { publishedBy: true } });
        return { ...Object.fromEntries(RELEASE_FIELDS.map((field) => [field, row?.[field]])), publishedBy: row?.publishedBy ?? null } as Record<string, unknown>;
      };

      await t.test("registers writing homework and submission whatever IDAMBOX_APP_LMS_ENABLED says", async () => {
        assert.equal(process.env.IDAMBOX_APP_LMS_ENABLED, enabled);
        for (const [uid, table] of [[HOMEWORK, "lms_writing_homeworks"], [SUBMISSION, "lms_writing_submissions"]] as const) {
          assert.equal(strapi.db.metadata.get(uid as never).tableName, table);
        }
        const fromModule = await docs(MODULE).findOne({ documentId: lesson.documentId, populate: { writingHomeworks: true } });
        assert.deepEqual((fromModule?.writingHomeworks as Row[]).map((row) => row.documentId), [homework.documentId]);
      });

      await t.test("a new submission is unreleased although publishedAt is set", async () => {
        const row = await docs(SUBMISSION).create({ data: {
          submissionText: "The waves were loud.", student: student.documentId, writingHomework: homework.documentId,
        } });
        submissionId = row.documentId;
        const stored = await docs(SUBMISSION).findOne({ documentId: submissionId, populate: { publishedBy: true, student: true, writingHomework: true } });
        assert.ok(stored?.publishedAt, "the framework sets publishedAt on every row");
        assert.equal(stored?.published, false);
        assert.equal(stored?.releasedAt, null);
        assert.equal(stored?.publishedBy, null);
        assert.equal(stored?.submissionStatus, "DRAFT");
        assert.equal((stored?.student as Row).documentId, student.documentId);
        assert.equal((stored?.writingHomework as Row).documentId, homework.documentId);
      });

      await t.test("a submission without a student or homework is refused", async () => {
        await assert.rejects(docs(SUBMISSION).create({ data: { submissionText: "x", writingHomework: homework.documentId } }), hasCode("LMS_REQUIRED_RELATION"));
        await assert.rejects(docs(SUBMISSION).create({ data: { submissionText: "x", student: student.documentId } }), hasCode("LMS_REQUIRED_RELATION"));
      });

      for (const [label, data] of [
        ["published", { published: true }],
        ["releasedAt", { releasedAt: "2026-05-01T00:00:00.000Z" }],
        ["publishedBy", { publishedBy: tutor.documentId }],
      ] as const) {
        await t.test(`setting ${label} is refused and the row is unchanged`, async () => {
          const before = await snapshot();
          await assert.rejects(docs(SUBMISSION).update({ documentId: submissionId, data: { ...data, finalScore: 9 } }), hasCode("LMS_RELEASE_WRITE_FORBIDDEN"));
          assert.deepEqual(await snapshot(), before);
        });
      }

      await t.test("a bulk release update is refused and the row is unchanged", async () => {
        const before = await snapshot();
        const query = strapi.db.query(SUBMISSION as never) as unknown as Query;
        await assert.rejects(query.updateMany({ where: { documentId: submissionId }, data: { published: true } }), hasCode("LMS_RELEASE_WRITE_FORBIDDEN"));
        await assert.rejects(query.updateMany({ where: {}, data: { releasedAt: new Date() } }), hasCode("LMS_RELEASE_WRITE_FORBIDDEN"));
        assert.deepEqual(await snapshot(), before);
      });

      await t.test("an administrator edit that restates the unreleased state is accepted", async () => {
        await docs(SUBMISSION).update({ documentId: submissionId, data: { tutorFeedback: "Good start.", published: false, releasedAt: null, publishedBy: null } });
        const after = await snapshot();
        assert.equal(after.tutorFeedback, "Good start.");
        assert.equal(after.published, false);
        assert.equal(after.releasedAt, null);
        assert.equal(after.publishedBy, null);
      });

      await t.test("the rubric tier component resolves in the booted runtime", () => {
        const component = strapi.components["lms.rubric-tier" as never] as unknown as { collectionName: string; attributes: Record<string, unknown> };
        assert.ok(component);
        assert.equal(component.collectionName, "components_lms_rubric_tiers");
        assert.deepEqual(Object.keys(component.attributes).filter((name) => name !== "id").sort(), ["description", "points"]);
      });

      await t.test("a criterion with two tiers round-trips and links to a homework", async () => {
        const criterion = await docs(CRITERION).create({ data: { name: "Ideas", description: "Quality of ideas", tiers: [
          { points: 1, description: "Limited" }, { points: 3, description: "Strong" },
        ] } });
        await docs(HOMEWORK).update({ documentId: homework.documentId, data: { criteria: { connect: [criterion.documentId] } } });
        const stored = await docs(CRITERION).findOne({ documentId: criterion.documentId, populate: { tiers: true, writingHomeworks: true } });
        assert.deepEqual((stored?.tiers as Row[]).map(({ points, description }) => ({ points, description })),
          [{ points: 1, description: "Limited" }, { points: 3, description: "Strong" }]);
        assert.deepEqual((stored?.writingHomeworks as Row[]).map((row) => row.documentId), [homework.documentId]);
      });

      await t.test("the writing AI settings single type reads and writes its prompts verbatim", async () => {
        assert.equal(strapi.contentTypes[SETTINGS as never]?.["kind" as never], "singleType");
        const settings = strapi.documents(SETTINGS as never) as unknown as {
          create: (input: { data: Record<string, unknown> }) => Promise<Row>;
          update: (input: { documentId: string; data: Record<string, unknown> }) => Promise<Row>;
          findFirst: () => Promise<Row | null>;
        };
        const prompt = "Give feedback on this {writingType} for {level}:\n{studentSubmission}";
        const created = await settings.create({ data: { feedbackPrompt: "Draft", rubricPrompt: "Rubric", correctionPrompt: "Correct" } });
        await settings.update({ documentId: created.documentId, data: { feedbackPrompt: prompt } });
        const stored = await settings.findFirst();
        assert.equal(stored?.feedbackPrompt, prompt);
        assert.equal(stored?.rubricPrompt, "Rubric");
        assert.ok(!("model" in (stored ?? {})) && !("temperature" in (stored ?? {})));
      });
    } finally {
      await booted.close();
    }
  });
}
