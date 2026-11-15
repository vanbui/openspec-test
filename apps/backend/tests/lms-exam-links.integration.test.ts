import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import type { Core } from "@strapi/strapi";
import { createMailer } from "../src/platform/mailer/service";
import type { ResolvedEmailMessage } from "../src/platform/mailer/contracts";
import { startLmsExamLinkActions, registerLmsExamLinkRoutes, validateExamLinkAdminRequest } from "../src/lms/admin/exam-links";
import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";

const ASSIGNMENT = "api::lms-online-test-assignment.lms-online-test-assignment";
const TOKEN = "api::lms-exam-attempt-token.lms-exam-attempt-token";
type Row = { id: number; documentId: string; [key: string]: unknown };
type Documents = { create: (input: { data: Record<string, unknown> }) => Promise<Row>;
  update: (input: { documentId: string; data: Record<string, unknown> }) => Promise<unknown> };
const runtimeModule = (host: Core.Strapi) => require(path.join(host.dirs.dist.root, "src/lms/exam/token-service.js")) as typeof import("../src/lms/exam/token-service");

test("exam admin registration follows LMS flag and declares authenticated action policies", async () => {
  const previous = process.env.IDAMBOX_APP_LMS_ENABLED;
  const recorded: unknown[] = [], mounted: unknown[] = [];
  const host = { service: () => ({ actionProvider: { registerMany: (value: unknown) => { recorded.push(value); } } }),
    server: { routes: (value: unknown) => mounted.push(value) } } as unknown as Core.Strapi;
  try {
    const ctx = { state: { user: { id: 1 }, session: { id: "session" } }, params: { assignmentId: "a".repeat(24) }, request: { body: {} } };
    assert.deepEqual(validateExamLinkAdminRequest(ctx), { assignmentId: "a".repeat(24), adminId: 1 });
    for (const body of [undefined, null, [], { token: "forged" }]) assert.throws(() => validateExamLinkAdminRequest({ ...ctx, request: { body } }), { status: 400 });
    assert.throws(() => validateExamLinkAdminRequest({ ...ctx, querystring: "foo=bar" }), { status: 400 });
    process.env.IDAMBOX_APP_LMS_ENABLED = "false";
    startLmsExamLinkActions(host); await registerLmsExamLinkRoutes(host);
    assert.equal(recorded.length, 0); assert.equal(mounted.length, 0);
    process.env.IDAMBOX_APP_LMS_ENABLED = "true";
    startLmsExamLinkActions(host); await registerLmsExamLinkRoutes(host);
    assert.equal(recorded.length, 1); assert.equal(mounted.length, 2); // send and revoke, then the 08-10 list and create router
    const router = mounted[0] as { type: string; prefix: string; routes: { path: string; config: { policies: unknown[]; auth: { scope: string[] } }; handler: (ctx: unknown) => Promise<void> }[] };
    assert.equal(router.type, "admin"); assert.equal(router.prefix, "/lms");
    assert.equal(router.routes.length, 2);
    for (const route of router.routes) {
      const action = route.path.endsWith("/revoke") ? "admin::lms.test-assignment.manage" : "admin::lms.exam-link.send";
      assert.deepEqual(route.config.policies, [{ name: "global::idambox-app-enabled", config: { application: "lms" } },
        "admin::isAuthenticatedAdmin", { name: "admin::hasPermissions", config: { actions: [action] } }]);
      assert.deepEqual(route.config.auth, { scope: [action] });
      await assert.rejects(route.handler({ state: {}, params: {}, request: { body: {} } }), { status: 401 });
    }
  } finally { if (previous === undefined) delete process.env.IDAMBOX_APP_LMS_ENABLED; else process.env.IDAMBOX_APP_LMS_ENABLED = previous; }
});

