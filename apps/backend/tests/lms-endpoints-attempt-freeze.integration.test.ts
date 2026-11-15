import assert from "node:assert/strict";
import type { Core, UID } from "@strapi/strapi";
import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";

const TEST = "api::lms-online-test.lms-online-test";
const QUESTION = "api::lms-online-test-question.lms-online-test-question";
const PASSAGE = "api::lms-online-test-passage.lms-online-test-passage";
const ATTEMPT = "api::lms-online-test-attempt.lms-online-test-attempt";
const ANSWER = "api::lms-online-test-answer.lms-online-test-answer";
const KP = "api::lms-knowledge-point.lms-knowledge-point";
const OPTION = "lms.test-option";
type Row = { id: number; documentId: string; [key: string]: unknown };
type Data = Record<string, unknown>;
type Documents = {
  create(input: { data: Data }): Promise<Row>;
  update(input: { documentId: string; data: Data }): Promise<Row>;
  delete(input: { documentId: string }): Promise<unknown>;
};
const docs = (host: Core.Strapi, uid: string) => host.documents(uid as UID.ContentType) as unknown as Documents;
const query = (host: Core.Strapi, uid: string) => host.db.query(uid as UID.ContentType);
const options = () => [{ text: "one", isCorrect: true }, { text: "two", isCorrect: false }];
const frozen = (error: unknown) => {
  assert.ok(error instanceof Error);
  assert.match(error.message, /^LMS_DEFINITION_FROZEN:/);
  return true;
};

async function fixture(host: Core.Strapi) {
  const create = (uid: string, data: Data) => docs(host, uid).create({ data });
  const subject = await create("api::lms-subject.lms-subject", { name: "Freeze maths" });
  const level = await create("api::lms-level.lms-level", { name: "Freeze level", value: 6 });
  const subjectLevel = await create("api::lms-subject-level.lms-subject-level", { subject: subject.documentId, level: level.documentId });
  const strand = await create("api::lms-strand.lms-strand", { name: "Numbers", subject: subject.documentId });
  const kp = await create(KP, { title: "Counting", code: "G6-FR-1", subjectLevel: subjectLevel.documentId, strand: strand.documentId });
  const student = await create("api::idambox-user.idambox-user", {
    username: "freeze-student", email: "freeze-student@lms.test", displayName: "Freeze student", accountStatus: "active", protected: false,
  });
  const makeTest = (title: string) => create(TEST, { title, testType: "ENTRANCE", subjectLevel: subjectLevel.documentId, durationSeconds: 600 });
  const test = await makeTest("Frozen");
  const other = await makeTest("Editable");
  const passage = await create(PASSAGE, { body: "Shared reading", onlineTest: test.documentId });
  const question = await create(QUESTION, { body: "Count", order: 1, points: 2, explanation: "Count once",
    options: options(), onlineTest: test.documentId, passage: passage.documentId, knowledgePoints: [kp.documentId] });
  const second = await create(QUESTION, { body: "Next", order: 2, options: options(), onlineTest: test.documentId });
  const otherQuestion = await create(QUESTION, { body: "Other", order: 1, options: options(), onlineTest: other.documentId });
  return { test, other, question, second, otherQuestion, passage, kp, student, makeTest };
}

/** Include component pivots, relation ordering, attempt markers and audit rows in refusal proofs. */
async function snapshot(host: Core.Strapi): Promise<string> {
  const tables = new Set<string>();
  for (const uid of [TEST, QUESTION, PASSAGE, ATTEMPT, ANSWER, KP, OPTION, "api::lms-event-log.lms-event-log"]) {
    const metadata = host.db.metadata.get(uid as UID.ContentType);
    tables.add(metadata.tableName);
    for (const attribute of Object.values(metadata.attributes)) {
      const join = (attribute as { joinTable?: { name: string } }).joinTable;
      if (join) tables.add(join.name);
    }
  }
  const result: Record<string, unknown> = {};
  for (const table of [...tables].sort()) {
    const values = await host.db.connection(table).select("*");
    result[table] = values.map((row: unknown) => JSON.stringify(row)).sort();
  }
  return JSON.stringify(result);
}

