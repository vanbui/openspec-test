import { seedMemberships } from "./helpers/lms-membership-fixture";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import type { UID } from "@strapi/strapi";
import { bothEngines } from "./helpers/lms-domain-runtime";
import { bootLmsEndpointRuntime, createLmsMatrixFixtures, assertLmsRefusal, assertLmsResponse,
  lmsLedger, repositoryDir } from "./helpers/lms-endpoint-runtime";
import { createJobStore } from "../src/platform/jobs/store";
import { createJobTransitions } from "../src/platform/jobs/transitions";
import { seedWritingAdvisoryState } from "./helpers/lms-writing-advisory-seed";

const ATTEMPT = "api::lms-online-test-attempt.lms-online-test-attempt";
const ANSWER = "api::lms-online-test-answer.lms-online-test-answer";
const EVENT = "api::lms-event-log.lms-event-log";
const SUBMISSION = "api::lms-writing-submission.lms-writing-submission";
const CLASS = "api::lms-class.lms-class";
const ITEM = "api::lms-question-set-item.lms-question-set-item";
const PRACTICE = "api::lms-question-attempt.lms-question-attempt";
const BUCKET = "api::lms-public-rate-limit-bucket.lms-public-rate-limit-bucket";
const USER = "api::idambox-user.idambox-user";
const PROFILE = "api::lms-learner-profile.lms-learner-profile";
type Row = { id: number; documentId: string; [key: string]: unknown };

