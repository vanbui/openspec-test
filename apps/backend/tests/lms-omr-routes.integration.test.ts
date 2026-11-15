import assert from "node:assert/strict";
import { test } from "node:test";
import type { Core } from "@strapi/strapi";
import { registerOmrRoutes, type OmrContext } from "../src/lms/omr/routes";
import type { ConfirmResult, RecognitionBatch } from "../src/lms/omr/types";
import type { RosterEntry } from "../src/lms/omr/target";
import { bootLmsEndpointRuntime } from "./helpers/lms-endpoint-runtime";
import { buildBlankPdf } from "./helpers/omr-pdf-fixture";

const IMPORT = "admin::lms.offline-exam.import", AUTHOR = "admin::lms.online-test.author";
const USER = "api::idambox-user.idambox-user";
const ATTEMPT = "api::lms-online-test-attempt.lms-online-test-attempt", ANSWER = "api::lms-online-test-answer.lms-online-test-answer";
const PATHS = [["GET", "/offline-exams/assignment-state"], ["POST", "/offline-exams/recognize"], ["POST", "/offline-exams/confirm"]] as const;

test("OMR routes register only with LMS on, behind the exact import action", async () => {
  const saved = process.env.IDAMBOX_APP_LMS_ENABLED;
  const mounted: { routes: { path: string; config: { auth: { scope: string[] }; policies: unknown[] }; handler: (ctx: OmrContext) => Promise<void> }[] }[] = [];
  const host = { server: { use: () => undefined, routes: (value: typeof mounted[number]) => mounted.push(value) } } as unknown as Core.Strapi;
  try {
    process.env.IDAMBOX_APP_LMS_ENABLED = "false"; registerOmrRoutes(host); assert.equal(mounted.length, 0);
    process.env.IDAMBOX_APP_LMS_ENABLED = "true"; registerOmrRoutes(host);
    assert.deepEqual(mounted[0].routes.map(route => route.path), PATHS.map(([, path]) => path));
    for (const route of mounted[0].routes) {
      assert.deepEqual(route.config.auth.scope, [IMPORT]); assert.ok(route.config.policies.includes("admin::isAuthenticatedAdmin"));
      const status = async (ctx: OmrContext) => { await route.handler(ctx); return ctx.status; };
      assert.equal(await status({ state: {}, request: {} }), 401);
      assert.equal(await status({ state: { session: { id: "s" }, userAbility: { can: action => action === AUTHOR } }, request: {} }), 403);
      process.env.IDAMBOX_APP_LMS_ENABLED = "false";
      assert.equal(await status({ state: { session: { id: "s" }, userAbility: { can: () => true } }, request: {} }), 404);
      process.env.IDAMBOX_APP_LMS_ENABLED = "true";
    }
  } finally { if (saved === undefined) delete process.env.IDAMBOX_APP_LMS_ENABLED; else process.env.IDAMBOX_APP_LMS_ENABLED = saved; }
});

