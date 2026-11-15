import assert from "node:assert/strict";
import test from "node:test";
import path from "node:path";
import { ensureLmsDatabaseInvariants, lmsDatabaseLayout, lmsDatabaseIndexes } from "../src/lms/model/database-invariants";
import { bothEngines, bootLmsDomainRuntime, assertLmsPostgresGate } from "./helpers/lms-domain-runtime";
import { createDisposableDatabase } from "./helpers/lms-disposable-database";
// appendLmsEvent's trusted marker is module-private: call the copy the booted backend loaded, not the test build's.
const servedEventLog = () => require(path.resolve(__dirname, "..", "..", "..", "dist", "src", "lms", "audit", "event-log.js")) as typeof import("../src/lms/audit/event-log");


const SUBJECT = "api::lms-subject.lms-subject";
const LEVEL = "api::lms-level.lms-level";
const PAIR = "api::lms-subject-level.lms-subject-level";

bothEngines("reference database invariants", async (dialect, t) => {
  const database = await createDisposableDatabase(path.resolve(__dirname, "..", "..", ".."), "domain_invariants", dialect === "sqlite" ? {} : process.env);
  let runtime: Awaited<ReturnType<typeof bootLmsDomainRuntime>> | undefined;
  try {
    runtime = await bootLmsDomainRuntime("domain_invariants", { dialect, database });
    let strapi = runtime.strapi;
    const snapshot = async () => Promise.all(lmsDatabaseLayout(strapi).map(async (key) => ({
      ...key, indexes: (await lmsDatabaseIndexes(strapi, key.table)).sort((a, b) => a.name.localeCompare(b.name)),
    })));
    await t.test("first boot creates the eighteen approved named unique indexes with metadata-resolved columns", async () => {
      assert.deepEqual(lmsDatabaseLayout(strapi).map((key) => key.name), [
        "lms_levels_name_uq", "lms_levels_value_uq", "lms_subjects_name_uq", "lms_subject_levels_unique_key_uq",
        "lms_academic_periods_identity_uq", "lms_campuses_code_uq", "lms_strands_unique_key_uq", "lms_knowledge_points_code_uq",
        "lms_online_test_attempts_student_test_key_uq", "lms_online_test_answers_answer_key_uq",
        "lms_online_test_assignments_student_test_key_uq", "lms_exam_attempt_tokens_token_hash_uq",
        "lms_question_sets_set_key_uq", "lms_question_set_items_item_key_uq", "lms_question_attempts_request_key_uq",
        "lms_learner_profiles_user_uq", "lms_event_logs_dedupe_key_uq", "lms_public_rate_limit_buckets_bucket_key_uq",
      ]);
      assert.deepEqual(lmsDatabaseLayout(strapi).find((key) => key.name === "lms_academic_periods_identity_uq")?.columns, ["year", "period_type", "sequence"]);
      for (const key of lmsDatabaseLayout(strapi)) {
        assert.ok(Buffer.byteLength(key.name) <= 63);
        const index = (await lmsDatabaseIndexes(strapi, key.table)).find((entry) => entry.name === key.name);
        assert.ok(index?.complete && index.unique);
        assert.deepEqual(index.columns, key.columns);
      }
    });
    await t.test("second boot on the same database leaves the index set identical", async () => {
      const before = await snapshot();
      await runtime!.close();
      runtime = await bootLmsDomainRuntime("domain_invariants", { dialect, database });
      strapi = runtime.strapi;
      assert.deepEqual(await snapshot(), before);
    });
    await t.test("concurrent subject-level creates leave one row and return LMS_DUPLICATE_KEY", async () => {
      const subject = await strapi.documents(SUBJECT).create({ data: { name: "Maths" } });
      const level = await strapi.documents(LEVEL).create({ data: { name: "Grade 3", value: 3 } });
      const create = () => strapi.documents(PAIR).create({ data: { subject: subject.documentId, level: level.documentId } });
      // PostgreSQL's pool supplies independent transaction connections; SQLite writes are serialized.
      const results = dialect === "postgres" ? await Promise.allSettled([create(), create()])
        : [...await Promise.allSettled([create()]), ...await Promise.allSettled([create()])];
      assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
      const failed = results.find((result) => result.status === "rejected");
      assert.ok(failed?.status === "rejected");
      assert.match(String(failed.reason), /LMS_DUPLICATE_KEY/);
      assert.equal(await strapi.db.query(PAIR).count({}), 1);
    });
    await t.test("period, campus, strand and KP keys atomically refuse competing creates", async () => {
      const subject = await strapi.documents(SUBJECT).create({ data: { name: "Science" } });
      const level = await strapi.documents(LEVEL).create({ data: { name: "Grade 5", value: 5 } });
      const pair = await strapi.documents(PAIR).create({ data: { subject: subject.documentId, level: level.documentId } });
      const strand = await strapi.documents("api::lms-strand.lms-strand").create({ data: { subject: subject.documentId, name: "Life" } });
      const creates = [
        () => strapi.documents("api::lms-academic-period.lms-academic-period").create({ data: { year: 2026, periodType: "TERM", sequence: 1 } }),
        () => strapi.documents("api::lms-campus.lms-campus").create({ data: { name: "City", code: "CITY" } }),
        () => strapi.documents("api::lms-strand.lms-strand").create({ data: { subject: subject.documentId, name: "Matter" } }),
        () => strapi.documents("api::lms-knowledge-point.lms-knowledge-point").create({ data: { title: "Living things", code: "G5-S-01", subjectLevel: pair.documentId, strand: strand.documentId } }),
      ];
      for (const create of creates) {
        const results = dialect === "postgres" ? await Promise.allSettled([create(), create()])
          : [...await Promise.allSettled([create()]), ...await Promise.allSettled([create()])];
        assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
        const failed = results.find((result) => result.status === "rejected");
        assert.ok(failed?.status === "rejected");
        assert.match(String(failed.reason), /LMS_DUPLICATE_KEY/);
      }
    });
    await t.test("concurrent attempts, answers, assignments, practice sets and set items for one pair leave one row and return LMS_DUPLICATE_KEY", async () => {
      const docs = (uid: string) => strapi.documents(uid as never) as unknown as { create: (input: { data: Record<string, unknown> }) => Promise<{ documentId: string }> };
      const subject = await docs(SUBJECT).create({ data: { name: "Attempts" } });
      const level = await docs(LEVEL).create({ data: { name: "Grade 7", value: 7 } });
      const pair = await docs(PAIR).create({ data: { subject: subject.documentId, level: level.documentId } });
      const period = await docs("api::lms-academic-period.lms-academic-period").create({ data: { year: 2027, periodType: "TERM", sequence: 1 } });
      const lmsClass = await docs("api::lms-class.lms-class").create({ data: { className: "7A", subjectLevel: pair.documentId, academicPeriod: period.documentId } });
      const lesson = await docs("api::lms-module.lms-module").create({ data: { title: "Test", orderIndex: 1, lmsClass: lmsClass.documentId } });
      const onlineTest = await docs("api::lms-online-test.lms-online-test").create({ data: { module: lesson.documentId } });
      const question = await docs("api::lms-online-test-question.lms-online-test-question").create({ data: { onlineTest: onlineTest.documentId,
        options: [{ text: "yes", isCorrect: true }] } });
      const student = await docs("api::idambox-user.idambox-user").create({ data: { username: "race-student", email: "race-student@lms.test",
        displayName: "Race", accountStatus: "active", protected: false } });
      const race = async (uid: string, create: () => Promise<unknown>) => {
        // PostgreSQL's pool supplies independent transaction connections; SQLite writes are serialized.
        const results = dialect === "postgres" ? await Promise.allSettled([create(), create()])
          : [...await Promise.allSettled([create()]), ...await Promise.allSettled([create()])];
        assert.equal(results.filter((result) => result.status === "fulfilled").length, 1, uid);
        const failed = results.find((result) => result.status === "rejected");
        assert.ok(failed?.status === "rejected");
        assert.match(String(failed.reason), /LMS_DUPLICATE_KEY/);
        assert.equal(await strapi.db.query(uid as never).count({}), 1, uid);
      };
      const ATTEMPT = "api::lms-online-test-attempt.lms-online-test-attempt";
      await race(ATTEMPT, () => docs(ATTEMPT).create({ data: { student: student.documentId, onlineTest: onlineTest.documentId } }));
      const attempt = await strapi.db.query(ATTEMPT as never).findOne({}) as { documentId: string };
      const ANSWER = "api::lms-online-test-answer.lms-online-test-answer";
      await race(ANSWER, () => docs(ANSWER).create({ data: { attempt: attempt.documentId, question: question.documentId } }));
      const ASSIGNMENT = "api::lms-online-test-assignment.lms-online-test-assignment";
      await race(ASSIGNMENT, () => docs(ASSIGNMENT).create({ data: { student: student.documentId, onlineTest: onlineTest.documentId } }));
      const SET = "api::lms-question-set.lms-question-set";
      await race(SET, () => docs(SET).create({ data: { owner: student.documentId, subjectLevel: pair.documentId } }));
      const set = await strapi.db.query(SET as never).findOne({}) as { documentId: string };
      const ITEM = "api::lms-question-set-item.lms-question-set-item";
      await race(ITEM, () => docs(ITEM).create({ data: { questionSet: set.documentId, question: question.documentId } }));
      for (const uid of [ATTEMPT, ANSWER, ASSIGNMENT, SET, ITEM]) {
        const query = strapi.db.query(uid as never) as unknown as {
          updateMany: (input: { where: Record<string, unknown>; data: Record<string, unknown> }) => Promise<unknown>;
          deleteMany: (input: { where: Record<string, unknown> }) => Promise<unknown>;
        };
        await assert.rejects(query.updateMany({ where: {}, data: {} }), /LMS_BULK_WRITE_FORBIDDEN/, uid);
        await assert.rejects(query.deleteMany({ where: {} }), /LMS_BULK_WRITE_FORBIDDEN/, uid);
      }
    });
    await t.test("one learner profile per IdamBox User, through the Document Service and the link-table key", async () => {
      const PROFILE = "api::lms-learner-profile.lms-learner-profile";
      const docs = (uid: string) => strapi.documents(uid as never) as unknown as { create: (input: { data: Record<string, unknown> }) => Promise<{ documentId: string }> };
      const key = lmsDatabaseLayout(strapi).find((entry) => entry.name === "lms_learner_profiles_user_uq")!;
      const relation = strapi.db.metadata.get(PROFILE as never).attributes.idamboxUser as unknown as { joinTable: { name: string; inverseJoinColumn: { name: string } } };
      assert.deepEqual([key.table, key.columns], [relation.joinTable.name, [relation.joinTable.inverseJoinColumn.name]]);
      const user = (name: string) => docs("api::idambox-user.idambox-user").create({ data: { username: name, email: `${name}@lms.test`, displayName: name,
        accountStatus: "active", protected: false } });
      const [racer, single] = [await user("profile-racer"), await user("profile-single")];
      await docs(PROFILE).create({ data: { idamboxUser: single.documentId } });
      await assert.rejects(docs(PROFILE).create({ data: { idamboxUser: single.documentId } }), /LMS_DUPLICATE_KEY/);
      const create = () => docs(PROFILE).create({ data: { idamboxUser: racer.documentId } });
      // PostgreSQL's pool supplies independent transaction connections; SQLite writes are serialized.
      const results = dialect === "postgres" ? await Promise.allSettled([create(), create()])
        : [...await Promise.allSettled([create()]), ...await Promise.allSettled([create()])];
      assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
      const failed = results.find((result) => result.status === "rejected");
      assert.ok(failed?.status === "rejected");
      assert.match(String(failed.reason), /LMS_DUPLICATE_KEY/);
      assert.equal(await strapi.db.query(PROFILE as never).count({ where: { idamboxUser: { documentId: racer.documentId } } }), 1);
      // The physical key alone, below every rule: an unlinked profile linked to an already-linked user is refused.
      const userId = async (documentId: string) => (await strapi.db.query("api::idambox-user.idambox-user" as never).findOne({ where: { documentId } }) as { id: number }).id;
      const spareUser = await user("profile-spare");
      await docs(PROFILE).create({ data: { idamboxUser: spareUser.documentId } });
      const spareLink = await strapi.db.getConnection(key.table).where(key.columns[0], await userId(spareUser.documentId)).first() as Record<string, unknown>;
      await strapi.db.getConnection(key.table).where({ id: spareLink.id }).delete();
      await assert.rejects(strapi.db.getConnection(key.table).insert({ ...spareLink, id: undefined, [key.columns[0]]: await userId(racer.documentId) }));
      await assert.rejects(docs(PROFILE).create({ data: { idamboxUser: (await user("profile-points")).documentId, points: -1 } }), /LMS_FIELD_INVALID/);
      await assert.rejects(docs(PROFILE).create({ data: { idamboxUser: (await user("profile-enum")).documentId, daySchoolLevel: "Y13" } }), /LMS_FIELD_INVALID/);
    });
    await t.test("enrolments cannot be approved, rejected or provisioned", async () => {
      const ENROLMENT = "api::lms-enrolment.lms-enrolment";
      const docs = strapi.documents(ENROLMENT as never) as unknown as {
        create: (input: { data: Record<string, unknown> }) => Promise<{ documentId: string }>;
        update: (input: { documentId: string; data: Record<string, unknown> }) => Promise<unknown>;
      };
      const base = { firstName: "Ada", lastName: "Lovelace", contactEmail: "ada@lms.test" };
      const user = await strapi.documents("api::idambox-user.idambox-user" as never).create({ data: { username: "enrol-user", email: "enrol-user@lms.test",
        displayName: "Enrol", accountStatus: "active", protected: false } } as never) as unknown as { documentId: string };
      for (const data of [{ enrolmentStatus: "APPROVED" }, { enrolmentStatus: "REJECTED" }, { provisionedUser: user.documentId }]) {
        await assert.rejects(docs.create({ data: { ...base, ...data } }), /LMS_ENROLMENT_TRANSITION_FORBIDDEN/, JSON.stringify(data));
      }
      const pending = await docs.create({ data: { ...base, enrolmentStatus: "PENDING" } });
      for (const data of [{ enrolmentStatus: "APPROVED" }, { provisionedUser: { connect: [user.documentId] } }]) {
        await assert.rejects(docs.update({ documentId: pending.documentId, data }), /LMS_ENROLMENT_TRANSITION_FORBIDDEN/, JSON.stringify(data));
      }
      await docs.update({ documentId: pending.documentId, data: { contactPhone: "0400 000 000", enrolmentStatus: "PENDING" } });
    });
    await t.test("the event log is append-only outside appendLmsEvent", async () => {
      const EVENT = "api::lms-event-log.lms-event-log";
      const user = await strapi.documents("api::idambox-user.idambox-user" as never).create({ data: { username: "event-user", email: "event-user@lms.test",
        displayName: "Event", accountStatus: "active", protected: false } } as never) as unknown as { id: number; documentId: string };
      const row = { eventType: "x", occurredAt: "2026-06-01T09:00:00.000Z", userId: user.id, userDocumentId: user.documentId, sourceType: "s", dedupeKey: "direct", payload: {} };
      const docs = strapi.documents(EVENT as never) as unknown as {
        create: (input: { data: Record<string, unknown> }) => Promise<unknown>;
        update: (input: { documentId: string; data: Record<string, unknown> }) => Promise<unknown>;
        delete: (input: { documentId: string }) => Promise<unknown>;
      };
      await assert.rejects(docs.create({ data: row }), /LMS_EVENT_LOG_APPEND_ONLY/);
      const appended = await servedEventLog().appendLmsEvent(strapi, { eventType: "x", occurredAt: "2026-06-01T09:00:00.000Z", userDocumentId: user.documentId,
        sourceType: "s", dedupeKey: "appended", payload: {} });
      await assert.rejects(docs.update({ documentId: appended.documentId, data: { eventType: "y" } }), /LMS_EVENT_LOG_APPEND_ONLY/);
      await assert.rejects(docs.delete({ documentId: appended.documentId }), /LMS_EVENT_LOG_APPEND_ONLY/);
      const query = strapi.db.query(EVENT as never) as unknown as {
        create: (input: { data: Record<string, unknown> }) => Promise<unknown>;
        update: (input: { where: Record<string, unknown>; data: Record<string, unknown> }) => Promise<unknown>;
        delete: (input: { where: Record<string, unknown> }) => Promise<unknown>;
        createMany: (input: { data: Record<string, unknown>[] }) => Promise<unknown>;
        updateMany: (input: { where: Record<string, unknown>; data: Record<string, unknown> }) => Promise<unknown>;
        deleteMany: (input: { where: Record<string, unknown> }) => Promise<unknown>;
      };
      const pinned = { documentId: appended.documentId };
      await assert.rejects(query.create({ data: { ...row, dedupeKey: "raw" } }), /LMS_EVENT_LOG_APPEND_ONLY/);
      await assert.rejects(query.update({ where: pinned, data: { eventType: "y" } }), /LMS_EVENT_LOG_APPEND_ONLY/);
      await assert.rejects(query.delete({ where: pinned }), /LMS_EVENT_LOG_APPEND_ONLY/);
      await assert.rejects(query.createMany({ data: [{ ...row, dedupeKey: "bulk" }] }), /LMS_EVENT_LOG_APPEND_ONLY/);
      await assert.rejects(query.updateMany({ where: pinned, data: { eventType: "y" } }), /LMS_EVENT_LOG_APPEND_ONLY/);
      await assert.rejects(query.deleteMany({ where: {} }), /LMS_EVENT_LOG_APPEND_ONLY/);
      assert.equal(await strapi.db.query(EVENT as never).count({}), 1);
      assert.equal((await strapi.db.query(EVENT as never).findOne({ where: pinned }) as { eventType: string }).eventType, "x");
    });
    await t.test("duplicate token hashes are refused by the physical key", async () => {
      const key = lmsDatabaseLayout(strapi).find((entry) => entry.name === "lms_exam_attempt_tokens_token_hash_uq")!;
      const row = (documentId: string) => ({ document_id: documentId, [key.columns[0]]: "a".repeat(64), expires_at: new Date(), created_at: new Date(), updated_at: new Date() });
      await strapi.db.getConnection(key.table).insert(row("token-one"));
      await assert.rejects(strapi.db.getConnection(key.table).insert(row("token-two")));
      assert.equal(String((await strapi.db.getConnection(key.table).count({ count: "*" }).first() as { count: number | string }).count), "1");
      await strapi.db.getConnection(key.table).delete();
    });
    await t.test("key columns are physically NOT NULL and null writes are refused", async () => {
      const key = lmsDatabaseLayout(strapi).find((entry) => entry.name === "lms_subject_levels_unique_key_uq")!;
      await assert.rejects(strapi.db.getConnection(key.table).insert({ [key.columns[0]]: null }));
      await ensureLmsDatabaseInvariants(strapi);
    });
    await t.test("an existing named index with a different definition refuses boot", async () => {
      const key = lmsDatabaseLayout(strapi)[3];
      await strapi.db.getSchemaConnection().alterTable(key.table, (table) => table.dropUnique(key.columns, key.name));
      const id = strapi.db.metadata.get(PAIR).attributes.id;
      assert.ok("columnName" in id && id.columnName);
      await strapi.db.getSchemaConnection().alterTable(key.table, (table) => table.index([id.columnName!], key.name));
      await assert.rejects(ensureLmsDatabaseInvariants(strapi), /LMS_DATABASE_INVARIANT_VIOLATION/);
      await strapi.db.getSchemaConnection().alterTable(key.table, (table) => table.dropIndex([], key.name));
      await ensureLmsDatabaseInvariants(strapi);
    });
    await t.test("boot over duplicate rows refuses without changing any row", async () => {
      const key = lmsDatabaseLayout(strapi)[3];
      await strapi.db.getSchemaConnection().alterTable(key.table, (table) => table.dropUnique(key.columns, key.name));
      await strapi.db.getConnection(key.table).insert({ document_id: "duplicatepair", [key.columns[0]]: "duplicate:key" });
      await strapi.db.getConnection(key.table).insert({ document_id: "duplicatepairtwo", [key.columns[0]]: "duplicate:key" });
      const before = await strapi.db.getConnection(key.table).select("*").orderBy("id");
      // Keep a separate witness connection alive after a refused Strapi boot destroys its pool.
      const knex = require(require.resolve("knex", { paths: [require.resolve("@strapi/strapi")] })) as typeof import("knex").knex;
      const witness = knex({ ...strapi.db.connection.client.config, pool: { min: 0, max: 1 } });
      const schema = strapi.db.getSchemaName();
      try {
        await assert.rejects(runtime!.restart(), /LMS_DATABASE_INVARIANT_VIOLATION/);
        const query = witness(key.table);
        if (schema) query.withSchema(schema);
        assert.deepEqual(await query.select("*").orderBy("id"), before);
      } finally { await witness.destroy(); }
    });
  } finally {
    try { await runtime?.close(); } finally { await database.cleanup(); }
  }
});

