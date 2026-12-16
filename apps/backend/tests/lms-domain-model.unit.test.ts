import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { createHash } from "node:crypto";
import type { Knex } from "knex";
import { LMS_DATABASE_KEYS, preparePracticeRequestKeys } from "../src/lms/model/database-invariants";
import { isPracticeRequestId, legacyPracticeRequestKey, practiceRequestKey, practiceRules } from "../src/lms/model/practice";
import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";
import { approvedExamOperations, assertReviewedLmsRoute, bootLmsEndpointRuntime, readApprovedPhase17Operations, readApprovedPhase19Operations, readApprovedPhase20Operations, reviewedLmsOperations, readServedPhase21Operations, type ReviewedRoute } from "./helpers/lms-endpoint-runtime";

import {
  LMS_COMPONENT_SCHEMA_PATHS,
  LMS_COMPONENT_UIDS,
  LMS_CONTENT_TYPE_SCHEMA_PATHS,
  LMS_CONTENT_TYPE_UIDS,
  LMS_DOMAIN_CONTENT_TYPE_UIDS,
  LMS_INFRASTRUCTURE_CONTENT_TYPE_UIDS,
} from "../src/lms/model/uids";

const repositoryDir = path.resolve(__dirname, "..", "..", "..", "..", "..");
const read = (relativePath: string) => fs.readFileSync(path.join(repositoryDir, relativePath), "utf8");
const record = read("docs/contract-gaps/lms-domain-jdl.md").replace(/\r\n/g, "\n");
const phase19Record = read("docs/contract-gaps/lms-phase-19-timetable-attendance.md").replace(/\r\n/g, "\n");
const unusedElementsRecord = read("docs/contract-gaps/platform-phase-01-unused-schema-elements.md").replace(/\r\n/g, "\n");
const phase20Record = read("docs/contract-gaps/lms-phase-20-families-consent.md").replace(/\r\n/g, "\n");
/* docs/contract-gaps/lms-phase-20-families-consent.md items 1 to 3, transcribed from the record's field tables (the record has no JDL block). */
const PHASE20_JDL = `enum LmsGuardianRelationship { PARENT, GUARDIAN, CARER }
enum LmsGuardianLinkStatus { ACTIVE, REVOKED }
enum LmsGuardianLinkSource { ENROLMENT, CENTRE }
enum LmsConsentKind { AI_MARKING, MEDIA, COMMUNICATION }
enum LmsConsentStatus { GIVEN, WITHDRAWN }
enum LmsConsentRecordedVia { PARENT, ENROLMENT, CENTRE }

entity LmsGuardianLink {
  relationship LmsGuardianRelationship required,
  status LmsGuardianLinkStatus required,
  source LmsGuardianLinkSource required,
  linkedAt Instant required,
  revokedAt Instant
}

entity LmsLearnerConsent {
  kind LmsConsentKind required,
  status LmsConsentStatus required,
  recordedVia LmsConsentRecordedVia required,
  recordedAt Instant required
}

entity LmsFamilyEnrolment {
  guardianFirstName String required maxlength(120),
  guardianLastName String required maxlength(120),
  guardianEmail String required maxlength(254),
  guardianPhone String maxlength(40),
  relationship LmsGuardianRelationship required,
  privacyNoticeVersion String required maxlength(40),
  submittedAt Instant required
}

relationship ManyToOne {
  LmsGuardianLink{guardian required} to IdamBoxUser,
  LmsGuardianLink{student required} to IdamBoxUser,
  LmsLearnerConsent{student required} to IdamBoxUser,
  LmsLearnerConsent{recordedBy} to IdamBoxUser,
  LmsFamilyEnrolment{campus required} to LmsCampus,
  LmsEnrolment{familyEnrolment} to LmsFamilyEnrolment{enrolments}
}

relationship ManyToMany {
  LmsEnrolment{subjects} to LmsSubject
}`;
const PHASE20_ENROLMENT_FIELDS = "  guardianPhone String,\n  enrolmentStatus LmsEnrolmentStatus required,\n"
  + "  /** lms-phase-20-families-consent item 3: optional family fields. */\n"
  + "  dateOfBirth LocalDate,\n  yearLevel LmsDaySchoolLevel,\n  daySchool String maxlength(120),\n  requestedConsents TextBlob,\n  childHasOwnEmail Boolean\n}";
