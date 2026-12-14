import { readZipDirectory, readZipEntry } from "../src/csrm/files/zip-archive";
import { randomUUID } from "node:crypto";
import { auditActor } from "./helpers/lms-admin-admission";
import { bootLmsEndpointRuntime, createLmsMatrixFixtures, privateStorageEnvironment } from "./helpers/lms-endpoint-runtime";
import { EXPORT_HEADERS as EXPORT_HEADERS_FOR_HTTP } from "../src/lms/admin/exports/projection";
import { readExportCsv, readExportWorkbook, readSheetXml } from "./helpers/export-files";
import assert from "node:assert/strict";
import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";
import { lifecycleFixture } from "./helpers/lms-admin-lifecycle-fixture";
import { seedMemberships } from "./helpers/lms-membership-fixture";

const MODULE = "api::lms-module.lms-module", HOMEWORK = "api::lms-writing-homework.lms-writing-homework";
const SUBMISSION = "api::lms-writing-submission.lms-writing-submission", TEST = "api::lms-online-test.lms-online-test", ATTEMPT = "api::lms-online-test-attempt.lms-online-test-attempt";
const refusal = (code: string) => (error: any) => error.code === code || String(error.message).includes(code);

bothEngines("fixed-column released-only export selectors", async (dialect, t) => {
  const runtime = await bootLmsDomainRuntime("admin_exports", { dialect });
  const host = runtime.strapi, f = await lifecycleFixture(host);
  const { selectExport } = f.load("lms/admin/exports/select") as typeof import("../src/lms/admin/exports/select");
  const { EXPORT_HEADERS } = f.load("lms/admin/exports/projection") as typeof import("../src/lms/admin/exports/projection");
  const at = "2026-12-01T23:59:59.123Z";
  // Raw fixtures must use the dialect's timestamp storage: ms in SQLite, and a Date on PostgreSQL, because
  // a zoned ISO string written raw into a timestamp-without-time-zone column loses its zone.
  const timestamp = dialect === "sqlite" ? Date.parse(at) : new Date(at);
  const select = (kind: "roster" | "gradebook" | "results", classId = f.cls.documentId, academicPeriodId = f.period.documentId) =>
    selectExport(host, kind, { classId, ...(kind === "results" ? { academicPeriodId } : {}) });
  try {
    const lead = await f.waitlist();
    await f.lifecycle.placeAdminEnrolment(host, await f.actor("place"), lead.documentId, { ...f.input(lead), classId: f.cls.documentId });
    const current = await f.read(lead.documentId), student = current.provisionedUser;
    const legacy = await f.create(f.USER, { username: "export-legacy", email: "export-legacy@example.test", displayName: "Z Synthetic Legacy", accountStatus: "active", protected: false });
    await seedMemberships(host, () => host.documents(f.CLASS as never).update({ documentId: f.cls.documentId, data: { students: { connect: [legacy.documentId] } } } as never));
    const module = await f.create(MODULE, { title: "Synthetic module", orderIndex: 1, moduleType: "LESSON", lmsClass: f.cls.documentId });
    const homework = await f.create(HOMEWORK, { title: "Synthetic writing", promptText: "PRIVATE_PROMPT_SENTINEL", module: module.documentId, dueDate: at });
    const releasedWork = await f.create(HOMEWORK, { title: "Synthetic publication", promptText: "PRIVATE_SECOND_PROMPT_SENTINEL", module: module.documentId });
    const online = await f.create(TEST, { title: "Synthetic quiz", testType: "MODULE", deliveryMode: "ONLINE", module: module.documentId, dueDate: at });
    await f.create(TEST, { title: "Synthetic offline test", testType: "MODULE", deliveryMode: "OFFLINE", module: module.documentId });
    await f.create(TEST, { title: "EXCLUDED_ENTRANCE_SENTINEL", testType: "ENTRANCE", deliveryMode: "ONLINE", subjectLevel: f.subjectLevel.documentId });
    const otherClass = await f.create(f.CLASS, { className: "Synthetic foreign export class", campus: f.campus.documentId, subjectLevel: f.subjectLevel.documentId, academicPeriod: f.period.documentId });
    const otherModule = await f.create(MODULE, { title: "Foreign module", orderIndex: 1, lmsClass: otherClass.documentId });
    const otherWork = await f.create(HOMEWORK, { title: "EXCLUDED_CLASS_SENTINEL", promptText: "Synthetic prompt", module: otherModule.documentId });
    await f.create(SUBMISSION, { student: student.documentId, writingHomework: otherWork.documentId, submissionText: "PRIVATE_FOREIGN_SENTINEL", submissionStatus: "SUBMITTED", submittedAt: at });
    const submission = await f.create(SUBMISSION, { student: student.documentId, writingHomework: homework.documentId, submissionText: "PRIVATE_BODY_SENTINEL", submissionStatus: "SUBMITTED", submittedAt: at });
    await f.inject(SUBMISSION, submission, { finalScore: 987654, tutorFeedback: "UNPUBLISHED_FEEDBACK_SENTINEL", tutorCorrection: "INTERNAL_CORRECTION_SENTINEL" });
    const publication = await f.create(SUBMISSION, { student: student.documentId, writingHomework: releasedWork.documentId, submissionText: "PRIVATE_RELEASED_BODY_SENTINEL", submissionStatus: "SUBMITTED", submittedAt: at });
    await f.inject(SUBMISSION, publication, { finalScore: 7, tutorFeedback: "Family publication", published: true, releasedAt: timestamp });
    await f.create(SUBMISSION, { student: legacy.documentId, writingHomework: homework.documentId, submissionText: "PRIVATE_DRAFT_SENTINEL", submissionStatus: "DRAFT" });
    const attempt = await f.create(ATTEMPT, { student: student.documentId, onlineTest: online.documentId, attemptStatus: "IN_PROGRESS", startedAt: at });
    await f.inject(ATTEMPT, attempt, { score: 876543 });
    await t.test("current and legacy roster, exact headers, synthetic private fields absent", async () => {
      const result = await select("roster");
      assert.equal(result.rows.length, 2); assert.deepEqual(result.headers, EXPORT_HEADERS.roster);
      assert.equal(result.rows[0].enrolmentId, lead.documentId); assert.equal(result.rows[1].enrolmentId, "");
      const duplicate = await f.create(f.LEAD, { firstName: "Synthetic", lastName: "Duplicate", contactEmail: "export-duplicate@example.test", campus: f.campus.documentId });
      for (const [field, target] of [["provisionedUser", student], ["lmsClass", f.cls], ["academicPeriod", f.period]] as const) await f.link(duplicate, field, target);
      await f.inject(f.LEAD, duplicate, { enrolmentStatus: "APPROVED", lifecycleStatus: "ENROLLED" });
      assert.equal((await select("roster")).rows[0].enrolmentId, "");
      await f.inject(f.LEAD, duplicate, { lifecycleStatus: "WITHDRAWN" });
      assert.equal((await select("roster")).rows[0].enrolmentId, lead.documentId);
    });
    await t.test("learner/work rows preserve statuses but suppress all unpublished values before writers", async () => {
      const result = await select("gradebook");
      assert.equal(result.rows.length, 8);
      for (const row of result.rows) assert.deepEqual(Object.keys(row), [...EXPORT_HEADERS.gradebook]);
      assert.equal(result.rows.find(row => row.studentId === legacy.documentId && row.workId === homework.documentId)?.submissionStatus, "DRAFT");
      assert.equal(result.rows.find(row => row.studentId === legacy.documentId && row.workId === online.documentId)?.submissionStatus, "NOT_STARTED");
      assert.equal(result.rows.find(row => row.studentId === student.documentId && row.workId === online.documentId)?.submissionStatus, "DRAFT");
      const published = result.rows.find(row => row.studentId === student.documentId && row.workId === releasedWork.documentId)!;
      assert.equal(published.feedback, "Family publication"); assert.equal(published.score, 7); assert.equal(published.publishedAt, at); assert.equal(published.maxScore, "");
      for (const row of result.rows.filter(row => row.releaseStatus === "Not released")) for (const key of ["score", "maxScore", "publishedAt", "feedback"]) assert.equal(row[key], "");
      assert.doesNotMatch(JSON.stringify(result), /SENTINEL|987654|876543|total/);
      const csv = f.load("lms/admin/exports/csv").exportCsv("gradebook", result.rows) as Buffer;
      const workbook = await f.load("lms/admin/exports/xlsx").exportXlsx("gradebook", result.rows) as Buffer;
      assert.doesNotMatch(csv.toString(), /SENTINEL|987654|876543/);
      for (const part of readZipDirectory(workbook).entries) if (/\.xml(?:\.rels)?$/.test(part.name))
        assert.doesNotMatch(readZipEntry(workbook, part, { maxOutputLength: part.uncompressedSize }).toString(), /SENTINEL|987654|876543/);
    });
    await t.test("results require submitted work and matching period; submitted online release semantics", async () => {
      let result = await select("results"); assert.equal(result.rows.length, 2);
      assert.equal(result.rows.find(row => row.attemptId === submission.documentId)?.releaseStatus, "Not released");
      await f.inject(ATTEMPT, attempt, { attemptStatus: "SUBMITTED", submittedAt: timestamp, score: 25 });
      result = await select("results"); assert.equal(result.rows.length, 3);
      const quiz = result.rows.find(row => row.attemptId === attempt.documentId)!;
      assert.equal(quiz.score, 25); assert.equal(quiz.maxScore, 100); assert.equal(quiz.publishedAt, at);
      assert.deepEqual(result.rows.map(row => `${row.studentId}:${row.workId}`), [...result.rows].map(row => `${row.studentId}:${row.workId}`).sort());
      assert.doesNotMatch(JSON.stringify(result), /SENTINEL|987654|876543|total/);
      // A fresh selector read must reflect withdrawal of publication immediately.
      await f.inject(SUBMISSION, publication, { published: false });
      const revoked = (await select("results")).rows.find(row => row.attemptId === publication.documentId)!;
      assert.equal(revoked.releaseStatus, "Not released"); assert.equal(revoked.score, ""); assert.equal(revoked.feedback, "");
      await assert.rejects(select("results", f.cls.documentId, "z".repeat(24)), refusal("NOT_FOUND"));
      await assert.rejects(select("roster", "z".repeat(24)), refusal("NOT_FOUND"));
    });
    await t.test("audited generation serializes retries, reprojects release, rechecks grant and rolls back append failure", async () => {
      const service = f.load("lms/admin/exports/service") as typeof import("../src/lms/admin/exports/service");
      const person = await f.serviceAdministrator("Administrator One", "export-owner@example.test");
      const app = await host.db.query("api::application.application").findOne({ where: { slug: "lms" } });
      const operation = service.exportOperation("results");
      const api = await f.create("api::function-api.function-api", { name: "Export fixture", url: operation });
      const fn = await f.create("api::function.function", { name: "Export fixture", application: app.documentId, functionApis: [api.documentId] });
      const role = await host.db.query("api::role.role").findOne({ where: { name: "LMS Administrator", application: { documentId: app.documentId } } });
      const grant = (ids: string[]) => host.documents("api::role.role").update({ documentId: role.documentId, data: { functions: { set: ids } } } as never);
      await grant([fn.documentId]);
      const actor = await auditActor(host, person.documentId, { context: f.load("lms/audit/admin-context"), gate: f.load("platform/function-api-gate"), scope: f.load("policies/lms-record-scope") }, operation);
      const body = { requestId: randomUUID(), classId: f.cls.documentId, academicPeriodId: f.period.documentId, format: "CSV" as const };
      const generate = (input: import("../src/lms/admin/exports/service").ExportInput = body) => service.generateAdminExport(host, actor, "results", input);
      await f.inject(SUBMISSION, publication, { published: true });
      const files = await Promise.all([generate(), generate()]);
      assert.deepEqual(files[0].bytes, files[1].bytes);
      assert.ok(files[0].bytes.toString().includes("Family publication"));
      const ownEvents = () => host.db.query("api::lms-event-log.lms-event-log").findMany({ where: { correlationId: body.requestId } });
      assert.equal((await ownEvents()).length, 1);
      assert.equal((await ownEvents())[0].eventType, "DATA_EXPORTED");
      assert.equal((await ownEvents())[0].payload.rowCount, 3);
      await f.inject(SUBMISSION, publication, { published: false });
      const retry = await generate();
      assert.ok(!retry.bytes.toString().includes("Family publication"));
      assert.equal((await ownEvents()).length, 1);
      await assert.rejects(generate({ ...body, format: "XLSX" as const }), refusal("REQUEST_REPLAY_CONFLICT"));
      await assert.rejects(generate({ ...body, classId: "z".repeat(24) }), refusal("NOT_FOUND"));
      await assert.rejects(generate({ ...body, academicPeriodId: "z".repeat(24) }), refusal("REQUEST_REPLAY_CONFLICT"));
      await grant([]);
      try { await assert.rejects(generate(), refusal("ADMIN_OPERATION_REQUIRED")); }
      finally { await grant([fn.documentId]); }
      const append = t.mock.method(f.writer, "appendAdminEvent", async () => { throw new Error("Synthetic audit failure"); });
      const failedId = randomUUID();
      try {
        await assert.rejects(generate({ ...body, requestId: failedId }), /Synthetic audit failure/);
        assert.equal(await host.db.query("api::lms-event-log.lms-event-log").count({ where: { correlationId: failedId } }), 0);
      } finally { append.mock.restore(); }
      assert.ok((await generate({ ...body, requestId: failedId })).bytes.length > 0);
    });
    await t.test("empty class and removed membership yield header-only exports", async () => {
      const empty = await f.create(f.CLASS, { className: "Synthetic empty export class", campus: f.campus.documentId, subjectLevel: f.subjectLevel.documentId, academicPeriod: f.period.documentId });
      for (const kind of ["roster", "gradebook", "results"] as const) assert.deepEqual((await select(kind, empty.documentId)).rows, []);
      await seedMemberships(host, () => host.documents(f.CLASS as never).update({ documentId: f.cls.documentId, data: { students: { disconnect: [student.documentId] } } } as never));
      assert.deepEqual((await select("results")).rows, []);
    });
  } finally { f.restore(); await runtime.close(); }
});


