import { seedMemberships } from "./helpers/lms-membership-fixture";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";

const LEVEL = "api::lms-level.lms-level";
const SUBJECT = "api::lms-subject.lms-subject";
const SUBJECT_LEVEL = "api::lms-subject-level.lms-subject-level";
const ACADEMIC_PERIOD = "api::lms-academic-period.lms-academic-period";
const CLASS = "api::lms-class.lms-class";
const MODULE = "api::lms-module.lms-module";
const USER = "api::idambox-user.idambox-user";

// The runtime boundary deliberately receives malformed and relation-delta inputs too.
type Row = { documentId: string; [attribute: string]: unknown };
type Documents = {
  create: (input: { data: Record<string, unknown> }) => Promise<Row>;
  update: (input: { documentId: string; data: Record<string, unknown> }) => Promise<Row | null>;
  delete: (input: { documentId: string }) => Promise<unknown>;
  findOne: (input: { documentId: string; populate?: Record<string, boolean> | string[] }) => Promise<Row | null>;
};

function hasCode(code: string) {
  return (error: unknown) => {
    assert.ok(error instanceof Error);
    assert.match(error.message, new RegExp(`^${code}:`));
    assert.equal((error as Error & { details: { code: string } }).details.code, code);
    return true;
  };
}

const ids = (value: unknown) => (value as Row[] | undefined ?? []).map((row) => row.documentId).sort();

