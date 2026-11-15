import assert from "node:assert/strict";

import { assertReviewedLmsApis } from "./helpers/lms-endpoint-runtime";
import { subjectLevelKey } from "../src/lms/model/reference";
import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";

const LEVEL = "api::lms-level.lms-level";
const SUBJECT = "api::lms-subject.lms-subject";
const SUBJECT_LEVEL = "api::lms-subject-level.lms-subject-level";
const ACADEMIC_PERIOD = "api::lms-academic-period.lms-academic-period";
const CAMPUS = "api::lms-campus.lms-campus";
const STRAND = "api::lms-strand.lms-strand";
const KNOWLEDGE_POINT = "api::lms-knowledge-point.lms-knowledge-point";

// The runtime boundary deliberately receives malformed and relation-delta inputs too.
type ReferenceDocument = { documentId: string; uniqueKey?: string; subject?: { documentId: string }; level?: { documentId: string }; [attribute: string]: unknown };
type ReferenceDocuments = {
  create: (input: { data: Record<string, unknown> }) => Promise<ReferenceDocument>;
  update: (input: { documentId: string; data: Record<string, unknown> }) => Promise<ReferenceDocument | null>;
  findOne: (input: { documentId: string; populate: Record<string, boolean> }) => Promise<ReferenceDocument | null>;
};

function hasCode(code: string) {
  return (error: unknown) => {
    assert.ok(error instanceof Error);
    assert.match(error.message, new RegExp(`^${code}:`));
    assert.equal((error as Error & { details: { code: string } }).details.code, code);
    return true;
  };
}

