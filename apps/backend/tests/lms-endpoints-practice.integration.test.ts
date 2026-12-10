import { seedMemberships } from "./helpers/lms-membership-fixture";
import assert from "node:assert/strict";
import test from "node:test";
import type { UID } from "@strapi/strapi";
import { bootLmsEndpointRuntime } from "./helpers/lms-endpoint-runtime";
import { postgresGateConfigured } from "./helpers/lms-disposable-database";
import { filterWrongAnswers, duePracticeItems } from "../src/lms/practice/operations";
import { LMS_SCHEMAS, validateLmsValue } from "../src/lms/http/schemas";

// A nested runtime saves the fetch it finds and restores it on close; give it the real one, not the outer guard.
const moduleFetch = globalThis.fetch;

const USER = "api::idambox-user.idambox-user";
const CLASS = "api::lms-class.lms-class";
const MODULE = "api::lms-module.lms-module";
const TEST = "api::lms-online-test.lms-online-test";
const QUESTION = "api::lms-online-test-question.lms-online-test-question";
const SET = "api::lms-question-set.lms-question-set";
const ITEM = "api::lms-question-set-item.lms-question-set-item";
const PRACTICE_ATTEMPT = "api::lms-question-attempt.lms-question-attempt";
type Row = { id: number; documentId: string; items: Row[]; question: Row; [key: string]: unknown };
type Result = { data: Row[]; meta: { pagination: { total: number; pageCount: number } } };

const fixtureId = (value: string) => value.padEnd(24, "0");

test("source mistake fixtures retain only explicitly wrong answers with a question", () => {
  const answers = [
    { id: 1, documentId: fixtureId("a1"), isCorrect: false, question: { documentId: fixtureId("q1") } },
    { id: 2, documentId: fixtureId("a2"), isCorrect: true, question: { documentId: fixtureId("q2") } },
    { id: 3, documentId: fixtureId("a3"), isCorrect: false, question: { documentId: fixtureId("q3") } },
    { id: 4, documentId: fixtureId("a4"), isCorrect: false, question: null },
    { id: 5, documentId: fixtureId("a5"), isCorrect: null, question: { documentId: fixtureId("q5") } },
  ];
  assert.deepEqual(filterWrongAnswers(answers).map(row => row.documentId), [fixtureId("a1"), fixtureId("a3")]);
  assert.deepEqual(filterWrongAnswers([]), []);
});

test("source due fixtures retain null and elapsed reviews, with deterministic ties and no mutation", () => {
  const rows = [
    { id: 1, documentId: fixtureId("future"), nextReviewAt: "2026-07-01T00:00:00.000Z" },
    { id: 2, documentId: fixtureId("due2"), order: 1, nextReviewAt: "2026-06-01T00:00:00.000Z" },
    { id: 3, documentId: fixtureId("null"), nextReviewAt: null },
    { id: 4, documentId: fixtureId("due1"), order: 1, nextReviewAt: "2026-06-01T00:00:00.000Z" },
    { id: 5, documentId: fixtureId("invalid"), nextReviewAt: "invalid" },
  ];
  const before = structuredClone(rows);
  assert.deepEqual(duePracticeItems(rows, Date.parse("2026-06-01T00:00:00.000Z")).map(row => row.documentId),
    [fixtureId("null"), fixtureId("due1"), fixtureId("due2")]);
  assert.deepEqual(duePracticeItems([], Date.now()), []);
  assert.deepEqual(rows, before);
});

