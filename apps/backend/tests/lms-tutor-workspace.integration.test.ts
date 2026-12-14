import { seedMemberships } from "./helpers/lms-membership-fixture";
import assert from "node:assert/strict";
import test from "node:test";
import type { UID } from "@strapi/strapi";
import { assertLmsWireSchema, bootLmsEndpointRuntime } from "./helpers/lms-endpoint-runtime";
import { plainStem } from "../src/lms/tutor/insights";

const USER = "api::idambox-user.idambox-user";
const CLASS = "api::lms-class.lms-class";
const MODULE = "api::lms-module.lms-module";
const HOMEWORK = "api::lms-writing-homework.lms-writing-homework";
const CRITERION = "api::lms-criterion.lms-criterion";
const SUBMISSION = "api::lms-writing-submission.lms-writing-submission";
const TEST = "api::lms-online-test.lms-online-test";
const QUESTION = "api::lms-online-test-question.lms-online-test-question";
const ATTEMPT = "api::lms-online-test-attempt.lms-online-test-attempt";
const ANSWER = "api::lms-online-test-answer.lms-online-test-answer";
type Row = { id: number; documentId: string; [key: string]: unknown };
type Json = Record<string, unknown>;

test("plain question stems drop markup and stop at 200 characters", () => {
  assert.equal(plainStem("**Read** the [passage](https://x.test) <b>carefully</b>.\n\n![map](a.png) Then answer."), "Read the passage carefully . Then answer.");
  const long = plainStem("word ".repeat(80));
  assert.ok(long.length <= 200 && long.endsWith("…"));
});