bothEngines("cross-cutting transactional HTTP races", async (dialect, t) => {
  const directory = await mkdtemp(path.join(repositoryDir, "apps/backend/.tmp/lms-races-"));
  let runtime: Awaited<ReturnType<typeof bootLmsEndpointRuntime>> | undefined;
  try {
    runtime = await bootLmsEndpointRuntime("lms_concurrency", {
      IDAMBOX_PRIVATE_STORAGE: "local", IDAMBOX_PRIVATE_LOCAL_DIR: directory,
      LMS_PUBLIC_RATE_LIMIT_SECRET: "concurrent-http-secret",
      LMS_PUBLIC_TRUSTED_PEERS: "127.0.0.1,::1,::ffff:127.0.0.1",
    }, { dialect });
    assert.equal(runtime.dialect, dialect);
    const host = runtime.strapi;
    const f = await createLmsMatrixFixtures(runtime, t);
    const query = (uid: string) => host.db.query(uid as UID.ContentType);
    const send = (method: string, route: string, data: unknown, token = f.tokens.student1) => runtime!.request(route, {
      method, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ data }),
    });
    const ok = async (response: Response, row: string) => await assertLmsResponse(lmsLedger.find(o => o.row === row)!, response, 200) as { data: Row };
    const load = (uid: string, documentId: string) => query(uid).findOne({ where: { documentId }, populate: true }) as Promise<Row>;
    const state = async () => {
      const rows: Record<string, unknown> = {};
      for (const uid of Object.keys(host.contentTypes).filter(uid => uid.startsWith("api::") || uid === "plugin::upload.file").sort()) {
        rows[uid] = await query(uid).findMany({ populate: true, orderBy: { id: "asc" } });
      }
      return rows;
    };
    const revision = (row: Row) => ({ expectedUpdatedAt: new Date(String(row.updatedAt)).toISOString() });
    const writing = (row: Row, action: string, data: unknown) => send(action === "marking" ? "PUT" : "POST",
      `/api/v1/lms/writing_submissions/${row.documentId}/${action}`, data, f.tokens.tutor);
    try {
      await t.test("same Student start/save/submit race grades once with one submission and audit", async subtest => {
        const fresh = await f.makeTest();
        const auditCount = await query(EVENT).count({});
        const base = `/api/v1/lms/online_tests/${fresh.test.documentId}/attempts`;
        const starts = await Promise.all([send("POST", base, {}), send("POST", base, {})]);
        const first = await ok(starts[0], "20"), second = await ok(starts[1], "20");
        assert.equal(first.data.documentId, second.data.documentId);
        const id = first.data.documentId, route = `${base}/${id}`;
        await ok(await send("PUT", route, { answers: [{ questionId: fresh.question.documentId, selectedOptionIndices: [1] }] }), "21");
        const grading = require(path.join(path.dirname(require.resolve("@idambox/online-test-grading")), "grading.js")) as typeof import("@idambox/online-test-grading");
        const grade = subtest.mock.method(grading, "gradeAnswers");
        try {
          const [resume, save, submit, retry] = await Promise.all([
            send("POST", base, {}), send("PUT", route, { answers: [{ questionId: fresh.question.documentId, selectedOptionIndices: [0] }] }),
            send("POST", `${route}/submit`, {}), send("POST", `${route}/submit`, {}),
          ]);
          assert.ok([200, 409].includes(resume.status), await resume.text());
          assert.ok([200, 403, 409].includes(save.status), await save.text());
          const result = await ok(submit, "22");
          assert.deepEqual(await ok(retry, "22"), result);
          assert.equal(grade.mock.callCount(), 1);
          assert.equal(await query(ATTEMPT).count({ where: { onlineTest: { documentId: fresh.test.documentId }, student: { documentId: f.one.documentId } } }), 1);
          const answers = await query(ANSWER).findMany({ where: { attempt: { documentId: id } } });
          assert.equal(answers.length, 1);
          assert.deepEqual(answers[0].selectedOptionIndices, save.status === 200 ? [0] : [1]);
          assert.equal(result.data.attemptStatus, "SUBMITTED");
          assert.equal(answers[0].isCorrect, save.status === 200);
          assert.equal(Number(answers[0].pointsAwarded), save.status === 200 ? 1 : 0);
          assert.equal(Number(result.data.score), save.status === 200 ? 100 : 0);
          assert.equal(await query(EVENT).count({ where: { sourceDocumentId: id, eventType: "SUBMITTED" } }), 1);
          assert.equal(await query(EVENT).count({}), auditCount + 1, "no duplicate or extra audit rows");
          const before = await state();
          for (const response of await Promise.all([send("POST", `${route}/submit`, {}), send("POST", `${route}/submit`, {})])) {
            assert.deepEqual(await ok(response, "22"), result);
          }
          assert.equal(grade.mock.callCount(), 1);
          assert.deepEqual(await state(), before);
        } finally { grade.mock.restore(); }
      });

      await t.test("publish/edit/reset serialize, release once, and stale feedback cannot restore reset state", async () => {
        const prepared = await f.prepare(lmsLedger.find(o => o.row === "35")!, "tutor");
        const id = prepared.path.split("/").at(-2)!;
        let row = await load(SUBMISSION, id);
        const store = createJobStore(host, { enabled: application => application === "lms" });
        const job = await store.enqueue({ application: "lms", type: "writing-feedback-test", dedupeKey: id,
          payload: { submissionId: id, expectedUpdatedAt: row.updatedAt, draft: "Stale draft" }, payloadVersion: 1 });
        const claim = await store.claim();
        assert.ok(claim?.status === "claimed");
        assert.equal(claim.job.id, job.id);
        await seedWritingAdvisoryState(host, id, { aiDraftJob: job.id, aiDraftFeedback: "Stale draft", aiDraftRubric: "[]" });
        row = await load(SUBMISSION, id);
        const responses = await Promise.all([writing(row, "publish", revision(row)),
          writing(row, "marking", { ...revision(row), tutorFeedback: "Later review", tutorRubric: [{ criterionId: f.criterion.documentId, points: 3 }], finalScore: 3 }),
          writing(row, "reset", revision(row))]);
        assert.deepEqual(responses.map(r => r.status).sort(), [200, 409, 409]);
        // Bring every possible serial outcome to one release, then revoke that release.
        row = await load(SUBMISSION, id);
        if (!row.published) {
          if (!row.markedAt) {
            await ok(await writing(row, "marking", { ...revision(row), tutorFeedback: "Reviewed", tutorRubric: [{ criterionId: f.criterion.documentId, points: 3 }], finalScore: 3 }), "31");
            row = await load(SUBMISSION, id);
          }
          await ok(await writing(row, "publish", revision(row)), "35");
          row = await load(SUBMISSION, id);
        }
        assert.equal(await query(EVENT).count({ where: { sourceDocumentId: id, eventType: "PUBLISHED" } }), 1);
        await assertLmsRefusal(runtime!, { path: `/api/v1/lms/writing_submissions/${id}/marking`, init: {
          method: "PUT", headers: { authorization: `Bearer ${f.tokens.tutor}`, "content-type": "application/json" },
          body: JSON.stringify({ data: { ...revision(row), tutorFeedback: "Forbidden edit" } }),
        } }, 409, f, "released edit");
        await ok(await writing(row, "reset", revision(row)), "34");
        const before = await state();
        assert.deepEqual(await createJobTransitions(host).complete({ id: claim.job.id, generation: claim.job.generation,
          leaseOwner: claim.job.leaseOwner }), { status: "lost-authority" });
        assert.deepEqual(await state(), before);
        const reset = await load(SUBMISSION, id);
        assert.equal(reset.published, false);
        for (const key of ["tutorFeedback", "tutorRubric", "finalScore", "markedAt", "releasedAt", "aiDraftJob", "aiDraftFeedback"]) assert.equal(reset[key], null, key);
      });

      await t.test("materialise and same/altered practice replays apply mastery once", async () => {
        const materialise = () => send("POST", "/api/v1/lms/question_sets/materialize", { attemptId: f.submitted.documentId });
        const sets = await Promise.all([materialise(), materialise(), materialise()]);
        const results = await Promise.all(sets.map(response => ok(response, "43")));
        assert.deepEqual(results[0], results[1]); assert.deepEqual(results[1], results[2]);
        const set = results[0].data;
        const items = await query(ITEM).findMany({ where: { questionSet: { documentId: set.documentId } }, populate: { question: true } }) as Row[];
        assert.equal(items.length, 1);
        const item = items[0], question = item.question as Row;
        const subject = (f.pair.subject as Row).documentId;
        const route = `/api/v1/lms/practice/${subject}/attempts`;
        const data = { requestId: "cross-cutting-replay", questionSetId: set.documentId, itemId: item.documentId,
          questionId: question.documentId, selectedOptionIndices: [0] };
        let createdEvents = 0;
        const observe = async (event: { uid?: string }) => { if (event.uid === PRACTICE) createdEvents++; };
        host.eventHub.on("entry.create", observe);
        const settleEvents = async () => {
          const pool = host.db.connection.client.pool;
          let idle = 0;
          const deadline = Date.now() + 5_000;
          while (idle < 3 && Date.now() < deadline) {
            await new Promise(resolve => setTimeout(resolve, 25));
            idle = pool.numUsed() === 0 && pool.numPendingAcquires() === 0 ? idle + 1 : 0;
          }
          assert.equal(idle, 3, "post-commit event reads settled");
        };
        const creates = await Promise.all([send("POST", route, data), send("POST", route, data)]);
        const first = await ok(creates[0], "26");
        assert.deepEqual(await ok(creates[1], "26"), first);
        await settleEvents();
        assert.equal(createdEvents, 1);
        const before = await state();
        const replay = await Promise.all([send("POST", route, data), send("POST", route, data),
          send("POST", route, { ...data, selectedOptionIndices: [1] }), materialise()]);
        assert.deepEqual(await ok(replay[0], "26"), first);
        assert.deepEqual(await ok(replay[1], "26"), first);
        assert.equal(replay[2].status, 409, await replay[2].text());
        assert.deepEqual(await ok(replay[3], "43"), await ok(await materialise(), "43"));
        assert.deepEqual(await state(), before);
        assert.equal(await query(PRACTICE).count({ where: { questionSetItem: { documentId: item.documentId } } }), 1);
        assert.equal((await load(ITEM, item.documentId)).masteryStreak, 1);
        await settleEvents();
        assert.equal(createdEvents, 1, "replays emit no duplicate document event");
        host.eventHub.off("entry.create", observe);
      });

      await t.test("HTTP limiter increments cannot exceed either budget and refused claims roll back", async subtest => {
        const now = Date.now();
        subtest.mock.method(Date, "now", () => now);
        const buckets = () => query(BUCKET).findMany({ orderBy: { id: "asc" } });
        const before = await state();
        const read = () => runtime!.request("/api/v1/lms/public/campuses", { headers: { "x-forwarded-for": "192.0.2.59" } });
        for (let i = 0; i < 59; i++) assert.equal((await read()).status, 200);
        const reads = await Promise.all([read(), read(), read()]);
        assert.deepEqual(reads.map(r => r.status).sort(), [200, 429, 429]);
        const readFull = await buckets();
        assert.equal(readFull.length, 1);
        assert.equal(readFull[0].count, 60);
        for (const response of await Promise.all([read(), read()])) assert.equal(response.status, 429);
        assert.deepEqual(await buckets(), readFull);
        const afterReads = await state();
        for (const uid of Object.keys(before).filter(uid => uid !== BUCKET)) assert.deepEqual(afterReads[uid], before[uid], uid);
        await query(BUCKET).deleteMany({ where: {} });
        const data = { firstName: "Concurrent", lastName: "Contact", contactEmail: "race-budget@example.test", campus: f.campus.documentId };
        const form = (ip: number, fields = data) => runtime!.request("/api/v1/lms/enrolments", { method: "POST",
          headers: { "content-type": "application/json", "x-forwarded-for": `192.0.2.${ip}` }, body: JSON.stringify({ data: fields }) });
        const responses = await Promise.all(Array.from({ length: 6 }, (_, index) => form(60 + index)));
        assert.deepEqual(responses.map(r => r.status).sort(), [200, 200, 200, 429, 429, 429]);
        assert.equal(await query("api::lms-enrolment.lms-enrolment").count({ where: { contactEmail: data.contactEmail } }), 1);
        const full = await buckets();
        assert.equal(full.reduce((sum, row) => sum + row.count, 0), 6, "three contact and three IP increments only");
        assert.ok(full.every(row => row.count <= 3));
        const stateAfter = await state();
        for (const response of await Promise.all([form(70), form(71)])) assert.equal(response.status, 429);
        assert.deepEqual(await buckets(), full, "contact refusal rolls back its IP dimension");
        assert.deepEqual(await state(), stateAfter);
        await query(BUCKET).deleteMany({ where: {} });
        const ips = await Promise.all(Array.from({ length: 7 }, (_, index) => form(80, { ...data, contactEmail: `race-ip-${index}@example.test` })));
        assert.deepEqual(ips.map(r => r.status).sort(), [200, 200, 200, 200, 200, 429, 429]);
        const ipFull = await buckets();
        assert.equal(ipFull.reduce((sum, row) => sum + row.count, 0), 10);
        assert.ok(ipFull.every(row => row.count <= 5));
        for (const response of await Promise.all([form(80, { ...data, contactEmail: "race-ip-denied@example.test" }), form(80)])) assert.equal(response.status, 429);
        assert.deepEqual(await buckets(), ipFull);
        const after = await state();
        for (const uid of Object.keys(before).filter(uid => ![BUCKET, "api::lms-enrolment.lms-enrolment"].includes(uid))) assert.deepEqual(after[uid], before[uid], uid);
      });

      // 21-08 retired the legacy Strapi-admin approval route. Concurrent portal approval, replay and rollback are proved in
      // lms-admin-lifecycle.integration and lms-admin-replay.integration; here the retired route stays refused under load.
      await t.test("concurrent calls to the retired legacy approval route are refused and change nothing", async () => {
        const sendApproval = () => send("POST", `/lms/enrolments/${f.lead.documentId}/approve`, {}, f.tokens.adminPermitted);
        const before = await state();
        for (const response of await Promise.all([sendApproval(), sendApproval(), sendApproval()])) {
          assert.ok([404, 405].includes(response.status), `${response.status} ${await response.text()}`);
        }
        assert.deepEqual(await state(), before, "no partial rows or relations");
      });

      await t.test("Student removal and Tutor unlink serialize with writes and forbid all later writes", async () => {
        const fresh = await f.makeTest();
        const base = `/api/v1/lms/online_tests/${fresh.test.documentId}/attempts`;
        const start = await ok(await send("POST", base, {}), "20");
        const route = `${base}/${start.data.documentId}`;
        const prepared = await f.prepare(lmsLedger.find(o => o.row === "31")!, "tutor");
        const id = prepared.path.split("/").at(-2)!;
        const row = await load(SUBMISSION, id);
        const attemptBefore = await load(ATTEMPT, start.data.documentId);
        const submissionBefore = await load(SUBMISSION, id);
        const observed: Record<string, boolean[]> = { student: [], tutor: [] };
        const unsubscribe = host.db.lifecycles.subscribe({ models: [ATTEMPT, SUBMISSION], beforeUpdate: async event => {
          const branch = event.model.uid === ATTEMPT ? "student" : "tutor";
          const field = branch === "student" ? "students" : "tutors";
          const person = branch === "student" ? f.one : f.tutor;
          const member = await query(CLASS).findOne({ where: { documentId: f.classA.documentId,
            [field]: { documentId: person.documentId } } });
          observed[branch].push(!!member);
        } });
        const [save, mark] = await Promise.all([
          send("PUT", route, { answers: [{ questionId: fresh.question.documentId, selectedOptionIndices: [0] }] }),
          writing(row, "marking", { ...revision(row), tutorFeedback: "Membership race" }),
          seedMemberships(host, () => host.documents(CLASS).update({ documentId: f.classA.documentId, data: {
            students: { disconnect: [f.one.documentId] }, tutors: { disconnect: [f.tutor.documentId] },
          } })),
        ]);
        try {
          assert.ok([200, 403].includes(save.status), await save.text());
          assert.ok([200, 403].includes(mark.status), await mark.text());
          assert.deepEqual(observed.student, save.status === 200 ? [true] : [], "Student is still a member at the write");
          assert.deepEqual(observed.tutor, mark.status === 200 ? [true] : [], "Tutor is still linked at the write");
          if (save.status === 403) assert.deepEqual(await load(ATTEMPT, start.data.documentId), attemptBefore);
          if (mark.status === 403) assert.deepEqual(await load(SUBMISSION, id), submissionBefore);
          const before = await state();
          for (const response of await Promise.all([send("PUT", route, { answers: [] }),
            writing(await load(SUBMISSION, id), "marking", { ...revision(await load(SUBMISSION, id)), tutorFeedback: "Non-member" })])) {
            assert.equal(response.status, 403, await response.text());
          }
          assert.deepEqual(await state(), before);
        } finally {
          unsubscribe();
          await seedMemberships(host, () => host.documents(CLASS).update({ documentId: f.classA.documentId, data: {
            students: { connect: [f.one.documentId] }, tutors: { connect: [f.tutor.documentId] },
          } }));
        }
      });
      assert.deepEqual(f.calls, [], "races never reach storage, upload or video providers");
    } finally { f.restore(); }
  } finally {
    try { await runtime?.close(); } finally { await rm(directory, { recursive: true, force: true }); }
  }
});

