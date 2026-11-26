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
const ATTEMPT_UID = "api::lms-online-test-attempt.lms-online-test-attempt";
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
      // A-WR-03: createMany passes an array of rows; a delivery field in any row is refused.
      const before = await host.db.query(ASSIGNMENT).count({});
      await assert.rejects(host.db.query(ASSIGNMENT).createMany({ data: [{ sendCount: 99, sentAt: now.toISOString(), lastSentBy: 9 }] }), /LMS_SERVER_OWNED_FIELD/);
      assert.equal(await host.db.query(ASSIGNMENT).count({}), before);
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
    await t.test("A-WR-04: send waits for no window, but says why it refuses an ended or too-early test", async () => {
      const hour = 3600000, at = (offset: number) => new Date(now.getTime() + offset).toISOString();
      const scheduled = async (title: string, startDate?: string, endDate?: string) => {
        const row = await docs("api::lms-online-test.lms-online-test").create({ data: { title, testType: "ENTRANCE", subjectLevel: pair.documentId,
          ...(startDate ? { startDate } : {}), ...(endDate ? { endDate } : {}) } });
        const person = await docs("api::idambox-user.idambox-user").create({ data: { username: `wr04-${title.toLowerCase()}`,
          email: `wr04-${title.toLowerCase()}@example.test`, displayName: title, accountStatus: "active", protected: false } });
        return docs(ASSIGNMENT).create({ data: { student: person.documentId, onlineTest: row.documentId } });
      };
      const soon = await scheduled("Soon", at(24 * hour), at(30 * hour));
      const sent = messages.length;
      await service.issueExamLink(host, soon.documentId, 1, options);
      const early = messages[sent].text.match(/\/exam\/([A-Za-z0-9_-]{43})/)![1];
      assert.match(messages[sent].text, new RegExp(`Opens: ${at(24 * hour).replace(/[.]/g, "\\.")}`));
      assert.doesNotMatch(messages[0].text, /Opens:/);
      await assert.rejects(service.resolveExamToken(host, early, now), { status: 404, message: "Exam link unavailable." });
      assert.equal((await service.resolveExamToken(host, early, new Date(now.getTime() + 25 * hour))).assignmentDocumentId, soon.documentId);
      const late = await scheduled("Late", at(72 * hour));
      await assert.rejects(service.issueExamLink(host, late.documentId, 1, options), { status: 409, message: service.EXAM_OPENS_AFTER_EXPIRY_MESSAGE });
      const ended = await scheduled("Ended", at(-48 * hour), at(-hour));
      await assert.rejects(service.issueExamLink(host, ended.documentId, 1, options), { status: 409, message: service.EXAM_ENDED_MESSAGE });
      assert.equal(messages.length, sent + 1);
    });
    await t.test("C-WR-06: a test whose questions need images is never sent as an exam link", async () => {
      const row = await docs("api::lms-online-test.lms-online-test").create({ data: { title: "Pictures", testType: "ENTRANCE", subjectLevel: pair.documentId } });
      const file = await host.db.query("plugin::upload.file").create({ data: { name: "diagram.png", hash: "c_wr_06_diagram", ext: ".png",
        mime: "image/png", size: 1, url: "/uploads/c_wr_06_diagram.png", provider: "local" } }) as Row;
      await docs("api::lms-online-test-question.lms-online-test-question").create({ data: { onlineTest: row.documentId, body: "Read the diagram",
        order: 1, points: 1, answerMode: "SINGLE", images: [file.id], options: [{ text: "A", isCorrect: true }, { text: "B", isCorrect: false }] } });
      const person = await docs("api::idambox-user.idambox-user").create({ data: { username: "c-wr-06", email: "c-wr-06@example.test",
        displayName: "Picture Student", accountStatus: "active", protected: false } });
      const pictured = await docs(ASSIGNMENT).create({ data: { student: person.documentId, onlineTest: row.documentId } });
      const sent = messages.length;
      await assert.rejects(service.issueExamLink(host, pictured.documentId, 1, options), { status: 409, message: service.EXAM_HAS_MEDIA_MESSAGE });
      assert.equal(messages.length, sent);
      assert.equal(await host.db.query(TOKEN).count({ where: { assignment: { id: (pictured as Row).id } } }), 0);
    });
    await t.test("disabled LMS refuses service operations with the same unavailable token error", async () => {
      process.env.IDAMBOX_APP_LMS_ENABLED = "false";
      await assert.rejects(service.resolveExamToken(host, secondToken, now), { status: 404, message: "Exam link unavailable." });
      await assert.rejects(service.issueExamLink(host, assignment.documentId, 1, options), { status: 404 });
      process.env.IDAMBOX_APP_LMS_ENABLED = "true";
    });
  } finally { await runtime.close(); }
});