bothEngines("real HTTP export files and audit-before-bytes", async (dialect, t) => {
  const runtime = await bootLmsEndpointRuntime("admin_export_http", privateStorageEnvironment(t), { dialect });
  const f = await createLmsMatrixFixtures(runtime, t);
  const host = runtime.strapi;
  const load = (name: string) => require(require("node:path").resolve(host.dirs.dist.root, `src/${name}`));
  const writer = load("lms/audit/event-log") as typeof import("../src/lms/audit/event-log");
  // Exports select operational classes only; the matrix fixture's operational class has a campus, period and member.
  const exportClass = f.adminReadClass;
  const cls = await host.db.query("api::lms-class.lms-class").findOne({ where: { documentId: exportClass.documentId }, populate: ["academicPeriod"] });
  const eventQuery = host.db.query("api::lms-event-log.lms-event-log");
  const send = (kind: string, body: object, actor = "administratorOne") => runtime.request(`/api/v1/lms/admin/exports/${kind}`, {
    method: "POST", headers: { authorization: `Bearer ${f.tokens[actor as keyof typeof f.tokens]}`, "content-type": "application/json" }, body: JSON.stringify({ data: body }),
  });
  const input = (kind: string, format = "CSV") => ({ requestId: randomUUID(), classId: exportClass.documentId, format,
    ...(kind === "results" ? { academicPeriodId: cls.academicPeriod.documentId } : {}) });
  try {
    for (const kind of ["roster", "gradebook", "results"] as const) for (const format of ["CSV", "XLSX"]) {
      await t.test(`${kind}/${format}: both explicit Administrators receive only audited bytes`, async () => {
        for (const actor of ["administratorOne", "administratorTwo"]) {
          const body = input(kind, format);
          const response = await send(kind, body, actor);
          assert.equal(response.status, 200, response.status === 200 ? "" : await response.clone().text());
          // Headers are visible only after the operation's own audit transaction has committed.
          const events = await eventQuery.findMany({ where: { correlationId: body.requestId } });
          assert.equal(events.length, 1); assert.equal(events[0].eventType, "DATA_EXPORTED");
          assert.equal(events[0].payload.format, format.toLowerCase());
          assert.ok(!("studentName" in events[0].payload));
          assert.equal(response.headers.get("cache-control"), "private, no-store");
          assert.equal(response.headers.get("content-type"), format === "CSV" ? "text/csv; charset=utf-8" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
          assert.equal(response.headers.get("content-disposition"), `attachment; filename="lms-${kind}-${body.requestId}.${format.toLowerCase()}"`);
          const bytes = Buffer.from(await response.arrayBuffer());
          assert.equal(Number(response.headers.get("content-length")), bytes.length);
          if (format === "CSV") assert.deepEqual(readExportCsv(bytes)[0], [...EXPORT_HEADERS_FOR_HTTP[kind]]);
          else {
            const sheets = await readExportWorkbook(bytes);
            assert.equal(sheets.length, 1); assert.equal(sheets[0].name.toLowerCase(), kind);
            assert.deepEqual(sheets[0].rows[1], [...EXPORT_HEADERS_FOR_HTTP[kind]]);
            assert.doesNotMatch(readSheetXml(bytes, "xl/worksheets/sheet1.xml"), /<f(?:\s|>)|hidden="1"/);
          }
          for (const secret of f.privateValues) assert.ok(!bytes.toString().includes(secret));
          const retry = await send(kind, body, actor); assert.equal(retry.status, 200); await retry.arrayBuffer();
          assert.equal(await eventQuery.count({ where: { correlationId: body.requestId } }), 1);
          assert.equal((await send(kind, { ...body, format: format === "CSV" ? "XLSX" : "CSV" }, actor)).status, 409);
        }
      });
    }
    await t.test("append failure returns only a JSON error, zero file bytes, and the same request can retry", async () => {
      const body = input("roster");
      const append = t.mock.method(writer, "appendAdminEvent", async () => { throw new Error("Synthetic audit failure"); });
      try {
        const response = await send("roster", body);
        assert.equal(response.status, 500);
        assert.match(response.headers.get("content-type") ?? "", /application\/json/);
        assert.equal(response.headers.get("content-disposition"), null);
        const bytes = Buffer.from(await response.arrayBuffer());
        assert.ok(!bytes.subarray(0, 3).equals(Buffer.from([239, 187, 191]))); assert.notEqual(bytes.subarray(0, 2).toString(), "PK");
        assert.ok(JSON.parse(bytes.toString()).error);
        assert.equal(await eventQuery.count({ where: { correlationId: body.requestId } }), 0);
      } finally { append.mock.restore(); }
      assert.equal((await send("roster", body)).status, 200);
    });
    await t.test("malformed and foreign selections refuse without files or export events", async () => {
      const before = await eventQuery.count({ where: { eventType: "DATA_EXPORTED" } });
      for (const [kind, body, status] of [["roster", { ...input("roster"), classId: "bad" }, 400],
        ["roster", { ...input("roster"), classId: "z".repeat(24) }, 404],
        ["results", { ...input("results"), academicPeriodId: "z".repeat(24) }, 404],
        ["roster", { ...input("roster"), unexpected: true }, 400]] as const) {
        const response = await send(kind, body); assert.equal(response.status, status); assert.equal(response.headers.get("content-disposition"), null);
      }
      assert.equal(await eventQuery.count({ where: { eventType: "DATA_EXPORTED" } }), before);
    });
  } finally { f.restore(); await runtime.close(); }
});