bothEngines("operational class HTTP edits serialize with session creation and enrolment placement", async (dialect, t) => {
  const { randomUUID } = await import("node:crypto");
  const { lifecycleFixture } = await import("./helpers/lms-admin-lifecycle-fixture");
  const { createAdminMatrixActors } = await import("./helpers/lms-endpoint-runtime");
  const runtime = await bootLmsEndpointRuntime("admin_class_races", {}, { dialect });
  const host = runtime.strapi, f = await lifecycleFixture(host);
  try {
    const admins = await createAdminMatrixActors(runtime);
    const campus = await f.create("api::lms-campus.lms-campus", { name: "Concurrent class campus", code: "RACE-CLASS" });
    const send = (method: string, suffix: string, data: object, token = admins.tokens.administratorOne) => runtime.request(`/api/v1/lms/admin${suffix}`, {
      method, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ data }),
    });
    const createBody = { requestId: randomUUID(), className: "Concurrent replay", campusId: f.campus.documentId, academicPeriodId: f.period.documentId, subjectLevelId: f.subjectLevel.documentId };
    const replays = await Promise.all([send("POST", "/classes", createBody), send("POST", "/classes", createBody)]);
    for (const response of replays) assert.equal(response.status, 201, await response.clone().text());
    const [first, retry] = await Promise.all(replays.map(r => r.json())) as any[];
    assert.deepEqual(first, retry);
    assert.equal(await host.db.query(EVENT).count({ where: { correlationId: createBody.requestId } }), 1);
    const changed = await send("POST", "/classes", { ...createBody, className: "Changed digest" });
    assert.equal(changed.status, 409);
    // Real parallel requests on different actors exercise the class lock, not the per-actor replay lock.
    const id = first.data.documentId, stored = await host.db.query(CLASS).findOne({ where: { documentId: id } });
    const revision = new Date(stored.updatedAt).toISOString();
    const updates = await Promise.all([send("PUT", `/classes/${id}`, { requestId: randomUUID(), expectedUpdatedAt: revision, description: "One" }),
      send("PUT", `/classes/${id}`, { requestId: randomUUID(), expectedUpdatedAt: revision, description: "Two" }, admins.tokens.administratorTwo)]);
    assert.deepEqual(updates.map(r => r.status).sort(), [200, 409]);
    for (let i = 0; i < 4; i++) {
      const cls = await f.create(CLASS, { className: `Session reference race ${i}`, campus: f.campus.documentId, academicPeriod: f.period.documentId, subjectLevel: f.subjectLevel.documentId });
      const input = { requestId: randomUUID(), expectedUpdatedAt: new Date(cls.updatedAt).toISOString(), campusId: campus.documentId };
      const [edit, session] = await Promise.all([send("PUT", `/classes/${cls.documentId}`, input), f.create(f.SESSION, {
        lmsClass: cls.documentId, campus: f.campus.documentId, startsAt: "2099-02-01T09:00:00Z", endsAt: "2099-02-01T10:00:00Z" })]);
      assert.ok(session.documentId); assert.ok([200, 409].includes(edit.status), await edit.clone().text());
      if (edit.status === 409) assert.equal((await edit.json() as any).error.details.code, "CLASS_REFERENCES_IMMUTABLE");
      const before = await host.db.query(EVENT).count();
      const row = await host.db.query(CLASS).findOne({ where: { documentId: cls.documentId }, populate: ["campus"] });
      const refused = await send("PUT", `/classes/${cls.documentId}`, { requestId: randomUUID(), expectedUpdatedAt: new Date(row.updatedAt).toISOString(),
        campusId: row.campus.documentId === campus.documentId ? f.campus.documentId : campus.documentId });
      assert.equal(refused.status, 409); assert.equal(await host.db.query(EVENT).count(), before);
    }
    for (let i = 0; i < 4; i++) {
      const cls = await f.create(CLASS, { className: `Placement reference race ${i}`, campus: f.campus.documentId, academicPeriod: f.period.documentId, subjectLevel: f.subjectLevel.documentId });
      const waiting = await f.waitlist();
      const [edit, placement] = await Promise.all([
        send("PUT", `/classes/${cls.documentId}`, { requestId: randomUUID(), expectedUpdatedAt: new Date(cls.updatedAt).toISOString(), campusId: campus.documentId }, admins.tokens.administratorTwo),
        send("POST", `/enrolments/${waiting.documentId}/place`, { ...f.input(waiting), classId: cls.documentId }),
      ]);
      assert.deepEqual([edit.status, placement.status].sort(), [200, 409]);
      const current = await host.db.query(CLASS).findOne({ where: { documentId: cls.documentId }, populate: ["campus", "students"] });
      const lead = await f.read(waiting.documentId);
      if (placement.status === 200) {
        assert.equal(current.campus.documentId, f.campus.documentId); assert.equal(lead.lifecycleStatus, "ENROLLED");
        assert.ok(current.students.some((p: any) => p.documentId === lead.provisionedUser.documentId));
      } else { assert.equal(current.campus.documentId, campus.documentId); assert.equal(lead.lifecycleStatus, "WAITLIST"); assert.deepEqual(current.students, []); }
    }
  } finally { f.restore(); await runtime.close(); }
});

