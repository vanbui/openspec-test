import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";
import { lifecycleFixture } from "./helpers/lms-admin-lifecycle-fixture";
import { auditActor } from "./helpers/lms-admin-admission";
import { bootLmsEndpointRuntime, createLmsMatrixFixtures, assertLmsWireSchema, privateStorageEnvironment } from "./helpers/lms-endpoint-runtime";
import { importDomainCounts } from "./helpers/lms-import-domain-counts";
import { buildAsciiCheckboxDocx } from "../src/lms/docx/fixtures/build-fixtures";
import { buildBlankPdf } from "./helpers/omr-pdf-fixture";

const CLASS = "api::lms-class.lms-class", PREVIEW = "api::lms-import-preview.lms-import-preview";
const EVENT = "api::lms-event-log.lms-event-log", USER = "api::idambox-user.idambox-user";
const POST = "POST:/api/v1/lms/admin/imports/preview", COMMIT = "POST:/api/v1/lms/admin/imports/{previewId}/commit";

bothEngines("class imports use exact creates and fresh locked validators", async (dialect, t) => {
  const runtime = await bootLmsDomainRuntime("import_classes", { dialect });
  const host = runtime.strapi, f = await lifecycleFixture(host);
  const service = f.load("lms/admin/imports/commit") as typeof import("../src/lms/admin/imports/commit");
  const previews = f.load("lms/admin/imports/preview") as typeof import("../src/lms/admin/imports/preview");
  const classes = f.load("lms/admin/classes/service") as typeof import("../src/lms/admin/classes/service");
  const seam = f.load("lms/model/import-class") as typeof import("../src/lms/model/import-class");
  const replay = f.load("lms/audit/replay") as typeof import("../src/lms/audit/replay");
  const modules = { context: f.load("lms/audit/admin-context"), gate: f.load("platform/function-api-gate"), scope: f.load("policies/lms-record-scope") };
  const one = await f.serviceAdministrator("Administrator One", "class-import-one@example.test");
  const two = await f.serviceAdministrator("Administrator Two", "class-import-two@example.test");
  const tutor = await f.serviceAdministrator("Administrator Two", "class-import-other@example.test");
  const role = await host.db.query("api::role.role").findOne({ where: { name: "LMS Administrator", application: { slug: "lms" } } });
  const app = await host.db.query("api::application.application").findOne({ where: { slug: "lms" } });
  const api = await f.create("api::function-api.function-api", { name: "Class import commit fixture", url: COMMIT });
  const fn = await f.create("api::function.function", { name: "Class import commit fixture", application: app.documentId, functionApis: [api.documentId] });
  // Real stored authority includes commit only: no create-class, set-Tutors or Role operation.
  await host.documents("api::role.role").update({ documentId: role.documentId, data: { functions: { set: [fn.documentId] } } } as never);
  const actor = (person = one, operation = COMMIT) => auditActor(host, person.documentId, modules, operation, undefined,
    operation === COMMIT ? { previewId: "a".repeat(24) } : undefined);
  let sequence = 0;
  const values = (extra: Record<string, string> = {}) => ({ classKey: `key${++sequence}`, className: `Import class ${sequence}`,
    campusId: f.campus.documentId, academicPeriodId: f.period.documentId, subjectLevelId: f.subjectLevel.documentId,
    tutorIds: tutor.documentId, ...extra });
  const csv = (rows: Record<string, string>[]) => {
    const keys = [...new Set(rows.flatMap(row => Object.keys(row)))];
    const quote = (text: string) => `"${text.replace(/"/g, '""')}"`;
    return Buffer.from(keys.join(",") + "\n" + rows.map(row => keys.map(key => quote(row[key] ?? "")).join(",")).join("\n"));
  };
  const preview = async (rows = [values()], person = one) => (await previews.previewImport(host, await actor(person, POST),
    { requestId: randomUUID(), kind: "CLASSES" }, csv(rows))).data;
  const input = (p: { updatedAt: string; digest: unknown }) => ({ requestId: randomUUID(), expectedUpdatedAt: p.updatedAt, digest: String(p.digest) });
  const saved = (id: string) => host.db.query(PREVIEW).findOne({ where: { documentId: id } });
  const snapshot = async () => ({
    classes: await host.db.query(CLASS).findMany({ populate: ["tutors", "students", "campus", "academicPeriod", "subjectLevel"], orderBy: { id: "asc" } }),
    events: await host.db.query(EVENT).findMany({ orderBy: { id: "asc" } }),
    users: await host.db.query(USER).findMany({ populate: ["roles"], orderBy: { id: "asc" } }),
    previews: await host.db.query(PREVIEW).findMany({ orderBy: { id: "asc" } }),
  });
  // Trusted fixture only: emulate a preview that passed earlier validation without exposing a write route.
  const fixtureRows = async (p: { documentId: string }, edit: (rows: any[]) => void) => {
    const row = await saved(p.documentId), rows = structuredClone(row.normalizedRows);
    edit(rows);
    await f.inject(PREVIEW, row, { normalizedRows: JSON.stringify(rows) });
  };
  try {
    await t.test("both personas refuse self even on the last trusted row, then another eligible Tutor succeeds", async () => {
      for (const person of [one, two]) for (const count of [1, 3]) {
        const p = await preview(Array.from({ length: count }, () => values()), person);
        assert.equal(p.status, "READY");
        await fixtureRows(p, rows => { rows.at(-1).values.tutorIds = [person.documentId]; });
        const before = await snapshot();
        await assert.rejects(service.commitImport(host, await actor(person), p.documentId, input(p)), { status: 409, code: "SELF_ADMINISTRATION_REFUSED" });
        assert.deepEqual(await snapshot(), before);
        await fixtureRows(p, rows => { rows.at(-1).values.tutorIds = [tutor.documentId]; });
        const result = await service.commitImport(host, await actor(person), p.documentId, input(p));
        assert.equal(result.data.created, count);
      }
    });
    await t.test("zero and twenty Tutors create exactly the expected relations and retained import events, without grants", async () => {
      const people = [tutor];
      for (let n = 1; n < 20; n++) people.push(await f.serviceAdministrator("Administrator Two", `class-import-tutor-${n}@example.test`));
      for (const count of [0, 20]) {
        const p = await preview([values({ tutorIds: people.slice(0, count).map(p => p.documentId).join(";"),
          description: "Imported description", startDate: "2099-01-01", endDate: "2099-03-01", zoomLink: "https://example.test/meeting" })]);
        assert.equal(p.status, "READY");
        const before = await snapshot(), body = input(p), admitted = await actor();
        const result = await service.commitImport(host, admitted, p.documentId, body);
        assertLmsWireSchema({ $ref: "#/components/schemas/LmsAdminImportCommit" }, result.data);
        const id = (result.data.documentIds as string[])[0];
        const row = await host.db.query(CLASS).findOne({ where: { documentId: id }, populate: ["tutors", "students"] });
        assert.equal(row.description, "Imported description"); assert.equal(row.students.length, 0);
        assert.equal(new Date(row.startDate).toISOString(), "2099-01-01T00:00:00.000Z");
        assert.deepEqual(row.tutors.map((p: any) => p.documentId).sort(), people.slice(0, count).map(p => p.documentId).sort());
        assert.deepEqual((await snapshot()).users, before.users);
        assert.deepEqual((await f.events(id)).map(e => e.eventType), ["IMPORT_COMMITTED"]);
        const events = await host.db.query(EVENT).findMany({ where: { correlationId: body.requestId } });
        assert.equal(events.length, 2);
        assert.equal(events.filter(e => e.targetType === "import-preview").length, 1);
        assert.equal(events.find(e => e.documentId === result.data.eventId)?.targetDocumentId, p.documentId);
        assert.equal(JSON.stringify(events).includes("Imported description"), false);
        assert.equal(JSON.stringify(events).includes("@example.test"), false);
        const after = await snapshot();
        assert.deepEqual(await service.commitImport(host, admitted, p.documentId, body), result);
        assert.deepEqual(await snapshot(), after);
      }
      for (const ids of [[...people, one], [tutor, tutor]]) {
        const p = await preview([values()]);
        await fixtureRows(p, rows => { rows[0].values.tutorIds = ids.map(p => p.documentId); });
        const before = await snapshot();
        // The 21-person fixture excludes the actor so it proves the set bound independently of self refusal.
        if (ids.length === 21) await fixtureRows(p, rows => { rows[0].values.tutorIds[20] = two.documentId; });
        const state = await snapshot();
        await assert.rejects(service.commitImport(host, await actor(), p.documentId, input(p)), { status: 409, code: "IMPORT_PREVIEW_STALE" });
        assert.deepEqual(await snapshot(), state);
        assert.equal(before.classes.length, state.classes.length);
      }
      const empty = await preview(); await fixtureRows(empty, rows => rows.splice(0));
      const before = await snapshot();
      await assert.rejects(service.commitImport(host, await actor(), empty.documentId, input(empty)), { code: "IMPORT_PREVIEW_STALE" });
      assert.deepEqual(await snapshot(), before);
    });
    await t.test("Tutor revoke or inactivation and reference date/deletion changes invalidate the complete file", async () => {
      for (const change of ["revoke", "inactive", "period", "reference", "duplicate"]) {
        const target = await f.serviceAdministrator("Administrator Two", `import-change-${change}@example.test`);
        const campus = await f.create("api::lms-campus.lms-campus", { name: `Import ${change}` });
        const rows = [values(), values({ tutorIds: target.documentId, campusId: campus.documentId, startDate: "2099-01-01", endDate: "2099-03-01" })];
        const p = await preview(rows); assert.equal(p.status, "READY");
        if (change === "revoke") {
          const tutorRole = await host.db.query("api::role.role").findOne({ where: { name: "Tutor", application: { slug: "lms" } } });
          await host.documents(USER).update({ documentId: target.documentId, data: { roles: { disconnect: [tutorRole.documentId] } } } as never);
        }
        if (change === "inactive") await host.documents(USER).update({ documentId: target.documentId, data: { accountStatus: "inactive" } });
        if (change === "period") await f.inject("api::lms-academic-period.lms-academic-period", f.period, { startDate: new Date("2099-02-01") });
        if (change === "reference") await host.documents("api::lms-campus.lms-campus").delete({ documentId: campus.documentId });
        if (change === "duplicate") await f.create(CLASS, { className: `  ${rows[1].className.toUpperCase()}  `,
          campus: campus.documentId, academicPeriod: f.period.documentId, subjectLevel: f.subjectLevel.documentId });
        const before = await snapshot();
        await assert.rejects(service.commitImport(host, await actor(), p.documentId, input(p)), { status: 409, code: "IMPORT_PREVIEW_STALE" });
        assert.deepEqual(await snapshot(), before);
        if (change === "period") await f.inject("api::lms-academic-period.lms-academic-period", f.period, { startDate: null });
      }
    });
    await t.test("row first/middle/last, relation and audit failures roll back and allow retry", async () => {
      for (const failure of [1, 2, 3, "relation", "class-event", "preview-event"] as const) {
        const p = await preview([values(), values(), values()]), body = input(p), admitted = await actor();
        const before = await snapshot();
        const manager = host.db.entityManager as any, original = manager.create, attach = manager.attachRelations, append = f.writer.appendAdminEvent;
        let n = 0;
        const mock = typeof failure === "number" ? t.mock.method(manager, "create", async function(this: unknown, uid: string, ...args: unknown[]) {
          const row = await original.call(this, uid, ...args);
          if (uid === CLASS && ++n === failure) throw new Error("IMPORT_CLASS_INJECTED_FAILURE");
          return row;
        }) : failure === "relation" ? t.mock.method(manager, "attachRelations", async function(this: unknown, uid: string, ...args: unknown[]) {
          const result = await attach.call(this, uid, ...args);
          if (uid === CLASS) throw new Error("IMPORT_CLASS_INJECTED_FAILURE");
          return result;
        }) : t.mock.method(f.writer, "appendAdminEvent", async (...args: Parameters<typeof append>) => {
          if (args[2].eventType === "IMPORT_COMMITTED" && args[2].targetType === (failure === "class-event" ? "class" : "import-preview"))
            throw new Error("IMPORT_CLASS_INJECTED_FAILURE");
          return append(...args);
        });
        try { await assert.rejects(service.commitImport(host, admitted, p.documentId, body), /IMPORT_CLASS_INJECTED_FAILURE/); }
        finally { mock.mock.restore(); }
        assert.deepEqual(await snapshot(), before);
        assert.equal((await service.commitImport(host, admitted, p.documentId, body)).data.created, 3);
      }
    });
    await t.test("create/import races under different actors serialize the normalized tuple", async () => {
      const row = values(), p = await preview([row]);
      const importActor = await actor(), createActor = await actor(two, classes.CREATE_CLASS);
      const results = await Promise.allSettled([
        service.commitImport(host, importActor, p.documentId, input(p)),
        classes.writeAdminClass(host, createActor, undefined, { requestId: randomUUID(), className: row.className.toUpperCase(),
          campusId: row.campusId, academicPeriodId: row.academicPeriodId, subjectLevelId: row.subjectLevelId }),
      ]);
      assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
      const rejected = results.find(r => r.status === "rejected") as PromiseRejectedResult;
      assert.ok(["CLASS_DUPLICATE", "IMPORT_PREVIEW_STALE"].includes(rejected.reason.code), String(rejected.reason));
      assert.equal(await host.db.query(CLASS).count({ where: { className: { $eqi: row.className } } }), 1);
    });
    await t.test("parallel import and Tutor revoke serialize eligibility and leave no revoked assignment", async () => {
      const roles = f.load("lms/admin/people/tutor-role") as typeof import("../src/lms/admin/people/tutor-role");
      const target = await f.serviceAdministrator("Administrator Two", "import-revoke-race@example.test");
      const row = values({ tutorIds: target.documentId }), p = await preview([row]);
      const a = await actor(), r = await auditActor(host, two.documentId, modules, roles.REVOKE_TUTOR, undefined, { personId: target.documentId });
      const results = await Promise.allSettled([
        service.commitImport(host, a, p.documentId, input(p)),
        roles.changeAdminTutorRole(host, r, target.documentId, { requestId: randomUUID(), expectedUpdatedAt: new Date(target.updatedAt).toISOString(), reason: "Tutor standing ended." }),
      ]);
      assert.equal(results[1].status, "fulfilled", results[1].status === "rejected" ? String(results[1].reason) : "");
      if (results[0].status === "rejected") assert.equal(results[0].reason.code, "IMPORT_PREVIEW_STALE");
      assert.equal(await host.db.query(CLASS).count({ where: { tutors: { documentId: target.documentId } } }), 0);
      assert.equal((await saved(p.documentId)).status, results[0].status === "fulfilled" ? "COMMITTED" : "READY");
    });
    await t.test("unscoped, borrowed, altered and foreign-preview seams and raw/nested/bulk Tutor writes refuse", async () => {
      const p = await preview(), row = await saved(p.documentId), admitted = await actor();
      const refused = async (work: () => Promise<unknown>) => { const before = await snapshot(); await assert.rejects(work(), (error: any) => !/CAPABILITY_NOT_REFUSED/.test(error.message)); assert.deepEqual(await snapshot(), before); };
      await refused(() => seam.createImportedClasses(host, admitted, p.documentId, row.normalizedRows, async () => {}));
      for (const [owner, id, rows] of [[one, p.documentId, []], [two, p.documentId, row.normalizedRows],
        [one, "z".repeat(24), row.normalizedRows], [one, p.documentId, [{ ...row.normalizedRows[0], values: { ...row.normalizedRows[0].values, className: "Borrowed" } }]]] as const) {
        const a = await actor(owner);
        await refused(() => replay.runAdminRequest(host, a, { requestId: randomUUID(), body: {}, target: { type: "import-preview", documentId: id } }, {
          admit: async () => {}, checkVersion: async () => {}, mutate: async () => {
            await seam.createImportedClasses(host, a, id, rows as any, async () => {}); throw new Error("CAPABILITY_NOT_REFUSED");
          },
        }));
      }
      const other = await preview(), otherRows = (await saved(other.documentId)).normalizedRows;
      await refused(() => replay.runAdminRequest(host, admitted, { requestId: randomUUID(), body: {}, target: { type: "import-preview", documentId: p.documentId } }, {
        admit: async () => {}, checkVersion: async () => {}, mutate: async () => {
          await seam.createImportedClasses(host, admitted, other.documentId, otherRows, async () => {}); throw new Error("CAPABILITY_NOT_REFUSED");
        },
      }));
      const data = { className: "Unscoped import", campus: f.campus.documentId, academicPeriod: f.period.documentId,
        subjectLevel: f.subjectLevel.documentId, tutors: [tutor.documentId] };
      for (const tutors of [[tutor.documentId], { connect: [tutor.documentId] }, { set: [tutor.documentId] }])
        await refused(() => host.documents(CLASS).create({ data: { ...data, tutors } } as never));
      await refused(() => host.db.query(CLASS).create({ data: { ...data, campus: f.campus.id, academicPeriod: f.period.id,
        subjectLevel: f.subjectLevel.id, tutors: [tutor.id] } }));
      await refused(() => host.db.query(CLASS).createMany({ data: [data] } as never));
      await refused(() => host.db.query(CLASS).updateMany({ where: { id: f.cls.id }, data: { tutors: [tutor.id] } }));
      const manager = host.db.entityManager as any;
      for (const method of ["attachRelations", "updateRelations"])
        await refused(() => manager[method](CLASS, f.cls.id, { tutors: { connect: [{ id: tutor.id }] } }));
      const schemas = host.contentTypes as any;
      assert.equal(Object.values(schemas).flatMap((schema: any) => Object.values(schema.attributes)).some((attr: any) =>
        attr.target === CLASS && ["students", "tutors"].includes(attr.mappedBy ?? attr.inversedBy)), false);
      await refused(() => host.requestContext.run({ path: `/content-manager/collection-types/${CLASS}`, state: {} } as never,
        async () => { await host.documents(CLASS).create({ data } as never); }));
      assert.equal(await seam.consumeImportClassWrite(host, CLASS, undefined, data, "create"), false);
    });
  } finally { f.restore(); await runtime.close(); }
});

