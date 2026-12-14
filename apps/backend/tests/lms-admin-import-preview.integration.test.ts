import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";
import { lifecycleFixture } from "./helpers/lms-admin-lifecycle-fixture";
import { auditActor } from "./helpers/lms-admin-admission";
import { importDomainCounts } from "./helpers/lms-import-domain-counts";
import { bootLmsEndpointRuntime, createLmsMatrixFixtures, assertLmsWireSchema, privateStorageEnvironment } from "./helpers/lms-endpoint-runtime";

const PREVIEW = "api::lms-import-preview.lms-import-preview", EVENT = "api::lms-event-log.lms-event-log";
const POST = "POST:/api/v1/lms/admin/imports/preview", GET = "GET:/api/v1/lms/admin/imports/{previewId}";
bothEngines("private import persistence, complete pagination and request identity", async (dialect, t) => {
  const runtime = await bootLmsDomainRuntime("import_preview", { dialect });
  const host = runtime.strapi, f = await lifecycleFixture(host);
  const service = f.load("lms/admin/imports/preview") as typeof import("../src/lms/admin/imports/preview");
  const reads = f.load("lms/admin/imports/reads") as typeof import("../src/lms/admin/imports/reads");
  const modules = { context: f.load("lms/audit/admin-context"), gate: f.load("platform/function-api-gate"), scope: f.load("policies/lms-record-scope") };
  const actor = (person = f.admin, operation = POST) => auditActor(host, person.documentId, modules, operation, undefined, operation === GET ? { previewId: "a".repeat(24) } : undefined);
  const students = (n = 1, invalid = false) => Buffer.from("studentKey,firstName,lastName,email,campusId\n" + Array.from({ length: n }, (_, i) =>
    `s${i},Learner ${i},Preview,preview-${i}@example.test,${invalid && i === 449 ? "z".repeat(24) : f.campus.documentId}`).join("\n"));
  const body = () => ({ requestId: randomUUID(), kind: "STUDENTS" as const });
  const counts = () => importDomainCounts(host);
  try {
    await t.test("both Administrator personas own their 500 rows and all later-page diagnostics", async () => {
      for (const persona of ["Administrator One", "Administrator Two"]) {
        const owner = await f.serviceAdministrator(persona, `preview-${persona.replace(/ /g, "-")}@example.test`);
        const before = await counts(), created = await service.previewImport(host, await actor(owner), body(), students(500, true));
        assert.deepEqual(await counts(), before);
        assertLmsWireSchema({ $ref: "#/components/schemas/LmsAdminImportPreview" }, created.data);
        assert.equal(created.data.status, "INVALID"); assert.equal(created.data.rows.length, 100);
        assert.deepEqual(created.data.counts, { rows: 500, creates: 499, errors: 1 });
        assert.ok(Math.abs(Date.parse(created.data.expiresAt) - Date.now() - 1800000) < 30000);
        const seen: number[] = [];
        for (let page = 1; page <= 5; page++) {
          const result = await reads.getImportPreview(host, await actor(owner, GET), created.data.documentId, page, 100);
          assertLmsWireSchema({ $ref: "#/components/schemas/LmsAdminImportPreviewPage" }, result.data);
          seen.push(...result.data.rows.map(row => row.rowNumber));
          assert.deepEqual(result.data.counts, created.data.counts);
          assert.deepEqual(result.data.pagination, { page, pageSize: 100, total: 500, hasMore: page < 5 });
          if (page === 5) assert.ok(result.data.rows[49].errors.some(error => error.code === "REFERENCE_INVALID"));
        }
        assert.deepEqual(seen, Array.from({ length: 500 }, (_, i) => i + 1));
        const empty = await reads.getImportPreview(host, await actor(owner, GET), created.data.documentId, 6, 100);
        assert.equal(empty.data.rows.length, 0);
        await assert.rejects(reads.getImportPreview(host, await actor(f.admin, GET), created.data.documentId, 1, 100), { status: 404 });
        assert.deepEqual(await counts(), before, "all page reads and foreign refusal preserve domain counts");
        const events = await f.events(created.data.documentId);
        assert.equal(events.length, 1); assert.equal(events[0].eventType, "IMPORT_PREVIEWED");
        const payload = JSON.stringify(events[0].payload);
        for (const secret of ["preview-0@example.test", "Learner 0", "normalizedRows", "values"]) assert.equal(payload.includes(secret), false);
      }
    });
    await t.test("family and class previews persist privately without creating domain rows", async () => {
      for (const persona of ["Administrator One", "Administrator Two"]) {
        const owner = await f.serviceAdministrator(persona, `templates-${persona.replace(/ /g, "-")}@example.test`);
        const cases = [
          { kind: "FAMILIES" as const, rows: 2, csv: `familyKey,childKey,guardianFirstName,guardianLastName,guardianEmail,relationship,campusId,privacyNoticeVersion,childFirstName,childLastName,dateOfBirth,yearLevel,AI_MARKING,MEDIA,COMMUNICATION\n` +
            [1, 2].map(n => `f1,c${n},Pat,Import,guardian-preview@example.test,PARENT,${f.campus.documentId},2026-11-28,Child ${n},Import,2016-01-0${n},Y5,true,false,true`).join("\n") },
          { kind: "CLASSES" as const, rows: 1, csv: `classKey,className,subjectLevelId,academicPeriodId,campusId\nc1,Preview Class ${randomUUID()},${f.subjectLevel.documentId},${f.period.documentId},${f.campus.documentId}` },
        ];
        for (const value of cases) {
          const before = await counts();
          const result = await service.previewImport(host, await actor(owner), { requestId: randomUUID(), kind: value.kind }, Buffer.from(value.csv));
          assert.equal(result.data.kind, value.kind); assert.equal(result.data.status, "READY");
          assert.deepEqual(result.data.counts, { rows: value.rows, creates: value.rows, errors: 0 });
          const page = await reads.getImportPreview(host, await actor(owner, GET), result.data.documentId, 1, 25);
          assert.equal(page.data.rows.length, value.rows);
          if (value.kind === "FAMILIES") for (const row of page.data.rows) {
            assert.equal(row.values.familyKey, "f1"); assert.equal(row.values.childEmail, undefined);
            assert.equal(row.values.AI_MARKING, true); assert.equal(row.values.MEDIA, false); assert.equal(row.values.COMMUNICATION, true);
          }
          assert.deepEqual(await counts(), before); assert.equal((await f.events(result.data.documentId)).length, 1);
        }
      }
    });
    await t.test("50-row READY; normalized replay is serialized, kind/content conflicts cannot reuse request identity", async () => {
      const admitted = await actor(), input = body(), bytes = students(50);
      const beforeDomain = await counts();
      const before = await host.db.query(PREVIEW).count(), beforeEvents = await host.db.query(EVENT).count();
      const [one, two] = await Promise.all([service.previewImport(host, admitted, input, bytes), service.previewImport(host, admitted, input, bytes)]);
      assert.deepEqual(one, two); assert.equal(one.data.status, "READY"); assert.equal(one.data.rows.length, 50);
      assert.equal(await host.db.query(PREVIEW).count(), before + 1); assert.equal(await host.db.query(EVENT).count(), beforeEvents + 1);
      assert.deepEqual(await service.previewImport(host, admitted, input, Buffer.from(bytes.toString().replace(/\n/g, "\r\n"))), one);
      await assert.rejects(service.previewImport(host, admitted, input, students(49)), { code: "REQUEST_REPLAY_CONFLICT" });
      const classes = Buffer.from(`classKey,className,subjectLevelId,academicPeriodId,campusId\nc1,New Class,${f.subjectLevel.documentId},${f.period.documentId},${f.campus.documentId}`);
      await assert.rejects(service.previewImport(host, admitted, { ...input, kind: "CLASSES" }, classes), { code: "REQUEST_REPLAY_CONFLICT" });
      await reads.getImportPreview(host, await actor(f.admin, GET), one.data.documentId, 1, 50);
      assert.deepEqual(await counts(), beforeDomain, "50-row preview and replay do not create domain records");
      const other = await f.serviceAdministrator("Administrator Two", "preview-replay-other@example.test");
      const afterOwnerSetup = await counts();
      const separate = await service.previewImport(host, await actor(other), input, bytes);
      assert.notEqual(separate.data.documentId, one.data.documentId, "request ids are scoped to actor");
      const page = await reads.getImportPreview(host, await actor(other, GET), separate.data.documentId, 1, 50);
      assert.equal(page.data.rows.length, 50);
      assert.deepEqual(await counts(), afterOwnerSetup);
    });
    await t.test("invalid typed cells retain safe diagnostics while response obeys the closed schema", async () => {
      const bytes = Buffer.from(`studentKey,firstName,lastName,email,campusId,dateOfBirth\n${"k".repeat(65)},Name,Import,bad-email,invalid,not-a-date`);
      const result = await service.previewImport(host, await actor(), body(), bytes);
      assertLmsWireSchema({ $ref: "#/components/schemas/LmsAdminImportPreview" }, result.data);
      assert.equal(result.data.rows[0].action, "ERROR"); assert.ok(result.data.rows[0].errors.length >= 4);
      assert.equal(result.data.rows[0].values.email, undefined);
      const saved = await host.db.query(PREVIEW).findOne({ where: { documentId: result.data.documentId }, populate: ["actor"] });
      assert.equal(saved.actor.documentId, f.admin.documentId); assert.equal(saved.normalizedRows[0].values.email, "bad-email");
    });
    await t.test("INVALID remains reviewable; real TTL refuses an unchanged stored preview; wrong operation is denied", async () => {
      const admitted = await actor(), reader = await actor(f.admin, GET), before = await counts();
      const invalid = await service.previewImport(host, admitted, body(), students(500, true));
      const page = await reads.getImportPreview(host, reader, invalid.data.documentId, 5, 100);
      assert.equal(page.data.status, "INVALID"); assert.equal(page.data.counts.errors, 1);
      assert.ok(page.data.rows[49].errors.length);
      const ready = await service.previewImport(host, admitted, body(), students());
      const storedDigest = async () => createHash("sha256").update(JSON.stringify(await host.db.query(PREVIEW).findOne({ where: { documentId: ready.data.documentId } }))).digest("hex");
      const stored = await storedDigest();
      await assert.rejects(reads.getImportPreview(host, admitted, ready.data.documentId, 1, 25), { status: 403 });
      const future = Date.parse(ready.data.expiresAt) + 1;
      const clock = t.mock.method(Date, "now", () => future);
      try { await assert.rejects(reads.getImportPreview(host, reader, ready.data.documentId, 1, 25), { status: 404 }); }
      finally { clock.mock.restore(); }
      assert.equal(await storedDigest(), stored);
      assert.deepEqual(await counts(), before);
    });
    await t.test("missing, foreign, expired and committed rows refuse uniformly, including replay", async () => {
      const admitted = await actor(), reader = await actor(f.admin, GET), input = body(), bytes = students();
      for (const id of ["bad", "z".repeat(24), f.cls.documentId]) await assert.rejects(reads.getImportPreview(host, reader, id, 1, 100), { status: 404 });
      for (const state of ["EXPIRED", "COMMITTED", "past", "epoch"]) {
        const created = await service.previewImport(host, admitted, { ...input, requestId: randomUUID() }, bytes);
        const stored = await host.db.query(PREVIEW).findOne({ where: { documentId: created.data.documentId } });
        await f.inject(PREVIEW, stored, state === "past" ? { expiresAt: new Date(Date.now() - 1000) }
          : state === "epoch" ? { expiresAt: new Date(0) } : { status: state });
        await assert.rejects(reads.getImportPreview(host, reader, stored.documentId, 1, 100), { status: 404 });
      }
      const created = await service.previewImport(host, admitted, input, bytes);
      const stored = await host.db.query(PREVIEW).findOne({ where: { documentId: created.data.documentId } });
      await f.inject(PREVIEW, stored, { expiresAt: new Date(Date.now() - 1000) });
      await assert.rejects(service.previewImport(host, admitted, input, bytes), { status: 404 });
    });
    await t.test("append failure rolls back the preview and request identity; retry can succeed", async () => {
      const admitted = await actor(), input = body(), before = await host.db.query(PREVIEW).count(), events = await host.db.query(EVENT).count();
      const mock = t.mock.method(f.writer, "appendAdminEvent", async () => { throw new Error("PREVIEW_APPEND_FAILED"); });
      try { await assert.rejects(service.previewImport(host, admitted, input, students()), /PREVIEW_APPEND_FAILED/); }
      finally { mock.mock.restore(); }
      assert.equal(await host.db.query(PREVIEW).count(), before); assert.equal(await host.db.query(EVENT).count(), events);
      await service.previewImport(host, admitted, input, students());
    });
    await t.test("Document Service, raw query, bulk and relation-manager writes cannot bypass the workflow", async () => {
      const result = await service.previewImport(host, await actor(), body(), students());
      const stored = await host.db.query(PREVIEW).findOne({ where: { documentId: result.data.documentId } });
      const before = await host.db.query(PREVIEW).count(), events = await host.db.query(EVENT).count();
      for (const write of [
        () => host.documents(PREVIEW).create({ data: { kind: "STUDENTS" } } as never),
        () => host.documents(PREVIEW).update({ documentId: stored.documentId, data: { status: "COMMITTED" } } as never),
        () => host.documents(PREVIEW).delete({ documentId: stored.documentId }),
        () => host.db.query(PREVIEW).create({ data: { ...stored, id: undefined, documentId: undefined } }),
        () => host.db.query(PREVIEW).update({ where: { id: stored.id }, data: { status: "COMMITTED" } }),
        () => host.db.query(PREVIEW).delete({ where: { id: stored.id } }),
        () => host.db.query(PREVIEW).updateMany({ where: { id: stored.id }, data: { status: "COMMITTED" } }),
        () => host.db.query(PREVIEW).deleteMany({ where: { id: stored.id } }),
        ...["attachRelations", "updateRelations", "deleteRelations"].map(method => () => (host.db.entityManager as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>)[method](PREVIEW, stored.id, { actor: f.admin.id })),
      ]) await assert.rejects(write, /LMS_IMPORT_PREVIEW_WRITE_FORBIDDEN/);
      // The global bulk guard refuses createMany before the preview guard is reached.
      await assert.rejects(() => host.db.query(PREVIEW).createMany({ data: [] }), /LMS_(IMPORT_PREVIEW|BULK)_WRITE_FORBIDDEN/);
      assert.equal(await host.db.query(PREVIEW).count(), before); assert.equal(await host.db.query(EVENT).count(), events);
      assert.deepEqual(await host.db.query(PREVIEW).findOne({ where: { id: stored.id } }), stored);
    });
  } finally { f.restore(); await runtime.close(); }
});