bothEngines("portal session changes race Tutor attendance under the same parent/session locks", async (dialect, t) => {
  // The matrix fixture stores a private PDF, so this runtime needs local private storage like the first race test.
  const directory = await mkdtemp(path.join(repositoryDir, "apps/backend/.tmp/lms-roll-races-"));
  const runtime = await bootLmsEndpointRuntime("session_roll_races", { IDAMBOX_PRIVATE_STORAGE: "local", IDAMBOX_PRIVATE_LOCAL_DIR: directory }, { dialect });
  try {
    const host = runtime.strapi, f = await createLmsMatrixFixtures(runtime, t);
    const { centreDay, centreInstant } = require(path.join(host.dirs.dist.root, "src/lms/timetable/centre-time")) as typeof import("../src/lms/timetable/centre-time");
    const { randomUUID } = await import("node:crypto");
    const send = (route: string, method: string, data: object, token: string) => runtime.request(route, { method,
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ data }) });
    let sequence = 0;
    for (const kind of ["cancel", "move", "make_up"]) {
      // An open Tutor roll necessarily uses today; centreInstant establishes the Sydney day boundary.
      const now = new Date(), midnight = centreInstant(centreDay(now)).getTime();
      const start = midnight + (now.getTime() - midnight) - 10 * 60000 + ++sequence * 1000;
      const row = await host.documents("api::lms-session.lms-session").create({ data: { lmsClass: f.classA.documentId,
        campus: f.campus.documentId, startsAt: new Date(start).toISOString(), endsAt: new Date(start + 3600000).toISOString() } } as never);
      const sessionId = row.documentId;
      const admin = { requestId: randomUUID(), expectedUpdatedAt: new Date(String(row.updatedAt)).toISOString(), changeNote: "Family schedule update", reason: "Reviewed operational change",
        ...(kind === "cancel" ? {} : { startsAt: centreInstant("2099-12-01", 9 + ["move", "make_up"].indexOf(kind)).toISOString(), endsAt: centreInstant("2099-12-01", 10 + ["move", "make_up"].indexOf(kind)).toISOString() }) };
      const before = await host.db.query(EVENT).count();
      const [change, roll] = await Promise.all([
        send(`/api/v1/lms/admin/sessions/${sessionId}/${kind}`, "POST", admin, f.tokens.administratorOne!),
        send(`/api/v1/lms/sessions/${sessionId}/roll`, "PUT", { expectedUpdatedAt: null, entries: [{ studentId: f.one.documentId, status: "PRESENT" }] }, f.tokens.tutor!),
      ]);
      assert.equal(change.status, 200, await change.text());
      assert.ok([200, 409].includes(roll.status), await roll.text());
      const records = await host.db.query("api::lms-attendance.lms-attendance").findMany({ where: { session: { documentId: sessionId } }, populate: ["student", "recordedBy"] });
      assert.equal(records.length, roll.status === 200 ? 1 : 0);
      if (records.length) { assert.equal(records[0].student.documentId, f.one.documentId); assert.equal(records[0].recordedBy.documentId, f.tutor.documentId); }
      const rollEvents = await host.db.query(EVENT).findMany({ where: { sourceDocumentId: sessionId, eventType: "ROLL_RECORDED" } });
      assert.equal(rollEvents.length, roll.status === 200 ? 1 : 0);
      const events = await host.db.query(EVENT).findMany({ where: { correlationId: admin.requestId } });
      assert.equal(events.filter(event => event.userDocumentId == null).length, 1);
      assert.equal(await host.db.query(EVENT).count(), before + events.length + rollEvents.length);
      const stored = await host.db.query("api::lms-session.lms-session").findOne({ where: { documentId: sessionId } });
      if (kind === "cancel") assert.equal(stored.status, "CANCELLED");
      if (kind === "move") assert.equal(new Date(stored.startsAt).toISOString(), admin.startsAt);
      if (kind === "make_up") { assert.equal(stored.status, "SCHEDULED"); assert.equal(await host.db.query("api::lms-session.lms-session").count({ where: { makeUpFor: { documentId: sessionId } } }), 1); }
    }
  } finally { await runtime.close(); await rm(directory, { recursive: true, force: true }); }
});