bothEngines("exam link lifecycle", async (dialect, t) => {
  const runtime = await bootLmsDomainRuntime("exam_links", { dialect, environment: {
    LMS_EXAM_LINK_TTL_HOURS: "48", LMS_PUBLIC_URL: "https://lms.example.test", IDAMBOX_MAIL_PROVIDER: "stub",
    IDAMBOX_MAIL_FROM: "school@example.test",
  } });
  try {
    const host = runtime.strapi, service = runtimeModule(host);
    const docs = (uid: string) => host.documents(uid as never) as unknown as Documents;
    const subject = await docs("api::lms-subject.lms-subject").create({ data: { name: "Exam subject" } });
    const level = await docs("api::lms-level.lms-level").create({ data: { name: "Exam level", value: 6 } });
    const pair = await docs("api::lms-subject-level.lms-subject-level").create({ data: { subject: subject.documentId, level: level.documentId } });
    const testRow = await docs("api::lms-online-test.lms-online-test").create({ data: { title: "Entrance", testType: "ENTRANCE", subjectLevel: pair.documentId } });
    const student = await docs("api::idambox-user.idambox-user").create({ data: { username: "exam-student", email: "student@example.test", displayName: "Exam Student", accountStatus: "active", protected: false } });
    const assignment = await docs(ASSIGNMENT).create({ data: { student: student.documentId, onlineTest: testRow.documentId } });
    const messages: ResolvedEmailMessage[] = [], contexts: unknown[] = [], logs: unknown[][] = [];
    const mailer = createMailer({ environment: { NODE_ENV: "test", IDAMBOX_MAIL_PROVIDER: "stub", IDAMBOX_MAIL_FROM: "school@example.test" },
      transport: { name: "stub", send: async (message, context) => { messages.push(message); contexts.push(context); return { ok: true, provider: "stub" }; } } });
    for (const method of ["info", "warn", "error", "debug"] as const) {
      const original = host.log[method].bind(host.log) as (...args: unknown[]) => unknown;
      host.log[method] = ((...args: unknown[]) => { logs.push(args); return original(...args); }) as typeof host.log[typeof method];
    }
    const now = new Date("2026-11-15T00:00:00.000Z"), options = { mailer, now: () => now };
    let firstToken = "", secondToken = "";

    await t.test("send commits only a hash and returns safe delivery metadata", async () => {
      const result = await service.issueExamLink(host, assignment.documentId, 1, options);
      assert.deepEqual(result, { data: { sentAt: now.toISOString(), sendCount: 1, expiresAt: "2026-11-17T00:00:00.000Z" } });
      assert.equal(messages.length, 1); assert.deepEqual(contexts, [{ application: "lms" }]);
      assert.equal(messages[0].subject, "Your IdamBox LMS test link");
      firstToken = messages[0].text.match(/\/exam\/([A-Za-z0-9_-]{43})/)![1];
      const stored = await host.db.query(TOKEN).findMany({ populate: { assignment: true } }) as Row[];
      assert.equal(stored.length, 1); assert.equal(stored[0].tokenHash, service.hashExamToken(firstToken));
      assert.equal(JSON.stringify(stored).includes(firstToken), false);
      assert.equal((await service.resolveExamToken(host, firstToken, now)).assignmentDocumentId, assignment.documentId);
    });
    await t.test("resend supersedes unused tokens and increments bookkeeping", async () => {
      const result = await service.issueExamLink(host, assignment.documentId, 2, options);
      assert.equal(result.data.sendCount, 2);
      secondToken = messages[1].text.match(/\/exam\/([A-Za-z0-9_-]{43})/)![1];
      assert.notEqual(firstToken, secondToken);
      await assert.rejects(service.resolveExamToken(host, firstToken, now), { status: 404, message: "Exam link unavailable." });
      assert.equal((await service.resolveExamToken(host, secondToken, now)).studentDocumentId, student.documentId);
      const persisted = await host.db.query(ASSIGNMENT).findOne({ where: { id: assignment.id } }) as Row;
      assert.equal(persisted.lastSentBy, 2); assert.equal(persisted.sendCount, 2);
    });
    await t.test("ordinary document, database, bulk and relation writes remain refused", async () => {
      const token = await host.db.query(TOKEN).findOne({ where: { tokenHash: service.hashExamToken(secondToken) } }) as Row;
      await assert.rejects(docs(TOKEN).create({ data: { tokenHash: "a".repeat(64), expiresAt: "2027-01-01T00:00:00Z", assignment: assignment.documentId } }), /LMS_EXAM_TOKEN_WRITE_FORBIDDEN/);
      await assert.rejects(host.db.query(TOKEN).update({ where: { id: token.id }, data: { expiresAt: "2027-01-01T00:00:00Z" } }), /LMS_EXAM_TOKEN_WRITE_FORBIDDEN/);
      await assert.rejects(host.db.query(TOKEN).updateMany({ where: { id: token.id }, data: { usedAt: now.toISOString() } }), /LMS_EXAM_TOKEN_WRITE_FORBIDDEN/);
      await assert.rejects(docs(ASSIGNMENT).update({ documentId: assignment.documentId, data: { sendCount: 99 } }), /LMS_SERVER_OWNED_FIELD/);
      await assert.rejects(host.db.query(ASSIGNMENT).update({ where: { id: assignment.id }, data: { sendCount: 99 } }), /LMS_SERVER_OWNED_FIELD/);
      const manager = host.db.entityManager as unknown as { updateRelations: (uid: string, id: number, data: unknown) => Promise<unknown> };
      await assert.rejects(manager.updateRelations(TOKEN, token.id, { assignment: null }), /LMS_EXAM_TOKEN_WRITE_FORBIDDEN/);
    });
    await t.test("mail failure preserves the committed new token and sanitizes transport errors", async () => {
      const failing = { send: async () => { throw new Error(`Transport failure ${secondToken}`); } } as ReturnType<typeof createMailer>;
      await assert.rejects(service.issueExamLink(host, assignment.documentId, 3, { ...options, mailer: failing }), { status: 503, message: "Exam link service unavailable." });
      const persisted = await host.db.query(ASSIGNMENT).findOne({ where: { id: assignment.id } }) as Row;
      assert.equal(persisted.sendCount, 3); assert.equal(new Date(String(persisted.sentAt)).toISOString(), now.toISOString());
      assert.equal(await host.db.query(TOKEN).count({ where: { assignment: { id: assignment.id }, expiresAt: { $gt: now.toISOString() } } }), 1);
    });
    await t.test("revoke kills every token, repeats without mutation and refuses another send", async () => {
      const first = await service.revokeAssignment(host, assignment.documentId, 4, () => now);
      assert.deepEqual(await service.revokeAssignment(host, assignment.documentId, 5, () => new Date(now.getTime() + 1000)), first);
      const persisted = await host.db.query(ASSIGNMENT).findOne({ where: { id: assignment.id } }) as Row;
      assert.equal(persisted.revokedBy, 4);
      assert.equal(await host.db.query(TOKEN).count({ where: { assignment: { id: assignment.id }, expiresAt: { $gt: now.toISOString() } } }), 0);
      await assert.rejects(service.issueExamLink(host, assignment.documentId, 1, options), { status: 409 });
      await assert.rejects(service.resolveExamToken(host, secondToken, now), { status: 404, message: "Exam link unavailable." });
      assert.equal(JSON.stringify(logs).includes(firstToken), false); assert.equal(JSON.stringify(logs).includes(secondToken), false);
    });
    await t.test("disabled LMS refuses service operations with the same unavailable token error", async () => {
      process.env.IDAMBOX_APP_LMS_ENABLED = "false";
      await assert.rejects(service.resolveExamToken(host, secondToken, now), { status: 404, message: "Exam link unavailable." });
      await assert.rejects(service.issueExamLink(host, assignment.documentId, 1, options), { status: 404 });
      process.env.IDAMBOX_APP_LMS_ENABLED = "true";
    });
  } finally { await runtime.close(); }
});
