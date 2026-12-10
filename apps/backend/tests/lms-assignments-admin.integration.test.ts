import assert from "node:assert/strict";
import { test } from "node:test";
import path from "node:path";
import type { Core } from "@strapi/strapi";
import { registerAssignmentRoutes, type AssignmentContext } from "../src/lms/admin/assignments/routes";
import type { AssignmentRow } from "../src/lms/admin/assignments/service";
import { bootLmsEndpointRuntime } from "./helpers/lms-endpoint-runtime";

const MANAGE = "admin::lms.test-assignment.manage", SEND = "admin::lms.module-exam-link.send";
const ASSIGNMENT = "api::lms-online-test-assignment.lms-online-test-assignment";
const ROW_KEYS = ["assignedAt", "attempt", "documentId", "revokedAt", "sendCount", "sentAt", "student", "test"];

test("assignment routes register only with LMS on, behind the manage action", async () => {
  const saved = process.env.IDAMBOX_APP_LMS_ENABLED;
  const mounted: { routes: { method: string; path: string; config: { auth: { scope: string[] } }; handler: (ctx: AssignmentContext) => Promise<void> }[] }[] = [];
  const host = { server: { routes: (value: typeof mounted[number]) => mounted.push(value) } } as unknown as Core.Strapi;
  try {
    process.env.IDAMBOX_APP_LMS_ENABLED = "false"; registerAssignmentRoutes(host); assert.equal(mounted.length, 0);
    process.env.IDAMBOX_APP_LMS_ENABLED = "true"; registerAssignmentRoutes(host);
    assert.deepEqual(mounted[0].routes.map(route => `${route.method} ${route.path}`), ["GET /module-test-assignments", "POST /module-test-assignments"]);
    for (const route of mounted[0].routes) {
      assert.deepEqual(route.config.auth.scope, [MANAGE]);
      await assert.rejects(route.handler({ state: {}, request: {} }), { status: 401 });
      await assert.rejects(route.handler({ state: { session: { id: "s" }, userAbility: { can: action => action === SEND } }, request: {} }), { status: 403 });
      process.env.IDAMBOX_APP_LMS_ENABLED = "false";
      await assert.rejects(route.handler({ state: { session: { id: "s" }, userAbility: { can: () => true } }, request: {} }), { status: 404 });
      process.env.IDAMBOX_APP_LMS_ENABLED = "true";
    }
  } finally { if (saved === undefined) delete process.env.IDAMBOX_APP_LMS_ENABLED; else process.env.IDAMBOX_APP_LMS_ENABLED = saved; }
});

