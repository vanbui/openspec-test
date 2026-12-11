import assert from "node:assert/strict";
import test from "node:test";
import path from "node:path";
import { assertPlacementResponse } from "./helpers/lms-placement-response";
import { bootExamRuntime, TOKEN, type ExamRow } from "./helpers/lms-exam-runtime";
import { bootLmsEndpointRuntime, createLmsMatrixFixtures, assertLmsMatrixLedger, assertLmsRefusal,
  assertLmsResponse, lmsLedger, type LmsMatrixRow, type LmsMatrixActor } from "./helpers/lms-endpoint-runtime";

test("exam credentials stay isolated from bearer LMS and CSRM admission", { timeout: 600_000 }, async t => {
  const runtime = await bootExamRuntime("exam_matrix");
  try {
    const fixture = await runtime.make(), token = await runtime.issue(fixture.assignment.documentId);
    const bearer = await runtime.token(await runtime.subjectFor("lms.student.one@idambox.com"));
    for (const route of ["/api/v1/lms/classes", "/api/v1/assessment_requests"]) await t.test(`exam header on ${route} returns 401`, async () => {
      const response = await runtime.httpRequest(route, { headers: { "x-lms-exam-token": token } });
      assert.equal(response.status, 401, await response.text());
    });
    const routes = [["GET", "/session", undefined], ["POST", "/attempt", { data: {} }],
      ["PUT", "/attempt", { data: { answers: [] } }], ["POST", "/attempt/submit", { data: {} }]] as const;
    for (const [method, suffix, body] of routes) {
      const response = await runtime.request(method, suffix, undefined, body, { authorization: `Bearer ${bearer}` });
      assert.equal(response.status, 404, await response.text());
    }
    await runtime.ok(await runtime.request("GET", "/session", token, undefined, { authorization: "Bearer invalid" }), "LmsExamSessionResponse");
    await t.test("foreign-test admission cannot enter the attempt service", async () => {
      const other = await runtime.make();
      const admission = await runtime.service.resolveExamToken(runtime.host, token);
      const { serveOnlineTests } = require(path.join(runtime.host.dirs.dist.root, "src/lms/attempts/start-save.js")) as typeof import("../src/lms/attempts/start-save");
      await assert.rejects(serveOnlineTests(runtime.host, { state: {}, params: { testId: other.test.documentId },
        request: { body: { data: {} } } }, "start-online-test-attempt", { ...admission, operation: "start-exam-attempt" }),
      { status: 404, name: "NotFoundError", message: "Exam link unavailable." });
    });
    const dead: { name: string; token: string }[] = [];
    const superseded = await runtime.make(), supersededToken = await runtime.issue(superseded.assignment.documentId);
    await runtime.issue(superseded.assignment.documentId); dead.push({ name: "superseded", token: supersededToken });
    const revoked = await runtime.make(), revokedToken = await runtime.issue(revoked.assignment.documentId);
    await runtime.service.revokeAssignment(runtime.host, revoked.assignment.documentId, 1); dead.push({ name: "revoked", token: revokedToken });
    const submitted = await runtime.make(), submittedToken = await runtime.issue(submitted.assignment.documentId);
    await runtime.ok(await runtime.request("POST", "/attempt", submittedToken, { data: {} }), "LmsStartOnlineTestAttemptResponse");
    await runtime.ok(await runtime.request("POST", "/attempt/submit", submittedToken, { data: {} }), "LmsExamSubmitResponse");
    dead.push({ name: "submitted", token: submittedToken });
    const expired = await runtime.make(), expiredToken = await runtime.issue(expired.assignment.documentId);
    const expiredRow = await runtime.host.db.query(TOKEN).findOne({ where: { tokenHash: runtime.service.hashExamToken(expiredToken) } }) as ExamRow;
    await runtime.host.db.connection(runtime.host.db.metadata.get(TOKEN).tableName).where({ id: expiredRow.id }).update({ expires_at: new Date(Date.now() - 1000).toISOString() });
    dead.push({ name: "expired", token: expiredToken });
    for (const row of dead) await t.test(`${row.name} token returns uniform 404 on every exam operation`, async () => {
      for (const [method, suffix, body] of routes) {
        const response = await runtime.request(method, suffix, row.token, body);
        assert.equal(response.status, 404);
        assert.deepEqual(await response.json(), { data: null, error: { status: 404, name: "NotFoundError", message: "Exam link unavailable." } });
      }
    });
    process.env.IDAMBOX_APP_LMS_ENABLED = "false";
    try {
      for (const [method, suffix, body] of routes) {
        const response = await runtime.request(method, suffix, token, body);
        assert.equal(response.status, 404);
        assert.deepEqual(await response.json(), { data: null, error: { status: 404, name: "NotFoundError", message: "Exam link unavailable." } });
      }
    } finally { process.env.IDAMBOX_APP_LMS_ENABLED = "true"; }
  } finally { await runtime.close(); }
});