test("practice HTTP materialises owned mistakes and reads scoped due items", { timeout: 600_000 }, async (t) => {
  const runtime = await bootLmsEndpointRuntime("lms_practice_http");
  let restarted: Awaited<ReturnType<typeof bootLmsEndpointRuntime>> | undefined;
  try {
    const { strapi } = runtime;
    const query = (uid: string) => strapi.db.query(uid as UID.ContentType);
    const token = await runtime.token(await runtime.subjectFor("lms.student.one@idambox.com"), "lms");
    const other = await runtime.token(await runtime.subjectFor("lms.student.two@idambox.com"), "lms");
    const tutor = await runtime.token(await runtime.subjectFor("lms.tutor@idambox.com"), "lms");
    const wrongApp = await runtime.token(await runtime.subjectFor("lms.student.one@idambox.com"), "csrm");
    const owner = await query(USER).findOne({ where: { email: "lms.student.one@idambox.com" } }) as Row;
    const foreign = await query(USER).findOne({ where: { email: "lms.student.two@idambox.com" } }) as Row;
    const lmsClass = await query(CLASS).findOne({ where: { className: "LMS Development Class A" }, populate: { subjectLevel: { populate: { subject: true } } } }) as Row;
    const subjectLevel = lmsClass.subjectLevel as Row;
    const subjectId = (subjectLevel.subject as Row).documentId;
    const request = (method: string, path: string, data?: unknown, bearer = token) => runtime.request(`/api/v1/lms/${path}`, {
      method, headers: { authorization: `Bearer ${bearer}`, ...(data === undefined ? {} : { "content-type": "application/json" }) },
      ...(data === undefined ? {} : { body: JSON.stringify({ data }) }),
    });
    const materialize = (attemptId: string, bearer = token) => request("POST", "question_sets/materialize", { attemptId }, bearer);
    const module = await strapi.documents(MODULE).create({ data: { title: "Practice", orderIndex: 99, moduleType: "LESSON", lmsClass: lmsClass.documentId } });
    const target = await strapi.documents(TEST).create({ data: { title: "Practice mistakes", testType: "MODULE", deliveryMode: "ONLINE", module: module.documentId } });
    const questions: { documentId: string }[] = [];
    for (let order = 1; order <= 3; order++) questions.push(await strapi.documents(QUESTION).create({ data: {
      onlineTest: target.documentId, body: `Practice question ${order}`, order, points: 1, answerMode: "SINGLE", explanation: "Private explanation",
      options: [{ text: "right", isCorrect: true }, { text: "wrong", isCorrect: false }],
    } }));
    const started = await request("POST", `online_tests/${target.documentId}/attempts`, {});
    assert.equal(started.status, 200, await started.clone().text());
    const attemptId = (await started.json() as { data: Row }).data.documentId;
    const snapshot = async () => {
      const rows: Record<string, unknown> = {};
      for (const uid of Object.keys(strapi.contentTypes).filter(uid => uid.startsWith("api::lms-") || uid === USER || uid.includes("job") || uid === "plugin::upload.file")) {
        rows[uid] = await query(uid).findMany({ populate: true, orderBy: { documentId: "asc" } });
      }
      return rows;
    };
    let providerCalls = 0;
    const provider = strapi.plugin("upload").provider as Record<string, (...args: unknown[]) => Promise<unknown>>;
    for (const method of ["upload", "uploadStream", "delete", "getSignedUrl"]) if (typeof provider[method] === "function") {
      t.mock.method(provider, method, async () => { providerCalls++; throw new Error("Unexpected provider call"); });
    }
    const refused = async (send: () => Promise<Response>) => {
      const before = await snapshot();
      const response = await send();
      assert.ok([400, 403].includes(response.status), `${response.status}: ${await response.text()}`);
      assert.deepEqual(await snapshot(), before);
      assert.equal(providerCalls, 0);
    };
    await t.test("in-progress attempt refuses without side effects", () => refused(() => materialize(attemptId)));
    const saved = await request("PUT", `online_tests/${target.documentId}/attempts/${attemptId}`, {
      answers: questions.slice(0, 3).map((q, index) => ({ questionId: q.documentId, selectedOptionIndices: [index === 0 ? 0 : 1] })),
    });
    assert.equal(saved.status, 200, await saved.clone().text());
    const submitted = await request("POST", `online_tests/${target.documentId}/attempts/${attemptId}/submit`, {});
    assert.equal(submitted.status, 200, await submitted.clone().text());
    await t.test("foreign attempt, wrong role and cross-application token refuse without side effects", async () => {
      for (const bearer of [other, tutor, wrongApp]) await refused(() => materialize(attemptId, bearer));
      await refused(() => request("POST", "question_sets/materialize", { attemptId, owner: foreign.documentId }));
      for (const path of ["question_sets", `practice/${subjectId}`]) {
        await refused(() => request("GET", path, undefined, wrongApp));
        const empty = await request("GET", path, undefined, tutor);
        assert.equal(empty.status, 200, "Tutor also has the Student birthright, with no owned sets");
        assert.deepEqual((await empty.json() as Result).data, []);
      }
    });
    await t.test("a Tutor role alone cannot supply the missing Student practice grant", async () => {
      const role = await query("api::role.role").findOne({ where: { name: "Student", application: { slug: "lms" } }, populate: { functions: true } }) as Row;
      const practice = (role.functions as Row[]).find(row => row.name === "Practice");
      assert.ok(practice);
      await strapi.documents("api::role.role").update({ documentId: role.documentId, data: { functions: { disconnect: [practice.documentId] } } });
      try {
        await refused(() => materialize(attemptId, tutor));
        for (const path of ["question_sets", `practice/${subjectId}`]) await refused(() => request("GET", path, undefined, tutor));
      } finally {
        await strapi.documents("api::role.role").update({ documentId: role.documentId, data: { functions: { connect: [practice.documentId] } } });
      }
    });
    await t.test("submit already added the stored mistakes (item 6); reads never materialise or write", async () => {
      const before = await snapshot();
      const sets = await request("GET", "question_sets");
      assert.equal(sets.status, 200, await sets.clone().text());
      const owned = (await sets.json() as Result).data;
      assert.equal(owned.length, 1);
      assert.deepEqual(owned[0].items.map(item => item.question.documentId).sort(), questions.slice(1, 3).map(q => q.documentId).sort());
      const empty = await request("GET", `practice/${"z".repeat(24)}`);
      assert.equal(empty.status, 200, await empty.clone().text());
      const result = await empty.json() as Result;
      assert.deepEqual(result.data, []);
      assert.equal(result.meta.pagination.total, 0);
      assert.deepEqual(await snapshot(), before);
    });
    let setId = "";
    await t.test("concurrent materialisation returns the same set and only server-graded mistakes", async () => {
      const responses = await Promise.all(Array.from({ length: 4 }, () => materialize(attemptId)));
      for (const response of responses) {
        assert.equal(response.status, 200, await response.clone().text());
        const result = await response.json() as { data: Row };
        validateLmsValue(LMS_SCHEMAS.LmsQuestionSetSafe, result.data);
        setId ||= result.data.documentId;
        assert.equal(result.data.documentId, setId);
        assert.deepEqual(result.data.items.map(item => item.question.documentId).sort(), questions.slice(1, 3).map(q => q.documentId).sort());
        const text = JSON.stringify(result);
        for (const secret of ["isCorrect", "explanation", "setKey", "itemKey", "sourceAnswer", "selectedOption"]) assert.equal(text.includes(secret), false, secret);
      }
      assert.equal(await query(SET).count({ where: { owner: { documentId: owner.documentId } } }), 1);
      assert.equal(await query(ITEM).count({ where: { questionSet: { documentId: setId } } }), 2);
      const before = await snapshot();
      assert.equal((await materialize(attemptId)).status, 200);
      assert.deepEqual(await snapshot(), before, "retry preserves mastery and source state");
    });
    let attemptEvents = 0;
    strapi.eventHub.on("entry.create", async (event: { uid?: string }) => { if (event.uid === PRACTICE_ATTEMPT) attemptEvents++; });
    // Document events reload entries after commit; wait for those database reads before counting emissions.
    const settleEvents = async () => {
      const pool = strapi.db.connection.client.pool;
      const deadline = Date.now() + 5_000;
      let idle = 0;
      while (idle < 3 && Date.now() < deadline) {
        await new Promise(resolve => setTimeout(resolve, 25));
        idle = pool.numUsed() === 0 && pool.numPendingAcquires() === 0 ? idle + 1 : 0;
      }
      assert.equal(idle, 3, "document event reads settled");
    };
    let retryBody: Record<string, unknown> = {};
    let retryResult: unknown;
    await t.test("practice create derives correctness and retry returns one persisted effect", async () => {
      const item = await query(ITEM).findOne({ where: { questionSet: { documentId: setId } }, populate: { question: true } }) as Row;
      const data = { questionSetId: setId, itemId: item.documentId, questionId: item.question.documentId,
        selectedOptionIndices: [0], requestId: "first-practice" };
      retryBody = data;
      const path = `practice/${subjectId}/attempts`;
      const created = await request("POST", path, data);
      assert.equal(created.status, 200, await created.clone().text());
      const result = await created.json() as { data: Row };
      retryResult = result;
      validateLmsValue(LMS_SCHEMAS.LmsCreatePracticeAttemptResponse, result);
      assert.equal(result.data.isCorrect, true);
      assert.deepEqual(result.data.selectedOptionIndices, [0]);
      assert.deepEqual(result.data.selectedOptionTexts, ["right"]);
      // lms-phase-15-response-shapes: the explanation comes back only with the Student's own stored answer.
      assert.equal(result.data.explanation, "Private explanation");
      assert.equal(JSON.stringify(result).includes("request"), false);
      await settleEvents();
      assert.equal(attemptEvents, 1);
      const state = await snapshot();
      const retried = await request("POST", path, data);
      assert.equal(retried.status, 200, await retried.clone().text());
      assert.deepEqual(await retried.json(), result);
      await settleEvents();
      assert.equal(attemptEvents, 1);
      assert.deepEqual(await snapshot(), state);
      assert.equal(await query(PRACTICE_ATTEMPT).count({}), 1);
      const mastered = await query(ITEM).findOne({ where: { documentId: item.documentId } });
      assert.equal(mastered.masteryStreak, 1);
      assert.equal(Date.parse(mastered.nextReviewAt) - Date.parse(String(result.data.attemptedAt)), 7 * 86_400_000);
    });
    await t.test("changed replays conflict without changing attempts, points, mastery or events", async () => {
      const before = await snapshot();
      for (const changed of [{ selectedOptionIndices: [1] }, { selectedOptionIndices: [] }]) {
        const response = await request("POST", `practice/${subjectId}/attempts`, { ...retryBody, ...changed });
        assert.equal(response.status, 409, await response.clone().text());
        assert.deepEqual(await snapshot(), before);
      }
      const otherItem = await query(ITEM).findOne({ where: { questionSet: { documentId: setId }, documentId: { $ne: retryBody.itemId } }, populate: { question: true } }) as Row;
      const changedQuestion = await request("POST", `practice/${subjectId}/attempts`, {
        ...retryBody, itemId: otherItem.documentId, questionId: otherItem.question.documentId,
      });
      assert.equal(changedQuestion.status, 409, await changedQuestion.clone().text());
      assert.deepEqual(await snapshot(), before);
    });
    await t.test("concurrent identical HTTP attempts create one row and one mastery effect", async () => {
      const itemId = retryBody.itemId;
      const before = await query(ITEM).findOne({ where: { documentId: itemId } });
      await settleEvents();
      const eventsBefore = attemptEvents;
      const count = await query(PRACTICE_ATTEMPT).count({});
      const responses = await Promise.all(Array.from({ length: 4 }, () => request("POST", `practice/${subjectId}/attempts`, {
        ...retryBody, requestId: "concurrent-practice",
      })));
      const results: unknown[] = [];
      for (const response of responses) {
        assert.equal(response.status, 200, await response.clone().text());
        results.push(await response.json());
      }
      for (const result of results) assert.deepEqual(result, results[0]);
      assert.equal(await query(PRACTICE_ATTEMPT).count({}), count + 1);
      const after = await query(ITEM).findOne({ where: { documentId: itemId } });
      assert.equal(after.masteryStreak, before.masteryStreak + 1);
      assert.ok(after.resolvedAt);
      await settleEvents();
      assert.equal(attemptEvents, eventsBefore + 1);
      const state = await snapshot();
      assert.equal((await request("POST", `practice/${subjectId}/attempts`, { ...retryBody, requestId: "concurrent-practice" })).status, 200);
      await settleEvents();
      assert.equal(attemptEvents, eventsBefore + 1);
      assert.deepEqual(await snapshot(), state);
    });
    await t.test("mastery failure rolls back the attempt and all domain effects, and permits retry", async () => {
      await settleEvents();
      const eventsBefore = attemptEvents;
      let fail = true;
      strapi.db.lifecycles.subscribe({ models: [ITEM], beforeUpdate: () => { if (fail) throw new Error("Injected practice mastery failure"); } });
      const before = await snapshot();
      try {
        const response = await request("POST", `practice/${subjectId}/attempts`, { ...retryBody, requestId: "rollback-practice" });
        assert.equal(response.status, 500, await response.clone().text());
      } finally { fail = false; }
      await settleEvents();
      assert.equal(attemptEvents, eventsBefore);
      assert.deepEqual(await snapshot(), before);
      const response = await request("POST", `practice/${subjectId}/attempts`, { ...retryBody, requestId: "rollback-practice" });
      assert.equal(response.status, 200, await response.clone().text());
    });
    await t.test("correct answers progress through all review intervals and wrong answers reset mastery", async () => {
      const item = await query(ITEM).findOne({ where: { questionSet: { documentId: setId }, documentId: { $ne: retryBody.itemId } }, populate: { question: true } }) as Row;
      const data = { questionSetId: setId, itemId: item.documentId, questionId: item.question.documentId, selectedOptionIndices: [0] };
      let resolvedAt: unknown;
      for (const [index, days] of [7, 14, 30, 60, 90, 90].entries()) {
        const response = await request("POST", `practice/${subjectId}/attempts`, { ...data, requestId: `progress-${index}` });
        assert.equal(response.status, 200, await response.clone().text());
        const result = await response.json() as { data: Row };
        const state = await query(ITEM).findOne({ where: { documentId: item.documentId } });
        assert.equal(state.masteryStreak, index + 1);
        assert.equal(Date.parse(state.nextReviewAt) - Date.parse(String(result.data.attemptedAt)), days * 86_400_000);
        if (index === 0) assert.equal(state.resolvedAt, null);
        else {
          resolvedAt ??= state.resolvedAt;
          assert.ok(resolvedAt);
          assert.equal(state.resolvedAt, resolvedAt);
        }
      }
      const response = await request("POST", `practice/${subjectId}/attempts`, { ...data, requestId: "progress-wrong", selectedOptionIndices: [1] });
      assert.equal(response.status, 200, await response.clone().text());
      const wrong = await response.json() as { data: Row };
      assert.equal(wrong.data.isCorrect, false);
      assert.equal(wrong.data.explanation, "Private explanation");
      const reset = await query(ITEM).findOne({ where: { documentId: item.documentId } });
      assert.equal(reset.masteryStreak, 0);
      assert.equal(reset.resolvedAt, null);
      assert.equal(new Date(reset.nextReviewAt).toISOString(), wrong.data.attemptedAt);
    });
    await t.test("foreign sets, mismatched items/questions/subjects, forged fields and invalid request identifiers have no effects", async () => {
      const foreignSet = await strapi.documents(SET).create({ data: { owner: foreign.documentId, subjectLevel: subjectLevel.documentId, name: "Private practice" } });
      const foreignItem = await strapi.documents(ITEM).create({ data: { questionSet: foreignSet.documentId, question: retryBody.questionId as string } });
      const different = await query("api::lms-subject-level.lms-subject-level").findOne({ where: { subject: { documentId: { $ne: subjectId } } }, populate: { subject: true } }) as Row;
      const badChainSet = await strapi.documents(SET).create({ data: { owner: owner.documentId, subjectLevel: different.documentId, name: "Mismatched practice" } });
      const badChainItem = await strapi.documents(ITEM).create({ data: { questionSet: badChainSet.documentId, question: retryBody.questionId as string } });
      const path = `practice/${subjectId}/attempts`;
      for (const changed of [
        { questionSetId: foreignSet.documentId, itemId: foreignItem.documentId },
        { itemId: foreignItem.documentId }, { questionId: questions[0].documentId },
        { owner: foreign.documentId }, { student: foreign.documentId }, { isCorrect: false },
        { requestKey: "a".repeat(64) }, { attemptedAt: "2020-01-01T00:00:00.000Z" },
        { selectedOptionIndices: [99] }, { selectedOptionIndices: [0, 0] },
        { requestId: "" }, { requestId: "a".repeat(129) }, { requestId: "bad id" }, { requestId: "é" },
      ]) await refused(() => request("POST", path, { ...retryBody, requestId: "refused-practice", ...changed }));
      await refused(() => request("POST", `practice/${(different.subject as Row).documentId}/attempts`, retryBody));
      await refused(() => request("POST", `practice/${(different.subject as Row).documentId}/attempts`, {
        ...retryBody, requestId: "bad-chain", questionSetId: badChainSet.documentId, itemId: badChainItem.documentId,
      }));
      await strapi.documents(ITEM).delete({ documentId: badChainItem.documentId });
      await strapi.documents(SET).delete({ documentId: badChainSet.documentId });
      await strapi.documents(ITEM).delete({ documentId: foreignItem.documentId });
      await strapi.documents(SET).delete({ documentId: foreignSet.documentId });
      for (const bearer of [other, wrongApp]) await refused(() => request("POST", path, retryBody, bearer));
      const role = await query("api::role.role").findOne({ where: { name: "Student", application: { slug: "lms" } }, populate: { functions: true } }) as Row;
      const practice = (role.functions as Row[]).find(row => row.name === "Practice")!;
      await strapi.documents("api::role.role").update({ documentId: role.documentId, data: { functions: { disconnect: [practice.documentId] } } });
      try { await refused(() => request("POST", path, retryBody, tutor)); }
      finally { await strapi.documents("api::role.role").update({ documentId: role.documentId, data: { functions: { connect: [practice.documentId] } } }); }
    });
    await t.test("scope and parent agreement precede pagination; due ordering and reads are stable", async () => {
      const items = await query(ITEM).findMany({ where: { questionSet: { documentId: setId } }, orderBy: { documentId: "asc" } }) as Row[];
      await strapi.documents(ITEM).update({ documentId: items[0].documentId, data: { nextReviewAt: "2020-01-02T00:00:00.000Z", order: 2 } });
      await strapi.documents(ITEM).update({ documentId: items[1].documentId, data: { nextReviewAt: "2020-01-01T00:00:00.000Z", order: 1 } });
      const foreignSet = await strapi.documents(SET).create({ data: { owner: foreign.documentId, subjectLevel: subjectLevel.documentId, name: "Foreign set" } });
      await strapi.documents(ITEM).create({ data: { questionSet: foreignSet.documentId, question: questions[1].documentId } });
      const different = await query("api::lms-subject-level.lms-subject-level").findOne({ where: { subject: { documentId: { $ne: subjectId } } } }) as Row;
      assert.ok(different);
      const mismatched = await strapi.documents(SET).create({ data: { owner: owner.documentId, subjectLevel: different.documentId, name: "Different subject chain" } });
      await strapi.documents(ITEM).create({ data: { questionSet: mismatched.documentId, question: questions[1].documentId } });
      const before = await snapshot();
      const list = await request("GET", "question_sets?pageSize=1");
      assert.equal(list.status, 200, await list.clone().text());
      const result = await list.json() as Result;
      assert.equal(result.meta.pagination.total, 2);
      assert.equal(result.meta.pagination.pageCount, 2);
      const all = await request("GET", "question_sets");
      const sets = (await all.json() as Result).data;
      assert.deepEqual(sets.find(set => set.documentId === mismatched.documentId)!.items, []);
      assert.equal(JSON.stringify(sets).includes(foreignSet.documentId), false);
      const due = await request("GET", `practice/${subjectId}?pageSize=1`);
      assert.equal(due.status, 200, await due.clone().text());
      const practice = await due.json() as Result;
      assert.equal(practice.meta.pagination.total, 1);
      assert.deepEqual(practice.data[0].items.map(item => item.documentId), [items[1].documentId, items[0].documentId]);
      assert.deepEqual(await snapshot(), before);
      await strapi.documents(ITEM).update({ documentId: items[1].documentId, data: { nextReviewAt: "2999-01-01T00:00:00.000Z" } });
      const future = await request("GET", `practice/${subjectId}`);
      assert.deepEqual((await future.json() as Result).data[0].items.map(item => item.documentId), [items[0].documentId]);
      await strapi.documents(ITEM).update({ documentId: items[0].documentId, data: { nextReviewAt: "2999-01-01T00:00:00.000Z" } });
      const noDueBefore = await snapshot();
      const noDue = await request("GET", `practice/${subjectId}`);
      const noDueResult = await noDue.json() as Result;
      assert.deepEqual(noDueResult.data, []);
      assert.equal(noDueResult.meta.pagination.total, 0);
      assert.deepEqual(await snapshot(), noDueBefore);
      const beyond = await request("GET", "question_sets?page=999&pageSize=1");
      const beyondResult = await beyond.json() as Result;
      assert.deepEqual(beyondResult.data, []);
      assert.equal(beyondResult.meta.pagination.total, 2);
      await refused(() => request("GET", "question_sets?owner=foreign"));
    });
    await t.test("unordered multi-option answers are canonical and compare identically on retry", async () => {
      // A bank item (no source answer) is practice only while its test is closed (item 2).
      const multiTest = await strapi.documents(TEST).create({ data: { title: "Multi-option practice", testType: "MODULE", deliveryMode: "ONLINE", module: module.documentId,
        startDate: "2020-01-01T00:00:00.000Z", endDate: "2020-01-02T00:00:00.000Z" } });
      const question = await strapi.documents(QUESTION).create({ data: {
        onlineTest: multiTest.documentId, body: "Choose both", order: 1, points: 2, answerMode: "MULTIPLE",
        options: [{ text: "first", isCorrect: true }, { text: "second", isCorrect: true }, { text: "wrong", isCorrect: false }],
      } });
      const item = await strapi.documents(ITEM).create({ data: { questionSet: setId, question: question.documentId } });
      const data = { questionSetId: setId, itemId: item.documentId, questionId: question.documentId,
        requestId: "canonical-practice", selectedOptionIndices: [1, 0] };
      const response = await request("POST", `practice/${subjectId}/attempts`, data);
      assert.equal(response.status, 200, await response.clone().text());
      const result = await response.json() as { data: Row };
      assert.equal(result.data.isCorrect, true);
      assert.deepEqual(result.data.selectedOptionIndices, [0, 1]);
      assert.deepEqual(result.data.selectedOptionTexts, ["first", "second"]);
      const before = await snapshot();
      const retry = await request("POST", `practice/${subjectId}/attempts`, { ...data, selectedOptionIndices: [0, 1] });
      assert.equal(retry.status, 200, await retry.clone().text());
      assert.deepEqual(await retry.json(), result);
      assert.deepEqual(await snapshot(), before);
    });
    // lms-phase-16-student-clarity item 2: topic catalogue, explicit bank selection, practice narrowing, renewed scope.
    const KNOWLEDGE_POINT = "api::lms-knowledge-point.lms-knowledge-point";
    const topics = await query(KNOWLEDGE_POINT).findMany({ where: { subjectLevel: { documentId: subjectLevel.documentId } }, orderBy: { code: "asc" }, limit: 2 }) as Row[];
    const elsewhere = await query(KNOWLEDGE_POINT).findOne({ where: { subjectLevel: { documentId: { $ne: subjectLevel.documentId } } }, populate: { subjectLevel: true } }) as Row;
    const bank: { documentId: string }[] = [];
    const closedWindow = { startDate: "2020-01-01T00:00:00.000Z", endDate: "2020-01-02T00:00:00.000Z" };
    const addQuestion = async (testId: string, order: number, knowledgePoints: string[]) => strapi.documents(QUESTION).create({ data: {
      onlineTest: testId, body: `Bank ${order}`, order, points: 1, answerMode: "SINGLE", explanation: "Private explanation", knowledgePoints,
      options: [{ text: "right", isCorrect: true }, { text: "wrong", isCorrect: false }] } });
    const closedTest = await strapi.documents(TEST).create({ data: { title: "Closed bank", testType: "MODULE", deliveryMode: "ONLINE", module: module.documentId, ...closedWindow } });
    bank.push(await addQuestion(closedTest.documentId, 1, [topics[0].documentId, topics[1].documentId]));
    bank.push(await addQuestion(closedTest.documentId, 2, [topics[0].documentId]));
    const liveTest = await strapi.documents(TEST).create({ data: { title: "Live bank", testType: "MODULE", deliveryMode: "ONLINE", module: module.documentId,
      startDate: "2020-01-01T00:00:00.000Z", endDate: "2999-01-01T00:00:00.000Z" } });
    const live = await addQuestion(liveTest.documentId, 1, [topics[0].documentId]);
    const unknownEnd = await strapi.documents(TEST).create({ data: { title: "Unknown end", testType: "MODULE", deliveryMode: "ONLINE", module: module.documentId } });
    const open = await addQuestion(unknownEnd.documentId, 1, [topics[0].documentId]);
    const entranceTest = await strapi.documents(TEST).create({ data: { title: "Entrance bank", testType: "ENTRANCE", deliveryMode: "ONLINE", subjectLevel: subjectLevel.documentId, ...closedWindow } });
    const entrance = await addQuestion(entranceTest.documentId, 1, [topics[0].documentId]);
    const excluded = [live, open, entrance].map(row => row.documentId);
    const catalogue = async (path = "", bearer = token) => {
      const rows: Row[] = [];
      for (let page = 1; ; page++) {
        const response = await request("GET", `practice/${subjectId}/topics?pageSize=100&page=${page}${path}`, undefined, bearer);
        assert.equal(response.status, 200, await response.clone().text());
        const result = await response.json() as Result;
        validateLmsValue(LMS_SCHEMAS.LmsListPracticeTopicsResponse, result);
        rows.push(...result.data);
        if (page >= result.meta.pagination.pageCount) return rows;
      }
    };
    await t.test("the topic catalogue lists every enrolled subject-level topic with its eligible closed-question count and writes nothing", async () => {
      const before = await snapshot();
      const rows = await catalogue();
      const count = (id: string) => rows.find(row => row.knowledgePointId === id)?.questionCount;
      assert.equal(count(topics[0].documentId), 2, "live, unknown-close and entrance questions never count");
      assert.equal(count(topics[1].documentId), 1);
      assert.equal(rows.some(row => row.knowledgePointId === elsewhere.documentId), false, "a topic of another subject-level is not listed");
      assert.ok(rows.some(row => row.questionCount === 0), "topics without eligible questions are listed with zero");
      for (let index = 1; index < rows.length; index++) {
        const [a, b] = [rows[index - 1], rows[index]];
        assert.ok(String(a.title).localeCompare(String(b.title)) < 0 || (a.title === b.title && String(a.knowledgePointId) < String(b.knowledgePointId)), "title then documentId");
      }
      assert.equal(JSON.stringify(rows).includes("Private explanation") || JSON.stringify(rows).includes("isCorrect"), false);
      assert.deepEqual(await catalogue(`&levelId=${"z".repeat(24)}`), []);
      const foreignSubject = await request("GET", `practice/${"z".repeat(24)}/topics`);
      assert.deepEqual((await foreignSubject.json() as Result).data, []);
      assert.deepEqual(await snapshot(), before);
    });
    await t.test("explicit bank selection adds closed enrolled questions once, narrows by topic and refuses foreign choices", async () => {
      const select = (data: Record<string, unknown>, bearer = token) => request("POST", "question_sets/materialize", data, bearer);
      const first = await select({ subjectLevelId: subjectLevel.documentId, knowledgePointId: topics[1].documentId });
      assert.equal(first.status, 200, await first.clone().text());
      const narrowed = (await first.json() as { data: Row }).data;
      validateLmsValue(LMS_SCHEMAS.LmsQuestionSetSafe, narrowed);
      assert.equal(narrowed.documentId, setId, "one set per Student and subject-level");
      assert.ok(narrowed.items.some(item => item.question.documentId === bank[0].documentId));
      assert.equal(narrowed.items.some(item => item.question.documentId === bank[1].documentId), false, "the topic narrowed the selection");
      const all = await select({ subjectLevelId: subjectLevel.documentId });
      assert.equal(all.status, 200, await all.clone().text());
      const selected = (await all.json() as { data: Row }).data;
      for (const question of bank) assert.ok(selected.items.some(item => item.question.documentId === question.documentId));
      for (const id of excluded) assert.equal(selected.items.some(item => item.question.documentId === id), false, `excluded ${id}`);
      for (const secret of ["isCorrect", "explanation", "sourceAnswer"]) assert.equal(JSON.stringify(selected).includes(secret), false, secret);
      const state = await snapshot();
      assert.equal((await select({ subjectLevelId: subjectLevel.documentId })).status, 200);
      assert.deepEqual(await snapshot(), state, "a repeated selection reuses the keys and keeps review history");
      const different = await query("api::lms-subject-level.lms-subject-level").findOne({ where: { documentId: { $ne: subjectLevel.documentId } } }) as Row;
      await refused(() => select({ subjectLevelId: different.documentId }));
      await refused(() => select({ subjectLevelId: subjectLevel.documentId, knowledgePointId: elsewhere.documentId }));
      await refused(() => select({ subjectLevelId: subjectLevel.documentId, attemptId }));
      await refused(() => select({ subjectLevelId: subjectLevel.documentId, owner: foreign.documentId }));
      await refused(() => select({ subjectLevelId: subjectLevel.documentId }, other));
      const filtered = await request("GET", `practice/${subjectId}?review=all&knowledgePointId=${topics[1].documentId}`);
      assert.equal(filtered.status, 200, await filtered.clone().text());
      const view = (await filtered.json() as Result).data;
      assert.deepEqual(view.flatMap(set => set.items.map(item => item.question.documentId)), [bank[0].documentId]);
      assert.deepEqual((await (await request("GET", `practice/${subjectId}?review=all&levelId=${"z".repeat(24)}`)).json() as Result).data, []);
      await refused(() => request("GET", `practice/${subjectId}?review=everything`));
    });
    await t.test("one selection adds at most 25 questions in authored order", async () => {
      const large = await strapi.documents(TEST).create({ data: { title: "Large bank", testType: "MODULE", deliveryMode: "ONLINE", module: module.documentId, ...closedWindow } });
      const many: string[] = [];
      for (let order = 101; order <= 130; order++) many.push((await addQuestion(large.documentId, order, [])).documentId);
      const response = await request("POST", "question_sets/materialize", { subjectLevelId: subjectLevel.documentId });
      assert.equal(response.status, 200, await response.clone().text());
      const items = await query(ITEM).findMany({ where: { questionSet: { documentId: setId }, question: { documentId: { $in: many } } } }) as Row[];
      assert.ok(items.length > 0 && items.length <= 25, `${items.length} items`);
      const again = await request("POST", "question_sets/materialize", { subjectLevelId: subjectLevel.documentId });
      assert.equal(again.status, 200);
      assert.equal(await query(ITEM).count({ where: { questionSet: { documentId: setId }, question: { documentId: { $in: many } } } }), items.length, "deterministic: the same 25 again");
    });
    await t.test("a removed enrolment hides that class's practice, refuses answers and replays, and empties the catalogue", async () => {
      await seedMemberships(strapi, () => strapi.documents(CLASS).update({ documentId: lmsClass.documentId, data: { students: { disconnect: [owner.documentId] } } }));
      try {
        assert.deepEqual((await (await request("GET", `practice/${subjectId}?review=all`)).json() as Result).data, []);
        const sets = (await (await request("GET", "question_sets")).json() as Result).data;
        assert.ok(sets.every(set => set.items.length === 0));
        assert.deepEqual(await catalogue(), []);
        await refused(() => request("POST", `practice/${subjectId}/attempts`, retryBody));
        await refused(() => request("POST", "question_sets/materialize", { subjectLevelId: subjectLevel.documentId }));
      } finally {
        await seedMemberships(strapi, () => strapi.documents(CLASS).update({ documentId: lmsClass.documentId, data: { students: { connect: [owner.documentId] } } }));
      }
      assert.equal((await request("POST", `practice/${subjectId}/attempts`, retryBody)).status, 200, "scope restored");
    });
    await t.test("PostgreSQL concurrency evidence", { skip: !postgresGateConfigured() }, () => assert.equal(runtime.dialect, "postgres"));
    await t.test("runtime restart preserves the same attempt and retry has no further effects", async () => {
      // Keep the disposable database while replacing the entire Strapi runtime and its in-memory state.
      const environment = Object.fromEntries(Object.entries(process.env).filter(([key, value]) => key.startsWith("DATABASE_") && value !== undefined)) as Record<string, string>;
      await strapi.destroy();
      t.mock.method(strapi, "destroy", async () => undefined);
      const guard = globalThis.fetch;
      globalThis.fetch = moduleFetch;
      try {
        restarted = await bootLmsEndpointRuntime("lms_practice_restart", {
          ...environment, IDAMBOX_SEED_CORE: "false", IDAMBOX_SEED_CSRM: "false", IDAMBOX_SEED_LMS: "false",
        });
      } catch (error) { globalThis.fetch = guard; throw error; }
      const bearer = await restarted.token(await restarted.subjectFor("lms.student.one@idambox.com"), "lms");
      const stored = async () => {
        const rows: Record<string, unknown> = {};
        for (const uid of [PRACTICE_ATTEMPT, ITEM, "api::lms-learner-profile.lms-learner-profile", "api::lms-event-log.lms-event-log"]) {
          rows[uid] = await restarted!.strapi.db.query(uid as UID.ContentType).findMany({ populate: true, orderBy: { documentId: "asc" } });
        }
        return rows;
      };
      const before = await stored();
      const response = await restarted.request(`/api/v1/lms/practice/${subjectId}/attempts`, {
        method: "POST", headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json" },
        body: JSON.stringify({ data: retryBody }),
      });
      assert.equal(response.status, 200, await response.clone().text());
      assert.deepEqual(await response.json(), retryResult);
      assert.deepEqual(await stored(), before);
    });
  } finally {
    try { await restarted?.close(); }
    finally { await runtime.close(); }
  }
});