test("required PostgreSQL gate fails when absent instead of skipping", () => {
  assert.throws(() => assertLmsPostgresGate({ LMS_PG_GATE_REQUIRED: "true" }), /LMS_PG_GATE_REQUIRED/);
  assert.equal(assertLmsPostgresGate({}), false);
});

test("a fetch attempted during boot throws LMS_TEST_NETWORK_FORBIDDEN and restores state", async (t) => {
  const helper = require("./helpers/lms-disposable-database") as typeof import("./helpers/lms-disposable-database");
  const saved = { ...process.env };
  const fetchBefore = globalThis.fetch;
  t.mock.method(helper, "bootDisposableStrapi", async () => {
    // Attempt the request from inside the boot boundary, before any backend is loaded.
    await globalThis.fetch("https://example.invalid");
    assert.fail("A boot must never reach the network");
  });
  await assert.rejects(bootLmsDomainRuntime("domain_network"), /LMS_TEST_NETWORK_FORBIDDEN/);
  assert.deepEqual({ ...process.env }, saved);
  assert.equal(globalThis.fetch, fetchBefore);
});

test("runtime restores environment and fetch after successful and refused boots", async () => {
  const names = ["IDAMBOX_APP_LMS_ENABLED", "IDAMBOX_APP_CSRM_ENABLED", "IDAMBOX_SEED_LMS",
    "NODE_ENV", "CSRM_ENVIRONMENT", "CSRM_DEV_IDENTITY", "IDAMBOX_KEYCLOAK_PROVISIONING", "IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION"];
  const before = names.map((name) => process.env[name]);
  const fetchBefore = globalThis.fetch;
  const runtime = await bootLmsDomainRuntime("domain_environment");
  try {
    assert.equal(process.env.IDAMBOX_KEYCLOAK_PROVISIONING, "false");
    assert.equal(process.env.IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION, "false");
    await assert.rejects(globalThis.fetch("https://example.invalid"), /LMS_TEST_NETWORK_FORBIDDEN/);
  } finally { await runtime.close(); }
  assert.deepEqual(names.map((name) => process.env[name]), before);
  assert.equal(globalThis.fetch, fetchBefore);
  await assert.rejects(bootLmsDomainRuntime("domain_refusal", { environment: { IDAMBOX_APP_LMS_ENABLED: "invalid" } }));
  assert.deepEqual(names.map((name) => process.env[name]), before);
  assert.equal(globalThis.fetch, fetchBefore);
});