for (const enabled of ["true", "false"]) {
  bothEngines(`class model with LMS ${enabled}`, async (dialect, t) => {
    const booted = await bootLmsDomainRuntime("domain_class", { dialect, environment: { IDAMBOX_APP_LMS_ENABLED: enabled } });
    try {
      const strapi = booted.strapi;
      const docs = (uid: string) => strapi.documents(uid as never) as unknown as Documents;

      const subject = await docs(SUBJECT).create({ data: { name: "Maths" } });
      const level = await docs(LEVEL).create({ data: { name: "Grade 3", value: 3 } });
      const subjectLevel = await docs(SUBJECT_LEVEL).create({ data: { subject: subject.documentId, level: level.documentId } });
      const period = await docs(ACADEMIC_PERIOD).create({ data: { year: 2026, periodType: "TERM", sequence: 1 } });
      const newUser = (name: string) => docs(USER).create({ data: {
        username: name, email: `${name}@lms.test`, displayName: name, accountStatus: "active", protected: false,
      } });
      const student = await newUser("class-student");
      const tutor = await newUser("class-tutor");

      await t.test("registers class and module whatever IDAMBOX_APP_LMS_ENABLED says", () => {
        assert.equal(process.env.IDAMBOX_APP_LMS_ENABLED, enabled);
        for (const [uid, table] of [[CLASS, "lms_classes"], [MODULE, "lms_modules"]] as const) {
          assert.equal(strapi.contentTypes[uid as never]?.["collectionName" as never], table);
          assert.equal(strapi.db.metadata.get(uid as never).tableName, table);
        }
      });

      let classId = "";
      await t.test("class keeps Students and Tutors in separate relations", async () => {
        const row = await seedMemberships(strapi, () => docs(CLASS).create({ data: {
          className: "Maths 3A", subjectLevel: subjectLevel.documentId, academicPeriod: { connect: [{ documentId: period.documentId }] },
          students: [student.documentId], tutors: { connect: [{ documentId: tutor.documentId }] },
        } }));
        classId = row.documentId;
        const stored = await docs(CLASS).findOne({ documentId: classId, populate: { students: true, tutors: true, subjectLevel: true, academicPeriod: true } });
        assert.deepEqual(ids(stored?.students), [student.documentId]);
        assert.deepEqual(ids(stored?.tutors), [tutor.documentId]);
        assert.equal((stored?.subjectLevel as Row).documentId, subjectLevel.documentId);
        assert.equal((stored?.academicPeriod as Row).documentId, period.documentId);
        const parentSide = await docs(SUBJECT_LEVEL).findOne({ documentId: subjectLevel.documentId, populate: { classes: true } });
        assert.deepEqual(ids(parentSide?.classes), [classId]);
      });

      await t.test("class without a subject-level or period is refused", async () => {
        await assert.rejects(docs(CLASS).create({ data: { className: "No level", academicPeriod: period.documentId } }), hasCode("LMS_REQUIRED_RELATION"));
        await assert.rejects(docs(CLASS).create({ data: { className: "No period", subjectLevel: subjectLevel.documentId } }), hasCode("LMS_REQUIRED_RELATION"));
        await assert.rejects(docs(CLASS).create({ data: { className: "Unknown", subjectLevel: "missing-document", academicPeriod: period.documentId } }),
          hasCode("LMS_REQUIRED_RELATION"));
      });

      await t.test("module without a class is refused", async () => {
        await assert.rejects(docs(MODULE).create({ data: { title: "Orphan", orderIndex: 1 } }), hasCode("LMS_REQUIRED_RELATION"));
      });

      await t.test("module persists under its class", async () => {
        const row = await docs(MODULE).create({ data: { title: "Week 1", orderIndex: 1, lmsClass: classId } });
        const stored = await docs(MODULE).findOne({ documentId: row.documentId, populate: { lmsClass: true } });
        assert.equal(stored?.moduleType, "LESSON");
        assert.equal((stored?.lmsClass as Row).documentId, classId);
      });

      await t.test("class update cannot drop its subject-level or period, and a scalar update keeps them", async () => {
        await assert.rejects(docs(CLASS).update({ documentId: classId, data: { subjectLevel: { disconnect: [subjectLevel.documentId] } } }),
          hasCode("LMS_REQUIRED_RELATION"));
        await assert.rejects(docs(CLASS).update({ documentId: classId, data: { academicPeriod: null } }), hasCode("LMS_REQUIRED_RELATION"));
        await assert.rejects(docs(CLASS).update({ documentId: classId, data: { subjectLevel: [1] } }), hasCode("LMS_RELATION_INPUT_INVALID"));
        await docs(CLASS).update({ documentId: classId, data: { description: "Renamed" } });
        const stored = await docs(CLASS).findOne({ documentId: classId, populate: { subjectLevel: true, academicPeriod: true } });
        assert.equal(stored?.description, "Renamed");
        assert.equal((stored?.subjectLevel as Row).documentId, subjectLevel.documentId);
        assert.equal((stored?.academicPeriod as Row).documentId, period.documentId);
      });

      await t.test("parent-side edits cannot unlink a class or module from its required parent", async () => {
        await assert.rejects(docs(SUBJECT_LEVEL).update({ documentId: subjectLevel.documentId, data: { classes: [] } }), hasCode("LMS_REQUIRED_RELATION"));
        await assert.rejects(docs(SUBJECT_LEVEL).update({ documentId: subjectLevel.documentId, data: { classes: { disconnect: [classId] } } }),
          hasCode("LMS_REQUIRED_RELATION"));
        await assert.rejects(docs(ACADEMIC_PERIOD).update({ documentId: period.documentId, data: { classes: { set: [] } } }), hasCode("LMS_REQUIRED_RELATION"));
        await assert.rejects(docs(CLASS).update({ documentId: classId, data: { modules: [] } }), hasCode("LMS_REQUIRED_RELATION"));
        const stored = await docs(CLASS).findOne({ documentId: classId, populate: { subjectLevel: true, academicPeriod: true, modules: true } });
        assert.ok(stored?.subjectLevel && stored.academicPeriod);
        assert.equal(ids(stored.modules).length, 1);
      });

      await t.test("one person cannot be both a Student and a Tutor of a class", async () => {
        await assert.rejects(docs(CLASS).update({ documentId: classId, data: { tutors: { connect: [student.documentId] } } }), hasCode("LMS_MEMBERSHIP_CONFLICT"));
        await assert.rejects(seedMemberships(strapi, () => docs(CLASS).update({ documentId: classId, data: { students: { connect: [{ documentId: tutor.documentId }] } } })),
          hasCode("LMS_MEMBERSHIP_CONFLICT"));
        // Effective state: moving the Student to Tutor in one write is not a conflict.
        await seedMemberships(strapi, () => docs(CLASS).update({ documentId: classId, data: { students: { disconnect: [student.documentId] }, tutors: { connect: [student.documentId] } } }));
        const stored = await docs(CLASS).findOne({ documentId: classId, populate: { students: true, tutors: true } });
        assert.deepEqual(ids(stored?.students), []);
        assert.deepEqual(ids(stored?.tutors), [student.documentId, tutor.documentId].sort());
        await seedMemberships(strapi, () => docs(CLASS).update({ documentId: classId, data: { tutors: [tutor.documentId], students: [student.documentId] } }));
      });

      await t.test("module assessment type is only for TEST modules, and date windows are ordered", async () => {
        await assert.rejects(docs(MODULE).create({ data: { title: "Quiz", orderIndex: 2, lmsClass: classId, assessmentType: "MOCK" } }), hasCode("LMS_FIELD_INVALID"));
        const quiz = await docs(MODULE).create({ data: { title: "Quiz", orderIndex: 2, lmsClass: classId, moduleType: "TEST", assessmentType: "MOCK" } });
        await assert.rejects(docs(MODULE).update({ documentId: quiz.documentId, data: { moduleType: "LESSON" } }), hasCode("LMS_FIELD_INVALID"));
        await assert.rejects(docs(MODULE).update({ documentId: quiz.documentId, data: { lmsClass: null } }), hasCode("LMS_REQUIRED_RELATION"));
        await assert.rejects(docs(MODULE).update({ documentId: quiz.documentId, data: { startDate: "2026-03-02T00:00:00.000Z", endDate: "2026-03-01T00:00:00.000Z" } }),
          hasCode("LMS_FIELD_INVALID"));
        await assert.rejects(docs(CLASS).update({ documentId: classId, data: { startDate: "2026-05-01T00:00:00.000Z", endDate: "2026-02-01T00:00:00.000Z" } }),
          hasCode("LMS_FIELD_INVALID"));
        await docs(MODULE).delete({ documentId: quiz.documentId });
      });

      await t.test("parents with children cannot be deleted, including through bulk deletes", async () => {
        await assert.rejects(seedMemberships(strapi, () => docs(CLASS).delete({ documentId: classId })), hasCode("LMS_DEPENDANTS_EXIST"));
        await assert.rejects(docs(SUBJECT_LEVEL).delete({ documentId: subjectLevel.documentId }), hasCode("LMS_DEPENDANTS_EXIST"));
        await assert.rejects(docs(ACADEMIC_PERIOD).delete({ documentId: period.documentId }), hasCode("LMS_DEPENDANTS_EXIST"));
        const query = (uid: string) => strapi.db.query(uid as never) as unknown as { deleteMany: (input: { where: Record<string, unknown> }) => Promise<unknown> };
        await assert.rejects(query(CLASS).deleteMany({ where: { documentId: classId } }), hasCode("LMS_DEPENDANTS_EXIST"));
        await assert.rejects(query(ACADEMIC_PERIOD).deleteMany({ where: { documentId: period.documentId } }), hasCode("LMS_DEPENDANTS_EXIST"));
        await assert.rejects(query(CLASS).deleteMany({ where: {} }), hasCode("LMS_BULK_WRITE_FORBIDDEN"));
        assert.ok(await docs(CLASS).findOne({ documentId: classId }));
      });

      await t.test("IdamBox User schema is unchanged", () => {
        const schema = JSON.parse(readFileSync(path.resolve(__dirname, "..", "..", "..", "src", "api", "idambox-user", "content-types", "idambox-user", "schema.json"), "utf8"));
        const attributes = Object.keys(strapi.contentTypes[USER as never]?.["attributes" as never] ?? {});
        for (const name of attributes.filter((attribute) => !["id", "documentId", "createdAt", "updatedAt", "publishedAt", "createdBy", "updatedBy", "locale", "localizations"].includes(attribute))) {
          assert.ok(name in schema.attributes, `unexpected IdamBox User attribute ${name}`);
        }
        assert.ok(!Object.keys(schema.attributes).some((name) => /class|lms/i.test(name)));
        const meta = strapi.db.metadata.get(CLASS as never) as unknown as { attributes: Record<string, { joinTable?: { name: string } }> };
        const studentsTable = meta.attributes.students.joinTable?.name;
        const tutorsTable = meta.attributes.tutors.joinTable?.name;
        assert.ok(studentsTable && tutorsTable);
        assert.notEqual(studentsTable, tutorsTable);
      });
    } finally {
      await booted.close();
    }
  });
}
