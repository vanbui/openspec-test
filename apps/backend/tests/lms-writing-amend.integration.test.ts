import assert from "node:assert/strict";
import test from "node:test";
import type { UID } from "@strapi/strapi";
import { assertLmsWireSchema, bootLmsEndpointRuntime } from "./helpers/lms-endpoint-runtime";

const USER = "api::idambox-user.idambox-user";
const CLASS = "api::lms-class.lms-class";
const MODULE = "api::lms-module.lms-module";
const HOMEWORK = "api::lms-writing-homework.lms-writing-homework";
const SUBMISSION = "api::lms-writing-submission.lms-writing-submission";
const CRITERION = "api::lms-criterion.lms-criterion";
const EVENT = "api::lms-event-log.lms-event-log";
type Row = { id: number; documentId: string; [key: string]: unknown };

// docs/contract-gaps/lms-phase-17-amend-published-mark.md, option (a), storage A1.
test("a Tutor amends a published mark as a new released version, never through an unpublished gap", { timeout: 600_000 }, async t => {
  const runtime = await bootLmsEndpointRuntime("lms_writing_amend");
  try {
    const { strapi } = runtime;
    const query = (uid: string) => strapi.db.query(uid as UID.ContentType);
    const docs = (uid: string) => strapi.documents(uid as never) as unknown as { create: (args: { data: Record<string, unknown> }) => Promise<Row> };
    const tutorSubject = await runtime.subjectFor("lms.tutor@idambox.com");
    const token = await runtime.token(tutorSubject, "lms");
    const analyst = await runtime.token(await runtime.subjectFor("lms.tutor.analyst@idambox.com"), "lms");
    const studentToken = await runtime.token(await runtime.subjectFor("lms.student.one@idambox.com"), "lms");
    const wrongApp = await runtime.token(tutorSubject, "csrm");
    const tutor = await query(USER).findOne({ where: { email: "lms.tutor@idambox.com" } }) as Row;
    const student = await query(USER).findOne({ where: { email: "lms.student.one@idambox.com" } }) as Row;
    const classA = await query(CLASS).findOne({ where: { className: "LMS Development Class A" } }) as Row;
    const module = await docs(MODULE).create({ data: { title: "Amend lesson", orderIndex: 191, moduleType: "LESSON", lmsClass: classA.documentId } });
    const criterion = await docs(CRITERION).create({ data: { name: "Ideas", tiers: [{ points: 1, description: "Started" }, { points: 3, description: "Developed" }] } });
    const homework = await docs(HOMEWORK).create({ data: { title: "Amend narrative", promptText: "Write.", module: module.documentId, criteria: [criterion.documentId] } });
    const load = (row: Row) => query(SUBMISSION).findOne({ where: { documentId: row.documentId }, populate: { publishedBy: true } }) as Promise<Row>;
    const revision = (row: Row) => new Date(String(row.updatedAt)).toISOString();
    const post = (action: string, row: Row, data: unknown, bearer: string | null = token) => runtime.request(`/api/v1/lms/writing_submissions/${row.documentId}/${action}`, {
      method: action === "marking" ? "PUT" : "POST", headers: { "content-type": "application/json", ...(bearer ? { authorization: `Bearer ${bearer}` } : {}) },
      body: JSON.stringify({ data }) });
    const mark = { tutorFeedback: "First feedback", tutorCorrection: "First correction", tutorRubric: [{ criterionId: criterion.documentId, points: 1 }], finalScore: 1 };
    const amended = (row: Row, overrides: Record<string, unknown> = {}) => ({ expectedUpdatedAt: revision(row), tutorFeedback: "Fixed feedback",
      tutorCorrection: "First correction", tutorRubric: [{ criterionId: criterion.documentId, points: 3 }], finalScore: 3, amendmentNote: "Typo fixed and score corrected.", ...overrides });
    const publishedMark = async () => {
      let row = await docs(SUBMISSION).create({ data: { student: student.documentId, writingHomework: homework.documentId, submissionText: "Amend private essay",
        submissionStatus: "SUBMITTED", submittedAt: new Date().toISOString(), published: false } });
      let response = await post("marking", row, { expectedUpdatedAt: revision(row), ...mark });
      assert.equal(response.status, 200, await response.clone().text());
      row = await load(row);
      response = await post("publish", row, { expectedUpdatedAt: revision(row) });
      assert.equal(response.status, 200, await response.clone().text());
      return await load(row);
    };
    const studentView = async (row: Row) => {
      const response = await runtime.request(`/api/v1/lms/writing_submissions/${row.documentId}`, { headers: { authorization: `Bearer ${studentToken}` } });
      assert.equal(response.status, 200);
      const body = await response.json() as { data: Record<string, unknown> };
      assertLmsWireSchema({ $ref: "#/components/schemas/LmsGetWritingSubmissionResponse" }, body);
      return body.data;
    };

    await t.test("publish starts version 1; an amendment releases version 2 with its note, then version 3", async () => {
      const row = await publishedMark();
      assert.equal(row.markVersion, 1);
      assert.equal((await studentView(row)).markVersion, 1);
      const response = await post("amend", row, amended(row));
      const text = await response.text();
      assert.equal(response.status, 200, text);
      assertLmsWireSchema({ $ref: "#/components/schemas/LmsAmendWritingMarkResponse" }, JSON.parse(text));
      const after = await load(row);
      assert.equal(after.published, true);
      assert.ok(after.releasedAt);
      assert.equal((after.publishedBy as Row).documentId, tutor.documentId);
      assert.equal(after.markVersion, 2);
      assert.equal(after.finalScore, 3);
      assert.equal(after.amendmentNote, "Typo fixed and score corrected.");
      const view = await studentView(row);
      assert.equal(view.tutorFeedback, "Fixed feedback");
      assert.equal(view.finalScore, 3);
      assert.equal(view.markVersion, 2);
      assert.equal(view.amendmentNote, "Typo fixed and score corrected.");
      assert.ok(view.amendedAt);
      const events = await query(EVENT).findMany({ where: { sourceDocumentId: row.documentId, eventType: "AMENDED" } }) as Row[];
      assert.equal(events.length, 1);
      const payload = events[0].payload as { version: number; previous: { version: number; tutorFeedback: string; finalScore: number } };
      assert.equal(payload.version, 2);
      assert.deepEqual([payload.previous.version, payload.previous.tutorFeedback, payload.previous.finalScore], [1, "First feedback", 1]);
      const again = await post("amend", after, amended(after, { tutorFeedback: "Second fix", amendmentNote: "Clearer wording." }));
      assert.equal(again.status, 200, await again.clone().text());
      assert.equal((await load(row)).markVersion, 3);
    });

    await t.test("unpublished work, stale revisions, identical values and invalid marks are refused without effects", async () => {
      const row = await publishedMark();
      const refuse = async (target: Row, data: unknown, status: number | number[] = 409, bearer: string | null = token) => {
        const before = await load(target);
        const response = await post("amend", target, data, bearer);
        const text = await response.text();
        assert.ok((Array.isArray(status) ? status : [status]).includes(response.status), `${response.status}: ${text}`);
        assert.equal(text.includes("Amend private essay"), false);
        const after = await load(target);
        assert.deepEqual([after.updatedAt, after.markVersion, after.tutorFeedback], [before.updatedAt, before.markVersion, before.tutorFeedback]);
      };
      const draft = await docs(SUBMISSION).create({ data: { student: student.documentId, writingHomework: homework.documentId, submissionText: "Amend private essay",
        submissionStatus: "SUBMITTED", submittedAt: new Date().toISOString(), published: false } });
      await refuse(draft, amended(draft));
      await refuse(row, amended(row, { expectedUpdatedAt: "2020-01-01T00:00:00.000Z" }));
      await refuse(row, { ...amended(row), tutorFeedback: "First feedback", tutorRubric: mark.tutorRubric, finalScore: 1 });
      await refuse(row, amended(row, { finalScore: 2 }));
      await refuse(row, amended(row, { tutorRubric: [{ criterionId: criterion.documentId, points: 2 }], finalScore: 2 }));
      await refuse(row, amended(row, { amendmentNote: "" }), 400);
      await refuse(row, amended(row, { amendmentNote: "x".repeat(501) }), 400);
      await refuse(row, { ...amended(row), published: false }, 400);
      const { amendmentNote: _note, ...noNote } = amended(row);
      await refuse(row, noNote, 400);
      await refuse(row, amended(row), 403, studentToken);
      await refuse(row, amended(row), 403, analyst);
      await refuse(row, amended(row), [401, 403], wrongApp);
      await refuse(row, amended(row), 401, null);
    });

    await t.test("marking stays closed on published work, and Reset clears the version", async () => {
      const row = await publishedMark();
      const marking = await post("marking", row, { expectedUpdatedAt: revision(row), ...mark, tutorFeedback: "Edit" });
      assert.equal(marking.status, 409);
      const response = await post("amend", row, amended(row));
      assert.equal(response.status, 200);
      const after = await load(row);
      const reset = await post("reset", after, { expectedUpdatedAt: revision(after) });
      assert.equal(reset.status, 200, await reset.clone().text());
      const cleared = await load(row);
      assert.deepEqual([cleared.published, cleared.markVersion, cleared.amendedAt, cleared.amendmentNote], [false, null, null, null]);
      const view = await studentView(row);
      for (const key of ["markVersion", "amendedAt", "amendmentNote", "tutorFeedback", "finalScore"]) assert.equal(key in view, false, key);
    });
  } finally { await runtime.close(); }
});
