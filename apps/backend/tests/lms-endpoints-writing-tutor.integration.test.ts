import { seedMemberships } from "./helpers/lms-membership-fixture";
import assert from "node:assert/strict";
import test from "node:test";
import type { UID } from "@strapi/strapi";
import { assertLmsWireSchema, bootLmsEndpointRuntime } from "./helpers/lms-endpoint-runtime";
import { publishWritingMark, updateWritingMarking, resetWritingSubmission } from "../src/lms/writing/transitions";

import { createJobStore } from "../src/platform/jobs/store";
import { seedWritingAdvisoryState } from "./helpers/lms-writing-advisory-seed";
import { createJobTransitions } from "../src/platform/jobs/transitions";

const JOB = "api::idambox-job.idambox-job";
const CLASS = "api::lms-class.lms-class";
const MODULE = "api::lms-module.lms-module";
const HOMEWORK = "api::lms-writing-homework.lms-writing-homework";
const SUBMISSION = "api::lms-writing-submission.lms-writing-submission";
const CRITERION = "api::lms-criterion.lms-criterion";
const USER = "api::idambox-user.idambox-user";
const EVENT = "api::lms-event-log.lms-event-log";
type Row = { id: number; documentId: string; [key: string]: unknown };

test("Tutor marking and sole release use admitted scope, revision and transactional authority", { timeout: 600_000 }, async (t) => {
  const runtime = await bootLmsEndpointRuntime("lms_writing_tutor");
  try {
    const { strapi } = runtime;
    const query = (uid: string) => strapi.db.query(uid as UID.ContentType);
    const tutorSubject = await runtime.subjectFor("lms.tutor@idambox.com");
    const token = await runtime.token(tutorSubject, "lms");
    const studentToken = await runtime.token(await runtime.subjectFor("lms.student.one@idambox.com"), "lms");
    const foreignTutor = await runtime.token(await runtime.subjectFor("lms.tutor.analyst@idambox.com"), "lms");
    const wrongApp = await runtime.token(tutorSubject, "csrm");
    const unknown = await runtime.token("unregistered-service-subject", "lms");
    const tutor = await query(USER).findOne({ where: { email: "lms.tutor@idambox.com" } }) as Row;
    const student = await query(USER).findOne({ where: { email: "lms.student.one@idambox.com" } }) as Row;
    const classA = await query(CLASS).findOne({ where: { className: "LMS Development Class A" } }) as Row;
    const classB = await query(CLASS).findOne({ where: { className: "LMS Development Class B" } }) as Row;
    const module = await strapi.documents(MODULE).create({ data: { title: "Reviewed writing", orderIndex: 93, moduleType: "LESSON", lmsClass: classA.documentId } });
    const criterion = await strapi.documents(CRITERION).create({ data: { name: "Ideas", tiers: [
      { points: 0, description: "Missing" }, { points: 3, description: "Developed" },
    ] } });
    const homework = await strapi.documents(HOMEWORK).create({ data: { title: "Narrative", promptText: "Write a story.",
      module: module.documentId, criteria: [criterion.documentId] } });
    const request = (action: "marking" | "publish" | "reset", row: Row, data: unknown, bearer: string | null = token) => runtime.request(
      `/api/v1/lms/writing_submissions/${row.documentId}/${action}`, { method: action === "marking" ? "PUT" : "POST",
        headers: { "content-type": "application/json", ...(bearer ? { authorization: `Bearer ${bearer}` } : {}) },
        body: JSON.stringify({ data }),
      });
    const assertQueued = async (row: Row, included: boolean) => {
      const response = await runtime.request(`/api/v1/lms/writing_submissions?queue=awaiting-marking&classId=${classA.documentId}&pageSize=100`,
        { headers: { authorization: `Bearer ${token}` } });
      assert.equal(response.status, 200, await response.clone().text());
      const body = await response.json() as { data: Row[]; meta: { pagination: { total: number } } };
      assertLmsWireSchema({ $ref: "#/components/schemas/LmsListWritingSubmissionsResponse" }, body);
      assert.ok(body.meta.pagination.total <= 100, "fixture queue must fit the requested page");
      assert.equal(body.data.some(item => item.documentId === row.documentId), included);
    };
    const load = (row: Row) => query(SUBMISSION).findOne({ where: { documentId: row.documentId }, populate: { student: true, publishedBy: true } }) as Promise<Row>;
    const create = async (submitted = true) => await strapi.documents(SUBMISSION).create({ data: {
      published: false, student: student.documentId, writingHomework: homework.documentId, submissionText: "Private Student text",
      submissionStatus: submitted ? "SUBMITTED" : "DRAFT", ...(submitted ? { submittedAt: new Date().toISOString() } : {}),
    } }) as Row;
    const revision = (row: Row) => ({ expectedUpdatedAt: new Date(String(row.updatedAt)).toISOString() });
    const reviewed = (row: Row) => ({ ...revision(row), tutorFeedback: "Reviewed feedback", tutorCorrection: "Reviewed correction",
      tutorRubric: [{ criterionId: criterion.documentId, points: 3 }], finalScore: 3 });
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
      if (typeof provider[method] === "function") t.mock.method(provider, method, async () => {
        providerCalls++;
        throw new Error("Unexpected writing provider call");
      });
    }
    const refused = async (send: () => Promise<Response>, statuses = [400, 403, 409]) => {
      const before = await snapshot();
      const response = await send();
      const text = await response.text();
      assert.ok(statuses.includes(response.status), `${response.status}: ${text}`);
      assert.equal(text.includes("Private Student text"), false);
      assert.equal(text.includes("Reviewed feedback"), false);
      assert.deepEqual(await snapshot(), before);
      assert.equal(providerCalls, 0);
    };
    const mark = async (row: Row) => {
      const response = await request("marking", row, reviewed(row));
      assert.equal(response.status, 200, await response.clone().text());
      const result = (await response.json() as { data: Row }).data;
      assert.equal(result.published, false);
      assert.ok(result.markedAt);
      assert.equal(result.tutorFeedback, "Reviewed feedback");
      return await load(row);
    };

    await t.test("admission, scope and strict request fields refuse without side effects", async () => {
      const row = await create();
      for (const bearer of [null, "invalid", wrongApp, unknown, studentToken, foreignTutor]) {
        await refused(() => request("marking", row, reviewed(row), bearer), [401, 403]);
        await refused(() => request("publish", row, revision(row), bearer), [401, 403]);
        await refused(() => request("reset", row, revision(row), bearer), [401, 403]);
      }
      for (const field of ["published", "releasedAt", "publishedBy", "markedAt", "student", "writingHomework", "submissionText"]) {
        await refused(() => request("marking", row, { ...reviewed(row), [field]: "forged" }));
        await refused(() => request("publish", row, { ...revision(row), [field]: "forged" }));
        await refused(() => request("reset", row, { ...revision(row), [field]: "forged" }));
      }
      for (const expectedUpdatedAt of [undefined, "invalid", "2020-01-01T00:00:00.000Z"]) {
        await refused(() => request("marking", row, { ...reviewed(row), expectedUpdatedAt }));
        await refused(() => request("publish", row, { expectedUpdatedAt }));
        await refused(() => request("reset", row, { expectedUpdatedAt }));
      }
      for (const fn of [publishWritingMark, updateWritingMarking, resetWritingSubmission]) {
        const before = await snapshot();
        await assert.rejects(fn(strapi, { state: { idamboxUser: tutor, idamboxClient: { clientId: "lms-client", application: "lms" } },
          params: { submissionId: row.documentId, 0: row.documentId }, request: { body: { data: revision(row) } } }));
        assert.deepEqual(await snapshot(), before);
      }
      const draft = await create(false);
      await refused(() => request("marking", draft, reviewed(draft)));
      await refused(() => request("publish", draft, revision(draft)));
      await refused(() => request("reset", draft, revision(draft)));
    });

    await t.test("publish validates stored rubric membership, tiers and final score", async () => {
      const row = await create();
      await refused(() => request("publish", row, revision(row)));
      for (const delta of [
        { tutorRubric: [] }, { tutorRubric: [{ criterionId: "a".repeat(24), points: 3 }] },
        { tutorRubric: [{ criterionId: criterion.documentId, points: 2 }] },
        { tutorRubric: [{ criterionId: criterion.documentId, points: 3 }, { criterionId: criterion.documentId, points: 3 }] },
        { finalScore: 2 },
      ]) {
        const current = await load(row);
        const response = await request("marking", current, { ...reviewed(current), ...delta });
        assert.equal(response.status, 200, await response.clone().text());
        const invalid = await load(row);
        await refused(() => request("publish", invalid, revision(invalid)), [409]);
      }
      const current = await load(row);
      await refused(() => request("marking", current, { ...reviewed(current), finalScore: 1.5 }));
    });

    await t.test("concurrent publish and completed stale retry return the same release and one event", async () => {
      const marked = await mark(await create());
      await assertQueued(marked, true);
      const responses = await Promise.all([request("publish", marked, revision(marked)), request("publish", marked, revision(marked))]);
      for (const response of responses) assert.equal(response.status, 200, await response.clone().text());
      const first = await responses[0].json() as { data: Row };
      assert.deepEqual(await responses[1].json(), first);
      assert.equal(first.data.published, true);
      await assertQueued(marked, false);
      assert.ok(first.data.releasedAt);
      const persisted = await load(marked);
      assert.equal((persisted.publishedBy as Row).documentId, tutor.documentId);
      assert.equal(persisted.submissionText, "Private Student text");
      const before = await snapshot();
      const retry = await request("publish", marked, revision(marked));
      assert.equal(retry.status, 200);
      assert.deepEqual(await retry.json(), first);
      assert.deepEqual(await snapshot(), before);
      assert.equal(await query(EVENT).count({ where: { sourceDocumentId: marked.documentId, eventType: "PUBLISHED" } }), 1);
      await refused(() => request("marking", persisted, reviewed(persisted)), [409]);
      const studentView = await runtime.request(`/api/v1/lms/writing_submissions/${marked.documentId}`, { headers: { authorization: `Bearer ${studentToken}` } });
      assert.equal(studentView.status, 200);
      assert.equal((await studentView.json() as { data: Row }).data.tutorFeedback, "Reviewed feedback");
    });

    await t.test("ordinary document, database, bulk and administrator writes cannot release or edit released marks", async () => {
      const unreleased = await mark(await create());
      const released = await mark(await create());
      assert.equal((await request("publish", released, revision(released))).status, 200);
      const attempts = (row: Row, data: Record<string, unknown>) => [
        () => strapi.documents(SUBMISSION).update({ documentId: row.documentId, data }),
        () => query(SUBMISSION).update({ where: { id: row.id }, data }),
        () => query(SUBMISSION).updateMany({ where: { id: row.id }, data }),
      ];
      for (const data of [{ published: true }, { releasedAt: new Date().toISOString() }, { publishedBy: tutor.id }]) {
        for (const send of attempts(unreleased, data)) {
          const before = await snapshot();
          await assert.rejects(send());
          assert.deepEqual(await snapshot(), before);
        }
      }
      for (const data of [{ tutorFeedback: "Bypass" }, { published: false, releasedAt: null, publishedBy: null }]) {
        for (const send of attempts(released, data)) {
          const before = await snapshot();
          await assert.rejects(send());
          assert.deepEqual(await snapshot(), before);
        }
      }
    });

    await t.test("audit append failure rolls back release and permits one successful retry", async () => {
      const row = await mark(await create());
      const documents = strapi.documents(EVENT);
      const fault = t.mock.method(documents, "create", async () => { throw new Error("Writing audit unavailable"); });
      try { await refused(() => request("publish", row, revision(row)), [500]); }
      finally { fault.mock.restore(); }
      assert.equal((await request("publish", row, revision(row))).status, 200);
      assert.equal(await query(EVENT).count({ where: { sourceDocumentId: row.documentId, eventType: "PUBLISHED" } }), 1);
    });

    await t.test("concurrent mark and publish serialize under one expected revision", async () => {
      const row = await mark(await create());
      const responses = await Promise.all([request("marking", row, { ...reviewed(row), tutorFeedback: "Later review" }), request("publish", row, revision(row))]);
      assert.deepEqual(responses.map(response => response.status).sort(), [200, 409]);
      const stored = await load(row);
      assert.equal(await query(EVENT).count({ where: { sourceDocumentId: row.documentId, eventType: "PUBLISHED" } }), stored.published ? 1 : 0);
    });

    await t.test("membership removal and moved parents refuse even a completed retry", async () => {
      const row = await mark(await create());
      assert.equal((await request("publish", row, revision(row))).status, 200);
      await seedMemberships(strapi, () => strapi.documents(CLASS).update({ documentId: classA.documentId, data: { tutors: { disconnect: [tutor.documentId] } } }));
      try {
        await refused(() => request("publish", row, revision(row)), [403]);
        await refused(() => request("marking", row, reviewed(row)), [403]);
      } finally {
        await seedMemberships(strapi, () => strapi.documents(CLASS).update({ documentId: classA.documentId, data: { tutors: { connect: [tutor.documentId] } } }));
      }
      await strapi.documents(MODULE).update({ documentId: module.documentId, data: { lmsClass: classB.documentId } });
      try { await refused(() => request("publish", row, revision(row)), [403]); }
      finally { await strapi.documents(MODULE).update({ documentId: module.documentId, data: { lmsClass: classA.documentId } }); }
    });
    const feedback = (row: Row, latest = false, bearer: string | null = token, data: unknown = {}) => runtime.request(
      `/api/v1/lms/writing_submissions/${row.documentId}/ai_feedback_jobs${latest ? "/latest" : ""}`, {
        method: latest ? "GET" : "POST",
        headers: { "content-type": "application/json", ...(bearer ? { authorization: `Bearer ${bearer}` } : {}) },
        ...(!latest ? { body: JSON.stringify({ data }) } : {}),
      });
    const counts = (classId?: string, bearer = token) => runtime.request(
      `/api/v1/lms/writing_submissions/counts${classId ? `?classId=${classId}` : ""}`, { headers: { authorization: `Bearer ${bearer}` } });
    const seedJob = async (row: Row, processing = false) => {
      const store = createJobStore(strapi, { enabled: application => application === "lms" });
      const job = await store.enqueue({ application: "lms", type: "writing-feedback-test", dedupeKey: row.documentId,
        payload: { submissionId: row.documentId, expectedUpdatedAt: row.updatedAt, draft: "Private advisory draft" }, payloadVersion: 1 });
      const claim = processing ? await store.claim() : null;
      if (processing) { assert.equal(claim?.status, "claimed"); if (claim?.status === "claimed") assert.equal(claim.job.id, job.id); }
      // Advisory state is only writable by the feedback service; seed it below the guards.
      await seedWritingAdvisoryState(strapi, row.documentId, { aiDraftJob: job.id,
        aiDraftFeedback: "Private advisory draft", aiDraftCorrection: "Private correction", aiDraftRubric: "[]", aiRequestedAt: new Date() });
      return { job, claim };
    };

    await t.test("feedback admission precedes unavailable and creates no work; latest exposes safe status only", async () => {
      const row = await create();
      for (const bearer of [null, "invalid", wrongApp, unknown, studentToken, foreignTutor]) {
        await refused(() => feedback(row, false, bearer), [401, 403]);
        await refused(() => feedback(row, true, bearer), [401, 403]);
      }
      await refused(() => feedback(row, false, token, { published: true }), [400]);
      await refused(() => feedback(row), [503]);
      const empty = await feedback(row, true);
      assert.equal(empty.status, 200);
      assert.deepEqual(await empty.json(), { data: null });
      const { job } = await seedJob(row);
      const before = await snapshot();
      const latest = await feedback(row, true);
      assert.equal(latest.status, 200, await latest.clone().text());
      const projected = (await latest.json() as { data: Row }).data;
      const stored = await query(JOB).findOne({ where: { id: job.id } }) as Row;
      assert.equal(projected.documentId, stored.documentId);
      assert.equal(projected.status, "pending");
      assert.ok(Object.keys(projected).every(key => ["documentId", "status", "createdAt", "completedAt"].includes(key)));
      assert.deepEqual(await snapshot(), before);
      await refused(() => feedback(row), [503]);
      assert.equal((await request("reset", await load(row), revision(await load(row)))).status, 200);
    });

    await t.test("reset revokes release and clears marking and advisory state without losing Student text", async () => {
      const row = await create();
      const { job, claim } = await seedJob(row, true);
      const marked = await mark(await load(row));
      assert.equal((await request("publish", marked, revision(marked))).status, 200);
      const released = await load(row);
      const response = await request("reset", released, revision(released));
      assert.equal(response.status, 200, await response.clone().text());
      const reset = await load(row);
      assert.equal(reset.submissionText, row.submissionText);
      assert.equal(reset.submittedAt, released.submittedAt);
      assert.equal(reset.submissionStatus, "SUBMITTED");
      assert.equal(reset.published, false);
      await assertQueued(row, true);
      const stored = await query(SUBMISSION).findOne({ where: { id: row.id }, populate: { aiDraftJob: true, publishedBy: true } }) as Row;
      for (const field of ["releasedAt", "publishedBy", "tutorFeedback", "tutorCorrection", "tutorRubric", "finalScore", "markedAt",
        "aiDraftFeedback", "aiDraftCorrection", "aiDraftRubric", "aiRequestedAt", "aiDraftJob"]) assert.equal(stored[field], null, field);
      assert.equal((await query(JOB).findOne({ where: { id: job.id } })).status, "cancelled");
      assert.ok(claim?.status === "claimed");
      assert.deepEqual(await createJobTransitions(strapi).complete({ id: claim.job.id, generation: claim.job.generation,
        leaseOwner: claim.job.leaseOwner }), { status: "lost-authority" });
      await refused(() => request("marking", released, reviewed(released)), [409]);
      await refused(() => request("publish", released, revision(released)), [409]);
      await refused(() => request("reset", released, revision(released)), [409]);
      const view = await runtime.request(`/api/v1/lms/writing_submissions/${row.documentId}`, { headers: { authorization: `Bearer ${studentToken}` } });
      assert.equal(view.status, 200);
      const studentView = (await view.json() as { data: Row }).data;
      for (const field of ["tutorFeedback", "finalScore", "releasedAt", "aiDraftFeedback"]) assert.equal(field in studentView, false);
      assert.equal(await query(EVENT).count({ where: { sourceDocumentId: row.documentId, eventType: "RESET" } }), 1);
      await mark(reset);
    });

    await t.test("reset audit failure rolls back release, advisory fields and job cancellation", async () => {
      const row = await create();
      await seedJob(row, true);
      const marked = await mark(await load(row));
      assert.equal((await request("publish", marked, revision(marked))).status, 200);
      const released = await load(row);
      const fault = t.mock.method(strapi.documents(EVENT), "create", async () => { throw new Error("Reset audit unavailable"); });
      try { await refused(() => request("reset", released, revision(released)), [500]); }
      finally { fault.mock.restore(); }
      assert.equal((await request("reset", released, revision(released))).status, 200);
      assert.equal(await query(EVENT).count({ where: { sourceDocumentId: row.documentId, eventType: "RESET" } }), 1);
    });

    await t.test("publish, edit and reset serialize under one expected revision", async () => {
      const row = await mark(await create());
      const responses = await Promise.all([request("publish", row, revision(row)), request("marking", row, reviewed(row)),
        request("reset", row, revision(row))]);
      assert.deepEqual(responses.map(response => response.status).sort(), [200, 409, 409]);
      const stored = await load(row);
      assert.equal(await query(EVENT).count({ where: { sourceDocumentId: row.documentId, eventType: "RESET" } }), responses[2].status === 200 ? 1 : 0);
      assert.equal(await query(EVENT).count({ where: { sourceDocumentId: row.documentId, eventType: "PUBLISHED" } }), stored.published ? 1 : 0);
    });

    await t.test("counts intersect submitted work with current linked-class membership before aggregation", async () => {
      const before = await counts(classA.documentId);
      assert.equal(before.status, 200, await before.clone().text());
      const baseline = (await before.json() as { data: { submitted: number; released: number; unreleased: number; toMark: number; readyToPublish: number } }).data;
      assert.equal(baseline.toMark + baseline.readyToPublish, baseline.unreleased);
      await create(false);
      const submitted = await create();
      const after = await counts(classA.documentId);
      assert.deepEqual((await after.json() as { data: unknown }).data,
        { submitted: baseline.submitted + 1, released: baseline.released, unreleased: baseline.unreleased + 1,
          toMark: baseline.toMark + 1, readyToPublish: baseline.readyToPublish });
      const foreign = await counts(classB.documentId);
      assert.equal(foreign.status, 200);
      assert.deepEqual(await foreign.json(), { data: { submitted: 0, released: 0, unreleased: 0, toMark: 0, readyToPublish: 0 } });
      const marked = await mark(submitted);
      // lms-phase-15-response-shapes: saved marking moves the work from To mark to Ready to publish.
      const saved = await counts(classA.documentId);
      assert.deepEqual((await saved.json() as { data: unknown }).data,
        { submitted: baseline.submitted + 1, released: baseline.released, unreleased: baseline.unreleased + 1,
          toMark: baseline.toMark, readyToPublish: baseline.readyToPublish + 1 });
      assert.equal((await request("publish", marked, revision(marked))).status, 200);
      const released = await counts(classA.documentId);
      assert.deepEqual((await released.json() as { data: unknown }).data,
        { submitted: baseline.submitted + 1, released: baseline.released + 1, unreleased: baseline.unreleased,
          toMark: baseline.toMark, readyToPublish: baseline.readyToPublish });
      await refused(() => counts(undefined, studentToken), [403]);
      await seedMemberships(strapi, () => strapi.documents(CLASS).update({ documentId: classA.documentId, data: { tutors: { disconnect: [tutor.documentId] } } }));
      try {
        const empty = await counts(classA.documentId);
        assert.equal(empty.status, 200);
        assert.deepEqual(await empty.json(), { data: { submitted: 0, released: 0, unreleased: 0, toMark: 0, readyToPublish: 0 } });
        await refused(() => feedback(submitted), [403]);
        await refused(() => feedback(submitted, true), [403]);
        await refused(() => request("reset", submitted, {}), [403]);
      } finally { await seedMemberships(strapi, () => strapi.documents(CLASS).update({ documentId: classA.documentId, data: { tutors: { connect: [tutor.documentId] } } })); }
    });

    await t.test("a Tutor never marks, publishes or resets their own writing; it keeps the Student projection", async () => {
      const row = await strapi.documents(SUBMISSION).create({ data: { published: false, student: tutor.documentId,
        writingHomework: homework.documentId, submissionText: "Tutor own text", submissionStatus: "SUBMITTED", submittedAt: new Date().toISOString() } }) as Row;
      await assertQueued(row, false);
      // Owner-first (Phase 7 review CR-01): refused under the transition lock, with no write.
      for (const action of ["marking", "publish", "reset"] as const) {
        const response = await request(action, await load(row), action === "marking" ? reviewed(await load(row)) : revision(await load(row)));
        assert.equal(response.status, 403, `${action}: ${await response.clone().text()}`);
      }
      const after = await load(row);
      assert.deepEqual([after.tutorFeedback, after.markedAt, after.published], [null, null, false]);
      assert.equal(String(after.updatedAt), String(row.updatedAt));
      const read = await runtime.request(`/api/v1/lms/writing_submissions/${row.documentId}`, { headers: { authorization: `Bearer ${token}` } });
      assert.equal(read.status, 200, await read.clone().text());
      const view = (await read.json() as { data: Row }).data;
      assert.equal(view.submissionText, "Tutor own text");
      for (const field of ["tutorFeedback", "tutorRubric", "finalScore", "markedAt", "aiDraftFeedback"]) assert.equal(field in view, false);
    });
    assert.equal(providerCalls, 0);
  } finally { await runtime.close(); }
});
