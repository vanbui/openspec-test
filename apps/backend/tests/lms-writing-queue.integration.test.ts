import { seedMemberships } from "./helpers/lms-membership-fixture";
import assert from "node:assert/strict";
import test from "node:test";
import type { UID } from "@strapi/strapi";
import { assertLmsWireSchema, bootLmsEndpointRuntime } from "./helpers/lms-endpoint-runtime";

const USER = "api::idambox-user.idambox-user";
const CLASS = "api::lms-class.lms-class";
const MODULE = "api::lms-module.lms-module";
const HOMEWORK = "api::lms-writing-homework.lms-writing-homework";
const SUBMISSION = "api::lms-writing-submission.lms-writing-submission";
type Row = { id: number; documentId: string; [key: string]: unknown };
type Collection = { data: Row[]; meta: { pagination: { page: number; pageSize: number; pageCount: number; total: number } } };
const listSchema = { $ref: "#/components/schemas/LmsListWritingSubmissionsResponse" };
const timestamp = "2026-01-02T00:00:00.000Z";

test("awaiting-marking uses the current Tutor branch before count and stable paging over HTTP", { timeout: 600_000 }, async t => {
  const runtime = await bootLmsEndpointRuntime("lms_writing_queue");
  try {
    const { strapi } = runtime;
    const query = (uid: string) => strapi.db.query(uid as UID.ContentType);
    const person = async (email: string) => {
      const row = await query(USER).findOne({ where: { email }, populate: { roles: true } }) as Row | null;
      assert.ok(row, email);
      return row;
    };
    const tutor = await person("lms.tutor@idambox.com");
    const dual = await person("lms.tutor.analyst@idambox.com");
    const one = await person("lms.student.one@idambox.com");
    const two = await person("lms.student.two@idambox.com");
    const tokenFor = async (email: Parameters<typeof runtime.subjectFor>[0], app: "lms" | "csrm" = "lms") => runtime.token(await runtime.subjectFor(email), app);
    const token = await tokenFor("lms.tutor@idambox.com");
    const dualToken = await tokenFor("lms.tutor.analyst@idambox.com");
    const oneToken = await tokenFor("lms.student.one@idambox.com");
    const twoToken = await tokenFor("lms.student.two@idambox.com");
    const classA = await query(CLASS).findOne({ where: { className: "LMS Development Class A" } }) as Row;
    const classB = await query(CLASS).findOne({ where: { className: "LMS Development Class B" } }) as Row;
    assert.ok(classA && classB);
    const lesson = async (lmsClass: string, orderIndex: number) => strapi.documents(MODULE).create({ data: {
      title: "Queue lesson", moduleType: "LESSON", orderIndex, lmsClass,
    } });
    const moduleA = await lesson(classA.documentId, 131);
    const moduleB = await lesson(classB.documentId, 132);
    const homework = await strapi.documents(HOMEWORK).create({ data: { title: "Queue writing", promptText: "Write a story.", module: moduleA.documentId } });
    const foreign = await strapi.documents(HOMEWORK).create({ data: { title: "Foreign writing", promptText: "Other story.", module: moduleB.documentId } });
    const create = async (student: string, writingHomework = homework.documentId, submissionStatus: "SUBMITTED" | "DRAFT" = "SUBMITTED") =>
      await strapi.documents(SUBMISSION).create({ data: { student, writingHomework, submissionStatus,
        submissionText: "Queue private essay", ...(submissionStatus === "SUBMITTED" ? { submittedAt: timestamp } : {}), published: false,
        tutorFeedback: "Queue private feedback", finalScore: 0, markedAt: timestamp,
      } }) as Row;
    // Historical release inconsistencies are inserted only into this disposable database, below the write guards.
    const release = async (row: Row, published: boolean | null, releasedAt: string | null) => {
      const meta = strapi.db.metadata.get(SUBMISSION);
      const column = (name: string) => (meta.attributes[name] as { columnName: string }).columnName;
      await strapi.db.getConnection(meta.tableName).where(column("documentId"), row.documentId)
        .update({ [column("published")]: published, [column("releasedAt")]: releasedAt });
    };
    const get = (queryString: string, bearer = token) => runtime.request(`/api/v1/lms/writing_submissions${queryString ? `?${queryString}` : ""}`,
      { headers: { authorization: `Bearer ${bearer}` } });
    const list = async (queryString: string, bearer = token) => {
      const response = await get(queryString, bearer);
      assert.equal(response.status, 200, await response.clone().text());
      const body = await response.json() as Collection;
      assertLmsWireSchema(listSchema, body);
      return body;
    };
    const filter = `queue=awaiting-marking&classId=${classA.documentId}`;
    const baselineQueue = await list(filter);
    const baselineDefault = await list(`classId=${classA.documentId}&pageSize=100`);
    const expected: string[] = [];
    for (let index = 0; index < 103; index++) expected.push((await create(index % 2 ? one.documentId : two.documentId)).documentId);
    for (const [published, releasedAt] of [[true, null], [false, timestamp], [null, timestamp], [null, null]] as const) {
      const row = await create(one.documentId);
      await release(row, published, releasedAt);
      expected.push(row.documentId);
    }
    const draft = await create(one.documentId, homework.documentId, "DRAFT");
    const released = await create(one.documentId);
    await release(released, true, timestamp);
    const self = await create(tutor.documentId);
    const unrelatedOwn = await create(tutor.documentId, foreign.documentId);
    const foreignRow = await create(two.documentId, foreign.documentId);
    const orphanModule = await lesson(classA.documentId, 133);
    const orphanHomework = await strapi.documents(HOMEWORK).create({ data: { title: "Orphan writing", promptText: "Orphan story.", module: orphanModule.documentId } });
    const orphan = await create(one.documentId, orphanHomework.documentId);
    // Break one persisted parent link, as may happen to historical data; the endpoint must fail closed.
    const parentMeta = strapi.db.metadata.get(MODULE);
    const join = parentMeta.attributes.lmsClass as { joinTable: { name: string; joinColumn: { name: string } } };
    await strapi.db.getConnection(join.joinTable.name).where(join.joinTable.joinColumn.name, orphanModule.id).delete();
    expected.push(...baselineQueue.data.map(row => row.documentId));
    assert.equal(baselineQueue.meta.pagination.total, baselineQueue.data.length, "baseline must fit one page");
    expected.sort();

    await t.test("no-enrolment Tutor gets only submitted unreleased non-own rows, with truthful 25/100 pages", async () => {
      const current = await query(CLASS).findMany({ where: { students: { documentId: tutor.documentId } } });
      assert.equal(current.length, 0, "Tutor fixture must have no Student enrolment");
      for (const pageSize of [25, 100]) {
        const seen: string[] = [];
        for (let page = 1; page <= Math.ceil(expected.length / pageSize); page++) {
          const body = await list(`${filter}&page=${page}&pageSize=${pageSize}`);
          assert.deepEqual(body.meta.pagination, { page, pageSize, pageCount: Math.ceil(expected.length / pageSize), total: expected.length });
          assert.deepEqual(body.data.map(row => row.documentId), expected.slice((page - 1) * pageSize, page * pageSize));
          assert.ok(body.data.every(row => row.submissionStatus === "SUBMITTED" && (row.student as Row).documentId !== tutor.documentId));
          seen.push(...body.data.map(row => row.documentId));
        }
        assert.deepEqual(seen, expected);
      }
      for (const page of [999, Number.MAX_SAFE_INTEGER]) {
        const body = await list(`${filter}&page=${page}&pageSize=100`);
        assert.deepEqual(body.data, []);
        assert.equal(body.meta.pagination.total, expected.length);
      }
      const empty = await list(`queue=awaiting-marking&classId=${classB.documentId}`);
      assert.deepEqual(empty, { data: [], meta: { pagination: { page: 1, pageSize: 25, pageCount: 0, total: 0 } } });
      const all = await list("queue=awaiting-marking&pageSize=100");
      assert.equal(all.meta.pagination.total, expected.length);
      for (const row of [draft, released, self, unrelatedOwn, foreignRow, orphan]) assert.ok(!expected.includes(row.documentId));
    });

    await t.test("Student enrolment elsewhere cannot widen the Tutor queue; default union and owner projection remain", async () => {
      await seedMemberships(strapi, () => strapi.documents(CLASS).update({ documentId: classB.documentId, data: { students: { connect: [tutor.documentId] } } }));
      const body = await list("queue=awaiting-marking&pageSize=100");
      assert.equal(body.meta.pagination.total, expected.length);
      assert.ok(!body.data.some(row => row.documentId === unrelatedOwn.documentId));
      const defaultList = await list(`classId=${classA.documentId}&pageSize=100`);
      // The ordinary population includes drafts, released and own submissions; paging does not redefine its total.
      assert.equal(defaultList.meta.pagination.total, baselineDefault.meta.pagination.total + 110);
      const ownDefault = await list(`classId=${classB.documentId}`, token);
      const own = ownDefault.data.find(row => row.documentId === unrelatedOwn.documentId);
      assert.ok(own);
      for (const key of ["tutorFeedback", "finalScore", "markedAt", "student"]) assert.equal(key in own, false, key);
      const detail = await runtime.request(`/api/v1/lms/writing_submissions/${self.documentId}`, { headers: { authorization: `Bearer ${token}` } });
      assert.equal(detail.status, 200);
      const ownDetail = (await detail.json() as { data: Row }).data;
      assert.equal("tutorFeedback" in ownDetail, false);
      assert.equal("finalScore" in ownDetail, false);
      const defaultIds: string[] = [];
      for (let page = 1; page <= defaultList.meta.pagination.pageCount; page++) {
        const next = await list(`classId=${classA.documentId}&pageSize=100&page=${page}`);
        defaultIds.push(...next.data.map(row => row.documentId));
      }
      for (const row of [draft, released, self]) assert.ok(defaultIds.includes(row.documentId));
    });

    await t.test("dual LMS Tutor and CSRM Analyst has only fresh linked-class authority", async () => {
      const unlinked = await list(filter, dualToken);
      assert.equal(unlinked.meta.pagination.total, 0);
      await seedMemberships(strapi, () => strapi.documents(CLASS).update({ documentId: classA.documentId, data: { tutors: { connect: [dual.documentId] } } }));
      try {
        const body = await list(`${filter}&pageSize=100`, dualToken);
        assert.equal(body.meta.pagination.total, expected.length + 1, "other Tutor's own submission belongs to this Tutor's queue");
      } finally {
        await seedMemberships(strapi, () => strapi.documents(CLASS).update({ documentId: classA.documentId, data: { tutors: { disconnect: [dual.documentId] } } }));
      }
      assert.equal((await list(filter, dualToken)).meta.pagination.total, 0);
    });

    await t.test("membership and parent moves are re-resolved for every queue request", async () => {
      await seedMemberships(strapi, () => strapi.documents(CLASS).update({ documentId: classA.documentId, data: { tutors: { disconnect: [tutor.documentId] } } }));
      try { assert.equal((await list(filter)).meta.pagination.total, 0); }
      finally { await seedMemberships(strapi, () => strapi.documents(CLASS).update({ documentId: classA.documentId, data: { tutors: { connect: [tutor.documentId] } } })); }
      await strapi.documents(MODULE).update({ documentId: moduleA.documentId, data: { lmsClass: classB.documentId } });
      try { assert.equal((await list(filter)).meta.pagination.total, baselineQueue.meta.pagination.total); }
      finally { await strapi.documents(MODULE).update({ documentId: moduleA.documentId, data: { lmsClass: classA.documentId } }); }
      assert.equal((await list(filter)).meta.pagination.total, expected.length);
    });

    await t.test("strict query, wrong-app, inactive, revoked and Student requests deny without effects or leakage", async () => {
      const snapshot = async () => {
        const rows: Record<string, unknown> = {};
        for (const uid of Object.keys(strapi.contentTypes).filter(uid => uid.startsWith("api::"))) {
          rows[uid] = await query(uid).findMany({ populate: true, orderBy: { documentId: "asc" } });
        }
        return rows;
      };
      const refuse = async (queryString: string, bearer: string, expectedStatus: number) => {
        const before = await snapshot();
        const response = await get(queryString, bearer);
        const text = await response.text();
        assert.equal(response.status, expectedStatus, text);
        assertLmsWireSchema({ $ref: "#/components/schemas/LmsError" }, JSON.parse(text));
        for (const secret of ["Queue private essay", "Queue private feedback", self.documentId, foreignRow.documentId]) assert.ok(!text.includes(secret));
        assert.deepEqual(await snapshot(), before);
      };
      for (const bearer of [oneToken, twoToken, await tokenFor("lms.tutor@idambox.com", "csrm"),
        await tokenFor("lms.tutor.analyst@idambox.com", "csrm")]) await refuse(filter, bearer, 403);
      for (const suffix of ["queue=", "queue=other", "queue=awaiting-marking&queue=awaiting-marking", "queue[]=awaiting-marking",
        "queue=awaiting-marking&status=SUBMITTED", "queue=awaiting-marking&pageSize=101", "queue=awaiting-marking&classId=1"]) {
        await refuse(suffix, token, 400);
      }
      const subject = "queue-inactive";
      await strapi.documents(USER).create({ data: { username: subject, email: `${subject}@example.test`, externalSubject: subject,
        displayName: "Inactive", accountStatus: "inactive", protected: false, grantsGeneration: 0 } });
      await refuse(filter, await runtime.token(subject), 403);
      const roles = (tutor.roles as Row[]).map(row => row.documentId);
      await strapi.documents(USER).update({ documentId: tutor.documentId, data: { roles: [] } });
      try { await refuse(filter, token, 403); }
      finally { await strapi.documents(USER).update({ documentId: tutor.documentId, data: { roles } }); }
      const enabled = process.env.IDAMBOX_APP_LMS_ENABLED;
      process.env.IDAMBOX_APP_LMS_ENABLED = "false";
      try { await refuse(filter, token, 403); }
      finally { if (enabled === undefined) delete process.env.IDAMBOX_APP_LMS_ENABLED; else process.env.IDAMBOX_APP_LMS_ENABLED = enabled; }
    });
  } finally { await runtime.close(); }
});