// Amendment 1 (lms-exam-link-contract-amendment-1, approved 2026-11-18): a send kills every live link of the
// assignment, redeemed or not; the new link resumes the same attempt; a send after submit is refused with 409.
bothEngines("exam link amendment 1", async (dialect, t) => {
  const { bootExamRuntime } = await import("./helpers/lms-exam-runtime");
  const { redeemedWindowExpiresAt } = await import("../src/lms/exam/config");
  const runtime = await bootExamRuntime("exam_link_amendment", dialect);
  try {
    const { host, service, make, issue, request, ok } = runtime;
    const stored = (token: string) => host.db.query(TOKEN).findOne({ where: { tokenHash: service.hashExamToken(token) } }) as Promise<Row>;
    const dead = async (response: Response) => {
      const body = await response.json(); assert.equal(response.status, 404, JSON.stringify(body));
      assert.deepEqual(body, { data: null, error: { status: 404, name: "NotFoundError", message: "Exam link unavailable." } });
    };

    await t.test("a resend after redemption kills the old link and the new one resumes the same attempt", async () => {
      const { test: online, question, assignment } = await make("MODULE", 3600);
      const first = await issue(assignment.documentId);
      const started = await ok(await request("POST", "/attempt", first, { data: {} }), "LmsStartOnlineTestAttemptResponse");
      assert.ok((await stored(first)).usedAt);
      const answers = [{ questionId: question.documentId, selectedOptionIndices: [0] }];
      await ok(await request("PUT", "/attempt", first, { data: { answers } }), "LmsSaveOnlineTestAttemptResponse");
      const before = await ok(await request("GET", "/session", first), "LmsExamSessionResponse");
      const second = await issue(assignment.documentId);
      for (const [method, suffix, body] of [["GET", "/session", undefined], ["PUT", "/attempt", { data: { answers: [] } }],
        ["POST", "/attempt/submit", { data: {} }]] as const) await dead(await request(method, suffix, first, body));
      const resumed = await ok(await request("GET", "/session", second), "LmsExamSessionResponse");
      assert.equal(resumed.data.attempt.documentId, started.data.documentId);
      assert.deepEqual(resumed.data.attempt.answers[0].selectedOptionIndices, [0]);
      assert.equal(resumed.data.attempt.startedAt, before.data.attempt.startedAt);
      assert.ok(resumed.data.attempt.elapsedSeconds >= before.data.attempt.elapsedSeconds);
      const original = await stored(second);
      assert.equal(original.usedAt, null);
      const restarted = await ok(await request("POST", "/attempt", second, { data: {} }), "LmsStartOnlineTestAttemptResponse");
      assert.equal(restarted.data.documentId, started.data.documentId);
      assert.equal(restarted.data.attemptStatus, "IN_PROGRESS");
      const redeemed = await stored(second);
      assert.ok(redeemed.usedAt);
      assert.equal(new Date(String(redeemed.expiresAt)).toISOString(),
        redeemedWindowExpiresAt(new Date(String(original.expiresAt)), new Date(String(redeemed.usedAt)), 3600).toISOString());
      assert.equal(await host.db.query(ATTEMPT_UID).count({ where: { onlineTest: { documentId: online.documentId } } }), 1);
    });

    await t.test("a send after submit is refused with 409 and writes nothing; revoked still answers first", async () => {
      const { assignment } = await make("MODULE", 3600);
      const token = await issue(assignment.documentId);
      await ok(await request("POST", "/attempt", token, { data: {} }), "LmsStartOnlineTestAttemptResponse");
      await ok(await request("POST", "/attempt/submit", token, { data: {} }), "LmsExamSubmitResponse");
      const snapshot = async () => {
        const row = await host.db.query(ASSIGNMENT).findOne({ where: { id: assignment.id } }) as Row;
        const tokens = await host.db.query(TOKEN).findMany({ where: { assignment: { id: assignment.id } }, orderBy: { id: "asc" } }) as Row[];
        return JSON.stringify({ sentAt: row.sentAt, sendCount: row.sendCount, lastSentBy: row.lastSentBy, tokens: tokens.map(item => [item.id, item.expiresAt, item.usedAt]) });
      };
      const before = await snapshot();
      let mailed = 0;
      const mailer = { send: async () => { mailed++; return { ok: true, provider: "stub" }; } } as unknown as ReturnType<typeof createMailer>;
      await assert.rejects(service.issueExamLink(host, assignment.documentId, 7, { mailer }), { status: 409, message: "The student has already submitted this test." });
      assert.equal(mailed, 0);
      assert.equal(await snapshot(), before);

      // The admin send route answers the same 409 with the server message.
      const role = await host.db.query("admin::role").create({ data: { name: `amendment-sender-${dialect}`, code: `amendment-sender-${dialect}` } });
      await host.db.query("admin::permission").create({ data: { action: "admin::lms.exam-link.send", role: role.id, conditions: [], properties: {}, actionParameters: {} } });
      const user = await host.db.query("admin::user").create({ data: { firstname: "Fixture", lastname: "Sender", email: `amendment-${dialect}@example.test`, isActive: true, roles: [role.id] } });
      const refresh = await host.sessionManager("admin").generateRefreshToken(String(user.id), "amendment", { type: "session" });
      const access = await host.sessionManager("admin").generateAccessToken(refresh.token); assert.ok("token" in access);
      const response = await runtime.httpRequest(`/lms/test-assignments/${assignment.documentId}/exam-link`, { method: "POST",
        headers: { Authorization: `Bearer ${access.token}`, "Content-Type": "application/json" }, body: JSON.stringify({}) });
      const body = await response.json() as { error?: { status?: number; message?: string } };
      assert.equal(response.status, 409, JSON.stringify(body));
      assert.equal(body.error?.message, "The student has already submitted this test.");
      assert.equal(await snapshot(), before);

      await service.revokeAssignment(host, assignment.documentId, 1);
      await assert.rejects(service.issueExamLink(host, assignment.documentId, 7, { mailer }), { status: 409, message: "The assignment is revoked." });
      assert.equal(mailed, 0);
    });
  } finally { await runtime.close(); }
});
