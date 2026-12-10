import { seedMemberships } from "./helpers/lms-membership-fixture";
import assert from "node:assert/strict";
import test from "node:test";
import type { UID } from "@strapi/strapi";
import { bootLmsEndpointRuntime } from "./helpers/lms-endpoint-runtime";
import { projectForCaller } from "../src/lms/scope/projection";
import { validateLmsValue } from "../src/lms/http/schemas";
import { ownTestState } from "../src/lms/attempts/start-save";

const USER = "api::idambox-user.idambox-user";
const CLASS = "api::lms-class.lms-class";
const MODULE = "api::lms-module.lms-module";
const TEST = "api::lms-online-test.lms-online-test";
const ATTEMPT = "api::lms-online-test-attempt.lms-online-test-attempt";
const ANSWER = "api::lms-online-test-answer.lms-online-test-answer";
const QUESTION = "api::lms-online-test-question.lms-online-test-question";
const ASSIGNMENT = "api::lms-online-test-assignment.lms-online-test-assignment";
type Row = { id: number; documentId: string; [key: string]: unknown };
const secrets = new Set(["isCorrect", "correctOptionIndices", "correctOptionTexts", "answerKey", "answerKeyConfirmedAt", "explanation", "score", "pointsAwarded"]);
function safe(value: unknown): void {
  if (!value || typeof value !== "object") return;
  for (const [key, nested] of Object.entries(value)) {
    assert.equal(secrets.has(key), false, `Leaked ${key}`);
    safe(nested);
  }
}

test("start and list constructors never inherit submitted or Tutor privileges", () => {
  const caller = "a".repeat(24);
  const decision = { branches: ["student", "tutor"] as const, callerDocumentId: caller, attemptSubmitted: true };
  const question = { documentId: "q".repeat(24), body: "Choose", explanation: "secret", options: [{ text: "one", isCorrect: true }], score: 9 };
  const source = { documentId: "t".repeat(24), questions: [question], answerKey: "secret", score: 7 };
  const player = projectForCaller("online-test-player", source, decision);
  safe(player);
  validateLmsValue({ $ref: "#/components/schemas/LmsOnlineTestSafe" }, player);
  const started = projectForCaller("online-test-start", { ...source, attemptStatus: "SUBMITTED", student: { documentId: "b".repeat(24) },
    answers: [{ ...question, correctOptionIndices: [0], correctOptionTexts: ["one"], isCorrect: true }] }, decision);
  safe(started);
  validateLmsValue({ $ref: "#/components/schemas/LmsStartOnlineTestAttemptResponse" }, { data: started });
});

test("own test state: SUBMITTED, then IN_PROGRESS, then MISSED only after a known endDate", () => {
  const cutoff = new Date("2026-11-27T00:00:00.000Z");
  const id = (c: string) => c.repeat(24);
  const test = (extra: Record<string, unknown> = {}) => ({ id: 1, documentId: id("t"), ...extra });
  const attempt = (extra: Record<string, unknown>) => ({ id: 2, documentId: id("a"), ...extra });
  assert.deepEqual(ownTestState(test(), [], cutoff), { state: "NOT_STARTED" });
  assert.deepEqual(ownTestState(test({ endDate: "2026-11-26T23:59:59.999Z" }), [], cutoff), { state: "MISSED" });
  assert.deepEqual(ownTestState(test({ endDate: cutoff.toISOString() }), [], cutoff), { state: "NOT_STARTED" }, "equality is not missed");
  assert.deepEqual(ownTestState(test({ endDate: "garbage" }), [], cutoff), { state: "NOT_STARTED" }, "unknown end is never missed");
  assert.deepEqual(ownTestState(test({ dueDate: "2020-01-01T00:00:00.000Z" }), [], cutoff), { state: "NOT_STARTED" }, "dueDate is not the window");
  const closed = test({ endDate: "2020-01-01T00:00:00.000Z" });
  assert.deepEqual(ownTestState(closed, [attempt({ attemptStatus: "IN_PROGRESS" })], cutoff), { state: "IN_PROGRESS", attemptId: id("a") }, "expired stays in progress");
  assert.deepEqual(ownTestState(closed, [attempt({ attemptStatus: "SUBMITTED", score: 60, submittedAt: new Date("2026-01-01T00:00:00Z") })], cutoff),
    { state: "SUBMITTED", attemptId: id("a"), score: 60, submittedAt: "2026-01-01T00:00:00.000Z" });
  assert.deepEqual(ownTestState(closed, [attempt({ attemptStatus: "SUBMITTED", score: null, submittedAt: null })], cutoff),
    { state: "SUBMITTED", attemptId: id("a"), score: null, submittedAt: null }, "missing score stays null");
  assert.deepEqual(ownTestState(closed, [attempt({ attemptStatus: "SUBMITTED", score: 140, submittedAt: "x" })], cutoff),
    { state: "SUBMITTED", attemptId: id("a"), score: null, submittedAt: null });
  for (const attempts of [[attempt({ attemptStatus: "SUBMITTED" }), attempt({ attemptStatus: "IN_PROGRESS" })], [attempt({ attemptStatus: "ABANDONED" })],
    [{ id: 3, documentId: "bad", attemptStatus: "SUBMITTED" }]]) {
    assert.throws(() => ownTestState(closed, attempts, cutoff), (error: { status?: number }) => error.status === 503, "corrupt rows fail closed");
  }
  for (const state of [{ state: "NOT_STARTED" }, { state: "MISSED" }, { state: "IN_PROGRESS", attemptId: id("a") },
    { state: "SUBMITTED", attemptId: id("a"), score: null, submittedAt: null }]) validateLmsValue({ $ref: "#/components/schemas/LmsOwnTestState" }, state);
  for (const state of [{ state: "SUBMITTED", attemptId: id("a") }, { state: "IN_PROGRESS" }, { state: "MISSED", attemptId: id("a") }, { state: "DONE" }]) {
    assert.throws(() => validateLmsValue({ $ref: "#/components/schemas/LmsOwnTestState" }, state));
  }
});