// lms-phase-17-tutor-workspace items 1, 2, 4 and 5: the Tutor-only reads.
test("gradebook, Student page, insights and Tutor homework reads are Tutor-only and fail closed", { timeout: 600_000 }, async t => {
  const runtime = await bootLmsEndpointRuntime("lms_tutor_workspace");
  try {
    const { strapi } = runtime;
    const query = (uid: string) => strapi.db.query(uid as UID.ContentType);
    const docs = (uid: string) => strapi.documents(uid as never) as unknown as { create: (args: { data: Json }) => Promise<Row>; update: (args: { documentId: string; data: Json }) => Promise<Row> };
    const person = async (email: string) => await query(USER).findOne({ where: { email } }) as Row;
    const tutor = await person("lms.tutor@idambox.com");
    const one = await person("lms.student.one@idambox.com");
    const two = await person("lms.student.two@idambox.com");
    const tokenFor = async (email: Parameters<typeof runtime.subjectFor>[0], app: "lms" | "csrm" = "lms") => runtime.token(await runtime.subjectFor(email), app);
    const token = await tokenFor("lms.tutor@idambox.com");
    const analyst = await tokenFor("lms.tutor.analyst@idambox.com");
    const student = await tokenFor("lms.student.one@idambox.com");
    const wrongApp = await tokenFor("lms.tutor@idambox.com", "csrm");
    const classA = await query(CLASS).findOne({ where: { className: "LMS Development Class A" } }) as Row;
    const classB = await query(CLASS).findOne({ where: { className: "LMS Development Class B" } }) as Row;
    const extra = await docs(USER).create({ data: { username: "lms.workspace.extra", email: "lms.workspace.extra@idambox.test",
      displayName: "Aaron Extra", protected: false, accountStatus: "active" } });
    await seedMemberships(strapi, () => docs(CLASS).update({ documentId: classA.documentId, data: { students: { connect: [extra.documentId] } } }));
    const module = await docs(MODULE).create({ data: { title: "Workspace lesson", moduleType: "LESSON", orderIndex: 181, lmsClass: classA.documentId } });
    const criterion = await docs(CRITERION).create({ data: { name: "Ideas", tiers: [{ points: 0, description: "Missing" }, { points: 4, description: "Developed" }] } });
    const homework = await docs(HOMEWORK).create({ data: { title: "Workspace recount", promptText: "Recount your weekend.", module: module.documentId,
      dueDate: "2026-03-10T00:00:00.000Z", criteria: [criterion.documentId] } });
    const online = await docs(TEST).create({ data: { title: "Workspace quiz", testType: "MODULE", deliveryMode: "ONLINE", module: module.documentId,
      dueDate: "2026-03-12T00:00:00.000Z", endDate: "2099-01-01T00:00:00.000Z" } });
    const closed = await docs(TEST).create({ data: { title: "Closed quiz", testType: "MODULE", deliveryMode: "ONLINE", module: module.documentId,
      dueDate: "2026-03-14T00:00:00.000Z", endDate: "2026-03-15T00:00:00.000Z" } });
    const offline = await docs(TEST).create({ data: { title: "Paper test", testType: "MODULE", deliveryMode: "OFFLINE", module: module.documentId } });
    const q1 = await docs(QUESTION).create({ data: { onlineTest: online.documentId, body: "**Which** is right?", order: 1, points: 2, answerMode: "SINGLE",
      options: [{ text: "right", isCorrect: true }, { text: "wrong", isCorrect: false }], explanation: "workspace-private-explanation" } });
    const q2 = await docs(QUESTION).create({ data: { onlineTest: online.documentId, body: "Second question", order: 2, points: 3, answerMode: "SINGLE",
      options: [{ text: "a", isCorrect: true }, { text: "b", isCorrect: false }] } });
    // One published mark, one private draft.
    const published = await docs(SUBMISSION).create({ data: { student: one.documentId, writingHomework: homework.documentId, submissionText: "Workspace private essay",
      submissionStatus: "SUBMITTED", submittedAt: "2026-03-09T00:00:00.000Z", published: false } });
    const meta = strapi.db.metadata.get(SUBMISSION as UID.ContentType);
    const column = (name: string) => (meta.attributes[name] as unknown as { columnName: string }).columnName;
    // Dates, not ISO strings: PostgreSQL drops the offset of a raw string, so it reads back shifted outside UTC.
    await strapi.db.getConnection(meta.tableName).where(column("documentId"), published.documentId).update({ [column("published")]: true,
      [column("releasedAt")]: new Date("2026-03-11T00:00:00.000Z"), [column("markedAt")]: new Date("2026-03-10T00:00:00.000Z"), [column("finalScore")]: 4 });
    await docs(SUBMISSION).create({ data: { student: extra.documentId, writingHomework: homework.documentId, submissionText: "Workspace private draft",
      submissionStatus: "DRAFT", published: false } });
    const attempt = await docs(ATTEMPT).create({ data: { student: one.documentId, onlineTest: online.documentId, attemptSource: "ONLINE", attemptStatus: "SUBMITTED",
      startedAt: "2026-03-11T00:00:00.000Z", submittedAt: "2026-03-11T01:00:00.000Z", score: 40 } });
    await docs(ANSWER).create({ data: { attempt: attempt.documentId, question: q1.documentId, selectedOptionIndices: [0], selectedOptionTexts: ["right"], isCorrect: true, pointsAwarded: 2 } });
    await docs(ATTEMPT).create({ data: { student: extra.documentId, onlineTest: online.documentId, attemptSource: "ONLINE", attemptStatus: "IN_PROGRESS", startedAt: "2026-03-11T00:00:00.000Z" } });
    const get = (path: string, bearer: string | null = token) => runtime.request(path, { headers: bearer ? { authorization: `Bearer ${bearer}` } : {} });
    const read = async (path: string, schema: string, bearer = token) => {
      const response = await get(path, bearer);
      const text = await response.text();
      assert.equal(response.status, 200, text);
      for (const secret of ["Workspace private", "workspace-private", "isCorrect", "answerKey", "submissionText"]) assert.equal(text.includes(secret), false, secret);
      const body = JSON.parse(text) as Json;
      assertLmsWireSchema({ $ref: `#/components/schemas/${schema}` }, body);
      return body;
    };
    const refused = async (path: string, statuses: number[], bearer: string | null = token) => {
      const response = await get(path, bearer);
      const text = await response.text();
      assert.ok(statuses.includes(response.status), `${path}: ${response.status} ${text}`);
      for (const secret of ["Workspace", "Aaron", "Student one"]) assert.equal(text.includes(secret), false, secret);
    };
    type Cell = { columnId: string; state: string; [key: string]: unknown };
    type Gradebook = { data: { class: Json; columns: Json[]; rows: { student: { documentId: string; displayName: string }; cells: Cell[] }[] }; meta: { pagination: { total: number } } };
    const cellFor = (body: Gradebook, studentId: string, columnId: string) =>
      body.data.rows.find(row => row.student.documentId === studentId)?.cells.find(cell => cell.columnId === columnId);

    await t.test("the gradebook lists current Students against the class columns, drafts as not submitted", async () => {
      const body = await read(`/api/v1/lms/classes/${classA.documentId}/gradebook?pageSize=100`, "LmsGetClassGradebookResponse") as unknown as Gradebook;
      assert.deepEqual(body.data.class, { documentId: classA.documentId, name: "LMS Development Class A" });
      const mine = body.data.columns.filter(column => column.moduleId === module.documentId);
      assert.deepEqual(mine.map(column => [column.columnId, column.kind]), [
        [homework.documentId, "WRITING_HOMEWORK"], [online.documentId, "ONLINE_TEST"], [closed.documentId, "ONLINE_TEST"], [offline.documentId, "OFFLINE_TEST"]]);
      assert.equal(mine[0].maxPoints, 4);
      assert.equal(mine[1].maxPoints, 5);
      assert.deepEqual(cellFor(body, one.documentId, homework.documentId), { columnId: homework.documentId, state: "PUBLISHED", submissionId: published.documentId,
        finalScore: 4, releasedAt: "2026-03-11T00:00:00.000Z" });
      assert.deepEqual(cellFor(body, extra.documentId, homework.documentId), { columnId: homework.documentId, state: "NOT_SUBMITTED" });
      assert.deepEqual(cellFor(body, one.documentId, online.documentId), { columnId: online.documentId, state: "SUBMITTED", score: 40, submittedAt: "2026-03-11T01:00:00.000Z" });
      assert.deepEqual(cellFor(body, extra.documentId, online.documentId), { columnId: online.documentId, state: "IN_PROGRESS" });
      assert.equal(cellFor(body, extra.documentId, closed.documentId)?.state, "MISSED");
      assert.equal(cellFor(body, extra.documentId, offline.documentId)?.state, "OFFLINE");
      assert.equal(body.data.rows.some(row => row.student.documentId === two.documentId || row.student.documentId === tutor.documentId), false);
      const names = body.data.rows.map(row => row.student.displayName);
      assert.deepEqual(names, [...names].sort());
      const narrowed = await read(`/api/v1/lms/classes/${classA.documentId}/gradebook?columnId=${homework.documentId}&pageSize=1`, "LmsGetClassGradebookResponse") as unknown as Gradebook;
      assert.equal(narrowed.data.rows.length, 1);
      assert.ok(narrowed.data.rows.every(row => row.cells.length === 1 && row.cells[0].columnId === homework.documentId));
      assert.equal(narrowed.meta.pagination.total, body.meta.pagination.total);
    });

    await t.test("a Tutor cannot also be enrolled in their own class, so never reads themself as a Student", async () => {
      // The membership invariant refuses it; the gradebook and insights also drop the caller as a second guard.
      await assert.rejects(seedMemberships(strapi, () => docs(CLASS).update({ documentId: classA.documentId, data: { students: { connect: [tutor.documentId] } } })), /LMS_MEMBERSHIP_CONFLICT/);
    });

    await t.test("the Student page covers only classes shared with the caller", async () => {
      const body = await read(`/api/v1/lms/tutor/students/${one.documentId}`, "LmsGetTutoredStudentResponse") as { data: { student: Json; classes: { class: Json; cells: Cell[] }[]; testResults: { results: Json[] }[] } };
      assert.equal(body.data.student.documentId, one.documentId);
      assert.deepEqual(body.data.classes.map(entry => entry.class.documentId), [classA.documentId]);
      assert.ok(body.data.classes[0].cells.some(cell => cell.columnId === homework.documentId && cell.state === "PUBLISHED"));
      assert.ok(body.data.testResults.some(group => group.results.some(result => result.testId === online.documentId && result.score === 40)));
      await read(`/api/v1/lms/tutor/students/${one.documentId}?classId=${classA.documentId}`, "LmsGetTutoredStudentResponse");
    });

    await t.test("insights name the test, bin the scores and count each question", async () => {
      const body = await read(`/api/v1/lms/online_tests/${online.documentId}/insights`, "LmsGetTestInsightsResponse") as { data: {
        test: Json; summary: Json; distribution: { from: number; count: number }[]; students: { student: { documentId: string }; state: string; score: number | null }[];
        questions: { questionId: string; stem: string; correct: number; incorrect: number; unanswered: number }[] } };
      assert.equal(body.data.test.title, "Workspace quiz");
      assert.deepEqual(body.data.test.class, { documentId: classA.documentId, name: "LMS Development Class A" });
      assert.equal(body.data.test.questionCount, 2);
      assert.equal(body.data.summary.submitted, 1);
      assert.equal(body.data.summary.meanScore, 40);
      assert.equal(body.data.distribution.find(bin => bin.from === 40)?.count, 1);
      assert.equal(body.data.distribution.reduce((sum, bin) => sum + bin.count, 0), 1);
      assert.equal(body.data.students[0].student.documentId, one.documentId);
      assert.equal(body.data.students.find(row => row.student.documentId === extra.documentId)?.state, "IN_PROGRESS");
      assert.deepEqual(body.data.questions.map(q => [q.questionId, q.stem, q.correct, q.incorrect, q.unanswered]),
        [[q1.documentId, "Which is right?", 1, 0, 0], [q2.documentId, "Second question", 0, 0, 1]]);
      const empty = await read(`/api/v1/lms/online_tests/${closed.documentId}/insights`, "LmsGetTestInsightsResponse") as { data: { summary: Json; questions: Json[] } };
      assert.equal(empty.data.summary.submitted, 0);
      assert.equal(empty.data.summary.meanScore, null);
    });

    await t.test("a Tutor reads their class homework without any submission", async () => {
      const detail = await read(`/api/v1/lms/writing_homeworks/${homework.documentId}`, "LmsGetWritingHomeworkResponse") as { data: Json };
      assert.equal(detail.data.title, "Workspace recount");
      assert.equal("submissions" in detail.data, false);
      const listed = await read(`/api/v1/lms/writing_homeworks?classId=${classA.documentId}&pageSize=100`, "LmsListWritingHomeworksResponse") as { data: Json[] };
      assert.ok(listed.data.some(row => row.documentId === homework.documentId));
      assert.ok(listed.data.every(row => !("submissions" in row)));
      // The Student still sees their own nested submission, and only theirs.
      const response = await get(`/api/v1/lms/writing_homeworks/${homework.documentId}`, student);
      assert.equal(response.status, 200);
      const own = await response.json() as { data: { submissions?: Json[] } };
      assertLmsWireSchema({ $ref: "#/components/schemas/LmsGetWritingHomeworkResponse" }, own);
      assert.deepEqual(own.data.submissions?.map(row => row.documentId), [published.documentId]);
    });

    await t.test("foreign, unknown, Student, wrong-application and anonymous callers are refused", async () => {
      const foreignHomework = await docs(HOMEWORK).create({ data: { title: "Foreign", promptText: "x", module: (await docs(MODULE).create({ data: {
        title: "Foreign lesson", moduleType: "LESSON", orderIndex: 182, lmsClass: classB.documentId } })).documentId } });
      for (const path of [`/api/v1/lms/classes/${classA.documentId}/gradebook`, `/api/v1/lms/tutor/students/${one.documentId}`,
        `/api/v1/lms/online_tests/${online.documentId}/insights`]) {
        await refused(path, [403, 404], analyst);
        await refused(path, [403], student);
        await refused(path, [401, 403], wrongApp);
        await refused(path, [401], null);
      }
      await refused(`/api/v1/lms/classes/${classB.documentId}/gradebook`, [403, 404]);
      await refused(`/api/v1/lms/classes/${"a".repeat(24)}/gradebook`, [403, 404]);
      await refused(`/api/v1/lms/classes/${classA.documentId}/gradebook?columnId=${"b".repeat(24)}`, [404]);
      await refused(`/api/v1/lms/classes/${classA.documentId}/gradebook?unknown=1`, [400]);
      await refused(`/api/v1/lms/tutor/students/${two.documentId}`, [403, 404]);
      await refused(`/api/v1/lms/tutor/students/${tutor.documentId}`, [403, 404]);
      await refused(`/api/v1/lms/tutor/students/${one.documentId}?classId=${classB.documentId}`, [404]);
      await refused(`/api/v1/lms/online_tests/${online.documentId}/insights?classId=${classB.documentId}`, [404]);
      await refused(`/api/v1/lms/writing_homeworks/${foreignHomework.documentId}`, [403]);
      await refused(`/api/v1/lms/writing_homeworks/${homework.documentId}`, [403], analyst);
    });
  } finally { await runtime.close(); }
});