const approvedBlocks = [...record.matchAll(/```text\n([\s\S]*?)\n```/g)].map((match) => match[1]);
const begin = "/* ===== BEGIN LMS SECTION (approved record docs/contract-gaps/lms-domain-jdl.md) ===== */";
const end = "/* ===== END LMS SECTION ===== */";
const insertionLine = "paginate CsrmAssessmentRequest, CsrmInformationAsset, CsrmInformationSystem, CsrmQuestionnaire, CsrmQuestion, CsrmAssessment, CsrmRiskType, CsrmRisk, CsrmControl, CsrmControlImplementation with pagination";

test("the JDL contains the exact approved LMS section once, including every entity, enum and relationship", () => {
  const jdl = read("docs/references/idambox-datamodel.jdl");
  assert.equal(approvedBlocks.length, 5);
  const historical = approvedBlocks[0];
  const amendment = "  requestKey String required maxlength(255)\n";
  const anchor = "  masteryAppliedAt Instant\n";
  assert.equal(historical.split(anchor).length - 1, 1);
  assert.equal(historical.includes(amendment), false);
  const amended = historical.replace(anchor, `${anchor}${amendment}`);
  assert.equal(amended.replace(amendment, ""), historical);
  assert.equal(amended.split(amendment).length - 1, 1);
  // docs/contract-gaps/lms-class-campus.md: exactly one relationship line in the LMS OneToMany block.
  const campusAnchor = "  LmsCampus{learnerProfiles} to LmsLearnerProfile{campus}\n";
  const campusLine = "  LmsCampus{classes} to LmsClass{campus}\n";
  assert.equal(amended.split(campusAnchor).length - 1, 1);
  assert.equal(historical.includes(campusLine), false);
  const section = amended.replace(campusAnchor, `${campusAnchor}${campusLine}`);
  assert.equal(section.replace(campusLine, ""), amended);
  assert.equal(section.split(campusLine).length - 1, 1);
  // docs/contract-gaps/lms-phase-17-amend-published-mark.md (A1): exactly three released-version fields on LmsWritingSubmission.
  const releaseLine = "  /** Business release timestamp. Distinct from the framework publishedAt, which is never release state. */\n  releasedAt Instant\n}";
  const versioned = "  /** Business release timestamp. Distinct from the framework publishedAt, which is never release state. */\n  releasedAt Instant,\n"
    + "  /** Released mark version: 1 at first publish, +1 per amendment (lms-phase-17-amend-published-mark, A1). */\n"
    + "  markVersion Integer min(1),\n  amendedAt Instant,\n  amendmentNote TextBlob\n}";
  assert.equal(section.split(releaseLine).length - 1, 1);
  const phase17 = section.replace(releaseLine, versioned);
  // docs/contract-gaps/lms-phase-19-timetable-attendance.md items 1 and 2: the record's JDL block, once, before the end marker.
  const phase19Block = phase19Record.match(/## JDL \(`docs\/references\/idambox-datamodel\.jdl`\)\n\n```\n([\s\S]*?)\n```/)?.[1];
  assert.ok(phase19Block);
  const phase19 = phase17.replace(end, `/* lms-phase-19-timetable-attendance items 1 and 2: sessions and attendance. */\n${phase19Block}\n\n${end}`);
  // docs/contract-gaps/lms-phase-20-families-consent.md items 1 to 3: five optional LmsEnrolment fields in the JDL and the new block.
  assert.match(phase20Record, /^Operator approval: approved — [^—]+ — \d{4}-\d{2}-\d{2} — as written$/m);
  const enrolmentEnd = "  guardianPhone String,\n  enrolmentStatus LmsEnrolmentStatus required\n}";
  assert.equal(phase19.split(enrolmentEnd).length - 1, 1);
  const phase20 = phase19.replace(enrolmentEnd, PHASE20_ENROLMENT_FIELDS)
    .replace(end, `/* lms-phase-20-families-consent items 1 to 3: guardian links, consents and family enrolments. */\n${PHASE20_JDL}\n\n${end}`);
  assert.equal(jdl.split(begin).length - 1, 1);
  assert.equal(jdl.split(end).length - 1, 1);
  const phase21Task1 = phase20.replace('  revokedBy Integer\n}', '  revokedBy Integer,\n  purpose LmsPlacementPurpose\n}')
    .replace('  childHasOwnEmail Boolean\n}', `  childHasOwnEmail Boolean,
  lifecycleStatus LmsEnrolmentLifecycleStatus,
  lifecycleChangedAt Instant,
  waitlistedAt Instant,
  closedAt Instant,
  decisionReason String maxlength(500),
  trialOutcome LmsTrialOutcome,
  pendingContacts TextBlob
}`)
    .replace('enum LmsEnrolmentStatus { PENDING, APPROVED, REJECTED }', `enum LmsEnrolmentStatus { PENDING, APPROVED, REJECTED }
enum LmsEnrolmentLifecycleStatus { APPLICANT, WAITLIST, TRIAL, PLACEMENT, ENROLLED, WITHDRAWN, TRANSFERRED, REJECTED }
enum LmsTrialOutcome { ATTENDED, NO_SHOW, CANCELLED }
enum LmsPlacementPurpose { ENTRANCE, PLACEMENT }`)
    .replace('  LmsEnrolment{provisionedUser} to IdamBoxUser', `  LmsEnrolment{provisionedUser} to IdamBoxUser
  LmsEnrolment{lmsClass} to LmsClass
  LmsEnrolment{academicPeriod} to LmsAcademicPeriod
  LmsEnrolment{subjectLevel} to LmsSubjectLevel
  LmsEnrolment{predecessor} to LmsEnrolment
  LmsEnrolment{trialSession} to LmsSession
  LmsEnrolment{placementAssignment} to LmsOnlineTestAssignment
  LmsOnlineTestAssignment{enrolment} to LmsEnrolment`);
  const phase21 = phase21Task1.replace('  userId Integer required,\n  userDocumentId String required,', '  userId Integer,\n  userDocumentId String,')
    .replace('  schemaVersion Integer min(1)\n}', `  schemaVersion Integer min(1),
  targetType String maxlength(120),
  targetDocumentId String maxlength(24),
  reason String maxlength(500),
  correlationId String maxlength(36)
}

entity LmsImportPreview {
  kind LmsImportKind required,
  digest String required minlength(64) maxlength(64),
  status LmsImportPreviewStatus required,
  expiresAt Instant required,
  normalizedRows AnyBlob required,
  diagnostics AnyBlob required,
  committedAt Instant,
  commitSummary AnyBlob
}

enum LmsImportKind { STUDENTS, FAMILIES, CLASSES }
enum LmsImportPreviewStatus { READY, INVALID, COMMITTED, EXPIRED }`)
    .replace('  LmsEventLog{actor} to IdamBoxUser', '  LmsEventLog{actor} to IdamBoxUser\n  LmsImportPreview{actor required} to IdamBoxUser');
  // docs/contract-gaps/platform-phase-01-unused-schema-elements.md Part A (S-2, S-3): videoEmbedUrl leaves the two video entities.
  assert.match(unusedElementsRecord, /^Operator approval: `Part A: approved  Part B: rejected for now  Date: \d{4}-\d{2}-\d{2}`$/m);
  const embedLine = "  videoEmbedUrl String,\n";
  assert.equal(phase21.split(embedLine).length - 1, 2);
  const current = phase21.split(embedLine).join("");
  assert.equal(jdl.slice(jdl.indexOf(begin)), `${current}\n`);
  assert.ok(jdl.slice(0, jdl.indexOf(begin)).endsWith(`${insertionLine}\n\n`));
  assert.equal([...section.matchAll(/^entity Lms\w+ \{/gm)].length, 30);
  assert.equal([...section.matchAll(/^enum Lms\w+ \{/gm)].length, 15);
  assert.equal([...phase19.matchAll(/^entity Lms\w+ \{/gm)].length, 32);
  assert.equal([...phase19.matchAll(/^enum Lms\w+ \{/gm)].length, 19);
  assert.equal([...phase20.matchAll(/^entity Lms\w+ \{/gm)].length, 35);
  assert.equal([...phase20.matchAll(/^enum Lms\w+ \{/gm)].length, 25);
  // Rate-limit buckets are private infrastructure, excluded from the business JDL.
  assert.doesNotMatch(jdl, /rate.?limit|bucket/i);
});

function assertPrivateBucketSchema(schema: unknown) {
  assert.deepEqual(schema, {
    kind: "collectionType", collectionName: "lms_public_rate_limit_buckets",
    info: { singularName: "lms-public-rate-limit-bucket", pluralName: "lms-public-rate-limit-buckets", displayName: "LMS Public Rate Limit Bucket" },
    options: { draftAndPublish: false },
    pluginOptions: { "content-manager": { visible: false }, "content-type-builder": { visible: false } },
    attributes: {
      bucketKey: { type: "string", required: true, maxLength: 64, private: true, column: { notNullable: true }, pluginOptions: { "content-manager": { visible: false } } },
      count: { type: "integer", required: true, default: 0, min: 0, private: true },
      windowStart: { type: "datetime", required: true, private: true },
      expiresAt: { type: "datetime", required: true, private: true },
    },
  });
}

test("the private rate-limit bucket has exactly the reviewed schema and no CRUD files", () => {
  const directory = "apps/backend/src/api/lms-public-rate-limit-bucket";
  const schema = JSON.parse(read(`${directory}/content-types/lms-public-rate-limit-bucket/schema.json`));
  assertPrivateBucketSchema(schema);
  assert.deepEqual(fs.readdirSync(path.join(repositoryDir, directory)), ["content-types"]);
  assert.deepEqual(fs.readdirSync(path.join(repositoryDir, directory, "content-types")), ["lms-public-rate-limit-bucket"]);
  assert.deepEqual(fs.readdirSync(path.join(repositoryDir, directory, "content-types/lms-public-rate-limit-bucket")), ["schema.json"]);
  for (const attribute of ["ip", "email", "contact"]) {
    assert.throws(() => assertPrivateBucketSchema({ ...schema, attributes: { ...schema.attributes, [attribute]: { type: "string", private: true } } }), assert.AssertionError);
  }
});

test("the practice attempt schema gains only the approved private retry attribute", () => {
  const schema = JSON.parse(read("apps/backend/src/api/lms-question-attempt/content-types/lms-question-attempt/schema.json"));
  assert.deepEqual(schema.attributes.requestKey, {
    type: "string", private: true, maxLength: 255, column: { notNullable: true },
    pluginOptions: { "content-manager": { visible: false } },
  });
  delete schema.attributes.requestKey;
  const relation = (target: string, required = false) => ({ type: "relation", relation: "manyToOne", target, ...(required ? { required: true } : {}) });
  assert.deepEqual(schema, {
    kind: "collectionType", collectionName: "lms_question_attempts",
    info: { singularName: "lms-question-attempt", pluralName: "lms-question-attempts", displayName: "LMS Question Attempt", description: "One practice answer by a Student" },
    options: { draftAndPublish: false }, pluginOptions: {}, attributes: {
      selectedOptionIndices: { type: "json" }, selectedOptionTexts: { type: "json" }, isCorrect: { type: "boolean" },
      attemptedAt: { type: "datetime", required: true },
      masteryAppliedAt: { type: "datetime", private: true, pluginOptions: { "content-manager": { visible: false } } },
      student: relation("api::idambox-user.idambox-user", true),
      question: relation("api::lms-online-test-question.lms-online-test-question", true),
      questionSet: relation("api::lms-question-set.lms-question-set"),
      questionSetItem: relation("api::lms-question-set-item.lms-question-set-item"),
      knowledgePoints: { type: "relation", relation: "manyToMany", target: "api::lms-knowledge-point.lms-knowledge-point" },
    },
  });
  assert.deepEqual(LMS_DATABASE_KEYS.filter((key) => key.uid === "api::lms-question-attempt.lms-question-attempt"), [
    { uid: "api::lms-question-attempt.lms-question-attempt", attributes: ["requestKey"], name: "lms_question_attempts_request_key_uq" },
  ]);
});

test("practice retry identifiers are bounded ASCII and keys use the exact owner-bound JSON hashes", () => {
  for (const value of ["a", "A_z-09", "a".repeat(128)]) assert.equal(isPracticeRequestId(value), true);
  for (const value of [undefined, null, 1, {}, "", "a".repeat(129), "a b", "a\n", "é", "a/b"]) {
    assert.equal(isPracticeRequestId(value), false);
    assert.throws(() => practiceRequestKey("student", value as string));
  }
  const hash = (values: string[]) => createHash("sha256").update(JSON.stringify(values)).digest("hex");
  assert.equal(practiceRequestKey("student", "retry_1"), hash(["student", "retry_1"]));
  assert.match(practiceRequestKey("student", "retry_1"), /^[a-f0-9]{64}$/);
  assert.notEqual(practiceRequestKey("student", "retry_1"), practiceRequestKey("other", "retry_1"));
  assert.notEqual(practiceRequestKey("ab", "c"), practiceRequestKey("a", "bc"));
  assert.equal(legacyPracticeRequestKey("student", "attempt"), hash(["student", "legacy", "attempt"]));
  assert.notEqual(legacyPracticeRequestKey("student", "attempt"), practiceRequestKey("student", "attempt"));
});

test("server creation supplies a unique server key, leaves the documentId to Strapi and updates cannot replace it", async () => {
  const uid = "api::lms-question-attempt.lms-question-attempt";
  const rule = practiceRules.find((entry) => entry.uid === uid)!;
  const strapi = { db: { query: () => ({ findOne: async ({ where }: { where: { documentId: string } }) => ({ id: 1, documentId: where.documentId }) }) } };
  const data: Record<string, unknown> = { student: "student", question: "question" };
  await rule.check({ strapi: strapi as never, uid, action: "create", params: { data } }, null);
  assert.equal(data.documentId, undefined);
  assert.match(String(data.requestKey), /^[a-f0-9]{64}$/);
  const again: Record<string, unknown> = { student: "student", question: "question" };
  await rule.check({ strapi: strapi as never, uid, action: "create", params: { data: again } }, null);
  assert.notEqual(again.requestKey, data.requestKey);
  const current = { id: 1, documentId: "attempt", student: { documentId: "student" },
    question: { documentId: "question" }, attemptedAt: data.attemptedAt, requestKey: data.requestKey };
  await assert.rejects(rule.check({ strapi: strapi as never, uid, action: "update", params: { data: { requestKey: "0".repeat(64) } } }, current), /server-owned/);
  const supplied = { student: "student", question: "question", requestKey: practiceRequestKey("student", "retry") };
  await rule.check({ strapi: strapi as never, uid, action: "create", params: { data: supplied } }, null);
  assert.equal(supplied.requestKey, practiceRequestKey("student", "retry"));
});

bothEngines("practice retry storage migrates old rows and survives repeated boots", async (dialect) => {
  const runtime = await bootLmsDomainRuntime("practice_keys", { dialect });
  const uid = "api::lms-question-attempt.lms-question-attempt";
  try {
    let strapi = runtime.strapi;
    const metadata = strapi.db.metadata.get(uid);
    const table = metadata.tableName;
    const keyColumn = (metadata.attributes.requestKey as { columnName: string }).columnName;
    const docColumn = (metadata.attributes.documentId as { columnName: string }).columnName;
    const timeColumn = (metadata.attributes.attemptedAt as { columnName: string }).columnName;
    const link = (metadata.attributes.student as { joinTable: { name: string; joinColumn: { name: string }; inverseJoinColumn: { name: string } } }).joinTable;
    // The query engine assigns no documentId; a pre-amendment row created by the document service always has one.
    const user = await strapi.db.query("api::idambox-user.idambox-user").create({ data: { documentId: "practicekeyowner00000001",
      username: "practice-key-owner", email: "practice-key-owner@lms.test", displayName: "Practice owner", accountStatus: "active", protected: false,
    } });
    // A SQLite column rewrite rebuilds the table; like a real schema update, run it with foreign keys off so the
    // rebuild does not cascade into the relation link rows.
    const rebuild = async (change: (builder: Knex.AlterTableBuilder) => void) => {
      const sqlite = strapi.db.dialect.client === "sqlite";
      if (sqlite) await strapi.db.connection.raw("PRAGMA foreign_keys = OFF");
      try { await strapi.db.getSchemaConnection().alterTable(table, change); }
      finally { if (sqlite) await strapi.db.connection.raw("PRAGMA foreign_keys = ON"); }
    };
    // Reconstruct a pre-amendment populated database, including its existing Student relation.
    await rebuild((builder) => builder.dropColumn(keyColumn));
    for (const [id, documentId] of [[1, "old_attempt_1"], [2, "old_attempt_2"]] as const) {
      await strapi.db.getConnection(table).insert({ id, [docColumn]: documentId, [timeColumn]: "2026-01-01T00:00:00.000Z" });
      await strapi.db.getConnection(link.name).insert({ [link.joinColumn.name]: id, [link.inverseJoinColumn.name]: user.id });
    }
    strapi = await runtime.restart();
    const rows = () => strapi.db.getConnection(table).select("*").orderBy("id");
    const migrated = await rows();
    for (const row of migrated) assert.equal(row[keyColumn], legacyPracticeRequestKey(user.documentId, row[docColumn]));
    assert.equal((await strapi.db.getConnection(table).columnInfo(keyColumn)).nullable, false);
    // Rebuilding the table must never cascade into its relation link rows.
    // PostgreSQL returns count(*) as a string; compare the number on both engines.
    assert.equal(Number((await strapi.db.getConnection(link.name).count({ count: "*" }))[0].count), 2);
    await assert.rejects(strapi.db.getConnection(table).insert({ id: 3, [docColumn]: "missing", [timeColumn]: "2026-01-01T00:00:00.000Z" }), /not.null/i);
    await assert.rejects(strapi.db.getConnection(table).insert({ id: 4, [docColumn]: "duplicate", [timeColumn]: "2026-01-01T00:00:00.000Z", [keyColumn]: migrated[0][keyColumn] }), /unique/i);
    strapi = await runtime.restart();
    assert.deepEqual(await rows(), migrated);
    // A proposed legacy backfill can collide with a retained key; refuse before writing either row.
    await rebuild((builder) => builder.string(keyColumn, 255).nullable().alter());
    await strapi.db.getConnection(table).where({ id: 1 }).update({ [keyColumn]: null });
    await strapi.db.getConnection(table).where({ id: 2 }).update({ [keyColumn]: migrated[0][keyColumn] });
    const conflicting = await rows();
    await assert.rejects(preparePracticeRequestKeys(strapi), /LMS_DATABASE_INVARIANT_VIOLATION/);
    assert.deepEqual(await rows(), conflicting);
    await strapi.db.getConnection(table).where({ id: 2 }).update({ [keyColumn]: migrated[1][keyColumn] });
    strapi = await runtime.restart();
    assert.deepEqual(await rows(), migrated);
    // A corrupt pre-existing collision must refuse boot without rewriting any key.
    await strapi.db.getSchemaConnection().alterTable(table, (builder) => builder.dropUnique([keyColumn], "lms_question_attempts_request_key_uq"));
    await strapi.db.getConnection(table).where({ id: 2 }).update({ [keyColumn]: migrated[0][keyColumn] });
    await assert.rejects(runtime.restart(), /LMS_DATABASE_INVARIANT_VIOLATION/);
  } finally { await runtime.close(); }
});

test("the JDL preserves platform baseline excerpts and keeps LMS declarations inside their section", () => {
  const jdl = read("docs/references/idambox-datamodel.jdl").replace(/\r\n/g, "\n");
  const outside = jdl.replace(/\/\* ===== BEGIN LMS SECTION[\s\S]*?\/\* ===== END LMS SECTION ===== \*\//, "");
  assert.doesNotMatch(outside, /\b(?:entity|enum)\s+Lms\w*/);
  for (const excerpt of approvedBlocks.slice(1)) {
    assert.equal(outside.split(excerpt).length - 1, 1, `Platform excerpt changed: ${excerpt.split("\n")[0]}`);
  }
  assert.doesNotMatch(jdl, /\b(?:JobStatus|IdamBoxJob)\b/);
});

test("the frozen UID registry and schema paths match all approved content types and components", () => {
  const uidParagraph = record.match(/^UIDs, in order: (.+)$/m);
  assert.ok(uidParagraph);
  const approvedUids = [...uidParagraph[1].matchAll(/`([^`]+)`/g)].map((match) => match[1]);
  assert.equal(approvedUids.length, 30);
  // lms-phase-19-timetable-attendance items 1 and 2 append two types once the record is approved.
  assert.match(phase19Record, /^Operator approval: approved — [^—]+ — \d{4}-\d{2}-\d{2} — as written$/m);
  approvedUids.push("api::lms-session.lms-session", "api::lms-attendance.lms-attendance");
  // lms-phase-20-families-consent items 1 to 3 append three more.
  assert.match(phase20Record, /^Operator approval: approved — [^—]+ — \d{4}-\d{2}-\d{2} — as written$/m);
  approvedUids.push("api::lms-guardian-link.lms-guardian-link", "api::lms-learner-consent.lms-learner-consent", "api::lms-family-enrolment.lms-family-enrolment");
  approvedUids.push("api::lms-import-preview.lms-import-preview");
  assert.deepEqual(LMS_DOMAIN_CONTENT_TYPE_UIDS, approvedUids);
  assert.ok(Object.isFrozen(LMS_DOMAIN_CONTENT_TYPE_UIDS));
  assert.deepEqual(LMS_INFRASTRUCTURE_CONTENT_TYPE_UIDS, ["api::lms-public-rate-limit-bucket.lms-public-rate-limit-bucket"]);
  assert.ok(Object.isFrozen(LMS_INFRASTRUCTURE_CONTENT_TYPE_UIDS));
  const registeredUids = [...approvedUids, "api::lms-public-rate-limit-bucket.lms-public-rate-limit-bucket"];
  const assertRegisteredUids = (actual: readonly string[]) => assert.deepEqual(actual, registeredUids);
  assertRegisteredUids(LMS_CONTENT_TYPE_UIDS);
  assert.equal(new Set(LMS_CONTENT_TYPE_UIDS).size, 37);
  assert.ok(Object.isFrozen(LMS_CONTENT_TYPE_UIDS));
  assert.deepEqual(LMS_COMPONENT_UIDS, ["lms.rubric-tier", "lms.test-option"]);
  assert.ok(Object.isFrozen(LMS_COMPONENT_UIDS));
  const approvedPaths = Object.fromEntries(registeredUids.map((uid) => {
    const name = uid.slice("api::".length).split(".")[0];
    return [uid, `apps/backend/src/api/${name}/content-types/${name}/schema.json`];
  }));
  const assertSchemaPaths = (actual: Record<string, string>) => assert.deepEqual(actual, approvedPaths);
  assertSchemaPaths(LMS_CONTENT_TYPE_SCHEMA_PATHS);
  assert.ok(Object.isFrozen(LMS_CONTENT_TYPE_SCHEMA_PATHS));
  assert.throws(() => assertRegisteredUids([...LMS_CONTENT_TYPE_UIDS, "api::lms-extra.lms-extra"]), assert.AssertionError);
  assert.throws(() => assertSchemaPaths({ ...LMS_CONTENT_TYPE_SCHEMA_PATHS,
    "api::lms-extra.lms-extra": "apps/backend/src/api/lms-extra/content-types/lms-extra/schema.json",
  }), assert.AssertionError);
  assert.deepEqual(LMS_COMPONENT_SCHEMA_PATHS, {
    "lms.rubric-tier": "apps/backend/src/components/lms/rubric-tier.json",
    "lms.test-option": "apps/backend/src/components/lms/test-option.json",
  });
});

type Schema = {
  collectionName: string;
  options: { draftAndPublish: boolean };
  attributes: Record<string, { type: string; target?: string; inversedBy?: string; mappedBy?: string }>;
};

function presentSchemas() {
  const apiDir = path.join(repositoryDir, "apps/backend/src/api");
  const names = fs.readdirSync(apiDir).filter((name) => name.startsWith("lms-"));
  assert.ok(names.length > 0, "At least the reference schemas must be present");
  return names.map((name) => {
    const uid = `api::${name}.${name}`;
    assert.ok(LMS_CONTENT_TYPE_UIDS.some((approved) => approved === uid), `Unapproved LMS API: ${name}`);
    const schemaPath = `apps/backend/src/api/${name}/content-types/${name}/schema.json`;
    return { name, directory: path.join(apiDir, name), schema: JSON.parse(read(schemaPath)) as Schema };
  });
}

test("every present LMS API has an approved UID, schema and only reviewed custom route/controller files", () => {
  for (const { name, directory, schema } of presentSchemas()) {
    for (const entry of fs.readdirSync(directory)) {
      assert.ok(["content-types", "routes", "controllers"].includes(entry), `${name}/${entry}`);
      if (entry === "content-types") continue;
      // The approved exam-link surface (08-05) is composed by the contract checker, not the frozen Phase 4 ledger.
      // Phase 17's approved Tutor reads add one route and controller file (lms-class tutor.ts), read through the same checker.
      const approved = new Set([...reviewedLmsOperations, ...approvedExamOperations, ...readApprovedPhase17Operations(), ...readApprovedPhase19Operations(), ...readApprovedPhase20Operations(), ...readServedPhase21Operations()].flatMap((operation) => entry === "routes" ? operation.routeFiles : [operation.controllerFile]));
      for (const filename of fs.readdirSync(path.join(directory, entry))) {
        const relative = `apps/backend/src/api/${name}/${entry}/${filename}`;
        assert.ok(approved.has(relative), `Unreviewed custom file: ${relative}`);
        assert.doesNotMatch(read(relative), /\bcreateCore(?:Router|Controller|Service)\b/, relative);
      }
    }
    assert.deepEqual(fs.readdirSync(path.join(directory, "content-types")), [name], name);
    assert.deepEqual(fs.readdirSync(path.join(directory, "content-types", name)), ["schema.json"], name);
    assert.match(schema.collectionName, /^lms_/u, name);
    assert.equal(schema.options.draftAndPublish, false, name);
    assert.equal(fs.existsSync(path.join(directory, "services")), false, `${name}/services`);
  }
});

test("LMS person and job relations are one-way and IdamBox User has no LMS target", () => {
  for (const { name, schema } of presentSchemas()) {
    for (const [attribute, definition] of Object.entries(schema.attributes)) {
      if (definition.target === "api::idambox-user.idambox-user" || definition.target === "api::idambox-job.idambox-job") {
        assert.equal(definition.type, "relation", `${name}.${attribute}`);
        assert.equal("inversedBy" in definition, false, `${name}.${attribute}`);
        assert.equal("mappedBy" in definition, false, `${name}.${attribute}`);
      }
    }
  }
  const person = JSON.parse(read("apps/backend/src/api/idambox-user/content-types/idambox-user/schema.json")) as Schema;
  for (const [attribute, definition] of Object.entries(person.attributes)) {
    assert.doesNotMatch(definition.target ?? "", /^api::lms-/, attribute);
  }
});

test("no present LMS schema duplicates platform identity or credential attributes", () => {
  for (const { name, schema } of presentSchemas()) {
    for (const forbidden of ["password", "passwordSet", "auth0UserId", "betterAuthUserId", "accountStatus", "role"]) {
      assert.equal(forbidden in schema.attributes, false, `${name}.${forbidden}`);
    }
  }
});

function academicRoute(): ReviewedRoute {
  return { method: "GET", path: "/v1/lms/classes/:classId", handler: "academic.getClass", config: {
    auth: { strategies: ["idambox-keycloak"] }, policies: [
      { name: "global::idambox-app-enabled", config: { application: "lms" } },
      { name: "global::idambox-function-api", config: { application: "lms", operation: "GET:/api/v1/lms/classes/{classId}" } },
      { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/classes/{classId}" } },
    ],
  } };
}

test("the route allowlist accepts the reviewed route and refuses CRUD, unknown owners, handlers and weakened admission", () => {
  const check = (route: ReviewedRoute) => assertReviewedLmsRoute("lms-class", "academic", route);
  check(academicRoute());
  const mounted = academicRoute();
  mounted.config!.auth = { strategies: ["idambox-keycloak"], scope: ["api::lms-class.academic.getClass"] };
  assertReviewedLmsRoute("lms-class", "academic", mounted, true);
  mounted.config!.auth = { strategies: ["idambox-keycloak"], scope: ["api::lms-class.academic.findOne"] };
  assert.throws(() => assertReviewedLmsRoute("lms-class", "academic", mounted, true));
  for (const mutate of [
    (route: ReviewedRoute) => { route.path = "/lms-classes/:id"; },
    (route: ReviewedRoute) => { route.method = "DELETE"; },
    (route: ReviewedRoute) => { route.handler = "academic.findOne"; },
    (route: ReviewedRoute) => { route.config!.auth = false; },
    ...[0, 1, 2].map((index) => (route: ReviewedRoute) => { route.config!.policies!.splice(index, 1); }),
    (route: ReviewedRoute) => { route.config!.policies![1] = { name: "global::idambox-function-api", config: { application: "csrm", operation: "GET:/api/v1/lms/classes/{classId}" } }; },
    (route: ReviewedRoute) => { route.config!.policies![2] = { name: "global::lms-record-scope", config: { operation: "GET:/api/v1/lms/classes" } }; },
  ]) {
    const route = academicRoute(); mutate(route); assert.throws(() => check(route));
  }
  assert.throws(() => assertReviewedLmsRoute("lms-module", "academic", academicRoute()));
  assert.throws(() => assertReviewedLmsRoute("lms-class", "generated", academicRoute()));
});

test("only the three reviewed public routes may omit bearer admission; admin approval cannot enter content API", () => {
  for (const operation of reviewedLmsOperations.filter((entry) => ["44", "45", "46", "47"].includes(entry.row))) {
    const file = operation.routeFiles[0].split("/");
    const route: ReviewedRoute = { method: operation.method, path: operation.path.replace(/^\/api/, "").replace(/\{([^}]+)\}/g, ":$1"),
      handler: operation.handler, config: { auth: false, policies: [{ name: "global::idambox-app-enabled", config: { application: "lms" } }] } };
    if (operation.row === "47") assert.throws(() => assertReviewedLmsRoute("lms-enrolment", "admin-routes", route));
    else {
      assertReviewedLmsRoute(file[4], file.at(-1)!.replace(/\.ts$/, ""), route);
      route.config!.policies = [];
      assert.throws(() => assertReviewedLmsRoute(file[4], file.at(-1)!.replace(/\.ts$/, ""), route));
    }
  }
});

test("the disposable HTTP helper preserves signed bearer admission for both application clients", async () => {
  const runtime = await bootLmsEndpointRuntime("endpoint_admission");
  try {
    const subject = await runtime.subjectFor("lms.tutor.analyst@idambox.com");
    for (const application of ["lms", "csrm"] as const) {
      const token = await runtime.token(subject, application);
      const response = await runtime.request(`/api/v1/me/access?application=${application}`, { headers: { Authorization: `Bearer ${token}` } });
      assert.equal(response.status, 200);
      assert.equal((await runtime.request(`/api/v1/me/access?application=${application === "lms" ? "csrm" : "lms"}`, { headers: { Authorization: `Bearer ${token}`, "x-idambox-application": application } })).status, 403);
    }
    assert.equal((await runtime.request("/api/v1/me/access?application=lms")).status, 401);
    assert.equal((await runtime.request("/api/v1/me/access?application=lms", { headers: { Authorization: "Bearer invalid" } })).status, 403);
    assert.equal((await runtime.request("/api/lms-classes")).status, 404);
  } finally { await runtime.close(); }
});
