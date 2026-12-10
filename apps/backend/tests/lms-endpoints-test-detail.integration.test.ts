import { seedMemberships } from "./helpers/lms-membership-fixture";
import assert from "node:assert/strict";
import test from "node:test";
import path from "node:path";
import { request as httpRequest } from "node:http";
import type { UID } from "@strapi/strapi";
import { readStudentTestDefinition } from "../src/lms/attempts/student-detail";
import { resolveLmsMembership, strapiScopeReader, type LmsScopeReader } from "../src/lms/scope/membership";
import { validateLmsValue } from "../src/lms/http/schemas";
import { bootLmsEndpointRuntime, lmsSideEffectCounts } from "./helpers/lms-endpoint-runtime";

const USER = "api::idambox-user.idambox-user", CLASS = "api::lms-class.lms-class";
const MODULE = "api::lms-module.lms-module", TEST = "api::lms-online-test.lms-online-test";
const QUESTION = "api::lms-online-test-question.lms-online-test-question";
const ASSIGNMENT = "api::lms-online-test-assignment.lms-online-test-assignment";
type Row = { id: number; documentId: string; [key: string]: unknown };
const withheld = new Set(["isCorrect", "correctOptionIndices", "correctOptionTexts", "correctAnswer", "correctAnswers",
  "answerKey", "answerKeyConfirmedAt", "explanation", "solution", "solutions", "knowledgePoints", "score", "pointsAwarded",
  "answers", "attempts", "attemptStatus", "student", "students", "tutors", "publishedAt", "provider", "url"]);
function safe(value: unknown): void {
  if (!value || typeof value !== "object") return;
  for (const [key, child] of Object.entries(value)) {
    assert.equal(withheld.has(key) || /^(ai|tutor)/i.test(key), false, `Withheld key ${key}`);
    safe(child);
  }
}

test("prepared definition reader uses the complete Student projection and scoped ordered read", async () => {
  const id = "t".repeat(24), classId = "c".repeat(24), caller = "s".repeat(24);
  const file = { id: 4, documentId: "f".repeat(24), name: "Diagram", url: "private", provider: "private" };
  const passage = { id: 3, documentId: "p".repeat(24), body: "Passage", images: [file], explanation: "secret" };
  const row: Row = { id: 1, documentId: id, title: "Definition", testType: "MODULE", deliveryMode: "ONLINE",
    module: { documentId: "m".repeat(24), lmsClass: { documentId: classId } }, passages: [passage],
    questions: [{ id: 2, documentId: "q".repeat(24), body: "Choose", order: 1, points: 2, answerMode: "SINGLE",
      passage, images: [file], options: [{ text: "One", image: file, isCorrect: true }], explanation: "secret", solutions: "secret" }],
    score: 100, answers: [{ isCorrect: true }], attemptStatus: "SUBMITTED", tutorFeedback: "secret" };
  const membership = { userDocumentId: caller, studentClassIds: new Set([classId]), tutorClassIds: new Set([classId]), entranceTestIds: new Set<string>() };
  let reads = 0;
  const reader: LmsScopeReader = {
    find: async (_uid, target) => { assert.equal(target, id); return row; },
    findFirst: async (uid, where, populate) => {
      reads++; assert.equal(uid, TEST);
      const query = JSON.stringify(where); for (const value of [id, classId, "startDate", "endDate", "ONLINE"]) assert.ok(query.includes(value));
      assert.deepEqual((populate?.questions as { orderBy: unknown }).orderBy, [{ order: "asc" }, { documentId: "asc" }]);
      return row;
    },
  };
  const result = await readStudentTestDefinition({ reader, membership, now: new Date() }, id);
  assert.equal(reads, 1); safe(result);
  validateLmsValue({ $ref: "#/components/schemas/LmsGetOnlineTestResponse" }, result);
  const text = JSON.stringify(result); for (const value of ["Passage", "Diagram", "Choose", "One"]) assert.ok(text.includes(value));
  assert.equal(text.includes("secret"), false);
  await assert.rejects(readStudentTestDefinition({ reader, membership, now: new Date() }, "bad"), { status: 400 });
  await assert.rejects(readStudentTestDefinition({ reader, membership: { ...membership, studentClassIds: new Set() }, now: new Date() }, id), { status: 403 });
  await assert.rejects(readStudentTestDefinition({ reader: { ...reader, findFirst: async () => null }, membership, now: new Date() }, id), { status: 403 });
  await assert.rejects(readStudentTestDefinition({ reader: { ...reader, findFirst: async () => ({ ...row, questions: null }) }, membership, now: new Date() }, id), { status: 503 });
  for (const changed of [{ testType: "UNKNOWN" }, { module: null }, { subjectLevel: { documentId: id } }]) {
    await assert.rejects(readStudentTestDefinition({ reader: { ...reader, findFirst: async () => ({ ...row, ...changed }) }, membership, now: new Date() }, id), { status: 403 });
  }
});