test("offline exam import: manual entry materialises graded OMR attempts once, and refuses what it cannot verify", { timeout: 300000 }, async t => {
  const runtime = await bootLmsEndpointRuntime("omr_routes", { IDAMBOX_MAIL_PROVIDER: "stub", IDAMBOX_SEED_CSRM: "false", LMS_AI_OMR_PROVIDER: "deterministic" }, { dialect: "sqlite" });
  const host = runtime.strapi;
  async function token(name: string, actions: string[]) {
    const role = await host.db.query("admin::role").create({ data: { name, code: name } });
    for (const action of actions) await host.db.query("admin::permission").create({ data: { action, role: role.id, conditions: [], properties: {}, actionParameters: {} } });
    const user = await host.db.query("admin::user").create({ data: { firstname: "Fixture", lastname: "Importer", email: `${name}@example.test`, isActive: true, roles: [role.id] } });
    const refresh = await host.sessionManager("admin").generateRefreshToken(String(user.id), name, { type: "session" });
    const access = await host.sessionManager("admin").generateAccessToken(refresh.token); assert.ok("token" in access); return access.token;
  }
  try {
    const importer = await token("omr-importer", [IMPORT]), author = await token("omr-author", [AUTHOR]), other = await token("omr-other", []);
    const call = async (path: string, method = "GET", body?: unknown, bearer = importer) => runtime.request(`/lms${path}`, { method,
      headers: { Authorization: `Bearer ${bearer}`, ...(body === undefined || body instanceof FormData ? {} : { "Content-Type": "application/json" }) },
      ...(body === undefined ? {} : { body: body instanceof FormData ? body : JSON.stringify(body) }) });
    // Fixture: Student One's username becomes an eight-digit student number, in a class that has a module.
    const student = await host.db.query(USER).findOne({ where: { email: "lms.student.one@idambox.com" } }); assert.ok(student);
    await host.db.query(USER).update({ where: { id: student.id }, data: { username: "20250001" } });
    const lmsClass = await host.db.query("api::lms-class.lms-class").findOne({ where: { students: { documentId: student.documentId } } });
    assert.ok(lmsClass, "a seeded class holds Student One");
    const module = await host.documents("api::lms-module.lms-module").create({ data: { title: "Paper module", moduleType: "LESSON", orderIndex: 90, lmsClass: lmsClass.documentId } } as never) as { documentId: string };
    const option = (text: string, isCorrect: boolean) => ({ text, isCorrect, imageId: null });
    const created = await call("/online-tests", "POST", { data: { title: "Paper fixture", type: "module", deliveryMode: "offline", moduleDocumentId: module.documentId,
      subjectLevelDocumentId: null, durationSeconds: null, passages: [], questions: [
        { questionType: "single", body: "One plus one?", points: 1, order: 1, imageIds: [], knowledgePointDocumentIds: [], options: [option("Two", true), option("Three", false)] },
        { questionType: "multiple", body: "Even numbers?", points: 1, order: 2, imageIds: [], knowledgePointDocumentIds: [], options: [option("2", true), option("4", true), option("5", false)] },
      ] } }, author);
    assert.equal(created.status, 200, await created.clone().text());
    const testId = (await created.json() as { data: { documentId: string } }).data.documentId;
    assert.equal((await call(`/online-tests/${testId}/confirm-answer-key`, "POST", {}, author)).status, 200);
    const upload = (pages: number, bearer = importer) => { const form = new FormData(); form.append("testDocumentId", testId);
      form.append("file", new Blob([new Uint8Array(buildBlankPdf(pages))], { type: "application/pdf" }), "sheets.pdf"); return call("/offline-exams/recognize", "POST", form, bearer); };
    const attempts = () => host.db.query(ATTEMPT).count({ where: { onlineTest: { documentId: testId } } });

    await t.test("callers without the import action are refused before anything is read or written", async () => {
      for (const bearer of [other, author]) {
        assert.equal((await call(`/offline-exams/assignment-state?testDocumentId=${testId}`, "GET", undefined, bearer)).status, 403);
        assert.equal((await upload(1, bearer)).status, 403);
        assert.equal((await call("/offline-exams/confirm", "POST", {}, bearer)).status, 403);
      }
      assert.equal(await attempts(), 0);
    });

    let batch!: RecognitionBatch;
    await t.test("assignment state lists the class roster, and recognition is unavailable so the batch starts blank", async () => {
      const state = await call(`/offline-exams/assignment-state?testDocumentId=${testId}`); assert.equal(state.status, 200, await state.clone().text());
      const roster = (await state.json() as { data: { roster: RosterEntry[] } }).data.roster;
      assert.deepEqual(roster.find(row => row.documentId === student.documentId), { documentId: student.documentId, displayName: roster.find(row => row.documentId === student.documentId)!.displayName,
        studentNumber: "20250001", attempt: "NONE", activeAssignment: false });
      assert.equal((await call(`/offline-exams/assignment-state?testDocumentId=${testId}&populate=*`)).status, 400);
      const response = await upload(2); assert.equal(response.status, 200, await response.clone().text());
      const data = (await response.json() as { data: { unavailable: boolean; batch: RecognitionBatch } }).data;
      assert.equal(data.unavailable, true); batch = data.batch;
      assert.equal(batch.pageCount, 2); assert.deepEqual(batch.pages.map(page => page.reviewFlags), [[], []]);
      assert.equal((await upload(11)).status, 400);
      const text = new FormData(); text.append("testDocumentId", testId); text.append("file", new Blob(["not a pdf"]), "sheets.pdf");
      assert.equal((await call("/offline-exams/recognize", "POST", text)).status, 400);
      assert.equal(await attempts(), 0);
    });

    const confirm = (sheet0: Record<string, unknown>, extra: Record<string, unknown> = {}) => call("/offline-exams/confirm", "POST", {
      testDocumentId: testId, examDate: "2026-11-14", recognitionRunId: batch.recognitionRunId, recognitionRunProof: batch.recognitionRunProof,
      targetFingerprint: batch.targetFingerprint, ...extra, sheets: [
        { pageIndex: 0, studentNumber: "20250001", selectedOptionIndices: { 1: [0], 2: [0, 1] }, idVerified: true, include: true, acceptedFlagCodes: [], ...sheet0 },
        { pageIndex: 1, studentNumber: "", selectedOptionIndices: { 1: [], 2: [] }, idVerified: false, include: false, acceptedFlagCodes: [], excludeReason: "Spoilt sheet" },
      ] });
    const code = async (response: Response) => ((await response.json()) as { error: { details: { code: string } } }).error.details.code;

    await t.test("unverifiable sheets are refused all or nothing", async () => {
      let response = await confirm({ idVerified: false }); assert.equal(response.status, 409); assert.equal(await code(response), "review-blocked");
      response = await confirm({ studentNumber: "20259999" }); assert.equal(response.status, 409); assert.equal(await code(response), "review-blocked");
      response = await confirm({ selectedOptionIndices: { 1: [] } }); assert.equal(response.status, 409);
      response = await confirm({}, { recognitionRunProof: batch.recognitionRunProof.slice(0, -2) + "xx" }); assert.equal(response.status, 409); assert.equal(await code(response), "review-state-stale");
      response = await confirm({}, { examDate: "2026-02-30" }); assert.equal(response.status, 400);
      response = await confirm({ acceptedFlagCodes: ["invalid-id"] }); assert.equal(response.status, 400);
      assert.equal(await attempts(), 0);
    });

    await t.test("confirm creates one submitted, graded OMR attempt per Student", async () => {
      const response = await confirm({}); assert.equal(response.status, 200, await response.clone().text());
      const result = (await response.json() as { data: ConfirmResult }).data;
      assert.deepEqual({ ...result, submissionDocumentIds: result.submissionDocumentIds?.length }, { submittedCount: 1, correctedExistingOmrCount: 0, excludedPages: [1], submissionDocumentIds: 1 });
      const attempt = await host.db.query(ATTEMPT).findOne({ where: { onlineTest: { documentId: testId } }, populate: { student: true, answers: true } });
      assert.equal(attempt.attemptSource, "OMR"); assert.equal(attempt.attemptStatus, "SUBMITTED"); assert.equal(Number(attempt.score), 100);
      assert.equal(attempt.student.documentId, student.documentId); assert.equal(new Date(attempt.submittedAt).toISOString(), "2026-11-14T12:00:00.000Z");
      assert.deepEqual(attempt.answers.map((answer: { isCorrect: boolean }) => answer.isCorrect).sort(), [true, true]);
    });

    await t.test("a re-run corrects the same attempt in place instead of adding one", async () => {
      const response = await confirm({ selectedOptionIndices: { 1: [1], 2: [0, 1] } }); assert.equal(response.status, 200, await response.clone().text());
      assert.equal((await response.json() as { data: ConfirmResult }).data.correctedExistingOmrCount, 1);
      assert.equal(await attempts(), 1);
      const attempt = await host.db.query(ATTEMPT).findOne({ where: { onlineTest: { documentId: testId } } });
      assert.equal(Number(attempt.score), 50);
      assert.equal(await host.db.query(ANSWER).count({ where: { attempt: { documentId: attempt.documentId } } }), 2);
      const state = await call(`/offline-exams/assignment-state?testDocumentId=${testId}`);
      assert.equal((await state.json() as { data: { roster: RosterEntry[] } }).data.roster.find(row => row.documentId === student.documentId)?.attempt, "OMR");
    });

    await t.test("an online test is not an offline target", async () => {
      const online = await call("/online-tests", "POST", { data: { title: "Online fixture", type: "module", deliveryMode: "online", moduleDocumentId: module.documentId,
        subjectLevelDocumentId: null, durationSeconds: 600, passages: [], questions: [{ questionType: "single", body: "Q", points: 1, order: 1, imageIds: [], knowledgePointDocumentIds: [], options: [option("A", true), option("B", false)] }] } }, author);
      const onlineId = (await online.json() as { data: { documentId: string } }).data.documentId;
      const response = await call(`/offline-exams/assignment-state?testDocumentId=${onlineId}`); assert.equal(response.status, 409); assert.equal(await code(response), "target-not-offline");
    });
  } finally { await runtime.close(); }
});

test("LMS disabled exposes none of the offline exam routes", { timeout: 300000 }, async () => {
  const runtime = await bootLmsEndpointRuntime("omr_disabled", { IDAMBOX_APP_LMS_ENABLED: "false", IDAMBOX_SEED_LMS: "false", IDAMBOX_SEED_CSRM: "false" }, { dialect: "sqlite" });
  try {
    for (const [method, path] of PATHS) assert.equal((await runtime.request(`/lms${path}`, { method })).status, 404, `${method} ${path}`);
  } finally { await runtime.close(); }
});