for (const enabled of ["true", "false"]) {
  bothEngines(`reference model with LMS ${enabled}`, async (dialect, t) => {
    const booted = await bootLmsDomainRuntime("domain_reference", {
      dialect,
      environment: { IDAMBOX_APP_LMS_ENABLED: enabled },
    });
    try {
      const strapi = booted.strapi;

      await t.test("registers the reference types whatever IDAMBOX_APP_LMS_ENABLED says", () => {
        assert.equal(process.env.IDAMBOX_APP_LMS_ENABLED, enabled);
        for (const [uid, table] of [
          [LEVEL, "lms_levels"], [SUBJECT, "lms_subjects"], [SUBJECT_LEVEL, "lms_subject_levels"],
          [ACADEMIC_PERIOD, "lms_academic_periods"], [CAMPUS, "lms_campuses"],
          [STRAND, "lms_strands"], [KNOWLEDGE_POINT, "lms_knowledge_points"],
        ] as const) {
          assert.equal(strapi.contentTypes[uid].collectionName, table);
          assert.equal(strapi.contentTypes[uid].options.draftAndPublish, false);
          assert.equal(strapi.db.metadata.get(uid).tableName, table);
        }
      });

      const subject = await strapi.documents(SUBJECT).create({ data: { name: "Maths" } });
      const otherSubject = await strapi.documents(SUBJECT).create({ data: { name: "English" } });
      const level = await strapi.documents(LEVEL).create({ data: { name: "Grade 3", value: 3 } });
      const otherLevel = await strapi.documents(LEVEL).create({ data: { name: "Grade 4", value: 4 } });
      const documents = strapi.documents(SUBJECT_LEVEL) as unknown as ReferenceDocuments;
      let documentId = "";

      await t.test("derives the subject-level key on create", async () => {
        const row = await documents.create({ data: {
          subject: { connect: [{ documentId: subject.documentId }] }, level: level.documentId, displayName: "Maths 3",
        } });
        documentId = row.documentId;
        const stored = await documents.findOne({ documentId, populate: { subject: true, level: true } });
        assert.equal(stored?.uniqueKey, subjectLevelKey(subject.documentId, level.documentId));
        assert.equal(stored?.subject?.documentId, subject.documentId);
        assert.equal(stored?.level?.documentId, level.documentId);
        const updated = await documents.update({ documentId, data: { displayName: "Mathematics 3" } });
        assert.ok(updated);
        assert.equal(updated.uniqueKey, stored?.uniqueKey);
      });

      await t.test("round-trips an academic period without losing datetime precision", async () => {
        const data = {
          name: "2026 Term 1", year: 2026, periodType: "TERM" as const, sequence: 1,
          startDate: "2026-02-02T09:15:30.123Z", endDate: "2026-04-02T16:45:20.456Z",
        };
        const row = await strapi.documents(ACADEMIC_PERIOD).create({ data });
        const stored = await strapi.documents(ACADEMIC_PERIOD).findOne({ documentId: row.documentId });
        assert.ok(stored);
        for (const key of ["name", "year", "periodType", "sequence"] as const) assert.equal(stored[key], data[key]);
        assert.equal(new Date(stored.startDate!).toISOString(), data.startDate);
        assert.equal(new Date(stored.endDate!).toISOString(), data.endDate);
      });

      await t.test("round-trips campuses with and without an optional code", async () => {
        for (const data of [{ name: "City Campus", code: "CITY" }, { name: "West Campus" }]) {
          const row = await strapi.documents(CAMPUS).create({ data });
          const stored = await strapi.documents(CAMPUS).findOne({ documentId: row.documentId });
          assert.ok(stored);
          assert.equal(stored.name, data.name);
          assert.equal(stored.code ?? null, data.code ?? null);
        }
      });

      let strandDocumentId = "";
      await t.test("round-trips a strand and its subject relation", async () => {
        const data = { name: "Number", uniqueKey: `${subject.documentId}:number`, subject: subject.documentId };
        const row = await strapi.documents(STRAND).create({ data });
        strandDocumentId = row.documentId;
        const stored = await strapi.documents(STRAND).findOne({ documentId: strandDocumentId, populate: { subject: true } });
        assert.ok(stored);
        assert.equal(stored.name, data.name);
        assert.equal(stored.uniqueKey, data.uniqueKey);
        assert.equal(stored.subject?.documentId, subject.documentId);
      });

      await t.test("round-trips a knowledge point and both required relations", async () => {
        const data = {
          title: "Place value", description: "Represent whole numbers using place value.", code: "G3-NUM-1",
          subjectLevel: documentId, strand: strandDocumentId,
        };
        const row = await strapi.documents(KNOWLEDGE_POINT).create({ data });
        const stored = await strapi.documents(KNOWLEDGE_POINT).findOne({
          documentId: row.documentId, populate: { subjectLevel: true, strand: true },
        });
        assert.ok(stored);
        assert.equal(stored.title, data.title);
        assert.equal(stored.description, data.description);
        assert.equal(stored.code, data.code);
        assert.equal(stored.subjectLevel?.documentId, documentId);
        assert.equal(stored.strand?.documentId, strandDocumentId);
      });

      await t.test("academic period derives its name, refuses forged names and immutable identity changes", async () => {
        const row = await strapi.documents(ACADEMIC_PERIOD).create({ data: { year: 2027, periodType: "HOLIDAY", sequence: 2 } });
        assert.equal(row.name, "2027 Holiday 2");
        for (const data of [{ year: 2028 }, { periodType: "TERM" as const }, { sequence: 3 }]) {
          await assert.rejects(strapi.documents(ACADEMIC_PERIOD).update({ documentId: row.documentId, data }), hasCode("LMS_IMMUTABLE_IDENTITY"));
        }
        await assert.rejects(strapi.documents(ACADEMIC_PERIOD).update({ documentId: row.documentId, data: { name: "Forged" } }), hasCode("LMS_FORGED_KEY"));
        await assert.rejects(strapi.documents(ACADEMIC_PERIOD).create({ data: { year: 2028, periodType: "TERM", sequence: 1, name: "Forged" } }), hasCode("LMS_FORGED_KEY"));
        await assert.rejects(strapi.documents(ACADEMIC_PERIOD).create({ data: { year: 2027, periodType: "HOLIDAY", sequence: 2 } }), hasCode("LMS_DUPLICATE_KEY"));
      });

      await t.test("campus codes are trimmed, unique and immutable once set without generating identity", async () => {
        const row = await strapi.documents(CAMPUS).create({ data: { name: "North", code: " NORTH " } });
        assert.equal(row.code, "NORTH");
        await assert.rejects(strapi.documents(CAMPUS).create({ data: { name: "Other", code: "NORTH" } }), hasCode("LMS_DUPLICATE_KEY"));
        for (const code of ["SOUTH", null, ""]) {
          await assert.rejects((strapi.documents(CAMPUS) as unknown as ReferenceDocuments).update({ documentId: row.documentId, data: { code } }), hasCode("LMS_IMMUTABLE_IDENTITY"));
        }
        await strapi.documents(CAMPUS).update({ documentId: row.documentId, data: { code: " NORTH " } });
        for (const code of [undefined, null, "   "]) {
          const uncoded = await (strapi.documents(CAMPUS) as unknown as ReferenceDocuments).create({ data: { name: "Uncoded", code } });
          assert.equal(uncoded.code, null);
          assert.equal("loginId" in uncoded, false);
        }
        const uncoded = await strapi.documents(CAMPUS).create({ data: { name: "Assigned later" } });
        assert.equal((await strapi.documents(CAMPUS).update({ documentId: uncoded.documentId, data: { code: "LATER" } }))?.code, "LATER");
      });

      await t.test("strand derives and recomputes normalized keys, refuses forgery, duplicates and subject changes", async () => {
        const row = await strapi.documents(STRAND).create({ data: { name: "  Geometry\t and Shape ", subject: subject.documentId } });
        assert.equal(row.uniqueKey, `${subject.documentId}:geometry and shape`);
        await assert.rejects(strapi.documents(STRAND).create({ data: { name: "GEOMETRY and SHAPE", subject: subject.documentId } }), hasCode("LMS_DUPLICATE_KEY"));
        await assert.rejects(strapi.documents(STRAND).create({ data: { name: "Other", subject: subject.documentId, uniqueKey: "forged" } }), hasCode("LMS_FORGED_KEY"));
        await assert.rejects(strapi.documents(STRAND).update({ documentId: row.documentId, data: { uniqueKey: "forged" } }), hasCode("LMS_FORGED_KEY"));
        await assert.rejects(strapi.documents(STRAND).update({ documentId: row.documentId, data: { subject: otherSubject.documentId } }), hasCode("LMS_IMMUTABLE_IDENTITY"));
        await assert.rejects(strapi.documents(STRAND).update({ documentId: row.documentId, data: { subject: null } }), hasCode("LMS_REQUIRED_RELATION"));
        const updated = await strapi.documents(STRAND).update({ documentId: row.documentId, data: { name: "Geometry" } });
        assert.equal(updated?.uniqueKey, `${subject.documentId}:geometry`);
      });

      await t.test("KP canonicalizes codes and refuses duplicates, invalid codes, grade mismatches and missing parents", async () => {
        const data = { title: "Fractions", code: " g3-num-2\t", subjectLevel: documentId, strand: strandDocumentId };
        const row = await strapi.documents(KNOWLEDGE_POINT).create({ data });
        assert.equal(row.code, "G3-NUM-2");
        await assert.rejects(strapi.documents(KNOWLEDGE_POINT).create({ data }), hasCode("LMS_DUPLICATE_KEY"));
        for (const code of ["G4-NUM-3", "LEGACY-ABC", "G3-\u00df-1"]) {
          await assert.rejects(strapi.documents(KNOWLEDGE_POINT).create({ data: { ...data, code } }), hasCode(code.startsWith("G4") ? "LMS_RELATION_MISMATCH" : "LMS_FIELD_INVALID"));
        }
        for (const attribute of ["subjectLevel", "strand"] as const) {
          await assert.rejects(strapi.documents(KNOWLEDGE_POINT).create({ data: { ...data, [attribute]: null } }), hasCode("LMS_REQUIRED_RELATION"));
          await assert.rejects(strapi.documents(KNOWLEDGE_POINT).update({ documentId: row.documentId, data: { [attribute]: null } }), hasCode("LMS_REQUIRED_RELATION"));
        }
        await assert.rejects(strapi.documents(KNOWLEDGE_POINT).update({ documentId: row.documentId, data: { code: "G3-NUM-3" } }), hasCode("LMS_IMMUTABLE_IDENTITY"));
        await strapi.documents(KNOWLEDGE_POINT).update({ documentId: row.documentId, data: { code: " g3-num-2 " } });
      });

      await t.test("KP strand-only partial updates refuse LMS_RELATION_MISMATCH using the stored subject-level", async () => {
        const otherStrand = await strapi.documents(STRAND).create({ data: { name: "Grammar", subject: otherSubject.documentId } });
        const sameSubjectStrand = await strapi.documents(STRAND).create({ data: { name: "Measurement", subject: subject.documentId } });
        const otherPair = await strapi.documents(SUBJECT_LEVEL).create({ data: { subject: otherSubject.documentId, level: level.documentId } });
        const data = { title: "Length", code: "G3-NUM-4", subjectLevel: documentId, strand: strandDocumentId };
        await assert.rejects(strapi.documents(KNOWLEDGE_POINT).create({ data: { ...data, strand: otherStrand.documentId } }), hasCode("LMS_RELATION_MISMATCH"));
        const row = await strapi.documents(KNOWLEDGE_POINT).create({ data });
        await assert.rejects((strapi.documents(KNOWLEDGE_POINT) as unknown as ReferenceDocuments).update({ documentId: row.documentId, data: { strand: { set: [otherStrand.documentId] } } }), hasCode("LMS_RELATION_MISMATCH"));
        await assert.rejects(strapi.documents(KNOWLEDGE_POINT).update({ documentId: row.documentId, data: { subjectLevel: otherPair.documentId } }), hasCode("LMS_IMMUTABLE_IDENTITY"));
        await strapi.documents(KNOWLEDGE_POINT).update({ documentId: row.documentId, data: { strand: sameSubjectStrand.documentId } });
        await strapi.documents(KNOWLEDGE_POINT).update({ documentId: row.documentId, data: { title: "Lengths" } });
      });

      await t.test("referenced level, subject, subject-level and strand refuse document and pinned bulk deletes", async () => {
        const pairs = [[LEVEL, level.documentId], [SUBJECT, subject.documentId], [SUBJECT_LEVEL, documentId], [STRAND, strandDocumentId]] as const;
        for (const [uid, target] of pairs) {
          await assert.rejects(strapi.documents(uid).delete({ documentId: target }), hasCode("LMS_DEPENDANTS_EXIST"));
          await assert.rejects(strapi.db.query(uid).deleteMany({ where: { documentId: target } }), hasCode("LMS_DEPENDANTS_EXIST"));
          await assert.rejects(strapi.db.query(uid).deleteMany({ where: {} }), hasCode("LMS_BULK_WRITE_FORBIDDEN"));
          assert.ok(await strapi.documents(uid).findOne({ documentId: target }));
        }
        const isolated = await strapi.documents(SUBJECT).create({ data: { name: "Strand only subject" } });
        await strapi.documents(STRAND).create({ data: { name: "Only strand", subject: isolated.documentId } });
        await assert.rejects(strapi.documents(SUBJECT).delete({ documentId: isolated.documentId }), hasCode("LMS_DEPENDANTS_EXIST"));
        await assert.rejects(strapi.db.query(SUBJECT).deleteMany({ where: { id: isolated.id } }), hasCode("LMS_DEPENDANTS_EXIST"));
        const unused = await strapi.documents(STRAND).create({ data: { name: "Unused", subject: subject.documentId } });
        await strapi.documents(STRAND).delete({ documentId: unused.documentId });
        assert.equal(await strapi.documents(STRAND).findOne({ documentId: unused.documentId }), null);
      });

      await t.test("refuses a forged key", async () => {
        await assert.rejects(documents.create({ data: { subject: subject.documentId, level: otherLevel.documentId, uniqueKey: "forged" } }), hasCode("LMS_FORGED_KEY"));
        await assert.rejects(documents.update({ documentId, data: { uniqueKey: "forged" } }), hasCode("LMS_FORGED_KEY"));
      });

      await t.test("refuses a missing parent", async () => {
        for (const data of [{ subject: subject.documentId }, { level: level.documentId }, {}]) {
          await assert.rejects(documents.create({ data }), hasCode("LMS_REQUIRED_RELATION"));
        }
        await assert.rejects(documents.update({ documentId, data: { subject: { disconnect: [subject.documentId] } } }), hasCode("LMS_REQUIRED_RELATION"));
        await assert.rejects(documents.update({ documentId, data: { level: null } }), hasCode("LMS_REQUIRED_RELATION"));
        await assert.rejects(documents.create({ data: { subject: "missingdocument", level: level.documentId } }), hasCode("LMS_REQUIRED_RELATION"));
      });

      await t.test("refuses changing subject or level", async () => {
        await assert.rejects(documents.update({ documentId, data: { subject: { set: [otherSubject.documentId] } } }), hasCode("LMS_IMMUTABLE_IDENTITY"));
        await assert.rejects(documents.update({ documentId, data: { level: otherLevel.documentId } }), hasCode("LMS_IMMUTABLE_IDENTITY"));
        await documents.update({ documentId, data: { subject: { connect: [], disconnect: [] }, level: { set: [level.documentId] } } });
      });

      await t.test("keeps reference identities and required inverse parents", async () => {
        await assert.rejects(strapi.documents(LEVEL).update({ documentId: level.documentId, data: { value: 5 } }), hasCode("LMS_IMMUTABLE_IDENTITY"));
        await assert.rejects(strapi.documents(SUBJECT).update({ documentId: subject.documentId, data: { name: "Changed" } }), hasCode("LMS_IMMUTABLE_IDENTITY"));
        await assert.rejects(strapi.documents(SUBJECT).update({ documentId: subject.documentId, data: { subjectLevels: [] } }), hasCode("LMS_REQUIRED_RELATION"));
        await assert.rejects(strapi.documents(LEVEL).delete({ documentId: level.documentId }), hasCode("LMS_DEPENDANTS_EXIST"));
      });

      await t.test("bulk guards refuse broad writes and validate pinned writes", async () => {
        const query = strapi.db.query(SUBJECT);
        await assert.rejects(query.createMany({ data: [{ name: "Bulk" }] }), hasCode("LMS_BULK_WRITE_FORBIDDEN"));
        await assert.rejects(query.updateMany({ where: { name: "Maths" }, data: { displayOrder: 1 } }), hasCode("LMS_BULK_WRITE_FORBIDDEN"));
        await assert.rejects(query.deleteMany({ where: { documentId: { $in: [subject.documentId] } } }), hasCode("LMS_BULK_WRITE_FORBIDDEN"));
        await assert.rejects(query.updateMany({ where: { documentId: subject.documentId }, data: { name: "Bulk change" } }), hasCode("LMS_IMMUTABLE_IDENTITY"));
        assert.equal((await query.updateMany({ where: { id: subject.id }, data: { displayOrder: 2 } })).count, 1);
      });

      await t.test("a CSRM write passes the LMS registrar untouched", async () => {
        const row = await strapi.documents("api::csrm-question.csrm-question").create({ data: { questionText: "Reference tracer", answerType: "Text" } });
        assert.ok(row.documentId);
        assert.equal(row.questionText, "Reference tracer");
        assert.equal(row.answerType, "Text");
        assert.equal("uniqueKey" in row, false);
      });

      await t.test("only reviewed custom LMS content routes and handlers exist", () => {
        assertReviewedLmsApis(strapi.apis);
      });
    } finally {
      await booted.close();
    }
  });
}