test("Student definition HTTP admission, current scope and submission-independent projection", { timeout: 600_000 }, async t => {
  const runtime = await bootLmsEndpointRuntime("lms_test_detail");
  try {
    const { strapi } = runtime;
    const query = (uid: string) => strapi.db.query(uid as UID.ContentType);
    const one = await query(USER).findOne({ where: { email: "lms.student.one@idambox.com" } }) as Row;
    const tutor = await query(USER).findOne({ where: { email: "lms.tutor@idambox.com" } }) as Row;
    const classA = await query(CLASS).findOne({ where: { className: "LMS Development Class A" }, populate: { subjectLevel: true, academicPeriod: true } }) as Row;
    const classB = await query(CLASS).findOne({ where: { className: "LMS Development Class B" } }) as Row;
    const token = async (email: Parameters<typeof runtime.subjectFor>[0], app: "lms" | "csrm" = "lms") => runtime.token(await runtime.subjectFor(email), app);
    const student = await token("lms.student.one@idambox.com"), foreign = await token("lms.student.two@idambox.com");
    const tutorToken = await token("lms.tutor@idambox.com"), unenrolled = await token("jane.doe@idambox.com");
    const wrongApp = await token("lms.tutor.analyst@idambox.com", "csrm");
    const module = await strapi.documents(MODULE).create({ data: { title: "Detail", moduleType: "LESSON", orderIndex: 102, lmsClass: classA.documentId } });
    const make = (extra: Record<string, unknown> = {}) => strapi.documents(TEST).create({ data: {
      title: "Detail test", testType: "MODULE", deliveryMode: "ONLINE", module: module.documentId, ...extra,
    } });
    // Choose the last record by the catalogue's own stable ordering, after more than one full page.
    for (let i = 0; i < 101; i++) await make();
    const rows = await query(TEST).findMany({ where: { module: { documentId: module.documentId } }, orderBy: { documentId: "asc" } }) as Row[];
    const target = rows.at(-1)!;
    const passage = await strapi.documents("api::lms-online-test-passage.lms-online-test-passage").create({ data: { onlineTest: target.documentId, body: "Complete passage" } });
    for (const order of [3, 1, 2]) await strapi.documents(QUESTION).create({ data: {
      onlineTest: target.documentId, body: `Question ${order}`, order, points: 1, answerMode: "SINGLE", passage: passage.documentId,
      explanation: "Withheld explanation", options: [{ text: "One", isCorrect: true }, { text: "Two", isCorrect: false }],
    } });
    const entrance = await make({ testType: "ENTRANCE", module: null, subjectLevel: (classA.subjectLevel as Row).documentId });
    const assignment = await strapi.documents(ASSIGNMENT).create({ data: { student: one.documentId, onlineTest: entrance.documentId } });
    const base = "/api/v1/lms/online_tests/";
    const get = (id = target.documentId, bearer: string | null = student, suffix = "") => runtime.request(base + id + suffix,
      { headers: bearer ? { authorization: `Bearer ${bearer}` } : {} });
    const read = async (id = target.documentId, bearer = student) => {
      const before = await lmsSideEffectCounts(runtime);
      const response = await get(id, bearer); assert.equal(response.status, 200, await response.clone().text());
      assert.equal(response.headers.get("cache-control"), "private, no-store");
      const value = await response.json(); safe(value); validateLmsValue({ $ref: "#/components/schemas/LmsGetOnlineTestResponse" }, value);
      assert.deepEqual(await lmsSideEffectCounts(runtime), before); return value as { data: Row };
    };
    const refuse = async (send: () => Promise<Response>, status = 403) => {
      const before = await lmsSideEffectCounts(runtime), response = await send(), text = await response.text();
      assert.equal(response.status, status, text); assert.equal(text.includes("Withheld explanation"), false);
      assert.deepEqual(await lmsSideEffectCounts(runtime), before);
    };
    await t.test("cold id beyond 100 rows returns complete ordered questions without creating an attempt", async () => {
      const page = await runtime.request(base.slice(0, -1) + "?pageSize=100", { headers: { authorization: `Bearer ${student}` } });
      assert.equal(page.status, 200); const list = await page.json() as { data: Row[] };
      assert.equal(list.data.some(row => row.documentId === target.documentId), false);
      const result = await read(); assert.deepEqual((result.data.questions as Row[]).map(row => row.order), [1, 2, 3]);
      assert.equal((result.data.passages as Row[])[0].body, "Complete passage");
      const membership = await resolveLmsMembership(strapi, { documentId: one.documentId });
      assert.deepEqual(await readStudentTestDefinition({ membership, reader: strapiScopeReader(strapi), now: new Date() }, target.documentId), result);
    });
    await t.test("assigned entrance reads then revoked and unassigned entrance refuse", async () => {
      await read(entrance.documentId);
      // Disposable database fixture: revocation is server-owned, so it is written directly as the other attempt tests do.
      const metadata = strapi.db.metadata.get(ASSIGNMENT);
      await strapi.db.connection(metadata.tableName).where({ id: assignment.id })
        .update({ [(metadata.attributes.revokedAt as { columnName: string }).columnName]: new Date() });
      await refuse(() => get(entrance.documentId));
      const unassigned = await make({ testType: "ENTRANCE", module: null, subjectLevel: (classA.subjectLevel as Row).documentId });
      await refuse(() => get(unassigned.documentId));
    });
    await t.test("foreign, unenrolled, Tutor-only, wrong application, invalid token and anonymous refuse", async () => {
      for (const bearer of [foreign, unenrolled, tutorToken, wrongApp, "invalid"]) await refuse(() => get(target.documentId, bearer));
      await refuse(() => get(target.documentId, null), 401);
      await refuse(() => get("z".repeat(24)));
      await refuse(() => get("bad"), 400);
    });
    await t.test("no query or presented body is accepted", async () => {
      for (const suffix of ["?page=1", "?populate=*", "?testId=x", "?page=1&page=2"]) await refuse(() => get(target.documentId, student, suffix), 400);
      // Use the HTTP transport because fetch refuses GET bodies before reaching the server.
      for (const body of ["{}", '{"data":{}}', 'null']) await refuse(() => new Promise<Response>((resolve, reject) => {
        const req = httpRequest(new URL(base + target.documentId, runtime.baseUrl), { method: "GET", headers: {
          authorization: `Bearer ${student}`, "content-type": "application/json", "content-length": Buffer.byteLength(body),
        } }, res => {
          const chunks: Buffer[] = []; res.on("data", chunk => chunks.push(Buffer.from(chunk)));
          res.on("end", () => resolve(new Response(Buffer.concat(chunks), { status: res.statusCode }))); res.on("error", reject);
        }); req.on("error", reject); req.end(body);
      }), 400);
    });
    await t.test("closed window and offline delivery refuse", async () => {
      for (const extra of [{ startDate: "2099-01-01T00:00:00.000Z" }, { endDate: "2000-01-01T00:00:00.000Z" }, { deliveryMode: "OFFLINE" }]) {
        const closed = await make(extra); await refuse(() => get(closed.documentId));
      }
    });
    await t.test("enrolled Tutor reads only the Student definition in a different class", async () => {
      await seedMemberships(strapi, () => strapi.documents(CLASS).update({ documentId: classB.documentId, data: { students: { connect: [tutor.documentId] } } }));
      const ownModule = await strapi.documents(MODULE).create({ data: { title: "Tutor enrolment", moduleType: "LESSON", orderIndex: 103, lmsClass: classB.documentId } });
      const own = await make({ module: ownModule.documentId }); await read(own.documentId, tutorToken);
      await refuse(() => get(target.documentId, tutorToken));
    });
    await t.test("detail remains identical before and after submission; result keeps its gate", async () => {
      const before = await read();
      await refuse(() => get(target.documentId, student, "/result"));
      const start = await runtime.request(base + target.documentId + "/attempts", { method: "POST", headers: { authorization: `Bearer ${student}`, "content-type": "application/json" }, body: JSON.stringify({ data: {} }) });
      assert.equal(start.status, 200, await start.clone().text()); const attempt = await start.json() as { data: Row };
      await refuse(() => get(target.documentId, student, "/result"));
      assert.deepEqual(await read(), before);
      const submit = await runtime.request(base + target.documentId + `/attempts/${attempt.data.documentId}/submit`, { method: "POST", headers: { authorization: `Bearer ${student}`, "content-type": "application/json" }, body: JSON.stringify({ data: {} }) });
      assert.equal(submit.status, 200, await submit.clone().text());
      assert.deepEqual(await read(), before);
      const outcome = await get(target.documentId, student, "/result"); assert.equal(outcome.status, 200);
      await refuse(() => get(target.documentId, foreign, "/result"));
    });
    await t.test("invalid projected service response fails closed", async () => {
      const projection = require(path.join(strapi.dirs.dist.root, "src/lms/scope/projection.js")) as typeof import("../src/lms/scope/projection");
      const mock = t.mock.method(projection, "projectForCaller", () => ({ documentId: "bad" }));
      try { await refuse(() => get(), 503); } finally { mock.mock.restore(); }
    });
    await t.test("application disabled refuses", async () => {
      const previous = process.env.IDAMBOX_APP_LMS_ENABLED; process.env.IDAMBOX_APP_LMS_ENABLED = "false";
      try { await refuse(() => get()); } finally { if (previous === undefined) delete process.env.IDAMBOX_APP_LMS_ENABLED; else process.env.IDAMBOX_APP_LMS_ENABLED = previous; }
    });
    await t.test("revoked class membership is checked again on the next request", async () => {
      await seedMemberships(strapi, () => strapi.documents(CLASS).update({ documentId: classA.documentId, data: { students: { disconnect: [one.documentId] } } }));
      await refuse(() => get());
    });
  } finally { await runtime.close(); }
});