/** An existing domain refusal keeps its own code ahead of the freeze. */
const code = (expected: string) => (error: unknown) => {
  assert.ok(error instanceof Error);
  assert.match(error.message, new RegExp(`^${expected}:`));
  return true;
};

function barrier() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => { resolve = done; });
  return { promise, resolve };
}

bothEngines("persisted attempt definition freeze", async (dialect, t) => {
  const runtime = await bootLmsDomainRuntime("attempt_freeze", { dialect });
  try {
    let host = runtime.strapi;
    const f = await fixture(host);
    const write = (uid: string, row: Row, data: Data) => docs(host, uid).update({ documentId: row.documentId, data });

    await t.test("ordinary authoring, components and inverse relations work before the first attempt", async () => {
      await write(TEST, f.test, { durationSeconds: 1200 });
      await write(QUESTION, f.question, { body: "Edited", options: options().reverse(), answerMode: "SINGLE" });
      await write(PASSAGE, f.passage, { body: "Edited reading" });
      const stored = await query(host, QUESTION).findOne({ where: { id: f.question.id }, populate: { options: true } }) as Row;
      const option = (stored.options as Row[])[0];
      await query(host, OPTION).update({ where: { id: option.id }, data: { text: "edited option" } });
      await query(host, KP).updateRelations(f.kp.id, { questions: { set: [f.question.id] } });
      assert.equal((await query(host, TEST).findOne({ where: { id: f.test.id } }))?.durationSeconds, 1200);
    });

    await t.test("database attempt creation freezes every definition path and leaves refusals unchanged", async () => {
      await query(host, ATTEMPT).create({ data: { documentId: "freeze-db-attempt", studentTestKey: `${f.student.documentId}:${f.test.documentId}`,
        student: f.student.id, onlineTest: f.test.id, startedAt: new Date() } });
      const stored = await query(host, QUESTION).findOne({ where: { id: f.question.id }, populate: { options: true } }) as Row;
      const option = (stored.options as Row[])[0];
      const operations: [string, () => Promise<unknown>, ((error: unknown) => boolean)?][] = [
        ["duration", () => write(TEST, f.test, { durationSeconds: 600 })],
        ["type", () => write(TEST, f.test, { testType: "MODULE" }), code("LMS_IMMUTABLE_IDENTITY")],
        ["delivery mode", () => write(TEST, f.test, { deliveryMode: "OFFLINE" }), code("LMS_IMMUTABLE_IDENTITY")],
        ["question body", () => write(QUESTION, f.question, { body: "Changed" })],
        ["question order", () => write(QUESTION, f.question, { order: 3 })],
        ["option order", () => write(QUESTION, f.question, { options: [...stored.options as Row[]].reverse() })],
        ["option addition", () => write(QUESTION, f.question, { options: [...stored.options as Row[], { text: "three", isCorrect: false }] })],
        ["points", () => write(QUESTION, f.question, { points: 10 })],
        ["explanation", () => write(QUESTION, f.question, { explanation: "Changed" })],
        ["knowledge point removal", () => write(QUESTION, f.question, { knowledgePoints: [] })],
        ["passage removal", () => write(QUESTION, f.question, { passage: null })],
        ["new question", () => docs(host, QUESTION).create({ data: { body: "Added", options: options(), onlineTest: f.test.documentId } })],
        ["new passage", () => docs(host, PASSAGE).create({ data: { body: "Added", onlineTest: f.test.documentId } })],
        ["delete question", () => docs(host, QUESTION).delete({ documentId: f.second.documentId })],
        ["passage content", () => write(PASSAGE, f.passage, { body: "Changed" })],
        ["database question", () => query(host, QUESTION).update({ where: { id: f.question.id }, data: { points: 20 } })],
        ["database numeric-string parent", () => query(host, QUESTION).create({ data: { body: "Added", onlineTest: String(f.test.id) } })],
        ["bulk question", () => query(host, QUESTION).updateMany({ where: { id: f.question.id }, data: { points: 20 } })],
        ["bulk delete", () => query(host, QUESTION).deleteMany({ where: { id: f.second.id } })],
        ["bulk create", () => query(host, QUESTION).createMany({ data: [{ body: "Added", onlineTest: f.test.id }] }), code("LMS_BULK_WRITE_FORBIDDEN")],
        ["direct option", () => query(host, OPTION).update({ where: { id: option.id }, data: { text: "Changed" } })],
        ["bulk option", () => query(host, OPTION).updateMany({ where: { id: option.id }, data: { isCorrect: true } })],
        ["delete option", () => query(host, OPTION).delete({ where: { id: option.id } })],
        ["inverse KP", () => query(host, KP).updateRelations(f.kp.id, { questions: { set: [] } })],
        ["inverse question disconnect", () => query(host, TEST).updateRelations(f.test.id, { questions: { disconnect: [f.question.id] } })],
        ["inverse question attach", () => query(host, TEST).attachRelations(f.other.id, { questions: [f.question.id] })],
        ["inverse question replacement", () => write(TEST, f.test, { questions: [f.second.documentId] }), code("LMS_REQUIRED_RELATION")],
        ["delete all relations", () => query(host, QUESTION).deleteRelations(f.question.id)],
        ["move shared passage", () => query(host, PASSAGE).updateRelations(f.passage.id, { onlineTest: f.other.id })],
        ["attempt delete", () => query(host, ATTEMPT).delete({ where: { documentId: "freeze-db-attempt" } })],
      ];
      const attempt = await query(host, ATTEMPT).findOne({ where: { documentId: "freeze-db-attempt" } }) as Row;
      operations.push(["attempt disconnect", () => query(host, ATTEMPT).updateRelations(attempt.id, { onlineTest: { disconnect: [f.test.id] } }), code("LMS_IMMUTABLE_IDENTITY")]);
      for (const [name, operation, code] of operations) {
        const before = await snapshot(host);
        await assert.rejects(operation(), (error: unknown) => {
          try { return (code ?? frozen)(error); } catch { throw new Error(`${name}: ${error instanceof Error ? error.message : String(error)}`); }
        }, name);
        assert.equal(await snapshot(host), before, `${name} changed rows or events`);
      }
      // Frozen definitions remain usable by answers; answer writes must not be mistaken for inverse definition edits.
      await docs(host, ANSWER).create({ data: { attempt: attempt.documentId, question: f.question.documentId, selectedOptionIndices: [0] } });
      await write(TEST, f.other, { durationSeconds: 1800 });
      await write(QUESTION, f.otherQuestion, { body: "Still editable" });
    });

    await t.test("a shared passage freezes through a question even if its own test is still editable", async () => {
      const third = await f.makeTest("Third");
      const shared = await docs(host, PASSAGE).create({ data: { body: "Other reading", onlineTest: third.documentId } });
      // Database writes permit pre-existing cross-parent links; the freeze must protect their effective interpretation too.
      const q = await query(host, QUESTION).create({ data: { documentId: "shared-question", body: "Shared", onlineTest: f.other.id, passage: shared.id } }) as Row;
      await docs(host, ATTEMPT).create({ data: { student: f.student.documentId, onlineTest: f.other.documentId } });
      // Both old and new parents must be locked/refused on an inverse attempt to move a frozen question.
      const before = await snapshot(host);
      await assert.rejects(query(host, TEST).attachRelations(third.id, { questions: [q.id] }), frozen);
      await assert.rejects(query(host, PASSAGE).update({ where: { id: shared.id }, data: { body: "Changed" } }), frozen);
      assert.equal(await snapshot(host), before);
    });

    await t.test("a failed attempt rolls back its marker and leaves ordinary authoring available", async () => {
      const test = await f.makeTest("Rolled back start");
      const before = await snapshot(host);
      const unsubscribe = host.db.lifecycles.subscribe({ models: [ATTEMPT], afterCreate: async (event) => {
        if (event.params.data?.studentTestKey === `${f.student.documentId}:${test.documentId}`) throw new Error("ATTEMPT_ROLLBACK_PROBE");
      } });
      try {
        await assert.rejects(docs(host, ATTEMPT).create({ data: { student: f.student.documentId, onlineTest: test.documentId } }), /ATTEMPT_ROLLBACK_PROBE/);
      } finally { unsubscribe(); }
      assert.equal(await snapshot(host), before);
      await write(TEST, test, { durationSeconds: 300 });
      await assert.rejects(query(host, ATTEMPT).createMany({ data: [{ studentTestKey: `${f.student.documentId}:${test.documentId}`,
        student: f.student.id, onlineTest: test.id }] }), /LMS_BULK_WRITE_FORBIDDEN/);
      await write(TEST, test, { durationSeconds: 180 });
    });

    await t.test("attempt-first race refuses a waiting definition edit", async () => {
      const test = await f.makeTest("Attempt wins");
      const entered = barrier(), release = barrier();
      const subscriber = { models: [ATTEMPT], beforeCreate: async (event: { params: { data?: Data } }) => {
        if (event.params.data?.studentTestKey === `${f.student.documentId}:${test.documentId}`) {
          entered.resolve();
          await release.promise;
        }
      } };
      const unsubscribe = host.db.lifecycles.subscribe(subscriber);
      const start = docs(host, ATTEMPT).create({ data: { student: f.student.documentId, onlineTest: test.documentId } });
      try {
        await Promise.race([entered.promise, start.then(() => { throw new Error("Attempt did not reach the lock barrier"); })]);
        const edit = write(TEST, test, { durationSeconds: 60 });
        const refusal = assert.rejects(edit, frozen);
        release.resolve();
        await Promise.all([start, refusal]);
        assert.equal((await query(host, TEST).findOne({ where: { id: test.id } }))?.durationSeconds, 600);
      } finally { release.resolve(); unsubscribe(); }
    });

    await t.test("definition-first race commits authoring before the attempt freezes it", async () => {
      const test = await f.makeTest("Definition wins");
      const entered = barrier(), release = barrier();
      const subscriber = { models: [TEST], beforeUpdate: async (event: { params: { data?: Data } }) => {
        if (event.params.data?.durationSeconds === 240) { entered.resolve(); await release.promise; }
      } };
      const unsubscribe = host.db.lifecycles.subscribe(subscriber);
      const edit = write(TEST, test, { durationSeconds: 240 });
      try {
        await Promise.race([entered.promise, edit.then(() => { throw new Error("Definition did not reach the lock barrier"); })]);
        const start = docs(host, ATTEMPT).create({ data: { student: f.student.documentId, onlineTest: test.documentId } });
        release.resolve();
        await Promise.all([edit, start]);
        assert.equal((await query(host, TEST).findOne({ where: { id: test.id } }))?.durationSeconds, 240);
        await assert.rejects(write(TEST, test, { durationSeconds: 60 }), frozen);
      } finally { release.resolve(); unsubscribe(); }
    });

    await t.test("freeze survives a runtime restart without snapshot storage", async () => {
      host = await runtime.restart();
      const before = await snapshot(host);
      await assert.rejects(write(TEST, f.test, { durationSeconds: 60 }), frozen);
      await assert.rejects(query(host, OPTION).updateMany({ data: { text: "Changed after restart" } }), frozen);
      assert.equal(await snapshot(host), before);
    });
  } finally { await runtime.close(); }
});