bothEngines("placement HTTP submit/send/revoke/withdraw/transfer and duplicate completion serialize", async (dialect, t) => {
  let runtime: Awaited<ReturnType<typeof bootLmsEndpointRuntime>> | undefined;
  let fixture: Awaited<ReturnType<typeof import("./helpers/lms-admin-exam-fixture").adminExamFixture>> | undefined;
  try {
    runtime = await bootLmsEndpointRuntime("placement_http_races", { LMS_PUBLIC_URL: "https://lms.example.test" }, { dialect });
    const host = runtime.strapi;
    fixture = await (await import("./helpers/lms-admin-exam-fixture")).adminExamFixture(host);
    const f = fixture, admins = await (await import("./helpers/lms-endpoint-runtime")).createAdminMatrixActors(runtime);
    const send = (suffix: string, data: object, token = admins.tokens.administratorOne) => runtime!.request(`/api/v1/lms/admin${suffix}`, {
      method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ data }),
    });
    const exam = (clear: string, suffix: string) => runtime!.request(`/api/v1/lms/exam${suffix}`, {
      method: "POST", headers: { "x-lms-exam-token": clear, "content-type": "application/json" }, body: JSON.stringify({ data: {} }),
    });
    await t.test("duplicate completion is one transition/event; another administrator loses its stale decision", async () => {
      const item = await f.make(), clear = await f.issue(item.assignment);
      await f.examAction(clear, "start-exam-attempt"); await f.examAction(clear, "submit-exam-attempt");
      const before = await f.snapshot(item.lead.documentId, item.assignment.documentId);
      const body = { ...f.lifecycleInput(before.lead), assignmentId: item.assignment.documentId };
      const route = `/enrolments/${item.lead.documentId}/placement_complete`;
      const results = await Promise.all([send(route, body), send(route, body)]);
      for (const response of results) assert.equal(response.status, 200, await response.clone().text());
      const values = await Promise.all(results.map(response => response.json())) as any[];
      assert.deepEqual(values[0], values[1]); assert.equal(values[0].data.eventIds.length, 1);
      assert.equal(values[0].data.enrolment.lifecycleStatus, "WAITLIST"); assert.equal(values[0].data.successor, null);
      const after = await f.snapshot(item.lead.documentId, item.assignment.documentId);
      assert.deepEqual(after.attempts, before.attempts); assert.deepEqual(after.tokens, before.tokens); assert.deepEqual(after.assignment, before.assignment);
      assert.deepEqual(after.lead.pendingContacts, before.lead.pendingContacts);
      const lost = await send(route, { ...body, requestId: require("node:crypto").randomUUID() }, admins.tokens.administratorTwo);
      assert.equal(lost.status, 409); assert.deepEqual(await f.snapshot(item.lead.documentId, item.assignment.documentId), after);
      // Real competing actors, distinct request identities, same version.
      const next = await f.make(), nextClear = await f.issue(next.assignment);
      await f.examAction(nextClear, "start-exam-attempt"); await f.examAction(nextClear, "submit-exam-attempt");
      const current = await f.read(next.lead.documentId);
      const competing = await Promise.all([admins.tokens.administratorOne, admins.tokens.administratorTwo].map(token =>
        send(`/enrolments/${current.documentId}/placement_complete`, { ...f.lifecycleInput(current), assignmentId: next.assignment.documentId }, token)));
      assert.deepEqual(competing.map(response => response.status).sort(), [200, 409]);
    });
    for (const closing of ["revoke", "withdraw", "transfer"]) await t.test(`submit/send race ${closing}: no partial work and other-row token redeems`, async () => {
      const item = await f.make(), clear = await f.issue(item.assignment);
      await f.examAction(clear, "start-exam-attempt");
      // Permit a fresh send while preserving a real issued capability; metadata columns bypass fixture-only time.
      await f.inject(f.service.ASSIGNMENT, item.assignment, { sentAt: new Date(Date.now() - 120_000).toISOString() });
      const other = await f.make(item.lead.provisionedUser), otherClear = await f.issue(other.assignment);
      const otherBefore = await f.snapshot(other.lead.documentId, other.assignment.documentId);
      let target: { documentId: string } | undefined;
      if (closing === "transfer") {
        await f.link(item.lead, "lmsClass", f.cls); await f.inject(f.LEAD, item.lead, { lifecycleStatus: "ENROLLED" });
        const { seedMemberships } = await import("./helpers/lms-membership-fixture");
        await seedMemberships(host, () => host.documents(f.CLASS as never).update({ documentId: f.cls.documentId,
          data: { students: { connect: [item.lead.provisionedUser.documentId] } } } as never));
        target = await f.create(f.CLASS, { className: "Race transfer destination", campus: f.campus.documentId,
          academicPeriod: f.period.documentId, subjectLevel: f.subjectLevel.documentId });
      }
      const before = await f.snapshot(item.lead.documentId, item.assignment.documentId);
      const closeRoute = closing === "revoke" ? `/placement_assignments/${item.assignment.documentId}/revoke` : `/enrolments/${item.lead.documentId}/${closing}`;
      const closeBody = { ...f.lifecycleInput(closing === "revoke" ? before.assignment : before.lead), ...(target ? { targetClassId: target.documentId } : {}) };
      const submitRoute = "/attempt/submit";
      const [submit, resend, close] = await Promise.all([
        exam(clear, submitRoute), send(`/placement_assignments/${item.assignment.documentId}/exam_link`, f.input(before.assignment), admins.tokens.administratorTwo),
        send(closeRoute, closeBody),
      ]);
      assert.ok([200, 404].includes(submit.status), await submit.clone().text());
      assert.ok([200, 409].includes(close.status), await close.clone().text());
      assert.ok([200, 409].includes(resend.status), await resend.clone().text());
      const after = await f.snapshot(item.lead.documentId, item.assignment.documentId);
      assert.equal(after.attempts.length, 1);
      assert.equal(after.attempts[0].attemptStatus, submit.status === 200 ? "SUBMITTED" : "IN_PROGRESS");
      assert.equal(after.assignment.sendCount, before.assignment.sendCount + (resend.status === 200 ? 1 : 0));
      assert.equal(after.events.filter(event => event.correlationId === closeBody.requestId).length, close.status === 200 ? 1 : 0);
      if (close.status === 200) {
        assert.equal(after.lead.lifecycleStatus, { revoke: "WAITLIST", withdraw: "WITHDRAWN", transfer: "TRANSFERRED" }[closing]);
        if (closing === "revoke" || submit.status !== 200) assert.ok(after.assignment.revokedAt);
        else assert.deepEqual(after.assignment.revokedAt, before.assignment.revokedAt);
      } else {
        assert.equal(closing, "revoke", "withdraw/transfer use the enrolment W and always finish");
        assert.equal(resend.status, 200, "the assignment W changed only when send won");
        assert.deepEqual(after.lead, before.lead);
      }
      if (closing === "revoke") assert.deepEqual(after.lead.pendingContacts, before.lead.pendingContacts);
      else assert.equal(after.lead.pendingContacts.length, before.lead.pendingContacts.length + (closing === "withdraw" ? 1 : 0));
      assert.deepEqual(await f.snapshot(other.lead.documentId, other.assignment.documentId), otherBefore);
      assert.equal((await exam(otherClear, "/attempt")).status, 200);
      if (close.status === 200) await assert.rejects(f.tokens.resolveExamToken(host, clear), { status: 404 });
    });
  } finally { fixture?.restore(); await runtime?.close(); }
});
