import assert from "node:assert/strict";
import { test } from "node:test";
import type { Core } from "@strapi/strapi";
import { registerAuthoringRoutes, type AuthoringContext } from "../src/lms/authoring/routes";
import { bootLmsEndpointRuntime } from "./helpers/lms-endpoint-runtime";
import { buildAsciiCheckboxDocx } from "../src/lms/docx/fixtures/build-fixtures";
import { buildDocx } from "../src/lms/docx/docx-writer";
const compositeDocx = () => buildDocx({ blocks: ["Test title: Composite fixture", "Duration (min): 10", "【QUESTION】 single · 1 pt", "Standalone question", "☑ Correct", "☐ Other", "【PASSAGE】", "Read this passage", "【PQUESTION】 single · 1 pt", "Passage question", "☑ Correct", "☐ Other"].map(text => ({ kind: "paragraph" as const, paragraph: { runs: [{ kind: "text" as const, text }] } })) });
import type { AuthoringTestInput, LoadedTestOutput } from "../src/lms/authoring/types";
import { AUTHORING_PAYLOAD_LIMIT_BYTES } from "../src/lms/authoring/service";
const AUTHOR = "admin::lms.online-test.author", IMPORT = "admin::lms.online-test.import";
const TEST = "api::lms-online-test.lms-online-test";
test("registration and handler guards follow the flag and exact action", async () => {
  const saved = process.env.IDAMBOX_APP_LMS_ENABLED;
  const mounted: { routes: { path: string; config: { auth: { scope: string[] }; policies: unknown[] }; handler: (ctx: AuthoringContext) => Promise<void> }[] }[] = [];
  const host = { server: { use: () => undefined, routes: (value: typeof mounted[number]) => mounted.push(value) } } as unknown as Core.Strapi;
  try {
    process.env.IDAMBOX_APP_LMS_ENABLED = "false"; registerAuthoringRoutes(host); assert.equal(mounted.length, 0);
    process.env.IDAMBOX_APP_LMS_ENABLED = "true"; registerAuthoringRoutes(host); assert.equal(mounted[0].routes.length, 9);
    for (const route of mounted[0].routes) {
      const action = route.path.endsWith("/import") ? IMPORT : AUTHOR;
      assert.deepEqual(route.config.auth.scope, [action]); assert.ok(route.config.policies.includes("admin::isAuthenticatedAdmin"));
      await assert.rejects(route.handler({ state: {}, params: {}, request: {} }), { status: 401 });
      await assert.rejects(route.handler({ state: { session: { id: "session" }, userAbility: { can: () => false } }, params: {}, request: {} }), { status: 403 });
      process.env.IDAMBOX_APP_LMS_ENABLED = "false";
      await assert.rejects(route.handler({ state: {}, params: {}, request: {} }), { status: 404 });
      process.env.IDAMBOX_APP_LMS_ENABLED = "true";
    }
  } finally { if (saved === undefined) delete process.env.IDAMBOX_APP_LMS_ENABLED; else process.env.IDAMBOX_APP_LMS_ENABLED = saved; }
});
test("admin HTTP authoring, reviewed import and frozen definitions", { timeout: 300000 }, async t => {
  const runtime = await bootLmsEndpointRuntime("authoring_routes", { IDAMBOX_MAIL_PROVIDER: "stub", IDAMBOX_SEED_CSRM: "false", LMS_AI_DOCX_PROVIDER: "deterministic" }, { dialect: "sqlite" });
  const host = runtime.strapi;
  async function token(name: string, actions: string[]) {
    const role = await host.db.query("admin::role").create({ data: { name, code: name } });
    for (const action of actions) await host.db.query("admin::permission").create({ data: { action, role: role.id, conditions: [], properties: {}, actionParameters: {} } });
    const user = await host.db.query("admin::user").create({ data: { firstname: "Fixture", lastname: "Author", email: `${name}@example.test`, isActive: true, roles: [role.id] } });
    const refresh = await host.sessionManager("admin").generateRefreshToken(String(user.id), name, { type: "session" });
    const access = await host.sessionManager("admin").generateAccessToken(refresh.token); assert.ok("token" in access); return access.token;
  }
  try {
    const author = await token("authoring-author", [AUTHOR, IMPORT]), importer = await token("authoring-importer", [IMPORT]), other = await token("authoring-other", []);
    const request = async (path: string, method = "GET", body?: unknown, bearer = author) => runtime.request(`/lms/online-tests${path}`, { method, headers: { Authorization: `Bearer ${bearer}`, ...(body === undefined || body instanceof FormData ? {} : { "Content-Type": "application/json" }) }, ...(body === undefined ? {} : { body: body instanceof FormData ? body : JSON.stringify(body) }) });
    // Strapi-admin authoring is MODULE-only after 21-16 Task 3: the shared fixture authors a MODULE test on its own module.
    const fixtureClass = await host.db.query("api::lms-class.lms-class").findOne({ where: {} }); assert.ok(fixtureClass);
    const fixtureModule = await host.documents("api::lms-module.lms-module").create({ data: { title: "Authoring fixture module", moduleType: "LESSON", orderIndex: 96, lmsClass: fixtureClass.documentId } } as never) as unknown as { documentId: string };
    let payload: AuthoringTestInput = { title: "Authoring fixture", type: "module", deliveryMode: "online", moduleDocumentId: fixtureModule.documentId, subjectLevelDocumentId: null,
      durationSeconds: 600, questions: [{ questionType: "single", body: "One plus one?", points: 1, order: 1, imageIds: [], knowledgePointDocumentIds: [], options: [{ text: "Two", isCorrect: true, imageId: null }, { text: "Three", isCorrect: false, imageId: null }] }],
      passages: [{ body: "Passage to read", imageIds: [], questions: [{ questionType: "single", body: "What is this?", points: 1, order: 2, imageIds: [], knowledgePointDocumentIds: [], options: [{ text: "Passage", isCorrect: true, imageId: null }, { text: "Other", isCorrect: false, imageId: null }] }] }] };
    let saved: LoadedTestOutput;
    await t.test("missing grants are refused before database writes", async () => {
      const before = await host.documents(TEST).count({});
      assert.equal((await request("", "POST", { data: payload }, other)).status, 403);
      assert.equal((await request("", "POST", { data: payload }, importer)).status, 403);
      const form = new FormData(); form.append("file", new Blob([new Uint8Array(buildAsciiCheckboxDocx())]), "fixture.docx");
      const authorOnly = await token("authoring-only", [AUTHOR]);
      assert.equal((await request("/import", "POST", form, authorOnly)).status, 403);
      assert.equal(await host.documents(TEST).count({}), before);
    });
    await t.test("create and load a composite test through Document Service", async () => {
      const response = await request("", "POST", { data: payload }); assert.equal(response.status, 200, await response.clone().text());
      saved = (await response.json() as { data: LoadedTestOutput }).data;
      assert.equal(saved.questions.length, 1); assert.equal(saved.passages.length, 1); assert.equal(saved.passages[0].questions.length, 1);
      assert.equal(saved.questions[0].options[0].isCorrect, true);
      assert.equal((await request(`/${saved.documentId}`)).status, 200);
      const list = await request("?page=1&pageSize=25"); assert.equal(list.status, 200);
      const choices = await list.clone().json() as { targets: { modules: { documentId: string; label: string }[]; subjectLevels: unknown[] } };
      assert.ok(choices.targets.modules.some(target => target.documentId === fixtureModule.documentId && target.label.length > 0));
      assert.deepEqual(choices.targets.subjectLevels, []);
      assert.equal((await list.json() as { data: { documentId: string; questionCount: number }[] }).data.find(x => x.documentId === saved.documentId)?.questionCount, 2);
    });
    await t.test("a 2.5 MiB authoring save reaches its handler; oversized, malformed and other routes keep their bounds", { timeout: 300000 }, async () => {
      // B-WR-05: the route-scoped parser admits up to AUTHORING_PAYLOAD_LIMIT_BYTES; everything else keeps strapi::body.
      const long = "Large question body ".repeat(512);
      const large: AuthoringTestInput = { ...payload, title: "Large authoring fixture", passages: [], questions: Array.from({ length: 250 }, (_, index) => ({
        questionType: "single" as const, body: `${index + 1}. ${long}`, points: 1, order: index + 1, imageIds: [], knowledgePointDocumentIds: [],
        options: [{ text: "Yes", isCorrect: true, imageId: null }, { text: "No", isCorrect: false, imageId: null }] })) };
      const text = JSON.stringify({ data: large });
      const bytes = Buffer.byteLength(text);
      assert.ok(bytes > 2.4 * 1024 * 1024 && bytes < AUTHORING_PAYLOAD_LIMIT_BYTES, String(bytes));
      const created = await request("", "POST", { data: large }); assert.equal(created.status, 200, (await created.clone().text()).slice(0, 300));
      const big = (await created.json() as { data: LoadedTestOutput }).data; assert.equal(big.questions.length, 250);
      const updated = await request(`/${big.documentId}`, "PUT", { data: { ...big, title: "Large authoring fixture, updated" } });
      assert.equal(updated.status, 200, (await updated.clone().text()).slice(0, 300));
      assert.equal((await updated.json() as { data: LoadedTestOutput }).data.title, "Large authoring fixture, updated");

      const before = await host.documents(TEST).count({});
      const over = `{"data":"${"x".repeat(AUTHORING_PAYLOAD_LIMIT_BYTES - 10)}"}`; assert.equal(Buffer.byteLength(over), AUTHORING_PAYLOAD_LIMIT_BYTES + 1);
      const declared = await runtime.request("/lms/online-tests", { method: "POST", headers: { Authorization: `Bearer ${author}`, "Content-Type": "application/json" }, body: over });
      assert.equal(declared.status, 413);
      assert.equal((await declared.json() as { error: { name: string } }).error.name, "PayloadTooLargeError");
      const chunked = await runtime.request("/lms/online-tests", { method: "POST", headers: { Authorization: `Bearer ${author}`, "Content-Type": "application/json" },
        body: new Blob([over]).stream(), duplex: "half" } as RequestInit);
      assert.equal(chunked.status, 413);
      const malformed = await runtime.request("/lms/online-tests", { method: "POST", headers: { Authorization: `Bearer ${author}`, "Content-Type": "application/json" }, body: '{"data":"echo-marker' });
      assert.equal(malformed.status, 400);
      assert.equal((await malformed.text()).includes("echo-marker"), false);
      const plain = await runtime.request("/lms/online-tests", { method: "POST", headers: { Authorization: `Bearer ${author}`, "Content-Type": "text/plain" }, body: text });
      assert.notEqual(plain.status, 200);
      assert.equal(await host.documents(TEST).count({}), before);

      // The shared parser keeps its JSON limit everywhere else, and for an authoring request without Authorization.
      for (const [path, headers] of [["/lms/module-test-assignments", { Authorization: `Bearer ${author}` }], ["/api/v1/csrm/assessments", {}], ["/lms/online-tests", {}]] as const) {
        const response = await runtime.request(path, { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: text });
        assert.equal(response.status, 413, path);
      }
      assert.equal((await request(`/${big.documentId}`, "DELETE")).status, 200);
    });
    await t.test("reconcile removes children and rejects foreign identity and invalid options atomically", async () => {
      const foreign = await request(`/${saved.documentId}`, "PUT", { data: { ...saved, questions: [{ ...saved.questions[0], documentId: "a".repeat(24) }] } }); assert.equal(foreign.status, 400);
      const invalid = await request(`/${saved.documentId}`, "PUT", { data: { ...saved, questions: [{ ...saved.questions[0], options: [] }] } }); assert.equal(invalid.status, 400);
      const response = await request(`/${saved.documentId}`, "PUT", { data: { ...saved, passages: [] } }); assert.equal(response.status, 200, await response.clone().text());
      saved = (await response.json() as { data: LoadedTestOutput }).data; assert.equal(saved.passages.length, 0);
      assert.equal(await host.db.query("api::lms-online-test-passage.lms-online-test-passage").count({ where: { onlineTest: { documentId: saved.documentId } } }), 0);
    });
    await t.test("import stays unsaved until the reviewed payload is explicitly saved", async () => {
      const before = await host.documents(TEST).count({}); const form = new FormData(); form.append("file", new Blob([new Uint8Array(compositeDocx())]), "fixture.docx");
      const response = await request("/import", "POST", form, importer); assert.equal(response.status, 200, await response.clone().text());
      const imported = (await response.json() as { data: { payload: AuthoringTestInput; unavailable: boolean } }).data;
      assert.equal(imported.unavailable, false); assert.equal(await host.documents(TEST).count({}), before);
      payload = { ...imported.payload, type: "module", moduleDocumentId: fixtureModule.documentId, subjectLevelDocumentId: null };
      const create = await request("", "POST", { data: payload }); assert.equal(create.status, 200, await create.clone().text());
      const created = (await create.json() as { data: LoadedTestOutput }).data;
      assert.equal(created.questions.length, 1); assert.equal(created.passages.length, 1); assert.equal(created.passages[0].questions.length, 1);
      assert.equal((await request(`/${created.documentId}`, "DELETE")).status, 200);
    });
    await t.test("retirement preserves MODULE authoring and reviewed import with mathematical text", async () => {
      // This boot seeds no modules, so the retained MODULE path gets its own, under any seeded class.
      const lmsClass = await host.db.query("api::lms-class.lms-class").findOne({ where: {} }); assert.ok(lmsClass);
      const module = await host.documents("api::lms-module.lms-module").create({ data: { title: "Retained MODULE", moduleType: "LESSON", orderIndex: 97, lmsClass: lmsClass.documentId } } as never) as unknown as { documentId: string };
      const form = new FormData(); form.append("file", new Blob([new Uint8Array(compositeDocx())]), "module-fixture.docx");
      const preview = await request("/import", "POST", form, importer); assert.equal(preview.status, 200, await preview.clone().text());
      const imported = (await preview.json() as { data: { payload: AuthoringTestInput } }).data.payload;
      const body = "Solve $x^2 = 4$ using \\(x = \\pm 2\\).";
      const modulePayload: AuthoringTestInput = { ...imported, title: "Retained MODULE", type: "module", moduleDocumentId: module.documentId,
        subjectLevelDocumentId: null, questions: imported.questions.map(question => ({ ...question, body })) };
      const response = await request("", "POST", { data: modulePayload }); assert.equal(response.status, 200, await response.clone().text());
      const created = (await response.json() as { data: LoadedTestOutput }).data;
      const loaded = await request(`/${created.documentId}`); assert.equal(loaded.status, 200);
      const result = (await loaded.json() as { data: LoadedTestOutput }).data;
      assert.equal(result.type, "module"); assert.equal(result.moduleDocumentId, module.documentId);
      assert.equal(result.questions[0].body, body);
      assert.equal((await request(`/${created.documentId}`, "DELETE")).status, 200);
    });
    await t.test("pagination, malformed upload, and unknown request data fail closed", async () => {
      assert.equal((await request("?pageSize=101")).status, 400); assert.equal((await request("?populate=*")).status, 400);
      const form = new FormData(); form.append("file", new Blob(["not a zip"]), "fixture.docx");
      assert.equal((await request("/import", "POST", form)).status, 400);
      assert.equal((await request(`/${saved.documentId}/reset`, "POST", {})).status, 400);
    });
    await t.test("any existing attempt freezes save, delete, reset and answer key confirmation", async () => {
      const student = await host.db.query("api::idambox-user.idambox-user").findOne({ where: { email: "lms.student.one@idambox.com" } }); assert.ok(student);
      await host.documents("api::lms-online-test-attempt.lms-online-test-attempt").create({ data: { student: student.documentId, onlineTest: saved.documentId, attemptSource: "ONLINE", attemptStatus: "IN_PROGRESS", startedAt: new Date().toISOString() } });
      for (const [path, method, body] of [[`/${saved.documentId}`, "PUT", { data: saved }], [`/${saved.documentId}`, "DELETE", undefined], [`/${saved.documentId}/reset`, "POST", { data: saved }], [`/${saved.documentId}/confirm-answer-key`, "POST", {}]] as const) {
        const response = await request(path, method, body); assert.equal(response.status, 409, await response.clone().text());
      }
      const stats = await request(`/${saved.documentId}/stats`); assert.equal(stats.status, 200);
      assert.equal((await stats.json() as { data: { attempts: number } }).data.attempts, 1);
    });
  } finally { await runtime.close(); }
});
test("LMS disabled exposes none of the authoring HTTP routes", { timeout: 300000 }, async () => {
  const runtime = await bootLmsEndpointRuntime("authoring_disabled", { IDAMBOX_APP_LMS_ENABLED: "false", IDAMBOX_SEED_LMS: "false", IDAMBOX_SEED_CSRM: "false" }, { dialect: "sqlite" });
  try {
    for (const [method, path] of [["GET", ""], ["POST", ""], ["POST", "/import"], ["GET", "/" + "a".repeat(24)], ["PUT", "/" + "a".repeat(24)], ["DELETE", "/" + "a".repeat(24)], ["GET", "/" + "a".repeat(24) + "/stats"], ["POST", "/" + "a".repeat(24) + "/reset"], ["POST", "/" + "a".repeat(24) + "/confirm-answer-key"]]) assert.equal((await runtime.request(`/lms/online-tests${path}`, { method })).status, 404);
  } finally { await runtime.close(); }
});