// Null marks an actor that does not apply to this security boundary. Every numeric cell is exercised.
// A presented credential that does not resolve (bad signature, expired) is refused with 403, never 401 (docs/adr/0004);
// only a request without credentials is 401. Student is an implicit birthright role, so a person with no LMS enrolment
// is admitted as a Student and sees only empty scoped collections, a 404 for the own profile and 403 for any record.
export const LMS_MATRIX_ROWS: LmsMatrixRow[] = [
  {"row": "01", "method": "GET", "path": "/api/v1/me/access", "security": "bearer+grant", "functionAPI": "function.dashboard.dashboard.api.01", "scope": {"resource": "access", "kind": "self", "student": "self", "tutor": "self"}, "projection": "existing platform access", "actors": {"student1": 200, "student2": 200, "tutor": 200, "unlinkedTutor": 200, "dualCsrm": 403, "dualLmsUnlinked": 200, "dualLmsLinked": 200, "anonymous": 401, "noLms": 200, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "02", "method": "GET", "path": "/api/v1/lms/me/profile", "security": "bearer+grant", "functionAPI": "function.profile.profile.api.01", "scope": {"resource": "learner-profile", "kind": "self", "student": "self", "tutor": "self"}, "projection": "learner-profile", "actors": {"student1": 200, "student2": 200, "tutor": 200, "unlinkedTutor": 200, "dualCsrm": 403, "dualLmsUnlinked": 200, "dualLmsLinked": 200, "anonymous": 401, "noLms": 404, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "03", "method": "PUT", "path": "/api/v1/lms/me/profile", "security": "bearer+grant", "functionAPI": "function.profile.profile.api.02", "scope": {"resource": "learner-profile", "kind": "write", "student": "self", "tutor": "self"}, "projection": "learner-profile", "actors": {"student1": 200, "student2": 200, "tutor": 200, "unlinkedTutor": 200, "dualCsrm": 403, "dualLmsUnlinked": 200, "dualLmsLinked": 200, "anonymous": 401, "noLms": 404, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "04", "method": "GET", "path": "/api/v1/lms/classes", "security": "bearer+grant", "functionAPI": "function.classes.classes.api.01", "scope": {"resource": "class", "kind": "collection", "student": "member-classes", "tutor": "tutored-classes"}, "projection": "class", "actors": {"student1": 200, "student2": 200, "tutor": 200, "unlinkedTutor": 200, "dualCsrm": 403, "dualLmsUnlinked": 200, "dualLmsLinked": 200, "anonymous": 401, "noLms": 200, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "05", "method": "GET", "path": "/api/v1/lms/classes/{classId}", "security": "bearer+grant", "functionAPI": "function.classes.classes.api.02", "scope": {"resource": "class", "kind": "entity", "student": "member-class", "tutor": "tutored-class"}, "projection": "class", "actors": {"student1": 200, "student2": 403, "tutor": 200, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 200, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "06", "method": "GET", "path": "/api/v1/lms/announcements", "security": "bearer+grant", "functionAPI": "function.classes.announcements.api.01", "scope": {"resource": "announcement", "kind": "collection", "student": "student-announcements", "tutor": "tutor-announcements"}, "projection": "announcement", "actors": {"student1": 200, "student2": 200, "tutor": 200, "unlinkedTutor": 200, "dualCsrm": 403, "dualLmsUnlinked": 200, "dualLmsLinked": 200, "anonymous": 401, "noLms": 200, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "07", "method": "GET", "path": "/api/v1/lms/announcements/{announcementId}", "security": "bearer+grant", "functionAPI": "function.classes.announcements.api.02", "scope": {"resource": "announcement", "kind": "entity", "student": "student-announcement", "tutor": "tutor-announcement"}, "projection": "announcement", "actors": {"student1": 200, "student2": 403, "tutor": 200, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 200, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "08", "method": "GET", "path": "/api/v1/lms/materials", "security": "bearer+grant", "functionAPI": "function.classes.materials.api.01", "scope": {"resource": "material", "kind": "collection", "student": "student-module-content", "tutor": "tutor-module-content"}, "projection": "material", "actors": {"student1": 200, "student2": 200, "tutor": 200, "unlinkedTutor": 200, "dualCsrm": 403, "dualLmsUnlinked": 200, "dualLmsLinked": 200, "anonymous": 401, "noLms": 200, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "09", "method": "GET", "path": "/api/v1/lms/materials/{materialId}", "security": "bearer+grant", "functionAPI": "function.classes.materials.api.02", "scope": {"resource": "material", "kind": "entity", "student": "student-material", "tutor": "tutor-material"}, "projection": "material", "actors": {"student1": 200, "student2": 403, "tutor": 200, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 200, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "10", "method": "GET", "path": "/api/v1/lms/files/{fileId}", "security": "bearer+grant", "functionAPI": "function.classes.materials.api.03", "scope": {"resource": "file", "kind": "entity", "student": "student-file", "tutor": "tutor-file"}, "projection": "authorized bounded private bytes", "actors": {"student1": 200, "student2": 403, "tutor": 200, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 200, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "11", "method": "GET", "path": "/api/v1/lms/writing_homeworks", "security": "bearer+grant", "functionAPI": "function.homework.homework.api.01", "scope": {"resource": "writing-homework", "kind": "collection", "student": "student-homeworks", "tutor": "tutor-homeworks"}, "projection": "writing-homework", "actors": {"student1": 200, "student2": 200, "tutor": 200, "unlinkedTutor": 200, "dualCsrm": 403, "dualLmsUnlinked": 200, "dualLmsLinked": 200, "anonymous": 401, "noLms": 200, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "12", "method": "GET", "path": "/api/v1/lms/writing_homeworks/{homeworkId}", "security": "bearer+grant", "functionAPI": "function.homework.homework.api.02", "scope": {"resource": "writing-homework", "kind": "entity", "student": "student-homework", "tutor": "tutor-homework"}, "projection": "writing-homework", "actors": {"student1": 200, "student2": 403, "tutor": 200, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 200, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "13", "method": "GET", "path": "/api/v1/lms/writing_homeworks/feed", "security": "bearer+grant", "functionAPI": "function.homework.homework.api.03", "scope": {"resource": "writing-homework", "kind": "collection", "student": "student-open-homeworks"}, "projection": "writing-homework", "actors": {"student1": 200, "student2": 200, "tutor": 200, "unlinkedTutor": 200, "dualCsrm": 403, "dualLmsUnlinked": 200, "dualLmsLinked": 200, "anonymous": 401, "noLms": 200, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "14", "method": "POST", "path": "/api/v1/lms/writing_submissions", "security": "bearer+grant", "functionAPI": "function.homework.submission.api.01", "scope": {"resource": "writing-submission", "kind": "create", "student": "submission-create"}, "projection": "writing-submission", "actors": {"student1": 200, "student2": 403, "tutor": 403, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 403, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "15", "method": "PUT", "path": "/api/v1/lms/writing_submissions/{submissionId}", "security": "bearer+grant", "functionAPI": "function.homework.submission.api.02", "scope": {"resource": "writing-submission", "kind": "write", "student": "own-draft-submission"}, "projection": "writing-submission", "actors": {"student1": 200, "student2": 403, "tutor": 403, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 403, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "16", "method": "POST", "path": "/api/v1/lms/writing_submissions/{submissionId}/submit", "security": "bearer+grant", "functionAPI": "function.homework.submission.api.03", "scope": {"resource": "writing-submission", "kind": "action", "student": "own-submittable-submission"}, "projection": "writing-submission", "actors": {"student1": 200, "student2": 403, "tutor": 403, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 403, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "17", "method": "GET", "path": "/api/v1/lms/writing_submissions", "security": "bearer+grant", "functionAPI": "function.submissions.read.api.01", "scope": {"resource": "writing-submission", "kind": "collection", "student": "own-submissions", "tutor": "tutored-submissions"}, "projection": "writing-submission", "actors": {"student1": 200, "student2": 200, "tutor": 200, "unlinkedTutor": 200, "dualCsrm": 403, "dualLmsUnlinked": 200, "dualLmsLinked": 200, "anonymous": 401, "noLms": 200, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "18", "method": "GET", "path": "/api/v1/lms/writing_submissions/{submissionId}", "security": "bearer+grant", "functionAPI": "function.submissions.read.api.02", "scope": {"resource": "writing-submission", "kind": "entity", "student": "student-submission", "tutor": "tutor-submission"}, "projection": "writing-submission", "actors": {"student1": 200, "student2": 403, "tutor": 200, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 200, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "19", "method": "GET", "path": "/api/v1/lms/online_tests", "security": "bearer+grant", "functionAPI": "function.tests.tests.api.01", "scope": {"resource": "online-test", "kind": "collection", "student": "student-tests"}, "projection": "online-test", "actors": {"student1": 200, "student2": 200, "tutor": 200, "unlinkedTutor": 200, "dualCsrm": 403, "dualLmsUnlinked": 200, "dualLmsLinked": 200, "anonymous": 401, "noLms": 200, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "20", "method": "POST", "path": "/api/v1/lms/online_tests/{testId}/attempts", "security": "bearer+grant", "functionAPI": "function.tests.tests.api.02", "scope": {"resource": "attempt", "kind": "create", "student": "attempt-create"}, "projection": "online-test-attempt", "actors": {"student1": 200, "student2": 403, "tutor": 403, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 403, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "21", "method": "PUT", "path": "/api/v1/lms/online_tests/{testId}/attempts/{attemptId}", "security": "bearer+grant", "functionAPI": "function.tests.tests.api.03", "scope": {"resource": "attempt", "kind": "write", "student": "own-in-progress-attempt"}, "projection": "online-test-attempt", "actors": {"student1": 200, "student2": 403, "tutor": 403, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 403, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "22", "method": "POST", "path": "/api/v1/lms/online_tests/{testId}/attempts/{attemptId}/submit", "security": "bearer+grant", "functionAPI": "function.tests.tests.api.04", "scope": {"resource": "attempt", "kind": "action", "student": "own-submittable-attempt"}, "projection": "online-test-attempt", "actors": {"student1": 200, "student2": 403, "tutor": 403, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 403, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "23", "method": "GET", "path": "/api/v1/lms/online_tests/{testId}/result", "security": "bearer+grant", "functionAPI": "function.tests.tests.api.05", "scope": {"resource": "attempt", "kind": "entity", "student": "own-submitted-attempt"}, "projection": "online-test-attempt", "actors": {"student1": 200, "student2": 403, "tutor": 403, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 403, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "24", "method": "GET", "path": "/api/v1/lms/question_sets", "security": "bearer+grant", "functionAPI": "function.practice.practice.api.01", "scope": {"resource": "question-set", "kind": "collection", "student": "own-question-sets"}, "projection": "question-set", "actors": {"student1": 200, "student2": 200, "tutor": 200, "unlinkedTutor": 200, "dualCsrm": 403, "dualLmsUnlinked": 200, "dualLmsLinked": 200, "anonymous": 401, "noLms": 200, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "25", "method": "GET", "path": "/api/v1/lms/practice/{subjectId}", "security": "bearer+grant", "functionAPI": "function.practice.practice.api.02", "scope": {"resource": "question-set", "kind": "collection", "student": "own-practice-sets"}, "projection": "question-set", "actors": {"student1": 200, "student2": 200, "tutor": 200, "unlinkedTutor": 200, "dualCsrm": 403, "dualLmsUnlinked": 200, "dualLmsLinked": 200, "anonymous": 401, "noLms": 200, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "26", "method": "POST", "path": "/api/v1/lms/practice/{subjectId}/attempts", "security": "bearer+grant", "functionAPI": "function.practice.practice.api.03", "scope": {"resource": "practice-attempt", "kind": "create", "student": "practice-attempt-create"}, "projection": "question-attempt", "actors": {"student1": 200, "student2": 403, "tutor": 403, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 403, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "27", "method": "GET", "path": "/api/v1/lms/progress/mastery", "security": "bearer+grant", "functionAPI": "function.progress.progress.api.01", "scope": {"resource": "progress", "kind": "aggregate", "student": "own-progress"}, "projection": "scoped aggregate only", "actors": {"student1": 200, "student2": 200, "tutor": 200, "unlinkedTutor": 200, "dualCsrm": 403, "dualLmsUnlinked": 200, "dualLmsLinked": 200, "anonymous": 401, "noLms": 200, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "28", "method": "GET", "path": "/api/v1/lms/progress/score_trend", "security": "bearer+grant", "functionAPI": "function.progress.progress.api.02", "scope": {"resource": "progress", "kind": "aggregate", "student": "own-progress"}, "projection": "scoped aggregate only", "actors": {"student1": 200, "student2": 200, "tutor": 200, "unlinkedTutor": 200, "dualCsrm": 403, "dualLmsUnlinked": 200, "dualLmsLinked": 200, "anonymous": 401, "noLms": 200, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "29", "method": "GET", "path": "/api/v1/lms/progress/subject_level_stats", "security": "bearer+grant", "functionAPI": "function.progress.progress.api.03", "scope": {"resource": "progress", "kind": "aggregate", "student": "own-progress"}, "projection": "scoped aggregate only", "actors": {"student1": 200, "student2": 200, "tutor": 200, "unlinkedTutor": 200, "dualCsrm": 403, "dualLmsUnlinked": 200, "dualLmsLinked": 200, "anonymous": 401, "noLms": 200, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "30", "method": "GET", "path": "/api/v1/lms/writing_submissions/counts", "security": "bearer+grant", "functionAPI": "function.marking.queue.api.01", "scope": {"resource": "writing-submission", "kind": "aggregate", "tutor": "tutored-submissions"}, "projection": "scoped aggregate only", "actors": {"student1": 403, "student2": 403, "tutor": 200, "unlinkedTutor": 200, "dualCsrm": 403, "dualLmsUnlinked": 200, "dualLmsLinked": 200, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "31", "method": "PUT", "path": "/api/v1/lms/writing_submissions/{submissionId}/marking", "security": "bearer+grant", "functionAPI": "function.marking.workspace.api.01", "scope": {"resource": "writing-submission", "kind": "write", "tutor": "tutor-submission"}, "projection": "writing-submission", "actors": {"student1": 403, "student2": 403, "tutor": 200, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 200, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "32", "method": "POST", "path": "/api/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs", "security": "bearer+grant", "functionAPI": "function.marking.workspace.api.02", "scope": {"resource": "writing-submission", "kind": "action", "tutor": "tutor-submission"}, "projection": "closed unavailable error after admission/scope; no success/job payload", "actors": {"student1": 403, "student2": 403, "tutor": 503, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 503, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "33", "method": "GET", "path": "/api/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs/latest", "security": "bearer+grant", "functionAPI": "function.marking.workspace.api.03", "scope": {"resource": "job", "kind": "entity", "tutor": "tutor-submission"}, "projection": "job", "actors": {"student1": 403, "student2": 403, "tutor": 200, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 200, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "34", "method": "POST", "path": "/api/v1/lms/writing_submissions/{submissionId}/reset", "security": "bearer+grant", "functionAPI": "function.marking.workspace.api.04", "scope": {"resource": "writing-submission", "kind": "action", "tutor": "tutor-submission"}, "projection": "writing-submission", "actors": {"student1": 403, "student2": 403, "tutor": 200, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 200, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "35", "method": "POST", "path": "/api/v1/lms/writing_submissions/{submissionId}/publish", "security": "bearer+grant", "functionAPI": "function.marking.publish_api.api.01", "scope": {"resource": "writing-submission", "kind": "action", "tutor": "tutor-submission"}, "projection": "writing-submission", "actors": {"student1": 403, "student2": 403, "tutor": 200, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 200, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "36", "method": "GET", "path": "/api/v1/lms/online_tests/{testId}/preview", "security": "bearer+grant", "functionAPI": "function.tests.tutor_insights.api.01", "scope": {"resource": "online-test", "kind": "entity", "tutor": "tutored-module-test"}, "projection": "online-test", "actors": {"student1": 403, "student2": 403, "tutor": 200, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 200, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "37", "method": "GET", "path": "/api/v1/lms/online_tests/{testId}/score_stats", "security": "bearer+grant", "functionAPI": "function.tests.tutor_insights.api.02", "scope": {"resource": "online-test", "kind": "aggregate", "tutor": "tutored-module-test"}, "projection": "scoped aggregate only", "actors": {"student1": 403, "student2": 403, "tutor": 200, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 200, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "38", "method": "GET", "path": "/api/v1/lms/online_tests/{testId}/kp_cohort", "security": "bearer+grant", "functionAPI": "function.tests.tutor_insights.api.03", "scope": {"resource": "online-test", "kind": "aggregate", "tutor": "tutored-module-test"}, "projection": "scoped aggregate only", "actors": {"student1": 403, "student2": 403, "tutor": 200, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 200, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "39", "method": "GET", "path": "/api/v1/lms/modules", "security": "bearer+grant", "functionAPI": "function.classes.classes.api.03", "scope": {"resource": "module", "kind": "collection", "student": "student-modules", "tutor": "tutor-modules"}, "projection": "module", "actors": {"student1": 200, "student2": 200, "tutor": 200, "unlinkedTutor": 200, "dualCsrm": 403, "dualLmsUnlinked": 200, "dualLmsLinked": 200, "anonymous": 401, "noLms": 200, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "40", "method": "GET", "path": "/api/v1/lms/modules/{moduleId}", "security": "bearer+grant", "functionAPI": "function.classes.classes.api.04", "scope": {"resource": "module", "kind": "entity", "student": "student-module", "tutor": "tutor-module"}, "projection": "module", "actors": {"student1": 200, "student2": 403, "tutor": 200, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 200, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "41", "method": "GET", "path": "/api/v1/lms/class_recordings/{recordingId}", "security": "bearer+grant", "functionAPI": "function.classes.materials.api.04", "scope": {"resource": "class-recording", "kind": "entity", "student": "student-class-recording", "tutor": "tutor-class-recording"}, "projection": "class-recording", "actors": {"student1": 200, "student2": 403, "tutor": 200, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 200, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "42", "method": "GET", "path": "/api/v1/lms/homework_videos/{videoId}", "security": "bearer+grant", "functionAPI": "function.classes.materials.api.05", "scope": {"resource": "homework-video", "kind": "entity", "student": "student-homework-video", "tutor": "tutor-homework-video"}, "projection": "homework-video", "actors": {"student1": 200, "student2": 403, "tutor": 200, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 200, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "43", "method": "POST", "path": "/api/v1/lms/question_sets/materialize", "security": "bearer+grant", "functionAPI": "function.practice.practice.api.04", "scope": {"resource": "question-set", "kind": "create", "student": "materialize-owned-attempt", "tutor": null}, "projection": "question-set", "actors": {"student1": 200, "student2": 403, "tutor": 403, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 403, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "44", "method": "GET", "path": "/api/v1/lms/public/campuses", "security": "public", "functionAPI": null, "scope": {"resource": "public-selection", "kind": "collection"}, "projection": "selection labels and documentIds only", "actors": {"student1": null, "student2": null, "tutor": null, "unlinkedTutor": null, "dualCsrm": null, "dualLmsUnlinked": null, "dualLmsLinked": null, "anonymous": 200, "noLms": null, "inactive": null, "invalidSignature": null, "expired": null, "appDisabled": 403, "seedDisabled": null, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "45", "method": "GET", "path": "/api/v1/lms/public/classes", "security": "public", "functionAPI": null, "scope": {"resource": "public-selection", "kind": "collection"}, "projection": "selection labels and documentIds only", "actors": {"student1": null, "student2": null, "tutor": null, "unlinkedTutor": null, "dualCsrm": null, "dualLmsUnlinked": null, "dualLmsLinked": null, "anonymous": 200, "noLms": null, "inactive": null, "invalidSignature": null, "expired": null, "appDisabled": 403, "seedDisabled": null, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "46", "method": "POST", "path": "/api/v1/lms/enrolments", "security": "public", "functionAPI": null, "scope": {"resource": "enrolment", "kind": "create"}, "projection": "generic identical accepted/duplicate acknowledgment", "actors": {"student1": null, "student2": null, "tutor": null, "unlinkedTutor": null, "dualCsrm": null, "dualLmsUnlinked": null, "dualLmsLinked": null, "anonymous": 200, "noLms": null, "inactive": null, "invalidSignature": null, "expired": null, "appDisabled": 403, "seedDisabled": null, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}},
  {"row": "47", "method": "POST", "path": "/lms/enrolments/{enrolmentId}/approve", "security": "admin", "functionAPI": null, "scope": {"resource": "enrolment", "kind": "action"}, "projection": "authorized admin approval result; no raw contact/token/credential", "actors": {"student1": 401, "student2": 401, "tutor": 401, "unlinkedTutor": 401, "dualCsrm": 401, "dualLmsUnlinked": 401, "dualLmsLinked": 401, "anonymous": 401, "noLms": 401, "inactive": 401, "invalidSignature": 401, "expired": 401, "appDisabled": 403, "seedDisabled": null, "adminNoSession": 401, "adminNoPermission": 403, "adminPermitted": 200}}
  ,{"row": "test-detail", "method": "GET", "path": "/api/v1/lms/online_tests/{testId}", "security": "bearer+grant", "functionAPI": "functionApi.tests.getOnlineTest", "scope": {"resource": "online-test", "kind": "entity", "student": "student-test"}, "projection": "online-test", "actors": {"student1": 200, "student2": 403, "tutor": 403, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 403, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}}
  ,{"row": "practice-topics", "method": "GET", "path": "/api/v1/lms/practice/{subjectId}/topics", "security": "bearer+grant", "functionAPI": "functionApi.practice.listPracticeTopics", "scope": {"resource": "question-set", "kind": "collection", "student": "enrolled-practice-topics"}, "projection": "practice-topic", "actors": {"student1": 200, "student2": 200, "tutor": 200, "unlinkedTutor": 200, "dualCsrm": 403, "dualLmsUnlinked": 200, "dualLmsLinked": 200, "anonymous": 401, "noLms": 200, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}}
  ,{"row": "amend-writing-mark", "method": "POST", "path": "/api/v1/lms/writing_submissions/{submissionId}/amend", "security": "bearer+grant", "functionAPI": "functionApi.marking.amendWritingMark", "scope": {"resource": "writing-submission", "kind": "action", "tutor": "tutor-submission"}, "projection": "writing-submission", "actors": {"student1": 403, "student2": 403, "tutor": 200, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 200, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}}
  ,{"row": "tutor-gradebook", "method": "GET", "path": "/api/v1/lms/classes/{classId}/gradebook", "security": "bearer+grant", "functionAPI": "functionApi.classes.getClassGradebook", "scope": {"resource": "class", "kind": "aggregate", "tutor": "tutored-class"}, "projection": "tutor-gradebook", "actors": {"student1": 403, "student2": 403, "tutor": 200, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 200, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}}
  ,{"row": "tutor-student", "method": "GET", "path": "/api/v1/lms/tutor/students/{studentId}", "security": "bearer+grant", "functionAPI": "functionApi.classes.getTutoredStudent", "scope": {"resource": "class", "kind": "aggregate", "tutor": "tutored-student"}, "projection": "tutor-student", "actors": {"student1": 403, "student2": 403, "tutor": 200, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 200, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}}
  ,{"row": "tutor-test-insights", "method": "GET", "path": "/api/v1/lms/online_tests/{testId}/insights", "security": "bearer+grant", "functionAPI": "functionApi.tests.getTestInsights", "scope": {"resource": "online-test", "kind": "aggregate", "tutor": "tutored-module-test"}, "projection": "tutor-test-insights", "actors": {"student1": 403, "student2": 403, "tutor": 200, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 200, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}}
  ,{"row": "timetable-sessions", "method": "GET", "path": "/api/v1/lms/sessions", "security": "bearer+grant", "functionAPI": "functionApi.timetable.listSessions", "scope": {"resource": "session", "kind": "collection", "student": "student-sessions", "tutor": "tutor-sessions"}, "projection": "timetable-sessions", "actors": {"student1": 200, "student2": 200, "tutor": 200, "unlinkedTutor": 200, "dualCsrm": 403, "dualLmsUnlinked": 200, "dualLmsLinked": 200, "anonymous": 401, "noLms": 200, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}}
  ,{"row": "session-roll", "method": "GET", "path": "/api/v1/lms/sessions/{sessionId}/roll", "security": "bearer+grant", "functionAPI": "functionApi.attendance.getSessionRoll", "scope": {"resource": "session", "kind": "entity", "tutor": "tutor-session"}, "projection": "session-roll", "actors": {"student1": 403, "student2": 403, "tutor": 200, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 200, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}}
  ,{"row": "record-session-roll", "method": "PUT", "path": "/api/v1/lms/sessions/{sessionId}/roll", "security": "bearer+grant", "functionAPI": "functionApi.attendance.recordSessionRoll", "scope": {"resource": "session", "kind": "action", "tutor": "tutor-session"}, "projection": "session-roll", "actors": {"student1": 403, "student2": 403, "tutor": 200, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 200, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}}
  ,{"row": "own-attendance", "method": "GET", "path": "/api/v1/lms/attendance", "security": "bearer+grant", "functionAPI": "functionApi.attendance.listOwnAttendance", "scope": {"resource": "attendance", "kind": "collection", "student": "own-attendance"}, "projection": "own-attendance", "actors": {"student1": 200, "student2": 200, "tutor": 200, "unlinkedTutor": 200, "dualCsrm": 403, "dualLmsUnlinked": 200, "dualLmsLinked": 200, "anonymous": 401, "noLms": 200, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}}
  ,{"row": "family-enrolment", "method": "POST", "path": "/api/v1/lms/family_enrolments", "security": "public", "functionAPI": null, "scope": {"resource": "enrolment", "kind": "create"}, "projection": "generic identical accepted/duplicate acknowledgment", "actors": {"student1": null, "student2": null, "tutor": null, "unlinkedTutor": null, "dualCsrm": null, "dualLmsUnlinked": null, "dualLmsLinked": null, "anonymous": 200, "noLms": null, "inactive": null, "invalidSignature": null, "expired": null, "appDisabled": 403, "seedDisabled": null, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}}
  ,{"row": "children", "method": "GET", "path": "/api/v1/lms/me/children", "security": "bearer+grant", "functionAPI": "functionApi.family.listChildren", "scope": {"resource": "child", "kind": "self", "parent": "self"}, "projection": "children", "actors": {"student1": 403, "student2": 403, "tutor": 403, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 403, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}}
  ,{"row": "child-sessions", "method": "GET", "path": "/api/v1/lms/children/{studentId}/sessions", "security": "bearer+grant", "functionAPI": "functionApi.family.listChildSessions", "scope": {"resource": "child", "kind": "entity", "parent": "linked-child"}, "projection": "child-sessions", "actors": {"student1": 403, "student2": 403, "tutor": 403, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 403, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}}
  ,{"row": "child-work", "method": "GET", "path": "/api/v1/lms/children/{studentId}/work", "security": "bearer+grant", "functionAPI": "functionApi.family.getChildWork", "scope": {"resource": "child", "kind": "entity", "parent": "linked-child"}, "projection": "child-work", "actors": {"student1": 403, "student2": 403, "tutor": 403, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 403, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}}
  ,{"row": "child-results", "method": "GET", "path": "/api/v1/lms/children/{studentId}/results", "security": "bearer+grant", "functionAPI": "functionApi.family.listChildResults", "scope": {"resource": "child", "kind": "entity", "parent": "linked-child"}, "projection": "child-results", "actors": {"student1": 403, "student2": 403, "tutor": 403, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 403, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}}
  ,{"row": "child-attendance", "method": "GET", "path": "/api/v1/lms/children/{studentId}/attendance", "security": "bearer+grant", "functionAPI": "functionApi.family.listChildAttendance", "scope": {"resource": "child", "kind": "entity", "parent": "linked-child"}, "projection": "child-attendance", "actors": {"student1": 403, "student2": 403, "tutor": 403, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 403, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}}
  ,{"row": "child-progress", "method": "GET", "path": "/api/v1/lms/children/{studentId}/progress", "security": "bearer+grant", "functionAPI": "functionApi.family.getChildProgress", "scope": {"resource": "child", "kind": "entity", "parent": "linked-child"}, "projection": "child-progress", "actors": {"student1": 403, "student2": 403, "tutor": 403, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 403, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}}
  ,{"row": "child-consents", "method": "GET", "path": "/api/v1/lms/children/{studentId}/consents", "security": "bearer+grant", "functionAPI": "functionApi.family.getChildConsents", "scope": {"resource": "child", "kind": "entity", "parent": "linked-child"}, "projection": "child-consents", "actors": {"student1": 403, "student2": 403, "tutor": 403, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 403, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}}
  ,{"row": "record-child-consents", "method": "PUT", "path": "/api/v1/lms/children/{studentId}/consents", "security": "bearer+grant", "functionAPI": "functionApi.family.recordChildConsents", "scope": {"resource": "child", "kind": "action", "parent": "linked-child"}, "projection": "child-consents", "actors": {"student1": 403, "student2": 403, "tutor": 403, "unlinkedTutor": 403, "dualCsrm": 403, "dualLmsUnlinked": 403, "dualLmsLinked": 403, "anonymous": 401, "noLms": 403, "inactive": 403, "invalidSignature": 403, "expired": 403, "appDisabled": 403, "seedDisabled": 403, "adminNoSession": null, "adminNoPermission": null, "adminPermitted": null}}
];

LMS_MATRIX_ROWS.push({ row: "admin-list-enrolments", method: "GET", path: "/api/v1/lms/admin/enrolments", security: "bearer+grant",
  functionAPI: "functionApi.admin.listEnrolments", scope: { resource: "enrolment", kind: "collection", params: [], admin: "admin-enrolments", writable: [] } as unknown as Record<string, string>,
  projection: "admin-enrolment", actors: { student1: 403, student2: 403, tutor: 403, unlinkedTutor: 403, dualCsrm: 403,
    dualLmsUnlinked: 403, dualLmsLinked: 403, anonymous: 401, noLms: 403, inactive: 403, invalidSignature: 403, expired: 403,
    appDisabled: 403, seedDisabled: 403, adminNoSession: 403, adminNoPermission: 403, adminPermitted: 403,
    administratorOne: 200, administratorTwo: 200, parentOnly: 403, copiedAdmin: 403, sourcePrincipal: 403, administratorCsrm: 403 } });

for (const entry of [
  { row: "admin-get-learner-history", path: "/api/v1/lms/admin/people/{personId}/history", functionAPI: "functionApi.admin.getLearnerHistory", resource: "learner-profile", kind: "entity", params: ["personId"], admin: "admin-people", projection: "admin-learner-profile" },
  { row: "admin-list-audit-events", path: "/api/v1/lms/admin/audit_events", functionAPI: "functionApi.admin.listAuditEvents", resource: "event-log", kind: "collection", params: [], admin: "admin-audit", projection: "admin-event-log" },
]) LMS_MATRIX_ROWS.push({ row: entry.row, method: "GET", path: entry.path, security: "bearer+grant", functionAPI: entry.functionAPI,
  scope: { resource: entry.resource, kind: entry.kind, params: entry.params, admin: entry.admin, writable: [] } as unknown as Record<string, string>,
  projection: entry.projection, actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors } });

LMS_MATRIX_ROWS.push({ row: "admin-list-classes", method: "GET", path: "/api/v1/lms/admin/classes", security: "bearer+grant", functionAPI: "functionApi.admin.listClasses", scope: {"resource": "class", "kind": "collection", "params": [], "admin": "admin-classes", "writable": []} as unknown as Record<string, string>, projection: "admin-class", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors } });
LMS_MATRIX_ROWS.push({ row: "admin-get-references", method: "GET", path: "/api/v1/lms/admin/references", security: "bearer+grant", functionAPI: "functionApi.admin.getReferences", scope: {"resource": "class", "kind": "collection", "params": [], "admin": "admin-classes", "writable": []} as unknown as Record<string, string>, projection: "admin-class", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors } });
LMS_MATRIX_ROWS.push({ row: "admin-approve-enrolment", method: "POST", path: "/api/v1/lms/admin/enrolments/{enrolmentId}/approve", security: "bearer+grant", functionAPI: "functionApi.admin.approveEnrolment", scope: {"resource": "enrolment", "kind": "action", "params": ["enrolmentId"], "admin": "admin-enrolments", "writable": ["expectedUpdatedAt", "requestId", "destination", "classId", "subjectLevelId", "academicPeriodId", "reason"]} as unknown as Record<string, string>, projection: "admin-enrolment", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors } });

LMS_MATRIX_ROWS.push({ row: "admin-get-enrolment", method: "GET", path: "/api/v1/lms/admin/enrolments/{enrolmentId}", security: "bearer+grant", functionAPI: "functionApi.admin.getEnrolment", scope: {"resource": "enrolment", "kind": "entity", "params": ["enrolmentId"], "admin": "admin-enrolments", "writable": []} as unknown as Record<string, string>, projection: "admin-enrolment", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors } });
LMS_MATRIX_ROWS.push({ row: "admin-reject-enrolment", method: "POST", path: "/api/v1/lms/admin/enrolments/{enrolmentId}/reject", security: "bearer+grant", functionAPI: "functionApi.admin.rejectEnrolment", scope: {"resource": "enrolment", "kind": "action", "params": ["enrolmentId"], "admin": "admin-enrolments", "writable": ["expectedUpdatedAt", "requestId", "reason"]} as unknown as Record<string, string>, projection: "admin-enrolment", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors } });
LMS_MATRIX_ROWS.push({ row: "admin-withdraw-enrolment", method: "POST", path: "/api/v1/lms/admin/enrolments/{enrolmentId}/withdraw", security: "bearer+grant", functionAPI: "functionApi.admin.withdrawEnrolment", scope: {"resource": "enrolment", "kind": "action", "params": ["enrolmentId"], "admin": "admin-enrolments", "writable": ["expectedUpdatedAt", "requestId", "reason"]} as unknown as Record<string, string>, projection: "admin-enrolment", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors } });
LMS_MATRIX_ROWS.push({ row: "admin-reenrol-enrolment", method: "POST", path: "/api/v1/lms/admin/enrolments/{enrolmentId}/reenrol", security: "bearer+grant", functionAPI: "functionApi.admin.reenrolEnrolment", scope: {"resource": "enrolment", "kind": "action", "params": ["enrolmentId"], "admin": "admin-enrolments", "writable": ["expectedUpdatedAt", "requestId", "targetClassId", "reason"]} as unknown as Record<string, string>, projection: "admin-enrolment", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors } });
LMS_MATRIX_ROWS.push({ row: "admin-transfer-enrolment", method: "POST", path: "/api/v1/lms/admin/enrolments/{enrolmentId}/transfer", security: "bearer+grant", functionAPI: "functionApi.admin.transferEnrolment", scope: {"resource": "enrolment", "kind": "action", "params": ["enrolmentId"], "admin": "admin-enrolments", "writable": ["expectedUpdatedAt", "requestId", "targetClassId", "reason"]} as unknown as Record<string, string>, projection: "admin-enrolment", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors } });
LMS_MATRIX_ROWS.push({ row: "admin-place-enrolment", method: "POST", path: "/api/v1/lms/admin/enrolments/{enrolmentId}/place", security: "bearer+grant", functionAPI: "functionApi.admin.placeEnrolment", scope: {"resource": "enrolment", "kind": "action", "params": ["enrolmentId"], "admin": "admin-enrolments", "writable": ["expectedUpdatedAt", "requestId", "classId", "reason"]} as unknown as Record<string, string>, projection: "admin-enrolment", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors } });
LMS_MATRIX_ROWS.push({ row: "admin-record-family-contact", method: "POST", path: "/api/v1/lms/admin/enrolments/{enrolmentId}/family_contact", security: "bearer+grant", functionAPI: "functionApi.admin.recordFamilyContact", scope: {"resource": "enrolment", "kind": "action", "params": ["enrolmentId"], "admin": "admin-enrolments", "writable": ["expectedUpdatedAt", "requestId", "decisionEventId", "channel", "contactedAt", "outcome", "sendReference"]} as unknown as Record<string, string>, projection: "admin-enrolment", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors } });
LMS_MATRIX_ROWS.push({ row: "admin-resend-password-setup", method: "POST", path: "/api/v1/lms/admin/enrolments/{enrolmentId}/password_setup", security: "bearer+grant", functionAPI: "functionApi.admin.resendPasswordSetup", scope: {"resource": "enrolment", "kind": "action", "params": ["enrolmentId"], "admin": "admin-enrolments", "writable": ["expectedUpdatedAt", "requestId"]} as unknown as Record<string, string>, projection: "admin-enrolment", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors } });

test("matrix is exactly the approved ledger including test detail before any HTTP boot", () => {
  assertLmsMatrixLedger(LMS_MATRIX_ROWS);
  for (const row of LMS_MATRIX_ROWS) assert.equal(Object.keys(row.actors).length, row.row.startsWith("admin-") ? 23 : 17, row.row);
});


LMS_MATRIX_ROWS.push({ row: "admin-book-trial", method: "POST", path: "/api/v1/lms/admin/enrolments/{enrolmentId}/trial", security: "bearer+grant", functionAPI: "functionApi.admin.bookTrial", scope: {"resource": "enrolment", "kind": "action", "params": ["enrolmentId"], "admin": "admin-enrolments", "writable": ["expectedUpdatedAt", "requestId", "sessionId", "reason"]} as unknown as Record<string, string>, projection: "admin-enrolment", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors } });

LMS_MATRIX_ROWS.push({ row: "admin-complete-trial", method: "POST", path: "/api/v1/lms/admin/enrolments/{enrolmentId}/trial_outcome", security: "bearer+grant", functionAPI: "functionApi.admin.completeTrial", scope: {"resource": "enrolment", "kind": "action", "params": ["enrolmentId"], "admin": "admin-enrolments", "writable": ["expectedUpdatedAt", "requestId", "outcome", "reason"]} as unknown as Record<string, string>, projection: "admin-enrolment", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors } });

LMS_MATRIX_ROWS.push({ row: "admin-list-sessions", method: "GET", path: "/api/v1/lms/admin/sessions", security: "bearer+grant", functionAPI: "functionApi.admin.listSessions", scope: { resource: "session", kind: "collection", params: [], admin: "admin-timetable", writable: [] } as unknown as Record<string, string>, projection: "admin-session", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors } });

// Row 47 remains literal historical proof for the contract inverse; it is no longer mounted.
LMS_MATRIX_ROWS.splice(LMS_MATRIX_ROWS.findIndex(row => row.row === "47"), 1);

LMS_MATRIX_ROWS.push({ row: "admin-list-people", method: "GET", path: "/api/v1/lms/admin/people", security: "bearer+grant", functionAPI: "functionApi.admin.listPeople", scope: {"resource": "learner-profile", "kind": "collection", "params": [], "admin": "admin-people", "writable": []} as unknown as Record<string, string>, projection: "admin-learner-profile", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors } });
LMS_MATRIX_ROWS.push({ row: "admin-get-person", method: "GET", path: "/api/v1/lms/admin/people/{personId}", security: "bearer+grant", functionAPI: "functionApi.admin.getPerson", scope: {"resource": "learner-profile", "kind": "entity", "params": ["personId"], "admin": "admin-people", "writable": []} as unknown as Record<string, string>, projection: "admin-learner-profile", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors } });
LMS_MATRIX_ROWS.push({ row: "admin-update-learner-profile", method: "PUT", path: "/api/v1/lms/admin/people/{personId}/learner_profile", security: "bearer+grant", functionAPI: "functionApi.admin.updateLearnerProfile", scope: {"resource": "learner-profile", "kind": "action", "params": ["personId"], "admin": "admin-people", "writable": ["expectedUpdatedAt", "requestId", "profile"]} as unknown as Record<string, string>, projection: "admin-learner-profile", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors } });

// Sorted after every push, so each row sits at its ledger position.
LMS_MATRIX_ROWS.push({ row: "admin-get-family", method: "GET", path: "/api/v1/lms/admin/people/{personId}/family", security: "bearer+grant", functionAPI: "functionApi.admin.getFamily", scope: {"resource": "learner-profile", "kind": "entity", "params": ["personId"], "admin": "admin-people", "writable": []} as unknown as Record<string, string>, projection: "admin-learner-profile", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors } });
LMS_MATRIX_ROWS.push({ row: "admin-link-guardian", method: "POST", path: "/api/v1/lms/admin/people/{personId}/guardians", security: "bearer+grant", functionAPI: "functionApi.admin.linkGuardian", scope: {"resource": "learner-profile", "kind": "action", "params": ["personId"], "admin": "admin-people", "writable": ["expectedUpdatedAt", "requestId", "guardianEmail", "relationship", "reason"]} as unknown as Record<string, string>, projection: "admin-learner-profile", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors } });
LMS_MATRIX_ROWS.push({ row: "admin-revoke-guardian", method: "POST", path: "/api/v1/lms/admin/guardian_links/{linkId}/revoke", security: "bearer+grant", functionAPI: "functionApi.admin.revokeGuardian", scope: {"resource": "learner-profile", "kind": "action", "params": ["linkId"], "admin": "admin-people", "writable": ["expectedUpdatedAt", "requestId", "reason"]} as unknown as Record<string, string>, projection: "admin-learner-profile", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors } });
LMS_MATRIX_ROWS.push({ row: "admin-record-consent", method: "POST", path: "/api/v1/lms/admin/people/{personId}/consents", security: "bearer+grant", functionAPI: "functionApi.admin.recordConsent", scope: {"resource": "learner-profile", "kind": "action", "params": ["personId"], "admin": "admin-people", "writable": ["expectedUpdatedAt", "requestId", "kind", "status", "reason"]} as unknown as Record<string, string>, projection: "admin-learner-profile", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors } });

LMS_MATRIX_ROWS.push({ row: "admin-grant-tutor", method: "POST", path: "/api/v1/lms/admin/people/{personId}/tutor_role", security: "bearer+grant", functionAPI: "functionApi.admin.grantTutor", scope: { resource: "learner-profile", kind: "action", params: ["personId"], admin: "admin-people", writable: ["expectedUpdatedAt", "requestId", "reason"] } as unknown as Record<string, string>, projection: "admin-learner-profile", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors } });
LMS_MATRIX_ROWS.push({ row: "admin-revoke-tutor", method: "POST", path: "/api/v1/lms/admin/people/{personId}/tutor_role/revoke", security: "bearer+grant", functionAPI: "functionApi.admin.revokeTutor", scope: { resource: "learner-profile", kind: "action", params: ["personId"], admin: "admin-people", writable: ["expectedUpdatedAt", "requestId", "reason"] } as unknown as Record<string, string>, projection: "admin-learner-profile", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors } });

for (const [row, suffix, action] of [["admin-get-class", "", "getClass"], ["admin-get-roster", "/roster", "getRoster"]]) {
  LMS_MATRIX_ROWS.push({ row, method: "GET", path: `/api/v1/lms/admin/classes/{classId}${suffix}`, security: "bearer+grant",
    functionAPI: `functionApi.admin.${action}`, scope: { resource: "class", kind: "entity", params: ["classId"], admin: "admin-classes", writable: [] } as unknown as Record<string, string>,
    projection: "admin-class", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors } });
}

for (const create of [true, false]) {
  const writable = [...(create ? ["requestId"] : ["expectedUpdatedAt", "requestId"]), "className", "subjectLevelId", "academicPeriodId", "campusId", "description", "startDate", "endDate", "classDayTime", "zoomLink"];
  const actors = { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors };
  if (create) for (const key of Object.keys(actors)) if (actors[key as keyof typeof actors] === 200) (actors as Record<string, number | null>)[key] = 201;
  LMS_MATRIX_ROWS.push({ row: `admin-${create ? "create" : "update"}-class`, method: create ? "POST" : "PUT", path: `/api/v1/lms/admin/classes${create ? "" : "/{classId}"}`,
    security: "bearer+grant", functionAPI: `functionApi.admin.${create ? "createClass" : "updateClass"}`, scope: { resource: "class", kind: create ? "create" : "action", params: create ? [] : ["classId"], admin: "admin-classes", writable } as unknown as Record<string, string>,
    projection: "admin-class", actors });
}

LMS_MATRIX_ROWS.push({ row: "admin-set-class-tutors", method: "PUT", path: "/api/v1/lms/admin/classes/{classId}/tutors", security: "bearer+grant",
  functionAPI: "functionApi.admin.setClassTutors", scope: { resource: "class", kind: "action", params: ["classId"], admin: "admin-classes", writable: ["expectedUpdatedAt", "requestId", "tutorIds", "reason"] } as unknown as Record<string, string>,
  projection: "admin-class", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors } });
LMS_MATRIX_ROWS.push({ row: "admin-generate-sessions", method: "POST", path: "/api/v1/lms/admin/classes/{classId}/sessions/generate", security: "bearer+grant", functionAPI: "functionApi.admin.generateSessions",
  scope: { resource: "session", kind: "action", params: ["classId"], admin: "admin-timetable", writable: ["expectedUpdatedAt", "requestId", "weekday", "startTime", "durationMinutes", "campusId", "room", "onlineLink", "reason"] } as unknown as Record<string, string>,
  projection: "admin-session", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors } });
for (const [path, name, handler] of [["cancel", "cancel-session", "cancelSession"], ["move", "move-session", "moveSession"], ["make_up", "book-make-up", "bookMakeUp"]]) {
  LMS_MATRIX_ROWS.push({ row: `admin-${name}`, method: "POST", path: `/api/v1/lms/admin/sessions/{sessionId}/${path}`, security: "bearer+grant",
    functionAPI: `functionApi.admin.${handler}`, scope: { resource: "session", kind: "action", params: ["sessionId"], admin: "admin-timetable",
      writable: ["expectedUpdatedAt", "requestId", ...(path === "cancel" ? [] : ["startsAt", "endsAt", "campusId", "room", "onlineLink"]), "changeNote", "reason"] } as unknown as Record<string, string>,
    projection: "admin-session", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors } });
}

for (const [name, method, handler] of [["get-session-roll", "GET", "getSessionRoll"], ["correct-session-roll", "PUT", "correctSessionRoll"]]) {
  LMS_MATRIX_ROWS.push({ row: `admin-${name}`, method, path: "/api/v1/lms/admin/sessions/{sessionId}/roll", security: "bearer+grant",
    functionAPI: `functionApi.admin.${handler}`, scope: { resource: "session", kind: method === "GET" ? "entity" : "action", params: ["sessionId"], admin: "admin-timetable",
      writable: method === "GET" ? [] : ["expectedUpdatedAt", "requestId", "entries", "reason"] } as unknown as Record<string, string>,
    projection: "admin-session", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors } });
}

LMS_MATRIX_ROWS.push({"row": "admin-list-placement-tests", "method": "GET", "path": "/api/v1/lms/admin/placement_tests", "security": "bearer+grant", "functionAPI": "functionApi.admin.listPlacementTests", scope: {"resource": "placement", "kind": "collection", "params": [], "admin": "admin-placement", "writable": []} as unknown as Record<string, string>, "projection": "admin-placement", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors } });
LMS_MATRIX_ROWS.push({"row": "admin-list-placement-assignments", "method": "GET", "path": "/api/v1/lms/admin/placement_assignments", "security": "bearer+grant", "functionAPI": "functionApi.admin.listPlacementAssignments", scope: {"resource": "placement", "kind": "collection", "params": [], "admin": "admin-placement", "writable": []} as unknown as Record<string, string>, "projection": "admin-placement", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors } });
LMS_MATRIX_ROWS.push({"row": "admin-assign-placement", "method": "POST", "path": "/api/v1/lms/admin/enrolments/{enrolmentId}/placement_assignments", "security": "bearer+grant", "functionAPI": "functionApi.admin.assignPlacement", scope: {"resource": "placement", "kind": "action", "params": ["enrolmentId"], "admin": "admin-placement", "writable": ["expectedUpdatedAt", "requestId", "testId", "reason"]} as unknown as Record<string, string>, "projection": "admin-placement", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors } });
LMS_MATRIX_ROWS.push({"row": "admin-send-exam-link", "method": "POST", "path": "/api/v1/lms/admin/placement_assignments/{assignmentId}/exam_link", "security": "bearer+grant", "functionAPI": "functionApi.admin.sendExamLink", scope: {"resource": "placement", "kind": "action", "params": ["assignmentId"], "admin": "admin-placement", "writable": ["expectedUpdatedAt", "requestId"]} as unknown as Record<string, string>, "projection": "admin-placement", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors } });
LMS_MATRIX_ROWS.push({"row": "admin-revoke-placement", "method": "POST", "path": "/api/v1/lms/admin/placement_assignments/{assignmentId}/revoke", "security": "bearer+grant", "functionAPI": "functionApi.admin.revokePlacement", scope: {"resource": "placement", "kind": "action", "params": ["assignmentId"], "admin": "admin-placement", "writable": ["expectedUpdatedAt", "requestId", "reason"]} as unknown as Record<string, string>, "projection": "admin-placement", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors } });
LMS_MATRIX_ROWS.push({"row": "admin-complete-placement", "method": "POST", "path": "/api/v1/lms/admin/enrolments/{enrolmentId}/placement_complete", "security": "bearer+grant", "functionAPI": "functionApi.admin.completePlacement", scope: {"resource": "placement", "kind": "action", "params": ["enrolmentId"], "admin": "admin-placement", "writable": ["expectedUpdatedAt", "requestId", "assignmentId", "reason"]} as unknown as Record<string, string>, "projection": "admin-placement", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors } });

LMS_MATRIX_ROWS.push({"row": "admin-preview-import", "method": "POST", "path": "/api/v1/lms/admin/imports/preview", "security": "bearer+grant", "functionAPI": "functionApi.admin.previewImport", scope: {"resource": "import-preview", "kind": "create", "params": [], "admin": "admin-import", "writable": ["requestId", "kind"]} as unknown as Record<string, string>, "projection": "admin-import-preview", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors, administratorOne: 201, administratorTwo: 201 } });
LMS_MATRIX_ROWS.push({"row": "admin-get-import-preview", "method": "GET", "path": "/api/v1/lms/admin/imports/{previewId}", "security": "bearer+grant", "functionAPI": "functionApi.admin.getImportPreview", scope: {"resource": "import-preview", "kind": "entity", "params": ["previewId"], "admin": "admin-import", "writable": []} as unknown as Record<string, string>, "projection": "admin-import-preview", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors, administratorOne: 200, administratorTwo: 200 } });
LMS_MATRIX_ROWS.push({ row: "admin-commit-import", method: "POST", path: "/api/v1/lms/admin/imports/{previewId}/commit", security: "bearer+grant", functionAPI: "functionApi.admin.commitImport", scope: { resource: "import-preview", kind: "action", params: ["previewId"], admin: "admin-import", writable: ["expectedUpdatedAt", "requestId", "digest"] } as unknown as Record<string, string>, projection: "admin-import-preview", actors: { ...LMS_MATRIX_ROWS.find(row => row.row === "admin-list-enrolments")!.actors, administratorOne: 200, administratorTwo: 200 } });
for (const [row, name, writable] of [
  ["admin-export-roster", "exportRoster", ["requestId", "classId", "format"]],
  ["admin-export-gradebook", "exportGradebook", ["requestId", "classId", "format"]],
  ["admin-export-results", "exportResults", ["requestId", "classId", "academicPeriodId", "format"]],
] as const) LMS_MATRIX_ROWS.push({ row, method: "POST", path: `/api/v1/lms/admin/exports/${row.slice("admin-export-".length)}`, security: "bearer+grant",
  functionAPI: `functionApi.admin.${name}`, scope: { resource: "export", kind: "create", params: [], admin: "admin-export", writable: [...writable] } as unknown as Record<string, string>,
  projection: "admin-export", actors: { ...LMS_MATRIX_ROWS.find(entry => entry.row === "admin-list-enrolments")!.actors, administratorOne: 200, administratorTwo: 200 } });

LMS_MATRIX_ROWS.sort((a, b) => lmsLedger.findIndex(row => row.row === a.row) - lmsLedger.findIndex(row => row.row === b.row));

test("matrix ledger includes only reached served operations with exact security descriptors", () => {
  assertLmsMatrixLedger(LMS_MATRIX_ROWS);
});

test("all LMS operations exercise real actor admission, scope, projections and refusal isolation", { timeout: 600_000 }, async t => {
  assertLmsMatrixLedger(LMS_MATRIX_ROWS);
  const { mkdtemp, rm } = await import("node:fs/promises");
  const path = await import("node:path");
  const { repositoryDir } = await import("./helpers/lms-endpoint-runtime");
  const directory = await mkdtemp(path.join(repositoryDir, "apps/backend/.tmp/lms-matrix-storage-"));
  let runtime: Awaited<ReturnType<typeof bootLmsEndpointRuntime>> | undefined;
  try {
    runtime = await bootLmsEndpointRuntime("lms_matrix", { IDAMBOX_PRIVATE_STORAGE: "local", IDAMBOX_PRIVATE_LOCAL_DIR: directory });
    const fixtures = await createLmsMatrixFixtures(runtime, t);
    try {
      await t.test("placement admitted malformed and foreign identifiers have uniform refusal", async () => {
        for (const actor of ["administratorOne", "administratorTwo"] as const) {
          const operation = lmsLedger.find(row => row.row === "admin-assign-placement")!;
          for (const id of ["bad", "z".repeat(24), fixtures.classA.documentId]) {
            const request = await fixtures.prepare(operation, actor);
            request.path = request.path.replace(/enrolments\/[^/]+\//, `enrolments/${id}/`);
            await assertLmsRefusal(runtime!, request, 404, fixtures, `placement/${actor}/${id}`);
          }
          for (const id of ["z".repeat(24), fixtures.classA.documentId]) {
            const request = await fixtures.prepare(operation, actor);
            const body = JSON.parse(String(request.init.body));
            body.data.testId = id;
            request.init.body = JSON.stringify(body);
            await assertLmsRefusal(runtime!, request, 404, fixtures, `placement/${actor}/foreign-test`);
          }
          for (const row of ["admin-revoke-placement", "admin-complete-placement"]) {
            const operation = lmsLedger.find(entry => entry.row === row)!;
            for (const id of ["bad", "z".repeat(24), fixtures.classA.documentId]) {
              const request = await fixtures.prepare(operation, actor);
              request.path = request.path.replace(row === "admin-revoke-placement" ? /placement_assignments\/[^/]+\// : /enrolments\/[^/]+\//,
                `${row === "admin-revoke-placement" ? "placement_assignments" : "enrolments"}/${id}/`);
              await assertLmsRefusal(runtime!, request, 404, fixtures, `${row}/${actor}/${id}`);
            }
          }
          for (const [row, filter] of [["admin-list-placement-tests", "subjectLevelId"], ["admin-list-placement-assignments", "enrolmentId"], ["admin-list-placement-assignments", "testId"]]) {
            const operation = lmsLedger.find(entry => entry.row === row)!;
            for (const id of ["bad", "z".repeat(24), fixtures.classA.documentId]) {
              const request = await fixtures.prepare(operation, actor);
              request.path = request.path.split("?")[0] + `?${filter}=${id}`;
              await assertLmsRefusal(runtime!, request, 404, fixtures, `placement/${row}/${filter}`);
            }
          }
        }
      });
      for (const row of LMS_MATRIX_ROWS) {
        const operation = lmsLedger.find(operation => operation.row === row.row)!;
        for (const [name, expected] of Object.entries(row.actors)) {
          if (expected === null || name === "seedDisabled") continue;
          const actor = name as LmsMatrixActor;
          await t.test(`${row.row} ${row.method} ${row.path}: ${actor} → ${expected}`, async () => {
            const linked = actor === "dualLmsLinked";
            if (linked) await fixtures.linkDual(true);
            const enabled = process.env.IDAMBOX_APP_LMS_ENABLED;
            try {
              const request = await fixtures.prepare(operation, actor);
              if (actor === "appDisabled") process.env.IDAMBOX_APP_LMS_ENABLED = "false";
              if (expected >= 400) {
                await assertLmsRefusal(runtime!, request, expected, fixtures, `${row.row}/${actor}`);
                if (expected === 503) {
                  // Row 32 is intentionally closed after admission and scope, with no success/job payload.
                  const response = await runtime!.request(request.path, request.init);
                  await assertLmsResponse(operation, response, expected);
                }
              } else {
                const response = await runtime!.request(request.path, request.init);
                const value = await assertLmsResponse(operation, response, expected, fixtures.bytes);
                if (row.row === "admin-list-enrolments") {
                  assert.match(response.headers.get("cache-control") ?? "", /no-store/);
                  // Rows prepared earlier in the matrix add newer leads, so the fixture leads may sit past the default page:
                  // campus scope is about visibility, not position, so read every page with the same admitted request.
                  const seen = (value as { data: { documentId: string }[] }).data.map(item => item.documentId);
                  for (let page = 1; ; page += 1) {
                    const next = await runtime!.request(`${request.path.split("?")[0]}?pageSize=100&page=${page}`, request.init);
                    assert.equal(next.status, 200);
                    const body = await next.json() as { data: { documentId: string }[]; pagination: { hasMore: boolean } };
                    seen.push(...body.data.map(item => item.documentId));
                    if (!body.pagination.hasMore) break;
                  }
                  for (const lead of [fixtures.lead, fixtures.secondLead]) assert.ok(seen.includes(lead.documentId), "both campuses visible");
                  for (const secret of fixtures.privateValues) assert.equal(JSON.stringify(value).includes(secret), false);
                }
                if (row.projection === "admin-placement") {
                  assertPlacementResponse(value, fixtures.privateValues);
                  if (["admin-list-placement-assignments", "admin-assign-placement", "admin-revoke-placement"].includes(row.row)) {
                    const data = (value as { data: unknown }).data;
                    for (const assignment of (Array.isArray(data) ? data : [data]) as Array<{ result: unknown }>) {
                      assert.ok(Object.prototype.hasOwnProperty.call(assignment, "result"), "placement result is required, including when null");
                      if (row.row === "admin-revoke-placement") assert.equal((assignment.result as { score: number; maxScore: number }).score, 73);
                      if (assignment.result !== null) assert.deepEqual(Object.keys(assignment.result as object).sort(), ["maxScore", "score", "submittedAt"]);
                    }
                  }
                }
                if (row.row === "test-detail") {
                  const walk = (item: unknown): void => {
                    if (!item || typeof item !== "object") return;
                    for (const [key, child] of Object.entries(item)) {
                      assert.equal(/^(ai|tutor)/i.test(key) || ["isCorrect", "correctOptionIndices", "correctOptionTexts", "explanation", "solutions", "score", "answers", "student", "attempts"].includes(key), false, key);
                      walk(child);
                    }
                  };
                  walk(value);
                }
                if (["student2", "unlinkedTutor", "dualLmsUnlinked"].includes(actor)
                  && operation.scope.kind === "collection") {
                  assert.equal(JSON.stringify(value).includes(fixtures.classA.documentId), false, "foreign collection does not disclose Class A");
                  assert.equal(JSON.stringify(value).includes("Matrix private Student writing"), false, "foreign writing stays private");
                }
              }
            } finally {
              if (enabled === undefined) delete process.env.IDAMBOX_APP_LMS_ENABLED;
              else process.env.IDAMBOX_APP_LMS_ENABLED = enabled;
              if (linked) await fixtures.linkDual(false);
            }
          });
        }
      }
      await t.test("export exact Function revocation refuses all three routes for both Administrators", async () => {
        const host = runtime!.strapi;
        const requests = [];
        for (const actor of ["administratorOne", "administratorTwo"] as const) for (const row of ["admin-export-roster", "admin-export-gradebook", "admin-export-results"]) {
          requests.push(await fixtures.prepare(lmsLedger.find(entry => entry.row === row)!, actor));
        }
        const role = await host.db.query("api::role.role").findOne({ where: { documentId: fixtures.adminActors.admin.documentId }, populate: ["functions"] });
        const functions = role.functions as { documentId: string; menuPath: string }[];
        const target = functions.find(fn => fn.menuPath === "Admin:Data:Export")!;
        assert.ok(target);
        try {
          await host.documents("api::role.role").update({ documentId: role.documentId, data: { functions: { set: functions.filter(fn => fn !== target).map(fn => fn.documentId) } } } as never);
          for (const request of requests) await assertLmsRefusal(runtime!, request, 403, fixtures, "export/exact-grant-removed");
        } finally {
          await host.documents("api::role.role").update({ documentId: role.documentId, data: { functions: { set: functions.map(fn => fn.documentId) } } } as never);
        }
      });
      await t.test("import exact Function revocation refuses both operations for both Administrators", async () => {
        const host = runtime!.strapi;
        const requests = [];
        for (const actor of ["administratorOne", "administratorTwo"] as const) for (const row of ["admin-preview-import", "admin-get-import-preview", "admin-commit-import"]) {
          const operation = lmsLedger.find(entry => entry.row === row)!;
          requests.push(await fixtures.prepare(operation, actor));
        }
        const role = await host.db.query("api::role.role").findOne({ where: { documentId: fixtures.adminActors.admin.documentId }, populate: ["functions"] });
        const functions = role.functions as { documentId: string; menuPath: string }[];
        const target = functions.find(fn => fn.menuPath === "Admin:Data:Import")!;
        assert.ok(target);
        try {
          await host.documents("api::role.role").update({ documentId: role.documentId, data: { functions: { set: functions.filter(fn => fn !== target).map(fn => fn.documentId) } } } as never);
          for (const request of requests) await assertLmsRefusal(runtime!, request, 403, fixtures, "import/exact-grant-removed");
        } finally {
          await host.documents("api::role.role").update({ documentId: role.documentId, data: { functions: { set: functions.map(fn => fn.documentId) } } } as never);
        }
      });
      await t.test("placement exact Function removed from the Administrator Role refuses all six routes", async () => {
        const host = runtime!.strapi;
        const role = await host.db.query("api::role.role").findOne({ where: { documentId: fixtures.adminActors.admin.documentId }, populate: ["functions"] });
        const functions = role.functions as { documentId: string; menuPath: string }[];
        const placement = functions.find(fn => fn.menuPath === "Admin:Placement")!;
        assert.ok(placement);
        try {
          await host.documents("api::role.role").update({ documentId: role.documentId, data: { functions: { set: functions.filter(fn => fn !== placement).map(fn => fn.documentId) } } } as never);
          for (const row of ["admin-list-placement-tests", "admin-list-placement-assignments", "admin-assign-placement", "admin-send-exam-link", "admin-revoke-placement", "admin-complete-placement"]) {
            const operation = lmsLedger.find(entry => entry.row === row)!;
            const request = await fixtures.prepare(operation, "administratorOne");
            await assertLmsRefusal(runtime!, request, 403, fixtures, `${row}/exact-grant-removed`);
          }
        } finally {
          await host.documents("api::role.role").update({ documentId: role.documentId, data: { functions: { set: functions.map(fn => fn.documentId) } } } as never);
        }
      });
    } finally { fixtures.restore(); }
  } finally {
    try { await runtime?.close(); } finally { await rm(directory, { recursive: true, force: true }); }
  }
});

test("seed-disabled boot refuses every LMS bearer grant while CSRM access remains available", { timeout: 600_000 }, async t => {
  const runtime = await bootLmsEndpointRuntime("lms_matrix_seed_disabled", { IDAMBOX_SEED_LMS: "false" });
  const calls: string[] = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (...args) => { calls.push(String(args[0])); return originalFetch(...args); };
  try {
    const bearer = await runtime.token(await runtime.subjectFor("jane.doe@idambox.com"));
    for (const row of LMS_MATRIX_ROWS.filter(row => row.security === "bearer+grant")) {
      await t.test(`${row.row}: no seeded LMS grant`, async () => {
        const operation = lmsLedger.find(operation => operation.row === row.row)!;
        const id = "z".repeat(24);
        const route = row.path.replace(/\{[^}]+\}/g, id) + (row.row === "01" ? "?application=lms" : "");
        await assertLmsRefusal(runtime, { path: route, init: { method: row.method,
          headers: { authorization: `Bearer ${bearer}`, ...(operation.request ? { "content-type": "application/json" } : {}) },
          ...(operation.request ? { body: JSON.stringify({ data: {} }) } : {}) } }, row.actors.seedDisabled!,
        { calls, privateValues: ["Matrix private class material", "matrix-private.mp4"] }, `${row.row}/seedDisabled`);
      });
    }
    const csrm = await runtime.token(await runtime.subjectFor("jane.doe@idambox.com"), "csrm");
    const response = await runtime.request("/api/v1/me/access?application=csrm", { headers: { authorization: `Bearer ${csrm}` } });
    await assertLmsResponse(lmsLedger[0], response, 200);
    assert.deepEqual(calls, []);
  } finally { globalThis.fetch = originalFetch; await runtime.close(); }
});
