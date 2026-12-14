import { seedMemberships } from "./helpers/lms-membership-fixture";
import assert from "node:assert/strict";
import test from "node:test";
import type { UID } from "@strapi/strapi";
import { bootLmsEndpointRuntime } from "./helpers/lms-endpoint-runtime";
import { seedWritingAdvisoryState } from "./helpers/lms-writing-advisory-seed";

const CLASS = "api::lms-class.lms-class";
const MODULE = "api::lms-module.lms-module";
const HOMEWORK = "api::lms-writing-homework.lms-writing-homework";
const SUBMISSION = "api::lms-writing-submission.lms-writing-submission";
const USER = "api::idambox-user.idambox-user";
const EVENT = "api::lms-event-log.lms-event-log";
type Row = { id: number; documentId: string; [key: string]: unknown };

test("Student writing HTTP lifecycle, retries, transactional refusal and parent scope", { timeout: 600_000 }, async (t) => {
  const runtime = await bootLmsEndpointRuntime("lms_writing_student");
  try {
    const { strapi } = runtime;
    const query = (uid: string) => strapi.db.query(uid as UID.ContentType);
    const one = await runtime.subjectFor("lms.student.one@idambox.com");
    const two = await runtime.subjectFor("lms.student.two@idambox.com");
    const token = await runtime.token(one, "lms");
    const other = await runtime.token(two, "lms");
    const wrongApp = await runtime.token(one, "csrm");
    const person = await query(USER).findOne({ where: { email: "lms.student.one@idambox.com" } }) as Row;
    const classA = await query(CLASS).findOne({ where: { className: "LMS Development Class A" } }) as Row;
    const classB = await query(CLASS).findOne({ where: { className: "LMS Development Class B" } }) as Row;
    const moduleA = await strapi.documents(MODULE).create({ data: { title: "Writing", orderIndex: 91, moduleType: "LESSON", lmsClass: classA.documentId } });
    const moduleB = await strapi.documents(MODULE).create({ data: { title: "Other writing", orderIndex: 92, moduleType: "LESSON", lmsClass: classB.documentId } });
    const homework = await strapi.documents(HOMEWORK).create({ data: { title: "Narrative", promptText: "Write a story.", module: moduleA.documentId } });
    const foreign = await strapi.documents(HOMEWORK).create({ data: { title: "Private prompt", promptText: "Private prompt", module: moduleB.documentId } });
    const request = (method: string, suffix: string, data: unknown, bearer: string | null = token) => runtime.request(
      `/api/v1/lms/writing_submissions${suffix}`, { method,
        headers: { "content-type": "application/json", ...(bearer ? { authorization: `Bearer ${bearer}` } : {}) },
        body: JSON.stringify(data),
      });
    const snapshot = async () => {
      const rows: Record<string, unknown> = {};
      for (const uid of Object.keys(strapi.contentTypes).filter(uid => uid.startsWith("api::lms-") || uid.includes("job") || uid === "plugin::upload.file")) {
        rows[uid] = await query(uid).findMany({ populate: true, orderBy: { documentId: "asc" } });
      }
      return rows;
    };
    let providerCalls = 0;
    const provider = strapi.plugin("upload").provider as Record<string, (...args: unknown[]) => Promise<unknown>>;
    for (const method of ["upload", "uploadStream", "delete", "getSignedUrl"]) {
      if (typeof provider[method] === "function") t.mock.method(provider, method, async () => {
        providerCalls++;
        throw new Error("Unexpected writing provider call");
      });
    }
    const refused = async (send: () => Promise<Response>, statuses = [400, 403]) => {
      const before = await snapshot();
      const response = await send();
      const text = await response.text();
      assert.ok(statuses.includes(response.status), `${response.status}: ${text}`);
      assert.equal(text.includes("Private prompt"), false);
      assert.deepEqual(await snapshot(), before);
      assert.equal(providerCalls, 0);
    };
    const create = async () => {
      const response = await request("POST", "", { data: { homeworkId: homework.documentId, submissionText: "Draft" } });
      assert.equal(response.status, 200, await response.clone().text());
      return (await response.json() as { data: Row }).data;
    };

    await t.test("create derives owner/homework and rejects forged inputs and admission", async () => {
      for (const data of [
        { homeworkId: foreign.documentId }, { homeworkId: "123" },
        ...["student", "writingHomework", "submissionStatus", "submittedAt", "published", "releasedAt", "publishedBy", "tutorFeedback", "finalScore"].map(key => ({ homeworkId: homework.documentId, [key]: "forged" })),
      ]) await refused(() => request("POST", "", { data }));
      for (const bearer of [null, "invalid", wrongApp]) await refused(() => request("POST", "", { data: { homeworkId: homework.documentId } }, bearer), [401, 403]);
      const row = await create();
      assert.equal(row.submissionStatus, "DRAFT");
      assert.equal(row.submittedAt ?? null, null);
      const stored = await query(SUBMISSION).findOne({ where: { documentId: row.documentId }, populate: { student: true, writingHomework: true } }) as Row;
      assert.equal((stored.student as Row).documentId, person.documentId);
      assert.equal((stored.writingHomework as Row).documentId, homework.documentId);
      assert.equal(row.student, undefined);
      assert.equal(row.tutorFeedback, undefined);
      const empty = await request("POST", "", { data: { homeworkId: homework.documentId } });
      assert.equal(empty.status, 200);
      assert.equal((await empty.json() as { data: Row }).data.submissionText, "");
    });

    await t.test("text-only update, concurrent submit and completed retry persist one transition/event", async () => {
      const row = await create();
      const path = `/${row.documentId}`;
      await refused(() => request("PUT", path, { data: { submissionText: "Stolen" } }, other));
      await refused(() => request("POST", `${path}/submit`, { data: {} }, other));
      for (const extra of [{ submissionStatus: "SUBMITTED" }, { homeworkId: foreign.documentId }, { published: true }]) {
        await refused(() => request("PUT", path, { data: { submissionText: "Changed", ...extra } }));
      }
      const updated = await request("PUT", path, { data: { submissionText: "Final text" } });
      assert.equal(updated.status, 200);
      assert.equal((await updated.json() as { data: Row }).data.submissionText, "Final text");
      const responses = await Promise.all([request("POST", `${path}/submit`, { data: {} }), request("POST", `${path}/submit`, { data: {} })]);
      for (const response of responses) assert.equal(response.status, 200, await response.clone().text());
      const first = await responses[0].json() as { data: Row };
      assert.equal(first.data.submissionStatus, "SUBMITTED");
      assert.ok(Number.isFinite(Date.parse(String(first.data.submittedAt))));
      assert.deepEqual(await responses[1].json(), first);
      const before = await snapshot();
      const retry = await request("POST", `${path}/submit`, { data: {} });
      assert.equal(retry.status, 200);
      assert.deepEqual(await retry.json(), first);
      assert.deepEqual(await snapshot(), before);
      assert.equal(await query(EVENT).count({ where: { sourceDocumentId: row.documentId } }), 1);
      await refused(() => request("PUT", path, { data: { submissionText: "Too late" } }));
      await refused(() => request("POST", `${path}/submit`, { data: { submittedAt: "2026-01-01T00:00:00Z" } }));
    });

    await t.test("audit failure rolls back submission and retry succeeds", async () => {
      const row = await create();
      const events = strapi.documents(EVENT);
      const fault = t.mock.method(events, "create", async () => { throw new Error("Writing audit unavailable"); });
      try { await refused(() => request("POST", `/${row.documentId}/submit`, { data: {} }), [500]); }
      finally { fault.mock.restore(); }
      const response = await request("POST", `/${row.documentId}/submit`, { data: {} });
      assert.equal(response.status, 200);
      assert.equal(await query(EVENT).count({ where: { sourceDocumentId: row.documentId } }), 1);
    });

    await t.test("current parent and membership checks apply to drafts and completed retries", async () => {
      const row = await create();
      const submitted = await create();
      assert.equal((await request("POST", `/${submitted.documentId}/submit`, { data: {} })).status, 200);
      await strapi.documents(HOMEWORK).update({ documentId: homework.documentId, data: { module: moduleB.documentId } });
      await refused(() => request("POST", "", { data: { homeworkId: homework.documentId } }));
      await refused(() => request("PUT", `/${row.documentId}`, { data: { submissionText: "Moved" } }));
      for (const id of [row.documentId, submitted.documentId]) await refused(() => request("POST", `/${id}/submit`, { data: {} }));
      await strapi.documents(HOMEWORK).update({ documentId: homework.documentId, data: { module: moduleA.documentId } });
      await seedMemberships(strapi, () => strapi.documents(CLASS).update({ documentId: classA.documentId, data: { students: { disconnect: [person.documentId] } } }));
      for (const id of [row.documentId, submitted.documentId]) await refused(() => request("POST", `/${id}/submit`, { data: {} }));
    });
    assert.equal(providerCalls, 0);
  } finally { await runtime.close(); }
});