test("Student test listing and unique owned start/resume over HTTP", { timeout: 600_000 }, async (t) => {
  const runtime = await bootLmsEndpointRuntime("lms_attempt_start");
  try {
    const { strapi } = runtime;
    const query = (uid: string) => strapi.db.query(uid as UID.ContentType);
    const one = await query(USER).findOne({ where: { email: "lms.student.one@idambox.com" } }) as Row;
    const two = await query(USER).findOne({ where: { email: "lms.student.two@idambox.com" } }) as Row;
    const classA = await query(CLASS).findOne({ where: { className: "LMS Development Class A" } }) as Row;
    const classB = await query(CLASS).findOne({ where: { className: "LMS Development Class B" } }) as Row;
    const token = await runtime.token(await runtime.subjectFor("lms.student.one@idambox.com"), "lms");
    const other = await runtime.token(await runtime.subjectFor("lms.student.two@idambox.com"), "lms");
    const tutor = await runtime.token(await runtime.subjectFor("lms.tutor@idambox.com"), "lms");
    const wrongApp = await runtime.token(await runtime.subjectFor("lms.student.one@idambox.com"), "csrm");
    const moduleA = await strapi.documents(MODULE).create({ data: { title: "Player", orderIndex: 96, moduleType: "LESSON", lmsClass: classA.documentId } });
    const moduleB = await strapi.documents(MODULE).create({ data: { title: "Foreign player", orderIndex: 97, moduleType: "LESSON", lmsClass: classB.documentId } });
    const make = (title: string, extra = {}) => strapi.documents(TEST).create({ data: {
      title, testType: "MODULE", deliveryMode: "ONLINE", module: moduleA.documentId, durationSeconds: 60, ...extra,
    } });
    const timed = await make("Timed");
    const untimed = await make("Untimed", { durationSeconds: null });
    const foreign = await make("Foreign test", { module: moduleB.documentId });
    const offline = await make("Offline", { deliveryMode: "OFFLINE" });
    const question = await strapi.documents("api::lms-online-test-question.lms-online-test-question").create({ data: {
      onlineTest: timed.documentId, body: "Choose one", order: 1, points: 2, answerMode: "SINGLE", explanation: "Secret explanation",
      options: [{ text: "one", isCorrect: true }, { text: "two", isCorrect: false }],
    } });
    const classWithSubject = await query(CLASS).findOne({ where: { documentId: classA.documentId }, populate: { subjectLevel: true } }) as Row;
    const entrance = await strapi.documents(TEST).create({ data: { title: "Entrance", testType: "ENTRANCE", deliveryMode: "ONLINE",
      subjectLevel: (classWithSubject.subjectLevel as Row).documentId } });
    const assignment = await strapi.documents(ASSIGNMENT).create({ data: { student: one.documentId, onlineTest: entrance.documentId } });
    const request = (method: string, path: string, body?: unknown, bearer: string | null = token) => runtime.request(`/api/v1/lms/online_tests${path}`, {
      method, headers: { ...(bearer ? { authorization: `Bearer ${bearer}` } : {}), ...(body === undefined ? {} : { "content-type": "application/json" }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const start = (id: string, bearer = token) => request("POST", `/${id}/attempts`, { data: {} }, bearer);
    const read = async (path = "", bearer = token) => {
      const response = await request("GET", path, undefined, bearer);
      assert.equal(response.status, 200, await response.clone().text());
      const result = await response.json() as { data: Row[]; meta: { pagination: { total: number; pageCount: number } } };
      // Own state carries the caller's own released score; every other part of the row stays answer-free.
      safe(result.data.map(({ ownAttempt: _own, ...row }) => row));
      for (const row of result.data) assert.deepEqual(Object.keys(row.ownAttempt as object).filter(key => !["state", "attemptId", "score", "submittedAt"].includes(key)), []);
      validateLmsValue({ $ref: "#/components/schemas/LmsListOnlineTestsResponse" }, result);
      return result;
    };
    const snapshot = async () => {
      const result: Record<string, unknown> = {};
      for (const uid of Object.keys(strapi.contentTypes).filter(uid => uid.startsWith("api::lms-") || uid.includes("job") || uid === "plugin::upload.file")) {
        result[uid] = await query(uid).findMany({ populate: true, orderBy: { documentId: "asc" } });
      }
      return result;
    };
    let providerCalls = 0;
    const provider = strapi.plugin("upload").provider as Record<string, (...args: unknown[]) => Promise<unknown>>;
    for (const method of ["upload", "uploadStream", "delete", "getSignedUrl"]) {
      if (typeof provider[method] === "function") t.mock.method(provider, method, async () => { providerCalls++; throw new Error("Unexpected provider call"); });
    }
    const refused = async (send: () => Promise<Response>, statuses = [400, 403, 409]) => {
      const before = await snapshot();
      const response = await send();
      const body = await response.text();
      assert.ok(statuses.includes(response.status), `${response.status}: ${body}`);
      assert.equal(body.includes("Secret explanation"), false);
      assert.deepEqual(await snapshot(), before);
      assert.equal(providerCalls, 0);
    };

    await t.test("scope precedes count/page; completed foreign attempts cannot unlock answer hints", async () => {
      const before = await read();
      assert.equal(before.data.some(row => row.documentId === foreign.documentId), false);
      assert.ok(before.data.some(row => row.documentId === entrance.documentId));
      await strapi.documents(ATTEMPT).create({ data: { student: two.documentId, onlineTest: timed.documentId,
        attemptStatus: "SUBMITTED", attemptSource: "ONLINE", startedAt: new Date().toISOString(), submittedAt: new Date().toISOString(), score: 99 } });
      assert.deepEqual(await read(), before);
      const ids: string[] = [];
      for (let page = 1; page <= before.meta.pagination.total; page++) {
        const part = await read(`?pageSize=1&page=${page}`);
        assert.equal(part.meta.pagination.total, before.meta.pagination.total);
        ids.push(part.data[0].documentId);
      }
      assert.deepEqual(ids, before.data.map(row => row.documentId));
      assert.deepEqual(ids, [...ids].sort());
      assert.deepEqual((await read("?page=999")).data, []);
      assert.equal((await read("", tutor)).data.length, 0);
    });

    await t.test("own state per row: not started, missed after a known end, in progress, submitted; reads never write", async () => {
      const past = new Date(Date.now() - 86_400_000).toISOString(), future = new Date(Date.now() + 86_400_000).toISOString();
      const missed = await make("Closed unsat", { endDate: past, startDate: new Date(Date.now() - 172_800_000).toISOString() });
      const overdueOpen = await make("Overdue open", { dueDate: past, endDate: future });
      const closedOffline = await make("Closed offline", { deliveryMode: "OFFLINE", endDate: past });
      const sat = await make("Sat", { durationSeconds: null });
      const submittedAt = new Date().toISOString();
      const own = await strapi.documents(ATTEMPT).create({ data: { student: one.documentId, onlineTest: sat.documentId,
        attemptStatus: "SUBMITTED", attemptSource: "ONLINE", startedAt: submittedAt, submittedAt, score: 60 } });
      await strapi.documents(ATTEMPT).create({ data: { student: two.documentId, onlineTest: missed.documentId,
        attemptStatus: "SUBMITTED", attemptSource: "ONLINE", startedAt: submittedAt, submittedAt, score: 100 } });
      const before = await snapshot();
      const all = async (bearer = token) => {
        const rows: Row[] = [];
        for (let page = 1; ; page++) {
          const part = await read(`?pageSize=2&page=${page}`, bearer);
          rows.push(...part.data);
          if (page >= part.meta.pagination.pageCount) return rows;
        }
      };
      const rows = await all();
      const state = (id: string) => rows.find(row => row.documentId === id)?.ownAttempt;
      assert.deepEqual(state(missed.documentId), { state: "MISSED" }, "another Student's attempt is not mine");
      assert.deepEqual(state(overdueOpen.documentId), { state: "NOT_STARTED" }, "a passed due date with an open window is not missed");
      assert.deepEqual(state(closedOffline.documentId), { state: "MISSED" });
      assert.deepEqual(state(timed.documentId), { state: "NOT_STARTED" });
      assert.deepEqual(state(sat.documentId), { state: "SUBMITTED", attemptId: own.documentId, score: 60, submittedAt });
      assert.equal(rows.some(row => row.documentId === foreign.documentId), false);
      assert.deepEqual(await snapshot(), before, "listing writes nothing");
      const theirs = await all(other);
      const mine = theirs.find(row => row.documentId === sat.documentId)?.ownAttempt as Row | undefined;
      assert.notEqual(mine?.state, "SUBMITTED", "my submitted attempt is not theirs");
      const their = theirs.find(row => row.documentId === missed.documentId)?.ownAttempt as Row | undefined;
      if (their) assert.equal(their.score, 100);
    });

    let attemptId: string;
    await t.test("concurrent starts return one row; resume preserves server deadline and ordered safe definition", async () => {
      const responses = await Promise.all([start(timed.documentId), start(timed.documentId)]);
      const rows: Row[] = [];
      for (const response of responses) {
        assert.equal(response.status, 200, await response.clone().text());
        const result = await response.json() as { data: Row };
        safe(result);
        validateLmsValue({ $ref: "#/components/schemas/LmsStartOnlineTestAttemptResponse" }, result);
        rows.push(result.data);
      }
      assert.deepEqual(rows[0], rows[1]);
      attemptId = rows[0].documentId;
      assert.deepEqual((await read()).data.find(row => row.documentId === timed.documentId)?.ownAttempt, { state: "IN_PROGRESS", attemptId });
      assert.equal(await query(ATTEMPT).count({ where: { student: { documentId: one.documentId }, onlineTest: { documentId: timed.documentId } } }), 1);
      const stored = await query(ATTEMPT).findOne({ where: { documentId: attemptId }, populate: { student: true, onlineTest: true } }) as Row;
      assert.equal((stored.student as Row).documentId, one.documentId);
      assert.equal(stored.studentTestKey, `${one.documentId}:${timed.documentId}`);
      assert.equal(stored.attemptSource, "ONLINE");
      assert.ok(Math.abs(Date.now() - Date.parse(String(stored.startedAt))) < 30_000);
      const old = new Date(Date.now() - 120_000).toISOString();
      await strapi.documents(ATTEMPT).update({ documentId: attemptId, data: { startedAt: old } });
      const resumed = await start(timed.documentId);
      assert.equal(resumed.status, 200);
      const row = (await resumed.json() as { data: Row }).data;
      safe(row);
      assert.equal(row.documentId, attemptId);
      assert.equal(row.startedAt, old);
      assert.equal(row.elapsedSeconds, 60);
      await assert.rejects(strapi.documents(TEST).update({ documentId: timed.documentId, data: { durationSeconds: 120 } }), /LMS_DEFINITION_FROZEN/);
      await assert.rejects(strapi.documents("api::lms-online-test-question.lms-online-test-question").update({ documentId: question.documentId, data: { body: "Changed" } }), /LMS_DEFINITION_FROZEN/);
      const untimedStart = await start(untimed.documentId);
      assert.equal(untimedStart.status, 200);
      const untimedId = (await untimedStart.json() as { data: Row }).data.documentId;
      await strapi.documents(ATTEMPT).update({ documentId: untimedId, data: { startedAt: old } });
      const untimedResume = await start(untimed.documentId);
      assert.equal(untimedResume.status, 200);
      assert.ok(Number((await untimedResume.json() as { data: Row }).data.elapsedSeconds) >= 120);
    });

    await t.test("failed start rolls back its freeze marker and all rows", async () => {
      const target = await make("Rollback");
      const documents = strapi.documents(ATTEMPT);
      const create = documents.create.bind(documents);
      const fault = t.mock.method(documents, "create", async (...args: Parameters<typeof documents.create>) => {
        await create(...args);
        throw new Error("Injected start failure");
      });
      try { await refused(() => start(target.documentId), [500]); }
      finally { fault.mock.restore(); }
      assert.equal(await query(ATTEMPT).count({ where: { onlineTest: { documentId: target.documentId } } }), 0);
      await strapi.documents(TEST).update({ documentId: target.documentId, data: { durationSeconds: 120 } });
      assert.equal((await start(target.documentId)).status, 200);
    });

    await t.test("start versus definition update retains one frozen definition", async () => {
      const target = await make("Definition race");
      const [started, edited] = await Promise.allSettled([
        start(target.documentId),
        strapi.documents(TEST).update({ documentId: target.documentId, data: { durationSeconds: 120 } }),
      ]);
      if (started.status !== "fulfilled") throw started.reason;
      assert.equal(started.value.status, 200, await started.value.clone().text());
      const stored = await query(TEST).findOne({ where: { documentId: target.documentId } }) as Row;
      if (edited.status === "fulfilled") assert.equal(stored.durationSeconds, 120);
      else {
        assert.match(String(edited.reason), /LMS_DEFINITION_FROZEN/);
        assert.equal(stored.durationSeconds, 60);
      }
      assert.equal(await query(ATTEMPT).count({ where: { onlineTest: { documentId: target.documentId } } }), 1);
      await assert.rejects(strapi.documents(TEST).update({ documentId: target.documentId, data: { durationSeconds: 180 } }), /LMS_DEFINITION_FROZEN/);
    });

    await t.test("strict inputs, admission and Tutor-only access refuse without side effects", async () => {
      for (const data of [{ student: one.documentId }, { score: 100 }, { startedAt: new Date().toISOString() }, { elapsedSeconds: 0 }, { answers: [] }]) {
        await refused(() => request("POST", `/${timed.documentId}/attempts`, { data }));
      }
      for (const path of ["?page=0", "?pageSize=101", "?populate=*", "?page=1&page=2"]) await refused(() => request("GET", path));
      await refused(() => start(foreign.documentId));
      await refused(() => start(offline.documentId));
      await refused(() => start(timed.documentId, tutor));
      await refused(() => start(entrance.documentId, other));
      for (const bearer of [null, "invalid", wrongApp]) {
        await refused(() => request("POST", `/${timed.documentId}/attempts`, { data: {} }, bearer), [401, 403]);
        await refused(() => request("GET", "", undefined, bearer), [401, 403]);
      }
    });

    await t.test("save replaces same-test answers atomically with frozen option texts and server timing", async (saveTest) => {
      const target = await make("Save answers", { durationSeconds: null });
      const questions: { documentId: string }[] = [];
      for (let order = 1; order <= 2; order++) {
        questions.push(await strapi.documents(QUESTION).create({ data: {
          onlineTest: target.documentId, body: `Save question ${order}`, order, points: 1, answerMode: "MULTIPLE",
          explanation: "Secret explanation", options: [{ text: "first", isCorrect: true }, { text: "second", isCorrect: true }, { text: "third", isCorrect: false }],
        } }));
      }
      const started = await start(target.documentId);
      assert.equal(started.status, 200, await started.clone().text());
      const id = (await started.json() as { data: Row }).data.documentId;
      const originalStartedAt = new Date(Date.now() - 120_000).toISOString();
      await strapi.documents(ATTEMPT).update({ documentId: id, data: { startedAt: originalStartedAt } });
      const save = (answers: unknown, testId = target.documentId, attempt = id, bearer = token) =>
        request("PUT", `/${testId}/attempts/${attempt}`, { data: { answers } }, bearer);
      const selection = (index: number, indices = [2, 0]) => ({ questionId: questions[index].documentId, selectedOptionIndices: indices });
      const stored = () => query(ATTEMPT).findOne({ where: { documentId: id }, populate: { answers: { populate: { question: true } } } }) as Promise<Row>;
      const accepted = async (response: Response) => {
        assert.equal(response.status, 200, await response.clone().text());
        const result = await response.json() as { data: Row };
        safe(result);
        validateLmsValue({ $ref: "#/components/schemas/LmsSaveOnlineTestAttemptResponse" }, result);
        assert.equal(result.data.documentId, id);
        assert.equal(result.data.startedAt, originalStartedAt);
        assert.ok(Number(result.data.elapsedSeconds) >= 120);
        return result.data;
      };
      const saved = await accepted(await save([selection(0)]));
      const answer = (saved.answers as Row[])[0];
      assert.deepEqual(answer.selectedOptionIndices, [2, 0]);
      assert.deepEqual(answer.selectedOptionTexts, ["third", "first"]);
      assert.equal((answer.question as Row).documentId, questions[0].documentId);
      assert.ok(Math.abs(Date.now() - Date.parse(String((await stored()).lastResumedAt))) < 30_000);
      await accepted(await save([selection(1, [1])]));
      assert.deepEqual(((await stored()).answers as Row[]).map(row => (row.question as Row).documentId), [questions[1].documentId]);

      await saveTest.test("invalid answers, forged server fields and foreign identities leave every row unchanged", async () => {
        for (const answers of [
          [selection(0), selection(0)], [selection(0), selection(1, [3])], [selection(0, [-1])],
          [selection(0, [0, 0])], [selection(0, [0.5])], [{ questionId: question.documentId, selectedOptionIndices: [0] }],
          [{ ...selection(0), selectedOptionTexts: ["forged"] }], [{ ...selection(0), isCorrect: true }],
        ]) await refused(() => save(answers));
        for (const field of ["student", "onlineTest", "score", "elapsedSeconds", "startedAt", "lastResumedAt"]) {
          await refused(() => request("PUT", `/${target.documentId}/attempts/${id}`, { data: { answers: [], [field]: 0 } }));
        }
        await refused(() => save([], timed.documentId));
        await refused(() => save([], target.documentId, "z".repeat(24)));
        await refused(() => save([], target.documentId, id, other));
        await refused(() => save([], target.documentId, id, tutor));
        for (const bearer of [null, "invalid", wrongApp]) {
          await refused(() => request("PUT", `/${target.documentId}/attempts/${id}`, { data: { answers: [] } }, bearer), [401, 403]);
        }
        await refused(() => request("PUT", `/${target.documentId}/attempts/${id}?populate=*`, { data: { answers: [] } }));
      });

      await saveTest.test("a failure after replacement creation rolls back deletions, partial answers and timing", async () => {
        const documents = strapi.documents(ANSWER);
        const create = documents.create.bind(documents);
        let calls = 0;
        const fault = saveTest.mock.method(documents, "create", async (...args: Parameters<typeof documents.create>) => {
          const row = await create(...args);
          if (++calls === 2) throw new Error("Injected save failure");
          return row;
        });
        try { await refused(() => save([selection(0), selection(1)]), [500]); }
        finally { fault.mock.restore(); }
        assert.equal(calls, 2);
      });

      await saveTest.test("save/start and concurrent replacements retain a complete answer set and frozen definition", async () => {
        const [saved, resumed, edited] = await Promise.allSettled([
          save([selection(0), selection(1)]), start(target.documentId),
          strapi.documents(QUESTION).update({ documentId: questions[0].documentId, data: { options: [{ text: "changed", isCorrect: true }] } }),
        ]);
        if (saved.status !== "fulfilled") throw saved.reason;
        await accepted(saved.value);
        if (resumed.status !== "fulfilled") throw resumed.reason;
        assert.equal(resumed.value.status, 200, await resumed.value.clone().text());
        assert.equal(edited.status, "rejected");
        if (edited.status === "rejected") assert.match(String(edited.reason), /LMS_DEFINITION_FROZEN/);
        for (const response of await Promise.all([save([selection(0)]), save([selection(1)])])) await accepted(response);
        assert.equal(((await stored()).answers as Row[]).length, 1);
        await accepted(await save([]));
        assert.deepEqual((await stored()).answers, []);
      });

      await saveTest.test("expired timed saves preserve last accepted answers; server elapsed is capped", async () => {
        // The first fixture attempt is already past its original deadline.
        await refused(() => save([{ questionId: question.documentId, selectedOptionIndices: [0] }], timed.documentId, attemptId!), [409]);
        await strapi.documents(ATTEMPT).update({ documentId: attemptId!, data: { startedAt: new Date(Date.now() - 10_000).toISOString() } });
        const response = await save([{ questionId: question.documentId, selectedOptionIndices: [1] }], timed.documentId, attemptId!);
        assert.equal(response.status, 200, await response.clone().text());
        const result = await response.json() as { data: Row };
        validateLmsValue({ $ref: "#/components/schemas/LmsSaveOnlineTestAttemptResponse" }, result);
        safe(result);
        assert.ok(Number(result.data.elapsedSeconds) >= 10 && Number(result.data.elapsedSeconds) <= 60);
        await strapi.documents(ATTEMPT).update({ documentId: attemptId!, data: { startedAt: new Date(Date.now() - 120_000).toISOString() } });
        await refused(() => save([], timed.documentId, attemptId!), [409]);
        await strapi.documents(ATTEMPT).update({ documentId: id, data: { attemptStatus: "SUBMITTED", submittedAt: new Date().toISOString() } });
        await refused(() => save([]));
        await refused(() => save([selection(0)]));
      });
    });

    await t.test("submitted attempts never retake; membership and assignment revocation apply on resume", async () => {
      await strapi.documents(ATTEMPT).update({ documentId: attemptId!, data: { attemptStatus: "SUBMITTED", submittedAt: new Date().toISOString() } });
      await refused(() => start(timed.documentId), [409]);
      const listed = (await read()).data.find(row => row.documentId === timed.documentId)?.ownAttempt as Row;
      assert.equal(listed.state, "SUBMITTED");
      assert.equal(listed.attemptId, attemptId!);
      const first = await start(entrance.documentId);
      assert.equal(first.status, 200);
      const entranceAttempt = (await first.json() as { data: Row }).data.documentId;
      // Disposable database fixture: the revocation workflow belongs to a later phase.
      const metadata = strapi.db.metadata.get(ASSIGNMENT);
      const revokedColumn = (metadata.attributes.revokedAt as { columnName: string }).columnName;
      const beforeEntrance = await query(ATTEMPT).findOne({ where: { documentId: entranceAttempt }, populate: true });
      const [entranceSave] = await Promise.all([
        request("PUT", `/${entrance.documentId}/attempts/${entranceAttempt}`, { data: { answers: [] } }),
        strapi.db.connection(metadata.tableName).where({ id: assignment.id }).update({ [revokedColumn]: new Date() }),
      ]);
      assert.ok([200, 403].includes(entranceSave.status), await entranceSave.clone().text());
      if (entranceSave.status === 403) assert.deepEqual(await query(ATTEMPT).findOne({ where: { documentId: entranceAttempt }, populate: true }), beforeEntrance);
      await refused(() => start(entrance.documentId));
      await refused(() => request("PUT", `/${entrance.documentId}/attempts/${entranceAttempt}`, { data: { answers: [] } }));
      assert.equal((await read()).data.some(row => row.documentId === entrance.documentId), false);
      const untimedAttempt = await query(ATTEMPT).findOne({ where: { onlineTest: { documentId: untimed.documentId }, student: { documentId: one.documentId } } }) as Row;
      const beforeMembership = await query(ATTEMPT).findOne({ where: { documentId: untimedAttempt.documentId }, populate: true });
      const [membershipSave] = await Promise.all([
        request("PUT", `/${untimed.documentId}/attempts/${untimedAttempt.documentId}`, { data: { answers: [] } }),
        seedMemberships(strapi, () => strapi.documents(CLASS).update({ documentId: classA.documentId, data: { students: { disconnect: [one.documentId] } } })),
      ]);
      assert.ok([200, 403].includes(membershipSave.status), await membershipSave.clone().text());
      if (membershipSave.status === 403) assert.deepEqual(await query(ATTEMPT).findOne({ where: { documentId: untimedAttempt.documentId }, populate: true }), beforeMembership);
      await refused(() => start(untimed.documentId));
      await refused(() => request("PUT", `/${untimed.documentId}/attempts/${untimedAttempt.documentId}`, { data: { answers: [] } }));
      assert.equal((await read()).data.some(row => row.documentId === timed.documentId), false);
    });
    assert.equal(providerCalls, 0);
  } finally { await runtime.close(); }
});