bothEngines("import multipart HTTP and current administrative admission", async (dialect, t) => {
  const runtime = await bootLmsEndpointRuntime("import_http", privateStorageEnvironment(t), { dialect });
  const f = await createLmsMatrixFixtures(runtime, t);
  const form = (extra = false, bytes?: string, name = "import.csv") => {
    const value = new FormData(); value.set("data", JSON.stringify({ requestId: randomUUID(), kind: "STUDENTS", ...(extra ? { actor: f.adminActors.two.documentId } : {}) }));
    value.set("file", new Blob([bytes ?? `studentKey,firstName,lastName,email,campusId\ns1,Http,Import,http-preview@example.test,${f.campus.documentId}`], { type: "text/csv" }), name); return value;
  };
  const headers = { authorization: `Bearer ${f.tokens.administratorOne}` };
  try {
    await t.test("multipart returns 201/private no-store; GET owner only and no raw CRUD", async () => {
      const beforeDomain = await importDomainCounts(runtime.strapi);
      const response = await runtime.request("/api/v1/lms/admin/imports/preview", { method: "POST", headers, body: form() });
      const result = await response.json() as { data: { documentId: string } };
      assert.equal(response.status, 201, JSON.stringify(result)); assert.match(response.headers.get("cache-control") ?? "", /private.*no-store/);
      assertLmsWireSchema({ $ref: "#/components/schemas/LmsAdminImportPreview" }, result.data);
      const route = `/api/v1/lms/admin/imports/${result.data.documentId}`;
      const read = await runtime.request(`${route}?page=1&pageSize=1`, { headers });
      assert.equal(read.status, 200); assert.match(read.headers.get("cache-control") ?? "", /no-store/);
      assertLmsWireSchema({ $ref: "#/components/schemas/LmsAdminImportPreviewPage" }, (await read.json() as { data: unknown }).data);
      for (const id of [result.data.documentId, "bad", "z".repeat(24), f.classA.documentId]) {
        const foreign = await runtime.request(`/api/v1/lms/admin/imports/${id}`, { headers: { authorization: `Bearer ${f.tokens.administratorTwo}` } });
        assert.equal(foreign.status, 404); assert.match(foreign.headers.get("cache-control") ?? "", /no-store/);
      }
      for (const path of ["/api/lms-import-previews"]) {
        const denied = await runtime.request(path, { method: "POST", headers: { ...headers, "content-type": "application/json" }, body: "{\"data\":{}}" });
        assert.ok([404, 405].includes(denied.status));
      }
      assert.deepEqual(await importDomainCounts(runtime.strapi), beforeDomain, "multipart preview, owner read and foreign refusals preserve domain counts");
      const before = await runtime.strapi.db.query(PREVIEW).count();
      const host = runtime.strapi;
      const superRole = await host.db.query("admin::role").findOne({ where: { code: "strapi-super-admin" } }); assert.ok(superRole);
      const user = await host.db.query("admin::user").create({ data: { firstname: "Import", lastname: "Reviewer", email: "import-cm@example.test", isActive: true, roles: [superRole.id] } });
      const refresh = await host.sessionManager("admin").generateRefreshToken(String(user.id), "import-content-manager", { type: "session" });
      const access = await host.sessionManager("admin").generateAccessToken(refresh.token); assert.ok("token" in access);
      const cmsHeaders = { authorization: `Bearer ${access.token}`, "content-type": "application/json" };
      const control = await runtime.request(`/content-manager/collection-types/api::lms-class.lms-class/${f.classA.documentId}`, { headers: cmsHeaders });
      assert.equal(control.status, 200, await control.text());
      for (const [method, suffix] of [["GET", ""], ["GET", `/${result.data.documentId}`], ["POST", ""], ["PUT", `/${result.data.documentId}`], ["DELETE", `/${result.data.documentId}`]]) {
        const cm = await runtime.request(`/content-manager/collection-types/${PREVIEW}${suffix}`, { method, headers: cmsHeaders,
          ...(["POST", "PUT"].includes(method) ? { body: JSON.stringify({ status: "COMMITTED" }) } : {}) });
        assert.ok([400, 404].includes(cm.status), `${method}: ${cm.status} ${await cm.text()}`);
      }
      assert.equal(await host.db.query(PREVIEW).count(), before);
      process.env.IDAMBOX_APP_LMS_ENABLED = "false";
      try { for (const [path, init] of [[route, { headers }], ["/api/v1/lms/admin/imports/preview", { method: "POST", headers, body: form() }]] as const)
        assert.equal((await runtime.request(path, init)).status, 403); }
      finally { process.env.IDAMBOX_APP_LMS_ENABLED = "true"; }
    });
    await t.test("strict multipart grammar, duplicate parts, bounds, header-only and malformed CSV", async () => {
      const inputs = [form(true), form(false, "header-only"), form(false, "x".repeat(2097153)), form(false, undefined, "import.xlsx")];
      const extra = form(); extra.set("extra", "refused"); inputs.push(extra);
      const duplicate = form(); duplicate.append("file", new Blob(["extra"]), "extra.csv"); inputs.push(duplicate);
      const duplicateData = form(); duplicateData.append("data", "{}"); inputs.push(duplicateData);
      const noFile = new FormData(); noFile.set("data", JSON.stringify({ requestId: randomUUID(), kind: "STUDENTS" })); inputs.push(noFile);
      const before = await runtime.strapi.db.query(PREVIEW).count(), events = await runtime.strapi.db.query(EVENT).count();
      for (const body of inputs) {
        const response = await runtime.request("/api/v1/lms/admin/imports/preview", { method: "POST", headers, body });
        assert.ok([400, 413].includes(response.status), `${response.status}: ${await response.text()}`);
      }
      const json = await runtime.request("/api/v1/lms/admin/imports/preview", { method: "POST", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify({ data: { requestId: randomUUID(), kind: "STUDENTS" } }) });
      assert.equal(json.status, 400);
      assert.equal(await runtime.strapi.db.query(PREVIEW).count(), before); assert.equal(await runtime.strapi.db.query(EVENT).count(), events);
    });
  } finally { f.restore(); await runtime.close(); }
});
