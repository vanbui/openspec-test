import assert from "node:assert/strict";
import test from "node:test";
import type { UID } from "@strapi/strapi";
import { bootLmsEndpointRuntime } from "./helpers/lms-endpoint-runtime";
import { LMS_SCHEMAS, validateLmsValue } from "../src/lms/http/schemas";

const USER = "api::idambox-user.idambox-user";
const CLASS = "api::lms-class.lms-class";
const MODULE = "api::lms-module.lms-module";
const TEST = "api::lms-online-test.lms-online-test";
const QUESTION = "api::lms-online-test-question.lms-online-test-question";
const ATTEMPT = "api::lms-online-test-attempt.lms-online-test-attempt";
const ANSWER = "api::lms-online-test-answer.lms-online-test-answer";
const KP = "api::lms-knowledge-point.lms-knowledge-point";
type Row = { documentId: string; [key: string]: unknown };

test("Student progress HTTP aggregates and refusals", { timeout: 600_000 }, async (t) => {
  const runtime = await bootLmsEndpointRuntime("lms_progress_http");
  try {
    const { strapi } = runtime;
    const query = (uid: string) => strapi.db.query(uid as UID.ContentType);
    const owner = await query(USER).findOne({ where: { email: "lms.student.one@idambox.com" } }) as Row;
    const token = await runtime.token(await runtime.subjectFor("lms.student.one@idambox.com"), "lms");
    const lmsClass = await query(CLASS).findOne({ where: { className: "LMS Development Class A" }, populate: { subjectLevel: { populate: { subject: true, level: true } } } }) as Row;
    const subjectLevel = lmsClass.subjectLevel as Row;
    const subjectId = (subjectLevel.subject as Row).documentId;
    const levelId = (subjectLevel.level as Row).documentId;
    const get = (path: string, bearer = token) => runtime.request(`/api/v1/lms/progress/${path}`, { headers: { authorization: `Bearer ${bearer}` } });
    const read = async (path: string, schema: keyof typeof LMS_SCHEMAS) => {
      const response = await get(path);
      assert.equal(response.status, 200, await response.clone().text());
      const result = await response.json();
      validateLmsValue(LMS_SCHEMAS[schema], result);
      return result;
    };
    const snapshot = async () => {
      const records: Record<string, unknown> = {};
      for (const uid of Object.keys(strapi.contentTypes).filter(uid => uid.startsWith("api::lms-") || uid === USER || uid.includes("event-log") || uid.includes("job") || uid === "plugin::upload.file")) {
        records[uid] = await query(uid).findMany({ populate: true, orderBy: { documentId: "asc" } });
      }
      return records;
    };
    await t.test("empty mastery and trend arrays; empty statistics are null with count zero", async () => {
      const before = await snapshot();
      assert.deepEqual(await read("mastery", "LmsGetMasteryResponse"), { data: [] });
      assert.deepEqual(await read("score_trend", "LmsGetScoreTrendResponse"), { data: [] });
      assert.deepEqual(await read("subject_level_stats", "LmsGetSubjectLevelStatsResponse"), { data: { count: 0, meanScore: null } });
      assert.deepEqual(await snapshot(), before);
    });
    const points = await query(KP).findMany({ where: { subjectLevel: { documentId: (lmsClass.subjectLevel as Row).documentId } }, orderBy: { code: "asc" }, limit: 2 }) as Row[];
    assert.equal(points.length, 2);
    const module = await strapi.documents(MODULE).create({ data: { title: "Progress", orderIndex: 91, moduleType: "LESSON", lmsClass: lmsClass.documentId } });
    const target = await strapi.documents(TEST).create({ data: { title: "Progress fixture", testType: "MODULE", deliveryMode: "ONLINE", module: module.documentId } });
    const questions: { documentId: string }[] = [];
    for (let order = 0; order < 3; order++) questions.push(await strapi.documents(QUESTION).create({ data: {
      onlineTest: target.documentId, body: `Progress ${order}`, order, points: 1, answerMode: "SINGLE",
      knowledgePoints: order === 0 ? points.map(point => point.documentId) : [points[0].documentId],
      options: [{ text: "right", isCorrect: true }, { text: "wrong", isCorrect: false }],
    } }));
    const attempt = await strapi.documents(ATTEMPT).create({ data: { student: owner.documentId, onlineTest: target.documentId,
      attemptSource: "ONLINE", attemptStatus: "SUBMITTED", score: 33.33, submittedAt: "2026-06-01T00:00:00.000Z" } });
    for (const [index, question] of questions.entries()) await strapi.documents(ANSWER).create({ data: {
      attempt: attempt.documentId, question: question.documentId, ...(index === 2 ? {} : { isCorrect: index === 0 }), pointsAwarded: index === 0 ? 1 : 0,
      knowledgePoints: index === 0 ? points.map(point => point.documentId) : [points[0].documentId],
    } });
    const expectedMastery = { data: [
      { knowledgePointId: points[0].documentId, correct: 1, total: 3, mastery: 1 / 3 },
      { knowledgePointId: points[1].documentId, correct: 1, total: 1, mastery: 1 },
    ].sort((a, b) => a.knowledgePointId.localeCompare(b.knowledgePointId)) };
    await t.test("mastery counts answer links, including multi-KP and null-correctness answers, without rounding the ratio", async () => {
      assert.deepEqual(await read("mastery", "LmsGetMasteryResponse"), expectedMastery);
    });
    const fixture = async (day: number, totalPoints: number, score: number | null, status: "SUBMITTED" | "IN_PROGRESS" = "SUBMITTED", testType: "MODULE" | "ENTRANCE" = "MODULE") => {
      const onlineTest = await strapi.documents(TEST).create({ data: { title: `Progress ${day}`, testType, deliveryMode: "ONLINE",
        ...(testType === "MODULE" ? { module: module.documentId } : { subjectLevel: subjectLevel.documentId }) } });
      const question = await strapi.documents(QUESTION).create({ data: { onlineTest: onlineTest.documentId, body: "Progress points", order: 1,
        points: totalPoints, answerMode: "SINGLE", options: [{ text: "right", isCorrect: true }] } });
      const attempt = await strapi.documents(ATTEMPT).create({ data: { student: owner.documentId, onlineTest: onlineTest.documentId,
        attemptSource: "ONLINE", attemptStatus: status, ...(score === null ? {} : { score }), submittedAt: `2026-06-0${day}T00:00:00.000Z` } });
      return { onlineTest, question, attempt };
    };
    await fixture(2, 9, 66.67);
    await fixture(3, 1, 100);
    const expectedTrend = { data: [
      { date: "2026-06-01T00:00:00.000Z", score: 33.33, totalPoints: 3 },
      { date: "2026-06-02T00:00:00.000Z", score: 66.67, totalPoints: 9 },
      { date: "2026-06-03T00:00:00.000Z", score: 100, totalPoints: 1 },
    ] };
    await t.test("trend preserves stored percentages and statistics use the unweighted submission mean rounded to two decimals", async () => {
      assert.deepEqual(await read("score_trend", "LmsGetScoreTrendResponse"), expectedTrend);
      assert.deepEqual(await read("subject_level_stats", "LmsGetSubjectLevelStatsResponse"), { data: { subjectId, levelId, count: 3, meanScore: 66.67 } });
    });
    await fixture(4, 0, 0);
    await fixture(5, 1, null);
    const draft = await fixture(6, 1, 100, "IN_PROGRESS");
    const entrance = await fixture(7, 1, 100, "SUBMITTED", "ENTRANCE");
    for (const row of [draft, entrance]) await strapi.documents(ANSWER).create({ data: {
      attempt: row.attempt.documentId, question: row.question.documentId, isCorrect: true, pointsAwarded: 1, knowledgePoints: [points[0].documentId],
    } });
    await t.test("zero-point ratios are null; unscored, in-progress and entrance scores do not enter the mean", async () => {
      assert.deepEqual(await read("score_trend", "LmsGetScoreTrendResponse"), { data: [...expectedTrend.data,
        { date: "2026-06-04T00:00:00.000Z", score: null, totalPoints: 0 }] });
      assert.deepEqual(await read("subject_level_stats?from=2026-06-04T00:00:00Z&to=2026-06-04T00:00:00Z", "LmsGetSubjectLevelStatsResponse"),
        { data: { subjectId, levelId, count: 0, meanScore: null } });
      assert.deepEqual(await read("subject_level_stats", "LmsGetSubjectLevelStatsResponse"), { data: { subjectId, levelId, count: 3, meanScore: 66.67 } });
      assert.deepEqual(await read("mastery", "LmsGetMasteryResponse"), expectedMastery);
    });
    await t.test("subject, level and inclusive date bounds narrow eligible work before aggregation", async () => {
      const filters = `subjectId=${subjectId}&levelId=${levelId}&from=2026-06-01T00:00:00Z&to=2026-06-01T00:00:00Z`;
      assert.deepEqual(await read(`mastery?${filters}`, "LmsGetMasteryResponse"), expectedMastery);
      assert.deepEqual(await read(`score_trend?${filters}`, "LmsGetScoreTrendResponse"), { data: [expectedTrend.data[0]] });
      assert.deepEqual(await read(`subject_level_stats?${filters}`, "LmsGetSubjectLevelStatsResponse"), { data: { subjectId, levelId, count: 1, meanScore: 33.33 } });
      for (const filter of [`subjectId=${"z".repeat(24)}`, `levelId=${"z".repeat(24)}`, "from=2027-01-01T00:00:00Z", "to=2025-01-01T00:00:00Z"]) {
        assert.deepEqual(await read(`mastery?${filter}`, "LmsGetMasteryResponse"), { data: [] });
        assert.deepEqual(await read(`score_trend?${filter}`, "LmsGetScoreTrendResponse"), { data: [] });
        const result = await read(`subject_level_stats?${filter}`, "LmsGetSubjectLevelStatsResponse") as { data: { count: number; meanScore: null } };
        assert.equal(result.data.count, 0);
        assert.equal(result.data.meanScore, null);
      }
    });
    await t.test("adding foreign Student work never changes any aggregate", async () => {
      const foreign = await query(USER).findOne({ where: { email: "lms.student.two@idambox.com" } }) as Row;
      const paths = ["mastery", "score_trend", "subject_level_stats"];
      const before = await Promise.all(paths.map(async path => (await get(path)).json()));
      const attempt = await strapi.documents(ATTEMPT).create({ data: { student: foreign.documentId, onlineTest: target.documentId,
        attemptSource: "ONLINE", attemptStatus: "SUBMITTED", score: 100, submittedAt: "2026-06-01T00:00:00.000Z" } });
      await strapi.documents(ANSWER).create({ data: { attempt: attempt.documentId, question: questions[0].documentId,
        isCorrect: true, pointsAwarded: 1, knowledgePoints: points.map(point => point.documentId) } });
      assert.deepEqual(await Promise.all(paths.map(async path => (await get(path)).json())), before);
    });
    const refused = async (path: string, status: number, bearer = token) => {
      const before = await snapshot();
      const response = await get(path, bearer);
      assert.equal(response.status, status, await response.clone().text());
      assert.deepEqual(await snapshot(), before);
    };
    await t.test("invalid IDs, dates and unknown owner, denominator or score keys return 400 without writes or audit events", async () => {
      for (const path of ["mastery", "score_trend", "subject_level_stats"]) for (const filter of [
        "subjectId=123", `levelId=${"A".repeat(24)}`, "from=invalid", "to=2026-02-30T00:00:00Z", "owner=other", "denominator=10", "score=100",
      ]) await refused(`${path}?${filter}`, 400);
    });
    await t.test("cross-application tokens and a Tutor without the Student Progress grant are refused without writes or audit events", async () => {
      const wrongApp = await runtime.token(await runtime.subjectFor("lms.student.one@idambox.com"), "csrm");
      const tutor = await runtime.token(await runtime.subjectFor("lms.tutor@idambox.com"), "lms");
      const role = await query("api::role.role").findOne({ where: { name: "Student", application: { slug: "lms" } }, populate: { functions: true } }) as Row;
      const progress = (role.functions as Row[]).find(row => row.name === "Progress");
      assert.ok(progress);
      for (const path of ["mastery", "score_trend", "subject_level_stats"]) await refused(path, 403, wrongApp);
      await strapi.documents("api::role.role").update({ documentId: role.documentId, data: { functions: { disconnect: [progress.documentId] } } });
      try {
        for (const path of ["mastery", "score_trend", "subject_level_stats"]) await refused(path, 403, tutor);
      } finally {
        await strapi.documents("api::role.role").update({ documentId: role.documentId, data: { functions: { connect: [progress.documentId] } } });
      }
    });
  } finally { await runtime.close(); }
});

