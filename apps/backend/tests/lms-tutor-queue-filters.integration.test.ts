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

// lms-phase-17-tutor-workspace item 3: queue views, Tutor-only narrowing and ordering, and the class on Tutor rows.
test("queue views, filters and sort are Tutor-only, scoped and consistent with the counts", { timeout: 600_000 }, async t => {
  const runtime = await bootLmsEndpointRuntime("lms_tutor_queue_filters");
  try {
    const { strapi } = runtime;
    const query = (uid: string) => strapi.db.query(uid as UID.ContentType);
    const person = async (email: string) => await query(USER).findOne({ where: { email } }) as Row;
    const tutor = await person("lms.tutor@idambox.com");
    const one = await person("lms.student.one@idambox.com");
    const two = await person("lms.student.two@idambox.com");
    const tokenFor = async (email: Parameters<typeof runtime.subjectFor>[0]) => runtime.token(await runtime.subjectFor(email), "lms");
    const token = await tokenFor("lms.tutor@idambox.com");
    const analyst = await tokenFor("lms.tutor.analyst@idambox.com");
    const student = await tokenFor("lms.student.one@idambox.com");
    const classA = await query(CLASS).findOne({ where: { className: "LMS Development Class A" } }) as Row;
    const classB = await query(CLASS).findOne({ where: { className: "LMS Development Class B" } }) as Row;
    const extra = await strapi.documents(USER).create({ data: { username: "lms.queue.extra", email: "lms.queue.extra@idambox.test",
      displayName: "Queue Extra", protected: false, accountStatus: "active" } as never }) as Row;
    await seedMemberships(strapi, () => strapi.documents(CLASS).update({ documentId: classA.documentId, data: { students: { connect: [extra.documentId] } } as never }));
    const moduleA = await strapi.documents(MODULE).create({ data: { title: "Filter lesson", moduleType: "LESSON", orderIndex: 171, lmsClass: classA.documentId } });
    const moduleB = await strapi.documents(MODULE).create({ data: { title: "Foreign lesson", moduleType: "LESSON", orderIndex: 172, lmsClass: classB.documentId } });
    const later = await strapi.documents(HOMEWORK).create({ data: { title: "Later recount", promptText: "Recount.", module: moduleA.documentId, dueDate: "2026-03-20T00:00:00.000Z" } });
    const sooner = await strapi.documents(HOMEWORK).create({ data: { title: "Sooner narrative", promptText: "Story.", module: moduleA.documentId, dueDate: "2026-03-10T00:00:00.000Z" } });
    const foreign = await strapi.documents(HOMEWORK).create({ data: { title: "Foreign writing", promptText: "Other.", module: moduleB.documentId } });
    const create = async (owner: Row, homework: { documentId: string }, submittedAt: string, marked: boolean) => await strapi.documents(SUBMISSION).create({ data: {
      student: owner.documentId, writingHomework: homework.documentId, submissionStatus: "SUBMITTED", submittedAt, published: false,
      submissionText: "Filter private essay", ...(marked ? { markedAt: submittedAt, finalScore: 1, tutorFeedback: "Filter private feedback" } : {}),
    } }) as Row;
    const release = async (row: Row) => {
      const meta = strapi.db.metadata.get(SUBMISSION);
      const column = (name: string) => (meta.attributes[name] as { columnName: string }).columnName;
      await strapi.db.getConnection(meta.tableName).where(column("documentId"), row.documentId)
        .update({ [column("published")]: true, [column("releasedAt")]: "2026-03-25T00:00:00.000Z", [column("markedAt")]: "2026-03-24T00:00:00.000Z" });
    };
    const toMarkLate = await create(one, later, "2026-03-05T00:00:00.000Z", false);
    const toMarkEarly = await create(extra, sooner, "2026-03-01T00:00:00.000Z", false);
    const ready = await create(one, sooner, "2026-03-03T00:00:00.000Z", true);
    const published = await create(extra, later, "2026-03-02T00:00:00.000Z", true);
    await release(published);
    const get = (queryString: string, bearer = token) => runtime.request(`/api/v1/lms/writing_submissions?${queryString}`,
      { headers: { authorization: `Bearer ${bearer}` } });
    const list = async (queryString: string, bearer = token) => {
      const response = await get(queryString, bearer);
      assert.equal(response.status, 200, await response.clone().text());
      const body = await response.json() as Collection;
      assertLmsWireSchema(listSchema, body);
      return body;
    };
    const ids = (body: Collection) => body.data.map(row => row.documentId);
    const mine = [toMarkLate, toMarkEarly, ready, published].map(row => row.documentId);
    const scoped = (body: Collection) => ids(body).filter(id => mine.includes(id));

    await t.test("each view is its own slice, and the split totals equal the counts read", async () => {
      const each = async (queue: string) => scoped(await list(`queue=${queue}&classId=${classA.documentId}&pageSize=100`));
      assert.deepEqual((await each("to-mark")).sort(), [toMarkLate.documentId, toMarkEarly.documentId].sort());
      assert.deepEqual(await each("ready-to-publish"), [ready.documentId]);
      assert.deepEqual(await each("published"), [published.documentId]);
      assert.deepEqual((await each("awaiting-marking")).sort(), [toMarkLate.documentId, toMarkEarly.documentId, ready.documentId].sort());
      const counts = await runtime.request(`/api/v1/lms/writing_submissions/counts?classId=${classA.documentId}`, { headers: { authorization: `Bearer ${token}` } });
      const data = (await counts.json() as { data: { toMark: number; readyToPublish: number; released: number } }).data;
      assert.equal((await list(`queue=to-mark&classId=${classA.documentId}`)).meta.pagination.total, data.toMark);
      assert.equal((await list(`queue=ready-to-publish&classId=${classA.documentId}`)).meta.pagination.total, data.readyToPublish);
    });

    await t.test("homework and Student filters narrow before count and page", async () => {
      const byHomework = await list(`queue=awaiting-marking&homeworkId=${sooner.documentId}`);
      assert.deepEqual(ids(byHomework).sort(), [toMarkEarly.documentId, ready.documentId].sort());
      assert.equal(byHomework.meta.pagination.total, 2);
      const byStudent = await list(`queue=to-mark&studentId=${extra.documentId}&classId=${classA.documentId}`);
      assert.deepEqual(ids(byStudent), [toMarkEarly.documentId]);
      const both = await list(`queue=awaiting-marking&homeworkId=${sooner.documentId}&studentId=${one.documentId}`);
      assert.deepEqual(ids(both), [ready.documentId]);
    });

    await t.test("sort orders by submitted or due date with documentId ties; no sort keeps the stable order", async () => {
      const filter = `queue=awaiting-marking&classId=${classA.documentId}&pageSize=100`;
      assert.deepEqual(scoped(await list(`${filter}&sort=submitted-asc`)), [toMarkEarly.documentId, ready.documentId, toMarkLate.documentId]);
      assert.deepEqual(scoped(await list(`${filter}&sort=submitted-desc`)), [toMarkLate.documentId, ready.documentId, toMarkEarly.documentId]);
      const due = scoped(await list(`${filter}&sort=due-asc`));
      assert.deepEqual(due.slice(0, 2).sort(), [toMarkEarly.documentId, ready.documentId].sort());
      assert.equal(due[2], toMarkLate.documentId);
      assert.equal(scoped(await list(`${filter}&sort=due-desc`))[0], toMarkLate.documentId);
      const stable = scoped(await list(filter));
      assert.deepEqual(stable, [...stable].sort());
    });

    await t.test("Tutor rows carry their class; Student rows do not", async () => {
      const body = await list(`queue=awaiting-marking&homeworkId=${sooner.documentId}`);
      for (const row of body.data) assert.deepEqual(row.lmsClass, { documentId: classA.documentId, name: "LMS Development Class A" });
      const own = await list("pageSize=100", student);
      for (const row of own.data) assert.equal("lmsClass" in row, false);
    });

    await t.test("identifiers outside the caller's classes are missing records; Students cannot narrow or sort", async () => {
      const refused = async (queryString: string, status: number, bearer = token) => {
        const response = await get(queryString, bearer);
        const text = await response.text();
        assert.equal(response.status, status, text);
        assert.equal(text.includes("Filter private"), false);
      };
      await refused(`queue=awaiting-marking&homeworkId=${foreign.documentId}`, 404);
      await refused(`queue=awaiting-marking&homeworkId=${sooner.documentId}&classId=${classB.documentId}`, 404);
      await refused(`queue=awaiting-marking&studentId=${two.documentId}`, 404);
      await refused(`queue=awaiting-marking&studentId=${tutor.documentId}`, 404);
      await refused(`queue=awaiting-marking&homeworkId=${sooner.documentId}`, 404, analyst);
      await refused(`queue=awaiting-marking&studentId=${one.documentId}`, 404, analyst);
      await refused("sort=submitted-asc", 400, student);
      await refused(`homeworkId=${sooner.documentId}`, 400, student);
      await refused(`homeworkId=${sooner.documentId}`, 400);
      await refused("queue=to-mark", 403, student);
      await refused("queue=awaiting-marking&sort=oldest", 400);
      await refused("queue=everything", 400);
    });
  } finally {
    await runtime.close();
  }
});