bothEngines("HTTP class import authority does not grant class or Role operations", async (dialect, t) => {
  const runtime = await bootLmsEndpointRuntime("import_classes_http", { LMS_AI_DOCX_PROVIDER: "deterministic", ...privateStorageEnvironment(t) }, { dialect });
  const host = runtime.strapi;
  const f = await createLmsMatrixFixtures(runtime, t);
  const load = (name: string) => require(path.join(host.dirs.dist.root, `src/${name}.js`));
  try {
    await t.test("Content Manager import bypasses refuse while retained DOCX and offline imports remain usable", async () => {
      const superRole = await host.db.query("admin::role").findOne({ where: { code: "strapi-super-admin" } }); assert.ok(superRole);
      const user = await host.db.query("admin::user").create({ data: { firstname: "Synthetic", lastname: "Reviewer",
        email: "import-platform-reviewer@example.test", isActive: true, roles: [superRole.id] } });
      const refresh = await host.sessionManager("admin").generateRefreshToken(String(user.id), "import-platform-review", { type: "session" });
      const access = await host.sessionManager("admin").generateAccessToken(refresh.token); assert.ok("token" in access);
      const headers = { authorization: `Bearer ${access.token}`, "content-type": "application/json" };
      const module = await host.documents("api::lms-module.lms-module").create({ data: {
        title: "Retained import module", moduleType: "LESSON", orderIndex: 198, lmsClass: f.classA.documentId,
      } });
      const authored = await runtime.request("/lms/online-tests", { method: "POST", headers, body: JSON.stringify({ data: {
        title: "Retained offline import", type: "module", deliveryMode: "offline", moduleDocumentId: module.documentId,
        subjectLevelDocumentId: null, durationSeconds: null, passages: [], questions: [{ questionType: "single", body: "Synthetic question",
          points: 1, order: 1, imageIds: [], knowledgePointDocumentIds: [], options: [
            { text: "First", isCorrect: true, imageId: null }, { text: "Second", isCorrect: false, imageId: null },
          ] }],
      } }) });
      assert.equal(authored.status, 200);
      const { data: test } = await authored.json() as { data: { documentId: string } };
      assert.equal((await runtime.request(`/lms/online-tests/${test.documentId}/confirm-answer-key`, {
        method: "POST", headers, body: "{}",
      })).status, 200);
      const before = await importDomainCounts(host);
      const previewsBefore = await host.db.query(PREVIEW).count();
      const base = await host.db.query(CLASS).findOne({ where: { documentId: f.classA.documentId }, populate: ["academicPeriod", "subjectLevel"] });
      assert.ok(base?.academicPeriod && base.subjectLevel);
      const docx = new FormData(); docx.set("file", new Blob([new Uint8Array(buildAsciiCheckboxDocx())]), "synthetic.docx");
      const parsed = await runtime.request("/lms/online-tests/import", { method: "POST", headers: { authorization: headers.authorization }, body: docx });
      assert.equal(parsed.status, 200);
      const parsedBody = await parsed.json() as { data: { payload: { questions: unknown[] } } };
      assert.ok(parsedBody.data.payload.questions.length > 0);
      const pdf = new FormData(); pdf.set("testDocumentId", test.documentId);
      pdf.set("file", new Blob([new Uint8Array(buildBlankPdf(1))], { type: "application/pdf" }), "synthetic.pdf");
      const recognized = await runtime.request("/lms/offline-exams/recognize", { method: "POST", headers: { authorization: headers.authorization }, body: pdf });
      assert.equal(recognized.status, 200);
      const recognition = await recognized.json() as { data: { batch: { pageCount: number } } };
      assert.equal(recognition.data.batch.pageCount, 1);
      for (const resource of ["lms-import-previews", "lms-enrolments", "lms-family-enrolments", "lms-classes"]) {
        const response = await runtime.request(`/api/${resource}`, { method: "POST",
          headers: { authorization: `Bearer ${f.tokens.administratorOne}`, "content-type": "application/json" },
          body: JSON.stringify({ data: { kind: "STUDENTS" } }),
        });
        assert.ok([404, 405].includes(response.status), `Generic import refusal status: ${response.status}`);
        assert.deepEqual(await importDomainCounts(host), before);
      }
      for (const uid of [PREVIEW, "api::lms-enrolment.lms-enrolment", CLASS]) {
        const response = await runtime.request(`/content-manager/collection-types/${uid}`, {
          method: "POST", headers, body: JSON.stringify(uid === PREVIEW ? { kind: "STUDENTS" } : uid === CLASS ? {
            className: `Refused import ${randomUUID()}`, tutors: [f.adminActors.two.documentId], campus: f.campus.documentId,
            academicPeriod: base.academicPeriod.documentId, subjectLevel: base.subjectLevel.documentId,
          } : { firstName: "Synthetic", lastName: "Refused", contactEmail: "refused-import@example.test", lifecycleStatus: "APPLICANT" }),
        });
        assert.ok([400, 403, 404, 409].includes(response.status), `Content Manager refusal status: ${response.status}`);
        if (uid !== PREVIEW) assert.match(await response.text(), uid === CLASS
          ? /LMS_MEMBERSHIP_WRITE_FORBIDDEN|LMS_OPERATIONAL_WRITE_FORBIDDEN/
          : /LMS_ENROLMENT_TRANSITION_FORBIDDEN/);
        assert.deepEqual(await importDomainCounts(host), before);
        assert.equal(await host.db.query(PREVIEW).count(), previewsBefore);
      }
    });
    const owner = f.adminActors.one;
    const role = await host.db.query("api::role.role").findOne({ where: { name: "LMS Administrator", application: { slug: "lms" } } });
    const api = await host.db.query("api::function-api.function-api").findOne({ where: { url: COMMIT } }); assert.ok(api);
    const app = await host.db.query("api::application.application").findOne({ where: { slug: "lms" } });
    const fn = await host.documents("api::function.function").create({ data: { name: "Import-only HTTP fixture", application: app.documentId,
      functionApis: [api.documentId] } } as never);
    // Preview creation precedes narrowing so this proof needs exactly the commit operation.
    const admitted = await auditActor(host, owner.documentId, { context: load("lms/audit/admin-context"), gate: load("platform/function-api-gate"), scope: load("policies/lms-record-scope") }, POST);
    const base = await host.db.query(CLASS).findOne({ where: { documentId: f.classA.documentId }, populate: ["subjectLevel", "academicPeriod"] });
    const p = (await load("lms/admin/imports/preview").previewImport(host, admitted, { requestId: randomUUID(), kind: "CLASSES" },
      Buffer.from(`classKey,className,campusId,academicPeriodId,subjectLevelId,tutorIds\nc1,HTTP import-only class,${f.campus.documentId},${base.academicPeriod.documentId},${base.subjectLevel.documentId},${f.adminActors.two.documentId}`))).data;
    assert.equal(p.status, "READY");
    await host.documents("api::role.role").update({ documentId: role.documentId, data: { functions: { set: [fn.documentId] } } } as never);
    // Invalidation uses the real Document Service. The first request reads the narrowed stored grant.
    const headers = { authorization: `Bearer ${f.tokens.administratorOne}`, "content-type": "application/json" };
    const body = { requestId: randomUUID(), expectedUpdatedAt: p.updatedAt, digest: p.digest };
    const response = await runtime.request(`/api/v1/lms/admin/imports/${p.documentId}/commit`, { method: "POST", headers, body: JSON.stringify({ data: body }) });
    const result = await response.json() as any; assert.equal(response.status, 200, JSON.stringify(result));
    assertLmsWireSchema({ $ref: "#/components/schemas/LmsAdminPortalCommitImportResponse" }, result);
    const id = result.data.documentIds[0];
    const row = await host.db.query(CLASS).findOne({ where: { documentId: id }, populate: ["tutors"] });
    assert.deepEqual(row.tutors.map((p: any) => p.documentId), [f.adminActors.two.documentId]);
    for (const [method, route, data] of [
      ["POST", "/classes", { requestId: randomUUID(), className: "Refused", campusId: f.campus.documentId, academicPeriodId: base.academicPeriod.documentId, subjectLevelId: base.subjectLevel.documentId }],
      ["PUT", `/classes/${id}/tutors`, { requestId: randomUUID(), expectedUpdatedAt: new Date(row.updatedAt).toISOString(), tutorIds: [], reason: "Refused" }],
      ["POST", `/people/${f.adminActors.two.documentId}/tutor_role/revoke`, { requestId: randomUUID(), expectedUpdatedAt: new Date((await host.db.query(USER).findOne({ where: { documentId: f.adminActors.two.documentId } })).updatedAt).toISOString(), reason: "Refused" }],
    ] as const) {
      const before = await host.db.query(EVENT).count();
      const refused = await runtime.request(`/api/v1/lms/admin${route}`, { method, headers, body: JSON.stringify({ data }) });
      assert.equal(refused.status, 403, await refused.text()); assert.equal(await host.db.query(EVENT).count(), before);
    }
    assert.deepEqual((await host.db.query(CLASS).findOne({ where: { documentId: id }, populate: ["tutors"] })).tutors.map((p: any) => p.documentId), [f.adminActors.two.documentId]);
  } finally { f.restore(); await runtime.close(); }
});