test("Tutor linked-class test aggregates and refusals", { timeout: 600_000 }, async (t) => {
  const runtime = await bootLmsEndpointRuntime("lms_cohort_http");
  try {
    const { strapi } = runtime;
    const query = (uid: string) => strapi.db.query(uid as UID.ContentType);
    const tutor = await query(USER).findOne({ where: { email: "lms.tutor@idambox.com" } }) as Row;
    const tutorSubject = await runtime.subjectFor("lms.tutor@idambox.com");
    const token = await runtime.token(tutorSubject, "lms");
    const lmsClass = await query(CLASS).findOne({ where: { className: "LMS Development Class A" },
      populate: { subjectLevel: { populate: { subject: true, level: true } }, students: true } }) as Row;
    const pair = lmsClass.subjectLevel as Row;
    const module = await strapi.documents(MODULE).create({ data: { title: "Cohort", orderIndex: 92, moduleType: "LESSON", lmsClass: lmsClass.documentId } });
    const target = await strapi.documents(TEST).create({ data: { title: "Cohort fixture", testType: "MODULE", deliveryMode: "ONLINE", module: module.documentId } });
    const get = (path: string, bearer = token, testId = target.documentId) => runtime.request(`/api/v1/lms/online_tests/${testId}/${path}`,
      { headers: { authorization: `Bearer ${bearer}` } });
    const read = async (path: string, testId = target.documentId) => {
      const response = await get(path, token, testId);
      assert.equal(response.status, 200, await response.clone().text());
      const result = await response.json();
      validateLmsValue(LMS_SCHEMAS[path.startsWith("score_stats") ? "LmsGetTestScoreStatsResponse" : "LmsGetTestKpCohortResponse"], result);
      return result;
    };
    await t.test("empty linked cohort returns one null score summary and no KP rows", async () => {
      assert.deepEqual(await read("score_stats"), { data: [{ count: 0, meanScore: null, minScore: null, maxScore: null }] });
      assert.deepEqual(await read("kp_cohort"), { data: [] });
    });
    const snapshot = async () => {
      const records: Record<string, unknown> = {};
      for (const uid of Object.keys(strapi.contentTypes).filter(uid => uid.startsWith("api::lms-") || uid === USER || uid.includes("event-log") || uid.includes("job") || uid === "plugin::upload.file")) {
        records[uid] = await query(uid).findMany({ populate: true, orderBy: { documentId: "asc" } });
      }
      return records;
    };
    const refused = async (path: string, status: number, bearer = token, testId = target.documentId) => {
      const before = await snapshot();
      const response = await get(path, bearer, testId);
      assert.equal(response.status, status, await response.clone().text());
      assert.deepEqual(await snapshot(), before);
    };
    const student = (lmsClass.students as Row[])[0];
    const foreign = await query(USER).findOne({ where: { email: "lms.student.two@idambox.com" } }) as Row;
    const foreignClass = await query(CLASS).findOne({ where: { className: "LMS Development Class B" } }) as Row;
    const makeStudent = async (name: string) => strapi.documents(USER).create({ data: {
      email: `cohort.${name}@example.test`, username: `cohort.${name}`, displayName: `Cohort ${name}`, accountStatus: "active", grantsGeneration: 0, protected: false,
    } });
    const second = await makeStudent("second"), third = await makeStudent("third"), draftStudent = await makeStudent("draft"), unscored = await makeStudent("unscored");
    await strapi.documents(CLASS).update({ documentId: lmsClass.documentId, data: {
      students: { connect: [second.documentId, third.documentId, draftStudent.documentId, unscored.documentId] },
    } });
    const points = await query(KP).findMany({ where: { subjectLevel: { documentId: pair.documentId } }, orderBy: { code: "asc" }, limit: 2 }) as Row[];
    assert.equal(points.length, 2);
    const questions: { documentId: string }[] = [];
    for (let order = 0; order < 5; order++) questions.push(await strapi.documents(QUESTION).create({ data: {
      onlineTest: target.documentId, body: `Cohort ${order}`, order, points: order === 0 ? 9 : order === 1 ? 1 : 0,
      answerMode: "SINGLE", options: [{ text: "right", isCorrect: true }],
    } }));
    const attemptFor = async (studentId: string, score: number | null, day: number, status: "SUBMITTED" | "IN_PROGRESS" = "SUBMITTED", testId = target.documentId, source: "ONLINE" | "OMR" = "ONLINE") =>
      strapi.documents(ATTEMPT).create({ data: { student: studentId, onlineTest: testId, attemptSource: source,
        attemptStatus: status, ...(score === null ? {} : { score }), submittedAt: `2026-06-0${day}T00:00:00.000Z` } });
    const firstAttempt = await attemptFor(student.documentId, 33.33, 1);
    for (const [index, question] of questions.entries()) await strapi.documents(ANSWER).create({ data: {
      attempt: firstAttempt.documentId, question: question.documentId, ...(index === 2 ? {} : { isCorrect: index === 0 }),
      pointsAwarded: index === 0 ? 9 : 0,
      ...(index === 3 ? {} : { knowledgePoints: index === 4 ? null : index === 0 ? points.map(point => point.documentId) : [points[0].documentId] }),
    } });
    await t.test("scored submission and answer-link denominators preserve multi-KP, null correctness and missing/null KP semantics", async () => {
      assert.deepEqual(await read("score_stats"), { data: [{ count: 1, meanScore: 33.33, minScore: 33.33, maxScore: 33.33 }] });
      assert.deepEqual(await read("kp_cohort"), { data: [
        { knowledgePointId: points[0].documentId, correct: 1, total: 3, mastery: 1 / 3 },
        { knowledgePointId: points[1].documentId, correct: 1, total: 1, mastery: 1 },
      ].sort((a, b) => a.knowledgePointId.localeCompare(b.knowledgePointId)) });
    });
    const secondAttempt = await attemptFor(second.documentId, 66.67, 2, "SUBMITTED", target.documentId, "OMR");
    await strapi.documents(ANSWER).create({ data: { attempt: secondAttempt.documentId, question: questions[0].documentId,
      isCorrect: false, pointsAwarded: 0, knowledgePoints: [points[1].documentId] } });
    await attemptFor(third.documentId, 100, 3);
    const expectedScore = { data: [{ count: 3, meanScore: 66.67, minScore: 33.33, maxScore: 100 }] };
    const expectedKp = { data: [
      { knowledgePointId: points[0].documentId, correct: 1, total: 3, mastery: 1 / 3 },
      { knowledgePointId: points[1].documentId, correct: 1, total: 2, mastery: 0.5 },
    ].sort((a, b) => a.knowledgePointId.localeCompare(b.knowledgePointId)) };
    await t.test("ONLINE and OMR submitted scores have an unweighted mean rounded to two decimals and pooled KP counts", async () => {
      assert.deepEqual(await read("score_stats"), expectedScore);
      assert.deepEqual(await read("kp_cohort"), expectedKp);
    });
    const draft = await attemptFor(draftStudent.documentId, 0, 4, "IN_PROGRESS");
    await strapi.documents(ANSWER).create({ data: { attempt: draft.documentId, question: questions[0].documentId,
      isCorrect: true, pointsAwarded: 9, knowledgePoints: points.map(point => point.documentId) } });
    await attemptFor(unscored.documentId, null, 5);
    const entrance = await strapi.documents(TEST).create({ data: { title: "Cohort entrance", testType: "ENTRANCE", deliveryMode: "ONLINE", subjectLevel: pair.documentId } });
    const otherModule = await strapi.documents(MODULE).create({ data: { title: "Foreign cohort", orderIndex: 93, moduleType: "LESSON", lmsClass: foreignClass.documentId } });
    const otherTest = await strapi.documents(TEST).create({ data: { title: "Foreign cohort", testType: "MODULE", deliveryMode: "ONLINE", module: otherModule.documentId } });
    for (const testId of [entrance.documentId, otherTest.documentId]) {
      const question = await strapi.documents(QUESTION).create({ data: { onlineTest: testId, body: "Other work", order: 0,
        points: 1, answerMode: "SINGLE", options: [{ text: "right", isCorrect: true }] } });
      const attempt = await attemptFor(student.documentId, 100, 6, "SUBMITTED", testId);
      await strapi.documents(ANSWER).create({ data: { attempt: attempt.documentId, question: question.documentId,
        isCorrect: true, pointsAwarded: 1, knowledgePoints: [points[0].documentId] } });
      await strapi.documents("api::lms-online-test-assignment.lms-online-test-assignment").create({ data: { student: student.documentId, onlineTest: testId } });
    }
    await t.test("in-progress, unscored scores and mixed entrance assignments or other tests do not broaden the target cohort", async () => {
      assert.deepEqual(await read("score_stats"), expectedScore);
      assert.deepEqual(await read("kp_cohort"), expectedKp);
      for (const path of ["score_stats", "kp_cohort"]) {
        await refused(path, 403, token, entrance.documentId);
        await refused(path, 403, token, otherTest.documentId);
      }
    });
    await t.test("foreign-class Students taking and assigned the same test never change either aggregate", async () => {
      const foreignAttempt = await attemptFor(foreign.documentId, 0, 1);
      await strapi.documents(ANSWER).create({ data: { attempt: foreignAttempt.documentId, question: questions[0].documentId,
        isCorrect: true, pointsAwarded: 9, knowledgePoints: points.map(point => point.documentId) } });
      await strapi.documents("api::lms-online-test-assignment.lms-online-test-assignment").create({ data: { student: foreign.documentId, onlineTest: target.documentId } });
      assert.deepEqual(await read("score_stats"), expectedScore);
      assert.deepEqual(await read("kp_cohort"), expectedKp);
    });
    await t.test("Students of the Tutor's other linked classes never enter this test's cohort", async () => {
      await strapi.documents(CLASS).update({ documentId: foreignClass.documentId, data: { tutors: { connect: [tutor.documentId] } } });
      try {
        assert.deepEqual(await read("score_stats"), expectedScore);
        assert.deepEqual(await read("kp_cohort"), expectedKp);
      } finally {
        await strapi.documents(CLASS).update({ documentId: foreignClass.documentId, data: { tutors: { disconnect: [tutor.documentId] } } });
      }
    });
    await t.test("subject, level and inclusive date filters narrow both aggregates before denominators", async () => {
      const filter = `subjectId=${(pair.subject as Row).documentId}&levelId=${(pair.level as Row).documentId}&from=2026-06-02T00:00:00Z&to=2026-06-02T00:00:00Z`;
      assert.deepEqual(await read(`score_stats?${filter}`), { data: [{ count: 1, meanScore: 66.67, minScore: 66.67, maxScore: 66.67 }] });
      assert.deepEqual(await read(`kp_cohort?${filter}`), { data: [{ knowledgePointId: points[1].documentId, correct: 0, total: 1, mastery: 0 }] });
      for (const filter of [`subjectId=${"z".repeat(24)}`, `levelId=${"z".repeat(24)}`, "from=2027-01-01T00:00:00Z", "to=2025-01-01T00:00:00Z"]) {
        assert.deepEqual(await read(`score_stats?${filter}`), { data: [{ count: 0, meanScore: null, minScore: null, maxScore: null }] });
        assert.deepEqual(await read(`kp_cohort?${filter}`), { data: [] });
      }
    });
    await t.test("zero-point tests have null score statistics while KP mastery retains its answer-link denominator", async () => {
      const zeroTest = await strapi.documents(TEST).create({ data: { title: "Zero cohort", testType: "MODULE", deliveryMode: "ONLINE", module: module.documentId } });
      const zeroQuestion = await strapi.documents(QUESTION).create({ data: { onlineTest: zeroTest.documentId, body: "Zero points", order: 0,
        points: 0, answerMode: "SINGLE", options: [{ text: "right", isCorrect: true }] } });
      const zeroAttempt = await attemptFor(student.documentId, 0, 1, "SUBMITTED", zeroTest.documentId);
      await strapi.documents(ANSWER).create({ data: { attempt: zeroAttempt.documentId, question: zeroQuestion.documentId,
        isCorrect: true, pointsAwarded: 0, knowledgePoints: [points[0].documentId] } });
      assert.deepEqual(await read("score_stats", zeroTest.documentId), { data: [{ count: 0, meanScore: null, minScore: null, maxScore: null }] });
      assert.deepEqual(await read("kp_cohort", zeroTest.documentId), { data: [{ knowledgePointId: points[0].documentId, correct: 1, total: 1, mastery: 1 }] });
    });
    await t.test("invalid filter IDs, dates and unknown keys return 400 without records or audit events", async () => {
      for (const path of ["score_stats", "kp_cohort"]) for (const filter of ["subjectId=123", `levelId=${"A".repeat(24)}`,
        "from=invalid", "to=2026-02-30T00:00:00Z", "studentId=other", "denominator=10", "score=100"]) {
        await refused(`${path}?${filter}`, 400);
      }
    });
    await t.test("a Student and a dual-client CSRM token are refused without records or audit events", async () => {
      const studentToken = await runtime.token(await runtime.subjectFor("lms.student.one@idambox.com"), "lms");
      const wrongApp = await runtime.token(tutorSubject, "csrm");
      for (const path of ["score_stats", "kp_cohort"]) {
        await refused(path, 403, studentToken);
        await refused(path, 403, wrongApp);
      }
    });
    await t.test("a linked Tutor who is also a foreign-class Student gets only Tutor cohort inputs", async () => {
      await strapi.documents(CLASS).update({ documentId: foreignClass.documentId, data: { students: { connect: [tutor.documentId] } } });
      const ownAttempt = await attemptFor(tutor.documentId, 0, 1);
      await strapi.documents(ANSWER).create({ data: { attempt: ownAttempt.documentId, question: questions[0].documentId,
        isCorrect: true, pointsAwarded: 9, knowledgePoints: points.map(point => point.documentId) } });
      await attemptFor(tutor.documentId, 100, 1, "SUBMITTED", otherTest.documentId);
      assert.deepEqual(await read("score_stats"), expectedScore);
      assert.deepEqual(await read("kp_cohort"), expectedKp);
      for (const path of ["score_stats", "kp_cohort"]) await refused(path, 403, token, otherTest.documentId);
    });
    await t.test("revoking the explicit Tutor class link refuses both aggregates without records or audit events", async () => {
      await strapi.documents(CLASS).update({ documentId: lmsClass.documentId, data: { tutors: { disconnect: [tutor.documentId] } } });
      for (const path of ["score_stats", "kp_cohort"]) await refused(path, 403);
    });
  } finally { await runtime.close(); }
});