test("Writing reads filter before pagination and preserve release and nested privacy over HTTP", { timeout: 600_000 }, async (t) => {
  const runtime = await bootLmsEndpointRuntime("lms_writing_reads");
  try {
    const { strapi } = runtime;
    const query = (uid: string) => strapi.db.query(uid as UID.ContentType);
    const token = await runtime.token(await runtime.subjectFor("lms.student.one@idambox.com"), "lms");
    const otherToken = await runtime.token(await runtime.subjectFor("lms.student.two@idambox.com"), "lms");
    const tutorToken = await runtime.token(await runtime.subjectFor("lms.tutor@idambox.com"), "lms");
    const wrongTutor = await runtime.token(await runtime.subjectFor("lms.tutor.analyst@idambox.com"), "lms");
    const wrongApp = await runtime.token(await runtime.subjectFor("lms.student.one@idambox.com"), "csrm");
    const person = async (email: string) => await query(USER).findOne({ where: { email } }) as Row;
    const one = await person("lms.student.one@idambox.com");
    const two = await person("lms.student.two@idambox.com");
    const tutor = await person("lms.tutor@idambox.com");
    const classA = await query(CLASS).findOne({ where: { className: "LMS Development Class A" } }) as Row;
    const classB = await query(CLASS).findOne({ where: { className: "LMS Development Class B" } }) as Row;
    const moduleA = await strapi.documents(MODULE).create({ data: { title: "Read writing", orderIndex: 93, moduleType: "LESSON", lmsClass: classA.documentId } });
    const moduleB = await strapi.documents(MODULE).create({ data: { title: "Private module", orderIndex: 94, moduleType: "LESSON", lmsClass: classB.documentId } });
    const criterion = await strapi.documents("api::lms-criterion.lms-criterion").create({ data: {
      name: "Expression", tiers: [{ points: 1, description: "Clear expression" }],
    } });
    const homework = await strapi.documents(HOMEWORK).create({ data: {
      title: "Open writing", promptText: "Open prompt", module: moduleA.documentId, criteria: [criterion.documentId],
    } });
    const future = await strapi.documents(HOMEWORK).create({ data: {
      title: "Future writing", promptText: "Future prompt", module: moduleA.documentId, startDate: "2099-01-01T00:00:00Z",
    } });
    const closed = await strapi.documents(HOMEWORK).create({ data: {
      title: "Closed writing", promptText: "Closed prompt", module: moduleA.documentId, endDate: "2000-01-01T00:00:00Z",
    } });
    const foreign = await strapi.documents(HOMEWORK).create({ data: {
      title: "Private writing", promptText: "Private prompt", module: moduleB.documentId,
    } });
    const submission = async (student: string, writingHomework: string, submissionText: string) => {
      const created = await strapi.documents(SUBMISSION).create({ data: {
        student, writingHomework, submissionText, published: false, submissionStatus: "SUBMITTED", submittedAt: "2026-01-01T00:00:00Z",
        tutorFeedback: "Reviewed feedback", tutorCorrection: "Reviewed correction", tutorRubric: JSON.stringify([{ criterionId: "c".repeat(24), points: 3 }]), finalScore: 7,
        markedAt: "2026-01-02T00:00:00Z",
      } });
      // Advisory state is only writable by the feedback service; seed it below the guards.
      await seedWritingAdvisoryState(strapi, created.documentId, { aiDraftFeedback: "Private advisory", aiDraftCorrection: "Private correction",
        aiDraftRubric: JSON.stringify([{ criterionId: "c".repeat(24), points: 2 }]), aiRequestedAt: "2026-01-01T00:00:00Z" });
      return created;
    };
    const own = await submission(one.documentId, homework.documentId, "Own writing");
    const foreignSubmission = await submission(two.documentId, foreign.documentId, "Private writing text");
    const tutorOwn = await submission(tutor.documentId, homework.documentId, "Tutor own writing");
    // Stored release fixtures bypass guards only in this disposable test database; no release endpoint is assumed.
    const release = async (documentId: string, published: boolean, releasedAt: Date | null) => {
      const meta = strapi.db.metadata.get(SUBMISSION);
      const column = (name: string) => (meta.attributes[name] as { columnName: string }).columnName;
      await strapi.db.getConnection(meta.tableName).where(column("documentId"), documentId)
        .update({ [column("published")]: published, [column("releasedAt")]: releasedAt });
    };
    const get = (path: string, bearer = token) => runtime.request(`/api/v1/lms${path}`, { headers: { authorization: `Bearer ${bearer}` } });
    type Envelope = { data: Row };
    type Collection = { data: Row[]; meta: { pagination: { page: number; pageSize: number; pageCount: number; total: number } } };
    const read = async (path: string, bearer = token) => {
      const response = await get(path, bearer);
      assert.equal(response.status, 200, await response.clone().text());
      return await response.json() as Envelope;
    };
    const list = async (path: string, bearer = token) => {
      const response = await get(path, bearer);
      assert.equal(response.status, 200, await response.clone().text());
      return await response.json() as Collection;
    };
    const snapshot = async () => {
      const rows: Record<string, unknown> = {};
      for (const uid of Object.keys(strapi.contentTypes).filter(uid => uid.startsWith("api::lms-") || uid.includes("job") || uid === "plugin::upload.file")) {
        rows[uid] = await query(uid).findMany({ populate: true, orderBy: { documentId: "asc" } });
      }
      return rows;
    };
    let providerCalls = 0;
    const provider = strapi.plugin("upload").provider as Record<string, (...args: unknown[]) => Promise<unknown>>;
    for (const method of ["upload", "uploadStream", "delete", "getSignedUrl"]) {
      if (typeof provider[method] === "function") t.mock.method(provider, method, async () => {
        providerCalls++;
        throw new Error("Unexpected writing read provider call");
      });
    }
    const refused = async (send: () => Promise<Response>, statuses = [400, 403]) => {
      const before = await snapshot();
      const response = await send();
      const body = await response.text();
      assert.ok(statuses.includes(response.status), `${response.status}: ${body}`);
      for (const secret of ["Private prompt", "Private writing text", "Private advisory", "Reviewed feedback"]) assert.equal(body.includes(secret), false);
      assert.deepEqual(await snapshot(), before);
      assert.equal(providerCalls, 0);
    };
    const studentView = (row: Row, released = false) => {
      const keys = ["documentId", "submissionText", "submissionStatus", "submittedAt", "createdAt", "updatedAt", "writingHomework",
        ...(released ? ["tutorFeedback", "tutorCorrection", "tutorRubric", "finalScore", "markedAt", "releasedAt"] : [])];
      assert.deepEqual(Object.keys(row).sort(), keys.sort());
      assert.equal(row.submissionStatus, "SUBMITTED");
      const nested = row.writingHomework as Row;
      assert.equal(nested.documentId, homework.documentId);
      for (const key of ["module", "submissions", "student", "publishedBy"]) assert.equal(nested[key], undefined);
      assert.equal(JSON.stringify(row).includes("Private advisory"), false);
      if (released) assert.equal(row.finalScore, 7);
    };

    await t.test("Student release gating, homework nesting and class nesting", async () => {
      studentView((await read(`/writing_submissions/${own.documentId}`)).data);
      for (const [published, at, visible] of [[true, null, false], [false, new Date("2026-01-03T00:00:00Z"), false],
        [true, new Date("2026-01-03T00:00:00Z"), true]] as const) {
        await release(own.documentId, published, at);
        studentView((await read(`/writing_submissions/${own.documentId}`)).data, visible);
      }
      const detail = (await read(`/writing_homeworks/${homework.documentId}`)).data;
      assert.deepEqual((detail.submissions as Row[]).map(row => row.documentId), [own.documentId]);
      studentView((detail.submissions as Row[])[0], true);
      assert.equal(detail.module, undefined);
      assert.equal((detail.criteria as Row[])[0].name, "Expression");
      assert.deepEqual(((detail.criteria as Row[])[0].tiers as unknown[]), [{ points: 1, description: "Clear expression" }]);
      const nestedClass = (await read(`/classes/${classA.documentId}`)).data;
      const serialized = JSON.stringify(nestedClass);
      for (const secret of ["Private writing text", "Private advisory", "Tutor own writing", "Private module"]) assert.equal(serialized.includes(secret), false);
      assert.equal(nestedClass.students, undefined);
    });

    await t.test("released null is omitted, zero survives, and reset removes reviewed fields recursively", async () => {
      const { assertStudentRelease } = await import("./helpers/lms-journey-runtime");
      const meta = strapi.db.metadata.get(SUBMISSION);
      const column = (name: string) => (meta.attributes[name] as { columnName: string }).columnName;
      for (const score of [null, 0, 7]) {
        await strapi.db.getConnection(meta.tableName).where(column("documentId"), own.documentId).update({ [column("finalScore")]: score });
        const body = await read(`/writing_submissions/${own.documentId}`);
        assertStudentRelease(body, true);
        assert.equal(body.data.finalScore, score === null ? undefined : score);
      }
      await release(own.documentId, false, null);
      for (const path of [`/writing_submissions/${own.documentId}`, "/writing_submissions", `/writing_homeworks/${homework.documentId}`, `/classes/${classA.documentId}`]) {
        const response = await get(path); assert.equal(response.status, 200);
        assertStudentRelease(await response.json(), false);
      }
      await release(own.documentId, true, new Date("2026-01-03T00:00:00Z"));
    });

    await t.test("other Students and release states cannot affect lists, counts or nested fields", async () => {
      const before = await list("/writing_submissions?pageSize=1");
      assert.deepEqual(before.data.map(row => row.documentId), [own.documentId]);
      assert.deepEqual(before.meta.pagination, { page: 1, pageSize: 1, pageCount: 1, total: 1 });
      const homeworkBefore = await read(`/writing_homeworks/${homework.documentId}`);
      const sameClassOther = await submission(two.documentId, homework.documentId, "Other Student writing");
      for (const row of [sameClassOther, foreignSubmission]) await release(row.documentId, true, new Date("2026-01-03T00:00:00Z"));
      assert.deepEqual(await list("/writing_submissions?pageSize=1"), before);
      assert.deepEqual(await read(`/writing_homeworks/${homework.documentId}`), homeworkBefore);
      for (const row of [sameClassOther, foreignSubmission]) await refused(() => get(`/writing_submissions/${row.documentId}`));
      const empty = await list(`/writing_submissions?classId=${classB.documentId}`);
      assert.deepEqual(empty.data, []);
      assert.equal(empty.meta.pagination.total, 0);
      const pageTwo = await list("/writing_submissions?page=2&pageSize=1");
      assert.deepEqual(pageTwo.data, []);
      assert.equal(pageTwo.meta.pagination.total, 1);
    });

    await t.test("homework/feed windows, scoped class filters, stable pages and static feed route", async () => {
      const all = await list("/writing_homeworks?pageSize=1");
      assert.deepEqual(all.meta.pagination, { page: 1, pageSize: 1, pageCount: 3, total: 3 });
      const ids = [];
      for (let page = 1; page <= 3; page++) ids.push((await list(`/writing_homeworks?pageSize=1&page=${page}`)).data[0].documentId);
      assert.deepEqual(new Set(ids), new Set([homework.documentId, future.documentId, closed.documentId]));
      const feed = await list("/writing_homeworks/feed");
      assert.deepEqual(feed.data.map(row => row.documentId), [homework.documentId]);
      assert.equal(feed.meta.pagination.total, 1);
      for (const path of ["/writing_homeworks", "/writing_homeworks/feed"]) {
        const empty = await list(`${path}?classId=${classB.documentId}`);
        assert.deepEqual(empty.data, []);
        assert.equal(empty.meta.pagination.total, 0);
      }
      await refused(() => get(`/writing_homeworks/${foreign.documentId}`));
      await refused(() => get(`/writing_homeworks/${homework.documentId}`, otherToken));
    });

    await t.test("Tutor linked-class reads and owner-first projection apply per row", async () => {
      const linked = await list("/writing_submissions", tutorToken);
      assert.equal(linked.meta.pagination.total, 3);
      assert.equal(linked.data.some(row => row.documentId === foreignSubmission.documentId), false);
      const nonowner = (await read(`/writing_submissions/${own.documentId}`, tutorToken)).data;
      assert.equal(nonowner.aiDraftFeedback, "Private advisory");
      assert.equal((nonowner.student as Row).documentId, one.documentId);
      studentView((await read(`/writing_submissions/${tutorOwn.documentId}`, tutorToken)).data);
      studentView(linked.data.find(row => row.documentId === tutorOwn.documentId)!);
      await release(tutorOwn.documentId, true, new Date("2026-01-03T00:00:00Z"));
      studentView((await read(`/writing_submissions/${tutorOwn.documentId}`, tutorToken)).data, true);
      studentView((await list("/writing_submissions", tutorToken)).data.find(row => row.documentId === tutorOwn.documentId)!, true);
      await refused(() => get(`/writing_submissions/${foreignSubmission.documentId}`, tutorToken));
      await refused(() => get(`/writing_submissions/${own.documentId}`, wrongTutor));
      const filtered = await list(`/writing_submissions?classId=${classB.documentId}`, tutorToken);
      assert.equal(filtered.meta.pagination.total, 0);
      // lms-phase-17-tutor-workspace item 5: a Tutor reads their own classes' homework, never with a nested submission.
      const tutorHomework = await list("/writing_homeworks", tutorToken);
      assert.ok(tutorHomework.data.some(row => row.documentId === homework.documentId));
      assert.ok(tutorHomework.data.every(row => !("submissions" in row)));
      const tutorDetail = await read(`/writing_homeworks/${homework.documentId}`, tutorToken);
      assert.equal("submissions" in tutorDetail.data, false);
      assert.equal((await list(`/writing_homeworks?classId=${classB.documentId}`, tutorToken)).meta.pagination.total, 0);
      await seedMemberships(strapi, () => strapi.documents(CLASS).update({ documentId: classA.documentId, data: { tutors: { disconnect: [tutor.documentId] } } }));
      await refused(() => get(`/writing_submissions/${own.documentId}`, tutorToken));
      assert.deepEqual((await list("/writing_submissions", tutorToken)).data.map(row => row.documentId), [tutorOwn.documentId]);
    });

    await t.test("strict named input and bearer admission reject without side effects", async () => {
      for (const path of ["/writing_homeworks", "/writing_homeworks/feed", "/writing_submissions"]) {
        for (const query of ["?page=0", "?pageSize=101", "?classId=123", "?populate=*", "?page=1&page=2"]) await refused(() => get(`${path}${query}`));
        await refused(() => get(path, wrongApp), [401, 403]);
        await refused(() => get(path, "invalid"), [401, 403]);
        await refused(() => runtime.request(`/api/v1/lms${path}`), [401, 403]);
      }
      for (const path of [`/writing_homeworks/${homework.documentId}`, `/writing_submissions/${own.documentId}`]) {
        await refused(() => get(`${path}?page=1`));
        await refused(() => get(path, wrongApp), [401, 403]);
      }
    });
    assert.equal(providerCalls, 0);
  } finally { await runtime.close(); }
});