test("admin assignments: list, create all or nothing, send and revoke, never any token data", { timeout: 300000 }, async t => {
  const runtime = await bootLmsEndpointRuntime("assignments_admin", { IDAMBOX_MAIL_PROVIDER: "stub", IDAMBOX_MAIL_FROM: "school@example.test", IDAMBOX_SEED_CSRM: "false",
    LMS_PUBLIC_URL: "https://lms.example.test", LMS_EXAM_LINK_TTL_HOURS: "48" }, { dialect: "sqlite" });
  const host = runtime.strapi;
  async function token(name: string, actions: string[]) {
    const role = await host.db.query("admin::role").create({ data: { name, code: name } });
    for (const action of actions) await host.db.query("admin::permission").create({ data: { action, role: role.id, conditions: [], properties: {}, actionParameters: {} } });
    const user = await host.db.query("admin::user").create({ data: { firstname: "Fixture", lastname: "Manager", email: `${name}@example.test`, isActive: true, roles: [role.id] } });
    const refresh = await host.sessionManager("admin").generateRefreshToken(String(user.id), name, { type: "session" });
    const access = await host.sessionManager("admin").generateAccessToken(refresh.token); assert.ok("token" in access); return access.token;
  }
  try {
    const manager = await token("assign-manager", [MANAGE, SEND]), sender = await token("assign-sender", [SEND]);
    const call = async (path: string, method = "GET", body?: unknown, bearer = manager) => runtime.request(`/lms${path}`, { method,
      headers: { Authorization: `Bearer ${bearer}`, ...(body === undefined ? {} : { "Content-Type": "application/json" }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const docs = (uid: string) => host.documents(uid as never) as unknown as { create: (input: unknown) => Promise<{ documentId: string }> };
    const studentOne = await host.db.query("api::idambox-user.idambox-user").findOne({ where: { email: "lms.student.one@idambox.com" } });
    const studentTwo = await host.db.query("api::idambox-user.idambox-user").findOne({ where: { email: "lms.student.two@idambox.com" } });
    const lmsClass = await host.db.query("api::lms-class.lms-class").findOne({ where: { students: { documentId: studentOne.documentId } }, populate: { students: true, subjectLevel: true } });
    assert.ok(lmsClass);
    const module = await docs("api::lms-module.lms-module").create({ data: { title: "Assignment module", moduleType: "LESSON", orderIndex: 91, lmsClass: lmsClass.documentId } });
    const online = await docs("api::lms-online-test.lms-online-test").create({ data: { title: "Online module test", testType: "MODULE", deliveryMode: "ONLINE", module: module.documentId } });
    const offline = await docs("api::lms-online-test.lms-online-test").create({ data: { title: "Paper test", testType: "MODULE", deliveryMode: "OFFLINE", module: module.documentId } });
    const outsider = (lmsClass.students as { documentId: string }[]).some(row => row.documentId === studentTwo.documentId) ? null : studentTwo;
    const assignments = () => host.db.query(ASSIGNMENT).count({ where: { onlineTest: { documentId: online.documentId } } });
    const create = (testDocumentId: string, studentDocumentIds: string[], bearer = manager) => call("/module-test-assignments", "POST", { data: { testDocumentId, studentDocumentIds } }, bearer);

    const entrance = await docs("api::lms-online-test.lms-online-test").create({ data: { title: "A excluded entrance", testType: "ENTRANCE", deliveryMode: "ONLINE", subjectLevel: lmsClass.subjectLevel.documentId } });
    const entranceAssignment = await docs(ASSIGNMENT).create({ data: { student: studentOne.documentId, onlineTest: entrance.documentId } });
    const snapshot = async () => ({ assignments: await host.db.query(ASSIGNMENT).findMany({ orderBy: { id: "asc" } }),
      tokens: await host.db.query("api::lms-exam-attempt-token.lms-exam-attempt-token").findMany({ orderBy: { id: "asc" } }),
      tests: await host.db.query("api::lms-online-test.lms-online-test").findMany({ orderBy: { id: "asc" } }),
      events: await host.db.query("api::lms-event-log.lms-event-log").count() });
    const former = await token("former-entrance-operator", [MANAGE, "admin::lms.exam-link.send"]);
    await t.test("retired paths give 404/405 for both test types and LMS flags without changing data", async () => {
      const before = await snapshot(), saved = process.env.IDAMBOX_APP_LMS_ENABLED;
      try {
        for (const flag of ["true", "false"]) {
          process.env.IDAMBOX_APP_LMS_ENABLED = flag;
          for (const exam of [entrance, online]) for (const [path, method, body] of [
            [`/test-assignments?testDocumentId=${exam.documentId}`, "GET", undefined],
            ["/test-assignments", "POST", { data: { testDocumentId: exam.documentId, studentDocumentIds: [studentOne.documentId] } }],
            [`/test-assignments/${entranceAssignment.documentId}/exam-link`, "POST", {}],
            [`/test-assignments/${entranceAssignment.documentId}/revoke`, "POST", {}],
          ] as const) {
            const response = await call(path, method, body, former);
            assert.ok([404, 405].includes(response.status), `${method} ${path}: ${response.status}`);
          }
        }
      } finally { if (saved === undefined) delete process.env.IDAMBOX_APP_LMS_ENABLED; else process.env.IDAMBOX_APP_LMS_ENABLED = saved; }
      assert.deepEqual(await snapshot(), before);
      assert.equal((await call("/features")).status, 200); // genuine live mount
    });
    await t.test("residual list/create/send/revoke refuse ENTRANCE; student list filters before page and count", async () => {
      const before = await snapshot();
      assert.equal((await call(`/module-test-assignments?testDocumentId=${entrance.documentId}`)).status, 404);
      assert.equal((await create(entrance.documentId, [studentOne.documentId])).status, 404);
      for (const suffix of ["exam-link", "revoke"]) assert.equal((await call(`/module-test-assignments/${entranceAssignment.documentId}/${suffix}`, "POST", {})).status, 404);
      const response = await call(`/module-test-assignments?studentDocumentId=${studentOne.documentId}&pageSize=1`);
      assert.equal(response.status, 200);
      const list = await response.json() as { data: AssignmentRow[]; pagination: { total: number } };
      assert.ok(list.data.every(row => row.test.testType === "MODULE"));
      assert.equal(list.pagination.total, await host.db.query(ASSIGNMENT).count({ where: { student: { documentId: studentOne.documentId }, onlineTest: { testType: "MODULE" } } }));
      assert.deepEqual(await snapshot(), before);
    });
    await t.test("authoring exact lookup/update/delete/stats/confirm/reset refuse ENTRANCE before effects", async () => {
      const authoring = require(path.join(host.dirs.dist.root, "src/lms/authoring/service.js")) as typeof import("../src/lms/authoring/service");
      const before = await snapshot();
      for (const read of [authoring.loadTest, authoring.testStats]) await assert.rejects(read(host, entrance.documentId), { status: 404 });
      for (const operation of ["delete", "confirm"] as const) await assert.rejects(authoring.changeDraft(host, entrance.documentId, operation), { status: 404 });
      const input = { title: "Forged", type: "entrance", subjectLevelDocumentId: lmsClass.subjectLevel.documentId, questions: [], passages: [] } as any;
      for (const id of [undefined, entrance.documentId, online.documentId]) await assert.rejects(authoring.saveTest(host, input, id), { status: 404 });
      const moduleInput = { ...input, type: "module", durationSeconds: 3600, moduleDocumentId: module.documentId, subjectLevelDocumentId: null,
        questions: [{ questionType: "single", body: "Choose", points: 1, order: 1, imageIds: [], knowledgePointDocumentIds: [],
          options: [{ text: "One", isCorrect: true, imageId: null }, { text: "Two", isCorrect: false, imageId: null }] }] };
      await assert.rejects(authoring.saveTest(host, moduleInput, entrance.documentId), { status: 404 });
      const listed = await authoring.listTests(host, 1, 1);
      assert.ok(listed.data.every(row => row.type === "module"));
      assert.equal(listed.pagination.total, await host.db.query("api::lms-online-test.lms-online-test").count({ where: { testType: "MODULE" } }));
      assert.deepEqual(listed.targets.subjectLevels, []);
      assert.deepEqual(await snapshot(), before);
    });

    await t.test("the send action alone cannot list or create", async () => {
      assert.equal((await call(`/module-test-assignments?testDocumentId=${online.documentId}`, "GET", undefined, sender)).status, 403);
      assert.equal((await create(online.documentId, [studentOne.documentId], sender)).status, 403);
      assert.equal(await assignments(), 0);
    });

    await t.test("listing by test offers the class roster as candidates", async () => {
      const response = await call(`/module-test-assignments?testDocumentId=${online.documentId}`); assert.equal(response.status, 200, await response.clone().text());
      const body = await response.json() as { data: AssignmentRow[]; context: { test: { testType: string }; candidates: { documentId: string }[] } };
      assert.deepEqual(body.data, []); assert.equal(body.context.test.testType, "MODULE");
      assert.ok(body.context.candidates.some(row => row.documentId === studentOne.documentId));
      for (const query of ["", `?testDocumentId=${online.documentId}&studentDocumentId=${studentOne.documentId}`, "?testDocumentId=bad", `?testDocumentId=${online.documentId}&populate=*`, `?testDocumentId=${online.documentId}&pageSize=101`]) {
        assert.equal((await call(`/module-test-assignments${query}`)).status, 400, query);
      }
    });

    await t.test("create refuses offline tests, outsiders and malformed bodies without writing", async () => {
      assert.equal((await create(offline.documentId, [studentOne.documentId])).status, 409);
      if (outsider) assert.equal((await create(online.documentId, [studentOne.documentId, outsider.documentId])).status, 409);
      assert.equal((await create(online.documentId, [studentOne.documentId, studentOne.documentId])).status, 400);
      assert.equal((await call("/module-test-assignments", "POST", { data: { testDocumentId: online.documentId, studentDocumentIds: [studentOne.documentId], sentAt: "x" } })).status, 400);
      assert.equal(await assignments(), 0);
    });

    let assignmentId = "";
    await t.test("create goes through the Document Service, and a duplicate is a conflict", async () => {
      const response = await create(online.documentId, [studentOne.documentId]); assert.equal(response.status, 200, await response.clone().text());
      assignmentId = (await response.json() as { data: { assignmentDocumentIds: string[] } }).data.assignmentDocumentIds[0];
      const stored = await host.db.query(ASSIGNMENT).findOne({ where: { documentId: assignmentId } });
      assert.equal(stored.studentTestKey, `${studentOne.documentId}:${online.documentId}`); assert.equal(stored.sendCount ?? 0, 0); assert.ok(stored.assignedAt);
      const duplicate = await create(online.documentId, [studentOne.documentId]); assert.equal(duplicate.status, 409);
      assert.equal(await assignments(), 1);
    });

    await t.test("send and revoke update read-only bookkeeping, and no response carries token data", async () => {
      assert.equal((await call(`/module-test-assignments/${assignmentId}/exam-link`, "POST", {})).status, 200);
      assert.equal((await call(`/module-test-assignments/${assignmentId}/exam-link`, "POST", {}, former)).status, 403);
      for (const id of [assignmentId, entranceAssignment.documentId]) for (const suffix of ["exam-link", "revoke"]) {
        const before = await snapshot();
        const retired = await call(`/test-assignments/${id}/${suffix}`, "POST", {}, former);
        assert.ok([404, 405].includes(retired.status)); assert.deepEqual(await snapshot(), before);
      }
      const byTest = await call(`/module-test-assignments?testDocumentId=${online.documentId}`); const text = await byTest.clone().text();
      const row = (await byTest.json() as { data: AssignmentRow[] }).data[0];
      assert.deepEqual(Object.keys(row).sort(), ROW_KEYS);
      assert.equal(row.sendCount, 1); assert.ok(row.sentAt); assert.equal(row.revokedAt, null); assert.equal(row.attempt, "NONE");
      assert.equal(row.student.email, "lms.student.one@idambox.com");
      assert.doesNotMatch(text, /token|hash|expiresAt|lastSentBy|revokedBy|studentTestKey/i);
      assert.equal((await call(`/module-test-assignments/${assignmentId}/revoke`, "POST", {})).status, 200);
      const byStudent = await call(`/module-test-assignments?studentDocumentId=${studentOne.documentId}`);
      const listed = (await byStudent.json() as { data: AssignmentRow[]; context: { student: { documentId: string } } });
      assert.equal(listed.context.student.documentId, studentOne.documentId);
      assert.ok(listed.data.find(item => item.documentId === assignmentId)?.revokedAt);
      assert.equal((await call(`/module-test-assignments/${assignmentId}/exam-link`, "POST", {})).status, 409);
    });

    await t.test("B-WR-04: a test with assignments cannot be deleted, so no assignment or link is orphaned", async () => {
      const authoring = require(path.join(host.dirs.dist.root, "src/lms/authoring/service.js")) as typeof import("../src/lms/authoring/service");
      await assert.rejects(authoring.changeDraft(host, online.documentId, "delete"), { status: 409, message: authoring.TEST_HAS_ASSIGNMENTS_MESSAGE });
      assert.ok(await host.db.query("api::lms-online-test.lms-online-test").findOne({ where: { documentId: online.documentId } }));
      assert.equal(await assignments(), 1);
    });

    await t.test("B-WR-08: a database failure in the candidate lookup is an error, not an empty roster", async () => {
      const original = host.db.query.bind(host.db);
      (host.db as { query: unknown }).query = ((uid: string) => uid === "api::lms-class.lms-class"
        ? { ...original(uid as never), findOne: async () => { throw new Error("database unavailable"); } } : original(uid as never)) as never;
      try {
        const response = await call(`/module-test-assignments?testDocumentId=${online.documentId}`);
        assert.equal(response.status, 500);
        assert.doesNotMatch(await response.text(), /database unavailable/);
      } finally { (host.db as { query: unknown }).query = original; }
    });
  } finally { await runtime.close(); }
});

test("LMS disabled exposes neither the list nor the create route", { timeout: 300000 }, async () => {
  const runtime = await bootLmsEndpointRuntime("assignments_disabled", { IDAMBOX_APP_LMS_ENABLED: "false", IDAMBOX_SEED_LMS: "false", IDAMBOX_SEED_CSRM: "false" }, { dialect: "sqlite" });
  try {
    for (const method of ["GET", "POST"]) assert.equal((await runtime.request("/lms/module-test-assignments", { method })).status, 404, method);
  } finally { await runtime.close(); }
});
