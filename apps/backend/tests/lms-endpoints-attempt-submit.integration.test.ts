import { seedMemberships } from "./helpers/lms-membership-fixture";
import assert from "node:assert/strict";
import test from "node:test";
import nodePath from "node:path";
import type { UID } from "@strapi/strapi";
import { bootLmsEndpointRuntime, repositoryDir } from "./helpers/lms-endpoint-runtime";
import { validateLmsValue } from "../src/lms/http/schemas";

const USER = "api::idambox-user.idambox-user";
const CLASS = "api::lms-class.lms-class";
const MODULE = "api::lms-module.lms-module";
const TEST = "api::lms-online-test.lms-online-test";
const QUESTION = "api::lms-online-test-question.lms-online-test-question";
const ATTEMPT = "api::lms-online-test-attempt.lms-online-test-attempt";
const ANSWER = "api::lms-online-test-answer.lms-online-test-answer";
const EVENT = "api::lms-event-log.lms-event-log";
const SET = "api::lms-question-set.lms-question-set";
const ITEM = "api::lms-question-set-item.lms-question-set-item";
type Row = { id: number; documentId: string; [key: string]: unknown };

test("owned submit grades persisted answers atomically and retries the stored outcome over HTTP", { timeout: 600_000 }, async (t) => {
  const runtime = await bootLmsEndpointRuntime("lms_attempt_submit");
  try {
    const { strapi } = runtime;
    const query = (uid: string) => strapi.db.query(uid as UID.ContentType);
    const token = await runtime.token(await runtime.subjectFor("lms.student.one@idambox.com"), "lms");
    const other = await runtime.token(await runtime.subjectFor("lms.student.two@idambox.com"), "lms");
    const tutor = await runtime.token(await runtime.subjectFor("lms.tutor@idambox.com"), "lms");
    const wrongApp = await runtime.token(await runtime.subjectFor("lms.student.one@idambox.com"), "csrm");
    const owner = await query(USER).findOne({ where: { email: "lms.student.one@idambox.com" } }) as Row;
    const lmsClass = await query(CLASS).findOne({ where: { className: "LMS Development Class A" }, populate: { subjectLevel: true, academicPeriod: true } }) as Row;
    const module = await strapi.documents(MODULE).create({ data: { title: "Submit", orderIndex: 98, moduleType: "LESSON", lmsClass: lmsClass.documentId } });
    const target = await strapi.documents(TEST).create({ data: { title: "Submit grading", testType: "MODULE", deliveryMode: "ONLINE", module: module.documentId, durationSeconds: 60 } });
    const point = await query("api::lms-knowledge-point.lms-knowledge-point").findOne({ where: { subjectLevel: { documentId: (lmsClass.subjectLevel as Row).documentId } } }) as Row;
    assert.ok(point, "seeded curriculum knowledge point");
    const questions: { documentId: string }[] = [];
    for (let order = 1; order <= 3; order++) questions.push(await strapi.documents(QUESTION).create({ data: {
      onlineTest: target.documentId, body: `Question ${order}`, order, points: order === 1 ? 2 : 1,
      answerMode: "MULTIPLE", explanation: "Private explanation",
      knowledgePoints: order === 1 ? [point.documentId] : [],
      options: [{ text: "first", isCorrect: true }, { text: "second", isCorrect: true }, { text: "third", isCorrect: false }],
    } }));
    const request = (method: string, path: string, data: unknown, bearer: string | null = token) => runtime.request(`/api/v1/lms/online_tests/${path}`, {
      method, headers: { "content-type": "application/json", ...(bearer ? { authorization: `Bearer ${bearer}` } : {}) }, body: JSON.stringify({ data }),
    });
    const get = (suffix: string, bearer = token) => runtime.request(`/api/v1/lms/online_tests/${suffix}`, {
      headers: { authorization: `Bearer ${bearer}` },
    });
    const started = await request("POST", `${target.documentId}/attempts`, {});
    assert.equal(started.status, 200, await started.clone().text());
    const id = (await started.json() as { data: Row }).data.documentId;
    const path = `${target.documentId}/attempts/${id}`;
    const saved = await request("PUT", path, { answers: [
      { questionId: questions[0].documentId, selectedOptionIndices: [1, 0] },
      { questionId: questions[1].documentId, selectedOptionIndices: [0] },
    ] });
    assert.equal(saved.status, 200, await saved.clone().text());
    const snapshot = async () => {
      const rows: Record<string, unknown> = {};
      for (const uid of Object.keys(strapi.contentTypes).filter(uid => uid.startsWith("api::lms-") || uid.includes("job") || uid === "plugin::upload.file")) {
        rows[uid] = await query(uid).findMany({ populate: true, orderBy: { documentId: "asc" } });
      }
      return rows;
    };
    let providerCalls = 0;
    const provider = strapi.plugin("upload").provider as Record<string, (...args: unknown[]) => Promise<unknown>>;
    for (const method of ["upload", "uploadStream", "delete", "getSignedUrl"]) if (typeof provider[method] === "function") {
      t.mock.method(provider, method, async () => { providerCalls++; throw new Error("Unexpected provider call"); });
    }
    const refused = async (send: () => Promise<Response>, statuses = [400, 403]) => {
      const before = await snapshot();
      const response = await send();
      const body = await response.text();
      assert.ok(statuses.includes(response.status), `${response.status}: ${body}`);
      assert.equal(body.includes("Private explanation"), false);
      assert.deepEqual(await snapshot(), before);
      assert.equal(providerCalls, 0);
    };
    await t.test("forged grading, parent mismatch and unauthorized callers have no side effects", async () => {
      for (const data of [{ score: 100 }, { isCorrect: true }, { elapsedSeconds: 0 }, { student: owner.documentId },
        { answers: [{ questionId: questions[0].documentId, selectedOptionIndices: [0], pointsAwarded: 9 }] }]) {
        await refused(() => request("POST", `${path}/submit`, data));
      }
      for (const bearer of [other, tutor, wrongApp, null, "invalid"]) {
        await refused(() => request("POST", `${path}/submit`, {}, bearer), [401, 403]);
      }
      await refused(() => request("POST", `${"z".repeat(24)}/attempts/${id}/submit`, {}));
      await refused(() => request("POST", `${path}/submit?populate=*`, {}));
    });
    await t.test("result requires the caller's submitted attempt and preview requires the explicit class Tutor", async () => {
      await refused(() => get(`${target.documentId}/result`));
      await refused(() => get(`${target.documentId}/preview`));
      // Calls through: the admission policy reads grants through the Document Service, which uses transactions.
      const transaction = t.mock.method(strapi.db, "transaction");
      let response: Response;
      try { response = await get(`${target.documentId}/preview`, tutor); }
      finally { transaction.mock.restore(); }
      assert.equal(response.status, 200, await response.clone().text());
      const preview = await response.json() as { data: { questions: Row[] } };
      validateLmsValue({ $ref: "#/components/schemas/LmsPreviewOnlineTestResponse" }, preview);
      assert.equal(preview.data.questions.length, 3);
      assert.equal(preview.data.questions[0].explanation, "Private explanation");
      assert.equal((preview.data.questions[0].options as Row[])[0].isCorrect, true);
      assert.equal(JSON.stringify(preview).includes("knowledgePoints"), false);
      const foreignClass = await strapi.documents(CLASS).create({ data: { className: "Unlinked submit class",
        subjectLevel: (lmsClass.subjectLevel as Row).documentId, academicPeriod: (lmsClass.academicPeriod as Row).documentId } });
      const foreignModule = await strapi.documents(MODULE).create({ data: {
        title: "Unlinked module", orderIndex: 1, moduleType: "LESSON", lmsClass: foreignClass.documentId,
      } });
      const foreignTest = await strapi.documents(TEST).create({ data: {
        title: "Unlinked test", testType: "MODULE", deliveryMode: "ONLINE", module: foreignModule.documentId,
      } });
      await refused(() => get(`${foreignTest.documentId}/preview`, tutor));
      const entrance = await strapi.documents(TEST).create({ data: {
        title: "Entrance preview refused", testType: "ENTRANCE", deliveryMode: "ONLINE",
        subjectLevel: (lmsClass.subjectLevel as Row).documentId,
      } });
      await refused(() => get(`${entrance.documentId}/preview`, tutor));
      const sibling = await strapi.documents(TEST).create({ data: {
        title: "Sibling test", testType: "MODULE", deliveryMode: "ONLINE", module: module.documentId,
      } });
      await refused(() => request("POST", `${sibling.documentId}/attempts/${id}/submit`, {}));
    });
    await t.test("grading, partial answer writes and audit failure roll back the complete submit", async () => {
      // Resolve the same installed CommonJS grading implementation used by the production handler.
      const grading = require(nodePath.join(nodePath.dirname(require.resolve("@idambox/online-test-grading")), "grading.js")) as typeof import("@idambox/online-test-grading");
      let graded = 0;
      const gradingFault = t.mock.method(grading, "gradeAnswers", () => { graded++; throw new Error("Injected grading failure"); });
      try { await refused(() => request("POST", `${path}/submit`, {}), [500]); }
      finally { gradingFault.mock.restore(); }
      assert.equal(graded, 1);
      for (const uid of [ANSWER, EVENT] as const) {
        const documents = strapi.documents(uid);
        const original = documents.create.bind(documents);
        let written = 0;
        const fault = t.mock.method(documents, "create", async (...args: Parameters<typeof original>) => {
          written++;
          if (uid === EVENT) throw new Error("Injected audit failure");
          await original(...args);
          throw new Error("Injected post-write failure");
        });
        try { await refused(() => request("POST", `${path}/submit`, {}), [500]); }
        finally { fault.mock.restore(); }
        assert.equal(written, 1);
      }
      const documents = strapi.documents(ANSWER);
      const update = documents.update.bind(documents);
      let updated = 0;
      const fault = t.mock.method(documents, "update", async (...args: Parameters<typeof update>) => {
        await update(...args);
        updated++;
        throw new Error("Injected answer update failure");
      });
      try { await refused(() => request("POST", `${path}/submit`, {}), [500]); }
      finally { fault.mock.restore(); }
      assert.equal(updated, 1);
    });
    await t.test("preview rechecks a Tutor class link revoked after admission", async () => {
      const tutorPerson = await query(USER).findOne({ where: { email: "lms.tutor@idambox.com" } }) as Row;
      const membership = require(nodePath.join(repositoryDir, "apps/backend/dist/src/lms/scope/membership.js")) as typeof import("../src/lms/scope/membership");
      const resolve = membership.resolveLmsMembership;
      const stale = await resolve(strapi, { documentId: tutorPerson.documentId });
      assert.ok(stale.tutorClassIds.has(lmsClass.documentId));
      await seedMemberships(strapi, () => strapi.documents(CLASS).update({ documentId: lmsClass.documentId, data: { tutors: { disconnect: [tutorPerson.documentId] } } }));
      let calls = 0;
      const fault = t.mock.method(membership, "resolveLmsMembership", async (...args: Parameters<typeof resolve>) =>
        ++calls === 1 ? stale : resolve(...args));
      try {
        await refused(() => get(`${target.documentId}/preview`, tutor));
        assert.equal(calls, 2);
      } finally {
        fault.mock.restore();
        await seedMemberships(strapi, () => strapi.documents(CLASS).update({ documentId: lmsClass.documentId, data: { tutors: { connect: [tutorPerson.documentId] } } }));
      }
    });
    await t.test("submit rechecks stale Student membership inside the transaction", async () => {
      const repository = query(CLASS);
      const original = repository.findOne.bind(repository);
      let rechecked = false;
      const fault = t.mock.method(repository, "findOne", async (params: Parameters<typeof original>[0]) => {
        if (strapi.db.inTransaction() && params?.where?.students) { rechecked = true; return null; }
        return original(params);
      });
      try { await refused(() => request("POST", `${path}/submit`, {})); }
      finally { fault.mock.restore(); }
      assert.equal(rechecked, true);
    });
    await t.test("late submit ignores replacement selections and caps elapsed at the frozen deadline", async () => {
      await strapi.documents(ATTEMPT).update({ documentId: id, data: { startedAt: new Date(Date.now() - 120_000).toISOString() } });
      const before = Date.now();
      const response = await request("POST", `${path}/submit`, { answers: questions.map(question => ({ questionId: question.documentId, selectedOptionIndices: [0, 1] })) });
      assert.equal(response.status, 200, await response.clone().text());
      const outcome = await response.json() as { data: Row };
      validateLmsValue({ $ref: "#/components/schemas/LmsSubmitOnlineTestAttemptResponse" }, outcome);
      assert.equal(Number(outcome.data.score), 50);
      assert.equal(outcome.data.attemptStatus, "SUBMITTED");
      assert.equal(outcome.data.elapsedSeconds, 60);
      assert.ok(Date.parse(String(outcome.data.submittedAt)) >= before);
      assert.equal(JSON.stringify(outcome).includes("Private explanation"), false);
      const answers = await query(ANSWER).findMany({ where: { attempt: { documentId: id } }, populate: { question: true, knowledgePoints: true } }) as Row[];
      assert.equal(answers.length, 3);
      const first = answers.find(row => (row.question as Row).documentId === questions[0].documentId)!;
      assert.deepEqual((first.knowledgePoints as Row[]).map(row => row.documentId), [point.documentId]);
      assert.equal(first.isCorrect, true);
      assert.equal(first.pointsAwarded, 2);
      assert.deepEqual(first.correctOptionIndices, [0, 1]);
      assert.deepEqual(first.selectedOptionTexts, ["first", "second"]);
      for (const question of questions.slice(1)) {
        const answer = answers.find(row => (row.question as Row).documentId === question.documentId)!;
        assert.equal(answer.isCorrect, false);
        assert.equal(answer.pointsAwarded, 0);
      }
      const events = await query(EVENT).findMany({ where: { sourceDocumentId: id, eventType: "SUBMITTED" } }) as Row[];
      assert.equal(events.length, 1);
      assert.equal(events[0].sourceType, "online-test-attempt");
      assert.equal(events[0].userDocumentId, owner.documentId);
      assert.equal(events[0].occurredAt, outcome.data.submittedAt);
      // Calls through: the admission policy reads grants through the Document Service, which uses transactions.
      const transaction = t.mock.method(strapi.db, "transaction");
      let resultResponse: Response;
      try { resultResponse = await get(`${target.documentId}/result`); }
      finally { transaction.mock.restore(); }
      assert.equal(resultResponse.status, 200, await resultResponse.clone().text());
      const result = await resultResponse.json() as { data: Row };
      validateLmsValue({ $ref: "#/components/schemas/LmsGetOnlineTestResultResponse" }, result);
      assert.equal(result.data.documentId, id);
      assert.equal(result.data.score, 50);
      const analysis = result.data.analysis as Row[];
      assert.equal(analysis.length, 3);
      assert.deepEqual(analysis.find(row => row.questionId === questions[0].documentId), {
        questionId: questions[0].documentId, selectedOptionIndices: [0, 1], correctOptionIndices: [0, 1],
        pointsAwarded: 2, isCorrect: true, explanation: "Private explanation",
        knowledgePoints: [{ documentId: point.documentId, code: point.code, title: point.title }],
      });
      await refused(() => get(`${target.documentId}/result`, other));
      await refused(() => get(`${target.documentId}/result`, tutor));
      const stored = await snapshot();
      // A completed retry must not enter grading persistence or append another event.
      const answerDocuments = strapi.documents(ANSWER);
      const eventDocuments = strapi.documents(EVENT);
      const grading = require(nodePath.join(nodePath.dirname(require.resolve("@idambox/online-test-grading")), "grading.js")) as typeof import("@idambox/online-test-grading");
      const faults = [t.mock.method(grading, "gradeAnswers", () => { throw new Error("Retry graded again"); }),
        t.mock.method(answerDocuments, "update", async () => { throw new Error("Retry graded again"); }),
        t.mock.method(answerDocuments, "create", async () => { throw new Error("Retry created answer"); }),
        t.mock.method(eventDocuments, "create", async () => { throw new Error("Retry appended event"); })];
      try {
        const retry = await request("POST", `${path}/submit`, {});
        assert.equal(retry.status, 200, await retry.clone().text());
        assert.deepEqual(await retry.json(), outcome);
        assert.deepEqual(await snapshot(), stored);
      } finally { for (const fault of faults) fault.mock.restore(); }
      await refused(() => request("PUT", path, { answers: [] }), [403, 409]);
      await refused(() => request("POST", `${path}/submit`, {}, other));
      // lms-phase-16-student-clarity items 5 and 6 on this submission.
      assert.equal(result.data.submissionOrigin, "EXPLICIT");
      assert.deepEqual((events[0].payload as Row).submissionOrigin, "EXPLICIT");
      const definition = result.data.definition as Row;
      assert.equal(definition.documentId, target.documentId);
      assert.equal(definition.title, "Submit grading");
      assert.deepEqual((definition.questions as Row[]).map(row => [row.documentId, row.points]), questions.map((row, index) => [row.documentId, index === 0 ? 2 : 1]));
      assert.equal(JSON.stringify(definition).includes("isCorrect") || JSON.stringify(definition).includes("Private explanation"), false, "the definition is pre-answer safe");
      assert.equal((result.data.subjectLevel as Row).documentId, (lmsClass.subjectLevel as Row).documentId);
      const set = await query(SET).findOne({ where: { owner: { documentId: owner.documentId }, subjectLevel: { documentId: (lmsClass.subjectLevel as Row).documentId } },
        populate: { items: { populate: { question: true, sourceAnswer: true } } } }) as Row;
      assert.ok(set, "submit created the practice set without a result visit");
      const missed = (set.items as Row[]).filter(item => questions.slice(1).some(question => question.documentId === (item.question as Row).documentId));
      assert.equal(missed.length, 2, "both stored wrong answers joined practice");
      assert.ok(missed.every(item => item.sourceAnswer), "each item keeps its source answer");
      assert.equal((set.items as Row[]).some(item => (item.question as Row).documentId === questions[0].documentId), false, "a right answer is not practice");
    });
    await t.test("timer origin is accepted only at the server deadline; a replay keeps the first origin; legacy events read UNKNOWN", async () => {
      const make = async (title: string, durationSeconds: number | null) => {
        const onlineTest = await strapi.documents(TEST).create({ data: { title, testType: "MODULE", deliveryMode: "ONLINE", module: module.documentId, ...(durationSeconds === null ? {} : { durationSeconds }) } });
        await strapi.documents(QUESTION).create({ data: { onlineTest: onlineTest.documentId, body: title, order: 1, points: 1, answerMode: "SINGLE",
          options: [{ text: "right", isCorrect: true }, { text: "wrong", isCorrect: false }] } });
        const begun = await request("POST", `${onlineTest.documentId}/attempts`, {});
        assert.equal(begun.status, 200, await begun.clone().text());
        return { testId: onlineTest.documentId, attemptId: (await begun.json() as { data: Row }).data.documentId };
      };
      const origin = async (testId: string) => ((await (await get(`${testId}/result`)).json()) as { data: Row }).data.submissionOrigin;
      const early = await make("Timer early", 60);
      await refused(() => request("POST", `${early.testId}/attempts/${early.attemptId}/submit`, { submissionOrigin: "TIMER_EXPIRED" }), [400]);
      await refused(() => request("POST", `${early.testId}/attempts/${early.attemptId}/submit`, { submissionOrigin: "UNKNOWN" }), [400]);
      assert.equal((await request("POST", `${early.testId}/attempts/${early.attemptId}/submit`, { submissionOrigin: "EXPLICIT" })).status, 200);
      assert.equal(await origin(early.testId), "EXPLICIT");
      const untimed = await make("Timer untimed", null);
      await refused(() => request("POST", `${untimed.testId}/attempts/${untimed.attemptId}/submit`, { submissionOrigin: "TIMER_EXPIRED" }), [400]);
      const timed = await make("Timer reached", 60);
      await strapi.documents(ATTEMPT).update({ documentId: timed.attemptId, data: { startedAt: new Date(Date.now() - 58_000).toISOString() } });
      const first = await request("POST", `${timed.testId}/attempts/${timed.attemptId}/submit`, { submissionOrigin: "TIMER_EXPIRED" });
      assert.equal(first.status, 200, await first.clone().text());
      assert.equal(await origin(timed.testId), "TIMER_EXPIRED", "within the grace before the deadline");
      const replay = await request("POST", `${timed.testId}/attempts/${timed.attemptId}/submit`, {});
      assert.equal(replay.status, 200);
      assert.equal(await origin(timed.testId), "TIMER_EXPIRED", "a replay never reclassifies the first origin");
      assert.equal(await query(EVENT).count({ where: { sourceDocumentId: timed.attemptId, eventType: "SUBMITTED" } }), 1);
      const legacyTest = await strapi.documents(TEST).create({ data: { title: "Legacy", testType: "MODULE", deliveryMode: "ONLINE", module: module.documentId } });
      await strapi.documents(ATTEMPT).create({ data: { student: owner.documentId, onlineTest: legacyTest.documentId, attemptSource: "ONLINE",
        attemptStatus: "SUBMITTED", score: 0, startedAt: new Date().toISOString(), submittedAt: new Date().toISOString() } });
      assert.equal(await origin(legacyTest.documentId), "UNKNOWN", "no event evidence is never guessed");
    });
    await t.test("the result stays readable after the test closes, while the player read refuses; removed enrolment refuses both", async () => {
      const closedTest = await strapi.documents(TEST).create({ data: { title: "Closed result", testType: "MODULE", deliveryMode: "ONLINE", module: module.documentId,
        startDate: "2026-01-01T00:00:00.000Z", endDate: "2026-01-02T00:00:00.000Z" } });
      const question = await strapi.documents(QUESTION).create({ data: { onlineTest: closedTest.documentId, body: "Closed", order: 1, points: 5, answerMode: "SINGLE",
        options: [{ text: "right", isCorrect: true }, { text: "wrong", isCorrect: false }] } });
      const attempt = await strapi.documents(ATTEMPT).create({ data: { student: owner.documentId, onlineTest: closedTest.documentId, attemptSource: "ONLINE",
        attemptStatus: "SUBMITTED", score: 60, startedAt: "2026-01-01T01:00:00.000Z", submittedAt: "2026-01-01T01:10:00.000Z" } });
      await strapi.documents(ANSWER).create({ data: { attempt: attempt.documentId, question: question.documentId, selectedOptionIndices: [0], isCorrect: true, pointsAwarded: 3 } });
      const response = await get(`${closedTest.documentId}/result`);
      assert.equal(response.status, 200, await response.clone().text());
      const late = await response.json() as { data: Row };
      validateLmsValue({ $ref: "#/components/schemas/LmsGetOnlineTestResultResponse" }, late);
      assert.equal((late.data.definition as Row).title, "Closed result");
      assert.equal(((late.data.definition as Row).questions as Row[])[0].points, 5);
      assert.equal((late.data.analysis as Row[])[0].pointsAwarded, 3);
      assert.equal(late.data.score, 60, "the stored percentage, never earned points");
      await refused(() => get(closedTest.documentId));
      await seedMemberships(strapi, () => strapi.documents(CLASS).update({ documentId: lmsClass.documentId, data: { students: { disconnect: [owner.documentId] } } }));
      try { await refused(() => get(`${closedTest.documentId}/result`)); }
      finally { await seedMemberships(strapi, () => strapi.documents(CLASS).update({ documentId: lmsClass.documentId, data: { students: { connect: [owner.documentId] } } })); }
    });
    await t.test("a failed mistake postcondition rolls the whole submit back; the retry succeeds once", async () => {
      const onlineTest = await strapi.documents(TEST).create({ data: { title: "Mistake rollback", testType: "MODULE", deliveryMode: "ONLINE", module: module.documentId } });
      const question = await strapi.documents(QUESTION).create({ data: { onlineTest: onlineTest.documentId, body: "Rollback", order: 1, points: 1, answerMode: "SINGLE",
        options: [{ text: "right", isCorrect: true }, { text: "wrong", isCorrect: false }] } });
      const begun = await request("POST", `${onlineTest.documentId}/attempts`, {});
      const attemptId = (await begun.json() as { data: Row }).data.documentId;
      const attemptPath = `${onlineTest.documentId}/attempts/${attemptId}`;
      assert.equal((await request("PUT", attemptPath, { answers: [{ questionId: question.documentId, selectedOptionIndices: [1] }] })).status, 200);
      const items = strapi.documents(ITEM);
      const fault = t.mock.method(items, "create", async () => { throw new Error("Injected mistake failure"); });
      try { await refused(() => request("POST", `${attemptPath}/submit`, {}), [500]); }
      finally { fault.mock.restore(); }
      assert.equal(((await query(ATTEMPT).findOne({ where: { documentId: attemptId } })) as Row).attemptStatus, "IN_PROGRESS");
      const done = await request("POST", `${attemptPath}/submit`, {});
      assert.equal(done.status, 200, await done.clone().text());
      const count = () => query(ITEM).count({ where: { question: { documentId: question.documentId } } });
      assert.equal(await count(), 1);
      assert.equal((await request("POST", `${attemptPath}/submit`, {})).status, 200);
      assert.equal(await count(), 1, "a replay adds no second item");
    });
    await t.test("concurrent save and submit commit one coherent result and concurrent retries do not grade twice", async () => {
      const raceTest = await strapi.documents(TEST).create({ data: {
        title: "Save submit race", testType: "MODULE", deliveryMode: "ONLINE", module: module.documentId,
      } });
      const question = await strapi.documents(QUESTION).create({ data: {
        onlineTest: raceTest.documentId, body: "Race question", order: 1, points: 1, answerMode: "SINGLE",
        options: [{ text: "correct", isCorrect: true }, { text: "wrong", isCorrect: false }],
      } });
      const start = await request("POST", `${raceTest.documentId}/attempts`, {});
      assert.equal(start.status, 200, await start.clone().text());
      const attemptId = (await start.json() as { data: Row }).data.documentId;
      const racePath = `${raceTest.documentId}/attempts/${attemptId}`;
      const initial = await request("PUT", racePath, { answers: [{ questionId: question.documentId, selectedOptionIndices: [1] }] });
      assert.equal(initial.status, 200, await initial.clone().text());
      const [save, submit, concurrentSubmit] = await Promise.all([
        request("PUT", racePath, { answers: [{ questionId: question.documentId, selectedOptionIndices: [0] }] }),
        request("POST", `${racePath}/submit`, {}),
        request("POST", `${racePath}/submit`, {}),
      ]);
      assert.equal(submit.status, 200, await submit.clone().text());
      assert.ok([200, 403, 409].includes(save.status), await save.clone().text());
      const submitted = await submit.json() as { data: Row };
      assert.equal(concurrentSubmit.status, 200, await concurrentSubmit.clone().text());
      assert.deepEqual(await concurrentSubmit.json(), submitted);
      const answers = await query(ANSWER).findMany({ where: { attempt: { documentId: attemptId } } }) as Row[];
      assert.equal(answers.length, 1);
      const selected = answers[0].selectedOptionIndices as number[];
      assert.deepEqual(selected, save.status === 200 ? [0] : [1]);
      assert.equal(answers[0].isCorrect, selected[0] === 0);
      assert.equal(Number(submitted.data.score), selected[0] === 0 ? 100 : 0);
      const before = await snapshot();
      for (const retry of await Promise.all([request("POST", `${racePath}/submit`, {}), request("POST", `${racePath}/submit`, {})])) {
        assert.equal(retry.status, 200, await retry.clone().text());
        assert.deepEqual(await retry.json(), submitted);
      }
      assert.deepEqual(await snapshot(), before);
      assert.equal(await query(EVENT).count({ where: { sourceDocumentId: attemptId, eventType: "SUBMITTED" } }), 1);
    });
  } finally { await runtime.close(); }
});