test("Student release proof uses admitted Tutor publish/reset and recursively checks raw responses", { timeout: 600_000 }, async () => {
  const { seedWritingJourney, assertStudentRelease } = await import("./helpers/lms-journey-runtime");
  const runtime = await bootLmsEndpointRuntime("lms_student_release");
  try {
    const journey = await seedWritingJourney(runtime);
    const raw = async (released: boolean) => {
      for (const path of [undefined, "/api/v1/lms/writing_submissions", `/api/v1/lms/writing_homeworks/${journey.homeworkId}`, `/api/v1/lms/classes/${journey.classId}`]) {
        const response = await journey.read(journey.credentials.student, path);
        assert.equal(response.status, 200, await response.clone().text());
        const value: unknown = await response.json(); assertStudentRelease(value, released);
      }
    };
    await raw(false);
    await journey.mark(); await raw(false);
    await journey.publish(); await raw(true);
    let response = await journey.read();
    const published = await response.json() as { data: Row };
    assert.equal(published.data.finalScore, 0);
    assert.equal(published.data.tutorFeedback, "Reviewed journey feedback");
    assert.ok(published.data.releasedAt);
    for (const token of [journey.credentials.foreign, journey.credentials.foreignTutor, journey.credentials.csrm]) {
      response = await journey.read(token); assert.ok([401, 403, 404].includes(response.status));
      assertStudentRelease(await response.json(), false);
    }
    response = await journey.read(journey.credentials.tutor); assert.equal(response.status, 200);
    // Tutoring permits the class's homework (lms-phase-17-tutor-workspace item 5), never with a Student's submission.
    response = await journey.read(journey.credentials.tutor, `/api/v1/lms/writing_homeworks/${journey.homeworkId}`);
    assert.equal(response.status, 200);
    assert.equal("submissions" in ((await response.json()) as { data: Row }).data, false);
    await journey.enrolTutor();
    const ownTutorResponse = await journey.read(journey.credentials.tutor, `/api/v1/lms/writing_submissions/${journey.tutorSubmissionId}`);
    assert.equal(ownTutorResponse.status, 200); assertStudentRelease(await ownTutorResponse.json(), false);
    await journey.reset(); await raw(false);
    // Null storage values are omitted, while a supplied zero above survives the projection.
    const reset = await (await journey.read()).json() as { data: Row };
    assert.equal(Object.prototype.hasOwnProperty.call(reset.data, "finalScore"), false);
    await journey.revoke();
    // Leaving the class ends homework and class reads. The owner keeps reading their own submission
    // (submissionReadable), and it stays unreleased after the reset.
    for (const path of [`/api/v1/lms/writing_homeworks/${journey.homeworkId}`, `/api/v1/lms/classes/${journey.classId}`]) {
      response = await journey.read(journey.credentials.student, path); assert.ok([403, 404].includes(response.status), path);
      assertStudentRelease(await response.json(), false);
    }
    response = await journey.read(); assert.equal(response.status, 200); assertStudentRelease(await response.json(), false);
  } finally { await runtime.close(); }
});
